const assert = require('node:assert/strict');
const { once } = require('node:events');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { test, after } = require('node:test');
const { setTimeout: delay } = require('node:timers/promises');
const WebSocket = require('ws');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'teleterm-game-state-'));
process.env.TELETERM_USER_DATA_PATH = dataDir;
process.env.TELETERM_SERVER_MODE = 'game';

const profileRepo = require('../src/server/persistence/profile-repository');
const { ProfileRepository } = profileRepo;
const economy = require('../src/server/realtime/economy');
const gateway = require('../src/server/realtime/gateway');
const roomManager = require('../src/server/realtime/room-manager');

after(() => {
    for (const timer of [gateway.tickTimer, gateway.heartbeatTimer, gateway.timeSyncTimer, gateway.pomodoroTimer]) {
        clearInterval(timer);
    }
    const resolvedTmp = path.resolve(os.tmpdir());
    if (path.dirname(path.resolve(dataDir)) === resolvedTmp && path.basename(dataDir).startsWith('teleterm-game-state-')) {
        fs.rmSync(dataDir, { recursive: true, force: true });
    }
});

test('rolls back in memory and on disk when the durable write fails', () => {
    const file = path.join(dataDir, 'fault.json');
    const repo = new ProfileRepository(file);
    const profile = repo.getOrCreate('fixture');
    assert.equal(profile.teleCoins, 120);
    profile.teleCoins = 0;
    assert.equal(repo.get('fixture').teleCoins, 120);

    fs.mkdirSync(repo.backupPath);
    let notified = false;
    assert.throws(() => repo.transaction(() => {
        repo.save(profile);
        repo.afterCommit(() => { notified = true; });
    }), { code: 'profile_store_unavailable' });
    assert.equal(repo.get('fixture').teleCoins, 120);
    assert.equal(new ProfileRepository(file).get('fixture').teleCoins, 120);
    assert.equal(notified, false);

    fs.rmdirSync(repo.backupPath);
    repo.transaction(() => {
        repo.save(profile);
        assert.equal(repo.get('fixture').teleCoins, 0);
        repo.afterCommit(() => { notified = true; });
    });
    assert.equal(repo.get('fixture').teleCoins, 0);
    assert.equal(notified, true);
});

test('recovers the previous committed profile and rejects a stale data writer', () => {
    const file = path.join(dataDir, 'recovery.json');
    const repo = new ProfileRepository(file);
    const profile = repo.getOrCreate('fixture');
    const otherWriter = new ProfileRepository(file);
    profile.teleCoins = 95;
    repo.save(profile);
    const staleProfile = otherWriter.get('fixture');
    staleProfile.teleCoins = 13;
    assert.throws(() => otherWriter.save(staleProfile), { code: 'profile_store_unavailable' });
    assert.equal(new ProfileRepository(file).get('fixture').teleCoins, 95);

    fs.writeFileSync(file, 'incomplete json', 'utf8');
    const recovered = new ProfileRepository(file);
    assert.equal(recovered.isReady(), true);
    assert.equal(recovered.get('fixture').teleCoins, 120);
    assert.equal(JSON.parse(fs.readFileSync(file, 'utf8')).fixture.teleCoins, 120);
});

test('stores inventory layout revisions and replays a sale at most once', () => {
    const player = 'fixture_inventory';
    const profile = economy.getReadyProfile(player);
    const rod = profile.inventory[0];
    const items = economy.inventorySnapshot(profile).inventory;
    items[1] = rod;
    items[0] = null;
    const moved = economy.updateInventory(player, {
        inventory: items,
        equippedItem: { id: rod.id, slotIndex: 1 },
        inventoryRevision: profile.inventoryRevision
    });
    assert.equal(moved.success, true);
    assert.equal(moved.equippedItem.slotIndex, 1);
    assert.equal(moved.inventoryRevision, profile.inventoryRevision + 1);
    assert.equal(economy.updateInventory(player, { inventory: items, inventoryRevision: profile.inventoryRevision }).error,
        'inventory_conflict');

    const catchResult = economy.inventoryAction(player, 'fixture-fish', 'fixture_catch', draft => ({
        success: true,
        item: economy.addItem(draft, { id: 'fish_ayu', name: 'Ayu', type: 'raw_fish' })
    }));
    const buy = economy.buy(player, { itemId: 'item_onsen_herbal_tea', operationId: 'fixture-buy' });
    assert.equal(buy.teleCoins, 85);
    assert.equal(economy.buy(player, { itemId: 'item_onsen_herbal_tea', operationId: 'fixture-buy' }).replayed, true);
    const request = { slotIndex: catchResult.item.slotIndex, operationId: 'fixture-sell', inventoryRevision: buy.inventoryRevision };
    const sale = economy.sell(player, request);
    assert.equal(sale.teleCoins, 115);
    profileRepo.init();
    const retried = economy.sell(player, request);
    assert.equal(retried.replayed, true);
    assert.equal(retried.teleCoins, 115);
    assert.equal(retried.inventory.filter(item => item?.id === 'fish_ayu').length, 0);
});

