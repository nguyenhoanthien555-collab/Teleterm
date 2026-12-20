'use strict';

const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { realpathSync } = require('node:fs');
const fs = require('node:fs/promises');
const os = require('node:os');
const path = require('node:path');
const { test } = require('node:test');
const WebSocket = require('ws');

const serverEntry = path.resolve(__dirname, '../src/server/index.js');

async function startFixture(t, mode, { corruptProfiles = false } = {}) {
    const tempRoot = realpathSync.native(os.tmpdir());
    const directory = await fs.mkdtemp(path.join(tempRoot, 'teleterm-access-test-'));
    if (corruptProfiles) {
        await fs.writeFile(path.join(directory, '.dev_metaverse_profiles.json'), '{');
    }
    const script = `
        const { server, startServer } = require(${JSON.stringify(serverEntry)});
        if (process.env.TELETERM_SERVER_MODE === 'game') {
            startServer().then(() => process.send(server.address().port));
        } else {
            server.listen(0, '127.0.0.1', () => process.send(server.address().port));
        }
        process.on('message', message => {
            const now = Date.now() + message.advanceBy;
            Date.now = () => now;
            process.send('clock_advanced');
        });
    `;
    const child = spawn(process.execPath, ['-e', script], {
        cwd: directory,
        stdio: ['ignore', 'ignore', 'inherit', 'ipc'],
        env: {
            ...process.env,
            NODE_ENV: 'production',
            HOST: '127.0.0.1',
            PORT: '0',
            HOME: directory,
            USERPROFILE: directory,
            APPDATA: directory,
            LOCALAPPDATA: directory,
            TELETERM_USER_DATA_PATH: directory,
            TELETERM_SERVER_MODE: mode,
            TELETERM_BUILD_ID: 'local-access-test',
            TELETERM_ALLOWED_ORIGINS: '',
            TELETERM_PUBLIC_ORIGIN: '',
            TELETERM_TRUSTED_PROXY: '',
            TELETERM_OWNER_IDS: '',
            JWT_SECRET: 'local-test-identity-secret'
        }
    });
    const exited = once(child, 'exit');
    t.after(async () => {
        child.kill();
        await exited;
        if (path.dirname(directory) === tempRoot && path.basename(directory).startsWith('teleterm-access-test-')) {
            await fs.rm(directory, { recursive: true, force: true, maxRetries: 8, retryDelay: 100 });
        }
    });
    const port = await Promise.race([
        once(child, 'message').then(([message]) => message),
        exited.then(([code]) => { throw new Error(`Fixture exited before listening (${code})`); })
    ]);
    const origin = `http://127.0.0.1:${port}`;
    return {
        request: (route, options) => fetch(origin + route, { ...options, signal: AbortSignal.timeout(4000) }),
        async advanceClock(advanceBy) {
            const updated = once(child, 'message');
            child.send({ advanceBy });
            assert.equal((await updated)[0], 'clock_advanced');
        },
        openSocket(route, headers, requestOrigin = origin) {
            const socket = new WebSocket(`ws://127.0.0.1:${port}${route}`, { headers, origin: requestOrigin, handshakeTimeout: 4000 });
            t.after(() => socket.terminate());
            return new Promise((resolve, reject) => {
                socket.once('open', () => resolve({ socket }));
                socket.once('unexpected-response', (request, response) => {
                    resolve({ status: response.statusCode });
                    response.resume();
                    request.destroy();
                });
                socket.once('error', reject);
            });
        },
        origin
    };
}

function authHeaders(cookie, origin) {
    const headers = { Cookie: cookie };
    if (origin) headers.Origin = origin;
    return headers;
}

function testCookie(response) {
    return response.headers.get('set-cookie').split(';')[0];
}

function post(headers, body = {}) {
    return { method: 'POST', headers: { ...headers, 'Content-Type': 'application/json' }, body: JSON.stringify(body) };
}

async function worldPacket(socket, type, request) {
    const delivered = new Promise((resolve, reject) => {
        const timer = setTimeout(() => {
            socket.off('message', receive);
            reject(new Error(`Timed out waiting for world packet ${type}`));
        }, 3000);
        function receive(message) {
            const packet = JSON.parse(message);
            if (packet.type !== type) return;
            clearTimeout(timer);
            socket.off('message', receive);
            resolve(packet);
        }
        socket.on('message', receive);
    });
    if (request) socket.send(JSON.stringify(request));
    return delivered;
}

