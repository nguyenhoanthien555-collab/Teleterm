import * as THREE from 'three';
import {
    createCraftBuilder,
    weatheredConcrete,
    agedCedar,
    graniteMoss
} from './kumorin-craft.js';
import {
    FUMIKIRI_CROSSING,
    FUMIKIRI_POST_COLLIDERS,
    UMIHARA_RAIL,
    SEA_CAUSEWAY,
    STATION_STEPS,
    SIXTH_STATION,
    SIXTH_STATION_LAMP,
    SIXTH_STATION_DISEMBARK,
    TRAIN_SPECS,
    TRAIN_CYCLE,
    isOnSixthStation,
    sampleTrainState
} from './umihara-layout.js';

const lang = (vi, en) => (typeof window !== 'undefined' && window.TeleTermI18n?.getLanguage?.() === 'vi' ? vi : en);

/**
 * Procedural diagonal yellow/black hazard stripe texture for the animated Fumikiri barrier arms.
 */
function createBarrierStripeTexture() {
    const w = 128;
    const h = 16;
    const pixels = new Uint8Array(w * h * 4);
    for (let y = 0; y < h; y++) {
        for (let x = 0; x < w; x++) {
            const idx = (y * w + x) * 4;
            const band = ((x + y) >> 4) & 1;
            const isYellow = band === 0;
            // Subtle warm yellow hazard enamel vs charcoal black
            pixels[idx] = isYellow ? 244 : 26;
            pixels[idx + 1] = isYellow ? 196 : 30;
            pixels[idx + 2] = isYellow ? 42 : 36;
            pixels[idx + 3] = 255;
        }
    }
    const tex = new THREE.DataTexture(pixels, w, h);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
    tex.magFilter = THREE.LinearFilter;
    tex.minFilter = THREE.LinearMipmapLinearFilter;
    tex.generateMipmaps = true;
    tex.needsUpdate = true;
    return tex;
}

/**
 * Crisp Japanese enamel bilingual station signboard: "沼の底 / 6th Station · Ga Số 6".
 * Falls back to a compact DataTexture when running headless in Node.js.
 */
function createStationSignTexture() {
    if (typeof document === 'undefined') {
        const data = new Uint8Array([240, 234, 218, 255]);
        const tex = new THREE.DataTexture(data, 1, 1);
        tex.needsUpdate = true;
        return tex;
    }

    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');

    // Aged cream enamel plate with subtle weathered coastal vignette
    const bg = ctx.createLinearGradient(0, 0, 0, 256);
    bg.addColorStop(0, '#f4efe2');
    bg.addColorStop(1, '#e3dac6');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 256);

    // Outer weathered iron border
    ctx.strokeStyle = '#313d48';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 496, 240);

    // Inner hairline accent
    ctx.strokeStyle = '#7b8790';
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 20, 472, 216);

    // Classic coastal-sea navy route band across middle-lower third
    ctx.fillStyle = '#204968';
    ctx.fillRect(20, 152, 472, 28);

    // Subtle crimson route dot at center of band
    ctx.fillStyle = '#d9483b';
    ctx.beginPath();
    ctx.arc(256, 166, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f4efe2';
    ctx.lineWidth = 3;
    ctx.stroke();

    // Main Kanji: 沼の底 (Numa no Soko — Swamp Bottom / 6th Station)
    ctx.fillStyle = '#1b2630';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 68px "Yu Mincho", "Hiragino Mincho ProN", Georgia, serif';
    ctx.fillText('沼の底', 256, 76);

    // Furigana / Romaji subtitle above band
    ctx.fillStyle = '#4c5c68';
    ctx.font = '600 20px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('ぬまのそこ  ·  NUMA NO SOKO', 256, 130);

    // Bilingual English + Vietnamese title below band
    ctx.fillStyle = '#1b2630';
    ctx.font = 'bold 26px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('6th Station · Ga Số 6', 256, 206);

    // Directional next-station arrows in the navy strip
    ctx.fillStyle = '#edf3f7';
    ctx.font = '600 15px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('← 油屋  Aburaya', 34, 166);
    ctx.textAlign = 'right';
    ctx.fillText('海原  Umihara →', 478, 166);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
}

/**
 * Custom ShaderMaterial combining:
 *  - Animated translucent turquoise-white V-wake water spray planes gliding at y = -0.24m (aKind < 0.5)
 *  - Soft golden volumetric twilight headlight beam ahead of the eastbound nose (aKind >= 0.5)
 * Keeps the entire 2-Car Twilight Train strictly within 3 draw calls!
 */
function createTrainWakeAndHeadlightMaterial() {
    return new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        uniforms: {
            uTime: { value: 0 },
            uSpeedNorm: { value: 0 },
            uNightFactor: { value: 0.5 }
        },
        vertexShader: /* glsl */ `
            attribute float aKind;
            varying vec2 vUv;
            varying float vKind;
            varying vec3 vViewNormal;
            varying vec3 vViewDir;
            void main() {
                vUv = uv;
                vKind = aKind;
                vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
                vViewNormal = normalize(normalMatrix * normal);
                vViewDir = normalize(-mvPos.xyz);
                gl_Position = projectionMatrix * mvPos;
            }
        `,
        fragmentShader: /* glsl */ `
            uniform float uTime;
            uniform float uSpeedNorm;
            uniform float uNightFactor;
            varying vec2 vUv;
            varying float vKind;
            varying vec3 vViewNormal;
            varying vec3 vViewDir;

            void main() {
                if (vKind > 0.5) {
                    // Golden twilight headlight beam cone:
                    // vUv.y = 1.0 at narrow lens apex -> 0.0 at wide far base.
                    // Smoothly fades to 0.0 well before the wide base (ZERO flat cutoff wall).
                    float axial = smoothstep(0.05, 0.95, vUv.y);
                    float core = pow(axial, 1.85);
                    float ndv = abs(dot(normalize(vViewNormal), normalize(vViewDir)));
                    float radial = pow(clamp(ndv, 0.0, 1.0), 1.65);
                    // Fade cleanly to 0 during midday or when stopped at 6th Station
                    float duskGate = smoothstep(0.35, 0.78, uNightFactor);
                    float motionGate = smoothstep(0.04, 0.28, uSpeedNorm);
                    float intensity = 0.26 * duskGate * motionGate * core * radial;
                    vec3 col = mix(vec3(1.0, 0.84, 0.48), vec3(1.0, 0.97, 0.86), axial);
                    gl_FragColor = vec4(col, intensity);
                    return;
                }

                // V-wake water spray ribbons (vUv.x: 0 at bow -> 1 trailing stern; vUv.y: 0 inner rail -> 1 outer crest)
                float trailFade = smoothstep(0.0, 0.12, vUv.x) * (1.0 - smoothstep(0.35, 1.0, vUv.x));
                float crest = exp(-pow((vUv.y - (0.20 + 0.52 * vUv.x)) * 5.2, 2.0));
                float innerMist = exp(-vUv.y * 3.8) * 0.45;
                float ripple = 0.72 + 0.28 * sin(vUv.x * 26.0 - uTime * 7.5 + vUv.y * 9.0);
                float ripple2 = 0.80 + 0.20 * cos(vUv.x * 41.0 - uTime * 11.0 - vUv.y * 5.0);
                float alpha = (crest + innerMist) * trailFade * ripple * ripple2 * uSpeedNorm * 0.62;
                vec3 foamCol = mix(vec3(0.76, 0.93, 0.98), vec3(1.0, 0.92, 0.82), uNightFactor * 0.45);
                gl_FragColor = vec4(foamCol, alpha);
            }
        `
    });
}

/**
 * KAMAKURA FUMIKIRI COASTAL CROSSING + SPIRITED AWAY UMIHARA SEA RAILWAY,
 * 6TH STATION ("沼の底") & ANIMATED 2-CAR TWILIGHT TRAIN
 *
 * Strict Draw-Call Budget (11 draw calls total):
 *  - Kamakura Fumikiri (3 DCs):
 *      1. FumikiriStatic_Solid  (coastal rails, sleepers, road planks, striped posts, X-crossbucks)
 *      2. FumikiriBarriers      (InstancedMesh of 2 animated striped barrier arms 0° -> -88°)
 *      3. FumikiriLamps         (InstancedMesh of 4 alternating red emissive warning lamps)
 *  - Umihara Sea Railway (2 DCs):
 *      4. UmiharaTracks_Solid   (submerged weathered wooden sleepers & twin steel rails x = -140..+160)
 *      5. UmiharaCatenary_Solid (rust-patina leaning catenary poles every 24m + sagging wires)
 *  - Shallow Stepping Causeway + 6th Station (3 DCs):
 *      6. SixthStation_Solid    (mossy stepping causeway, 4 steps, platform, tactile edge, timber canopy, benches, iron lamp post)
 *      7. SixthStation_Sign     (crisp bilingual enamel sign: "沼の底 / 6th Station · Ga Số 6")
 *      8. SixthStation_Halo     (luminous warm globe lamp core + soft amber additive twilight halo)
 *  - Animated 2-Car Twilight Train (3 DCs):
 *      9. TwilightTrain_Solid   (2-car vintage crimson-cream electric train, brass trim, bogies, pantograph)
 *     10. TwilightTrain_Light   (warm amber glowing interior cabin windows + cab lamps, brighter at dusk/night)
 *     11. TwilightTrain_Wake    (animated translucent V-wake water spray planes + soft twilight headlight beam)
 */
