const { test } = require('node:test');
const assert = require('node:assert/strict');
let Group, Bone, Scene, Vector3;
require('node:test').before(async () => {
    ({ Group, Bone, Scene, Vector3 } = await import('three'));
});
const { createHandheldItemMesh, attachHandheld, aimRod, carryPose } = require('../public/js/inventory/handheld-items.js');
const { GRIP_PROFILES, ITEM_REGISTRY } = require('../public/js/inventory/player-inventory.js');
const { ZenFishingSystem } = require('../public/js/minigames/zen-fishing-system.js');

function makeOwner(id) {
    const root = new Group();
    const hand = new Bone();
    root.add(hand);
    hand.position.set(-0.24, 1.1, 0.31);
    const owner = { root, hand, retargeter: {
        mappedBones: { RightHand: hand }, currentAnim: 'Idle', jumpState: 'GROUNDED',
        setHandPose(pose) { this.currentHandPose = pose; }
    } };
    const item = ITEM_REGISTRY[id];
    attachHandheld(owner, createHandheldItemMesh(item), GRIP_PROFILES[item.gripProfile]);
    return owner;
}

for (const id of ['item_bamboo_rod', 'item_golden_rod']) {
    test(id + ' connects the palm, shaft and exact tip under wrist rotation and avatar scale', () => {
        const { root, hand, handheldItemMesh: mesh, rodTipObject: tip } = makeOwner(id);
        const grip = mesh.getObjectByName('rod_handle');
        const shaft = mesh.getObjectByName('rod_shaft');
        const end = (part, sign) => part.localToWorld(new Vector3(0, sign * part.geometry.parameters.height / 2, 0));
        for (const scale of [0.8, 1.228, 1.5]) {
            hand.scale.setScalar(scale);
            for (const yaw of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
                root.rotation.y = yaw;
                hand.rotation.set(scale, yaw - 0.4, yaw + 0.7);
                aimRod(mesh, root, 0.38);
                assert.ok(end(grip, 1).distanceTo(end(shaft, -1)) < 1e-6);
                assert.ok(end(shaft, 1).distanceTo(tip.getWorldPosition(new Vector3())) < 1e-6);
                const delta = end(shaft, 1).sub(grip.getWorldPosition(new Vector3()));
                assert.ok(delta.length() < 1.9 && delta.length() > 1.7);
                assert.ok(delta.dot(new Vector3(Math.sin(yaw), 0, Math.cos(yaw))) > 1.5);
                assert.ok(delta.y > 0.5 && delta.y < 0.8);
            }
        }
    });
}

test('temporary actions free the hand and restore the equipped grip on return', () => {
    const owner = makeOwner('item_bamboo_rod');
    const rig = owner.retargeter;
    for (const action of ['Wave', 'Walk', 'Run', 'Idle']) {
        rig.currentAnim = action;
        assert.equal(carryPose(rig), 'fishing_rod');
    }
    for (const action of ['Bow', 'Meditate', 'PhotoPose', 'VibeDance', 'DrinkCan', 'SitIdle']) {
        rig.currentAnim = action;
        assert.equal(carryPose(rig), 'empty_hand');
    }
    rig.currentAnim = 'Idle';
    rig.jumpState = 'AIRBORNE';
    assert.equal(carryPose(rig), 'empty_hand');
    rig.jumpState = 'GROUNDED';
    assert.equal(carryPose(rig), 'fishing_rod');
    attachHandheld(owner, null);
    assert.equal(owner.hand.children.length, 0);
    assert.equal(owner.rodTipObject, null);
    assert.equal(rig.currentHandPose, 'empty_hand');
});

test('fishing requires a rod, follows its tip, and clears the line on stow', t => {
    const owner = makeOwner('item_golden_rod');
    const game = new ZenFishingSystem(new Scene(), null, { onToast() {} });
    global.window = { playerInventory: { slots: [ITEM_REGISTRY.item_dev_book], equippedSlot: 0 } };
    t.after(() => { delete global.window; });
    const pier = new Vector3(10.05, 0, 99.4);
    game.castLine(pier, 0);
    assert.equal(game.state, 'IDLE');
    window.playerInventory.slots[0] = ITEM_REGISTRY.item_golden_rod;
    game.castLine(pier, 0);
    game.update(0.05, pier, owner.rodTipObject);
    assert.equal(game.state, 'CASTING');
    const tip = owner.rodTipObject.getWorldPosition(new Vector3());
    assert.ok(new Vector3().fromArray(game.linePositions).distanceTo(tip) < 1e-6);
    owner.handheldItemMesh.visible = false;
    game.update(0.05, pier, owner.rodTipObject);
    assert.equal(game.state, 'IDLE');
    assert.equal(game.lineMesh.visible, false);
    assert.equal(game.bobberMesh.visible, false);
});
