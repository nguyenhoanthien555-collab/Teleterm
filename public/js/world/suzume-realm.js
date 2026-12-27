import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import {
    createCraftBuilder,
    graniteMoss,
    agedCedar,
    weatheredConcrete,
    haloGlowTexture
} from './kumorin-craft.js';
import { setEnvironmentMood } from './pc-max-materials.js';

export const SUZUME_GATE_POS = Object.freeze({ x: 84.0, y: 13.80, z: -76.0 });
export const SUZUME_REALM_BOUNDS = Object.freeze({
    minX: -120, maxX: 120,
    minY: -5, maxY: 40,
    minZ: -120, maxZ: 120
});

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

// Shared Ever-After heightfield: welcoming arrival flat at (0, 22..28),
// starlight meditate dais plateau at (0, -18, y = 1.2), shallow mirror pools on flanks,
// and poetic rolling twilight meadow hills beyond.
export function everAfterHeight(x, z) {
    const rArrival = Math.hypot(x, z - 24.0);
    const arrivalFlat = 1 - smoothstep(4.5, 13.0, rArrival);

    const rMeditate = Math.hypot(x, z + 18.0);
    const meditatePlateau = 1 - smoothstep(3.4, 14.0, rMeditate);

    const rCenter = Math.hypot(x, z);
    const outerRoll = smoothstep(18.0, 48.0, rCenter);

    let y =
        (Math.sin(x * 0.045 + 0.4) * Math.cos(z * 0.042 - 0.3) * 2.1 +
            Math.sin(x * 0.095 - z * 0.075) * 0.85 +
            Math.cos((x + z) * 0.025) * 1.45) * outerRoll;

    // Gentle shallow twilight mirror pool depressions on flanks
    const pools = [
        [-19, 5, 9.5, 0.46],
        [20, -3, 10.5, 0.48],
        [-27, -23, 11.0, 0.44],
        [25, 19, 9.0, 0.42]
    ];
    for (const [px, pz, pr, depth] of pools) {
        const d = Math.hypot(x - px, z - pz);
        if (d < pr) {
            y -= depth * (1 - smoothstep(pr * 0.35, pr, d));
        }
    }

    // Blend cleanly to flat arrival & meditate stone plateau (y = 1.20)
    y = y * (1 - arrivalFlat);
    y = y * (1 - meditatePlateau) + 1.20 * meditatePlateau;
    return y;
}

/**
 * View-ray parallax Ever-After portal shader (THREE.FrontSide ONLY).
 * Looking through the front projects a deep crimson-violet starry Tokoyo universe
 * with camera-view parallax; walking behind the door reveals only the white wood / Valley.
 */
function createParallaxPortalMaterial({ toValley = false } = {}) {
    return new THREE.ShaderMaterial({
        side: THREE.FrontSide,
        depthWrite: true,
        uniforms: {
            uTime: { value: 0 },
            uToValley: { value: toValley ? 1.0 : 0.0 }
        },
        vertexShader: /* glsl */ `
            varying vec2 vUv;
            varying vec3 vWorldPos;
            void main() {
                vUv = uv;
                vec4 wp = modelMatrix * vec4(position, 1.0);
                vWorldPos = wp.xyz;
                gl_Position = projectionMatrix * viewMatrix * wp;
            }
        `,
        fragmentShader: /* glsl */ `
            uniform float uTime;
            uniform float uToValley;
            varying vec2 vUv;
            varying vec3 vWorldPos;

            float hash21(vec2 p) {
                p = fract(p * vec2(123.34, 456.21));
                p += dot(p, p + 45.32);
                return fract(p.x * p.y);
            }

            float noise(vec2 p) {
                vec2 i = floor(p);
                vec2 f = fract(p);
                f = f * f * (3.0 - 2.0 * f);
                return mix(
                    mix(hash21(i), hash21(i + vec2(1.0, 0.0)), f.x),
                    mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), f.x),
                    f.y
                );
            }

            float fbm(vec2 p) {
                float v = 0.0;
                float a = 0.5;
                for (int i = 0; i < 4; i++) {
                    v += a * noise(p);
                    p = p * 2.07 + vec2(13.1, 7.7);
                    a *= 0.5;
                }
                return v;
            }

            void main() {
                vec3 ray = normalize(vWorldPos - cameraPosition);
                vec2 pUv = (vUv - 0.5) * vec2(1.0, 2.0) + ray.xy * 0.72;
                float horizon = clamp(pUv.y * 0.55 + ray.y * 0.62 + 0.34, 0.0, 1.0);

                vec3 col;
                if (uToValley > 0.5) {
                    vec3 skyTop = vec3(0.32, 0.66, 0.96);
                    vec3 skyMid = vec3(0.86, 0.88, 0.96);
                    vec3 horizonWarm = vec3(1.00, 0.84, 0.78);
                    vec3 meadow = vec3(0.28, 0.48, 0.34);
                    col = mix(horizonWarm, skyMid, smoothstep(0.24, 0.58, horizon));
                    col = mix(col, skyTop, smoothstep(0.55, 0.95, horizon));
                    float cloud = fbm(vec2(ray.x * 3.8 + uTime * 0.04, ray.y * 4.5 + 1.2));
                    col = mix(col, vec3(1.0, 0.96, 0.95), smoothstep(0.54, 0.78, cloud) * smoothstep(0.28, 0.7, horizon) * 0.65);
                    col = mix(meadow, col, smoothstep(0.18, 0.27, horizon));
                } else {
                    vec3 deepCosmos = vec3(0.04, 0.025, 0.12);
                    vec3 violetSky = vec3(0.26, 0.10, 0.36);
                    vec3 crimsonHorizon = vec3(0.95, 0.30, 0.38);
                    vec3 goldEdge = vec3(1.00, 0.72, 0.42);
                    vec3 darkMeadow = vec3(0.08, 0.06, 0.14);

                    col = mix(violetSky, deepCosmos, smoothstep(0.35, 0.92, horizon));
                    float glowBand = exp(-pow((horizon - 0.27) * 5.8, 2.0));
                    col += crimsonHorizon * glowBand * 0.95;
                    col += goldEdge * exp(-pow((horizon - 0.25) * 14.0, 2.0)) * 0.60;

                    vec2 galUv = vec2(
                        pUv.x * 0.82 + pUv.y * 0.56,
                        -pUv.x * 0.56 + pUv.y * 0.82
                    );
                    float mwMask = exp(-pow(galUv.x * 2.5, 2.0)) * smoothstep(0.24, 0.62, horizon);
                    float neb1 = fbm(galUv * 3.6 + vec2(uTime * 0.055, -uTime * 0.035));
                    float neb2 = fbm(galUv * 7.2 - vec2(uTime * 0.04, uTime * 0.06));
                    vec3 nebColor = mix(vec3(0.68, 0.28, 0.86), vec3(1.0, 0.56, 0.66), neb2);
                    col += nebColor * mwMask * smoothstep(0.32, 0.80, neb1) * 0.95;

                    vec2 starGrid1 = floor((pUv * 42.0 + ray.xz * 10.0));
                    float s1 = hash21(starGrid1);
                    if (s1 > 0.972) {
                        vec2 cell = fract(pUv * 42.0 + ray.xz * 10.0) - 0.5;
                        float spark = 1.0 - smoothstep(0.015, 0.14, length(cell));
                        float tw = 0.65 + 0.35 * sin(uTime * 3.1 + s1 * 120.0);
                        col += vec3(1.0, 0.92, 0.98) * spark * tw * smoothstep(0.25, 0.45, horizon);
                    }

                    float hillWave = 0.22 + 0.03 * sin(pUv.x * 4.5 + ray.x * 3.0);
                    float groundMask = 1.0 - smoothstep(hillWave - 0.02, hillWave + 0.02, horizon);
                    vec3 groundCol = mix(darkMeadow, vec3(0.38, 0.14, 0.28), smoothstep(0.0, 0.22, horizon) * 0.75);
                    col = mix(col, groundCol, groundMask);
                }

                // Warm golden sunset rim glow spilling softly along inner doorframe border
                vec2 edgeDist = min(vUv, 1.0 - vUv);
                float border = 1.0 - smoothstep(0.0, 0.095, min(edgeDist.x, edgeDist.y));
                vec3 rimTint = uToValley > 0.5 ? vec3(1.0, 0.88, 0.62) : vec3(1.0, 0.62, 0.72);
                col += rimTint * border * 0.44;

                gl_FragColor = vec4(col, 1.0);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
            }
        `
    });
}

function createMirrorWaterMaterial({ everAfter = false } = {}) {
    return new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
            uTime: { value: 0 },
            uEverAfter: { value: everAfter ? 1.0 : 0.0 },
            uDoorPos: { value: new THREE.Vector2(SUZUME_GATE_POS.x, SUZUME_GATE_POS.z) }
        },
        vertexShader: /* glsl */ `
            varying vec3 vWorldPos;
            varying vec2 vUv;
            void main() {
                vUv = uv;
                vec4 wp = modelMatrix * vec4(position, 1.0);
                vWorldPos = wp.xyz;
                gl_Position = projectionMatrix * viewMatrix * wp;
            }
        `,
        fragmentShader: /* glsl */ `
            uniform float uTime;
            uniform float uEverAfter;
            uniform vec2 uDoorPos;
            varying vec3 vWorldPos;
            varying vec2 vUv;

            float hash(vec2 p) {
                vec3 q = fract(p.xyx * 0.1031);
                q += dot(q, q.yzx + 33.33);
                return fract((q.x + q.y) * q.z);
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
                    p = p * 2.05 + vec2(7.3, 13.1);
                    a *= 0.5;
                }
                return v;
            }

            void main() {
                vec3 V = normalize(cameraPosition - vWorldPos);
                float ndotv = max(V.y, 0.0);
                float fresnel = 0.06 + 0.94 * pow(1.0 - ndotv, 3.6);
                float rDist = length(vUv - 0.5) * 2.0;

                vec3 col;
                float alpha;
                if (uEverAfter > 0.5) {
                    // Crystal glass-like Tokoyo sky-mirror flooded fields with delicate breeze ripples!
                    vec2 p = vWorldPos.xz;
                    float w1 = noise(p * vec2(0.85, 1.35) + vec2(uTime * 0.18, -uTime * 0.12)) - 0.5;
                    float w2 = noise(p * vec2(2.40, 1.75) - vec2(uTime * 0.14, uTime * 0.16)) - 0.5;
                    vec3 N = normalize(vec3((w1 * 0.6 + w2 * 0.4) * 0.065, 1.0, (w2 * 0.6 - w1 * 0.4) * 0.065));
                    vec3 R = reflect(-V, N);
                    R.y = max(R.y, 0.01);

                    float elev = clamp(R.y, 0.0, 1.0);
                    vec3 zenith = vec3(0.035, 0.022, 0.115);
                    vec3 midRose = vec3(0.34, 0.11, 0.36);
                    vec3 crimson = vec3(0.94, 0.28, 0.34);
                    vec3 amberGold = vec3(1.00, 0.66, 0.32);

                    vec3 skyRefl = mix(midRose, zenith, smoothstep(0.08, 0.68, elev));
                    float sunsetFacing = pow(max(dot(normalize(R.xz + vec2(0.0001)), vec2(0.0, -1.0)) * 0.5 + 0.5, 0.0), 1.6);
                    skyRefl += crimson * exp(-pow(elev * 5.0, 1.5)) * (0.65 + 0.50 * sunsetFacing);
                    skyRefl += amberGold * exp(-pow((elev - 0.02) * 12.0, 2.0)) * (0.45 + 0.65 * sunsetFacing);

                    // Reflected rose-violet dusk cloud wisps
                    vec2 cUv = R.xz / (R.y + 0.18) * 0.95 + vec2(uTime * 0.012, -uTime * 0.008);
                    float cN = fbm(cUv);
                    float cBand = smoothstep(0.46, 0.78, cN) * exp(-pow((elev - 0.14) * 6.5, 2.0));
                    skyRefl = mix(skyRefl, mix(vec3(0.28, 0.10, 0.28), vec3(1.0, 0.54, 0.38), sunsetFacing), cBand * 0.65);

                    // Reflected Milky Way shimmer & crisp pinpoint star reflections
                    vec2 hemi = R.xz / (1.0 + R.y);
                    float mwDist = abs(R.y * 0.70 - R.x * 0.52);
                    float mw = exp(-pow(mwDist * 3.8, 2.0)) * smoothstep(0.06, 0.32, elev);
                    skyRefl += vec3(0.76, 0.42, 0.88) * mw * fbm(hemi * 5.2) * 0.55;

                    vec2 sg = hemi * 115.0;
                    vec2 sid = floor(sg);
                    float sr = hash(sid);
                    if (sr > 0.974 && elev > 0.08) {
                        vec2 sc = fract(sg) - 0.5;
                        float pt = 1.0 - smoothstep(0.015, 0.12, length(sc));
                        skyRefl += vec3(1.0, 0.94, 0.98) * pt * (0.6 + 0.4 * sin(uTime * 2.8 + sr * 180.0)) * 1.1;
                    }

                    // Deep indigo-emerald shadowed pool floor blending smoothly into liquid mirror sky!
                    vec3 deepFloor = vec3(0.035, 0.030, 0.075);
                    col = mix(deepFloor, skyRefl, clamp(0.46 + fresnel * 0.52, 0.46, 0.97));
                    alpha = clamp(0.86 + fresnel * 0.12, 0.86, 0.98) * (1.0 - smoothstep(0.88, 1.0, rDist));
                } else {
                    // Kumorin-inspired deep dark jade-indigo mirror pool for Valley Gate
                    vec2 p = vWorldPos.xz;
                    float wave = noise(p * vec2(1.85, 2.95) + vec2(uTime * 0.28, uTime * 0.19))
                        + noise(p * vec2(4.4, 2.35) - vec2(uTime * 0.22, -uTime * 0.16)) - 1.0;
                    float fineWave = noise(p * vec2(7.6, 6.2) + vec2(-uTime * 0.14, uTime * 0.24)) - 0.5;

                    vec3 floorDeep = vec3(0.016, 0.050, 0.056);
                    vec3 mossyRim = vec3(0.032, 0.082, 0.068);
                    vec3 waterBody = mix(floorDeep, mossyRim, smoothstep(0.68, 0.96, rDist));

                    vec2 reflUv = V.xz * 26.0 + vec2(wave * 1.75, fineWave * 1.15);
                    float canopyNoise = noise(reflUv * 0.32) * 0.65 + noise(reflUv * 1.45) * 0.35;
                    float grazing = pow(1.0 - ndotv, 3.8);
                    float skyPatch = smoothstep(0.28, 0.78, canopyNoise + 0.16 * wave);
                    vec3 forestDark = vec3(0.022, 0.052, 0.056);
                    vec3 forestJadeRefl = vec3(0.11, 0.22, 0.27);
                    vec3 twilightGrazing = mix(vec3(0.20, 0.30, 0.38), vec3(0.44, 0.30, 0.46), smoothstep(0.35, 0.85, canopyNoise));
                    vec3 envRefl = mix(forestDark, forestJadeRefl, skyPatch * 0.78);
                    envRefl = mix(envRefl, twilightGrazing, grazing * (0.45 + 0.45 * skyPatch));

                    float reflWeight = clamp(0.14 + fresnel * 0.56, 0.14, 0.74);
                    col = mix(waterBody, envRefl, reflWeight);
                    col += vec3(0.016, 0.028, 0.030) * wave + vec3(0.042, 0.064, 0.070) * smoothstep(0.56, 0.90, wave + fineWave * 0.4);

                    vec2 doorRel = p - uDoorPos;
                    float beamWidth = 0.72 + max(0.0, doorRel.y) * 0.26;
                    float portalMask = exp(-pow(doorRel.x / beamWidth, 2.0))
                        * smoothstep(-0.18, 0.32, doorRel.y)
                        * (1.0 - smoothstep(0.65, 5.1, doorRel.y));
                    float portalRipple = 0.64 + 0.56 * smoothstep(-0.35, 0.65, wave + fineWave * 0.5);
                    vec3 portalTint = mix(vec3(0.64, 0.28, 0.54), vec3(0.92, 0.48, 0.68), smoothstep(0.0, 2.4, doorRel.y));
                    col += portalTint * portalMask * portalRipple * (0.26 + 0.20 * reflWeight);

                    col = max(col, vec3(0.005));
                    alpha = (0.91 + fresnel * 0.07) * (1.0 - smoothstep(0.93, 1.0, rDist));
                }

                gl_FragColor = vec4(col, alpha);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
            }
        `
    });
}

