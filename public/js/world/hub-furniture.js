import * as THREE from 'three';
import { carpentry } from './village-carpentry.js';
import { createCraftBuilder, agedCedar, ceramicTile } from './kumorin-craft.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
    HUB_DECK, HUB_DESKS, HUB_DESK, HUB_BAR, HUB_STOOLS, HUB_LOUNGE,
    HUB_RAILS, HUB_PERGOLA, HUB_PLANTERS, HUB_ENTRANCE_POSTS, HUB_ENTRANCE_SIGN, hubStepHeight
} from './hub-layout.js';

function makeWoodGrain() {
    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');
    const tone = ctx.createLinearGradient(0, 0, 0, 128);
    tone.addColorStop(0, '#bd9368');
    tone.addColorStop(0.35, '#d0a675');
    tone.addColorStop(0.7, '#c69b73');
    tone.addColorStop(1, '#bd926a');
    ctx.fillStyle = tone;
    ctx.fillRect(0, 0, 256, 128);
    for (let i = 0; i < 100; i++) {
        const y = (i * 37.13) % 128;
        ctx.strokeStyle = i % 3 ? 'rgba(87, 49, 28, 0.09)' : 'rgba(255, 232, 188, 0.18)';
        ctx.lineWidth = i % 6 === 0 ? 1.6 : 0.7;
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.bezierCurveTo(65, y + Math.sin(i) * 5, 145, y + Math.cos(i * 2) * 7, 256, y);
        ctx.stroke();
    }
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
}

export function createFurnitureMaterials() {
    const wood = makeWoodGrain();
    return {
        oak: new THREE.MeshStandardMaterial({ color: 0xf2dcc1, map: wood, roughness: 0.76 }),
        walnut: new THREE.MeshStandardMaterial({ color: 0x876347, map: wood, roughness: 0.77 }),
        frame: new THREE.MeshStandardMaterial({ color: 0x343f42, roughness: 0.57, metalness: 0.28 }),
        brass: new THREE.MeshStandardMaterial({ color: 0xc9a36c, roughness: 0.48, metalness: 0.38 }),
        jade: new THREE.MeshStandardMaterial({ color: 0x426d63, roughness: 0.69 }),
        oxide: new THREE.MeshStandardMaterial({ color: 0xa64e39, roughness: 0.88 }),
        linen: new THREE.MeshStandardMaterial({ color: 0xe1d1ae, roughness: 0.95 }),
        indigo: new THREE.MeshStandardMaterial({ color: 0x31536b, roughness: 0.94, side: THREE.DoubleSide }),
        canvas: new THREE.MeshStandardMaterial({ color: 0xd6bd91, roughness: 0.95, side: THREE.DoubleSide }),
        ceramic: new THREE.MeshStandardMaterial({ color: 0xe4dcca, roughness: 0.44 }),
        leaf: new THREE.MeshStandardMaterial({ color: 0x4f773f, roughness: 0.81 }),
        leafTip: new THREE.MeshStandardMaterial({ color: 0x8b9f55, roughness: 0.81 }),
        soil: new THREE.MeshStandardMaterial({ color: 0x504637, roughness: 1 }),
        paper: new THREE.MeshStandardMaterial({ color: 0xffdd9d, emissive: 0xffae59, emissiveIntensity: 0.22, roughness: 0.92 })
    };
}

function part(group, geometry, material, x, y, z, castShadow = false) {
    const mesh = new THREE.Mesh(geometry, material);
    mesh.position.set(x, y, z);
    mesh.castShadow = castShadow;
    mesh.receiveShadow = !material.isMeshBasicMaterial && !material.transparent;
    group.add(mesh);
    return mesh;
}

function box(group, material, size, position, radius = 0, castShadow = false) {
    const geometry = radius ? new RoundedBoxGeometry(...size, 1, radius) : new THREE.BoxGeometry(...size);
    return part(group, geometry, material, ...position, castShadow);
}

// Batch within a compact group so the renderer can still cull it as one unit.
// These builders own their source geometries, so consumed buffers can be released here.
export function batchFurniture(group) {
    group.updateMatrixWorld(true);
    const inverse = new THREE.Matrix4().copy(group.matrixWorld).invert();
    const transform = new THREE.Matrix4();
    const batches = new Map();
    group.traverse(mesh => {
        if (!mesh.isMesh || mesh.isInstancedMesh || mesh.name || mesh.material.transparent) return;
        const key = `${mesh.material.id}:${mesh.castShadow}:${mesh.receiveShadow}:${!!mesh.geometry.index}`;
        if (!batches.has(key)) batches.set(key, []);
        batches.get(key).push(mesh);
    });
    for (const meshes of batches.values()) {
        if (meshes.length < 2) continue;
        const geometries = meshes.map(mesh => mesh.geometry.clone().applyMatrix4(transform.multiplyMatrices(inverse, mesh.matrixWorld)));
        const geometry = mergeGeometries(geometries);
        for (const source of geometries) source.dispose();
        if (!geometry) continue;
        const first = meshes[0];
        const batch = part(group, geometry, first.material, 0, 0, 0, first.castShadow);
        batch.receiveShadow = first.receiveShadow;
        for (const mesh of meshes) {
            mesh.removeFromParent();
            mesh.geometry.dispose();
        }
    }
}

