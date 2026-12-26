import * as THREE from 'three';
import { createCraftBuilder, graniteMoss, agedCedar } from './kumorin-craft.js';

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
                // True 3D camera view direction for authentic doorway parallax
                vec3 ray = normalize(vWorldPos - cameraPosition);
                vec2 pUv = (vUv - 0.5) * vec2(1.0, 2.0) + ray.xy * 0.72;
                float horizon = clamp(pUv.y * 0.55 + ray.y * 0.62 + 0.34, 0.0, 1.0);

                vec3 col;
                if (uToValley > 0.5) {
                    // Warm sunlit Sakura Valley return portal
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
                    // Suzume Ever-After (Tokoyo): crimson-violet twilight horizon + swirling Milky Way
                    vec3 deepCosmos = vec3(0.05, 0.03, 0.14);
                    vec3 violetSky = vec3(0.26, 0.11, 0.38);
                    vec3 crimsonHorizon = vec3(0.95, 0.34, 0.42);
                    vec3 goldEdge = vec3(1.00, 0.72, 0.48);
                    vec3 darkMeadow = vec3(0.09, 0.05, 0.16);

                    col = mix(violetSky, deepCosmos, smoothstep(0.35, 0.92, horizon));
                    float glowBand = exp(-pow((horizon - 0.27) * 5.8, 2.0));
                    col += crimsonHorizon * glowBand * 0.95;
                    col += goldEdge * exp(-pow((horizon - 0.25) * 14.0, 2.0)) * 0.55;

                    // Swirling diagonal Milky Way & crimson-violet nebula
                    vec2 galUv = vec2(
                        pUv.x * 0.82 + pUv.y * 0.56,
                        -pUv.x * 0.56 + pUv.y * 0.82
                    );
                    float mwMask = exp(-pow(galUv.x * 2.5, 2.0)) * smoothstep(0.24, 0.62, horizon);
                    float neb1 = fbm(galUv * 3.6 + vec2(uTime * 0.055, -uTime * 0.035));
                    float neb2 = fbm(galUv * 7.2 - vec2(uTime * 0.04, uTime * 0.06));
                    vec3 nebColor = mix(vec3(0.68, 0.28, 0.86), vec3(1.0, 0.56, 0.66), neb2);
                    col += nebColor * mwMask * smoothstep(0.32, 0.80, neb1) * 0.95;

                    // Multi-depth parallax starfield (strictly ordered circular smoothstep falloff)
                    vec2 starGrid1 = floor((pUv * 26.0 + ray.xz * 8.0));
                    float s1 = hash21(starGrid1);
                    if (s1 > 0.968) {
                        vec2 cell = fract(pUv * 26.0 + ray.xz * 8.0) - 0.5;
                        float spark = 1.0 - smoothstep(0.02, 0.26, length(cell));
                        float tw = 0.65 + 0.35 * sin(uTime * 3.1 + s1 * 120.0);
                        col += vec3(1.0, 0.92, 0.98) * spark * tw * smoothstep(0.25, 0.45, horizon);
                    }
                    vec2 starGrid2 = floor((pUv * 54.0 + ray.xy * 14.0));
                    float s2 = hash21(starGrid2);
                    if (s2 > 0.976) {
                        vec2 cell2 = fract(pUv * 54.0 + ray.xy * 14.0) - 0.5;
                        float spark2 = 1.0 - smoothstep(0.04, 0.30, length(cell2));
                        float tw2 = 0.55 + 0.45 * sin(uTime * 4.7 + s2 * 240.0);
                        col += vec3(0.85, 0.78, 1.0) * spark2 * tw2 * 0.85 * smoothstep(0.26, 0.5, horizon);
                    }

                    // Twilight rolling meadow below horizon line
                    float hillWave = 0.22 + 0.03 * sin(pUv.x * 4.5 + ray.x * 3.0);
                    float groundMask = 1.0 - smoothstep(hillWave - 0.02, hillWave + 0.02, horizon);
                    vec3 groundCol = mix(darkMeadow, vec3(0.38, 0.14, 0.28), smoothstep(0.0, 0.22, horizon) * 0.75);
                    col = mix(col, groundCol, groundMask);
                }

                // Soft luminous doorframe inner rim glow
                vec2 edgeDist = min(vUv, 1.0 - vUv);
                float border = 1.0 - smoothstep(0.0, 0.075, min(edgeDist.x, edgeDist.y));
                vec3 rimTint = uToValley > 0.5 ? vec3(1.0, 0.94, 0.85) : vec3(1.0, 0.62, 0.78);
                col += rimTint * border * 0.32;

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
            uEverAfter: { value: everAfter ? 1.0 : 0.0 }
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

            void main() {
                vec3 V = normalize(cameraPosition - vWorldPos);
                float fresnel = pow(1.0 - max(V.y, 0.0), 3.0);
                float rDist = length(vUv - 0.5) * 2.0;
                float ripple = sin(rDist * 24.0 - uTime * 1.45) * 0.5 + 0.5;
                float micro = noise(vWorldPos.xz * 2.4 + vec2(uTime * 0.25, -uTime * 0.18));

                vec3 col;
                float alpha;
                if (uEverAfter > 0.5) {
                    vec3 deep = vec3(0.09, 0.05, 0.18);
                    vec3 refl = mix(vec3(0.56, 0.22, 0.48), vec3(0.95, 0.52, 0.62), fresnel);
                    float starSpark = smoothstep(0.84, 0.98, noise(vWorldPos.xz * 5.2 + uTime * 0.12));
                    col = mix(deep, refl, 0.35 + fresnel * 0.55) + vec3(1.0, 0.85, 0.95) * starSpark * 0.28;
                    alpha = 0.82 * (1.0 - smoothstep(0.86, 1.0, rDist));
                } else {
                    vec3 shallow = vec3(0.16, 0.25, 0.31);
                    vec3 skyMirror = mix(vec3(0.52, 0.64, 0.78), vec3(0.88, 0.58, 0.72), 0.38 * (1.0 - rDist));
                    col = mix(shallow, skyMirror, 0.32 + fresnel * 0.58);
                    col += vec3(0.24, 0.20, 0.28) * ripple * (1.0 - rDist) * 0.22 + (micro - 0.5) * 0.05;
                    alpha = (0.72 + fresnel * 0.2) * (1.0 - smoothstep(0.90, 1.0, rDist));
                }

                gl_FragColor = vec4(col, alpha);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
            }
        `
    });
}

let cachedPaintedWhiteTimber = null;

/**
 * Clean painted-white weathered timber texture (#f4f2ec, subtle woodgrain, ZERO green moss blotches)
 * dedicated to the standalone Suzume White Lattice Door so it gleams unmistakably white.
 */
function paintedWhiteTimber() {
    if (cachedPaintedWhiteTimber) return cachedPaintedWhiteTimber;
    const size = 128;
    const pixels = new Uint8Array(size * size * 4);
    let seed = 918273;
    const nextRand = () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
    };
    for (let y = 0; y < size; y++) {
        for (let x = 0; x < size; x++) {
            const idx = (y * size + x) * 4;
            const grain = Math.sin((x / size) * Math.PI * 22 + Math.sin(y * 0.08) * 1.4) * 3.5;
            const brush = (nextRand() - 0.5) * 4.0;
            const lum = clamp(246 + grain + brush, 232, 255);
            pixels[idx] = lum;
            pixels[idx + 1] = clamp(lum * 0.992, 228, 255);
            pixels[idx + 2] = clamp(lum * 0.972, 222, 252);
            pixels[idx + 3] = 255;
        }
    }
    const tex = new THREE.DataTexture(pixels, size, size);
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    cachedPaintedWhiteTimber = tex;
    return tex;
}

/**
 * Helper to append a standalone weathered white Japanese lattice doorframe (1.45m x 2.65m)
 * with hinged ajar lattice door leaf (NO attached walls) into a CraftBuilder.
 */
function addStandaloneWhiteDoor(builder, cx, cy, cz, yaw = 0) {
    const white = 0xf4f2ec;
    const warmWhite = 0xebe8df;
    const trim = 0xdedad0;
    const brass = 0xc99c4a;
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
    place(new THREE.BoxGeometry(doorW + 0.14, 0.05, frameD + 0.08), trim, 0, doorH + 0.03, 0);
    place(new THREE.BoxGeometry(doorW + 0.12, 0.08, frameD + 0.10), warmWhite, 0, 0.04, 0);

    // Subtle inner door stop strips
    place(new THREE.BoxGeometry(0.035, doorH - 0.14, 0.035), trim, -(doorW * 0.5 - jambW - 0.01), doorH * 0.5, -0.04);
    place(new THREE.BoxGeometry(0.035, doorH - 0.14, 0.035), trim, (doorW * 0.5 - jambW - 0.01), doorH * 0.5, -0.04);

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
        // ux is distance from left hinge edge (0..leafW)
        const lx = hingeX + ux * cS + uz * sS;
        const lz = hingeZ - ux * sS + uz * cS;
        place(geo, col, lx, 0.08 + uy, lz, 0, swing, 0);
    };

    // Stile & rails of door leaf
    placeLeaf(new THREE.BoxGeometry(0.085, leafH, leafD), white, 0.042, leafH * 0.5, 0);
    placeLeaf(new THREE.BoxGeometry(0.085, leafH, leafD), white, leafW - 0.042, leafH * 0.5, 0);
    placeLeaf(new THREE.BoxGeometry(leafW, 0.09, leafD), white, leafW * 0.5, leafH - 0.045, 0);
    // Solid lower wood kick-panel (bottom 0.72m)
    placeLeaf(new THREE.BoxGeometry(leafW - 0.12, 0.72, leafD * 0.76), warmWhite, leafW * 0.5, 0.36, 0);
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

    // Aged brass doorknob on both sides of leaf
    placeLeaf(new THREE.SphereGeometry(0.036, 8, 8), brass, leafW - 0.11, 1.02, 0.055);
    placeLeaf(new THREE.SphereGeometry(0.036, 8, 8), brass, leafW - 0.11, 1.02, -0.055);
}

/**
 * Valley Gate: Suzume Flooded Mossy Bathhouse Ruin Courtyard + Standalone White Lattice Door
 * at (84.0, 13.80, -76.0). Exactly 3 draw calls!
 */
export function buildSuzumeValleyGate(scene, collisionSystem) {
    const { x: gx, y: gy, z: gz } = SUZUME_GATE_POS;
    const group = new THREE.Group();
    group.name = 'SuzumeValleyGate';

    const builder = createCraftBuilder(group, graniteMoss(), {
        roughness: 0.78,
        metalness: 0.05,
        uvScale: 2.3,
        name: 'SuzumeGateRuins',
        cameraSolid: true
    });

    const stoneDark = 0x5c635c;
    const stoneMoss = 0x6f7a68;
    const brickOld = 0x7c5548;
    const plaster = 0x9b978d;

    // 1. Flooded stone courtyard basin floor + submerged skirt rooting into hillside
    builder.column(stoneDark, 6.55, 6.95, 0.95, gx, gy - 0.48, gz, 24);
    // Mossy perimeter stone curb segments (leaving south entrance + walkaround openings clear)
    const curbAngles = [
        -2.75, -2.35, -1.95, -1.55, -1.15, -0.75, -0.35,
        0.18, 0.62, 2.52, 2.94
    ];
    for (const a of curbAngles) {
        const cx = gx + Math.cos(a) * 6.32;
        const cz = gz + Math.sin(a) * 6.32;
        builder.box(stoneMoss, 2.1, 0.34, 0.52, cx, gy + 0.14, cz, 0, -a + Math.PI * 0.5, 0);
    }

    // 2. Grounded broken ancient bathhouse brick/stone columns framing the outer ruin perimeter
    const archSpecs = [
        { ang: -Math.PI * 0.76, h: 3.3 },
        { ang: -Math.PI * 0.50, h: 3.7 },
        { ang: -Math.PI * 0.24, h: 3.1 },
        { ang: Math.PI * 0.06, h: 2.4 },
        { ang: Math.PI * 0.94, h: 2.5 }
    ];
    for (let i = 0; i < archSpecs.length; i++) {
        const { ang, h } = archSpecs[i];
        const r = 5.85;
        const px = gx + Math.cos(ang) * r;
        const pz = gz + Math.sin(ang) * r;
        const yaw = -ang + Math.PI * 0.5;
        // Column shaft rooted solidly into the basin floor
        builder.box(brickOld, 0.72, h + 0.16, 0.66, px, gy + h * 0.5 - 0.08, pz, 0, yaw, 0);
        builder.box(stoneMoss, 0.88, 0.28, 0.82, px, gy + 0.10, pz, 0, yaw, 0);
        builder.box(plaster, 0.78, 0.18, 0.74, px, gy + h + 0.08, pz, 0, yaw, 0);

        if (collisionSystem?.obstacles) {
            collisionSystem.obstacles.push({
                minX: px - 0.42, maxX: px + 0.42,
                minZ: pz - 0.42, maxZ: pz + 0.42
            });
        }
    }

    // Grounded fallen mossy stone lintel, broken bathhouse tiled eaves & hanging emerald ivy curtains
    builder.box(stoneMoss, 2.15, 0.36, 0.54, gx - 2.35, gy + 0.12, gz - 4.75, 0.04, 0.42, 0.03);
    builder.box(brickOld, 0.82, 0.26, 0.58, gx - 3.65, gy + 0.08, gz - 4.15, 0, -0.35, 0);
    builder.box(stoneMoss, 1.35, 0.30, 0.48, gx + 2.45, gy + 0.10, gz - 4.65, -0.03, -0.52, 0.02);
    builder.box(plaster, 0.68, 0.22, 0.52, gx + 3.45, gy + 0.07, gz - 3.95, 0, 0.28, 0);

    // Overhead ruined connecting beams & tilted mossy kawara tiled eave fragments framing backdrop columns
    builder.box(stoneDark, 4.6, 0.36, 0.52, gx - 2.2, gy + 3.45, gz - 5.15, 0, 0.42, -0.06);
    builder.box(0x36443d, 4.8, 0.18, 1.85, gx - 2.3, gy + 3.68, gz - 5.35, 0.28, 0.42, -0.08);
    builder.box(stoneDark, 4.2, 0.34, 0.50, gx + 2.3, gy + 3.25, gz - 5.10, 0, -0.44, 0.05);
    builder.box(0x324038, 4.4, 0.18, 1.72, gx + 2.4, gy + 3.48, gz - 5.25, 0.26, -0.44, 0.07);
    // Draped mossy vines/ivy curtains hanging from broken eaves toward mirror pool
    const vineGreen = 0x3b5c3b;
    for (let v = 0; v < 12; v++) {
        const ang = -Math.PI * 0.80 + (v / 11) * Math.PI * 0.60;
        const vx = gx + Math.cos(ang) * 5.45;
        const vz = gz + Math.sin(ang) * 5.45;
        const vLen = 1.15 + (v % 4) * 0.45;
        builder.box(v % 2 ? vineGreen : 0x2d4b31, 0.14, vLen, 0.10, vx, gy + 3.15 - vLen * 0.5, vz, 0, -ang, 0.06);
    }

    // Scattered mossy stone stepping slabs leading from +Z approach toward the door
    for (let s = 0; s < 4; s++) {
        const sz = gz + 5.6 - s * 1.12;
        const sx = gx + (s % 2 ? 0.18 : -0.18);
        builder.box(stoneMoss, 0.95, 0.12, 0.62, sx, gy + 0.01, sz, 0, s * 0.14, 0);
    }

    builder.finish(); // Ruin stone & brick batch

    // 3. Standalone White Japanese Lattice Doorframe (1.45m x 2.65m) with its OWN clean painted-white timber material
    const doorBuilder = createCraftBuilder(group, paintedWhiteTimber(), {
        roughness: 0.58,
        metalness: 0.04,
        uvScale: 1.9,
        name: 'SuzumeWhiteDoor',
        cameraSolid: true
    });
    addStandaloneWhiteDoor(doorBuilder, gx, gy + 0.04, gz, 0);

    // Narrow door jamb colliders (keeping doorway & rear walkaround open)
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

    // 4. Reflective shallow mirror water disc at y = 13.84m (Draw call 2)
    const waterMat = createMirrorWaterMaterial({ everAfter: false });
    const waterGeo = new THREE.CircleGeometry(6.35, 48);
    waterGeo.rotateX(-Math.PI / 2);
    const waterMesh = new THREE.Mesh(waterGeo, waterMat);
    waterMesh.name = 'SuzumeGateWater';
    waterMesh.position.set(gx, gy + 0.04, gz);
    waterMesh.matrixAutoUpdate = false;
    waterMesh.updateMatrix();
    group.add(waterMesh);

    // 5. View-Ray Parallax Portal Shader (THREE.FrontSide ONLY!) inside the opened doorway (Draw call 3)
    const portalMat = createParallaxPortalMaterial({ toValley: false });
    const portalMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.22, 2.46), portalMat);
    portalMesh.name = 'SuzumeGatePortal';
    portalMesh.position.set(gx, gy + 0.04 + 1.31, gz + 0.01);
    portalMesh.matrixAutoUpdate = false;
    portalMesh.updateMatrix();
    group.add(portalMesh);

    // 5b. 3 Delicate Angled Volumetric Sunbeam God-Ray Shafts piercing onto the White Door!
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
 * Isolated Realm: Suzume Ever-After (Tokoyo).
 * Lazy-instantiated on first entry (~11 draw calls).
 * Implements CollisionSystem contract: bounds, getWalkableHeight, getTerrainHeight, resolveCollision, cameraClearance.
 */
export class SuzumeRealm {
    constructor(scene = new THREE.Scene()) {
        this.scene = scene;
        this.worldId = 'ever_after';
        this.isIsolatedRealm = true;
        this.bounds = { ...SUZUME_REALM_BOUNDS };
        this.solids = [];
        this.time = 0;

        this._buildAtmosphere();
        this._buildSkyDome();
        this._buildMeadow();
        this._buildMirrorPools();
        this._buildSanctuary();
        this._buildFloatingRuins();
        this._buildStarlightMotes();
    }

    _buildAtmosphere() {
        this.scene.background = new THREE.Color(0x180c24);
        this.scene.fog = new THREE.FogExp2(0x281335, 0.0082);

        this.hemiLight = new THREE.HemisphereLight(0xdc9ceb, 0x261838, 1.08);
        this.rimLight = new THREE.DirectionalLight(0xc27dff, 0.36);
        this.rimLight.position.set(28, 18, -32);

        const moon = new THREE.DirectionalLight(0xffcfb3, 0.88);
        moon.position.set(-18, 26, 16);
        moon.castShadow = true;
        moon.shadow.mapSize.width = 1024;
        moon.shadow.mapSize.height = 1024;
        moon.shadow.camera.near = 1;
        moon.shadow.camera.far = 72;
        const d = 22;
        moon.shadow.camera.left = -d;
        moon.shadow.camera.right = d;
        moon.shadow.camera.top = d;
        moon.shadow.camera.bottom = -d;
        moon.shadow.bias = -0.00018;
        moon.shadow.normalBias = 0.032;
        moon.shadow.radius = 3.2;
        moon.shadow.intensity = 0.46;
        moon.shadow.camera.updateProjectionMatrix();
        moon.target.userData.isDynamic = true;

        this.moonLight = moon;
        this._moonDir = new THREE.Vector3(-18, 26, 16).normalize();
        this._moonRight = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), this._moonDir).normalize();
        this._moonUp = new THREE.Vector3().crossVectors(this._moonDir, this._moonRight);

        this.scene.add(this.hemiLight, this.rimLight, moon, moon.target);
    }

    _buildSkyDome() {
        this.skyUniforms = { uTime: { value: 0 } };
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
                    for (int i = 0; i < 4; i++) {
                        v += a * noise(p);
                        p = p * 2.04 + vec2(9.2, 5.7);
                        a *= 0.5;
                    }
                    return v;
                }

                void main() {
                    vec3 d = normalize(vDir);
                    float ang = uTime * 0.018;
                    float ca = cos(ang);
                    float sa = sin(ang);
                    vec3 rd = vec3(d.x * ca - d.z * sa, d.y, d.x * sa + d.z * ca);

                    float elev = clamp(d.y, -0.1, 1.0);
                    vec3 zenith = vec3(0.045, 0.028, 0.135);
                    vec3 midViolet = vec3(0.24, 0.10, 0.36);
                    vec3 crimsonGlow = vec3(0.86, 0.30, 0.42);
                    vec3 coralEdge = vec3(1.00, 0.66, 0.46);

                    vec3 col = mix(midViolet, zenith, smoothstep(0.05, 0.72, elev));
                    col += crimsonGlow * exp(-pow(max(elev, 0.0) * 5.2, 1.6)) * 0.92;
                    col += coralEdge * exp(-pow((elev - 0.02) * 14.0, 2.0)) * 0.55;

                    // Sweeping Milky Way ribbon across the rotating sky (seamless hemispherical UV — ZERO -PI/+PI seam!)
                    vec2 hemiUv = rd.xz / (1.0 + max(rd.y, 0.0));
                    float bandDist = abs(rd.y * 0.72 - rd.x * 0.52 + 0.18 * sin(rd.z * 2.5));
                    float mwCore = exp(-pow(bandDist * 3.6, 2.0)) * smoothstep(-0.02, 0.28, elev);
                    float n1 = fbm(hemiUv * 4.8 + vec2(uTime * 0.008, 0.0) + vec2(11.3, 7.1));
                    float n2 = fbm(hemiUv * 9.6 - vec2(0.0, uTime * 0.01) + vec2(3.7, 19.4));
                    vec3 mwTint = mix(vec3(0.62, 0.28, 0.88), vec3(1.00, 0.58, 0.68), n2);
                    col += mwTint * mwCore * smoothstep(0.28, 0.82, n1) * 0.92;

                    // Sweeping crimson-violet starlight aurora curtains
                    float aurWave = sin(rd.x * 5.2 + uTime * 0.18 + n1 * 2.4) * 0.08;
                    float aurBand = exp(-pow((elev - 0.34 + aurWave) * 10.0, 2.0));
                    vec3 aurCol = mix(vec3(0.92, 0.36, 0.68), vec3(0.46, 0.78, 1.0), smoothstep(0.25, 0.75, n2));
                    col += aurCol * aurBand * smoothstep(0.30, 0.85, n1) * 0.28;

                    // Dense twinkling starfield on seamless hemispherical UV with circular radial falloff on BOTH layers
                    vec2 g1Coord = hemiUv * 76.0 + vec2(13.7, 29.3);
                    vec2 sGrid1 = floor(g1Coord);
                    float st1 = hash(sGrid1);
                    if (st1 > 0.968 && elev > 0.02) {
                        vec2 jitter1 = vec2(hash(sGrid1 + 19.1), hash(sGrid1 + 43.7)) - 0.5;
                        vec2 cell1 = fract(g1Coord) - (0.5 + jitter1 * 0.34);
                        float dotS = 1.0 - smoothstep(0.02, 0.30, length(cell1));
                        float tw = 0.6 + 0.4 * sin(uTime * 2.6 + st1 * 210.0);
                        vec3 starCol = mix(vec3(0.84, 0.88, 1.0), vec3(1.0, 0.86, 0.78), fract(st1 * 37.0));
                        col += starCol * dotS * tw * smoothstep(0.02, 0.22, elev) * 1.15;
                    }
                    vec2 g2Coord = hemiUv * 156.0 + vec2(41.9, 17.3);
                    vec2 sGrid2 = floor(g2Coord);
                    float st2 = hash(sGrid2);
                    if (st2 > 0.984 && elev > 0.04) {
                        vec2 jitter2 = vec2(hash(sGrid2 + 23.3), hash(sGrid2 + 61.9)) - 0.5;
                        vec2 cell2 = fract(g2Coord) - (0.5 + jitter2 * 0.32);
                        float dotS2 = 1.0 - smoothstep(0.04, 0.32, length(cell2));
                        float tw2 = 0.5 + 0.5 * sin(uTime * 3.9 + st2 * 310.0);
                        col += vec3(0.95, 0.88, 1.0) * dotS2 * tw2 * 0.78 * smoothstep(0.04, 0.25, elev);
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
        this.scene.add(this.skyDome); // Draw call 1
    }

    _buildMeadow() {
        const geo = new THREE.PlaneGeometry(240, 240, 96, 96);
        geo.rotateX(-Math.PI / 2);
        const pos = geo.attributes.position;
        const colors = new Float32Array(pos.count * 3);
        const cLow = new THREE.Color(0x1f1430);
        const cGrass = new THREE.Color(0x36204b);
        const cHighlight = new THREE.Color(0x5d2e5c);
        const cPath = new THREE.Color(0x4f3d59);
        const tmp = new THREE.Color();

        for (let i = 0; i < pos.count; i++) {
            const x = pos.getX(i);
            const z = pos.getZ(i);
            const y = everAfterHeight(x, z);
            pos.setY(i, y);

            const n = 0.5 + 0.25 * Math.sin(x * 0.16 + Math.cos(z * 0.14)) + 0.25 * Math.cos(z * 0.19 - x * 0.11);
            tmp.copy(cLow).lerp(cGrass, clamp(n, 0, 1));
            tmp.lerp(cHighlight, smoothstep(0.6, 3.2, y) * 0.55);
            // Subtle pale twilight meadow path from return door to meditate stone
            const pathMask = (1 - smoothstep(1.6, 4.2, Math.abs(x))) *
                smoothstep(-22, -16, z) * (1 - smoothstep(24, 29, z));
            tmp.lerp(cPath, pathMask * 0.42);
            tmp.toArray(colors, i * 3);
        }
        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        geo.computeVertexNormals();

        const mat = new THREE.MeshStandardMaterial({
            vertexColors: true,
            roughness: 0.92,
            metalness: 0.02
        });
        this.meadowMesh = new THREE.Mesh(geo, mat);
        this.meadowMesh.name = 'EverAfterMeadow';
        this.meadowMesh.receiveShadow = true;
        this.meadowMesh.matrixAutoUpdate = false;
        this.meadowMesh.updateMatrix();
        this.scene.add(this.meadowMesh); // Draw call 2
    }

    _buildMirrorPools() {
        this.poolMat = createMirrorWaterMaterial({ everAfter: true });
        const geo = new THREE.CircleGeometry(92, 48);
        geo.rotateX(-Math.PI / 2);
        this.poolMesh = new THREE.Mesh(geo, this.poolMat);
        this.poolMesh.name = 'EverAfterMirrorPools';
        this.poolMesh.position.set(0, -0.14, 0);
        this.poolMesh.matrixAutoUpdate = false;
        this.poolMesh.updateMatrix();
        this.scene.add(this.poolMesh); // Draw call 3
    }

    _buildSanctuary() {
        const builder = createCraftBuilder(this.scene, graniteMoss(), {
            roughness: 0.76,
            metalness: 0.05,
            uvScale: 2.3,
            name: 'EverAfterSanctuary',
            cameraSolid: true,
            haloColor: 0xffb878,
            haloSize: 2.4,
            haloOpacity: 0.42
        });

        // 1. Return White Door at (0, 0, 26) facing -Z (inward) with clean painted-white timber material + flanking warm lanterns
        const returnDoorBuilder = createCraftBuilder(this.scene, paintedWhiteTimber(), {
            roughness: 0.58,
            metalness: 0.04,
            uvScale: 1.9,
            name: 'EverAfterReturnDoor',
            cameraSolid: true
        });
        addStandaloneWhiteDoor(returnDoorBuilder, 0, 0, 26.0, Math.PI);
        returnDoorBuilder.finish();
        builder.lantern(-2.15, 0, 26.0, { style: 'stone', scale: 0.95, glowColor: 0xffc672, addHalo: true });
        builder.lantern(2.15, 0, 26.0, { style: 'stone', scale: 0.95, glowColor: 0xffc672, addHalo: true });

        this.solids.push(
            { x: -0.68, z: 26.0, halfX: 0.14, halfZ: 0.14 },
            { x: 0.68, z: 26.0, halfX: 0.14, halfZ: 0.14 },
            { x: -2.15, z: 26.0, halfX: 0.45, halfZ: 0.45 },
            { x: 2.15, z: 26.0, halfX: 0.45, halfZ: 0.45 }
        );

        // 2. Starlight Meditate Stone Dais at (0, 1.2, -18)
        const mx = 0, my = 1.2, mz = -18.0;
        const daisStone = 0x6f687a;
        const daisTrim = 0x9b8db0;
        const starGold = 0xffcf88;
        builder.column(daisStone, 2.75, 3.15, 0.30, mx, my - 0.10, mz, 24);
        builder.column(daisTrim, 2.10, 2.35, 0.16, mx, my + 0.08, mz, 24);
        // Subtle luminous starlight compass inlay
        builder.box(starGold, 2.6, 0.025, 0.06, mx, my + 0.165, mz, 0, 0, 0, true);
        builder.box(starGold, 0.06, 0.025, 2.6, mx, my + 0.165, mz, 0, 0, 0, true);
        builder.box(starGold, 1.9, 0.025, 0.045, mx, my + 0.165, mz, 0, Math.PI * 0.25, 0, true);
        builder.box(starGold, 1.9, 0.025, 0.045, mx, my + 0.165, mz, 0, -Math.PI * 0.25, 0, true);

        // 4 guardian lanterns around the Starlight Meditate Stone
        for (let k = 0; k < 4; k++) {
            const a = (k * Math.PI) * 0.5 + Math.PI * 0.25;
            const lx = mx + Math.cos(a) * 3.85;
            const lz = mz + Math.sin(a) * 3.85;
            const ly = everAfterHeight(lx, lz);
            builder.lantern(lx, ly, lz, { style: 'stone', scale: 0.78, glowColor: 0xffbf70, addHalo: true });
            this.solids.push({ x: lx, z: lz, halfX: 0.36, halfZ: 0.36 });
        }

        // 3. Stepping stone causeway linking arrival (0, 23) -> Meditate Stone (0, -14)
        for (let i = 0; i < 19; i++) {
            const t = i / 18;
            const sz = 23.2 - t * 36.8;
            const sx = Math.sin(t * Math.PI * 2.5) * 0.85;
            const sy = everAfterHeight(sx, sz);
            builder.box(0x7c7388, 1.15, 0.10, 0.68, sx, sy + 0.02, sz, 0, Math.sin(i * 1.3) * 0.2, 0);
        }

        builder.finish(); // Draw calls 4, 5, 6 (solid, light, halos)

        // Return door view-ray portal showing warm sunlit Valley (FrontSide facing -Z) (Draw call 7)
        this.returnPortalMat = createParallaxPortalMaterial({ toValley: true });
        const retMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.22, 2.46), this.returnPortalMat);
        retMesh.name = 'EverAfterReturnPortal';
        retMesh.position.set(0, 1.31, 25.99);
        retMesh.rotation.y = Math.PI;
        retMesh.matrixAutoUpdate = false;
        retMesh.updateMatrix();
        this.scene.add(retMesh);
    }

    _buildFloatingRuins() {
        // Group 1: Floating weathered white window frames (Draw call 8)
        const winGroup = new THREE.Group();
        const winBuilder = createCraftBuilder(winGroup, agedCedar(), {
            roughness: 0.74,
            uvScale: 1.8,
            name: 'EverAfterFloatingWindows'
        });
        const winSpecs = [
            [-14, 5.2, 8, 0.4, 0.14],
            [16, 6.8, 11, -0.5, -0.12],
            [-21, 7.6, -9, 1.1, 0.18],
            [22, 5.8, -14, -1.2, -0.15],
            [-11, 9.2, -30, 0.3, 0.10],
            [13, 8.4, -34, -0.4, -0.11],
            [-32, 10.5, 4, 0.8, 0.14],
            [30, 9.8, 2, -0.9, -0.16]
        ];
        const wCol = 0xeee9e2;
        for (const [x, y, z, ry, tilt] of winSpecs) {
            // Outer white window sash + delicate inner mullions
            winBuilder.box(wCol, 1.45, 0.08, 0.10, x, y + 0.82, z, tilt, ry, 0);
            winBuilder.box(wCol, 1.45, 0.08, 0.10, x, y - 0.82, z, tilt, ry, 0);
            winBuilder.box(wCol, 0.08, 1.72, 0.10, x - 0.68 * Math.cos(ry), y, z + 0.68 * Math.sin(ry), tilt, ry, 0);
            winBuilder.box(wCol, 0.08, 1.72, 0.10, x + 0.68 * Math.cos(ry), y, z - 0.68 * Math.sin(ry), tilt, ry, 0);
            winBuilder.box(wCol, 1.32, 0.035, 0.05, x, y, z, tilt, ry, 0);
            winBuilder.box(wCol, 0.035, 1.56, 0.05, x, y, z, tilt, ry, 0);
        }
        winBuilder.finish();
        this.floatingWindows = winGroup;
        this.scene.add(winGroup);

        // Group 2: Floating broken stone columns & bathhouse arches (Draw call 9)
        const ruinGroup = new THREE.Group();
        const ruinBuilder = createCraftBuilder(ruinGroup, graniteMoss(), {
            roughness: 0.82,
            uvScale: 2.3,
            name: 'EverAfterFloatingColumns'
        });
        const colSpecs = [
            [-24, 4.4, 18, 3.2, 0.12, 0.08],
            [26, 5.1, 14, 3.6, -0.10, 0.14],
            [-30, 6.5, -18, 4.1, 0.16, -0.12],
            [28, 5.9, -24, 3.8, -0.14, 0.10],
            [-16, 8.2, -40, 3.4, 0.18, 0.12],
            [19, 7.8, -42, 3.9, -0.15, -0.10]
        ];
        for (const [x, y, z, h, rx, rz] of colSpecs) {
            ruinBuilder.column(0x7c7484, 0.42, 0.48, h, x, y, z, 10, rx, 0, rz);
            ruinBuilder.box(0x8e8696, 1.12, 0.24, 1.12, x, y + h * 0.48, z, rx, 0, rz);
            ruinBuilder.box(0x645c6e, 0.95, 0.22, 0.95, x, y - h * 0.48, z, rx, 0, rz);
        }
        ruinBuilder.finish();
        this.floatingRuins = ruinGroup;
        this.scene.add(ruinGroup);

        // Group 3: Floating moored wooden rowboats hovering above the twilight grass (Draw call 10)
        const boatGroup = new THREE.Group();
        const boatBuilder = createCraftBuilder(boatGroup, agedCedar(), {
            roughness: 0.78,
            uvScale: 1.8,
            name: 'EverAfterFloatingBoats'
        });
        const boatSpecs = [
            [-12, 3.4, -4, 0.65, 0.08],
            [15, 4.2, -10, -0.82, -0.09],
            [-20, 5.4, 15, 1.24, 0.11],
            [21, 4.8, 17, -1.15, -0.07],
            [4, 6.2, -32, 0.25, 0.06]
        ];
        const hullDark = 0x6b5346;
        const hullTrim = 0x8f735e;
        const seatWood = 0xa98d73;
        for (const [x, y, z, ry, roll] of boatSpecs) {
            const c = Math.cos(ry), s = Math.sin(ry);
            const putBoat = (w, h, d, col, lx, ly, lz, lrx = 0, lrz = 0) => {
                boatBuilder.box(
                    col, w, h, d,
                    x + lx * c + lz * s,
                    y + ly,
                    z - lx * s + lz * c,
                    lrx, ry, roll + lrz
                );
            };
            // Hull keel + flared gunwales + 2 thwarts + resting oar
            putBoat(1.05, 0.14, 3.15, hullDark, 0, 0, 0);
            putBoat(0.10, 0.44, 3.25, hullTrim, -0.56, 0.22, 0, 0, -0.22);
            putBoat(0.10, 0.44, 3.25, hullTrim, 0.56, 0.22, 0, 0, 0.22);
            putBoat(0.95, 0.36, 0.12, hullDark, 0, 0.22, -1.58, -0.25, 0);
            putBoat(0.95, 0.36, 0.12, hullDark, 0, 0.22, 1.58, 0.25, 0);
            putBoat(1.12, 0.07, 0.34, seatWood, 0, 0.30, -0.45);
            putBoat(1.12, 0.07, 0.34, seatWood, 0, 0.30, 0.55);
            putBoat(0.06, 0.06, 2.35, seatWood, 0.26, 0.37, 0.15, 0, 0.08);
        }
        boatBuilder.finish();
        this.floatingBoats = boatGroup;
        this.scene.add(boatGroup);
    }

    _buildStarlightMotes() {
        const count = 220;
        const positions = new Float32Array(count * 3);
        const colors = new Float32Array(count * 3);
        this._moteSeeds = new Float32Array(count);
        const palette = [
            new THREE.Color(0xffb5c8),
            new THREE.Color(0xdcb0ff),
            new THREE.Color(0xffe1a8),
            new THREE.Color(0xf6f0ff)
        ];
        let seed = 774219;
        const rand = () => {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            return seed / 4294967296;
        };
        for (let i = 0; i < count; i++) {
            const ang = rand() * Math.PI * 2;
            const rad = 3 + rand() * 58;
            positions[i * 3] = Math.cos(ang) * rad;
            positions[i * 3 + 1] = 0.4 + rand() * 16.0;
            positions[i * 3 + 2] = Math.sin(ang) * rad;
            this._moteSeeds[i] = rand() * Math.PI * 2;
            const col = palette[i % palette.length];
            col.toArray(colors, i * 3);
        }
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        const mat = new THREE.PointsMaterial({
            size: 0.42,
            vertexColors: true,
            transparent: true,
            opacity: 0.78,
            depthWrite: false,
            blending: THREE.AdditiveBlending
        });
        mat.onBeforeCompile = (shader) => {
            shader.fragmentShader = shader.fragmentShader.replace(
                '#include <map_particle_fragment>',
                'diffuseColor.a *= pow(max(0.0, 1.0 - 2.0 * length(gl_PointCoord - 0.5)), 2.5);'
            );
        };
        this.starMotes = new THREE.Points(geo, mat);
        this.starMotes.name = 'EverAfterStarMotes';
        this.starMotes.frustumCulled = false;
        this.scene.add(this.starMotes); // Draw call 11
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
        this.poolMat.uniforms.uTime.value = t;
        this.returnPortalMat.uniforms.uTime.value = t;

        if (game?.camera) {
            this.skyDome.position.copy(game.camera.position);
        }

        // Gently bob floating nostalgic ruins, window frames, and moored wooden rowboats
        this.floatingWindows.position.y = Math.sin(t * 0.55) * 0.42;
        this.floatingRuins.position.y = Math.sin(t * 0.42 + 1.4) * 0.34;
        this.floatingBoats.position.y = Math.sin(t * 0.65 + 2.6) * 0.30;
        this.floatingBoats.rotation.z = Math.sin(t * 0.48) * 0.015;

        // Drift cosmic starlight motes gently upward
        const attr = this.starMotes.geometry.attributes.position;
        const arr = attr.array;
        const seeds = this._moteSeeds;
        for (let i = 0; i < seeds.length; i++) {
            const idx = i * 3;
            arr[idx] += Math.cos(t * 0.35 + seeds[i]) * dt * 0.16;
            arr[idx + 1] += dt * (0.28 + 0.14 * Math.sin(seeds[i]));
            arr[idx + 2] += Math.sin(t * 0.32 + seeds[i]) * dt * 0.16;
            if (arr[idx + 1] > 17.0) {
                arr[idx + 1] = 0.35;
            }
        }
        attr.needsUpdate = true;

        this.syncShadow(game);
    }
}
