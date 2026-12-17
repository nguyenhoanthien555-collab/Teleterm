const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test, after } = require('node:test');
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'teleterm-valley-vend-'));
process.env.TELETERM_USER_DATA_PATH = dir;
const profiles = require('../src/server/persistence/profile-repository');
const economy = require('../src/server/realtime/economy');
const { DRINKS } = require('../public/js/shop/drinks.js');
const { itemArt } = require('../public/js/inventory/item-art.js');
const { carryPose } = require('../public/js/inventory/handheld-items.js');
const { ITEM_REGISTRY, GRIP_PROFILES } = require('../public/js/inventory/player-inventory.js');

after(() => {
    if (path.dirname(dir) === path.resolve(os.tmpdir()) && !fs.lstatSync(dir).isSymbolicLink()) {
        fs.rmSync(dir, { recursive: true });
    }
});

test('vending persists a single charge, rejects price spoofing and cross-drink receipt reuse', () => {
    const id = 'valley_test';
    economy.getReadyProfile(id);
    const request = { operationId: 'water', itemId: 'drink_water_bottle', price: -50 };
    assert.equal(economy.vend(id, request).teleCoins, 115);
    profiles.init();
    const replay = economy.vend(id, request);
    assert.equal(replay.replayed, true);
    assert.equal(replay.teleCoins, 115);
    assert.equal(replay.inventory.filter(i => i?.id === request.itemId).length, 1);
    assert.equal(economy.vend(id, { ...request, itemId: 'drink_green_tea' }).error, 'operation_conflict');
    assert.equal(economy.vend(id, { itemId: '__proto__' }).error, 'item_not_found');
    assert.equal(economy.vend(id, { operationId: 'legacy' }).teleCoins, 105);
});

test('insufficient funds and a full bag do not mutate the wallet or inventory', () => {
    const id = 'valley_full';
    const profile = economy.getReadyProfile(id);
    profile.teleCoins = 0;
    profiles.save(profile);
    assert.equal(economy.vend(id).error, 'insufficient_coins');
    assert.equal(profiles.get(id).inventory.filter(Boolean).length, 1);
    profile.inventory.fill(profile.inventory[0]);
    profile.teleCoins = 35;
    profiles.save(profile);
    assert.equal(economy.vend(id).error, 'inventory_full');
    assert.equal(profiles.get(id).teleCoins, 35);
});

test('every drink has unique artwork, a registered grip and an active seated pose', () => {
    const drinks = Object.values(DRINKS);
    const artwork = new Set();
    for (const drink of drinks) {
        assert.equal(ITEM_REGISTRY[drink.id], drink);
        assert.ok(GRIP_PROFILES[drink.gripProfile]);
        const rig = { heldMesh: { userData: { pose: drink.handPose } }, isSeated: true, jumpState: 'GROUNDED' };
        assert.equal(carryPose(rig), 'empty_hand');
        rig.drinkTargets = {};
        assert.equal(carryPose(rig), drink.handPose);
        artwork.add(itemArt(drink, 24));
    }
    assert.equal(artwork.has(''), false);
    assert.equal(artwork.size, drinks.length);
});
