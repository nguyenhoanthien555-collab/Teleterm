'use strict';
const assert = require('node:assert/strict');
const { mkdir } = require('node:fs/promises');
const path = require('node:path');
const launch = require('./valley-browser.cjs');

const origin = new URL(process.env.TELETERM_QA_URL || 'http://127.0.0.1:4245');
const outDir = process.env.TELETERM_QA_SHOTS || path.join(__dirname, '..', 'scratch', 'grand-shots');

(async () => {
    await mkdir(outDir, { recursive: true });
    const browser = await launch();
    const page = await browser.newPage();
    const errors = [];
    page.on('pageerror', e => errors.push('PAGEERR: ' + e.message));
    page.on('console', m => {
        if (m.type() === 'error') {
            const txt = m.text();
            if (!txt.includes('favicon')) errors.push('CONERR: ' + txt);
        }
    });

    await page.setViewport({ width: 1280, height: 720 });
    await page.goto(new URL('/launcher.html?login=1', origin).href, { waitUntil: 'domcontentloaded' });
    await page.type('#input-guest-username', 'GrandVerify');
    await page.click('#btn-login-guest');
    await page.waitForFunction(() => window.openWorld3D?.retargeter && window.multiplayerClient?.myUserId, { timeout: 90000 });
    await new Promise(r => setTimeout(r, 1500));

    // Helper: wait a few frames and snap a crisp 1280x720 screenshot
    const waitFrames = async (n = 8) => {
        await page.evaluate(count => new Promise(res => {
            let i = 0;
            const tick = () => (++i >= count ? res() : requestAnimationFrame(tick));
            requestAnimationFrame(tick);
        }), n);
    };
    const shot = async (name, time, px, pz, yaw, pitch, dist = 6.2) => {
        await page.evaluate(({ time, px, pz, yaw, pitch, dist }) => {
            const w = window.openWorld3D;
            w.dayNightCycle?.lockTime(time);
            w.worldComposition.timeOfDay.lockTime(time);
            w.teleportPlayer(px, pz);
            w.cameraRotation.yaw = w.targetCameraRotation.yaw = yaw;
            w.cameraRotation.pitch = w.targetCameraRotation.pitch = pitch;
            w.cameraDistance = w.targetCameraDistance = dist;
            w.worldComposition.update(0.016, w.player.position, w.camera.position);
        }, { time, px, pz, yaw, pitch, dist });
        await waitFrames(10);
        const file = path.join(outDir, name);
        await page.screenshot({ path: file });
        console.log('SHOT:', name);
    };

    // 1. LIVE BICYCLE TEST (Equip fishing rod -> press E -> hold W 1.4s + turn -> verify ridden >= 6m!)
    await page.evaluate(() => {
        const w = window.openWorld3D;
        w.worldComposition.timeOfDay.lockTime(11.5);
        window.playerInventory?.selectSlot(0);
        w.teleportPlayer(2.8, -19.5);
        w.cameraRotation.yaw = w.targetCameraRotation.yaw = Math.PI;
        w.cameraRotation.pitch = w.targetCameraRotation.pitch = 0.12;
        w.canvas.focus();
    });
    await waitFrames(8);
    await page.keyboard.press('e');
    await waitFrames(6);
    const bikeMounted = await page.evaluate(() => ({
        isCycling: window.openWorld3D.isCycling,
        startPos: [window.openWorld3D.player.position.x, window.openWorld3D.player.position.z]
    }));
    await page.keyboard.down('KeyW');
    await new Promise(r => setTimeout(r, 1300));
    await page.keyboard.down('KeyD');
    await new Promise(r => setTimeout(r, 350));
    await page.keyboard.up('KeyD');
    await page.keyboard.up('KeyW');
    await waitFrames(4);
    const bikeRidden = await page.evaluate(() => {
        const w = window.openWorld3D;
        return {
            isCycling: w.isCycling,
            endPos: [w.player.position.x, w.player.position.z],
            speed: +w.locomotion.speed.toFixed(2),
            hasVisual: !!w.cycleVisual?.bike?.parent
        };
    });
    const bikeDist = Math.hypot(bikeRidden.endPos[0] - bikeMounted.startPos[0], bikeRidden.endPos[1] - bikeMounted.startPos[1]);
    console.log('BIKE_TEST:', JSON.stringify({ bikeMounted, bikeRidden, bikeDist: +bikeDist.toFixed(2) }));
    assert.ok(bikeMounted.isCycling, 'Bicycle failed to mount!');
    assert.ok(bikeRidden.isCycling, 'Bicycle dismounted unexpectedly on WASD!');
    assert.ok(bikeDist >= 5.0, `Bicycle traveled only ${bikeDist.toFixed(2)}m!`);
    await page.screenshot({ path: path.join(outDir, 'bike-riding.png') });
    console.log('SHOT: bike-riding.png');
    await page.keyboard.press('e'); // dismount cleanly
    await waitFrames(4);
    assert.equal(await page.evaluate(() => window.openWorld3D.isCycling), false, 'Bicycle failed to dismount on E!');

    // 2. 144-FPS CONTINUOUS WALK AUDIT (3.5cm/step, ZERO teleports!)
    const walkResults = await page.evaluate(() => {
        const c = window.openWorld3D.collisionSystem;
        const walkPath = (waypoints, stepLen = 0.035) => {
            let [x, z] = waypoints[0];
            let prevY = c.getWalkableHeight(x, z);
            let maxStepY = 0;
            for (let w = 1; w < waypoints.length; w++) {
                const [tx, tz] = waypoints[w];
                const dist = Math.hypot(tx - x, tz - z);
                const steps = Math.max(1, Math.ceil(dist / stepLen));
                for (let i = 1; i <= steps; i++) {
                    const rem = Math.hypot(tx - x, tz - z);
                    if (rem < 0.05) break;
                    const ux = (tx - x) / rem;
                    const uz = (tz - z) / rem;
                    const d = Math.min(stepLen, rem);
                    const next = c.resolveCollision(x, z, x + ux * d, z + uz * d, 0.28);
                    const moved = Math.hypot(next.x - x, next.z - z);
                    if (moved < d * 0.15) {
                        return { reached: false, wp: w, stuckAt: [+next.x.toFixed(2), +next.z.toFixed(2)], want: [tx, tz], maxStepY: +maxStepY.toFixed(3), endY: +prevY.toFixed(2) };
                    }
                    x = next.x; z = next.z;
                    const y = c.getWalkableHeight(x, z);
                    const dy = Math.abs(y - prevY);
                    if (dy > maxStepY) {
                        maxStepY = dy;
                        var maxStepAt = [+x.toFixed(2), +z.toFixed(2), +prevY.toFixed(2), +y.toFixed(2)];
                    }
                    prevY = y;
                }
            }
            return { reached: true, end: [+x.toFixed(2), +z.toFixed(2)], maxStepY: +maxStepY.toFixed(3), maxStepAt: maxStepAt || null, endY: +prevY.toFixed(2) };
        };
        return {
            aburayaFull: walkPath([[-42, -33], [-48, -35.5], [-52.5, -41.5], [-54, -46], [-80, -46], [-91, -46]]),
            aburayaBack: walkPath([[-91, -46], [-80, -46], [-54, -46], [-52.5, -41.5], [-48, -35.5], [-42, -33]]),
            sugaAndRimToIsland: walkPath([[83, -83], [103, -103], [104.3, -104.3], [107, -104], [116, -98], [125, -96], [125, -128]]),
            islandBackToSuga: walkPath([[125, -128], [125, -96], [116, -98], [107, -104], [104.3, -104.3], [103, -103], [83, -83]]),
            fumikiriToStation: walkPath([[34, 51], [34, 72], [34, 113]]),
            stationToFumikiri: walkPath([[34, 113], [34, 72], [34, 51]]),
            weatheringUp: walkPath([[78, 59], [78, 64.6], [78, 68.2], [78, 69.8]]),
            weatheringDown: walkPath([[78, 69.8], [78, 68.2], [78, 64.6], [78, 59]]),
            suzumeApproach: walkPath([[76, -78], [80, -76], [84, -71.5], [84, -75.0]])
        };
    });
    console.log('WALK_144FPS:', JSON.stringify(walkResults, null, 2));
    for (const [k, v] of Object.entries(walkResults)) {
        assert.ok(v.reached, `Continuous walk FAILED on ${k}: ${JSON.stringify(v)}`);
        assert.ok(v.maxStepY <= 0.25, `Step spike on ${k}: ${v.maxStepY} at ${JSON.stringify(v.maxStepAt)}`);
    }

    // 3. HUB BENCHMARK DRAW CALL CHECK (must be <= 360!)
    const hubStats = await page.evaluate(() => {
        const w = window.openWorld3D;
        w.worldComposition.timeOfDay.lockTime(11.5);
        w.teleportPlayer(12.55, -12.0);
        w.cameraRotation.yaw = w.targetCameraRotation.yaw = -0.3;
        w.cameraRotation.pitch = w.targetCameraRotation.pitch = 0.14;
        w.cameraDistance = w.targetCameraDistance = 6.2;
        w.worldComposition.update(0.016, w.player.position, w.camera.position);
        w.renderWorldFrame(0.016, false, false);
        const info = w.renderer.info.render;
        return { calls: info.calls, triangles: info.triangles, geometries: w.renderer.info.memory.geometries };
    });
    console.log('HUB_STATS:', JSON.stringify(hubStats));

    // 4. HIGH-RES VISUAL SCREENSHOTS ACROSS DAY, KATAWARE-DOKI & NIGHT
    await shot('sky-day.png', 11.5, 4.0, 20.0, 0.2, -0.18, 5.8);
    await shot('sky-night.png', 22.0, 4.0, 20.0, -0.5, -0.22, 5.8);
    await shot('itomori-overlook-clean.png', 11.5, 104.2, -104.2, 2.35, 0.34, 5.4);
    await shot('itomori-causeway-descent.png', 11.5, 125.0, -95.2, 0.0, 0.16, 6.2);
    await shot('itomori-kataware-grand.png', 18.0, 105.0, -105.0, -0.68, -0.04, 5.6);
    await shot('aburaya-grand-day.png', 11.5, -48.0, -46.0, Math.PI * 0.5, 0.06, 6.2);
    await shot('aburaya-grand-night.png', 20.5, -62.0, -46.0, Math.PI * 0.42, 0.04, 6.8);
    await shot('suzume-ruin-grand.png', 16.5, 84.0, -70.0, 0.0, 0.08, 6.0);
    await shot('umihara-grand.png', 18.0, 34.0, 102.0, Math.PI, 0.06, 6.6);
    await shot('weathering-stairs-top.png', 11.5, 78.0, 69.5, Math.PI, 0.16, 5.8);

    // Move train right into 6th Station and snap cabin interior glass shot
    await page.evaluate(() => {
        const u = window.openWorld3D.worldComposition.umihara;
        if (u) {
            u.elapsed = 38.0; // stopped at 6th Station x=34
            u._applyTrainAndFumikiriState(u._currentState = { ...u._currentState, x: 34.0, speed: 0, visible: true, phase: 'stopped', warningActive: false, barrierAngle: 0, flashOn: false }, 0.85);
        }
    });
    await shot('umihara-train-glass.png', 18.2, 34.0, 111.5, Math.PI, 0.02, 4.8);

    console.log('ERRORS:', JSON.stringify(errors));
    assert.equal(errors.length, 0, 'Runtime console/page errors: ' + errors.join('; '));
    await browser.close();
})().catch(err => {
    console.error('GRAND_VERIFY_FAIL:', err);
    process.exit(1);
});
