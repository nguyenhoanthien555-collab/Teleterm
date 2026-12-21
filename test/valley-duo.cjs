'use strict';
// Run against a dedicated loopback game. Voice uses Chromium's synthetic mic.
const assert = require('node:assert/strict');
const {mkdir} = require('node:fs/promises');
const path = require('node:path');
const {setTimeout:wait} = require('node:timers/promises');
const puppeteer = require('puppeteer-core');
const origin = new URL(process.env.TELETERM_QA_URL || 'http://127.0.0.1:4200');
assert.ok(['127.0.0.1','localhost'].includes(origin.hostname));
const shots = process.env.TELETERM_QA_SHOTS;
const errors = [];

async function join(browser,name) {
    const context = await browser.createBrowserContext();
    const page = await context.newPage();
    page.on('pageerror', e => errors.push(e.message));
    await page.goto(new URL('/launcher.html?login=1',origin).href);
    await page.type('#input-guest-username',name);
    await page.click('#btn-login-guest');
    await page.waitForFunction(() => window.openWorld3D?.retargeter && window.multiplayerClient?.myUserId &&
        window.voiceChatManager, {timeout:120000});
    await page.evaluate(() => {
        window.w = window.openWorld3D;
        window.m = window.multiplayerClient;
        window.other = () => m.remotePlayers.values().next().value;
        w.canvas.focus();
    });
    return page;
}

async function checkPair(pages,label) {
    const states = await Promise.all(pages.map(page => page.evaluate(() => ({
        local:w.player.position.toArray(), remote:other().group.position.toArray(),
        slot:w.interactionManager.entitySlotMap.get('player')?.slotIndex,
        occupied:w.interactionManager.getOccupants('beach_pier_bench').length,
        time:w.worldComposition.timeOfDay.time, weather:w.worldComposition.weather.weather
    }))));
    const dt = Math.abs(states[0].time-states[1].time);
    const gap = Math.min(dt,24-dt);
    const distances = states.map(({local},i) => Math.hypot(...local.map((n,j) => n-states[1-i].remote[j])));
    console.log(label,JSON.stringify({states,distances,gap}));
    assert.ok(distances.every(d => d < .15));
    assert.ok(Number.isFinite(gap) && gap < .05);
    assert.equal(states[0].weather,states[1].weather);
    if (label === 'bench') {
        assert.deepEqual(states.map(s=>s.slot).sort(),[0,1]);
        assert.ok(states.every(s => s.occupied === 2));
    }
}

