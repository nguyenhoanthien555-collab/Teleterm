const test = require('node:test');
const assert = require('node:assert/strict');
const { clockSnapshot } = require('../src/server/realtime/world-clock');

test('world snapshots use the packet timestamp independently of the broadcast interval', () => {
    const anchor = Object.freeze({gameTime:12,cycleMinutes:24,lastTick:1000});
    for (const [elapsed,hour] of [[1700,12.0283],[9900,12.165],[23000,12.3833],[1440000,12]]) {
        assert.deepEqual(clockSnapshot(anchor, 1000+elapsed),
            {gameTime:hour,cycleMinutes:24,serverTime:1000+elapsed});
    }
});

test('reset and rounding at midnight respect custom cycle length', () => {
    const anchor = {gameTime:23.999,cycleMinutes:48,lastTick:2000};
    assert.equal(clockSnapshot(anchor,2119).gameTime,0);
    assert.equal(clockSnapshot(anchor,2240).gameTime,.001);
    Object.assign(anchor,{gameTime:5,lastTick:3000});
    assert.equal(clockSnapshot(anchor,63000).gameTime,5.5);
});
