const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

test('the browser resolves each shared game module to one URL including cache keys', () => {
    const root = path.resolve(__dirname, '../public');
    const modules = new Map();
    const shared = new Set(['player-inventory', 'audio-context-manager', 'teleterm-icons',
        'zen-fishing-system', 'ghibli-sky-dome', 'hub-furniture', 'ocean-shader']);
    for (const file of ['index.html', 'app.js', ...fs.readdirSync(path.join(root, 'js'), {recursive: true})
        .filter(name => name.endsWith('.js')).map(name => 'js/' + name)]) {
        const text = fs.readFileSync(path.join(root, file), 'utf8');
        const base = new URL(file.replaceAll('\\', '/'), 'https://game.local/');
        for (const [, src] of text.matchAll(/(?:\bfrom\s*|\bsrc=|\bimport\s*\(?\s*)['"]([^'"]+\.js(?:\?[^'"]+)?)['"]/g)) {
            const url = new URL(src, base);
            const name = path.posix.basename(url.pathname, '.js');
            if (!shared.has(name)) continue;
            if (!modules.has(name)) modules.set(name, new Set());
            modules.get(name).add(url.href);
        }
    }
    for (const name of shared) {
        const urls = [...(modules.get(name) || [])];
        assert.equal(urls.length, 1, name + ' resolves to ' + urls.join(', '));
    }
});

test('cast starts at rod tip and lands on the animated surface without moving the server target', async () => {
    const THREE = await import('three');
    const { ZenFishingSystem } = await import('../public/js/minigames/zen-fishing-system.js');
    const { oceanDisplacement } = await import('../public/js/world/ocean-shader.js');
    let time = 0;
    const fish = new ZenFishingSystem(new THREE.Scene(), null, { oceanTime: () => time });
    const rod = new THREE.Object3D();
    new THREE.Group().add(rod);
    rod.position.set(12, 1.7, 100);
    fish.bobberPos.set(12, -.28, 104);
    fish.currentWaterBiome = 'south_pier';
    fish.state = 'CASTING';
    fish.stateTimer = .55;
    fish.playSplashSound = () => {};
    fish.update(0, null, rod);
    assert.deepEqual(fish.bobberMesh.position.toArray(), rod.position.toArray());
    fish.update(.275, null, rod);
    assert.ok(fish.bobberMesh.position.y > rod.position.y);
    assert.equal(fish.rippleMesh.visible, false);
    fish.update(.275, null, rod);
    assert.equal(fish.state, 'FLOATING');
    assert.equal(fish.rippleMesh.visible, true);
    for (time = 0; time < 10; time++) {
        fish.update(.016, null, rod);
        assert.equal(fish.bobberPos.y, -.28);
        assert.equal(fish.targetWaterY, -.28 + oceanDisplacement(12, 104, time));
        assert.ok(Math.abs(fish.bobberMesh.position.y - fish.targetWaterY) < .05);
    }
    fish.cancelFishing();
    assert.equal(fish.rippleMesh.visible, false);
});
