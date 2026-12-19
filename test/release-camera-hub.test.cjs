const test = require('node:test');
const assert = require('node:assert/strict');

test('overlook gravel follows the hillside across the old invisible platform edge', async () => {
    const { ALPINE_OVERLOOK, getOverlookFloor } = await import('../public/js/world/landmark-layout.js');
    const terrain = { getTerrainHeight: (x,z) => 6.65 - .24*(z+48) };
    const pad = ALPINE_OVERLOOK.gravelPad;
    for (const {x,z} of [ALPINE_OVERLOOK, ALPINE_OVERLOOK.telescope,
        {x:32.85,z:-45.49}, {x:32.85,z:-45.66}]) {
        assert.equal(getOverlookFloor(terrain,x,z),terrain.getTerrainHeight(x,z)+pad.lift);
    }
    assert.equal(getOverlookFloor(terrain,36,-46),terrain.getTerrainHeight(36,-46));
});

test('Sakura Hub entrance clears the crown and permits a low unobstructed view', async () => {
    const { HUB_DECK, HUB_ENTRANCE_SIGN, hubEntranceClearance } = await import('../public/js/world/hub-layout.js');
    const eye = {x:17.79, y:HUB_DECK.surfaceY+1.22, z:-12};
    const pitch = .31;
    const rise = Math.sin(pitch) + .43 / 5.4;
    const length = Math.hypot(Math.cos(pitch),rise);
    const ray = {x:-Math.cos(pitch)/length, y:rise/length, z:0};
    const stop = hubEntranceClearance(eye,ray,5.4);
    assert.ok(stop > 1 && eye.x + ray.x * stop > HUB_ENTRANCE_SIGN.x + .2);
    assert.equal(hubEntranceClearance(eye,{x:-1,y:0,z:0},5.4),5.4);
    assert.equal(hubEntranceClearance(eye,{...ray,x:-ray.x},5.4),5.4);
});

test('the coastal road runs through the beach gate and its landing in both directions', async () => {
    const { PathSystem } = await import('../public/js/world/path-system.js');
    const { TORII_DESTINATIONS } = await import('../public/js/world/torii-warp-system.js');
    const { WorldCollisionSystem } = await import('../public/js/world/world-collision-system.js');
    const gate = TORII_DESTINATIONS.find(d => d.id === 'south_pier');
    const terrain = { getTerrainHeight: () => 0 };
    const world = new WorldCollisionSystem(terrain, {toriiWarp: { group: {
        children: [{position:gate.pos, rotation:{y:gate.rotY}}]
    } }});
    const curve = new PathSystem(null, terrain).createMainCurve();
    const points = curve.getSpacedPoints(Math.ceil(curve.getLength()*10)).filter(p => p.z > 59);
    for (const dz of [0,gate.spawnOffset.z]) {
        assert.ok(points.some(p => Math.hypot(p.x-gate.pos.x,p.z-gate.pos.z-dz)<.1));
    }
    for (const direction of [points,points.slice().reverse()]) {
        let last = direction[0];
        for (const p of direction) {
            const q = world.resolveCollision(last.x,last.z,p.x,p.z);
            assert.ok(Math.hypot(q.x-p.x,q.z-p.z) < .001);
            last = q;
        }
    }
});

test('portrait camera sweep hits the Hub shoji between wooden slats', async t => {
    const THREE = await import('three');
    const { HUB_DECK } = await import('../public/js/world/hub-layout.js');
    const { buildDeveloperHubFurniture, createFurnitureMaterials } = await import('../public/js/world/hub-furniture.js');
    const previous = globalThis.document;
    t.after(() => {
        if (previous === undefined) delete globalThis.document;
        else globalThis.document = previous;
    });
    // No WebGL context is needed for sign textures or the ray test.
    const pen = {
        createLinearGradient: () => ({ addColorStop() {} }),
        fillRect() {}, strokeRect() {}, fillText() {}, beginPath() {}, moveTo() {}, bezierCurveTo() {}, stroke() {}
    };
    globalThis.document = { createElement: () => ({ getContext: () => pen }) };
    const materials = createFurnitureMaterials();
    const hub = buildDeveloperHubFurniture({ getTerrainHeight: () => 0 }, materials, null);
    hub.updateMatrixWorld(true);
    const obstacles = [];
    hub.traverse(obj => {
        if (obj.isMesh && obj.userData.cameraSolid) obstacles.push(obj);
    });
    const yaw = -3.378;
    const eye = new THREE.Vector3(22, HUB_DECK.surfaceY + 1.25, -12.7);
    const direction = new THREE.Vector3(Math.sin(yaw), .28, Math.cos(yaw)).normalize();
    const [hit] = new THREE.Raycaster(eye, direction, .08, 5).intersectObjects(obstacles, false);
    assert.ok(hit && hit.distance > 3 && hit.distance < 3.5);
    assert.equal(hit.object.material, materials.paper);
    assert.equal(hit.object.castShadow, false);
    assert.equal(hit.object.receiveShadow, false);
});
