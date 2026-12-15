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
    const fed = await newAlice.packet('pet_feed_ack');
    assert.equal(fed.success, true);
    assert.equal(fed.inventory[recipe.slotIndex], null);

    const closed = once(newAlice.ws, 'close');
    newAlice.ws.close();
    await closed;
    await bob.packet('player_leave', message => message.id === 'fixture_alice');
    profileRepo.init();
    const rejoined = await join('fixture_alice', { x: 11, y: 0.2, z: 86 });
    assert.equal(rejoined.welcome.profile.teleCoins, 85);
    assert.equal(rejoined.welcome.profile.totalXp, caught.xp.awarded + 35 + 20);
    rejoined.send('trade_buy', trade);
    const replay = await rejoined.packet('trade_buy_ack');
    assert.equal(replay.replayed, true);
    assert.equal(replay.teleCoins, 85);
    assert.equal(replay.inventory.filter(item => item?.id === 'item_onsen_herbal_tea').length, 1);
});