function addSign(group, title, subtitle, width, height, x, y, z, angle = 0) {
    const canvas = document.createElement('canvas');
    canvas.width = 768;
    canvas.height = Math.round(canvas.width * height / width);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#263e43';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#b69864';
    ctx.lineWidth = 4;
    ctx.strokeRect(12, 12, canvas.width - 24, canvas.height - 24);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff0cc';
    ctx.font = '64px Georgia, serif';
    ctx.fillText(title, 384, canvas.height * 0.43, 700);
    ctx.fillStyle = '#d2b786';
    ctx.font = '24px system-ui, sans-serif';
    ctx.fillText(subtitle, 384, canvas.height * 0.75, 696);
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    const material = new THREE.MeshBasicMaterial({ map: texture });
    const sign = part(group, new THREE.PlaneGeometry(width, height), material, x, y, z);
    sign.rotation.y = angle;
}

function buildDeck(group, terrain, m) {
    const { x, z, width, depth, surfaceY, stairs } = HUB_DECK;
    box(group, m.walnut, [width, 0.23, depth], [0, -0.161, 0]);

    const rows = 40;
    const boards = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 0.048, depth / rows - 0.011), m.oak, rows * 2);
    boards.receiveShadow = true;
    const matrix = new THREE.Matrix4();
    const tint = new THREE.Color();
    for (let i = 0; i < rows; i++) {
        const joint = [-1.35, 0.82, 1.55, -0.46, 0.28][i % 5];
        const left = joint + width / 2;
        const right = width - left;
        const rowZ = -depth / 2 + (i + 0.5) * depth / rows;
        for (const [offset, length, center] of [[0, left, -width / 2 + left / 2], [1, right, width / 2 - right / 2]]) {
            matrix.makeScale(length - 0.008, 1, 1).setPosition(center, -0.024, rowZ);
            boards.setMatrixAt(i * 2 + offset, matrix);
            tint.setScalar(0.77 + 0.21 * (0.5 + 0.5 * Math.sin(i * 4.28 + offset * 3.2)));
            boards.setColorAt(i * 2 + offset, tint);
        }
    }
    group.add(boards);

    for (const px of [-5.85, -2.9, 0, 2.9, 5.85]) {
        for (const pz of (Math.abs(px) > 5 ? [-4.55, -2.65, .65, 2.65, 4.55] : [-4.55, 4.55])) {
            const footY = terrain.getTerrainHeight(x + px, z + pz) - surfaceY - 0.08;
            const length = Math.max(0.26, -footY);
            box(group, m.walnut, [0.27, length, 0.27], [px, -length / 2, pz]);
            box(group, m.frame, [.39, .22, .39], [px, footY + .11, pz]);
        }
    }

    for (const rail of HUB_RAILS) {
        const segments = Math.ceil(Math.max(rail.width, rail.depth) / 3.5);
        for (let i = 0; i <= segments; i++) {
            const offset = i / segments - 0.5;
            const px = rail.x + (rail.width > rail.depth ? offset * (rail.width - 0.14) : 0);
            const pz = rail.z + (rail.depth > rail.width ? offset * (rail.depth - 0.14) : 0);
            box(group, m.walnut, [0.13, 0.91, 0.13], [px, 0.42, pz]);
        }
        box(group, m.oak, [rail.width, 0.085, rail.depth], [rail.x, 0.87, rail.z], 0.018);
        box(group, m.walnut, [rail.width, 0.06, rail.depth], [rail.x, 0.34, rail.z]);
    }

    const stepRun = (stairs.maxX - stairs.minX) / stairs.steps;
    const stairZ = (stairs.minZ + stairs.maxZ) / 2 - z;
    const stairWidth = stairs.maxZ - stairs.minZ;
    const treadStart = stairs.maxX - x;
    const stairDrop = stairs.rise * (stairs.steps - 1);
    for (let i = 0; i < stairs.steps; i++) {
        const tx = treadStart - (i + 0.5) * stepRun;
        const ty = hubStepHeight(i) - surfaceY;
        box(group, m.oak, [stepRun + 0.015, 0.063, stairWidth], [tx, ty - 0.0315, stairZ], 0.01);
        box(group, m.walnut, [stepRun, 0.17, stairWidth - 0.055], [tx, ty - 0.146, stairZ]);
    }

    const railRun = stairs.maxX - stairs.minX;
    for (const railZ of [stairZ - stairWidth / 2, stairZ + stairWidth / 2]) {
        for (const t of [0, 0.5, 1]) {
            box(group, m.walnut, [0.12, 0.97, 0.12], [treadStart - t * railRun, 0.39 - stairDrop * t, railZ]);
        }
        for (const [y, thickness, material] of [[0.87, 0.09, m.oak], [-0.10, 0.18, m.walnut]]) {
            const rail = box(group, material, [Math.hypot(railRun, stairDrop), thickness, 0.14],
                [treadStart - railRun / 2, y - stairDrop / 2, railZ], 0.012);
            rail.rotation.z = Math.atan2(stairDrop, railRun);
        }
        paperLantern(group, m, treadStart + 0.06, 0.99, railZ, 0.70);
    }

    const entrance = HUB_ENTRANCE_POSTS[0].x - x;
    for (const post of HUB_ENTRANCE_POSTS) {
        const railZ = post.z - z, height = post.top - surfaceY;
        box(group, m.walnut, [post.width, height, post.width], [entrance, height / 2, railZ], 0.012, true);
        box(group, m.frame, [0.22, 0.12, 0.22], [entrance, 0.06, railZ], 0.015);
    }
    const sign = HUB_ENTRANCE_SIGN;
    box(group, m.walnut, [0.23, 0.18, stairWidth + 0.44], [entrance, HUB_ENTRANCE_POSTS[0].top - surfaceY, stairZ], 0.022, true);
    box(group, m.indigo, [sign.depth, sign.height, sign.width], [entrance, sign.y - surfaceY, stairZ], 0.024);
    addSign(group, 'Sakura Hub', 'V I L L A G E   &   C A F É', sign.width - .04, sign.height - .03,
        entrance - sign.depth / 2 - .0035, sign.y - surfaceY, stairZ, -Math.PI / 2);
    batchFurniture(group);
}

