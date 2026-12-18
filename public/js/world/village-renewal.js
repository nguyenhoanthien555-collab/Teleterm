import * as THREE from 'three';
import { COTTAGES } from './landmark-layout.js';
import { HUB_DECK, HUB_PERGOLA } from './hub-layout.js';

const walnut = 0x482c27, cypress = 0xa8683f, tile = 0x33424b, cream = 0xf0d6ab;

// Reuse the ground floor's instance batches and lighting. The upper storey
// stays inside the existing posts so the walkable perimeter remains unchanged.
export function buildMachiyaLoft({ box, roof }, paper, width, depth, floor, cloth) {
    const w = width - .24, d = depth - .32;
    const bays = Math.round(w / 1.88);
    const pitch = w / bays;
    const height = 2.14;
    box(walnut, width + .36, .18, depth + .2, 0, floor, 0);
    box(cream, w, height, d, 0, floor + height / 2, 0);
    for (const s of [-1, 1]) {
        const face = s * d / 2;
        // Lower skirt of overlapping tiles, exposed rafter ends and copper drip edge.
        const run = Math.ceil((width + .68) / .25);
        box(tile, width + .68, .081, 1.04, 0, floor + .24, face + s * .435, .32 * s);
        box(0x73867b, width + .79, .055, .095, 0, floor + .087, face + s * .93);
        for (let i = 0; i <= run; i++) {
            const x = (i / run - .5) * (width + .68);
            box(i % 3 ? 0x4b5a62 : 0x657079, .063, .062, 1.06, x, floor + .3, face + s * .435, .32 * s);
            if (!(i % 2)) box(cypress, .103, .095, .84, x, floor + .133, face + s * .39, .32 * s);
        }
        // Alternating reed shutters and paper screens behind the balcony.
        for (let i = 0; i < bays; i++) {
            const x = (i + .5) * pitch - w / 2;
            const shade = (s < 0 && i % 2 === 0) || (bays > 3 && i === bays - 1);
            box(shade ? cypress : paper, pitch - .12, 1.11, .06, x, floor + 1.34, face);
            for (let j = -3; j <= 3; j++) {
                box(walnut, .042, 1.17, .06, x + j * pitch / 8, floor + 1.34, face + s * .049);
            }
            for (const y of [.82, 1.52, 1.9]) box(walnut, pitch, .06, .08, x, floor + y, face + s * .06);
            if (i === 0 || i === bays - 1) {
                box(cloth, .38, .64, .04, x, floor + 1.59, face + s * .106);
                box(cream, .154, .154, .045, x, floor + 1.58, face + s * .111, 0, Math.PI / 4);
                box(cream, .38, .031, .045, x, floor + 1.33, face + s * .111);
            }
        }
        for (let i = 0; i <= bays; i++) {
            box(walnut, .133, height, .158, i * pitch - w / 2, floor + height / 2, face);
        }
        for (const y of [.62, 1.08]) box(walnut, w + .12, .078, .128, 0, floor + y, face + s * .32);
        for (let i = 0; i <= bays * 9; i++) {
            box(cypress, .048, .46, .064, i * pitch / 9 - w / 2, floor + .85, face + s * .32);
        }
        box(walnut, w + .12, .13, .43, 0, floor + .565, face + s * .17);
        // Side-facing gables read from the entrance stairs.
        const side = s * w / 2;
        box(walnut, .13, .45, d, side, floor + .31, 0);
        box(paper, .08, 1.12, d * .62, side, floor + 1.34, 0);
        for (let j = -4; j <= 4; j++) {
            box(walnut, .12, 1.25, .06, side, floor + 1.34, j * d * .078);
        }
        for (const y of [.75, 1.52, 1.91, 2.08]) box(walnut, .16, .083, d, side, floor + y, 0);
    }
    roof(w + .94, d + 1.26, floor + height);
}

