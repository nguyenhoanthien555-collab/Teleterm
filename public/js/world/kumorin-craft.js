import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pbrAssetLoader } from './pbr-asset-loader.js';

const TEX_SIZE = 512;
const TEX_SHIFT = 9;
const TEX_MASK = TEX_SIZE - 1;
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
        const p = (y0 & mask) << TEX_SHIFT;
        const q = ((y0 + 1) & mask) << TEX_SHIFT;
        const tx = u - x0;
        const ty = v - y0;
        const top = values[p + a] * (1 - tx) + values[p + b] * tx;
        const bot = values[q + a] * (1 - tx) + values[q + b] * tx;
        return top + (bot - top) * ty;
    }
    return { values, sample };
}

function finalizeDataMap(pixels, colorSpace = null) {
    const tex = new THREE.DataTexture(pixels, TEX_SIZE, TEX_SIZE);
    if (colorSpace !== null) tex.colorSpace = colorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    return tex;
}

/**
 * Derive seamless tangent-space normalMap and roughnessMap DataTextures from
 * per-texel height and roughness scalar fields (both length TEX_COUNT, [0..1]).
 */
function buildPbrMaps(heightField, roughnessField, normalStrength, normalScale) {
    const normalPixels = new Uint8Array(TEX_COUNT * 4);
    const roughPixels = new Uint8Array(TEX_COUNT * 4);
    let roughSum = 0;

    for (let y = 0; y < TEX_SIZE; y++) {
        const ym = ((y - 1) & TEX_MASK) << TEX_SHIFT;
        const yc = y << TEX_SHIFT;
        const yp = ((y + 1) & TEX_MASK) << TEX_SHIFT;
        for (let x = 0; x < TEX_SIZE; x++) {
            const xm = (x - 1) & TEX_MASK;
            const xp = (x + 1) & TEX_MASK;
            const idx = yc + x;

            // Toroidal 3x3 Sobel gradient for crisp, tileable tangent-space normals
            const tl = heightField[ym + xm];
            const tc = heightField[ym + x];
            const tr = heightField[ym + xp];
            const ml = heightField[yc + xm];
            const mr = heightField[yc + xp];
            const bl = heightField[yp + xm];
            const bc = heightField[yp + x];
            const br = heightField[yp + xp];

            const dx = (tr + 2 * mr + br) - (tl + 2 * ml + bl);
            const dy = (bl + 2 * bc + br) - (tl + 2 * tc + tr);
            const nx = -dx * normalStrength;
            const ny = -dy * normalStrength;
            const invLen = 1 / Math.hypot(nx, ny, 1.0);

            const p4 = idx << 2;
            normalPixels[p4] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
            normalPixels[p4 + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
            normalPixels[p4 + 2] = Math.round((invLen * 0.5 + 0.5) * 255);
            normalPixels[p4 + 3] = 255;

            const rVal = THREE.MathUtils.clamp(roughnessField[idx], 0.18, 0.99);
            roughSum += rVal;
            const rByte = Math.round(rVal * 255);
            roughPixels[p4] = rByte;
            roughPixels[p4 + 1] = rByte;
            roughPixels[p4 + 2] = rByte;
            roughPixels[p4 + 3] = 255;
        }
    }

    const normalMap = finalizeDataMap(normalPixels, THREE.NoColorSpace);
    const roughnessMap = finalizeDataMap(roughPixels, THREE.NoColorSpace);
    return {
        normalMap,
        roughnessMap,
        normalScale,
        roughnessMean: roughSum / TEX_COUNT
    };
}

function finalizeTexture(pixels, pbr = null, pbrMeta = null) {
    const tex = finalizeDataMap(pixels);
    if (pbr) {
        tex.userData.pbr = pbr;
    }
    if (pbrMeta) {
        tex.userData.pbrKey = pbrMeta.pbrKey;
        tex.userData.mossStrength = pbrMeta.mossStrength ?? 0.0;
        tex.userData.preserveClearcoat = Boolean(pbrMeta.preserveClearcoat);
    }
    return tex;
}

const trackedCraftMaterials = new Set();
let craftPbrEnabled = true;
let craftLoaderSubscribed = false;

function blendPbrAlbedoDetailCanvas(baseTex, pbrAlbedo) {
    if (typeof document === 'undefined' || !pbrAlbedo?.image) return null;
    try {
        const img = pbrAlbedo.image;
        const size = 512;
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, size, size);
        // Luminance-balanced detail overlay keeping neutral bright base for vertex color tinting
        const data = ctx.getImageData(0, 0, size, size);
        const px = data.data;
        let lumSum = 0;
        const count = size * size;
        for (let i = 0; i < px.length; i += 4) {
            lumSum += 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
        }
        const meanLum = Math.max(32, lumSum / count);
        const targetMean = 196;
        const gain = targetMean / meanLum;
        for (let i = 0; i < px.length; i += 4) {
            const luma = 0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2];
            // Softly desaturate toward neutral bright luminance so architectural vertexColors stay faithful
            const r = (px[i] * 0.42 + luma * 0.58) * gain;
            const g = (px[i + 1] * 0.42 + luma * 0.58) * gain;
            const b = (px[i + 2] * 0.42 + luma * 0.58) * gain;
            px[i] = Math.max(36, Math.min(246, Math.round(r)));
            px[i + 1] = Math.max(36, Math.min(246, Math.round(g)));
            px[i + 2] = Math.max(36, Math.min(246, Math.round(b)));
        }
        ctx.putImageData(data, 0, 0);
        const out = new THREE.CanvasTexture(canvas);
        out.colorSpace = THREE.SRGBColorSpace;
        out.wrapS = out.wrapT = THREE.RepeatWrapping;
        out.generateMipmaps = true;
        out.minFilter = THREE.LinearMipmapLinearFilter;
        out.magFilter = THREE.LinearFilter;
        out.anisotropy = 8;
        out.needsUpdate = true;
        return out;
    } catch {
        return null;
    }
}

