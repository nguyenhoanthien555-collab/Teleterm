import * as THREE from 'three';
import { createCraftBuilder, weatheredConcrete, graniteMoss } from './kumorin-craft.js';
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

// Yoyogi Kaikan rooftop height: flat cracked concrete deck at y = 0,
// rising smoothly into a mossy grassy shrine mound (h = 0.48m) around the Vermilion Torii at (0, -10.5).
export function rooftopHeight(x, z) {
    const dMound = Math.hypot(x, z + 10.5);
    return 0.48 * (1 - smoothstep(2.6, 6.4, dMound));
}

function addMiniTorii(builder, cx, cy, cz, scale = 1.0, yaw = 0, includeRope = true) {
    const vermilion = 0xc93528;
    const vermilionDark = 0x9c241b;
    const capBlack = 0x262a2e;
    const plinth = 0x45494d;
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
    const h = 4.1 * s;
    // Twin slightly inward-canted vermilion pillars + stone base plinths
    for (const side of [-1, 1]) {
        place(new THREE.CylinderGeometry(0.24 * s, 0.30 * s, 0.46 * s, 10), plinth, side * span, 0.23 * s, 0);
        place(new THREE.CylinderGeometry(0.16 * s, 0.21 * s, h, 12), vermilion, side * (span - 0.08 * s), h * 0.5 + 0.16 * s, 0, 0, 0, side * 0.032);
    }
    // Lower nuki tie-beam + wedges
    const nukiY = h * 0.80;
    place(new THREE.BoxGeometry(span * 2.55, 0.22 * s, 0.18 * s), vermilion, 0, nukiY, 0);
    place(new THREE.BoxGeometry(0.32 * s, 0.62 * s, 0.24 * s), vermilionDark, 0, nukiY + 0.38 * s, 0);
    // Upper shimaki + upturned curved kasagi cap
    const kasagiY = h + 0.12 * s;
    const kasagiGeo = new THREE.BoxGeometry(span * 2.95, 0.26 * s, 0.34 * s, 12, 1, 1);
    const kp = kasagiGeo.attributes.position;
    const halfW = span * 1.475;
    for (let i = 0; i < kp.count; i++) {
        const u = kp.getX(i) / halfW;
        kp.setY(i, kp.getY(i) + 0.26 * s * u * u * u * u);
    }
    kasagiGeo.computeVertexNormals();
    place(kasagiGeo, vermilion, 0, kasagiY, 0);

    const capGeo = new THREE.BoxGeometry(span * 3.06, 0.14 * s, 0.40 * s, 12, 1, 1);
    const cp = capGeo.attributes.position;
    for (let i = 0; i < cp.count; i++) {
        const u = cp.getX(i) / (halfW * 1.04);
        cp.setY(i, cp.getY(i) + 0.28 * s * u * u * u * u);
    }
    capGeo.computeVertexNormals();
    place(capGeo, capBlack, 0, kasagiY + 0.18 * s, 0);

    if (includeRope) {
        const p0 = { x: cx - span * 0.92 * c, y: cy + nukiY - 0.08 * s, z: cz + span * 0.92 * sn };
        const p1 = { x: cx + span * 0.92 * c, y: cy + nukiY - 0.08 * s, z: cz - span * 0.92 * sn };
        builder.catenaryRope(p0, p1, {
            sag: 0.32 * s,
            strands: 2,
            radius: 0.042 * s,
            shideCount: 4,
            tasselCount: 2
        });
    }
}