// ---------------------------------------------------------------------------
// Procedural PBR & Foliage Textures (Browser CanvasTexture + Node DataTexture)
// ---------------------------------------------------------------------------
let cachedPaintedWhiteTimber = null;
let cachedEverAfterGround = null;
let cachedTwilightGrass = null;
let cachedIvyCard = null;

/**
 * Peeling aged-white painted wood grain (256x256) with derived PBR normalMap & roughnessMap
 * attached to `userData.pbr` so createCraftBuilder binds real surface relief automatically!
 */
function paintedWhiteTimber() {
    if (cachedPaintedWhiteTimber) return cachedPaintedWhiteTimber;
    const size = 256;
    const mask = size - 1;
    const pixels = new Uint8Array(size * size * 4);
    const heightField = new Float32Array(size * size);
    const roughPixels = new Uint8Array(size * size * 4);
    const normalPixels = new Uint8Array(size * size * 4);

    let seed = 918273;
    const nextRand = () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
    };

    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const idx = y * size + x;
            const p4 = idx * 4;
            const grain = Math.sin((x / size) * Math.PI * 34 + Math.sin(y * 0.055) * 1.9);
            const fine = (nextRand() - 0.5);
            // Subtle weathered paint flaking cracks revealing slightly warmer dry wood beneath
            const crackWave = Math.abs(Math.sin((x * 0.14 + Math.sin(y * 0.07) * 2.2)) * Math.cos(y * 0.09 + x * 0.03));
            const flake = crackWave < 0.045 ? (1.0 - crackWave / 0.045) : 0.0;
            const seam = (x & 63) <= 1 ? 0.88 : 1.0;

            const lum = clamp((245 + grain * 5.0 + fine * 5.0 - flake * 28.0) * seam, 198, 255);
            pixels[p4] = Math.round(lum);
            pixels[p4 + 1] = Math.round(clamp(lum * (0.990 - flake * 0.03), 188, 255));
            pixels[p4 + 2] = Math.round(clamp(lum * (0.966 - flake * 0.06), 174, 252));
            pixels[p4 + 3] = 255;

            heightField[idx] = clamp(0.58 + grain * 0.14 + fine * 0.05 - flake * 0.34 - (seam < 1 ? 0.24 : 0), 0, 1);
            const rVal = clamp(0.56 + flake * 0.32 + (1 - grain * 0.5) * 0.08, 0.42, 0.94);
            const rByte = Math.round(rVal * 255);
            roughPixels[p4] = rByte;
            roughPixels[p4 + 1] = rByte;
            roughPixels[p4 + 2] = rByte;
            roughPixels[p4 + 3] = 255;
        }
    }

    for (let y = 0; y < size; y++) {
        const ym = ((y - 1) & mask) * size;
        const yc = y * size;
        const yp = ((y + 1) & mask) * size;
        for (let x = 0; x < size; x++) {
            const xm = (x - 1) & mask;
            const xp = (x + 1) & mask;
            const dx = (heightField[ym + xp] + 2 * heightField[yc + xp] + heightField[yp + xp])
                - (heightField[ym + xm] + 2 * heightField[yc + xm] + heightField[yp + xm]);
            const dy = (heightField[yp + xm] + 2 * heightField[yp + x] + heightField[yp + xp])
                - (heightField[ym + xm] + 2 * heightField[ym + x] + heightField[ym + xp]);
            const nx = -dx * 1.15;
            const ny = -dy * 1.15;
            const inv = 1 / Math.hypot(nx, ny, 1.0);
            const p4 = (yc + x) * 4;
            normalPixels[p4] = Math.round((nx * inv * 0.5 + 0.5) * 255);
            normalPixels[p4 + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
            normalPixels[p4 + 2] = Math.round((inv * 0.5 + 0.5) * 255);
            normalPixels[p4 + 3] = 255;
        }
    }

    const wrap = (arr, colorSpace = null) => {
        const t = new THREE.DataTexture(arr, size, size);
        if (colorSpace !== null) t.colorSpace = colorSpace;
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.magFilter = THREE.LinearFilter;
        t.minFilter = THREE.LinearMipmapLinearFilter;
        t.generateMipmaps = true;
        t.needsUpdate = true;
        return t;
    };

    const tex = wrap(pixels);
    tex.userData.pbr = {
        normalMap: wrap(normalPixels, THREE.NoColorSpace),
        roughnessMap: wrap(roughPixels, THREE.NoColorSpace),
        normalScale: 0.52,
        roughnessMean: 0.62
    };
    cachedPaintedWhiteTimber = tex;
    return tex;
}

/**
 * Painterly twilight soil, moss & grass-turf albedo + normal map (256x256)
 * for Ever-After rolling hills (eliminates flat glossy purple plastic ground!).
 */
function createEverAfterGroundMaps() {
    if (cachedEverAfterGround) return cachedEverAfterGround;
    const size = 256;
    const mask = size - 1;
    const albedo = new Uint8Array(size * size * 4);
    const height = new Float32Array(size * size);
    const normal = new Uint8Array(size * size * 4);

    const randField = new Float32Array(size * size);
    let s = 442911;
    for (let i = 0; i < size * size; i++) {
        s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
        randField[i] = s / 4294967296;
    }
    const sample = (x, y, step) => {
        const u = x / step;
        const v = y / step;
        const x0 = Math.floor(u);
        const y0 = Math.floor(v);
        const m = (size / step) - 1;
        const a = x0 & m;
        const b = (x0 + 1) & m;
        const p = (y0 & m) * size;
        const q = ((y0 + 1) & m) * size;
        const tx = u - x0;
        const ty = v - y0;
        return (randField[p + a] * (1 - tx) + randField[p + b] * tx) * (1 - ty)
            + (randField[q + a] * (1 - tx) + randField[q + b] * tx) * ty;
    };

    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const idx = y * size + x;
            const macro = sample(x, y, 32) * 0.45 + sample(x, y, 16) * 0.30;
            const turf = sample(x, y, 4) * 0.16 + randField[idx] * 0.09;
            // Subtle directional windswept blade strokes baked into turf ground
            const bladeStroke = Math.sin((x + y * 0.35 + sample(x, y, 16) * 14) * 0.42) * 0.5 + 0.5;
            const n = macro + turf;
            const mossPatch = smoothstep(0.42, 0.72, macro + bladeStroke * 0.15);

            // Softly balanced painterly twilight emerald-indigo soil & heather turf (gentler contrast against starry sky)
            const p4 = idx * 4;
            albedo[p4] = Math.round(clamp(166 + (n - 0.5) * 62 + (1 - mossPatch) * 20, 118, 224));
            albedo[p4 + 1] = Math.round(clamp(178 + (n - 0.5) * 58 + mossPatch * 24 + bladeStroke * 10, 128, 232));
            albedo[p4 + 2] = Math.round(clamp(176 + (n - 0.5) * 56 + (1 - mossPatch) * 16, 124, 228));
            albedo[p4 + 3] = 255;

            height[idx] = clamp(0.45 + (macro - 0.37) * 0.75 + (turf - 0.12) * 0.65 + bladeStroke * 0.16, 0, 1);
        }
    }

    for (let y = 0; y < size; y++) {
        const ym = ((y - 1) & mask) * size;
        const yc = y * size;
        const yp = ((y + 1) & mask) * size;
        for (let x = 0; x < size; x++) {
            const xm = (x - 1) & mask;
            const xp = (x + 1) & mask;
            const dx = (height[ym + xp] + 2 * height[yc + xp] + height[yp + xp])
                - (height[ym + xm] + 2 * height[yc + xm] + height[yp + xm]);
            const dy = (height[yp + xm] + 2 * height[yp + x] + height[yp + xp])
                - (height[ym + xm] + 2 * height[ym + x] + height[ym + xp]);
            const nx = -dx * 1.45;
            const ny = -dy * 1.45;
            const inv = 1 / Math.hypot(nx, ny, 1.0);
            const p4 = (yc + x) * 4;
            normal[p4] = Math.round((nx * inv * 0.5 + 0.5) * 255);
            normal[p4 + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
            normal[p4 + 2] = Math.round((inv * 0.5 + 0.5) * 255);
            normal[p4 + 3] = 255;
        }
    }

    const wrap = (arr, colorSpace = null) => {
        const t = new THREE.DataTexture(arr, size, size);
        if (colorSpace !== null) t.colorSpace = colorSpace;
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(22, 22);
        t.magFilter = THREE.LinearFilter;
        t.minFilter = THREE.LinearMipmapLinearFilter;
        t.generateMipmaps = true;
        t.needsUpdate = true;
        return t;
    };

    cachedEverAfterGround = {
        map: wrap(albedo),
        normalMap: wrap(normal, THREE.NoColorSpace)
    };
    return cachedEverAfterGround;
}

/**
 * Slender multi-blade alpha-tested twilight meadow grass tuft texture (128x128).
 * White/luminance-encoded blades so our wind-wave shader paints emerald-indigo roots ->
 * violet-rose mid-blades -> backlit burning amber-gold tips cleanly!
 */
function createTwilightGrassTexture() {
    if (cachedTwilightGrass) return cachedTwilightGrass;
    const size = 128;

    if (typeof document !== 'undefined') {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, size, size);

        // 13 graceful curving tall meadow grass blades sweeping outward like CoMix Wave Films pampas/meadows
        const blades = [
            { bx: 0.14, tx: 0.03, ty: 0.30, w: 5.5, tone: 0.84 },
            { bx: 0.21, tx: 0.11, ty: 0.14, w: 5.0, tone: 0.92 },
            { bx: 0.28, tx: 0.20, ty: 0.07, w: 5.2, tone: 0.96 },
            { bx: 0.35, tx: 0.30, ty: 0.20, w: 5.8, tone: 0.88 },
            { bx: 0.42, tx: 0.37, ty: 0.04, w: 4.8, tone: 1.00 },
            { bx: 0.49, tx: 0.49, ty: 0.02, w: 5.4, tone: 0.98 },
            { bx: 0.55, tx: 0.59, ty: 0.06, w: 5.0, tone: 0.95 },
            { bx: 0.62, tx: 0.69, ty: 0.13, w: 5.4, tone: 0.91 },
            { bx: 0.69, tx: 0.79, ty: 0.18, w: 5.2, tone: 0.88 },
            { bx: 0.77, tx: 0.90, ty: 0.26, w: 5.4, tone: 0.85 },
            { bx: 0.84, tx: 0.97, ty: 0.40, w: 5.6, tone: 0.80 },
            { bx: 0.44, tx: 0.25, ty: 0.34, w: 6.2, tone: 0.82 },
            { bx: 0.58, tx: 0.77, ty: 0.34, w: 6.0, tone: 0.84 }
        ];
        for (const b of blades) {
            const bx = b.bx * size;
            const by = size * 0.995;
            const tx = b.tx * size;
            const ty = b.ty * size;
            const cx = (bx + tx) * 0.5 + (tx - bx) * 0.22;
            const cy = (by + ty) * 0.5 - size * 0.07;

            const grad = ctx.createLinearGradient(bx, by, tx, ty);
            const g0 = Math.round(145 * b.tone);
            const g1 = Math.round(225 * b.tone);
            const g2 = Math.round(255 * b.tone);
            grad.addColorStop(0.0, `rgb(${g0},${g0},${g0})`);
            grad.addColorStop(0.55, `rgb(${g1},${g1},${g1})`);
            grad.addColorStop(1.0, `rgb(${g2},${g2},${g2})`);

            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.moveTo(bx - b.w * 0.5, by);
            ctx.quadraticCurveTo(cx - b.w * 0.22, cy, tx, ty);
            ctx.quadraticCurveTo(cx + b.w * 0.24, cy, bx + b.w * 0.5, by);
            ctx.closePath();
            ctx.fill();
        }
        const tex = new THREE.CanvasTexture(canvas);
        tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.needsUpdate = true;
        cachedTwilightGrass = tex;
        return tex;
    }

    const pixels = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
        const v = 1 - y / (size - 1);
        for (let x = 0; x < size; x++) {
            const u = x / (size - 1);
            const wave = Math.abs(Math.sin(u * Math.PI * 9));
            const alpha = wave > v * 0.86 ? 255 : 0;
            const lum = Math.round(145 + v * 110);
            const idx = (y * size + x) * 4;
            pixels[idx] = lum;
            pixels[idx + 1] = lum;
            pixels[idx + 2] = lum;
            pixels[idx + 3] = alpha;
        }
    }
    const tex = new THREE.DataTexture(pixels, size, size);
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    cachedTwilightGrass = tex;
    return tex;
}

/**
 * Draped twilight creeping ivy texture (128x128) for grounded haikyo ruins & door threshold.
 */