export class UmiharaRailwaySystem {
    constructor(scene, collisionSystem = null) {
        this.scene = scene;
        this.collisionSystem = collisionSystem;

        this.group = new THREE.Group();
        this.group.name = 'UmiharaRailwaySystem';

        this.elapsed = 0;
        this.isRidingTrain = false;
        this._ridingGame = null;
        this._hasDepartedSinceBoard = false;
        this._collidersRegistered = false;
        this._lastFlashOn = null;
        this._lastWarningActive = null;
        this._nextBellAt = 0;
        this._escHandler = null;
        this._currentState = sampleTrainState(0);

        // Animated references
        this.barrierInstanced = null;
        this.barrierPivots = [];
        this.lampInstanced = null;
        this.stationHaloPoints = null;
        this.trainGroup = null;
        this.trainLightMesh = null;
        this.trainWakeMaterial = null;

        // Scratch objects (zero per-frame allocations)
        this._mat4 = new THREE.Matrix4();
        this._quat = new THREE.Quaternion();
        this._euler = new THREE.Euler();
        this._pos = new THREE.Vector3();
        this._scale = new THREE.Vector3(1, 1, 1);
        this._tmpColor = new THREE.Color();

        this.build();

        if (this.scene) {
            this.scene.add(this.group);
        }
        if (this.collisionSystem) {
            this.registerColliders(this.collisionSystem);
        }
    }

    _groundY(x, z) {
        if (this.collisionSystem?.terrain?.getTerrainHeight) {
            return this.collisionSystem.terrain.getTerrainHeight(x, z);
        }
        if (this.collisionSystem?.getWalkableHeight) {
            return this.collisionSystem.getWalkableHeight(x, z);
        }
        return 0.08;
    }

    registerColliders(collisionSystem) {
        if (this._collidersRegistered || !collisionSystem || !Array.isArray(collisionSystem.obstacles)) {
            return;
        }
        this._collidersRegistered = true;
        // Add compact Fumikiri post AABBs strictly to collisionSystem.obstacles (NEVER .buildings!).
        for (const box of FUMIKIRI_POST_COLLIDERS) {
            collisionSystem.obstacles.push({ ...box });
        }
    }

    build() {
        this.buildKamakuraFumikiri();
        this.buildUmiharaSeaRailway();
        this.buildCausewayAndSixthStation();
        this.buildTwilightTrain();
        this._applyTrainAndFumikiriState(this._currentState, 0.5);
    }

    /**
     * 1. Kamakura Fumikiri Coastal Rail Crossing at (34.0, 56.0) — 3 Draw Calls
     */
    buildKamakuraFumikiri() {
        const fumikiriGroup = new THREE.Group();
        fumikiriGroup.name = 'KamakuraFumikiri';

        const concrete = createCraftBuilder(fumikiriGroup, weatheredConcrete(), {
            roughness: 0.74,
            metalness: 0.14,
            uvScale: 2.2,
            name: 'FumikiriStatic',
            cameraSolid: true
        });

        const cx = FUMIKIRI_CROSSING.x;
        const cz = FUMIKIRI_CROSSING.z;
        const minX = FUMIKIRI_CROSSING.trackMinX;
        const maxX = FUMIKIRI_CROSSING.trackMaxX;
        const gauge = UMIHARA_RAIL.gaugeHalf;

        // Inlaid concrete crossing deck & timber guard planks conforming gently to the coastal road
        const totalTrackLen = maxX - minX;
        const deckWestY = this._groundY(cx - 3.1, cz);
        const deckEastY = this._groundY(cx + 3.1, cz);
        const deckSlope = Math.atan2(deckEastY - deckWestY, 6.2);
        const deckMidY = (deckWestY + deckEastY) * 0.5;
        // Smooth concrete road crossing deck + raised timber flangeway guard planks (>= 2.5cm relief)
        concrete.box(0x9a968c, 6.2, 0.16, 2.24, cx, deckMidY - 0.005, cz, 0, 0, deckSlope);
        concrete.box(0x6a533e, 6.0, 0.06, 0.92, cx, deckMidY + 0.088, cz, 0, 0, deckSlope);

        // Weathered wooden sleepers along x = 26.5..64.0 (skip inside paved deck center)
        const sleeperStep = 0.88;
        for (let sx = minX + 0.4; sx <= maxX - 0.4; sx += sleeperStep) {
            if (sx > cx - 3.05 && sx < cx + 3.05) continue;
            const sy = this._groundY(sx, cz);
            concrete.box(0x4a392d, 0.22, 0.095, 1.85, sx, sy + 0.012, cz);
        }

        // Terrain-conforming low natural gravel shoulders + twin dark steel rails along z = 56.0 ± 0.55m
        const railSegs = 16;
        const segLen = totalTrackLen / railSegs;
        for (let i = 0; i < railSegs; i++) {
            const x0 = minX + i * segLen;
            const x1 = x0 + segLen;
            const xm = (x0 + x1) * 0.5;
            const g0 = this._groundY(x0, cz);
            const g1 = this._groundY(x1, cz);
            const gm = (g0 + g1) * 0.5;
            const slope = Math.atan2(g1 - g0, segLen);
            const len = Math.hypot(segLen, g1 - g0) + 0.03;
            // Terrain-following gravel ballast shoulder (top cleanly ~3.5cm above sand -> zero z-fighting!)
            if (xm < cx - 3.0 || xm > cx + 3.0) {
                concrete.box(0x787166, len, 0.22, 2.08, xm, gm - 0.075, cz, 0, 0, slope);
            }
            const railY = gm + 0.095;
            for (const side of [-1, 1]) {
                concrete.box(0x3a4046, len, 0.085, 0.075, xm, railY, cz + side * gauge, 0, 0, slope);
            }
        }

        // Twin Kamakura Fumikiri warning posts at postWest (31.2, 54.4) & postEast (36.8, 57.6)
        const posts = [
            { pos: FUMIKIRI_CROSSING.postWest, dir: 1, faceYaw: 0 },       // North-West post: arm extends +X (east)
            { pos: FUMIKIRI_CROSSING.postEast, dir: -1, faceYaw: Math.PI } // South-East post: arm extends -X (west)
        ];

        const lampPositions = [];
        for (const post of posts) {
            const [px, pz] = post.pos;
            const py = this._groundY(px, pz);

            // Concrete plinth & motor mechanism cabinet
            concrete.box(0x88847b, 0.50, 0.26, 0.50, px, py + 0.11, pz);
            concrete.box(0xd9ae2b, 0.34, 0.56, 0.30, px + post.dir * 0.12, py + 0.78, pz);
            concrete.box(0x282d33, 0.36, 0.08, 0.32, px + post.dir * 0.12, py + 1.07, pz);

            // Vertical hazard-striped steel mast (8 alternating yellow/black bands up to y + 3.55m)
            for (let b = 0; b < 8; b++) {
                const col = b % 2 === 0 ? 0xf2c229 : 0x1d2128;
                concrete.column(col, 0.072, 0.072, 0.42, px, py + 0.42 + b * 0.42, pz, 10);
            }
            // Top mechanical kan-kan bell dome
            concrete.column(0x363c42, 0.14, 0.16, 0.10, px, py + 3.62, pz, 12);
            concrete.column(0x525a62, 0.08, 0.14, 0.09, px, py + 3.70, pz, 12);

            // Crisp Japanese X-crossbuck warning sign (white enamel with bold black tips)
            const xSignY = py + 2.86;
            const xSignZ = pz + (post.dir > 0 ? -0.11 : 0.11);
            for (const tilt of [Math.PI * 0.23, -Math.PI * 0.23]) {
                concrete.box(0xf4f2eb, 1.08, 0.14, 0.035, px, xSignY, xSignZ, 0, 0, tilt);
                for (const tip of [-0.42, 0.42]) {
                    const tx = px + Math.cos(tilt) * tip;
                    const ty = xSignY + Math.sin(tilt) * tip;
                    concrete.box(0x1b2026, 0.22, 0.145, 0.042, tx, ty, xSignZ, 0, 0, tilt);
                }
            }

            // Twin warning lamp crossbar + deep hooded visors
            const lampY = py + 2.16;
            const lampZ = pz + (post.dir > 0 ? -0.10 : 0.10);
            concrete.box(0x23282e, 0.88, 0.09, 0.09, px, lampY, pz);
            for (const lxOff of [-0.30, 0.30]) {
                const lx = px + lxOff;
                // Backing plate + hood visor
                concrete.column(0x1c2026, 0.17, 0.17, 0.05, lx, lampY, lampZ, 12, Math.PI * 0.5);
                concrete.box(0x181c21, 0.26, 0.04, 0.16, lx, lampY + 0.14, lampZ + (post.dir > 0 ? -0.07 : 0.07));
                lampPositions.push({
                    x: lx,
                    y: lampY,
                    z: lampZ + (post.dir > 0 ? -0.045 : 0.045),
                    pairIndex: lxOff < 0 ? 0 : 1
                });
            }

            // Pivot metadata for the animated barrier arm (length 4.55m across road)
            this.barrierPivots.push({
                x: px + post.dir * 0.18,
                y: py + 1.02,
                z: pz,
                dir: post.dir
            });
        }

        // Kamakura coastal stone seawall overlooking sea (x = 24..68, z = 63.2, leaving causeway opening x in [31.5, 36.5]!)
        for (const [sx0, sx1] of [[24.0, 31.4], [36.6, 68.0]]) {
            const swLen = sx1 - sx0;
            const swMidX = (sx0 + sx1) * 0.5;
            const swY = this._groundY(swMidX, 63.2);
            concrete.box(0x88877f, swLen, 1.35, 0.55, swMidX, swY + 0.32, 63.2);
            concrete.box(0x9e9d95, swLen + 0.1, 0.16, 0.68, swMidX, swY + 1.04, 63.2);
            // Coastal silver guardrail along seawall crest
            concrete.box(0xcfd4d8, swLen, 0.07, 0.07, swMidX, swY + 1.44, 63.2);
        }
        // Classic orange-rimmed Japanese convex road safety mirror near crossing
        const mX = 37.9;
        const mZ = 54.0;
        const mY = this._groundY(mX, mZ);
        concrete.column(0xd96b20, 0.045, 0.05, 2.9, mX, mY + 1.45, mZ, 8);
        concrete.column(0xe85a1c, 0.36, 0.36, 0.08, mX, mY + 2.86, mZ + 0.05, 14, Math.PI * 0.5);
        concrete.column(0xdce8ee, 0.29, 0.29, 0.09, mX, mY + 2.86, mZ + 0.06, 14, Math.PI * 0.5);
        // Twin Kamakura wooden utility poles + crossarms + sagging powerlines
        for (const [ux, uz] of [[28.2, 53.0], [40.8, 53.6]]) {
            const uy = this._groundY(ux, uz);
            concrete.column(0x524034, 0.095, 0.135, 7.6, ux, uy + 3.8, uz, 8);
            concrete.box(0x3f332c, 0.11, 0.12, 1.85, ux, uy + 6.85, uz);
            concrete.box(0x3f332c, 0.10, 0.10, 1.45, ux, uy + 6.15, uz);
            for (const iz of [-0.72, 0.0, 0.72]) {
                concrete.column(0xdedcd4, 0.04, 0.05, 0.14, ux, uy + 6.96, uz + iz, 6);
            }
        }
        concrete.catenaryRope([28.2, this._groundY(28.2, 53.0) + 6.92, 52.3], [40.8, this._groundY(40.8, 53.6) + 6.92, 52.9], { sag: 0.62, strands: 1, radius: 0.018, color: 0x22262c, shideCount: 0, tasselCount: 0 });
        concrete.catenaryRope([28.2, this._groundY(28.2, 53.0) + 6.92, 53.7], [40.8, this._groundY(40.8, 53.6) + 6.92, 54.3], { sag: 0.68, strands: 1, radius: 0.018, color: 0x22262c, shideCount: 0, tasselCount: 0 });

        concrete.finish();

        // Draw Call 2: InstancedMesh for the 2 animated yellow/black striped barrier arms
        const armLength = 4.55;
        const armGeo = new THREE.BoxGeometry(armLength, 0.085, 0.065);
        // Shift geometry so local origin (0,0,0) is the hinge pivot and arm grows +Y upright (0°)!
        armGeo.rotateZ(Math.PI * 0.5);
        armGeo.translate(0, armLength * 0.5 - 0.55, 0);
        const barrierTex = createBarrierStripeTexture();
        barrierTex.repeat.set(3.5, 1);
        const barrierMat = new THREE.MeshStandardMaterial({
            map: barrierTex,
            roughness: 0.45,
            metalness: 0.18
        });
        this.barrierInstanced = new THREE.InstancedMesh(armGeo, barrierMat, 2);
        this.barrierInstanced.name = 'FumikiriBarriers';
        this.barrierInstanced.castShadow = true;
        this.barrierInstanced.receiveShadow = true;
        fumikiriGroup.add(this.barrierInstanced);

        // Draw Call 3: InstancedMesh for the 4 alternating red emissive warning lamps
        const lampGeo = new THREE.SphereGeometry(0.115, 10, 8);
        const lampMat = new THREE.MeshBasicMaterial({
            color: 0xffffff,
            toneMapped: false
        });
        this.lampInstanced = new THREE.InstancedMesh(lampGeo, lampMat, lampPositions.length);
        this.lampInstanced.name = 'FumikiriLamps';
        this.lampInstanced.userData.lampMeta = lampPositions;
        for (let i = 0; i < lampPositions.length; i++) {
            const lp = lampPositions[i];
            this._mat4.makeTranslation(lp.x, lp.y, lp.z);
            this.lampInstanced.setMatrixAt(i, this._mat4);
            this.lampInstanced.setColorAt(i, this._tmpColor.setHex(0x3a1012));
        }
        this.lampInstanced.instanceMatrix.needsUpdate = true;
        if (this.lampInstanced.instanceColor) this.lampInstanced.instanceColor.needsUpdate = true;
        this.lampInstanced.computeBoundingSphere();
        fumikiriGroup.add(this.lampInstanced);

        this.group.add(fumikiriGroup);
    }

