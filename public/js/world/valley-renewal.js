import * as THREE from 'three';
import { RICE_CANAL, riverCenterZ, ZEN_POND, ONSEN_POOL } from './landmark-layout.js';

const cedar = 0x53362e, oak = 0x98613c, straw = 0xd9ac61, ink = 0x273541;
const paper = 0xffdda1, vermilion = 0xc24a30, indigo = 0x285976, stone = 0x616761;
const sides = [-1, 1];

// Bake small architectural details into one indexed mesh per neighbourhood.
// Only the neighbourhood bounds participate in culling. No per-frame rebuilds.
function neighbourhood(group, name, palette, material, solids, ground) {
    const positions = [], normals = [], colors = [], indices = [];
    const color = new THREE.Color(), v = new THREE.Vector3(), pose = new THREE.Object3D();
    const normal = new THREE.Matrix3();
    function stamp(shape, tint, x, y, z, w, h, d, rx = 0, ry = 0, rz = 0) {
        const mesh = palette[shape], start = positions.length / 3;
        pose.position.set(x, y, z);
        pose.scale.set(w, h, d);
        pose.rotation.set(rx, ry, rz);
        pose.updateMatrix();
        normal.getNormalMatrix(pose.matrix);
        color.setHex(tint);
        for (let i = 0; i < mesh.attributes.position.count; i++) {
            v.fromBufferAttribute(mesh.attributes.position, i).applyMatrix4(pose.matrix);
            positions.push(v.x, v.y, v.z);
            v.fromBufferAttribute(mesh.attributes.normal, i).applyNormalMatrix(normal);
            normals.push(v.x, v.y, v.z);
            colors.push(color.r, color.g, color.b);
            if (!mesh.index) indices.push(start + i);
        }
        if (mesh.index) for (const i of mesh.index.array) indices.push(start + i);
    }
    return {
        ground,
        box: stamp.bind(null, 'box'), rock: stamp.bind(null, 'rock'),
        cone: stamp.bind(null, 'cone'), drum: stamp.bind(null, 'drum'),
        solid(x,z,w,d) {
            solids.push({ minX:x-w/2, maxX:x+w/2, minZ:z-d/2, maxZ:z+d/2 });
        },
        finish() {
            const geometry = new THREE.BufferGeometry();
            for (const [key, data] of Object.entries({position:positions, normal:normals, color:colors})) {
                geometry.setAttribute(key, new THREE.Float32BufferAttribute(data, 3));
            }
            geometry.setIndex(indices);
            geometry.computeBoundingSphere();
            const mesh = new THREE.Mesh(geometry, material);
            mesh.name = name;
            mesh.receiveShadow = true;
            mesh.matrixAutoUpdate = false;
            group.add(mesh);
        }
    };
}