async function run() {
    const browser = await puppeteer.launch({channel:'chrome',headless:true,defaultViewport:{width:960,height:600},
        args:['--enable-webgl','--ignore-gpu-blocklist','--use-fake-ui-for-media-stream',
              '--use-fake-device-for-media-stream','--disable-background-timer-throttling',
              '--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows',
              '--autoplay-policy=no-user-gesture-required']});
    try {
        const a = await join(browser,'MapleQA');
        const b = await join(browser,'LotusQA');
        const pages = [a,b];
        const both = fn => Promise.all(pages.map(fn));
        await both(page => page.waitForFunction(() => m.remotePlayers.size===1 && other().retargeter));
        await both(async page => {
            assert.ok(await page.evaluate(() => voiceChatManager.isMuted && !voiceChatManager.localStream));
        });
        for (const page of pages) {
            await page.bringToFront();
            await page.click('#btn-voice-mic');
            await page.waitForFunction(() => voiceChatManager.localStream?.getAudioTracks()[0]?.enabled);
        }
        await both(page => page.waitForFunction(async () => {
            for (const {pc} of voiceChatManager.peers.values()) {
                for (const stat of (await pc.getStats()).values()) {
                    if (stat.type==='inbound-rtp' && stat.kind==='audio' && stat.packetsReceived>0) return true;
                }
            }
            return false;
        },{polling:400}));
        await b.click('#btn-voice-mic');
        await b.waitForFunction(() => voiceChatManager.isMuted && !voiceChatManager.localStream?.getAudioTracks()[0]?.enabled);
        console.log('Bidirectional RTP, mute passed');
        await a.bringToFront();
        await a.evaluate(()=>w.canvas.focus());
        await a.keyboard.down('w');
        try { await b.waitForFunction(()=>other()?.derivedSpeedNorm>.05,{timeout:6000,polling:40}); }
        finally { await a.keyboard.up('w'); }
        await a.keyboard.press('Space');
        await b.waitForFunction(()=>other()?.retargeter?.jumpState==='AIRBORNE' && !other().ring.visible,{polling:30,timeout:6000});
        await b.waitForFunction(()=>other()?.retargeter?.jumpState==='GROUNDED' && other().ring.visible);
        const message = 'Maple test '+Date.now();
        await a.evaluate(text=>m.sendChat(text),message);
        await both(p=>p.waitForFunction(text=>Array.from(document.querySelectorAll('.chat-message-row'))
            .filter(r=>r.textContent.includes(text)).length===1,{},message));
        await wait(700);
        await checkPair(pages,'walk');
        await both(p=>p.evaluate(()=>{
            w.teleportPlayer(10.05,98.9);
            w.cameraRotation.yaw=w.targetCameraRotation.yaw=0;
            w.canvas.focus();
        }));
        await wait(1000);
        for (const p of pages) {
            await p.bringToFront();
            await p.keyboard.press('e');
            await p.waitForFunction(()=>w.isSitting,{timeout:6000});
            await wait(700);
        }
        await both(p=>p.waitForFunction(()=>other()?.seatAnchorId==='beach_pier_bench' && !other().ring.visible));
        await checkPair(pages,'bench');
        if (shots) await mkdir(shots,{recursive:true});
        for (const [i,page] of pages.entries()) {
            if (shots) await page.screenshot({path:path.join(shots,i?'shared.jpg':'opposite.jpg')});
            const layout = await page.evaluate(()=>{
                const badge = w.overheadUi.getEntry('player').badgeEl.getBoundingClientRect();
                const peer = other().nameplate.getBoundingClientRect();
                return {gap:Math.max(peer.left-badge.right,badge.left-peer.right),
                    offset:Math.abs(peer.bottom-badge.bottom), visible:badge.width>0 && peer.width>0};
            });
            console.log('Shared labels',layout);
            assert.ok(layout.visible && layout.gap>0 && layout.offset<30);
        }
        await a.evaluate(()=>w.teleportPlayer(0,-31));
        await both(p=>p.waitForFunction(()=>voiceChatManager.peers.size===0));
        await a.evaluate(()=>w.teleportPlayer(10.5,90));
        await wait(1400);
        await a.evaluate(()=>{window.prior=m.ws;prior.close()});
        await a.waitForFunction(()=>m.ws!==prior && m.ws?.readyState===1 && m.isConnected);
        await both(p=>p.waitForFunction(()=>m.remotePlayers.size===1 && other()?.retargeter));
        await wait(1200);
        await checkPair(pages,'reconnected');
        await both(page=>page.evaluate(x=>w.teleportPlayer(x,-12),page===a?17.52:17.05));
        for (const [width,height,pitch] of [[1440,900,.06],[430,884,.31]]) {
            await a.setViewport({width,height});
            await a.evaluate(p=>{
                w.cameraRotation.yaw=w.targetCameraRotation.yaw=-Math.PI/2;
                w.cameraRotation.pitch=w.targetCameraRotation.pitch=p;
            },pitch);
            await wait(1500);
            if (shots) await a.screenshot({path:path.join(shots,`entrance-${width}.jpg`)});
            const overlap = await a.evaluate(async()=>{
                const {HUB_ENTRANCE_SIGN:s}=await import('/js/world/hub-layout.js');
                const corners = [-1,1].flatMap(i=>[-1,1].map(j=>w.camera.position.clone()
                    .set(s.x-s.depth/2-.0035,s.y+i*s.height/2,s.z+j*s.width/2).project(w.camera)));
                const xs=corners.map(p=>(1+p.x)*innerWidth/2), ys=corners.map(p=>(1-p.y)*innerHeight/2);
                const badges=[...w.overheadUi.entries.values()].map(e=>e.badgeEl).concat(other().nameplate);
                return {
                    onScreen: Math.min(...xs)>0 && Math.max(...xs)<innerWidth && Math.min(...ys)>0 && Math.max(...ys)<innerHeight,
                    local: w.overheadUi.getEntry('player').badgeEl.getBoundingClientRect().width>0,
                    covered: badges.filter(el=>{
                        const r=el.getBoundingClientRect();
                        return r.width && r.left<Math.max(...xs) && r.right>Math.min(...xs)
                            && r.top<Math.max(...ys) && r.bottom>Math.min(...ys);
                    }).map(el=>el.innerText)
                };
            });
            console.log('Sakura Hub',width,overlap);
            assert.deepEqual(overlap,{onScreen:true,local:true,covered:[]});
        }
        await a.evaluate(()=>w.cameraRotation.yaw=w.targetCameraRotation.yaw=Math.PI/2);
        await a.waitForFunction(()=>!w.overheadUi.signRects.some(r=>r.id==='entrance') &&
            other().nameplate.getBoundingClientRect().width>0,{timeout:6000});
        for (const [id,x,z,yaw] of [['village',1.2,-22,.075],['quests',9.65,-9.3,1.15]]) {
            await both(page=>page.evaluate(({x,z,yaw})=>{
                w.teleportPlayer(x,z);
                w.cameraRotation.yaw=w.targetCameraRotation.yaw=yaw;
                w.cameraRotation.pitch=w.targetCameraRotation.pitch=.31;
            },{x,z:z+(page===a?0:.38),yaw}));
            await wait(1500);
            if (shots) await a.screenshot({path:path.join(shots,id+'.jpg')});
            const check = await a.evaluate(id=>{
                const ui=w.overheadUi;
                const panel=ui.signRects.find(r=>r.id===id);
                if (!panel) return null;
                const badges=[...ui.entries.values()].map(e=>e.badgeEl).concat(other().nameplate);
                return {local:ui.getEntry('player').badgeEl.getBoundingClientRect().width>0,
                    width:panel.right-panel.left,covered:badges.filter(el=>{
                        const r=el.getBoundingClientRect();
                        return r.width && r.left<panel.right && r.right>panel.left &&
                            r.top<panel.bottom && r.bottom>panel.top;
                    }).map(el=>el.innerText)};
            },id);
            console.log(id,check);
            assert.ok(check?.local && check.width>90 && !check.covered.length);
        }
        assert.deepEqual(errors,[]);
    } finally { await browser.close(); }
}
run().catch(e=>{console.error(e);process.exitCode=1;});