function connect(port, userId) {
    const ws = new WebSocket(`ws://127.0.0.1:${port}/ws/world`, { headers: { 'x-fixture-player': userId } });
    const packets = [];
    ws.on('message', message => packets.push(JSON.parse(message)));
    const packet = async (type, predicate = () => true) => {
        for (let attempts = 0; attempts < 120; attempts++) {
            const received = packets.findIndex(item => item.type === type && predicate(item));
            if (received !== -1) return packets.splice(received, 1)[0];
            await delay(25);
        }
        assert.fail(`Missing ${type} for ${userId}. Received ${packets.map(item => item.type).slice(-8).join(', ')}`);
    };
    const send = (type, fields = {}) => ws.send(JSON.stringify({ type, ...fields }));
    return { ws, packet, send };
}

// Drive individual gateway ticks synchronously so the tests can control slow
// readers, simultaneous seat claims and refreshes without sleeps or real timers.
function joinViewer(t, id, position, deltaSnapshots = true) {
    const packets = [];
    const ws = {
        readyState: WebSocket.OPEN, bufferedAmount: 0,
        send: json => packets.push(JSON.parse(json))
    };
    const session = { userId: id, displayName: id };
    gateway.handlePacket(ws, null, { type: 'join', position, deltaSnapshots }, session);
    const send = (type, fields) => gateway.handlePacket(ws, id, { type, ...fields }, session);
    const take = type => packets.splice(0).filter(p => p.type === type);
    const welcome = take('welcome')[0];
    assert.equal(welcome.profile.id, id);
    t.after(() => gateway.removePlayer(id));
    return { ws, send, take, welcome };
}

test('validates world seats and suggests one free side before the next snapshot', async t => {
    const { InteractionManager } = await import('../public/js/interaction/interaction-manager.js');
    const { getSeatAnchor } = require('../src/server/realtime/world-anchors');
    const alice = joinViewer(t, 'seat_a', { x: 10, y: 0.2, z: 98 });
    const bob = joinViewer(t, 'seat_b', { x: 11, y: 0.2, z: 98 });
    const third = joinViewer(t, 'seat_c', { x: 9, y: 0.2, z: 98 });
    const seats = [...new InteractionManager().anchors.values()].filter(a => a.type === 'seat');
    for (let i = 1; i <= 3; i++) seats.push({ id: 'campfire_bench_' + i, capacity: 2 });
    for (const seat of seats) {
        const capacity = seat.capacity || 1;
        const anchor = getSeatAnchor(seat.id);
        assert.ok(anchor, 'missing anchor ' + seat.id);
        roomManager.getPlayer('seat_a').position = { x: anchor.x, y: anchor.y, z: anchor.z };
        assert.ok(roomManager.claimSeatAnchor(seat.id, 'seat_a', capacity - 1).success, seat.id);
        assert.equal(roomManager.claimSeatAnchor(seat.id, 'seat_a', capacity).reason, 'INVALID_SLOT', seat.id);
    }
    roomManager.getPlayer('seat_a').position = { x: 10, y: 0.2, z: 98 };
    const claim = { seatAnchorId: 'beach_pier_bench', seatSlot: 0, seatRevision: 7, anim: 'SitIdle' };
    alice.send('move', claim);
    bob.send('move', { ...claim, position: { x: 10 } });
    const [denied] = bob.take('seat_rejected');
    assert.equal(denied.revision, 7);
    assert.equal(denied.availableSlot, 1);
    assert.equal(roomManager.getPlayer('seat_b').position.x, 11);
    bob.send('move', { ...claim, seatSlot: denied.availableSlot, seatRevision: 8 });
    third.send('move', claim);
    assert.equal(third.take('seat_rejected')[0].availableSlot, undefined);
    assert.equal(roomManager.seatLocks.size, 2);
    assert.equal(roomManager.releaseSeatAnchor(claim.seatAnchorId, 'seat_c'), false);
    for (const bad of [{ seatSlot: -1 }, { seatSlot: '0' }, { seatSlot: 0.1 }, { seatAnchorId: 'unknown' }]) {
        third.send('move', { ...claim, ...bad });
        assert.equal(third.take('seat_rejected')[0].reason, 'INVALID_SLOT');
    }
    alice.send('move', { seatAnchorId: null });
    third.send('move', claim);
    assert.equal(roomManager.getPlayer('seat_c').seatSlot, 0);
    gateway.removePlayer('seat_b');
    assert.equal(roomManager.seatLocks.size, 1);
});

