import * as THREE from 'three';
import { buildTrailGardens } from './trail-gardens.js';
import { RICE_CANAL, riverCenterZ, ZEN_POND, ONSEN_POOL, MAPLE_PONDSIDE } from './landmark-layout.js';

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
        solid(x,z,w,d,building) {
            solids.push({ minX:x-w/2, maxX:x+w/2, minZ:z-d/2, maxZ:z+d/2, ...building });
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
            if (name === 'FisherQuarter') mesh.userData.cameraSolid = true;
            mesh.receiveShadow = true;
            mesh.matrixAutoUpdate = false;
            group.add(mesh);
        }
    };
}

function harbourHouse({box, drum, solid, ground}, x, z, width, dye, height) {
    const y = ground(x,z) + .24;
    solid(x,z,width,4.2,{roofY:y+height, awning:.86});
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
    // Road-facing fish market awning, with a split dyed curtain and a white crest.
    const north = z - 2.15;
    box(ink,x,y+2.28,north-.28,width+.25,.11,1.08,-.19);
    const panels = dye === indigo ? 7 : 5;
    for (let i = 0; i < panels; i++) {
        const dx = (i - (panels - 1) / 2) * .4;
        box(dye,x+dx,y+1.89,north-.65,.38,.58,.045);
        box(paper,x+dx,y+1.68,north-.68,.38,.032,.016);
    }
    drum(paper,x,y+1.93,north-.68,.133,.02,.133,Math.PI/2);
    drum(dye,x,y+1.93,north-.695,.08,.02,.08,Math.PI/2);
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
    // The lantern room sits atop the grand western headland generated by BeachSystem.
    const x=-79, z=130;
    drum(stone,x,9.0,z,3.4,3,3.4);
    for (let i=0;i<4;i++) {
        const r=2.5-i*.23;
        drum(i%2?vermilion:0xeee4c9,x,12.3+i*3.6,z,r,3.62,r);
        box(ink,x,12.3+i*3.6,z-r,.55,1.2,.15);
    }
    drum(ink,x,25.05,z,2.45,.42,2.45);
    drum(paper,x,26.36,z,1.58,2.25,1.58);
    for (let i=0;i<8;i++) {
        const a=i*Math.PI/4;
        box(ink,x+1.58*Math.sin(a),26.36,z+1.58*Math.cos(a),.17,2.28,.17);
    }
    cone(vermilion,x,28.27,z,2.36,1.75,2.36);
    drum(ink,x,29.4,z,.08,1.6,.08);
    for(const [px,pz,tint] of [[-54,106,indigo],[-38,116,vermilion],[-26,95,0x286759]]) {
        // Fishing cutters with a raised, tapered bow and a contrasting rub rail.
        box(tint,px,-.22,pz,5.6,1.12,1.8);
        box(paper,px,.35,pz,5.62,.12,1.93);
        for (let i=0;i<5;i++) {
            const r=1-i*.18;
            box(tint,px-2.95-i*.29,-.2+i*.065,pz,.32,1.14,1.8*r);
            box(paper,px-2.95-i*.29,.41+i*.065,pz,.32,.09,1.93*r);
        }
        for (const side of sides) {
            box(ink,px,.17,pz+side*.91,5.6,.085,.07);
            for (let j=0;j<4;j++) box(paper,px-.22+j*.62,1.09,pz+side*.83,.06,.57,.05);
            box(ink,px+.71,1.09,pz+side*.78,1.9,.48,.08);
            box(oak,px-1.95,.62,pz+side*.63,.045,.46,.045);
        }
        box(oak,px-1.95,.85,pz,.045,.045,1.31);
        box(0xe2e0cf,px+.71,.94,pz,2.21,1.11,1.55);
        box(tint,px+.71,1.6,pz,2.5,.19,1.87);
        drum(ink,px+1.48,1.91,pz,.12,.61,.12);
        drum(straw,px+1.48,2.22,pz,.145,.095,.145);
        drum(oak,px-.85,2,pz,.054,3.56,.054);
        box(ink,px-.85,2.9,pz,1.17,.064,.072);
        box(cedar,px-2.31,2,pz,.035,3.98,.035,0,0,-.82);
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

function bath({ground,box,drum,rock,cone,solid,finish}) {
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
            const foot=Math.min(y,ground(dx,dz))-.35;
            const h=Math.max(.2,y+2.02-foot);
            box(i%3?0xa07848:0xc39a64,dx,foot+h/2,dz,axis?.08:width/65,h,axis?width/65:.08);
        }
        for(const h of [.26,1.36,2.04]) box(cedar,px,y+h,pz,axis?.16:width+.16,.11,axis?width+.16:.16);
        for(let i=0;i<=4;i++) {
            const off=width*(i/4-.5);
            const u=px+(axis?0:off), v=pz+(axis?off:0);
            const foot=Math.min(y,ground(u,v))-.36;
            box(cedar,u,(foot+y+2.19)/2,v,.19,y+2.19-foot,.19);
            box(ink,u,y+2.2,v,.23,.09,.23);
        }
        // Offset rows of cryptomeria shelter the bath without closing either approach.
        for(let i=0;i<9;i++) {
            const off=width*(i/8-.5), back=1.18+(i%2)*1.62;
            const u=px+(axis?-back:off), v=pz+(axis?off:-back);
            const base=ground(u,v), h=4.75+1.39*Math.cos(i*4+axis);
            if (v < -40.5) continue;
            solid(u,v,.31,.31);
            drum(cedar,u,base+h*.31-.2,v,.17,h*.62+.5,.17);
            for(let tier=0;tier<3;tier++) {
                const radius=1.46-tier*.34;
                cone([0x1d4137,0x295543,0x3b6950][tier],u,base+h*(.51+tier*.156),v,radius,h*.49,radius,0,i);
            }
        }
        for(let i=0;i<29;i++) {
            const off=width*((i+.5)/29-.5), inset=.38+.18*Math.cos(i*2);
            const u=px+(axis?inset:off), v=pz+(axis?off:inset), base=ground(u,v);
            rock(i%2?0x57654d:0x394a40,u,base,v,.38,.31,.39,0,i);
            for(let j=0;j<4;j++) {
                const a=j*1.57+i;
                cone(j%2?0x7c994e:0x4f763e,u+.11*Math.cos(a),base+.33,v-.11*Math.sin(a),.11,.57,.036,0,a,-.74);
            }
        }
    }
    finish();
}

