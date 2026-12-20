// Run against an isolated local game-mode server. This creates a guest account.
const assert = require('node:assert/strict');
const { mkdir } = require('node:fs/promises');
const path = require('node:path');
const launchValleyBrowser = require('./valley-browser.cjs');
const origin = new URL(process.env.TELETERM_QA_URL || 'http://127.0.0.1:4196');
assert.ok(['127.0.0.1', 'localhost', '[::1]'].includes(origin.hostname));
const output = path.resolve(process.env.TELETERM_QA_SHOTS || 'scratch/playtest/valley-regression');

async function verify(page) {
    const exceptions = [];
    page.on('pageerror', error => exceptions.push(error.message));
    await page.setViewport({ width: 960, height: 600 });
    await page.goto(new URL('/launcher.html?login=1', origin).href);
    await page.type('#input-guest-username', 'ValleyCheck');
    await page.click('#btn-login-guest');
    await page.waitForFunction(() => window.openWorld3D?.retargeter && window.multiplayerClient?.myUserId,
        { timeout: 120000 });

    const seats = await page.evaluate(() => {
        const w = window.openWorld3D;
        w.worldComposition.timeOfDay.lockTime(14);
        return [...w.interactionManager.anchors.values()].filter(a => a.type === 'seat').map(a => a.id);
    });
    assert.ok(seats.length >= 25);
    for (const id of seats) {
        const seated = await page.evaluate(id => {
            const w = window.openWorld3D;
            const anchor = w.interactionManager.getAnchor(id);
            w.teleportPlayer(anchor.position.x, anchor.position.z + .8);
            w.sitDown(anchor);
            const ok = w.isSitting && w.player.position.toArray().every(Number.isFinite) &&
                w.interactionManager.getOccupants(id).includes('player');
            w.standUp();
            return ok && !w.isSitting && !w.interactionManager.getOccupants(id).includes('player');
        }, id);
        assert.ok(seated, id);
    }
    console.log('Seat entry and exit passed', seats.length);

    // Sample the actual skinned dress after blending, not just the seat anchor.
    for (const id of ['beach_pier_bench','hub_cafe_lounge_chair','bamboo_tea_mat_1','river_valley_bench']) {
        await page.evaluate(id=>{
            const w = window.openWorld3D;
            const a = w.interactionManager.getAnchor(id);
            w.teleportPlayer(a.position.x,a.position.z+.78);
            w.canvas.focus();
        },id);
        await page.waitForFunction(id=>window.openWorld3D.interactTargetKey==='anchor:'+id,{},id);
        await page.keyboard.press('e');
        await page.waitForFunction(()=>window.openWorld3D.retargeter.isSeated);
        await new Promise(resolve=>setTimeout(resolve,1100));
        const sample = await page.evaluate(()=>{
            const w = window.openWorld3D;
            const rig = w.retargeter;
            const point = w.player.position.clone();
            const toLocal = w.player.matrixWorld.clone().invert();
            const mat = w.currentSeatAnchor.category==='tatami';
            const stool = w.currentSeatAnchor.isBarStool;
            const surface = mat ? 0 : w.currentSeatAnchor.sitHeightOffset;
            let gap = Infinity, count = 0;
            const feet = [Infinity,Infinity];
            rig.model.traverse(mesh=>{
                // Sakura Alice shares attributes between primitives. Sample only
                // the indices referenced by its dress, apron, lining and boots.
                if (!mesh.isSkinnedMesh || !/Body.*_[2467]$/.test(mesh.name)) return;
                const indices = new Set(mesh.geometry.index.array);
                for (const i of indices) {
                    mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld).applyMatrix4(toLocal);
                    if (mesh.name.endsWith('_7')) {
                        if (stool && Math.abs(Math.hypot(point.x,point.z)-.178)>.012) continue;
                        const side = point.x<0 ? 0 : 1;
                        feet[side] = Math.min(feet[side],point.y-(stool ? .23 : 0));
                        continue;
                    }
                    if (stool ? Math.hypot(point.x,point.z)>.22 :
                        !mat && (point.z < -.18 || point.z > .06 || Math.abs(point.x) > .27)) continue;
                    gap = Math.min(gap,point.y-surface);
                    count++;
                }
            });
            return {gap,count,feet,lap:rig.lapWeight};
        });
        console.log(id,sample);
        assert.ok(sample.count>0 && sample.lap>.9);
        assert.ok(Number.isFinite(sample.gap) && sample.gap>=-.003 && sample.gap<.02,id+' hem clearance');
        assert.ok(sample.feet.every(d=>Number.isFinite(d) && d>=-.003 && d<.012),id+' sole clearance');
        await page.keyboard.press('e');
        await page.waitForFunction(()=>{
            const rig = window.openWorld3D.retargeter;
            return !rig.isSeated && [...rig.skirtBones.back,...rig.skirtBones.side].every(b=>
                !b.userData.drapeOrigin || (b.position.equals(b.userData.drapeOrigin) && b.scale.y===b.userData.drapeScale));
        });
    }

    const desk = await page.evaluate(() => {
        const w = window.openWorld3D;
        const chair = w.interactionManager.getAnchor('hub_desk_chair_1');
        const old = { ...w.cameraRotation };
        w.teleportPlayer(chair.position.x, chair.position.z + .7);
        w.sitDown(chair);
        const clearances = [-.57, 0, Math.PI / 2, -Math.PI / 2, Math.PI].map(yaw => {
            w.cameraRotation.yaw = w.targetCameraRotation.yaw = yaw;
            w.cameraRotation.pitch = w.targetCameraRotation.pitch = .06;
            w.updateCamera(0);
            return w.cameraClearance;
        });
        const seated = w.isSitting;
        w.standUp();
        Object.assign(w.cameraRotation, old);
        Object.assign(w.targetCameraRotation, old);
        w.updateCamera(0);
        return { clearances, seated };
    });
    assert.ok(desk.seated);
    assert.ok(desk.clearances.every(d => Number.isFinite(d) && d > .4), JSON.stringify(desk));
    assert.ok(desk.clearances[0] < 3.2, 'camera must stop before the entrance post');

    for (const [id, modal] of [
        ['alpine_overlook_telescope', 'telescope-view'],
        ['campfire_party_boombox', 'modal-boombox-controls'],
        ['notice-board-village', 'modal-notice-board'],
        ['trail-sign-0', 'trail-atlas'],
        ['zen_pomodoro_sanctuary', 'modal-zen-pomodoro']
    ]) {
        const optics = await page.evaluate(id => {
            const w = window.openWorld3D;
            const a = w.interactionManager.getAnchor(id);
            w.teleportPlayer(a.position.x, a.position.z + .78);
            w.canvas.focus();
            return [w.camera.fov, w.camera.near];
        }, id);
        await page.waitForFunction(id => {
            const w = window.openWorld3D;
            return w.interactTargetKey === 'anchor:' + id && w.canControlPlayer() &&
                !w.getGameplayOverlay() && w.interactPromptEl.getClientRects().length > 0;
        }, {}, id);
        await page.keyboard.press('e');
        await page.waitForFunction(id => window.openWorld3D.getGameplayOverlay()?.id === id, {}, modal);
        assert.equal(await page.evaluate(() => [...document.querySelectorAll('.tod-quest-toast')]
            .some(toast => toast.getClientRects().length > 0)), false, modal);
        if (modal === 'telescope-view') {
            const [fov, near] = await page.evaluate(() => [window.openWorld3D.camera.fov, window.openWorld3D.camera.near]);
            assert.ok(fov < optics[0] && near > 3);
        }
        await page.screenshot({ path: path.join(output, id + '.png') });
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => !window.openWorld3D.getGameplayOverlay());
        assert.deepEqual(await page.evaluate(() => [window.openWorld3D.camera.fov, window.openWorld3D.camera.near]), optics);
        console.log('Interaction and Escape passed', id);
    }

    await page.evaluate(() => {
        window.timeOfDaySystem.lockTime(0);
        window.openWorld3D.canvas.focus();
    });
    await page.keyboard.press('o');
    await page.waitForFunction(() => window.photoStudioModal.isOpen);
    await page.evaluate(() => {
        const slider = document.querySelector('#studio-time-slider');
        slider.value = '14';
        slider.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await page.waitForFunction(() => window.timeOfDaySystem.time === 14 && window.dayNightCycleSystem.time === 14);
    await page.keyboard.press('Escape');
    await page.waitForFunction(() => !window.photoStudioModal.isOpen && window.timeOfDaySystem.time === 0 &&
        window.dayNightCycleSystem.time === 0 && window.dayNightCycleSystem.isLocked);
    assert.deepEqual(exceptions, []);
    console.log('Photo mode restored midnight');
}

(async () => {
    await mkdir(output, { recursive: true });
    const browser = await launchValleyBrowser();
    try {
        await verify(await browser.newPage());
    } finally {
        await browser.close();
    }
})().catch(error => {
    console.error(error);
    process.exitCode = 1;
});
