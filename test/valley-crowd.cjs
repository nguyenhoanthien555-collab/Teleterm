// GPU stress fixture for a disposable Chrome tab. No fake joins reach the server.
// node test/valley-benchmark.cjs --crowd [--moving] [--mixed] [--clear] [--compare] [--repeat] [--expect-batches]
const assert = require('node:assert/strict');
const { setTimeout: wait } = require('node:timers/promises');
const path = require('node:path');

module.exports = async function measureCrowd(page) {
    const moving = process.argv.includes('--moving');
    const mixed = process.argv.includes('--mixed');
    const clear = process.argv.includes('--clear');
    const compare = process.argv.includes('--compare');
    await page.evaluate(({clear,compare}) => {
        const w = window.openWorld3D, client = window.multiplayerClient;
        // Keep the second run from benefiting from DRS triggered by the first.
        if (compare) {
            const pm = w.performanceManager;
            pm.applyResolution(w.graphicsSettings.dpr);
            pm.minDpr = pm.targetDpr;
        }
        if (clear) w.teleportPlayer(-38,62);
        else w.teleportPlayer(4,-12);
        w.cameraRotation.yaw = w.targetCameraRotation.yaw = -Math.PI/2;
        // Preserve local fixtures when the server sends a full roster.
        const remove = client.removeRemotePlayer.bind(client);
        client.removeRemotePlayer = id => {
            if (!String(id).startsWith('qa-crowd-')) remove(id);
        };
    },{clear,compare});
    const repetitions = process.argv.includes('--repeat') ? 3 : 1;
    const passes = [];
    for (const count of [30,60]) {
        for (let pass=1; pass<=repetitions; pass++) {
            // Alternate order to expose warm-up and thermal effects.
            const modes = compare ? (pass%2 ? [false,true] : [true,false]) : [true];
            for (const enabled of modes) passes.push({count,enabled,pass});
        }
    }
    for (const {count,enabled,pass} of passes) {
        await page.evaluate(({count,moving,mixed,clear,enabled}) => {
            const w = window.openWorld3D, client = window.multiplayerClient;
            w.crowdRenderer.enabled = enabled;
            const presets = ['sakura_alice','hacker_hoodie','kimono_ronin','kemono_coder'];
            const actors = Array.from({length:count}, (_,i) => ({
                id:'qa-crowd-'+i, username:'Traveler'+(i+1),
                presetId:mixed ? presets[i%4] : w.savedPreset
            }));
            const publish = (seconds,stamp) => {
                for (let i=0; i<count; i++) {
                    const row = Math.floor(i/10);
                    const phase = seconds*1.35 + row*.72;
                    const x = (clear ? -35.5 : 6.5) + row*1.18;
                    const z = (clear ? 62 : -12) + (i%10-4.5)*1.03 + (moving ? 1.35*Math.sin(phase) : 0);
                    const velocity = 1.35*1.35*Math.cos(phase);
                    const walk = moving ? {yaw:velocity>0 ? 0 : Math.PI, anim:'walk',
                        moveSpeed:Math.abs(velocity), speedNorm:Math.abs(velocity)/4} : {yaw:-Math.PI/2};
                    client.updateRemotePlayer({...actors[i],position:{x,y:w.getTerrainHeight(x,z),z},...walk},stamp);
                }
            };
            publish(0);
            if (!moving) return;
            const epoch = client.getSyncedServerTime(), start = performance.now();
            const clock = window.qaCrowd = {tick:0, maxLagMs:0};
            // A late callback must deliver every missed snapshot with its original stamp.
            clock.flush = () => {
                const now = performance.now(), due = Math.floor((now-start)*12/1000);
                while (clock.tick < due) {
                    const t = ++clock.tick/12;
                    clock.maxLagMs = Math.max(clock.maxLagMs,now-start-t*1000);
                    publish(t,epoch+t*1000);
                }
                return now;
            };
            clock.timer = setInterval(clock.flush,1000/12);
        },{count,moving,mixed,clear,enabled});
        await wait(3500);
        await page.evaluate(({count,clear}) => {
            const pm = window.openWorld3D.performanceManager;
            const clock = window.qaCrowd;
            if (clock) {
                clock.start = clock.flush();
                clock.firstTick = clock.tick;
                clock.maxLagMs = 0;
                clock.gait = Array.from({length:count}, (_,i) =>
                    window.multiplayerClient.remotePlayers.get('qa-crowd-'+i).retargeter.gaitPhase);
            }
            const label = (clear ? 'beach-' : 'hub-')+count;
            pm.startBenchmark({label,durationMs:15000});
            pm.markBenchmarkSegment(label);
        },{count,clear});
        await wait(5000);
        const sample = await page.evaluate(() => {
            const w = window.openWorld3D;
            const {summary:[stats]} = w.performanceManager.stopBenchmark(false);
            const peers = [...window.multiplayerClient.remotePlayers.values()];
            const rigs = peers.filter(p => String(p.id).startsWith('qa-crowd-') &&
                p.group.visible && p.retargeter && !p.fallbackAvatar).length;
            const palettes = new Set();
            let reduced = 0;
            for (const p of peers) {
                if (!String(p.id).startsWith('qa-crowd-')) continue;
                p.avatarMesh.traverse(part => {
                    if (part.isSkinnedMesh) palettes.add(part.skeleton);
                });
                if (p.detailParts?.some(({mesh,geo}) => mesh.geometry !== geo)) reduced++;
            }
            const clock = window.qaCrowd;
            const motion = {};
            if (clock) {
                clearInterval(clock.timer);
                const elapsedMs = clock.flush()-clock.start;
                const ticks = clock.tick-clock.firstTick;
                const animated = clock.gait.filter((initial,i) => {
                    const peer = window.multiplayerClient.remotePlayers.get('qa-crowd-'+i);
                    return Math.abs(peer.retargeter.gaitPhase-initial) > .00001;
                }).length;
                Object.assign(motion,{ticks,hz:ticks*1000/elapsedMs,elapsedMs,maxLagMs:clock.maxLagMs,animated});
                delete window.qaCrowd;
            }
            const presets = new Set(peers.filter(p => String(p.id).startsWith('qa-crowd-')).map(p => p.presetId));
            return {rigs, palettes:palettes.size, reduced, presets:presets.size,
                dpr:w.renderer.getPixelRatio(), target:w.graphicsSettings.dpr,
                batched:w.crowdRenderer?.count ?? 0, ...motion, ...stats};
        });
        console.log(JSON.stringify({pass,...sample}));
        if (compare) assert.equal(sample.dpr,sample.target);
        assert.equal(sample.rigs,count);
        assert.equal(sample.palettes,count);
        if (mixed) assert.equal(sample.presets,4);
        if (moving) {
            assert.ok(sample.ticks >= 59 && Math.abs(sample.ticks-sample.elapsedMs*12/1000) <= 1);
            assert.ok(sample.animated >= count*.5, 'expected advancing walk cycles');
        }
        if (!enabled) assert.equal(sample.batched,0);
        else if (process.argv.includes('--expect-batches')) assert.equal(sample.batched,count);
        assert.ok(sample.reduced > 0);
        assert.ok(sample.samples>5 && Number.isFinite(sample.p95FrameTimeMs));
        const dir = process.env.TELETERM_QA_SHOTS;
        if (dir && pass === repetitions) {
            await require('node:fs/promises').mkdir(dir,{recursive:true});
            await page.screenshot({path:path.join(dir,'crowd-'+count+(enabled?'':'-single')+'.jpg'),quality:85});
        }
    }
};
