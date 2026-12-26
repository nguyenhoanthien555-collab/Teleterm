// Run against an isolated, otherwise empty game server. Creates one guest per input.
'use strict';
const assert = require('node:assert/strict');
const { mkdir } = require('node:fs/promises');
const path = require('node:path');
const launch = require('./valley-browser.cjs');
const {setTimeout: wait} = require('node:timers/promises');
const origin = new URL(process.env.TELETERM_QA_URL || 'http://127.0.0.1:4200');
assert.ok(['127.0.0.1','localhost','[::1]'].includes(origin.hostname));
const shots = process.env.TELETERM_QA_SHOTS;
const dialogs = {
    terminal_kiosk: ['.hub-kiosk-panel[open]', '[data-action="close"]'],
    vending_machine: ['#valley-vending[open]', '.dismiss'],
    notice_board: ['#modal-notice-board', '#btn-close-notice-board'],
    trail_sign: ['#trail-atlas[open]', 'header button[aria-label]'],
    telescope: ['#telescope-view', 'button'],
    barista_station: ['#vn-dialogue-overlay', '#vn-btn-close'],
    campfire_cooking_hearth: ['#modal-campfire-cooking', '#btn-close-cooking'],
    campfire_party_boombox: ['#modal-boombox-controls', '#btn-close-boombox'],
    zen_pomodoro_sanctuary: ['#modal-zen-pomodoro', '#btn-close-pomodoro']
};