function paperLantern(group, m, x, y, z, scale = 1) {
    const globe = new THREE.SphereGeometry(0.185, 12, 8);
    globe.scale(scale, 1.15 * scale, scale);
    part(group, globe, m.paper, x, y, z);
    for (const dy of [-0.194, 0.194]) {
        part(group, new THREE.CylinderGeometry(0.085 * scale, 0.085 * scale, 0.045 * scale, 12),
            m.frame, x, y + dy * scale, z);
    }
}

function buildHubMachiyaMezzanine(roofGroup, width, depth) {
    // All geometry sits strictly at y >= 0 inside `roofGroup` (y_local >= 3.25, y_world >= 4.44)
    // so ground shoji sightlines and y_world = 4.0 label occlusion checks remain 100% unblocked.
    const innerW = width - 0.32;
    const innerD = depth - 0.36;
    const wallTop = 2.20; // y_local = 5.45
    const bays = 4;
    const bayW = innerW / bays;
    const halfW = innerW * 0.5;
    const halfD = innerD * 0.5;

    const timber = createCraftBuilder(roofGroup, agedCedar(), {
        roughness: 0.72,
        metalness: 0.05,
        uvScale: 1.8,
        name: 'HubMachiyaLoft',
        cameraSolid: true
    });

    const darkCore = 0x261b17;
    const darkCedar = 0x432b22;
    const midCedar = 0x5c3a29;
    const warmCedar = 0x7b4c32;
    const plaster = 0xe8d5b3;
    const brass = 0xd2a458;
    const glowWarm = 0xffc66e;
    const glowSoft = 0xf4ae56;

    // 1. Sill beam & recessed dark interior timber core (y = 0.00..2.20)
    timber.box(darkCedar, width + 0.36, 0.16, depth + 0.24, 0, 0.08, 0);
    timber.box(darkCore, innerW - 0.04, wallTop - 0.16, innerD - 0.06, 0, 0.16 + (wallTop - 0.16) * 0.5, 0);
    // Upper Kyoto plaster frieze band under the bracketed eaves
    timber.box(plaster, innerW + 0.02, 0.25, innerD + 0.02, 0, 2.02, 0);

    // 2. Front (+Z) & Back (-Z) 4-bay Machiya facade: kumikoWindow + mushiko-mado + engawa balcony
    for (const side of [-1, 1]) {
        const faceZ = side * halfD;
        const winRy = side > 0 ? 0 : Math.PI;

        // Horizontal structural nageshi beams
        timber.box(darkCedar, innerW + 0.14, 0.11, 0.16, 0, 0.21, faceZ);
        timber.box(darkCedar, innerW + 0.18, 0.10, 0.18, 0, 1.86, faceZ);
        timber.box(midCedar, innerW + 0.26, 0.11, 0.22, 0, 2.14, faceZ);

        // 5 vertical timber posts with brass collar caps
        for (let i = 0; i <= bays; i++) {
            const px = -halfW + i * bayW;
            timber.box(darkCedar, 0.15, wallTop - 0.06, 0.17, px, 0.06 + (wallTop - 0.06) * 0.5, faceZ);
            timber.box(brass, 0.185, 0.065, 0.205, px, 1.94, faceZ);
            timber.box(brass, 0.18, 0.055, 0.20, px, 0.24, faceZ);
        }

        // 4 bays: center 2 bays use protruding glowing kumikoWindow, outer 2 use mushiko-mado lattice
        for (let b = 0; b < bays; b++) {
            const bx = -halfW + (b + 0.5) * bayW;
            const isKumiko = b === 1 || b === 2;
            if (isKumiko) {
                timber.kumikoWindow(bx, 1.24, faceZ + side * 0.04, bayW - 0.28, 1.14, {
                    frameColor: darkCedar,
                    glowColor: glowWarm,
                    cols: 5,
                    rows: 3,
                    ry: winRy,
                    depth: 0.14,
                    addHalo: false
                });
                // Protruding window sill & brass kugikakushi ornament
                timber.box(midCedar, bayW - 0.16, 0.075, 0.18, bx, 0.64, faceZ + side * 0.07);
                timber.box(brass, 0.09, 0.09, 0.05, bx, 1.86, faceZ + side * 0.10);
            } else {
                // Traditional mushiko-mado vertical timber lattice with warm interior shoji glow behind
                timber.box(glowSoft, bayW - 0.36, 1.06, 0.04, bx, 1.24, faceZ - side * 0.02, 0, 0, 0, true);
                timber.box(darkCedar, bayW - 0.18, 0.09, 0.15, bx, 1.79, faceZ + side * 0.05);
                timber.box(darkCedar, bayW - 0.18, 0.09, 0.16, bx, 0.67, faceZ + side * 0.06);
                const slats = 11;
                const spanW = bayW - 0.32;
                for (let s = 0; s < slats; s++) {
                    const sx = bx - spanW * 0.5 + (s / (slats - 1)) * spanW;
                    timber.box(midCedar, 0.036, 1.12, 0.075, sx, 1.23, faceZ + side * 0.075);
                }
                timber.box(warmCedar, spanW + 0.08, 0.04, 0.085, bx, 1.23, faceZ + side * 0.085);
            }
        }

        // Cantilevered engawa balcony (overhang 0.36m, y = 0.10..0.80 -> y_local = 3.35..4.05)
        const deckZ = faceZ + side * 0.22;
        const railZ = faceZ + side * 0.36;
        timber.box(warmCedar, innerW + 0.22, 0.085, 0.44, 0, 0.145, deckZ);
        for (let i = 0; i <= 8; i++) {
            const cx = -halfW + (i / 8) * innerW;
            timber.box(darkCedar, 0.085, 0.09, 0.38, cx, 0.065, faceZ + side * 0.18);
        }
        // Horizontal engawa rails (bottom curb, mid bar, top handrail at y = 0.76)
        timber.box(darkCedar, innerW + 0.24, 0.055, 0.075, 0, 0.22, railZ);
        timber.box(midCedar, innerW + 0.24, 0.055, 0.07, 0, 0.48, railZ);
        timber.box(warmCedar, innerW + 0.30, 0.075, 0.11, 0, 0.76, railZ);
        // Engawa posts with brass collar caps (top at y = 0.80 -> y_local = 4.05)
        for (let i = 0; i <= bays; i++) {
            const px = -halfW + i * bayW;
            timber.box(darkCedar, 0.095, 0.66, 0.095, px, 0.45, railZ);
            timber.column(brass, 0.052, 0.064, 0.08, px, 0.80, railZ, 8);
        }
        // Fine vertical wooden balusters along engawa
        const balCount = 28;
        for (let i = 1; i < balCount; i++) {
            const bx = -halfW + (i / balCount) * innerW;
            timber.box(midCedar, 0.032, 0.51, 0.038, bx, 0.48, railZ);
        }

        // Deep bracketed eaves & exposed rafter tails (y = 2.02..2.22)
        timber.box(darkCedar, width + 0.64, 0.10, 0.24, 0, 2.08, faceZ + side * 0.24);
        timber.box(midCedar, width + 0.96, 0.10, 0.30, 0, 2.18, faceZ + side * 0.42);
        const rafterCount = 20;
        for (let r = 0; r <= rafterCount; r++) {
            const rx = -(width + 0.76) * 0.5 + (r / rafterCount) * (width + 0.76);
            timber.box(warmCedar, 0.065, 0.075, 0.62, rx, 2.13, faceZ + side * 0.34);
        }
    }

    // 3. East & West gable sides: glowing kumikoWindow + mushiko-mado flanks + balcony return rails
    for (const side of [-1, 1]) {
        const sideX = side * halfW;
        timber.kumikoWindow(sideX + side * 0.04, 1.24, 0, innerD * 0.58, 1.08, {
            frameColor: darkCedar,
            glowColor: glowWarm,
            cols: 4,
            rows: 3,
            ry: side > 0 ? Math.PI * 0.5 : -Math.PI * 0.5,
            depth: 0.13,
            addHalo: false
        });
        // Horizontal gable tie beams & eave brackets
        timber.box(darkCedar, 0.16, 0.11, innerD + 0.16, sideX, 0.21, 0);
        timber.box(darkCedar, 0.18, 0.10, innerD + 0.18, sideX, 1.86, 0);
        timber.box(midCedar, 0.24, 0.11, innerD + 0.32, sideX, 2.14, 0);
        // Side return engawa rails
        for (const zSign of [-1, 1]) {
            const rz = zSign * (halfD + 0.19);
            timber.box(warmCedar, 0.09, 0.075, 0.36, sideX, 0.76, rz);
            timber.box(midCedar, 0.06, 0.055, 0.34, sideX, 0.48, rz);
        }
    }

    // 4. Soft warm hanging paper lanterns under the deep upper eaves (center y_local ≈ 4.95)
    for (const lx of [-2.85, 0.0, 2.85]) {
        timber.lantern(lx, 2.01, halfD + 0.46, {
            style: 'hanging',
            scale: 0.60,
            glowColor: 0xffcb78,
            addHalo: false
        });
    }
    for (const lx of [-2.12, 2.12]) {
        timber.lantern(lx, 2.01, -(halfD + 0.46), {
            style: 'hanging',
            scale: 0.58,
            glowColor: 0xffc470,
            addHalo: false
        });
    }

    timber.finish();

    // 5. Two-tier curved u^4 ceramicTile() irimoya tiled roof (y_local = 5.45..7.15 -> y = 2.20..3.90)
    const roofBuilder = createCraftBuilder(roofGroup, ceramicTile(), {
        roughness: 0.62,
        metalness: 0.08,
        uvScale: 1.4,
        name: 'HubMachiyaRoof',
        cameraSolid: true
    });
    roofBuilder.curvedRoof(0x31424c, width + 1.65, 1.70, depth + 2.05, 0, wallTop, 0, {
        flare: 0.58,
        tiers: 2,
        ridgeColor: 0x222c33,
        trimColor: brass
    });
    // Ornamental copper-brass ridge crest finials & gable pendants
    for (const side of [-1, 1]) {
        roofBuilder.column(brass, 0.045, 0.11, 0.34, side * 3.12, wallTop + 1.76, 0, 8);
        roofBuilder.box(0x28353d, 0.22, 0.26, 0.36, side * 3.12, wallTop + 1.56, 0);
    }
    roofBuilder.finish();
}

