import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const TEX_SIZE = 256;
const TEX_COUNT = TEX_SIZE * TEX_SIZE;
const ALLOWED_ATTRS = new Set(['position', 'normal', 'uv', 'color']);

function createNoiseField(seedInit) {
    const values = new Float32Array(TEX_COUNT);
    let seed = seedInit >>> 0;
    for (let i = 0; i < TEX_COUNT; i++) {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        values[i] = seed / 4294967296;
    }
    function sample(x, y, step) {
        const u = x / step;
        const v = y / step;
        const x0 = Math.floor(u);
        const y0 = Math.floor(v);
        const mask = (TEX_SIZE / step) - 1;
        const a = x0 & mask;
        const b = (x0 + 1) & mask;
        const p = (y0 & mask) * TEX_SIZE;
        const q = ((y0 + 1) & mask) * TEX_SIZE;
        const tx = u - x0;
        const ty = v - y0;
        const top = values[p + a] * (1 - tx) + values[p + b] * tx;
        const bot = values[q + a] * (1 - tx) + values[q + b] * tx;
        return top + (bot - top) * ty;
    }
    return { values, sample };
}

function finalizeTexture(pixels) {
    const tex = new THREE.DataTexture(pixels, TEX_SIZE, TEX_SIZE);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
}

const cache = {
    graniteMoss: null,
    agedCedar: null,
    ceramicTile: null,
    weatheredConcrete: null,
    haloGlow: null
};

/**
 * Smooth circular radial-gradient halo glow texture (64x64) with cubic falloff reaching
 * alpha = 0 by radius 0.94 so PointsMaterial lantern halos are always silky circles
 * and NEVER render as square quads. Includes headless Node DataTexture fallback.
 */
function getHaloGlowTexture() {
    if (cache.haloGlow) return cache.haloGlow;
    const size = 64;
    if (typeof document !== 'undefined') {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        const img = ctx.createImageData(size, size);
        const data = img.data;
        const half = size * 0.5;
        for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) {
                const dx = (x + 0.5 - half) / half;
                const dy = (y + 0.5 - half) / half;
                const r = Math.hypot(dx, dy);
                const t = Math.max(0, 1 - r / 0.94);
                const a = t * t * t;
                const idx = (y * size + x) * 4;
                data[idx] = 255;
                data[idx + 1] = 255;
                data[idx + 2] = 255;
                data[idx + 3] = Math.round(a * 255);
            }
        }
        ctx.putImageData(img, 0, 0);
        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.needsUpdate = true;
        cache.haloGlow = tex;
        return tex;
    }

    const pixels = new Uint8Array(size * size * 4);
    const half = size * 0.5;
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const dx = (x + 0.5 - half) / half;
            const dy = (y + 0.5 - half) / half;
            const r = Math.hypot(dx, dy);
            const t = Math.max(0, 1 - r / 0.94);
            const a = t * t * t;
            const idx = (y * size + x) * 4;
            pixels[idx] = 255;
            pixels[idx + 1] = 255;
            pixels[idx + 2] = 255;
            pixels[idx + 3] = Math.round(a * 255);
        }
    }
    const tex = new THREE.DataTexture(pixels, size, size);
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    cache.haloGlow = tex;
    return tex;
}

/**
 * Carved temple granite + organic lichen/moss grain (recommended uvScale: 2.3).
 */
export function graniteMoss() {
    if (cache.graniteMoss) return cache.graniteMoss;
    const pixels = new Uint8Array(TEX_COUNT * 4);
    const { values, sample } = createNoiseField(4921548);
    for (let i = 0; i < TEX_COUNT; i++) {
        const x = i % TEX_SIZE;
        const y = i >> 8;
        const n = sample(x, y, 32) * 0.35 + sample(x, y, 8) * 0.28 + sample(x, y, 4) * 0.20 + values[i] * 0.17;
        const moss = THREE.MathUtils.smoothstep(n, 0.57, 0.71);
        const chisel = Math.sin((y / TEX_SIZE) * Math.PI * 16 + sample(x, y, 16) * 1.4) * 5;
        const light = THREE.MathUtils.clamp(172 + (n - 0.5) * 480 + (values[i] - 0.5) * 62 + chisel, 48, 255);
        pixels[4 * i] = light * (1 - 0.41 * moss);
        pixels[4 * i + 1] = light;
        pixels[4 * i + 2] = light * (1 - 0.68 * moss);
        pixels[4 * i + 3] = 255;
    }
    cache.graniteMoss = finalizeTexture(pixels);
    return cache.graniteMoss;
}

