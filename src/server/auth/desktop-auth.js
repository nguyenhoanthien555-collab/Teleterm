'use strict';

const express = require('express');
const crypto = require('crypto');
const path = require('path');
const fs = require('fs');
const profileRepo = require('../persistence/profile-repository');
const chatService = require('../social/chat-service');
const logger = require('../logger');
const config = require('../config');
const security = require('./security');

const router = express.Router();
const dataDir = process.env.TELETERM_USER_DATA_PATH || path.join(__dirname, '../../../');
const SESSIONS_FILE = path.join(dataDir, '.desktop_sessions.json');
const SESSION_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const SHORT_CODE_TTL_MS = 60 * 1000;
const authRateLimit = security.createRateLimiter({ windowMs: 60_000, max: 12 });

class DesktopAuthManager {
    constructor() {
        this.sessions = new Map();
        this.pendingStates = new Map();
        this.exchangeCodes = new Map();
        this.pairingCodes = new Map();
        this.profileClaimRequests = new Map();
        this.sessionRevocationListeners = new Set();
        this.sessionStoreLoaded = this.loadSessions();
        this.sessionStoreReady = this.sessionStoreLoaded;
        this.sessionsDirty = false;
        this.cleanupTimer = setInterval(() => this.cleanupExpired(), 60_000);
        this.cleanupTimer.unref?.();
    }

    loadSessions() {
        try {
            const data = JSON.parse(fs.readFileSync(SESSIONS_FILE, 'utf8'));
            if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid session store format');
            for (const [token, session] of Object.entries(data)) {
                // Older entries keyed by bearer tokens are ignored; new persisted keys are SHA-256 digests.
                if (/^[a-f0-9]{64}$/i.test(token) && session?.expiresAt && new Date(session.expiresAt).getTime() > Date.now()) {
                    this.sessions.set(token, session);
                }
            }
            return true;
        } catch (error) {
            if (error.code === 'ENOENT') return true;
            logger.error('[DesktopAuth] Failed to load sessions:', error.message);
            return false;
        }
    }

    isReady() {
        return this.sessionStoreReady;
    }

    persistSessions() {
        const temporaryPath = `${SESSIONS_FILE}.${crypto.randomUUID()}.tmp`;
        try {
            if (!this.sessionStoreLoaded) throw new Error('Session store needs recovery');
            fs.mkdirSync(dataDir, { recursive: true });
            const serialized = Object.fromEntries(this.sessions.entries());
            fs.writeFileSync(temporaryPath, JSON.stringify(serialized), { encoding: 'utf8', mode: 0o600, flag: 'wx', flush: true });
            fs.renameSync(temporaryPath, SESSIONS_FILE);
            this.sessionsDirty = false;
            this.sessionStoreReady = true;
        } catch (cause) {
            this.sessionsDirty = true;
            this.sessionStoreReady = false;
            logger.error('[DesktopAuth] Failed to persist sessions:', cause.code || cause.message);
            const error = new Error('Session store unavailable', { cause });
            error.code = 'session_store_unavailable';
            throw error;
        } finally {
            try { fs.unlinkSync(temporaryPath); } catch (_) {}
        }
    }

    cleanupExpired() {
        const now = Date.now();
        let sessionsChanged = false;
        for (const [sessionKey, session] of this.sessions) {
            if (!(Date.parse(session.expiresAt) > now)) {
                this.removeSession(sessionKey);
                sessionsChanged = true;
            }
        }
        for (const entries of [this.pendingStates, this.exchangeCodes, this.pairingCodes, this.profileClaimRequests]) {
            for (const [code, item] of entries) if (item.expiresAt <= now) entries.delete(code);
        }
        if (sessionsChanged || (this.sessionStoreLoaded && this.sessionsDirty)) {
            try { this.persistSessions(); } catch (_) {}
        }
    }

    removeSession(sessionKey) {
        const session = this.sessions.get(sessionKey);
        if (!session) return false;
        this.sessions.delete(sessionKey);
        this.notifySessionRevoked({ userId: session.userId, sessionKey, all: false });
        return true;
    }

