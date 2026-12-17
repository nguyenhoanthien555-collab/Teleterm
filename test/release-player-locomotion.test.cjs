const assert = require('node:assert/strict');
const fs = require('node:fs/promises');
const path = require('node:path');
const { test } = require('node:test');

test('keyboard and touch use matching speed limits with an optional precision walk', async () => {
    const { PlayerLocomotion } = await import('../public/js/interaction/player-locomotion.js');
    for (const [input, y, expected] of [
        [{ forward: true }, 0, 3.8],
        [{ forward: true, walk: true }, 0, 2.15],
        [{ autoRun: true }, 0, 7.2],
        [{}, 1, 7.2],
        [{}, 0.1, 0]
    ]) {
        const movement = new PlayerLocomotion();
        const pos = { x: 0, z: 0 };
        const keys = { left: false, right: false, backward: false, forward: false, ...input };
        for (let i = 0; i < 60; i++) movement.update(pos, keys, { x: 0, y }, 0, 1 / 60, true);
        assert.ok(Math.abs(movement.speed - expected) < 0.001);
        assert.ok(pos.z <= 0);
    }
});

test('a sprint reversal brakes and turns before accelerating in the new direction', async () => {
    const source = await fs.readFile(path.join(__dirname, '../public/js/interaction/player-locomotion.js'), 'utf8');
    const { PlayerLocomotion, SPRINT_SPEED } = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}`);

    for (const fps of [30, 60, 120]) {
        const dt = 1 / fps;
        const movement = new PlayerLocomotion();
        const position = { x: 0, z: 0 };
        const neutralStick = { x: 0, y: 0 };
        const keys = { forward: true, backward: false, left: false, right: false, sprint: true };
        let heading = Math.PI;
        const step = () => {
            movement.update(position, keys, neutralStick, 0, dt, true, null, heading);
            heading = movement.turn(heading, dt, true);
        };
        for (let i = 0; i < fps; i++) step();
        assert.ok(movement.speed > SPRINT_SPEED - 0.1);

        keys.forward = false;
        keys.backward = true;
        let backward = 0;
        let sideways = 0;
        for (let i = 0; i < fps; i++) {
            const z = position.z;
            step();
            const travel = position.z - z;
            backward += Math.max(0, -travel * Math.cos(heading));
            sideways += Math.abs(travel * Math.sin(heading));
        }

        assert.ok(backward < 0.10, `${fps} FPS translated ${backward} m backward during the turn`);
        assert.ok(sideways < 0.50, `${fps} FPS slid ${sideways} m sideways during the turn`);
        assert.ok(Math.cos(heading) > 0.99, `${fps} FPS finished facing the requested direction`);
        assert.ok(movement.speed > SPRINT_SPEED - 0.1, `${fps} FPS regained its sprint speed`);
    }
});