function harbourHouse({box, drum, solid, ground}, x, z, width, dye, height) {
    const y = ground(x,z) + .24;
    solid(x,z,width,4.2);
    box(stone,x,y-.44,z,width+.18,.94,4.14);
    box(cedar,x,y+height/2,z,width,height,4);
    for (const sign of sides) {
        // Opposed tiled pitches, copper ridge and timber fascia
        box(ink,x,y+height+.45,z+sign*1.29,width+1.08,.17,2.87,sign*.44);
        box(oak,x,y+height-.22,z+sign*2.53,width+1.06,.16,.14);
        for (let i=-6; i<=6; i++) {
            box(0x405064,x+i*width/12,y+height+.55,z+sign*1.29,.075,.065,2.87,sign*.44);
        }
        if (sign===1) for (let i=0; i<5; i++) {
            box(0x443027,x,y+height+i*.21,z,width-.1,.22,4.05-i*.82);
        }
        const front = z+sign*2.03;
        box(0xd8c8a5,x,y+height-.62,front,width-.2,1.08,.08);
        for (let i=-2; i<=2; i++) box(oak,x+i*(width-.18)/4,y+height/2,front,height*.035,height,.14);
        box(cedar,x,y+height-1.1,front+sign*.04,width,.1,.14);
        for (const end of sides) {
            const panel = x+end*width*.318;
            box(paper,panel,y+1.2,front,width*.25,1.25,.1);
            for (let i=-2; i<=2; i++) box(cedar,panel+width*i*.052,y+1.2,front+sign*.07,.045,1.32,.06);
            for (let i=-1; i<=1; i++) box(cedar,panel,y+1.2+i*.49,front+sign*.07,width*.26,.055,.06);
        }
    }
    box(0x596674,x,y+height+1.11,z,width+1.28,.21,.25);
    box(ink,x,y+2.27,z+2.43,width+.25,.1,1.08,.19);
    box(0x302524,x,y+1,z+2.12,1.64,2,.1);
    for (let i=-2;i<=2;i++) {
        box(dye,x+i*.343,y+1.87,z+2.72,.327,.63,.05);
        box(paper,x+i*.343,y+1.65,z+2.75,.33,.035,.012);
    }
    for (const side of sides) {
        const px=x+side*(width/2-.28);
        drum(vermilion,px,y+1.83,z+2.56,.165,.56,.165);
        for (const d of sides) drum(ink,px,y+1.83+d*.28,z+2.56,.135,.065,.135);
    }
}

function coast(b) {
    const {box,drum,cone,rock,solid,ground} = b;
    harbourHouse(b,-21,60,7,indigo,3.8);
    harbourHouse(b,-12.6,60.7,6.1,vermilion,3.24);
    harbourHouse(b,-4,62.1,6.6,0x37716a,3.63);
    harbourHouse(b,17,59.5,6.8,indigo,3.64);
    for (const x of [-17,-9,-1,14,20]) {
        const z=x>0?63.4:65.4, y=ground(x,z);
        solid(x,z,1.09,.74);
        box(oak,x,y+.24,z,1.07,.57,.71);
        for (const dx of sides) box(cedar,x+dx*.44,y+.24,z,.08,.58,.76);
        for(let i=-2;i<=2;i++) {
            rock(i%2?0x92b8b7:0xa7ccd7,x+i*.168,y+.53,z,.093,.069,.29);
            cone(0x607a89,x+i*.168,y+.54,z+.29,.074,.135,.033,Math.PI/2);
        }
    }
    b.finish();
}

function offshore({box,drum,cone,rock,finish}) {
    // The lantern room sits on the eastern headland generated by BeachSystem.
    const x=31, z=142;
    drum(stone,x,4.5,z,3.4,3,3.4);
    for (let i=0;i<4;i++) {
        const r=2.5-i*.23;
        drum(i%2?vermilion:0xeee4c9,x,7.8+i*3.6,z,r,3.62,r);
        box(ink,x,7.8+i*3.6,z-r,.55,1.2,.15);
    }
    drum(ink,x,20.55,z,2.45,.42,2.45);
    drum(paper,x,21.86,z,1.58,2.25,1.58);
    for (let i=0;i<8;i++) {
        const a=i*Math.PI/4;
        box(ink,x+1.58*Math.sin(a),21.86,z+1.58*Math.cos(a),.17,2.28,.17);
    }
    cone(vermilion,x,23.77,z,2.36,1.75,2.36);
    drum(ink,x,24.9,z,.08,1.6,.08);
    for(const [px,pz,tint] of [[-5,103,indigo],[23,113,vermilion],[-15,89,0x286759]]) {
        box(tint,px,-.11,pz,5.6,.78,1.8);
        for (const d of sides) box(tint,px+d*2.99,.01,pz,1.56,.76,1.77,0,0,d*.29);
        box(paper,px,.35,pz,5.79,.16,1.93);
        box(0xe2e0cf,px+.71,.94,pz,2.21,1.11,1.55);
        box(ink,px+.71,1.09,pz-.78,1.9,.48,.08);
        box(tint,px+.71,1.6,pz,2.5,.19,1.87);
        drum(oak,px-.85,2,pz,.054,3.56,.054);
        box(vermilion,px-.46,3.44,pz,.77,.38,.04);
        for(const side of sides) rock(ink,px+side*1.88,.19,pz-.98,.23,.31,.18);
    }
    finish();
}

