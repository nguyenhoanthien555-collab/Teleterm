const test = require('node:test');
const assert = require('node:assert/strict');

const world = async () => {
    const { WorldCollisionSystem } = await import('../public/js/world/world-collision-system.js');
    const { COTTAGES, GALLERY } = await import('../public/js/world/landmark-layout.js');
    const terrain = { getTerrainHeight: (x, z) => .2 + x * .05 - z * .04 };
    return { COTTAGES, GALLERY, terrain, collision: new WorldCollisionSystem(terrain) };
};

test('village foundations reach the low corner of each hill and share the lighting material', async () => {
    const THREE = await import('three');
    const { buildVillage } = await import('../public/js/world/village-carpentry.js');
    const { COTTAGES, terrain } = await world();
    const scene = new THREE.Scene();
    const paper = new THREE.MeshStandardMaterial();
    buildVillage(scene, terrain, paper);
    const cottages = scene.children.filter(group => group.name === 'HillsideCottage');
    assert.equal(cottages.length, COTTAGES.length);
    assert.equal(scene.children.length, cottages.length + 1);
    const walk = scene.getObjectByName('HanamiLanternWalk');
    assert.equal(walk.children.length, 3);
    assert.ok(walk.children.every(mesh => mesh.isInstancedMesh));
    const [, red, ivory] = walk.children;
    assert.equal(ivory.material, paper);
    assert.equal(red.count + ivory.count, 21);
    assert.notEqual(red.material.emissive.getHex(), ivory.material.emissive.getHex());
    paper.emissiveIntensity = 0.38;
    assert.equal(red.material.emissiveIntensity, paper.emissiveIntensity);
    scene.updateMatrixWorld(true);
    for (const [i, group] of cottages.entries()) {
        const [frame, lights] = group.children;
        assert.equal(group.children.length, 2);
        assert.ok(frame.isInstancedMesh && frame.userData.cameraSolid && lights.isInstancedMesh);
        assert.equal(lights.material, paper);
        const box = new THREE.Box3().setFromObject(group);
        const h = COTTAGES[i];
        for (const x of [h.minX, h.maxX]) {
            for (const z of [h.minZ, h.maxZ]) {
                const level = terrain.getTerrainHeight(x, z);
                assert.ok(group.position.y >= level);
                assert.ok(box.containsPoint(new THREE.Vector3(x, level, z)));
            }
        }
    }
});

test('homes block movement on all four sides, gallery follows the angle of its base', async () => {
    const { COTTAGES, GALLERY, collision } = await world();
    for (const { x, z, minX, maxX, minZ, maxZ } of COTTAGES) {
        assert.ok(collision.resolveCollision(minX - 1, z, minX, z).x <= minX - .27);
        assert.ok(collision.resolveCollision(maxX + 1, z, maxX, z).x >= maxX + .27);
        assert.ok(collision.resolveCollision(x, minZ - 1, x, minZ).z <= minZ - .27);
        assert.ok(collision.resolveCollision(x, maxZ + 1, x, maxZ).z >= maxZ + .27);
    }
    for (const u of [-1.3, 0, 1.3]) {
        const x = GALLERY.x + Math.cos(GALLERY.yaw) * u;
        const z = GALLERY.z - Math.sin(GALLERY.yaw) * u;
        const pos = collision.resolveCollision(x, z + .8, x, z + .2);
        assert.ok(Math.hypot(pos.x - x, pos.z - z) > .5);
    }
});

test('clock handles midnight, preset names, photo overrides and automatic time', async () => {
    const { TimeOfDaySystem } = await import('../public/js/world/time-of-day-system.js');
    const lighting = new TimeOfDaySystem(null);
    const clock = lighting.clock = {
        time: 12, lockTime(h) { this.time = h; this.locked = true; },
        unlock() { this.locked = false; }
    };
    for (const [setting, time, phase] of [[0, 0, 'night'], ['dawn', 6.5, 'dawn'], [12, 12, 'midday'],
        [18.5, 18.5, 'sunset'], ['night', 22.5, 'night']]) {
        lighting.lockTime(setting, false);
        lighting.update(.5);
        assert.equal(clock.time, time);
        assert.equal(lighting.getPhase().id, phase);
        assert.ok(clock.locked);
    }
    clock.lockTime(0);
    lighting.update(.5);
    assert.equal(lighting.getFormattedTime(), '00:00');
    lighting.lockTime(null, false);
    assert.equal(clock.locked, false);
    clock.time = 11.5;
    lighting.update(.5);
    assert.equal(lighting.getFormattedTime(), '11:30');
});

test('running jump leads with the chosen knee and opposite arm, easing out before landing', async () => {
    const { AnimationLibrary } = await import('../public/js/animation/animation-library.js');
    for (const lead of [1, -1]) {
        const pose = {};
        AnimationLibrary.solveJumpAirborne(0, pose, .75, .32, 1, lead);
        const kneeLead = (pose.RightUpperLeg.x - pose.LeftUpperLeg.x) * lead;
        const armLead = (pose.LeftUpperArm.x - pose.RightUpperArm.x) * lead;
        assert.ok(kneeLead > .4 && armLead > .4);
        AnimationLibrary.solveJumpAirborne(-6, pose, .75, .55, 1, lead);
        assert.ok(Math.abs(pose.RightUpperLeg.x - pose.LeftUpperLeg.x) < kneeLead / 2);
        assert.ok(Math.abs(pose.LeftUpperArm.x - pose.RightUpperArm.x) < armLead / 2);
    }
});