test('clink pairs two nearby drink holders once, including onsen tea', t => {
    const a = joinViewer(t, 'toast_a', { x: 12, y: .2, z: 98 });
    const b = joinViewer(t, 'toast_b', { x: 10, y: .2, z: 98 });
    const clink = () => a.send('clink_drinks_req', { targetUserId: 'toast_b' });
    a.send('move', { equippedItem: 'drink_green_tea' });
    b.send('move', { equippedItem: 'item_bamboo_rod' });
    clink();
    assert.equal(a.take('clink_drinks_err').length, 1);
    assert.equal(b.take('clink_drinks_event').length, 0);
    b.send('move', { equippedItem: 'item_onsen_herbal_tea' });
    a.send('clink_drinks_req', { targetUserId: 'toast_a' });
    assert.equal(a.take('clink_drinks_err').length, 1);
    const other = roomManager.getPlayer('toast_b');
    other.worldId = 'kumorin';
    clink();
    assert.equal(a.take('clink_drinks_err').length, 1);
    other.worldId = 'valley';
    other.position.x = 9;
    clink();
    assert.equal(a.take('clink_drinks_err').length, 1);
    other.position.x = 10;
    const start = Date.now();
    clink();
    const [event] = a.take('clink_drinks_event');
    assert.equal(event.player2Id, 'toast_b');
    assert.ok(event.executionTimestamp >= start + 150);
    assert.deepEqual(b.take('clink_drinks_event'), [event]);
    clink();
    assert.equal(b.take('clink_drinks_event').length, 0);
});

test('shared snapshot encoding preserves escaped names, viewers and telemetry', t => {
    const legacy = joinViewer(t, 'wire_a', { x: 1, z: 2 }, false);
    const delta = joinViewer(t, 'wire_b', { x: 1, z: 3 });
    const name = '月 "quoted" ]},\n\\';
    roomManager.getPlayer('wire_a').displayName = name;
    roomManager.getPlayer('wire_b').displayName = name;
    const before = { ...gateway.telemetry };
    gateway.broadcastWorldSnapshots();
    const [a] = legacy.take('world_snapshot');
    const [b] = delta.take('world_snapshot');
    assert.equal(a.full, undefined);
    assert.equal(b.full, true);
    assert.deepEqual(a.players.map(p => [p.id, p.username]), [['wire_b', name]]);
    assert.deepEqual(b.players.map(p => [p.id, p.username]), [['wire_a', name]]);
    assert.equal(gateway.telemetry.packetsOut - before.packetsOut, 2);
    assert.equal(gateway.telemetry.bytesOut - before.bytesOut, JSON.stringify(a).length + JSON.stringify(b).length);
});

