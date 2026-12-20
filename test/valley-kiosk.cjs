// node test/valley-benchmark.cjs --kiosk
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs/promises');

module.exports = async function verifyKiosk(page) {
    const dir = process.env.TELETERM_QA_SHOTS;
    if (dir) await fs.mkdir(dir,{recursive:true});
    for (const side of [1,-1]) {
        const state = await page.evaluate(side=>{
            const w = window.openWorld3D;
            const npc = w.npcLifeSystem.getAgent('kaede');
            const kiosk = w.interactionManager.getAnchor('hub_kiosk_terminal').position;
            const center = () => w.teleportPlayer(kiosk.x,kiosk.z-.1);
            w.dayNightCycle.lockTime(22);
            w.worldComposition.timeOfDay.lockTime(22);
            if (side===1) {
                center();
                npc.jumpToRoutine(0);
                npc.stepTimer = npc.def.routine[0].duration;
            } else {
                w.teleportPlayer(npc.group.position.x,npc.group.position.z);
            }
            let gap = Infinity;
            for (let i=0;i<900;i++) {
                npc.update(1/30,w.player.position);
                gap = Math.min(gap,Math.hypot(npc.group.position.x-kiosk.x,npc.group.position.z-kiosk.z+.1));
                if (npc.state==='working' && npc.def.routine[npc.routineIndex].activity==='reviewTerminal') break;
            }
            center();
            w.cameraRotation.yaw=w.targetCameraRotation.yaw=Math.PI;
            w.cameraRotation.pitch=w.targetCameraRotation.pitch=.14;
            w.canvas.focus();
            return {state:npc.state,anim:npc.retargeter.currentAnim,gap,
                pos:npc.group.position.toArray(),offset:npc.group.position.x-kiosk.x,
                anchor:npc.claimedAnchorId,occupied:w.interactionManager.entitySlotMap.has(npc.def.id)};
        },side);
        console.log(state);
        assert.equal(state.state,'working');
        assert.equal(state.anim,'Thinking');
        assert.ok(state.offset*side>.9 && state.gap>.7 && !state.anchor && !state.occupied);
        await page.waitForFunction(()=>window.openWorld3D.interactTargetKey==='anchor:hub_kiosk_terminal',
            {timeout:4000});
        await new Promise(resolve=>setTimeout(resolve,700));
        if (dir) await page.screenshot({path:path.join(dir,'review-'+side+'.jpg')});
        await page.keyboard.press('e');
        await page.waitForSelector('.hub-kiosk-panel[open]',{timeout:3500});
        await page.keyboard.press('Escape');
        await page.waitForFunction(()=>!window.openWorld3D.diegeticKiosk.isFocused,{timeout:3500});
    }
    assert.deepEqual(await page.evaluate(()=>{
        const w=window.openWorld3D, npc=w.npcLifeSystem.getAgent('kaede');
        npc.stepTimer = 25;
        npc.update(1/30,w.player.position);
        const departure = npc.state;
        const tea = npc.def.routine.findIndex(step=>step.anchorId==='maple_picnic_stool_1');
        npc.jumpToRoutine(tea);
        return [departure,npc.claimedAnchorId];
    }),['walking','maple_picnic_stool_1']);
};
