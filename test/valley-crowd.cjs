// GPU stress fixture for a disposable Chrome tab. No fake joins reach the server.
const assert = require('node:assert/strict');
const { setTimeout: wait } = require('node:timers/promises');
const path = require('node:path');

module.exports = async function measureCrowd(page) {
    await page.evaluate(() => {
        const w = window.openWorld3D, client = window.multiplayerClient;
        w.teleportPlayer(4,-12);
        w.cameraRotation.yaw = w.targetCameraRotation.yaw = -Math.PI/2;
        // Preserve local fixtures when the server sends a full roster.
        const remove = client.removeRemotePlayer.bind(client);
        client.removeRemotePlayer = id => {
            if (!String(id).startsWith('qa-crowd-')) remove(id);
        };
    });
    for (const count of [30,60]) {
        await page.evaluate(count => {
            const w = window.openWorld3D, client = window.multiplayerClient;
            for (let i=0; i<count; i++) {
                const x = 6.5 + Math.floor(i/10)*1.18;
                const z = -12 + (i%10-4.5)*1.03;
                client.updateRemotePlayer({id:'qa-crowd-'+i, username:'Traveler'+(i+1),
                    presetId:w.savedPreset, position:{x,y:w.getTerrainHeight(x,z),z}, yaw:-Math.PI/2});
            }
        },count);
        await wait(3500);
        await page.evaluate(count => {
            const pm = window.openWorld3D.performanceManager;
            pm.startBenchmark({label:'hub-'+count,durationMs:15000});
            pm.markBenchmarkSegment('hub-'+count);
        },count);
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
            return {rigs, palettes:palettes.size, reduced, ...stats};
        });
        console.log(JSON.stringify(sample));
        assert.equal(sample.rigs,count);
        assert.equal(sample.palettes,count);
        assert.ok(sample.reduced > 0);
        assert.ok(sample.samples>5 && Number.isFinite(sample.p95FrameTimeMs));
        const dir = process.env.TELETERM_QA_SHOTS;
        if (dir) {
            await require('node:fs/promises').mkdir(dir,{recursive:true});
            await page.screenshot({path:path.join(dir,'crowd-'+count+'.jpg'),quality:85});
        }
    }
};
