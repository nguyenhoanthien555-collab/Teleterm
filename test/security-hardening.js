'use strict';

const assert = require('node:assert/strict');
const security = require('../src/server/auth/security');

process.env.TELETERM_SERVER_MODE = 'host';
delete process.env.TELETERM_PUBLIC_ORIGIN;
delete process.env.TELETERM_ALLOWED_ORIGINS;
delete process.env.TELETERM_TRUSTED_PROXY;
delete process.env.TELETERM_TRUSTED_PROXY_ADDRESS;

assert.equal(security.parseCookies('a=1; teleterm_session=abc%2B123').teleterm_session, 'abc+123');
assert.equal(security.getSessionToken({ headers: { cookie: 'teleterm_session=from-cookie' } }), 'from-cookie');
assert.equal(security.getSessionToken({ headers: { authorization: 'Bearer from-header', cookie: 'teleterm_session=from-cookie' } }), 'from-header');
assert.equal(security.getSessionToken({ headers: { 'x-session-token': 'legacy', cookie: '' } }), null);

assert.equal(security.isOwner({ provider: 'google', providerSubject: 'owner-sub' }, 'google:owner-sub'), true);
assert.equal(security.isOwner({ provider: 'google', providerSubject: 'other-sub' }, 'google:owner-sub'), false);
assert.equal(security.isOwner({ provider: 'guest', providerSubject: 'owner-sub' }, 'google:owner-sub'), false);
assert.equal(security.isOwner({ provider: 'guest', providerSubject: 'owner-sub' }, 'guest:owner-sub'), false);

assert.equal(security.originAllowed({
    headers: { origin: 'https://game.example', host: 'game.example', 'x-forwarded-proto': 'https' },
    socket: {}
}), false);
assert.equal(security.originAllowed({
    headers: { origin: 'https://attacker.example', host: 'game.example', 'x-forwarded-proto': 'https' },
    socket: {}
}), false);
assert.equal(security.originAllowed({ headers: { origin: 'null', host: 'game.example' }, socket: {} }), false);

const localProxy = {
    headers: { origin: 'https://game.example', host: 'game.example', 'x-forwarded-proto': 'https', 'cf-connecting-ip': '198.51.100.12' },
    socket: { remoteAddress: '127.0.0.1' }
};
assert.equal(security.clientAddress(localProxy), '127.0.0.1');
assert.equal(security.isDirectLocalhost(localProxy), false);
process.env.TELETERM_TRUSTED_PROXY = 'cloudflare';
assert.equal(security.originAllowed(localProxy), true);
assert.equal(security.clientAddress(localProxy), '198.51.100.12');
assert.equal(security.clientAddress({ ...localProxy, socket: { remoteAddress: '192.0.2.1' } }), '192.0.2.1');
process.env.TELETERM_TRUSTED_PROXY_ADDRESS = '192.0.2.1';
assert.equal(security.clientAddress(localProxy), '127.0.0.1');
assert.equal(security.clientAddress({ ...localProxy, socket: { remoteAddress: '::ffff:192.0.2.1' } }), '198.51.100.12');
delete process.env.TELETERM_TRUSTED_PROXY_ADDRESS;
process.env.TELETERM_PUBLIC_ORIGIN = 'https://game.example';
assert.equal(security.originAllowed(localProxy), true);
assert.equal(security.originAllowed({ ...localProxy, headers: { ...localProxy.headers, origin: 'https://other.example', host: 'other.example' } }), false);
assert.equal(security.originAllowed({ headers: { origin: 'http://localhost:4000', host: 'localhost:4000' }, socket: { remoteAddress: '127.0.0.1' } }), true);
assert.equal(security.isDirectLocalhost({
    headers: { origin: 'https://game.example', host: 'localhost:4000' },
    socket: { remoteAddress: '127.0.0.1' }
}), false);
assert.equal(security.isDirectLocalhost({
    headers: { 'sec-fetch-site': 'cross-site', host: 'localhost:4000' },
    socket: { remoteAddress: '127.0.0.1' }
}), false);

process.env.TELETERM_SERVER_MODE = 'game';
assert.equal(security.isOwner({ provider: 'google', providerSubject: 'owner-sub' }, 'google:owner-sub'), false);
assert.equal(security.isOwner({ provider: 'local', providerSubject: 'host_developer' }), false);

const profile = security.publicProfile({ id: 'player', displayName: 'Player', email: 'private@example.test', providerSubject: 'private-sub', stats: { commands: 2 } });
assert.deepEqual(profile, { id: 'player', displayName: 'Player' });

const rateLimit = security.createRateLimiter({ windowMs: 60_000, max: 1 });
const request = { socket: { remoteAddress: '198.51.100.12' }, headers: {} };
let statusCode = 200;
const response = {
    setHeader() {},
    status(value) { statusCode = value; return this; },
    json() { return this; }
};
let continued = false;
rateLimit(request, response, () => { continued = true; });
assert.equal(continued, true);
continued = false;
rateLimit(request, response, () => { continued = true; });
assert.equal(continued, false);
assert.equal(statusCode, 429);

console.log('security-hardening checks passed');
