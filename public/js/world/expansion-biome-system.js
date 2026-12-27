import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { forestResources, randomStream } from './kumorin-flora.js';
import { graniteMoss } from './kumorin-craft.js';
import { coreExpandMask } from './expansion-terrain.js';
import {
    ITOMORI_TRAIL,
    SUZUME_BRANCH_TRAIL,
    SUGA_STAIRS,
    ITOMORI_CRATER,
    ITOMORI_OVERLOOK,
    ITOMORI_CAUSEWAY,
    sugaStairsLocal
} from './itomori-layout.js';
import {
    ABURAYA_APPROACH_TRAIL,
    ABURAYA_BRIDGE,
    ABURAYA_TERRACE,
    ABURAYA_FACADE_AABB
} from './aburaya-layout.js';
import {
    EAST_COAST_SPUR,
    CAUSEWAY_APPROACH_SPUR,
    UMIHARA_RAIL,
    SIXTH_STATION,
    SEA_CAUSEWAY
} from './umihara-layout.js';
import { SUZUME_GATE_POS } from './suzume-realm.js';
import { WEATHERING_GATE_POS } from './weathering-layout.js';

function distToPolyline(x, z, pts) {
    let best = Infinity;
    for (let i = 0; i < pts.length - 1; i++) {
        const [ax, az] = pts[i];
        const [bx, bz] = pts[i + 1];
        const dx = bx - ax;
        const dz = bz - az;
        const lenSq = dx * dx + dz * dz;
        const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / lenSq)) : 0;
        const d = Math.hypot(x - (ax + dx * t), z - (az + dz * t));
        if (d < best) best = d;
    }
    return best;
}

function isNearBox(x, z, box, margin) {
    return x >= box.minX - margin && x <= box.maxX + margin && z >= box.minZ - margin && z <= box.maxZ + margin;
}

/**
 * Sculpted multi-tiered stratified slate-moss volcanic cliff slab (replaces potato dodecahedron).
 * Broad flat-ish mossy top shelf, stepped horizontal sedimentary/basalt ledges along vertical faces,
 * flared rooted skirt at base (y = -1.05..+1.0), and baked strata + moss vertex colors.
 */
function buildBasaltRockGeo() {
    const radialSegs = 16;
    const rings = [
        { y: -1.06, r: 1.24, ledge: 0.00 },
        { y: -0.78, r: 1.15, ledge: 0.02 },
        { y: -0.46, r: 1.07, ledge: 0.05 },
        { y: -0.34, r: 0.99, ledge: -0.03 },
        { y: -0.02, r: 1.02, ledge: 0.05 },
        { y: 0.12,  r: 0.92, ledge: -0.04 },
        { y: 0.44,  r: 0.96, ledge: 0.04 },
        { y: 0.62,  r: 0.87, ledge: -0.02 },
        { y: 0.84,  r: 0.84, ledge: 0.01 },
        { y: 0.96,  r: 0.62, ledge: 0.00 },
        { y: 1.00,  r: 0.24, ledge: 0.00 }
    ];

    const pos = [];
    const uv = [];
    const indices = [];
    const ringStride = radialSegs + 1;

    // Bottom center anchor + top plateau center
    const botCenterIdx = 0;
    pos.push(0, -1.06, 0);
    uv.push(0.5, 0.5);

    const ringStart = 1;
    for (let j = 0; j < rings.length; j++) {
        const ring = rings[j];
        for (let i = 0; i <= radialSegs; i++) {
            const u = i / radialSegs;
            const ang = u * Math.PI * 2;
            // Angular columnar basalt facets + subtle asymmetric volcanic slab elongation
            const facet =
                1.0 +
                0.09 * Math.cos(ang * 3 + 0.4) +
                0.065 * Math.sin(ang * 5 - 0.7) +
                0.04 * Math.cos(ang * 7 + j * 0.55) +
                ring.ledge * (0.65 + 0.35 * Math.sin(ang * 4 + j * 1.1));
            const r = ring.r * facet;
            const x = Math.cos(ang) * r;
            const z = Math.sin(ang) * r * 0.92;
            // Subtle organic undulation on top shelf while keeping horizontal strata crisp
            const shelfJitter = ring.y > 0.78
                ? 0.035 * Math.sin(ang * 2 + 0.5) + 0.02 * Math.cos(ang * 4 - 0.3)
                : 0.028 * Math.sin(ang * 3 + j * 0.9);
            const y = ring.y + shelfJitter;

            pos.push(x, y, z);
            uv.push(u * 2.2, (ring.y + 1.06) * 1.15);
        }
    }

    const topCenterIdx = ringStart + rings.length * ringStride;
    pos.push(0, 1.01, 0);
    uv.push(0.5, 0.5);

    // Bottom cap
    for (let i = 0; i < radialSegs; i++) {
        indices.push(botCenterIdx, ringStart + i, ringStart + i + 1);
    }
    // Stratified side walls & step shelves
    for (let j = 0; j < rings.length - 1; j++) {
        const rowA = ringStart + j * ringStride;
        const rowB = rowA + ringStride;
        for (let i = 0; i < radialSegs; i++) {
            const a = rowA + i;
            const b = rowA + i + 1;
            const c = rowB + i;
            const d = rowB + i + 1;
            indices.push(a, c, d, a, d, b);
        }
    }
    // Top mossy shelf cap
    const lastRow = ringStart + (rings.length - 1) * ringStride;
    for (let i = 0; i < radialSegs; i++) {
        indices.push(lastRow + i, topCenterIdx, lastRow + i + 1);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    // Bake authentic charcoal-slate base -> weathered basalt strata -> rich Kumorin moss cap
    const pAttr = geo.attributes.position;
    const nAttr = geo.attributes.normal;
    const colors = new Float32Array(pAttr.count * 3);
    const colBase = new THREE.Color(0x2f3432);
    const colMid = new THREE.Color(0x4d524c);
    const colMoss = new THREE.Color(0x536638);
    const tmp = new THREE.Color();

    for (let i = 0; i < pAttr.count; i++) {
        const vx = pAttr.getX(i);
        const vy = pAttr.getY(i);
        const vz = pAttr.getZ(i);
        const ny = nAttr.getY(i);

        // Height transition: damp charcoal-slate base (-1.0..-0.2) -> weathered grey strata (-0.2..+0.7)
        const hT = THREE.MathUtils.clamp((vy + 0.85) / 1.45, 0, 1);
        const strataBand = 0.90 + 0.14 * Math.sin(vy * 14.5 + Math.atan2(vz, vx) * 1.5);
        tmp.copy(colBase).lerp(colMid, hT).multiplyScalar(strataBand);

        // Rich Kumorin moss cap on flat top plateau and upward-facing step ledges
        const topMoss = THREE.MathUtils.smoothstep(vy, 0.56, 0.86);
        const ledgeMoss = THREE.MathUtils.smoothstep(ny, 0.42, 0.78) * THREE.MathUtils.smoothstep(vy, -0.35, 0.25);
        const mossWeight = THREE.MathUtils.clamp(Math.max(topMoss, ledgeMoss * 0.88), 0, 1);
        tmp.lerp(colMoss, mossWeight);

        tmp.toArray(colors, i * 3);
    }
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    return geo;
}

/**
 * Hand-branched 512x512 alpha-tested Japanese autumn maple (momiji) twig & palmate leaf texture.
 * Safe in headless Node (returns a 1x1 DataTexture when document is undefined).
 */
function createMapleLeafTexture() {
    if (typeof document === 'undefined') {
        const tex = new THREE.DataTexture(new Uint8Array([198, 72, 34, 255]), 1, 1);
        tex.needsUpdate = true;
        return tex;
    }

    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 512;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 512, 512);
    const rand = randomStream(4109);

    const leafPalette = [
        '#9c241b', // deep crimson
        '#bd3120', // autumn scarlet
        '#d64a24', // vermilion
        '#c2471f', // burnt sienna
        '#e07628', // warm amber
        '#eb9a34', // golden persimmon
        '#8a1f1a'  // shadowed wine
    ];

    function drawPalmateLeaf(cx, cy, rot, size, colorHex) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rot);
        ctx.fillStyle = colorHex;
        const lobes = [
            { a: -1.24, l: 0.58, w: 0.19 },
            { a: -0.62, l: 0.86, w: 0.23 },
            { a: 0.00,  l: 1.05, w: 0.25 },
            { a: 0.62,  l: 0.86, w: 0.23 },
            { a: 1.24,  l: 0.58, w: 0.19 }
        ];
        ctx.beginPath();
        ctx.moveTo(0, size * 0.14);
        for (const lobe of lobes) {
            const s = Math.sin(lobe.a);
            const c = -Math.cos(lobe.a);
            const px = -c;
            const py = s;
            const len = size * lobe.l;
            const hw = size * lobe.w;
            ctx.quadraticCurveTo(s * len * 0.52 - px * hw, c * len * 0.52 - py * hw, s * len, c * len);
            ctx.quadraticCurveTo(s * len * 0.52 + px * hw, c * len * 0.52 + py * hw, s * size * 0.16, c * size * 0.16);
        }
        ctx.closePath();
        ctx.fill();

        // Delicate darker midrib vein accent
        ctx.strokeStyle = 'rgba(58, 18, 12, 0.34)';
        ctx.lineWidth = Math.max(1, size * 0.04);
        ctx.beginPath();
        ctx.moveTo(0, size * 0.12);
        ctx.lineTo(0, -size * 0.72);
        ctx.stroke();
        ctx.restore();
    }

    function drawTwig(x, y, angle, len, width, depth) {
        const dx = Math.sin(angle) * len;
        const dy = -Math.cos(angle) * len;
        const mx = x + dx * 0.5 + (rand() - 0.5) * len * 0.14;
        const my = y + dy * 0.5 + (rand() - 0.5) * len * 0.08;

        ctx.strokeStyle = depth >= 2 ? '#3d2a22' : '#52382c';
        ctx.lineWidth = width;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(mx, my, x + dx, y + dy);
        ctx.stroke();

        if (depth <= 1) {
            const clusterCount = depth === 0 ? 5 : 3;
            for (let k = 0; k < clusterCount; k++) {
                const f = depth === 0 ? (0.35 + 0.65 * rand()) : (0.55 + 0.45 * rand());
                const lx = x + dx * f + (rand() - 0.5) * 26;
                const ly = y + dy * f + (rand() - 0.5) * 22;
                const size = 20 + rand() * 20;
                const rot = angle + (rand() - 0.5) * 1.9;
                drawPalmateLeaf(lx, ly, rot, size, leafPalette[Math.floor(rand() * leafPalette.length)]);
            }
        }
        if (depth === 0) return;

        const subCount = depth === 3 ? 11 : (depth === 2 ? 6 : 4);
        for (let i = 0; i < subCount; i++) {
            const f = 0.16 + 0.80 * ((i + rand() * 0.75) / subCount);
            const side = i % 2 === 0 ? 1 : -1;
            const bx = x + dx * f;
            const by = y + dy * f;
            const subAngle = angle + side * (0.48 + rand() * 0.58);
            const subLen = len * (0.36 + rand() * 0.24) * (1.0 - 0.52 * f);
            drawTwig(bx, by, subAngle, subLen, Math.max(1.8, width * 0.58), depth - 1);
        }
    }

    // Main central spray + two angled flanking twigs for a lush airy maple bough
    drawTwig(256, 512, 0.0, 442, 11, 3);
    drawTwig(256, 485, -0.46, 305, 7, 2);
    drawTwig(256, 485, 0.44, 305, 7, 2);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
}

