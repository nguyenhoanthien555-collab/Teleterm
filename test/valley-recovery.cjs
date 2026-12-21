'use strict';
// Exercise browser-driven WebGL loss and recovery, not synthetic DOM events.
const assert = require('node:assert/strict');
const {mkdir} = require('node:fs/promises');
const path = require('node:path');
const {setTimeout:wait} = require('node:timers/promises');
const launch = require('./valley-browser.cjs');
const shots = process.env.TELETERM_QA_SHOTS;
const mobile = process.argv.includes('--mobile');

async function run() {
    if (shots) await mkdir(shots,{recursive:true});
    const browser = await launch();
    try {
        const page = await browser.newPage();
        const errors = [];
        page.on('pageerror',e=>errors.push(e.message));
        page.on('console',m=>{
            if (/GL_INVALID|shader error|validation failed/i.test(m.text())) errors.push(m.text());
        });
        const capture = async name=>{
            if (shots) await page.screenshot({path:path.join(shots,name+'.jpg')});
        };
        await page.setViewport(mobile ? {width:430,height:884,isMobile:true,hasTouch:true,deviceScaleFactor:2} : {width:1440,height:900});
        await page.goto('http://127.0.0.1:4200/launcher.html?login=1');
        await page.type('#input-guest-username',mobile?'RenderTap':'RenderKeys');
        await page.click('#btn-login-guest');
        await page.waitForFunction(()=>window.openWorld3D?.retargeter && window.multiplayerClient?.isConnected,{timeout:90000});
        await page.evaluate(mobile=>{
            window.w=window.openWorld3D;
            window.m=window.multiplayerClient;
            window.socket=m.ws;
            window.overlay=document.getElementById('world-recovery');
            window.TeleTermI18n.setLanguage(mobile?'vi':'en');
            w.teleportPlayer(2.8,4.2);
            w.canvas.focus();
        },mobile);
        await capture('start');
        for(const cycle of [1,2]) {
            if(mobile) await page.tap('#btn-auto-run');
            else await page.keyboard.down('w');
            await page.waitForFunction(()=>w.locomotion.speed>.5);
            await page.evaluate(()=>{
                window.loss=w.renderer.getContext().getExtension('WEBGL_lose_context');
                if(!loss) throw Error('WEBGL_lose_context unavailable');
                w.canvas.addEventListener('webglcontextlost',()=>{
                    window.stopped=w.player.position.clone();
                },{once:true});
                loss.loseContext();
            });
            await page.waitForFunction(()=>w.contextLost && window.stopped && overlay.getClientRects().length);
            await page.keyboard.press('Space');
            await page.keyboard.press('e');
            if(mobile) await page.tap('#btn-mobile-jump');
            await wait(1550);
            await capture('lost-'+cycle);
            const state=await page.evaluate(()=>{
                const packet=JSON.parse(m.lastMove);
                return {drift:w.player.position.distanceTo(stopped),input:w.canControlPlayer(),
                    movement:packet.moveSpeed,speed:packet.speedNorm,anim:packet.anim,
                    connected:socket===m.ws && socket.readyState===1,
                    visible:overlay.contains(document.elementFromPoint(innerWidth/2,innerHeight/2)),
                    text:overlay.querySelector('strong').textContent};
            });
            console.log(cycle,state);
            assert.deepEqual(state,{drift:0,input:false,movement:0,speed:0,anim:'idle',connected:true,visible:true,
                text:mobile?'Đang khôi phục hình ảnh…':'Restoring the scene…'});
            await page.evaluate(paused=>{
                if(paused) w.pauseRendering();
                loss.restoreContext();
            },cycle===2);
            if(cycle===2){
                await page.waitForFunction(()=>w.awaitingRedraw);
                assert.ok(await page.evaluate(()=>w.isRenderingPaused && !w.canControlPlayer()));
                await page.evaluate(()=>w.resumeRendering());
            }
            await page.waitForFunction(()=>!w.contextLost && w.canControlPlayer() && w.renderer.info.render.calls>0 &&
                !overlay.getClientRects().length,{timeout:60000});
            if(!mobile) await page.keyboard.up('w');
            await wait(600);
            await capture('restored-'+cycle);
            assert.ok(await page.evaluate(()=>w.player.position.distanceTo(stopped)<.01 && socket===m.ws &&
                m.isConnected && !w.keys.autoRun && !w.keys.forward && !w.renderer.getContext().isContextLost()));
        }
        if(mobile) await page.tap('#btn-mobile-jump');
        else await page.keyboard.press('Space');
        await page.waitForFunction(()=>w.jumpState==='AIRBORNE');
        await page.waitForFunction(()=>w.jumpState==='GROUNDED');
        assert.deepEqual(errors,[]);
        console.log('Recovery and jump passed');
    } finally { await browser.close(); }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