    createSession(userId, provider, providerSubject, details = {}) {
        let actualSubject = providerSubject;
        let actualDetails = details;
        if (typeof providerSubject === 'object' && providerSubject !== null) {
            actualDetails = providerSubject;
            actualSubject = actualDetails.providerSubject || actualDetails.email || userId;
        }
        const token = `tt_sess_${crypto.randomBytes(32).toString('hex')}`;
        const session = {
            userId,
            provider,
            providerSubject: String(actualSubject || ''),
            displayName: actualDetails.displayName || 'Traveler',
            avatarUrl: actualDetails.avatarUrl || null,
            createdAt: new Date().toISOString(),
            expiresAt: new Date(Date.now() + SESSION_TTL_MS).toISOString()
        };
        if (actualDetails.deviceId) session.deviceId = actualDetails.deviceId;
        const sessionKey = this.hashToken(token);
        this.sessions.set(sessionKey, session);
        try {
            this.persistSessions();
        } catch (error) {
            this.sessions.delete(sessionKey);
            throw error;
        }
        return { token, session, ...session };
    }

    refreshSession(token) {
        const session = this.validateSession(token);
        if (!session) return null;
        const previousExpiry = session.expiresAt;
        session.expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();
        try {
            this.persistSessions();
        } catch (error) {
            session.expiresAt = previousExpiry;
            throw error;
        }
        return session;
    }

    validateSession(token) {
        if (!token) return null;
        const key = this.hashToken(token);
        const session = this.sessions.get(key);
        if (!session) return null;
        if (!(Date.parse(session.expiresAt) > Date.now())) {
            this.removeSession(key);
            try { this.persistSessions(); } catch (_) {}
            return null;
        }
        return session;
    }

    authenticateRequest(request) {
        const token = security.getSessionToken(request);
        const session = this.validateSession(token);
        return session ? { ...session, token, isOwner: security.isOwner(session) } : null;
    }

    revokeSession(token) {
        const removed = this.removeSession(this.hashToken(token));
        if (removed || this.sessionsDirty) this.persistSessions();
        return removed;
    }

    onSessionsRevoked(listener) {
        this.sessionRevocationListeners.add(listener);
        return () => this.sessionRevocationListeners.delete(listener);
    }

    notifySessionRevoked(event) {
        for (const listener of this.sessionRevocationListeners) {
            try { listener(event); } catch (_) {}
        }
    }

    revokeUserSessions(userId) {
        let changed = false;
        for (const [token, session] of this.sessions) {
            if (session.userId === userId) {
                this.sessions.delete(token);
                changed = true;
            }
        }
        for (const [requestId, request] of this.profileClaimRequests) {
            if (request.userId === userId) this.profileClaimRequests.delete(requestId);
        }
        if (changed) this.notifySessionRevoked({ userId, all: true });
        if (changed) this.persistSessions();
    }

    generateUserId(provider, providerSubject) {
        const subject = String(providerSubject || '').trim();
        const identitySecret = process.env.TELETERM_IDENTITY_SECRET || config.JWT_SECRET;
        const hash = crypto.createHmac('sha256', identitySecret).update(`${provider}:${subject}`).digest('hex').slice(0, 24);
        return `tt_usr_${provider}_${hash}`;
    }

    hashToken(token) {
        return crypto.createHash('sha256').update(String(token || '')).digest('hex');
    }

    createExchangeCode(token) {
        const code = security.randomCode(24);
        this.exchangeCodes.set(code, { token, expiresAt: Date.now() + SHORT_CODE_TTL_MS });
        return code;
    }

    exchangeCode(code) {
        const item = this.exchangeCodes.get(code);
        this.exchangeCodes.delete(code);
        if (!item || item.expiresAt <= Date.now() || !this.validateSession(item.token)) return null;
        return item.token;
    }

    getPairingIssuer(session) {
        const issuer = this.validateSession(session?.token);
        if (!issuer || issuer.deviceId || !security.isOwner(issuer)) return null;
        return issuer;
    }