function koiGarden({ground,rock,cone,box,drum,solid,finish}) {
    const {x,z}=ZEN_POND;
    const altar=MAPLE_PONDSIDE.bowl;
    const base=ground(altar.x,altar.z);
    box(0x60685f,altar.x,base+.06,altar.z,1.37,.70,.71);
    box(0x747969,altar.x,base+.06,altar.z,1.54,.19,.85);
    box(0x455045,altar.x,base+.375,altar.z,1.48,.085,.8);
    for(const s of sides) {
        for(let i=0;i<7;i++) {
            const u=altar.x+s*(.74+.12*Math.sin(i*2)), v=altar.z+(i-3)*.14;
            const y=ground(u,v);
            rock(stone,u,y-.035,v,.22,.22,.17,0,i);
            rock(i%2?0x657f39:0x486544,u,y+.112,v,.21,.11,.153,0,i);
        }
        box(0x475046,altar.x,base+.41,altar.z+s*.45,1.5,.06,.04);
    }
    // The existing kyusu and cup sit on the .76m timber table at the picnic stop.
    const tx=42, tz=-32, top=ground(tx,tz)+.76;
    box(0x9f2f20,tx,top+.01,tz,.84,.02,.52);
    for(const s of sides) {
        box(0x54211c,tx,top+.028,tz+s*.26,.87,.045,.027);
        box(0x54211c,tx+s*.42,top+.028,tz,.027,.045,.52);
        drum(0xece0b8,tx+s*.292,top+.065,tz-.08,.055,.09,.055);
        drum(0x65814b,tx+s*.292,top+.111,tz-.08,.046,.004,.046);
        drum(0x385453,tx+s*.286,top+.017,tz+.435,.158,.035,.158);
        for(let j=-1;j<=1;j++) rock([0xd0a6a1,0xffe1b3,0x9ab26a][j+1],tx+s*.286+j*.08,top+.069,tz+.435,.046,.046,.046);
        box(straw,tx+s*.286,top+.06,tz+.342,.295,.009,.009);
    }
    drum(ink,tx+.08,top+.129,tz-.05,.085,.029,.085);
    drum(straw,tx+.08,top+.154,tz-.05,.025,.028,.025);
    drum(ink,tx+.16,top+.091,tz-.05,.027,.119,.027,0,0,-.84);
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
    buildTrailGardens(region);
    understory(region('CedarFerns'),-22,-49);
    understory(region('BambooFerns'),-24,-18);
    for (const shape of Object.values(palette)) shape.dispose();
    scene.userData.valleySolids=solids;
    scene.add(group);
    return group;
}
