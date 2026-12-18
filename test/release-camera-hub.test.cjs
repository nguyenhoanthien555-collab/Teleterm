const test = require('node:test');
const assert = require('node:assert/strict');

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
