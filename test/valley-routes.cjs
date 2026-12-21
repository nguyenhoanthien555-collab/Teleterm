// node test/valley-benchmark.cjs --routes [--mobile|--high]
// Each pass starts with one warp. Subsequent positions come only from the
// production locomotion, jump and collision controllers, including turns.
const assert = require('node:assert/strict');
const path = require('node:path');
const { mkdir } = require('node:fs/promises');

const approach = [[2.8,4.2],[2.6,-3],[8.5,-6.5],[11.2,-11.5],[13,-12],[17.75,-12]];
const bamboo = [[-17,-20.65],[-22,-20.5],[-26.5,-23.4],[-26,-28]];
const routes = {
    hub: [...approach,[17.8,-9.1]],
    paddies: [[1.2,-22],[1.8,-14],[2.4,-5],[2.56,1],[-1,.4],[-5,2],[-8,.82],[-16,.82]],
    maple: [[26,-22],[29,-28.7],[31.66,-31.5],[36.45,-31.5],[37.35,-32.5]],
    pier: [...approach.slice().reverse(),[3.2,14],[4,20.81],[4,35.01],[5.5,45],[7.5,60],
        [10.5,65],[10.5,68],[10.5,74.5],[10.5,98]],
    onsen: [bamboo[0],bamboo[1],[-22,-23.85],...bamboo.slice(1),[-31,-33.5],[-36,-33.7]],
    cedar: [[33,-46.9],[31.5,-35],[29,-28.7],[26,-22],[22,-23.5],[14.5,-21.5],[6,-23],
        [1.2,-22],[-8,-23],...bamboo,[-26.9,-34],[-26.2,-40],[-25,-47],[-25,-55],[-24,-60]]
};

async function travel({ points, hour, pitch }) {
    const w = window.openWorld3D;
    w.dayNightCycle.lockTime(hour);
    w.worldComposition.timeOfDay.lockTime(hour);
    const [[x,z], [tx,tz]] = points;
    w.targetCameraRotation.pitch = w.cameraRotation.pitch = pitch;
    w.targetCameraRotation.yaw = w.cameraRotation.yaw = Math.atan2(x-tx,z-tz);
    w.teleportPlayer(x,z);
    w.canvas.focus();
    const player = w.player.position;
    const tick = w.updatePlayerMovement;
    const dt = 1 / 30;
    const result = { steps: 0, floorError: 0, minClearance: Infinity, airborne: 0, maxRise: 0 };
    let index = 1, best = Infinity, stalled = 0;
    return new Promise((resolve, reject) => {
        const timeout = setTimeout(() => finish(new Error('no movement frames')), 45000);
        function finish(error) {
            clearTimeout(timeout);
            w.updatePlayerMovement = tick;
            w.clearPlayerInput();
            if (error) reject(error);
            else resolve(result);
        }
        // Advance four fixed simulation steps per rendered frame. The renderer,
        // keyboard state, moving NPCs and real scene stay live during the run.
        w.updatePlayerMovement = function () {
            try {
                for (let step = 0; step < 4; step++) {
                    const [gx,gz] = points[index];
                    const dx = gx-player.x, dz = gz-player.z;
                    const distance = Math.hypot(dx,dz);
                    if (distance < .32) {
                        if (++index === points.length) {
                            result.endpoint = distance;
                            w.camera.updateMatrixWorld();
                            result.endClearance = w.cameraClearance;
                            result.bootY = player.clone().project(w.camera).y;
                            const crown = player.clone();
                            crown.y += 1.75;
                            result.crownY = crown.project(w.camera).y;
                            result.requestedPitch = w.targetCameraRotation.pitch;
                            return finish();
                        }
                        best = Infinity;
                        stalled = 0;
                        continue;
                    }
                    if (distance < best - .025) { best = distance; stalled = 0; }
                    if (++stalled > 60) {
                        result.stuck = { index, target: [gx,gz], at: player.toArray() };
                        return finish();
                    }
                    const diff = Math.atan2(-dx,-dz) - w.cameraRotation.yaw;
                    const turn = Math.atan2(Math.sin(diff), Math.cos(diff));
                    w.targetCameraRotation.yaw = w.cameraRotation.yaw += Math.max(-.24, Math.min(.24,turn));
                    w.keys.forward = Math.abs(turn) < .65;
                    w.keys.sprint = distance > 1.4;
                    const y = player.y;
                    tick.call(w,dt);
                    w.updateCamera(dt);
                    const floor = w.getTerrainHeight(player.x,player.z);
                    if (![player.x,player.y,player.z,w.cameraClearance,floor,...w.camera.position.toArray(),
                        ...w.camera.quaternion.toArray()].every(Number.isFinite)) throw new Error('invalid transform');
                    if (!w.isGrounded) result.airborne++;
                    result.floorError = Math.max(result.floorError, w.isGrounded ? Math.abs(player.y-floor) : floor-player.y);
                    if (player.y-y > result.maxRise) {
                        result.maxRise = player.y-y;
                        result.riseAt = player.toArray();
                    }
                    if (w.cameraClearance < result.minClearance) {
                        result.minClearance = w.cameraClearance;
                        result.closestAt = player.toArray();
                    }
                    result.steps++;
                }
            } catch (error) { finish(error); }
        };
    });
}