function createIvyFoliageTexture() {
    if (cachedIvyCard) return cachedIvyCard;
    const size = 128;

    if (typeof document !== 'undefined') {
        const canvas = document.createElement('canvas');
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext('2d');
        ctx.clearRect(0, 0, size, size);

        // 5 trailing vine stems with clustered organic ivy leaves
        let s = 271828;
        const rand = () => {
            s = (Math.imul(s, 1664525) + 1013904223) >>> 0;
            return s / 4294967296;
        };
        for (let v = 0; v < 5; v++) {
            const startX = size * (0.14 + v * 0.18);
            const len = size * (0.65 + rand() * 0.30);
            ctx.strokeStyle = '#253528';
            ctx.lineWidth = 2.2;
            ctx.beginPath();
            ctx.moveTo(startX, 2);
            const endX = startX + (rand() - 0.5) * 16;
            ctx.quadraticCurveTo(startX + (rand() - 0.5) * 18, len * 0.5, endX, len);
            ctx.stroke();

            const leaves = 9 + Math.floor(rand() * 5);
            for (let k = 0; k < leaves; k++) {
                const t = (k + 0.5) / leaves;
                const lx = startX + (endX - startX) * t + (rand() - 0.5) * 14;
                const ly = 4 + t * len;
                const lr = 4.5 + rand() * 4.5;
                ctx.fillStyle = k % 3 === 0 ? '#314c37' : (k % 3 === 1 ? '#263d30' : '#435e40');
                ctx.beginPath();
                ctx.ellipse(lx, ly, lr, lr * 0.72, (rand() - 0.5) * 1.4, 0, Math.PI * 2);
                ctx.fill();
            }
        }
        const tex = new THREE.CanvasTexture(canvas);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
        tex.needsUpdate = true;
        cachedIvyCard = tex;
        return tex;
    }

    const pixels = new Uint8Array(size * size * 4);
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const idx = (y * size + x) * 4;
            const on = ((x + y) % 13) < 6 && y < size * 0.85;
            pixels[idx] = 48;
            pixels[idx + 1] = 74;
            pixels[idx + 2] = 52;
            pixels[idx + 3] = on ? 255 : 0;
        }
    }
    const tex = new THREE.DataTexture(pixels, size, size);
    tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
    tex.needsUpdate = true;
    cachedIvyCard = tex;
    return tex;
}

/**
 * Helper to append a standalone weathered white Japanese lattice doorframe (1.45m x 2.65m)
 * with hinged ajar lattice door leaf, brass doorknob & rusted iron hinge plates.
 */
function addStandaloneWhiteDoor(builder, cx, cy, cz, yaw = 0) {
    const white = 0xf4f2ec;
    const warmWhite = 0xeae6dc;
    const trim = 0xdcd7cc;
    const brass = 0xc99c4a;
    const rustHinge = 0x5c473e;
    const cosY = Math.cos(yaw);
    const sinY = Math.sin(yaw);
    const place = (geo, col, lx, ly, lz, lrx = 0, lry = 0, lrz = 0) => {
        const wx = cx + lx * cosY + lz * sinY;
        const wz = cz - lx * sinY + lz * cosY;
        builder.put(geo, col, wx, cy + ly, wz, lrx, yaw + lry, lrz);
    };

    const doorW = 1.45;
    const doorH = 2.65;
    const jambW = 0.115;
    const frameD = 0.16;

    // Outer standalone doorframe (left jamb, right jamb, top lintel, molded header, threshold)
    place(new THREE.BoxGeometry(jambW, doorH, frameD), white, -(doorW - jambW) * 0.5, doorH * 0.5, 0);
    place(new THREE.BoxGeometry(jambW, doorH, frameD), white, (doorW - jambW) * 0.5, doorH * 0.5, 0);
    place(new THREE.BoxGeometry(doorW + 0.08, 0.13, frameD + 0.04), white, 0, doorH - 0.055, 0);
    place(new THREE.BoxGeometry(doorW + 0.16, 0.055, frameD + 0.09), trim, 0, doorH + 0.03, 0);
    place(new THREE.BoxGeometry(doorW + 0.12, 0.08, frameD + 0.10), warmWhite, 0, 0.04, 0);

    // Subtle inner door stop strips
    place(new THREE.BoxGeometry(0.035, doorH - 0.14, 0.035), trim, -(doorW * 0.5 - jambW - 0.01), doorH * 0.5, -0.04);
    place(new THREE.BoxGeometry(0.035, doorH - 0.14, 0.035), trim, (doorW * 0.5 - jambW - 0.01), doorH * 0.5, -0.04);

    // Rusted iron hinge barrels anchoring door leaf to left jamb
    for (const hy of [0.48, 1.32, 2.16]) {
        place(new THREE.CylinderGeometry(0.020, 0.020, 0.14, 8), rustHinge, -(doorW * 0.5 - jambW + 0.005), hy, frameD * 0.34);
    }

    // Hinged ajar white Japanese lattice door leaf swinging open ~62 deg on left jamb toward +Z
    const leafW = 1.22;
    const leafH = 2.46;
    const leafD = 0.052;
    const swing = -1.08;
    const hingeX = -(doorW * 0.5 - jambW);
    const hingeZ = frameD * 0.32;
    const cS = Math.cos(swing);
    const sS = Math.sin(swing);

    const placeLeaf = (geo, col, ux, uy, uz) => {
        const lx = hingeX + ux * cS + uz * sS;
        const lz = hingeZ - ux * sS + uz * cS;
        place(geo, col, lx, 0.08 + uy, lz, 0, swing, 0);
    };

    // Stile & rails of door leaf
    placeLeaf(new THREE.BoxGeometry(0.085, leafH, leafD), white, 0.042, leafH * 0.5, 0);
    placeLeaf(new THREE.BoxGeometry(0.085, leafH, leafD), white, leafW - 0.042, leafH * 0.5, 0);
    placeLeaf(new THREE.BoxGeometry(leafW, 0.09, leafD), white, leafW * 0.5, leafH - 0.045, 0);
    // Recessed beveled lower wood kick-panel (bottom 0.72m)
    placeLeaf(new THREE.BoxGeometry(leafW - 0.14, 0.72, leafD * 0.72), warmWhite, leafW * 0.5, 0.36, 0);
    placeLeaf(new THREE.BoxGeometry(leafW - 0.28, 0.48, leafD * 0.90), trim, leafW * 0.5, 0.36, 0);
    placeLeaf(new THREE.BoxGeometry(leafW, 0.075, leafD), white, leafW * 0.5, 0.73, 0);

    // Delicate white Japanese kumiko lattice muntins in upper window section (0.76..2.38m)
    const upperBottom = 0.76;
    const upperH = leafH - 0.09 - upperBottom;
    for (let c = 1; c <= 2; c++) {
        const ux = 0.085 + ((leafW - 0.17) * c) / 3;
        placeLeaf(new THREE.BoxGeometry(0.026, upperH, leafD * 0.58), white, ux, upperBottom + upperH * 0.5, 0);
    }
    for (let r = 1; r <= 4; r++) {
        const uy = upperBottom + (upperH * r) / 5;
        placeLeaf(new THREE.BoxGeometry(leafW - 0.17, 0.024, leafD * 0.58), white, leafW * 0.5, uy, 0);
    }

    // Aged brass doorknob + escutcheon plate on both sides of leaf
    placeLeaf(new THREE.BoxGeometry(0.045, 0.15, 0.068), brass, leafW - 0.11, 1.02, 0);
    placeLeaf(new THREE.SphereGeometry(0.036, 8, 8), brass, leafW - 0.11, 1.02, 0.056);
    placeLeaf(new THREE.SphereGeometry(0.036, 8, 8), brass, leafW - 0.11, 1.02, -0.056);
}

/**
 * Valley Gate: Suzume Flooded Mossy Bathhouse Ruin Courtyard + Standalone White Lattice Door
 * at (84.0, 13.80, -76.0).
 */
