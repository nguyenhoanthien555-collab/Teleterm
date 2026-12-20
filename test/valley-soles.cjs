'use strict';
// node test/valley-benchmark.cjs --soles
const assert = require('node:assert/strict');

module.exports = async function verifySoles(page) {
    const dir = process.env.TELETERM_QA_SHOTS;
    const {results,images} = await page.evaluate(capture => {
        const w = window.openWorld3D;
        const routes = [
            ['pier', 10.5,78,10.5,87,Math.PI],
            ['river', 4,20,4,35,Math.PI],
            ['hub', 11.6,-12,16.6,-12,-Math.PI/2],
            ['maple', 30,-31.5,36.3,-31.5,-Math.PI/2]
        ];
        let boots;
        w.retargeter.model.traverse(mesh => {
            if (mesh.isSkinnedMesh && /Body.*_7$/.test(mesh.name)) boots = mesh;
        });
        if (!boots) throw Error('Sakura Alice boots missing');
        // The shared position attribute also contains vertices of other clothing.
        const indices = [...new Set(boots.geometry.index.array)];
        if (indices.length !== 656) throw Error('Unexpected boot geometry: '+indices.length);
        const pos = w.player.position, point = pos.clone(), results = [];
        const images = {};
        const camera = w.camera.clone();
        const canvas = document.createElement('canvas');
        canvas.width = 640;
        canvas.height = 400;
        w.canvas.focus();
        try {
            for (const [route,x,z,u,v,yaw] of routes) for (const reverse of [false,true]) {
                for (const hz of [30,60]) for (const targetSpeed of [2.15,3.8,7.2]) {
                    const startX = reverse ? u : x, startZ = reverse ? v : z;
                    const endX = reverse ? x : u, endZ = reverse ? z : v;
                    w.clearPlayerInput();
                    w.teleportPlayer(startX,startZ);
                    w.cameraRotation.yaw = w.targetCameraRotation.yaw = yaw + (reverse ? Math.PI : 0);
                    // Let the previous sprint animation settle before sampling the next take.
                    for (let i=0;i<hz/2;i++) w.updatePlayerMovement(1/hz);
                    w.keys.forward = true;
                    w.keys.sprint = targetSpeed === 7.2;
                    w.keys.walk = targetSpeed === 2.15;
                    let lowest = Infinity, highest = -Infinity, worstAt, speed = 0, steps = 0;
                    const remaining = () => Math.hypot(pos.x-endX,pos.z-endZ);
                    while (remaining() > .2 && steps < hz*8) {
                        w.updatePlayerMovement(1/hz);
                        w.player.updateMatrixWorld(true);
                        speed = Math.max(speed,w.locomotion.speed);
                        const id = route + (reverse ? '-back' : '-out');
                        if (capture && hz===30 && targetSpeed===3.8 && !images[id] &&
                            remaining() < Math.hypot(u-x,v-z)*.47) {
                            camera.position.set(pos.x+Math.cos(yaw)*1.35,pos.y+.62,pos.z-Math.sin(yaw)*1.35);
                            camera.lookAt(pos.x,pos.y+.47,pos.z);
                            camera.updateMatrixWorld();
                            // Refresh distance-culled planks for this viewpoint between simulation steps.
                            w.worldComposition.update(0,pos,camera.position);
                            w.renderer.render(w.scene,camera);
                            canvas.getContext('2d').drawImage(w.renderer.domElement,0,0,640,400);
                            images[id] = canvas.toDataURL('image/jpeg',.93).split(',')[1];
                        }
                        let gap = Infinity;
                        for (const index of indices) {
                            boots.getVertexPosition(index,point).applyMatrix4(boots.matrixWorld);
                            gap = Math.min(gap,point.y-w.getTerrainHeight(point.x,point.z));
                        }
                        if (!Number.isFinite(gap)) throw Error('Invalid boot transform on '+route);
                        if (gap < lowest) {
                            lowest = gap;
                            worstAt = [steps,...pos.toArray()];
                        }
                        // Highest clearance of the lower boot includes intentional sprint flight.
                        highest = Math.max(highest,gap);
                        steps++;
                    }
                    results.push({route,reverse,hz,targetSpeed,steps,speed,worstAt,lowest,highest,
                        distance:Math.hypot(pos.x-startX,pos.z-startZ),remaining:remaining()});
                }
            }
        } finally {
            w.clearPlayerInput();
        }
        return {results,images};
    },Boolean(dir));
    if (dir) {
        const fs = require('node:fs/promises');
        await fs.mkdir(dir,{recursive:true});
        for (const [id,data] of Object.entries(images)) {
            await fs.writeFile(require('node:path').join(dir,id+'.jpg'),Buffer.from(data,'base64'));
        }
        assert.equal(Object.keys(images).length,8);
    }
    assert.equal(results.length,48);
    for (const route of new Set(results.map(r=>r.route))) {
        const group = results.filter(r=>r.route===route);
        console.log(route, {frames:group.reduce((n,r)=>n+r.steps,0),
            minCm:100*Math.min(...group.map(r=>r.lowest)),maxCm:100*Math.max(...group.map(r=>r.highest))});
    }
    const failures = results.filter(r => !(r.steps>0 && r.remaining<=.2 && r.distance>4.5 &&
        Math.abs(r.speed-r.targetSpeed)<.05 && r.lowest>=-.02));
    assert.deepEqual(failures,[]);
};
