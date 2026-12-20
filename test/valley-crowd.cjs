// GPU stress fixture for a disposable Chrome tab. No fake joins reach the server.
// node test/valley-benchmark.cjs --crowd [--moving] [--mixed] [--clear] [--compare] [--repeat] [--expect-batches] [--faces] [--plates]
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
        if (process.argv.includes('--plates')) {
            const labels = await page.evaluate(checkPlates);
            console.log('Labels',labels);
            assert.ok(labels.visible>0 && labels.restored===labels.visible);
            assert.equal(labels.overlap,0);
            assert.equal(labels.off,0);
            if (!clear) assert.ok(labels.revealed,'no hidden player name returned when camera moved past a trunk');
        }
        const dir = process.env.TELETERM_QA_SHOTS;
        if (dir && pass === repetitions) {
            await require('node:fs/promises').mkdir(dir,{recursive:true});
            await page.screenshot({path:path.join(dir,'crowd-'+count+(enabled?'':'-single')+'.jpg'),quality:85});
        }
    }
    if (process.argv.includes('--faces')) {
        const {capture,...result} = await page.evaluate(compareExpressions);
        if (process.env.TELETERM_QA_SHOTS) await require('node:fs/promises').writeFile(
            path.join(process.env.TELETERM_QA_SHOTS,'expression.png'),Buffer.from(capture.split(',')[1],'base64'));
        console.log('Face pixel comparison',result);
        assert.ok(result.changed>100,'expression did not change the face');
        assert.ok(result.neutral<.005 && result.expression<.005,'batch differs from single mesh');
    }
};

function checkPlates() {
    const world = window.openWorld3D, client = window.multiplayerClient;
    const ui = world.overheadUi;
    const plates = [...client.remotePlayers.values()].map(p=>p.nameplate);
    const visible = el=>el.getBoundingClientRect().width>0;
    const shown = plates.filter(visible);
    const badges = [...ui.entries.values()].map(e=>e.badgeEl).filter(visible);
    const boxes = badges.map(b=>b.getBoundingClientRect());
    let overlap = 0;
    for (const el of shown) {
        const r = el.getBoundingClientRect();
        if (boxes.some(b=>r.left<b.right && r.right>b.left && r.top<b.bottom && r.bottom>b.top)) overlap++;
        boxes.push(r);
    }
    const mode = ui.nametagMode;
    ui.nametagMode = 'off';
    client.projectPeerPlates(world.camera);
    const off = plates.filter(visible).length;
    ui.nametagMode = mode;
    // Move a copy of the live camera sideways while keeping the same actor in view.
    const camera = world.camera.clone();
    const side = new window.THREE.Vector3(1,0,0).applyQuaternion(camera.quaternion);
    const collision = world.collisionSystem;
    client.projectPeerPlates(world.camera);
    const blocked = [];
    for (const p of client.remotePlayers.values()) {
        const head = p.group.position.clone();
        head.y += 2.05;
        if (!collision.buildingOccludes(camera.position,head) && collision.labelOccluded(camera.position,head)) {
            if (visible(p.nameplate)) throw Error('name showing through trunk');
            blocked.push(p);
        }
    }
    let revealed = false;
    for (const distance of [.8,-.8,1.6,-1.6,3,-3]) {
        camera.position.copy(world.camera.position).addScaledVector(side,distance);
        camera.updateMatrixWorld();
        client.projectPeerPlates(camera);
        if (blocked.some(p=>visible(p.nameplate))) {
            revealed = true;
            break;
        }
    }
    client.projectPeerPlates(world.camera);
    return {visible:shown.length,badges:badges.length,overlap,off,restored:plates.filter(visible).length,
        blocked:blocked.length,revealed};
}

// At the end of the disposable run, compare the same frozen pose rendered
// by Three's standard skinned material and by the instanced shader.
function compareExpressions() {
    const T = window.THREE;
    const {renderer,crowdRenderer} = window.openWorld3D;
    const peer = window.multiplayerClient.remotePlayers.get('qa-crowd-0');
    const scene = new T.Scene();
    const camera = new T.OrthographicCamera(-.24,.24,.24,-.24,.01,5);
    const batch = new crowdRenderer.constructor(scene);
    const peers = new Map([[0,peer]]);
    for (let i=1;i<12;i++) peers.set(i,{reduced:false});
    const size = 320;
    const canvas = document.createElement('canvas');
    canvas.width = size*4;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    let col = 0;
    const target = new T.WebGLRenderTarget(size,size);
    const previous = renderer.getRenderTarget();
    scene.add(peer.group,new T.HemisphereLight(0xffffff,0xcccccc,3));
    peer.group.position.set(0,0,0);
    peer.group.rotation.set(0,0,0);
    const head = peer.retargeter.mappedBones.Head.getWorldPosition(new T.Vector3());
    camera.position.copy(head);
    camera.position.y += .09;
    camera.position.z += 2;
    camera.updateMatrixWorld();
    scene.onBeforeRender = ()=>batch.draw(peers,camera,renderer);
    scene.onAfterRender = ()=>batch.restore();
    const draw = enabled=>{
        batch.enabled = enabled;
        renderer.render(scene,camera);
        if (batch.count!==Number(enabled)) throw Error('fixture did not switch skinning paths');
        const image = new Uint8Array(size*size*4);
        renderer.readRenderTargetPixels(target,0,0,size,size,image);
        const img = ctx.createImageData(size,size);
        for (let y=0;y<size;y++) img.data.set(image.subarray(y*size*4,(y+1)*size*4),(size-1-y)*size*4);
        ctx.putImageData(img,size*col++,0);
        return image;
    };
    const difference = (a,b)=>a.reduce((n,v,i)=>n+Number(Math.abs(v-b[i])>4),0);
    try {
        renderer.setRenderTarget(target);
        const face = peer.retargeter.faceRig;
        face.setMorph('Fcl_EYE_Close',0);
        face.setMorph('Fcl_MTH_A',0);
        const neutral = draw(false);
        const base = difference(neutral,draw(true));
        face.setMorph('Fcl_EYE_Close',1);
        face.setMorph('Fcl_MTH_A',.44);
        const expression = draw(false);
        return {changed:difference(neutral,expression),neutral:base/neutral.length,
            expression:difference(expression,draw(true))/expression.length,capture:canvas.toDataURL()};
    } finally {
        renderer.setRenderTarget(previous);
        target.dispose();
        batch.release();
    }
}