// The same abutment height as the hillside shop foundations.
function eave(terrain, shop, edge) {
    const { minX, maxX, minZ, maxZ, x, z } = shop;
    const y = Math.max(terrain.getTerrainHeight(x, z),
        ...[minX, maxX].flatMap(u => [minZ, maxZ].map(v => terrain.getTerrainHeight(u, v))));
    return new THREE.Vector3(edge === 'east' ? maxX - .12 : minX + .12, y + 4.85, maxZ - .16);
}

export function buildVillageRenewal(scene, terrain, paper) {
    const hubPost = new THREE.Vector3(HUB_DECK.x + HUB_PERGOLA.left, HUB_DECK.surfaceY + 2.94,
        HUB_DECK.z + HUB_PERGOLA.back);
    const anchor = (x, z) => new THREE.Vector3(x + .14, terrain.getTerrainHeight(x, z) + 3.78, z);
    const links = [
        [eave(terrain, COTTAGES[0], 'east'), eave(terrain, COTTAGES[1], 'west'), 5],
        [anchor(5.6, -18.5), hubPost, 8],
        [anchor(5.8, -13), hubPost.clone().setZ(HUB_DECK.z + HUB_PERGOLA.front), 8]
    ];
    const group = new THREE.Group();
    group.name = 'HanamiLanternWalk';
    const fittings = [], shades = [];
    const up = new THREE.Vector3(0, 1, 0);
    const span = (a, b, radius, tint) => {
        const v = b.clone().sub(a);
        const transform = new THREE.Matrix4().compose(a.clone().lerp(b, .5),
            new THREE.Quaternion().setFromUnitVectors(up, v.clone().normalize()),
            new THREE.Vector3(radius, v.length() + .003, radius));
        fittings.push([transform, tint]);
    };
    for (const [a, b, count] of links) {
        let prev = a;
        for (let i = 1; i <= count + 1; i++) {
            const t = i / (count + 1);
            const p = a.clone().lerp(b, t);
            p.y -= 2.36 * t * (1 - t);
            span(prev, p, .014, walnut);
            prev = p;
            if (i > count) continue;
            const at = dy => new THREE.Vector3(p.x, p.y - dy, p.z);
            span(p, at(.13), .01, walnut);
            span(at(.115), at(.166), .099, tile);
            span(at(.536), at(.581), .099, tile);
            span(at(.581), at(.696), .017, 0xc52f33);
            shades.push([new THREE.Matrix4().setPosition(at(.35)), i % 3 === 0 ? 0xfff6dd : 0xe44938]);
        }
    }
    function batch(geometry, material, rows) {
        const mesh = new THREE.InstancedMesh(geometry, material, rows.length);
        rows.forEach(([matrix, color], i) => {
            mesh.setMatrixAt(i, matrix);
            mesh.setColorAt(i, new THREE.Color(color));
        });
        mesh.computeBoundingSphere();
        group.add(mesh);
    }
    batch(new THREE.CylinderGeometry(1, 1, 1, 6), new THREE.MeshStandardMaterial({ roughness: .86 }), fittings);
    const profile = [];
    for (let i = 0; i <= 16; i++) {
        const t = i / 16;
        profile.push(new THREE.Vector2(.091 + .073 * Math.sin(t * Math.PI) ** .52 - (i % 2) * .006, (t - .5) * .4));
    }
    // Preserve vermilion dye under backlighting. A shared intensity keeps the
    // two paper colours in sync with the village windows at dawn and dusk.
    const dyed = paper.clone();
    dyed.emissive.setHex(0xff3615);
    Object.defineProperty(dyed, 'emissiveIntensity', { get: () => paper.emissiveIntensity });
    const shadeGeometry = new THREE.LatheGeometry(profile, 10);
    batch(shadeGeometry, dyed, shades.filter(([, tint]) => tint === 0xe44938));
    batch(shadeGeometry, paper, shades.filter(([, tint]) => tint !== 0xe44938));
    scene.add(group);
}
