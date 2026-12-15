'use strict';

const crypto = require('crypto');
const net = require('net');

function getServerMode() {
    const mode = process.env.TELETERM_SERVER_MODE || 'host';
    if (mode !== 'host' && mode !== 'game') throw new Error('TELETERM_SERVER_MODE must be host or game');
    return mode;
}

function isLoopbackAddress(address) {
    return address === '127.0.0.1' || address === '::1' || address === '::ffff:127.0.0.1';
}

function isTrustedProxy(request) {
    if (process.env.TELETERM_TRUSTED_PROXY !== 'cloudflare') return false;
    const address = request.socket?.remoteAddress;
    const configured = process.env.TELETERM_TRUSTED_PROXY_ADDRESS?.trim();
    if (!configured) return isLoopbackAddress(address);
    if (!net.isIP(configured)) return false;
    return address === configured || (net.isIPv4(configured) && address === `::ffff:${configured}`);
}

function isSecureRequest(request) {
    return Boolean(request.socket?.encrypted || (isTrustedProxy(request) &&
        String(request.headers?.['x-forwarded-proto'] || '').split(',')[0].trim() === 'https'));
}

function clientAddress(request) {
    const proxied = isTrustedProxy(request) ? String(request.headers?.['cf-connecting-ip'] || '').trim() : '';
    return net.isIP(proxied) ? proxied : request.socket?.remoteAddress || 'unknown';
}

function parseCookies(header = '') {
    const cookies = Object.create(null);
    for (const entry of String(header).split(';')) {
        const separator = entry.indexOf('=');
        if (separator < 1) continue;
        const key = entry.slice(0, separator).trim();
        try { cookies[key] = decodeURIComponent(entry.slice(separator + 1).trim()); } catch (_) {}
    }
    return cookies;
}

function getSessionToken(request) {
    const authorization = request.headers?.authorization || '';
    const bearer = authorization.match(/^Bearer\s+(.+)$/i);
    if (bearer) return bearer[1].trim();
    return parseCookies(request.headers?.cookie).teleterm_session || null;
}

function isOwner(session, ownerIds = process.env.TELETERM_OWNER_IDS || '') {
    if (getServerMode() === 'game' || !session?.provider || !session.providerSubject) return false;
    if (session.provider === 'local') return session.providerSubject === 'host_developer';
    if (!['github', 'google'].includes(session.provider)) return false;
    const identity = `${session.provider}:${session.providerSubject}`;
    return ownerIds.split(',').map(value => value.trim()).filter(Boolean).includes(identity);
}

function originAllowed(request) {
    const origin = request.headers?.origin;
    if (!origin) return true;
    let parsed;
    try { parsed = new URL(origin); } catch (_) { return false; }
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password || parsed.pathname !== '/' || parsed.search || parsed.hash) return false;
    const allowlist = [process.env.TELETERM_PUBLIC_ORIGIN, process.env.TELETERM_ALLOWED_ORIGINS]
        .filter(Boolean).join(',')
        .split(',').map(value => value.trim()).filter(Boolean);
    if (allowlist.some(value => value.replace(/\/$/, '') === parsed.origin)) return true;
    if (allowlist.length && !isDirectLocalhost(request)) return false;
    const host = request.headers?.host;
    const protocol = isSecureRequest(request) ? 'https:' : 'http:';
    return Boolean(host && parsed.host.toLowerCase() === host.toLowerCase() && parsed.protocol === protocol);
}

function createRateLimiter({ windowMs = 60_000, max = 30 } = {}) {
    const buckets = new Map();
    return function rateLimit(request, response, next) {
        const key = request.authSession?.userId ? `user:${request.authSession.userId}` : `ip:${clientAddress(request)}`;
        const now = Date.now();
        let bucket = buckets.get(key);
        if (!bucket || bucket.resetAt <= now) bucket = { count: 0, resetAt: now + windowMs };
        bucket.count += 1;
        buckets.set(key, bucket);
        if (buckets.size > 5000) {
            for (const [entry, state] of buckets) if (state.resetAt <= now) buckets.delete(entry);
        }
        if (bucket.count > max) {
            response.setHeader('Retry-After', String(Math.max(1, Math.ceil((bucket.resetAt - now) / 1000))));
            return response.status(429).json({ success: false, error: 'rate_limit_exceeded' });
        }
        return next();
    };
}

function publicProfile(profile) {
    if (!profile) return null;
    const fields = ['id', 'username', 'displayName', 'avatarUrl', 'presetId', 'customColors', 'customModelUrl', 'level', 'totalXp', 'currentLevelXp', 'title'];
    const result = Object.fromEntries(fields.filter(key => profile[key] !== undefined).map(key => [key, profile[key]]));
    if (result.customColors && typeof result.customColors === 'object' && !Array.isArray(result.customColors)) {
        result.customColors = Object.fromEntries(['hair', 'eyes', 'outfit', 'aura']
            .filter(key => typeof result.customColors[key] === 'string' && /^#[0-9a-f]{6}$/i.test(result.customColors[key]))
            .map(key => [key, result.customColors[key]]));
    } else if (result.customColors !== undefined) {
        delete result.customColors;
    }
    return result;
}

function isDirectLocalhost(request) {
    if (!request) return false;
    if (!isLoopbackAddress(request.socket?.remoteAddress)) return false;

    const headers = Object.keys(request.headers || {});
    if (headers.some(name => name.startsWith('x-forwarded-') ||
        ['forwarded', 'x-real-ip', 'cf-connecting-ip', 'cf-ray'].includes(name))) {
        return false;
    }

    const fetchSite = request.headers?.['sec-fetch-site'];
    if (fetchSite && !['same-origin', 'none'].includes(fetchSite)) return false;

    const host = String(request.headers?.host || '').toLowerCase();
    if (!/^(?:localhost|127\.0\.0\.1|\[::1\])(?::\d+)?$/.test(host)) return false;
    const originHeader = request.headers?.origin;
    const referringUrl = originHeader || request.headers?.referer;
    if (!referringUrl) return true;
    try {
        const localOrigin = new URL(`${request.socket?.encrypted ? 'https' : 'http'}://${host}`).origin;
        return new URL(referringUrl).origin === localOrigin;
    } catch (_) {
        return false;
    }
}

function randomCode(bytes = 32) {
    return crypto.randomBytes(bytes).toString('base64url');
}

module.exports = {
    clientAddress,
    createRateLimiter,
    getServerMode,
    getSessionToken,
    isDirectLocalhost,
    isOwner,
    isSecureRequest,
    originAllowed,
    parseCookies,
    publicProfile,
    randomCode
};