export function buildSuzumeValleyGate(scene, collisionSystem) {
    const { x: gx, y: gy, z: gz } = SUZUME_GATE_POS;
    const group = new THREE.Group();
    group.name = 'SuzumeValleyGate';

    const builder = createCraftBuilder(group, graniteMoss(), {
        roughness: 0.68,
        metalness: 0.05,
        uvScale: 2.3,
        name: 'SuzumeGateRuins',
        cameraSolid: true
    });

    const basinBed = 0x2b3632;
    const stepDeep = 0x3b4843;
    const stepUpper = 0x4c5952;
    const stoneDark = 0x4d5650;
    const stoneMoss = 0x62705a;
    const stoneLight = 0x7a8076;
    const brickOld = 0x734c40;
    const brickDark = 0x563830;
    const plaster = 0x959084;
    const plasterMoss = 0x7e8374;
    const bathTileA = 0x3f5b55;
    const bathTileB = 0x526f67;
    const kawaraDark = 0x2d3a37;
    const kawaraMid = 0x384843;
    const rafterWood = 0x3d2c23;

    let rSeed = 55183;
    const rand = () => {
        rSeed = (Math.imul(rSeed, 1664525) + 1013904223) >>> 0;
        return rSeed / 4294967296;
    };

    // 1. Recessed Sunken Mossy Granite Onsen Basin + 2 Submerged Perimeter Stone Steps
    builder.column(basinBed, 6.65, 7.15, 1.05, gx, gy - 0.865, gz, 28);

    const rimSegs = 24;
    for (let i = 0; i < rimSegs; i++) {
        const a = (i / rimSegs) * Math.PI * 2 - Math.PI;
        const yaw = -a + Math.PI * 0.5;
        const cA = Math.cos(a);
        const sA = Math.sin(a);
        const isSouthOpening = Math.abs(a - Math.PI * 0.5) < 0.34;

        const rLow = 5.12;
        builder.box(stepDeep, 1.48, 0.24, 0.74, gx + cA * rLow, gy - 0.26, gz + sA * rLow, 0, yaw, 0);

        const rUp = 5.76;
        builder.box(i % 2 ? stepUpper : 0x536058, 1.62, 0.34, 0.68, gx + cA * rUp, gy - 0.19, gz + sA * rUp, 0, yaw, 0);

        if (!isSouthOpening) {
            const curbH = 0.24 + (i % 3) * 0.065 + rand() * 0.04;
            const curbTilt = (rand() - 0.5) * 0.05;
            const rCurb = 6.32;
            const curbCol = i % 3 === 0 ? stoneMoss : (i % 3 === 1 ? stoneLight : stoneDark);
            builder.box(curbCol, 1.68, curbH + 0.42, 0.58, gx + cA * rCurb, gy + curbH * 0.5 - 0.16, gz + sA * rCurb, curbTilt, yaw, (rand() - 0.5) * 0.03);

            if (i % 5 !== 2) {
                const tileW = 1.05 + rand() * 0.45;
                builder.box(i % 2 ? bathTileA : bathTileB, tileW, 0.16, 0.12, gx + cA * 6.02, gy + 0.06, gz + sA * 6.02, 0, yaw, 0);
            }
        }
    }

    // 2. Curved Partially Collapsed Mossy Stone Japanese Bathhouse Ruin Walls (NW/N/NE Arc)
    const rWall = 5.98;
    const placeArcBlock = (ang, rad, w, h, d, yCenter, col, lrx = 0, lrz = 0) => {
        const yaw = -ang + Math.PI * 0.5;
        builder.box(col, w, h, d, gx + Math.cos(ang) * rad, yCenter, gz + Math.sin(ang) * rad, lrx, yaw, lrz);
    };

    const ruinBays = [
        { ang: -Math.PI * 0.74, wallH: 3.45, winH: 1.35, hasRoof: true, roofTilt: -0.045 },
        { ang: -Math.PI * 0.50, wallH: 3.85, winH: 1.55, hasRoof: false, roofTilt: 0.0 },
        { ang: -Math.PI * 0.26, wallH: 3.30, winH: 1.32, hasRoof: true, roofTilt: 0.05 }
    ];

    for (const [bayIdx, bay] of ruinBays.entries()) {
        const { ang, wallH, winH } = bay;
        const yaw = -ang + Math.PI * 0.5;
        const cA = Math.cos(ang);
        const sA = Math.sin(ang);
        const tX = -sA;
        const tZ = cA;
        const bx = gx + cA * rWall;
        const bz = gz + sA * rWall;

        const putBay = (lx, ly, lz, w, h, d, col, lrx = 0, lrz = 0) => {
            const wx = bx + tX * lx + cA * lz;
            const wz = bz + tZ * lx + sA * lz;
            builder.box(col, w, h, d, wx, gy + ly, wz, lrx, yaw, lrz);
        };

        putBay(0, 0.12, 0, 3.65, 0.72, 0.86, stoneDark);
        putBay(0, 0.78, 0, 3.48, 0.76, 0.62, plasterMoss);
        putBay(0, 0.64, -0.32, 3.25, 0.34, 0.08, bayIdx % 2 ? bathTileA : bathTileB);
        putBay(0, 1.18, 0, 1.84, 0.14, 0.72, stoneLight);

        for (const side of [-1, 1]) {
            const pierH = wallH - 0.35 + (side === 1 ? -0.18 : 0.12) * (bayIdx === 1 ? 0.5 : 1.0);
            const pxLocal = side * 1.32;
            putBay(pxLocal, pierH * 0.5 + 0.12, 0, 0.96, pierH, 0.64, plaster);
            putBay(pxLocal, pierH * 0.44 + 0.10, -0.02, 0.78, pierH * 0.78, 0.68, side > 0 ? brickOld : brickDark);
            putBay(pxLocal, 0.24, 0, 1.08, 0.44, 0.78, stoneMoss);
            putBay(pxLocal - side * 0.16, pierH + 0.22, 0, 0.52, 0.24, 0.58, brickOld, 0, side * 0.05);
            putBay(pxLocal + side * 0.18, pierH + 0.14, 0.03, 0.42, 0.18, 0.54, plasterMoss);

            if (collisionSystem?.obstacles) {
                const wx = bx + tX * pxLocal;
                const wz = bz + tZ * pxLocal;
                collisionSystem.obstacles.push({
                    minX: wx - 0.46, maxX: wx + 0.46,
                    minZ: wz - 0.46, maxZ: wz + 0.46
                });
            }
        }

        const archR = 0.84;
        const archCenterY = 1.18 + winH * 0.62;
        const voussoirs = 7;
        for (let v = 0; v < voussoirs; v++) {
            const va = ((v + 0.5) / voussoirs) * Math.PI;
            const vx = Math.cos(va) * archR;
            const vy = archCenterY + Math.sin(va) * archR;
            const vRot = Math.PI * 0.5 - va;
            putBay(vx, vy, 0, 0.36, 0.26, 0.66, v % 2 === 0 ? brickOld : stoneLight, 0, vRot);
        }
        const spandrelY = archCenterY + archR + 0.24;
        if (bayIdx !== 1) {
            putBay(0, spandrelY, 0, 3.55, 0.42, 0.64, plasterMoss);
            putBay(0, spandrelY + 0.26, 0, 3.68, 0.18, 0.76, stoneDark);
        } else {
            putBay(-0.98, spandrelY + 0.06, 0, 1.38, 0.48, 0.64, plaster);
            putBay(0.95, spandrelY - 0.04, 0, 1.32, 0.38, 0.64, plasterMoss);
            putBay(-0.22, spandrelY - 0.14, 0, 0.52, 0.22, 0.62, brickOld, 0, 0.08);
        }
    }

    const flankSpecs = [
        { ang: -Math.PI * 0.90, h: 2.25 },
        { ang: Math.PI * 0.98, h: 1.75 },
        { ang: -Math.PI * 0.10, h: 2.15 },
        { ang: Math.PI * 0.04, h: 1.68 }
    ];
    for (const [fIdx, fl] of flankSpecs.entries()) {
        placeArcBlock(fl.ang, rWall, 1.48, fl.h + 0.35, 0.62, gy + fl.h * 0.5 - 0.14, fIdx % 2 ? plasterMoss : brickOld);
        placeArcBlock(fl.ang, rWall, 1.62, 0.36, 0.76, gy + 0.12, stoneMoss);
        placeArcBlock(fl.ang, rWall, 0.92, 0.24, 0.56, gy + fl.h + 0.12, stoneLight, 0, (fIdx % 2 ? 0.07 : -0.06));
        if (collisionSystem?.obstacles && fIdx % 2 === 0) {
            const px = gx + Math.cos(fl.ang) * rWall;
            const pz = gz + Math.sin(fl.ang) * rWall;
            collisionSystem.obstacles.push({
                minX: px - 0.45, maxX: px + 0.45,
                minZ: pz - 0.45, maxZ: pz + 0.45
            });
        }
    }

    // 3. Curved Weathered Kawara Tiled Ruin Roof Corners
    for (const bay of ruinBays) {
        if (!bay.hasRoof) continue;
        const { ang, wallH, roofTilt } = bay;
        const yaw = -ang + Math.PI * 0.5;
        const cA = Math.cos(ang);
        const sA = Math.sin(ang);
        const bx = gx + cA * (rWall + 0.15);
        const bz = gz + sA * (rWall + 0.15);
        const baseRoofY = gy + wallH + 0.26;
        const roofW = 4.95;
        const halfRW = roofW * 0.5;

        for (let r = -3; r <= 3; r++) {
            const rxOff = r * 0.66;
            const wx = bx + (-sA) * rxOff;
            const wz = bz + cA * rxOff;
            builder.box(rafterWood, 0.10, 0.12, 2.35, wx, baseRoofY + 0.14, wz, -0.34, yaw, roofTilt);
        }

        const courses = 5;
        for (let k = 0; k < courses; k++) {
            const t = k / (courses - 1);
            const cw = roofW * (1 - 0.14 * t);
            const cd = 0.52;
            const courseGeo = new THREE.BoxGeometry(cw, 0.13, cd, 12, 1, 1);
            const pos = courseGeo.attributes.position;
            for (let vi = 0; vi < pos.count; vi++) {
                const u = pos.getX(vi) / halfRW;
                const u2 = u * u;
                pos.setY(vi, pos.getY(vi) + 0.48 * u2 * u2);
            }
            courseGeo.computeVertexNormals();
            const depthOff = -0.88 + t * 1.48;
            const yOff = 0.05 + 0.58 * t * t;
            const wx = bx + cA * depthOff;
            const wz = bz + sA * depthOff;
            builder.put(courseGeo, k % 2 ? kawaraDark : kawaraMid, wx, baseRoofY + yOff, wz, -0.34, yaw, roofTilt);
        }

        const ridgeGeo = new THREE.BoxGeometry(roofW * 0.80, 0.18, 0.24, 10, 1, 1);
        const rp = ridgeGeo.attributes.position;
        for (let vi = 0; vi < rp.count; vi++) {
            const u = rp.getX(vi) / halfRW;
            rp.setY(vi, rp.getY(vi) + 0.34 * Math.pow(u, 4));
        }
        ridgeGeo.computeVertexNormals();
        builder.put(ridgeGeo, 0x25302e, bx + cA * 0.62, baseRoofY + 0.72, bz + sA * 0.62, 0, yaw, roofTilt);
    }

    // 4. Fallen Mossy Kawara Roof Tiles, Collapsed Lintels & Broken Stone Toro Lantern
    const rubblePieces = [
        [-2.45, 0.05, -4.65, 2.05, 0.32, 0.50, 0.04, 0.44, 0.03, stoneMoss],
        [-3.75, 0.02, -3.95, 0.86, 0.22, 0.56, 0.08, -0.35, -0.05, brickOld],
        [-4.25, 0.01, -2.55, 0.62, 0.10, 0.46, 0.14, 0.72, 0.10, kawaraMid],
        [-3.65, -0.01, -2.85, 0.48, 0.08, 0.38, -0.10, -0.45, 0.08, kawaraDark],
        [2.55, 0.04, -4.55, 1.42, 0.28, 0.46, -0.03, -0.52, 0.02, stoneMoss],
        [3.60, 0.02, -3.75, 0.74, 0.20, 0.52, 0.05, 0.32, -0.04, plaster],
        [4.15, 0.00, -2.45, 0.58, 0.10, 0.42, -0.12, -0.64, -0.08, kawaraMid],
        [3.35, -0.02, -2.95, 0.44, 0.08, 0.34, 0.09, 0.82, 0.06, kawaraDark]
    ];
    for (const [ox, oy, oz, w, h, d, rx, ry, rz, col] of rubblePieces) {
        builder.box(col, w, h, d, gx + ox, gy + oy, gz + oz, rx, ry, rz);
    }

    const lx = gx - 3.65;
    const lz = gz + 2.55;
    builder.column(stoneDark, 0.38, 0.48, 0.32, lx, gy - 0.10, lz, 8, 0.12, 0.3, -0.18);
    builder.column(stoneMoss, 0.18, 0.24, 0.78, lx + 0.08, gy + 0.28, lz - 0.04, 8, 0.20, 0.3, -0.26);
    builder.box(stoneDark, 0.66, 0.10, 0.66, lx + 0.18, gy + 0.66, lz - 0.09, 0.20, 0.3, -0.26);
    builder.column(0x4b5c43, 0.11, 0.58, 0.30, lx + 0.78, gy - 0.02, lz + 0.42, 8, 0.44, 0.8, 0.52);

    // 5. Delicate Thin Draped Organic Moss/Ivy Tendrils
    const ivyTones = [0x395638, 0x2d482f, 0x4b6a42];
    for (let v = 0; v < 22; v++) {
        const ang = -Math.PI * 0.82 + (v / 21) * Math.PI * 0.64;
        const rIvy = rWall - 0.34 + (rand() - 0.5) * 0.16;
        const vx = gx + Math.cos(ang) * rIvy;
        const vz = gz + Math.sin(ang) * rIvy;
        const startY = gy + (v % 3 === 0 ? 1.24 : 3.28 + (rand() - 0.5) * 0.32);
        const segs = 3 + (v % 3);
        let curY = startY;
        let curX = vx;
        let curZ = vz;
        for (let k = 0; k < segs; k++) {
            const segH = 0.34 + rand() * 0.26;
            const thin = Math.max(0.026, 0.048 - k * 0.006);
            const swayX = (rand() - 0.5) * 0.06;
            const swayZ = (rand() - 0.5) * 0.06;
            builder.box(
                ivyTones[(v + k) % ivyTones.length],
                thin,
                segH,
                thin * 0.85,
                curX + swayX * 0.5,
                curY - segH * 0.5,
                curZ + swayZ * 0.5,
                swayZ * 1.4,
                -ang,
                -swayX * 1.4
            );
            curX += swayX;
            curZ += swayZ;
            curY -= segH * 0.92;
        }
    }

    // 6. Staggered Wet Mossy Flagstone Stepping Walkway
    const stepTones = [0x767c74, 0x82867e, 0x6c7268, 0x5c6a4f];
    const steppingSpecs = [
        [0.05, 7.15, 1.38, 0.78, 0.06],
        [-0.24, 6.32, 1.18, 0.74, -0.09],
        [0.22, 5.50, 1.14, 0.72, 0.11],
        [-0.18, 4.68, 1.16, 0.70, -0.08],
        [0.16, 3.88, 1.12, 0.68, 0.07],
        [-0.15, 3.08, 1.14, 0.68, -0.06],
        [0.14, 2.28, 1.18, 0.70, 0.05],
        [-0.08, 1.48, 1.32, 0.72, -0.03],
        [0.00, 0.76, 1.62, 0.80, 0.01]
    ];
    for (let s = 0; s < steppingSpecs.length; s++) {
        const [ox, oz, sw, sd, ry] = steppingSpecs[s];
        const topY = gy + 0.058;
        builder.box(stepDeep, sw - 0.12, 0.42, sd - 0.10, gx + ox, topY - 0.25, gz + oz, 0, ry, 0);
        builder.box(stepTones[s % stepTones.length], sw, 0.11, sd, gx + ox, topY - 0.055, gz + oz, 0, ry, 0);
        if (s >= 1 && s <= 6 && s % 2 === 1) {
            const side = s % 4 === 1 ? 1 : -1;
            builder.box(stoneMoss, 0.46, 0.10, 0.38, gx + ox + side * 0.82, topY - 0.06, gz + oz + 0.18, 0, ry + 0.35, 0);
        }
    }

    const leafCols = [0x9e3528, 0xb8662e, 0x7d4526, 0x8f8842];
    for (let i = 0; i < 48; i++) {
        let lxP;
        let lyP;
        let lzP;
        if (i < 30) {
            const ang = -Math.PI + rand() * Math.PI * 2;
            if (Math.abs(ang - Math.PI * 0.5) < 0.35) continue;
            const rL = 6.18 + (rand() - 0.5) * 0.36;
            lxP = gx + Math.cos(ang) * rL;
            lzP = gz + Math.sin(ang) * rL;
            lyP = gy + 0.18 + rand() * 0.04;
        } else {
            const sp = steppingSpecs[i % steppingSpecs.length];
            lxP = gx + sp[0] + (rand() - 0.5) * (sp[2] * 0.72);
            lzP = gz + sp[1] + (rand() - 0.5) * (sp[3] * 0.72);
            lyP = gy + 0.068;
        }
        const leafGeo = new THREE.PlaneGeometry(0.07 + rand() * 0.07, 0.10 + rand() * 0.09);
        leafGeo.rotateX(-Math.PI * 0.5);
        leafGeo.rotateY(rand() * Math.PI * 2);
        builder.put(leafGeo, leafCols[i % leafCols.length], lxP, lyP, lzP);
    }

    builder.finish();

    const doorBuilder = createCraftBuilder(group, paintedWhiteTimber(), {
        roughness: 0.62,
        metalness: 0.04,
        uvScale: 1.9,
        name: 'SuzumeWhiteDoor',
        cameraSolid: true
    });
    addStandaloneWhiteDoor(doorBuilder, gx, gy + 0.04, gz, 0);

    if (collisionSystem?.obstacles) {
        for (const sign of [-1, 1]) {
            const jx = gx + sign * 0.67;
            collisionSystem.obstacles.push({
                minX: jx - 0.12, maxX: jx + 0.12,
                minZ: gz - 0.14, maxZ: gz + 0.14
            });
        }
    }

    doorBuilder.finish();

    const waterMat = createMirrorWaterMaterial({ everAfter: false });
    const waterGeo = new THREE.CircleGeometry(6.35, 48);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.name = 'SuzumeGateWater';
    waterMesh.position.set(gx, gy + 0.04, gz);
    waterMesh.matrixAutoUpdate = false;
    waterMesh.updateMatrix();
    group.add(waterMesh);

    const portalMat = createParallaxPortalMaterial({ toValley: false });
    const portalMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.22, 2.46), portalMat);
    portalMesh.name = 'SuzumeGatePortal';
    portalMesh.position.set(gx, gy + 0.04 + 1.31, gz + 0.01);
    portalMesh.matrixAutoUpdate = false;
    portalMesh.updateMatrix();
    group.add(portalMesh);

    const rayGeo = new THREE.ConeGeometry(2.35, 11.5, 16, 1, true);
    rayGeo.translate(0, -5.75, 0);
    const rayMat = new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: { uTime: { value: 0 } },
        vertexShader: /* glsl */ `
            varying vec2 vUv;
            varying vec3 vNormal;
            varying vec3 vViewDir;
            void main() {
                vUv = uv;
                vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
                vNormal = normalize(normalMatrix * normal);
                vViewDir = normalize(-mvPos.xyz);
                gl_Position = projectionMatrix * mvPos;
            }
        `,
        fragmentShader: /* glsl */ `
            uniform float uTime;
            varying vec2 vUv;
            varying vec3 vNormal;
            varying vec3 vViewDir;
            void main() {
                float vert = smoothstep(0.02, 0.32, vUv.y) * smoothstep(1.0, 0.65, vUv.y);
                float edge = pow(abs(dot(normalize(vNormal), normalize(vViewDir))), 2.2);
                float shimmer = 0.85 + 0.15 * sin(uTime * 0.9 + vUv.x * 12.0);
                vec3 col = mix(vec3(1.0, 0.88, 0.94), vec3(1.0, 0.96, 0.82), vUv.y);
                float a = vert * edge * shimmer * 0.14;
                if (a < 0.002) discard;
                gl_FragColor = vec4(col, a);
            }
        `
    });
    const godRays = new THREE.Group();
    godRays.name = 'SuzumeGateGodRays';
    godRays.userData.isDynamic = true;
    for (const [ox, oz, rx, rz, sc] of [[0.0, 0.2, 0.18, -0.34, 1.0], [-1.35, -0.5, 0.22, -0.28, 0.78], [1.15, 0.8, 0.14, -0.38, 0.72]]) {
        const cone = new THREE.Mesh(rayGeo, rayMat);
        cone.position.set(gx + ox - 2.6, gy + 10.6, gz + oz);
        cone.rotation.set(rx, 0, rz);
        cone.scale.setScalar(sc);
        godRays.add(cone);
    }
    group.add(godRays);

    scene.add(group);

    return {
        group,
        portalMaterial: portalMat,
        waterMaterial: waterMat,
        drawCalls: 4,
        update(delta) {
            portalMat.uniforms.uTime.value += delta;
            waterMat.uniforms.uTime.value += delta;
            rayMat.uniforms.uTime.value += delta;
        }
    };
}

