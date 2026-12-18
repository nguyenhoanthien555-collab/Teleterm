const { test } = require('node:test');
const assert = require('node:assert/strict');

test('NPC hair retains visible skinning and follows the animated head in shadow passes', async () => {
    const THREE = await import('three');
    const { attachHairShadow } = await import('../public/js/npc/npc-life-system.js');
    const npc = new THREE.Group(), head = new THREE.Bone();
    const hair = new THREE.SkinnedMesh();
    hair.name = 'Hair001_(merged)_1';
    hair.castShadow = true;
    npc.add(head, hair);
    attachHairShadow(npc, null);
    assert.ok(hair.castShadow);
    attachHairShadow(npc, head);
    attachHairShadow(npc, head);
    assert.equal(head.children.length, 1);
    const proxy = head.children[0];
    assert.equal(hair.castShadow, false);
    assert.ok(hair.visible && proxy.castShadow);
    assert.ok(!proxy.material.colorWrite && !proxy.material.depthWrite);
    assert.ok(proxy.geometry.attributes.position.count / 3 < 100);
    head.position.x = 3;
    assert.equal(proxy.getWorldPosition(new THREE.Vector3()).x, 3);
});
