const assert = require('node:assert/strict');
const test = require('node:test');

test('region edges prefer a containing zone and resolve overlaps by nearest centre', async () => {
    const { WorldRegionSystem } = await import('../public/js/world/world-region-system.js');
    const system = new WorldRegionSystem();
    const regions = system.getAllRegions();
    for (const { bounds: b, center } of regions) {
        for (const delta of [-.01, 0, .01]) {
            for (const [x,z] of [[b.minX+delta,center.z],[b.maxX+delta,center.z],
                [center.x,b.minZ+delta],[center.x,b.maxZ+delta]]) {
                const matches = regions.filter(({bounds:r}) => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ);
                const distance = ({center:c}) => Math.hypot(c.x-x,c.z-z);
                const expected = (matches.length ? matches : [...regions]).sort((a,b) => distance(a)-distance(b))[0];
                assert.equal(system.getRegionAt(x,z).id, expected.id, `boundary at ${x},${z}`);
            }
        }
    }
});

test('all ten region centers resolve to their own biome', async () => {
    const { WorldRegionSystem } = await import('../public/js/world/world-region-system.js');
    const regions = new WorldRegionSystem();
    assert.equal(regions.getAllRegions().length, 10);
    for (const region of regions.getAllRegions()) {
        assert.equal(regions.getRegionAt(region.center.x, region.center.z).id, region.id, region.name);
    }
});

test('entering Maple Valley updates the ambience once', async () => {
    const { WorldRegionSystem } = await import('../public/js/world/world-region-system.js');
    const regions = new WorldRegionSystem();
    const changes = [];
    regions.onRegionChange((region, previous) => changes.push([region.id, previous]));
    regions.update(35, -28);
    regions.update(35.1, -28.1);
    assert.deepEqual(changes, [['maple_valley', 'developer_hub']]);
});