test('limits avatar updates by range, ignores retired pets and respects slow readers', t => {
    const a = joinViewer(t, 'range_a', { x: 260, y: 0, z: 260 });
    assert.deepEqual(roomManager.getPlayer('range_a').position, { x: 220, y: 0, z: 220 });
    a.send('move', { position: { x: 0, z: 0 } });
    a.send('pet_sync', { species: 'shiba' });
    const b = joinViewer(t, 'range_b', { x: 65, z: 0 });
    const legacy = joinViewer(t, 'range_c', { x: 0, z: -70 }, false);
    assert.equal(b.welcome.pets, undefined);
    assert.equal(legacy.welcome.pets, undefined);
    assert.equal(legacy.welcome.players.length, 0);
    assert.equal(legacy.welcome.roster.length, 3);
    assert.ok(a.take('player_join').every(p => !p.player.position));
    const tick = () => { gateway.broadcastWorldSnapshots(); return b.take('world_snapshot'); };
    assert.equal(tick()[0].full, true);
    b.ws.fullSnapshotAt = Infinity;
    assert.equal(tick().length, 0);
    assert.equal(legacy.take('world_snapshot').length, 2);
    a.send('move', { anim: 'jump', jumpState: 'AIRBORNE', moveSpeed: 3, verticalVelocity: 4 });
    const [delta] = tick();
    assert.equal(delta.full, false);
    assert.equal(delta.players[0].jumpState, 'AIRBORNE');
    assert.equal(delta.players[0].verticalVelocity, 4);
    a.send('move', { position: { x: -0.1 } });
    assert.deepEqual(tick()[0].removed, ['range_a']);
    a.send('pet_sync', { species: 'shiba', position: { x: 2 } });
    a.send('pet_interact', { action: 'pet' });
    assert.equal(b.take('pet_sync_broadcast').length, 0);
    assert.equal(legacy.take('pet_interact_broadcast').length, 0);
    a.send('move', { position: { x: 0 } });
    assert.equal(tick()[0].pets, undefined);
    b.ws.bufferedAmount = 140000;
    a.send('move', { position: { x: 4 } });
    assert.equal(tick().length, 0);
    b.ws.bufferedAmount = 0;
    const [recovered] = tick();
    assert.equal(recovered.full, true);
    assert.equal(recovered.players[0].position.x, 4);
});

test('cycling replicates a grounded Valley pose and clears on dismount, seating or transfer', t => {
    const gate = { x: -31.5, z: -24 };
    const a = joinViewer(t, 'rider_a', gate);
    const b = joinViewer(t, 'rider_b', gate);
    const ride = { isCycling: true, moveSpeed: 80, anim: 'jump', jumpState: 'AIRBORNE',
        verticalVelocity: 2, isFishing: true, isDrinking: true, equippedItem: 'tea' };
    a.send('move', ride);
    gateway.broadcastWorldSnapshots();
    const [peer] = b.take('world_snapshot')[0].players;
    assert.equal(peer.isCycling, true);
    assert.equal(peer.moveSpeed, 11);
    assert.equal(peer.jumpState, 'GROUNDED');
    assert.equal(peer.verticalVelocity, 0);
    assert.equal(peer.isFishing, false);
    assert.equal(peer.isDrinking, false);
    assert.equal(peer.equippedItem, 'none');
    const rider = roomManager.getPlayer('rider_a');
    a.send('move', { moveSpeed: 80 });
    assert.equal(rider.isCycling, false);
    assert.equal(rider.moveSpeed, 7.2);
    a.send('move', { ...ride, seatAnchorId: 'hub_desk_chair_1' });
    assert.equal(rider.isCycling, false);
    a.send('move', ride);
    assert.equal(rider.isCycling, true);
    a.send('world_change', { worldId: 'kumorin' });
    assert.equal(rider.worldId, 'kumorin');
    assert.equal(rider.isCycling, false);
    a.send('move', ride);
    assert.equal(rider.isCycling, false);
    assert.equal(rider.moveSpeed, 7.2);
});