function paddies({box,drum,cone,solid,ground,finish}) {
    const {x,waterY}=RICE_CANAL, z=6.8, y=waterY+.8;
    // A water wheel spans the narrow feeder, not the footbridge.
    solid(x,z,1.42,2.19);
    for (const side of sides) {
        box(cedar,x+side*.63,y-.42,z,.18,1.38,.21);
        for (let i=0;i<16;i++) {
            const a=i*Math.PI/8;
            const dx=x+side*.32;
            box(oak,dx,y+.94*Math.cos(a),z+.94*Math.sin(a),.09,.12,.39,a);
            if (side===1) box(cedar,x,y+.92*Math.cos(a),z+.92*Math.sin(a),.74,.24,.059,a);
            if (i<6) box(oak,dx,y,z,.08,1.86,.069,i*Math.PI/6);
        }
    }
    drum(ink,x,y,z,.13,1.64,.13,0,0,Math.PI/2);
    for(const [px,pz] of [[-34,-8.4],[-28,-8.4],[-21,-8.4],[-15,-8.4]]) {
        const py=ground(px,pz);
        solid(px,pz,4.1,.54);
        for(const sign of sides) for (const side of sides) box(cedar,px+sign*1.9,py+.58,pz+side*.16,.09,1.69,.09,-side*.29);
        box(oak,px,py+1.2,pz,4.38,.11,.11);
        for (let i=-6;i<=6;i++) {
            const dx=px+i*.28;
            cone(i%2?straw:0xb98c44,dx,py+.91,pz,.19,.89,.19);
            cone(straw,dx,py+1.4,pz,.088,.26,.088,Math.PI);
            drum(cedar,dx,py+1.24,pz,.058,.074,.058);
        }
    }
    finish();
}

function bank({ground,rock,drum,cone,box,solid,finish}) {
    // A shelter with open sides sits downstream of the crossing.
    const x=-25, z=riverCenterZ(x)+7.9, y=ground(x,z);
    for(const sign of sides) {
        box(ink,x,y+2.67,z+sign*.89,5,.14,2.06,sign*.46);
        box(oak,x,y+2.18,z+sign*1.59,4.78,.19,.16);
        for(const side of sides) {
            const dx=x+1.91*side, dz=z+1.43*sign;
            const foot=ground(dx,dz)-.19;
            const height=y+2.31-foot;
            box(cedar,dx,foot+height/2,dz,.16,height,.16);
            solid(dx,dz,.16,.16);
        }
    }
    box(ink,x,y+3.16,z,5.22,.15,.21);
    for (let i=0;i<60;i++) {
        const dx=-38+i*1.28;
        if (Math.abs(dx+16)<2 || Math.abs(dx-4)<4) continue;
        const dz=riverCenterZ(dx)+(i%2?1:-1)*(5.28+Math.sin(i)*.25), dy=ground(dx,dz);
        rock(i%3?0x807767:0x676b62,dx,dy,dz,.41,.19,.26,0,i);
        for (let j=-1;j<2;j++) {
            const h=.54+.12*Math.cos(i+j), px=dx+j*.09;
            drum(0x758543,px,dy+h/2,dz,.018,h,.018);
            cone(0xc0aa7a,px,dy+h,dz,.043,.29,.043);
        }
    }
    finish();
}

function bath({ground,box,solid,finish}) {
    const {x,z}=ONSEN_POOL;
    // Screen the north and west sides only, leaving both exits clear.
    for(const axis of [0,1]) {
        const px=x-(axis?5.94:1.56), pz=z-(axis?.54:4.62);
        const y=ground(px,pz);
        const width=axis?8.16:8.76;
        solid(px,pz,axis?.14:width,axis?width:.14);
        for(let i=0;i<64;i++) {
            const offset=width*((i+.5)/64-.5);
            const dx=px+(axis?0:offset), dz=pz+(axis?offset:0);
            const foot=ground(dx,dz)-.2;
            const h=Math.max(.2,y+2.02-foot);
            box(i%3?0xa07848:0xc39a64,dx,foot+h/2,dz,axis?.08:width/65,h,axis?width/65:.08);
        }
        for(const h of [.26,1.36,2.04]) box(cedar,px,y+h,pz,axis?.16:width+.16,.11,axis?width+.16:.16);
    }
    finish();
}

