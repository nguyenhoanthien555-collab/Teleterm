'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { test, after } = require('node:test');
const express = require('express');
const WebSocket = require('ws');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'teleterm-server-abuse-'));
process.env.TELETERM_USER_DATA_PATH = dataDir;
process.env.TELETERM_SERVER_MODE = 'game';

const economy = require('../src/server/realtime/economy');
const gateway = require('../src/server/realtime/gateway');
const roomManager = require('../src/server/realtime/room-manager');
const questRouter = require('../src/server/progression/quest-router');
const anchors = require('../src/server/realtime/world-anchors');

after(() => {
    for (const timer of [gateway.tickTimer, gateway.heartbeatTimer, gateway.timeSyncTimer, gateway.pomodoroTimer]) {
        clearInterval(timer);
    }
    const resolvedTmp = path.resolve(os.tmpdir());
    if (path.dirname(path.resolve(dataDir)) === resolvedTmp && path.basename(dataDir).startsWith('teleterm-server-abuse-')) {
        fs.rmSync(dataDir, { recursive: true, force: true });
    }
});

function joinViewer(t, id, position = { x: 2.8, y: 0.2, z: 4.2 }, worldId = 'valley') {
    const packets = [];
    const ws = {
        readyState: WebSocket.OPEN,
        bufferedAmount: 0,
        send: json => packets.push(JSON.parse(json))
    };
    const session = { userId: id, displayName: id };
    gateway.handlePacket(ws, null, { type: 'join', position, deltaSnapshots: true }, session);
    const player = roomManager.getPlayer(id);
    if (player && worldId !== 'valley') player.worldId = worldId;
    packets.length = 0;
    const send = (type, fields = {}) => gateway.handlePacket(ws, id, { type, ...fields }, session);
    const take = type => packets.splice(0).filter(p => (type ? p.type === type : true));
    const all = () => packets;
    t.after(() => gateway.removePlayer(id));
    return { ws, send, take, all, session };
}

function startQuestApp(t, sessionProvider) {
    const app = express();
    app.use((req, _res, next) => {
        req.authSession = sessionProvider(req);
        next();
    });
    app.use('/api/quests', questRouter);
    const server = http.createServer(app);
    return new Promise(resolve => {
        server.listen(0, '127.0.0.1', () => {
            t.after(() => server.close());
            const { port } = server.address();
            resolve(`http://127.0.0.1:${port}`);
        });
    });
}

test('POST /api/quests/event ignores spoofed client phase and uses server game clock', async t => {
    const userId = 'abuse_quest_phase';
    joinViewer(t, userId, { x: 17.8, y: 1.2, z: -12.0 });
    economy.getReadyProfile(userId);

    // Force authoritative server game clock to morning (~9:00)
    const origClock = { ...gateway.serverGameTime };
    gateway.serverGameTime = { baseHour: 9, baseTimestamp: Date.now(), speedMultiplier: 0 };
    t.after(() => { gateway.serverGameTime = origClock; });

    const serverPhase = anchors.getDayPhase(9);
    const spoofedPhase = serverPhase === 'night' ? 'morning' : 'night';
    const baseUrl = await startQuestApp(t, () => ({ userId, isOwner: false }));

    const res = await fetch(`${baseUrl}/api/quests/state?phase=${spoofedPhase}`);
    assert.equal(res.status, 200);
    const state = await res.json();
    assert.equal(state.success, true);

    const nightQuest = state.quests?.find(q => q.id === 'Q_TOD_NIGHT');
    const morningQuest = state.quests?.find(q => q.id === 'Q_TOD_MORNING');
    if (nightQuest) {
        assert.notEqual(nightQuest.status, 'ACTIVE', `Spoofed ?phase=${spoofedPhase} must not unlock Q_TOD_NIGHT`);
    }
    if (morningQuest) {
        assert.equal(morningQuest.status, 'ACTIVE', 'Q_TOD_MORNING should follow authoritative server clock');
    }

    // Attempt event spoof with mismatched body phase while far from target NPC/seat/kiosk
    const player = roomManager.getPlayer(userId);
    player.position = { x: 10.5, y: 0.2, z: 98.0 }; // far from hub & village
    const evRes = await fetch(`${baseUrl}/api/quests/event`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
            eventType: 'talk_npc',
            phase: spoofedPhase,
            data: { target: 'lumina' }
        })
    });
    assert.equal(evRes.status, 200);
    const evJson = await evRes.json();
    assert.ok(!evJson.progressed?.length, 'Remote talk_npc spoof must not progress quests');

    // Also verify kumorin blocks valley quest progression
    player.worldId = 'kumorin';
    player.position = { x: 17.8, y: 1.2, z: -12.0 };
    const kEv = await fetch(`${baseUrl}/api/quests/event`, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ eventType: 'inspect_hub_kiosk', data: {} })
    });
    const kJson = await kEv.json();
    assert.ok(!kJson.progressed?.length, 'Kumorin player must not progress valley kiosk quest');
});

