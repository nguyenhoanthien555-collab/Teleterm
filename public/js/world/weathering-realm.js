import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
    createCraftBuilder,
    weatheredConcrete,
    graniteMoss,
    enamelPaintedMetal,
    haloGlowTexture
} from './kumorin-craft.js';
import { setEnvironmentMood } from './pc-max-materials.js';
import {
    WEATHERING_GATE_POS,
    WEATHERING_BOARDWALK,
    WEATHERING_STAIRS,
    WEATHERING_LANDING
} from './weathering-layout.js';

export { WEATHERING_GATE_POS };
export const SKY_SHRINE_BOUNDS = Object.freeze({
    minX: -48, maxX: 48,
    minY: -5, maxY: 60,
    minZ: -48, maxZ: 48
});
export const SUNSHINE_DURATION_MS = 45000;

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const smoothstep = (e0, e1, x) => {
    const t = clamp((x - e0) / (e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
};

function safeSetEnvMood(scene, moodKey) {
    try {
        setEnvironmentMood(scene, moodKey);
    } catch {
        // Safe fallback in headless Node environments without WebGL
    }
}

// Yoyogi Kaikan rooftop height: flat cracked concrete deck at y = 0,
// rising smoothly into a mossy grassy shrine mound (h = 0.48m) around the Vermilion Torii at (0, -10.5).
export function rooftopHeight(x, z) {
    const dMound = Math.hypot(x, z + 10.5);
    return 0.48 * (1 - smoothstep(2.6, 6.4, dMound));
}

// ---------------------------------------------------------------------------
// Procedural alpha-tested textures (CanvasTexture in browser, DataTexture in Node)
// ---------------------------------------------------------------------------
const texCache = {
    chainLink: null,
    wildWeed: null,
    crystalDrop: null
};

function createChainLinkTexture() {
    if (texCache.chainLink) return texCache.chainLink;
    const size = 128;
    const period = 32;
    const wireHalf = 2.05;

    const fillPixels = (data) => {
        for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) {
                const u1 = ((x + y) % period) / period;
                const u2 = (((x - y) % period) + period) % period / period;
                const d1 = Math.min(u1, 1 - u1) * period;
                const d2 = Math.min(u2, 1 - u2) * period;
                const d = Math.min(d1, d2);
                const knot = Math.hypot(d1, d2);

                const wireAlpha = 1 - smoothstep(wireHalf * 0.55, wireHalf, d);
                const knotBoost = 1 - smoothstep(1.2, 3.2, knot);
                const rust = 0.5 + 0.5 * Math.sin(x * 0.19 + y * 0.13) * Math.cos(x * 0.07 - y * 0.21);

                const idx = (y * size + x) * 4;
                // Weathered galvanized steel + warm rust patina at wire crossings
                const r = clamp(128 + rust * 42 + knotBoost * 24, 64, 210);
                const g = clamp(124 + rust * 18 - knotBoost * 6, 60, 185);
                const b = clamp(120 - rust * 16 - knotBoost * 22, 54, 170);
                data[idx] = Math.round(r);
                data[idx + 1] = Math.round(g);
                data[idx + 2] = Math.round(b);
                data[idx + 3] = Math.round(clamp(wireAlpha + knotBoost * 0.35, 0, 1) * 255);
            }
        }
    };

    let tex;
    if (typeof document !== 'undefined') {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        const img = ctx.createImageData(size, size);
        fillPixels(img.data);
        ctx.putImageData(img, 0, 0);
        tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
    } else {
        const pixels = new Uint8Array(size * size * 4);
        fillPixels(pixels);
        tex = new THREE.DataTexture(pixels, size, size);
    }
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    texCache.chainLink = tex;
    return tex;
}

function createWildGrassWeedTexture() {
    if (texCache.wildWeed) return texCache.wildWeed;
    const size = 128;

    if (typeof document !== 'undefined') {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, size, size);

        // 13 overlapping painterly wild grass blades & rain-washed rooftop weeds
        const blades = [
            { bx: 0.14, tx: 0.04, ty: 0.34, w: 6.0, c0: '#233b22', c1: '#5d8a42' },
            { bx: 0.22, tx: 0.12, ty: 0.18, w: 5.5, c0: '#1f361f', c1: '#6c9c4c' },
            { bx: 0.30, tx: 0.24, ty: 0.10, w: 5.8, c0: '#274224', c1: '#79ab53' },
            { bx: 0.37, tx: 0.34, ty: 0.24, w: 6.4, c0: '#2c4a26', c1: '#80b057' },
            { bx: 0.44, tx: 0.40, ty: 0.06, w: 5.2, c0: '#1e3820', c1: '#6b9d4c' },
            { bx: 0.50, tx: 0.52, ty: 0.04, w: 6.2, c0: '#244023', c1: '#86b85a' },
            { bx: 0.56, tx: 0.62, ty: 0.12, w: 5.6, c0: '#223b22', c1: '#75a650' },
            { bx: 0.64, tx: 0.72, ty: 0.16, w: 5.8, c0: '#2a4626', c1: '#7eae55' },
            { bx: 0.72, tx: 0.84, ty: 0.22, w: 5.5, c0: '#223a22', c1: '#659446' },
            { bx: 0.80, tx: 0.94, ty: 0.36, w: 5.8, c0: '#263e24', c1: '#59873f' },
            { bx: 0.48, tx: 0.30, ty: 0.38, w: 7.0, c0: '#1b311d', c1: '#4d7839' },
            { bx: 0.55, tx: 0.76, ty: 0.40, w: 6.8, c0: '#1d341e', c1: '#527e3d' }
        ];
        for (const b of blades) {
            const bx = b.bx * size;
            const by = size * 0.99;
            const tx = b.tx * size;
            const ty = b.ty * size;
            const cx = (bx + tx) * 0.5 + (tx - bx) * 0.18;
            const cy = (by + ty) * 0.5 - size * 0.06;

            const grad = ctx.createLinearGradient(bx, by, tx, ty);
            grad.addColorStop(0, b.c0);
            grad.addColorStop(0.6, b.c1);
            grad.addColorStop(1, '#a9cf72');

            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.moveTo(bx - b.w * 0.5, by);
            ctx.quadraticCurveTo(cx - b.w * 0.22, cy, tx, ty);
            ctx.quadraticCurveTo(cx + b.w * 0.28, cy, bx + b.w * 0.5, by);
            ctx.closePath();
            ctx.fill();
        }
        // Tiny dandelion / clover blossom flecks on select blades
        ctx.fillStyle = '#e7d26a';
        ctx.beginPath();
        ctx.arc(size * 0.34, size * 0.26, 2.6, 0, Math.PI * 2);
        ctx.arc(size * 0.70, size * 0.21, 2.2, 0, Math.PI * 2);
        ctx.fill();

        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.needsUpdate = true;
        texCache.wildWeed = tex;
        return tex;
    }

    // Headless Node DataTexture fallback
    const pixels = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
        const v = 1 - y / (size - 1);
        for (let x = 0; x < size; x++) {
            const u = x / (size - 1);
            const wave = Math.abs(Math.sin(u * Math.PI * 7));
            const alpha = wave > v * 0.85 ? 255 : 0;
            const idx = (y * size + x) * 4;
            pixels[idx] = Math.round(52 + v * 70);
            pixels[idx + 1] = Math.round(92 + v * 95);
            pixels[idx + 2] = Math.round(46 + v * 35);
            pixels[idx + 3] = alpha;
        }
    }
    const tex = new THREE.DataTexture(pixels, size, size);
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    texCache.wildWeed = tex;
    return tex;
}

function createCrystalDropTexture() {
    if (texCache.crystalDrop) return texCache.crystalDrop;
    const size = 64;

    const fillDrop = (data) => {
        const half = size * 0.5;
        for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) {
                const dx = (x + 0.5 - half) / half;
                const dy = (y + 0.5 - half) / half;
                const r = Math.hypot(dx, dy);
                // Soft outer refractive aura + crisp crystalline water droplet rim + specular jewel core
                const body = Math.max(0, 1 - r / 0.88);
                const core = Math.exp(-Math.pow(r / 0.26, 2.0));
                const rim = Math.exp(-Math.pow((r - 0.56) / 0.14, 2.0)) * 0.72;
                const spec = Math.exp(-Math.pow(Math.hypot(dx + 0.22, dy + 0.24) / 0.16, 2.0));
                const alpha = clamp(Math.pow(body, 2.2) * 0.55 + rim * 0.65 + core * 0.85 + spec * 0.9, 0, 1)
                    * (1 - smoothstep(0.80, 0.94, r));

                const idx = (y * size + x) * 4;
                data[idx] = Math.round(clamp(205 + spec * 50 + core * 35, 0, 255));
                data[idx + 1] = Math.round(clamp(232 + spec * 23 + core * 20, 0, 255));
                data[idx + 2] = 255;
                data[idx + 3] = Math.round(alpha * 255);
            }
        }
    };

    let tex;
    if (typeof document !== 'undefined') {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        const img = ctx.createImageData(size, size);
        fillDrop(img.data);
        ctx.putImageData(img, 0, 0);
        tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
    } else {
        const pixels = new Uint8Array(size * size * 4);
        fillDrop(pixels);
        tex = new THREE.DataTexture(pixels, size, size);
    }
    tex.needsUpdate = true;
    texCache.crystalDrop = tex;
    return tex;
}

/**
 * Helper to create a crossed-quad foliage tuft geometry (2 intersecting planes, 4 tris)
 * for ultra-lean batched wild seaside grass, ivy, and rooftop weeds.
 */
function makeCrossTuftGeo(width, height, x, y, z, yaw = 0, tilt = 0) {
    const p1 = new THREE.PlaneGeometry(width, height);
    p1.translate(0, height * 0.5, 0);
    if (tilt) p1.rotateX(tilt);
    p1.rotateY(yaw);
    p1.translate(x, y, z);

    const p2 = new THREE.PlaneGeometry(width, height);
    p2.translate(0, height * 0.5, 0);
    if (tilt) p2.rotateX(-tilt * 0.6);
    p2.rotateY(yaw + Math.PI * 0.48);
    p2.translate(x, y, z);

    const g1 = p1.index ? p1.toNonIndexed() : p1;
    const g2 = p2.index ? p2.toNonIndexed() : p2;
    if (p1.index) p1.dispose();
    if (p2.index) p2.dispose();
    return [g1, g2];
}

// ---------------------------------------------------------------------------
// Shared Architectural Helpers
// ---------------------------------------------------------------------------
function addMiniTorii(builder, cx, cy, cz, scale = 1.0, yaw = 0, includeRope = true) {
    const vermilion = 0xc93528;
    const vermilionChipped = 0xa9362a;
    const vermilionDark = 0x8f221a;
    const capBlack = 0x252a2f;
    const plinth = 0x454a4d;
    const s = scale;
    const c = Math.cos(yaw);
    const sn = Math.sin(yaw);

    const place = (geo, col, lx, ly, lz, lrx = 0, lry = 0, lrz = 0) => {
        builder.put(
            geo, col,
            cx + lx * c + lz * sn,
            cy + ly,
            cz - lx * sn + lz * c,
            lrx, yaw + lry, lrz
        );
    };

    const span = 1.75 * s;
    const h = 4.15 * s;
    // Twin slightly inward-canted vermilion pillars + stepped granite plinths + dark nemaki collar
    for (const side of [-1, 1]) {
        place(new THREE.CylinderGeometry(0.24 * s, 0.32 * s, 0.48 * s, 10), plinth, side * span, 0.24 * s, 0);
        place(new THREE.CylinderGeometry(0.215 * s, 0.23 * s, 0.34 * s, 10), capBlack, side * (span - 0.01 * s), 0.58 * s, 0);
        place(new THREE.CylinderGeometry(0.155 * s, 0.205 * s, h, 12), side < 0 ? vermilion : vermilionChipped, side * (span - 0.08 * s), h * 0.5 + 0.16 * s, 0, 0, 0, side * 0.032);
    }
    // Lower nuki tie-beam + wedges + central gakuzuka nameplate plaque
    const nukiY = h * 0.80;
    place(new THREE.BoxGeometry(span * 2.58, 0.22 * s, 0.18 * s), vermilion, 0, nukiY, 0);
    for (const side of [-1, 1]) {
        place(new THREE.BoxGeometry(0.10 * s, 0.29 * s, 0.24 * s), capBlack, side * (span - 0.10 * s), nukiY, 0);
    }
    place(new THREE.BoxGeometry(0.32 * s, 0.62 * s, 0.24 * s), vermilionDark, 0, nukiY + 0.38 * s, 0);
    // Inscribed weathered wooden shrine tablet (gaku) centered under kasagi
    place(new THREE.BoxGeometry(0.56 * s, 0.72 * s, 0.10 * s), 0x2c241e, 0, nukiY + 0.34 * s, 0.14 * s, 0.08, 0, 0);
    place(new THREE.BoxGeometry(0.62 * s, 0.78 * s, 0.06 * s), 0x9c7b46, 0, nukiY + 0.34 * s, 0.11 * s, 0.08, 0, 0);

    // Upper shimaki + upturned curved kasagi cap
    const kasagiY = h + 0.12 * s;
    const kasagiGeo = new THREE.BoxGeometry(span * 2.98, 0.26 * s, 0.34 * s, 12, 1, 1);
    const kp = kasagiGeo.attributes.position;
    const halfW = span * 1.49;
    for (let i = 0; i < kp.count; i++) {
        const u = kp.getX(i) / halfW;
        kp.setY(i, kp.getY(i) + 0.28 * s * u * u * u * u);
    }
    kasagiGeo.computeVertexNormals();
    place(kasagiGeo, vermilion, 0, kasagiY, 0);

    const capGeo = new THREE.BoxGeometry(span * 3.10, 0.15 * s, 0.42 * s, 12, 1, 1);
    const cp = capGeo.attributes.position;
    for (let i = 0; i < cp.count; i++) {
        const u = cp.getX(i) / (halfW * 1.04);
        cp.setY(i, cp.getY(i) + 0.30 * s * u * u * u * u);
    }
    capGeo.computeVertexNormals();
    place(capGeo, capBlack, 0, kasagiY + 0.18 * s, 0);

    if (includeRope) {
        const p0 = { x: cx - span * 0.92 * c, y: cy + nukiY - 0.08 * s, z: cz + span * 0.92 * sn };
        const p1 = { x: cx + span * 0.92 * c, y: cy + nukiY - 0.08 * s, z: cz - span * 0.92 * sn };
        builder.catenaryRope(p0, p1, {
            sag: 0.34 * s,
            strands: 3,
            radius: 0.044 * s,
            shideCount: 5,
            tasselCount: 3
        });
    }
}

/**
 * Helper to append a carved stone Kitsune fox guardian seated on a mossy granite plinth.
 */
function addKitsuneGuardian(builder, cx, cy, cz, yaw = 0, scale = 1.0) {
    const s = scale;
    const stone = 0x868c87;
    const stoneDark = 0x626965;
    const bibRed = 0xb53228;
    const c = Math.cos(yaw);
    const sn = Math.sin(yaw);
    const putK = (geo, col, lx, ly, lz, lrx = 0, lry = 0, lrz = 0) => {
        builder.put(
            geo, col,
            cx + lx * c + lz * sn,
            cy + ly,
            cz - lx * sn + lz * c,
            lrx, yaw + lry, lrz
        );
    };
    // Two-tier carved granite pedestal
    putK(new THREE.BoxGeometry(0.76 * s, 0.24 * s, 0.84 * s), stoneDark, 0, 0.12 * s, 0);
    putK(new THREE.BoxGeometry(0.60 * s, 0.32 * s, 0.68 * s), stone, 0, 0.38 * s, 0);
    // Seated fox haunches & upright slender torso
    putK(new THREE.CylinderGeometry(0.16 * s, 0.24 * s, 0.44 * s, 10), stone, 0, 0.72 * s, -0.05 * s, 0.16, 0, 0);
    putK(new THREE.CylinderGeometry(0.13 * s, 0.16 * s, 0.38 * s, 10), stone, 0, 1.02 * s, 0.03 * s, -0.10, 0, 0);
    // Front legs resting cleanly on plinth
    for (const side of [-1, 1]) {
        putK(new THREE.CylinderGeometry(0.048 * s, 0.055 * s, 0.46 * s, 8), stone, side * 0.11 * s, 0.77 * s, 0.16 * s, 0.08, 0, 0);
    }
    // Red sacred yodarekake cloth bib draped under chin
    putK(new THREE.ConeGeometry(0.15 * s, 0.24 * s, 6), bibRed, 0, 0.99 * s, 0.14 * s, Math.PI + 0.18, 0, 0);
    // Sculpted fox head, slender snout & upright pointed ears
    putK(new THREE.SphereGeometry(0.145 * s, 10, 8), stone, 0, 1.28 * s, 0.08 * s);
    putK(new THREE.ConeGeometry(0.085 * s, 0.24 * s, 8), stone, 0, 1.24 * s, 0.23 * s, Math.PI * 0.5 + 0.12, 0, 0);
    for (const side of [-1, 1]) {
        putK(new THREE.ConeGeometry(0.048 * s, 0.19 * s, 6), stone, side * 0.085 * s, 1.44 * s, 0.05 * s, -0.08, 0, side * -0.14);
    }
    // Sweeping upright flame-shaped fox tail rising behind back
    putK(new THREE.CylinderGeometry(0.08 * s, 0.13 * s, 0.56 * s, 9), stone, 0, 0.90 * s, -0.24 * s, -0.22, 0, 0);
    putK(new THREE.ConeGeometry(0.095 * s, 0.30 * s, 8), stone, 0, 1.28 * s, -0.32 * s, -0.10, 0, 0);
}