test('public game supports authenticated play and blocks host capabilities', { timeout: 15000 }, async t => {
    const { request, openSocket, origin } = await startFixture(t, 'game');
    assert.deepEqual(await (await request('/api/health')).json(), { ok: true });
    const version = await (await request('/api/version')).json();
    assert.equal(version.buildId, 'local-access-test');
    assert.equal(version.serverMode, 'game');
    assert.equal((await request('/api/auth/desktop/session')).status, 401);
    assert.equal((await openSocket('/ws/world')).status, 401);

    const guest = await request('/api/auth/desktop/guest', post({ Origin: origin }, { username: 'Game Tester' }));
    assert.equal(guest.status, 200);
    const headers = authHeaders(testCookie(guest), origin);
    const session = await (await request('/api/auth/desktop/session', { headers })).json();
    assert.equal(session.role, 'player');
    assert.equal(session.profile.displayName, 'Game Tester');
    assert.equal((await request('/api/dev/inventory', { headers })).status, 200);
    assert.equal((await request('/api/quests/state', { headers })).status, 200);

    for (const route of ['/api/sessions', '/api/ade/workspace', '/api/clipboard', '/api/files/browse', '/api/agents/detected', '/api/logs', '/ade.html', '/proxy/4000', '/qr']) {
        assert.equal((await request(route, { headers })).status, 404, route);
    }
    assert.equal((await request('/api/auth/desktop/pairing', post(headers))).status, 404);
    assert.equal((await openSocket('/ws', headers)).status, 404);
    assert.equal((await openSocket('/ws/ade-stream', headers)).status, 404);
    assert.equal((await openSocket('/ws/world', headers, 'https://other.example')).status, 403);
    assert.equal((await request('/api/auth/desktop/logout', post(authHeaders(testCookie(guest))))).status, 403);

    const { socket } = await openSocket('/ws/world', headers);
    const welcome = await worldPacket(socket, 'welcome', { type: 'join' });
    await new Promise(resolve => setTimeout(resolve, 220));
    socket.send(JSON.stringify({ type: 'time_set_req', gameTime: 2.5 }));
    const time = await worldPacket(socket, 'time_sync', { type: 'time_sync_req' });
    assert.ok(time.gameTime >= 12 && time.gameTime < 13);
    const elapsed = (time.serverTime - welcome.timeSync.serverTime) * 24 / (time.cycleMinutes * 60000);
    assert.ok(elapsed > 0 && Math.abs(time.gameTime - welcome.timeSync.gameTime - elapsed) <= .00011,
        'welcome and requested world clocks should advance between broadcasts');

    socket.send(JSON.stringify({ type: 'pomodoro_start' }));
    const idle = await worldPacket(socket, 'pomodoro_sync', { type: 'pomodoro_sync_req' });
    assert.equal(idle.state, 'IDLE');
    socket.send(JSON.stringify({ type: 'move', position: { x: 36, y: 2.4, z: -24.5 }, anim: 'idle' }));
    const focus = await worldPacket(socket, 'pomodoro_sync', { type: 'pomodoro_start' });
    assert.equal(focus.state, 'FOCUS_ACTIVE');
    assert.equal(focus.durationSec, 1500);

    const closed = once(socket, 'close');
    assert.equal((await request('/api/auth/desktop/logout', post(headers))).status, 200);
    await closed;
    assert.equal((await request('/api/auth/desktop/session', { headers })).status, 401);
});

test('host retains direct owner entry and manages single-use paired devices', { timeout: 15000 }, async t => {
    const { request, openSocket, advanceClock, origin } = await startFixture(t, 'host');
    const local = await request('/api/auth/desktop/session');
    assert.equal((await local.json()).role, 'owner');
    const primary = authHeaders(testCookie(local), origin);
    assert.equal((await request('/api/sessions', { headers: primary })).status, 200);

    const guest = await request('/api/auth/desktop/guest', post({ Origin: origin }));
    const player = authHeaders(testCookie(guest), origin);
    assert.equal((await request('/api/sessions', { headers: player })).status, 403);
    assert.equal((await request('/api/auth/desktop/pairing', post(player))).status, 403);

    const pairing = await (await request('/api/auth/desktop/pairing', post(primary))).json();
    assert.equal(pairing.expiresInSeconds, 60);
    const redeem = post({ Origin: origin }, { code: pairing.code });
    const issued = await request('/api/auth/desktop/pairing/redeem', redeem);
    assert.equal(issued.status, 200);
    assert.equal((await request('/api/auth/desktop/pairing/redeem', redeem)).status, 401);

    const paired = authHeaders(testCookie(issued), origin);
    const session = await (await request('/api/auth/desktop/session', { headers: paired })).json();
    assert.equal(session.role, 'owner');
    assert.equal((await request('/api/auth/desktop/pairing', post(paired))).status, 403);
    const { devices } = await (await request('/api/auth/desktop/pairing/devices', { headers: primary })).json();
    assert.equal(devices.length, 1);
    assert.deepEqual(Object.keys(devices[0]).sort(), ['createdAt', 'expiresAt', 'id']);

    const { socket } = await openSocket('/ws', paired);
    const closed = once(socket, 'close');
    assert.equal((await request(`/api/auth/desktop/pairing/devices/${devices[0].id}`, { method: 'DELETE', headers: primary })).status, 200);
    await closed;
    assert.equal((await request('/api/sessions', { headers: paired })).status, 401);
    assert.equal((await request('/api/sessions', { headers: primary })).status, 200);

    const abandoned = await (await request('/api/auth/desktop/pairing', post(primary))).json();
    assert.equal((await request('/api/auth/desktop/logout', post(primary))).status, 200);
    assert.equal((await request('/api/auth/desktop/pairing/redeem', post({ Origin: origin }, { code: abandoned.code }))).status, 401);

    const freshOwner = authHeaders(testCookie(await request('/api/auth/desktop/session')), origin);
    const expiring = await (await request('/api/auth/desktop/pairing', post(freshOwner))).json();
    await advanceClock(61_000);
    assert.equal((await request('/api/auth/desktop/pairing/redeem', post({ Origin: origin }, { code: expiring.code }))).status, 401);
});

test('public game readiness reports an unavailable profile store', { timeout: 15000 }, async t => {
    const { request, origin } = await startFixture(t, 'game', { corruptProfiles: true });
    const health = await request('/api/health');
    assert.equal(health.status, 503);
    assert.deepEqual(await health.json(), { ok: false });
    const guest = await request('/api/auth/desktop/guest', post({ Origin: origin }));
    assert.equal(guest.status, 503);
    assert.deepEqual(await guest.json(), { success: false, error: 'profile_store_unavailable' });
});
