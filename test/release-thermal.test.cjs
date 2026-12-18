const test = require('node:test');
const assert = require('node:assert/strict');

async function fixture(t) {
    const { ThermalGovernor } = await import('../public/js/core/thermal-governor.js');
    const modes = new Set();
    global.document = { hidden: false, body: { classList: { contains: name => modes.has(name) } } };
    global.window = {};
    t.after(() => {
        delete global.document;
        delete global.window;
    });
    const governor = Object.create(ThermalGovernor.prototype);
    governor.ow = { fpsCap: 60, isExploreMode: true, keys: {}, joystickVector: { x: 0, y: 0 } };
    governor.lastInputTime = performance.now() - 4500;
    governor.idleThresholdMs = 3000;
    function check(state, fps) {
        governor.evaluateState();
        assert.equal(governor.currentState, state);
        assert.equal(governor.targetFPS, fps);
        if (state !== 'PAUSED') assert.equal(governor.targetInterval, fps ? 1000 / fps : 0);
    }
    return { governor, world: governor.ow, modes, check };
}

test('persistent auto-run and diagonal touch input keep walking and riding active', async t => {
    const { world, check } = await fixture(t);
    for (const cycling of [false, true]) {
        world.isCycling = cycling;
        world.keys.autoRun = true;
        check('ACTIVE', 60);
        world.keys.autoRun = false;
        check('IDLE', 30);
        world.joystickVector = { x: .11, y: -.11 };
        check('ACTIVE', 60);
        world.joystickVector = { x: 0, y: .14 };
        check('IDLE', 30);
    }
});

test('auto-run respects configured FPS, cooling and background state priorities', async t => {
    const { world, modes, governor, check } = await fixture(t);
    world.keys.autoRun = true;
    world.fpsCap = 0;
    check('ACTIVE', 0);
    governor.isCoolingMode = true;
    check('ACTIVE', 45);
    world.fpsCap = 30;
    check('ACTIVE', 30);
    modes.add('mode-focus');
    check('FOCUS', 10);
    modes.add('launcher-active');
    check('LAUNCHER', 12);
    document.hidden = true;
    check('PAUSED', 0);
});