/**
 * Isolated Realm: Suzume Ever-After (Tokoyo) — Photoreal CoMix Wave Films Dusk Overhaul!
 * - ZERO floating toy windows / beams / columns / boats!
 * - Lush rolling twilight meadow with painterly soil/moss PBR maps + 4,200 instanced
 *   wind-swaying grass blades backlit crimson-amber-gold on their tips (1 Draw Call!)
 * - Crystal sky-mirror flooded fields reflecting the crimson horizon, dusk clouds, Milky Way & stars
 * - CoMix Wave Films twilight sky dome: burning crimson-gold horizon -> coral-rose -> velvet indigo
 *   with backlit dusk clouds, arching Milky Way stardust, and razor-sharp pinpoint stars (ZERO polka dots!)
 * - Poetic grounded haikyo concrete ruin staircases, collapsed station archways with rebar & ivy,
 *   leaning vintage railway lamps, and distant coastal town + abandoned Ferris wheel silhouette
 * - Iconic weathered white return door with golden sunset spill + circular haloGlowTexture embers
 * - Live PMREM `ever_after` environment reflections!
 */
export class SuzumeRealm {
    constructor(scene = new THREE.Scene()) {
        this.scene = scene;
        this.worldId = 'ever_after';
        this.isIsolatedRealm = true;
        this.bounds = { ...SUZUME_REALM_BOUNDS };
        this.solids = [];
        this.time = 0;
        this.onActivityComplete = null;
        this.wormCalmRemaining = 0;
        this.wormCalmLevel = 0;
        this._tojimariPulse = 99;
        this._tojimariRing = null;
        this._memoryWhisperPulse = 0;
        this.visitedMemories = new Set();

        this._buildAtmosphere();
        this._buildSkyDome();
        this._buildMeadow();
        this._buildMirrorPools();
        this._buildSanctuary();
        this._buildHaikyoRuins();
        this._buildTojimariKeystone();
        this._buildGrassField();
        this._buildHorizonSilhouette();
        this._buildStarlightMotes();
    }

