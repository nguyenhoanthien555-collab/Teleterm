'use strict';
// Local game-mode fixture. Run with --touch for portrait input.
const assert = require('node:assert/strict');
const {mkdir} = require('node:fs/promises');
const path = require('node:path');
const launch = require('./valley-browser.cjs');
const touch = process.argv.includes('--touch');
const shots = process.env.TELETERM_QA_SHOTS;
const origin = new URL(process.env.TELETERM_QA_URL || 'http://127.0.0.1:4200');
assert.ok(['127.0.0.1','localhost'].includes(origin.hostname));

async function run() {
    if (shots) await mkdir(shots,{recursive:true});
    const browser = await launch();
    try {
        const page = await browser.newPage();
        const errors = [];
        page.on('pageerror',e=>errors.push(e.message));
        const press = selector => touch ? page.tap(selector) : page.click(selector);
        const capture = async name => {
            if (shots) await page.screenshot({path:path.join(shots,name+'.jpg')});
        };
        await page.setViewport(touch ? {width:process.argv.includes('--small')?320:430,height:process.argv.includes('--small')?568:884,isMobile:true,hasTouch:true} : {width:1100,height:720});
        await page.goto(new URL('/launcher.html?login=1',origin).href);
        await page.type('#input-guest-username',touch?'QuestTap':'QuestKeys');
        await page.click('#btn-login-guest');
        await page.waitForFunction(()=>window.openWorld3D?.retargeter && window.multiplayerClient?.myUserId,{timeout:90000});
        await page.evaluate(()=>{
            window.w=window.openWorld3D;
            w.worldComposition.timeOfDay.lockTime(14);
        });
        for (const [id,x,z,yaw] of [['hub',9.65,-9.3,1.15],['village',1.2,-22,.075]]) {
            await page.evaluate(({x,z,yaw})=>{
                w.teleportPlayer(x,z);
                w.cameraRotation.yaw=w.targetCameraRotation.yaw=yaw;
                w.cameraRotation.pitch=w.targetCameraRotation.pitch=.31;
                w.canvas.focus();
            },{x,z,yaw});
            for (const lang of ['en','vi']) {
                await page.evaluate(lang=>window.TeleTermI18n.setLanguage(lang),lang);
                await page.waitForFunction(id=>w.interactTargetKey==='anchor:notice-board-'+id &&
                    w.canControlPlayer() && w.interactPromptEl.getClientRects().length,{},id);
                await new Promise(resolve=>setTimeout(resolve,450));
                await capture(id+'-'+lang);
                if (touch) await press('#world-interact-prompt');
                else await page.keyboard.press('e');
                await page.waitForFunction(()=>w.noticeBoardModal.isOpen);
                const title = () => page.$eval('#nb-modal-title',el=>el.innerText);
                const en='Quests and bounties', vi='Nhiệm vụ và treo thưởng';
                assert.equal(await title(),lang==='vi'?vi:en);
                await page.evaluate(lang=>window.TeleTermI18n.setLanguage(lang==='vi'?'en':'vi'),lang);
                assert.equal(await title(),lang==='vi'?en:vi);
                await page.evaluate(lang=>window.TeleTermI18n.setLanguage(lang),lang);
                for (const filter of ['story','bounty','completed','all']) {
                    await press('.nb-filter-btn[data-filter="'+filter+'"]');
                    assert.equal(await page.evaluate(()=>w.noticeBoardModal.activeFilter),filter);
                }
                assert.ok(await page.evaluate(()=>[...document.querySelectorAll('.nb-card-type-row')].every(row=>
                    !row.textContent.includes('NoticeBoard') && row.scrollWidth<=row.clientWidth+1 &&
                    row.querySelector('.nb-card-status').getClientRects().length===1)));
                await capture(id+'-'+lang+'-modal');
                if (touch) await press('#btn-close-notice-board');
                else await page.keyboard.press('Escape');
                await page.waitForFunction(()=>!w.getGameplayOverlay());
                console.log(id,lang,touch?'touch':'keyboard', 'passed');
            }
        }
        assert.deepEqual(errors,[]);
    } finally { await browser.close(); }
}
run().catch(error=>{ console.error(error); process.exitCode=1; });
