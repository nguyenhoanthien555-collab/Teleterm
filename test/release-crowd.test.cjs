const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

test('instanced faces pack all active expressions and clear reused rows for color and shadow', async()=>{
    const {CrowdRenderer} = await import('../public/js/animation/crowd-renderer.js');
    const THREE = await import('three');
    const geo = new THREE.BoxGeometry();
    geo.morphAttributes.position = Array(57).fill(geo.attributes.position);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(70,1,.1,100);
    const batch = new CrowdRenderer(scene);
    const peers = new Map();
    for (let i=0;i<12;i++) {
        const mesh = new THREE.SkinnedMesh(geo,new THREE.MeshStandardMaterial());
        const group = new THREE.Group();
        group.position.z = -10;
        group.add(mesh);
        scene.add(group);
        mesh.bind(new THREE.Skeleton([new THREE.Bone()]),new THREE.Matrix4());
        peers.set(i,{group,avatarMesh:group,reduced:true,detailParts:[{mesh,geo:null}],mesh});
    }
    scene.updateMatrixWorld();
    const draw = ()=>batch.draw(peers,camera,{capabilities:{maxVertexTextures:16,maxTextureSize:2048}});
    const first = peers.get(0).mesh.morphTargetInfluences;
    first[2] = -.25;
    first[56] = .5;
    peers.get(1).mesh.morphTargetInfluences.fill(.125);
    draw();
    const part = batch.parts[0];
    const vertex = geo.getAttribute('peerVertex');
    assert.equal(vertex.count,geo.attributes.position.count);
    assert.ok(vertex.array.every((value,index)=>value===index));
    const {data,width} = part.morphTexture.image;
    assert.equal(width,58);
    assert.deepEqual([...data.slice(0,6)],[.75,2,2,-.25,56,.5]);
    assert.deepEqual([...data.slice(116,120)], [1-57*.125,57,0,.125]);
    assert.deepEqual([...data.slice(230,232)], [56,.125]);
    first.fill(0);
    geo.morphTargetsRelative = true;
    draw();
    assert.equal(geo.getAttribute('peerVertex'),vertex);
    assert.deepEqual([...data.slice(0,2)], [1,0]);
    assert.deepEqual([...data.slice(116,118)], [1,57]);
    for (const [material,shader] of [[part.material,'standard'],[part.customDepthMaterial,'depth']]) {
        const program = {uniforms:{},vertexShader:THREE.ShaderLib[shader].vertexShader};
        material.onBeforeCompile(program);
        assert.match(program.vertexShader,/int activeShapes/);
        assert.match(program.vertexShader,/getMorph\(int\(peerVertex\)/);
        assert.match(program.vertexShader,/transformed \+= getMorph/);
        assert.match(program.vertexShader,/objectNormal \+= getMorph/);
        assert.doesNotMatch(program.vertexShader,/#include <morphinstance_vertex>/);
    }
    batch.restore();
    batch.release();
});

test('the batch keeps one palette per pose, excludes near and incompatible skins and restores sources', async () => {
    const {CrowdRenderer} = await import('../public/js/animation/crowd-renderer.js');
    const THREE = await import('three');
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(70, 1, .1, 100);
    const renderer = {capabilities:{maxVertexTextures:16,maxTextureSize:2048}};
    const batch = new CrowdRenderer(scene);
    const geo = new THREE.BoxGeometry();
    const peers = new Map();
    for (let i=0;i<12;i++) {
        const group = new THREE.Group();
        group.position.set(i*.1,0,-10);
        scene.add(group);
        const bone = new THREE.Bone();
        const mesh = new THREE.SkinnedMesh(geo,new THREE.MeshStandardMaterial({color:i ? 'blue':'red'}));
        mesh.castShadow = true;
        mesh.bind(new THREE.Skeleton([bone]), new THREE.Matrix4());
        group.add(bone,mesh);
        peers.set(i,{group,avatarMesh:group,reduced:true,detailParts:[{mesh,geo:null}],mesh});
    }
    peers.get(9).mesh.bindMatrix.makeScale(2,2,2);
    peers.get(10).group.position.x = 30;
    peers.get(11).reduced = false;
    const actor = peers.get(1);
    actor.avatarMesh = new THREE.Group();
    actor.group.add(actor.avatarMesh);
    actor.avatarMesh.add(actor.mesh);
    scene.updateMatrixWorld();
    batch.draw(peers,camera,renderer);
    assert.equal(batch.count,9);
    assert.equal(actor.avatarMesh.visible,false);
    assert.ok(Math.abs(batch.texture.image.data[16+12]-.1)<1e-6);
    assert.deepEqual([...batch.parts[0].instanceColor.array.slice(0,6)],[1,0,0,0,0,1]);
    for (const [i,p] of peers) assert.equal(p.mesh.visible,i>=9);
    assert.ok(batch.parts[0].customDepthMaterial);
    batch.restore();
    assert.equal(actor.avatarMesh.visible,true);
    for (const p of peers.values()) assert.ok(p.mesh.visible);
    actor.handheldItemMesh = new THREE.Mesh();
    actor.avatarMesh.add(actor.handheldItemMesh);
    batch.draw(peers,camera,renderer);
    assert.equal(actor.avatarMesh.visible,true);
    assert.equal(actor.mesh.visible,false);
    batch.restore();
    peers.delete(11);
    batch.draw(peers,camera,renderer);
    assert.equal(batch.parts.length,0);
    assert.equal(batch.texture,null);
    assert.equal(scene.children.length,12);
});

test('only identical skin bindings share a palette inside one remote clone', () => {
    const code = fs.readFileSync(require.resolve('../public/js/multiplayer-client.js'), 'utf8');
    const share = vm.runInNewContext(code.replace(
        'window.multiplayerClient = new MultiplayerClient();', 'shareRemoteSkinPalettes'));
    const matrix = value => ({value, equals:other => other.value === value});
    const a = {}, b = {}, inverses = [matrix(1),matrix(2)];
    const mesh = (bones=[a,b], boneInverses=inverses) => ({isSkinnedMesh:true, skeleton:{bones,boneInverses}});
    const parts = [mesh(),mesh(),mesh([b,a]),mesh([a,b],[matrix(3),matrix(2)]),
        mesh([a,b],[matrix(1),matrix(2)])];
    share({traverse:fn => parts.forEach(fn)});
    assert.equal(parts[0].skeleton,parts[1].skeleton);
    assert.notEqual(parts[0].skeleton,parts[2].skeleton);
    assert.notEqual(parts[0].skeleton,parts[3].skeleton);
    assert.equal(parts[0].skeleton,parts[4].skeleton);
    const separate = mesh();
    share({traverse:fn => fn(separate)});
    assert.notEqual(parts[0].skeleton,separate.skeleton);
});

test('crowd detail swaps shared indices with hysteresis and restores the original on exit', () => {
    const code = fs.readFileSync(require.resolve('../public/js/multiplayer-client.js'), 'utf8');
    const {updateCrowdDetail, reducedMeshes} = vm.runInNewContext(code.replace(
        'window.multiplayerClient = new MultiplayerClient();', '({updateCrowdDetail, reducedMeshes})'));
    const source = { index:{count:30000}, attributes:{position:{}}, groups:[], morphAttributes:{} };
    const low = { index:{count:7500} };
    const hair = { name:'Hair001', isSkinnedMesh:true, geometry:source };
    const face = { ...hair, geometry:{...source, morphAttributes:{position:[{}]}} };
    const peer = { avatarMesh:{traverse:fn => [hair,face].forEach(fn)} };
    reducedMeshes.set(source, source);
    updateCrowdDetail(peer,true,8);
    assert.equal(hair.geometry,source);
    reducedMeshes.set(source,low);
    updateCrowdDetail(peer,true,8);
    assert.equal(hair.geometry,low);
    assert.equal(peer.detailParts.length,1);
    updateCrowdDetail(peer,true,6.5);
    assert.equal(hair.geometry,low);
    updateCrowdDetail(peer,true,5.9);
    assert.equal(hair.geometry,source);
    updateCrowdDetail(peer,true,6.5);
    assert.equal(hair.geometry,source);
    updateCrowdDetail(peer,true,10);
    updateCrowdDetail(peer,false,10);
    assert.equal(hair.geometry,source);
});
