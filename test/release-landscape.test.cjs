const test = require('node:test');
const assert = require('node:assert/strict');

test('atlas keeps every pin readable at each destination and leaves the player visible', async () => {
    const { destinations, atlasPins } = await import('../public/js/ui/trail-guide.js');
    for (const [, , x, z] of destinations) {
        const pins = atlasPins({ x, z });
        assert.equal(pins.length, destinations.length);
        pins.forEach((pin, i) => {
            assert.ok(Math.hypot(x - pin.x, z - pin.z) >= 10);
            for (const other of pins.slice(i + 1)) {
                assert.ok(Math.hypot(pin.x - other.x, pin.z - other.z) >= 13);
            }
        });
    }
});

test('Valley clusters have finite geometry and protect the harbour while leaving fishing lanes free', async () => {
    const { Scene } = await import('three');
    const { buildValleyRenewal } = await import('../public/js/world/valley-renewal.js');
    const { WorldCollisionSystem } = await import('../public/js/world/world-collision-system.js');
    const { PIER, ONSEN_POOL, RICE_BRIDGE } = await import('../public/js/world/landmark-layout.js');
    const scene = new Scene(), terrain = { getTerrainHeight: (x, z) => Math.cos(z * .1) + Math.sin(x * .08) };
    const group = buildValleyRenewal(scene, terrain);
    assert.ok(group.children.length > 0 && group.children.length <= 10);
    assert.ok(group.children.every(mesh => Number.isFinite(mesh.geometry.boundingSphere.radius)));
    const collision = new WorldCollisionSystem(terrain, { scene });
    assert.ok(collision.obstacles.some(box => box.minX < -4 && box.maxX > -4 && box.minZ < 62 && box.maxZ > 62));
    for (const [x,z] of [[PIER.x,PIER.start+PIER.length-1], [ONSEN_POOL.x,ONSEN_POOL.exitZ], [RICE_BRIDGE.x,RICE_BRIDGE.z]]) {
        assert.ok(scene.userData.valleySolids.every(b => x < b.minX-.5 || x > b.maxX+.5 || z < b.minZ-.5 || z > b.maxZ+.5));
    }
    assert.ok(PIER.benchOffsetX < -1 && PIER.benchOffsetX - 1 > -PIER.headWidth / 2);
});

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

test('pier ramp joins sand to planks without a step or a phantom floor outside the boardwalk', async () => {
    const { layout: { PIER }, detector, collision } = await loadWorld();
    const { x, rampStart, start, top, width } = PIER;
    collision.terrain = { getTerrainHeight: () => -0.15 };
    const toe = collision.getWalkableHeight(x, rampStart);
    assert.ok(Math.abs(toe + 0.15) < 0.03);
    for (let i = 0; i <= 10; i++) {
        const z = rampStart + (start - rampStart) * i / 10;
        assert.equal(detector.detect(x, z), 'wood_pier');
        assert.ok(Math.abs(collision.getWalkableHeight(x, z) - (toe + (top - toe) * i / 10)) < 1e-6);
        assert.equal(collision.getWalkableHeight(x + width / 2 + 0.01, z), -0.15);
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

test('terrain patches preserve each face once and share grid normals at uneven boundaries', async () => {
    const { PlaneGeometry, MeshStandardMaterial, Vector3 } = await import('three');
    const { terrainPatches } = await import('../public/js/world/terrain-system.js');
    const grid = new PlaneGeometry(14, 10, 7, 5);
    grid.rotateX(-Math.PI / 2);
    const patches = terrainPatches(grid, new MeshStandardMaterial(), 7, 5, 3);
    assert.equal(patches.children.length, 6);
    const faces = index => {
        const keys = [];
        for (let i = 0; i < index.count; i += 3) keys.push(index.array.slice(i, i + 3).join(','));
        return keys;
    };
    const rendered = [];
    for (const { geometry } of patches.children) {
        assert.equal(geometry.attributes.normal, grid.attributes.normal);
        assert.equal(geometry.attributes.position, grid.attributes.position);
        for (const i of geometry.index.array) {
            assert.ok(geometry.boundingBox.containsPoint(new Vector3().fromBufferAttribute(grid.attributes.position, i)));
        }
        rendered.push(...faces(geometry.index));
    }
    assert.deepEqual(rendered.sort(), faces(grid.index).sort());
});

test('meadow buffers restore the same flowers after a teleport and skip small moves', async () => {
    const THREE = await import('three');
    const { VegetationSystem } = await import('../public/js/world/vegetation-system.js');
    const path = { pathCurve: new THREE.LineCurve3(new THREE.Vector3(0, 0, 0), new THREE.Vector3(102, 0, 0)),
        branchCurves: [], distanceToEdge: () => 1 };
    const meadow = new VegetationSystem(new THREE.Scene(), { getTerrainHeight: () => 0 }, path);
    meadow.build();
    const view = new THREE.Vector3();
    meadow.updateView(view);
    const mesh = meadow.yellowFlowerMesh;
    const snapshot = () => mesh.instanceMatrix.array.slice(0, mesh.count * 16);
    const here = snapshot(), version = mesh.instanceMatrix.version;
    assert.ok(here.length > 0 && here.length < meadow.patches[0].source.length);
    meadow.updateView(new THREE.Vector3(1, 0, 0));
    assert.equal(mesh.instanceMatrix.version, version);
    meadow.updateView(new THREE.Vector3(100, 0, 0));
    assert.notDeepEqual(snapshot(), here);
    meadow.updateView(view);
    assert.deepEqual(snapshot(), here);
});