    /**
     * 2. Umihara Sea Railway (z = 116.5, x = -140..+160) — 2 Draw Calls
     *    Submerged weathered sleepers & twin steel rails at y = -0.34m + overhead catenary poles & wires.
     */
    buildUmiharaSeaRailway() {
        const railGroup = new THREE.Group();
        railGroup.name = 'UmiharaSeaRailway';

        const { z: railZ, minX, maxX, railTopY, gaugeHalf } = UMIHARA_RAIL;
        const totalLen = maxX - minX;
        const midX = (minX + maxX) * 0.5;

        // Draw Call 1: Submerged weathered wooden sleepers & twin steel rails
        const trackBuilder = createCraftBuilder(railGroup, agedCedar(), {
            roughness: 0.72,
            metalness: 0.25,
            uvScale: 2.0,
            name: 'UmiharaTracks',
            cameraSolid: false
        });

        // Subtle dark submerged stone ballast bed beneath the sleepers
        trackBuilder.box(0x3a4345, totalLen, 0.42, 2.35, midX, railTopY - 0.38, railZ);

        // Weathered submerged timber sleepers every 1.4m across 300m
        for (let sx = minX + 0.5; sx <= maxX - 0.5; sx += 1.4) {
            const tint = (Math.abs(Math.round(sx)) % 3 === 0) ? 0x4b3b2d : 0x584636;
            trackBuilder.box(tint, 0.24, 0.13, 2.05, sx, railTopY - 0.13, railZ);
        }

        // Twin steel rails (top strictly at railTopY = -0.34m, 6cm beneath ocean -0.28m)
        const railH = 0.095;
        const railCenterY = railTopY - railH * 0.5;
        for (const side of [-1, 1]) {
            trackBuilder.box(0x525c64, totalLen, railH, 0.085, midX, railCenterY, railZ + side * gaugeHalf);
            // Slightly brighter rail crown glint visible through shallow glassy water
            trackBuilder.box(0x7c8a92, totalLen, 0.02, 0.055, midX, railTopY - 0.01, railZ + side * gaugeHalf);
        }
        trackBuilder.finish();

        // Draw Call 2: Tall leaning rust-patina overhead catenary poles every ~24m + sagging wires
        const catenaryBuilder = createCraftBuilder(railGroup, weatheredConcrete(), {
            roughness: 0.68,
            metalness: 0.38,
            uvScale: 2.4,
            name: 'UmiharaCatenary',
            cameraSolid: false
        });

        const poleZ = 114.6;
        // Spaced every 24m while cleanly flanking 6th Station [27..41] at x = 26 and x = 42
        const poleXs = [-134, -110, -86, -62, -38, -14, 10, 26, 42, 66, 90, 114, 138, 158];
        const contactWireY = 5.42;
        const messengerWireY = 6.28;

        for (let i = 0; i < poleXs.length; i++) {
            const px = poleXs[i];
            // Subtle nostalgic sea-breeze lean on alternate poles (kept clear of 6th Station)
            const leanZ = (px === 26 || px === 42) ? 0.015 : ((i % 2 === 0 ? 1 : -1) * 0.028);
            const rustDark = 0x5c3e32;
            const rustMid = 0x714d3d;
            const steelGray = 0x4e5860;
            const insulator = 0xd8d3c8;

            // Submerged mossy concrete base pedestal anchored into seabed (-1.35m -> +0.25m)
            catenaryBuilder.column(0x646b65, 0.24, 0.34, 1.60, px, -0.55, poleZ, 8);

            // Tall rusted H-beam steel mast (y = 0.2..6.55m)
            catenaryBuilder.box(rustDark, 0.18, 6.45, 0.16, px, 3.40, poleZ, leanZ, 0, 0);
            catenaryBuilder.box(rustMid, 0.08, 6.42, 0.22, px, 3.40, poleZ, leanZ, 0, 0);

            // Cantilever horizontal arm reaching south over track center z = 116.5
            const armSpan = (railZ - poleZ) + 0.35; // 2.25m
            const armMidZ = poleZ + armSpan * 0.5;
            catenaryBuilder.box(rustDark, 0.09, 0.09, armSpan, px, messengerWireY, armMidZ);
            // Diagonal support strut under cantilever
            catenaryBuilder.box(steelGray, 0.065, 0.065, 2.22, px, messengerWireY - 0.52, poleZ + 0.96, -0.48, 0, 0);
            // Lower steady arm holding contact wire at y = 5.42m
            catenaryBuilder.box(steelGray, 0.055, 0.055, armSpan * 0.92, px, contactWireY + 0.12, armMidZ - 0.08);

            // Ceramic insulator bells
            catenaryBuilder.column(insulator, 0.075, 0.09, 0.18, px, messengerWireY - 0.02, poleZ + 0.45, 8, Math.PI * 0.5);
            catenaryBuilder.column(insulator, 0.065, 0.075, 0.16, px, contactWireY + 0.12, poleZ + 0.45, 8, Math.PI * 0.5);

            // Slender sagging catenary wires to next pole
            if (i < poleXs.length - 1) {
                const nx = poleXs[i + 1];
                const spanX = nx - px;
                const wireSegs = 6;
                const sag = Math.min(0.46, spanX * 0.018);

                for (let s = 0; s < wireSegs; s++) {
                    const t0 = s / wireSegs;
                    const t1 = (s + 1) / wireSegs;
                    const wx0 = px + spanX * t0;
                    const wx1 = px + spanX * t1;
                    const wy0 = messengerWireY - 4 * sag * t0 * (1 - t0);
                    const wy1 = messengerWireY - 4 * sag * t1 * (1 - t1);
                    const segLen = Math.hypot(wx1 - wx0, wy1 - wy0) + 0.02;
                    const segPitch = Math.atan2(wy1 - wy0, wx1 - wx0);
                    // Sagging top messenger cable
                    catenaryBuilder.box(0x2d3339, segLen, 0.026, 0.026, (wx0 + wx1) * 0.5, (wy0 + wy1) * 0.5, railZ, 0, 0, segPitch);

                    // Vertical dropper rods linking messenger wire to horizontal contact wire
                    if (s > 0) {
                        const dropH = Math.max(0.12, wy0 - contactWireY);
                        catenaryBuilder.box(0x3a4148, 0.018, dropH, 0.018, wx0, contactWireY + dropH * 0.5, railZ);
                    }
                }
                // Level overhead contact wire at y = 5.42m
                catenaryBuilder.box(0x282e34, spanX + 0.04, 0.028, 0.028, (px + nx) * 0.5, contactWireY, railZ);
            }
        }

        catenaryBuilder.finish();
        this.group.add(railGroup);
    }