async function verify(page, mode) {
    const errors = [];
    page.on('pageerror', e => errors.push(e.message));
    const touch = mode === 'tap';
    const capture = async name => {
        if (shots) await page.screenshot({path:path.join(shots, mode+'-'+name+'.jpg')});
    };
    const press = selector => touch ? page.tap(selector) : page.click(selector);
    const interact = () => mode === 'key' ? page.keyboard.press('e') : press('#world-interact-prompt');
    await page.setViewport(touch ? {width:740,height:380,isMobile:true,hasTouch:true,isLandscape:true}
        : {width:960,height:600});
    await page.goto(new URL('/launcher.html?login=1',origin).href);
    await page.type('#input-guest-username','Input'+mode);
    await page.click('#btn-login-guest');
    await page.waitForFunction(()=>window.openWorld3D?.retargeter && window.multiplayerClient?.myUserId,{timeout:90000});
    const anchors = await page.evaluate(()=>{
        window.w = window.openWorld3D;
        w.worldComposition.timeOfDay.lockTime(14);
        return [...w.interactionManager.anchors.values()].map(({id,type})=>({id,type}));
    });
    assert.equal(anchors.length,42);
    assert.equal(anchors.filter(a=>a.type==='seat').length,25);
    assert.equal(await page.evaluate(()=>!!w.isMobileDevice),touch);
    page.setDefaultTimeout(3500);
    let passed = 0;
    for (const {id,type} of anchors) {
        try {
            let found = false;
            for (const [dx,dz] of [[0,.78],[.7,0],[0,-.7],[-.7,0],[0,.28]]) {
                await page.evaluate(({id,dx,dz})=>{
                    const a = w.interactionManager.getAnchor(id);
                    w.teleportPlayer(a.position.x+dx,a.position.z+dz);
                    w.canvas.focus();
                    w.cameraRotation.yaw=w.targetCameraRotation.yaw=dx || dz<0 ? Math.atan2(dx,dz) : -.57;
                    w.cameraRotation.pitch=w.targetCameraRotation.pitch=.06;
                },{id,dx,dz});
                try {
                    await page.waitForFunction(({id,type})=>{
                        const correct = type==='barista_station' ? w.nearbyNpc?.userData.id==='kaito'
                            : w.interactTargetKey==='anchor:'+id;
                        return correct && w.canControlPlayer() && w.interactPromptEl.getClientRects().length;
                    },{timeout:850},{id,type});
                    found = true;
                    break;
                } catch (err) { if (err.name!=='TimeoutError') throw err; }
            }
            assert.ok(found,'target was '+await page.evaluate(()=>w.interactTargetKey));
            await interact();
            if (type==='seat' || type==='bicycle') {
                await page.waitForFunction(({id,type})=>type==='seat'
                    ? w.isSitting && w.currentSeatAnchor?.id===id && w.activeInteractTarget?.type==='seat_exit'
                    : w.isCycling && w.activeInteractTarget?.type==='cycle_exit' &&
                        !w.worldComposition.landmarks.parkedBike.visible && w.cycleVisual?.bike.parent===w.player,{}, {id,type});
                if (type==='bicycle') {
                    const counts=await page.evaluate(()=>{
                        const {bikeTemplate,parkedBike}=w.worldComposition.landmarks;
                        const countMeshes=group=>{
                            let count=0;
                            group.traverse(part=>{if(part.isMesh) count++;});
                            return count;
                        };
                        return [countMeshes(bikeTemplate),countMeshes(parkedBike),
                            !!parkedBike.parent.getObjectByName('CycleRentalSign')?.visible];
                    });
                    console.log('Bicycle meshes before and after batching, marker visible',counts);
                    assert.ok(counts[1]>0 && counts[1]<counts[0] && counts[2]);
                }
                if (id.startsWith('bamboo_tea_mat')) {
                    await page.evaluate(id=>{
                        w.cameraRotation.yaw=w.targetCameraRotation.yaw=id.endsWith('1') ? -.57 : .57;
                    },id);
                    await page.waitForFunction(()=>w.camera.position.distanceTo(w.player.position)<3.4);
                    await wait(850); // allow the sit animation to settle before visual review
                    await capture(id);
                }
                await interact();
            } else {
                const [selector,close] = dialogs[type] || dialogs[id];
                await page.waitForSelector(selector,{visible:true});
                if (type==='barista_station') await page.waitForFunction(()=>w.visualNovelDialogue.currentNpc.id==='kaito');
                if (type==='terminal_kiosk') assert.ok(await page.evaluate(()=>w.diegeticKiosk.isFocused));
                if (id==='campfire_cooking_hearth') {
                    await page.waitForFunction(()=>/No fresh fish|chưa có cá/i.test(window.campfireCookingSystem.fishSelectorContainer.innerText));
                    await capture(id);
                }
                if (type==='barista_station') {
                    await page.waitForSelector('#vn-choices .vn-choice-btn',{visible:true,timeout:9000});
                    await capture(id);
                    if (mode==='key') await page.keyboard.press('1');
                    else await press('#vn-choices .vn-choice-btn');
                    await page.waitForSelector('#valley-vending[open]',{visible:true});
                    if (mode==='key') await page.keyboard.press('Escape');
                    else await press('#valley-vending .dismiss');
                    await page.waitForSelector('#valley-vending[open]',{hidden:true});
                } else if (mode==='key') await page.keyboard.press('Escape');
                else await press(selector+' '+close);
                await page.waitForSelector(selector,{hidden:true});
            }
            await page.waitForFunction(()=>!w.isSitting && !w.isCycling && !w.getGameplayOverlay() &&
                !w.diegeticKiosk.isFocused && w.canControlPlayer());
            if (type==='bicycle') await page.waitForFunction(()=>!w.cycleVisual && w.worldComposition.landmarks.parkedBike.visible);
            passed++;
        } catch (err) {
            console.error(mode,id,err.message,await page.evaluate(()=>[w.interactTargetKey,w.getGameplayOverlay()?.id]));
            await capture('failed-'+id);
            errors.push(id);
            await page.keyboard.press('Escape');
        }
    }
    console.log(mode,passed,'/',anchors.length,errors);
    assert.deepEqual(errors,[]);
}

(async()=>{
    if (process.argv[2]) assert.ok(['key','click','tap'].includes(process.argv[2]));
    if (shots) await mkdir(shots,{recursive:true});
    const browser = await launch();
    try {
        for (const mode of ['key','click','tap']) {
            if (process.argv[2] && process.argv[2]!==mode) continue;
            const context = await browser.createBrowserContext();
            try { await verify(await context.newPage(),mode); }
            finally { await context.close(); }
        }
    } finally { await browser.close(); }
})().catch(err=>{console.error(err);process.exitCode=1;});