function buildPergola(group, m) {
    const { left, right, back, front, postWidth, height: top, roofY, shojiZ, bayWidth } = HUB_PERGOLA;
    for (const x of [left, right]) {
        for (const z of [back, front]) {
            box(group, m.walnut, [postWidth, top, postWidth], [x, top / 2, z], 0.014, true);
            box(group, m.frame, [0.21, 0.12, 0.21], [x, 0.06, z], 0.01);
        }
    }
    for (const z of [back, front]) {
        box(group, m.oak, [9.16, 0.16, 0.21], [-1.15, top, z], 0.016, true);
    }
    for (let i = 0; i <= 14; i++) {
        box(group, m.walnut, [0.115, 0.10, 3.44], [left + (right - left) * i / 14, top + 0.13, -3.17]);
    }

    const roof = new THREE.Group();
    roof.position.set((left + right)/2, roofY, (back + front)/2);
    group.add(roof);
    const shop = carpentry(roof, m.paper);
    buildHubMachiyaMezzanine(roof, right - left, front - back);
    // Shoji backing behind the displays, open at eye level along the terrace aisle.
    for (let bay = 0; bay < 4; bay++) {
        const x = (bay - 1.5)*bayWidth;
        shop.box(0x76462e, 2.15, 1.05, .09, x, -2.6, shojiZ);
        shop.box(m.paper, 2.08, 1.53, .04, x, -1.32, shojiZ);
        for (let i = -3; i <= 3; i++) shop.box(0x563622, .04, 1.68, .09, x+i*.348, -1.32, -1.53);
        for (let j = -2; j <= 2; j++) shop.box(0x563622, 2.16, .042, .095, x, -1.32+j*.385, -1.53);
    }
    for (let i=-2; i<=2; i++) {
        const u = i * .51;
        const z = 1.38;
        shop.box(0x31566a,.48,.55,.04,u,-.47,z);
        shop.box(0xe4bf7c,.46,.032,.05,u,-.69,z);
    }
    for (const side of [-1,1]) {
        shop.box(0x7b4933,.14,.94,.14,side*4.08,-.6,1.5,0,side*-.72);
    }
    // The shoji paper fills the open spaces between the timber lattice.
    shop.finish({ solidPaper: true });
    for (const lanternX of [-4.60, 0.50, 2.42]) paperLantern(group, m, lanternX, 2.56, front, 0.84);
    box(group, m.walnut, [2.05, 0.48, 0.08], [-1.22, 2.65, front + 0.015], 0.018);
    addSign(group, 'Sakura Terrace', 'C O - W O R K I N G', 1.99, 0.42, -1.22, 2.65, front + 0.059);
    batchFurniture(group);
}