    createPairingCode(session) {
        if (!this.getPairingIssuer(session)) return null;
        const code = security.randomCode(24);
        this.pairingCodes.set(code, {
            issuerKey: this.hashToken(session.token),
            expiresAt: Date.now() + SHORT_CODE_TTL_MS
        });
        return code;
    }

    redeemPairingCode(code) {
        const pairing = this.pairingCodes.get(code);
        this.pairingCodes.delete(code);
        if (!pairing || pairing.expiresAt <= Date.now()) return null;
        const issuer = this.sessions.get(pairing.issuerKey);
        if (!issuer || !(Date.parse(issuer.expiresAt) > Date.now()) || !security.isOwner(issuer)) return null;
        return this.createSession(issuer.userId, issuer.provider, issuer.providerSubject, {
            displayName: issuer.displayName,
            avatarUrl: issuer.avatarUrl,
            deviceId: security.randomCode(18)
        });
    }

    listPairedDevices(issuer) {
        return Array.from(this.sessions.values())
            .filter(session => session.deviceId && session.userId === issuer.userId && Date.parse(session.expiresAt) > Date.now())
            .map(session => ({ id: session.deviceId, createdAt: session.createdAt, expiresAt: session.expiresAt }));
    }

    revokePairedDevice(issuer, deviceId) {
        for (const [sessionKey, session] of this.sessions) {
            if (session.userId === issuer.userId && session.deviceId === deviceId) {
                this.removeSession(sessionKey);
                this.persistSessions();
                return true;
            }
        }
        if (this.sessionsDirty) this.persistSessions();
        return false;
    }

    requestProfileClaim(session, legacyProfileId) {
        if (!session?.userId || typeof legacyProfileId !== 'string' || legacyProfileId.length > 120 || legacyProfileId === session.userId) {
            return { success: false, error: 'invalid_profile_claim' };
        }
        const legacy = profileRepo.get(legacyProfileId);
        if (!legacy || legacy.verifiedAccount) return { success: false, error: 'profile_claim_not_available' };
        const existing = Array.from(this.profileClaimRequests.values()).find(item => item.userId === session.userId && item.legacyProfileId === legacyProfileId);
        if (existing) return { success: true, requestId: existing.id, pending: true };
        const id = security.randomCode(18);
        this.profileClaimRequests.set(id, {
            id,
            userId: session.userId,
            provider: session.provider,
            legacyProfileId,
            requestedAt: new Date().toISOString(),
            expiresAt: Date.now() + 30 * 24 * 60 * 60 * 1000
        });
        return { success: true, requestId: id, pending: true };
    }

    listProfileClaimRequests() {
        return Array.from(this.profileClaimRequests.values(), request => ({
            id: request.id,
            userId: request.userId,
            provider: request.provider,
            legacyProfileId: request.legacyProfileId,
            requestedAt: request.requestedAt
        }));
    }

    approveProfileClaim(requestId) {
        const request = this.profileClaimRequests.get(requestId);
        if (!request) return { success: false, error: 'claim_request_not_found' };
        const result = profileRepo.claimLegacyProfile(request.legacyProfileId, request.userId, request.provider);
        if (result.success) this.profileClaimRequests.delete(requestId);
        return result;
    }

    rejectProfileClaim(requestId) {
        return this.profileClaimRequests.delete(requestId);
    }

    getOrCreateLocalOwnerSession(request, response) {
        if (security.getServerMode() === 'game' || !security.isDirectLocalhost(request)) return null;

        const existing = this.authenticateRequest(request);
        if (existing && existing.isOwner) {
            return existing;
        }

        const localOwnerUserId = 'tt_usr_local_owner';
        profileRepo.getOrCreate(localOwnerUserId, { displayName: 'Host Owner' });
        const { token, session } = this.createSession(
            localOwnerUserId,
            'local',
            'host_developer',
            { displayName: 'Host Owner' }
        );

        if (response && !response.headersSent && typeof response.setHeader === 'function') {
            setSessionCookie(request, response, token);
        }

        return {
            ...session,
            token,
            isOwner: true
        };
    }
}

const authManager = new DesktopAuthManager();

