const test = require('node:test');
const assert = require('node:assert/strict');

test('Hub timbers block labels at their physical widths without blocking the open aisle', async () => {
    const {WorldCollisionSystem} = await import('../public/js/world/world-collision-system.js');
    const collision = new WorldCollisionSystem({getTerrainHeight:()=>0});
    const p = (x,y,z)=>({x,y,z});
    const blocked = (a,b)=>collision.labelOccluded(a,b);
    const camera = p(13.258882,3.163806,-6.456803);
    for (const y of [2.301464,2.651464]) {
        const head = p(17.744747,y,-13.554551);
        assert.ok(blocked(camera,head));
        assert.ok(blocked(head,camera));
    }
    for (const [x,z,half,top] of [
        [15.93,-10.8,.065,3.74],[15.93,-13.2,.065,3.74],
        [16.45,-12.66,.085,4.14],[16.45,-15.67,.085,4.14],
        [25.25,-12.66,.085,4.14],[25.25,-15.67,.085,4.14]
    ]) {
        const across = (offset,y)=>blocked(p(x+offset,y,z-.3),p(x+offset,y,z+.3));
        assert.ok(across(half-.01,2));
        assert.ok(!across(half+.01,2));
        assert.ok(!across(0,top+.01));
        assert.ok(!across(0,1.18));
        assert.ok(!blocked(p(x,2,z-.3),p(x,2,z-.15)));
    }
    assert.ok(blocked(p(20,2.6,-16),p(20,2.6,-15)));
    assert.ok(!blocked(p(20,4,-16),p(20,4,-15)));
    assert.ok(!blocked(p(16,2,-12),p(27,2,-12)));
});

test('closed houses reject interior warps and mask labels without blocking overhead views', async () => {
    const THREE = await import('three');
    const {buildValleyRenewal} = await import('../public/js/world/valley-renewal.js');
    const {WorldCollisionSystem} = await import('../public/js/world/world-collision-system.js');
    const scene = new THREE.Scene(), terrain = {getTerrainHeight:()=>0};
    buildValleyRenewal(scene,terrain);
    scene.updateMatrixWorld();
    const collision = new WorldCollisionSystem(terrain,{scene});
    assert.equal(collision.buildings.length,8);
    assert.ok(collision.buildingExit(-22,61).z > 63.1);
    assert.equal(collision.buildingExit(-38,62),null);
    const block = scene.getObjectByName('FisherQuarter');
    assert.equal(block.userData.cameraSolid,true);
    for (const b of collision.buildings) {
        const x = (b.minX+b.maxX)/2, z = (b.minZ+b.maxZ)/2;
        const pos = collision.buildingExit(x,z);
        assert.equal(collision.buildingExit(pos.x,pos.z),null);
        const a = new THREE.Vector3(x,2,b.minZ-2), c = new THREE.Vector3(x,2,b.maxZ+2);
        assert.ok(collision.buildingOccludes(a,c));
        assert.ok(collision.labelOccluded(a,c));
        assert.ok(collision.buildingOccludes(c,a));
        if (b.awning) {
            for (const [start,dz] of [[a,1],[c,-1]]) {
                const ray = new THREE.Raycaster(start,new THREE.Vector3(0,0,dz),.08,3);
                assert.ok(ray.intersectObject(block).length);
            }
        }
        a.y = c.y = b.roofY + 2;
        assert.equal(collision.buildingOccludes(a,c),false);
        assert.equal(collision.labelOccluded(a,c),false);
    }
    assert.equal(collision.buildingOccludes({x:-16.3,y:2,z:55},{x:-16.3,y:2,z:66}),false);
});

test('Sakura label occlusion respects yaw, scale, taper, height and segment endpoints', async () => {
    const THREE = await import('three');
    const {WorldCollisionSystem} = await import('../public/js/world/world-collision-system.js');
    const scene = new THREE.Scene();
    const mesh = new THREE.InstancedMesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial(), 2);
    mesh.name = 'TreeTrunks';
    const transform = new THREE.Matrix4().makeRotationY(.63)
        .scale(new THREE.Vector3(.9,1.25,.73)).setPosition(85,2,86);
    mesh.setMatrixAt(0, transform);
    mesh.setMatrixAt(1, new THREE.Matrix4().makeTranslation(95,0,95));
    scene.add(mesh);
    const collision = new WorldCollisionSystem(null,{scene});
    transform.multiply(new THREE.Matrix4().makeRotationZ(-.06).setPosition(.12,2.8,0));
    const p = (x,y,z) => new THREE.Vector3(x,y,z).applyMatrix4(transform);
    assert.ok(collision.labelOccluded(p(0,0,-2),p(0,0,2)));
    assert.ok(collision.labelOccluded(p(0,0,2),p(0,0,-2)));
    assert.equal(collision.labelOccluded(p(0,0,-2),p(0,0,-1)),false);
    for (const y of [-3,3]) assert.equal(collision.labelOccluded(p(0,y,-2),p(0,y,2)),false);
    assert.ok(collision.labelOccluded(p(0,-4,0),p(0,4,0)));
    assert.equal(collision.labelOccluded(p(.26,2,-2),p(.26,2,2)),false);
    assert.ok(collision.labelOccluded(p(.26,-2,-2),p(.26,-2,2)));
    assert.ok(collision.labelOccluded({x:95,y:1,z:93},{x:95,y:1,z:97}));
});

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

test('Hub camera checks the beam only where its sight line crosses the roof footprint', async () => {
    const {crossesHubRoof} = await import('../public/js/world/hub-layout.js');
    const eye = {x:17.8,y:2.41,z:-9.35};
    assert.ok(crossesHubRoof(eye,{x:0,y:.375,z:-.927},5.4));
    assert.ok(!crossesHubRoof(eye,{x:0,y:.138,z:-.99},5.4));
    assert.ok(!crossesHubRoof(eye,{x:0,y:.375,z:.927},5.4));
    assert.ok(!crossesHubRoof(eye,{x:0,y:.375,z:-.927},2.5));
    assert.ok(crossesHubRoof({x:15,y:2.41,z:-14},{x:.8,y:.6,z:0},5));
    assert.ok(!crossesHubRoof({x:15,y:2.41,z:-14},{x:0,y:.6,z:-.8},5));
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