test('claimSeatAnchor enforces proximity and valley world isolation', t => {
    const farUser = 'abuse_seat_far';
    const nearUser = 'abuse_seat_near';
    const kumorinUser = 'abuse_seat_kumorin';
    const seat = anchors.getSeatAnchor('beach_pier_bench');
    assert.ok(seat, 'beach_pier_bench must exist in world-anchors');

    joinViewer(t, farUser, { x: 0, y: 0.2, z: 0 });
    joinViewer(t, nearUser, { x: seat.x, y: 0.2, z: seat.z });
    joinViewer(t, kumorinUser, { x: seat.x, y: 0.2, z: seat.z }, 'kumorin');

    const farRes = roomManager.claimSeatAnchor('beach_pier_bench', farUser, 0);
    assert.equal(farRes.success, false);
    assert.equal(farRes.reason, 'SEAT_TOO_FAR');

    const kRes = roomManager.claimSeatAnchor('beach_pier_bench', kumorinUser, 0);
    assert.equal(kRes.success, false);

    const nearRes = roomManager.claimSeatAnchor('beach_pier_bench', nearUser, 0);
    assert.equal(nearRes.success, true);

    assert.equal(roomManager.releaseSeatAnchor('beach_pier_bench', nearUser), true);
});

test('cook_start and trade_buy/trade_sell reject out-of-range and wrong-world requests', t => {
    const farCook = joinViewer(t, 'abuse_cook_far', { x: 10.5, y: 0.2, z: 98.0 });
    farCook.send('cook_start', { slotIndex: 0, operationId: 'cook-far-1' });
    const [cookErr] = farCook.take('cook_start_err');
    assert.equal(cookErr?.error, 'too_far');

    const kCook = joinViewer(t, 'abuse_cook_kumorin', { x: 14, y: 0.5, z: 18.5 }, 'kumorin');
    kCook.send('cook_start', { slotIndex: 0, operationId: 'cook-kum-1' });
    const [kCookErr] = kCook.take('cook_start_err');
    assert.equal(kCookErr?.error, 'wrong_world');

    const kTrade = joinViewer(t, 'abuse_trade_kumorin', { x: 2.8, y: 0.2, z: 4.2 }, 'kumorin');
    kTrade.send('trade_buy', { itemId: 'item_onsen_herbal_tea', operationId: 'buy-kum-1' });
    const [buyAck] = kTrade.take('trade_buy_ack');
    assert.equal(buyAck?.success, false);
    assert.equal(buyAck?.error, 'wrong_world');

    kTrade.send('trade_sell', { slotIndex: 0, operationId: 'sell-kum-1' });
    const [sellAck] = kTrade.take('trade_sell_ack');
    assert.equal(sellAck?.success, false);
    assert.equal(sellAck?.error, 'wrong_world');
});

test('boombox_interact drops unauthenticated, out-of-range, wrong-world and non-finite deploy payloads', t => {
    const listener = joinViewer(t, 'abuse_boombox_listener', { x: 15.1, y: 0.5, z: 16.2 });
    const farActor = joinViewer(t, 'abuse_boombox_far', { x: -20, y: 0.5, z: -20 });
    const nearActor = joinViewer(t, 'abuse_boombox_near', { x: 15.1, y: 0.5, z: 16.2 });
    const kActor = joinViewer(t, 'abuse_boombox_kum', { x: 15.1, y: 0.5, z: 16.2 }, 'kumorin');
    listener.take(); // drain player_joined broadcasts

    // Unauthenticated (null userId)
    gateway.handlePacket(listener.ws, null, { type: 'boombox_interact', action: 'toggle_play' }, null);
    assert.equal(listener.take('boombox_state_update').length, 0);

    // Out-of-range
    farActor.send('boombox_interact', { action: 'toggle_play' });
    assert.equal(listener.take('boombox_state_update').length, 0);

    // Wrong world
    kActor.send('boombox_interact', { action: 'toggle_play' });
    assert.equal(listener.take('boombox_state_update').length, 0);

    // Non-finite deploy position
    nearActor.send('boombox_interact', { action: 'deploy', position: { x: Number.NaN, y: 0.5, z: 16.2 } });
    assert.equal(listener.take('boombox_state_update').length, 0);

    nearActor.send('boombox_interact', { action: 'deploy', position: { x: 99999, y: 0.5, z: 16.2 } });
    assert.equal(listener.take('boombox_state_update').length, 0);
});