/**
 * Valley Gate: Weathering With You Half-Submerged Weathered Concrete Ruin Stairs
 * emerging from the eastern coastal tide at (78.0, -0.20, 68.0), crowned by
 * a weathered rooftop iron doorframe + miniature vermilion Sky Torii + ascending water-motes.
 * Exactly 3 draw calls!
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

    const concrete = 0x8e9599;
    const concreteDamp = 0x677077;
    const ironRust = 0x4b4340;
    const ironDark = 0x33393e;
    const glowWarm = 0xffe4a0;

    // 0. Weathered coastal timber approach boardwalk (z = 59.5..64.6, dry y = 0.18m)
    const bwLen = WEATHERING_BOARDWALK.maxZ - WEATHERING_BOARDWALK.minZ;
    const bwMidZ = (WEATHERING_BOARDWALK.minZ + WEATHERING_BOARDWALK.maxZ) * 0.5;
    const bwY = WEATHERING_BOARDWALK.y;
    for (let i = 0; i < 16; i++) {
        const pz = WEATHERING_BOARDWALK.minZ + (i + 0.5) * (bwLen / 16);
        builder.box(i % 2 ? 0x6a4f3a : 0x5c4331, 2.55, 0.09, bwLen / 16 - 0.025, gx, bwY - 0.045, pz);
    }
    for (const side of [-1, 1]) {
        builder.box(0x473326, 0.14, 0.18, bwLen, gx + side * 1.18, bwY - 0.12, bwMidZ);
        for (const pz of [60.2, 62.0, 63.8]) {
            builder.box(0x3f2d22, 0.14, 0.95, 0.14, gx + side * 1.12, bwY - 0.45, pz);
        }
    }

    // 1. Concrete stairwell rising cleanly from boardwalk (z = 64.6, y = 0.18 -> z = 68.2, y = 2.92)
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
    builder.box(concrete, 3.85, 4.08, lD, gx, WEATHERING_LANDING.y - 2.04, lMidZ);
    builder.box(concreteDamp, 4.06, 0.16, lD + 0.18, gx, WEATHERING_LANDING.y - 0.08, lMidZ);

    // Ruined concrete corner columns & exposed rusted rebar silhouettes flanking rooftop
    for (const side of [-1, 1]) {
        const px = gx + side * 1.82;
        builder.box(concreteDamp, 0.34, 2.4, 0.34, px, WEATHERING_LANDING.y + 1.2, WEATHERING_LANDING.maxZ - 0.18);
        builder.box(ironRust, 0.045, 0.95, 0.045, px - 0.06, WEATHERING_LANDING.y + 2.65, WEATHERING_LANDING.maxZ - 0.18, 0.12, 0, -0.08);
        builder.box(ironRust, 0.04, 0.72, 0.04, px + 0.07, WEATHERING_LANDING.y + 2.55, WEATHERING_LANDING.maxZ - 0.12, -0.08, 0, 0.14);
    }

    // Concrete side parapet cheek walls cleanly matching stair slope + flush rusted handrails
    const zA = gz - 3.38;
    const zB = gz + 0.20;
    const yBot = gy - 1.10;
    const yA = gy + 0.72;
    const yB = gy + 3.76; // Meets top landing parapet top (gy + 3.30 + 0.46) flush
    const wallDz = zB - zA;
    const wallDy = yB - yA;
    const slopeLen = Math.hypot(wallDz, wallDy);
    // Negative rotateX pitches local +Z UPWARD along stair rise (+dy as +dz increases)
    const wallRx = -Math.atan2(wallDy, wallDz);
    const midZ = (zA + zB) * 0.5;
    const midY = (yA + yB) * 0.5;

    const createCheekWallGeo = (width) => {
        const hw = width * 0.5;
        const verts = [
            // +X face (outward +X)
            hw, yBot, zA,   hw, yA, zA,   hw, yB, zB,
            hw, yBot, zA,   hw, yB, zB,   hw, yBot, zB,
            // -X face (outward -X)
            -hw, yBot, zA,  -hw, yBot, zB,  -hw, yB, zB,
            -hw, yBot, zA,  -hw, yB, zB,    -hw, yA, zA,
            // -Z front face (outward -Z)
            hw, yBot, zA,   -hw, yBot, zA,  -hw, yA, zA,
            hw, yBot, zA,   -hw, yA, zA,    hw, yA, zA,
            // +Z back face (outward +Z)
            -hw, yBot, zB,  hw, yBot, zB,   hw, yB, zB,
            -hw, yBot, zB,  hw, yB, zB,     -hw, yB, zB,
            // Sloped top face (outward +Y/-Z)
            -hw, yA, zA,    -hw, yB, zB,    hw, yB, zB,
            -hw, yA, zA,    hw, yB, zB,     hw, yA, zA,
            // Bottom face (outward -Y)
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
        // Solid trapezoidal concrete stair cheek wall grounded into tide floor
        builder.put(createCheekWallGeo(0.28), concreteDamp, wx, 0, 0);
        // Sloped concrete coping cap flush along parapet crest
        builder.box(concrete, 0.32, 0.08, slopeLen, wx, midY + 0.02, midZ, wallRx, 0, 0);
        // Rusted iron handrail strictly parallel to parapet slope (inset 0.14m from corners — ZERO protrusion!)
        const railLen = slopeLen - 0.28;
        const railLift = 0.20;
        builder.box(ironRust, 0.055, 0.055, railLen, wx, midY + railLift, midZ, wallRx, 0, 0);
        // 3 short vertical iron stanchion posts anchoring the handrail squarely onto the concrete coping
        for (const frac of [0.06, 0.5, 0.94]) {
            const pz = zA + wallDz * frac;
            const py = yA + wallDy * frac;
            builder.box(ironRust, 0.045, railLift + 0.06, 0.045, wx, py + railLift * 0.5, pz);
        }
        // Side wall parapet on top landing
        builder.box(concrete, 0.24, 0.92, 2.8, gx + side * 1.84, gy + 3.30, gz + 1.55);
        if (collisionSystem?.obstacles) {
            collisionSystem.obstacles.push({
                minX: wx - 0.24, maxX: wx + 0.24,
                minZ: gz - 2.6, maxZ: gz + 2.6
            });
        }
    }

    // 2. Weathered rooftop iron doorframe at top landing (y = 2.92, z = gz + 0.42)
    const frameY = WEATHERING_LANDING.y;
    const frameZ = gz + 0.42;
    builder.box(ironDark, 0.12, 2.38, 0.16, gx - 0.76, frameY + 1.19, frameZ);
    builder.box(ironDark, 0.12, 2.38, 0.16, gx + 0.76, frameY + 1.19, frameZ);
    builder.box(ironDark, 1.68, 0.14, 0.20, gx, frameY + 2.36, frameZ);
    // Half-open rusted steel rooftop access door leaf
    builder.box(ironRust, 1.25, 2.22, 0.06, gx - 1.16, frameY + 1.11, frameZ + 0.52, 0, -0.95, 0);
    // Warm bulkhead stairwell lamp above iron doorframe
    builder.box(glowWarm, 0.24, 0.14, 0.14, gx, frameY + 2.16, frameZ - 0.10, 0, 0, 0, true);

    // 3. Miniature Vermilion Sky Torii crowning the top landing behind the iron doorframe
    addMiniTorii(builder, gx, WEATHERING_LANDING.y, gz + 1.88, 0.62, 0, true);

    builder.finish(); // Draw calls 1 & 2 (solid + bulkhead light)

    // 4. Ascending luminous water-motes (Draw call 3)
    const moteCount = 128;
    const mPos = new Float32Array(moteCount * 3);
    const mSeeds = new Float32Array(moteCount);
    let seed = 419821;
    const rand = () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
    };
    for (let i = 0; i < moteCount; i++) {
        mPos[i * 3] = gx + (rand() - 0.5) * 4.8;
        mPos[i * 3 + 1] = gy + 0.3 + rand() * 7.2;
        mPos[i * 3 + 2] = gz - 1.8 + rand() * 5.2;
        mSeeds[i] = rand() * Math.PI * 2;
    }
    const moteGeo = new THREE.BufferGeometry();
    moteGeo.setAttribute('position', new THREE.BufferAttribute(mPos, 3));
    const moteMat = new THREE.PointsMaterial({
        color: 0xb8f3ff,
        size: 0.32,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
        blending: THREE.AdditiveBlending
    });
    moteMat.onBeforeCompile = (shader) => {
        shader.fragmentShader = shader.fragmentShader.replace(
            '#include <map_particle_fragment>',
            'diffuseColor.a *= pow(max(0.0, 1.0 - 2.0 * length(gl_PointCoord - 0.5)), 2.4);'
        );
    };
    const motes = new THREE.Points(moteGeo, moteMat);
    motes.name = 'WeatheringGateMotes';
    motes.frustumCulled = false;
    group.add(motes);

    scene.add(group);

    let elapsed = 0;
    return {
        group,
        drawCalls: 3,
        update(delta) {
            const dt = Math.min(delta || 0, 0.1);
            elapsed += dt;
            const attr = moteGeo.attributes.position;
            const arr = attr.array;
            for (let i = 0; i < moteCount; i++) {
                const idx = i * 3;
                arr[idx] += Math.sin(elapsed * 1.1 + mSeeds[i]) * dt * 0.12;
                arr[idx + 1] += dt * (0.85 + 0.35 * Math.sin(mSeeds[i]));
                if (arr[idx + 1] > gy + 8.0) {
                    arr[idx + 1] = gy + 0.2;
                }
            }
            attr.needsUpdate = true;
        }
    };
}

/**
 * Isolated Realm: Weathering With You — Yoyogi Kaikan Rooftop Sky Shrine above a Sea of Clouds.
 * Lazy-instantiated on first entry (~12 draw calls).
 * Features interactive [E] Cầu Nắng ("100% Sunshine Girl") ritual: parts storm clouds,
 * drops volumetric golden god-ray shaft, blooms spectral double rainbow arc, and reverses
 * 180 crystalline raindrops to gently levitate upward for 45s.
 */