function buildDesk(group, m, streamMaterial, fabric) {
    box(group, m.oak, [HUB_DESK.width, 0.075, HUB_DESK.depth], [0, HUB_DESK.topY - 0.0375, 0], 0.032, true);
    for (const x of [-0.67, 0.67]) {
        for (const z of [-0.30, 0.30]) box(group, m.frame, [0.05, 0.68, 0.05], [x, 0.34, z], 0.008);
        box(group, m.frame, [0.05, 0.07, 0.65], [x, 0.66, 0]);
    }
    box(group, m.walnut, [1.38, 0.13, 0.055], [0, 0.62, -0.31]);
    box(group, fabric, [0.75, 0.012, 0.49], [0, 0.754, 0.03], 0.006);

    box(group, m.frame, [0.42, 0.026, 0.31], [0, 0.775, 0.02], 0.01);
    box(group, m.brass, [0.38, 0.005, 0.074], [0, 0.789, 0.116], 0.003);
    const laptopLid = new THREE.Group();
    laptopLid.position.set(0, 0.909, -0.136);
    laptopLid.rotation.x = -0.20;
    group.add(laptopLid);
    box(laptopLid, m.frame, [0.42, 0.26, 0.019], [0, 0, 0], 0.009);
    part(laptopLid, new THREE.PlaneGeometry(0.389, 0.224), streamMaterial, 0, 0, 0.011);

    const chair = new THREE.Group();
    chair.position.z = HUB_DESK.chairZ;
    group.add(chair);
    box(chair, m.walnut, [0.49, 0.05, 0.46], [0, 0.40, 0], 0.018);
    box(chair, fabric, [0.46, 0.062, 0.435], [0, HUB_DESK.seatY - 0.031, 0], 0.029);
    for (const x of [-0.19, 0.19]) {
        for (const z of [-0.16, 0.16]) {
            const leg = box(chair, m.frame, [0.034, 0.395, 0.034], [x, 0.20, z], 0.007);
            leg.rotation.x = z > 0 ? 0.115 : -0.115;
        }
        box(chair, m.frame, [0.038, 0.36, 0.04], [x, 0.60, 0.202], 0.008).rotation.x = 0.125;
    }
    box(chair, m.oak, [0.50, 0.243, 0.067], [0, 0.743, 0.23], 0.029).rotation.x = 0.125;
    box(chair, fabric, [0.428, 0.177, 0.046], [0, 0.741, 0.194], 0.02).rotation.x = 0.125;
    batchFurniture(group);
}