    /**
     * 3. Shallow Stone Stepping Causeway + 4 Concrete Steps + 6th Station Platform — 3 Draw Calls
     */
    buildCausewayAndSixthStation() {
        const stationGroup = new THREE.Group();
        stationGroup.name = 'SixthStationPlatform';

        // Draw Call 1: Mossy causeway stones, 4 concrete steps, 6th Station concrete slab,
        // yellow tactile edge, weathered timber canopy, benches, lamp post, sign frame.
        const b = createCraftBuilder(stationGroup, graniteMoss(), {
            roughness: 0.78,
            metalness: 0.06,
            uvScale: 2.3,
            name: 'SixthStation',
            cameraSolid: true
        });

        const cwMidX = (SEA_CAUSEWAY.minX + SEA_CAUSEWAY.maxX) * 0.5; // 34.0
        const cwW = SEA_CAUSEWAY.maxX - SEA_CAUSEWAY.minX;           // 2.4m
        const cwLen = SEA_CAUSEWAY.maxZ - SEA_CAUSEWAY.minZ;         // 35.1m
        const cwMidZ = (SEA_CAUSEWAY.minZ + SEA_CAUSEWAY.maxZ) * 0.5;

        // Continuous submerged masonry spine under the stepping causeway so nothing floats in clear water
        b.box(0x5d675f, cwW + 0.24, 1.12, cwLen, cwMidX, SEA_CAUSEWAY.y - 0.64, cwMidZ);

        // Staggered mossy weathered stepping stone slabs (top flush at y = -0.14m, 14cm above water)
        let stoneIdx = 0;
        for (let sz = SEA_CAUSEWAY.minZ + 0.55; sz <= SEA_CAUSEWAY.maxZ - 0.45; sz += 1.12) {
            const jitterX = Math.sin(stoneIdx * 2.17) * 0.04;
            const tone = stoneIdx % 3 === 0 ? 0x898d82 : (stoneIdx % 3 === 1 ? 0x7c8478 : 0x93948a);
            b.box(tone, cwW - 0.06, 0.16, 1.00, cwMidX + jitterX, SEA_CAUSEWAY.y - 0.08, sz);
            // Low wet-moss side edge stones every 5.6m
            if (stoneIdx % 5 === 2) {
                for (const side of [-1, 1]) {
                    b.column(0x5d574b, 0.11, 0.14, 0.52, cwMidX + side * (cwW * 0.5 + 0.06), SEA_CAUSEWAY.y + 0.12, sz, 7);
                }
            }
            stoneIdx++;
        }

        // 4 Concrete Steps ascending cleanly from -0.14m (z = 109.1) to 0.52m (z = 110.3)
        const stepCount = 4;
        const stepDepth = (STATION_STEPS.endZ - STATION_STEPS.startZ) / stepCount;
        const stepRise = (STATION_STEPS.endY - STATION_STEPS.startY) / stepCount;
        for (let i = 0; i < stepCount; i++) {
            const topY = STATION_STEPS.startY + (i + 1) * stepRise;
            const zCenter = STATION_STEPS.startZ + (i + 0.5) * stepDepth;
            const h = topY - (-1.25);
            b.box(0x9a9992, cwW, h, stepDepth + 0.01, cwMidX, -1.25 + h * 0.5, zCenter);
            // Darkened concrete step nosing lip
            b.box(0x747670, cwW + 0.04, 0.035, 0.055, cwMidX, topY - 0.018, zCenter - stepDepth * 0.48);
        }
        // Low stone cheek curbs flanking the 4 steps
        for (const side of [-1, 1]) {
            b.box(0x7b7e76, 0.22, 0.85, 1.24, cwMidX + side * (cwW * 0.5 + 0.11), 0.16, (STATION_STEPS.startZ + STATION_STEPS.endZ) * 0.5);
        }

        // 6th Station Platform Concrete Deck (x: 27..41, z: 110.3..114.7, top y = 0.52m)
        const stMidX = (SIXTH_STATION.minX + SIXTH_STATION.maxX) * 0.5; // 34.0
        const stMidZ = (SIXTH_STATION.minZ + SIXTH_STATION.maxZ) * 0.5; // 112.5
        const stW = SIXTH_STATION.maxX - SIXTH_STATION.minX;            // 14.0m
        const stD = SIXTH_STATION.maxZ - SIXTH_STATION.minZ;            // 4.4m
        const deckY = SIXTH_STATION.y;                                  // 0.52m

        // Concrete platform top slab + seawall apron + recessed under-slab shadow overhang
        b.box(0xa4a299, stW, 0.26, stD, stMidX, deckY - 0.13, stMidZ);
        b.box(0x6e746e, stW - 0.36, 1.56, stD - 0.36, stMidX, deckY - 1.04, stMidZ);
        // Submerged concrete support buttresses along the water edge
        for (const bx of [28.0, 31.0, 34.0, 37.0, 40.0]) {
            b.box(0x5e6761, 0.55, 1.62, stD - 0.12, bx, deckY - 1.06, stMidZ);
        }

        // Yellow tactile safety warning edge along south boarding side (z = 114.48)
        b.box(0xdfb22c, stW - 0.24, 0.016, 0.28, stMidX, deckY + 0.008, SIXTH_STATION.maxZ - 0.22);
        // Subtle white painted platform line just north of tactile strip
        b.box(0xe6e4dc, stW - 0.24, 0.012, 0.07, stMidX, deckY + 0.006, SIXTH_STATION.maxZ - 0.44);

        // Low north safety curb walls on east/west flanks (leaving step entrance 32.8..35.2 open!)
        b.box(0x7c8078, 5.75, 0.22, 0.20, 29.88, deckY + 0.11, SIXTH_STATION.minZ + 0.10);
        b.box(0x7c8078, 5.75, 0.22, 0.20, 38.12, deckY + 0.11, SIXTH_STATION.minZ + 0.10);

        // Sloped Weathered-Timber Shelter Canopy on Rusted Steel Posts
        const canopyZ = 111.55;
        const postZ = 110.95;
        const rustPost = 0x5c4338;
        const cedarDark = 0x563d2d;
        const cedarMid = 0x73523a;
        const tinRoof = 0x4b5962;

        // 4 slender rusted steel posts with flanged footings & diagonal knee braces
        for (const px of [28.4, 32.2, 35.8, 39.6]) {
            b.box(0x3a3e42, 0.28, 0.10, 0.28, px, deckY + 0.05, postZ);
            b.box(rustPost, 0.14, 2.52, 0.14, px, deckY + 1.26, postZ);
            // Cantilever roof rafters projecting over waiting area
            b.box(cedarDark, 0.11, 0.13, 2.55, px, deckY + 2.66, canopyZ + 0.20, -0.14, 0, 0);
            // Diagonal bracket under front overhang
            b.box(rustPost, 0.07, 0.07, 1.02, px, deckY + 2.26, postZ + 0.45, 0.62, 0, 0);
        }

        // Horizontal roof purlin beams & sloped corrugated weathered timber-tin canopy
        b.box(cedarDark, 12.6, 0.12, 0.12, stMidX, deckY + 2.48, postZ);
        b.box(cedarDark, 12.6, 0.10, 0.10, stMidX, deckY + 2.74, canopyZ + 1.25);
        b.box(tinRoof, 12.8, 0.09, 2.72, stMidX, deckY + 2.76, canopyZ + 0.22, -0.14, 0, 0);
        // Subtle wooden roof fascia trim & corrugated ribs
        b.box(cedarMid, 12.9, 0.14, 0.06, stMidX, deckY + 2.94, canopyZ + 1.56);
        b.box(cedarMid, 12.9, 0.12, 0.06, stMidX, deckY + 2.57, canopyZ - 1.12);
        for (let rx = 28.0; rx <= 40.0; rx += 1.0) {
            b.box(0x3f4c54, 0.05, 0.04, 2.68, rx, deckY + 2.82, canopyZ + 0.22, -0.14, 0, 0);
        }

        // Weathered timber back windbreak panels on east/west shelter bays (step entrance completely open!)
        for (const bx of [30.3, 37.7]) {
            b.box(cedarDark, 3.65, 0.08, 0.08, bx, deckY + 1.98, postZ - 0.08);
            b.box(cedarDark, 3.65, 0.08, 0.08, bx, deckY + 0.72, postZ - 0.08);
            for (let s = -7; s <= 7; s++) {
                b.box(s % 2 === 0 ? cedarMid : 0x674935, 0.20, 1.32, 0.045, bx + s * 0.23, deckY + 1.35, postZ - 0.08);
            }
        }

        // Cozy Wooden Waiting Bench (west bay: x = 30.3, z = 111.55)
        const benchX = 30.3;
        const benchZ = 111.55;
        for (const lx of [-1.05, 0, 1.05]) {
            b.box(0x32373d, 0.09, 0.44, 0.48, benchX + lx, deckY + 0.22, benchZ);
            b.box(0x32373d, 0.07, 0.48, 0.07, benchX + lx, deckY + 0.64, benchZ - 0.22, -0.16, 0, 0);
        }
        // Seat & backrest planks
        for (const sz of [-0.14, 0.0, 0.14]) {
            b.box(0x8e6542, 2.55, 0.055, 0.11, benchX, deckY + 0.46, benchZ + sz);
        }
        for (const by of [0.68, 0.82]) {
            b.box(0x855e3d, 2.55, 0.10, 0.045, benchX, deckY + by, benchZ - 0.24, -0.16, 0, 0);
        }

        // Station Signpost Frame beside west/north entrance (x = 30.8, z = 110.58)
        // Positioned cleanly in front of the west windbreak (z = 110.87) & clear of canopy posts (28.4, 32.2)
        // so 100% of "沼の底 / 6th Station · Ga Số 6" is crisp and unobstructed from the stepping stones!
        const signX = 30.8;
        const signZ = 110.58;
        const signCenterY = deckY + 1.54;
        for (const sx of [-0.88, 0.88]) {
            b.column(0x3a434a, 0.045, 0.05, 2.10, signX + sx, deckY + 1.05, signZ, 8);
        }
        b.box(0x333c44, 1.92, 1.02, 0.08, signX, signCenterY, signZ);

        // Lone Warm Globe Lamp Post at (38.2, 3.2, 112.4) — iconic Spirited Away 6th Station silhouette!
        const lx = SIXTH_STATION_LAMP.x;
        const ly = SIXTH_STATION_LAMP.y;
        const lz = SIXTH_STATION_LAMP.z;
        const postH = ly - deckY - 0.16;
        b.column(0x2d343a, 0.14, 0.19, 0.34, lx, deckY + 0.17, lz, 10);
        b.column(0x394248, 0.055, 0.085, postH, lx, deckY + postH * 0.5 + 0.10, lz, 10);
        // Classic flared vintage enamel shade cap & collar just above the globe
        b.column(0x2a3136, 0.08, 0.32, 0.13, lx, ly + 0.20, lz, 14);
        b.column(0x3a4248, 0.10, 0.11, 0.08, lx, ly - 0.21, lz, 10);
        // Frosted milk-glass globe shell (illuminated day & night by the core+aura Points halo below)
        b.put(new THREE.SphereGeometry(0.185, 14, 10), 0xfff3d4, lx, ly, lz);

        b.finish();

        // Draw Call 2: Crisp Bilingual Enamel Station Sign ("沼の底 / 6th Station · Ga Số 6")
        const signTex = createStationSignTexture();
        const signMat = new THREE.MeshStandardMaterial({
            map: signTex,
            roughness: 0.42,
            metalness: 0.08
        });
        const signGeo = new THREE.PlaneGeometry(1.80, 0.90);
        // Front & back sign faces merged into 1 single BufferGeometry -> 1 draw call!
        const frontFace = signGeo.clone();
        frontFace.translate(signX, signCenterY, signZ + 0.046);
        const backFace = signGeo.clone();
        backFace.rotateY(Math.PI);
        backFace.translate(signX, signCenterY, signZ - 0.046);
        signGeo.dispose();

        const mergedSignGeo = new THREE.BufferGeometry();
        const fPos = frontFace.attributes.position.array;
        const bPos = backFace.attributes.position.array;
        const posArr = new Float32Array(fPos.length + bPos.length);
        posArr.set(fPos, 0);
        posArr.set(bPos, fPos.length);
        const fNorm = frontFace.attributes.normal.array;
        const bNorm = backFace.attributes.normal.array;
        const normArr = new Float32Array(fNorm.length + bNorm.length);
        normArr.set(fNorm, 0);
        normArr.set(bNorm, fNorm.length);
        const fUv = frontFace.attributes.uv.array;
        const bUv = backFace.attributes.uv.array;
        const uvArr = new Float32Array(fUv.length + bUv.length);
        uvArr.set(fUv, 0);
        uvArr.set(bUv, fUv.length);
        const vCountFront = frontFace.attributes.position.count;
        const fIdx = frontFace.index.array;
        const bIdx = backFace.index.array;
        const idxArr = new Uint16Array(fIdx.length + bIdx.length);
        idxArr.set(fIdx, 0);
        for (let i = 0; i < bIdx.length; i++) idxArr[fIdx.length + i] = bIdx[i] + vCountFront;
        frontFace.dispose();
        backFace.dispose();

        mergedSignGeo.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
        mergedSignGeo.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
        mergedSignGeo.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
        mergedSignGeo.setIndex(new THREE.BufferAttribute(idxArr, 1));
        mergedSignGeo.computeBoundingSphere();

        const signMesh = new THREE.Mesh(mergedSignGeo, signMat);
        signMesh.name = 'SixthStation_Sign';
        signMesh.matrixAutoUpdate = false;
        signMesh.updateMatrix();
        stationGroup.add(signMesh);

        // Draw Call 3: Warm Amber Globe Lamp Core + Soft Twilight Halo (1 Points draw call)
        const haloGeo = new THREE.BufferGeometry();
        haloGeo.setAttribute(
            'position',
            new THREE.Float32BufferAttribute([
                lx, ly, lz,
                stMidX, deckY + 2.52, canopyZ + 0.15
            ], 3)
        );
        const haloMat = new THREE.PointsMaterial({
            color: 0xffbf66,
            size: 3.1,
            transparent: true,
            opacity: 0.62,
            depthWrite: false,
            blending: THREE.AdditiveBlending
        });
        haloMat.onBeforeCompile = (shader) => {
            shader.fragmentShader = shader.fragmentShader.replace(
                '#include <map_particle_fragment>',
                `
                float d = length(gl_PointCoord - 0.5) * 2.0;
                float core = smoothstep(0.24, 0.10, d);
                float aura = pow(max(0.0, 1.0 - d), 2.8) * 0.68;
                diffuseColor.a *= clamp(core + aura, 0.0, 1.0);
                `
            );
        };
        this.stationHaloPoints = new THREE.Points(haloGeo, haloMat);
        this.stationHaloPoints.name = 'SixthStation_Halo';
        this.stationHaloPoints.matrixAutoUpdate = false;
        this.stationHaloPoints.updateMatrix();
        stationGroup.add(this.stationHaloPoints);

        this.group.add(stationGroup);
    }