/**
 * Warm dark Japanese cypress (hinoki/cedar) grain + subtle plank joints (recommended uvScale: 1.8).
 */
export function agedCedar() {
    if (cache.agedCedar) return cache.agedCedar;
    const pixels = new Uint8Array(TEX_COUNT * 4);
    const { values, sample } = createNoiseField(8134291);
    for (let i = 0; i < TEX_COUNT; i++) {
        const x = i % TEX_SIZE;
        const y = i >> 8;
        // Directional wood fiber stretched along X with organic warp
        const warp = sample(x, y, 32) * 6.5 + sample(x, y, 16) * 2.5;
        const ring = 0.5 + 0.5 * Math.sin(((y + warp) / TEX_SIZE) * Math.PI * 36);
        const fineFiber = sample(x, y, 4) * 0.55 + values[i] * 0.45;
        const plankRow = y & 63;
        const plankSeam = (plankRow <= 1 || plankRow === 63) ? 0.66 : 1.0;
        const plankTone = 0.93 + 0.12 * (((y >> 6) * 37 + 11) % 5) / 4;
        const lum = THREE.MathUtils.clamp(
            (168 + (ring - 0.5) * 62 + (fineFiber - 0.5) * 38) * plankSeam * plankTone,
            52, 248
        );
        pixels[4 * i] = Math.min(255, lum * 1.04);
        pixels[4 * i + 1] = lum * 0.95;
        pixels[4 * i + 2] = lum * 0.85;
        pixels[4 * i + 3] = 255;
    }
    cache.agedCedar = finalizeTexture(pixels);
    return cache.agedCedar;
}

/**
 * Ribbed kawara slate/jade roof tiles + subtle patina (recommended uvScale: 1.4).
 */
export function ceramicTile() {
    if (cache.ceramicTile) return cache.ceramicTile;
    const pixels = new Uint8Array(TEX_COUNT * 4);
    const { values, sample } = createNoiseField(2379163);
    for (let i = 0; i < TEX_COUNT; i++) {
        const x = i % TEX_SIZE;
        const y = i >> 8;
        // 16 fluted tile ribs across X, 8 overlapping courses along Y
        const ribPhase = (x / TEX_SIZE) * Math.PI * 32;
        const rib = 0.5 + 0.5 * Math.cos(ribPhase);
        const courseY = y & 31;
        const lipShadow = courseY < 3 ? 0.58 + courseY * 0.14 : (courseY > 29 ? 1.08 : 1.0);
        const patina = THREE.MathUtils.smoothstep(
            sample(x, y, 32) * 0.5 + sample(x, y, 8) * 0.35 + values[i] * 0.15,
            0.54, 0.78
        );
        const grain = (sample(x, y, 4) - 0.5) * 26 + (values[i] - 0.5) * 18;
        const base = THREE.MathUtils.clamp((154 + (rib - 0.5) * 76 + grain) * lipShadow, 42, 250);
        pixels[4 * i] = base * (1 - 0.16 * patina);
        pixels[4 * i + 1] = Math.min(255, base * (1 + 0.06 * patina));
        pixels[4 * i + 2] = Math.min(255, base * (1 + 0.03 * patina));
        pixels[4 * i + 3] = 255;
    }
    cache.ceramicTile = finalizeTexture(pixels);
    return cache.ceramicTile;
}

/**
 * Makoto Shinkai damp concrete aggregate + formwork seams (recommended uvScale: 2.6).
 */
