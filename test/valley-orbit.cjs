'use strict';
// Real camera and animated NPCs on an isolated loopback game.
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
        const capture = async name=>{
            if (shots) await page.screenshot({path:path.join(shots,name+'.jpg')});
        };
        await page.setViewport(mobile ? {width:430,height:884,isMobile:true,hasTouch:true} : {width:1440,height:900});
        await page.goto('http://127.0.0.1:4200/launcher.html?login=1');
        await page.type('#input-guest-username',mobile?'OrbitTap':'OrbitKeys');
        await page.click('#btn-login-guest');
        await page.waitForFunction(()=>window.openWorld3D?.retargeter && window.multiplayerClient?.myUserId,{timeout:90000});
        await page.evaluate(()=>{
            window.w=window.openWorld3D;
            w.dayNightCycle.lockTime(14);
            w.worldComposition.timeOfDay.lockTime(14);
            w.teleportPlayer(17.805,-9.353);
            window.orbit = yaw=>{
                w.cameraRotation.yaw=w.targetCameraRotation.yaw=yaw;
                w.cameraRotation.pitch=w.targetCameraRotation.pitch=.06;
                w.updateCamera(0);
                w.overheadUi.update();
            };
            orbit(-3.159);
        });
        // Arrival depends on the NPC's path, not how fast the browser loaded.
        await page.waitForFunction(()=>w.npcLifeSystem.getAgent('lumina')?.claimedAnchorId==='hub_desk_chair_1',
            {timeout:45000});
        await wait(650);
        const seated=await page.evaluate(()=>{
            const npc=w.npcLifeSystem.getAgent('lumina');
            const entry=w.overheadUi.getEntry('lumina');
            const head=entry.headBone.getWorldPosition(w.camera.position.clone()).project(w.camera);
            return {seat:npc.claimedAnchorId,hidden:entry.badgeEl.style.display==='none',y:(1-head.y)*innerHeight/2};
        });
        console.log('Lumina',seated);
        assert.equal(seated.seat,'hub_desk_chair_1');
        if(!mobile) assert.ok(seated.hidden && seated.y>750);
        await capture('hub');
        await page.evaluate(()=>orbit(5.279621));
        await wait(300);
        await capture('bar');
        const post=await page.evaluate(()=>{
            const head=w.overheadUi.getEntry('lumina').headBone.getWorldPosition(w.camera.position.clone());
            return [5.279621,5.429621].map(yaw=>{
                orbit(yaw);
                return w.collisionSystem.labelOccluded(w.camera.position,head);
            });
        });
        assert.deepEqual(post,[true,false]);
        const result=await page.evaluate(()=>{
            const ui=w.overheadUi, v=w.camera.position.clone();
            const observed=new Set();
            let visible=0, outside=0, restored=0;
            const priorHidden=new Set();
            for(let step=0;step<720;step++){
                orbit(step*Math.PI/360);
                for(const [id,e] of ui.entries){
                    if(id==='player'||!e.headBone) continue;
                    e.headBone.getWorldPosition(v);
                    v.project(w.camera);
                    const off=Math.max(Math.abs(v.x),Math.abs(v.y),Math.abs(v.z))>1;
                    if(off) { outside++; priorHidden.add(id); }
                    if(e.badgeEl.style.display==='none') continue;
                    if(off) throw Error('Orphan '+id+' at '+step);
                    if(priorHidden.delete(id)) restored++;
                    observed.add(id);
                    visible++;
                    const rect=e.badgeEl.getBoundingClientRect();
                    e.headBone.getWorldPosition(v);
                    v.y+=.35;
                    v.project(w.camera);
                    if(Math.abs((1+v.x)*innerWidth/2-e.badgeX)>24.1) throw Error('Drift '+id);
                    for(const r of ui.hudRects){
                        if(rect.right>r.left+1 && rect.left<r.right-1 &&
                            rect.bottom>r.top+1 && rect.top<r.bottom-1) throw Error('HUD '+id+' at '+step);
                    }
                }
            }
            return {visible,outside,restored,names:[...observed]};
        });
        console.log('Orbit',result);
        assert.ok(result.visible && result.outside && result.restored && result.names.length>=2);
        for(const side of [1,-1]){
            const panel=await page.evaluate(side=>{
                const board=w.photoBillboard, yaw=board.group.rotation.y+(side===1?0:Math.PI);
                w.teleportPlayer(board.position.x+Math.sin(yaw)*2.2,board.position.z+Math.cos(yaw)*2.2);
                window.TeleTermI18n.setLanguage(side===1?'en':'vi');
                orbit(yaw);
                return {ids:w.overheadUi.signRects.map(r=>r.id),
                    label:document.getElementById('mobile-current-view-pill').textContent.trim()};
            },side);
            await wait(600);
            await capture(side===1?'gallery-front':'gallery-back');
            console.log(panel);
            assert.ok(panel.ids.includes(side===1?'gallery':'gallery-back'));
            if(mobile) assert.equal(panel.label,side===1?'3D World':'Thế giới 3D');
        }
        await page.evaluate(()=>{
            const c=document.createElement('canvas');
            const ctx=c.getContext('2d');
            ctx.fillStyle='#304944';
            ctx.fillRect(0,0,c.width,c.height);
            w.photoBillboard.updatePhoto(c.toDataURL(),'Orbit');
        });
        await page.waitForFunction(()=>!w.photoBillboard.placeholder);
        assert.ok(await page.evaluate(()=>{
            const photo=w.photoBillboard.currentTexture;
            window.TeleTermI18n.setLanguage('en');
            return photo===w.photoBillboard.currentTexture;
        }));
        assert.deepEqual(errors,[]);
    } finally {await browser.close();}
}
run().catch(e=>{console.error(e);process.exitCode=1;});