function cup(group, m, x, y, z, scale = 1) {
    part(group, new THREE.CylinderGeometry(0.065 * scale, 0.045 * scale, 0.085 * scale, 12),
        m.ceramic, x, y + 0.043 * scale, z);
    part(group, new THREE.CircleGeometry(0.052 * scale, 12), m.walnut, x, y + 0.086 * scale, z).rotation.x = -Math.PI / 2;
}

function buildCafe(group, m) {
    const { width, length } = HUB_BAR;
    box(group, m.jade, [0.82, 0.84, length - 0.13], [0, 0.44, 0], 0.038, true);
    box(group, m.oak, [width, 0.095, length], [0, 0.91, 0], 0.040, true);
    box(group, m.frame, [0.78, 0.10, length - 0.22], [0, 0.05, 0], 0.018);
    for (let i = 0; i < 32; i++) {
        box(group, m.walnut, [0.036, 0.73, 0.065], [-0.42, 0.46, (i - 15.5) * 0.128]);
    }
    part(group, new THREE.CylinderGeometry(0.023, 0.023, length - 0.30, 10), m.brass, -0.48, 0.153, 0).rotation.x = Math.PI / 2;

    // Espresso machine with a contrasting profile, group heads, and ceramic cups.
    box(group, m.frame, [0.58, 0.39, 0.73], [0.05, 1.15, -0.8], 0.063, true);
    box(group, m.oxide, [0.42, 0.30, 0.08], [0.05, 1.17, -1.17], 0.022);
    box(group, m.brass, [0.12, 0.07, 0.64], [-0.245, 1.23, -0.80], 0.015);
    box(group, m.frame, [0.22, 0.038, 0.58], [-0.23, 0.972, -0.80], 0.014);
    cup(group, m, -0.30, 1.0, -0.96, 0.75);
    cup(group, m, -0.30, 1.0, -0.68, 0.75);
    part(group, new THREE.CylinderGeometry(0.12, 0.10, 0.24, 12), m.frame, 0.04, 1.07, -1.58);
    part(group, new THREE.CylinderGeometry(0.12, 0.085, 0.14, 12), m.walnut, 0.04, 1.25, -1.58);

    box(group, m.walnut, [0.51, 0.045, 0.84], [0.02, 0.98, 1.02], 0.02);
    for (let i = 0; i < 4; i++) {
        const pastry = new THREE.SphereGeometry(0.105, 12, 8);
        pastry.scale(1.08, 0.48, 0.78);
        part(group, pastry, m.oak, 0.02, 1.035, 0.75 + i * 0.18);
    }
    const caseMat = new THREE.MeshStandardMaterial({ color: 0xc4e4df, roughness: 0.29, transparent: true, opacity: 0.17, depthWrite: false });
    box(group, caseMat, [0.52, 0.245, 0.86], [0.02, 1.12, 1.02]);
    for (const x of [-0.25, 0.29]) {
        for (const z of [0.59, 1.45]) box(group, m.brass, [0.017, 0.255, 0.017], [x, 1.12, z]);
    }

    const shelfX = 1.88;
    const backing = box(group, m.jade, [.055, 1.66, 4.03], [shelfX + .205, .90, 0]);
    backing.name = 'CafeShelfBack';
    backing.userData.cameraSolid = true;
    for (const z of [-1.93, 0, 1.93]) box(group, m.frame, [0.075, 1.78, 0.08], [shelfX, 0.89, z]);
    for (const y of [0.21, 0.69, 1.16, 1.74]) box(group, m.oak, [0.43, 0.075, 4.03], [shelfX, y, 0], 0.023);
    for (let i = 0; i < 8; i++) cup(group, m, shelfX, i < 4 ? 0.729 : 1.199, -1.67 + (i % 4) * 0.23, 1.14);
    for (const z of [0.64, 0.94, 1.24, 1.54]) {
        part(group, new THREE.CylinderGeometry(0.085, 0.076, 0.30, 10), m.jade, shelfX, 0.88, z);
        part(group, new THREE.CylinderGeometry(0.093, 0.093, 0.036, 10), m.brass, shelfX, 1.031, z);
    }
    box(group, m.walnut, [0.075, 0.52, 1.54], [shelfX, 1.46, 0.89], 0.017);
    addSign(group, 'Slow Bar', 'COFFEE   /   MATCHA', 1.48, 0.45, shelfX - 0.042, 1.46, 0.89, -Math.PI / 2);
    paperLantern(group, m, shelfX, 1.95, -1.44, 0.78);
    batchFurniture(group);
}