module.exports = async function verifyRoutes(page) {
    const output = process.env.TELETERM_QA_SHOTS;
    if (output) await mkdir(output, { recursive: true });
    const results = [];
    for (const hour of [14,22]) {
        for (const pitch of [.31,.06,.75]) {
            for (const [route, trail] of Object.entries(routes)) {
                for (const reverse of [false,true]) {
                    const points = reverse ? trail.slice().reverse() : trail;
                    const stats = await page.evaluate(travel,{ points, hour, pitch });
                    const id = [route,hour,pitch,reverse?'return':'out'].join('-');
                    const checkView = (route==='hub' && !reverse) || (reverse && (route==='maple' || route==='pier'));
                    const framed = stats.endClearance > 2.8 && stats.bootY > -.94 && stats.crownY < .94 &&
                        stats.requestedPitch === pitch;
                    const passed = !stats.stuck && (!checkView || framed) && stats.endpoint < .32 && stats.floorError < .05 &&
                        stats.minClearance > .3 && stats.maxRise <= .24 && stats.airborne === 0;
                    if (output && (pitch === .31 || checkView || !passed)) {
                        await page.screenshot({ path: path.join(output, id+'.jpg'), quality: 82 });
                    }
                    results.push({ id, passed, ...stats });
                    if (!passed) console.error(JSON.stringify(results.at(-1)));
                }
            }
            console.log(JSON.stringify({ hour, pitch, completed: results.length }));
        }
    }
    const failures = results.filter(r => !r.passed);
    console.log(JSON.stringify({ passes: results.length, failures: failures.length,
        steps: results.reduce((n,r) => n+r.steps,0), maxEndpoint: Math.max(...results.map(r => r.endpoint ?? 0)),
        floorError: Math.max(...results.map(r => r.floorError)), minClearance: Math.min(...results.map(r => r.minClearance)),
        maxRise: Math.max(...results.map(r => r.maxRise)), airborne: results.reduce((n,r) => n+r.airborne,0) }));
    assert.equal(results.length,72);
    assert.deepEqual(failures.map(r => r.id), []);
    const recovery = await page.evaluate(()=>{
        const w = window.openWorld3D;
        w.teleportPlayer(17.8,-9.35);
        w.targetCameraRotation.pitch = w.cameraRotation.pitch = .31;
        w.targetCameraRotation.yaw = w.cameraRotation.yaw = Math.PI;
        w.updateCamera(0);
        const limited = w.cameraPitchLimit;
        w.targetCameraRotation.yaw = w.cameraRotation.yaw = 0;
        w.updateCamera(1/60);
        const releasing = w.cameraPitchLimit;
        for (let i=0;i<80;i++) w.updateCamera(1/60);
        const restored = w.cameraPitchLimit;
        w.targetCameraRotation.yaw = w.cameraRotation.yaw = Math.PI;
        w.targetCameraDistance = w.cameraDistance = 2.6;
        w.updateCamera(0);
        return [limited,releasing,restored,w.cameraPitchLimit,w.targetCameraRotation.pitch];
    });
    assert.equal(recovery[0],.06);
    assert.ok(recovery[1]>.06 && recovery[1]<.31);
    assert.deepEqual(recovery.slice(2),[null,null,.31]);
};