/**
 * 24 overlapping angled sprays forming an airy Kumorin-grade autumn maple crown (y = 3.8..10.5, spread 3.4..5.2m).
 */
function buildMapleCrownGeo() {
    const count = 24;
    const pos = [];
    const uv = [];
    const colors = [];
    const indices = [];
    const rand = randomStream(6217);

    for (let i = 0; i < count; i++) {
        const f = i / count; // 0 = lower broad skirt, 1 = upper sunlit dome
        const angle = i * 2.39996 + (rand() - 0.5) * 0.16;
        // Spread radius 3.4..5.2m widest through lower-mid tier, tapering gracefully at crown
        const tierBell = Math.sin(Math.min(1, f * 0.92 + 0.14) * Math.PI);
        const length = 3.4 + (0.45 + 0.55 * tierBell) * 1.45 + rand() * 0.45;
        const wing = length * (0.56 + rand() * 0.14);
        const yBase = 3.8 + f * 5.2 + (rand() - 0.5) * 0.35;
        const lift = -0.35 + f * 2.15 + (rand() - 0.5) * 0.35;
        const arch = 0.48 + (1 - f) * 0.36; // slight upward arch mid-spray, soft droop at outer tip
        const s = Math.sin(angle);
        const c = Math.cos(angle);
        const baseVert = pos.length / 3;

        const steps = [0, 0.54, 1.0];
        for (let si = 0; si < steps.length; si++) {
            const t = steps[si];
            const r = t * length;
            const bow = Math.sin(t * Math.PI) * arch;
            const yCur = yBase + t * lift + bow;
            const curWing = wing * (0.42 + 0.58 * Math.sin(t * Math.PI * 0.68 + 0.32));
            for (const k of [-1, 1]) {
                pos.push(
                    r * s + c * k * curWing,
                    yCur + k * curWing * 0.14,
                    r * c - s * k * curWing
                );
                uv.push((k + 1) * 0.5, t);
                // Deep crimson shadowed interior -> bright warm sunlit autumn leaf tips
                const shade = new THREE.Color(t < 0.25 ? 0x6f2d22 : (t < 0.75 ? 0xd9a892 : 0xfce7d6));
                shade.multiplyScalar(0.84 + rand() * 0.26);
                colors.push(shade.r, shade.g, shade.b);
            }
        }

        // Two quad segments along each arched spray
        indices.push(
            baseVert + 0, baseVert + 1, baseVert + 3,
            baseVert + 0, baseVert + 3, baseVert + 2,
            baseVert + 2, baseVert + 3, baseVert + 5,
            baseVert + 2, baseVert + 5, baseVert + 4
        );
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
}

/**
 * Warm dark-bark tapered maple trunk (0.38m flared root base -> 0.14m top at y = 7.0m) + 3 forked upper scaffold limbs.
 */
function buildMapleTrunkGeo() {
    const pos = [];
    const colors = [];
    const uv = [];
    const indices = [];

    const appendTube = (spine, radialSegs, flaredRoot) => {
        const start = pos.length / 3;
        const stride = radialSegs + 1;
        for (let j = 0; j < spine.length; j++) {
            const [cx, cy, cz, r, vUv] = spine[j];
            for (let i = 0; i <= radialSegs; i++) {
                const a = (i / radialSegs) * Math.PI * 2;
                const flare = flaredRoot && cy < 0.55
                    ? 1.0 + 0.24 * Math.cos(5 * a) * Math.max(0, 1 - (cy + 0.45) / 1.0)
                    : 1.0 + 0.04 * Math.sin(3 * a);
                const rad = r * flare;
                pos.push(cx + Math.sin(a) * rad, cy, cz + Math.cos(a) * rad);
                const col = new THREE.Color(cy < 0.28 ? 0x4b5330 : (cy < 1.0 && i % 2 ? 0x564e39 : 0x5c463c));
                col.multiplyScalar(0.84 + 0.16 * Math.sin(a * 4));
                colors.push(col.r, col.g, col.b);
                uv.push((i / radialSegs) * 2.0, vUv);
                const p = start + j * stride + i;
                if (i > 0 && j > 0) {
                    indices.push(p - stride - 1, p - stride, p, p - stride - 1, p, p - 1);
                }
            }
        }
    };

    // Main gracefully curving maple trunk (base 0.38m -> top 0.14m at y = 7.0m)
    appendTube([
        [0.00, -0.45, 0.00, 0.44, -0.1],
        [0.00,  0.02, 0.00, 0.38,  0.0],
        [0.04,  0.65, 0.02, 0.30,  0.22],
        [0.12,  2.10, 0.06, 0.24,  0.72],
        [0.15,  4.10, 0.04, 0.19,  1.40],
        [0.08,  5.60, -0.02, 0.16, 1.92],
        [0.02,  7.00, -0.04, 0.14, 2.40]
    ], 10, true);

    // 3 primary upper limbs reaching into the alpha-tested maple sprays
    const limbs = [
        { ang: 0.4,  y0: 4.1, r0: 0.12, reach: 2.35, yTop: 6.85 },
        { ang: 2.45, y0: 4.5, r0: 0.11, reach: 2.20, yTop: 7.25 },
        { ang: 4.55, y0: 4.8, r0: 0.10, reach: 2.10, yTop: 7.55 }
    ];
    for (const b of limbs) {
        const s = Math.sin(b.ang);
        const c = Math.cos(b.ang);
        appendTube([
            [0.10, b.y0, 0.02, b.r0, 1.4],
            [0.10 + s * b.reach * 0.45, b.y0 + (b.yTop - b.y0) * 0.48, 0.02 + c * b.reach * 0.45, b.r0 * 0.72, 1.9],
            [0.10 + s * b.reach * 0.82, b.y0 + (b.yTop - b.y0) * 0.84, 0.02 + c * b.reach * 0.82, b.r0 * 0.48, 2.3],
            [0.10 + s * b.reach, b.yTop, 0.02 + c * b.reach, b.r0 * 0.34, 2.6]
        ], 6, false);
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
}

function createMapleSprayResources(sharedWind) {
    const map = createMapleLeafTexture();
    const material = new THREE.MeshLambertMaterial({
        map,
        alphaTest: 0.30,
        vertexColors: true,
        side: THREE.DoubleSide
    });
    const wind = sharedWind || { value: 0 };
    material.onBeforeCompile = (shader) => {
        shader.uniforms.windClock = wind;
        shader.vertexShader = 'uniform float windClock;\n' + shader.vertexShader.replace(
            '#include <begin_vertex>',
            `
            #include <begin_vertex>
            float mPhase = dot(instanceMatrix[3].xz, vec2(0.09, 0.13));
            float mSway = sin(mPhase + windClock * 1.12) + 0.38 * sin(mPhase * 0.74 + windClock * 2.35);
            transformed.x += uv.y * mSway * 0.19;
            transformed.z += uv.y * cos(mPhase * 0.85 + windClock * 1.05) * 0.11;
            `
        );
    };
    return {
        trunkGeo: buildMapleTrunkGeo(),
        crownGeo: buildMapleCrownGeo(),
        material,
        wind
    };
}

/**
 * Delicate 256x256 alpha-tested feathery silver-gold pampas plume (susuki) texture.
 * Thin arched blades + airy wispy feathery plume heads — zero cardboard strips.
 * Returns null safely in headless Node when document is undefined.
 */
function createPampasPlumeTexture() {
    if (typeof document === 'undefined') return null;

    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 256, 256);
    const rand = randomStream(7731);

    // 1. Slender arching silver-sage & golden grass blades fanning upward from root center
    const bladeCount = 13;
    for (let i = 0; i < bladeCount; i++) {
        const f = i / (bladeCount - 1) - 0.5; // -0.5..+0.5
        const startX = 128 + f * 36 + (rand() - 0.5) * 6;
        const tipX = 128 + f * 212 + (rand() - 0.5) * 20;
        const tipY = 48 + Math.abs(f) * 86 + rand() * 34;
        const ctrlX = (startX + tipX) * 0.5 - f * 28;
        const ctrlY = 148 - Math.abs(f) * 18;

        const grad = ctx.createLinearGradient(startX, 256, tipX, tipY);
        grad.addColorStop(0.0, '#4f603a');
        grad.addColorStop(0.45, '#7e8855');
        grad.addColorStop(0.82, '#c8ba8c');
        grad.addColorStop(1.0, '#ede2c2');

        ctx.strokeStyle = grad;
        ctx.lineWidth = 2.0 + rand() * 1.8;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(startX, 256);
        ctx.quadraticCurveTo(ctrlX, ctrlY, tipX, tipY);
        ctx.stroke();
    }

    // 2. Four airy, feathery susuki pampas plume heads curving gently with the breeze
    const plumes = [
        { sx: 118, tx: 66,  ty: 30, len: 82 },
        { sx: 126, tx: 114, ty: 14, len: 94 },
        { sx: 132, tx: 158, ty: 22, len: 90 },
        { sx: 140, tx: 198, ty: 44, len: 76 }
    ];
    for (const p of plumes) {
        const cx = (p.sx + p.tx) * 0.5 + (p.tx - p.sx) * 0.15;
        const cy = 144;
        // Slender reed stalk
        ctx.strokeStyle = '#a89f74';
        ctx.lineWidth = 2.0;
        ctx.beginPath();
        ctx.moveTo(p.sx, 256);
        ctx.quadraticCurveTo(cx, cy, p.tx, p.ty + p.len * 0.45);
        ctx.stroke();

        // Feathery backlit wisps fanning off the upper plume spine
        const steps = 26;
        for (let s = 0; s < steps; s++) {
            const u = s / (steps - 1); // 0 = plume bottom, 1 = plume tip
            const spineX = p.tx + (p.sx - p.tx) * (1 - u) * 0.28 + Math.sin(u * 2.2) * 5;
            const spineY = p.ty + (1 - u) * p.len;
            const spread = (1 - u * 0.62) * (12 + 11 * Math.sin(u * Math.PI));

            for (const side of [-1, 1]) {
                const wispLen = spread * (0.65 + rand() * 0.55);
                const wispAng = side * (0.35 + rand() * 0.45) + 0.14;
                const wx = spineX + Math.sin(wispAng) * wispLen;
                const wy = spineY - Math.cos(wispAng) * wispLen * 0.72 - u * 6;
                ctx.strokeStyle = u > 0.45
                    ? (rand() < 0.55 ? 'rgba(247, 238, 212, 0.88)' : 'rgba(232, 217, 178, 0.82)')
                    : 'rgba(214, 198, 156, 0.78)';
                ctx.lineWidth = 1.2 + (1 - u) * 0.8;
                ctx.beginPath();
                ctx.moveTo(spineX, spineY);
                ctx.lineTo(wx, wy);
                ctx.stroke();
            }
        }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
}

/**
 * Three crossed curved alpha-tested cards (height ~0.88m) for feathery wind-rippling pampas clumps.
 */
function buildPampasClumpGeo() {
    const pos = [];
    const uv = [];
    const colors = [];
    const indices = [];

    const cards = [
        { ang: 0.0,            w: 0.84, h: 0.88, bow: 0.14 },
        { ang: Math.PI / 3,    w: 0.78, h: 0.82, bow: 0.12 },
        { ang: Math.PI * 2 / 3, w: 0.80, h: 0.85, bow: 0.13 }
    ];

    for (const card of cards) {
        const s = Math.sin(card.ang);
        const c = Math.cos(card.ang);
        const base = pos.length / 3;
        const vSteps = [0, 0.5, 1.0];
        for (const t of vSteps) {
            const y = t * card.h;
            const zBow = t * t * card.bow;
            const hw = card.w * 0.5 * (0.86 + 0.18 * t);
            const col = new THREE.Color(t < 0.25 ? 0x627048 : (t < 0.75 ? 0xd2c496 : 0xf6ecd2));
            for (const k of [-1, 1]) {
                const lx = k * hw;
                const lz = zBow;
                pos.push(lx * c - lz * s, y, lx * s + lz * c);
                uv.push((k + 1) * 0.5, t);
                colors.push(col.r, col.g, col.b);
            }
        }
        indices.push(
            base + 0, base + 1, base + 3,
            base + 0, base + 3, base + 2,
            base + 2, base + 3, base + 5,
            base + 2, base + 5, base + 4
        );
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
}

function createPampasPlumeResources(sharedWind) {
    const map = createPampasPlumeTexture();
    const material = new THREE.MeshLambertMaterial({
        map,
        alphaTest: 0.28,
        vertexColors: true,
        side: THREE.DoubleSide
    });
    const wind = sharedWind || { value: 0 };
    material.userData.uTime = wind;
    material.onBeforeCompile = (shader) => {
        shader.uniforms.windClock = wind;
        shader.vertexShader = 'uniform float windClock;\n' + shader.vertexShader.replace(
            '#include <begin_vertex>',
            `
            #include <begin_vertex>
            float pPhase = dot(instanceMatrix[3].xz, vec2(0.14, 0.11));
            float pGust = sin(pPhase + windClock * 1.55) + 0.45 * sin(pPhase * 0.65 + windClock * 2.85);
            float pBend = uv.y * uv.y;
            transformed.x += pBend * pGust * 0.17;
            transformed.z += pBend * cos(pPhase * 0.82 + windClock * 1.32) * 0.10;
            `
        );
    };
    return {
        geometry: buildPampasClumpGeo(),
        material,
        wind
    };
}

/**
 * EXPANSION BIOME SYSTEM — KUMORIN-GRADE 480m ALPHA-TESTED CEDARS, AUTUMN MAPLES,
 * GROUND FERNS, MOSSY BOULDERS, FEATHERY PAMPAS PLUMES, STRATIFIED CLIFFS & VALLEY MIST.
 *
 * Strictly zero instances inside coreExpandMask(x, z) <= 0.06 except the scoped
 * Aburaya Gorge East Bank patch (x in [-64, -44.5], z in [-66, -24], clearing bridge & promenade).
 * Spatial 64m cell visibility keeps Hub draw calls safely <= 355.
 */
export class ExpansionBiomeSystem {
    constructor(scene, terrain) {
        this.scene = scene;
        this.terrain = terrain;
        this.group = new THREE.Group();
        this.group.name = 'ExpansionBiomeSystem';

        this.cells = new Map();
        this.cliffMeshes = [];
        this.kumorinFlora = null;
        this.mapleResources = null;
        this.pampasResources = null;
        this.susukiMaterial = null;
        this.mistMaterial = null;
        this.elapsed = 0;
        this._lastViewPos = new THREE.Vector3(Infinity, 0, Infinity);

        this.build();
        if (this.scene) {
            this.scene.add(this.group);
        }
    }

    _height(x, z) {
        return this.terrain ? this.terrain.getTerrainHeight(x, z) : 0;
    }

    /**
     * Scoped Aburaya north/south bank exception so both banks flanking Cầu Đỏ and
     * the East Flagstone Promenade receive lush Kumorin cedars, maples, ferns, and mossy boulders
     * while staying well west of Onsen Pool (-36,-38) and Alpine Crags (-42,-48 / -36,-56 / -37,-65).
     */
    _isInAburayaBankException(x, z, isUnderstory = false) {
        const maxX = isUnderstory ? -42.5 : -44.5;
        return x >= -64.0 && x <= maxX && z >= -66.0 && z <= -24.0;
    }

    _isExcludedForTrees(x, z) {
        // Strict core zero-drift boundary (except scoped Aburaya bank patch)
        if (coreExpandMask(x, z) <= 0.06 && !this._isInAburayaBankException(x, z, false)) return true;
        // Trails
        if (distToPolyline(x, z, ITOMORI_TRAIL) < 3.5) return true;
        if (distToPolyline(x, z, SUZUME_BRANCH_TRAIL) < 3.6) return true;
        if (distToPolyline(x, z, ABURAYA_APPROACH_TRAIL) < 4.6) return true;
        if (distToPolyline(x, z, EAST_COAST_SPUR) < 4.5) return true;
        if (distToPolyline(x, z, CAUSEWAY_APPROACH_SPUR) < 4.5) return true;
        // Suga Stairs corridor & wide scenic Overlook sightline fan down to Itomori Lake & Goshinboku
        const sl = sugaStairsLocal(x, z);
        if (sl.u > -0.10 && sl.u < 1.35 && Math.abs(sl.v) < 6.8) return true;
        if (Math.hypot(x - ITOMORI_OVERLOOK.x, z - ITOMORI_OVERLOOK.z) < 8.8) return true;
        // Sightline cone from Suga Overlook (104.3,-104.3) -> Goshinboku (125,-130) & SW Rim -> Causeway
        if (x > 96 && x < 134 && z > -138 && z < -90) return true;
        // Itomori caldera bowl + causeway
        const rC = Math.hypot(x - ITOMORI_CRATER.cx, z - ITOMORI_CRATER.cz);
        if (rC < 36.2) return true;
        if (isNearBox(x, z, { minX: ITOMORI_CAUSEWAY.minX, maxX: ITOMORI_CAUSEWAY.maxX, minZ: ITOMORI_CAUSEWAY.minZ, maxZ: ITOMORI_CAUSEWAY.rimHeadMaxZ }, 4.2)) return true;
        // Aburaya Red Bridge + East Stone Promenade corridor (100% open & regal)
        if (x >= -80.5 && x <= -38.0 && z >= -51.4 && z <= -40.6) return true;
        if (isNearBox(x, z, ABURAYA_BRIDGE, 3.6)) return true;
        if (isNearBox(x, z, ABURAYA_TERRACE, 3.8)) return true;
        if (isNearBox(x, z, ABURAYA_FACADE_AABB, 4.0)) return true;
        // Aburaya creek bed & waterfall splash basin
        if (x > -78.5 && x < -66.5 && z > -66.5 && z < -32.0) return true;
        // Alpine crag clearance near eastern edge of Aburaya bank patch (relocated to -42, -59)
        if (Math.hypot(x + 42.0, z + 59.0) < 5.4) return true;
        // Suzume Ruin courtyard interior & full south/SW/SE foreground viewing fan
        // (keeps White Door, mirror pool, and BOTH left & right curved ruin bays 100% unobstructed!)
        if (Math.hypot(x - SUZUME_GATE_POS.x, z - SUZUME_GATE_POS.z) < 7.3) return true;
        if (x >= 77.5 && x <= 93.0 && z >= -76.0 && z <= -59.5) return true;
        // Weathering coastal stairs & approach
        if (Math.hypot(x - WEATHERING_GATE_POS.x, z - WEATHERING_GATE_POS.z) < 7.8) return true;
        if (x > 74 && x < 82 && z > 57 && z < 73) return true;
        // Umihara Sea Railway & South Ocean
        if (z > 64.5) return true;
        if (Math.abs(z - UMIHARA_RAIL.z) < 6.0) return true;
        if (isNearBox(x, z, SIXTH_STATION, 6.0) || isNearBox(x, z, SEA_CAUSEWAY, 4.0)) return true;
        return false;
    }

    _isExcludedForUnderstory(x, z) {
        if (coreExpandMask(x, z) <= 0.06 && !this._isInAburayaBankException(x, z, true)) return true;
        if (distToPolyline(x, z, ITOMORI_TRAIL) < 2.2) return true;
        if (distToPolyline(x, z, SUZUME_BRANCH_TRAIL) < 2.2) return true;
        if (distToPolyline(x, z, ABURAYA_APPROACH_TRAIL) < 2.4) return true;
        if (distToPolyline(x, z, EAST_COAST_SPUR) < 2.8) return true;
        if (distToPolyline(x, z, CAUSEWAY_APPROACH_SPUR) < 2.8) return true;
        const sl = sugaStairsLocal(x, z);
        if (sl.u > -0.06 && sl.u < 1.06 && Math.abs(sl.v) < 3.2) return true;
        if (Math.hypot(x - ITOMORI_OVERLOOK.x, z - ITOMORI_OVERLOOK.z) < 4.2) return true;
        if (Math.hypot(x - SUZUME_GATE_POS.x, z - SUZUME_GATE_POS.z) < 6.5) return true;
        // Keep Suzume south stepping-stone approach path clear
        if (Math.abs(x - SUZUME_GATE_POS.x) < 1.65 && z > SUZUME_GATE_POS.z + 5.8 && z < SUZUME_GATE_POS.z + 11.2) return true;
        // Aburaya Red Bridge + East Stone Promenade + Terrace + Facade + Creek water
        if (x >= -80.5 && x <= -38.0 && z >= -50.2 && z <= -41.8) return true;
        if (isNearBox(x, z, ABURAYA_BRIDGE, 2.1) || isNearBox(x, z, ABURAYA_TERRACE, 2.2) || isNearBox(x, z, ABURAYA_FACADE_AABB, 1.8)) return true;
        if (x > -77.2 && x < -67.8 && z > -65.0 && z < -33.5) return true;
        if (Math.hypot(x + 42.0, z + 59.0) < 4.2) return true;
        // Itomori caldera lake water + SW Rim Granite Promenade arc + Causeway
        const dxC = x - ITOMORI_CRATER.cx;
        const dzC = z - ITOMORI_CRATER.cz;
        const rC = Math.hypot(dxC, dzC);
        if (rC > 6.8 && rC < 30.8) return true;
        if (dxC < 4.0 && dzC > 14.0 && rC >= 30.2 && rC <= 36.2) return true;
        if (isNearBox(x, z, { minX: ITOMORI_CAUSEWAY.minX, maxX: ITOMORI_CAUSEWAY.maxX, minZ: ITOMORI_CAUSEWAY.minZ, maxZ: ITOMORI_CAUSEWAY.rimHeadMaxZ }, 2.6)) return true;
        if (z > -104.0 && z < -89.0 && Math.abs(x - ITOMORI_CAUSEWAY.cx) < 5.6) return true;
        // Weathering & South Ocean
        if (Math.hypot(x - WEATHERING_GATE_POS.x, z - WEATHERING_GATE_POS.z) < 6.4) return true;
        if (z > 64.0) return true;
        return false;
    }

    _getCell(x, z) {
        // Group expansion flora into coherent regional spatial cells (~64-96m footprints)
        // to avoid 1-tree straggler cells multiplying draw calls at Hub or landmarks.
        let key;
        if (x >= -145.0 && x <= -42.0 && z >= -94.0 && z <= 18.0) {
            key = 'aburaya';
        } else if (Math.hypot(x - ITOMORI_CRATER.cx, z - ITOMORI_CRATER.cz) < 84.0 && (x > 106.0 || z < -104.0)) {
            key = 'itomori';
        } else if (x >= 56.0 && x <= 116.0 && z >= -108.0 && z <= -52.0) {
            key = 'suzume_suga';
        } else if (x >= 52.0 && x <= 115.0 && z >= 26.0 && z <= 70.0) {
            key = 'east_coast';
        } else {
            key = `horizon_${x < 0 ? 'w' : 'e'}_${z < 0 ? 'n' : 's'}`;
        }
        let cell = this.cells.get(key);
        if (!cell) {
            cell = {
                cx: x,
                cz: z,
                minX: Infinity,
                maxX: -Infinity,
                minZ: Infinity,
                maxZ: -Infinity,
                cedarTrunks: [],
                cedarCrowns: [],
                mapleTrunks: [],
                mapleCrowns: [],
                ferns: [],
                rocks: [],
                pampas: [],
                meshes: []
            };
            this.cells.set(key, cell);
        }
        if (x < cell.minX) cell.minX = x;
        if (x > cell.maxX) cell.maxX = x;
        if (z < cell.minZ) cell.minZ = z;
        if (z > cell.maxZ) cell.maxZ = z;
        return cell;
    }

    build() {
        const rand = randomStream(8241973);
        const dummy = new THREE.Object3D();
        const color = new THREE.Color();

        // Kumorin authentic alpha-tested flora + shared GPU wind clock
        this.kumorinFlora = forestResources();
        this.mapleResources = createMapleSprayResources(this.kumorinFlora.wind);
        this.pampasResources = createPampasPlumeResources(this.kumorinFlora.wind);
        this.susukiMaterial = this.pampasResources.material;

        // Shared Kumorin granite-moss micro-texture for stratified volcanic cliff slabs
        const rockTex = graniteMoss();

        // 1. SCULPTED STRATIFIED SLATE-MOSS CLIFF LEDGES (1 compact InstancedMesh draw call)
        const rockPlacements = [];
        const pushCliff = (x, y, z, sx, sy, sz, rx, ry, rz, hex) => {
            rockPlacements.push({ x, y, z, sx, sy, sz, rx, ry, rz, hex });
        };

        // Light natural scalar-like tints that preserve baked charcoal-slate -> grey -> Kumorin moss vertex colors
        const cliffTints = [0xe4e6df, 0xd8ddd4, 0xeee9dd, 0xd0d6d0, 0xdfe4d2, 0xcad0cb];

        // 1a. Itomori Crater 360° Stratified Basalt Inner Wall Mask
        const { cx: icx, cz: icz, lakeRadius } = ITOMORI_CRATER;
        const isToriiOrRimPromenade = (rx, rz) => {
            if (rz > -110.5 && Math.abs(rx - ITOMORI_CAUSEWAY.cx) < 11.5) return true;
            if (Math.hypot(rx - 125.0, rz + 99.5) < 11.5) return true;
            const dxC = rx - icx;
            const dzC = rz - icz;
            const rC = Math.hypot(dxC, dzC);
            if (rC >= 29.5 && rC <= 38.5 && dzC > 10.0 && dxC < 6.0) return true;
            return false;
        };
        const craterRocks = 96;
        for (let i = 0; i < craterRocks; i++) {
            const ang = (i / craterRocks) * Math.PI * 2 + (rand() - 0.5) * 0.04;
            const px = icx + Math.cos(ang) * (lakeRadius - 0.8 + rand() * 2.8);
            const pz = icz + Math.sin(ang) * (lakeRadius - 0.8 + rand() * 2.8);
            // Leave wide clean opening for south causeway descent, Torii apron, right lantern & SW rim promenade
            if (isToriiOrRimPromenade(px, pz)) continue;
            // Lower shelves near Overlook sightline so view across the mirror lake stays panoramic
            const isOverlookArc = Math.hypot(px - ITOMORI_OVERLOOK.x, pz - ITOMORI_OVERLOOK.z) < 12.0;
            const backWallBoost = pz < -138 ? 1.8 : 0.0;
            const hScale = (isOverlookArc ? 3.1 : 4.5 + rand() * 3.1) + backWallBoost * 0.5;
            const wScale = 3.3 + rand() * 2.5;
            const dScale = 2.6 + rand() * 2.1;
            const yBase = isOverlookArc ? 17.9 : 18.5 + rand() * 1.4 + backWallBoost * 0.35;
            pushCliff(
                px, yBase, pz,
                wScale, hScale, dScale,
                (rand() - 0.5) * 0.14,
                -ang + Math.PI * 0.5 + (rand() - 0.5) * 0.38,
                (rand() - 0.5) * 0.12,
                cliffTints[i % cliffTints.length]
            );
            // Secondary upper shoulder moss ledge along outer lip (except Overlook & Torii/Promenade arcs)
            if (!isOverlookArc && i % 2 === 0) {
                const ox = icx + Math.cos(ang) * (lakeRadius + 2.4 + rand() * 1.8);
                const oz = icz + Math.sin(ang) * (lakeRadius + 2.4 + rand() * 1.8);
                if (!isToriiOrRimPromenade(ox, oz)) {
                    pushCliff(
                        ox, 21.7 + rand() * 0.8 + backWallBoost * 0.4, oz,
                        2.8 + rand() * 2.0, 2.1 + rand() * 1.6, 2.4 + rand() * 1.5,
                        (rand() - 0.5) * 0.12, rand() * Math.PI * 2, (rand() - 0.5) * 0.12,
                        0xdbe3cf
                    );
                }
            }
        }

        // 1b. Aburaya Gorge Stratified Waterfall Headwall & Flanks + Western Cliff Amphitheater
        const gorgeSpecs = [
            // North cliff cleanly BEHIND waterfall plane (z = -60.2) + wide flanking ledges
            { x: -73.0, z: -65.2, y: 11.2, sx: 7.2, sy: 10.8, sz: 4.0 },
            { x: -80.8, z: -61.6, y: 10.5, sx: 4.4, sy: 10.0, sz: 3.8 },
            { x: -65.2, z: -61.6, y: 9.8,  sx: 4.2, sy: 9.5,  sz: 3.8 },
            // North & South steep terraced ledges flanking creek gorge
            { x: -79.0, z: -53.2, y: 5.5,  sx: 3.4, sy: 4.7,  sz: 3.8 },
            { x: -58.5, z: -53.5, y: 5.7,  sx: 3.6, sy: 4.9,  sz: 4.0 },
            { x: -79.2, z: -38.8, y: 5.3,  sx: 3.5, sy: 4.5,  sz: 3.8 },
            { x: -58.2, z: -38.5, y: 5.3,  sx: 3.5, sy: 4.5,  sz: 3.8 },
            { x: -73.0, z: -31.5, y: 5.1,  sx: 5.0, sy: 4.3,  sz: 3.6 }
        ];
        for (const s of gorgeSpecs) {
            pushCliff(
                s.x, s.y, s.z, s.sx, s.sy, s.sz,
                (rand() - 0.5) * 0.10, rand() * Math.PI, (rand() - 0.5) * 0.10,
                cliffTints[Math.floor(rand() * cliffTints.length)]
            );
        }
        // Monumental western backdrop cliff amphitheater behind Aburaya Bathhouse
        for (let z = -76; z <= -18; z += 7.5) {
            const x = -121 - rand() * 8;
            pushCliff(
                x, 12.4 + rand() * 4.8, z + (rand() - 0.5) * 2.5,
                6.2 + rand() * 3.8, 11.5 + rand() * 6.4, 5.5 + rand() * 3.2,
                (rand() - 0.5) * 0.12, rand() * Math.PI, (rand() - 0.5) * 0.10,
                cliffTints[Math.abs(Math.round(z)) % cliffTints.length]
            );
        }

        // 1c. Coastal sea cliff ledges near Weathering cove flanks & far beach
        for (const [rx, rz, rs] of [
            [69.5, 67.5, 2.2], [86.5, 67.0, 2.6], [89.0, 72.5, 3.0],
            [96.0, 70.0, 3.6], [-78.0, 78.0, 3.8], [-92.0, 76.0, 4.4],
            [108.0, 76.0, 4.2], [-108.0, 80.0, 4.8]
        ]) {
            const ry = this._height(rx, rz);
            pushCliff(
                rx, ry + rs * 0.15, rz,
                rs * 1.4, rs * 0.85, rs * 1.1,
                (rand() - 0.5) * 0.12, rand() * Math.PI, (rand() - 0.5) * 0.12,
                0xd4dad6
            );
        }

        const rockGeo = buildBasaltRockGeo();
        const rockMat = new THREE.MeshStandardMaterial({
            map: rockTex,
            roughness: 0.92,
            metalness: 0.02,
            vertexColors: true
        });
        const cliffMesh = new THREE.InstancedMesh(rockGeo, rockMat, rockPlacements.length);
        cliffMesh.name = 'ExpansionBasaltCliffs';
        cliffMesh.receiveShadow = true;
        cliffMesh.castShadow = false;
        rockPlacements.forEach((p, i) => {
            dummy.position.set(p.x, p.y, p.z);
            dummy.rotation.set(p.rx, p.ry, p.rz);
            dummy.scale.set(p.sx, p.sy, p.sz);
            dummy.updateMatrix();
            cliffMesh.setMatrixAt(i, dummy.matrix);
            color.setHex(p.hex);
            cliffMesh.setColorAt(i, color);
        });
        cliffMesh.instanceMatrix.needsUpdate = true;
        if (cliffMesh.instanceColor) cliffMesh.instanceColor.needsUpdate = true;
        cliffMesh.computeBoundingSphere();
        this.group.add(cliffMesh);
        this.cliffMeshes.push(cliffMesh);

        // 2. KUMORIN ALPHA-TESTED CEDARS (18–32m) & HAND-BRANCHED AUTUMN MAPLES
        const mapleTints = [0xfff0e4, 0xffd7c2, 0xffe4b8, 0xf2c2b2, 0xffecaa, 0xe8b6a4];

        const addFern = (x, z, size) => {
            if (this._isExcludedForUnderstory(x, z)) return;
            const y = this._height(x, z);
            if (y < -0.1) return;
            const cell = this._getCell(x, z);
            cell.ferns.push({
                x, y: y - 0.055, z,
                sx: size, sy: size * (0.9 + rand() * 0.22), sz: size,
                ry: rand() * Math.PI * 2,
                tint: 0.74 + rand() * 0.44
            });
        };

        const addMossRock = (x, z, size) => {
            if (this._isExcludedForUnderstory(x, z)) return;
            const y = this._height(x, z);
            if (y < -0.15) return;
            const cell = this._getCell(x, z);
            cell.rocks.push({
                x, y: y - size * 0.16, z,
                sx: size,
                sy: size * (0.42 + rand() * 0.26),
                sz: size * (0.76 + rand() * 0.22),
                ry: rand() * Math.PI * 2,
                tint: 0.66 + rand() * 0.46
            });
        };

        const addCedar = (x, z, h, wScale = 0.56, dressRoots = false, skipExclusion = false) => {
            if (!skipExclusion && this._isExcludedForTrees(x, z)) return false;
            const y = this._height(x, z);
            if (y < -0.1) return false;
            const cell = this._getCell(x, z);
            const s = h / 32.0; // Kumorin trunk & crown authored at 32m base height
            const rotY = rand() * Math.PI * 2;
            const leanX = (rand() - 0.5) * 0.055;
            const leanZ = (rand() - 0.5) * 0.055;
            const yBase = y - 0.20 * s;

            cell.cedarTrunks.push({
                x, y: yBase, z,
                sx: wScale * s, sy: s, sz: wScale * s,
                rx: leanX, ry: rotY, rz: leanZ,
                tint: 0.70 + rand() * 0.44
            });
            cell.cedarCrowns.push({
                x, y: yBase, z,
                sx: s, sy: s, sz: s,
                rx: leanX, ry: rotY, rz: leanZ,
                tint: 0.68 + rand() * 0.50
            });

            if (dressRoots) {
                const off = 0.85 + wScale * 0.7;
                addFern(x - off, z + off * 0.7, 0.75 + rand() * 0.65);
                addFern(x + off * 0.8, z - off * 0.5, 0.70 + rand() * 0.60);
                if (rand() < 0.55) {
                    addMossRock(x + off * 0.75, z + off * 0.65, 0.38 + rand() * 0.56);
                }
            }
            return true;
        };

        const addMaple = (x, z, h, wScale = 1.0, dressRoots = false) => {
            if (this._isExcludedForTrees(x, z)) return false;
            const y = this._height(x, z);
            if (y < -0.1) return false;
            const cell = this._getCell(x, z);
            const ms = h / 10.5; // Maple authored at ~10.5m total height
            const rotY = rand() * Math.PI * 2;
            const leanX = (rand() - 0.5) * 0.07;
            const leanZ = (rand() - 0.5) * 0.07;
            const yBase = y - 0.16 * ms;

            cell.mapleTrunks.push({
                x, y: yBase, z,
                sx: wScale * ms, sy: ms, sz: wScale * ms,
                rx: leanX, ry: rotY, rz: leanZ,
                tint: 0.76 + rand() * 0.34
            });
            cell.mapleCrowns.push({
                x, y: yBase, z,
                sx: ms * (0.94 + rand() * 0.18),
                sy: ms * (0.92 + rand() * 0.16),
                sz: ms * (0.94 + rand() * 0.18),
                rx: leanX, ry: rotY, rz: leanZ,
                hex: mapleTints[Math.floor(rand() * mapleTints.length)]
            });

            if (dressRoots) {
                addFern(x + (rand() - 0.5) * 2.2, z + (rand() - 0.5) * 2.2, 0.70 + rand() * 0.55);
                if (rand() < 0.5) {
                    addMossRock(x - 0.9, z + 0.8, 0.35 + rand() * 0.50);
                }
            }
            return true;
        };

        // 2a. Suzume Cedar Cathedral Ring (r = 7.4..19.5m, ~40+ tall 20–32m alpha-tested Kumorin cedars)
        // Dense full-circle sanctuary ring
        for (let i = 0; i < 36; i++) {
            const ang = (i / 36) * Math.PI * 2 + (rand() - 0.5) * 0.10;
            const r = 7.5 + rand() * 11.8;
            addCedar(
                SUZUME_GATE_POS.x + Math.cos(ang) * r,
                SUZUME_GATE_POS.z + Math.sin(ang) * r,
                21 + rand() * 11,
                0.48 + rand() * 0.24,
                true
            );
        }
        // Extra-dense NE Cedar Veil between Suzume (84,-76) and Suga Stairs (86..103, -86..-103)
        // so Suga Stairs are completely veiled behind lush emerald cedar boughs from inside the ruin!
        const neVeilSpots = [
            [89.4, -81.8, 28], [91.6, -80.4, 30], [92.4, -84.6, 29],
            [94.8, -83.2, 31], [95.4, -87.6, 27], [97.8, -86.2, 30],
            [98.6, -90.6, 29], [100.8, -89.4, 28], [101.4, -93.6, 26],
            [87.4, -71.2, 26], [91.8, -74.6, 29], [93.2, -77.8, 28],
            [80.2, -84.6, 27], [83.2, -88.2, 30]
        ];
        for (const [vx, vz, vh] of neVeilSpots) {
            addCedar(
                vx + (rand() - 0.5) * 0.8,
                vz + (rand() - 0.5) * 0.8,
                vh + rand() * 3.0,
                0.52 + rand() * 0.22,
                true
            );
        }
        // Targeted NE gap closer (ang in [-1.25, -0.45] from Suzume, r in [7.4, 15.8])
        // Mix of tall 24-32m cedars + lower-canopy 13-16m cedars & maples (all cleanly outside Suga |v|<4.7)
        // so eye-level sightlines through the arched ruin wall toward red-railed Suga Stairs are 100% veiled!
        const neGapSpecs = [
            { x: 87.4, z: -82.5, h: 13.5, kind: 'cedar' },
            { x: 88.2, z: -82.7, h: 15.0, kind: 'cedar' },
            { x: 89.4, z: -82.2, h: 10.6, kind: 'maple' },
            { x: 90.4, z: -83.1, h: 14.8, kind: 'cedar' },
            { x: 91.6, z: -84.2, h: 15.6, kind: 'cedar' },
            { x: 93.3, z: -85.8, h: 16.0, kind: 'cedar' },
            { x: 95.3, z: -87.8, h: 15.5, kind: 'cedar' },
            { x: 89.8, z: -81.8, h: 27.0, kind: 'cedar' },
            { x: 91.4, z: -83.2, h: 30.0, kind: 'cedar' },
            { x: 93.6, z: -85.0, h: 29.0, kind: 'cedar' },
            { x: 95.8, z: -87.2, h: 31.0, kind: 'cedar' },
            { x: 91.8, z: -81.4, h: 11.2, kind: 'maple' }
        ];
        for (const g of neGapSpecs) {
            if (g.kind === 'maple') {
                addMaple(g.x, g.z, g.h, 1.0, true);
            } else {
                addCedar(g.x, g.z, g.h, 0.54 + rand() * 0.18, true);
            }
        }
        // 3 tight low-crown/dense-trunk Kumorin cedars directly behind the Suzume left stone arch azimuth
        // (r = 7.9..8.6m cleanly outside rWall=5.98m, u < 0 cleanly off Suga Stairs, >= 2.3m off Itomori trail)
        // sealing the exact arch window where Suga Stairs' red rails peeked through in suzume-ne-veil.png.
        const archVeilCedars = [
            { x: 86.2, z: -83.6, h: 13.8, w: 1.00 },
            { x: 87.0, z: -83.8, h: 15.2, w: 1.00 },
            { x: 88.0, z: -83.6, h: 16.4, w: 1.00 },
            // Exact left-arch ray from (76.5,-70.1) through (81.0,-81.0) toward Suga Stairs (all >= 2.5m off trail & off stairs)
            { x: 83.1, z: -86.8, h: 15.5, w: 0.95 },
            { x: 82.6, z: -88.2, h: 17.5, w: 0.95 },
            { x: 83.6, z: -90.5, h: 21.0, w: 0.95 },
            { x: 85.2, z: -92.5, h: 24.0, w: 0.95 }
        ];
        for (const av of archVeilCedars) {
            addCedar(av.x, av.z, av.h, av.w, false, true);
            addFern(av.x - 0.3, av.z + 0.7, 1.45);
        }
        // Dense lush Kumorin ferns & mossy boulders hugging Suzume ruin exterior (r = 6.5..12.8m)
        for (let i = 0; i < 148; i++) {
            const ang = rand() * Math.PI * 2;
            const r = 6.55 + rand() * 6.25;
            addFern(
                SUZUME_GATE_POS.x + Math.cos(ang) * r,
                SUZUME_GATE_POS.z + Math.sin(ang) * r,
                0.76 + rand() * 0.82
            );
        }
        for (let i = 0; i < 54; i++) {
            const ang = (i / 54) * Math.PI * 2 + (rand() - 0.5) * 0.16;
            const r = 6.6 + rand() * 6.0;
            addMossRock(
                SUZUME_GATE_POS.x + Math.cos(ang) * r,
                SUZUME_GATE_POS.z + Math.sin(ang) * r,
                0.36 + rand() * 0.52
            );
        }

        // 2b. Majestic Forest Wrapping Itomori Outer Caldera Ridge (r = 37..80m)
        for (let i = 0; i < 118; i++) {
            const ang = (i / 118) * Math.PI * 2 + (rand() - 0.5) * 0.08;
            const r = 37.5 + rand() * 42.0;
            const x = icx + Math.cos(ang) * r;
            const z = icz + Math.sin(ang) * r;
            if (rand() < 0.24) {
                addMaple(x, z, 9.5 + rand() * 4.8, 0.95 + rand() * 0.22, r < 52);
            } else {
                addCedar(x, z, 19 + rand() * 13, 0.45 + rand() * 0.28, r < 48);
            }
        }

        // 2c. Suga Stairs Flanking Woodland & Ferns (enchanted shrine ascent!)
        for (let k = 0; k < 24; k++) {
            const u = 0.04 + (k / 24) * 0.92;
            const side = k % 2 === 0 ? -1 : 1;
            const v = side * (5.4 + rand() * 10.2);
            const sx = SUGA_STAIRS.base.x + (u * SUGA_STAIRS.run + v) * Math.SQRT1_2;
            const sz = SUGA_STAIRS.base.z + (-u * SUGA_STAIRS.run + v) * Math.SQRT1_2;
            if (rand() < 0.32) {
                addMaple(sx, sz, 9.0 + rand() * 4.5, 0.95 + rand() * 0.18, true);
            } else {
                addCedar(sx, sz, 18 + rand() * 12, 0.46 + rand() * 0.24, true);
            }
        }
        // Ferns & mossy stones flanking Suga Stairs stone retaining walls
        for (let i = 0; i < 64; i++) {
            const u = rand() * 1.04;
            const side = rand() < 0.5 ? -1 : 1;
            const v = side * (3.3 + rand() * 7.8);
            const fx = SUGA_STAIRS.base.x + (u * SUGA_STAIRS.run + v) * Math.SQRT1_2;
            const fz = SUGA_STAIRS.base.z + (-u * SUGA_STAIRS.run + v) * Math.SQRT1_2;
            addFern(fx, fz, 0.65 + rand() * 0.68);
            if (i % 3 === 0) addMossRock(fx + (rand() - 0.5) * 0.9, fz + (rand() - 0.5) * 0.9, 0.35 + rand() * 0.58);
        }

        // 2d. Aburaya BOTH Banks (North Bank + Previously Bare South/Left Bank + Gorge Woodland)
        // North Bank flanking Red Bridge & East Flagstone Promenade (x in [-64, -44.5], z in [-66, -51.5])
        for (let i = 0; i < 32; i++) {
            const x = -63.8 + rand() * 19.2;
            const z = -65.5 + rand() * 13.8;
            if (rand() < 0.36) {
                addMaple(x, z, 9.2 + rand() * 4.4, 0.96 + rand() * 0.18, true);
            } else {
                addCedar(x, z, 19 + rand() * 11, 0.46 + rand() * 0.24, true);
            }
        }
        // South / Left Bank flanking Red Bridge & East Flagstone Promenade (x in [-64, -44.5], z in [-40.4, -24])
        for (let i = 0; i < 38; i++) {
            const x = -63.8 + rand() * 19.2;
            const z = -40.4 + rand() * 16.2;
            if (rand() < 0.38) {
                addMaple(x, z, 9.4 + rand() * 4.6, 0.98 + rand() * 0.20, true);
            } else {
                addCedar(x, z, 19 + rand() * 12, 0.48 + rand() * 0.24, true);
            }
        }
        // Dense understory ferns & mossy boulders hugging BOTH Aburaya promenade & gorge banks
        for (let i = 0; i < 110; i++) {
            const isSouth = i < 62;
            const x = -63.8 + rand() * 19.2;
            const z = isSouth
                ? (-41.5 + rand() * 17.0)
                : (-64.8 + rand() * 14.2);
            addFern(x, z, 0.70 + rand() * 0.72);
            if (i % 3 === 0) {
                addMossRock(x + (rand() - 0.5) * 1.1, z + (rand() - 0.5) * 1.1, 0.38 + rand() * 0.65);
            }
        }
        // Dedicated lush carpet directly left of Aburaya Red Bridge (x in [-64.0, -54.5], z in [-41.8, -30.5])
        for (let i = 0; i < 58; i++) {
            const x = -64.0 + rand() * 9.5;
            const z = -41.75 + rand() * 11.2;
            addFern(x, z, 0.80 + rand() * 0.76);
            if (i % 2 === 0) {
                addMossRock(x + (rand() - 0.5) * 0.9, z + (rand() - 0.5) * 0.9, 0.36 + rand() * 0.48);
            }
        }
        // Dedicated lush fern & mossy boulder border along East Promenade south curb strip (x in [-53.5, -43.0], z in [-41.8, -37.0])
        for (let i = 0; i < 44; i++) {
            const x = -53.5 + rand() * 10.5;
            const z = -41.75 + rand() * 4.75;
            addFern(x, z, 0.72 + rand() * 0.68);
            if (i % 2 === 0) {
                addMossRock(x + (rand() - 0.5) * 0.7, z + (rand() - 0.5) * 0.6, 0.35 + rand() * 0.46);
            }
        }
        // Main West Aburaya Gorge & Bathhouse Woodland (x in [-156, -64], z in [-94, 16])
        for (let i = 0; i < 108; i++) {
            const x = -156 + rand() * 92;
            const z = -94 + rand() * 110;
            const nearGorge = x > -104 && z > -70 && z < -20;
            if (rand() < 0.30) {
                addMaple(x, z, 9.6 + rand() * 4.8, 0.96 + rand() * 0.22, nearGorge);
            } else {
                addCedar(x, z, 20 + rand() * 12, 0.46 + rand() * 0.28, nearGorge);
            }
        }
        // Extra ferns & mossy boulders along Aburaya west gorge shoulders & creek edges
        for (let i = 0; i < 58; i++) {
            const side = i % 2 === 0 ? -1 : 1;
            const x = side < 0 ? (-84.5 + rand() * 7.2) : (-67.4 + rand() * 5.2);
            const z = -64.0 + rand() * 34.0;
            addFern(x, z, 0.72 + rand() * 0.70);
            if (i % 2 === 0) addMossRock(x + (rand() - 0.5) * 0.8, z + (rand() - 0.5) * 0.8, 0.42 + rand() * 0.65);
        }

        // 2e. Coastal Black Cedars behind Kamakura Fumikiri & Outer Valley Horizon Silhouettes
        for (let i = 0; i < 28; i++) {
            const x = 64.2 + rand() * 38;
            const z = 42 + rand() * 20;
            addCedar(x, z, 15 + rand() * 8, 0.50 + rand() * 0.22, false);
        }
        for (let i = 0; i < 88; i++) {
            const ang = (i / 88) * Math.PI * 2;
            const r = 115 + rand() * 82;
            const x = Math.cos(ang) * r;
            const z = Math.sin(ang) * r;
            if (z > 62) continue;
            addCedar(x, z, 22 + rand() * 12, 0.52 + rand() * 0.28, false);
        }

        // 2f. Trail shoulder ferns & mossy root rocks along Itomori Trail & Suzume Branch Trail
        const dressTrailShoulders = (pts, count) => {
            for (let i = 0; i < count; i++) {
                const seg = Math.floor(rand() * (pts.length - 1));
                const t = rand();
                const [ax, az] = pts[seg];
                const [bx, bz] = pts[seg + 1];
                const dx = bx - ax;
                const dz = bz - az;
                const len = Math.hypot(dx, dz) || 1;
                const nx = -dz / len;
                const nz = dx / len;
                const side = rand() < 0.5 ? -1 : 1;
                const off = 2.4 + rand() * 3.8;
                const px = ax + dx * t + nx * side * off;
                const pz = az + dz * t + nz * side * off;
                addFern(px, pz, 0.62 + rand() * 0.62);
                if (i % 3 === 0) addMossRock(px + nx * side * 0.6, pz + nz * side * 0.6, 0.35 + rand() * 0.52);
            }
        };
        dressTrailShoulders(ITOMORI_TRAIL, 42);
        dressTrailShoulders(SUZUME_BRANCH_TRAIL, 16);
        dressTrailShoulders(ABURAYA_APPROACH_TRAIL, 28);

        // 3. DELICATE ALPHA-TESTED FEATHERY PAMPAS PLUMES (Itomori Outer Rim & Goshinboku Shoreline)
        const addPampas = (x, z, heightScale) => {
            if (this._isExcludedForUnderstory(x, z)) return;
            const y = this._height(x, z);
            if (y < -0.1) return;
            const cell = this._getCell(x, z);
            cell.pampas.push({
                x, y: y - 0.04, z,
                sx: heightScale * (0.88 + rand() * 0.28),
                sy: heightScale * (0.76 + rand() * 0.34), // ~0.65..0.95m airy silhouette
                sz: heightScale * (0.88 + rand() * 0.28),
                ry: rand() * Math.PI * 2,
                tint: 0.84 + rand() * 0.32
            });
        };

        // Itomori caldera outer rim sunlit slopes
        for (let i = 0; i < 360; i++) {
            const ang = rand() * Math.PI * 2;
            const r = 32.0 + rand() * 25.5;
            addPampas(icx + Math.cos(ang) * r, icz + Math.sin(ang) * r, 0.82 + rand() * 0.28);
        }
        // Suga Stairs sunlit upper hillside edges
        for (let i = 0; i < 72; i++) {
            const u = 0.25 + rand() * 0.80;
            const side = rand() < 0.5 ? -1 : 1;
            const v = side * (4.0 + rand() * 9.0);
            addPampas(
                SUGA_STAIRS.base.x + (u * SUGA_STAIRS.run + v) * Math.SQRT1_2,
                SUGA_STAIRS.base.z + (-u * SUGA_STAIRS.run + v) * Math.SQRT1_2,
                0.78 + rand() * 0.25
            );
        }
        // Goshinboku sacred island shoreline feathery reeds
        for (let i = 0; i < 40; i++) {
            const ang = (i / 40) * Math.PI * 2;
            const rx = icx + Math.cos(ang) * (5.25 + rand() * 0.75);
            const rz = icz + Math.sin(ang) * (5.25 + rand() * 0.75);
            if (rz > -125.0 && Math.abs(rx - icx) < 2.2) continue;
            const cell = this._getCell(rx, rz);
            cell.pampas.push({
                x: rx, y: 18.50, z: rz,
                sx: 0.82, sy: 0.76 + rand() * 0.28, sz: 0.82,
                ry: rand() * Math.PI * 2,
                tint: 0.94 + rand() * 0.22
            });
        }

        // 4. BUILD PER-CELL INSTANCED MESHES WITH TIGHT SPATIAL VISIBILITY CULLING
        const buildBatch = (cell, list, geo, mat, name, showDist, hideDist, { isDynamic = false, hexColor = false } = {}) => {
            if (!list.length) return;
            const mesh = new THREE.InstancedMesh(geo, mat, list.length);
            mesh.name = name;
            mesh.receiveShadow = true;
            mesh.castShadow = false;
            mesh.visible = false;
            if (isDynamic) mesh.userData.isDynamic = true;
            for (let i = 0; i < list.length; i++) {
                const p = list[i];
                dummy.position.set(p.x, p.y, p.z);
                dummy.rotation.set(p.rx || 0, p.ry || 0, p.rz || 0);
                dummy.scale.set(p.sx, p.sy, p.sz);
                dummy.updateMatrix();
                mesh.setMatrixAt(i, dummy.matrix);
                if (hexColor && p.hex !== undefined) {
                    color.setHex(p.hex);
                } else {
                    color.setScalar(p.tint ?? 1.0);
                }
                mesh.setColorAt(i, color);
            }
            mesh.instanceMatrix.needsUpdate = true;
            if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
            mesh.computeBoundingSphere();
            this.group.add(mesh);
            cell.meshes.push({
                mesh,
                showSq: showDist * showDist,
                hideSq: hideDist * hideDist
            });
        };

        const flora = this.kumorinFlora;
        const maple = this.mapleResources;
        const pampas = this.pampasResources;

        for (const [key, cell] of this.cells.entries()) {
            // Refine cell culling anchor to actual instance bounding midpoint
            if (Number.isFinite(cell.minX) && Number.isFinite(cell.maxX)) {
                cell.cx = 0.5 * (cell.minX + cell.maxX);
                cell.cz = 0.5 * (cell.minZ + cell.maxZ);
            }

            const isHorizon = key.startsWith('horizon_');
            const treeShow = isHorizon ? 106 : 94;
            const treeHide = isHorizon ? 120 : 106;
            buildBatch(cell, cell.cedarTrunks, flora.trunk[1], flora.wood, 'ExpansionTreeTrunks', treeShow, treeHide);
            buildBatch(cell, cell.cedarCrowns, flora.crown[1], flora.needles, 'ExpansionTreeCrowns', treeShow, treeHide);
            buildBatch(cell, cell.mapleTrunks, maple.trunkGeo, flora.wood, 'ExpansionMapleTrunks', 86, 98);
            buildBatch(cell, cell.mapleCrowns, maple.crownGeo, maple.material, 'ExpansionMapleCrowns', 86, 98, { hexColor: true });
            buildBatch(cell, cell.ferns, flora.fern, flora.needles, 'ExpansionFerns', 64, 76);
            buildBatch(cell, cell.rocks, flora.rock, flora.stone, 'ExpansionMossRocks', 64, 76);
            buildBatch(cell, cell.pampas, pampas.geometry, pampas.material, 'ExpansionSusuki', 64, 76, { isDynamic: true });
        }

        // 5. VALLEY HEIGHT-MIST RIBBONS (1 single translucent shader draw call)
        this._buildValleyMist();
    }

    _buildValleyMist() {
        const parts = [];
        const addDisc = (x, y, z, rx, rz, kind) => {
            const g = new THREE.PlaneGeometry(rx * 2, rz * 2, 1, 1);
            g.rotateX(-Math.PI * 0.5);
            g.translate(x, y, z);
            const non = g.index ? g.toNonIndexed() : g;
            if (g.index) g.dispose();
            const count = non.attributes.position.count;
            const kindArr = new Float32Array(count);
            kindArr.fill(kind);
            non.setAttribute('aKind', new THREE.BufferAttribute(kindArr, 1));
            parts.push(non);
        };
        // Aburaya Gorge low drifting mist bank + Itomori Caldera mirror lake mist veil
        // (Itomori discs skim 17.86/17.98m just above 17.80m water, well below 18.60m island & camera plane!)
        addDisc(-73.0, 4.15, -46.0, 14.0, 18.0, 0.0);
        addDisc(ITOMORI_CRATER.cx, 17.86, ITOMORI_CRATER.cz, 28.0, 28.0, 1.0);
        addDisc(ITOMORI_CRATER.cx, 17.98, ITOMORI_CRATER.cz, 25.0, 25.0, 1.0);

        const merged = mergeGeometries(parts, false);
        for (const p of parts) p.dispose();

        this.mistMaterial = new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
            uniforms: {
                uTime: { value: 0 },
                uTint: { value: new THREE.Color(0xeef6fb) },
                uOpacity: { value: 0.13 }
            },
            vertexShader: `
                attribute float aKind;
                varying vec2 vUv;
                varying float vKind;
                varying vec3 vWorldPos;
                void main() {
                    vUv = uv;
                    vKind = aKind;
                    vec4 wp = modelMatrix * vec4(position, 1.0);
                    vWorldPos = wp.xyz;
                    gl_Position = projectionMatrix * viewMatrix * wp;
                }
            `,
            fragmentShader: `
                uniform float uTime;
                uniform vec3 uTint;
                uniform float uOpacity;
                varying vec2 vUv;
                varying float vKind;
                varying vec3 vWorldPos;

                float hash(vec2 p) {
                    p = fract(p * vec2(127.1, 311.7));
                    p += dot(p, p + 34.5);
                    return fract(p.x * p.y);
                }
                float noise(vec2 p) {
                    vec2 i = floor(p);
                    vec2 f = fract(p);
                    f = f * f * (3.0 - 2.0 * f);
                    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
                }

                void main() {
                    vec2 centered = (vUv - 0.5) * 2.0;
                    float r = length(centered);
                    float edgeFade = 1.0 - smoothstep(0.25, 0.85, r);
                    // Clear center of Itomori lake around Goshinboku island so sacred roots stay sharp
                    float islandHole = vKind > 0.5 ? smoothstep(0.20, 0.44, r) : 1.0;
                    // Smooth camera near-plane fade so mist never slices near the viewer from any angle
                    float camFade = smoothstep(3.5, 11.0, length(vWorldPos - cameraPosition));
                    vec2 drift = vUv * 4.5 + vec2(uTime * 0.032, -uTime * 0.018);
                    float wisp = noise(drift) * 0.6 + noise(drift * 2.2 - uTime * 0.025) * 0.4;
                    float alpha = edgeFade * islandHole * camFade * smoothstep(0.28, 0.82, wisp) * uOpacity;
                    if (alpha < 0.005) discard;
                    gl_FragColor = vec4(uTint, alpha);
                    #include <tonemapping_fragment>
                    #include <colorspace_fragment>
                }
            `
        });
        const mistMesh = new THREE.Mesh(merged, this.mistMaterial);
        mistMesh.name = 'ExpansionMist';
        mistMesh.userData.isDynamic = true;
        mistMesh.renderOrder = 6;
        this.group.add(mistMesh);
    }

    update(delta, viewPos = null, timeHour = 12, katawareFactor = 0) {
        const dt = Math.min(delta || 0, 0.05);
        this.elapsed += dt;
        if (this.kumorinFlora?.wind) {
            this.kumorinFlora.wind.value += dt;
        }
        if (this.mistMaterial) {
            this.mistMaterial.uniforms.uTime.value = this.elapsed;
            const isNight = timeHour >= 20 || timeHour < 5.5;
            const tint = this.mistMaterial.uniforms.uTint.value;
            if (katawareFactor > 0.05) {
                tint.setRGB(1.0, 0.78, 0.68).lerp(new THREE.Color(0xedf4fa), 1.0 - katawareFactor);
                this.mistMaterial.uniforms.uOpacity.value = 0.18;
            } else if (isNight) {
                tint.setRGB(0.28, 0.36, 0.52);
                this.mistMaterial.uniforms.uOpacity.value = 0.12;
            } else {
                tint.setRGB(0.92, 0.96, 0.99);
                this.mistMaterial.uniforms.uOpacity.value = 0.13;
            }
        }
        if (!viewPos || this._lastViewPos.distanceToSquared(viewPos) < 9.0) return;
        this._lastViewPos.copy(viewPos);
        const vx = viewPos.x;
        const vz = viewPos.z;
        for (const cell of this.cells.values()) {
            const dx = vx - cell.cx;
            const dz = vz - cell.cz;
            const dSq = dx * dx + dz * dz;
            for (const entry of cell.meshes) {
                entry.mesh.visible = dSq < (entry.mesh.visible ? entry.hideSq : entry.showSq);
            }
        }
    }
}