function koiGarden({ground,rock,cone,box,drum,solid,finish}) {
    const {x,z}=ZEN_POND;
    // Low stone lanterns on the east bank preserve the overlook sight line.
    for (const dz of [-2,2]) {
        const px=x+5.76, pz=z+dz, y=ground(px,pz);
        solid(px,pz,.45,.45);
        drum(stone,px,y+.065,pz,.34,.28,.34);
        drum(0x8c8a7b,px,y+.45,pz,.14,.59,.14);
        box(stone,px,y+.73,pz,.52,.1,.52);
        box(paper,px,y+.92,pz,.34,.31,.34);
        for(const s of sides) for(const t of sides) box(cedar,px+s*.17,y+.92,pz+t*.17,.045,.31,.045);
        cone(ink,px,y+1.21,pz,.47,.34,.47);
        rock(stone,px,y+1.41,pz,.1,.12,.1);
    }
    for (let i=0;i<48;i++) {
        const a=i*.055-.52, px=x+5.92*Math.cos(a), pz=z+4.55*Math.sin(a);
        const py=ground(px,pz);
        rock(i%2?0x547435:0x769239,px,py,pz,.34,.17,.27);
        for (let j=0;j<3;j++) {
            const dx=px+Math.cos(i+j)*.14, dz=pz+Math.sin(i+j)*.14;
            cone(0x418355,dx,py+.17,dz,.064,.45,.065,0,0,Math.sin(j+i)*.4);
        }
        if (i%3===0) rock(i%2?0xb986b9:0xd5a5c0,px,py+.32,pz,.16,.139,.17);
    }
    finish();
}

function understory({ground,rock,cone,finish},x,z) {
    // Deterministic patches of ferns and moss, rooted individually on steep slopes.
    for(let i=0;i<94;i++) {
        const px=x+Math.cos(i*9.71)*9, pz=z+Math.sin(i*4.1)*5, py=ground(px,pz);
        rock(i%2?0x41593d:0x506138,px,py-.033,pz,.38,.145,.31,0,i);
        for (let j=0;j<5;j++) {
            const a=j*1.257+i, h=.39+.12*Math.cos(j+i);
            cone(j%2?0x648743:0x3f7146,px+Math.cos(a)*.11,py+h*.28,pz-Math.sin(a)*.11,.074,h,.033,0,a,-.71);
        }
    }
    finish();
}

export function buildValleyRenewal(scene, terrain) {
    const group=new THREE.Group();
    group.name='ValleyRenewal';
    const solids=[];
    const palette={
        box:new THREE.BoxGeometry(),
        rock:new THREE.IcosahedronGeometry(1),
        cone:new THREE.ConeGeometry(1,1,6),
        drum:new THREE.CylinderGeometry(1,1,1,10)
    };
    const material=new THREE.MeshStandardMaterial({vertexColors:true,roughness:.89});
    const region=name=>neighbourhood(group,name,palette,material,solids,(x,z)=>terrain.getTerrainHeight(x,z));
    coast(region('FisherQuarter'));
    offshore(region('LanternCape'));
    paddies(region('RiceHarvest'));
    bank(region('ReedBanks'));
    bath(region('OnsenScreens'));
    koiGarden(region('KoiGarden'));
    understory(region('CedarFerns'),-22,-49);
    understory(region('BambooFerns'),-24,-18);
    for (const shape of Object.values(palette)) shape.dispose();
    scene.userData.valleySolids=solids;
    scene.add(group);
    return group;
}