const neutralPbrAlbedoCache = new Map();

function applyPbrSetToCraftMaterial(mat, set) {
    if (!mat || !mat.userData?.proceduralPbr) return;
    const base = mat.userData.proceduralPbr;
    if (!craftPbrEnabled || !set?.ready) {
        mat.map = base.map;
        mat.normalMap = base.normalMap;
        mat.roughnessMap = base.roughnessMap;
        if (base.normalScale) mat.normalScale.copy(base.normalScale);
        mat.roughness = base.roughness;
        if (mat.userData.craftUniforms) {
            mat.userData.craftUniforms.tPbrAlbedo.value = base.map;
            mat.userData.craftUniforms.uPbrReady.value = 0.0;
        }
        mat.needsUpdate = true;
        return;
    }

    mat.normalMap = set.normal;
    if (base.normalScale) {
        const s = Math.max(0.35, Math.min(1.25, set.normalScale ?? base.normalScale.x));
        mat.normalScale.set(s, s);
    }
    if (base.useTextureRoughness !== false && set.roughness) {
        mat.roughnessMap = set.roughness;
        mat.roughness = base.hasExplicitRoughness
            ? THREE.MathUtils.clamp(base.requestedRoughness, 0.32, 1.0)
            : THREE.MathUtils.clamp(set.roughnessScale ?? 0.92, 0.35, 1.0);
    }

    if (mat.userData.craftUniforms) {
        mat.userData.craftUniforms.tPbrAlbedo.value = set.albedo;
        mat.userData.craftUniforms.uPbrReady.value = 1.0;
    } else if (set.albedo) {
        let blended = neutralPbrAlbedoCache.get(set.key);
        if (!blended) {
            blended = blendPbrAlbedoDetailCanvas(base.map, set.albedo);
            if (blended) neutralPbrAlbedoCache.set(set.key, blended);
        }
        if (blended) mat.map = blended;
    }
    mat.needsUpdate = true;
}

function ensureCraftPbrSubscription() {
    if (craftLoaderSubscribed) return;
    craftLoaderSubscribed = true;
    pbrAssetLoader.subscribe((key, set) => {
        if (!set?.ready) return;
        for (const mat of trackedCraftMaterials) {
            if (mat.userData?.pbrKey === key) {
                applyPbrSetToCraftMaterial(mat, set);
            }
        }
    });
}

export function upgradeCraftMaterialsWithPbr(enabled = true) {
    craftPbrEnabled = Boolean(enabled);
    for (const mat of trackedCraftMaterials) {
        const key = mat.userData?.pbrKey;
        const set = key ? pbrAssetLoader.getPbrSetSync(key) : null;
        applyPbrSetToCraftMaterial(mat, set);
    }
}

const cache = {
    graniteMoss: null,
    agedCedar: null,
    ceramicTile: null,
    weatheredConcrete: null,
    ancientMossyBark: null,
    enamelPaintedMetal: null,
    haloGlow: null
};

/**
 * Smooth circular radial-gradient halo glow texture (64x64) with cubic falloff reaching
 * alpha = 0 by radius 0.94 so PointsMaterial lantern halos & particles are always silky
 * circles and NEVER render as square quads. Includes headless Node DataTexture fallback.
 */