test('Kumorin validates gates, separates overlapping coordinates and restores Valley presence', t => {
    const a = joinViewer(t, 'portal_a', { x: 0, z: 0 });
    const b = joinViewer(t, 'portal_b', { x: 0, z: 0 });
    const enter = { worldId: 'kumorin', position: { x: -31.5, z: -24 } };
    a.send('world_change', enter);
    assert.equal(a.take('world_changed')[0].reason, 'GATE_TOO_FAR');
    a.send('move', { position: { x: 17.75, y: 1.19, z: -13.45 } });
    a.send('move', { seatAnchorId: 'hub_desk_chair_1' });
    assert.equal(roomManager.seatLocks.size, 1);
    a.send('move', { position: enter.position });
    a.send('pet_sync', { species: 'shiba' });
    gateway.broadcastWorldSnapshots();
    assert.equal(b.take('world_snapshot')[0].players[0].id, 'portal_a');
    a.send('world_change', enter);
    const [arrival] = a.take('world_changed');
    assert.equal(arrival.worldId, 'kumorin');
    assert.deepEqual(arrival.position, { x: 0, y: 0, z: 500 });
    assert.equal(roomManager.seatLocks.size, 0);
    assert.equal(roomManager.getPlayer('portal_a').petState, undefined);
    a.send('move', { position: { x: -999, y: 999, z: 999 } });
    assert.deepEqual(roomManager.getPlayer('portal_a').position, { x: -600, y: 150, z: 600 });
    a.send('move', { position: { x: 0, y: 0, z: 0 } });
    a.send('pet_sync', { species: 'shiba' });
    a.send('whisper', { recipientId: 'portal_b', sharePin: true });
    assert.equal(a.take('chat_error')[0].error, 'different_world');
    assert.equal(b.take('pet_sync_broadcast').length, 0);
    gateway.broadcastWorldSnapshots();
    assert.deepEqual(b.take('world_snapshot')[0].removed, ['portal_a']);
    assert.deepEqual(a.take('world_snapshot')[0].players, []);
    a.send('move', { position: { x: 0, z: 86 } });
    a.send('fish_cast', { rodId: 'item_bamboo_rod', operationId: 'sea', bobberPos: { x: 2, z: 86 } });
    assert.equal(a.take('fish_cast_ack')[0].success, false);
    a.send('move', { position: { x: -209, z: -30 } });
    a.send('fish_cast', { rodId: 'item_bamboo_rod', operationId: 'lake', bobberPos: { x: -213, z: -30 } });
    assert.equal(a.take('fish_cast_ack')[0].success, true);
    assert.equal(gateway.activeFishing.get('portal_a').position.y, 18);
    a.send('world_change', { worldId: 'valley' });
    assert.equal(a.take('world_changed')[0].worldId, 'valley');
    assert.equal(gateway.activeFishing.has('portal_a'), false);
    gateway.broadcastWorldSnapshots();
    assert.equal(b.take('world_snapshot')[0].players[0].worldId, 'valley');
});

test('players entering Kumorin together land beside one another', t => {
    const gate = { x: -31.5, z: -24 };
    const spots = new Set();
    for (let i = 0; i < 6; i++) {
        const viewer = joinViewer(t, 'arrival_' + i, gate);
        viewer.send('world_change', { worldId:'kumorin' });
        const [ack] = viewer.take('world_changed');
        assert.ok(ack.success);
        assert.ok(Math.abs(ack.position.x) < 3 && ack.position.z >= 498);
        spots.add(JSON.stringify(ack.position));
    }
    assert.equal(spots.size, 6);
});

test('private pins use the sender position and never enter public history', t => {
    const sender = joinViewer(t, 'pin_a', { x: 8, z: 98 });
    const recipient = joinViewer(t, 'pin_b', { x: 0, z: -80 });
    const observer = joinViewer(t, 'pin_c');
    sender.send('whisper', { recipientId: 'pin_b', sharePin: true, pin: { x: 999, z: 999 } });
    const [packet] = recipient.take('chat_whisper');
    assert.deepEqual(packet.message.pin, { x: 8, z: 98 });
    assert.equal(sender.take('chat_whisper')[0].message.id, packet.message.id);
    assert.deepEqual(observer.take('chat_whisper'), []);
    const late = joinViewer(t, 'pin_d');
    assert.ok(late.welcome.chatHistory.every(msg => !msg.pin && msg.channel !== 'whisper'));
});