function sessionCookieOptions(request) {
    const secure = security.isSecureRequest(request) ||
        (!security.isDirectLocalhost(request) && /^https:\/\//i.test(process.env.TELETERM_PUBLIC_ORIGIN || ''));
    return { secure };
}

function setSessionCookie(request, response, token) {
    const options = sessionCookieOptions(request);
    response.setHeader('Set-Cookie', `teleterm_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}${options.secure ? '; Secure' : ''}`);
}

function clearSessionCookie(request, response) {
    const options = sessionCookieOptions(request);
    response.setHeader('Set-Cookie', `teleterm_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${options.secure ? '; Secure' : ''}`);
}

function safeDisplayName(value, fallback) {
    const name = String(value || fallback || 'Traveler').replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 30);
    return name || 'Traveler';
}

function getRedirectUri(request, client) {
    if (client === 'desktop') return `http://127.0.0.1:${config.PORT}/api/auth/desktop/callback`;
    const configuredOrigin = process.env.TELETERM_PUBLIC_ORIGIN;
    if (configuredOrigin) {
        const parsed = new URL(configuredOrigin);
        if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password ||
            parsed.pathname !== '/' || parsed.search || parsed.hash) throw new Error('invalid_public_origin');
        return `${parsed.origin}/api/auth/desktop/callback`;
    }
    if (!security.isDirectLocalhost(request)) throw new Error('public_origin_required');
    return `http://${request.headers.host}/api/auth/desktop/callback`;
}

function oauthCredentials(provider) {
    const clientId = process.env[provider === 'google' ? 'GOOGLE_CLIENT_ID' : 'GITHUB_CLIENT_ID'];
    const clientSecret = process.env[provider === 'google' ? 'GOOGLE_CLIENT_SECRET' : 'GITHUB_CLIENT_SECRET'];
    if (!clientId || !clientSecret || /teleterm.*(dev|oauth)/i.test(clientId)) return null;
    return { clientId, clientSecret };
}

function getAvailableOAuthProviders(request) {
    try { getRedirectUri(request, 'web'); }
    catch (_) { return []; }
    return ['google', 'github'].filter(provider => oauthCredentials(provider));
}

async function fetchJson(url, options) {
    const response = await fetch(url, options);
    const payload = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(`oauth_provider_error_${response.status}`);
    return payload;
}

async function verifyProviderIdentity(provider, code, redirectUri) {
    const credentials = oauthCredentials(provider);
    if (!credentials) throw new Error('oauth_provider_unconfigured');

    if (provider === 'google') {
        const form = new URLSearchParams({
            code,
            client_id: credentials.clientId,
            client_secret: credentials.clientSecret,
            redirect_uri: redirectUri,
            grant_type: 'authorization_code'
        });
        const token = await fetchJson('https://oauth2.googleapis.com/token', {
            method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: form
        });
        if (!token.access_token) throw new Error('oauth_identity_unverified');
        const identity = await fetchJson('https://openidconnect.googleapis.com/v1/userinfo', {
            headers: { Authorization: `Bearer ${token.access_token}` }
        });
        if (!identity.sub || identity.email_verified !== true) throw new Error('oauth_identity_unverified');
        return { subject: String(identity.sub), email: identity.email || null, displayName: identity.name, avatarUrl: identity.picture || null };
    }

    const tokenData = await fetchJson('https://github.com/login/oauth/access_token', {
        method: 'POST',
        headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
        body: JSON.stringify({ client_id: credentials.clientId, client_secret: credentials.clientSecret, code, redirect_uri: redirectUri })
    });
    if (!tokenData.access_token) throw new Error('oauth_identity_unverified');
    const headers = { Authorization: `Bearer ${tokenData.access_token}`, Accept: 'application/vnd.github+json', 'X-GitHub-Api-Version': '2022-11-28' };
    const identity = await fetchJson('https://api.github.com/user', { headers });
    if (identity.id === undefined || identity.id === null) throw new Error('oauth_identity_unverified');
    let email = identity.email || null;
    if (!email) {
        const emails = await fetchJson('https://api.github.com/user/emails', { headers });
        const verified = Array.isArray(emails) && emails.find(item => item.primary && item.verified);
        if (verified) email = verified.email;
    }
    return { subject: String(identity.id), email, displayName: identity.name || identity.login, avatarUrl: identity.avatar_url || null };
}

