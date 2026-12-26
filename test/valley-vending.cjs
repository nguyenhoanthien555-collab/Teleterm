'use strict';
const assert = require('node:assert/strict');
const {mkdir} = require('node:fs/promises');
const path = require('node:path');
const launch = require('./valley-browser.cjs');
const origin = new URL(process.env.TELETERM_QA_URL || 'http://127.0.0.1:4200');
assert.ok(['localhost','127.0.0.1'].includes(origin.hostname));
const shots = process.env.TELETERM_QA_SHOTS;

async function run() {
    if (shots) await mkdir(shots,{recursive:true});
    const browser = await launch();
    try {
        const page = await browser.newPage();
        const errors = [];
        page.on('pageerror',e=>errors.push(e.message));
        const capture = async name=>{
            if (shots) await page.screenshot({path:path.join(shots,name+'.jpg')});
        };
        const forced = process.argv.includes('--forced');
        await page.setViewport({width:forced?320:568,height:forced?568:320,isMobile:true,hasTouch:true,isLandscape:!forced});
        await page.goto(new URL('/launcher.html?login=1',origin).href);
        await page.type('#input-guest-username','TeaCourt');
        await page.click('#btn-login-guest');
        await page.waitForFunction(()=>window.openWorld3D?.retargeter && window.multiplayerClient?.myUserId,{timeout:90000});
        await page.evaluate(()=>{
            window.w=window.openWorld3D;
            window.bag=window.playerInventory;
            window.TeleTermI18n.setLanguage('vi');
            w.teleportPlayer(3.6,-20.72);
            w.cameraRotation.yaw=w.targetCameraRotation.yaw=-.57;
            w.cameraRotation.pitch=w.targetCameraRotation.pitch=.10;
            w.canvas.focus();
        });
        page.setDefaultTimeout(7000);
        if (forced) {
            await page.tap('#btn-mobile-orientation');
            await page.waitForFunction(()=>document.body.classList.contains('force-landscape') &&
                w.overheadUi.viewportWidth===568 && w.overheadUi.viewportHeight===320);
            assert.deepEqual(await page.evaluate(()=>[w.overheadUi.container.clientWidth,w.overheadUi.container.clientHeight]),[568,320]);
        }
        const open = async()=>{
            await page.waitForFunction(()=>w.interactTargetKey==='anchor:village_vending_machine' &&
                w.interactPromptEl.getClientRects().length && !document.querySelector('#valley-vending'));
            await page.tap('#world-interact-prompt');
            await page.waitForSelector('#valley-vending[open]');
        };
        const buy = async()=>{
            await page.tap('[data-drink="item_onsen_herbal_tea"]');
            await page.tap('#valley-vending .buy');
            await page.waitForSelector('#valley-vending',{hidden:true});
        };
        assert.ok(await page.evaluate(()=>w.player.position.x<=2.82));
        await open();
        assert.ok(await page.$eval('#valley-vending', (dialog,forced)=>{
            const r=dialog.getBoundingClientRect();
            return r.left>=0 && r.top>=0 && r.right<=innerWidth && r.bottom<=innerHeight &&
                (forced ? r.height>r.width : r.width>r.height);
        },forced));
        const drinks=await page.$$eval('[data-drink]',els=>els.map(el=>el.dataset.drink));
        assert.equal(drinks.length,9);
        for(const id of drinks) {
            await page.tap('[data-drink="'+id+'"]');
            assert.equal(await page.$eval('[data-drink][aria-pressed=true]',el=>el.dataset.drink),id);
        }
        await capture('shop');
        await buy();
        await page.waitForSelector('#btn-mobile-drink',{visible:true});
        await capture('held');
        assert.deepEqual(await page.evaluate(()=>[bag.getTeleCoins(),bag.getEquippedItem()?.id]),[85,'item_onsen_herbal_tea']);
        assert.ok(await page.evaluate(forced=>{
            const title=document.querySelector('#hotbar-item-title-banner').getBoundingClientRect();
            const prompt=w.interactPromptEl.getBoundingClientRect();
            if(forced) return title.height>0 && title.left>=prompt.right && Math.max(title.bottom,prompt.bottom)<innerHeight/2-25;
            return title.width>0 && title.bottom<=prompt.top && Math.max(title.right,prompt.right)<innerWidth/2-25;
        },forced));
        await page.tap('#btn-mobile-drink');
        await page.waitForSelector('#btn-mobile-stop-action',{visible:true});
        await page.tap('#btn-mobile-stop-action');
        await page.waitForFunction(()=>!w.isDrinkingHolding && !w.retargeter.drinkAnimState);
        assert.equal(await page.evaluate(()=>bag.getEquippedItem()?.id),'item_onsen_herbal_tea');
        await page.waitForSelector('#btn-mobile-drink',{visible:true});
        await page.tap('#btn-mobile-drink');
        await page.waitForFunction(()=>!bag.getEquippedItem() && !w.isDrinkingHolding);
        await page.evaluate(()=>bag.equipSlot(0));
        for (const balance of [50,15]) {
            await open();
            await buy();
            assert.deepEqual(await page.evaluate(()=>[bag.getTeleCoins(),bag.getEquippedItem()?.id]),[balance,'item_bamboo_rod']);
        }
        await capture('stored');
        await open();
        await page.tap('[data-drink="item_onsen_herbal_tea"]');
        await page.tap('#valley-vending .buy');
        await page.waitForFunction(()=>document.querySelector('#valley-vending output')?.textContent.includes('TeleCoins'));
        await capture('insufficient');
        await page.tap('#valley-vending .dismiss');
        assert.equal(await page.evaluate(()=>bag.getTeleCoins()),15);
        assert.deepEqual(errors,[]);
        console.log('Nine choices, landing, HUD, drink, cancel, rod preservation and low balance passed');
    } finally {await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