test('keeps two players synchronized and restores durable gameplay after reconnect', { timeout: 22000 }, async (t) => {
    const server = http.createServer();
    const accounts = new Map([
        ['fixture_alice', { userId: 'fixture_alice', displayName: 'Alice' }],
        ['fixture_bob', { userId: 'fixture_bob', displayName: 'Bob' }]
    ]);
    server.on('upgrade', (request, socket, head) => {
        request.authSession = accounts.get(request.headers['x-fixture-player']);
        if (request.authSession) gateway.handleUpgrade(request, socket, head);
        else socket.destroy();
    });
    server.listen(0, '127.0.0.1');
    await once(server, 'listening');
    const port = server.address().port;
    const clients = [];
    t.after(async () => {
        for (const client of clients) client.ws.terminate();
        await new Promise(resolve => server.close(resolve));
    });
    async function join(userId, position) {
        const client = connect(port, userId);
        clients.push(client);
        await once(client.ws, 'open');
        client.send('join', { position });
        return { ...client, welcome: await client.packet('welcome') };
    }

    const alice = await join('fixture_alice', { x: 11, y: 0.2, z: 86 });
    const bob = await join('fixture_bob', { x: 12, y: 0.2, z: 86 });
    assert.equal(alice.welcome.profile.displayName, 'Alice');
    assert.equal(bob.welcome.profile.id, 'fixture_bob');
    await alice.packet('player_join', message => message.player.id === 'fixture_bob');
    await alice.packet('world_snapshot', message => message.players.some(player => player.id === 'fixture_bob'));

    const replaceAliceClose = once(alice.ws, 'close');
    const newAlice = await join('fixture_alice');
    assert.equal((await replaceAliceClose)[0], 4409);
    assert.equal(roomManager.getPlayer('fixture_alice').position.z, 86);
    await bob.packet('world_snapshot', message => message.players.some(player => player.id === 'fixture_alice'));

    const trade = { itemId: 'item_onsen_herbal_tea', operationId: 'alice-trade' };
    newAlice.send('trade_buy', trade);
    assert.equal((await newAlice.packet('trade_buy_ack')).teleCoins, 85);

    const fishId = 'alice-fishing';
    newAlice.send('fish_cast', { operationId: fishId, rodId: 'item_bamboo_rod', bobberPos: { x: 16.2, y: -0.28, z: 86 } });
    const cast = await newAlice.packet('fish_cast_ack');
    assert.equal(cast.success, true);
    assert.equal(cast.expiresAt, cast.biteAt + 7000);
    newAlice.send('fish_cast', { operationId: fishId, rodId: 'item_bamboo_rod', bobberPos: { x: 16.2, y: -0.28, z: 86 } });
    const duplicate = await newAlice.packet('fish_cast_ack');
    assert.equal(duplicate.expiresAt, cast.expiresAt);
    assert.equal(duplicate.biteAt, cast.biteAt);
    await bob.packet('fish_cast_update', message => message.playerId === 'fixture_alice');
    await delay(Math.max(0, cast.biteAt - Date.now()) + 30);
    newAlice.send('fish_bite');
    await bob.packet('fish_bite_update', message => message.playerId === 'fixture_alice');
    newAlice.send('fish_catch', { operationId: fishId, activeReel: true });
    const caught = await newAlice.packet('fish_catch_ack');
    assert.equal(caught.success, true);
    assert.equal(caught.item.type, 'raw_fish');
    assert.ok(caught.xp.awarded > 0);
    await bob.packet('fish_catch_update', message => message.fishId === caught.item.id);

    const recipe = { operationId: 'alice-cook', slotIndex: caught.item.slotIndex };
    newAlice.send('move', { position: { x: 14, y: 0.55, z: 19.5 } });
    newAlice.send('cook_start', recipe);
    assert.equal((await newAlice.packet('cook_start_ack')).slotIndex, recipe.slotIndex);
    await delay(4100);
    newAlice.send('cook_finish', recipe);
    const cooked = await newAlice.packet('cook_finish_ack');
    assert.equal(cooked.outcome, 'PERFECT_ROAST');
    assert.equal(cooked.item.id, 'item_grilled_fish');
    assert.equal(cooked.awardedXp, 35);

    newAlice.send('pet_sync', { petData: { petId: 'pet_alice', species: 'shiba' } });
    newAlice.send('pet_interact', { action: 'feed', petId: 'pet_alice', operationId: 'alice-feed' });

    const closed = once(newAlice.ws, 'close');
    newAlice.ws.close();
    await closed;
    await bob.packet('player_leave', message => message.id === 'fixture_alice');
    profileRepo.init();
    const rejoined = await join('fixture_alice', { x: 11, y: 0.2, z: 86 });
    assert.equal(rejoined.welcome.profile.teleCoins, 85);
    assert.equal(rejoined.welcome.profile.totalXp, caught.xp.awarded + 35);
    assert.equal(rejoined.welcome.profile.inventory[recipe.slotIndex].id, cooked.item.id);
    rejoined.send('trade_buy', trade);
    const replay = await rejoined.packet('trade_buy_ack');
    assert.equal(replay.replayed, true);
    assert.equal(replay.teleCoins, 85);
    assert.equal(replay.inventory.filter(item => item?.id === 'item_onsen_herbal_tea').length, 1);
});