router.use((request, response, next) => {
    response.setHeader('Cache-Control', 'no-store');
    next();
});

router.get('/session', (request, response) => {
    const providedToken = security.getSessionToken(request);
    let session = authManager.authenticateRequest(request);
    if (!session && !providedToken && security.isDirectLocalhost(request)) {
        session = authManager.getOrCreateLocalOwnerSession(request, response);
    }
    if (!session) return response.status(401).json({ success: false, authenticated: false, error: 'invalid_or_expired_session' });
    const profile = profileRepo.getOrCreate(session.userId, { displayName: session.displayName, avatarUrl: session.avatarUrl });
    return response.json({
        success: true,
        authenticated: true,
        role: session.isOwner ? 'owner' : 'player',
        account: { id: session.userId, provider: session.provider, displayName: session.displayName },
        profile: security.publicProfile(profile)
    });
});

router.post('/logout', (request, response) => {
    const token = security.getSessionToken(request) || request.body?.token;
    if (token) authManager.revokeSession(token);
    clearSessionCookie(request, response);
    return response.json({ success: true });
});

router.post('/guest', authRateLimit, (request, response) => {
    if (request.body?.username !== undefined && typeof request.body.username !== 'string') {
        return response.status(400).json({ success: false, error: 'invalid_username' });
    }
    const username = safeDisplayName(request.body?.username, 'Traveler');
    const guestSeed = crypto.randomBytes(8).toString('hex');
    const userId = authManager.generateUserId('guest', guestSeed);
    let issued;
    let profile;
    try {
        profile = profileRepo.transaction(() => {
            const guestProfile = profileRepo.getOrCreate(userId, { displayName: username, username, presetId: 'sakura_alice' });
            issued = authManager.createSession(userId, 'guest', guestSeed, { displayName: username });
            return guestProfile;
        });
    } catch (error) {
        if (issued) {
            try { authManager.revokeSession(issued.token); } catch (_) {}
        }
        throw error;
    }
    const { token, session } = issued;
    setSessionCookie(request, response, token);
    return response.json({
        success: true,
        token,
        session,
        profile: security.publicProfile(profile)
    });
});

router.post('/refresh', authRateLimit, (request, response) => {
    const token = security.getSessionToken(request) || request.body?.token;
    if (!token) return response.status(400).json({ success: false, error: 'token_required' });
    const session = authManager.refreshSession(token);
    if (!session) return response.status(401).json({ success: false, error: 'invalid_or_expired_session' });
    return response.json({ success: true, session });
});

router.delete('/account', authRateLimit, (request, response) => {
    const session = authManager.authenticateRequest(request);
    if (!session) return response.status(401).json({ success: false, error: 'authentication_required' });
    const profile = profileRepo.get(session.userId);
    if (profile && !profileRepo.delete(session.userId)) {
        return response.status(503).json({ success: false, error: 'profile_store_unavailable' });
    }
    if (profile?.customModelUrl) {
        const modelRoot = path.resolve(process.env.TELETERM_USER_DATA_PATH
            ? path.join(process.env.TELETERM_USER_DATA_PATH, 'models', 'custom')
            : path.join(__dirname, '../../../public/models/custom'));
        const modelPath = path.resolve(modelRoot, path.basename(profile.customModelUrl));
        if (modelPath.startsWith(`${modelRoot}${path.sep}`)) {
            try { fs.rmSync(modelPath, { force: true }); } catch (error) { logger.warn('[DesktopAuth] Could not remove account avatar:', error.message); }
        }
    }
    chatService.deleteUserHistory(session.userId);
    try { require('../progression/xp-service').deleteUserData(session.userId); } catch (_) {}
    try { require('../progression/quest-service').deleteUserState(session.userId); } catch (_) {}
    try {
        const realtimeGateway = require('../realtime/gateway');
        const player = realtimeGateway.removePlayer(session.userId);
        if (player?.ws?.readyState === 1) player.ws.close(4401, 'account deleted');
    } catch (_) {}
    authManager.revokeUserSessions(session.userId);
    clearSessionCookie(request, response);
    return response.json({ success: true });
});

