const test = require('node:test');
const assert = require('node:assert/strict');

const loadWorld = async () => {
    const layout = await import('../public/js/world/landmark-layout.js');
    const { WorldCollisionSystem } = await import('../public/js/world/world-collision-system.js');
    const { SurfaceDetector } = await import('../public/js/world/surface-detector.js');
    const terrain = { getTerrainHeight: () => -1 };
    return { layout, collision: new WorldCollisionSystem(terrain), detector: new SurfaceDetector({ terrain }) };
};

test('bank, bridge, canal and stepping stones match the surface underfoot', async () => {
    const { layout, collision, detector } = await loadWorld();
    for (const bridge of [layout.RICE_BRIDGE, layout.MAPLE_BRIDGE, layout.ONSEN_BRIDGE, layout.RIVER_BRIDGE]) {
        assert.equal(detector.detectSurface(bridge.x, bridge.z).id, 'wood_bridge');
        assert.ok(collision.getWalkableHeight(bridge.x, bridge.z) > -1);
    }
    for (const { x, z, topY } of layout.RIVER_STONES) {
        assert.equal(detector.detect(x, z), 'stone_pavement');
        assert.equal(collision.getWalkableHeight(x, z), topY);
    }
    assert.equal(detector.detect(-26, layout.riverCenterZ(-26) - 4), 'water_deep');
    assert.equal(detector.detect(-26, layout.riverCenterZ(-26) + 6), 'gravel_shoulder');
    assert.equal(detector.detect(layout.RICE_CANAL.x, layout.RICE_CANAL.z), 'water_shallow');
    assert.equal(detector.detect(0, 6), 'grass_meadow');
});

test('each flooded terrace has a dry walkable crosswalk above the water', async () => {
    const { layout, collision, detector } = await loadWorld();
    for (const field of layout.RICE_PADDIES) {
        assert.equal(detector.detect(field.x, field.z), 'water_shallow');
        for (const sign of [-1, 1]) {
            const z = field.z + sign * field.d / 2;
            assert.equal(detector.detect(field.x, z), 'dirt_path');
            const top = layout.riceBermHeight(field.x, z);
            assert.ok(top > field.yWater);
            assert.equal(collision.getWalkableHeight(field.x, z), top);
        }
    }
});

test('tea house steps and stones use the visible floor and correct sounds', async () => {
    const { layout: { TEA_PAVILION: p, TEA_STEPS, TEA_PAVERS }, detector, collision } = await loadWorld();
    for (const step of TEA_STEPS) {
        assert.equal(detector.detect(p.x, p.z + step.dz), 'wood_deck');
        assert.equal(collision.getWalkableHeight(p.x, p.z + step.dz), -1 + step.top);
    }
    for (const { dx, dz } of TEA_PAVERS) {
        assert.equal(detector.detect(p.x + dx, p.z + dz), 'stone_pavement');
        assert.equal(collision.getWalkableHeight(p.x + dx, p.z + dz), -0.9);
    }
});

test('pier widens only at the head and keeps the player clear of its sides', async () => {
    const { layout: { PIER }, detector, collision } = await loadWorld();
    const end = PIER.start + PIER.length;
    const x = PIER.x + PIER.width / 2 + 0.1;
    assert.equal(detector.detect(x, end - 1), 'wood_pier');
    assert.equal(detector.detect(x, end - 6), 'water_deep');
    assert.equal(collision.getWalkableHeight(x, end - 1), PIER.top);
    const nearEdge = collision.resolveCollision(PIER.x, end - 6, x, end - 6);
    assert.ok(nearEdge.x < x - 0.1);
});

test('guide destinations stay outside water, solid props and alpine cliffs', async () => {
    const { detector, collision } = await loadWorld();
    const { destinations } = await import('../public/js/ui/trail-guide.js');
    assert.equal(destinations.length, 15);
    assert.deepEqual(destinations.find(([name]) => name === 'Kumorin gate')?.slice(2), [-31.5,-21.5]);
    for (const [name, vi, x, z] of destinations) {
        assert.ok(vi);
        assert.doesNotMatch(detector.detect(x, z), /^water/, name);
        const p = collision.resolveCollision(x, z, x, z);
        assert.ok(Math.hypot(x - p.x, z - p.z) < 0.001, name);
    }
});
