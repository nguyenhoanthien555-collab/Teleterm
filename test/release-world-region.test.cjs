const assert = require('node:assert/strict');
const test = require('node:test');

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