export function haloGlowTexture() {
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

function getHaloGlowTexture() {
    return haloGlowTexture();
}

/**
 * Carved temple granite + organic lichen/moss grain (512x512 PBR, recommended uvScale: 2.3).
 */
export function graniteMoss() {
    if (cache.graniteMoss) return cache.graniteMoss;
    const pixels = new Uint8Array(TEX_COUNT * 4);
    const heightField = new Float32Array(TEX_COUNT);
    const roughField = new Float32Array(TEX_COUNT);
    const { values, sample } = createNoiseField(4921548);
    for (let i = 0; i < TEX_COUNT; i++) {
        const x = i & TEX_MASK;
        const y = i >> TEX_SHIFT;
        const macro = sample(x, y, 64) * 0.34 + sample(x, y, 16) * 0.28;
        const mid = sample(x, y, 8) * 0.20 + sample(x, y, 4) * 0.10;
        const grain = values[i] * 0.08;
        const n = macro + mid + grain;
        const moss = THREE.MathUtils.smoothstep(n, 0.56, 0.70);
        const chiselWave = Math.sin((y / TEX_SIZE) * Math.PI * 16 + sample(x, y, 32) * 1.45);
        const chisel = chiselWave * 6;
        // Subtle weathered ashlar joint & mineral fleck micro-pitting
        const jointY = y & 255;
        const joint = (jointY <= 1 || jointY === 255) ? 0.80 : ((jointY === 2 || jointY === 254) ? 0.92 : 1.0);
        const dampStreak = sample(x, y >> 2, 32) * 0.65 + sample(x, y >> 1, 16) * 0.35;
        const damp = THREE.MathUtils.smoothstep(dampStreak, 0.60, 0.82) * (1 - moss);

        const light = THREE.MathUtils.clamp(
            (172 + (n - 0.5) * 460 + (values[i] - 0.5) * 58 + chisel) * joint * (1 - 0.10 * damp),
            48, 255
        );
        const p4 = i << 2;
        pixels[p4] = light * (1 - 0.41 * moss);
        pixels[p4 + 1] = light;
        pixels[p4 + 2] = light * (1 - 0.68 * moss);
        pixels[p4 + 3] = 255;

        const jointDepth = joint < 0.85 ? -0.26 : (joint < 0.96 ? -0.10 : 0.0);
        heightField[i] = THREE.MathUtils.clamp(
            0.46 + (macro - 0.31) * 0.85 + (mid - 0.15) * 0.72 + chiselWave * 0.06 + (values[i] - 0.5) * 0.14 + moss * 0.12 + jointDepth,
            0.0, 1.0
        );
        // Damp/quartz glints smoother (0.48..0.64), dry carved stone matte (0.80..0.90), moss & joints very rough (0.93..0.98)
        const stoneRough = 0.84 - damp * 0.28 + (0.5 - values[i]) * 0.10 + (joint < 0.95 ? 0.12 : 0.0);
        roughField[i] = THREE.MathUtils.clamp(THREE.MathUtils.lerp(stoneRough, 0.96, moss), 0.42, 0.98);
    }
    const pbr = buildPbrMaps(heightField, roughField, 1.55, 0.72);
    cache.graniteMoss = finalizeTexture(pixels, pbr, { pbrKey: 'granite_moss', mossStrength: 0.72 });
    return cache.graniteMoss;
}

/**
 * Warm dark Japanese cypress (hinoki/cedar) grain + subtle plank joints (512x512 PBR, recommended uvScale: 1.8).
 */
export function agedCedar() {
    if (cache.agedCedar) return cache.agedCedar;
    const pixels = new Uint8Array(TEX_COUNT * 4);
    const heightField = new Float32Array(TEX_COUNT);
    const roughField = new Float32Array(TEX_COUNT);
    const { values, sample } = createNoiseField(8134291);
    for (let i = 0; i < TEX_COUNT; i++) {
        const x = i & TEX_MASK;
        const y = i >> TEX_SHIFT;
        // Directional wood fiber stretched along X with organic warp
        const warp = sample(x, y, 64) * 13.0 + sample(x, y, 32) * 5.0 + sample(x, y, 16) * 2.0;
        const ring = 0.5 + 0.5 * Math.sin(((y + warp) / TEX_SIZE) * Math.PI * 36);
        const fineFiber = sample(x, y >> 1, 8) * 0.45 + sample(x, y, 4) * 0.30 + values[i] * 0.25;
        const plankRow = y & 127;
        const isDeepSeam = plankRow <= 1 || plankRow === 127;
        const isBevel = plankRow === 2 || plankRow === 3 || plankRow === 125 || plankRow === 126;
        const plankSeam = isDeepSeam ? 0.62 : (isBevel ? 0.86 : 1.0);
        const plankTone = 0.93 + 0.12 * (((y >> 7) * 37 + 11) % 5) / 4;
        const lum = THREE.MathUtils.clamp(
            (168 + (ring - 0.5) * 62 + (fineFiber - 0.5) * 40) * plankSeam * plankTone,
            50, 248
        );
        const p4 = i << 2;
        pixels[p4] = Math.min(255, lum * 1.04);
        pixels[p4 + 1] = lum * 0.95;
        pixels[p4 + 2] = lum * 0.85;
        pixels[p4 + 3] = 255;

        const seamDepth = isDeepSeam ? -0.44 : (isBevel ? -0.18 : 0.0);
        heightField[i] = THREE.MathUtils.clamp(
            0.55 + (ring - 0.5) * 0.24 + (fineFiber - 0.5) * 0.22 + seamDepth,
            0.0, 1.0
        );
        // Seasoned latewood grain smoother (0.54..0.68), open wood pores rougher (0.80..0.88), seams dry/dark (0.95)
        const woodRough = isDeepSeam ? 0.96 : (0.84 - ring * 0.22 + (0.5 - fineFiber) * 0.14);
        roughField[i] = THREE.MathUtils.clamp(woodRough, 0.48, 0.98);
    }
    const pbr = buildPbrMaps(heightField, roughField, 1.45, 0.66);
    cache.agedCedar = finalizeTexture(pixels, pbr, { pbrKey: 'aged_cedar', mossStrength: 0.0 });
    return cache.agedCedar;
}

/**
 * Ribbed kawara slate/jade roof tiles + subtle patina (512x512 PBR, recommended uvScale: 1.4).
 */
export function ceramicTile() {
    if (cache.ceramicTile) return cache.ceramicTile;
    const pixels = new Uint8Array(TEX_COUNT * 4);
    const heightField = new Float32Array(TEX_COUNT);
    const roughField = new Float32Array(TEX_COUNT);
    const { values, sample } = createNoiseField(2379163);
    for (let i = 0; i < TEX_COUNT; i++) {
        const x = i & TEX_MASK;
        const y = i >> TEX_SHIFT;
        // 16 fluted tile ribs across X, 8 overlapping courses along Y
        const ribPhase = (x / TEX_SIZE) * Math.PI * 32;
        const rib = 0.5 + 0.5 * Math.cos(ribPhase);
        const courseY = y & 63;
        const lipShadow = courseY < 5 ? 0.56 + courseY * 0.088 : (courseY > 59 ? 1.08 : 1.0);
        const patina = THREE.MathUtils.smoothstep(
            sample(x, y, 64) * 0.48 + sample(x, y, 16) * 0.34 + values[i] * 0.18,
            0.55, 0.79
        );
        const grain = (sample(x, y, 8) - 0.5) * 24 + (values[i] - 0.5) * 16;
        const base = THREE.MathUtils.clamp((154 + (rib - 0.5) * 78 + grain) * lipShadow, 42, 250);
        const p4 = i << 2;
        pixels[p4] = base * (1 - 0.16 * patina);
        pixels[p4 + 1] = Math.min(255, base * (1 + 0.06 * patina));
        pixels[p4 + 2] = Math.min(255, base * (1 + 0.03 * patina));
        pixels[p4 + 3] = 255;

        // Strong fluted tile rib profile + overlapping tile step lip
        const courseRamp = courseY < 5 ? (courseY / 5) * 0.30 : (0.30 + ((courseY - 5) / 58) * 0.24);
        heightField[i] = THREE.MathUtils.clamp(
            courseRamp + rib * 0.40 + (sample(x, y, 8) - 0.5) * 0.05 + patina * 0.04,
            0.0, 1.0
        );
        // Polished/rain-glazed kawara rib crowns smoother (0.30..0.46), troughs & patina rougher (0.64..0.95)
        const glazeRough = THREE.MathUtils.lerp(0.68, 0.34, rib) + (courseY < 5 ? 0.22 : 0.0) + (values[i] - 0.5) * 0.08;
        roughField[i] = THREE.MathUtils.clamp(THREE.MathUtils.lerp(glazeRough, 0.92, patina), 0.28, 0.96);
    }
    const pbr = buildPbrMaps(heightField, roughField, 1.85, 0.86);
    cache.ceramicTile = finalizeTexture(pixels, pbr, { pbrKey: 'kawara_roof', mossStrength: 0.0, preserveClearcoat: true });
    return cache.ceramicTile;
}

/**
 * Makoto Shinkai damp concrete aggregate + formwork seams (512x512 PBR, recommended uvScale: 2.6).
 */
export function weatheredConcrete() {
    if (cache.weatheredConcrete) return cache.weatheredConcrete;
    const pixels = new Uint8Array(TEX_COUNT * 4);
    const heightField = new Float32Array(TEX_COUNT);
    const roughField = new Float32Array(TEX_COUNT);
    const { values, sample } = createNoiseField(6710924);
    for (let i = 0; i < TEX_COUNT; i++) {
        const x = i & TEX_MASK;
        const y = i >> TEX_SHIFT;
        const macro = sample(x, y, 64) * 0.40 + sample(x, y, 32) * 0.26;
        const aggregate = sample(x, y, 8) * 0.18 + sample(x, y, 4) * 0.08 + values[i] * 0.08;
        // Subtle vertical rain/damp stains
        const dampStreak = sample(x, y >> 2, 32) * 0.62 + sample(x, y >> 1, 16) * 0.38;
        const damp = THREE.MathUtils.smoothstep(dampStreak, 0.57, 0.81);
        // Formwork panel seams every 256px + tie-rod cone holes every 128px
        const sx = x & 255;
        const sy = y & 255;
        const isSeam = sx <= 1 || sy <= 1;
        const isSeamEdge = !isSeam && (sx === 2 || sy === 2 || sx === 255 || sy === 255);
        const seam = isSeam ? 0.70 : (isSeamEdge ? 0.88 : 1.0);
        const dxRod = (x & 127) - 64;
        const dyRod = (y & 127) - 64;
        const rodDistSq = dxRod * dxRod + dyRod * dyRod;
        const isRod = rodDistSq <= 20;
        const rod = isRod ? (0.60 + (rodDistSq / 20) * 0.22) : 1.0;

        const lum = THREE.MathUtils.clamp(
            (188 + (macro + aggregate - 0.5) * 145) * seam * rod * (1 - 0.21 * damp),
            54, 250
        );
        const p4 = i << 2;
        pixels[p4] = lum * (1 - 0.05 * damp);
        pixels[p4 + 1] = lum * (1 - 0.02 * damp);
        pixels[p4 + 2] = Math.min(255, lum * (1 + 0.03 * damp));
        pixels[p4 + 3] = 255;

        const seamDepth = isSeam ? -0.34 : (isSeamEdge ? -0.12 : 0.0);
        const rodDepth = isRod ? -0.36 * (1 - rodDistSq / 22) : 0.0;
        heightField[i] = THREE.MathUtils.clamp(
            0.54 + (macro - 0.33) * 0.45 + (aggregate - 0.17) * 0.75 + (values[i] - 0.5) * 0.10 + seamDepth + rodDepth,
            0.0, 1.0
        );
        // Damp vertical rain streaks smoother (0.36..0.54), dry aggregate rough (0.82..0.92), seams & tie-holes dusty (0.94..0.98)
        const dryRough = 0.87 + (0.5 - aggregate) * 0.14 + (isSeam || isRod ? 0.10 : 0.0);
        roughField[i] = THREE.MathUtils.clamp(THREE.MathUtils.lerp(dryRough, 0.40, damp), 0.34, 0.98);
    }
    const pbr = buildPbrMaps(heightField, roughField, 1.45, 0.62);
    cache.weatheredConcrete = finalizeTexture(pixels, pbr, { pbrKey: 'weathered_concrete', mossStrength: 0.28 });
    return cache.weatheredConcrete;
}

/**
 * Deeply furrowed ancient cedar/camphor bark + emerald moss pockets (512x512 PBR, recommended uvScale: 1.6).
 */
export function ancientMossyBark() {
    if (cache.ancientMossyBark) return cache.ancientMossyBark;
    const pixels = new Uint8Array(TEX_COUNT * 4);
    const heightField = new Float32Array(TEX_COUNT);
    const roughField = new Float32Array(TEX_COUNT);
    const { values, sample } = createNoiseField(9412735);
    for (let i = 0; i < TEX_COUNT; i++) {
        const x = i & TEX_MASK;
        const y = i >> TEX_SHIFT;
        // Deep vertical furrowed bark ridges with gnarly horizontal wander
        const wander = sample(x, y, 64) * 26.0 + sample(x, y, 32) * 10.0;
        const furrowPhase = ((x + wander) / TEX_SIZE) * Math.PI * 24;
        const primaryRidge = Math.pow(0.5 + 0.5 * Math.cos(furrowPhase), 0.75);
        const secondaryPhase = ((x * 2.0 - wander * 0.65) / TEX_SIZE) * Math.PI * 20;
        const secondaryRidge = 0.5 + 0.5 * Math.cos(secondaryPhase);
        const ridge = primaryRidge * 0.72 + secondaryRidge * 0.28;

        // Horizontal bark plate breaks & scaly fibrous detail
        const plateCrack = Math.abs(Math.sin((y / TEX_SIZE) * Math.PI * 14 + sample(x, y, 32) * 4.2));
        const plateMask = THREE.MathUtils.smoothstep(plateCrack, 0.04, 0.18);
        const fiber = sample(x >> 1, y, 8) * 0.55 + sample(x, y, 4) * 0.25 + values[i] * 0.20;

        // Organic emerald moss pockets thriving in sheltered hollows & damp patches
        const mossNoise = sample(x, y, 64) * 0.45 + sample(x, y, 16) * 0.35 + sample(x, y, 8) * 0.20;
        const creviceBias = 1.0 - THREE.MathUtils.smoothstep(ridge, 0.30, 0.76);
        const moss = THREE.MathUtils.smoothstep(mossNoise + creviceBias * 0.22, 0.64, 0.80);

        // Warm weathered brown-grey bark ridges with dark deep fissures
        const ridgeLum = (88 + ridge * 112 + (fiber - 0.5) * 44) * (0.76 + 0.24 * plateMask);
        const barkR = THREE.MathUtils.clamp(ridgeLum * 1.08, 30, 232);
        const barkG = THREE.MathUtils.clamp(ridgeLum * 0.94, 28, 212);
        const barkB = THREE.MathUtils.clamp(ridgeLum * 0.82, 24, 194);

        const mossLum = 96 + (mossNoise - 0.5) * 90 + (values[i] - 0.5) * 32;
        const mossR = THREE.MathUtils.clamp(mossLum * 0.62, 34, 150);
        const mossG = THREE.MathUtils.clamp(mossLum * 1.18, 62, 210);
        const mossB = THREE.MathUtils.clamp(mossLum * 0.56, 30, 138);

        const p4 = i << 2;
        pixels[p4] = THREE.MathUtils.lerp(barkR, mossR, moss);
        pixels[p4 + 1] = THREE.MathUtils.lerp(barkG, mossG, moss);
        pixels[p4 + 2] = THREE.MathUtils.lerp(barkB, mossB, moss);
        pixels[p4 + 3] = 255;

        heightField[i] = THREE.MathUtils.clamp(
            0.12 + ridge * 0.68 * (0.62 + 0.38 * plateMask) + (fiber - 0.5) * 0.16 + moss * 0.14,
            0.0, 1.0
        );
        // Deep crevices & emerald moss very matte (0.94..0.98); weathered bark crowns slightly less rough (0.80..0.90)
        const barkRough = THREE.MathUtils.lerp(0.95, 0.82, ridge * plateMask) + (0.5 - fiber) * 0.08;
        roughField[i] = THREE.MathUtils.clamp(THREE.MathUtils.lerp(barkRough, 0.97, moss), 0.74, 0.98);
    }
    const pbr = buildPbrMaps(heightField, roughField, 2.25, 1.15);
    cache.ancientMossyBark = finalizeTexture(pixels, pbr, { pbrKey: 'ancient_bark', mossStrength: 0.36 });
    return cache.ancientMossyBark;
}

/**
 * Vintage Japanese electric railcar painted steel — clean riveted panel seams, soft satin
 * enamel sheen with subtle weathered edge grime. Neutral bright base so vertex colors tint richly.
 */
export function enamelPaintedMetal() {
    if (cache.enamelPaintedMetal) return cache.enamelPaintedMetal;
    const pixels = new Uint8Array(TEX_COUNT * 4);
    const heightField = new Float32Array(TEX_COUNT);
    const roughField = new Float32Array(TEX_COUNT);
    const { values, sample } = createNoiseField(3141592);
    for (let i = 0; i < TEX_COUNT; i++) {
        const x = i & TEX_MASK;
        const y = i >> TEX_SHIFT;

        // Clean rolled-steel panel sheet seams every 256px (2x2 panels per tile)
        const px = x & 255;
        const py = y & 255;
        const isSeam = px <= 1 || py <= 1;
        const isSeamLip = !isSeam && (px === 2 || py === 2 || px === 255 || py === 255);

        // Raised rivet rows running parallel to panel seams (offset 10px from seam, spaced every 16px)
        let rivet = 0.0;
        if (px >= 7 && px <= 13) {
            const ry = (y & 15) - 8;
            const d2 = (px - 10) * (px - 10) + ry * ry;
            if (d2 < 7.5) rivet = Math.max(rivet, 1.0 - d2 / 7.5);
        }
        if (py >= 7 && py <= 13) {
            const rx = (x & 15) - 8;
            const d2 = rx * rx + (py - 10) * (py - 10);
            if (d2 < 7.5) rivet = Math.max(rivet, 1.0 - d2 / 7.5);
        }

        // Subtle sheet-metal oil-canning undulation + ultra-fine brushed lacquer grain
        const panelWave = sample(x, y, 64) * 0.55 + sample(x, y, 32) * 0.45;
        const brushed = sample(x >> 1, y, 4) * 0.60 + values[i] * 0.40;

        // Matte weathered grime hugging panel seams & soft vertical rain-drip edge trails
        const distSeamX = Math.min(px, 256 - px);
        const distSeamY = Math.min(py, 256 - py);
        const seamProximity = Math.max(
            1.0 - THREE.MathUtils.smoothstep(distSeamX, 2, 20),
            1.0 - THREE.MathUtils.smoothstep(distSeamY, 2, 18)
        );
        const drip = sample(x, y >> 2, 16) * 0.65 + sample(x, y >> 1, 8) * 0.35;
        const grime = THREE.MathUtils.clamp(
            seamProximity * (0.45 + 0.55 * drip) + THREE.MathUtils.smoothstep(drip, 0.72, 0.90) * 0.28,
            0.0, 1.0
        );

        const seamShade = isSeam ? 0.62 : (isSeamLip ? 0.90 : 1.0);
        const rivetShade = 1.0 + rivet * 0.06;
        const baseLum = THREE.MathUtils.clamp(
            (234 + (panelWave - 0.5) * 14 + (brushed - 0.5) * 8) * seamShade * rivetShade * (1.0 - 0.14 * grime),
            118, 252
        );
        const p4 = i << 2;
        pixels[p4] = THREE.MathUtils.clamp(baseLum * (1.0 - 0.01 * grime), 0, 255);
        pixels[p4 + 1] = THREE.MathUtils.clamp(baseLum * (1.0 - 0.02 * grime), 0, 255);
        pixels[p4 + 2] = THREE.MathUtils.clamp(baseLum * (1.0 - 0.03 * grime), 0, 255);
        pixels[p4 + 3] = 255;

        const seamDepth = isSeam ? -0.40 : (isSeamLip ? -0.10 : 0.0);
        heightField[i] = THREE.MathUtils.clamp(
            0.52 + (panelWave - 0.5) * 0.08 + seamDepth + rivet * 0.24,
            0.0, 1.0
        );
        // Clean satin enamel lacquer (0.34..0.46) with matte weathered grime along seams (0.72..0.84)
        const satin = 0.38 + (panelWave - 0.5) * 0.08 + (brushed - 0.5) * 0.04 - rivet * 0.05;
        const seamRough = isSeam ? 0.84 : THREE.MathUtils.lerp(satin, 0.78, grime);
        roughField[i] = THREE.MathUtils.clamp(seamRough, 0.30, 0.86);
    }
    const pbr = buildPbrMaps(heightField, roughField, 1.25, 0.42);
    // Keep smooth riveted satin enamel PBR maps instead of CC0 diamond-tread metal_plate flooring
    cache.enamelPaintedMetal = finalizeTexture(pixels, pbr, { pbrKey: null, mossStrength: 0.0, preserveClearcoat: true });
    return cache.enamelPaintedMetal;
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
        haloOpacity = 0.38,
        normalScale,
        useTextureRoughness = true
    } = options;
    const hasExplicitRoughness = options.roughness !== undefined;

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
                const pbr = mapTex?.userData?.pbr || null;
                const bindRoughMap = useTextureRoughness !== false && Boolean(pbr?.roughnessMap);
                const solidMatParams = {
                    vertexColors: true,
                    map: mapTex,
                    roughness: bindRoughMap
                        ? (hasExplicitRoughness
                            ? THREE.MathUtils.clamp(roughness / (pbr.roughnessMean || 0.82), 0.18, 1.0)
                            : 1.0)
                        : roughness,
                    metalness
                };
                if (pbr?.normalMap) {
                    solidMatParams.normalMap = pbr.normalMap;
                    if (normalScale && typeof normalScale === 'object' && 'x' in normalScale) {
                        solidMatParams.normalScale = new THREE.Vector2(normalScale.x, normalScale.y);
                    } else {
                        const s = typeof normalScale === 'number' ? normalScale : (pbr.normalScale ?? 0.7);
                        solidMatParams.normalScale = new THREE.Vector2(s, s);
                    }
                }
                if (bindRoughMap) {
                    solidMatParams.roughnessMap = pbr.roughnessMap;
                }
                const solidMat = new THREE.MeshStandardMaterial(solidMatParams);
                const pbrKey = mapTex?.userData?.pbrKey || null;
                const mossStrength = mapTex?.userData?.mossStrength ?? 0.0;
                const preserveClearcoat = Boolean(mapTex?.userData?.preserveClearcoat);

                if (pbrKey) {
                    solidMat.userData.pbrKey = pbrKey;
                    solidMat.userData.proceduralPbr = {
                        map: solidMat.map,
                        normalMap: solidMat.normalMap,
                        normalScale: solidMat.normalScale ? solidMat.normalScale.clone() : new THREE.Vector2(0.7, 0.7),
                        roughnessMap: solidMat.roughnessMap,
                        roughness: solidMat.roughness,
                        requestedRoughness: roughness,
                        hasExplicitRoughness,
                        useTextureRoughness
                    };

                    // Inject photographic PBR albedo detail & top-facing moss (worldNormal.y > 0.65)
                    // on matte stone/wood/bark craft presets while preserving clearcoat compatibility
                    // on glossy ceramic roofs and enamel painted steel.
                    if (!preserveClearcoat) {
                        const craftUniforms = {
                            tPbrAlbedo: { value: mapTex },
                            uPbrReady: { value: 0.0 },
                            uPbrAlbedoBlend: { value: 0.44 },
                            uMossStrength: { value: mossStrength }
                        };
                        solidMat.userData.craftUniforms = craftUniforms;
                        solidMat.customProgramCacheKey = () => `teleterm-craft-pbr-${pbrKey}`;
                        solidMat.onBeforeCompile = (shader) => {
                            Object.assign(shader.uniforms, craftUniforms);
                            shader.vertexShader = shader.vertexShader.replace(
                                '#include <common>',
                                `#include <common>
                                 varying vec3 vCraftWorldNormal;
                                 varying vec3 vCraftWorldPos;`
                            );
                            shader.vertexShader = shader.vertexShader.replace(
                                '#include <defaultnormal_vertex>',
                                `#include <defaultnormal_vertex>
                                 vCraftWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
                            );
                            shader.vertexShader = shader.vertexShader.replace(
                                '#include <worldpos_vertex>',
                                `#include <worldpos_vertex>
                                 vCraftWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
                            );
                            shader.fragmentShader = shader.fragmentShader.replace(
                                '#include <common>',
                                `#include <common>
                                 varying vec3 vCraftWorldNormal;
                                 varying vec3 vCraftWorldPos;
                                 uniform sampler2D tPbrAlbedo;
                                 uniform float uPbrReady;
                                 uniform float uPbrAlbedoBlend;
                                 uniform float uMossStrength;`
                            );
                            shader.fragmentShader = shader.fragmentShader.replace(
                                '#include <map_fragment>',
                                `#include <map_fragment>
                                 if (uPbrReady > 0.01) {
                                     vec3 photoCol = texture2D(tPbrAlbedo, vMapUv).rgb;
                                     float photoLuma = max(0.16, dot(photoCol, vec3(0.299, 0.587, 0.114)));
                                     vec3 detailTint = mix(vec3(photoLuma), photoCol, 0.52);
                                     vec3 photoDetail = diffuseColor.rgb * clamp(detailTint * 1.48, vec3(0.45), vec3(1.42));
                                     diffuseColor.rgb = mix(diffuseColor.rgb, photoDetail, uPbrReady * uPbrAlbedoBlend);
                                 }
                                 float craftMossMask = 0.0;
                                 if (uMossStrength > 0.01) {
                                     float upFacing = smoothstep(0.65, 0.88, normalize(vCraftWorldNormal).y);
                                     float mossN = 0.5
                                         + 0.30 * sin(vCraftWorldPos.x * 1.45 + sin(vCraftWorldPos.z * 1.25) * 1.6)
                                         + 0.20 * cos(vCraftWorldPos.z * 2.15 - vCraftWorldPos.x * 1.85);
                                     craftMossMask = upFacing * smoothstep(0.32, 0.74, mossN) * uMossStrength;
                                     vec3 mossCol = vec3(0.17, 0.29, 0.12) * (0.82 + 0.36 * mossN);
                                     diffuseColor.rgb = mix(diffuseColor.rgb, mossCol, craftMossMask);
                                 }`
                            );
                            shader.fragmentShader = shader.fragmentShader.replace(
                                '#include <roughnessmap_fragment>',
                                `#include <roughnessmap_fragment>
                                 roughnessFactor = mix(roughnessFactor, 0.96, craftMossMask);`
                            );
                        };
                    }

                    trackedCraftMaterials.add(solidMat);
                    ensureCraftPbrSubscription();
                    const readySet = pbrAssetLoader.getPbrSetSync(pbrKey);
                    if (readySet?.ready && craftPbrEnabled) {
                        applyPbrSetToCraftMaterial(solidMat, readySet);
                    }
                }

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
