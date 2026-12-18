const test = require('node:test');
const assert = require('node:assert/strict');

async function rider() {
    const { updateBicycle } = await import('../public/js/interaction/bicycle-motion.js');
    const position = { x: 0, z: 0 };
    const motion = { speed: 0 };
    let yaw = 0;
    return { position, motion, tick(keys, stick = { x: 0, y: 0 }, camera = Math.PI, collision) {
        yaw = updateBicycle(motion, position, keys, stick, camera, 0.05, collision, yaw);
        return yaw;
    } };
}

test('keyboard and joystick accelerate south, coast to a stop, then turn around', async () => {
    for (const touch of [true, false]) {
        const { position, motion, tick } = await rider();
        for (let i = 0; i < 40; i++) {
            if (touch) tick({}, { x: 1, y: 0 }, -Math.PI / 2);
            else tick({ forward: true });
            assert.ok(motion.speed <= 11);
        }
        assert.ok(position.z > 15 && Math.abs(position.x) < 1e-6);
        assert.ok(motion.speed > 10.99);
        const start = position.z;
        for (let i = 0; i < 12; i++) tick({});
        assert.equal(motion.speed, 0);
        assert.ok(position.z - start < 2.6);
        for (let i = 0; i < 40; i++) tick({ backward: true });
        assert.ok(position.z < start - 5);
    }
});

test('a thin obstacle stops a full-speed bicycle without spinning in place', async () => {
    const { position, motion, tick } = await rider();
    const wall = { resolveCollision(x, z, nx, nz) {
        assert.ok(nz - z <= 0.141);
        return { x: nx, z: Math.min(9, nz) };
    } };
    for (let i = 0; i < 50; i++) tick({ autoRun: true }, undefined, Math.PI, wall);
    assert.equal(position.z, 9);
    assert.ok(motion.distance < 1e-9);
    assert.ok(motion.speed < 1e-9);
});