router.post('/exchange', authRateLimit, (request, response) => {
    const { code } = request.body || {};
    if (typeof code !== 'string' || code.length > 200) return response.status(400).json({ success: false, error: 'invalid_exchange_code' });
    const token = authManager.exchangeCode(code);
    if (!token) return response.status(401).json({ success: false, error: 'exchange_code_expired' });
    setSessionCookie(request, response, token);
    return response.json({ success: true });
});

router.post('/pairing/redeem', authRateLimit, (request, response) => {
    const { code } = request.body || {};
    if (typeof code !== 'string' || code.length > 200) return response.status(400).json({ success: false, error: 'invalid_pairing_code' });
    const issued = authManager.redeemPairingCode(code);
    if (!issued) return response.status(401).json({ success: false, error: 'pairing_code_expired' });
    setSessionCookie(request, response, issued.token);
    return response.json({ success: true });
});

router.post('/pairing', authRateLimit, (request, response) => {
    const session = authManager.authenticateRequest(request);
    const code = authManager.createPairingCode(session);
    if (!code) return response.status(403).json({ success: false, error: 'pairing_admin_only' });
    return response.json({ success: true, code, expiresInSeconds: SHORT_CODE_TTL_MS / 1000 });
});

router.get('/pairing/devices', authRateLimit, (request, response) => {
    const issuer = authManager.getPairingIssuer(authManager.authenticateRequest(request));
    if (!issuer) return response.status(403).json({ success: false, error: 'pairing_admin_only' });
    return response.json({ success: true, devices: authManager.listPairedDevices(issuer) });
});

router.delete('/pairing/devices/:id', authRateLimit, (request, response) => {
    const issuer = authManager.getPairingIssuer(authManager.authenticateRequest(request));
    if (!issuer) return response.status(403).json({ success: false, error: 'pairing_admin_only' });
    if (!authManager.revokePairedDevice(issuer, request.params.id)) {
        return response.status(404).json({ success: false, error: 'device_not_found' });
    }
    return response.json({ success: true });
});

router.post('/profile-claim', authRateLimit, (request, response) => {
    const session = authManager.authenticateRequest(request);
    if (!session) return response.status(401).json({ success: false, error: 'authentication_required' });
    const result = authManager.requestProfileClaim(session, request.body?.legacyProfileId);
    return response.status(result.success ? 202 : 400).json(result);
});

router.get('/oauth/start', authRateLimit, (request, response) => {
    const provider = request.query.provider;
    const client = request.query.client === 'desktop' ? 'desktop' : 'web';
    if (!['google', 'github'].includes(provider)) return response.status(400).json({ success: false, error: 'invalid_provider' });
    const credentials = oauthCredentials(provider);
    if (!credentials) return response.status(503).json({ success: false, error: 'oauth_provider_unconfigured' });

    let redirectUri;
    try { redirectUri = getRedirectUri(request, client); }
    catch (error) { return response.status(503).json({ success: false, error: error.message }); }
    const state = security.randomCode(24);
    authManager.pendingStates.set(state, { provider, client, redirectUri, expiresAt: Date.now() + 10 * 60 * 1000 });
    const params = new URLSearchParams({ client_id: credentials.clientId, redirect_uri: redirectUri, state });
    const authUrl = provider === 'google'
        ? `https://accounts.google.com/o/oauth2/v2/auth?${new URLSearchParams({ ...Object.fromEntries(params), response_type: 'code', scope: 'openid profile email' })}`
        : `https://github.com/login/oauth/authorize?${new URLSearchParams({ ...Object.fromEntries(params), scope: 'read:user user:email' })}`;
    if (client === 'web') {
        const { secure } = sessionCookieOptions(request);
        response.setHeader('Set-Cookie', `teleterm_oauth_state=${encodeURIComponent(state)}; Path=/api/auth/desktop; HttpOnly; SameSite=Lax; Max-Age=600${secure ? '; Secure' : ''}`);
        return response.redirect(302, authUrl);
    }
    return response.json({ success: true, provider, state, authUrl, redirectUri });
});

