const test = require('node:test');
const assert = require('node:assert/strict');
const { clockSnapshot } = require('../src/server/realtime/world-clock');

test('welcome before scene startup and paused frames keep the authoritative time', () => {
    const vm = require('node:vm');
    const fs = require('node:fs');
    let now = 0;
    const context = vm.createContext({window:{},performance:{now:()=>now}});
    const code = fs.readFileSync(require.resolve('../public/js/multiplayer-client.js'),'utf8');
    const client = Object.create(vm.runInContext(code.replace(
        'window.multiplayerClient = new MultiplayerClient();','MultiplayerClient.prototype'),context));
    const cycle = fs.readFileSync(require.resolve('../public/js/world/day-night-cycle.js'),'utf8');
    const clock = Object.create(vm.runInContext(cycle.replace(/^import .*$/gm,'')
        .replace(/^export /gm,'')+'\nDayNightCycleSystem.prototype',context));
    clock.time = 12;
    client.receiveWorldTime({gameTime:16,cycleMinutes:24});
    now = 1000;
    client.receiveWorldTime({gameTime:23.95,cycleMinutes:24});
    now += 6000;
    context.window.dayNightCycleSystem = clock;
    client.attachWorldClock(clock);
    assert.ok(Math.abs(clock.time-.05)<1e-8);
    assert.equal(client.pendingWorldTime,null);
    now += 30000;
    clock.advance(.1);
    assert.ok(Math.abs(clock.time-.55)<1e-8);
    clock.isLocked = true;
    clock.lockedHour = 0;
    client.receiveWorldTime({gameTime:18,cycleMinutes:24});
    now += 6000;
    clock.advance(.1);
    assert.equal(clock.time,0);
    assert.ok(Math.abs(clock.targetServerTime-18.1)<1e-8);
});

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
