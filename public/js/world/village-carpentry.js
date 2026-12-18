import * as THREE from 'three';
import { COTTAGES } from './landmark-layout.js';
import { buildVillageRenewal, buildMachiyaLoft } from './village-renewal.js';

const cedar = 0x71422d, charcoal = 0x32404a, plaster = 0xffe4ba, trim = 0xbc8052, dark = 0x49332c;

// One solid draw per building and one for its paper screens. All positions
// are in building space so the same joinery fits both faces of the valley.
export function carpentry(group, paper) {
    const wood = new THREE.MeshStandardMaterial({ roughness: .86 });
    const parts = [], lights = [];
    function box(color, w, h, d, x, y, z, rx = 0, rz = 0) {
        const transform = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, 0, rz));
        transform.scale(new THREE.Vector3(w, h, d)).setPosition(x, y, z);
        (color === paper ? lights : parts).push({ transform, color });
    }
    function lantern(x, y, z) {
        box(paper, .25, .43, .25, x, y, z);
        for (const dy of [-.23,.23]) box(dark, .31, .055, .31, x, y+dy, z);
        for (const side of [-1,1]) box(cedar, .022, .46, .27, x + side*.12, y, z);
        box(dark, .026, .24, .026, x, y+.37, z);
        box(0xac3b26, .04, .13, .04, x, y-.31, z);
    }
    function roof(w, d, y) {
        const rise = d * .255;
        const slope = Math.atan2(rise, d/2);
        for (const side of [-1,1]) {
            const slopeLength = Math.hypot(d/2, rise);
            box(charcoal, w, .14, slopeLength, 0, y + rise/2, d*side/4, slope*side);
            box(cedar, w + .06, .18, .17, 0, y-.075, side * d/2);
            box(trim, w + .13, .048, .19, 0, y+.02, side * d/2);
            const tiles = Math.ceil(w / .23);
            for (let i=0; i<=tiles; i++) {
                box(i % 3 ? 0x455761 : 0x516570, .054, .055, slopeLength + .06,
                    (i/tiles-.5)*w, y + rise/2 + .09, d*side/4, slope*side);
            }
        }
        box(0x1f313c, w+.24, .2, .24, 0, y+rise+.09, 0);
        for (const side of [-1,1]) {
            box(charcoal, .22, .23, .29, side*(w/2+.11), y+rise+.14, 0);
            for (let i=0; i<9; i++) {
                box(i % 2 ? trim : cedar, .11, rise/9+.015, d*(1-(i+1)/10),
                    side*(w/2-.44), y + (i+.48)*rise/9, 0);
            }
        }
    }
    function finish({ solidPaper = false } = {}) {
        const cube = new THREE.BoxGeometry();
        for (const list of [parts, lights]) {
            if (!list.length) continue;
            const mesh = new THREE.InstancedMesh(cube, list === lights ? paper : wood, list.length);
            const c = new THREE.Color();
            list.forEach(({ transform, color }, index) => {
                mesh.setMatrixAt(index, transform);
                if (list === parts) mesh.setColorAt(index, c.setHex(color));
            });
            mesh.receiveShadow = list === parts;
            if (list === parts || solidPaper) mesh.userData.cameraSolid = true;
            if (list === parts) {
                mesh.castShadow = true;
                mesh.userData.mustCastShadow = true;
            }
            mesh.computeBoundingSphere();
            group.add(mesh);
        }
    }
    return { box, lantern, roof, finish };
}

export function buildVillage(scene, terrain, paper) {
    for (const house of COTTAGES) {
        const { x, z, yaw, width: w, depth: d, cloth, minX, maxX, minZ, maxZ } = house;
        const levels = [minX, maxX].flatMap(u => [minZ, maxZ].map(v => terrain.getTerrainHeight(u,v)));
        const base = Math.max(...levels, terrain.getTerrainHeight(x,z)) + .08;
        const foundation = base - Math.min(...levels) + .36;
        const group = new THREE.Group();
        group.name = 'HillsideCottage';
        group.position.set(x, base, z);
        group.rotation.y = yaw;
        const { box, lantern, roof, finish } = carpentry(group, paper);
        const front = d/2;
        box(0x62564a, w, foundation, d, 0, -foundation/2, 0);
        box(plaster, w-.1, 2.85, d-.1, 0, 1.42, 0);
        for (const side of [-1,1]) {
            box(cedar, w, .76, .14, 0, .38, side*(front-.04));
            box(cedar, .14, .76, d, side*(w/2-.05), .38, 0);
            for (const edge of [-1,0,1]) box(dark,.17,2.9,.17,side*(w/2-.07),1.45,edge*(front-.07));
            const cx = side * w * .313, span = w * .256;
            box(paper,span,1.24,.08,cx,1.51,front);
            for (let j=-2; j<=2; j++) box(cedar, .054, 1.32,.07,cx+span*j/4,1.51,front+.05);
            for (let j=-1; j<=1; j++) box(cedar,span+.14,.061,.105,cx,1.51+j*.62,front+.05);
            lantern(side*(w/2-.33),1.97,front+.33);
        }
        box(dark,1.44,2.29,.12,0,1.145,front);
        for (let i=-5; i<=5; i++) box(trim,.045,2.18,.07,i*.119,1.14,front+.071);
        box(cedar,w+.24,.18,.18,0,2.48,front+.22);
        for (let i=-1; i<=1; i++) {
            box(cloth,.49,.68,.045,.52*i,2.09,front+.24);
            box(plaster,.48,.025,.05,.52*i,1.82,front+.25);
            box(plaster,.15,.15,.05,.52*i,2.07,front+.25,0,Math.PI/4);
        }
        if (yaw === 0) {
            buildMachiyaLoft({ box, roof }, paper, w, d, 2.74, cloth);
        } else {
            roof(w+.86, d+1.15, 2.74);
        }
        finish();
        scene.add(group);
    }
    buildVillageRenewal(scene, terrain, paper);
}