export function weatheredConcrete() {
    if (cache.weatheredConcrete) return cache.weatheredConcrete;
    const pixels = new Uint8Array(TEX_COUNT * 4);
    const { values, sample } = createNoiseField(6710924);
    for (let i = 0; i < TEX_COUNT; i++) {
        const x = i % TEX_SIZE;
        const y = i >> 8;
        const macro = sample(x, y, 32) * 0.42 + sample(x, y, 16) * 0.25;
        const aggregate = sample(x, y, 4) * 0.18 + values[i] * 0.15;
        // Subtle vertical rain/damp stains
        const dampStreak = sample(x, y >> 2, 16) * 0.65 + sample(x, y >> 1, 8) * 0.35;
        const damp = THREE.MathUtils.smoothstep(dampStreak, 0.58, 0.82);
        // Formwork panel seams every 128px + tie-rod holes
        const sx = x & 127;
        const sy = y & 127;
        const seam = (sx === 0 || sy === 0) ? 0.72 : ((sx === 1 || sy === 1) ? 0.88 : 1.0);
        const dxRod = (x & 63) - 32;
        const dyRod = (y & 63) - 32;
        const rod = (dxRod * dxRod + dyRod * dyRod) <= 5 ? 0.64 : 1.0;
        const lum = THREE.MathUtils.clamp(
            (188 + (macro + aggregate - 0.5) * 145) * seam * rod * (1 - 0.20 * damp),
            55, 250
        );
        pixels[4 * i] = lum * (1 - 0.05 * damp);
        pixels[4 * i + 1] = lum * (1 - 0.02 * damp);
        pixels[4 * i + 2] = Math.min(255, lum * (1 + 0.02 * damp));
        pixels[4 * i + 3] = 255;
    }
    cache.weatheredConcrete = finalizeTexture(pixels);
    return cache.weatheredConcrete;
}

function toVec3(p) {
    if (Array.isArray(p)) return new THREE.Vector3(p[0], p[1], p[2]);
    return new THREE.Vector3(p.x, p.y, p.z);
}

/**
 * Shared procedural architectural builder modeled after Kumorin Shrine & Outposts.
 * Merges solid, emissive, and additive lantern-halo batches into at most 2-3 draw calls.
 */
