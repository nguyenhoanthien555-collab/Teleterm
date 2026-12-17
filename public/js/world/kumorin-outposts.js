import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const timber = 0x543a2b, iron = 0x263134, cord = 0xb89765, paper = 0xffc272;

// Bake one solid and one light batch per landmark so the other location
// can be culled independently, even when the player looks across the lake.
function workshop(scene, name) {
    const parts = [], lights = [];
    function add(g, color, x, y, z, roll=0) {
        if (roll) g.rotateZ(roll);
        g.translate(x,y,z);
        const tint = new THREE.Color(color);
        const colors = new THREE.BufferAttribute(new Float32Array(g.attributes.position.count*3),3);
        for (let i=0;i<colors.count;i++) colors.setXYZ(i,tint.r,tint.g,tint.b);
        g.setAttribute('color',colors);
        (color===paper ? lights : parts).push(g);
    }
    const beam = (color,w,h,d,...p) => add(new THREE.BoxGeometry(w,h,d),color,...p);
    const post = (color,top,base,h,...p) => add(new THREE.CylinderGeometry(top,base,h,10),color,...p);
    function lantern(x,y,z) {
        post(iron,.26,.17,.12,x,y+.06,z);
        beam(paper,.32,.49,.32,x,y+.35,z);
        for (const i of [-1,1]) for (const j of [-1,1])
            beam(iron,.04,.53,.04,x+.16*i,y+.35,z+.16*j);
        beam(iron,.42,.045,.42,x,y+.59,z);
        post(iron,.065,.34,.17,x,y+.69,z);
        post(cord,.035,.07,.09,x,y+.815,z);
    }
    function finish() {
        for (const list of [parts,lights]) {
            const material = list===lights ? new THREE.MeshBasicMaterial({vertexColors:true,toneMapped:false})
                : new THREE.MeshStandardMaterial({vertexColors:true,roughness:.66});
            const mesh = new THREE.Mesh(mergeGeometries(list),material);
            mesh.name = name;
            mesh.receiveShadow = mesh.castShadow = list===parts;
            scene.add(mesh);
        }
    }
    return {add,beam,post,lantern,finish};
}

function lakePier(scene,forest) {
    const m = workshop(scene,'Kumorin fishing pier');
    const planks = [0x805a42,0x785540,0x73513d,0x88644d,0x694a38];
    m.beam(0x302822,16,.09,3.96,-215,18.265,-30);
    for (let i=0;i<64;i++) {
        const x = -222.875+i*.25;
        m.beam(planks[(i*7+Math.floor(i/6))%5],.24,.11,4,x,18.365,-30);
        for (const edge of [-1,1]) m.post(iron,.019,.019,.009,x,18.42,-30+edge*1.53);
    }
    for (const edge of [-1,1]) {
        const z = -30+edge*1.85;
        m.beam(timber,16,.21,.22,-215,18.16,z);
        for (let i=0;i<6;i++) {
            const x = -222.65+i*3.06;
            m.post(timber,.128,.17,2.78,x,17.78,z);
            m.post(iron,.149,.149,.08,x,19.15,z);
            for (let j=0;j<3;j++) m.post(cord,.15,.15,.038,x,18.94+j*.043,z);
            if (i===0 || i===3 || i===5) m.lantern(x,19.19,z);
            forest.addSolid(x,z,.14,.14);
            if (i===5) continue;
            const points = [0,.5,1].map(t=>new THREE.Vector3(x+t*3.06,t===.5?18.74:18.98,z));
            m.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points),10,.024,5),cord,0,0,0);
        }
    }
    m.finish();
}

function chimeHill(scene,forest) {
    const m = workshop(scene,'Wind Hill • Fūrin');
    const base = forest.getWalkableHeight(356,-30);
    // Open-sided racks frame the view down both sides of the ridge.
    for (const side of [-1,1]) {
        const z = -30+side*3.6;
        const top = base+3.86;
        for (const end of [-1,1]) {
            const x = 356+end*4;
            const ground = forest.getWalkableHeight(x,z);
            const height = top-ground;
            m.beam(timber,.29,height+.45,.29,x,ground+height/2,z);
            m.post(0x62685f,.27,.39,.48,x,ground+.16,z);
            m.beam(iron,.37,.12,.37,x,top+.22,z);
            m.beam(timber,.14,1.35,.17,x-end*.45,top-.53,z,-end*.78);
            forest.addSolid(x,z,.31,.31);
            const lampX = x+end*1.16;
            const lampY = forest.getWalkableHeight(lampX,z);
            m.post(0x79786c,.18,.28,1.21,lampX,lampY+.55,z);
            m.lantern(lampX,lampY+1.15,z);
            forest.addSolid(lampX,z,.22,.22);
        }
        m.beam(timber,9.5,.28,.38,356,top,z);
        m.beam(iron,9.7,.09,.68,356,top+.16,z);
        m.beam(cord,9.6,.034,.63,356,top+.1,z);
        for (let i=-6;i<=6;i++) {
            const x = 356+i*.53;
            const y = top-.51+.108*Math.sin(i*4.6+side);
            m.post(cord,.008,.008,top-y,x,(top+y)/2,z);
            m.post(i%2 ? 0x64a49b : 0xb98a4d,.06,.143,.18,x,y,z);
            m.post(0xd4b36d,.146,.146,.02,x,y-.09,z);
            m.post(cord,.009,.009,.24,x,y-.19,z);
            m.beam([0xf7dec0,0xb64b32,0x739e9b][(i+6)%3],.086,.32,.014,x-.025,y-.46,z,-.16);
        }
    }
    m.finish();
}

export function buildOutposts(scene, forest) {
    lakePier(scene,forest);
    chimeHill(scene,forest);
}