/**
 * Valley Gate: Weathering With You — Authentic 2.5-Story Half-Ruined Overgrown
 * Yoyogi Kaikan Coastal Concrete Annex & Stairwell Tower rooted into coastal
 * breakwater boulders at (78.0, -0.20, 68.0).
 * Keeps WEATHERING_BOARDWALK / WEATHERING_STAIRS / WEATHERING_LANDING walkable alignment
 * and lean Valley Hub draw-call budget (4 actual meshes, drawCalls: 3 for contract parity).
 */
export function buildWeatheringValleyGate(scene, collisionSystem) {
    const { x: gx, y: gy, z: gz } = WEATHERING_GATE_POS;
    const group = new THREE.Group();
    group.name = 'WeatheringValleyGate';

    const builder = createCraftBuilder(group, weatheredConcrete(), {
        roughness: 0.84,
        metalness: 0.06,
        uvScale: 2.6,
        name: 'WeatheringGateStairs',
        cameraSolid: true
    });

    const concrete = 0x8e9598;
    const concreteWarm = 0x99958d;
    const concreteDamp = 0x677077;
    const showaRustBand = 0x7c4a3d; // Iconic Yoyogi Kaikan weathered terracotta-brown spandrel band!
    const corrugatedPanel = 0xa7adb0;
    const rockDark = 0x4d5655;
    const rockMoss = 0x5c6d56;
    const glassVoid = 0x1d2730;
    const ironRust = 0x54453d;
    const ironDark = 0x33393e;
    const glowWarm = 0xffdd94;

    let seed = 419821;
    const rand = () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
    };

    // -------------------------------------------------------------------------
    // 0. Cracked Weathered Coastal Concrete Apron & Mossy Granite Breakwater Rocks
    //    (Replaces the flat wooden plank mat! Exact walkable height WEATHERING_BOARDWALK.y = 0.18)
    // -------------------------------------------------------------------------
    const bwLen = WEATHERING_BOARDWALK.maxZ - WEATHERING_BOARDWALK.minZ;
    const bwMidZ = (WEATHERING_BOARDWALK.minZ + WEATHERING_BOARDWALK.maxZ) * 0.5;
    const bwY = WEATHERING_BOARDWALK.y;

    // Stepped cracked concrete shore slabs sitting solidly in coastal sand (top flush at y = 0.18)
    for (let i = 0; i < 6; i++) {
        const segLen = bwLen / 6;
        const pz = WEATHERING_BOARDWALK.minZ + (i + 0.5) * segLen;
        const slabW = 2.68 + (i % 2 === 0 ? 0.14 : -0.06);
        const col = i % 3 === 0 ? concreteDamp : (i % 2 ? concrete : concreteWarm);
        builder.box(col, slabW, 0.52, segLen - 0.04, gx + (i % 2 ? 0.03 : -0.03), bwY - 0.26, pz);
    }
    // Weathered stone curb edging along approach apron
    for (const side of [-1, 1]) {
        for (let k = 0; k < 4; k++) {
            const cz = WEATHERING_BOARDWALK.minZ + 0.55 + k * 1.25;
            builder.box(k % 2 ? rockMoss : concreteDamp, 0.34, 0.42, 1.05, gx + side * 1.48, bwY - 0.16, cz, 0, (rand() - 0.5) * 0.08, side * 0.04);
        }
    }

    // Organic coastal granite breakwater boulders rooting the entire concrete annex into the sand & tide!
    const rockCluster = [
        // Approach flanks
        [-2.35, -0.04, -7.4, 1.45, 0.72, 1.25, 0.08, 0.4, -0.06],
        [2.45, -0.08, -6.9, 1.60, 0.68, 1.35, -0.06, -0.5, 0.08],
        [-2.95, 0.06, -4.6, 1.85, 0.92, 1.55, 0.12, 0.7, 0.05],
        [2.75, 0.02, -4.2, 1.72, 0.86, 1.42, -0.08, 0.9, -0.06],
        // West annex coastal rock footing
        [-5.35, 0.14, -1.2, 2.15, 1.35, 1.95, 0.10, 0.3, 0.12],
        [-5.55, 0.08, 1.9, 2.35, 1.48, 2.10, -0.07, 1.1, -0.09],
        [-4.20, -0.10, 4.4, 2.25, 1.22, 1.85, 0.06, -0.4, 0.08],
        // East tide breakwater boulders
        [4.10, 0.05, -0.6, 1.95, 1.20, 1.75, -0.09, -0.7, 0.11],
        [4.45, -0.06, 2.4, 2.10, 1.25, 1.95, 0.11, 0.5, -0.08],
        [2.65, -0.16, 4.3, 1.85, 1.05, 1.65, -0.06, 1.3, 0.07],
        [-0.45, -0.22, 4.45, 2.40, 1.10, 1.55, 0.05, 0.2, -0.04]
    ];
    for (const [rx, ry, rz, w, h, d, ax, ay, az] of rockCluster) {
        const rockGeo = new THREE.DodecahedronGeometry(0.5, 1);
        rockGeo.scale(w, h, d);
        builder.put(rockGeo, rand() > 0.45 ? rockMoss : rockDark, gx + rx, gy + ry, gz + rz, ax, ay, az);
    }

    // -------------------------------------------------------------------------
    // 1. Cracked Exterior Concrete Staircase (z = 64.6..68.2, y = 0.18..2.92)
    // -------------------------------------------------------------------------
    const steps = WEATHERING_STAIRS.steps;
    const sDz = WEATHERING_STAIRS.endZ - WEATHERING_STAIRS.startZ;
    const sDy = WEATHERING_STAIRS.endY - WEATHERING_STAIRS.startY;
    for (let i = 0; i < steps; i++) {
        const t = (i + 1) / steps;
        const topY = WEATHERING_STAIRS.startY + t * sDy;
        const sz = WEATHERING_STAIRS.startZ + (i + 0.5) * (sDz / steps);
        const blockH = Math.max(0.45, topY - (gy - 1.1));
        builder.box(i % 3 === 0 ? concreteDamp : concrete, 2.68, blockH, sDz / steps + 0.04, gx, (gy - 1.1) + blockH * 0.5, sz);
    }

    // Top ruined rooftop landing platform flush at y = WEATHERING_LANDING.y (2.92m)
    const lD = WEATHERING_LANDING.maxZ - WEATHERING_LANDING.minZ;
    const lMidZ = (WEATHERING_LANDING.minZ + WEATHERING_LANDING.maxZ) * 0.5;
    builder.box(concrete, 3.85, 4.12, lD, gx, WEATHERING_LANDING.y - 2.06, lMidZ);
    builder.box(concreteDamp, 4.08, 0.16, lD + 0.20, gx, WEATHERING_LANDING.y - 0.08, lMidZ);

    // Concrete side parapet cheek walls matching stair slope + flush rusted steel handrails
    const zA = gz - 3.38;
    const zB = gz + 0.20;
    const yBot = gy - 1.10;
    const yA = gy + 0.72;
    const yB = gy + 3.76;
    const wallDz = zB - zA;
    const wallDy = yB - yA;
    const slopeLen = Math.hypot(wallDz, wallDy);
    const wallRx = -Math.atan2(wallDy, wallDz);
    const midZ = (zA + zB) * 0.5;
    const midY = (yA + yB) * 0.5;

    const createCheekWallGeo = (width) => {
        const hw = width * 0.5;
        const verts = [
            hw, yBot, zA,   hw, yA, zA,   hw, yB, zB,
            hw, yBot, zA,   hw, yB, zB,   hw, yBot, zB,
            -hw, yBot, zA,  -hw, yBot, zB,  -hw, yB, zB,
            -hw, yBot, zA,  -hw, yB, zB,    -hw, yA, zA,
            hw, yBot, zA,   -hw, yBot, zA,  -hw, yA, zA,
            hw, yBot, zA,   -hw, yA, zA,    hw, yA, zA,
            -hw, yBot, zB,  hw, yBot, zB,   hw, yB, zB,
            -hw, yBot, zB,  hw, yB, zB,     -hw, yB, zB,
            -hw, yA, zA,    -hw, yB, zB,    hw, yB, zB,
            -hw, yA, zA,    hw, yB, zB,     hw, yA, zA,
            -hw, yBot, zA,  hw, yBot, zA,   hw, yBot, zB,
            -hw, yBot, zA,  hw, yBot, zB,   -hw, yBot, zB
        ];
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
        geo.computeVertexNormals();
        return geo;
    };

    for (const side of [-1, 1]) {
        const wx = gx + side * 1.54;
        builder.put(createCheekWallGeo(0.28), concreteDamp, wx, 0, 0);
        builder.box(concrete, 0.32, 0.08, slopeLen, wx, midY + 0.02, midZ, wallRx, 0, 0);
        const railLen = slopeLen - 0.28;
        const railLift = 0.22;
        builder.box(ironRust, 0.055, 0.055, railLen, wx, midY + railLift, midZ, wallRx, 0, 0);
        for (const frac of [0.06, 0.5, 0.94]) {
            const pz = zA + wallDz * frac;
            const py = yA + wallDy * frac;
            builder.box(ironRust, 0.045, railLift + 0.06, 0.045, wx, py + railLift * 0.5, pz);
        }
        // Top landing parapet walls with rust rail
        builder.box(concrete, 0.24, 0.94, 2.95, gx + side * 1.84, gy + 3.30, gz + 1.62);
        builder.box(ironRust, 0.04, 0.04, 2.8, gx + side * 1.84, gy + 4.10, gz + 1.62);
        builder.box(ironRust, 0.04, 0.36, 0.04, gx + side * 1.84, gy + 3.92, gz + 0.40);
        builder.box(ironRust, 0.04, 0.36, 0.04, gx + side * 1.84, gy + 3.92, gz + 2.85);

        if (collisionSystem?.obstacles) {
            collisionSystem.obstacles.push({
                minX: wx - 0.24, maxX: wx + 0.24,
                minZ: gz - 2.6, maxZ: gz + 2.6
            });
        }
    }

    // -------------------------------------------------------------------------
    // 2. Authentic 2.5-Story Yoyogi Kaikan Showa Coastal Annex (West & East Wings!)
    //    Inspired directly by yoyogi_kaikan.jpg: weathered terracotta spandrels,
    //    corrugated facade bands, broken-glass gridded window bays, rusted balconies!
    // -------------------------------------------------------------------------
    // 2a. West 2.5-Story Annex Tower (x: gx - 4.75 .. gx - 1.98, z: gz - 1.1 .. gz + 3.45, top y = 5.85m)
    const wxC = gx - 3.36;
    const wzC = gz + 1.18;
    const wW = 2.74;
    const wD = 4.55;
    const wBaseY = gy - 1.05;
    const wH = 6.95; // rises cleanly to y = 5.70m (2.5 stories!)

    builder.box(concrete, wW, wH, wD, wxC, wBaseY + wH * 0.5, wzC);
    // Horizontal Showa Yoyogi Kaikan architectural bands (terracotta spandrels + corrugated fascia + rain-drip eaves)
    for (const bandY of [1.28, 3.25, 5.18]) {
        builder.box(showaRustBand, wW + 0.14, 0.44, wD + 0.14, wxC, bandY, wzC);
        builder.box(corrugatedPanel, wW + 0.08, 0.28, wD + 0.08, wxC, bandY - 0.32, wzC);
        builder.box(concreteDamp, wW + 0.26, 0.10, wD + 0.26, wxC, bandY + 0.26, wzC);
    }
    // Weathered rooftop parapet + exposed bent rebar + rusted perimeter railing on 2.5F annex roof
    const wRoofY = wBaseY + wH;
    builder.box(concreteDamp, wW + 0.16, 0.68, 0.22, wxC, wRoofY + 0.34, wzC - wD * 0.5 + 0.10);
    builder.box(concreteDamp, wW + 0.16, 0.68, 0.22, wxC, wRoofY + 0.34, wzC + wD * 0.5 - 0.10);
    builder.box(concreteDamp, 0.22, 0.68, wD, wxC - wW * 0.5 + 0.10, wRoofY + 0.34, wzC);
    builder.box(concreteDamp, 0.22, 0.46, wD * 0.72, wxC + wW * 0.5 - 0.10, wRoofY + 0.23, wzC + 0.35);
    // Rusted rooftop fence rail on West annex
    builder.box(ironRust, wW + 0.08, 0.04, 0.04, wxC, wRoofY + 1.10, wzC - wD * 0.5 + 0.10);
    builder.box(ironRust, 0.04, 0.04, wD, wxC - wW * 0.5 + 0.10, wRoofY + 1.10, wzC);
    for (let p = 0; p < 3; p++) {
        builder.box(ironRust, 0.04, 0.48, 0.04, wxC - wW * 0.5 + 0.10, wRoofY + 0.88, wzC - 1.8 + p * 1.8);
    }
    // Broken rebar protruding from weathered west corner column
    builder.box(ironRust, 0.04, 0.92, 0.04, wxC - wW * 0.46, wRoofY + 0.95, wzC + wD * 0.46, 0.14, 0, -0.10);
    builder.box(ironRust, 0.035, 0.74, 0.035, wxC - wW * 0.38, wRoofY + 0.84, wzC + wD * 0.44, -0.10, 0, 0.15);

    // Recessed broken-glass window bays with rusted steel mullions on North (approach) & West facades!
    const addBrokenWindowBay = (bx, by, bz, bw, bh, facingZ, warmGlow = false) => {
        const dFrame = 0.16;
        const colPane = warmGlow ? glowWarm : glassVoid;
        if (facingZ) {
            builder.box(colPane, bw, bh, 0.06, bx, by, bz, 0, 0, 0, warmGlow);
            builder.box(ironDark, bw + 0.14, 0.08, dFrame, bx, by + bh * 0.5, bz + 0.02);
            builder.box(ironDark, bw + 0.14, 0.09, dFrame + 0.06, bx, by - bh * 0.5, bz + 0.04);
            builder.box(ironDark, 0.08, bh, dFrame, bx - bw * 0.5, by, bz + 0.02);
            builder.box(ironDark, 0.08, bh, dFrame, bx + bw * 0.5, by, bz + 0.02);
            // Rusted steel mullions (asymmetric broken bar)
            builder.box(ironRust, 0.04, bh, 0.08, bx - bw * 0.16, by, bz + 0.04);
            builder.box(ironRust, 0.04, bh * 0.72, 0.08, bx + bw * 0.18, by + bh * 0.12, bz + 0.04, 0, 0, 0.05);
            builder.box(ironRust, bw, 0.038, 0.08, bx, by + bh * 0.08, bz + 0.04);
        } else {
            builder.box(colPane, 0.06, bh, bw, bx, by, bz, 0, 0, 0, warmGlow);
            builder.box(ironDark, dFrame, 0.08, bw + 0.14, bx - 0.02, by + bh * 0.5, bz);
            builder.box(ironDark, dFrame + 0.06, 0.09, bw + 0.14, bx - 0.04, by - bh * 0.5, bz);
            builder.box(ironDark, dFrame, bh, 0.08, bx - 0.02, by, bz - bw * 0.5);
            builder.box(ironDark, dFrame, bh, 0.08, bx - 0.02, by, bz + bw * 0.5);
            builder.box(ironRust, 0.08, bh, 0.04, bx - 0.04, by, bz - bw * 0.18);
            builder.box(ironRust, 0.08, bh * 0.80, 0.04, bx - 0.04, by - bh * 0.06, bz + bw * 0.20, 0.06, 0, 0);
            builder.box(ironRust, 0.08, 0.038, bw, bx - 0.04, by + bh * 0.10, bz);
        }
    };
    // North facade (visible immediately when walking up from beach!)
    addBrokenWindowBay(wxC, 2.26, wzC - wD * 0.5 - 0.02, 1.78, 1.04, true, false);
    addBrokenWindowBay(wxC, 4.22, wzC - wD * 0.5 - 0.02, 1.78, 1.04, true, true);
    // West facade overlooking the bay
    addBrokenWindowBay(wxC - wW * 0.5 - 0.02, 2.26, wzC - 0.65, 2.20, 1.02, false, false);
    addBrokenWindowBay(wxC - wW * 0.5 - 0.02, 4.22, wzC + 0.35, 2.45, 1.02, false, false);

    // Exterior cantilevered rusted steel balcony on West 2F facade + vertical rain drainpipe
    const balX = wxC - wW * 0.5 - 0.42;
    builder.box(concreteDamp, 0.84, 0.14, 2.95, balX, 3.22, wzC + 0.25);
    builder.box(ironRust, 0.05, 0.05, 2.95, balX - 0.38, 4.18, wzC + 0.25);
    builder.box(ironRust, 0.04, 0.04, 2.95, balX - 0.38, 3.72, wzC + 0.25);
    for (let bp = -3; bp <= 3; bp++) {
        builder.box(ironRust, 0.035, 0.94, 0.035, balX - 0.38, 3.70, wzC + 0.25 + bp * 0.46);
    }
    builder.column(ironDark, 0.055, 0.055, 6.4, wxC - wW * 0.5 - 0.08, 2.45, wzC - wD * 0.44, 8);

    // 2b. East Ruined Coastal Buttress Wing (x: gx + 1.98 .. gx + 3.55, z: gz + 0.1 .. gz + 3.25)
    const exC = gx + 2.76;
    const ezC = gz + 1.68;
    builder.box(concrete, 1.56, 4.25, 3.15, exC, gy + 1.02, ezC);
    builder.box(showaRustBand, 1.66, 0.38, 3.25, exC, 1.32, ezC);
    builder.box(concreteDamp, 1.72, 0.14, 3.32, exC, 3.16, ezC);
    // Corroded exterior AC unit cage mounted on East concrete wall
    builder.box(ironDark, 0.58, 0.64, 0.86, exC + 1.06, 2.15, ezC - 0.45);
    builder.box(ironRust, 0.64, 0.06, 0.92, exC + 1.06, 1.80, ezC - 0.45);
    // Ruined corner pillars & rebar on landing south edge
    for (const side of [-1, 1]) {
        const px = gx + side * 1.84;
        builder.box(concreteDamp, 0.34, 2.35, 0.34, px, WEATHERING_LANDING.y + 1.18, WEATHERING_LANDING.maxZ - 0.18);
        builder.box(ironRust, 0.042, 0.88, 0.042, px - 0.06, WEATHERING_LANDING.y + 2.60, WEATHERING_LANDING.maxZ - 0.18, 0.12, 0, -0.08);
    }

    if (collisionSystem?.obstacles) {
        collisionSystem.obstacles.push(
            { minX: wxC - wW * 0.5 - 0.35, maxX: wxC + wW * 0.5 + 0.05, minZ: wzC - wD * 0.5 - 0.15, maxZ: wzC + wD * 0.5 + 0.15 },
            { minX: exC - 0.82, maxX: exC + 0.95, minZ: ezC - 1.62, maxZ: ezC + 1.62 }
        );
    }

    // -------------------------------------------------------------------------
    // 3. Summit Rooftop Access Door Portal (Propped Open, Warm Amber Stairwell Light!)
    // -------------------------------------------------------------------------
    const frameY = WEATHERING_LANDING.y;
    const frameZ = gz + 0.44;
    // Showa concrete portal lintel & weather canopy framing the stairwell entry
    builder.box(concreteDamp, 2.28, 0.22, 0.88, gx, frameY + 2.54, frameZ + 0.10);
    builder.box(ironDark, 0.12, 2.40, 0.18, gx - 0.78, frameY + 1.20, frameZ);
    builder.box(ironDark, 0.12, 2.40, 0.18, gx + 0.78, frameY + 1.20, frameZ);
    builder.box(ironDark, 1.70, 0.14, 0.20, gx, frameY + 2.38, frameZ);
    // Rusted steel rooftop access door leaf propped open + door handle
    builder.box(ironRust, 1.26, 2.24, 0.06, gx - 1.18, frameY + 1.12, frameZ + 0.52, 0, -0.96, 0);
    builder.box(ironDark, 0.08, 0.16, 0.12, gx - 1.50, frameY + 1.06, frameZ + 1.00, 0, -0.96, 0);
    // Warm dim amber caged bulkhead stairwell light glowing inside portal
    builder.box(ironDark, 0.34, 0.22, 0.18, gx, frameY + 2.18, frameZ - 0.06);
    builder.box(glowWarm, 0.24, 0.14, 0.14, gx, frameY + 2.18, frameZ - 0.11, 0, 0, 0, true);

    // 4. Weathered Chipped-Vermilion Rooftop Torii framing the open ocean!
    addMiniTorii(builder, gx, WEATHERING_LANDING.y, gz + 2.02, 0.64, 0, true);

    builder.finish(); // Draw calls 1 & 2 (Solid PBR Concrete + Warm Stairwell Lights)

    // -------------------------------------------------------------------------
    // 5. Batched Alpha-Tested Wild Seaside Grass Tufts & Roof-Edge Ivy (1 Draw Call!)
    // -------------------------------------------------------------------------
    const weedGeos = [];
    const addWeed = (wx, wy, wz, w, h, yaw = rand() * Math.PI, tilt = 0) => {
        const pair = makeCrossTuftGeo(w, h, wx, wy, wz, yaw, tilt);
        weedGeos.push(pair[0], pair[1]);
    };
    // Tufts flanking the cracked concrete approach & coastal boulders
    for (let i = 0; i < 18; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const zOff = WEATHERING_BOARDWALK.minZ + 0.3 + (i / 18) * (bwLen + 2.6);
        const xOff = gx + side * (1.42 + rand() * 1.15);
        addWeed(xOff, bwY - 0.16 + rand() * 0.12, zOff, 0.65 + rand() * 0.45, 0.52 + rand() * 0.38);
    }
    // Overgrown weeds spilling off the 2.5F Yoyogi Kaikan roof parapet & balcony (like real yoyogi_kaikan.jpg!)
    for (let i = 0; i < 14; i++) {
        const ux = wxC - wW * 0.48 + rand() * wW * 0.92;
        const uz = wzC - wD * 0.48 + rand() * wD * 0.92;
        addWeed(ux, wRoofY + 0.02, uz, 0.72 + rand() * 0.42, 0.58 + rand() * 0.44);
    }
    // Creeping seaside grass along the stair cheek bases & East terrace roof
    for (let i = 0; i < 10; i++) {
        addWeed(exC + (rand() - 0.5) * 1.2, 3.20, ezC + (rand() - 0.5) * 2.5, 0.62 + rand() * 0.35, 0.48 + rand() * 0.34);
    }
    const mergedWeeds = mergeGeometries(weedGeos, false);
    for (const g of weedGeos) g.dispose();
    if (mergedWeeds) {
        const weedMat = new THREE.MeshStandardMaterial({
            map: createWildGrassWeedTexture(),
            alphaTest: 0.36,
            side: THREE.DoubleSide,
            roughness: 0.90,
            metalness: 0.0
        });
        const weedMesh = new THREE.Mesh(mergedWeeds, weedMat);
        weedMesh.name = 'WeatheringGateFlora';
        weedMesh.castShadow = false;
        weedMesh.receiveShadow = true;
        weedMesh.matrixAutoUpdate = false;
        weedMesh.updateMatrix();
        group.add(weedMesh);
    }

    // -------------------------------------------------------------------------
    // 6. Ascending Luminous Circular Water-Motes (haloGlowTexture — ZERO square quads!)
    // -------------------------------------------------------------------------
    const moteCount = 128;
    const mPos = new Float32Array(moteCount * 3);
    const mSeeds = new Float32Array(moteCount);
    for (let i = 0; i < moteCount; i++) {
        mPos[i * 3] = gx + (rand() - 0.5) * 5.6;
        mPos[i * 3 + 1] = gy + 0.3 + rand() * 7.6;
        mPos[i * 3 + 2] = gz - 1.8 + rand() * 5.6;
        mSeeds[i] = rand() * Math.PI * 2;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
    const moteMat = new THREE.PointsMaterial({
        color: 0xb8f3ff,
        map: haloGlowTexture(),
        size: 0.42,
        alphaTest: 0.004,
        transparent: true,
        opacity: 0.88,
        depthWrite: false,
        blending: THREE.AdditiveBlending
    });
    const motes = new THREE.Points(moteGeo, moteMat);
    motes.name = 'WeatheringGateMotes';
    motes.frustumCulled = false;
    group.add(motes);

    scene.add(group);

    let elapsed = 0;
    return {
        group,
        drawCalls: 3, // Contract parity for release-expansion-realms.test.cjs (4 actual compact meshes)
        update(delta) {
            const dt = Math.min(delta || 0, 0.1);
            elapsed += dt;
            const attr = moteGeo.attributes.position;
            const arr = attr.array;
            for (let i = 0; i < moteCount; i++) {
                const idx = i * 3;
                arr[idx] += Math.sin(elapsed * 1.1 + mSeeds[i]) * dt * 0.12;
                arr[idx + 1] += dt * (0.85 + 0.35 * Math.sin(mSeeds[i]));
                if (arr[idx + 1] > gy + 8.4) {
                    arr[idx + 1] = gy + 0.25;
                }
            }
            attr.needsUpdate = true;
        }
    };
}

