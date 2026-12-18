import * as THREE from 'three';
import { carpentry } from './village-carpentry.js';
import { SUMMIT, CEDAR_WOODS } from './landmark-layout.js';
import { SUMMIT_SHRINE, SUMMIT_LAMPS, CEDAR_LAMPS } from './northern-layout.js';

// The gravel follows the existing terrain, including the outer slope of the pass.
function apron(group, terrain, center, radius) {
    const geo = new THREE.RingGeometry(0, radius, 36, 9);
    const p = geo.attributes.position;
    const colors = [];
    const tint = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
        const x = p.getX(i), z = -p.getY(i);
        const distance = Math.hypot(x, z) / radius;
        const y = terrain.getTerrainHeight(center.x + x, center.z + z);
        p.setXYZ(i, x, y + .04 - .065 * distance ** 12, z);
        tint.setHex(distance > .88 ? 0x797c53 : 0xb59976);
        tint.multiplyScalar(.93 + .07 * Math.sin(x * 71 + z * 33)).toArray(colors, i * 3);
    }
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const pad = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }));
    pad.position.set(center.x, 0, center.z);
    pad.receiveShadow = true;
    group.add(pad);
}

function shrine({ box, lantern, roof }) {
    box(0x676961, 1.74,.48,1.29,0,.01,0);
    box(0x403a34, 1.82,.1,1.35,0,.29,0);
    box(0x893325, 1.46,1.31,1,0,.98,0);
    box(0x32252a, 1.2,1.08,.08,0,1.02,.53);
    for (const side of [-1, 1]) {
        box(0xb84023,.14,1.45,.14,side*.68,1.01,.56);
        box(0xe5bc71,.15,.08,.15,side*.68,.43,.56);
        box(0x753322,.56,.96,.05,side*.29,1.01,.59);
        for (let i=0; i<5; i++) box(0xb96739,.042,.54,.035,side*(.08+i*.103),1.18,.63);
        box(0xf3bb68,.058,.095,.045,side*.078,.82,.64);
        lantern(side*.895,1.27,.68);
        // Pale folded paper streamers below the lintel.
        for (let i=0; i<3; i++) {
            box(0xfff4dc,.064,.088,.019,side*.44,1.49-i*.068,.745,0,i===1 ? -.54 : .54);
        }
    }
    box(0xc04b28,2.02,.13,.21,0,1.61,.58);
    box(0xe8bd79,1.42,.04,.051,0,1.53,.714);
    box(0x243537,.26,.34,.07,0,1.58,.75);
    box(0xf3c564,.118,.118,.072,0,1.58,.76,0,Math.PI/4);
    roof(2.26,1.85,1.76);
}

export function buildNorthernTrail(scene, terrain) {
    const paper = new THREE.MeshStandardMaterial({ color: 0xffe7ac, emissive: 0xffad54, emissiveIntensity: .76 });
    for (const [center, lamps, radius] of [[SUMMIT, SUMMIT_LAMPS, 2.19], [CEDAR_WOODS, CEDAR_LAMPS, 1.58]]) {
        const group = new THREE.Group();
        group.name = center === SUMMIT ? 'SummitWaysideShrine' : 'CedarLampWalk';
        apron(group, terrain, center, radius);
        const origin = center === SUMMIT ? SUMMIT_SHRINE : center;
        const frame = new THREE.Group();
        frame.position.set(origin.x, terrain.getTerrainHeight(origin.x, origin.z), origin.z);
        group.add(frame);
        const kit = carpentry(frame, paper);
        if (center === SUMMIT) shrine(kit);
        const { box } = kit;
        for (const lamp of lamps) {
            const x = lamp.x - origin.x, z = lamp.z - origin.z;
            const y = terrain.getTerrainHeight(lamp.x, lamp.z) - frame.position.y;
            box(0x636862,.57,.39,.57,x,y-.045,z);
            box(0x89897c,.29,.56,.29,x,y+.4,z);
            box(0x515a59,.54,.095,.54,x,y+.7,z);
            box(paper,.334,.337,.334,x,y+.9,z);
            for (const dx of [-.168,.168]) for (const dz of [-.168,.168]) {
                box(0x454847,.055,.34,.055,x+dx,y+.9,z+dz);
            }
            box(0x484e49,.645,.1,.645,x,y+1.108,z);
            box(0x717957,.49,.094,.49,x,y+1.198,z);
            box(0x5a624d,.23,.125,.23,x,y+1.303,z);
        }
        kit.finish();
        scene.add(group);
    }
}