export class WeatheringRealm {
    constructor(scene = new THREE.Scene()) {
        this.scene = scene;
        this.worldId = 'sky_shrine';
        this.isIsolatedRealm = true;
        this.bounds = { ...SKY_SHRINE_BOUNDS };
        this.solids = [];
        this.time = 0;
        this.sunshineLevel = 0; // 0 = rainstorm, 1 = 100% Sunshine Girl bloom
        this.sunshineEndsAt = 0;

        this._stormSkyCol = new THREE.Color(0x52677d);
        this._sunnySkyCol = new THREE.Color(0x8bc2ea);
        this._stormFogCol = new THREE.Color(0x586e85);
        this._sunnyFogCol = new THREE.Color(0xa6d2f0);
        this._stormHemiSky = new THREE.Color(0x88a5c0);
        this._sunnyHemiSky = new THREE.Color(0xe6f5ff);
        this._stormHemiGround = new THREE.Color(0x3a4856);
        this._sunnyHemiGround = new THREE.Color(0x7c745c);
        this._stormDirCol = new THREE.Color(0xa4bfd8);
        this._sunnyDirCol = new THREE.Color(0xffe19e);
        this._rainStormCol = new THREE.Color(0xbcd6ea);
        this._rainSunCol = new THREE.Color(0xfff0b8);
        this._glintStormCol = new THREE.Color(0xa2d4f5);
        this._glintSunCol = new THREE.Color(0xffe69c);

        this._buildAtmosphere();
        this._buildSkyDome();
        this._buildCloudSea();
        this._buildRooftopArchitecture();
        this._buildToriiAndMound();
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

    triggerSunshine(durationMs = SUNSHINE_DURATION_MS, startedAt = Date.now()) {
        const end = (Number.isFinite(startedAt) ? startedAt : Date.now()) +
            (Number.isFinite(durationMs) && durationMs > 0 ? durationMs : SUNSHINE_DURATION_MS);
        this.sunshineEndsAt = Math.max(this.sunshineEndsAt, end);
    }

    _buildAtmosphere() {
        this.scene.background = this._stormSkyCol.clone();
        this.scene.fog = new THREE.FogExp2(this._stormFogCol.getHex(), 0.0052);

        this.hemiLight = new THREE.HemisphereLight(0x88a5c0, 0x3a4856, 1.05);
        const sun = new THREE.DirectionalLight(0xa4bfd8, 0.60);
        sun.position.set(14, 34, -18);
        sun.castShadow = true;
        sun.shadow.mapSize.width = 1024;
        sun.shadow.mapSize.height = 1024;
        sun.shadow.camera.near = 1;
        sun.shadow.camera.far = 84;
        const d = 22;
        sun.shadow.camera.left = -d;
        sun.shadow.camera.right = d;
        sun.shadow.camera.top = d;
        sun.shadow.camera.bottom = -d;
        sun.shadow.bias = -0.00018;
        sun.shadow.normalBias = 0.032;
        sun.shadow.radius = 2.6;
        sun.shadow.intensity = 0.45;
        sun.shadow.camera.updateProjectionMatrix();
        sun.target.userData.isDynamic = true;

        this.sunLight = sun;
        this._sunDir = new THREE.Vector3(14, 34, -18).normalize();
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
                    float elev = clamp(d.y, -0.2, 1.0);

                    // Stormy slate-indigo vs dazzling Makoto Shinkai azure sky
                    vec3 stormTop = vec3(0.11, 0.16, 0.24);
                    vec3 stormHor = vec3(0.34, 0.43, 0.52);
                    vec3 sunTop = vec3(0.10, 0.44, 0.88);
                    vec3 sunHor = vec3(0.76, 0.90, 1.00);

                    vec3 baseStorm = mix(stormHor, stormTop, smoothstep(-0.05, 0.65, elev));
                    vec3 baseSun = mix(sunHor, sunTop, smoothstep(-0.05, 0.72, elev));
                    vec3 sky = mix(baseStorm, baseSun, uSunshine);

                    // Overhead cloud deck that parts into a luminous golden ring on uSunshine -> 1
                    vec2 cUv = d.xz / max(d.y + 0.22, 0.12) * 1.45;
                    cUv += vec2(uTime * 0.032, -uTime * 0.018);
                    float cNoise = fbm(cUv) * 0.68 + fbm(cUv * 2.3 - uTime * 0.02) * 0.32;

                    // Overhead parting hole centered slightly north over the Torii, feathered softly
                    vec3 sunAxis = normalize(vec3(0.05, 0.92, -0.38));
                    float overheadDot = max(dot(d, sunAxis), 0.0);
                    float partHole = smoothstep(0.42, 0.92, overheadDot) * uSunshine;
                    // Strictly ordered smoothstep bounds (hi - lo === 0.34 > 0 ALWAYS — zero GLSL UB ring!)
                    float lo = 0.24 + partHole * 0.42;
                    float hi = lo + 0.34;
                    float cloudDensity = smoothstep(lo, hi, cNoise) * smoothstep(-0.06, 0.22, elev);

                    vec3 darkCloud = mix(vec3(0.16, 0.22, 0.30), vec3(0.42, 0.50, 0.59), cNoise);
                    vec3 brightCloud = mix(vec3(0.86, 0.91, 0.98), vec3(1.00, 0.97, 0.90), cNoise);
                    vec3 cloudCol = mix(darkCloud, brightCloud, uSunshine);

                    // Golden backlit rim along the softly feathered parted cloud opening
                    float ringEdge = smoothstep(0.36, 0.68, overheadDot) * (1.0 - smoothstep(0.68, 0.94, overheadDot));
                    cloudCol += vec3(1.0, 0.82, 0.46) * ringEdge * uSunshine * 0.68;

                    vec3 col = mix(sky, cloudCol, clamp(cloudDensity * (1.0 - partHole * 0.92), 0.0, 1.0));

                    // Radiant sun corona breaking through the parted opening
                    float corona = pow(overheadDot, 16.0) * 0.75 + pow(overheadDot, 120.0) * 1.35;
                    col += vec3(1.0, 0.92, 0.70) * corona * uSunshine;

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
        this.scene.add(this.skyDome); // Draw call 1
    }

    _buildCloudSea() {
        // Vast billowing Sea of Clouds below the Yoyogi Kaikan rooftop (y = -12..-2m, R = 260m)
        this.cloudSeaUniforms = {
            uTime: { value: 0 },
            uSunshine: { value: 0 }
        };
        const geo = new THREE.PlaneGeometry(520, 520, 56, 56);
        geo.rotateX(-Math.PI / 2);
        const pos = geo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
            const x = pos.getX(i);
            const z = pos.getZ(i);
            const r = Math.hypot(x, z);
            const billow =
                Math.sin(x * 0.032) * Math.cos(z * 0.029) * 3.4 +
                Math.sin((x + z) * 0.055) * 1.8;
            // Slightly deeper directly under rooftop, rising softly into distant cloud banks
            const y = -8.5 + billow + smoothstep(35, 190, r) * 5.0 - smoothstep(210, 260, r) * 8.0;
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
                    p.y += sin(p.x * 0.045 + uTime * 0.35) * cos(p.z * 0.04 - uTime * 0.28) * 1.15;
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
                    vec2 uv = vWorldPos.xz * 0.022 + vec2(uTime * 0.018, -uTime * 0.012);
                    float puffs = noise(uv) * 0.55 + noise(uv * 2.4 - uTime * 0.015) * 0.30 + noise(uv * 5.6) * 0.15;
                    float crest = clamp((vHeight + 12.0) / 14.0 + (puffs - 0.5) * 0.55, 0.0, 1.0);

                    vec3 stormShadow = vec3(0.20, 0.27, 0.36);
                    vec3 stormTop = vec3(0.56, 0.65, 0.74);
                    vec3 sunShadow = vec3(0.62, 0.74, 0.88);
                    vec3 sunTop = vec3(1.00, 0.97, 0.90);

                    vec3 col = mix(
                        mix(stormShadow, stormTop, crest),
                        mix(sunShadow, sunTop, crest),
                        uSunshine
                    );
                    // Golden sunlight pool directly beneath the parted beam
                    float spot = exp(-pow(length(vWorldPos.xz - vec2(0.0, -10.0)) / 58.0, 2.0));
                    col += vec3(0.42, 0.32, 0.14) * spot * uSunshine;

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
        this.scene.add(this.cloudSea); // Draw call 2

        // Distant towering Shinkai cumulus cloud-wall horizon ring (Draw call 3)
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
                    float a = vUv.x * 16.0 + uTime * 0.025;
                    float tower = 0.25 + 0.55 * noise(vec2(a, 1.5)) + 0.20 * noise(vec2(a * 3.1, 4.2));
                    float mask = (1.0 - smoothstep(tower - 0.18, tower + 0.08, vUv.y)) * smoothstep(0.0, 0.14, vUv.y);
                    vec3 stormC = mix(vec3(0.28, 0.36, 0.46), vec3(0.58, 0.67, 0.76), vUv.y);
                    vec3 sunC = mix(vec3(0.76, 0.85, 0.94), vec3(1.00, 0.96, 0.88), smoothstep(0.2, 0.9, vUv.y));
                    vec3 col = mix(stormC, sunC, uSunshine);
                    gl_FragColor = vec4(col, mask * 0.82);
                    #include <tonemapping_fragment>
                    #include <colorspace_fragment>
                }
            `
        });
        const cloudWall = new THREE.Mesh(new THREE.CylinderGeometry(235, 248, 82, 48, 1, true), wallMat);
        cloudWall.name = 'SkyShrineCloudTowers';
        cloudWall.position.y = 14;
        cloudWall.matrixAutoUpdate = false;
        cloudWall.updateMatrix();
        this.scene.add(cloudWall);
    }

    _buildRooftopArchitecture() {
        const builder = createCraftBuilder(this.scene, weatheredConcrete(), {
            roughness: 0.84,
            metalness: 0.06,
            uvScale: 2.6,
            name: 'YoyogiKaikanRooftop',
            cameraSolid: true
        });

        const deckCol = 0x868d92;
        const dampCol = 0x676f76;
        const parapetCol = 0x7b8389;
        const rustIron = 0x4b4542;
        const darkSteel = 0x353c42;
        const buildingCol = 0x5c646c;

        // 1. Cracked 36x36m Yoyogi Kaikan rooftop slab + abandoned building tower plunging into cloud sea
        builder.box(deckCol, 36.4, 0.6, 36.4, 0, -0.30, 0);
        builder.box(buildingCol, 35.6, 16.0, 35.6, 0, -8.60, 0);
        // Subtle expansion-joint concrete paving tiles across deck
        for (let gx = -12; gx <= 12; gx += 6) {
            builder.box(dampCol, 0.08, 0.02, 34.4, gx, 0.004, 0);
        }
        for (let gz = -12; gz <= 12; gz += 6) {
            builder.box(dampCol, 34.4, 0.02, 0.08, 0, 0.004, gz);
        }

        // 2. Perimeter concrete parapet walls (h = 1.12m) + rusted safety guardrails
        builder.box(parapetCol, 36.4, 1.12, 0.64, 0, 0.56, -17.9);
        builder.box(parapetCol, 36.4, 1.12, 0.64, 0, 0.56, 17.9);
        builder.box(parapetCol, 0.64, 1.12, 35.2, -17.9, 0.56, 0);
        builder.box(parapetCol, 0.64, 1.12, 35.2, 17.9, 0.56, 0);
        // Coping caps + weathered iron safety rails
        builder.box(dampCol, 36.6, 0.10, 0.76, 0, 1.16, -17.9);
        builder.box(dampCol, 36.6, 0.10, 0.76, 0, 1.16, 17.9);
        builder.box(dampCol, 0.76, 0.10, 35.4, -17.9, 1.16, 0);
        builder.box(dampCol, 0.76, 0.10, 35.4, 17.9, 1.16, 0);

        for (const zSign of [-1, 1]) {
            builder.box(rustIron, 35.2, 0.045, 0.045, 0, 1.56, zSign * 17.9);
            for (let px = -16; px <= 16; px += 4) {
                builder.box(rustIron, 0.045, 0.42, 0.045, px, 1.38, zSign * 17.9);
            }
        }
        for (const xSign of [-1, 1]) {
            builder.box(rustIron, 0.045, 0.045, 35.2, xSign * 17.9, 1.56, 0);
            for (let pz = -16; pz <= 16; pz += 4) {
                builder.box(rustIron, 0.045, 0.42, 0.045, xSign * 17.9, 1.38, pz);
            }
        }

        // 3. Abandoned Yoyogi Kaikan rooftop props (weathered HVAC boxes & water tower silhouette in corners)
        builder.box(dampCol, 3.2, 1.4, 2.2, -14.2, 0.70, -14.4);
        builder.box(darkSteel, 2.8, 1.0, 1.8, -14.2, 1.85, -14.4);
        builder.box(dampCol, 2.6, 1.2, 2.4, 14.4, 0.60, 13.6);
        builder.column(rustIron, 0.09, 0.09, 4.2, 14.8, 2.10, -14.5, 8);
        builder.column(rustIron, 0.09, 0.09, 4.2, 13.2, 2.10, -14.5, 8);
        builder.column(parapetCol, 1.35, 1.35, 2.2, 14.0, 4.30, -14.5, 14);
        this.solids.push(
            { x: -14.2, z: -14.4, halfX: 1.7, halfZ: 1.2 },
            { x: 14.4, z: 13.6, halfX: 1.4, halfZ: 1.3 },
            { x: 14.0, z: -14.5, halfX: 1.4, halfZ: 1.4 }
        );

        // 4. Steel Stairwell Return Hatch at (0, 0, 17) facing -Z
        const hx = 0, hz = 16.5;
        builder.box(parapetCol, 3.4, 2.65, 2.2, hx, 1.32, hz + 0.55); // back/side shell
        builder.box(dampCol, 3.7, 0.24, 2.8, hx, 2.72, hz + 0.35);   // overhang roof slab
        // Open rusted steel stairwell door + doorframe facing -Z
        builder.box(darkSteel, 0.12, 2.25, 0.16, hx - 0.78, 1.12, hz - 0.58);
        builder.box(darkSteel, 0.12, 2.25, 0.16, hx + 0.78, 1.12, hz - 0.58);
        builder.box(darkSteel, 1.68, 0.14, 0.18, hx, 2.22, hz - 0.58);
        builder.box(rustIron, 1.22, 2.14, 0.06, hx - 1.25, 1.07, hz - 1.04, 0, 0.85, 0);
        // Warm stairwell exit lamp
        builder.box(0xffe09c, 0.34, 0.14, 0.14, hx, 2.40, hz - 0.66, 0, 0, 0, true);
        // Stairwell side wall solids (keeping front doorway open)
        this.solids.push(
            { x: hx - 1.35, z: hz + 0.4, halfX: 0.45, halfZ: 1.15 },
            { x: hx + 1.35, z: hz + 0.4, halfX: 0.45, halfZ: 1.15 }
        );

        builder.finish(); // Draw calls 4 & 5 (solid + stairwell light)
    }

    _buildToriiAndMound() {
        const builder = createCraftBuilder(this.scene, graniteMoss(), {
            roughness: 0.82,
            metalness: 0.04,
            uvScale: 2.2,
            name: 'SkyShrineToriiMound',
            cameraSolid: true
        });

        // 1. Lush mossy grassy rooftop mound centered at (0, -10.5)
        const moundGeo = new THREE.CylinderGeometry(2.6, 6.4, 0.50, 28, 3);
        const mp = moundGeo.attributes.position;
        for (let i = 0; i < mp.count; i++) {
            const x = mp.getX(i);
            const z = mp.getZ(i);
            const y = mp.getY(i);
            if (y > -0.22) {
                mp.setY(i, rooftopHeight(x, z - 10.5) - 0.25);
            }
        }
        moundGeo.computeVertexNormals();
        builder.put(moundGeo, 0x4b7444, 0, 0.25, -10.5);

        // Mossy curb stones ringing mound edge
        for (let k = 0; k < 12; k++) {
            const a = (k / 12) * Math.PI * 2;
            if (Math.sin(a) > 0.65 && Math.abs(Math.cos(a)) < 0.55) continue; // keep front path open
            const rx = Math.cos(a) * 6.0;
            const rz = -10.5 + Math.sin(a) * 6.0;
            builder.box(0x6c756b, 1.05, 0.34, 0.46, rx, 0.16, rz, 0, -a + Math.PI * 0.5, 0);
        }

        // 2. Iconic Vermilion Rooftop Torii at (0, 0.45, -10.0)
        addMiniTorii(builder, 0, 0.44, -10.0, 1.06, 0, true);
        this.solids.push(
            { x: -1.85, z: -10.0, halfX: 0.34, halfZ: 0.34 },
            { x: 1.85, z: -10.0, halfX: 0.34, halfZ: 0.34 }
        );

        // 3. Miniature carved stone Hokora (sky shrine) behind the Torii at (0, 0.48, -13.2)
        const hx = 0, hy = 0.46, hz = -13.2;
        builder.box(0x6e7570, 1.45, 0.28, 1.35, hx, hy + 0.14, hz);
        builder.box(0x888d86, 0.96, 1.15, 0.88, hx, hy + 0.85, hz);
        builder.curvedRoof(0x475257, 1.68, 0.55, 1.48, hx, hy + 1.40, hz, { flare: 0.24 });
        builder.box(0xffd788, 0.36, 0.46, 0.10, hx, hy + 0.84, hz + 0.42, 0, 0, 0, true);
        this.solids.push({ x: hx, z: hz, halfX: 0.85, halfZ: 0.80 });

        builder.finish(); // Draw calls 6 & 7 (solid + hokora light)
    }

    _buildRainwaterPuddles() {
        this.puddleUniforms = {
            uTime: { value: 0 },
            uSunshine: { value: 0 }
        };
        const geo = new THREE.PlaneGeometry(33.5, 33.5);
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
                    vec2 p = vWorldPos.xz;
                    // Clear puddles around the mossy mound & stairwell hatch
                    float clearMound = smoothstep(6.2, 7.6, length(p - vec2(0.0, -10.5)));
                    float clearHatch = smoothstep(2.6, 4.0, length(p - vec2(0.0, 16.5)));
                    float maskNoise = noise(p * 0.24 + 2.3) * 0.65 + noise(p * 0.58 - 1.1) * 0.35;
                    float puddle = smoothstep(0.50, 0.60, maskNoise) * clearMound * clearHatch;
                    if (puddle < 0.02) discard;

                    vec3 V = normalize(cameraPosition - vWorldPos);
                    float fresnel = pow(1.0 - max(V.y, 0.0), 2.5);

                    // Animated raindrop ripple rings (calm as sunshine lifts rain)
                    vec2 cellId = floor(p * 1.35);
                    vec2 cellUv = fract(p * 1.35) - 0.5;
                    float phase = fract(uTime * 0.95 + hash(cellId));
                    float ring = (1.0 - smoothstep(0.0, 0.06, abs(length(cellUv) - phase * 0.45))) * (1.0 - phase);
                    float splash = ring * (1.0 - uSunshine * 0.85);

                    vec3 stormRefl = mix(vec3(0.22, 0.30, 0.39), vec3(0.58, 0.70, 0.82), fresnel);
                    vec3 sunRefl = mix(vec3(0.32, 0.62, 0.92), vec3(1.00, 0.90, 0.68), fresnel);
                    vec3 col = mix(stormRefl, sunRefl, uSunshine) + vec3(0.35, 0.42, 0.50) * splash * 0.55;

                    gl_FragColor = vec4(col, puddle * (0.62 + fresnel * 0.28));
                    #include <tonemapping_fragment>
                    #include <colorspace_fragment>
                }
            `
        });
        this.puddles = new THREE.Mesh(geo, mat);
        this.puddles.name = 'SkyShrinePuddles';
        this.puddles.position.y = 0.018;
        this.puddles.matrixAutoUpdate = false;
        this.puddles.updateMatrix();
        this.scene.add(this.puddles); // Draw call 8
    }

    _buildGodRayShaft() {
        this.godRayUniforms = {
            uTime: { value: 0 },
            uSunshine: { value: 0 }
        };
        const geo = new THREE.CylinderGeometry(4.2, 9.6, 52, 32, 1, true);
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
                    float edge = pow(abs(dot(normalize(vNormalW), V)), 1.55);
                    float streak = 0.55 + 0.25 * sin(vUv.x * 37.699 + uTime * 0.45)
                        + 0.20 * sin(vUv.x * 75.398 - uTime * 0.72);
                    float vFade = smoothstep(0.0, 0.22, vUv.y) * smoothstep(1.0, 0.55, vUv.y);
                    float alpha = edge * streak * vFade * uSunshine * 0.42;
                    vec3 col = mix(vec3(1.00, 0.84, 0.46), vec3(1.00, 0.96, 0.82), vUv.y);
                    gl_FragColor = vec4(col, alpha);
                }
            `
        });
        this.godRay = new THREE.Mesh(geo, mat);
        this.godRay.name = 'SkyShrineGodRay';
        this.godRay.position.set(0, 25.5, -10.0);
        this.godRay.visible = false;
        this.godRay.matrixAutoUpdate = false;
        this.godRay.updateMatrix();
        this.scene.add(this.godRay); // Draw call 9
    }

    _buildDoubleRainbow() {
        this.rainbowUniforms = { uSunshine: { value: 0 } };
        const segs = 64;
        const geo = new THREE.PlaneGeometry(1, 1, segs, 1);
        const pos = geo.attributes.position;
        const innerR = 96;
        const outerR = 134;
        for (let i = 0; i < pos.count; i++) {
            const u = pos.getX(i) + 0.5; // 0..1 along arch
            const v = pos.getY(i) + 0.5; // 0..1 inner to outer band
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

                    // Primary spectral arc (v in 0.14..0.42)
                    float pBand = smoothstep(0.14, 0.24, vUv.y) * (1.0 - smoothstep(0.32, 0.42, vUv.y));
                    float pT = clamp((vUv.y - 0.14) / 0.28, 0.0, 1.0);
                    vec3 primary = spectrum(1.0 - pT * 0.82) * pBand * 0.46;

                    // Inverted fainter secondary arc (v in 0.66..0.90)
                    float sBand = smoothstep(0.66, 0.74, vUv.y) * (1.0 - smoothstep(0.82, 0.90, vUv.y));
                    float sT = clamp((vUv.y - 0.66) / 0.24, 0.0, 1.0);
                    vec3 secondary = spectrum(0.18 + sT * 0.82) * sBand * 0.22;

                    vec3 col = (primary + secondary) * archFade * uSunshine;
                    float alpha = max(pBand * 0.48, sBand * 0.24) * archFade * uSunshine;
                    gl_FragColor = vec4(col, alpha);
                }
            `
        });
        this.rainbow = new THREE.Mesh(geo, mat);
        this.rainbow.name = 'SkyShrineDoubleRainbow';
        this.rainbow.position.set(0, 0, -96);
        this.rainbow.visible = false;
        this.rainbow.matrixAutoUpdate = false;
        this.rainbow.updateMatrix();
        this.scene.add(this.rainbow); // Draw call 10
    }

    _buildCrystallineRaindrops() {
        const count = 180;
        this._dropCount = count;
        this._dropData = new Float32Array(count * 4); // x, y, z, phase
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
            linePos[i * 6 + 4] = y - 0.42;
            linePos[i * 6 + 5] = z;

            pointPos[i * 3] = x;
            pointPos[i * 3 + 1] = y;
            pointPos[i * 3 + 2] = z;
        }

        const lineGeo = new THREE.BufferGeometry();
        lineGeo.setAttribute('position', new THREE.BufferAttribute(linePos, 3));
        this.rainLineMat = new THREE.LineBasicMaterial({
            color: 0xbcd6ea,
            transparent: true,
            opacity: 0.42,
            depthWrite: false
        });
        this.rainLines = new THREE.LineSegments(lineGeo, this.rainLineMat);
        this.rainLines.name = 'SkyShrineRaindrops';
        this.rainLines.frustumCulled = false;
        this.scene.add(this.rainLines); // Draw call 11

        const ptGeo = new THREE.BufferGeometry();
        ptGeo.setAttribute('position', new THREE.BufferAttribute(pointPos, 3));
        this.rainGlintMat = new THREE.PointsMaterial({
            color: 0xa2d4f5,
            size: 0.24,
            transparent: true,
            opacity: 0.22,
            depthWrite: false,
            blending: THREE.AdditiveBlending
        });
        this.rainGlintMat.onBeforeCompile = (shader) => {
            shader.fragmentShader = shader.fragmentShader.replace(
                '#include <map_particle_fragment>',
                'diffuseColor.a *= pow(max(0.0, 1.0 - 2.0 * length(gl_PointCoord - 0.5)), 2.2);'
            );
        };
        this.rainGlints = new THREE.Points(ptGeo, this.rainGlintMat);
        this.rainGlints.name = 'SkyShrineCrystalDrops';
        this.rainGlints.frustumCulled = false;
        this.scene.add(this.rainGlints); // Draw call 12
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
        // Keep player safely inside the 36x36m rooftop parapet perimeter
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

        this.skyUniforms.uTime.value = t;
        this.skyUniforms.uSunshine.value = s;
        this.cloudSeaUniforms.uTime.value = t;
        this.cloudSeaUniforms.uSunshine.value = s;
        this.puddleUniforms.uTime.value = t;
        this.puddleUniforms.uSunshine.value = s;
        this.godRayUniforms.uTime.value = t;
        this.godRayUniforms.uSunshine.value = s;
        this.rainbowUniforms.uSunshine.value = s;

        this.godRay.visible = s > 0.01;
        this.rainbow.visible = s > 0.01;

        // Smoothly warm lighting & lift storm fog
        this.scene.background.copy(this._stormSkyCol).lerp(this._sunnySkyCol, s);
        this.scene.fog.color.copy(this._stormFogCol).lerp(this._sunnyFogCol, s);
        this.scene.fog.density = 0.0052 - s * 0.0028;

        this.hemiLight.color.copy(this._stormHemiSky).lerp(this._sunnyHemiSky, s);
        this.hemiLight.groundColor.copy(this._stormHemiGround).lerp(this._sunnyHemiGround, s);
        this.hemiLight.intensity = 1.05 + s * 0.42;

        this.sunLight.color.copy(this._stormDirCol).lerp(this._sunnyDirCol, s);
        this.sunLight.intensity = 0.60 + s * 1.25;

        if (game?.camera) {
            this.skyDome.position.copy(game.camera.position);
        }

        // Update 180 crystalline raindrops: fall rapidly in rainstorm -> reverse & levitate upward on sunshine!
        const vy = -13.5 * (1 - s) + 3.2 * s * s; // smooth deceleration through zero into buoyant upward rise
        const streakLen = Math.max(0.06, 0.42 * (1 - s * 0.84));
        const swayAmp = 0.25 * s;

        this.rainLineMat.color.copy(this._rainStormCol).lerp(this._rainSunCol, s);
        this.rainLineMat.opacity = 0.42 * (1 - s * 0.52);
        this.rainGlintMat.color.copy(this._glintStormCol).lerp(this._glintSunCol, s);
        this.rainGlintMat.opacity = 0.18 + s * 0.72;
        this.rainGlintMat.size = 0.22 + s * 0.22;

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
            x += (0.8 * (1 - s) + Math.cos(t * 1.3 + phase) * swayAmp) * dt;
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