    _buildAtmosphere() {
        this.scene.background = new THREE.Color(0x140822);
        this.scene.fog = new THREE.FogExp2(0x301432, 0.0074);
        safeSetEnvMood(this.scene, 'ever_after');

        this.hemiLight = new THREE.HemisphereLight(0xeb98b2, 0x221734, 1.06);
        // Warm burning crimson-amber horizon backlight coming from northern sunset (-Z)
        this.rimLight = new THREE.DirectionalLight(0xff7852, 0.72);
        this.rimLight.position.set(-14, 11, -48);

        const moon = new THREE.DirectionalLight(0xffcda6, 0.92);
        moon.position.set(-18, 24, 18);
        moon.castShadow = true;
        moon.shadow.mapSize.width = 1024;
        moon.shadow.mapSize.height = 1024;
        moon.shadow.camera.near = 1;
        moon.shadow.camera.far = 76;
        const d = 24;
        moon.shadow.camera.left = -d;
        moon.shadow.camera.right = d;
        moon.shadow.camera.top = d;
        moon.shadow.camera.bottom = -d;
        moon.shadow.bias = -0.00018;
        moon.shadow.normalBias = 0.032;
        moon.shadow.radius = 3.0;
        moon.shadow.intensity = 0.48;
        moon.shadow.camera.updateProjectionMatrix();
        moon.target.userData.isDynamic = true;

        this.moonLight = moon;
        this._moonDir = new THREE.Vector3(-18, 24, 18).normalize();
        this._moonRight = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), this._moonDir).normalize();
        this._moonUp = new THREE.Vector3().crossVectors(this._moonDir, this._moonRight);

        this.scene.add(this.hemiLight, this.rimLight, moon, moon.target);
    }

    _buildSkyDome() {
        this.skyUniforms = {
            uTime: { value: 0 },
            uCalmWorm: { value: 0 }
        };
        const skyMat = new THREE.ShaderMaterial({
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
                uniform float uCalmWorm;
                varying vec3 vDir;

                float hash(vec2 p) {
                    vec3 p3 = fract(vec3(p.xyx) * 0.1031);
                    p3 += dot(p3, p3.yzx + 33.33);
                    return fract((p3.x + p3.y) * p3.z);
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
                        p = rot * p * 2.05 + vec2(9.2, 5.7);
                        a *= 0.5;
                    }
                    return v;
                }

                // Crisp pinpoint twinkling star layer (tiny razor-sharp radii — ZERO polka dots!)
                vec3 pinpointStars(vec2 uv, float scale, float thresh, float elev, float seedOff, float maxRadius, float boost) {
                    vec2 g = uv * scale + vec2(seedOff, seedOff * 1.73);
                    vec2 id = floor(g);
                    float r = hash(id);
                    if (r < thresh || elev < 0.03) return vec3(0.0);

                    vec2 jit = vec2(hash(id + 17.3), hash(id + 49.1)) - 0.5;
                    vec2 c = fract(g) - (0.5 + jit * 0.58);
                    float dist = length(c);

                    float core = 1.0 - smoothstep(0.0, maxRadius, dist);
                    core = core * core * core;

                    // Rare bright hero stars get an ultra-delicate 4-point diffraction sparkle
                    float hero = smoothstep(thresh + (1.0 - thresh) * 0.72, 1.0, r);
                    float crossSpike = hero * (
                        exp(-abs(c.x) * 62.0) * exp(-abs(c.y) * 14.0) +
                        exp(-abs(c.y) * 62.0) * exp(-abs(c.x) * 14.0)
                    ) * 0.42;

                    float tw = 0.62 + 0.38 * sin(uTime * (2.0 + fract(r * 71.0) * 2.6) + r * 320.0);
                    vec3 tint = mix(vec3(0.82, 0.88, 1.0), vec3(1.0, 0.86, 0.72), fract(r * 41.0));
                    return tint * (core + crossSpike) * tw * smoothstep(0.03, 0.22, elev) * boost;
                }

                void main() {
                    vec3 d = normalize(vDir);
                    float elev = clamp(d.y, -0.15, 1.0);

                    // CoMix Wave Films Suzume Tokoyo Twilight Palette:
                    // Burning crimson-gold-amber horizon -> coral-rose-magenta dusk -> velvet indigo-violet zenith
                    vec3 zenith = vec3(0.032, 0.022, 0.115);
                    vec3 upperIndigo = vec3(0.11, 0.055, 0.25);
                    vec3 midRose = mix(vec3(0.46, 0.13, 0.36), vec3(0.24, 0.22, 0.44), uCalmWorm);
                    vec3 crimsonBand = mix(vec3(0.92, 0.26, 0.30), vec3(0.56, 0.48, 0.72), uCalmWorm * 0.75);
                    vec3 burningGold = mix(vec3(1.00, 0.62, 0.28), vec3(1.00, 0.86, 0.56), uCalmWorm);

                    vec3 col = mix(midRose, upperIndigo, smoothstep(0.10, 0.42, elev));
                    col = mix(col, zenith, smoothstep(0.36, 0.86, elev));

                    // Directional sunset focal glow along the northern horizon (-Z, slightly NW behind Ferris wheel!)
                    vec2 horizDir = normalize(d.xz + vec2(0.0001));
                    float sunAzimuth = max(dot(horizDir, normalize(vec2(-0.22, -0.975))), 0.0);
                    float horizonGlow = exp(-pow(max(elev, 0.0) * 5.2, 1.45));
                    float sunsetPeak = exp(-pow((elev - 0.015) * 11.5, 2.0)) * (0.45 + 0.85 * pow(sunAzimuth, 2.2));
                    col += crimsonBand * horizonGlow * (0.68 + 0.42 * sunAzimuth);
                    col += burningGold * sunsetPeak * 0.92;
                    col += vec3(1.0, 0.86, 0.56) * exp(-pow((elev - 0.01) * 24.0, 2.0)) * pow(sunAzimuth, 4.0) * 0.55;

                    // Slow celestial drift for Milky Way & stars
                    float ang = uTime * 0.008;
                    float ca = cos(ang);
                    float sa = sin(ang);
                    vec3 rd = vec3(d.x * ca - d.z * sa, d.y, d.x * sa + d.z * ca);
                    vec2 hemiUv = rd.xz / (1.0 + max(rd.y, 0.0));

                    // Delicate arching Milky Way stardust band across upper velvet-indigo sky
                    float bandDist = abs(rd.y * 0.68 - rd.x * 0.54 + 0.14 * sin(rd.z * 2.4));
                    float mwCore = exp(-pow(bandDist * 4.2, 2.0)) * smoothstep(0.08, 0.38, elev);
                    float dust1 = fbm(hemiUv * 5.4 + vec2(11.3, 7.1));
                    float dust2 = fbm(hemiUv * 11.5 + vec2(3.7, 19.4));
                    float darkRift = smoothstep(0.42, 0.66, fbm(hemiUv * 7.8 + vec2(21.1, 4.3)));
                    vec3 mwTint = mix(vec3(0.56, 0.32, 0.82), vec3(0.98, 0.60, 0.74), dust2);
                    col += mwTint * mwCore * smoothstep(0.32, 0.82, dust1) * (1.0 - darkRift * 0.45) * 0.72;

                    // Crisp 3-tier pinpoint starfield (tiny sharp stars, ZERO giant blobs!)
                    col += pinpointStars(hemiUv, 138.0, 0.978, elev, 13.7, 0.065, 1.35);
                    col += pinpointStars(hemiUv, 248.0, 0.984, elev, 41.9, 0.055, 0.92);
                    col += pinpointStars(hemiUv, 395.0, 0.988, elev, 73.1, 0.048, 0.65);

                    // Layered backlit crimson-and-gold-rimmed twilight clouds drifting across the dusk band!
                    if (elev > -0.02 && elev < 0.58) {
                        vec2 cUv = d.xz / (max(elev, 0.04) + 0.16) * vec2(0.85, 1.25);
                        cUv += vec2(uTime * 0.011, -uTime * 0.006);
                        float c1 = fbm(cUv * 1.15);
                        float c2 = fbm(cUv * 2.65 - vec2(uTime * 0.008, 0.0));
                        float cloudShape = smoothstep(0.45, 0.76, c1 * 0.70 + c2 * 0.30);
                        float duskBand = smoothstep(-0.01, 0.06, elev) * (1.0 - smoothstep(0.18, 0.48, elev));
                        float alphaC = cloudShape * duskBand * 0.78;

                        // Backlit gold/crimson underside edge facing the northern sunset!
                        float rim = smoothstep(0.45, 0.62, c1) * (1.0 - smoothstep(0.62, 0.82, c1));
                        vec3 cloudShadow = vec3(0.16, 0.06, 0.22);
                        vec3 cloudRose = vec3(0.76, 0.24, 0.34);
                        vec3 cloudGoldRim = vec3(1.00, 0.68, 0.34);
                        vec3 cloudCol = mix(cloudShadow, cloudRose, smoothstep(0.04, 0.26, 1.0 - elev) * (0.45 + 0.55 * sunAzimuth));
                        cloudCol += cloudGoldRim * rim * (0.45 + 0.85 * sunAzimuth);
                        col = mix(col, cloudCol, alphaC);
                    }

                    gl_FragColor = vec4(col, 1.0);
                    #include <tonemapping_fragment>
                    #include <colorspace_fragment>
                }
            `
        });
        this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(270, 40, 24), skyMat);
        this.skyDome.name = 'EverAfterSkyDome';
        this.skyDome.frustumCulled = false;
        this.skyDome.renderOrder = 40;
        this.scene.add(this.skyDome);
    }

    _buildMeadow() {
        const geo = new THREE.PlaneGeometry(240, 240, 104, 104);
        geo.rotateX(-Math.PI / 2);
        const pos = geo.attributes.position;
        const colors = new Float32Array(pos.count * 3);

        // Deep painterly emerald-indigo earth, moss turf, warm dusk hilltops & subtle worn stone-path dirt
        const cBasin = new THREE.Color(0x161a24);
        const cMossEarth = new THREE.Color(0x212c2b);
        const cMeadowMid = new THREE.Color(0x323346);
        const cHillDusk = new THREE.Color(0x523447);
        const cPath = new THREE.Color(0x4a4350);
        const tmp = new THREE.Color();

        for (let i = 0; i < pos.count; i++) {
            const x = pos.getX(i);
            const z = pos.getZ(i);
            const y = everAfterHeight(x, z);
            pos.setY(i, y);

            const n = 0.5 + 0.25 * Math.sin(x * 0.15 + Math.cos(z * 0.13)) + 0.25 * Math.cos(z * 0.18 - x * 0.10);
            tmp.copy(cMossEarth).lerp(cMeadowMid, clamp(n, 0, 1));
            // Darken wet muddy pool basins cleanly
            tmp.lerp(cBasin, 1 - smoothstep(-0.26, 0.04, y));
            // Gentle warm rose-amber dusk bounce on elevated hilltops
            tmp.lerp(cHillDusk, smoothstep(0.65, 3.0, y) * 0.52);

            // Subtle worn meadow trail following the stepping-stone causeway
            const pathCenter = Math.sin(clamp((23.2 - z) / 36.8, 0, 1) * Math.PI * 2.5) * 0.85;
            const pathMask = (1 - smoothstep(1.1, 3.0, Math.abs(x - pathCenter))) *
                smoothstep(-21, -15, z) * (1 - smoothstep(23.5, 28.5, z));
            tmp.lerp(cPath, pathMask * 0.50);
            tmp.toArray(colors, i * 3);
        }
        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        geo.computeVertexNormals();

        const groundMaps = createEverAfterGroundMaps();
        const mat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            map: groundMaps.map,
            normalMap: groundMaps.normalMap,
            normalScale: new THREE.Vector2(0.85, 0.85),
            roughness: 0.94,
            metalness: 0.0
        });
        this.meadowMesh = new THREE.Mesh(geo, mat);
        this.meadowMesh.name = 'EverAfterMeadow';
        this.meadowMesh.receiveShadow = true;
        this.meadowMesh.matrixAutoUpdate = false;
        this.meadowMesh.updateMatrix();
        this.scene.add(this.meadowMesh);
    }

    _buildMirrorPools() {
        this.poolMat = createMirrorWaterMaterial({ everAfter: true });
        const geo = new THREE.CircleGeometry(94, 48);
        geo.rotateX(-Math.PI / 2);
        this.poolMesh = new THREE.Mesh(geo, this.poolMat);
        this.poolMesh.name = 'EverAfterMirrorPools';
        this.poolMesh.position.set(0, -0.14, 0);
        this.poolMesh.matrixAutoUpdate = false;
        this.poolMesh.updateMatrix();
        this.scene.add(this.poolMesh);
    }

    _buildSanctuary() {
        const builder = createCraftBuilder(this.scene, graniteMoss(), {
            roughness: 0.78,
            metalness: 0.04,
            uvScale: 2.3,
            name: 'EverAfterSanctuary',
            cameraSolid: true,
            haloColor: 0xffb874,
            haloSize: 2.1,
            haloOpacity: 0.42
        });

        // 1. Iconic Weathered White Return Door at (0, 0, 26) facing -Z with PBR peeling white wood grain
        const returnDoorBuilder = createCraftBuilder(this.scene, paintedWhiteTimber(), {
            roughness: 0.62,
            metalness: 0.04,
            uvScale: 1.9,
            name: 'EverAfterReturnDoor',
            cameraSolid: true
        });
        addStandaloneWhiteDoor(returnDoorBuilder, 0, 0, 26.0, Math.PI);
        returnDoorBuilder.finish();

        // Refined harmoniously proportioned flanking mossy stone lanterns (ground-anchored, framing not overpowering!)
        builder.lantern(-2.45, everAfterHeight(-2.45, 25.8), 25.8, { style: 'stone', scale: 0.78, glowColor: 0xffc672, addHalo: true });
        builder.lantern(2.45, everAfterHeight(2.45, 25.8), 25.8, { style: 'stone', scale: 0.78, glowColor: 0xffc672, addHalo: true });

        // Warm weathered threshold flagstone under the lone white door
        builder.box(0x746d7a, 2.35, 0.12, 1.35, 0, 0.02, 26.0);

        this.solids.push(
            { x: -0.68, z: 26.0, halfX: 0.14, halfZ: 0.14 },
            { x: 0.68, z: 26.0, halfX: 0.14, halfZ: 0.14 },
            { x: -2.45, z: 25.8, halfX: 0.38, halfZ: 0.38 },
            { x: 2.45, z: 25.8, halfX: 0.38, halfZ: 0.38 }
        );

        // 2. Starlight Meditate Stone Dais at (0, 1.2, -18)
        const mx = 0, my = 1.2, mz = -18.0;
        const daisStone = 0x6c6676;
        const daisTrim = 0x9387a6;
        const starGold = 0xffcf84;
        builder.column(daisStone, 2.75, 3.15, 0.30, mx, my - 0.10, mz, 24);
        builder.column(daisTrim, 2.10, 2.35, 0.16, mx, my + 0.08, mz, 24);
        builder.box(starGold, 2.6, 0.025, 0.06, mx, my + 0.165, mz, 0, 0, 0, true);
        builder.box(starGold, 0.06, 0.025, 2.6, mx, my + 0.165, mz, 0, 0, 0, true);
        builder.box(starGold, 1.9, 0.025, 0.045, mx, my + 0.165, mz, 0, Math.PI * 0.25, 0, true);
        builder.box(starGold, 1.9, 0.025, 0.045, mx, my + 0.165, mz, 0, -Math.PI * 0.25, 0, true);

        // 4 guardian stone lanterns around the Starlight Meditate Stone
        for (let k = 0; k < 4; k++) {
            const a = (k * Math.PI) * 0.5 + Math.PI * 0.25;
            const lx = mx + Math.cos(a) * 3.85;
            const lz = mz + Math.sin(a) * 3.85;
            const ly = everAfterHeight(lx, lz);
            builder.lantern(lx, ly, lz, { style: 'stone', scale: 0.74, glowColor: 0xffbf6c, addHalo: true });
            this.solids.push({ x: lx, z: lz, halfX: 0.34, halfZ: 0.34 });
        }

        // 3. Stepping stone causeway linking arrival (0, 23.2) -> Meditate Stone (0, -14)
        for (let i = 0; i < 19; i++) {
            const t = i / 18;
            const sz = 23.2 - t * 36.8;
            const sx = Math.sin(t * Math.PI * 2.5) * 0.85;
            const sy = everAfterHeight(sx, sz);
            builder.box(i % 2 ? 0x766e80 : 0x686274, 1.15, 0.11, 0.68, sx, sy + 0.02, sz, 0, Math.sin(i * 1.3) * 0.2, 0);
        }

        builder.finish();

        // Return door view-ray portal showing warm sunlit Valley (FrontSide facing -Z)
        this.returnPortalMat = createParallaxPortalMaterial({ toValley: true });
        const retMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.22, 2.46), this.returnPortalMat);
        retMesh.name = 'EverAfterReturnPortal';
        retMesh.position.set(0, 1.31, 25.99);
        retMesh.rotation.y = Math.PI;
        retMesh.matrixAutoUpdate = false;
        retMesh.updateMatrix();
        this.scene.add(retMesh);

        // Soft golden sunset doorway spill glowing across the threshold & ajar leaf!
        const spillMat = new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide,
            uniforms: { uTime: this.skyUniforms.uTime },
            vertexShader: /* glsl */ `
                varying vec2 vUv;
                void main() {
                    vUv = uv;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `,
            fragmentShader: /* glsl */ `
                uniform float uTime;
                varying vec2 vUv;
                void main() {
                    float along = smoothstep(0.0, 0.14, vUv.y) * (1.0 - smoothstep(0.18, 1.0, vUv.y));
                    float across = exp(-pow((vUv.x - 0.5) * 3.1, 2.0));
                    float pulse = 0.88 + 0.12 * sin(uTime * 1.1);
                    vec3 col = mix(vec3(1.0, 0.62, 0.34), vec3(1.0, 0.90, 0.68), 1.0 - vUv.y);
                    float a = along * across * pulse * 0.28;
                    if (a < 0.002) discard;
                    gl_FragColor = vec4(col, a);
                }
            `
        });
        const spillGeo = new THREE.PlaneGeometry(2.6, 5.2);
        spillGeo.rotateX(-Math.PI / 2);
        const spill = new THREE.Mesh(spillGeo, spillMat);
        spill.name = 'EverAfterDoorSpill';
        spill.position.set(0, 0.06, 23.3);
        spill.matrixAutoUpdate = false;
        spill.updateMatrix();
        this.scene.add(spill);
    }

    /**
     * Poetic Grounded Haikyo Ruins emerging organically from the meadow hillsides
     * (ZERO floating windows, floating beams, floating columns, or floating boats!):
     * - Moss-and-ivy-draped weathered concrete staircases rising from the earth & crumbling at the top
     * - Partially collapsed rural station / schoolhouse concrete archways & wall segments with exposed rebar
     * - Leaning vintage railway / street lamps glowing faintly with warm amber-gold dusk embers
     */
    _buildHaikyoRuins() {
        const builder = createCraftBuilder(this.scene, weatheredConcrete(), {
            roughness: 0.86,
            metalness: 0.05,
            uvScale: 2.5,
            name: 'EverAfterHaikyoRuins',
            cameraSolid: true,
            haloColor: 0xffb866,
            haloSize: 2.4,
            haloOpacity: 0.50
        });

        const concrete = 0x7e7984;
        const concreteDamp = 0x5c5864;
        const plaster = 0x998f94;
        const brick = 0x6f4b4a;
        const rebarRust = 0x5c4239;
        const lampIron = 0x3b353c;
        const lampGlow = 0xffcf78;

        const ivyGeos = [];
        const addIvyDrape = (x, y, z, w, h, ry) => {
            const g = new THREE.PlaneGeometry(w, h);
            g.translate(0, -h * 0.5, 0);
            if (ry) g.rotateY(ry);
            g.translate(x, y, z);
            const nonIdx = g.index ? g.toNonIndexed() : g;
            if (g.index) g.dispose();
            ivyGeos.push(nonIdx);
        };

        // 1. Two Grounded Ruined Concrete Staircases ascending from meadow hills & breaking off at summit
        const stairSpecs = [
            { x: -18.5, z: -7.5, ry: 0.52, steps: 11 },
            { x: 21.0, z: -15.5, ry: -0.68, steps: 10 }
        ];
        this._ruinZones = [];
        for (const st of stairSpecs) {
            const baseY = everAfterHeight(st.x, st.z);
            const c = Math.cos(st.ry);
            const s = Math.sin(st.ry);
            const putS = (col, w, h, d, lx, ly, lz, lrx = 0, lrz = 0) => {
                builder.box(col, w, h, d, st.x + lx * c + lz * s, baseY + ly, st.z - lx * s + lz * c, lrx, st.ry, lrz);
            };
            for (let i = 0; i < st.steps; i++) {
                const stepY = 0.24 * (i + 1);
                const stepZ = -0.34 * i;
                const col = i % 3 === 0 ? concreteDamp : concrete;
                const stepW = 2.15 - (i >= st.steps - 2 ? 0.35 : 0);
                // Solid masonry stair mass rooted 1.2m deep into hillside soil
                putS(col, stepW, stepY + 1.2, 0.38, 0, (stepY - 1.2) * 0.5, stepZ);
            }
            // Crumbling side cheek walls & exposed bent steel rebar at broken upper landing
            const topY = 0.24 * st.steps;
            const topZ = -0.34 * st.steps - 0.55;
            putS(concreteDamp, 2.25, topY + 1.1, 1.25, 0, (topY - 1.1) * 0.5, topZ);
            putS(concrete, 0.22, 0.72, 2.6, -1.04, topY * 0.5 + 0.35, topZ * 0.45, 0.56, 0);
            putS(concrete, 0.22, 0.58, 2.1, 1.04, topY * 0.42 + 0.25, topZ * 0.35, 0.56, 0);
            // Exposed rusted rebar jutting out of the broken concrete summit
            putS(rebarRust, 0.035, 0.85, 0.035, -0.78, topY + 0.38, topZ - 0.52, -0.45, 0.14);
            putS(rebarRust, 0.032, 0.68, 0.032, -0.48, topY + 0.28, topZ - 0.58, -0.62, -0.10);
            putS(rebarRust, 0.034, 0.76, 0.034, 0.62, topY + 0.32, topZ - 0.50, -0.52, 0.18);

            // Creeping ivy hanging off stair side walls
            addIvyDrape(st.x + (-1.18) * c + (topZ * 0.5) * s, baseY + topY * 0.85, st.z - (-1.18) * s + (topZ * 0.5) * c, 1.85, 1.95, st.ry + Math.PI * 0.5);
            addIvyDrape(st.x + (1.18) * c + (topZ * 0.4) * s, baseY + topY * 0.72, st.z - (1.18) * s + (topZ * 0.4) * c, 1.65, 1.75, st.ry - Math.PI * 0.5);

            this.solids.push({ x: st.x + topZ * 0.5 * s, z: st.z + topZ * 0.5 * c, halfX: 1.5, halfZ: 2.2 });
            this._ruinZones.push({ x: st.x + topZ * 0.5 * s, z: st.z + topZ * 0.5 * c, r: 3.1 });
        }

        // 2. Four Partially Collapsed Rural Station / Schoolhouse Concrete Archways & Wall Segments
        const archSpecs = [
            { x: -24.5, z: 14.0, ry: 0.48, w: 6.4, h: 4.1 },
            { x: 24.0, z: 10.5, ry: -0.56, w: 5.8, h: 3.8 },
            { x: -16.5, z: -33.5, ry: 0.26, w: 6.8, h: 4.4 },
            { x: 18.5, z: -36.5, ry: -0.34, w: 6.2, h: 4.0 }
        ];
        for (const ar of archSpecs) {
            const baseY = everAfterHeight(ar.x, ar.z);
            const c = Math.cos(ar.ry);
            const s = Math.sin(ar.ry);
            const putA = (col, w, h, d, lx, ly, lz, lrx = 0, lrz = 0) => {
                builder.box(col, w, h, d, ar.x + lx * c + lz * s, baseY + ly, ar.z - lx * s + lz * c, lrx, ar.ry, lrz);
            };
            const halfW = ar.w * 0.5;
            // Grounded concrete foundation footing sinking 1.4m into hillside
            putA(concreteDamp, ar.w + 0.5, 1.8, 1.05, 0, -0.55, 0);
            // Left & right structural masonry piers flanking recessed rural station archway
            putA(plaster, 1.45, ar.h, 0.72, -halfW + 0.72, ar.h * 0.5, 0);
            putA(brick, 1.18, ar.h * 0.78, 0.76, -halfW + 0.72, ar.h * 0.42, 0);
            putA(plaster, 1.35, ar.h * 0.84, 0.72, halfW - 0.68, ar.h * 0.42, 0);
            putA(concrete, 1.10, ar.h * 0.68, 0.76, halfW - 0.68, ar.h * 0.36, 0);

            // Broken arched lintel & jagged top parapet courses
            putA(concrete, ar.w * 0.64, 0.68, 0.76, -0.45, ar.h - 0.28, 0, 0, 0.025);
            putA(concreteDamp, ar.w * 0.36, 0.52, 0.74, halfW - 1.15, ar.h * 0.82, 0, 0, -0.05);
            // Broken lower wainscot sill across partial bay
            putA(concreteDamp, ar.w * 0.42, 0.92, 0.64, halfW - 1.55, 0.46, 0);
            // Weathered concrete rubble chunks resting at base
            putA(concrete, 0.85, 0.36, 0.65, 0.55, 0.14, 0.82, 0.08, 0.16);
            putA(brick, 0.62, 0.28, 0.48, -0.95, 0.12, -0.76, -0.06, -0.14);

            // Exposed rusted steel rebar protruding from broken roof beam!
            putA(rebarRust, 0.036, 1.15, 0.036, -halfW + 0.38, ar.h + 0.45, 0.05, 0.14, 0.22);
            putA(rebarRust, 0.032, 0.88, 0.032, -halfW + 0.68, ar.h + 0.34, -0.04, -0.10, -0.18);
            putA(rebarRust, 0.035, 0.96, 0.035, 0.85, ar.h - 0.18, 0.02, 0.06, -0.78);

            // Draped creeping ivy cards hugging both faces of the crumbling concrete wall
            addIvyDrape(ar.x + (-0.65) * c + 0.40 * s, baseY + ar.h * 0.94, ar.z - (-0.65) * s + 0.40 * c, 2.35, 2.45, ar.ry);
            addIvyDrape(ar.x + (halfW - 0.75) * c - 0.40 * s, baseY + ar.h * 0.78, ar.z - (halfW - 0.75) * s - 0.40 * c, 1.85, 2.15, ar.ry + Math.PI);

            this.solids.push({ x: ar.x, z: ar.z, halfX: 2.6, halfZ: 1.4 });
            this._ruinZones.push({ x: ar.x, z: ar.z, r: 3.4 });
        }

        // 3. Four Leaning Vintage Japanese Railway / Street Lamps glowing with warm amber dusk embers!
        const lampSpecs = [
            { x: -10.5, z: 10.8, rx: 0.07, rz: -0.09, ry: 0.4 },
            { x: 11.4, z: 4.2, rx: -0.06, rz: 0.10, ry: -0.9 },
            { x: -12.6, z: -18.5, rx: 0.09, rz: 0.06, ry: 0.8 },
            { x: 13.0, z: -23.0, rx: -0.08, rz: -0.07, ry: -1.1 }
        ];
        for (const lm of lampSpecs) {
            const by = everAfterHeight(lm.x, lm.z);
            const h = 4.35;
            // Concrete plinth base rooted in turf
            builder.column(concreteDamp, 0.20, 0.28, 0.55, lm.x, by + 0.16, lm.z, 8);
            // Slender leaning rusted steel lamp post
            builder.column(lampIron, 0.055, 0.082, h, lm.x + lm.rz * -1.4, by + h * 0.5, lm.z + lm.rx * 1.4, 8, lm.rx, 0, lm.rz);
            // Curved swan-neck bracket arm & conical enamel shade at top
            const topX = lm.x + lm.rz * -2.85 + Math.cos(lm.ry) * 0.48;
            const topY = by + h - 0.05;
            const topZ = lm.z + lm.rx * 2.85 + Math.sin(lm.ry) * 0.48;
            builder.box(lampIron, 0.62, 0.045, 0.045, lm.x + lm.rz * -2.8 + Math.cos(lm.ry) * 0.24, topY + 0.14, lm.z + lm.rx * 2.8 + Math.sin(lm.ry) * 0.24, 0, -lm.ry, 0);
            builder.column(lampIron, 0.08, 0.30, 0.15, topX, topY + 0.06, topZ, 10);
            // Warm glowing amber tungsten bulb + circular soft halo
            builder.put(new THREE.SphereGeometry(0.095, 8, 8), lampGlow, topX, topY - 0.05, topZ, 0, 0, 0, true);
            builder.halos.push(topX, topY - 0.05, topZ);
            this.solids.push({ x: lm.x, z: lm.z, halfX: 0.32, halfZ: 0.32 });
        }

        // 4. Item 39: Old Abandoned Wooden School Desk memory prop at (-22.2, y, 12.4) (0 extra draw calls!)
        const dx = -22.2, dz = 12.4, dy = everAfterHeight(dx, dz);
        builder.box(0x7c5a3e, 0.72, 0.05, 0.50, dx, dy + 0.72, dz, 0.04, 0.5, -0.03);
        builder.box(0x5c422e, 0.64, 0.12, 0.42, dx, dy + 0.63, dz, 0.04, 0.5, -0.03);
        for (const lx of [-0.30, 0.30]) {
            for (const lz of [-0.18, 0.18]) {
                builder.box(0x3a3438, 0.035, 0.70, 0.035, dx + lx, dy + 0.35, dz + lz, 0, 0.5, 0);
            }
        }
        // Small tilted wooden school chair beside the desk
        builder.box(0x7c5a3e, 0.40, 0.04, 0.38, dx + 0.18, dy + 0.42, dz + 0.46, 0, 0.75, 0.06);
        builder.box(0x7c5a3e, 0.40, 0.34, 0.04, dx + 0.28, dy + 0.64, dz + 0.62, 0, 0.75, 0.06);
        this.solids.push({ x: dx, z: dz, halfX: 0.45, halfZ: 0.42 });

        // Delicate creeping ivy hugging the white return door outer wooden jambs cleanly
        addIvyDrape(-0.71, 1.24, 26.01, 0.34, 0.92, Math.PI);
        addIvyDrape(0.71, 1.04, 26.01, 0.32, 0.82, Math.PI);

        builder.finish();

        // Merge all alpha-tested draped ivy cards into 1 Draw Call!
        const mergedIvy = mergeGeometries(ivyGeos, false);
        for (const g of ivyGeos) g.dispose();
        if (mergedIvy) {
            const ivyMat = new THREE.MeshStandardMaterial({
                map: createIvyFoliageTexture(),
                alphaTest: 0.35,
                side: THREE.DoubleSide,
                roughness: 0.90,
                metalness: 0.0
            });
            const ivyMesh = new THREE.Mesh(mergedIvy, ivyMat);
            ivyMesh.name = 'EverAfterRuinIvy';
            ivyMesh.castShadow = false;
            ivyMesh.receiveShadow = true;
            ivyMesh.matrixAutoUpdate = false;
            ivyMesh.updateMatrix();
            this.scene.add(ivyMesh);
        }
    }

    /**
     * Item 38: Carved Kanameishi Keystone + expanding golden Tojimari sealing shockwave ring.
     */
    _buildTojimariKeystone() {
        const kx = 8.0, kz = -9.0;
        const ky = everAfterHeight(kx, kz);
        const stoneMat = new THREE.MeshStandardMaterial({
            color: 0x7b7f86,
            emissive: 0x3b2a10,
            emissiveIntensity: 0.15,
            roughness: 0.82,
            metalness: 0.08
        });
        const keystoneGeo = new THREE.DodecahedronGeometry(0.46, 1);
        keystoneGeo.scale(0.85, 1.38, 0.85);
        this.keystoneMesh = new THREE.Mesh(keystoneGeo, stoneMat);
        this.keystoneMesh.name = 'EverAfterKeystone';
        this.keystoneMesh.position.set(kx, ky + 0.42, kz);
        this.keystoneMesh.castShadow = true;
        this.keystoneMesh.receiveShadow = true;
        this.scene.add(this.keystoneMesh);
        this.solids.push({ x: kx, z: kz, halfX: 0.45, halfZ: 0.45 });

        const ringGeo = new THREE.RingGeometry(0.78, 1.0, 48);
        ringGeo.rotateX(-Math.PI * 0.5);
        const ringMat = new THREE.MeshBasicMaterial({
            color: 0xffe08a,
            transparent: true,
            opacity: 0,
            depthWrite: false,
            blending: THREE.AdditiveBlending,
            side: THREE.DoubleSide
        });
        this._tojimariRing = new THREE.Mesh(ringGeo, ringMat);
        this._tojimariRing.name = 'EverAfterTojimariShockwave';
        this._tojimariRing.position.set(kx, ky + 0.14, kz);
        this._tojimariRing.visible = false;
        this._tojimariRing.renderOrder = 6;
        this.scene.add(this._tojimariRing);
    }

    /**
     * Item 38: Tojimari Keystone sealing mini-event!
     * Calms the crimson worm aurora with an expanding golden shockwave ring & emits 'suzume_tojimari'.
     */
    triggerTojimari(game = null, opts = {}) {
        this._tojimariPulse = 0;
        this.wormCalmRemaining = 24.0;
        if (this._tojimariRing) {
            this._tojimariRing.visible = true;
            this._tojimariRing.scale.setScalar(1.0);
            this._tojimariRing.material.opacity = 0.92;
        }
        if (!opts.remote && game?.playPlayerEmote) {
            const ok = game.playPlayerEmote('Pray');
            if (ok === false) game.playPlayerEmote('Bow');
        }
        game?.spatialAudioZoneManager?.ringShrineBell?.();
        const isVi = typeof window !== 'undefined' && window.TeleTermI18n?.getLanguage?.() === 'vi';
        game?.onToast?.(
            isVi
                ? '🔑 "Trả lại ngươi…!" — Vòng sóng vàng Tojimari phong ấn Đá Then Cửa, ráng đỏ trên bầu trời Tokoyo dịu lại!'
                : '🔑 "I return thee…!" — A golden Tojimari shockwave seals the Keystone, calming the crimson aurora across Ever-After!',
            'success'
        );
        if (!opts.remote) {
            if (typeof this.onActivityComplete === 'function') {
                this.onActivityComplete('ever_tojimari', { stamp: 'suzume_tojimari' });
            } else if (typeof window !== 'undefined') {
                window.multiplayerClient?.recordPilgrimageActivity?.('ever_after', 'ever_tojimari', {});
                window.multiplayerClient?.sendLandmarkEvent?.('suzume_tojimari', {});
                window.goshuinchoModal?.recordActivity?.('ever_tojimari', { landmarkId: 'ever_after', stamp: 'suzume_tojimari' });
            }
        }
        return true;
    }

    /**
     * Item 39: Highlight whispering memory interaction (Ferris wheel, old school desk, leaning lamp, mossy stairs, starry hill).
     */
    whisperMemory(memoryKey) {
        if (memoryKey) this.visitedMemories.add(memoryKey);
        this._memoryWhisperPulse = 1.0;
        return this.visitedMemories.size;
    }

    /**
     * 4,200 Instanced Alpha-Tested Wind-Swaying Twilight Grass Tufts (1 Single Draw Call!).
     * Sweeps in 2D wind-wave gusts across the rolling hills, coloring roots deep emerald-indigo ->
     * mid-blades muted violet-rose -> tips backlit burning crimson-amber-gold!
     */
    _buildGrassField() {
        const grassTex = createTwilightGrassTexture();
        this.grassUniforms = {
            uTime: { value: 0 },
            uMap: { value: grassTex }
        };

        // Crossed 2-plane soft wide meadow grass tuft template (lush overlapping sweep, not spiky brushes!)
        const p1 = new THREE.PlaneGeometry(1.42, 0.72);
        p1.translate(0, 0.34, 0);
        const p2 = new THREE.PlaneGeometry(1.42, 0.72);
        p2.translate(0, 0.34, 0);
        p2.rotateY(Math.PI * 0.48);
        const g1 = p1.toNonIndexed();
        const g2 = p2.toNonIndexed();
        p1.dispose();
        p2.dispose();
        const tuftGeo = mergeGeometries([g1, g2], false);
        g1.dispose();
        g2.dispose();

        const targetCount = 7200;
        const placements = [];
        let seed = 629143;
        const rand = () => {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            return seed / 4294967296;
        };

        let attempts = 0;
        const maxAttempts = targetCount * 3;
        while (placements.length < targetCount && attempts < maxAttempts) {
            attempts++;
            // Concentrate richest lush grass in player's primary 0..64m sightline + graceful fade to 84m
            const u = rand();
            const rad = 1.6 + Math.pow(u, 0.72) * 80.0;
            const ang = rand() * Math.PI * 2;
            const x = Math.cos(ang) * rad;
            const z = Math.sin(ang) * rad;
            const y = everAfterHeight(x, z);

            // Clear shallow mirror water pools (y < -0.09)
            if (y < -0.09) continue;
            // Clear Starlight Meditate Stone dais & immediate lantern ring
            if (Math.hypot(x, z + 18.0) < 3.65) continue;
            // Clear Return Door threshold & immediate landing pad
            if (Math.hypot(x, z - 26.0) < 1.85) continue;
            // Clear curved stepping stone path (leaving delicate grass right up to edges!)
            if (z > -14.8 && z < 24.4) {
                const pathT = clamp((23.2 - z) / 36.8, 0, 1);
                const pathX = Math.sin(pathT * Math.PI * 2.5) * 0.85;
                if (Math.abs(x - pathX) < 1.15) continue;
            }
            // Clear solid grounded haikyo ruin footprints
            let blocked = false;
            if (this._ruinZones) {
                for (const rz of this._ruinZones) {
                    if (Math.hypot(x - rz.x, z - rz.z) < rz.r) {
                        blocked = true;
                        break;
                    }
                }
            }
            if (blocked) continue;

            const scaleXZ = 0.72 + rand() * 0.78;
            const scaleY = 0.68 + rand() * 0.86;
            placements.push([x, y - 0.04, z, rand() * Math.PI, scaleXZ, scaleY]);
        }

        const mat = new THREE.ShaderMaterial({
            uniforms: this.grassUniforms,
            side: THREE.DoubleSide,
            transparent: false,
            vertexShader: /* glsl */ `
                uniform float uTime;
                varying vec2 vUv;
                varying float vHeightT;
                varying float vGust;
                varying vec3 vWorldPos;
                varying float vShade;

                void main() {
                    vUv = uv;
                    vHeightT = clamp(uv.y, 0.0, 1.0);

                    vec4 instBase = instanceMatrix * vec4(0.0, 0.0, 0.0, 1.0);
                    float phase = instBase.x * 0.14 + instBase.z * 0.11;
                    // Sweeping 2D CoMix Wave Films twilight wind wave gusts rolling across the hills!
                    float wave1 = sin(uTime * 1.45 + phase);
                    float wave2 = cos(uTime * 2.35 + instBase.x * 0.28 - instBase.z * 0.22) * 0.45;
                    float gust = (wave1 + wave2) * 0.5 + 0.35;
                    vGust = gust;
                    vShade = 0.82 + 0.36 * fract(sin(dot(instBase.xz, vec2(12.9898, 78.233))) * 43758.5453);

                    vec3 localPos = position;
                    float bend = vHeightT * vHeightT;
                    // Apply wind sway in world space so all blades ripple coherently in one direction!
                    vec4 worldPos = modelMatrix * instanceMatrix * vec4(localPos, 1.0);
                    worldPos.x += gust * bend * 0.24;
                    worldPos.z += (gust * 0.75 + wave2 * 0.3) * bend * 0.18;
                    worldPos.y -= abs(gust) * bend * 0.045;

                    vWorldPos = worldPos.xyz;
                    gl_Position = projectionMatrix * viewMatrix * worldPos;
                }
            `,
            fragmentShader: /* glsl */ `
                uniform sampler2D uMap;
                varying vec2 vUv;
                varying float vHeightT;
                varying float vGust;
                varying vec3 vWorldPos;
                varying float vShade;

                void main() {
                    vec4 tex = texture2D(uMap, vUv);
                    if (tex.a < 0.36) discard;

                    // CoMix Wave Films twilight grass palette:
                    // Lush deep emerald-indigo roots -> twilight violet-olive mid -> burning amber-gold tips!
                    vec3 rootCol = vec3(0.085, 0.165, 0.135);
                    vec3 midCol = vec3(0.22, 0.185, 0.275);
                    vec3 tipCrimson = vec3(0.80, 0.36, 0.34);
                    vec3 tipGold = vec3(1.00, 0.72, 0.38);

                    vec3 col = mix(rootCol, midCol, smoothstep(0.08, 0.56, vHeightT));
                    // Backlit sunset tip glow strongest when wind bends blades toward the burning northern horizon!
                    vec3 V = normalize(cameraPosition - vWorldPos);
                    vec3 sunsetDir = normalize(vec3(-0.22, 0.16, -0.96));
                    float backlit = pow(clamp(dot(-V, sunsetDir) * 0.5 + 0.5, 0.0, 1.0), 1.45);
                    vec3 tipTint = mix(tipCrimson, tipGold, clamp(backlit * 0.78 + vGust * 0.22, 0.0, 1.0));
                    col = mix(col, tipTint, smoothstep(0.46, 0.96, vHeightT) * (0.68 + 0.32 * backlit));

                    col *= tex.r * vShade;

                    // Match scene FogExp2 (0x301432, density 0.0074) seamlessly into twilight horizon
                    float dist = length(cameraPosition - vWorldPos);
                    float fogF = 1.0 - exp(-pow(dist * 0.0074, 2.0));
                    vec3 fogCol = vec3(0.188, 0.078, 0.196);
                    col = mix(col, fogCol, clamp(fogF, 0.0, 0.95));

                    gl_FragColor = vec4(col, 1.0);
                    #include <tonemapping_fragment>
                    #include <colorspace_fragment>
                }
            `
        });

        const inst = new THREE.InstancedMesh(tuftGeo, mat, placements.length);
        inst.name = 'EverAfterGrassField';
        inst.castShadow = false;
        inst.receiveShadow = false;
        inst.frustumCulled = false;

        const dummy = new THREE.Object3D();
        for (let i = 0; i < placements.length; i++) {
            const [x, y, z, ry, sXZ, sY] = placements[i];
            dummy.position.set(x, y, z);
            dummy.rotation.set(0, ry, 0);
            dummy.scale.set(sXZ, sY, sXZ);
            dummy.updateMatrix();
            inst.setMatrixAt(i, dummy.matrix);
        }
        inst.instanceMatrix.needsUpdate = true;
        inst.matrixAutoUpdate = false;
        inst.updateMatrix();
        this.scene.add(inst);
    }

    /**
     * Ghostly Distant Coastal Town Skyline, Mountain Ridges & Iconic Abandoned Ferris Wheel
     * silhouetted darkly against the burning crimson-amber twilight horizon (1 Draw Call!).
     */
    _buildHorizonSilhouette() {
        const geos = [];
        const addG = (g, x, y, z, rx = 0, ry = 0, rz = 0) => {
            if (rx) g.rotateX(rx);
            if (rz) g.rotateZ(rz);
            if (ry) g.rotateY(ry);
            g.translate(x, y, z);
            const nonIdx = g.index ? g.toNonIndexed() : g;
            if (g.index) g.dispose();
            geos.push(nonIdx);
        };

        // 1. Smooth rolling layered coastal mountain ridge ribbon ringing the horizon (ZERO triangle pyramids!)
        const ridgeCyl = new THREE.CylinderGeometry(138, 146, 30, 96, 3, true);
        const rPos = ridgeCyl.attributes.position;
        for (let i = 0; i < rPos.count; i++) {
            const vx = rPos.getX(i);
            const vy = rPos.getY(i);
            const vz = rPos.getZ(i);
            const ang = Math.atan2(vz, vx);
            // Smooth multi-octave undulating distant hills (gentle Japanese coastal silhouette)
            const ridgeH = 8.0
                + 5.2 * Math.sin(ang * 4.0 + 0.7)
                + 3.1 * Math.cos(ang * 7.0 - 1.2)
                + 1.8 * Math.sin(ang * 13.0 + 2.4)
                + 0.9 * Math.cos(ang * 19.0 + 0.5);
            if (vy > -10) {
                const tTop = (vy + 15.0) / 30.0;
                rPos.setY(i, -5.0 + tTop * ridgeH);
            } else {
                rPos.setY(i, -6.5);
            }
        }
        ridgeCyl.computeVertexNormals();
        const ridgeBack = ridgeCyl.clone();
        ridgeBack.scale(1.10, 1.28, 1.10);
        ridgeBack.rotateY(0.95);
        addG(ridgeCyl, 0, 0, 0);
        addG(ridgeBack, 0, 1.5, 0);

        // 2. ICONIC ABANDONED FERRIS WHEEL SILHOUETTE on the NW twilight horizon (Suzume tribute!)
        const fx = -32, fz = -104, fy = 21.5, wheelR = 16.5, fYaw = 0.24;
        const cF = Math.cos(fYaw), sF = Math.sin(fYaw);
        const putF = (g, lx, ly, lz, lrx = 0, lry = 0, lrz = 0) => {
            addG(g, fx + lx * cF + lz * sF, fy + ly, fz - lx * sF + lz * cF, lrx, fYaw + lry, lrz);
        };
        // Outer & inner wheel rim rings
        putF(new THREE.TorusGeometry(wheelR, 0.36, 6, 32), 0, 0, 0);
        putF(new THREE.TorusGeometry(wheelR * 0.72, 0.22, 5, 24), 0, 0, 0);
        putF(new THREE.CylinderGeometry(1.1, 1.1, 1.4, 10), 0, 0, 0, Math.PI * 0.5, 0, 0);
        // 16 thin radial spokes + dangling silhouetted gondolas
        for (let k = 0; k < 16; k++) {
            const a = (k / 16) * Math.PI * 2;
            putF(new THREE.BoxGeometry(0.18, wheelR * 2.0, 0.18), 0, 0, 0, 0, 0, a);
            // Gondola hanging vertically beneath outer rim node (skip 2 broken/missing ones for abandoned feel!)
            if (k !== 3 && k !== 11) {
                const gx = Math.cos(a) * wheelR;
                const gy = Math.sin(a) * wheelR - 1.35;
                putF(new THREE.BoxGeometry(1.55, 1.85, 1.35), gx, gy, 0);
            }
        }
        // Iconic A-frame steel support legs anchoring the Ferris wheel to the distant hilltop
        putF(new THREE.BoxGeometry(0.75, 27.5, 0.75), -5.8, -12.8, 0.8, 0, 0, -0.22);
        putF(new THREE.BoxGeometry(0.75, 27.5, 0.75), 5.8, -12.8, 0.8, 0, 0, 0.22);
        putF(new THREE.BoxGeometry(0.75, 27.5, 0.75), -5.8, -12.8, -0.8, 0, 0, -0.22);
        putF(new THREE.BoxGeometry(0.75, 27.5, 0.75), 5.8, -12.8, -0.8, 0, 0, 0.22);

        // 3. Ghostly abandoned coastal town rooflines, schoolhouse & utility poles along northern horizon
        const townBuildings = [
            [-62, -102, 11, 7.5, 6, 0.18],
            [-48, -108, 9, 6.2, 5.5, 0.10],
            [-10, -110, 14, 8.8, 6.5, -0.05], // abandoned rural schoolhouse wing
            [6, -112, 8, 5.6, 5.0, 0.08],
            [20, -109, 10, 7.0, 6.0, -0.14],
            [36, -104, 12, 9.4, 7.0, -0.20],
            [52, -98, 9, 6.5, 5.5, -0.26]
        ];
        for (const [bx, bz, bw, bh, bd, ry] of townBuildings) {
            addG(new THREE.BoxGeometry(bw, bh, bd), bx, bh * 0.5 - 2.0, bz, 0, ry, 0);
            // Pitched gable roofline silhouette
            addG(new THREE.ConeGeometry(bw * 0.56, bh * 0.34, 4), bx, bh + bh * 0.14 - 2.0, bz, 0, ry + Math.PI * 0.25, 0);
        }
        // Distant tilted utility poles dotting the horizon ridge
        for (const [px, pz, tilt] of [[-74, -92, 0.08], [-54, -98, -0.06], [14, -106, 0.09], [44, -96, -0.07]]) {
            addG(new THREE.BoxGeometry(0.32, 11.0, 0.32), px, 3.5, pz, 0, 0, tilt);
            addG(new THREE.BoxGeometry(2.6, 0.22, 0.22), px + tilt * 4.0, 8.2, pz, 0, 0, tilt);
        }

        const merged = mergeGeometries(geos, false);
        for (const g of geos) g.dispose();
        if (!merged) return;

        const mat = new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: true,
            vertexShader: /* glsl */ `
                varying vec3 vWorldPos;
                void main() {
                    vec4 wp = modelMatrix * vec4(position, 1.0);
                    vWorldPos = wp.xyz;
                    gl_Position = projectionMatrix * viewMatrix * wp;
                }
            `,
            fragmentShader: /* glsl */ `
                varying vec3 vWorldPos;
                void main() {
                    // Ghostly plum-crimson horizon silhouette dissolving gently into sunset glow
                    float hT = clamp((vWorldPos.y + 3.0) / 38.0, 0.0, 1.0);
                    vec3 baseSil = vec3(0.14, 0.055, 0.145);
                    vec3 mistSil = vec3(0.46, 0.16, 0.25);
                    vec3 col = mix(mistSil, baseSil, smoothstep(0.0, 0.65, hT));
                    float alpha = 0.84 * smoothstep(-4.0, 2.5, vWorldPos.y);
                    gl_FragColor = vec4(col, alpha);
                    #include <tonemapping_fragment>
                    #include <colorspace_fragment>
                }
            `
        });
        const horizon = new THREE.Mesh(merged, mat);
        horizon.name = 'EverAfterHorizonSilhouette';
        horizon.matrixAutoUpdate = false;
        horizon.updateMatrix();
        this.scene.add(horizon);
    }

    _buildStarlightMotes() {
        const count = 220;
        const positions = new Float32Array(count * 3);
        const colors = new Float32Array(count * 3);
        this._moteSeeds = new Float32Array(count);
        const palette = [
            new THREE.Color(0xffb584), // warm golden dusk ember
            new THREE.Color(0xff9eb8), // soft rose twilight spark
            new THREE.Color(0xffe2a2), // amber lantern ember
            new THREE.Color(0xe6c8ff)  // pale stardust mote
        ];
        let seed = 774219;
        const rand = () => {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            return seed / 4294967296;
        };
        for (let i = 0; i < count; i++) {
            const ang = rand() * Math.PI * 2;
            const rad = 2.5 + rand() * 58;
            positions[i * 3] = Math.cos(ang) * rad;
            positions[i * 3 + 1] = 0.4 + rand() * 14.5;
            positions[i * 3 + 2] = Math.sin(ang) * rad;
            this._moteSeeds[i] = rand() * Math.PI * 2;
            const col = palette[i % palette.length];
            col.toArray(colors, i * 3);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        // Circular soft radial embers via haloGlowTexture() — ZERO square quads!
        const mat = new THREE.PointsMaterial({
            size: 0.44,
            map: haloGlowTexture(),
            alphaTest: 0.004,
            vertexColors: true,
            transparent: true,
            opacity: 0.84,
            depthWrite: false,
            blending: THREE.AdditiveBlending
        });
        this.starMotes = new THREE.Points(geo, mat);
        this.starMotes.name = 'EverAfterStarMotes';
        this.starMotes.frustumCulled = false;
        this.scene.add(this.starMotes);
    }

    getWalkableHeight(x, z) {
        return everAfterHeight(x, z);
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
        return {
            x: clamp(x, this.bounds.minX + 2, this.bounds.maxX - 2),
            z: clamp(z, this.bounds.minZ + 2, this.bounds.maxZ - 2)
        };
    }

    cameraClearance(focus, direction, distance) {
        for (let t = 0.25; t < distance; t += 0.28) {
            const x = focus.x + direction.x * t;
            const z = focus.z + direction.z * t;
            if (focus.y + direction.y * t < this.getWalkableHeight(x, z) + 0.22) {
                return Math.max(0.2, t - 0.2);
            }
        }
        return distance;
    }

    syncShadow(game) {
        const moon = this.moonLight;
        if (!moon) return;
        const shadowsOn = !!(game?.renderer?.shadowMap?.enabled && game?.graphicsSettings?.shadowQuality !== 'off');
        moon.castShadow = shadowsOn;
        if (!shadowsOn) return;

        const p = game?.player?.position;
        if (p && moon.target) {
            const cam = moon.shadow.camera;
            const texelX = (cam.right - cam.left) / (moon.shadow.mapSize.width || 1024);
            const texelY = (cam.top - cam.bottom) / (moon.shadow.mapSize.height || 1024);
            const r = this._moonRight;
            const u = this._moonUp;
            const f = this._moonDir;
            const projR = p.x * r.x + p.y * r.y + p.z * r.z;
            const projU = p.x * u.x + p.y * u.y + p.z * u.z;
            const projF = p.x * f.x + p.y * f.y + p.z * f.z;
            const snappedR = texelX > 0 ? Math.round(projR / texelX) * texelX : projR;
            const snappedU = texelY > 0 ? Math.round(projU / texelY) * texelY : projU;
            moon.target.position
                .copy(r).multiplyScalar(snappedR)
                .addScaledVector(u, snappedU)
                .addScaledVector(f, projF);
            moon.position.copy(moon.target.position).addScaledVector(f, 32);
            moon.target.updateMatrixWorld();
            moon.updateMatrixWorld();
        }
    }

    update(delta, game) {
        const dt = Math.min(delta || 0, 0.1);
        this.time += dt;
        const t = this.time;

        this.skyUniforms.uTime.value = t;
        // Item 38: Smoothly calm crimson worm aurora during Tojimari sealing
        if (this.wormCalmRemaining > 0) {
            this.wormCalmRemaining = Math.max(0, this.wormCalmRemaining - dt);
        }
        const targetCalm = this.wormCalmRemaining > 0 ? Math.min(1, this.wormCalmRemaining / 3.0) : 0;
        this.wormCalmLevel += (targetCalm - this.wormCalmLevel) * Math.min(1, dt * 1.8);
        if (this.skyUniforms.uCalmWorm) {
            this.skyUniforms.uCalmWorm.value = this.wormCalmLevel;
        }
        if (this.keystoneMesh?.material) {
            this.keystoneMesh.material.emissiveIntensity = 0.15 + this.wormCalmLevel * 1.1 + 0.08 * Math.sin(t * 2.5);
        }
        if (this._tojimariRing && this._tojimariPulse < 3.2) {
            this._tojimariPulse += dt;
            const u = Math.min(1, this._tojimariPulse / 3.2);
            const eased = 1 - Math.pow(1 - u, 2.2);
            this._tojimariRing.scale.setScalar(1.0 + eased * 54.0);
            this._tojimariRing.material.opacity = (1 - u) * 0.9;
            if (u >= 1) this._tojimariRing.visible = false;
        }
        if (this._memoryWhisperPulse > 0) {
            this._memoryWhisperPulse = Math.max(0, this._memoryWhisperPulse - dt * 0.45);
        }
        if (this.starMotes?.material) {
            this.starMotes.material.opacity = Math.min(1, 0.85 + this.wormCalmLevel * 0.12 + this._memoryWhisperPulse * 0.15);
        }

        this.poolMat.uniforms.uTime.value = t;
        this.returnPortalMat.uniforms.uTime.value = t;
        if (this.grassUniforms) {
            this.grassUniforms.uTime.value = t;
        }

        if (game?.camera) {
            this.skyDome.position.copy(game.camera.position);
        }

        // Drift circular glowing twilight embers gently upward on the breeze
        const attr = this.starMotes.geometry.attributes.position;
        const arr = attr.array;
        const seeds = this._moteSeeds;
        for (let i = 0; i < seeds.length; i++) {
            const idx = i * 3;
            arr[idx] += Math.cos(t * 0.35 + seeds[i]) * dt * 0.18;
            arr[idx + 1] += dt * (0.26 + 0.14 * Math.sin(seeds[i]));
            arr[idx + 2] += Math.sin(t * 0.32 + seeds[i]) * dt * 0.18;
            if (arr[idx + 1] > 15.5) {
                arr[idx + 1] = 0.35;
            }
        }
        attr.needsUpdate = true;

        this.syncShadow(game);
    }
}