test('photo_share rejects non-image MIME payloads and isolates valley from kumorin', t => {
    const valleySender = joinViewer(t, 'abuse_photo_sender', { x: 2.8, y: 0.2, z: 4.2 }, 'valley');
    const valleyPeer = joinViewer(t, 'abuse_photo_peer', { x: 4.0, y: 0.2, z: 4.2 }, 'valley');
    const kumorinPeer = joinViewer(t, 'abuse_photo_kum', { x: 0, y: 0, z: 0 }, 'kumorin');

    // Reject non-image / SVG / script payloads
    for (const bad of [
        'not-a-data-url',
        'data:text/html;base64,PHNjcmlwdD5hbGVydCgxKTwvc2NyaXB0Pg==',
        'data:image/svg+xml;base64,PHN2Zz48L3N2Zz4=',
        'data:image/png;base64,'
    ]) {
        valleySender.send('photo_share', { photoDataUrl: bad });
    }
    assert.equal(valleyPeer.take('photo_billboard_update').length, 0);
    assert.equal(kumorinPeer.take('photo_billboard_update').length, 0);

    // Valid PNG data URL reaches valley peer ONLY (never leaks to kumorin)
    const tinyPng = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=';
    valleySender.send('photo_share', { photoDataUrl: tinyPng });
    assert.equal(valleyPeer.take('photo_billboard_update').length, 1);
    assert.equal(kumorinPeer.take('photo_billboard_update').length, 0);
});

test('missing or invalid operationId is rejected on WS mutations and strict economy actions', t => {
    const user = joinViewer(t, 'abuse_opid', { x: 14.0, y: 0.5, z: 18.5 });
    economy.getReadyProfile('abuse_opid');

    assert.equal(economy.isValidOperationId('op-valid_1.2'), true);
    assert.equal(economy.isValidOperationId(''), false);
    assert.equal(economy.isValidOperationId(null), false);
    assert.equal(economy.isValidOperationId('bad id with spaces!'), false);

    const strictRes = economy.inventoryAction('abuse_opid', null, 'fp', () => ({ success: true }), { requireOperationId: true });
    assert.equal(strictRes.success, false);
    assert.equal(strictRes.error, 'invalid_operation_id');

    user.send('fish_cast', { targetPos: { x: 10.5, y: 0, z: 98 }, operationId: '' });
    assert.equal(user.take('fish_cast_ack')[0]?.error, 'invalid_operation_id');

    user.send('cook_start', { slotIndex: 0 });
    assert.equal(user.take('cook_start_err')[0]?.error, 'invalid_operation_id');

    user.send('trade_buy', { itemId: 'item_onsen_herbal_tea' });
    assert.equal(user.take('trade_buy_ack')[0]?.error, 'invalid_operation_id');

    user.send('trade_sell', { slotIndex: 0, operationId: 'bad spaces!' });
    assert.equal(user.take('trade_sell_ack')[0]?.error, 'invalid_operation_id');
});

test('removePlayer immediately removes user from pomodoroSession.participants', t => {
    const userId = 'abuse_pomodoro_dc';
    const observer = joinViewer(t, 'abuse_pomodoro_obs', { x: 0, y: 0.2, z: 0 });
    joinViewer(t, userId, { x: 0, y: 0.2, z: 0 });

    const origState = gateway.pomodoroSession.state;
    gateway.pomodoroSession.state = 'FOCUS_ACTIVE';
    gateway.pomodoroSession.endsAt = Date.now() + 60_000;
    gateway.pomodoroSession.participants.add(userId);
    t.after(() => {
        gateway.pomodoroSession.state = origState;
        gateway.pomodoroSession.participants.delete(userId);
    });

    assert.equal(gateway.pomodoroSession.participants.has(userId), true);
    gateway.removePlayer(userId);
    assert.equal(gateway.pomodoroSession.participants.has(userId), false);
    const syncs = observer.take('pomodoro_sync');
    assert.ok(syncs.length >= 1, 'Expected pomodoro_sync broadcast on participant disconnect');
    assert.ok(!syncs.at(-1).participants.includes(userId));
});

test('world-anchors helpers validate bounds, finiteness and day phases', () => {
    assert.equal(anchors.isFinitePosition({ x: 1, y: 2, z: 3 }), true);
    assert.equal(anchors.isFinitePosition({ x: Infinity, y: 0, z: 0 }), false);
    assert.equal(anchors.isWithinRadius({ x: 0, z: 0 }, { x: 3, z: 4 }, 5), true);
    assert.equal(anchors.isWithinRadius({ x: 0, z: 0 }, { x: 3, z: 4 }, 4.9), false);
    const clamped = anchors.clampToWorldBounds({ x: 999, y: -999, z: -999 }, 'valley');
    assert.ok(clamped.x <= anchors.WORLD_BOUNDS.valley.maxX);
    assert.ok(clamped.y >= anchors.WORLD_BOUNDS.valley.minY);
    assert.ok(clamped.z >= anchors.WORLD_BOUNDS.valley.minZ);
    assert.equal(typeof anchors.getDayPhase(9), 'string');
    assert.equal(typeof anchors.getDayPhase(22), 'string');
});