    /**
     * 4. Animated 2-Car Twilight Train (25.8m long, 2.5m wide, z = 116.5) — 3 Draw Calls
     *    Classic Spirited Away vintage crimson-and-cream electric cars with brass trim,
     *    roof pantograph, warm glowing amber cabin windows, headlight beam, and V-wake water spray!
     */
    buildTwilightTrain() {
        this.trainGroup = new THREE.Group();
        this.trainGroup.name = 'TwilightSeaTrain';
        this.trainGroup.position.set(UMIHARA_RAIL.minX, 0, TRAIN_SPECS.z);

        const builder = createCraftBuilder(this.trainGroup, weatheredConcrete(), {
            roughness: 0.46,
            metalness: 0.22,
            uvScale: 3.2,
            name: 'TwilightTrain',
            cameraSolid: false
        });

        const crimson = 0x8f282a;
        const crimsonDark = 0x671c1e;
        const cream = 0xf2e7cf;
        const brass = 0xcfa050;
        const roofSlate = 0x4b545c;
        const bogieIron = 0x262b30;
        const warmWindow = 0xffca6b;
        const warmHeadlight = 0xfff3cc;
        const tailRuby = 0xe83028;

        const carLen = TRAIN_SPECS.carLength; // 12.6m
        const carW = TRAIN_SPECS.width;       // 2.5m
        const carCenters = [-6.6, 6.6];       // Total span = 25.8m (-12.9 .. +12.9)

        for (let ci = 0; ci < carCenters.length; ci++) {
            const cx = carCenters[ci];
            const isFrontCar = ci === 1; // Travelling East (+X)

            // Undercarriage chassis frame & twin wheel bogies down to railTopY (-0.34m)
            builder.box(bogieIron, carLen - 0.5, 0.34, carW - 0.36, cx, 0.24, 0);
            for (const bx of [cx - 3.9, cx + 3.9]) {
                builder.box(0x1f2328, 2.25, 0.32, 1.56, bx, -0.02, 0);
                for (const wx of [-0.68, 0.68]) {
                    for (const wz of [-0.55, 0.55]) {
                        builder.column(0x3a4148, 0.29, 0.29, 0.11, bx + wx, -0.06, wz, 12, Math.PI * 0.5);
                    }
                }
            }

            // Lower vintage crimson skirt & car body (y = 0.42..1.66m)
            builder.box(crimsonDark, carLen, 0.22, carW - 0.04, cx, 0.52, 0);
            builder.box(crimson, carLen, 1.04, carW, cx, 1.15, 0);

            // Signature brass waist-belt trim stripe around car
            builder.box(brass, carLen + 0.04, 0.075, carW + 0.04, cx, 1.69, 0);

            // Upper vintage cream window belt — hollowed with real side pillars + INTERIOR CABIN DEPTH!
            // Interior slat floor, crimson-velvet longitudinal benches, brass grab poles, warm dome ceiling lamps
            builder.box(0x3d2c22, carLen - 0.16, 0.08, carW - 0.18, cx, 0.56, 0);
            builder.box(0x6b4d38, carLen - 0.24, 0.08, carW - 0.24, cx, 2.90, 0);
            for (const bSide of [-1, 1]) {
                builder.box(0x88242a, carLen - 1.4, 0.34, 0.44, cx, 0.88, bSide * (carW * 0.5 - 0.34));
                builder.box(0x6c1a20, carLen - 1.4, 0.38, 0.08, cx, 1.24, bSide * (carW * 0.5 - 0.14));
                // Brass vertical grab poles & overhead hand-strap rail inside cabin
                builder.box(brass, carLen - 1.8, 0.032, 0.032, cx, 2.38, bSide * 0.48);
                for (const px of [-4.2, -1.2, 1.2, 4.2]) {
                    builder.column(brass, 0.018, 0.018, 2.28, cx + px, 1.72, bSide * 0.48, 6);
                }
            }
            // Warm glowing overhead interior dome lamps illuminating cabin from within!
            for (const lx of [-4.2, -1.4, 1.4, 4.2]) {
                builder.box(warmWindow, 0.55, 0.06, 0.26, cx + lx, 2.83, 0, 0, 0, 0, true);
            }
            // Solid cream corner/window piers & upper header band (leaves clear window sightlines!)
            for (const side of [-1, 1]) {
                const pz = side * (carW * 0.5 - 0.055);
                builder.box(cream, carLen, 0.18, 0.11, cx, 1.81, pz);
                builder.box(cream, carLen, 0.16, 0.11, cx, 2.86, pz);
                for (const pillarX of [-5.88, -4.22, -2.85, -1.45, 0.0, 1.45, 2.85, 4.22, 5.88]) {
                    const pw = Math.abs(pillarX) > 5.5 ? 0.84 : 0.28;
                    builder.box(cream, pw, 0.90, 0.11, cx + pillarX, 2.34, pz);
                }
            }

            // Crimson upper cornice band + arched multi-tier roof (y = 2.94..3.58m)
            builder.box(crimson, carLen + 0.02, 0.16, carW + 0.02, cx, 3.01, 0);
            builder.box(roofSlate, carLen - 0.18, 0.24, carW - 0.18, cx, 3.21, 0);
            builder.box(0x57616a, carLen - 0.48, 0.18, carW - 0.66, cx, 3.40, 0);
            builder.box(0x636e78, carLen - 0.80, 0.10, carW - 1.25, cx, 3.53, 0);

            // Rooftop retro ventilators
            for (const vx of [-4.2, -1.6, 1.6, 4.2]) {
                builder.box(0x3f474f, 0.62, 0.16, 0.56, cx + vx, 3.63, 0);
            }

            // Side passenger doors (2 double-leaf sliding doors per side) & 6 warm glowing amber windows per side
            for (const side of [-1, 1]) {
                const wz = side * (carW * 0.5 + 0.015);
                // 6 panoramic cabin window frames (glass panes added to translucent TwilightTrain_Glass batch!)
                const winXs = [-4.9, -3.55, -0.75, 0.75, 3.55, 4.9];
                for (const wx of winXs) {
                    // Crisp brass window sill & top/side mullions framing the open interior view
                    builder.box(brass, 1.16, 0.055, 0.075, cx + wx, 1.90, wz);
                    builder.box(brass, 1.16, 0.045, 0.075, cx + wx, 2.78, wz);
                    builder.box(0x5b3b28, 0.04, 0.86, 0.06, cx + wx, 2.34, wz + side * 0.015);
                }

                // 2 recessed vintage sliding doors with tall glowing door windows
                for (const dx of [-2.15, 2.15]) {
                    builder.box(crimsonDark, 1.16, 2.18, 0.05, cx + dx, 1.64, wz - side * 0.01);
                    builder.box(warmWindow, 0.42, 0.78, 0.04, cx + dx - 0.25, 2.32, wz + side * 0.006, 0, 0, 0, true);
                    builder.box(warmWindow, 0.42, 0.78, 0.04, cx + dx + 0.25, 2.32, wz + side * 0.006, 0, 0, 0, true);
                    builder.box(brass, 0.04, 2.18, 0.07, cx + dx, 1.64, wz + side * 0.01);
                }
            }

            // Front / Rear driver cab details on outer noses (x = +12.9 front, x = -12.9 rear)
            const noseSign = isFrontCar ? 1 : -1;
            const noseX = cx + noseSign * (carLen * 0.5 + 0.02);
            // Center cab pass-through door & twin glowing cab windows
            builder.box(crimsonDark, 0.08, 2.24, 0.72, noseX, 1.66, 0);
            for (const czOff of [-0.74, 0.74]) {
                builder.box(warmWindow, 0.06, 0.76, 0.56, noseX + noseSign * 0.01, 2.36, czOff, 0, 0, 0, true);
                builder.box(brass, 0.09, 0.82, 0.05, noseX + noseSign * 0.02, 2.36, czOff + 0.30);
                builder.box(brass, 0.09, 0.82, 0.05, noseX + noseSign * 0.02, 2.36, czOff - 0.30);
            }
            // Center upper destination window
            builder.box(warmWindow, 0.06, 0.62, 0.48, noseX + noseSign * 0.02, 2.38, 0, 0, 0, 0, true);
            // Iconic central roof-mounted brass headlight housing
            builder.column(brass, 0.20, 0.22, 0.32, noseX - noseSign * 0.04, 3.24, 0, 12, 0, 0, Math.PI * 0.5);
            builder.column(
                isFrontCar ? warmHeadlight : tailRuby,
                0.15,
                0.15,
                0.08,
                noseX + noseSign * 0.12,
                3.24,
                0,
                12,
                0,
                0,
                Math.PI * 0.5,
                true
            );
            // Lower twin ruby marker lamps & cowcatcher bumper
            for (const mz of [-0.88, 0.88]) {
                builder.column(
                    isFrontCar ? 0xffbb55 : tailRuby,
                    0.075,
                    0.075,
                    0.07,
                    noseX + noseSign * 0.03,
                    0.96,
                    mz,
                    10,
                    0,
                    0,
                    Math.PI * 0.5,
                    true
                );
            }
            builder.box(bogieIron, 0.24, 0.28, carW - 0.16, noseX + noseSign * 0.08, 0.42, 0);

            // Roof Diamond Pantograph on front car reaching smoothly up to contact wire (y = 5.42m)
            if (isFrontCar) {
                const panX = cx - 2.6;
                const panBaseY = 3.58;
                const panTopY = 5.40;
                const panMidY = (panBaseY + panTopY) * 0.5;
                // Insulator base frame
                builder.box(bogieIron, 1.35, 0.10, 1.15, panX, panBaseY + 0.05, 0);
                // Diamond scissor arms
                for (const pz of [-0.42, 0.42]) {
                    builder.box(0x525b63, 0.045, 1.24, 0.045, panX - 0.34, panBaseY + 0.52, pz, 0, 0, 0.58);
                    builder.box(0x525b63, 0.045, 1.24, 0.045, panX + 0.34, panBaseY + 0.52, pz, 0, 0, -0.58);
                    builder.box(0x525b63, 0.045, 1.24, 0.045, panX - 0.34, panMidY + 0.46, pz, 0, 0, -0.58);
                    builder.box(0x525b63, 0.045, 1.24, 0.045, panX + 0.34, panMidY + 0.46, pz, 0, 0, 0.58);
                }
                // Copper collector shoe gliding under the overhead wire
                builder.box(brass, 0.22, 0.06, 1.48, panX, panTopY, 0);
            }
        }

        // Flexible accordion gangway bellows joining the two cars at x = 0
        builder.box(0x322b29, TRAIN_SPECS.carGap + 0.18, 2.38, 1.62, 0, 1.72, 0);
        for (let r = -2; r <= 2; r++) {
            builder.box(0x24201f, 0.08, 2.44, 1.70, r * 0.13, 1.72, 0);
        }

        const trainMeshes = builder.finish();
        // Allow dynamic movement of the parent trainGroup (child meshes stay local-static!)
        this.trainLightMesh = trainMeshes.lightMesh;

        // Translucent warm amber-tinted cabin glass panes (1 draw call -> see straight into the lit interior!)
        const glassMat = new THREE.MeshStandardMaterial({
            color: 0xffe4ad,
            emissive: 0xffba5c,
            emissiveIntensity: 0.35,
            transparent: true,
            opacity: 0.34,
            roughness: 0.14,
            metalness: 0.08,
            depthWrite: false,
            side: THREE.DoubleSide
        });
        const glassGeo = new THREE.PlaneGeometry(1.08, 0.84);
        // Merge panes into 1 single draw call via InstancedMesh
        const glassInst = new THREE.InstancedMesh(glassGeo, glassMat, carCenters.length * 2 * 6);
        glassInst.name = 'TwilightTrain_Glass';
        glassInst.userData.isDynamic = true;
        const gMat = new THREE.Matrix4();
        let gIdx = 0;
        for (const cx of carCenters) {
            for (const side of [-1, 1]) {
                const gz = side * (carW * 0.5 + 0.008);
                for (const wx of [-4.9, -3.55, -0.75, 0.75, 3.55, 4.9]) {
                    gMat.makeTranslation(cx + wx, 2.34, gz);
                    glassInst.setMatrixAt(gIdx++, gMat);
                }
            }
        }
        glassInst.instanceMatrix.needsUpdate = true;
        this.trainGlassMesh = glassInst;
        this.trainGroup.add(glassInst);

        // Draw Call 3: Animated Translucent V-Wake Water Spray Planes (y = -0.24m) + Soft Headlight Beam
        const wakeParts = [];
        const addWakePart = (geo, kindVal) => {
            const g = geo.index ? geo.toNonIndexed() : geo;
            if (geo.index) geo.dispose();
            if (!g.attributes.normal) {
                g.computeVertexNormals();
            }
            const count = g.attributes.position.count;
            const kinds = new Float32Array(count);
            kinds.fill(kindVal);
            g.setAttribute('aKind', new THREE.BufferAttribute(kinds, 1));
            // Keep position, normal, uv, aKind
            for (const attr of Object.keys(g.attributes)) {
                if (attr !== 'position' && attr !== 'normal' && attr !== 'uv' && attr !== 'aKind') {
                    g.deleteAttribute(attr);
                }
            }
            wakeParts.push(g);
        };

        // Twin angled V-wake spray planes trailing from eastbound bow (+13.1m) past stern (-16.5m)
        const wakeLen = 30.0;
        const wakeWidth = 3.8;
        for (const side of [-1, 1]) {
            const p = new THREE.PlaneGeometry(wakeLen, wakeWidth, 16, 4);
            // Remap plane into horizontal water plane at y = -0.24m with uv.x = 0 at bow (+13.1), 1 at stern (-16.9)
            const pos = p.attributes.position;
            const uv = p.attributes.uv;
            for (let i = 0; i < pos.count; i++) {
                const u = 1.0 - uv.getX(i); // 0 at bow -> 1 at stern
                const v = uv.getY(i);       // 0 near hull -> 1 outer V-crest
                const worldX = 13.1 - u * wakeLen;
                const spread = 1.15 + v * (1.2 + u * 4.4);
                const worldZ = side * spread;
                pos.setXYZ(i, worldX, -0.24 + (1 - v) * 0.03, worldZ);
                uv.setXY(i, u, v);
            }
            p.computeVertexNormals();
            addWakePart(p, 0.0);
        }

        // Soft translucent headlight beam frustum pivoted around the front roof lens (+13.06, 3.24, 0)
        // vUv.y = 1.0 at narrow lens apex (r=0.15m) -> 0.0 at wide far end (r=1.55m, y >= +0.81m above sea)
        const beamLen = 11.0;
        const coneGeo = new THREE.CylinderGeometry(0.15, 1.55, beamLen, 18, 1, true);
        coneGeo.translate(0, -beamLen * 0.5, 0); // Apex at local origin (0,0,0)
        coneGeo.rotateZ(Math.PI * 0.5);          // Project forward along +X
        coneGeo.rotateZ(-0.08);                  // Gentle -4.6 deg downward pitch around lens apex
        coneGeo.translate(13.06, 3.24, 0);       // Seat directly on headlight lens
        addWakePart(coneGeo, 1.0);

        // Merge wake + headlight beam into 1 single BufferGeometry (1 draw call)
        let totalVerts = 0;
        for (const g of wakeParts) totalVerts += g.attributes.position.count;
        const wPos = new Float32Array(totalVerts * 3);
        const wNorm = new Float32Array(totalVerts * 3);
        const wUv = new Float32Array(totalVerts * 2);
        const wKind = new Float32Array(totalVerts);
        let offset = 0;
        for (const g of wakeParts) {
            const c = g.attributes.position.count;
            wPos.set(g.attributes.position.array, offset * 3);
            wNorm.set(g.attributes.normal.array, offset * 3);
            wUv.set(g.attributes.uv.array, offset * 2);
            wKind.set(g.attributes.aKind.array, offset);
            offset += c;
            g.dispose();
        }
        const mergedWakeGeo = new THREE.BufferGeometry();
        mergedWakeGeo.setAttribute('position', new THREE.BufferAttribute(wPos, 3));
        mergedWakeGeo.setAttribute('normal', new THREE.BufferAttribute(wNorm, 3));
        mergedWakeGeo.setAttribute('uv', new THREE.BufferAttribute(wUv, 2));
        mergedWakeGeo.setAttribute('aKind', new THREE.BufferAttribute(wKind, 1));
        mergedWakeGeo.computeBoundingSphere();

        this.trainWakeMaterial = createTrainWakeAndHeadlightMaterial();
        const wakeMesh = new THREE.Mesh(mergedWakeGeo, this.trainWakeMaterial);
        wakeMesh.name = 'TwilightTrain_Wake';
        wakeMesh.renderOrder = 12;
        this.trainGroup.add(wakeMesh);

        this.group.add(this.trainGroup);
    }