function buildStool(group, m, fabric) {
    for (let i = 0; i < 4; i++) {
        const leg = box(group, m.frame, [0.032, 0.577, 0.035], [0.158 * (i % 2 ? 1 : -1), 0.285, i < 2 ? -0.158 : 0.158], 0.007);
        leg.rotation.z = i % 2 ? 0.095 : -0.095;
        leg.rotation.x = i < 2 ? -0.095 : 0.095;
    }
    part(group, new THREE.TorusGeometry(0.178, 0.012, 6, 20), m.brass, 0, 0.218, 0).rotation.x = Math.PI / 2;
    part(group, new THREE.CylinderGeometry(0.237, 0.231, 0.045, 20), m.oak, 0, 0.545, 0);
    part(group, new THREE.CylinderGeometry(0.220, 0.233, 0.057, 20), fabric, 0, HUB_BAR.seatY - 0.0285, 0);
    batchFurniture(group);
}

function buildPlanter(group, m, x, z) {
    box(group, m.walnut, [0.77, 0.33, 0.55], [x, 0.165, z], 0.037);
    box(group, m.soil, [0.69, 0.028, 0.46], [x, 0.32, z], 0.012);
    // Woody branching stems emerging from soil
    for (const [sx, sz, tiltZ, tiltX, h] of [[-0.14, -0.04, 0.14, 0.08, 0.36], [0.15, 0.05, -0.12, -0.09, 0.42]]) {
        const stem = part(group, new THREE.CylinderGeometry(0.016, 0.026, h, 6), m.walnut, x + sx, 0.33 + h * 0.5, z + sz);
        stem.rotation.set(tiltX, 0, tiltZ);
    }
    // Layered botanical leaf sprays across 3 tiers (avoids primitive sphere look)
    const tiers = [
        { count: 7, rx: 0.24, rz: 0.16, y: 0.40, pitch: 0.52, sx: 1.55, sy: 0.28, sz: 0.72, radius: 0.105 },
        { count: 6, rx: 0.18, rz: 0.12, y: 0.52, pitch: 0.34, sx: 1.40, sy: 0.28, sz: 0.68, radius: 0.095 },
        { count: 5, rx: 0.09, rz: 0.06, y: 0.65, pitch: 0.18, sx: 1.25, sy: 0.30, sz: 0.62, radius: 0.082 }
    ];
    let idx = 0;
    for (const tier of tiers) {
        for (let i = 0; i < tier.count; i++) {
            const angle = (i / tier.count) * Math.PI * 2 + tier.y * 5.7;
            const spray = new THREE.DodecahedronGeometry(tier.radius, 0);
            spray.scale(tier.sx, tier.sy, tier.sz);
            const mat = (idx % 3 === 0 || tier.y > 0.6) ? m.leafTip : m.leaf;
            const lx = x + Math.cos(angle) * tier.rx;
            const lz = z + Math.sin(angle) * tier.rz;
            const ly = tier.y + Math.sin(idx * 2.31) * 0.032;
            const leaf = part(group, spray, mat, lx, ly, lz);
            leaf.rotation.order = 'YXZ';
            leaf.rotation.y = -angle;
            leaf.rotation.z = -tier.pitch + Math.cos(idx * 1.9) * 0.08;
            idx++;
        }
    }
}