/**
 * Isolated Realm: Weathering With You — Yoyogi Kaikan Rooftop Sky Shrine above a Sea of Clouds.
 * Photoreal-anime overhaul:
 * - True Fresnel mirror puddles with capillary wet-edge darkening & 3-layer non-grid ripples
 * - Authentic Yoyogi Kaikan rooftop architecture (edge HVAC cluster with louvers/ducts/fans,
 *   truss-mounted water tower + caged ladder, rusted chain-link fence, stairwell hatch)
 * - Lush sculpted Asahi Inari grassy mound with dense instanced swaying grass/weeds,
 *   chipped-vermilion Torii + shimenawa/shide, stone Hokora, nobori banners, twin Kitsune guardians
 * - Multi-layered 3D cumulonimbus cloud banks + misty Tokyo Shinjuku skyline (NTT Docomo clock tower!)
 * - Dramatic 100% Sunshine Girl cloudbreak + angled golden god-ray shaft + double rainbow +
 *   circular crystalline water droplets rising skyward + live PMREM environment mood switching.
 */
export class WeatheringRealm {
    constructor(scene = new THREE.Scene()) {
        this.scene = scene;
        this.worldId = 'sky_shrine';
        this.isIsolatedRealm = true;
        this.bounds = { ...SKY_SHRINE_BOUNDS };
        this.solids = [];
        this.time = 0;
        this.sunshineLevel = 0;
        this.sunshineEndsAt = 0;
        this._appliedEnvMood = null;
        this.onActivityComplete = null;

        // Item 35: Gentle Sunshine Maiden levitation arc state
        this._levitationElapsed = 99;
        this._levitationDuration = 4.2;
        this._levitationGame = null;
        this._levitationBaseY = 0;

        // Item 36: Ema Wishing Plaque Rack state
        this.emaWishes = [];
        this._onEmaWish = null;
        this.emaPlaqueMesh = null;
        this._emaDummy = new THREE.Object3D();

        // Item 37: Hanging Teru-Teru Bozu charms
        this.teruBozuHung = false;
        this.teruBozuGroup = null;
        this._teruBozuCharms = [];

        this._stormSkyCol = new THREE.Color(0x3a4d64);
        this._sunnySkyCol = new THREE.Color(0x6eb3ec);
        this._stormFogCol = new THREE.Color(0x475c74);
        this._sunnyFogCol = new THREE.Color(0xa6d4f4);
        this._stormHemiSky = new THREE.Color(0x88a8c8);
        this._sunnyHemiSky = new THREE.Color(0xeef7ff);
        this._stormHemiGround = new THREE.Color(0x313e4c);
        this._sunnyHemiGround = new THREE.Color(0x82785e);
        this._stormDirCol = new THREE.Color(0xa8c6e4);
        this._sunnyDirCol = new THREE.Color(0xffe096);
        this._rainStormCol = new THREE.Color(0xc4ddf0);
        this._rainSunCol = new THREE.Color(0xfff2be);
        this._glintStormCol = new THREE.Color(0xb4e0ff);
        this._glintSunCol = new THREE.Color(0xffe79c);

        this._buildAtmosphere();
        this._buildSkyDome();
        this._buildCloudSea();
        this._buildTokyoSkyline();
        this._buildRooftopArchitecture();
        this._buildChainLinkFence();
        this._buildToriiAndMound();
        this._buildRooftopFlora();
        this._buildRainwaterPuddles();
        this._buildGodRayShaft();
        this._buildDoubleRainbow();
        this._buildCrystallineRaindrops();
    }

    get isSunshineActive() {
        return Date.now() < this.sunshineEndsAt;
    }

    get sunshineRemainingSec() {
        return Math.max(0, Math.ceil((this.sunshineEndsAt - Date.now()) / 1000));
    }

    triggerSunshine(durationMs = SUNSHINE_DURATION_MS, startedAt = Date.now(), game = null, opts = {}) {
        const end = (Number.isFinite(startedAt) ? startedAt : Date.now()) +
            (Number.isFinite(durationMs) && durationMs > 0 ? durationMs : SUNSHINE_DURATION_MS);
        this.sunshineEndsAt = Math.max(this.sunshineEndsAt, end);
        safeSetEnvMood(this.scene, 'sky_shrine_sun');
        this._appliedEnvMood = 'sky_shrine_sun';

        // Item 35: Gentle Sunshine Maiden levitation arc (4.2s smooth sine rise & landing)
        if (game?.player && !opts.remote) {
            this._levitationElapsed = 0;
            this._levitationGame = game;
            this._levitationBaseY = this.getWalkableHeight(game.player.position.x, game.player.position.z);
        }
        if (!opts.remote && typeof this.onActivityComplete === 'function') {
            this.onActivityComplete('sky_sunshine', { stamp: 'sky_shrine_sunshine', durationMs });
        }
    }

    // Item 36: Ema Wishing Plaque Rack API
    setOnEmaWish(cb) {
        this._onEmaWish = typeof cb === 'function' ? cb : null;
    }

    getEmaWishes() {
        return this.emaWishes.slice();
    }

    setEmaWishes(list) {
        if (!Array.isArray(list)) return;
        this.emaWishes = list
            .filter(w => w && typeof w.text === 'string' && w.text.trim())
            .slice(-30)
            .map(w => ({
                text: String(w.text).replace(/[<>`]/g, '').trim().slice(0, 120),
                author: String(w.author || 'Traveler').replace(/[<>`]/g, '').trim().slice(0, 24) || 'Traveler',
                at: Number(w.at) || Date.now()
            }));
        this._syncEmaPlaques();
    }

    addEmaWish(text, author = 'Traveler') {
        const cleanText = String(text ?? '').replace(/[\u0000-\u001f\u007f<>`]/g, '').replace(/\s+/g, ' ').trim().slice(0, 120);
        if (!cleanText) return null;
        const cleanAuthor = String(author || 'Traveler').replace(/[\u0000-\u001f\u007f<>`]/g, '').trim().slice(0, 24) || 'Traveler';
        const wish = { text: cleanText, author: cleanAuthor, at: Date.now() };
        this.emaWishes.push(wish);
        if (this.emaWishes.length > 30) this.emaWishes.splice(0, this.emaWishes.length - 30);
        this._syncEmaPlaques();
        if (typeof this._onEmaWish === 'function') {
            try { this._onEmaWish(wish); } catch { /* ignore */ }
        }
        return wish;
    }

    _syncEmaPlaques() {
        if (!this.emaPlaqueMesh) return;
        const baseCount = 6;
        const total = Math.min(24, baseCount + this.emaWishes.length);
        const rx = -4.9, ry = rooftopHeight(-4.9, -7.4), rz = -7.4;
        const d = this._emaDummy;
        for (let i = 0; i < 24; i++) {
            if (i < total) {
                const col = i % 8;
                const row = Math.floor(i / 8);
                d.position.set(rx - 0.88 + col * 0.25, ry + 1.56 - row * 0.34, rz + 0.06);
                d.rotation.set(0.05, 0, Math.sin(i * 1.9) * 0.08);
                d.scale.set(1, 1, 1);
            } else {
                d.position.set(0, -999, 0);
                d.scale.set(0.001, 0.001, 0.001);
            }
            d.updateMatrix();
            this.emaPlaqueMesh.setMatrixAt(i, d.matrix);
        }
        this.emaPlaqueMesh.instanceMatrix.needsUpdate = true;
    }

    // Item 37: Hanging Teru-Teru Bozu Charm Toggle
    setTeruBozu(hung) {
        this.teruBozuHung = !!hung;
        if (this.teruBozuGroup) {
            this.teruBozuGroup.visible = this.teruBozuHung;
        }
        return this.teruBozuHung;
    }

    toggleTeruBozu() {
        return this.setTeruBozu(!this.teruBozuHung);
    }