    _applyTrainAndFumikiriState(state, nightFactor) {
        // 1. Update animated Fumikiri barrier arms (0° upright -> -88° horizontal across road)
        if (this.barrierInstanced) {
            for (let i = 0; i < this.barrierPivots.length; i++) {
                const piv = this.barrierPivots[i];
                // West post arm lowers clockwise (-Z) toward +X; East post lowers counter-clockwise (+Z) toward -X
                const rotZ = piv.dir > 0 ? state.barrierAngle : -state.barrierAngle;
                this._euler.set(0, 0, rotZ);
                this._quat.setFromEuler(this._euler);
                this._pos.set(piv.x, piv.y, piv.z);
                this._mat4.compose(this._pos, this._quat, this._scale);
                this.barrierInstanced.setMatrixAt(i, this._mat4);
            }
            this.barrierInstanced.instanceMatrix.needsUpdate = true;
        }

        // 2. Update alternating red Fumikiri warning lamps only when state flips
        if (
            this.lampInstanced &&
            (state.flashOn !== this._lastFlashOn || state.warningActive !== this._lastWarningActive)
        ) {
            const meta = this.lampInstanced.userData.lampMeta || [];
            for (let i = 0; i < meta.length; i++) {
                const lit = state.warningActive && ((meta[i].pairIndex === 0) === state.flashOn);
                this._tmpColor.setHex(lit ? 0xff281c : 0x3b1214);
                this.lampInstanced.setColorAt(i, this._tmpColor);
            }
            if (this.lampInstanced.instanceColor) {
                this.lampInstanced.instanceColor.needsUpdate = true;
            }
            this._lastFlashOn = state.flashOn;
            this._lastWarningActive = state.warningActive;
        }

        // 3. Update 2-Car Twilight Train transform, visibility, warm interior glow & V-wake spray
        if (this.trainGroup) {
            this.trainGroup.visible = state.visible;
            this.trainGroup.position.x = state.x;
        }

        if (this.trainLightMesh?.material) {
            // Brighter golden cabin window glow during twilight/night hours
            const glowBoost = 0.72 + 0.36 * nightFactor;
            this.trainLightMesh.material.color.setRGB(glowBoost, glowBoost * 0.96, glowBoost * 0.86);
        }

        if (this.trainWakeMaterial) {
            this.trainWakeMaterial.uniforms.uTime.value = this.elapsed;
            this.trainWakeMaterial.uniforms.uSpeedNorm.value = Math.min(1.0, state.speed / 8.5);
            this.trainWakeMaterial.uniforms.uNightFactor.value = nightFactor;
        }

        if (this.stationHaloPoints?.material) {
            const shimmer = 0.94 + 0.06 * Math.sin(this.elapsed * 2.1);
            this.stationHaloPoints.material.opacity = (0.34 + 0.44 * nightFactor) * shimmer;
        }
    }