export function buildParkBench(group, m, lounge = false) {
    const width = lounge ? 1.76 : 1.54;
    for (const x of [-width * 0.39, width * 0.39]) {
        box(group, m.frame, [0.053, 0.403, 0.062], [x, 0.205, 0.17], 0.012);
        box(group, m.frame, [0.05, 0.82, 0.062], [x, 0.411, -0.22], 0.012).rotation.x = -0.16;
        box(group, m.frame, [0.063, 0.053, 0.43], [x, 0.382, -0.02], 0.01);
        box(group, m.oak, [0.09, 0.041, 0.43], [x, 0.621, -0.015], 0.019);
        box(group, m.frame, [0.035, 0.22, 0.05], [x, 0.518, 0.14], 0.007);
    }
    if (lounge) {
        box(group, m.walnut, [width, 0.06, 0.47], [0, 0.36, 0], 0.022);
        for (const x of [-HUB_LOUNGE.seatHalfSpacing, HUB_LOUNGE.seatHalfSpacing]) {
            box(group, m.linen, [0.81, 0.084, 0.46], [x, HUB_LOUNGE.seatY - 0.042, 0], 0.04);
            box(group, m.jade, [0.80, 0.33, 0.084], [x, 0.63, -0.207], 0.04).rotation.x = -0.16;
        }
    } else {
        for (const z of [-0.168, -0.056, 0.056, 0.168]) box(group, m.oak, [width, 0.042, 0.104], [0, 0.439, z], 0.017);
        for (const [y, z] of [[0.575, -0.25], [0.698, -0.271], [0.821, -0.293]]) {
            box(group, m.oak, [width, 0.108, 0.044], [0, y, z], 0.016).rotation.x = -0.16;
        }
    }
    batchFurniture(group);
}

export function buildDeveloperHubFurniture(terrain, m, terminalTexture) {
    const hub = new THREE.Group();
    hub.name = 'DeveloperHub';
    hub.position.set(HUB_DECK.x, HUB_DECK.surfaceY, HUB_DECK.z);

    const addZone = (name, x = 0, z = 0) => {
        const group = new THREE.Group();
        group.name = name;
        group.position.set(x, 0, z);
        hub.add(group);
        return group;
    };
    buildDeck(addZone('HubDeck'), terrain, m);
    buildPergola(addZone('HubPergola'), m);
    const screen = new THREE.MeshBasicMaterial({ map: terminalTexture });
    for (const [i, desk] of HUB_DESKS.entries()) {
        buildDesk(addZone(desk.id, desk.x, desk.z), m, screen, i % 2 ? m.oxide : m.jade);
    }
    buildCafe(addZone('HubCafe', HUB_BAR.x, HUB_BAR.z), m);
    for (const [i, stool] of HUB_STOOLS.entries()) {
        buildStool(addZone(stool.id, stool.x, stool.z), m, i % 2 ? m.oxide : m.jade);
    }
    const bench = addZone(HUB_LOUNGE.id, HUB_LOUNGE.x, HUB_LOUNGE.z);
    bench.rotation.y = Math.PI;
    buildParkBench(bench, m, true);
    const { table } = HUB_LOUNGE;
    const lounge = addZone('HubLoungeTable', table.x, table.z);
    box(lounge, m.oak, [table.width, 0.074, table.depth], [0, 0.38, 0], 0.037);
    for (const x of [-0.50, 0.50]) box(lounge, m.frame, [0.07, 0.35, 0.44], [x, 0.171, 0], 0.019);
    cup(lounge, m, -0.29, 0.419, 0.02);
    box(lounge, m.oxide, [0.22, 0.035, 0.16], [0.25, 0.436, -0.04], 0.008).rotation.y = 0.26;
    batchFurniture(lounge);
    const greenery = addZone('HubPlanters');
    for (const { x, z } of HUB_PLANTERS) buildPlanter(greenery, m, x, z);
    batchFurniture(greenery);

    batchFurniture(hub);
    return hub;
}
