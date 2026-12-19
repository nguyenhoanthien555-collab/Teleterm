const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');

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