export function createCraftBuilder(group, texture, options = {}) {
    const {
        roughness = 0.74,
        metalness = 0.04,
        uvScale = 2.3,
        name = '',
        cameraSolid = false,
        haloColor = 0xffaf48,
        haloSize = 2.2,
        haloOpacity = 0.38
    } = options;

    const mapTex = texture || graniteMoss();
    const invScale = 1 / (uvScale || 2.3);
    const solids = [];
    const lights = [];
    const halos = [];
    const colorTmp = new THREE.Color();

    function put(geo, color, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, isLight = false) {
        let g = geo;
        if (g.index) {
            const nonIndexed = g.toNonIndexed();
            g.dispose();
            g = nonIndexed;
        }
        // Apply local pitch/roll first, then world yaw, then translation.
        if (rx) g.rotateX(rx);
        if (rz) g.rotateZ(rz);
        if (ry) g.rotateY(ry);
        if (x || y || z) g.translate(x, y, z);

        const pos = g.attributes.position;
        if (!pos || pos.count === 0) {
            g.dispose();
            return;
        }
        if (!g.attributes.normal) {
            g.computeVertexNormals();
        }
        const normal = g.attributes.normal;
        let uv = g.attributes.uv;
        if (!uv || uv.count !== pos.count) {
            uv = new THREE.BufferAttribute(new Float32Array(pos.count * 2), 2);
            g.setAttribute('uv', uv);
        }

        // Strip any stray attributes so mergeGeometries never fails on mismatched schemas.
        for (const attrName of Object.keys(g.attributes)) {
            if (!ALLOWED_ATTRS.has(attrName)) {
                g.deleteAttribute(attrName);
            }
        }

        colorTmp.set(color);
        const colors = new THREE.BufferAttribute(new Float32Array(pos.count * 3), 3);
        for (let i = 0; i < pos.count; i++) {
            const top = Math.abs(normal.getY(i)) > 0.65;
            const u = (top || Math.abs(normal.getZ(i)) > 0.5 ? pos.getX(i) : pos.getZ(i)) * invScale;
            const v = (top ? pos.getZ(i) : pos.getY(i)) * invScale;
            uv.setXY(i, u, v);
            colors.setXYZ(i, colorTmp.r, colorTmp.g, colorTmp.b);
        }
        g.setAttribute('color', colors);
        (isLight ? lights : solids).push(g);
    }

    function box(color, w, h, d, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0, isLight = false) {
        put(new THREE.BoxGeometry(w, h, d), color, x, y, z, rx, ry, rz, isLight);
    }

    function column(color, r1, r2, h, x = 0, y = 0, z = 0, segs = 12, rx = 0, ry = 0, rz = 0, isLight = false) {
        put(new THREE.CylinderGeometry(r1, r2, h, segs), color, x, y, z, rx, ry, rz, isLight);
    }

    function placeRotated(geo, col, ox, oy, oz, lx, ly, lz, ry, lrx = 0, lrz = 0, isLight = false) {
        const cosR = Math.cos(ry);
        const sinR = Math.sin(ry);
        const wx = ox + lx * cosR + lz * sinR;
        const wz = oz - lx * sinR + lz * cosR;
        put(geo, col, wx, oy + ly, wz, lrx, ry, lrz, isLight);
    }

    function curvedRoof(
        color,
        w,
        h,
        d,
        x,
        y,
        z,
        { flare = 0.54, tiers = 1, ry = 0, ridgeColor = 0x303940, trimColor = 0xc29552 } = {}
    ) {
        const tierCount = Math.max(1, Math.floor(tiers));
        const baseColor = new THREE.Color(color);
        const altColor = baseColor.clone().multiplyScalar(0.92).getHex();
        const courses = 5;
        const tierH = h / (1 + (tierCount - 1) * 0.72);

        for (let ti = 0; ti < tierCount; ti++) {
            const tScale = 1 - ti * 0.22;
            const tw = w * tScale;
            const td = d * tScale;
            const th = tierH * (1 - ti * 0.08);
            const yBase = ti * (tierH * 0.72);
            const halfW = Math.max(0.01, tw * 0.5);

            for (const side of [-1, 1]) {
                for (let k = 0; k < courses; k++) {
                    const t = k / (courses - 1);
                    const cw = tw * (1 - 0.16 * t);
                    const ch = Math.max(0.12, th * 0.16);
                    const cd = Math.max(0.22, (td * 0.56) / courses * 1.18);
                    const cy = yBase + th * (0.10 + 0.82 * t * t);
                    const cz = side * td * 0.44 * (1 - t);
                    const courseGeo = new THREE.BoxGeometry(cw, ch, cd, 12, 1, 1);
                    const pos = courseGeo.attributes.position;
                    for (let i = 0; i < pos.count; i++) {
                        const u = pos.getX(i) / halfW;
                        const u2 = u * u;
                        pos.setY(i, pos.getY(i) + flare * tScale * u2 * u2);
                    }
                    courseGeo.computeVertexNormals();
                    placeRotated(courseGeo, k % 2 ? altColor : color, x, y, z, 0, cy, cz, ry);
                }
            }

            // Ridge cap beam + flared brass/copper end finials
            const ridgeW = tw * 0.84;
            const ridgeH = Math.max(0.14, th * 0.16);
            const ridgeD = Math.max(0.24, td * 0.11);
            const ridgeY = yBase + th * 0.96;
            const ridgeGeo = new THREE.BoxGeometry(ridgeW, ridgeH, ridgeD, 10, 1, 1);
            const rPos = ridgeGeo.attributes.position;
            for (let i = 0; i < rPos.count; i++) {
                const u = rPos.getX(i) / halfW;
                const u2 = u * u;
                rPos.setY(i, rPos.getY(i) + flare * tScale * 0.65 * u2 * u2);
            }
            ridgeGeo.computeVertexNormals();
            placeRotated(ridgeGeo, ridgeColor, x, y, z, 0, ridgeY, 0, ry);

            // Brass ridge finials at both gable ends
            const endX = ridgeW * 0.5;
            const endU = endX / halfW;
            const endLift = flare * tScale * 0.65 * Math.pow(endU, 4);
            for (const endSign of [-1, 1]) {
                placeRotated(
                    new THREE.BoxGeometry(0.18 * tScale, ridgeH * 1.25, ridgeD * 1.16),
                    trimColor,
                    x, y, z,
                    endSign * endX, ridgeY + endLift + ridgeH * 0.14, 0,
                    ry
                );
            }
        }
    }

    function kumikoWindow(
        x,
        y,
        z,
        w,
        h,
        {
            frameColor = 0x49352c,
            glowColor = 0xffc067,
            cols = 4,
            rows = 3,
            ry = 0,
            depth = 0.14,
            addHalo = false
        } = {}
    ) {
        const frameThick = Math.min(0.09, Math.min(w, h) * 0.08);
        const barThick = Math.max(0.024, frameThick * 0.45);
        const innerW = Math.max(0.1, w - frameThick * 1.5);
        const innerH = Math.max(0.1, h - frameThick * 1.5);

        // Recessed warm glowing shoji paper pane
        placeRotated(
            new THREE.BoxGeometry(innerW, innerH, depth * 0.34),
            glowColor,
            x, y, z,
            0, 0, -depth * 0.18,
            ry, 0, 0, true
        );

        // Outer timber frame (top, bottom, left, right)
        placeRotated(new THREE.BoxGeometry(w, frameThick, depth), frameColor, x, y, z, 0, (h - frameThick) * 0.5, 0, ry);
        placeRotated(new THREE.BoxGeometry(w, frameThick, depth), frameColor, x, y, z, 0, -(h - frameThick) * 0.5, 0, ry);
        placeRotated(new THREE.BoxGeometry(frameThick, h, depth), frameColor, x, y, z, -(w - frameThick) * 0.5, 0, 0, ry);
        placeRotated(new THREE.BoxGeometry(frameThick, h, depth), frameColor, x, y, z, (w - frameThick) * 0.5, 0, 0, ry);

        // Protruding fine wooden kumiko lattice
        const latticeZ = depth * 0.24;
        const latticeD = depth * 0.46;
        const cCount = Math.max(1, Math.floor(cols));
        const rCount = Math.max(1, Math.floor(rows));
        for (let c = 1; c < cCount; c++) {
            const lx = -innerW * 0.5 + (innerW * c) / cCount;
            placeRotated(new THREE.BoxGeometry(barThick, innerH, latticeD), frameColor, x, y, z, lx, 0, latticeZ, ry);
        }
        for (let r = 1; r < rCount; r++) {
            const ly = -innerH * 0.5 + (innerH * r) / rCount;
            placeRotated(new THREE.BoxGeometry(innerW, barThick, latticeD), frameColor, x, y, z, 0, ly, latticeZ, ry);
        }

        if (addHalo) {
            const sinR = Math.sin(ry);
            const cosR = Math.cos(ry);
            const hzOffset = depth * 0.65;
            halos.push(x + hzOffset * sinR, y, z + hzOffset * cosR);
        }
    }

    function lantern(x, y, z, { style = 'stone', scale = 1, glowColor = 0xffc067, addHalo = true } = {}) {
        const s = scale;
        if (style === 'hanging') {
            const iron = 0x262d30;
            const redRib = 0x9c2c24;
            const brass = 0xc29552;
            // Top suspension rod & cap (y is lantern top anchor)
            column(iron, 0.018 * s, 0.018 * s, 0.22 * s, x, y - 0.11 * s, z, 6);
            column(iron, 0.16 * s, 0.19 * s, 0.07 * s, x, y - 0.24 * s, z, 10);
            // Glowing paper lantern core (barrels slightly via 2 stacked tapered sections)
            column(glowColor, 0.17 * s, 0.23 * s, 0.24 * s, x, y - 0.39 * s, z, 10, 0, 0, 0, true);
            column(glowColor, 0.23 * s, 0.17 * s, 0.24 * s, x, y - 0.63 * s, z, 10, 0, 0, 0, true);
            // Decorative horizontal red lacquer bands
            for (const dy of [-0.31, -0.51, -0.71]) {
                const rad = dy === -0.51 ? 0.238 * s : 0.205 * s;
                column(redRib, rad, rad, 0.026 * s, x, y + dy * s, z, 10);
            }
            // Bottom cap & hanging brass tassel
            column(iron, 0.18 * s, 0.14 * s, 0.065 * s, x, y - 0.78 * s, z, 10);
            column(brass, 0.025 * s, 0.055 * s, 0.18 * s, x, y - 0.90 * s, z, 8);
            if (addHalo) {
                halos.push(x, y - 0.51 * s, z);
            }
            return;
        }

        // Traditional carved stone toro lantern (y is ground base)
        const slate = 0x404546;
        const stone = 0x797c73;
        const brass = 0xc29552;
        column(slate, 0.46 * s, 0.55 * s, 0.24 * s, x, y + 0.10 * s, z, 8);
        column(stone, 0.20 * s, 0.27 * s, 0.85 * s, x, y + 0.61 * s, z, 8);
        column(stone, 0.49 * s, 0.22 * s, 0.19 * s, x, y + 1.12 * s, z, 8);
        box(slate, 0.80 * s, 0.09 * s, 0.80 * s, x, y + 1.25 * s, z);
        box(glowColor, 0.53 * s, 0.51 * s, 0.53 * s, x, y + 1.54 * s, z, 0, 0, 0, true);
        if (addHalo) {
            halos.push(x, y + 1.54 * s, z + 0.32 * s, x, y + 1.54 * s, z - 0.32 * s);
        }
        for (const i of [-1, 1]) {
            for (const j of [-1, 1]) {
                box(slate, 0.085 * s, 0.55 * s, 0.085 * s, x + i * 0.27 * s, y + 1.54 * s, z + j * 0.27 * s);
                box(slate, 0.024 * s, 0.53 * s, 0.026 * s, x + i * 0.09 * s, y + 1.54 * s, z + j * 0.27 * s);
            }
        }
        column(slate, 0.62 * s, 0.68 * s, 0.11 * s, x, y + 1.83 * s, z, 8);
        column(0x45574b, 0.12 * s, 0.65 * s, 0.33 * s, x, y + 2.05 * s, z, 8);
        column(brass, 0.05 * s, 0.13 * s, 0.16 * s, x, y + 2.29 * s, z, 8);
    }

    function catenaryRope(
        p0,
        p1,
        { sag = 0.6, strands = 3, radius = 0.05, color = 0x9d754b, shideCount = 4, tasselCount = 3 } = {}
    ) {
        const a = toVec3(p0);
        const b = toVec3(p1);
        const span = b.clone().sub(a);
        const dist = span.length();
        if (dist < 0.05) return;

        const dir = span.clone().normalize();
        const upRef = Math.abs(dir.y) > 0.9 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
        const side = new THREE.Vector3().crossVectors(dir, upRef).normalize();
        const up = new THREE.Vector3().crossVectors(side, dir).normalize();
        const ropeYaw = Math.atan2(dir.x, dir.z);

        const pointAt = (t) => {
            const p = new THREE.Vector3().lerpVectors(a, b, t);
            p.y -= 4 * sag * t * (1 - t);
            return p;
        };

        const strandCount = Math.max(1, Math.floor(strands));
        const segs = Math.max(18, Math.min(72, Math.round(dist * 10)));
        const twists = Math.max(2, dist * 1.8);
        const altTone = new THREE.Color(color).multiplyScalar(1.16).getHex();

        for (let s = 0; s < strandCount; s++) {
            const pts = [];
            const phaseOffset = (s * Math.PI * 2) / strandCount;
            const offsetR = strandCount > 1 ? radius * 0.92 : 0;
            for (let i = 0; i <= segs; i++) {
                const t = i / segs;
                const center = pointAt(t);
                if (offsetR > 0) {
                    const ang = t * twists * Math.PI * 2 + phaseOffset;
                    center.addScaledVector(up, Math.cos(ang) * offsetR);
                    center.addScaledVector(side, Math.sin(ang) * offsetR);
                }
                pts.push(center);
            }
            const curve = new THREE.CatmullRomCurve3(pts);
            const tube = new THREE.TubeGeometry(curve, segs, radius, 5, false);
            put(tube, s === 0 ? altTone : color, 0, 0, 0);
        }

        const pine = 0x49352c;
        for (let k = 0; k < tasselCount; k++) {
            const t = (k + 1) / (tasselCount + 1);
            const p = pointAt(t);
            column(color, radius * 0.85, radius * 2.8, radius * 9.0, p.x, p.y - radius * 5.2, p.z, 10);
            column(pine, radius * 1.45, radius * 1.65, radius * 1.2, p.x, p.y - radius * 2.8, p.z, 10);
        }

        const shideW = Math.max(0.11, radius * 2.8);
        const shideH = Math.max(0.20, radius * 5.0);
        const shideD = Math.max(0.025, radius * 0.55);
        for (let k = 0; k < shideCount; k++) {
            const t = (k + 0.5) / shideCount;
            const p = pointAt(t);
            for (let fold = 0; fold < 4; fold++) {
                const tilt = (fold % 2 === 0 ? 0.68 : -0.68);
                const dy = -(radius * 2.1 + fold * shideH * 0.62);
                const dx = (fold % 2) * shideW * 0.14;
                placeRotated(
                    new THREE.BoxGeometry(shideW, shideH, shideD),
                    0xfffcef,
                    p.x, p.y, p.z,
                    dx, dy, 0,
                    ropeYaw + Math.PI * 0.5,
                    0, tilt
                );
            }
        }
    }

    function finish() {
        let solidMesh = null;
        let lightMesh = null;
        let haloPoints = null;

        if (solids.length > 0) {
            const mergedSolid = mergeGeometries(solids, false);
            for (const g of solids) g.dispose();
            solids.length = 0;
            if (mergedSolid) {
                const solidMat = new THREE.MeshStandardMaterial({
                    vertexColors: true,
                    map: mapTex,
                    roughness,
                    metalness
                });
                solidMesh = new THREE.Mesh(mergedSolid, solidMat);
                if (name) solidMesh.name = `${name}_Solid`;
                solidMesh.castShadow = true;
                solidMesh.receiveShadow = true;
                if (cameraSolid) solidMesh.userData.cameraSolid = true;
                solidMesh.matrixAutoUpdate = false;
                solidMesh.updateMatrix();
                if (group) group.add(solidMesh);
            }
        }

        if (lights.length > 0) {
            const mergedLight = mergeGeometries(lights, false);
            for (const g of lights) g.dispose();
            lights.length = 0;
            if (mergedLight) {
                const lightMat = new THREE.MeshBasicMaterial({
                    vertexColors: true,
                    toneMapped: false
                });
                lightMesh = new THREE.Mesh(mergedLight, lightMat);
                if (name) lightMesh.name = `${name}_Light`;
                lightMesh.castShadow = false;
                lightMesh.receiveShadow = false;
                lightMesh.matrixAutoUpdate = false;
                lightMesh.updateMatrix();
                if (group) group.add(lightMesh);
            }
        }

        if (halos.length > 0) {
            const haloGeo = new THREE.BufferGeometry();
            haloGeo.setAttribute('position', new THREE.Float32BufferAttribute(halos, 3));
            const haloMat = new THREE.PointsMaterial({
                color: haloColor,
                map: getHaloGlowTexture(),
                size: Math.min(haloSize, 2.0),
                alphaTest: 0.004,
                transparent: true,
                opacity: haloOpacity,
                depthWrite: false,
                blending: THREE.AdditiveBlending
            });
            haloPoints = new THREE.Points(haloGeo, haloMat);
            if (name) haloPoints.name = `${name}_Halos`;
            haloPoints.matrixAutoUpdate = false;
            haloPoints.updateMatrix();
            if (group) group.add(haloPoints);
        }

        return { solidMesh, lightMesh, haloPoints };
    }

    return {
        put,
        box,
        column,
        curvedRoof,
        kumikoWindow,
        lantern,
        catenaryRope,
        halos,
        finish
    };
}
