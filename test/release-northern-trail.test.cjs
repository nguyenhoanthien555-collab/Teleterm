const test = require('node:test');
const assert = require('node:assert/strict');

test('alpine and cedar destinations keep the lane open between solid lamps', async () => {
    const { Scene } = await import('three');
    const { buildNorthernTrail } = await import('../public/js/world/northern-trail.js');
    const { SUMMIT, CEDAR_WOODS } = await import('../public/js/world/landmark-layout.js');
    const { SUMMIT_SHRINE, SUMMIT_LAMPS, CEDAR_LAMPS } = await import('../public/js/world/northern-layout.js');
    const { WorldCollisionSystem } = await import('../public/js/world/world-collision-system.js');
    const terrain = { getTerrainHeight: (x, z) => x * .04 - z * .1 };
    const scene = new Scene();
    buildNorthernTrail(scene, terrain);
    const world = new WorldCollisionSystem(terrain, { scene });
    for (let z = -47; z >= -60; z -= .25) {
        const x = -25 + Math.max(0, -55 - z) / 5;
        for (const offset of [-.55, 0, .55]) {
            const resolved = world.resolveCollision(x + offset, z + .25, x + offset, z);
            assert.ok(Math.hypot(resolved.x - x - offset, resolved.z - z) < .001, 'cedar walk at ' + z);
        }
    }
    let meshes = 0;
    scene.traverse(node => {
        if (!node.isMesh) return;
        meshes++;
        node.computeBoundingSphere ? node.computeBoundingSphere() : node.geometry.computeBoundingSphere();
        assert.ok(Number.isFinite((node.boundingSphere ?? node.geometry.boundingSphere).radius));
    });
    assert.ok(meshes > 0 && meshes <= 6);
    for (const {x, z} of [SUMMIT, CEDAR_WOODS]) {
        const result = world.resolveCollision(x, z + .1, x, z);
        assert.ok(Math.hypot(result.x - x, result.z - z) < .001);
    }
    for (const {x, z} of [SUMMIT_SHRINE, ...SUMMIT_LAMPS, ...CEDAR_LAMPS]) {
        const result = world.resolveCollision(x, z + .8, x, z + .1);
        assert.ok(Math.hypot(result.x - x, result.z - z) > .45);
    }
});
