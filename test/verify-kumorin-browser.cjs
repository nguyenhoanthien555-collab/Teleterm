const {strict: assert} = require('node:assert');
const {setTimeout: wait} = require('node:timers/promises');
const {mkdir} = require('node:fs/promises');
const puppeteer = require('puppeteer-core');
const base = new URL(process.env.TELETERM_QA_URL || 'http://127.0.0.1:4196');
assert.ok(['127.0.0.1','localhost'].includes(base.hostname));
const dir = 'scratch/playtest/kumorin';
(async()=>{
    await mkdir(dir,{recursive:true});
    const browser = await puppeteer.launch({channel:'chrome',headless:true,args:['--enable-webgl','--ignore-gpu-blocklist']});
    try {
        const page = await browser.newPage();
        const errors = [];
        page.on('pageerror', e=>{errors.push(e.message); console.error(e.stack)});
        page.on('console',m=>{if(['warn','error'].includes(m.type()))console.log(m.text().slice(0,180))});
        const shot = async name => {
            await wait(900);
            console.log(name,await page.evaluate(()=>[w.player.position.toArray(),w.interactTargetKey,w.renderer.info.render.calls,w.renderer.info.render.triangles]));
            await page.screenshot({path:dir+'/'+name+'.jpg',quality:92});
        };
        await page.setViewport({width:1200,height:750});
        await page.goto(new URL('/launcher.html?login=1',base).href);
        await page.type('#input-guest-username','CedarQA');
        await page.click('#btn-login-guest');
        await page.waitForFunction(()=>window.openWorld3D?.retargeter && window.multiplayerClient?.myUserId,{timeout:90000});
        await page.evaluate(()=>{
            window.w = window.openWorld3D;
            w.canvas.focus();
            w.dayNightCycle.lockTime(13);
            w.teleportPlayer(-31.5,-21.5);
            w.cameraRotation.yaw=w.targetCameraRotation.yaw=0;
        });
        await shot('onsen');
        const cross = async active=>{
            await page.click('#kumorin-cross');
            await page.waitForFunction(expected=>!w.kumorin.busy && w.kumorin.active===expected,{timeout:15000},active);
            assert.equal(await page.evaluate(()=>window.multiplayerClient.worldId),active?'kumorin':'valley');
        };
        await page.keyboard.press('e');
        await page.waitForSelector('#kumorin-cross',{visible:true,timeout:4000});
        await page.keyboard.press('Escape');
        await wait(250);
        await page.keyboard.press('e');
        await cross(true);
        await shot('arrival');
        await page.evaluate(()=>{window.samples=[];window.start=performance.now();requestAnimationFrame(function sample(t){
            samples.push(t-start); window.start=t;
            if(w.player.position.z>=486) requestAnimationFrame(sample);
        })});
        await page.keyboard.down('w');
        await page.waitForFunction(()=>w.player.position.z<486,{timeout:25000});
        await page.keyboard.up('w');
        console.log('walk frame ms',await page.evaluate(()=>{
            samples.sort((a,b)=>a-b);
            return [samples.length,samples[Math.floor(samples.length*.5)],samples[Math.floor(samples.length*.95)]];
        }));
        await shot('gate');
        for(const [name,x,z,yaw] of [['steps',0,460,0],['bell',0,418,0],['lake',-217,-30,Math.PI/2],['ridge',356,-30,0],['north',0,-467,0]]) {
            await page.evaluate((x,z,yaw)=>{
                w.teleportPlayer(x,z);
                w.cameraRotation.yaw=w.targetCameraRotation.yaw=yaw;
            },x,z,yaw);
            await shot(name);
            if(name==='bell'){
                assert.equal(await page.evaluate(()=>w.interactTargetKey),'kumorin:bell');
                await page.keyboard.press('e');
                await wait(2600);
            }
            if(name==='lake'){
                await page.keyboard.press('1');
                await wait(500);
                await page.evaluate(()=>w.zenFishing.castLine(w.player.position,-Math.PI/2));
                await wait(800);
                assert.equal(await page.evaluate(()=>w.zenFishing.currentWaterBiome),'kumorin');
                assert.notEqual(await page.evaluate(()=>w.zenFishing.state),'IDLE');
                await page.keyboard.press('1');
            }
            if(name==='ridge'||name==='north'){
                assert.equal(await page.evaluate(()=>w.interactTargetKey),name==='ridge'?'kumorin:chimes':'kumorin:meditate');
                await page.keyboard.press('e');
            }
        }
        await page.click('#kumorin-guide');
        await page.click('#kumorin-rescue');
        await cross(false);
        await shot('return');
        assert.deepEqual(errors,[]);
    } finally {await browser.close()}
})().catch(e=>{console.error(e);process.exitCode=1});