router.get('/callback', authRateLimit, async (request, response) => {
    const { code, state, error } = request.query;
    const pending = typeof state === 'string' ? authManager.pendingStates.get(state) : null;
    if (typeof state === 'string') authManager.pendingStates.delete(state);
    const browserState = security.parseCookies(request.headers.cookie).teleterm_oauth_state;
    const clearStateCookie = 'teleterm_oauth_state=; Path=/api/auth/desktop; HttpOnly; SameSite=Lax; Max-Age=0';
    if (pending?.client === 'web' && browserState !== state) {
        response.setHeader('Set-Cookie', clearStateCookie);
        return response.status(401).send('Yêu cầu đăng nhập không hợp lệ. Vui lòng bắt đầu lại từ TeleTerm.');
    }
    if (error || !pending || pending.expiresAt <= Date.now() || !code) {
        if (pending?.client === 'web') response.setHeader('Set-Cookie', clearStateCookie);
        return response.status(401).send('Đăng nhập không thành công. Vui lòng quay lại TeleTerm và thử lại.');
    }

    try {
        const identity = await verifyProviderIdentity(pending.provider, String(code), pending.redirectUri);
        const userId = authManager.generateUserId(pending.provider, identity.subject);
        const displayName = safeDisplayName(identity.displayName, identity.email?.split('@')[0]);
        const profile = profileRepo.getOrCreate(userId, { username: displayName, displayName, avatarUrl: identity.avatarUrl, presetId: 'sakura_alice' });
        profile.verifiedAccount = true;
        profile.authProvider = pending.provider;
        profile.displayName = displayName;
        profile.username = displayName;
        if (identity.avatarUrl && !profile.avatarUrl) { profile.avatarUrl = identity.avatarUrl; profileRepo.save(profile); }
        else profileRepo.save(profile);
        const { token, session } = authManager.createSession(userId, pending.provider, identity.subject, { email: identity.email, displayName, avatarUrl: identity.avatarUrl });

        response.setHeader('Referrer-Policy', 'no-referrer');
        if (pending.client === 'desktop') {
            const exchangeCode = authManager.createExchangeCode(token);
            const deepLink = `teleterm://auth/callback?code=${encodeURIComponent(exchangeCode)}&state=${encodeURIComponent(state)}`;
            return response.type('html').send(`<!doctype html><meta charset="utf-8"><title>TeleTerm sign in</title><p>Đăng nhập thành công. Đang quay lại TeleTerm…</p><a href="${deepLink}">Mở TeleTerm</a><script>location.href=${JSON.stringify(deepLink)}</script>`);
        }

        response.setHeader('Set-Cookie', [clearStateCookie, `teleterm_session=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(SESSION_TTL_MS / 1000)}${sessionCookieOptions(request).secure ? '; Secure' : ''}`]);
        response.setHeader('Content-Security-Policy', "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; base-uri 'none'; frame-ancestors 'none'");
        return response.type('html').send(`<!doctype html><meta charset="utf-8"><title>TeleTerm sign in</title><p>Đăng nhập thành công. Bạn có thể đóng cửa sổ này.</p><script>if(window.opener){window.opener.postMessage({type:'teleterm_auth_success'},location.origin)}setTimeout(()=>window.close(),800)</script>`);
    } catch (cause) {
        if (['profile_store_unavailable', 'session_store_unavailable'].includes(cause.code)) {
            return response.status(503).json({ success: false, error: cause.code });
        }
        logger.warn('[DesktopAuth] OAuth callback rejected:', cause.message);
        return response.status(401).send('Không thể xác minh tài khoản OAuth. Vui lòng thử lại.');
    }
});

module.exports = { router, authManager, security, setSessionCookie, clearSessionCookie, getAvailableOAuthProviders };
