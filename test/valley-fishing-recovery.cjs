'use strict';
// Dedicated loopback game with no other players. Use real socket and GPU events.
const assert = require('node:assert/strict');
const {mkdir} = require('node:fs/promises');
const path = require('node:path');
const {setTimeout:wait} = require('node:timers/promises');
const launch = require('./valley-browser.cjs');
const origin = new URL(process.env.TELETERM_QA_URL || 'http://127.0.0.1:4200');
assert.ok(['localhost','127.0.0.1'].includes(origin.hostname));
const shots = process.env.TELETERM_QA_SHOTS;
const errors = [];

async function join(browser,mobile) {
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    page.on('pageerror',e=>{errors.push(e.message); if(errors.length===1) console.error(e.message);});
    await page.setViewport(mobile ? {width:430,height:884,isMobile:true,hasTouch:true} : {width:1440,height:900});
    await page.goto(new URL('/launcher.html?login=1',origin).href);
    await page.type('#input-guest-username',mobile?'PierAngler':'PierWatcher');
    await page.click('#btn-login-guest');
    await page.waitForFunction(()=>window.openWorld3D?.retargeter && window.multiplayerClient?.myUserId,{timeout:90000});
    await page.evaluate(mobile=>{
        window.w = window.openWorld3D;
        window.m = window.multiplayerClient;
        window.f = w.zenFishing;
        window.other = ()=>m.remotePlayers.values().next().value;
        if (!mobile) w.overheadUi.setNametagMode('off');
        w.teleportPlayer(mobile?10.05:11.5,mobile?99.4:98.3);
        w.player.rotation.y=0;
        w.cameraRotation.yaw=w.targetCameraRotation.yaw=Math.PI;
        w.cameraRotation.pitch=w.targetCameraRotation.pitch=.31;
        w.canvas.focus();
        if (!mobile) return;
        window.playerInventory.equipSlot(0);
        window.catches=[];
        window.cues=[];
        const toast=f.onToast;
        f.onToast=(...args)=>{cues.push(args[0]);toast?.apply(f,args);};
        m.ws.addEventListener('message',event=>{
            if(typeof event.data!=='string') return;
            const packet=JSON.parse(event.data);
            if(packet.type==='fish_catch_ack') catches.push(packet);
        });
    },mobile);
    return page;
}

async function run(){
    if(shots) await mkdir(shots,{recursive:true});
    const browser=await launch();
    try {
        const observer=await join(browser,false);
        const actor=await join(browser,true);
        const capture=async(page,name)=>{
            if(shots) await page.screenshot({path:path.join(shots,name+'.jpg')});
        };
        const cast=async()=>{
            await actor.waitForSelector('#btn-mobile-cast',{visible:true,timeout:10000});
            await wait(800);
            await actor.tap('#btn-mobile-cast');
            await actor.waitForFunction(()=>f.state==='FLOATING' && f.serverCast?.expiresAt,{timeout:6000});
        };
        const suspend=async ms=>{
            await actor.evaluate(()=>{
                window.loss=w.renderer.getContext().getExtension('WEBGL_lose_context');
                loss.loseContext();
            });
            await actor.waitForFunction(()=>w.contextLost);
            await wait(ms);
            await actor.evaluate(()=>loss.restoreContext());
            await actor.waitForFunction(()=>!w.contextLost && f.state==='IDLE');
        };
        await cast();
        await observer.waitForFunction(()=>other()?.fishingLine?.visible,{timeout:5000});
        assert.ok(await observer.evaluate(()=>{
            const p=other();
            const tip=p.rodTipObject.getWorldPosition(p.group.position.clone());
            return tip.distanceTo(p.group.position.clone().fromArray(p.linePositions))<.01;
        }));
        const frame=await observer.evaluate(()=>w.renderer.info.render.frame);
        await wait(600);
        assert.ok(await observer.evaluate(n=>w.renderer.info.render.frame>n &&
            other().fishingLine.geometry.attributes.position.array.every(Number.isFinite),frame));
        await capture(observer,'peer');
        await capture(actor,'pier');
        await suspend(16000);
        const result=await actor.evaluate(()=>({acks:catches.length,cues,cast:f.serverCast}));
        console.log(result);
        assert.equal(result.acks,0);
        assert.ok(!result.cast);
        assert.ok(!result.cues.some(s=>/bite!|cá cắn câu/i.test(s)));
        assert.equal(result.cues.filter(s=>/got away|tuột câu/i.test(s)).length,1);
        await actor.waitForFunction(()=>!w.fishingCameraOffset || Math.abs(w.fishingCameraOffset)<.01);
        await cast();
        await actor.waitForFunction(()=>f.state==='BITE');
        await suspend(3500);
        await actor.waitForFunction(()=>catches.length===1);
        await cast();
        await actor.waitForFunction(()=>f.state==='BITE');
        await actor.tap('#btn-mobile-cast');
        await actor.waitForFunction(()=>catches.length===2 && f.state==='IDLE');
        assert.deepEqual(await actor.evaluate(()=>catches.map(p=>[p.success,p.activeReel])),[[true,false],[true,true]]);
        await cast();
        await actor.evaluate(()=>m.ws.close());
        await actor.waitForFunction(()=>f.state==='IDLE' && !f.serverCast);
        assert.deepEqual(errors.slice(0,5),[]);
        console.log('Peer, expiry, auto reel, tap and disconnect passed');
    } finally { await browser.close(); }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