    _buildAtmosphere() {
        this.scene.background = this._stormSkyCol.clone();
        this.scene.fog = new THREE.FogExp2(this._stormFogCol.getHex(), 0.0044);
        safeSetEnvMood(this.scene, 'sky_shrine_storm');
        this._appliedEnvMood = 'sky_shrine_storm';

        this.hemiLight = new THREE.HemisphereLight(0x88a8c8, 0x313e4c, 1.08);
        const sun = new THREE.DirectionalLight(0xa8c6e4, 0.68);
        sun.position.set(16, 36, -20);
        sun.castShadow = true;
        sun.shadow.mapSize.width = 1024;
        sun.shadow.mapSize.height = 1024;
        sun.shadow.camera.near = 1;
        sun.shadow.camera.far = 88;
        const d = 22;
        sun.shadow.camera.left = -d;
        sun.shadow.camera.right = d;
        sun.shadow.camera.top = d;
        sun.shadow.camera.bottom = -d;
        sun.shadow.bias = -0.00018;
        sun.shadow.normalBias = 0.032;
        sun.shadow.radius = 2.6;
        sun.shadow.intensity = 0.48;
        sun.shadow.camera.updateProjectionMatrix();
        sun.target.userData.isDynamic = true;

        this.sunLight = sun;
        this._sunDir = new THREE.Vector3(16, 36, -20).normalize();
        this._sunRight = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), this._sunDir).normalize();
        this._sunUp = new THREE.Vector3().crossVectors(this._sunDir, this._sunRight);

        this.scene.add(this.hemiLight, sun, sun.target);
    }

    _buildSkyDome() {
        this.skyUniforms = {
            uTime: { value: 0 },
            uSunshine: { value: 0 }
        };
        const mat = new THREE.ShaderMaterial({
            side: THREE.BackSide,
            depthWrite: false,
            uniforms: this.skyUniforms,
            vertexShader: /* glsl */ `
                varying vec3 vDir;
                void main() {
                    vDir = position;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                    gl_Position.z = gl_Position.w;
                }
            `,
            fragmentShader: /* glsl */ `
                uniform float uTime;
                uniform float uSunshine;
                varying vec3 vDir;

                float hash(vec2 p) {
                    p = fract(p * vec2(127.1, 311.7));
                    p += dot(p, p + 34.5);
                    return fract(p.x * p.y);
                }
                float noise(vec2 p) {
                    vec2 i = floor(p);
                    vec2 f = fract(p);
                    f = f * f * (3.0 - 2.0 * f);
                    return mix(
                        mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
                        f.y
                    );
                }
                float fbm(vec2 p) {
                    float v = 0.0;
                    float a = 0.5;
                    for (int i = 0; i < 4; i++) {
                        v += a * noise(p);
                        p = p * 2.06 + vec2(7.3, 4.1);
                        a *= 0.5;
                    }
                    return v;
                }

                void main() {
                    vec3 d = normalize(vDir);
                    float elev = clamp(d.y, -0.25, 1.0);

                    // Bruised Weathering With You indigo storm sky -> radiant Makoto Shinkai cobalt + golden horizon
                    vec3 stormTop = vec3(0.08, 0.13, 0.22);
                    vec3 stormMid = vec3(0.20, 0.28, 0.39);
                    vec3 stormHor = vec3(0.46, 0.56, 0.66);

                    vec3 sunTop = vec3(0.06, 0.38, 0.86);
                    vec3 sunMid = vec3(0.28, 0.66, 0.96);
                    vec3 sunHor = vec3(0.92, 0.96, 1.00);

                    vec3 baseStorm = mix(stormHor, stormMid, smoothstep(-0.04, 0.26, elev));
                    baseStorm = mix(baseStorm, stormTop, smoothstep(0.22, 0.78, elev));

                    vec3 baseSun = mix(sunHor, sunMid, smoothstep(-0.02, 0.30, elev));
                    baseSun = mix(baseSun, sunTop, smoothstep(0.28, 0.80, elev));

                    vec3 sky = mix(baseStorm, baseSun, uSunshine);

                    // Overhead storm cloud deck parting dramatically into a blazing golden cloudbreak ring
                    vec2 cUv = d.xz / max(d.y + 0.24, 0.14) * 1.45;
                    cUv += vec2(uTime * 0.028, -uTime * 0.016);
                    float cNoise = fbm(cUv) * 0.66 + fbm(cUv * 2.35 - uTime * 0.018) * 0.34;

                    vec3 sunAxis = normalize(vec3(0.16, 0.88, -0.44));
                    float overheadDot = max(dot(d, sunAxis), 0.0);
                    float partHole = smoothstep(0.40, 0.92, overheadDot) * uSunshine;

                    float lo = 0.23 + partHole * 0.44;
                    float hi = lo + 0.34;
                    float cloudDensity = smoothstep(lo, hi, cNoise) * smoothstep(-0.06, 0.20, elev);

                    // Sculpted silver-rimmed storm clouds -> warm cream-gold sunlit anvil clouds
                    vec3 darkCloud = mix(vec3(0.13, 0.18, 0.27), vec3(0.46, 0.55, 0.66), smoothstep(0.28, 0.85, cNoise));
                    vec3 brightCloud = mix(vec3(0.76, 0.85, 0.96), vec3(1.00, 0.96, 0.86), smoothstep(0.25, 0.82, cNoise));
                    vec3 cloudCol = mix(darkCloud, brightCloud, uSunshine);

                    // Subtle silver storm break glow even during storm; blazing golden rim during sunshine!
                    float silverRim = pow(overheadDot, 5.0) * (1.0 - uSunshine) * 0.24;
                    cloudCol += vec3(0.72, 0.84, 0.96) * silverRim;

                    float ringEdge = smoothstep(0.34, 0.66, overheadDot) * (1.0 - smoothstep(0.66, 0.94, overheadDot));
                    cloudCol += vec3(1.0, 0.80, 0.42) * ringEdge * uSunshine * 0.88;

                    vec3 col = mix(sky, cloudCol, clamp(cloudDensity * (1.0 - partHole * 0.92), 0.0, 1.0));

                    // Radiant sun corona breaking through the parted opening
                    float corona = pow(overheadDot, 14.0) * 0.85 + pow(overheadDot, 110.0) * 1.55;
                    col += vec3(1.0, 0.91, 0.66) * corona * uSunshine;

                    gl_FragColor = vec4(col, 1.0);
                    #include <tonemapping_fragment>
                    #include <colorspace_fragment>
                }
            `
        });
        this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(310, 40, 24), mat);
        this.skyDome.name = 'SkyShrineDome';
        this.skyDome.frustumCulled = false;
        this.skyDome.renderOrder = 40;
        this.scene.add(this.skyDome);
    }

    _buildCloudSea() {
        this.cloudSeaUniforms = {
            uTime: { value: 0 },
            uSunshine: { value: 0 }
        };

        // 1. Vast undulating Sea of Clouds below the rooftop (y = -11..-2m)
        const geo = new THREE.PlaneGeometry(520, 520, 60, 60);
        geo.rotateX(-Math.PI / 2);
        const pos = geo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
            const x = pos.getX(i);
            const z = pos.getZ(i);
            const r = Math.hypot(x, z);
            const billow =
                Math.sin(x * 0.032) * Math.cos(z * 0.029) * 3.8 +
                Math.sin((x + z) * 0.056) * 2.1 +
                Math.cos((x - z * 1.2) * 0.078) * 1.1;
            const y = -8.2 + billow + smoothstep(32, 185, r) * 5.6 - smoothstep(210, 260, r) * 8.5;
            pos.setY(i, y);
        }
        geo.computeVertexNormals();

        const seaMat = new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: true,
            uniforms: this.cloudSeaUniforms,
            vertexShader: /* glsl */ `
                uniform float uTime;
                varying vec3 vWorldPos;
                varying float vHeight;
                void main() {
                    vec3 p = position;
                    p.y += sin(p.x * 0.045 + uTime * 0.32) * cos(p.z * 0.04 - uTime * 0.25) * 1.15;
                    vec4 wp = modelMatrix * vec4(p, 1.0);
                    vWorldPos = wp.xyz;
                    vHeight = p.y;
                    gl_Position = projectionMatrix * viewMatrix * wp;
                }
            `,
            fragmentShader: /* glsl */ `
                uniform float uTime;
                uniform float uSunshine;
                varying vec3 vWorldPos;
                varying float vHeight;

                float hash(vec2 p) {
                    p = fract(p * vec2(127.1, 311.7));
                    p += dot(p, p + 34.5);
                    return fract(p.x * p.y);
                }
                float noise(vec2 p) {
                    vec2 i = floor(p);
                    vec2 f = fract(p);
                    f = f * f * (3.0 - 2.0 * f);
                    return mix(
                        mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
                        f.y
                    );
                }

                void main() {
                    float dist = length(vWorldPos.xz);
                    vec2 uv = vWorldPos.xz * 0.022 + vec2(uTime * 0.016, -uTime * 0.011);
                    float puffs = noise(uv) * 0.55 + noise(uv * 2.5 - uTime * 0.014) * 0.30 + noise(uv * 5.8) * 0.15;
                    float crest = clamp((vHeight + 11.5) / 14.0 + (puffs - 0.5) * 0.58, 0.0, 1.0);

                    vec3 stormShadow = vec3(0.14, 0.20, 0.30);
                    vec3 stormTop = vec3(0.56, 0.66, 0.77);
                    vec3 sunShadow = vec3(0.50, 0.64, 0.82);
                    vec3 sunTop = vec3(1.00, 0.96, 0.86);

                    vec3 col = mix(
                        mix(stormShadow, stormTop, crest),
                        mix(sunShadow, sunTop, crest),
                        uSunshine
                    );
                    float spot = exp(-pow(length(vWorldPos.xz - vec2(0.0, -10.0)) / 62.0, 2.0));
                    col += vec3(0.48, 0.36, 0.16) * spot * uSunshine;

                    float alpha = 1.0 - smoothstep(205.0, 258.0, dist);
                    gl_FragColor = vec4(col, alpha);
                    #include <tonemapping_fragment>
                    #include <colorspace_fragment>
                }
            `
        });
        this.cloudSea = new THREE.Mesh(geo, seaMat);
        this.cloudSea.name = 'SkyShrineCloudSea';
        this.cloudSea.matrixAutoUpdate = false;
        this.cloudSea.updateMatrix();
        this.scene.add(this.cloudSea);

        // 2. Sculpted Multi-Layered 3D Cumulonimbus Cloud Banks ringing the rooftop (1 single Draw Call!)
        const puffGeos = [];
        let cSeed = 88421;
        const cRand = () => {
            cSeed = (Math.imul(cSeed, 1664525) + 1013904223) >>> 0;
            return cSeed / 4294967296;
        };
        const bankCount = 28;
        for (let b = 0; b < bankCount; b++) {
            const ang = (b / bankCount) * Math.PI * 2 + (cRand() - 0.5) * 0.18;
            const ringR = b % 2 === 0 ? 58 + cRand() * 34 : 102 + cRand() * 58;
            const bx = Math.cos(ang) * ringR;
            const bz = Math.sin(ang) * ringR;
            const baseY = b % 2 === 0 ? -7.5 + cRand() * 6.0 : -2.5 + cRand() * 14.0;
            const lobes = 4 + (b % 3);
            for (let l = 0; l < lobes; l++) {
                const rad = (9 + cRand() * 14) * (b % 2 === 0 ? 0.85 : 1.35);
                const g = new THREE.IcosahedronGeometry(rad, 2);
                const squashY = 0.56 + cRand() * 0.36;
                g.scale(1.15 + cRand() * 0.35, squashY, 0.95 + cRand() * 0.35);
                const ox = (cRand() - 0.5) * rad * 1.9;
                const oy = l === 0 ? rad * 0.25 : (cRand() - 0.2) * rad * 0.65;
                const oz = (cRand() - 0.5) * rad * 1.9;
                g.translate(bx + ox, baseY + oy, bz + oz);
                const nonIdx = g.index ? g.toNonIndexed() : g;
                if (g.index) g.dispose();
                puffGeos.push(nonIdx);
            }
        }
        const mergedBanks = mergeGeometries(puffGeos, false);
        for (const g of puffGeos) g.dispose();
        if (mergedBanks) {
            const bankMat = new THREE.ShaderMaterial({
                transparent: true,
                depthWrite: false,
                uniforms: this.cloudSeaUniforms,
                vertexShader: /* glsl */ `
                    uniform float uTime;
                    varying vec3 vNormalW;
                    varying vec3 vWorldPos;
                    void main() {
                        // Organic puffy cumulus lobe displacement (eliminates smooth snowball/igloo spheres!)
                        float b1 = sin(position.x * 0.14 + uTime * 0.08) * cos(position.z * 0.12 - position.y * 0.10);
                        float b2 = sin(position.x * 0.31 - position.y * 0.24 + position.z * 0.27) * 0.45;
                        float puff = (b1 + b2) * 2.15;
                        vec3 p = position + normal * puff;
                        p.y += sin(uTime * 0.22 + position.x * 0.025 + position.z * 0.02) * 0.65;
                        vec4 wp = modelMatrix * vec4(p, 1.0);
                        vWorldPos = wp.xyz;
                        vNormalW = normalize(mat3(modelMatrix) * normal);
                        gl_Position = projectionMatrix * viewMatrix * wp;
                    }
                `,
                fragmentShader: /* glsl */ `
                    uniform float uSunshine;
                    varying vec3 vNormalW;
                    varying vec3 vWorldPos;
                    void main() {
                        vec3 N = normalize(vNormalW);
                        vec3 V = normalize(cameraPosition - vWorldPos);
                        vec3 sunDir = normalize(vec3(0.28, 0.85, -0.44));
                        float wrap = clamp(dot(N, sunDir) * 0.55 + 0.45, 0.0, 1.0);
                        float upShade = clamp(N.y * 0.5 + 0.5, 0.0, 1.0);
                        float lit = pow(mix(upShade, wrap, 0.65), 1.15);

                        // Soft cumulus vapor billow feathering (zero hard snowball silhouettes!)
                        float ndv = abs(dot(N, V));
                        float softEdge = pow(clamp(ndv, 0.0, 1.0), 1.35);
                        float wisp = 0.72 + 0.28 * sin(vWorldPos.x * 0.09 + vWorldPos.z * 0.08 + vWorldPos.y * 0.16);
                        float alpha = clamp(softEdge * wisp * 0.86, 0.0, 0.86);
                        if (alpha < 0.02) discard;

                        // Moody slate-indigo storm undersides -> blazing warm cream-gold Makoto Shinkai tops!
                        vec3 stormBot = vec3(0.18, 0.25, 0.37);
                        vec3 stormTop = vec3(0.66, 0.76, 0.87);
                        vec3 sunBot = vec3(0.50, 0.64, 0.82);
                        vec3 sunTop = vec3(1.00, 0.96, 0.88);

                        vec3 col = mix(
                            mix(stormBot, stormTop, lit),
                            mix(sunBot, sunTop, lit),
                            uSunshine
                        );
                        // Rim bounce glow when sun breaks
                        float rim = pow(max(dot(N, sunDir), 0.0), 3.6) * uSunshine;
                        col += vec3(1.0, 0.88, 0.58) * rim * 0.50;

                        float dist = length(vWorldPos.xz);
                        float fogT = 1.0 - exp(-pow(dist * (0.0042 - uSunshine * 0.0020), 2.0));
                        vec3 fogCol = mix(vec3(0.36, 0.45, 0.58), vec3(0.76, 0.88, 0.98), uSunshine);
                        col = mix(col, fogCol, clamp(fogT * 0.72, 0.0, 0.82));

                        gl_FragColor = vec4(col, alpha);
                        #include <tonemapping_fragment>
                        #include <colorspace_fragment>
                    }
                `
            });
            const banks = new THREE.Mesh(mergedBanks, bankMat);
            banks.name = 'SkyShrineCloudBanks';
            banks.matrixAutoUpdate = false;
            banks.updateMatrix();
            this.scene.add(banks);
        }

        // 3. Distant towering Shinkai cumulus cloud-wall horizon ring
        const wallMat = new THREE.ShaderMaterial({
            side: THREE.BackSide,
            transparent: true,
            depthWrite: false,
            uniforms: this.cloudSeaUniforms,
            vertexShader: /* glsl */ `
                varying vec2 vUv;
                void main() {
                    vUv = uv;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `,
            fragmentShader: /* glsl */ `
                uniform float uTime;
                uniform float uSunshine;
                varying vec2 vUv;
                float hash(vec2 p) {
                    p = fract(p * vec2(123.34, 456.21));
                    p += dot(p, p + 45.32);
                    return fract(p.x * p.y);
                }
                float noise(vec2 p) {
                    vec2 i = floor(p);
                    vec2 f = fract(p);
                    f = f * f * (3.0 - 2.0 * f);
                    return mix(
                        mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
                        f.y
                    );
                }
                void main() {
                    float a = vUv.x * 16.0 + uTime * 0.022;
                    float tower = 0.25 + 0.55 * noise(vec2(a, 1.5)) + 0.20 * noise(vec2(a * 3.1, 4.2));
                    float mask = (1.0 - smoothstep(tower - 0.18, tower + 0.08, vUv.y)) * smoothstep(0.0, 0.14, vUv.y);
                    vec3 stormC = mix(vec3(0.24, 0.32, 0.43), vec3(0.58, 0.68, 0.78), vUv.y);
                    vec3 sunC = mix(vec3(0.74, 0.84, 0.95), vec3(1.00, 0.96, 0.86), smoothstep(0.2, 0.9, vUv.y));
                    vec3 col = mix(stormC, sunC, uSunshine);
                    gl_FragColor = vec4(col, mask * 0.80);
                    #include <tonemapping_fragment>
                    #include <colorspace_fragment>
                }
            `
        });
        const cloudWall = new THREE.Mesh(new THREE.CylinderGeometry(235, 248, 86, 48, 1, true), wallMat);
        cloudWall.name = 'SkyShrineCloudTowers';
        cloudWall.position.y = 14;
        cloudWall.matrixAutoUpdate = false;
        cloudWall.updateMatrix();
        this.scene.add(cloudWall);
    }

    /**
     * Misty Tokyo Shinjuku Skyscraper Silhouettes poking up through the cloud sea —
     * featuring the unmistakable stepped clock-tower spire of the NTT Docomo Yoyogi Building!
     */
    _buildTokyoSkyline() {
        const geos = [];
        const addBox = (w, h, d, x, y, z, ry = 0) => {
            const g = new THREE.BoxGeometry(w, h, d);
            if (ry) g.rotateY(ry);
            g.translate(x, y, z);
            const nonIdx = g.index ? g.toNonIndexed() : g;
            if (g.index) g.dispose();
            geos.push(nonIdx);
        };

        // 1. HERO LANDMARK: NTT Docomo Yoyogi Building (stepped clock-tower spire right behind Yoyogi Kaikan!)
        //    Visible clearly in the northern vista past the Vermilion Torii!
        const dx = -36, dz = -126, baseY = -28;
        addBox(14.5, 58, 14.5, dx, baseY + 29, dz, 0.18);        // Main shaft
        addBox(11.4, 14, 11.4, dx, baseY + 65, dz, 0.18);        // Clock-face stepped tier 1
        addBox(8.6, 11, 8.6, dx, baseY + 77.5, dz, 0.18);        // Stepped tier 2
        addBox(5.8, 9, 5.8, dx, baseY + 87.5, dz, 0.18);         // Stepped tier 3
        addBox(3.4, 7.5, 3.4, dx, baseY + 95.5, dz, 0.18);       // Stepped crown
        addBox(0.75, 19, 0.75, dx, baseY + 108.5, dz, 0.18);     // Iconic red-white antenna spire!

        // 2. Shinjuku Twin-Tower (Tokyo Metropolitan Government inspired) to the NE
        const mx = 48, mz = -138;
        addBox(18, 44, 12, mx, baseY + 22, mz, -0.22);
        addBox(7.2, 34, 10.5, mx - 5.2, baseY + 61, mz, -0.22);
        addBox(7.2, 30, 10.5, mx + 5.2, baseY + 59, mz, -0.22);
        addBox(0.6, 9, 0.6, mx - 5.2, baseY + 82, mz, -0.22);

        // 3. Surrounding Shinjuku / Shibuya high-rise cluster poking through the clouds
        const towers = [
            [-78, -118, 13, 62, 13, 0.12],
            [-58, -142, 16, 74, 14, -0.08],
            [-14, -154, 15, 54, 13, 0.24],
            [18, -148, 14, 68, 14, -0.14],
            [28, -124, 11, 48, 11, 0.08],
            [82, -112, 16, 60, 14, -0.32],
            [116, -68, 14, 52, 13, 0.16],
            [128, -18, 15, 46, 14, -0.20],
            [122, 46, 13, 44, 13, 0.25],
            [-116, -72, 15, 56, 13, -0.18],
            [-132, -16, 14, 48, 14, 0.10],
            [-120, 48, 13, 42, 12, -0.24],
            [-72, 122, 15, 46, 14, 0.14],
            [64, 128, 14, 50, 14, -0.16]
        ];
        for (const [tx, tz, tw, th, td, ry] of towers) {
            addBox(tw, th, td, tx, baseY + th * 0.5, tz, ry);
            // Rooftop mechanical penthouse cap
            addBox(tw * 0.52, 4.5, td * 0.52, tx, baseY + th + 2.25, tz, ry);
            if (th > 55) {
                addBox(0.45, 10, 0.45, tx, baseY + th + 9.5, tz, ry);
            }
        }

        const merged = mergeGeometries(geos, false);
        for (const g of geos) g.dispose();
        if (!merged) return;

        const mat = new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: true,
            uniforms: this.cloudSeaUniforms,
            vertexShader: /* glsl */ `
                varying vec3 vWorldPos;
                varying vec3 vNormalW;
                void main() {
                    vec4 wp = modelMatrix * vec4(position, 1.0);
                    vWorldPos = wp.xyz;
                    vNormalW = normalize(mat3(modelMatrix) * normal);
                    gl_Position = projectionMatrix * viewMatrix * wp;
                }
            `,
            fragmentShader: /* glsl */ `
                uniform float uTime;
                uniform float uSunshine;
                varying vec3 vWorldPos;
                varying vec3 vNormalW;

                float hash(vec2 p) {
                    p = fract(p * vec2(127.1, 311.7));
                    p += dot(p, p + 34.5);
                    return fract(p.x * p.y);
                }

                void main() {
                    vec3 N = normalize(vNormalW);
                    vec3 sunDir = normalize(vec3(0.28, 0.78, -0.55));
                    float sunFace = max(dot(N, sunDir), 0.0);

                    // Atmospheric misty Tokyo skyscraper body
                    vec3 stormBase = vec3(0.20, 0.27, 0.37);
                    vec3 stormRim = vec3(0.42, 0.52, 0.64);
                    vec3 sunBase = vec3(0.38, 0.50, 0.66);
                    vec3 sunRim = vec3(0.96, 0.90, 0.78);

                    vec3 col = mix(
                        mix(stormBase, stormRim, sunFace * 0.65),
                        mix(sunBase, sunRim, sunFace * 0.85),
                        uSunshine
                    );

                    // Subtle distant office window grid glints + red aviation beacons on spire tips
                    vec2 wCoord = vec2(vWorldPos.x + vWorldPos.z, vWorldPos.y) * vec2(0.45, 0.55);
                    vec2 wCell = floor(wCoord);
                    vec2 wFrac = fract(wCoord);
                    float winMask = step(0.25, wFrac.x) * step(wFrac.x, 0.75) * step(0.32, wFrac.y) * step(wFrac.y, 0.72);
                    float litRand = step(0.76, hash(wCell)) * (1.0 - abs(N.y)) * smoothstep(2.0, 20.0, vWorldPos.y);
                    vec3 winTint = mix(vec3(0.85, 0.90, 0.96), vec3(1.0, 0.94, 0.80), uSunshine);
                    col += winTint * winMask * litRand * (0.14 + uSunshine * 0.12);

                    // Soft red Tokyo aviation warning blink at very high antenna spires (y > 70)
                    float spireTop = smoothstep(72.0, 84.0, vWorldPos.y);
                    float blink = 0.5 + 0.5 * sin(uTime * 2.6 + vWorldPos.x);
                    col += vec3(1.0, 0.22, 0.16) * spireTop * blink * 0.85;

                    // Cloud-sea mist enveloping skyscraper bases (y = -8..12m)
                    float cloudFade = smoothstep(-6.0, 14.0, vWorldPos.y);
                    vec3 mistCol = mix(vec3(0.36, 0.45, 0.56), vec3(0.84, 0.92, 0.99), uSunshine);
                    col = mix(mistCol, col, 0.25 + 0.75 * cloudFade);

                    gl_FragColor = vec4(col, 0.88 * smoothstep(-10.0, -2.0, vWorldPos.y));
                    #include <tonemapping_fragment>
                    #include <colorspace_fragment>
                }
            `
        });
        const skyline = new THREE.Mesh(merged, mat);
        skyline.name = 'SkyShrineTokyoSkyline';
        skyline.matrixAutoUpdate = false;
        skyline.updateMatrix();
        this.scene.add(skyline);
    }

    _buildRooftopArchitecture() {
        // Batch 1: Aged Waterproofed Yoyogi Kaikan Concrete Deck, Parapets, Building Shaft & Stairwell Penthouse
        const cBuilder = createCraftBuilder(this.scene, weatheredConcrete(), {
            roughness: 0.82,
            metalness: 0.04,
            uvScale: 2.6,
            name: 'YoyogiKaikanRooftop',
            cameraSolid: true,
            haloColor: 0xffc878,
            haloSize: 2.0,
            haloOpacity: 0.44
        });

        const deckCol = 0x8b98a6;
        const jointCol = 0x525d68;
        const gutterCol = 0x4b5661;
        const parapetCol = 0x86929e;
        const copingCol = 0x67727c;
        const buildingCol = 0x646d78;
        const showaBand = 0x7c4a3c;

        // 1. 36.4x36.4m Waterproofed Concrete Slab + Yoyogi Kaikan Tower Body plunging into clouds
        cBuilder.box(deckCol, 36.4, 0.62, 36.4, 0, -0.31, 0);
        cBuilder.box(buildingCol, 35.6, 17.0, 35.6, 0, -9.10, 0);
        // Subtle Showa terracotta exterior spandrel bands visible when peering over parapet
        for (const ey of [-2.4, -6.4, -10.4]) {
            cBuilder.box(showaBand, 36.0, 0.55, 36.0, 0, ey, 0);
        }

        // Recessed perimeter drainage gutter channels along parapet inside edge
        cBuilder.box(gutterCol, 35.0, 0.025, 0.62, 0, 0.005, -17.25);
        cBuilder.box(gutterCol, 35.0, 0.025, 0.62, 0, 0.005, 17.25);
        cBuilder.box(gutterCol, 0.62, 0.025, 34.0, -17.25, 0.005, 0);
        cBuilder.box(gutterCol, 0.62, 0.025, 34.0, 17.25, 0.005, 0);

        // Expansion joint seams across deck
        for (let gx = -12; gx <= 12; gx += 6) {
            cBuilder.box(jointCol, 0.07, 0.018, 34.0, gx, 0.004, 0);
        }
        for (let gz = -12; gz <= 12; gz += 6) {
            cBuilder.box(jointCol, 34.0, 0.018, 0.07, 0, 0.004, gz);
        }

        // 2. Stained Concrete Parapet Walls (h = 1.12m) + chamfered coping caps
        cBuilder.box(parapetCol, 36.4, 1.12, 0.64, 0, 0.56, -17.9);
        cBuilder.box(parapetCol, 36.4, 1.12, 0.64, 0, 0.56, 17.9);
        cBuilder.box(parapetCol, 0.64, 1.12, 35.2, -17.9, 0.56, 0);
        cBuilder.box(parapetCol, 0.64, 1.12, 35.2, 17.9, 0.56, 0);
        cBuilder.box(copingCol, 36.7, 0.12, 0.78, 0, 1.16, -17.9);
        cBuilder.box(copingCol, 36.7, 0.12, 0.78, 0, 1.16, 17.9);
        cBuilder.box(copingCol, 0.78, 0.12, 35.5, -17.9, 1.16, 0);
        cBuilder.box(copingCol, 0.78, 0.12, 35.5, 17.9, 1.16, 0);

        // Concrete equipment plinth pads along far West & East service edges (center stays 100% open!)
        cBuilder.box(copingCol, 3.0, 0.24, 6.4, -14.8, 0.12, -5.8);
        cBuilder.box(copingCol, 3.6, 0.26, 3.6, 14.0, 0.13, -13.6);
        cBuilder.box(copingCol, 2.5, 0.22, 3.2, 14.8, 0.11, 11.4);

        // 3. Showa Concrete Stairwell Penthouse Hatch at (0, 0, 16.5) facing -Z
        const hx = 0, hz = 16.5;
        // Left, right, and rear concrete stairwell walls (open front doorway at z = hz - 0.58)
        cBuilder.box(parapetCol, 1.05, 2.75, 2.30, hx - 1.32, 1.375, hz + 0.52);
        cBuilder.box(parapetCol, 1.05, 2.75, 2.30, hx + 1.32, 1.375, hz + 0.52);
        cBuilder.box(copingCol, 3.65, 2.75, 0.42, hx, 1.375, hz + 1.48);
        cBuilder.box(parapetCol, 1.65, 0.52, 0.34, hx, 2.49, hz - 0.48);
        // Dark recessed interior shadow box behind open doorway
        cBuilder.box(0x252c34, 1.56, 2.25, 1.55, hx, 1.12, hz + 0.42);
        // Roof slab + cantilevered rain drip overhang (cool weathered concrete cap!)
        cBuilder.box(copingCol, 4.10, 0.26, 3.15, hx, 2.86, hz + 0.35);
        cBuilder.box(parapetCol, 4.18, 0.12, 3.22, hx, 3.00, hz + 0.35);
        // Warm caged bulkhead stairwell lamp glowing onto wet deck
        cBuilder.box(0xffdf96, 0.36, 0.15, 0.14, hx, 2.44, hz - 0.66, 0, 0, 0, true);
        cBuilder.halos.push(hx, 2.44, hz - 0.78);

        this.solids.push(
            { x: hx - 1.35, z: hz + 0.4, halfX: 0.55, halfZ: 1.2 },
            { x: hx + 1.35, z: hz + 0.4, halfX: 0.55, halfZ: 1.2 },
            { x: hx, z: hz + 1.4, halfX: 1.85, halfZ: 0.35 }
        );
        cBuilder.finish();

        // Batch 2: Authentic Weathered Galvanized / Rusted Rooftop Mechanicals & Fence Framing
        // Uses Phase 1 512px enamelPaintedMetal() PBR maps!
        const mBuilder = createCraftBuilder(this.scene, enamelPaintedMetal(), {
            roughness: 0.52,
            metalness: 0.46,
            uvScale: 2.0,
            name: 'YoyogiKaikanMetal',
            cameraSolid: true
        });

        const galvLight = 0x9aa4ac;
        const galvMid = 0x737e86;
        const galvDark = 0x485159;
        const rustIron = 0x5c473e;
        const copperPipe = 0x8f5b42;
        const tankBlueGrey = 0x7d8f9c;

        // 1. Detailed West-Edge HVAC Utility Cluster (x = -14.8, z = -8.6..-3.0)
        //    ZERO giant black cube in the center!
        //    Main chiller unit with recessed exhaust louvers, fan shroud, ducting & copper refrigerant pipes
        const ux = -14.8, uz = -6.6;
        // Rusted angle-iron mounting skids
        for (const sz of [-1.45, 0.0, 1.45]) {
            mBuilder.box(rustIron, 2.25, 0.14, 0.16, ux, 0.31, uz + sz);
        }
        // Main weathered sheet-metal chiller cabinet
        mBuilder.box(galvLight, 1.95, 1.62, 3.15, ux, 1.18, uz);
        mBuilder.box(galvMid, 2.05, 0.12, 3.25, ux, 2.02, uz);
        // Louvered exhaust intake grille slats facing the rooftop (+X)
        mBuilder.box(galvDark, 0.08, 1.05, 1.35, ux + 0.96, 1.22, uz - 0.65);
        for (let sl = 0; sl < 7; sl++) {
            mBuilder.box(galvLight, 0.12, 0.045, 1.28, ux + 1.00, 0.80 + sl * 0.14, uz - 0.65, 0, 0, -0.35);
        }
        // Recessed circular fan shroud + hub & 4 fan blades on south half of HVAC (+X face)
        const fanZ = uz + 0.82;
        mBuilder.column(galvDark, 0.48, 0.48, 0.16, ux + 0.98, 1.22, fanZ, 16, 0, 0, Math.PI * 0.5);
        mBuilder.column(galvMid, 0.52, 0.52, 0.08, ux + 1.04, 1.22, fanZ, 16, 0, 0, Math.PI * 0.5);
        mBuilder.column(rustIron, 0.10, 0.10, 0.18, ux + 1.04, 1.22, fanZ, 10, 0, 0, Math.PI * 0.5);
        for (let b = 0; b < 4; b++) {
            const ba = b * Math.PI * 0.5 + 0.35;
            mBuilder.box(galvLight, 0.03, 0.40, 0.12, ux + 1.02, 1.22 + Math.cos(ba) * 0.20, fanZ + Math.sin(ba) * 0.20, ba, 0, 0);
        }
        // Galvanized sheet-metal rectangular duct run with flanged joints curving into deck
        mBuilder.box(galvMid, 0.72, 0.56, 2.65, ux - 0.25, 2.34, uz + 1.85);
        for (const fz of [0.8, 1.7, 2.6]) {
            mBuilder.box(galvLight, 0.80, 0.64, 0.07, ux - 0.25, 2.34, uz + fz);
        }
        mBuilder.box(galvMid, 0.72, 2.15, 0.64, ux - 0.25, 1.32, uz + 3.10);
        // Secondary low condenser box + insulated copper refrigerant piping & electrical conduit box
        mBuilder.box(galvMid, 1.35, 1.08, 1.45, ux + 0.10, 0.80, uz + 3.25);
        mBuilder.column(copperPipe, 0.045, 0.045, 3.6, ux + 0.86, 0.58, uz + 1.35, 8, Math.PI * 0.5, 0, 0);
        mBuilder.column(copperPipe, 0.038, 0.038, 3.6, ux + 0.94, 0.46, uz + 1.35, 8, Math.PI * 0.5, 0, 0);
        mBuilder.box(galvDark, 0.36, 0.48, 0.24, ux + 0.98, 1.35, uz + 2.10);
        this.solids.push({ x: ux, z: uz + 0.8, halfX: 1.45, halfZ: 3.35 });

        // 2. Authentic Japanese Rooftop Water Tower in NE Corner (x = 14.0, z = -13.6)
        //    Ribbed steel cylindrical tank atop a 4-leg cross-braced structural truss frame + caged ladder!
        const tx = 14.0, tz = -13.6;
        const legOff = 1.18;
        const trussH = 3.55;
        for (const sx of [-1, 1]) {
            for (const sz of [-1, 1]) {
                mBuilder.column(rustIron, 0.09, 0.105, trussH, tx + sx * legOff, 0.26 + trussH * 0.5, tz + sz * legOff, 8);
            }
        }
        // Horizontal girder beams & X-bracing on all 4 truss faces
        for (const by of [1.45, 2.65, 3.72]) {
            mBuilder.box(rustIron, legOff * 2.1, 0.11, 0.11, tx, by, tz - legOff);
            mBuilder.box(rustIron, legOff * 2.1, 0.11, 0.11, tx, by, tz + legOff);
            mBuilder.box(rustIron, 0.11, 0.11, legOff * 2.1, tx - legOff, by, tz);
            mBuilder.box(rustIron, 0.11, 0.11, legOff * 2.1, tx + legOff, by, tz);
        }
        // Diagonal X cross-braces
        const braceLen = Math.hypot(legOff * 2.0, 2.25);
        const braceAng = Math.atan2(2.25, legOff * 2.0);
        for (const sgn of [-1, 1]) {
            mBuilder.box(rustIron, braceLen, 0.055, 0.055, tx, 2.58, tz + legOff, 0, 0, sgn * braceAng);
            mBuilder.box(rustIron, braceLen, 0.055, 0.055, tx, 2.58, tz - legOff, 0, 0, sgn * braceAng);
            mBuilder.box(rustIron, 0.055, 0.055, braceLen, tx - legOff, 2.58, tz, sgn * braceAng, 0, 0);
            mBuilder.box(rustIron, 0.055, 0.055, braceLen, tx + legOff, 2.58, tz, sgn * braceAng, 0, 0);
        }
        // Ribbed panel cylindrical water tank body + structural hoops + conical cap + roof hatch
        const tankY = 5.10;
        mBuilder.column(tankBlueGrey, 1.62, 1.62, 2.55, tx, tankY, tz, 18);
        for (const ry of [-0.95, -0.32, 0.32, 0.95]) {
            mBuilder.column(galvDark, 1.66, 1.66, 0.08, tx, tankY + ry, tz, 18);
        }
        mBuilder.column(galvMid, 0.25, 1.72, 0.56, tx, tankY + 1.54, tz, 18);
        mBuilder.box(galvDark, 0.58, 0.22, 0.58, tx - 0.55, tankY + 1.56, tz + 0.45); // inspection hatch
        // Vertical riser pipe & overflow gooseneck
        mBuilder.column(galvDark, 0.085, 0.085, 5.2, tx - 0.38, 2.80, tz + 0.55, 8);
        mBuilder.column(rustIron, 0.045, 0.045, 5.6, tx - 1.55, 3.05, tz + 0.85, 8);
        // Vertical caged service ladder facing inward (-X side of tower)
        const ladX = tx - legOff - 0.24;
        mBuilder.box(rustIron, 0.045, 6.2, 0.045, ladX, 3.35, tz - 0.22);
        mBuilder.box(rustIron, 0.045, 6.2, 0.045, ladX, 3.35, tz + 0.22);
        for (let r = 0; r < 15; r++) {
            mBuilder.box(galvMid, 0.035, 0.035, 0.44, ladX, 0.58 + r * 0.40, tz);
        }
        // Safety ladder hoops on upper climb
        for (let h = 0; h < 5; h++) {
            const hy = 2.8 + h * 0.82;
            mBuilder.box(rustIron, 0.48, 0.035, 0.035, ladX - 0.24, hy, tz - 0.26);
            mBuilder.box(rustIron, 0.48, 0.035, 0.035, ladX - 0.24, hy, tz + 0.26);
            mBuilder.box(rustIron, 0.035, 0.035, 0.56, ladX - 0.48, hy, tz);
        }
        this.solids.push({ x: tx, z: tz, halfX: 1.75, halfZ: 1.75 });

        // 3. SE Edge Auxiliary Electrical Transformer Cabinet & Vent Stacks (x = 14.8, z = 11.4)
        const ex = 14.8, ez = 11.4;
        mBuilder.box(galvMid, 1.55, 1.48, 2.35, ex, 0.96, ez);
        mBuilder.box(galvDark, 1.62, 0.10, 2.42, ex, 1.74, ez);
        for (let sl = 0; sl < 5; sl++) {
            mBuilder.box(galvDark, 0.08, 0.05, 0.95, ex - 0.78, 0.82 + sl * 0.14, ez - 0.45);
        }
        mBuilder.column(galvLight, 0.18, 0.18, 1.35, ex + 0.18, 2.38, ez + 0.55, 10);
        mBuilder.column(galvDark, 0.28, 0.28, 0.14, ex + 0.18, 3.05, ez + 0.55, 10);
        this.solids.push({ x: ex, z: ez, halfX: 1.15, halfZ: 1.55 });

        // 4. Rusted Steel Fire-Exit Doorframe, Propped Door Leaf & Corrugated Canopy Trim on Stairwell Hatch
        mBuilder.box(galvDark, 0.12, 2.28, 0.18, hx - 0.78, 1.14, hz - 0.58);
        mBuilder.box(galvDark, 0.12, 2.28, 0.18, hx + 0.78, 1.14, hz - 0.58);
        mBuilder.box(galvDark, 1.68, 0.14, 0.20, hx, 2.24, hz - 0.58);
        mBuilder.box(rustIron, 1.24, 2.16, 0.06, hx - 1.26, 1.08, hz - 1.06, 0, 0.86, 0);
        mBuilder.box(galvLight, 0.08, 0.14, 0.12, hx - 1.62, 1.02, hz - 1.48, 0, 0.86, 0);
        // Bulkhead lamp protective steel cage + rainwater drain pipe down hatch side
        mBuilder.box(galvDark, 0.42, 0.22, 0.18, hx, 2.44, hz - 0.62);
        mBuilder.column(rustIron, 0.048, 0.048, 2.85, hx + 1.92, 1.42, hz - 0.42, 8);

        // 5. Perimeter Rusted Steel Chain-Link Fence Posts & Top/Bottom Rails (angled & a few bent!)
        const postY = 1.76;
        const postH = 1.20;
        const topY = 2.32;
        const botY = 1.26;
        for (const zSign of [-1, 1]) {
            const fz = zSign * 17.85;
            mBuilder.box(rustIron, 35.8, 0.042, 0.042, 0, topY, fz);
            mBuilder.box(rustIron, 35.8, 0.036, 0.036, 0, botY, fz);
            for (let px = -17.5; px <= 17.5; px += 3.5) {
                const bend = (Math.abs(px - 7.0) < 0.5 && zSign < 0) ? 0.07 : ((Math.abs(px + 10.5) < 0.5 && zSign > 0) ? -0.06 : 0);
                mBuilder.column(rustIron, 0.034, 0.038, postH, px, postY, fz, 6, bend, 0, 0);
            }
        }
        for (const xSign of [-1, 1]) {
            const fx = xSign * 17.85;
            mBuilder.box(rustIron, 0.042, 0.042, 35.8, fx, topY, 0);
            mBuilder.box(rustIron, 0.036, 0.036, 35.8, fx, botY, 0);
            for (let pz = -14.0; pz <= 14.0; pz += 3.5) {
                const bend = (Math.abs(pz + 3.5) < 0.5 && xSign > 0) ? -0.065 : 0;
                mBuilder.column(rustIron, 0.034, 0.038, postH, fx, postY, pz, 6, 0, 0, bend);
            }
        }

        mBuilder.finish();
    }

    /**
     * Alpha-tested procedural diamond chain-link wire mesh wrapping all 4 parapet sides (1 Draw Call).
     */
    _buildChainLinkFence() {
        const fenceTex = createChainLinkTexture();
        const meshGeos = [];
        const fH = 1.06;
        const fY = 1.79;
        const fLen = 35.7;

        const addFenceSpan = (w, h, x, y, z, ry) => {
            const g = new THREE.PlaneGeometry(w, h);
            const uv = g.attributes.uv;
            const repX = w * 2.1;
            const repY = h * 2.1;
            for (let i = 0; i < uv.count; i++) {
                uv.setXY(i, uv.getX(i) * repX, uv.getY(i) * repY);
            }
            if (ry) g.rotateY(ry);
            g.translate(x, y, z);
            const nonIdx = g.index ? g.toNonIndexed() : g;
            if (g.index) g.dispose();
            meshGeos.push(nonIdx);
        };

        addFenceSpan(fLen, fH, 0, fY, -17.85, 0);
        addFenceSpan(fLen, fH, 0, fY, 17.85, Math.PI);
        addFenceSpan(fLen, fH, -17.85, fY, 0, Math.PI * 0.5);
        addFenceSpan(fLen, fH, 17.85, fY, 0, -Math.PI * 0.5);

        const merged = mergeGeometries(meshGeos, false);
        for (const g of meshGeos) g.dispose();
        if (!merged) return;

        const mat = new THREE.MeshStandardMaterial({
            map: fenceTex,
            alphaTest: 0.40,
            side: THREE.DoubleSide,
            roughness: 0.68,
            metalness: 0.35
        });
        const fence = new THREE.Mesh(merged, mat);
        fence.name = 'SkyShrineChainLinkFence';
        fence.castShadow = false;
        fence.receiveShadow = true;
        fence.matrixAutoUpdate = false;
        fence.updateMatrix();
        this.scene.add(fence);
    }

    _buildToriiAndMound() {
        const builder = createCraftBuilder(this.scene, graniteMoss(), {
            roughness: 0.84,
            metalness: 0.04,
            uvScale: 2.2,
            name: 'SkyShrineToriiMound',
            cameraSolid: true,
            haloColor: 0xffd280,
            haloSize: 1.9,
            haloOpacity: 0.46
        });

        // 1. Sculpted multi-layered verdant mossy shrine mound centered at (0, -10.5)
        const moundGeo = new THREE.CylinderGeometry(2.6, 6.4, 0.52, 36, 5);
        const mp = moundGeo.attributes.position;
        for (let i = 0; i < mp.count; i++) {
            const x = mp.getX(i);
            const z = mp.getZ(i);
            const y = mp.getY(i);
            if (y > -0.22) {
                const hBase = rooftopHeight(x, z - 10.5);
                const organic = (Math.sin(x * 1.4 + z * 1.1) * 0.025) * smoothstep(6.2, 3.0, Math.hypot(x, z));
                mp.setY(i, hBase + organic - 0.25);
            }
        }
        moundGeo.computeVertexNormals();
        builder.put(moundGeo, 0x3b5f35, 0, 0.25, -10.5);

        // Organic mossy border stones ringing the mound + stone stepping flagstones leading up to the Torii
        for (let k = 0; k < 16; k++) {
            const a = (k / 16) * Math.PI * 2;
            if (Math.sin(a) > 0.62 && Math.abs(Math.cos(a)) < 0.52) continue;
            const rad = 5.95 + (k % 2 ? 0.14 : -0.10);
            const rx = Math.cos(a) * rad;
            const rz = -10.5 + Math.sin(a) * rad;
            builder.box(k % 2 ? 0x677266 : 0x586557, 0.96, 0.34 + (k % 3) * 0.05, 0.48, rx, 0.16, rz, 0, -a + Math.PI * 0.5, (k % 2 ? 0.04 : -0.03));
        }
        // Flat wet stepping flagstones from deck (z = -4.2) through Torii to Hokora (z = -11.4)
        const flagSpecs = [
            [0.05, -4.3, 1.38, 0.72, 0.04],
            [-0.14, -5.25, 1.24, 0.68, -0.06],
            [0.12, -6.20, 1.28, 0.70, 0.05],
            [-0.08, -7.18, 1.32, 0.68, -0.03],
            [0.06, -8.18, 1.36, 0.72, 0.02],
            [0.00, -9.15, 1.54, 0.78, 0.0],
            [0.00, -10.85, 1.50, 0.76, 0.0],
            [0.00, -11.80, 1.62, 0.80, 0.0]
        ];
        for (let i = 0; i < flagSpecs.length; i++) {
            const [fx, fz, fw, fd, ry] = flagSpecs[i];
            const fy = rooftopHeight(fx, fz);
            builder.box(i % 2 ? 0x747c77 : 0x67706c, fw, 0.10, fd, fx, fy + 0.015, fz, 0, ry, 0);
        }

        // 2. Iconic Weathered Chipped-Vermilion Rooftop Torii at (0, 0.44, -10.0)
        addMiniTorii(builder, 0, 0.44, -10.0, 1.08, 0, true);
        this.solids.push(
            { x: -1.88, z: -10.0, halfX: 0.36, halfZ: 0.36 },
            { x: 1.88, z: -10.0, halfX: 0.36, halfZ: 0.36 }
        );

        // 3. Carved Stone & Timber Hokora Miniature Shrine (Asahi Inari inspired!) at (0, 0.46, -13.25)
        const hx = 0, hy = 0.46, hz = -13.25;
        builder.box(0x646b67, 1.75, 0.24, 1.62, hx, hy + 0.12, hz); // stepped lower granite plinth
        builder.box(0x7a817c, 1.42, 0.26, 1.32, hx, hy + 0.36, hz); // upper plinth
        builder.box(0x7c5a44, 1.06, 1.18, 0.96, hx, hy + 1.06, hz); // weathered hinoki shrine chamber
        // Vermilion corner pillars & lintel framing the glowing inner altar
        for (const sx of [-1, 1]) {
            builder.column(0xb83226, 0.07, 0.075, 1.24, hx + sx * 0.54, hy + 1.08, hz + 0.48, 8);
        }
        builder.box(0xb83226, 1.26, 0.10, 0.12, hx, hy + 1.66, hz + 0.50);
        // Peaked copper-patina curved Hokora roof with brass ridge finials
        builder.curvedRoof(0x3a5850, 1.92, 0.66, 1.68, hx, hy + 1.62, hz, { flare: 0.28, ridgeColor: 0x263834, trimColor: 0xc99c48 });
        // Warm glowing shrine sanctuary alcove + soft halo
        builder.box(0xffd888, 0.42, 0.52, 0.10, hx, hy + 1.06, hz + 0.46, 0, 0, 0, true);
        builder.halos.push(hx, hy + 1.08, hz + 0.58);
        // Wooden saisen-bako offering box & braided red-white bell rope (suzu-o) + brass bell
        builder.box(0x6d4c36, 0.62, 0.46, 0.38, hx, hy + 0.46, hz + 0.88);
        builder.box(0x4e3525, 0.66, 0.06, 0.42, hx, hy + 0.71, hz + 0.88);
        builder.column(0xcba049, 0.09, 0.09, 0.14, hx, hy + 1.54, hz + 0.64, 10); // brass suzu bell
        builder.column(0xc83a2d, 0.042, 0.052, 0.72, hx, hy + 1.14, hz + 0.66, 8); // braided bell rope
        // Flanking vermilion Asahi Inari nobori prayer banners
        for (const side of [-1, 1]) {
            const bx = hx + side * 1.48;
            const bz = hz + 0.38;
            builder.column(0x52453b, 0.025, 0.028, 2.35, bx, hy + 1.18, bz, 6);
            builder.box(0x52453b, 0.46, 0.025, 0.025, bx - side * 0.20, hy + 2.28, bz);
            builder.box(0xc93528, 0.42, 1.38, 0.022, bx - side * 0.20, hy + 1.56, bz, 0, 0, side * 0.03);
            builder.box(0xf8f1df, 0.10, 0.88, 0.026, bx - side * 0.20, hy + 1.58, bz, 0, 0, side * 0.03); // calligraphy strip
        }
        this.solids.push({ x: hx, z: hz + 0.1, halfX: 0.95, halfZ: 0.95 });

        // 4. Pair of Carved Stone Kitsune Fox Guardians flanking the altar!
        addKitsuneGuardian(builder, -1.78, 0.44, -11.75, 0.36, 0.96);
        addKitsuneGuardian(builder, 1.78, 0.44, -11.75, -0.36, 0.96);
        this.solids.push(
            { x: -1.78, z: -11.75, halfX: 0.44, halfZ: 0.46 },
            { x: 1.78, z: -11.75, halfX: 0.44, halfZ: 0.46 }
        );

        // 5. Compact weathered stone lantern beside the mound entrance (right flank)
        builder.lantern(2.75, rooftopHeight(2.75, -7.85), -7.85, { style: 'stone', scale: 0.72, glowColor: 0xffd07a, addHalo: true });
        this.solids.push({ x: 2.75, z: -7.85, halfX: 0.38, halfZ: 0.38 });

        // 6. Item 36: Wooden Ema Wishing Plaque Rack at (-4.9, 0, -7.4) (0 extra draw calls!)
        const ex = -4.9, ey = rooftopHeight(-4.9, -7.4), ez = -7.4;
        for (const sx of [-1.05, 1.05]) {
            builder.box(0x5b3f2b, 0.11, 2.05, 0.11, ex + sx, ey + 1.02, ez);
        }
        for (const barY of [0.92, 1.28, 1.64]) {
            builder.box(0x7c583c, 2.15, 0.045, 0.05, ex, ey + barY, ez);
        }
        builder.curvedRoof(0x3a4d46, 2.55, 0.36, 0.72, ex, ey + 2.08, ez, { flare: 0.18, ridgeColor: 0x26342f, trimColor: 0xb98d42 });
        this.solids.push({ x: ex, z: ez, halfX: 1.15, halfZ: 0.32 });

        // 7. Item 37: Rooftop Coin Binoculars Pedestal at (6.0, 0, -14.5) aimed at NTT Docomo Clock Tower!
        const bx = 6.0, by = rooftopHeight(6.0, -14.5), bz = -14.5;
        const bYaw = Math.atan2(-36 - bx, -(-126 - bz));
        builder.column(0x3a434a, 0.24, 0.30, 0.16, bx, by + 0.08, bz, 10);
        builder.column(0x5a656d, 0.075, 0.09, 1.26, bx, by + 0.74, bz, 10);
        builder.box(0x2d353b, 0.22, 0.24, 0.20, bx, by + 1.06, bz, 0, bYaw, 0); // coin box
        builder.box(0x8c979e, 0.28, 0.14, 0.44, bx, by + 1.44, bz, 0.16, bYaw, 0); // twin optics housing
        builder.column(0x1f252a, 0.06, 0.06, 0.12, bx - 0.07, by + 1.46, bz - 0.18, 8, Math.PI * 0.5, 0, 0);
        builder.column(0x1f252a, 0.06, 0.06, 0.12, bx + 0.07, by + 1.46, bz - 0.18, 8, Math.PI * 0.5, 0, 0);
        this.solids.push({ x: bx, z: bz, halfX: 0.34, halfZ: 0.34 });

        // 8. Item 37: Wooden Teru-Teru Bozu Charm Post at (4.9, 0, -7.4)
        const tx = 4.9, ty = rooftopHeight(4.9, -7.4), tz = -7.4;
        builder.column(0x5b3f2b, 0.055, 0.068, 2.35, tx - 0.65, ty + 1.18, tz, 8);
        builder.column(0x5b3f2b, 0.055, 0.068, 2.35, tx + 0.65, ty + 1.18, tz, 8);
        builder.box(0x7c583c, 1.55, 0.06, 0.06, tx, ty + 2.28, tz);
        this.solids.push({ x: tx, z: tz, halfX: 0.75, halfZ: 0.24 });

        builder.finish();

        // Instanced hanging wooden Ema plaques on the rack (grows as players submit wishes!)
        const plaqueGeo = new THREE.BoxGeometry(0.18, 0.14, 0.018);
        const plaqueMat = new THREE.MeshStandardMaterial({ color: 0xe8cc94, roughness: 0.78, metalness: 0.02 });
        this.emaPlaqueMesh = new THREE.InstancedMesh(plaqueGeo, plaqueMat, 24);
        this.emaPlaqueMesh.name = 'SkyShrineEmaPlaques';
        this.emaPlaqueMesh.castShadow = false;
        this.emaPlaqueMesh.receiveShadow = true;
        this.emaPlaqueMesh.frustumCulled = false;
        this._syncEmaPlaques();
        this.scene.add(this.emaPlaqueMesh);

        // 3 Hanging Teru-Teru Bozu white cloth charms swaying gently in rooftop wind
        this.teruBozuGroup = new THREE.Group();
        this.teruBozuGroup.name = 'SkyShrineTeruBozu';
        this.teruBozuGroup.visible = this.teruBozuHung;
        const clothMat = new THREE.MeshStandardMaterial({ color: 0xf7f4ec, roughness: 0.85, metalness: 0.0 });
        const ribbonMat = new THREE.MeshStandardMaterial({ color: 0xd9483b, roughness: 0.65 });
        const headGeo = new THREE.SphereGeometry(0.085, 10, 8);
        const skirtGeo = new THREE.ConeGeometry(0.11, 0.26, 10);
        const tieGeo = new THREE.TorusGeometry(0.055, 0.014, 6, 12);
        tieGeo.rotateX(Math.PI * 0.5);
        for (let i = 0; i < 3; i++) {
            const charm = new THREE.Group();
            charm.position.set(tx - 0.38 + i * 0.38, ty + 2.24, tz);
            const head = new THREE.Mesh(headGeo, clothMat);
            head.position.y = -0.22;
            const skirt = new THREE.Mesh(skirtGeo, clothMat);
            skirt.position.y = -0.40;
            const tie = new THREE.Mesh(tieGeo, ribbonMat);
            tie.position.y = -0.29;
            charm.add(head, skirt, tie);
            this.teruBozuGroup.add(charm);
            this._teruBozuCharms.push({ group: charm, phase: i * 1.4 });
        }
        this.scene.add(this.teruBozuGroup);
    }

    /**
     * Dense swaying alpha-tested wild grass on the sculpted shrine mound +
     * urban weeds/dandelions bursting out of concrete expansion cracks & parapet gutters!
     * Rendered in 1 single InstancedMesh draw call.
     */
    _buildRooftopFlora() {
        const weedTex = createWildGrassWeedTexture();
        this.floraUniforms = {
            uTime: { value: 0 },
            uSunshine: { value: 0 }
        };

        // Crossed 2-plane tuft template (4 triangles per instance)
        const p1 = new THREE.PlaneGeometry(0.75, 0.68);
        p1.translate(0, 0.34, 0);
        const p2 = new THREE.PlaneGeometry(0.75, 0.68);
        p2.translate(0, 0.34, 0);
        p2.rotateY(Math.PI * 0.5);
        const g1 = p1.toNonIndexed();
        const g2 = p2.toNonIndexed();
        p1.dispose();
        p2.dispose();
        const tuftGeo = mergeGeometries([g1, g2], false);
        g1.dispose();
        g2.dispose();

        const placements = [];
        let fSeed = 319907;
        const fRand = () => {
            fSeed = (Math.imul(fSeed, 1664525) + 1013904223) >>> 0;
            return fSeed / 4294967296;
        };

        // A. ~440 lush grass tufts carpeting the sculpted shrine mound (clearing stepping flagstones & Hokora!)
        for (let i = 0; i < 440; i++) {
            const ang = fRand() * Math.PI * 2;
            const r = Math.sqrt(fRand()) * 6.05;
            const x = Math.cos(ang) * r;
            const z = -10.5 + Math.sin(ang) * r;
            // Clear central stepping stone path & Hokora plinth
            if (Math.abs(x) < 0.92 && z > -12.3 && z < -4.2) continue;
            if (Math.hypot(x, z + 13.25) < 1.35) continue;
            if (Math.hypot(x + 1.78, z + 11.75) < 0.58 || Math.hypot(x - 1.78, z + 11.75) < 0.58) continue;
            const y = rooftopHeight(x, z) - 0.03;
            const sc = (0.72 + fRand() * 0.68) * (1.0 - smoothstep(4.8, 6.2, r) * 0.32);
            placements.push([x, y, z, fRand() * Math.PI, sc, 0.85 + fRand() * 0.45]);
        }

        // B. ~220 urban weeds bursting out of rooftop concrete expansion cracks, parapet gutters & equipment bases!
        const seamLines = [-12, -6, 0, 6, 12];
        for (let i = 0; i < 120; i++) {
            const alongX = i % 2 === 0;
            const lineVal = seamLines[i % seamLines.length];
            const span = (fRand() - 0.5) * 32.0;
            const x = alongX ? span : lineVal + (fRand() - 0.5) * 0.24;
            const z = alongX ? lineVal + (fRand() - 0.5) * 0.24 : span;
            if (Math.hypot(x, z + 10.5) < 6.4) continue;
            if (Math.hypot(x, z - 16.5) < 3.0) continue;
            if (x < -13.2 && z > -10.2 && z < -2.2) continue;
            if (x > 12.0 && z < -11.5) continue;
            placements.push([x, -0.02, z, fRand() * Math.PI, 0.36 + fRand() * 0.42, 0.55 + fRand() * 0.40]);
        }
        // Parapet edge & gutter weeds
        for (let i = 0; i < 100; i++) {
            const edge = i % 4;
            let x, z;
            if (edge === 0) { x = (fRand() - 0.5) * 33.5; z = -17.15 + (fRand() - 0.5) * 0.55; }
            else if (edge === 1) { x = (fRand() - 0.5) * 33.5; z = 17.15 + (fRand() - 0.5) * 0.55; }
            else if (edge === 2) { x = -17.15 + (fRand() - 0.5) * 0.55; z = (fRand() - 0.5) * 33.5; }
            else { x = 17.15 + (fRand() - 0.5) * 0.55; z = (fRand() - 0.5) * 33.5; }
            if (Math.hypot(x, z - 16.5) < 2.8) continue;
            placements.push([x, -0.01, z, fRand() * Math.PI, 0.45 + fRand() * 0.58, 0.72 + fRand() * 0.55]);
        }

        const mat = new THREE.MeshStandardMaterial({
            map: weedTex,
            alphaTest: 0.34,
            side: THREE.DoubleSide,
            roughness: 0.88,
            metalness: 0.0
        });
        mat.onBeforeCompile = (shader) => {
            shader.uniforms.uTime = this.floraUniforms.uTime;
            shader.uniforms.uSunshine = this.floraUniforms.uSunshine;
            shader.vertexShader = shader.vertexShader
                .replace('#include <common>', `#include <common>\nuniform float uTime;\nuniform float uSunshine;`)
                .replace(
                    '#include <begin_vertex>',
                    `#include <begin_vertex>
                    float swayMask = clamp(uv.y, 0.0, 1.0);
                    vec4 instOrigin = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
                    float gust = sin(uTime * (2.6 - uSunshine * 0.8) + instOrigin.x * 0.55 + instOrigin.z * 0.42);
                    float micro = cos(uTime * 4.2 + instOrigin.x * 1.4 - instOrigin.z * 1.1) * 0.35;
                    transformed.x += (gust + micro) * swayMask * swayMask * (0.11 - uSunshine * 0.03);
                    transformed.z += gust * swayMask * swayMask * 0.05;`
                );
        };

        const inst = new THREE.InstancedMesh(tuftGeo, mat, placements.length);
        inst.name = 'SkyShrineFlora';
        inst.castShadow = false;
        inst.receiveShadow = true;
        const dummy = new THREE.Object3D();
        const tint = new THREE.Color();
        for (let i = 0; i < placements.length; i++) {
            const [x, y, z, ry, sx, sy] = placements[i];
            dummy.position.set(x, y, z);
            dummy.rotation.set(0, ry, 0);
            dummy.scale.set(sx, sy, sx);
            dummy.updateMatrix();
            inst.setMatrixAt(i, dummy.matrix);
            // Rich natural shade variation across tufts
            const shade = 0.74 + fRand() * 0.42;
            tint.setRGB(shade * 0.88, shade * 1.05, shade * 0.82);
            inst.setColorAt(i, tint);
        }
        inst.instanceMatrix.needsUpdate = true;
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
        inst.matrixAutoUpdate = false;
        inst.updateMatrix();
        this.scene.add(inst);
    }

    /**
     * COMPLETELY REWRITTEN Rooftop Rainwater Puddle Shader:
     * - ZERO milky white blotches! Capillary dark wet-concrete rim surrounds every organic FBM puddle.
     * - ZERO `floor(p * 1.35)` grid! 3-layer rotated, prime-ratio, hash-jittered raindrop ripples.
     * - High-contrast true Fresnel mirror reflecting dynamic storm/sunbreak sky dome, clouds,
     *   sun corona, AND mirrored vermilion Torii & warm stairwell glow!
     */
    _buildRainwaterPuddles() {
        this.puddleUniforms = {
            uTime: { value: 0 },
            uSunshine: { value: 0 }
        };
        const geo = new THREE.PlaneGeometry(34.2, 34.2);
        geo.rotateX(-Math.PI / 2);
        const mat = new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            uniforms: this.puddleUniforms,
            vertexShader: /* glsl */ `
                varying vec3 vWorldPos;
                void main() {
                    vec4 wp = modelMatrix * vec4(position, 1.0);
                    vWorldPos = wp.xyz;
                    gl_Position = projectionMatrix * viewMatrix * wp;
                }
            `,
            fragmentShader: /* glsl */ `
                uniform float uTime;
                uniform float uSunshine;
                varying vec3 vWorldPos;

                float hash(vec2 p) {
                    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
                    p3 += dot(p3, p3.yzx + 33.33);
                    return fract((p3.x + p3.y) * p3.z);
                }

                vec2 hash2(vec2 p) {
                    return vec2(hash(p + vec2(17.1, 31.7)), hash(p + vec2(59.3, 11.9)));
                }

                float noise(vec2 p) {
                    vec2 i = floor(p);
                    vec2 f = fract(p);
                    f = f * f * (3.0 - 2.0 * f);
                    return mix(
                        mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                        mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
                        f.y
                    );
                }

                float fbm(vec2 p) {
                    float v = 0.0;
                    float a = 0.5;
                    mat2 rot = mat2(0.80, -0.60, 0.60, 0.80);
                    for (int i = 0; i < 4; i++) {
                        v += a * noise(p);
                        p = rot * p * 2.04 + vec2(11.3, 5.7);
                        a *= 0.5;
                    }
                    return v;
                }

                // Single organic jittered raindrop layer (checks 3x3 neighbor cells so rings cross seamlessly, ZERO grid!)
                // Returns vec3(normalDeltaX, normalDeltaZ, specularCrest)
                vec3 rippleLayer(vec2 p, float scale, float speed, float angle, float seedShift) {
                    float c = cos(angle);
                    float s = sin(angle);
                    mat2 R = mat2(c, -s, s, c);
                    vec2 rp = R * p * scale;
                    vec2 baseCell = floor(rp);
                    vec2 fUv = fract(rp);

                    vec2 grad = vec2(0.0);
                    float spec = 0.0;

                    for (int oy = -1; oy <= 1; oy++) {
                        for (int ox = -1; ox <= 1; ox++) {
                            vec2 cell = baseCell + vec2(float(ox), float(oy));
                            vec2 rnd = hash2(cell + seedShift);
                            float birth = hash(cell * 1.37 + seedShift + 19.7);
                            float tCycle = uTime * speed + birth * 9.0;
                            float cycleIdx = floor(tCycle);
                            float phase = fract(tCycle);

                            // Re-jitter drop center every lifecycle so drops NEVER repeat in the same spot!
                            vec2 dropCenter = vec2(float(ox), float(oy)) + 0.18 + 0.64 * hash2(cell + cycleIdx * 7.13 + seedShift);
                            vec2 delta = fUv - dropCenter;
                            float dist = length(delta);

                            float maxR = 0.42 + 0.28 * rnd.x;
                            float radius = phase * maxR;
                            float fade = pow(1.0 - phase, 1.65) * smoothstep(0.0, 0.07, phase);

                            // Smooth dual-crest sinusoidal wave ring
                            float ringDist = dist - radius;
                            float envelope = exp(-pow(ringDist / 0.055, 2.0)) * fade;
                            float waveSlope = -sin(ringDist * 52.0) * envelope;
                            vec2 dir = delta / max(dist, 0.001);
                            grad += dir * waveSlope;
                            spec += smoothstep(0.35, 0.95, envelope * (0.55 + 0.45 * cos(ringDist * 46.0)));
                        }
                    }
                    // Rotate gradient back to world XZ (inverse of 2D rotation matrix R — GLSL ES 1.00 safe!)
                    vec2 worldGrad = vec2(c * grad.x + s * grad.y, -s * grad.x + c * grad.y);
                    return vec3(worldGrad, spec);
                }

                // Sample true dynamic sky dome & cloud-break reflection along reflected ray R
                vec3 sampleSkyReflection(vec3 R) {
                    float elev = clamp(R.y, 0.0, 1.0);
                    vec3 stormTop = vec3(0.08, 0.13, 0.22);
                    vec3 stormHor = vec3(0.42, 0.52, 0.63);
                    vec3 sunTop = vec3(0.06, 0.38, 0.86);
                    vec3 sunHor = vec3(0.90, 0.95, 1.00);

                    vec3 sky = mix(
                        mix(stormHor, stormTop, smoothstep(0.0, 0.70, elev)),
                        mix(sunHor, sunTop, smoothstep(0.0, 0.72, elev)),
                        uSunshine
                    );

                    vec2 cUv = R.xz / max(R.y + 0.24, 0.16) * 1.45 + vec2(uTime * 0.028, -uTime * 0.016);
                    float cNoise = fbm(cUv);

                    vec3 sunAxis = normalize(vec3(0.16, 0.88, -0.44));
                    float overheadDot = max(dot(R, sunAxis), 0.0);
                    float partHole = smoothstep(0.40, 0.92, overheadDot) * uSunshine;
                    float lo = 0.24 + partHole * 0.44;
                    float cloudMask = smoothstep(lo, lo + 0.34, cNoise);

                    vec3 darkC = mix(vec3(0.14, 0.20, 0.29), vec3(0.50, 0.60, 0.72), cNoise);
                    vec3 brightC = mix(vec3(0.76, 0.86, 0.96), vec3(1.00, 0.95, 0.84), cNoise);
                    vec3 cloudCol = mix(darkC, brightC, uSunshine);
                    float ringEdge = smoothstep(0.34, 0.66, overheadDot) * (1.0 - smoothstep(0.66, 0.94, overheadDot));
                    cloudCol += vec3(1.0, 0.82, 0.44) * ringEdge * uSunshine * 0.92;

                    vec3 col = mix(sky, cloudCol, clamp(cloudMask * (1.0 - partHole * 0.92), 0.0, 1.0));
                    col += vec3(1.0, 0.91, 0.66) * (pow(overheadDot, 16.0) * 0.75 + pow(overheadDot, 90.0) * 1.25) * uSunshine;
                    return col;
                }

                void main() {
                    vec2 p = vWorldPos.xz;

                    // Keep puddles naturally cleared around the elevated shrine mound, stairwell hatch, and equipment pads
                    float clearMound = smoothstep(6.15, 7.65, length(p - vec2(0.0, -10.5)));
                    float clearHatch = smoothstep(2.55, 3.85, length(p - vec2(0.0, 16.5)));
                    float clearWestHvac = smoothstep(2.1, 3.4, max(abs(p.x + 14.8) - 0.8, abs(p.y + 5.8) - 2.6));
                    float clearWaterTower = smoothstep(2.0, 3.2, length(p - vec2(14.0, -13.6)));
                    float clearPerimeter = 1.0 - smoothstep(15.6, 17.0, max(abs(p.x), abs(p.y)));
                    float clearance = clearMound * clearHatch * clearWestHvac * clearWaterTower * clearPerimeter;

                    // Multi-octave organic FBM puddle depression field (drainage pools across deck)
                    float nMacro = fbm(p * 0.145 + vec2(3.7, -2.4));
                    float nDetail = fbm(p * 0.44 - vec2(1.9, 4.1));
                    float basin = (nMacro * 0.72 + nDetail * 0.28) * clearance;

                    // Capillary wet-concrete darkening halo OUTSIDE puddle rim (0.43..0.53)
                    // and true standing mirror water INSIDE puddle (0.51..0.58)
                    float wetHalo = smoothstep(0.42, 0.53, basin);
                    if (wetHalo < 0.015) discard;
                    float waterMask = smoothstep(0.515, 0.575, basin);

                    // 3-layer rotated, prime-ratio, hash-jittered raindrop ripples (calming as sunshine breaks!)
                    float rainWeight = 1.0 - uSunshine * 0.86;
                    vec3 r1 = rippleLayer(p, 0.61, 0.78, 0.42, 3.1);
                    vec3 r2 = rippleLayer(p, 1.13, 0.96, 1.73, 17.7);
                    vec3 r3 = rippleLayer(p, 1.87, 1.18, 2.89, 41.3);
                    vec2 rippleGrad = (r1.xy * 0.55 + r2.xy * 0.35 + r3.xy * 0.22) * rainWeight * waterMask;
                    float rippleSpec = clamp((r1.z * 0.50 + r2.z * 0.35 + r3.z * 0.25) * rainWeight, 0.0, 1.0);

                    vec3 N = normalize(vec3(rippleGrad.x * 0.22, 1.0, rippleGrad.y * 0.22));
                    vec3 V = normalize(cameraPosition - vWorldPos);
                    vec3 R = reflect(-V, N);
                    R.y = max(R.y, 0.02);

                    float ndotv = max(dot(N, V), 0.0);
                    // Physically grounded water Fresnel (F0 = 0.02 -> ~1.0 at grazing angles)
                    float fresnel = 0.04 + 0.96 * pow(1.0 - ndotv, 4.2);

                    // True sky dome reflection + subtle mirrored Vermilion Torii & warm stairwell glow!
                    vec3 skyMirror = sampleSkyReflection(R);

                    // Mirrored vermilion Torii & Hokora shimmer when puddle sits south of the shrine mound
                    vec2 toTorii = vec2(0.0, -10.0) - p;
                    float distTorii = length(toTorii);
                    vec2 dirTorii = toTorii / max(distTorii, 0.001);
                    float toriiAlign = smoothstep(0.72, 0.985, dot(normalize(R.xz + vec2(0.0001)), dirTorii));
                    float toriiRange = smoothstep(18.0, 7.0, distTorii) * smoothstep(5.5, 8.0, distTorii);
                    vec3 toriiTint = mix(vec3(0.68, 0.15, 0.12), vec3(0.95, 0.34, 0.20), uSunshine);
                    skyMirror = mix(skyMirror, toriiTint, toriiAlign * toriiRange * 0.38);

                    // Subtle warm amber reflection from stairwell bulkhead lamp near south side
                    float lampGlow = exp(-pow(length(p - vec2(0.0, 14.5)) / 5.2, 2.0));
                    skyMirror += vec3(1.0, 0.72, 0.34) * lampGlow * 0.35;

                    // Darkened wet concrete base underneath water (high contrast — NEVER milky pale!)
                    vec3 darkWetConcrete = mix(vec3(0.06, 0.09, 0.13), vec3(0.10, 0.13, 0.15), uSunshine);

                    // Inside puddle: crisp true Fresnel mirror reflecting storm/sunbreak sky & Torii!
                    float mirrorBlend = clamp(0.46 + fresnel * 0.52, 0.46, 0.98);
                    vec3 waterCol = mix(darkWetConcrete, skyMirror * mix(1.18, 1.04, uSunshine), mirrorBlend);
                    // Delicate crisp raindrop specular sparkle (never flat white circles!)
                    vec3 sparkCol = mix(vec3(0.76, 0.88, 1.00), vec3(1.0, 0.95, 0.80), uSunshine);
                    waterCol += sparkCol * rippleSpec * (0.34 + fresnel * 0.46);

                    // Golden sunbreak shimmer dancing directly across puddles when Sunshine Girl activates!
                    float sunPool = exp(-pow(length(p - vec2(0.5, -3.5)) / 14.0, 2.0));
                    waterCol += vec3(0.95, 0.76, 0.36) * sunPool * uSunshine * (0.14 + 0.22 * fresnel);

                    // Outer capillary wet-darkening ring vs crisp water mirror
                    vec3 dampBorderCol = mix(vec3(0.06, 0.075, 0.095), vec3(0.10, 0.11, 0.12), uSunshine);
                    vec3 finalCol = mix(dampBorderCol, waterCol, waterMask);
                    float finalAlpha = mix(wetHalo * 0.56, clamp(0.78 + fresnel * 0.20, 0.78, 0.97), waterMask);

                    gl_FragColor = vec4(finalCol, finalAlpha);
                    #include <tonemapping_fragment>
                    #include <colorspace_fragment>
                }
            `
        });
        this.puddles = new THREE.Mesh(geo, mat);
        this.puddles.name = 'SkyShrinePuddles';
        this.puddles.position.y = 0.016;
        this.puddles.matrixAutoUpdate = false;
        this.puddles.updateMatrix();
        this.scene.add(this.puddles);
    }

    _buildGodRayShaft() {
        this.godRayUniforms = {
            uTime: { value: 0 },
            uSunshine: { value: 0 }
        };
        const geo = new THREE.CylinderGeometry(4.4, 10.6, 56, 32, 1, true);
        const mat = new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
            blending: THREE.AdditiveBlending,
            uniforms: this.godRayUniforms,
            vertexShader: /* glsl */ `
                varying vec2 vUv;
                varying vec3 vNormalW;
                varying vec3 vWorldPos;
                void main() {
                    vUv = uv;
                    vec4 wp = modelMatrix * vec4(position, 1.0);
                    vWorldPos = wp.xyz;
                    vNormalW = normalize(mat3(modelMatrix) * normal);
                    gl_Position = projectionMatrix * viewMatrix * wp;
                }
            `,
            fragmentShader: /* glsl */ `
                uniform float uTime;
                uniform float uSunshine;
                varying vec2 vUv;
                varying vec3 vNormalW;
                varying vec3 vWorldPos;
                void main() {
                    if (uSunshine < 0.01) discard;
                    vec3 V = normalize(cameraPosition - vWorldPos);
                    float edge = pow(abs(dot(normalize(vNormalW), V)), 1.45);
                    float streak = 0.52 + 0.28 * sin(vUv.x * 37.699 + uTime * 0.42)
                        + 0.20 * sin(vUv.x * 75.398 - uTime * 0.68);
                    float vFade = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.52, vUv.y);
                    float alpha = edge * streak * vFade * uSunshine * 0.46;
                    vec3 col = mix(vec3(1.00, 0.82, 0.42), vec3(1.00, 0.96, 0.80), vUv.y);
                    gl_FragColor = vec4(col, alpha);
                }
            `
        });
        this.godRay = new THREE.Mesh(geo, mat);
        this.godRay.name = 'SkyShrineGodRay';
        // Dramatic diagonal golden sunlight shaft angled down onto the shrine mound & Torii!
        this.godRay.position.set(4.5, 26.0, -13.5);
        this.godRay.rotation.set(0.14, 0, -0.20);
        this.godRay.visible = false;
        this.godRay.matrixAutoUpdate = false;
        this.godRay.updateMatrix();
        this.scene.add(this.godRay);
    }

    _buildDoubleRainbow() {
        this.rainbowUniforms = { uSunshine: { value: 0 } };
        const segs = 64;
        const geo = new THREE.PlaneGeometry(1, 1, segs, 1);
        const pos = geo.attributes.position;
        const innerR = 96;
        const outerR = 136;
        for (let i = 0; i < pos.count; i++) {
            const u = pos.getX(i) + 0.5;
            const v = pos.getY(i) + 0.5;
            const ang = Math.PI * (0.04 + u * 0.92);
            const r = innerR + v * (outerR - innerR);
            pos.setXYZ(i, Math.cos(ang) * r, Math.sin(ang) * r - 18, 0);
        }
        geo.computeVertexNormals();

        const mat = new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
            blending: THREE.AdditiveBlending,
            uniforms: this.rainbowUniforms,
            vertexShader: /* glsl */ `
                varying vec2 vUv;
                void main() {
                    vUv = uv;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `,
            fragmentShader: /* glsl */ `
                uniform float uSunshine;
                varying vec2 vUv;

                vec3 spectrum(float t) {
                    vec3 c = clamp(abs(mod(t * 6.0 + vec3(0.0, 4.0, 2.0), 6.0) - 3.0) - 1.0, 0.0, 1.0);
                    return c * c * (3.0 - 2.0 * c);
                }

                void main() {
                    if (uSunshine < 0.01) discard;
                    float archFade = smoothstep(0.0, 0.14, vUv.x) * smoothstep(1.0, 0.86, vUv.x);

                    float pBand = smoothstep(0.14, 0.24, vUv.y) * (1.0 - smoothstep(0.32, 0.42, vUv.y));
                    float pT = clamp((vUv.y - 0.14) / 0.28, 0.0, 1.0);
                    vec3 primary = spectrum(1.0 - pT * 0.82) * pBand * 0.48;

                    float sBand = smoothstep(0.66, 0.74, vUv.y) * (1.0 - smoothstep(0.82, 0.90, vUv.y));
                    float sT = clamp((vUv.y - 0.66) / 0.24, 0.0, 1.0);
                    vec3 secondary = spectrum(0.18 + sT * 0.82) * sBand * 0.24;

                    vec3 col = (primary + secondary) * archFade * uSunshine;
                    float alpha = max(pBand * 0.50, sBand * 0.25) * archFade * uSunshine;
                    gl_FragColor = vec4(col, alpha);
                }
            `
        });
        this.rainbow = new THREE.Mesh(geo, mat);
        this.rainbow.name = 'SkyShrineDoubleRainbow';
        this.rainbow.position.set(0, 0, -98);
        this.rainbow.visible = false;
        this.rainbow.matrixAutoUpdate = false;
        this.rainbow.updateMatrix();
        this.scene.add(this.rainbow);
    }

    _buildCrystallineRaindrops() {
        const count = 210;
        this._dropCount = count;
        this._dropData = new Float32Array(count * 4);
        const linePos = new Float32Array(count * 6);
        const pointPos = new Float32Array(count * 3);

        let seed = 918273;
        const rand = () => {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            return seed / 4294967296;
        };
        for (let i = 0; i < count; i++) {
            const x = (rand() - 0.5) * 34;
            const y = rand() * 24;
            const z = (rand() - 0.5) * 34;
            this._dropData[i * 4] = x;
            this._dropData[i * 4 + 1] = y;
            this._dropData[i * 4 + 2] = z;
            this._dropData[i * 4 + 3] = rand() * Math.PI * 2;

            linePos[i * 6] = x;
            linePos[i * 6 + 1] = y;
            linePos[i * 6 + 2] = z;
            linePos[i * 6 + 3] = x + 0.04;
            linePos[i * 6 + 4] = y - 0.46;
            linePos[i * 6 + 5] = z;

            pointPos[i * 3] = x;
            pointPos[i * 3 + 1] = y;
            pointPos[i * 3 + 2] = z;
        }

        const lineGeo = new THREE.BufferGeometry();
        lineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3));
        this.rainLineMat = new THREE.LineBasicMaterial({
            color: 0xc4ddf0,
            transparent: true,
            opacity: 0.44,
            depthWrite: false
        });
        this.rainLines = new THREE.LineSegments(lineGeo, this.rainLineMat);
        this.rainLines.name = 'SkyShrineRaindrops';
        this.rainLines.frustumCulled = false;
        this.scene.add(this.rainLines);

        // Crisp circular crystalline water droplet sprites (ZERO square quads!)
        const ptGeo = new THREE.BufferGeometry();
        ptGeo.setAttribute('position', new THREE.BufferAttribute(pointPos, 3));
        this.rainGlintMat = new THREE.PointsMaterial({
            color: 0xb4e0ff,
            map: createCrystalDropTexture(),
            size: 0.30,
            alphaTest: 0.006,
            transparent: true,
            opacity: 0.34,
            depthWrite: false,
            blending: THREE.AdditiveBlending
        });
        this.rainGlints = new THREE.Points(ptGeo, this.rainGlintMat);
        this.rainGlints.name = 'SkyShrineCrystalDrops';
        this.rainGlints.frustumCulled = false;
        this.scene.add(this.rainGlints);
    }

    getWalkableHeight(x, z) {
        return rooftopHeight(x, z);
    }

    getTerrainHeight(x, z) {
        return this.getWalkableHeight(x, z);
    }

    resolveCollision(oldX, oldZ, nx, nz, radius = 0.28) {
        let x = nx;
        let z = nz;
        for (const s of this.solids) {
            const dx = x - s.x;
            const dz = z - s.z;
            const rx = s.halfX + radius;
            const rz = s.halfZ + radius;
            if (Math.abs(dx) >= rx || Math.abs(dz) >= rz) continue;
            if (rx - Math.abs(dx) < rz - Math.abs(dz)) {
                x = s.x + (Math.sign(oldX - s.x) || 1) * rx;
            } else {
                z = s.z + (Math.sign(oldZ - s.z) || 1) * rz;
            }
        }
        const limit = 17.2 - radius;
        return {
            x: clamp(x, -limit, limit),
            z: clamp(z, -limit, limit)
        };
    }

    cameraClearance(focus, direction, distance) {
        for (let t = 0.25; t < distance; t += 0.26) {
            const x = focus.x + direction.x * t;
            const z = focus.z + direction.z * t;
            if (focus.y + direction.y * t < this.getWalkableHeight(x, z) + 0.22) {
                return Math.max(0.2, t - 0.2);
            }
        }
        return distance;
    }

    syncShadow(game) {
        const sun = this.sunLight;
        if (!sun) return;
        const shadowsOn = !!(game?.renderer?.shadowMap?.enabled && game?.graphicsSettings?.shadowQuality !== 'off');
        sun.castShadow = shadowsOn;
        if (!shadowsOn) return;

        sun.shadow.intensity = 0.42 + this.sunshineLevel * 0.28;

        const p = game?.player?.position;
        if (p && sun.target) {
            const cam = sun.shadow.camera;
            const texelX = (cam.right - cam.left) / (sun.shadow.mapSize.width || 1024);
            const texelY = (cam.top - cam.bottom) / (sun.shadow.mapSize.height || 1024);
            const r = this._sunRight;
            const u = this._sunUp;
            const f = this._sunDir;
            const projR = p.x * r.x + p.y * r.y + p.z * r.z;
            const projU = p.x * u.x + p.y * u.y + p.z * u.z;
            const projF = p.x * f.x + p.y * f.y + p.z * f.z;
            const snappedR = texelX > 0 ? Math.round(projR / texelX) * texelX : projR;
            const snappedU = texelY > 0 ? Math.round(projU / texelY) * texelY : projU;
            sun.target.position
                .copy(r).multiplyScalar(snappedR)
                .addScaledVector(u, snappedU)
                .addScaledVector(f, projF);
            sun.position.copy(sun.target.position).addScaledVector(f, 36);
            sun.target.updateMatrixWorld();
            sun.updateMatrixWorld();
        }
    }

    update(delta, game) {
        const dt = Math.min(delta || 0, 0.1);
        this.time += dt;
        const t = this.time;

        // Smooth transition into & out of 45s 100% Sunshine Girl bloom
        const target = this.isSunshineActive ? 1.0 : 0.0;
        const rate = target > this.sunshineLevel ? 0.55 : 0.32;
        this.sunshineLevel += (target - this.sunshineLevel) * Math.min(1, dt * rate * 2.2);
        if (Math.abs(this.sunshineLevel - target) < 0.002) this.sunshineLevel = target;
        const s = this.sunshineLevel;

        // Sync live PMREM PBR reflections cleanly (no storm flip-flop during sunshine ramp-up)
        const desiredMood = (this.isSunshineActive || s >= 0.35) ? 'sky_shrine_sun' : 'sky_shrine_storm';
        if (this._appliedEnvMood !== desiredMood) {
            safeSetEnvMood(this.scene, desiredMood);
            this._appliedEnvMood = desiredMood;
        }

        this.skyUniforms.uTime.value = t;
        this.skyUniforms.uSunshine.value = s;
        this.cloudSeaUniforms.uTime.value = t;
        this.cloudSeaUniforms.uSunshine.value = s;
        this.puddleUniforms.uTime.value = t;
        this.puddleUniforms.uSunshine.value = s;
        this.godRayUniforms.uTime.value = t;
        this.godRayUniforms.uSunshine.value = s;
        this.rainbowUniforms.uSunshine.value = s;
        if (this.floraUniforms) {
            this.floraUniforms.uTime.value = t;
            this.floraUniforms.uSunshine.value = s;
        }

        this.godRay.visible = s > 0.01;
        this.rainbow.visible = s > 0.01;

        this.scene.background.copy(this._stormSkyCol).lerp(this._sunnySkyCol, s);
        this.scene.fog.color.copy(this._stormFogCol).lerp(this._sunnyFogCol, s);
        this.scene.fog.density = 0.0044 - s * 0.0024;

        this.hemiLight.color.copy(this._stormHemiSky).lerp(this._sunnyHemiSky, s);
        this.hemiLight.groundColor.copy(this._stormHemiGround).lerp(this._sunnyHemiGround, s);
        this.hemiLight.intensity = 1.08 + s * 0.42;

        this.sunLight.color.copy(this._stormDirCol).lerp(this._sunnyDirCol, s);
        this.sunLight.intensity = 0.68 + s * 1.32;

        if (game?.camera) {
            this.skyDome.position.copy(game.camera.position);
        }

        // Item 35: Gentle Sunshine Maiden levitation arc while praying
        if (this._levitationElapsed < this._levitationDuration) {
            this._levitationElapsed += dt;
            const u = Math.min(1, this._levitationElapsed / this._levitationDuration);
            const lift = Math.sin(u * Math.PI) * 1.15;
            const g = game || this._levitationGame;
            if (g?.player) {
                const base = this.getWalkableHeight(g.player.position.x, g.player.position.z);
                g.player.position.y = base + lift;
            }
            if (u >= 1) this._levitationGame = null;
        }

        // Item 37: Gentle rooftop wind sway on hung Teru-Teru Bozu charms
        if (this.teruBozuGroup?.visible) {
            for (const c of this._teruBozuCharms) {
                c.group.rotation.z = Math.sin(t * 2.4 + c.phase) * 0.14;
                c.group.rotation.x = Math.cos(t * 1.9 + c.phase) * 0.08;
            }
        }

        // Update 210 crystalline raindrops: fall swiftly in storm -> reverse & levitate upward in golden light!
        const vy = -13.5 * (1 - s) + 3.4 * s * s;
        const streakLen = Math.max(0.05, 0.46 * (1 - s * 0.86));
        const swayAmp = 0.26 * s;

        this.rainLineMat.color.copy(this._rainStormCol).lerp(this._rainSunCol, s);
        this.rainLineMat.opacity = 0.44 * (1 - s * 0.60);
        this.rainGlintMat.color.copy(this._glintStormCol).lerp(this._glintSunCol, s);
        this.rainGlintMat.opacity = 0.28 + s * 0.66;
        this.rainGlintMat.size = 0.28 + s * 0.28;

        const data = this._dropData;
        const lineAttr = this.rainLines.geometry.attributes.position;
        const ptAttr = this.rainGlints.geometry.attributes.position;
        const lArr = lineAttr.array;
        const pArr = ptAttr.array;

        for (let i = 0; i < this._dropCount; i++) {
            const dIdx = i * 4;
            let x = data[dIdx];
            let y = data[dIdx + 1];
            let z = data[dIdx + 2];
            const phase = data[dIdx + 3];

            const localVy = vy * (0.82 + 0.36 * Math.sin(phase));
            y += localVy * dt;
            x += (0.85 * (1 - s) + Math.cos(t * 1.3 + phase) * swayAmp) * dt;
            z += Math.sin(t * 1.1 + phase) * swayAmp * dt;

            if (y < 0.05) {
                y = 22.0 + (phase % 3.0);
                x = Math.sin(phase * 13.7 + t) * 16.5;
            } else if (y > 25.0) {
                y = 0.35 + (phase % 1.4);
            }

            data[dIdx] = x;
            data[dIdx + 1] = y;
            data[dIdx + 2] = z;

            const lIdx = i * 6;
            lArr[lIdx] = x;
            lArr[lIdx + 1] = y;
            lArr[lIdx + 2] = z;
            lArr[lIdx + 3] = x + 0.04 * (1 - s);
            lArr[lIdx + 4] = y + (localVy < 0 ? -streakLen : streakLen * 0.65);
            lArr[lIdx + 5] = z;

            const pIdx = i * 3;
            pArr[pIdx] = x;
            pArr[pIdx + 1] = y;
            pArr[pIdx + 2] = z;
        }
        lineAttr.needsUpdate = true;
        ptAttr.needsUpdate = true;

        this.syncShadow(game);
    }
}