    /**
     * Gentle distance-attenuated (< 38m) WebAudio Kamakura Fumikiri "kan-kan" bell (720 Hz + 845 Hz).
     * Never creates new AudioContexts and never spams when audio is locked or muted.
     */
    _maybePlayKanKanBell(state, playerPos) {
        if (typeof window === 'undefined' || !state.warningActive || !playerPos) return;

        const dist = Math.hypot(playerPos.x - FUMIKIRI_CROSSING.x, playerPos.z - FUMIKIRI_CROSSING.z);
        if (dist >= 38.0) return;

        const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
        if (nowMs < this._nextBellAt) return;
        this._nextBellAt = nowMs + 740;

        if (window.soundSettingsManager?.muted) return;
        const audioMgr = window.audioContextManager;
        if (audioMgr && typeof audioMgr.isUnlocked === 'function' && !audioMgr.isUnlocked()) return;

        const ctx = audioMgr?.getContext?.() || (typeof window.getSharedAudioContext === 'function' ? window.getSharedAudioContext() : null);
        if (!ctx || ctx.state !== 'running') return;

        try {
            const att = Math.pow(1 - dist / 38.0, 2);
            const masterVol = typeof window.soundSettingsManager?.masterVolume === 'number'
                ? window.soundSettingsManager.masterVolume
                : 1.0;
            const baseGain = 0.055 * att * Math.max(0, Math.min(1, masterVol));
            if (baseGain < 0.0008) return;

            const t0 = ctx.currentTime;
            for (const [freq, weight, dur] of [[720, 1.0, 0.36], [845, 0.78, 0.34], [1565, 0.16, 0.18]]) {
                const osc = ctx.createOscillator();
                const g = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, t0);
                g.gain.setValueAtTime(0.0001, t0);
                g.gain.linearRampToValueAtTime(baseGain * weight, t0 + 0.008);
                g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
                osc.connect(g).connect(ctx.destination);
                osc.start(t0);
                osc.stop(t0 + dur + 0.03);
            }
        } catch {
            // Silent fallback when browser blocks audio
        }
    }

    update(delta, timeOfDay = 18.0, playerPos = null, game = null) {
        const dt = Math.min(Math.max(delta || 0, 0), 0.1);
        this.elapsed = (this.elapsed + dt) % 36000;

        const state = sampleTrainState(this.elapsed);
        this._currentState = state;

        // Twilight/dusk/night boost (richest around 17:00..06:30)
        const isDuskOrNight = timeOfDay < 6.5 || timeOfDay >= 17.0;
        const nightFactor = isDuskOrNight
            ? (timeOfDay >= 17.0 && timeOfDay < 18.5 ? 0.55 + ((timeOfDay - 17.0) / 1.5) * 0.45 : 1.0)
            : 0.25;

        this._applyTrainAndFumikiriState(state, nightFactor);
        this._maybePlayKanKanBell(state, playerPos || game?.player?.position || null);

        // Scenic Twilight Train Ride synchronization
        if (this.isRidingTrain) {
            const activeGame = game || this._ridingGame;
            if (state.phase === 'departing') {
                this._hasDepartedSinceBoard = true;
            }
            if (state.phase === 'hidden' || (this._hasDepartedSinceBoard && state.phase === 'stopped')) {
                this.exitTrain(activeGame, 'loop_complete');
                return;
            }
            if (activeGame?.player) {
                // Seat avatar calmly inside Car 1 beside the panoramic sunset sea window
                activeGame.player.position.set(
                    state.x + 2.6,
                    TRAIN_SPECS.floorY + 0.24,
                    TRAIN_SPECS.z - 0.12
                );
                activeGame.player.rotation.y = 0; // Facing south toward the endless twilight ocean
                activeGame.isGrounded = true;
                activeGame.verticalVelocity = 0;
                if (activeGame.playerContactShadow) {
                    activeGame.playerContactShadow.visible = false;
                }
            }
        }
    }

    /**
     * Proximity interaction prompt for boarding / waiting at 6th Station or stepping off while riding.
     * Never registers a new InteractionManager anchor (preserves 42-anchor test invariant!).
     */
    getNearbyPrompt(playerPos) {
        const state = this._currentState || sampleTrainState(this.elapsed);

        if (this.isRidingTrain) {
            const label = lang('Xuống Ga Số 6', 'Step off at 6th Station');
            return {
                id: 'umihara_train_exit',
                key: 'E',
                label,
                text: `[E] ${label}`,
                pos: {
                    x: state.x + 2.6,
                    y: TRAIN_SPECS.floorY + 1.65,
                    z: TRAIN_SPECS.z
                },
                trigger: (game) => this.exitTrain(game)
            };
        }

        if (!playerPos) return null;
        const onPlatform = isOnSixthStation(playerPos.x, playerPos.z) ||
            (playerPos.x >= SIXTH_STATION.minX - 0.6 &&
                playerPos.x <= SIXTH_STATION.maxX + 0.6 &&
                playerPos.z >= SIXTH_STATION.minZ - 0.4 &&
                playerPos.z <= SIXTH_STATION.maxZ + 0.8);
        if (!onPlatform) return null;

        if (state.phase === 'stopped') {
            const label = lang('Lên Chuyến Tàu Hoàng Hôn', 'Board Twilight Sea Train');
            return {
                id: 'umihara_train_board',
                key: 'E',
                label,
                text: `[E] ${label}`,
                pos: { x: SIXTH_STATION.stopX, y: SIXTH_STATION.y + 1.5, z: SIXTH_STATION.maxZ },
                trigger: (game) => this.interact(game)
            };
        }

        // When waiting on 6th Station near the bench/canopy while train is en route, offer quick-summon
        const distCenter = Math.hypot(playerPos.x - SIXTH_STATION.stopX, playerPos.z - 112.5);
        if (distCenter <= 5.2) {
            const cycleT = ((this.elapsed % TRAIN_CYCLE.total) + TRAIN_CYCLE.total) % TRAIN_CYCLE.total;
            const secsUntilStop = cycleT < TRAIN_CYCLE.arriveEnd
                ? Math.ceil(TRAIN_CYCLE.arriveEnd - cycleT)
                : Math.ceil(TRAIN_CYCLE.total - cycleT + TRAIN_CYCLE.arriveEnd);
            const label = lang(
                `Chờ Chuyến Tàu Hoàng Hôn (${secsUntilStop}s)`,
                `Wait for Twilight Sea Train (${secsUntilStop}s)`
            );
            return {
                id: 'umihara_train_wait',
                key: 'E',
                label,
                text: `[E] ${label}`,
                pos: { x: SIXTH_STATION.stopX, y: SIXTH_STATION.y + 1.45, z: 112.5 },
                trigger: (game) => this.interact(game)
            };
        }

        return null;
    }

    actionAt(playerPos) {
        return this.getNearbyPrompt(playerPos);
    }

    interact(game = null) {
        if (this.isRidingTrain) {
            return this.exitTrain(game);
        }

        const state = this._currentState || sampleTrainState(this.elapsed);
        if (state.phase !== 'stopped') {
            // Gently cue the train onto final approach (3.5s away) so waiting passengers board without idle delay
            const cycleBase = Math.floor(this.elapsed / TRAIN_CYCLE.total) * TRAIN_CYCLE.total;
            this.elapsed = cycleBase + (TRAIN_CYCLE.arriveEnd - 3.5);
            this._currentState = sampleTrainState(this.elapsed);
            if (typeof game?.onToast === 'function') {
                game.onToast(
                    lang(
                        'Chuyến Tàu Hoàng Hôn đang lướt sóng tiến vào Ga Số 6...',
                        'The Twilight Sea Train is gliding across the sea into 6th Station...'
                    ),
                    'info'
                );
            }
            return true;
        }

        // Board the stopped Twilight Sea Train at 6th Station
        if (game?.isCycling && typeof game.setCycling === 'function') {
            game.setCycling(false);
        }
        if (game?.isSitting && typeof game.standUp === 'function') {
            game.standUp();
        }
        if (typeof game?.clearPlayerInput === 'function') {
            game.clearPlayerInput();
        }

        this.isRidingTrain = true;
        this._ridingGame = game;
        this._hasDepartedSinceBoard = false;

        if (game?.player) {
            game.player.position.set(
                state.x + 2.6,
                TRAIN_SPECS.floorY + 0.24,
                TRAIN_SPECS.z - 0.12
            );
            game.player.rotation.y = 0;
            game.isGrounded = true;
            game.verticalVelocity = 0;
        }
        if (game?.retargeter?.setAnimation) {
            game.retargeter.setAnimation('SitIdle');
        }
        if (game?.targetCameraRotation) {
            this._savedCameraState = {
                yaw: game.targetCameraRotation.yaw,
                pitch: game.targetCameraRotation.pitch,
                dist: game.targetCameraDistance
            };
            // Frame a scenic side-quarter twilight view across the mirror sea & glowing train
            game.targetCameraRotation.yaw = 0.55;
            game.targetCameraRotation.pitch = 0.14;
            if (typeof game.targetCameraDistance === 'number') {
                game.targetCameraDistance = 6.6;
            }
        }

        this._attachEscapeExit();

        if (typeof game?.onToast === 'function') {
            game.onToast(
                lang(
                    'Đã lên Chuyến Tàu Hoàng Hôn — nhấn [E] hoặc [Esc] để xuống Ga Số 6.',
                    'Boarded the Twilight Sea Train — press [E] or [Esc] to step off at 6th Station.'
                ),
                'info'
            );
        }
        return true;
    }

    exitTrain(game = null, reason = 'manual') {
        if (!this.isRidingTrain) return false;
        const g = game || this._ridingGame;

        this.isRidingTrain = false;
        this._ridingGame = null;
        this._hasDepartedSinceBoard = false;
        this._detachEscapeExit();

        if (g?.player) {
            g.player.position.set(
                SIXTH_STATION_DISEMBARK.x,
                SIXTH_STATION_DISEMBARK.y,
                SIXTH_STATION_DISEMBARK.z
            );
            g.player.rotation.y = Math.PI;
            g.isGrounded = true;
            g.verticalVelocity = 0;
            g.isSitting = false;
            g.isCinematicCamera = false;
            if (typeof g.clearPlayerInput === 'function') {
                g.clearPlayerInput();
            }
            if (typeof g.retargeter?.setAnimation === 'function') {
                g.retargeter.setAnimation('Idle');
            }
            if (this._savedCameraState && g.targetCameraRotation) {
                g.targetCameraRotation.yaw = this._savedCameraState.yaw;
                g.targetCameraRotation.pitch = this._savedCameraState.pitch;
                if (typeof this._savedCameraState.dist === 'number') {
                    g.targetCameraDistance = this._savedCameraState.dist;
                }
            }
            if (typeof g.updatePlayerContactShadow === 'function') {
                g.updatePlayerContactShadow(0);
            }
        }
        this._savedCameraState = null;

        if (typeof g?.onToast === 'function') {
            const msg = reason === 'loop_complete'
                ? lang(
                    'Chuyến tàu hoàng hôn đã đưa bạn trở lại Ga Số 6 (沼の底).',
                    'The Twilight Sea Train returned you safely to 6th Station (Numa no Soko).'
                )
                : lang(
                    'Đã xuống Ga Số 6 (沼の底).',
                    'Stepped off at 6th Station (Numa no Soko).'
                );
            g.onToast(msg, 'info');
        }
        return true;
    }

    _attachEscapeExit() {
        if (typeof window === 'undefined' || this._escHandler) return;
        this._escHandler = (e) => {
            if (e.code === 'Escape' && this.isRidingTrain) {
                e.preventDefault();
                this.exitTrain(this._ridingGame, 'manual');
            }
        };
        window.addEventListener('keydown', this._escHandler);
    }

    _detachEscapeExit() {
        if (typeof window === 'undefined' || !this._escHandler) return;
        window.removeEventListener('keydown', this._escHandler);
        this._escHandler = null;
    }
}
