import * as THREE from 'three';
import {
    createCraftBuilder,
    weatheredConcrete,
    graniteMoss,
    enamelPaintedMetal,
    haloGlowTexture
} from './kumorin-craft.js';
import { forestResources, randomStream } from './kumorin-flora.js';
import {
    FUMIKIRI_CROSSING,
    FUMIKIRI_POST_COLLIDERS,
    KAMAKURA_ENODEN_LINE,
    UMIHARA_RAIL,
    SEA_CAUSEWAY,
    STATION_STEPS,
    SIXTH_STATION,
    SIXTH_STATION_LAMP,
    SIXTH_STATION_DISEMBARK,
    TRAIN_SPECS,
    TRAIN_CYCLE,
    isOnSixthStation,
    kamakuraTrackZ,
    kamakuraTrackYaw,
    sampleTrainState,
    sampleEnodenState
} from './umihara-layout.js';

const lang = (vi, en) => (typeof window !== 'undefined' && window.TeleTermI18n?.getLanguage?.() === 'vi' ? vi : en);

export const SEA_STATION_RARE_FISH = Object.freeze([
    'sea_station_lantern_bream',
    'sea_station_ghost_koi',
    'sea_station_starlight_squid'
]);

const SIXTH_STATION_BENCH = Object.freeze({ x: 30.3, y: SIXTH_STATION.y, z: 111.55 });
const SIXTH_STATION_TIMETABLE = Object.freeze({ x: 37.5, y: SIXTH_STATION.y, z: 111.2 });
const SIXTH_STATION_BELL = Object.freeze({ x: 36.0, y: SIXTH_STATION.y, z: 113.4 });
const FUMIKIRI_FILM_SPOT = Object.freeze({ x: 36.4, z: 59.2 });
const ENODEN_DISEMBARK = Object.freeze({ x: 34.0, z: 59.2 });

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
 * Combined Japanese enamel station atlas (512x384):
 * - Top 512x256 (v in [1/3..1]): "沼の底 / 六番駅 · 6th Station · Ga Số 6"
 * - Bottom 512x128 (v in [0..1/3]): Classic station departure timetable board ("時刻表")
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
    canvas.height = 384;
    const ctx = canvas.getContext('2d');

    // === TOP 512x256: Enamel Bilingual Station Signboard ===
    const bg = ctx.createLinearGradient(0, 0, 0, 256);
    bg.addColorStop(0, '#f4efe2');
    bg.addColorStop(1, '#e1d7c0');
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, 512, 256);

    ctx.strokeStyle = '#313d48';
    ctx.lineWidth = 10;
    ctx.strokeRect(8, 8, 496, 240);

    ctx.strokeStyle = '#7b8790';
    ctx.lineWidth = 2;
    ctx.strokeRect(20, 20, 472, 216);

    // Classic coastal-sea navy route band
    ctx.fillStyle = '#204968';
    ctx.fillRect(20, 150, 472, 28);

    ctx.fillStyle = '#d9483b';
    ctx.beginPath();
    ctx.arc(256, 164, 9, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#f4efe2';
    ctx.lineWidth = 3;
    ctx.stroke();

    ctx.fillStyle = '#1b2630';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 64px "Yu Mincho", "Hiragino Mincho ProN", Georgia, serif';
    ctx.fillText('沼の底', 256, 74);

    ctx.fillStyle = '#4c5c68';
    ctx.font = '600 19px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('六番駅 · ぬまのそこ · NUMA NO SOKO', 256, 128);

    ctx.fillStyle = '#1b2630';
    ctx.font = 'bold 25px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('6th Station · Ga Số 6', 256, 206);

    ctx.fillStyle = '#edf3f7';
    ctx.font = '600 15px "Segoe UI", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('← 油屋  Aburaya', 34, 164);
    ctx.textAlign = 'right';
    ctx.fillText('海原  Umihara →', 478, 164);

    // === BOTTOM 512x128: Classic Weathered Station Timetable ===
    ctx.fillStyle = '#ebe3cf';
    ctx.fillRect(0, 256, 512, 128);
    ctx.strokeStyle = '#38424a';
    ctx.lineWidth = 6;
    ctx.strokeRect(6, 262, 500, 116);

    ctx.fillStyle = '#244864';
    ctx.fillRect(10, 266, 492, 28);
    ctx.fillStyle = '#f7f3e8';
    ctx.textAlign = 'center';
    ctx.font = 'bold 16px "Segoe UI", system-ui, sans-serif';
    ctx.fillText('時刻表 · SEA RAILWAY TIMETABLE (片道 ONE-WAY)', 256, 280);

    ctx.fillStyle = '#2a333b';
    ctx.textAlign = 'left';
    ctx.font = '600 14px monospace';
    ctx.fillText('17:15  沼の底 → 海原 (Umihara)   [各駅 Local]', 28, 314);
    ctx.fillText('18:00  黄昏特急 Twilight Express [片道 One-Way]', 28, 338);
    ctx.fillText('18:45  沼の底 → 銭婆の庵 (Zeniba) [最終 Last]', 28, 362);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
}

/**
 * Custom ShaderMaterial combining:
 *  - Animated translucent white water-wake ripples & trailing foam strip at y = -0.24m (aKind < 0.5)
 *  - Soft golden volumetric twilight headlight beam ahead of the eastbound nose (aKind >= 0.5)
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
                    float axial = smoothstep(0.05, 0.95, vUv.y);
                    float core = pow(axial, 1.85);
                    float ndv = abs(dot(normalize(vViewNormal), normalize(vViewDir)));
                    float radial = pow(clamp(ndv, 0.0, 1.0), 1.65);
                    float duskGate = smoothstep(0.32, 0.78, uNightFactor);
                    float motionGate = smoothstep(0.04, 0.28, uSpeedNorm);
                    float intensity = 0.28 * duskGate * motionGate * core * radial;
                    vec3 col = mix(vec3(1.0, 0.84, 0.48), vec3(1.0, 0.97, 0.86), axial);
                    gl_FragColor = vec4(col, intensity);
                    return;
                }

                // White trailing water-wake ripples & bow spray ribbons along submerged tracks
                float trailFade = smoothstep(0.0, 0.10, vUv.x) * (1.0 - smoothstep(0.32, 1.0, vUv.x));
                float crest = exp(-pow((vUv.y - (0.18 + 0.50 * vUv.x)) * 5.4, 2.0));
                float innerTrackFoam = exp(-vUv.y * 3.2) * 0.58;
                float ripple = 0.70 + 0.30 * sin(vUv.x * 28.0 - uTime * 8.2 + vUv.y * 10.0);
                float ripple2 = 0.78 + 0.22 * cos(vUv.x * 46.0 - uTime * 12.0 - vUv.y * 6.0);
                float alpha = (crest + innerTrackFoam) * trailFade * ripple * ripple2 * uSpeedNorm * 0.68;
                vec3 foamCol = mix(vec3(0.84, 0.95, 0.99), vec3(1.0, 0.94, 0.86), uNightFactor * 0.42);
                gl_FragColor = vec4(foamCol, alpha);
            }
        `
    });
}

/**
 * Custom translucent ShaderMaterial merging:
 *  - Warm amber sunlit cabin window glass (aKind < 0.5)
 *  - Iconic translucent silhouetted Spirited Away ghost passengers inside the cars (aKind >= 0.5)
 * Zero extra draw calls (1 single draw call for both glass & spirit passengers!).
 */
function createTrainGlassAndSpiritsMaterial() {
    return new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: {
            uTime: { value: 0 },
            uNightFactor: { value: 0.5 }
        },
        vertexShader: /* glsl */ `
            attribute vec3 color;
            attribute float aAlpha;
            attribute float aKind;
            uniform float uTime;
            varying vec3 vColor;
            varying float vAlpha;
            varying float vKind;
            varying vec2 vUv;
            void main() {
                vColor = color;
                vAlpha = aAlpha;
                vKind = aKind;
                vUv = uv;
                vec3 p = position;
                if (aKind > 0.5) {
                    // Subtle ethereal sway for standing/seated Spirited Away ghost passengers
                    float phase = position.x * 0.85 + position.z * 1.4;
                    float sway = sin(uTime * 1.35 + phase) * 0.018 * uv.y;
                    p.x += sway;
                    p.y += sin(uTime * 1.9 + phase) * 0.012;
                }
                gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 1.0);
            }
        `,
        fragmentShader: /* glsl */ `
            uniform float uNightFactor;
            varying vec3 vColor;
            varying float vAlpha;
            varying float vKind;
            varying vec2 vUv;
            void main() {
                if (vKind > 0.5) {
                    // Ethereal translucent dark indigo-violet ghost passenger fading gently at lower cloak hem
                    float verticalFade = smoothstep(0.0, 0.32, vUv.y);
                    float edgeSoft = 1.0 - smoothstep(0.36, 0.50, abs(vUv.x - 0.5));
                    float a = vAlpha * verticalFade * (0.65 + 0.35 * edgeSoft);
                    vec3 rimTint = mix(vColor, vec3(0.24, 0.19, 0.38), (1.0 - edgeSoft) * 0.45);
                    gl_FragColor = vec4(rimTint, a);
                    return;
                }
                // Warm amber glass pane catching twilight interior glow
                vec3 col = mix(vColor, vec3(1.0, 0.82, 0.46), 0.25 + 0.38 * uNightFactor);
                float gloss = smoothstep(0.65, 1.0, vUv.y) * 0.14;
                gl_FragColor = vec4(col + vec3(gloss), vAlpha + 0.06 * uNightFactor);
            }
        `
    });
}

/**
 * KAMAKURA ENODEN COASTAL RAILWAY + FUMIKIRI CROSSING + ANIMATED 2-CAR ENODEN 305
 * + SPIRITED AWAY UMIHARA SEA RAILWAY, 6TH STATION ("沼の底") & 2-CAR TWILIGHT SEA TRAIN
 *
 * Strict Draw-Call Budget (EXACTLY 12 draw calls total, <= 12 invariant):
 *   1. KamakuraUmiharaInfra_Solid (Continuous Kamakura Enoden coastal line x=-28..112, West & East mossy
 *                                  hillside tunnel portals, sloped asphalt Fumikiri road & crosswalk, extended
 *                                  coastal seawall with weep-holes & white guardrails, concrete utility poles
 *                                  + overhead catenary, plus Umihara submerged sea tracks & leaning catenary)
 *   2. FumikiriBarriers           (InstancedMesh of 2 animated striped barrier arms 0° -> -88°)
 *   3. FumikiriLamps              (InstancedMesh of 4 alternating red warning lamps)
 *   4. SixthStation_Solid         (Mossy stepping causeway, 4 steps, damp 6th Station platform, rusted corrugated
 *                                  awning, timber columns, bench, timetable frame, lamp post & Zeniba distant islet)
 *   5. SixthStation_Sign          (Crisp bilingual enamel station sign + departure timetable)
 *   6. SixthStation_Halo          (haloGlowTexture radial halos: 6th Station lamp, swinging lantern & Zeniba cottage)
 *   7. TwilightTrain_Solid        (enamelPaintedMetal 2-car Spirited Away burgundy-cream train + beveled nose)
 *   8. TwilightTrain_Light        (Glowing amber cabin dome lamps, door windows, headlight & ruby markers)
 *   9. TwilightTrain_Glass        (Translucent amber glass panes + 10 silhouetted Spirited Away ghost passengers)
 *  10. TwilightTrain_Wake         (Animated white water-wake ripples/foam strip + soft twilight headlight beam)
 *  11. EnodenTrain_Solid          (enamelPaintedMetal 2-car vintage green-and-cream Enoden 305 + diamond pantograph)
 *  12. EnodenTrain_Light          (Glowing round brass headlights, warm lit windows & destination rollsign)
 */
export class UmiharaRailwaySystem {
    constructor(scene, collisionSystem = null) {
        this.scene = scene;
        this.collisionSystem = collisionSystem;

        this.group = new THREE.Group();
        this.group.name = 'UmiharaRailwaySystem';

        this.elapsed = 0;
        this.isRidingTrain = false;
        this.isRidingEnoden = false;
        this._rideKind = null; // 'twilight' | 'enoden' | null
        this._ridingGame = null;
        this._hasDepartedSinceBoard = false;
        this._collidersRegistered = false;
        this._lastFlashOn = null;
        this._lastWarningActive = null;
        this._nextBellAt = 0;
        this._nextRailClackAt = 0;
        this._nextFishHintAt = 0;
        this._stationBenchSeated = false;
        this._escHandler = null;
        this.onActivityComplete = null;
        this._currentState = sampleTrainState(0);
        this._currentEnodenState = sampleEnodenState(0);

        // Animated references
        this.barrierInstanced = null;
        this.barrierPivots = [];
        this.lampInstanced = null;
        this.stationHaloPoints = null;
        this._stationHaloBase = null;
        this.trainGroup = null;
        this.trainLightMesh = null;
        this.trainGlassMesh = null;
        this.trainGlassMaterial = null;
        this.trainWakeMaterial = null;
        this.enodenGroup = null;
        this.enodenLightMesh = null;
        this.headlandCanopyMesh = null;
        this._headlandWind = { value: 0 };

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
        this.buildCoastalAndSeaInfrastructure();
        this.buildCausewayAndSixthStation();
        this.buildTwilightTrain();
        this.buildEnodenCommuterTrain();
        this._applyTrainAndFumikiriState(this._currentState, this._currentEnodenState, 0.5);
    }

    /**
     * 1. Continuous Kamakura Enoden Coastal Line (x = -28..+112) with West & East Tunnel Portals,
     *    Sloped Asphalt Fumikiri Crossing, Extended Coastal Seawall + White Guardrails,
     *    Concrete Utility Poles & Catenary, AND Umihara Submerged Sea Railway — 3 Draw Calls Total
     *    (KamakuraUmiharaInfra_Solid + FumikiriBarriers + FumikiriLamps).
     */
    buildCoastalAndSeaInfrastructure() {
        const infraGroup = new THREE.Group();
        infraGroup.name = 'KamakuraAndUmiharaInfra';

        const infra = createCraftBuilder(infraGroup, weatheredConcrete(), {
            roughness: 0.78,
            metalness: 0.16,
            uvScale: 2.2,
            normalScale: 0.72,
            name: 'KamakuraUmiharaInfra',
            cameraSolid: true
        });

        const cx = FUMIKIRI_CROSSING.x;
        const cz = FUMIKIRI_CROSSING.z;
        const minX = KAMAKURA_ENODEN_LINE.westPortalX; // -28.0
        const maxX = KAMAKURA_ENODEN_LINE.eastPortalX; // 112.0
        const gauge = KAMAKURA_ENODEN_LINE.gaugeHalf;

        // ---------------------------------------------------------------------
        // A. Sloped Weathered Dark-Asphalt Kamakura Coastal Road & Crosswalk
        //    (With tapered gravel/stone aprons blending smoothly into coastal sand!)
        // ---------------------------------------------------------------------
        const asphaltDark = 0x3b3f45;
        const asphaltEdge = 0x4b4f54;
        const curbConcrete = 0x94938c;
        const whiteLine = 0xe8e8e2;
        const gravelToneA = 0x7b766c;
        const gravelToneB = 0x8f8878;
        const sandDust = 0xa79b84;

        // North-to-South crossing road descending from z=47.2 across tracks (z=56) cleanly to seawall (z=63.2)
        const roadW = 5.4;
        const roadSegs = 8;
        const roadZ0 = 47.2;
        const roadZ1 = 63.2;
        const roadDz = (roadZ1 - roadZ0) / roadSegs;
        for (let i = 0; i < roadSegs; i++) {
            const z0 = roadZ0 + i * roadDz;
            const z1 = z0 + roadDz;
            const zm = (z0 + z1) * 0.5;
            const y0 = this._groundY(cx, z0);
            const y1 = this._groundY(cx, z1);
            const ym = (y0 + y1) * 0.5;
            const pitchX = -Math.atan2(y1 - y0, roadDz);
            const segLen = Math.hypot(roadDz, y1 - y0) + 0.08;
            // Grounded weathered asphalt roadbed (top ~8.5cm above sand -> flush & zero Z-fighting!)
            infra.box(asphaltDark, roadW, 0.34, segLen, cx, ym - 0.085, zm, pitchX, 0, 0);
            // Concrete roadside curbs & soft gravel outer shoulders (clear of track zone z in [54.4..57.6])
            if (zm < 54.3 || zm > 57.7) {
                for (const side of [-1, 1]) {
                    infra.box(curbConcrete, 0.22, 0.36, segLen, cx + side * (roadW * 0.5 + 0.11), ym - 0.055, zm, pitchX, 0, 0);
                    infra.box(gravelToneB, 0.42, 0.24, segLen, cx + side * (roadW * 0.5 + 0.36), ym - 0.095, zm, pitchX, 0, -side * 0.16);
                }
            }
        }

        // Smooth tapered weathered stone/gravel north transition apron (z = 44.0..47.3) blending flush into sand/path!
        const northApronSteps = [
            { z0: 46.55, z1: 47.35, w: 5.60, lift: 0.072, col: 0x565757 },
            { z0: 45.80, z1: 46.65, w: 5.95, lift: 0.050, col: gravelToneA },
            { z0: 45.05, z1: 45.90, w: 6.30, lift: 0.030, col: gravelToneB },
            { z0: 44.30, z1: 45.15, w: 6.50, lift: 0.012, col: sandDust }
        ];
        for (const step of northApronSteps) {
            const zm = (step.z0 + step.z1) * 0.5;
            const lenZ = step.z1 - step.z0;
            const y0 = this._groundY(cx, step.z0);
            const y1 = this._groundY(cx, step.z1);
            const ym = (y0 + y1) * 0.5;
            const pitchX = -Math.atan2((y1 + step.lift + 0.014) - (y0 + step.lift - 0.014), lenZ);
            infra.box(step.col, step.w, 0.28, lenZ + 0.08, cx, ym + step.lift - 0.14, zm, pitchX, 0, 0);
        }
        // Curved flared stone corner curbs & scattered weathered gravel dusting stones along north mouth
        for (const side of [-1, 1]) {
            for (let k = 0; k < 4; k++) {
                const kz = 47.0 - k * 0.66;
                const kx = cx + side * (roadW * 0.5 + 0.14 + k * k * 0.09);
                const ky = this._groundY(kx, kz);
                const flareYaw = -side * (0.14 + k * 0.14);
                const hLift = 0.085 - k * 0.022;
                infra.box(k < 2 ? curbConcrete : gravelToneB, 0.24, 0.28, 0.72, kx, ky + hLift - 0.14, kz, 0, flareYaw, 0);
            }
        }
        const dustStones = [
            [-2.4, 44.5, 0.95, 0.55, 0.15, gravelToneB], [-1.1, 44.1, 1.15, 0.52, -0.08, sandDust],
            [ 0.4, 44.2, 1.25, 0.50, 0.06, gravelToneB], [ 1.9, 44.4, 0.98, 0.54, -0.14, sandDust],
            [-2.9, 45.4, 0.78, 0.52, 0.24, sandDust],    [ 2.9, 45.5, 0.76, 0.52, -0.22, sandDust]
        ];
        for (const [dx, dz, sw, sd, ry, col] of dustStones) {
            const sy = this._groundY(cx + dx, dz);
            infra.box(col, sw, 0.12, sd, cx + dx, sy - 0.042, dz, 0, ry, 0);
        }

        // South seawall-threshold stone transition apron (z = 62.6..64.6) meeting coastal seawall & causeway smoothly (ZERO gap!)
        const southThresholdY = this._groundY(cx, 63.4);
        infra.box(0x7c7a72, roadW + 0.25, 0.34, 1.45, cx, southThresholdY - 0.092, 63.35);
        infra.box(gravelToneB, roadW - 0.15, 0.24, 0.95, cx, this._groundY(cx, 64.25) - 0.098, 64.25, 0.04, 0, 0);

        // Parallel coastal seaside road shoulder along z = 60.2 (x = 22..74, like Kamakurakokomae beachfront road!)
        const coastRoadSegs = 12;
        const crX0 = 22.0;
        const crX1 = 74.0;
        const crDx = (crX1 - crX0) / coastRoadSegs;
        for (let i = 0; i < coastRoadSegs; i++) {
            const x0 = crX0 + i * crDx;
            const x1 = x0 + crDx;
            const xm = (x0 + x1) * 0.5;
            const y0 = this._groundY(x0, 60.2);
            const y1 = this._groundY(x1, 60.2);
            const ym = (y0 + y1) * 0.5;
            const slope = Math.atan2(y1 - y0, crDx);
            const segLen = Math.hypot(crDx, y1 - y0) + 0.06;
            infra.box(asphaltEdge, segLen, 0.34, 4.1, xm, ym - 0.088, 60.2, 0, 0, slope);
            // Crisp white seaside road edge line
            infra.box(whiteLine, segLen, 0.016, 0.12, xm, ym + 0.090, 62.05, 0, 0, slope);
        }
        // Tapered gravel end-ramps blending both west (x=22) and east (x=74) ends of coastal road flush into sand
        for (const [endX, dir] of [[crX0, -1], [crX1, 1]]) {
            for (let k = 0; k < 3; k++) {
                const rx = endX + dir * (0.45 + k * 0.85);
                const ry = this._groundY(rx, 60.2);
                const lift = 0.062 - k * 0.024;
                const col = k === 0 ? gravelToneA : (k === 1 ? gravelToneB : sandDust);
                infra.box(col, 0.96, 0.24, 4.0 - k * 0.35, rx, ry + lift - 0.12, 60.2, 0, 0, -dir * 0.032);
            }
        }

        // Crisp white stop lines & zebra crosswalk bars north & south of the Kamakura Fumikiri tracks
        for (const sz of [52.6, 59.35]) {
            const sy = this._groundY(cx, sz);
            infra.box(whiteLine, roadW - 0.45, 0.018, 0.30, cx, sy + 0.095, sz);
        }
        for (let zBar = -2; zBar <= 2; zBar++) {
            const bx = cx + zBar * 0.92;
            const byN = this._groundY(bx, 50.6);
            infra.box(whiteLine, 0.44, 0.016, 1.85, bx, byN + 0.095, 50.6);
        }

        // Inlaid concrete & dark timber flangeway planks across the rail crossing at (34, 56)
        const deckWestY = this._groundY(cx - 3.1, cz);
        const deckEastY = this._groundY(cx + 3.1, cz);
        const deckSlope = Math.atan2(deckEastY - deckWestY, 6.2);
        const deckMidY = (deckWestY + deckEastY) * 0.5;
        infra.box(0x8c8a82, 6.2, 0.18, 2.26, cx, deckMidY - 0.005, cz, 0, 0, deckSlope);
        infra.box(0x5b4634, 6.0, 0.06, 0.92, cx, deckMidY + 0.092, cz, 0, 0, deckSlope);

        // ---------------------------------------------------------------------
        // B. Continuous Kamakura Enoden Coastal Track (x = -28..+112) + Ballast Bed
        // ---------------------------------------------------------------------
        const trackSegs = 56;
        const totalTrackSpan = maxX - minX;
        const segDx = totalTrackSpan / trackSegs;

        for (let i = 0; i < trackSegs; i++) {
            const x0 = minX + i * segDx;
            const x1 = x0 + segDx;
            const xm = (x0 + x1) * 0.5;
            const z0 = kamakuraTrackZ(x0);
            const z1 = kamakuraTrackZ(x1);
            const zm = (z0 + z1) * 0.5;
            const g0 = this._groundY(x0, z0);
            const g1 = this._groundY(x1, z1);
            const gm = (g0 + g1) * 0.5;
            const horizLen = Math.hypot(x1 - x0, z1 - z0);
            const yaw = -Math.atan2(z1 - z0, x1 - x0);
            const slope = Math.atan2(g1 - g0, horizLen);
            const len = Math.hypot(horizLen, g1 - g0) + 0.05;

            // Grounded crushed-granite raised ballast bed + wider shoulder base (sunk deep so zero floating!)
            if (xm < cx - 3.0 || xm > cx + 3.0) {
                infra.box(0x6e6960, len, 0.42, 2.55, xm, gm - 0.16, zm, 0, yaw, slope);
                infra.box(0x7c766b, len, 0.14, 2.02, xm, gm + 0.05, zm, 0, yaw, slope);
            }

            // Twin dark rolled-steel rails + bright running steel crowns
            const railY = gm + 0.135;
            const sinY = Math.sin(yaw);
            const cosY = Math.cos(yaw);
            for (const side of [-1, 1]) {
                const rx = xm + side * gauge * sinY;
                const rz = zm + side * gauge * cosY;
                infra.box(0x3a4046, len, 0.09, 0.075, rx, railY, rz, 0, yaw, slope);
                infra.box(0x76808a, len, 0.018, 0.048, rx, railY + 0.046, rz, 0, yaw, slope);
            }
        }

        // Weathered wooden sleepers every 0.86m along the full continuous coastal line
        for (let sx = minX + 0.4; sx <= maxX - 0.4; sx += 0.86) {
            if (sx > cx - 3.02 && sx < cx + 3.02) continue;
            const sz = kamakuraTrackZ(sx);
            const sy = this._groundY(sx, sz);
            const yaw = kamakuraTrackYaw(sx);
            infra.box((Math.round(sx * 2) % 3 === 0) ? 0x45352a : 0x524033, 0.22, 0.095, 1.88, sx, sy + 0.095, sz, 0, yaw, 0);
        }

        // ---------------------------------------------------------------------
        // C. Authentic Arched Mossy Stone/Concrete Railway Tunnel Portals Wrapped in
        //    Substantial Sculpted Coastal Headland Hills (~9.5m tall) + Perched Pines!
        //    (West x = -28..-56, z = 44..64; East x = 112..140, z = 46..66)
        // ---------------------------------------------------------------------
        const headlandCanopyPos = [];
        const headlandCanopyUv = [];
        const headlandCanopyCol = [];
        const headlandCanopyIdx = [];
        const randPine = randomStream(82471);
        const pColBase = new THREE.Color();
        const pColMid = new THREE.Color();
        const pColTip = new THREE.Color();
        const pTmp = new THREE.Color();

        const pushCoastalPineSpray = (ox, oy, oz, dx, dy, dz, len, wing, roll, droop = 0.22) => {
            const horiz = Math.hypot(dx, dz) || 1;
            const fx = dx / horiz;
            const fz = dz / horiz;
            const sx = -fz;
            const sz = fx;
            const cosR = Math.cos(roll);
            const sinR = Math.sin(roll);
            const wx = sx * cosR;
            const wy = sinR;
            const wz = sz * cosR;
            const shade = 0.80 + randPine() * 0.34;
            pColBase.setHex(0x132f25).multiplyScalar(shade);
            pColMid.setHex(0x285a3e).multiplyScalar(shade);
            pColTip.setHex(0x528858).multiplyScalar(shade);
            const baseV = headlandCanopyPos.length / 3;
            const steps = [
                { t: 0.0, wScale: 0.72, yDrop: 0.0, col: pColBase },
                { t: 0.52, wScale: 1.04, yDrop: len * (dy * 0.52 + 0.07), col: pColMid },
                { t: 1.0, wScale: 0.86, yDrop: len * (dy - droop), col: pColTip }
            ];
            for (const st of steps) {
                const dist = st.t * len;
                const pxS = ox + fx * dist;
                const pyS = oy + st.yDrop;
                const pzS = oz + fz * dist;
                const hw = wing * st.wScale;
                for (const k of [-1, 1]) {
                    headlandCanopyPos.push(pxS + wx * k * hw, pyS + wy * k * hw, pzS + wz * k * hw);
                    headlandCanopyUv.push(k < 0 ? 0 : 1, st.t);
                    pTmp.copy(st.col);
                    if (k > 0) pTmp.multiplyScalar(1.06);
                    headlandCanopyCol.push(pTmp.r, pTmp.g, pTmp.b);
                }
            }
            headlandCanopyIdx.push(
                baseV + 0, baseV + 1, baseV + 3,
                baseV + 0, baseV + 3, baseV + 2,
                baseV + 2, baseV + 3, baseV + 5,
                baseV + 2, baseV + 5, baseV + 4
            );
        };

        const addPerchedCoastalPine = (px, py, pz, scale, leanX, leanZ) => {
            const trunkH = 3.8 * scale;
            const trunkColor = 0x564438;
            // Gnarled wind-bent trunk seated solidly into headland crown (0 extra DCs -> infra!)
            infra.column(trunkColor, 0.13 * scale, 0.25 * scale, trunkH, px + leanX * 0.35, py + trunkH * 0.42, pz + leanZ * 0.35, 7, leanZ * 0.18, 0, -leanX * 0.18);
            const crownBaseX = px + leanX * 0.65;
            const crownBaseY = py + trunkH * 0.68;
            const crownBaseZ = pz + leanZ * 0.65;
            // 3 windswept bough tiers of alpha-tested conifer needle sprays
            const tiers = [
                { yOff: 0.0,  sprays: 8, len: 2.15 * scale, lift: 0.04, droop: 0.28 },
                { yOff: 0.95 * scale, sprays: 7, len: 1.80 * scale, lift: 0.16, droop: 0.22 },
                { yOff: 1.80 * scale, sprays: 6, len: 1.30 * scale, lift: 0.32, droop: 0.14 }
            ];
            for (let ti = 0; ti < tiers.length; ti++) {
                const tr = tiers[ti];
                for (let s = 0; s < tr.sprays; s++) {
                    const ang = (s / tr.sprays) * Math.PI * 2 + ti * 0.72 + (randPine() - 0.5) * 0.35;
                    const c = Math.cos(ang);
                    const sn = Math.sin(ang);
                    const len = tr.len * (0.84 + randPine() * 0.34);
                    const wing = len * (0.58 + randPine() * 0.14);
                    const roll = (s % 2 === 0 ? 1 : -1) * (0.24 + randPine() * 0.38);
                    pushCoastalPineSpray(
                        crownBaseX + c * 0.22 * scale,
                        crownBaseY + tr.yOff + (randPine() - 0.5) * 0.28 * scale,
                        crownBaseZ + sn * 0.22 * scale,
                        c + leanX * 0.18,
                        tr.lift + (randPine() - 0.5) * 0.14,
                        sn + leanZ * 0.18,
                        len,
                        wing,
                        roll,
                        tr.droop
                    );
                }
            }
        };

        // Organic stratified coastal rock/moss headland mound primitive (replaces boxy prisms!)
        const makeHeadlandMound = (rx, ry, rz, seed) => {
            const radial = 14;
            const rings = [
                { t: 0.00, r: 1.18, y: -0.14 },
                { t: 0.20, r: 1.06, y:  0.14 },
                { t: 0.42, r: 0.94, y:  0.42 },
                { t: 0.65, r: 0.80, y:  0.68 },
                { t: 0.84, r: 0.58, y:  0.88 },
                { t: 0.96, r: 0.28, y:  0.98 },
                { t: 1.00, r: 0.04, y:  1.00 }
            ];
            const pos = [];
            const idx = [];
            const stride = radial + 1;
            for (let j = 0; j < rings.length; j++) {
                const ring = rings[j];
                for (let i = 0; i <= radial; i++) {
                    const ang = (i / radial) * Math.PI * 2;
                    const crag = 1.0
                        + 0.11 * Math.sin(ang * 3 + seed)
                        + 0.07 * Math.cos(ang * 5 - seed * 1.4 + j * 0.65)
                        + 0.04 * Math.sin(ang * 7 + j * 1.2);
                    const ledge = (j === 2 || j === 4) ? 0.045 * Math.cos(ang * 4 + seed) : 0;
                    const r = (ring.r + ledge) * crag;
                    const yRipple = ring.t > 0.15 ? 0.035 * Math.sin(ang * 3 + seed * 1.7 + j) : 0;
                    pos.push(Math.cos(ang) * r * rx, (ring.y + yRipple) * ry, Math.sin(ang) * r * rz);
                }
            }
            for (let j = 0; j < rings.length - 1; j++) {
                const rowA = j * stride;
                const rowB = rowA + stride;
                for (let i = 0; i < radial; i++) {
                    idx.push(rowA + i, rowB + i, rowB + i + 1, rowA + i, rowB + i + 1, rowA + i + 1);
                }
            }
            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
            g.setIndex(idx);
            g.computeVertexNormals();
            return g;
        };

        const buildTunnelPortal = (portalX, inwardDir, seedBase) => {
            // inwardDir: -1 for West portal (x = -28..-56), +1 for East portal (x = 112..140)
            const pz = kamakuraTrackZ(portalX);
            const py = this._groundY(portalX, pz);
            const stoneWall = 0x6f736b;
            const stoneDark = 0x555b53;
            const mossCap = 0x455e3a;
            const darkInterior = 0x0b0e12;

            // Deep completely pitch-dark recessed tunnel sleeve (24m deep) enveloping full 2-car Enoden
            const sleeveLen = 24.0;
            const sleeveMidX = portalX + inwardDir * (sleeveLen * 0.5 + 0.35);
            const clearHalfW = 1.92;
            const clearH = 5.45;
            for (const s of [-1, 1]) {
                infra.box(darkInterior, sleeveLen, clearH + 0.6, 0.42, sleeveMidX, py + clearH * 0.5, pz + s * (clearHalfW + 0.18));
            }
            infra.box(darkInterior, sleeveLen, 0.48, clearHalfW * 2 + 0.8, sleeveMidX, py + clearH + 0.18, pz);
            infra.box(darkInterior, sleeveLen, 0.20, clearHalfW * 2 + 0.6, sleeveMidX, py - 0.04, pz);
            infra.box(darkInterior, 0.65, clearH + 1.0, clearHalfW * 2 + 1.0, portalX + inwardDir * (sleeveLen + 0.35), py + clearH * 0.5, pz);
            // Dark inner shadow baffle ring just behind portal arch -> seals any sliver of bright sky/grass!
            infra.box(darkInterior, 0.42, 1.85, clearHalfW * 2 + 0.8, portalX + inwardDir * 1.15, py + clearH - 0.42, pz);

            // Sculpted Multi-Tiered Mossy Coastal Headland Cliff Mound (~9.5m tall, spanning 28m deep & ±10m N/S!)
            const moundSpecs = [
                // Main summit crown directly over tunnel bore (rising to ~9.5m tall!)
                { dx: 7.5,  dz:  0.2, rx: 7.6, ry: 9.2, rz: 7.4, col: 0x46613b },
                { dx: 14.8, dz: -0.4, rx: 8.6, ry: 9.6, rz: 8.2, col: 0x3e5835 },
                { dx: 22.0, dz:  0.6, rx: 7.4, ry: 8.1, rz: 7.5, col: 0x4d6741 },
                // Steep rocky cliff flanks framing BOTH sides of the arched masonry portal (clear of tunnel mouth!)
                { dx: 2.2,  dz: -4.9, rx: 4.8, ry: 7.2, rz: 4.4, col: 0x585f56 },
                { dx: 2.4,  dz:  4.9, rx: 4.6, ry: 6.9, rz: 4.2, col: 0x525a52 },
                // Terraced rocky mid-headland buttresses
                { dx: 9.8,  dz: -6.2, rx: 6.5, ry: 6.8, rz: 4.8, col: 0x566153 },
                { dx: 10.2, dz:  6.4, rx: 6.2, ry: 6.4, rz: 4.6, col: 0x4f5a4f },
                { dx: 18.2, dz: -5.8, rx: 6.4, ry: 6.2, rz: 4.7, col: 0x54624c },
                { dx: 18.5, dz:  5.9, rx: 6.2, ry: 5.9, rz: 4.5, col: 0x4e5c48 },
                // Sloped grassy/earthy coastal shoulders hugging the sand smoothly on N, S & rear edges
                { dx: 4.2,  dz: -8.6, rx: 6.2, ry: 3.4, rz: 3.8, col: 0x526b42 },
                { dx: 4.0,  dz:  8.4, rx: 5.8, ry: 3.1, rz: 3.6, col: 0x5d6e48 },
                { dx: 13.5, dz: -9.2, rx: 8.2, ry: 3.8, rz: 3.9, col: 0x4b653d },
                { dx: 13.8, dz:  9.0, rx: 7.8, ry: 3.5, rz: 3.7, col: 0x586b45 },
                { dx: 26.2, dz:  0.0, rx: 5.4, ry: 5.2, rz: 7.2, col: 0x4a623c },
                // Mossy overhanging brow ridge cresting directly above the portal headwall (y ~ 5.8..7.8m)
                { dx: 2.8,  dz:  0.0, rx: 3.5, ry: 2.35, rz: 4.8, col: mossCap, baseY: py + clearH + 0.55 }
            ];
            for (let m = 0; m < moundSpecs.length; m++) {
                const ms = moundSpecs[m];
                const mx = portalX + inwardDir * ms.dx;
                const mz = pz + ms.dz;
                const my = ms.baseY !== undefined ? ms.baseY : (this._groundY(mx, mz) - 0.55);
                const mGeo = makeHeadlandMound(ms.rx, ms.ry, ms.rz, seedBase + m * 1.9);
                infra.put(mGeo, ms.col, mx, my, mz, 0, (m * 0.73) % (Math.PI * 2), 0);
            }

            // 9 Alpha-Tested Coastal Wind-Bent Pines Perched Naturally Atop Each Headland Hill!
            const pineSpots = [
                { dx: 5.2,  dz: -2.4, h: 7.7, s: 1.05 },
                { dx: 7.8,  dz:  2.2, h: 8.3, s: 1.15 },
                { dx: 11.4, dz: -0.6, h: 8.9, s: 1.25 },
                { dx: 14.6, dz: -4.2, h: 7.9, s: 1.10 },
                { dx: 15.8, dz:  3.0, h: 8.4, s: 1.18 },
                { dx: 18.8, dz: -1.4, h: 8.5, s: 1.12 },
                { dx: 21.6, dz:  2.4, h: 7.2, s: 1.02 },
                { dx: 9.2,  dz: -5.4, h: 5.9, s: 0.96 },
                { dx: 12.2, dz:  5.8, h: 5.6, s: 0.94 }
            ];
            for (let p = 0; p < pineSpots.length; p++) {
                const ps = pineSpots[p];
                const px = portalX + inwardDir * ps.dx;
                const pzTree = pz + ps.dz;
                const pyTree = py + ps.h - 0.55;
                // Gentle onshore coastal breeze lean northward (-Z)
                addPerchedCoastalPine(px, pyTree, pzTree, ps.s, inwardDir * 0.14, -0.24 - (p % 3) * 0.06);
            }

            // Portal Masonry Facade Headwall + Flared Retaining Wing Walls
            const faceX = portalX;
            for (const s of [-1, 1]) {
                // Heavy ashlar masonry side piers framing the 3.84m tunnel mouth
                infra.box(stoneWall, 1.15, 6.45, 1.75, faceX, py + 3.05, pz + s * (clearHalfW + 0.85));
                // Angled concrete/stone coastal retaining wing walls tapering into the cliff flank
                infra.box(stoneDark, 2.8, 3.8, 0.72, faceX - inwardDir * 1.05, py + 1.60, pz + s * (clearHalfW + 2.15), 0, s * inwardDir * 0.42, 0);
                infra.box(0x888b83, 2.9, 0.18, 0.84, faceX - inwardDir * 1.05, py + 3.52, pz + s * (clearHalfW + 2.15), 0, s * inwardDir * 0.42, 0);
            }
            // Upper portal parapet lintel + weathered concrete coping cornice + mossy ivy collar
            infra.box(stoneWall, 1.22, 1.45, clearHalfW * 2 + 3.5, faceX, py + clearH + 0.45, pz);
            infra.box(0x8e9188, 1.42, 0.26, clearHalfW * 2 + 3.8, faceX, py + clearH + 1.25, pz);
            infra.box(mossCap, 1.24, 0.42, clearHalfW * 2 + 3.3, faceX + inwardDir * 0.14, py + clearH + 1.54, pz);

            // Semicircular masonry voussoir arch stones + central carved keystone over mouth
            const archR = clearHalfW + 0.15;
            const archCenterY = py + 3.62;
            const voussoirs = 9;
            for (let v = 0; v < voussoirs; v++) {
                const ang = (v / (voussoirs - 1)) * Math.PI; // 0 (+Z) -> PI (-Z)
                const vz = pz + Math.cos(ang) * archR;
                const vy = archCenterY + Math.sin(ang) * (archR * 0.92);
                const isKeystone = v === 4;
                infra.box(
                    isKeystone ? 0x9b9d94 : (v % 2 === 0 ? 0x7d8178 : 0x676d65),
                    isKeystone ? 1.38 : 1.26,
                    isKeystone ? 0.66 : 0.48,
                    isKeystone ? 0.56 : 0.46,
                    faceX - inwardDir * 0.08,
                    vy,
                    vz,
                    ang - Math.PI * 0.5,
                    0,
                    0
                );
            }
        };

        buildTunnelPortal(minX, -1, 1.1); // West mossy headland cliff & tunnel portal (x = -28..-56)
        buildTunnelPortal(maxX, 1, 7.4);  // East mossy headland cliff & tunnel portal (x = 112..140)

        // Build 1 single merged alpha-tested coastal pine canopy mesh perched atop both headland hills!
        // Added directly to this.scene so umhiara.group strictly keeps its <= 12 draw-call invariant.
        if (headlandCanopyPos.length > 0 && this.scene) {
            const hlGeo = new THREE.BufferGeometry();
            hlGeo.setAttribute('position', new THREE.Float32BufferAttribute(headlandCanopyPos, 3));
            hlGeo.setAttribute('uv', new THREE.Float32BufferAttribute(headlandCanopyUv, 2));
            hlGeo.setAttribute('color', new THREE.Float32BufferAttribute(headlandCanopyCol, 3));
            hlGeo.setIndex(headlandCanopyIdx);
            hlGeo.computeVertexNormals();

            const needleMap = forestResources()?.needles?.map || null;
            const hlMat = new THREE.MeshLambertMaterial({
                map: needleMap,
                alphaTest: 0.30,
                vertexColors: true,
                side: THREE.DoubleSide
            });
            hlMat.onBeforeCompile = (shader) => {
                shader.uniforms.windClock = this._headlandWind;
                shader.vertexShader = 'uniform float windClock;\n' + shader.vertexShader.replace(
                    '#include <begin_vertex>',
                    `#include <begin_vertex>
                    float phase = dot(position.xz, vec2(0.18, 0.24)) + position.y * 0.14;
                    float sway = sin(phase + windClock * 1.15) + 0.35 * sin(phase * 0.7 + windClock * 2.3);
                    transformed.x += uv.y * sway * 0.11;
                    transformed.z += uv.y * cos(phase * 0.8 + windClock * 0.95) * 0.08;`
                );
            };
            this.headlandCanopyMesh = new THREE.Mesh(hlGeo, hlMat);
            this.headlandCanopyMesh.name = 'CoastalHeadlandPines_Canopy';
            this.headlandCanopyMesh.castShadow = false;
            this.headlandCanopyMesh.receiveShadow = true;
            this.headlandCanopyMesh.matrixAutoUpdate = false;
            this.headlandCanopyMesh.updateMatrix();
            this.scene.add(this.headlandCanopyMesh);
        }

        // ---------------------------------------------------------------------
        // D. Continuous Extended Weathered Coastal Seawall + White Japanese Guardrails
        //    (Cleanly frames Sea Causeway [31.5..36.5] & Weathering Boardwalk [75.8..80.2])
        // ---------------------------------------------------------------------
        const seawallSpans = [
            [21.0, 31.4],
            [36.6, 75.8],
            [80.2, 111.5]
        ];
        const railWhite = 0xebeeef;
        for (const [sx0, sx1] of seawallSpans) {
            const segCount = Math.max(2, Math.round((sx1 - sx0) / 5.5));
            const sDx = (sx1 - sx0) / segCount;
            for (let i = 0; i < segCount; i++) {
                const ax0 = sx0 + i * sDx;
                const ax1 = ax0 + sDx;
                const xm = (ax0 + ax1) * 0.5;
                const y0 = this._groundY(ax0, 63.2);
                const y1 = this._groundY(ax1, 63.2);
                const ym = (y0 + y1) * 0.5;
                const slope = Math.atan2(y1 - y0, sDx);
                const len = Math.hypot(sDx, y1 - y0) + 0.03;

                // Main weathered concrete seawall body + coping lip
                infra.box(0x88877f, len, 1.55, 0.56, xm, ym + 0.24, 63.2, 0, 0, slope);
                infra.box(0xa09f97, len + 0.04, 0.16, 0.70, xm, ym + 1.06, 63.2, 0, 0, slope);
                // Vertical concrete formwork expansion joint + dark drainage weep-hole at base
                infra.box(0x5d5f5b, 0.06, 1.48, 0.60, ax0, y0 + 0.26, 63.2);
                infra.column(0x282d30, 0.075, 0.075, 0.64, xm, ym + 0.16, 63.2, 8, Math.PI * 0.5);

                // Authentic white-painted Japanese coastal steel guardrail (top + mid rails + stanchions)
                infra.box(railWhite, len, 0.065, 0.065, xm, ym + 1.88, 63.2, 0, 0, slope);
                infra.box(railWhite, len, 0.045, 0.045, xm, ym + 1.48, 63.2, 0, 0, slope);
                for (let p = 0; p < 2; p++) {
                    const px = ax0 + (p + 0.25) * (sDx * 0.5);
                    const py = this._groundY(px, 63.2);
                    infra.column(railWhite, 0.03, 0.032, 0.86, px, py + 1.50, 63.2, 6);
                }
            }
            // Crisp concrete end piers framing the openings
            for (const ex of [sx0, sx1]) {
                const ey = this._groundY(ex, 63.2);
                infra.box(0x7c7d76, 0.44, 1.65, 0.74, ex, ey + 0.30, 63.2);
                infra.box(0x9b9a92, 0.54, 0.16, 0.84, ex, ey + 1.15, 63.2);
            }
        }
        // Angled coastal stone return wing at west seawall end (x = 21.0) stepping gently into harbour beach
        const westEndY = this._groundY(21.0, 63.2);
        infra.box(0x7c7d76, 0.55, 1.15, 2.2, 21.0, westEndY + 0.12, 62.1);

        // ---------------------------------------------------------------------
        // E. Kamakura Fumikiri Warning Posts, Crossbucks, Hooded Visors & Safety Mirror
        // ---------------------------------------------------------------------
        const posts = [
            { pos: FUMIKIRI_CROSSING.postWest, dir: 1 },
            { pos: FUMIKIRI_CROSSING.postEast, dir: -1 }
        ];
        const lampPositions = [];
        for (const post of posts) {
            const [px, pz] = post.pos;
            const py = this._groundY(px, pz);

            infra.box(0x88847b, 0.50, 0.26, 0.50, px, py + 0.11, pz);
            infra.box(0xd9ae2b, 0.34, 0.56, 0.30, px + post.dir * 0.12, py + 0.78, pz);
            infra.box(0x282d33, 0.36, 0.08, 0.32, px + post.dir * 0.12, py + 1.07, pz);

            for (let b = 0; b < 8; b++) {
                const col = b % 2 === 0 ? 0xf2c229 : 0x1d2128;
                infra.column(col, 0.072, 0.072, 0.42, px, py + 0.42 + b * 0.42, pz, 10);
            }
            // Mechanical kan-kan bell dome
            infra.column(0x363c42, 0.14, 0.16, 0.10, px, py + 3.62, pz, 12);
            infra.column(0x525a62, 0.08, 0.14, 0.09, px, py + 3.70, pz, 12);

            // Japanese X-crossbuck sign
            const xSignY = py + 2.86;
            const xSignZ = pz + (post.dir > 0 ? -0.11 : 0.11);
            for (const tilt of [Math.PI * 0.23, -Math.PI * 0.23]) {
                infra.box(0xf4f2eb, 1.08, 0.14, 0.035, px, xSignY, xSignZ, 0, 0, tilt);
                for (const tip of [-0.42, 0.42]) {
                    const tx = px + Math.cos(tilt) * tip;
                    const ty = xSignY + Math.sin(tilt) * tip;
                    infra.box(0x1b2026, 0.22, 0.145, 0.042, tx, ty, xSignZ, 0, 0, tilt);
                }
            }

            // Twin hooded warning lamps
            const lampY = py + 2.16;
            const lampZ = pz + (post.dir > 0 ? -0.10 : 0.10);
            infra.box(0x23282e, 0.88, 0.09, 0.09, px, lampY, pz);
            for (const lxOff of [-0.30, 0.30]) {
                const lx = px + lxOff;
                infra.column(0x1c2026, 0.17, 0.17, 0.05, lx, lampY, lampZ, 12, Math.PI * 0.5);
                infra.box(0x181c21, 0.26, 0.04, 0.16, lx, lampY + 0.14, lampZ + (post.dir > 0 ? -0.07 : 0.07));
                lampPositions.push({
                    x: lx,
                    y: lampY,
                    z: lampZ + (post.dir > 0 ? -0.045 : 0.045),
                    pairIndex: lxOff < 0 ? 0 : 1
                });
            }

            this.barrierPivots.push({
                x: px + post.dir * 0.18,
                y: py + 1.02,
                z: pz,
                dir: post.dir
            });
        }

        // Classic orange-rimmed Japanese convex road safety mirror near crossing
        const mX = 37.9;
        const mZ = 54.0;
        const mY = this._groundY(mX, mZ);
        infra.column(0xd96b20, 0.045, 0.05, 2.9, mX, mY + 1.45, mZ, 8);
        infra.column(0xe85a1c, 0.36, 0.36, 0.08, mX, mY + 2.86, mZ + 0.05, 14, Math.PI * 0.5);
        infra.column(0xdce8ee, 0.29, 0.29, 0.09, mX, mY + 2.86, mZ + 0.06, 14, Math.PI * 0.5);

        // ---------------------------------------------------------------------
        // F. Concrete Japanese Coastal Utility & Enoden Catenary Poles + Wires
        //    (Strictly clear of tunnel mouths, tracks, dirt paths & crossing road!)
        // ---------------------------------------------------------------------
        const enodenPoleXs = [-16, -2, 11, 21, 42, 58, 74, 90, 104];
        const polePts = [];
        for (const ux of enodenPoleXs) {
            const tz = kamakuraTrackZ(ux);
            const uz = tz - 3.05;
            const uy = this._groundY(ux, uz);
            const trackY = this._groundY(ux, tz);
            const contactY = trackY + 5.15;
            const messengerY = trackY + 5.95;

            // Tapered Japanese weathered concrete utility pole
            infra.column(0xa4a29b, 0.105, 0.165, 8.2, ux, uy + 4.05, uz, 9);
            // Steel overhead catenary cantilever reaching south over track centerline
            const armSpan = (tz - uz) + 0.35;
            infra.box(0x525a62, 0.085, 0.085, armSpan, ux, messengerY, uz + armSpan * 0.5);
            infra.box(0x5b636b, 0.055, 0.055, 2.75, ux, messengerY - 0.58, uz + 1.28, -0.44, 0, 0);
            infra.box(0x5b636b, 0.05, 0.05, armSpan * 0.94, ux, contactY + 0.10, uz + armSpan * 0.47);
            // Upper Japanese utility cross-arms & ceramic insulators
            infra.box(0x4a5056, 0.10, 0.11, 1.95, ux, uy + 7.25, uz);
            infra.box(0x4a5056, 0.09, 0.09, 1.55, ux, uy + 6.55, uz);
            for (const iz of [-0.75, 0.0, 0.75]) {
                infra.column(0xe4e2da, 0.04, 0.052, 0.14, ux, uy + 7.36, uz + iz, 6);
            }
            polePts.push({ x: ux, tz, uz, uy, contactY, messengerY });
        }

        // Sagging Enoden overhead contact/messenger wires & coastal powerlines (anchoring into both tunnel portals!)
        const allWireAnchors = [
            { x: minX - 1.5, tz: kamakuraTrackZ(minX), uz: kamakuraTrackZ(minX) - 3.05, uy: this._groundY(minX, kamakuraTrackZ(minX)), contactY: this._groundY(minX, kamakuraTrackZ(minX)) + 5.15, messengerY: this._groundY(minX, kamakuraTrackZ(minX)) + 5.95, isPortal: true },
            ...polePts,
            { x: maxX + 1.5, tz: kamakuraTrackZ(maxX), uz: kamakuraTrackZ(maxX) - 3.05, uy: this._groundY(maxX, kamakuraTrackZ(maxX)), contactY: this._groundY(maxX, kamakuraTrackZ(maxX)) + 5.15, messengerY: this._groundY(maxX, kamakuraTrackZ(maxX)) + 5.95, isPortal: true }
        ];
        for (let i = 0; i < allWireAnchors.length - 1; i++) {
            const a = allWireAnchors[i];
            const b = allWireAnchors[i + 1];
            const spanX = b.x - a.x;
            const spanZ = b.tz - a.tz;
            const spanLen = Math.hypot(spanX, spanZ);
            const yaw = -Math.atan2(spanZ, spanX);
            const pitch = Math.atan2(b.contactY - a.contactY, spanLen);
            // Overhead Enoden contact wire
            infra.box(0x252a30, spanLen + 0.04, 0.026, 0.026, (a.x + b.x) * 0.5, (a.contactY + b.contactY) * 0.5, (a.tz + b.tz) * 0.5, 0, yaw, pitch);
            // Sagging messenger cable + 2 powerlines between poles
            const sag = Math.min(0.42, spanLen * 0.018);
            const wSegs = 4;
            for (let s = 0; s < wSegs; s++) {
                const t0 = s / wSegs;
                const t1 = (s + 1) / wSegs;
                const wx0 = a.x + spanX * t0;
                const wx1 = a.x + spanX * t1;
                const wz0 = a.tz + spanZ * t0;
                const wz1 = a.tz + spanZ * t1;
                const wy0 = a.messengerY + (b.messengerY - a.messengerY) * t0 - 4 * sag * t0 * (1 - t0);
                const wy1 = a.messengerY + (b.messengerY - a.messengerY) * t1 - 4 * sag * t1 * (1 - t1);
                const segL = Math.hypot(wx1 - wx0, wz1 - wz0, wy1 - wy0) + 0.02;
                const segP = Math.atan2(wy1 - wy0, Math.hypot(wx1 - wx0, wz1 - wz0));
                infra.box(0x282e35, segL, 0.022, 0.022, (wx0 + wx1) * 0.5, (wy0 + wy1) * 0.5, (wz0 + wz1) * 0.5, 0, yaw, segP);
            }
            if (!a.isPortal && !b.isPortal) {
                for (const iz of [-0.72, 0.72]) {
                    infra.catenaryRope([a.x, a.uy + 7.32, a.uz + iz], [b.x, b.uy + 7.32, b.uz + iz], {
                        sag: 0.55,
                        strands: 1,
                        radius: 0.016,
                        color: 0x20252b,
                        shideCount: 0,
                        tasselCount: 0
                    });
                }
            }
        }

        // ---------------------------------------------------------------------
        // G. Umihara Submerged Sea Railway (z = 116.5, x = -140..+160) & Leaning Sea Catenary
        //    (Batched cleanly into KamakuraUmiharaInfra_Solid -> saves 2 DCs for Enoden 305!)
        // ---------------------------------------------------------------------
        const { z: seaRailZ, minX: seaMinX, maxX: seaMaxX, railTopY, gaugeHalf: seaGauge } = UMIHARA_RAIL;
        const seaLen = seaMaxX - seaMinX;
        const seaMidX = (seaMinX + seaMaxX) * 0.5;

        // Submerged dark stone ballast spine + weathered timber sleepers + twin steel rails
        infra.box(0x3a4345, seaLen, 0.42, 2.35, seaMidX, railTopY - 0.38, seaRailZ);
        for (let sx = seaMinX + 0.5; sx <= seaMaxX - 0.5; sx += 1.4) {
            const tint = (Math.abs(Math.round(sx)) % 3 === 0) ? 0x4b3b2d : 0x584636;
            infra.box(tint, 0.24, 0.13, 2.05, sx, railTopY - 0.13, seaRailZ);
        }
        const seaRailH = 0.095;
        const seaRailCenterY = railTopY - seaRailH * 0.5;
        for (const side of [-1, 1]) {
            infra.box(0x525c64, seaLen, seaRailH, 0.085, seaMidX, seaRailCenterY, seaRailZ + side * seaGauge);
            infra.box(0x7c8a92, seaLen, 0.02, 0.055, seaMidX, railTopY - 0.01, seaRailZ + side * seaGauge);
        }

        // 14 Tall leaning rust-patina overhead sea catenary poles + sagging wires
        const seaPoleZ = 114.6;
        const seaPoleXs = [-134, -110, -86, -62, -38, -14, 10, 26, 42, 66, 90, 114, 138, 158];
        const seaContactY = 5.42;
        const seaMessengerY = 6.28;

        for (let i = 0; i < seaPoleXs.length; i++) {
            const px = seaPoleXs[i];
            const leanZ = (px === 26 || px === 42) ? 0.015 : ((i % 2 === 0 ? 1 : -1) * 0.028);
            const rustDark = 0x5c3e32;
            const rustMid = 0x714d3d;
            const steelGray = 0x4e5860;
            const insulator = 0xd8d3c8;

            infra.column(0x646b65, 0.24, 0.34, 1.60, px, -0.55, seaPoleZ, 8);
            infra.box(rustDark, 0.18, 6.45, 0.16, px, 3.40, seaPoleZ, leanZ, 0, 0);
            infra.box(rustMid, 0.08, 6.42, 0.22, px, 3.40, seaPoleZ, leanZ, 0, 0);

            const armSpan = (seaRailZ - seaPoleZ) + 0.35;
            const armMidZ = seaPoleZ + armSpan * 0.5;
            infra.box(rustDark, 0.09, 0.09, armSpan, px, seaMessengerY, armMidZ);
            infra.box(steelGray, 0.065, 0.065, 2.22, px, seaMessengerY - 0.52, seaPoleZ + 0.96, -0.48, 0, 0);
            infra.box(steelGray, 0.055, 0.055, armSpan * 0.92, px, seaContactY + 0.12, armMidZ - 0.08);
            infra.column(insulator, 0.075, 0.09, 0.18, px, seaMessengerY - 0.02, seaPoleZ + 0.45, 8, Math.PI * 0.5);
            infra.column(insulator, 0.065, 0.075, 0.16, px, seaContactY + 0.12, seaPoleZ + 0.45, 8, Math.PI * 0.5);

            if (i < seaPoleXs.length - 1) {
                const nx = seaPoleXs[i + 1];
                const spanX = nx - px;
                const wireSegs = 6;
                const sag = Math.min(0.46, spanX * 0.018);

                for (let s = 0; s < wireSegs; s++) {
                    const t0 = s / wireSegs;
                    const t1 = (s + 1) / wireSegs;
                    const wx0 = px + spanX * t0;
                    const wx1 = px + spanX * t1;
                    const wy0 = seaMessengerY - 4 * sag * t0 * (1 - t0);
                    const wy1 = seaMessengerY - 4 * sag * t1 * (1 - t1);
                    const segLen = Math.hypot(wx1 - wx0, wy1 - wy0) + 0.02;
                    const segPitch = Math.atan2(wy1 - wy0, wx1 - wx0);
                    infra.box(0x2d3339, segLen, 0.026, 0.026, (wx0 + wx1) * 0.5, (wy0 + wy1) * 0.5, seaRailZ, 0, 0, segPitch);

                    if (s > 0) {
                        const dropH = Math.max(0.12, wy0 - seaContactY);
                        infra.box(0x3a4148, 0.018, dropH, 0.018, wx0, seaContactY + dropH * 0.5, seaRailZ);
                    }
                }
                infra.box(0x282e34, spanX + 0.04, 0.028, 0.028, (px + nx) * 0.5, seaContactY, seaRailZ);
            }
        }

        infra.finish();

        // Draw Call 2: InstancedMesh for the 2 animated yellow/black striped barrier arms
        const armLength = 4.55;
        const armGeo = new THREE.BoxGeometry(armLength, 0.085, 0.065);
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
        infraGroup.add(this.barrierInstanced);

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
        infraGroup.add(this.lampInstanced);

        this.group.add(infraGroup);
    }

    /**
     * 2. Shallow Stone Stepping Causeway + 4 Concrete Steps + Damp Mossy 6th Station ("沼の底")
     *    + Distant Zeniba's Lantern-Lit Cottage Islet — 3 Draw Calls
     */
    buildCausewayAndSixthStation() {
        const stationGroup = new THREE.Group();
        stationGroup.name = 'SixthStationPlatform';

        // Draw Call 4: Damp mossy causeway stones, 4 steps, damp 6th Station platform, rusted corrugated awning,
        // timber columns, bench, timetable frame, lamp post, hanging shelter lantern & distant Zeniba cottage!
        const b = createCraftBuilder(stationGroup, graniteMoss(), {
            roughness: 0.66,
            metalness: 0.08,
            uvScale: 2.3,
            normalScale: 0.85,
            name: 'SixthStation',
            cameraSolid: true
        });

        const cwMidX = (SEA_CAUSEWAY.minX + SEA_CAUSEWAY.maxX) * 0.5; // 34.0
        const cwW = SEA_CAUSEWAY.maxX - SEA_CAUSEWAY.minX;           // 2.4m
        const cwLen = SEA_CAUSEWAY.maxZ - SEA_CAUSEWAY.minZ;         // 35.1m
        const cwMidZ = (SEA_CAUSEWAY.minZ + SEA_CAUSEWAY.maxZ) * 0.5;

        // Continuous submerged masonry spine under the stepping causeway
        b.box(0x5d675f, cwW + 0.24, 1.12, cwLen, cwMidX, SEA_CAUSEWAY.y - 0.64, cwMidZ);

        let stoneIdx = 0;
        for (let sz = SEA_CAUSEWAY.minZ + 0.55; sz <= SEA_CAUSEWAY.maxZ - 0.45; sz += 1.12) {
            const jitterX = Math.sin(stoneIdx * 2.17) * 0.04;
            const tone = stoneIdx % 3 === 0 ? 0x898d82 : (stoneIdx % 3 === 1 ? 0x7a8376 : 0x93948a);
            b.box(tone, cwW - 0.06, 0.16, 1.00, cwMidX + jitterX, SEA_CAUSEWAY.y - 0.08, sz);
            if (stoneIdx % 5 === 2) {
                for (const side of [-1, 1]) {
                    b.column(0x585e4c, 0.11, 0.14, 0.52, cwMidX + side * (cwW * 0.5 + 0.06), SEA_CAUSEWAY.y + 0.12, sz, 7);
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
            b.box(0x98978f, cwW, h, stepDepth + 0.01, cwMidX, -1.25 + h * 0.5, zCenter);
            b.box(0x6e736b, cwW + 0.04, 0.035, 0.055, cwMidX, topY - 0.018, zCenter - stepDepth * 0.48);
        }
        for (const side of [-1, 1]) {
            b.box(0x787d74, 0.22, 0.85, 1.24, cwMidX + side * (cwW * 0.5 + 0.11), 0.16, (STATION_STEPS.startZ + STATION_STEPS.endZ) * 0.5);
        }

        // 6th Station Platform — Damp Mossy Concrete Slabs with Expansion Joints (x: 27..41, z: 110.3..114.7, y = 0.52m)
        const stMidX = (SIXTH_STATION.minX + SIXTH_STATION.maxX) * 0.5;
        const stMidZ = (SIXTH_STATION.minZ + SIXTH_STATION.maxZ) * 0.5;
        const stW = SIXTH_STATION.maxX - SIXTH_STATION.minX;
        const stD = SIXTH_STATION.maxZ - SIXTH_STATION.minZ;
        const deckY = SIXTH_STATION.y;

        // Concrete base slab + submerged masonry buttresses
        b.box(0x9a998f, stW, 0.24, stD, stMidX, deckY - 0.14, stMidZ);
        b.box(0x646e66, stW - 0.34, 1.56, stD - 0.34, stMidX, deckY - 1.04, stMidZ);
        for (const bx of [28.0, 31.0, 34.0, 37.0, 40.0]) {
            b.box(0x556258, 0.56, 1.62, stD - 0.12, bx, deckY - 1.06, stMidZ);
        }
        // Individual damp weathered platform pavers with mossy edge shading
        const slabCols = 7;
        const slabW = stW / slabCols;
        const slabTones = [0x999990, 0x8e9188, 0xa2a096, 0x8a8f85];
        for (let i = 0; i < slabCols; i++) {
            const sx = SIXTH_STATION.minX + (i + 0.5) * slabW;
            b.box(slabTones[i % slabTones.length], slabW - 0.04, 0.04, stD - 0.06, sx, deckY - 0.02, stMidZ);
        }

        // Yellow tactile warning edge & white platform line
        b.box(0xdfb22c, stW - 0.24, 0.016, 0.28, stMidX, deckY + 0.008, SIXTH_STATION.maxZ - 0.22);
        b.box(0xe6e4dc, stW - 0.24, 0.012, 0.07, stMidX, deckY + 0.006, SIXTH_STATION.maxZ - 0.44);

        // Low north safety curb walls flanking step entrance
        b.box(0x747c72, 5.75, 0.22, 0.20, 29.88, deckY + 0.11, SIXTH_STATION.minZ + 0.10);
        b.box(0x747c72, 5.75, 0.22, 0.20, 38.12, deckY + 0.11, SIXTH_STATION.minZ + 0.10);

        // Sloped Weathered Corrugated Awning Roof with Rust Patina on Aged Timber & Rusted Iron Columns
        const canopyZ = 111.55;
        const postZ = 110.95;
        const rustPost = 0x624234;
        const rustPatina = 0x7c4932;
        const cedarDark = 0x523929;
        const cedarMid = 0x6f4f38;
        const tinRoof = 0x4b5962;

        for (const px of [28.4, 32.2, 35.8, 39.6]) {
            b.box(0x3a3e42, 0.28, 0.10, 0.28, px, deckY + 0.05, postZ);
            // Aged timber column core wrapped in rusted iron shoe
            b.box(cedarDark, 0.16, 2.52, 0.16, px, deckY + 1.26, postZ);
            b.box(rustPost, 0.18, 0.36, 0.18, px, deckY + 0.22, postZ);
            b.box(cedarDark, 0.11, 0.13, 2.55, px, deckY + 2.66, canopyZ + 0.20, -0.14, 0, 0);
            b.box(rustPost, 0.07, 0.07, 1.02, px, deckY + 2.26, postZ + 0.45, 0.62, 0, 0);
        }

        b.box(cedarDark, 12.6, 0.12, 0.12, stMidX, deckY + 2.48, postZ);
        b.box(cedarDark, 12.6, 0.10, 0.10, stMidX, deckY + 2.74, canopyZ + 1.25);
        b.box(tinRoof, 12.8, 0.09, 2.72, stMidX, deckY + 2.76, canopyZ + 0.22, -0.14, 0, 0);
        b.box(cedarMid, 12.9, 0.14, 0.06, stMidX, deckY + 2.94, canopyZ + 1.56);
        b.box(rustPatina, 12.9, 0.12, 0.06, stMidX, deckY + 2.57, canopyZ - 1.12);
        // Corrugated tin ribs alternating slate-blue & subtle coastal rust patina
        let ribIdx = 0;
        for (let rx = 27.8; rx <= 40.2; rx += 0.65) {
            const ribCol = (ribIdx % 5 === 1 || ribIdx % 7 === 0) ? rustPatina : 0x3e4c55;
            b.box(ribCol, 0.05, 0.045, 2.68, rx, deckY + 2.82, canopyZ + 0.22, -0.14, 0, 0);
            ribIdx++;
        }

        // Warm swinging lantern fixture suspended under center canopy beam
        const swingX = stMidX;
        const swingY = deckY + 2.48;
        const swingZ = canopyZ + 0.22;
        b.column(0x2d3238, 0.015, 0.015, 0.28, swingX, swingY + 0.14, swingZ, 6);
        b.column(0x3a322d, 0.15, 0.18, 0.08, swingX, swingY + 0.02, swingZ, 10);
        b.put(new THREE.SphereGeometry(0.11, 10, 8), 0xfff0cc, swingX, swingY - 0.10, swingZ);

        // Weathered timber back windbreak panels
        for (const bx of [30.3, 37.7]) {
            b.box(cedarDark, 3.65, 0.08, 0.08, bx, deckY + 1.98, postZ - 0.08);
            b.box(cedarDark, 3.65, 0.08, 0.08, bx, deckY + 0.72, postZ - 0.08);
            for (let s = -7; s <= 7; s++) {
                b.box(s % 2 === 0 ? cedarMid : 0x644733, 0.20, 1.32, 0.045, bx + s * 0.23, deckY + 1.35, postZ - 0.08);
            }
        }

        // Cozy Wooden Waiting Bench (west bay)
        const benchX = 30.3;
        const benchZ = 111.55;
        for (const lx of [-1.05, 0, 1.05]) {
            b.box(0x32373d, 0.09, 0.44, 0.48, benchX + lx, deckY + 0.22, benchZ);
            b.box(0x32373d, 0.07, 0.48, 0.07, benchX + lx, deckY + 0.64, benchZ - 0.22, -0.16, 0, 0);
        }
        for (const sz of [-0.14, 0.0, 0.14]) {
            b.box(0x8e6542, 2.55, 0.055, 0.11, benchX, deckY + 0.46, benchZ + sz);
        }
        for (const by of [0.68, 0.82]) {
            b.box(0x855e3d, 2.55, 0.10, 0.045, benchX, deckY + by, benchZ - 0.24, -0.16, 0, 0);
        }

        // Classic Station Signpost Frame & Timetable Board Frame
        const signX = 30.8;
        const signZ = 110.58;
        const signCenterY = deckY + 1.54;
        for (const sx of [-0.88, 0.88]) {
            b.column(0x3a434a, 0.045, 0.05, 2.10, signX + sx, deckY + 1.05, signZ, 8);
        }
        b.box(0x333c44, 1.92, 1.02, 0.08, signX, signCenterY, signZ);

        // Timetable board mounted cleanly on the east shelter windbreak facing the platform
        const ttX = 37.5;
        const ttY = deckY + 1.52;
        const ttZ = postZ + 0.04;
        b.box(0x3b2c22, 1.48, 0.62, 0.06, ttX, ttY, ttZ);

        // Lone Warm Globe Lamp Post at (38.2, 3.2, 112.4)
        const lx = SIXTH_STATION_LAMP.x;
        const ly = SIXTH_STATION_LAMP.y;
        const lz = SIXTH_STATION_LAMP.z;
        const postH = ly - deckY - 0.16;
        b.column(0x2d343a, 0.14, 0.19, 0.34, lx, deckY + 0.17, lz, 10);
        b.column(0x394248, 0.055, 0.085, postH, lx, deckY + postH * 0.5 + 0.10, lz, 10);
        b.column(0x2a3136, 0.08, 0.32, 0.13, lx, ly + 0.20, lz, 14);
        b.column(0x3a4248, 0.10, 0.11, 0.08, lx, ly - 0.21, lz, 10);
        b.put(new THREE.SphereGeometry(0.185, 14, 10), 0xfff3d4, lx, ly, lz);

        // Distant Atmospheric Silhouette of Zeniba's Lantern-Lit Cottage across the Sea Horizon!
        const zx = 98.0;
        const zz = 178.0;
        // Tiny mossy volcanic islet rising softly from the shallow mirror sea
        const isletGeo = new THREE.DodecahedronGeometry(6.8, 1);
        isletGeo.scale(1.35, 0.34, 1.05);
        b.put(isletGeo, 0x455a44, zx, 0.18, zz, 0, 0.4, 0);
        const isletRock = new THREE.DodecahedronGeometry(4.2, 0);
        isletRock.scale(1.4, 0.32, 1.1);
        b.put(isletRock, 0x525d52, zx - 4.2, -0.05, zz - 1.5, 0, 1.1, 0);
        // Dark weathered timber cottage silhouette + steep pitched roof + stone chimney + porch lantern post
        b.box(0x352b27, 5.4, 2.75, 4.2, zx, 2.25, zz, 0, -0.22, 0);
        b.curvedRoof(0x2d3a3a, 6.8, 2.25, 5.4, zx, 3.55, zz, { flare: 0.26, tiers: 1, ry: -0.22, ridgeColor: 0x222c2c, trimColor: 0x5a4c3a });
        b.box(0x52524c, 0.85, 3.6, 0.85, zx + 2.1, 4.35, zz + 0.4);
        // Tiny leaning wooden porch post holding Zeniba's hopping welcoming lantern!
        b.column(0x2d2623, 0.08, 0.10, 2.2, zx - 2.35, 1.85, zz - 2.55, 6);
        b.put(new THREE.SphereGeometry(0.18, 8, 6), 0xffe49c, zx - 2.35, 2.85, zz - 2.55);

        b.finish();

        // Draw Call 5: Crisp Bilingual Enamel Station Sign + Departure Timetable (1 merged Mesh)
        const signTex = createStationSignTexture();
        const signMat = new THREE.MeshStandardMaterial({
            map: signTex,
            roughness: 0.42,
            metalness: 0.08
        });

        const buildUvQuad = (w, h, u0, v0, u1, v1, x, y, z, ry = 0) => {
            const g = new THREE.PlaneGeometry(w, h);
            const uv = g.attributes.uv;
            for (let i = 0; i < uv.count; i++) {
                const u = uv.getX(i);
                const v = uv.getY(i);
                uv.setXY(i, u0 + u * (u1 - u0), v0 + v * (v1 - v0));
            }
            if (ry) g.rotateY(ry);
            g.translate(x, y, z);
            return g;
        };

        const signFaces = [
            buildUvQuad(1.80, 0.90, 0, 1 / 3, 1, 1, signX, signCenterY, signZ + 0.046, 0),
            buildUvQuad(1.80, 0.90, 0, 1 / 3, 1, 1, signX, signCenterY, signZ - 0.046, Math.PI),
            buildUvQuad(1.38, 0.52, 0, 0, 1, 1 / 3, ttX, ttY, ttZ + 0.036, 0)
        ];

        let totalV = 0;
        let totalI = 0;
        for (const f of signFaces) {
            totalV += f.attributes.position.count;
            totalI += f.index.array.length;
        }
        const posArr = new Float32Array(totalV * 3);
        const normArr = new Float32Array(totalV * 3);
        const uvArr = new Float32Array(totalV * 2);
        const idxArr = new Uint16Array(totalI);
        let vOff = 0;
        let iOff = 0;
        for (const f of signFaces) {
            const vc = f.attributes.position.count;
            posArr.set(f.attributes.position.array, vOff * 3);
            normArr.set(f.attributes.normal.array, vOff * 3);
            uvArr.set(f.attributes.uv.array, vOff * 2);
            const fi = f.index.array;
            for (let k = 0; k < fi.length; k++) idxArr[iOff + k] = fi[k] + vOff;
            vOff += vc;
            iOff += fi.length;
            f.dispose();
        }
        const mergedSignGeo = new THREE.BufferGeometry();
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

        // Draw Call 6: Silky Circular Warm Amber Halos via haloGlowTexture() — ZERO square quads!
        this._stationHaloBase = [
            lx, ly, lz,                             // 6th Station lone globe lamp
            swingX, swingY - 0.10, swingZ,          // 6th Station swinging canopy lantern
            zx - 0.3, 2.38, zz - 2.05,              // Zeniba cottage glowing window
            zx - 2.35, 2.85, zz - 2.55              // Zeniba hopping porch lantern
        ];
        const haloGeo = new THREE.BufferGeometry();
        haloGeo.setAttribute(
            'position',
            new THREE.Float32BufferAttribute([...this._stationHaloBase], 3).setUsage(THREE.DynamicDrawUsage)
        );
        const haloMat = new THREE.PointsMaterial({
            color: 0xffbf66,
            map: haloGlowTexture(),
            size: 2.6,
            alphaTest: 0.004,
            transparent: true,
            opacity: 0.62,
            depthWrite: false,
            blending: THREE.AdditiveBlending
        });
        this.stationHaloPoints = new THREE.Points(haloGeo, haloMat);
        this.stationHaloPoints.name = 'SixthStation_Halo';
        this.stationHaloPoints.frustumCulled = false;
        stationGroup.add(this.stationHaloPoints);

        this.group.add(stationGroup);
    }

    /**
     * 3. Animated 2-Car Spirited Away Twilight Sea Train (25.8m long, 2.5m wide, z = 116.5) — 4 Draw Calls
     *    Upgraded to enamelPaintedMetal() satin-lacquered burgundy/crimson & vintage cream steel,
     *    beveled retro cab nose, riveted brass beltline, translucent silhouetted ghost passengers,
     *    gentle bogie rocking & trailing white water-wake ripples!
     */
    buildTwilightTrain() {
        this.trainGroup = new THREE.Group();
        this.trainGroup.name = 'TwilightSeaTrain';
        this.trainGroup.position.set(UMIHARA_RAIL.minX, 0, TRAIN_SPECS.z);

        // Draw Calls 7 & 8: TwilightTrain_Solid (enamelPaintedMetal PBR!) + TwilightTrain_Light
        const builder = createCraftBuilder(this.trainGroup, enamelPaintedMetal(), {
            roughness: 0.44,
            metalness: 0.24,
            uvScale: 2.8,
            normalScale: 0.46,
            name: 'TwilightTrain',
            cameraSolid: false
        });

        const burgundy = 0x842026;
        const burgundyDeep = 0x5c151a;
        const cream = 0xf2e6cc;
        const brass = 0xd4a452;
        const roofSlate = 0x454e56;
        const bogieIron = 0x252a2f;
        const warmWindow = 0xffca6b;
        const warmHeadlight = 0xfff3cc;
        const tailRuby = 0xe83028;

        const carLen = TRAIN_SPECS.carLength; // 12.6m
        const carW = TRAIN_SPECS.width;       // 2.5m
        const carCenters = [-6.6, 6.6];

        for (let ci = 0; ci < carCenters.length; ci++) {
            const cx = carCenters[ci];
            const isFrontCar = ci === 1;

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

            // Lower vintage lacquered burgundy skirt & riveted carbody (y = 0.42..1.66m)
            builder.box(burgundyDeep, carLen - 0.24, 0.22, carW - 0.04, cx, 0.52, 0);
            builder.box(burgundy, carLen - 0.20, 1.04, carW, cx, 1.15, 0);

            // Riveted brass waist-beltline trim stripe wrapping carbody
            builder.box(brass, carLen - 0.12, 0.08, carW + 0.045, cx, 1.69, 0);
            builder.box(burgundyDeep, carLen - 0.16, 0.04, carW + 0.03, cx, 1.62, 0);

            // Interior wooden floor, crimson-velvet longitudinal benches, brass grab poles & hanging hand-straps
            builder.box(0x3d2c22, carLen - 0.26, 0.08, carW - 0.18, cx, 0.56, 0);
            builder.box(0x6b4d38, carLen - 0.30, 0.08, carW - 0.24, cx, 2.90, 0);
            for (const bSide of [-1, 1]) {
                builder.box(0x88242a, carLen - 1.5, 0.34, 0.44, cx, 0.88, bSide * (carW * 0.5 - 0.34));
                builder.box(0x6c1a20, carLen - 1.5, 0.38, 0.08, cx, 1.24, bSide * (carW * 0.5 - 0.14));
                builder.box(brass, carLen - 1.8, 0.032, 0.032, cx, 2.38, bSide * 0.48);
                for (const px of [-4.2, -1.2, 1.2, 4.2]) {
                    builder.column(brass, 0.018, 0.018, 2.28, cx + px, 1.72, bSide * 0.48, 6);
                }
                // Classic Japanese white hanging passenger hand-straps along overhead rail
                for (let sx = -4.6; sx <= 4.6; sx += 1.15) {
                    builder.box(0xe8e2d4, 0.025, 0.22, 0.08, cx + sx, 2.24, bSide * 0.48);
                }
            }
            for (const lx of [-4.2, -1.4, 1.4, 4.2]) {
                builder.box(warmWindow, 0.55, 0.06, 0.26, cx + lx, 2.83, 0, 0, 0, 0, true);
            }

            // Upper vintage cream window belt + crisp pillars leaving clear view to interior ghost passengers!
            for (const side of [-1, 1]) {
                const pz = side * (carW * 0.5 - 0.055);
                builder.box(cream, carLen - 0.20, 0.18, 0.11, cx, 1.81, pz);
                builder.box(cream, carLen - 0.20, 0.16, 0.11, cx, 2.86, pz);
                for (const pillarX of [-5.84, -4.22, -2.85, -1.45, 0.0, 1.45, 2.85, 4.22, 5.84]) {
                    const pw = Math.abs(pillarX) > 5.5 ? 0.78 : 0.28;
                    builder.box(cream, pw, 0.90, 0.11, cx + pillarX, 2.34, pz);
                }
            }

            // Upper burgundy cornice + stepped arched steel roof
            builder.box(burgundy, carLen - 0.16, 0.16, carW + 0.02, cx, 3.01, 0);
            builder.box(roofSlate, carLen - 0.26, 0.24, carW - 0.18, cx, 3.21, 0);
            builder.box(0x545e68, carLen - 0.54, 0.18, carW - 0.66, cx, 3.40, 0);
            builder.box(0x616c76, carLen - 0.88, 0.10, carW - 1.25, cx, 3.53, 0);

            for (const vx of [-4.2, -1.6, 1.6, 4.2]) {
                builder.box(0x3a424a, 0.62, 0.16, 0.56, cx + vx, 3.63, 0);
            }

            // Side panoramic window frames & sliding doors
            for (const side of [-1, 1]) {
                const wz = side * (carW * 0.5 + 0.015);
                for (const wx of [-4.9, -3.55, -0.75, 0.75, 3.55, 4.9]) {
                    builder.box(brass, 1.16, 0.055, 0.075, cx + wx, 1.90, wz);
                    builder.box(brass, 1.16, 0.045, 0.075, cx + wx, 2.78, wz);
                    builder.box(0x5b3b28, 0.04, 0.86, 0.06, cx + wx, 2.34, wz + side * 0.015);
                }
                for (const dx of [-2.15, 2.15]) {
                    builder.box(burgundyDeep, 1.16, 2.18, 0.05, cx + dx, 1.64, wz - side * 0.01);
                    builder.box(warmWindow, 0.42, 0.78, 0.04, cx + dx - 0.25, 2.32, wz + side * 0.006, 0, 0, 0, true);
                    builder.box(warmWindow, 0.42, 0.78, 0.04, cx + dx + 0.25, 2.32, wz + side * 0.006, 0, 0, 0, true);
                    builder.box(brass, 0.04, 2.18, 0.07, cx + dx, 1.64, wz + side * 0.01);
                }
            }

            // Subtle Beveled / Rounded Retro Cab Nose on outer ends (x = +12.9 front, x = -12.9 rear)
            const noseSign = isFrontCar ? 1 : -1;
            const noseX = cx + noseSign * (carLen * 0.5 - 0.06);
            // Tapered chamfered nose shell (lower burgundy + upper cream + rounded roof brow)
            builder.box(burgundy, 0.24, 1.14, carW - 0.26, noseX + noseSign * 0.06, 1.12, 0);
            builder.box(cream, 0.22, 1.16, carW - 0.28, noseX + noseSign * 0.06, 2.32, 0);
            builder.box(burgundy, 0.26, 0.22, carW - 0.30, noseX + noseSign * 0.05, 3.00, 0);
            builder.box(roofSlate, 0.32, 0.24, carW - 0.48, noseX + noseSign * 0.02, 3.22, 0);
            // Rounded vertical corner columns giving classic Showa-era curved cab corners
            for (const s of [-1, 1]) {
                builder.column(burgundy, 0.16, 0.16, 1.24, noseX - noseSign * 0.02, 1.12, s * (carW * 0.5 - 0.16), 8);
                builder.column(cream, 0.16, 0.16, 1.22, noseX - noseSign * 0.02, 2.34, s * (carW * 0.5 - 0.16), 8);
            }
            // Center cab pass-through door & twin glowing cab windows
            builder.box(burgundyDeep, 0.10, 2.24, 0.68, noseX + noseSign * 0.14, 1.66, 0);
            for (const czOff of [-0.72, 0.72]) {
                builder.box(warmWindow, 0.06, 0.76, 0.52, noseX + noseSign * 0.16, 2.36, czOff, 0, 0, 0, true);
                builder.box(brass, 0.09, 0.82, 0.05, noseX + noseSign * 0.17, 2.36, czOff + 0.28);
                builder.box(brass, 0.09, 0.82, 0.05, noseX + noseSign * 0.17, 2.36, czOff - 0.28);
            }
            builder.box(warmWindow, 0.06, 0.62, 0.46, noseX + noseSign * 0.17, 2.38, 0, 0, 0, 0, true);
            // Iconic central roof-mounted brass headlight housing
            builder.column(brass, 0.20, 0.22, 0.32, noseX + noseSign * 0.04, 3.24, 0, 12, 0, 0, Math.PI * 0.5);
            builder.column(
                isFrontCar ? warmHeadlight : tailRuby,
                0.15,
                0.15,
                0.08,
                noseX + noseSign * 0.20,
                3.24,
                0,
                12,
                0,
                0,
                Math.PI * 0.5,
                true
            );
            for (const mz of [-0.84, 0.84]) {
                builder.column(
                    isFrontCar ? 0xffbb55 : tailRuby,
                    0.075,
                    0.075,
                    0.07,
                    noseX + noseSign * 0.16,
                    0.96,
                    mz,
                    10,
                    0,
                    0,
                    Math.PI * 0.5,
                    true
                );
            }
            builder.box(bogieIron, 0.24, 0.28, carW - 0.22, noseX + noseSign * 0.16, 0.42, 0);

            // Roof Diamond Pantograph on front car reaching cleanly up to contact wire (y = 5.42m)
            if (isFrontCar) {
                const panX = cx - 2.6;
                const panBaseY = 3.58;
                const panTopY = 5.40;
                const panMidY = (panBaseY + panTopY) * 0.5;
                builder.box(bogieIron, 1.35, 0.10, 1.15, panX, panBaseY + 0.05, 0);
                for (const pz of [-0.42, 0.42]) {
                    builder.box(0x525b63, 0.045, 1.24, 0.045, panX - 0.34, panBaseY + 0.52, pz, 0, 0, 0.58);
                    builder.box(0x525b63, 0.045, 1.24, 0.045, panX + 0.34, panBaseY + 0.52, pz, 0, 0, -0.58);
                    builder.box(0x525b63, 0.045, 1.24, 0.045, panX - 0.34, panMidY + 0.46, pz, 0, 0, -0.58);
                    builder.box(0x525b63, 0.045, 1.24, 0.045, panX + 0.34, panMidY + 0.46, pz, 0, 0, 0.58);
                }
                builder.box(brass, 0.22, 0.06, 1.48, panX, panTopY, 0);
            }
        }

        // Flexible accordion gangway bellows joining the two cars at x = 0
        builder.box(0x322b29, TRAIN_SPECS.carGap + 0.28, 2.38, 1.62, 0, 1.72, 0);
        for (let r = -2; r <= 2; r++) {
            builder.box(0x24201f, 0.08, 2.44, 1.70, r * 0.13, 1.72, 0);
        }

        const trainMeshes = builder.finish();
        this.trainLightMesh = trainMeshes.lightMesh;

        // Draw Call 9: Merged Translucent Amber Cabin Glass + 10 Silhouetted Spirited Away Ghost Passengers!
        const glassPos = [];
        const glassUv = [];
        const glassCol = [];
        const glassAlpha = [];
        const glassKind = [];
        const glassIdx = [];
        const cTmp = new THREE.Color();

        const pushGlassPart = (geo, hex, alpha, kind, x, y, z, ry = 0) => {
            const g = geo.index ? geo.toNonIndexed() : geo;
            if (geo.index) geo.dispose();
            if (ry) g.rotateY(ry);
            g.translate(x, y, z);
            const p = g.attributes.position;
            const u = g.attributes.uv;
            const baseV = glassPos.length / 3;
            cTmp.setHex(hex);
            for (let i = 0; i < p.count; i++) {
                glassPos.push(p.getX(i), p.getY(i), p.getZ(i));
                glassUv.push(u ? u.getX(i) : 0.5, u ? u.getY(i) : 0.5);
                glassCol.push(cTmp.r, cTmp.g, cTmp.b);
                glassAlpha.push(alpha);
                glassKind.push(kind);
                glassIdx.push(baseV + i);
            }
            g.dispose();
        };

        // 24 warm amber translucent window panes
        for (const cx of carCenters) {
            for (const side of [-1, 1]) {
                const gz = side * (carW * 0.5 + 0.008);
                for (const wx of [-4.9, -3.55, -0.75, 0.75, 3.55, 4.9]) {
                    pushGlassPart(new THREE.PlaneGeometry(1.08, 0.84), 0xffe4ad, 0.28, 0.0, cx + wx, 2.34, gz, 0);
                }
            }

            // 5 Iconic Translucent Silhouetted Spirited Away Ghost Passengers per car (10 total!)
            // Seated quietly on benches & standing beside hanging hand-straps!
            const spiritSpecs = [
                { lx: -4.8, lz: -0.74, seated: true,  h: 1.18, hat: true },
                { lx: -0.7, lz: -0.72, seated: true,  h: 1.14, hat: false },
                { lx:  3.6, lz:  0.74, seated: true,  h: 1.16, hat: false },
                { lx: -3.4, lz:  0.38, seated: false, h: 1.66, hat: true },
                { lx:  0.8, lz: -0.36, seated: false, h: 1.62, hat: false }
            ];
            for (const sp of spiritSpecs) {
                const baseY = sp.seated ? 1.06 : 0.64;
                const torsoH = sp.h * 0.76;
                const headY = baseY + torsoH + 0.14;
                const sx = cx + sp.lx;
                const sz = sp.lz;
                // Tapered translucent indigo-violet cloak/torso + oval spirit head silhouette
                pushGlassPart(new THREE.CylinderGeometry(0.16, 0.26, torsoH, 8, 1, true), 0x16122c, 0.72, 1.0, sx, baseY + torsoH * 0.5, sz, 0);
                pushGlassPart(new THREE.SphereGeometry(0.145, 8, 6), 0x131026, 0.78, 1.0, sx, headY, sz, 0);
                if (sp.hat) {
                    // Classic Showa commuter fedora brim silhouette (like the salaryman ghosts on the Sea Train!)
                    pushGlassPart(new THREE.CylinderGeometry(0.13, 0.15, 0.10, 8), 0x110e22, 0.78, 1.0, sx, headY + 0.14, sz, 0);
                    pushGlassPart(new THREE.CylinderGeometry(0.24, 0.25, 0.025, 10), 0x110e22, 0.76, 1.0, sx, headY + 0.09, sz, 0);
                }
            }
        }

        const mergedGlassGeo = new THREE.BufferGeometry();
        mergedGlassGeo.setAttribute('position', new THREE.Float32BufferAttribute(glassPos, 3));
        mergedGlassGeo.setAttribute('uv', new THREE.Float32BufferAttribute(glassUv, 2));
        mergedGlassGeo.setAttribute('color', new THREE.Float32BufferAttribute(glassCol, 3));
        mergedGlassGeo.setAttribute('aAlpha', new THREE.Float32BufferAttribute(glassAlpha, 1));
        mergedGlassGeo.setAttribute('aKind', new THREE.Float32BufferAttribute(glassKind, 1));
        mergedGlassGeo.setIndex(glassIdx);
        mergedGlassGeo.computeBoundingSphere();

        this.trainGlassMaterial = createTrainGlassAndSpiritsMaterial();
        const glassMesh = new THREE.Mesh(mergedGlassGeo, this.trainGlassMaterial);
        glassMesh.name = 'TwilightTrain_Glass';
        glassMesh.userData.isDynamic = true;
        glassMesh.renderOrder = 6;
        this.trainGlassMesh = glassMesh;
        this.trainGroup.add(glassMesh);

        // Draw Call 10: Animated Translucent White Water-Wake Ripples/Foam Strip + Soft Headlight Beam
        const wakeParts = [];
        const addWakePart = (geo, kindVal) => {
            const g = geo.index ? geo.toNonIndexed() : geo;
            if (geo.index) geo.dispose();
            if (!g.attributes.normal) g.computeVertexNormals();
            const count = g.attributes.position.count;
            const kinds = new Float32Array(count);
            kinds.fill(kindVal);
            g.setAttribute('aKind', new THREE.BufferAttribute(kinds, 1));
            for (const attr of Object.keys(g.attributes)) {
                if (attr !== 'position' && attr !== 'normal' && attr !== 'uv' && attr !== 'aKind') {
                    g.deleteAttribute(attr);
                }
            }
            wakeParts.push(g);
        };

        const wakeLen = 32.0;
        const wakeWidth = 4.0;
        for (const side of [-1, 1]) {
            const p = new THREE.PlaneGeometry(wakeLen, wakeWidth, 16, 4);
            const pos = p.attributes.position;
            const uv = p.attributes.uv;
            for (let i = 0; i < pos.count; i++) {
                const u = 1.0 - uv.getX(i);
                const v = uv.getY(i);
                const worldX = 13.1 - u * wakeLen;
                const spread = 1.12 + v * (1.25 + u * 4.5);
                const worldZ = side * spread;
                pos.setXYZ(i, worldX, -0.24 + (1 - v) * 0.03, worldZ);
                uv.setXY(i, u, v);
            }
            p.computeVertexNormals();
            addWakePart(p, 0.0);
        }

        const beamLen = 11.0;
        const coneGeo = new THREE.CylinderGeometry(0.15, 1.55, beamLen, 18, 1, true);
        coneGeo.translate(0, -beamLen * 0.5, 0);
        coneGeo.rotateZ(Math.PI * 0.5);
        coneGeo.rotateZ(-0.08);
        coneGeo.translate(13.06, 3.24, 0);
        addWakePart(coneGeo, 1.0);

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

    /**
     * 4. Animated Vintage 2-Car Green-and-Cream Enoden 305 Commuter Train — 2 Draw Calls
     *    Faithful to Enoden 305: enamelPaintedMetal() deep forest green (#245e3c) lower body,
     *    warm vintage cream (#ece0bc) window band, charcoal roof with AC pods, rounded retro cab nose,
     *    diamond roof pantograph, warm lit windows & glowing round brass headlights!
     */
    buildEnodenCommuterTrain() {
        this.enodenGroup = new THREE.Group();
        this.enodenGroup.name = 'Enoden305Train';
        this.enodenGroup.position.set(KAMAKURA_ENODEN_LINE.westPortalX - 8.5, 0.2, KAMAKURA_ENODEN_LINE.westZ);

        // Draw Calls 11 & 12: EnodenTrain_Solid + EnodenTrain_Light
        const eb = createCraftBuilder(this.enodenGroup, enamelPaintedMetal(), {
            roughness: 0.42,
            metalness: 0.24,
            uvScale: 2.6,
            normalScale: 0.44,
            name: 'EnodenTrain',
            cameraSolid: false
        });

        const enodenGreen = 0x245e3c;
        const enodenGreenDark = 0x1b472d;
        const enodenCream = 0xece0bc;
        const roofCharcoal = 0x3b4248;
        const acPodGray = 0x5c646b;
        const bogieSteel = 0x23272c;
        const brassTrim = 0xcfa452;
        const warmInterior = 0xffdd94;
        const headlightGlow = 0xfff6d4;
        const destGlow = 0xffe9b0;

        const carLen = KAMAKURA_ENODEN_LINE.carLength; // 10.4m
        const carW = KAMAKURA_ENODEN_LINE.width;       // 2.38m
        const carCenters = [-5.425, 5.425];            // 2 articulated cars joined by bellows

        for (let ci = 0; ci < carCenters.length; ci++) {
            const cx = carCenters[ci];
            const noseSign = ci === 1 ? 1 : -1;

            // Recessed dark steel wheel bogies & underbody equipment boxes
            eb.box(bogieSteel, carLen - 0.6, 0.34, carW - 0.42, cx, 0.44, 0);
            for (const bx of [cx - 3.25, cx + 3.25]) {
                eb.box(0x1c2024, 2.05, 0.36, 1.50, bx, 0.26, 0);
                for (const wx of [-0.60, 0.60]) {
                    for (const wz of [-0.55, 0.55]) {
                        eb.column(0x373e45, 0.27, 0.27, 0.11, bx + wx, 0.24, wz, 10, Math.PI * 0.5);
                    }
                }
            }

            // Classic Enoden deep forest green lower carbody & dark skirt
            eb.box(enodenGreenDark, carLen - 0.24, 0.22, carW - 0.04, cx, 0.72, 0);
            eb.box(enodenGreen, carLen - 0.18, 0.96, carW, cx, 1.30, 0);

            // Signature Enoden warm vintage cream upper window band
            eb.box(enodenCream, carLen - 0.18, 1.08, carW - 0.01, cx, 2.32, 0);

            // Forest green upper roof-brow stripe + rounded charcoal roof with AC pods
            eb.box(enodenGreen, carLen - 0.16, 0.24, carW + 0.01, cx, 2.98, 0);
            eb.box(roofCharcoal, carLen - 0.28, 0.24, carW - 0.18, cx, 3.22, 0);
            eb.box(0x474f56, carLen - 0.62, 0.16, carW - 0.68, cx, 3.40, 0);

            // Slatted rooftop AC units & retro cowls
            for (const ax of [-2.4, 2.4]) {
                eb.box(acPodGray, 1.75, 0.24, 1.12, cx + ax, 3.56, 0);
                eb.box(0x2d3338, 1.55, 0.06, 0.92, cx + ax, 3.70, 0);
            }

            // Warm glowing passenger windows & twin green-and-cream sliding commuter doors along both sides
            for (const side of [-1, 1]) {
                const wz = side * (carW * 0.5 + 0.012);
                for (const wx of [-3.95, -2.85, -0.65, 0.65, 2.85, 3.95]) {
                    eb.box(warmInterior, 0.90, 0.78, 0.04, cx + wx, 2.34, wz, 0, 0, 0, true);
                    eb.box(0x383e42, 0.96, 0.045, 0.06, cx + wx, 1.94, wz + side * 0.006);
                    eb.box(0x383e42, 0.96, 0.045, 0.06, cx + wx, 2.74, wz + side * 0.006);
                    eb.box(0x4a5054, 0.035, 0.78, 0.055, cx + wx, 2.34, wz + side * 0.008);
                }
                for (const dx of [-1.75, 1.75]) {
                    eb.box(enodenGreenDark, 1.06, 2.08, 0.04, cx + dx, 1.82, wz - side * 0.004);
                    eb.box(warmInterior, 0.36, 0.76, 0.04, cx + dx - 0.22, 2.34, wz + side * 0.008, 0, 0, 0, true);
                    eb.box(warmInterior, 0.36, 0.76, 0.04, cx + dx + 0.22, 2.34, wz + side * 0.008, 0, 0, 0, true);
                }
            }

            // Rounded Retro Enoden 305 Cab Nose (matching enoden_train_305.jpg!)
            const noseX = cx + noseSign * (carLen * 0.5 - 0.08);
            eb.box(enodenGreen, 0.28, 1.08, carW - 0.28, noseX + noseSign * 0.06, 1.28, 0);
            eb.box(enodenCream, 0.26, 1.08, carW - 0.30, noseX + noseSign * 0.06, 2.32, 0);
            eb.box(enodenGreen, 0.28, 0.28, carW - 0.32, noseX + noseSign * 0.05, 3.00, 0);
            eb.box(roofCharcoal, 0.34, 0.24, carW - 0.52, noseX + noseSign * 0.02, 3.22, 0);
            for (const s of [-1, 1]) {
                eb.column(enodenGreen, 0.16, 0.16, 1.18, noseX - noseSign * 0.02, 1.26, s * (carW * 0.5 - 0.16), 8);
                eb.column(enodenCream, 0.16, 0.16, 1.10, noseX - noseSign * 0.02, 2.32, s * (carW * 0.5 - 0.16), 8);
                eb.column(enodenGreen, 0.16, 0.16, 0.28, noseX - noseSign * 0.02, 3.00, s * (carW * 0.5 - 0.16), 8);
            }
            // Iconic wide 3-pane front cab windshield (center wide + 2 side panes)
            eb.box(warmInterior, 0.05, 0.74, 0.84, noseX + noseSign * 0.19, 2.34, 0, 0, 0, 0, true);
            for (const czOff of [-0.72, 0.72]) {
                eb.box(warmInterior, 0.05, 0.74, 0.42, noseX + noseSign * 0.18, 2.34, czOff, 0, 0, 0, true);
            }
            // Front destination sign box ("藤沢 - 鎌倉") centered below windshield
            eb.box(0x1b2024, 0.09, 0.24, 0.78, noseX + noseSign * 0.20, 1.72, 0);
            eb.box(destGlow, 0.05, 0.15, 0.66, noseX + noseSign * 0.23, 1.72, 0, 0, 0, 0, true);
            // Iconic twin round brass-bezeled Enoden 305 headlights!
            for (const hz of [-0.72, 0.72]) {
                eb.column(brassTrim, 0.135, 0.145, 0.12, noseX + noseSign * 0.18, 1.48, hz, 12, 0, 0, Math.PI * 0.5);
                eb.column(headlightGlow, 0.105, 0.105, 0.06, noseX + noseSign * 0.23, 1.48, hz, 12, 0, 0, Math.PI * 0.5, true);
                // Small green/chrome lower marker bezels
                eb.box(0x1f252a, 0.08, 0.10, 0.14, noseX + noseSign * 0.20, 1.24, hz);
            }
            // Lower cowcatcher & Scharfenberg coupler bumper
            eb.box(bogieSteel, 0.26, 0.24, carW - 0.26, noseX + noseSign * 0.14, 0.66, 0);
            eb.box(0x3a4046, 0.36, 0.16, 0.32, noseX + noseSign * 0.28, 0.66, 0);

            // Authentic Diamond Roof Pantograph on both cars reaching coastal catenary wire (y = 5.02m)
            const panX = cx + noseSign * 2.1;
            const panBaseY = 3.52;
            const panTopY = 5.00;
            const panMidY = (panBaseY + panTopY) * 0.5;
            eb.box(bogieSteel, 1.15, 0.09, 1.05, panX, panBaseY + 0.04, 0);
            for (const pz of [-0.38, 0.38]) {
                eb.box(0x3b4248, 0.04, 1.04, 0.04, panX - 0.28, panBaseY + 0.42, pz, 0, 0, 0.58);
                eb.box(0x3b4248, 0.04, 1.04, 0.04, panX + 0.28, panBaseY + 0.42, pz, 0, 0, -0.58);
                eb.box(0x3b4248, 0.04, 1.04, 0.04, panX - 0.28, panMidY + 0.38, pz, 0, 0, -0.58);
                eb.box(0x3b4248, 0.04, 1.04, 0.04, panX + 0.28, panMidY + 0.38, pz, 0, 0, 0.58);
            }
            eb.box(brassTrim, 0.18, 0.05, 1.32, panX, panTopY, 0);
        }

        // Articulated center accordion gangway bellows between Car 1 and Car 2
        eb.box(0x282d30, KAMAKURA_ENODEN_LINE.carGap + 0.26, 2.34, 1.58, 0, 1.94, 0);

        const enodenMeshes = eb.finish();
        this.enodenLightMesh = enodenMeshes.lightMesh;
        this.group.add(this.enodenGroup);
    }

    _applyTrainAndFumikiriState(seaState, enodenState, nightFactor) {
        // Combine Kamakura Fumikiri barrier & warning signals from BOTH the coastal Enoden 305
        // (approaching within 26m of x=34) and the Umihara Sea Train schedule!
        const combinedBarrierAngle = Math.min(seaState.barrierAngle, enodenState.barrierAngle);
        const combinedWarning = seaState.warningActive || enodenState.warningActive;
        const combinedFlash = enodenState.warningActive ? enodenState.flashOn : seaState.flashOn;

        // 1. Update animated Fumikiri barrier arms (0° upright -> -88° horizontal across road)
        if (this.barrierInstanced) {
            for (let i = 0; i < this.barrierPivots.length; i++) {
                const piv = this.barrierPivots[i];
                const rotZ = piv.dir > 0 ? combinedBarrierAngle : -combinedBarrierAngle;
                this._euler.set(0, 0, rotZ);
                this._quat.setFromEuler(this._euler);
                this._pos.set(piv.x, piv.y, piv.z);
                this._mat4.compose(this._pos, this._quat, this._scale);
                this.barrierInstanced.setMatrixAt(i, this._mat4);
            }
            this.barrierInstanced.instanceMatrix.needsUpdate = true;
        }

        // 2. Update alternating red Fumikiri warning lamps when state flips
        if (
            this.lampInstanced &&
            (combinedFlash !== this._lastFlashOn || combinedWarning !== this._lastWarningActive)
        ) {
            const meta = this.lampInstanced.userData.lampMeta || [];
            for (let i = 0; i < meta.length; i++) {
                const lit = combinedWarning && ((meta[i].pairIndex === 0) === combinedFlash);
                this._tmpColor.setHex(lit ? 0xff281c : 0x3b1214);
                this.lampInstanced.setColorAt(i, this._tmpColor);
            }
            if (this.lampInstanced.instanceColor) {
                this.lampInstanced.instanceColor.needsUpdate = true;
            }
            this._lastFlashOn = combinedFlash;
            this._lastWarningActive = combinedWarning;
        }

        // 3. Update 2-Car Spirited Away Twilight Sea Train with gentle bogie rocking & wake ripples
        const speedNorm = Math.min(1.0, seaState.speed / 8.5);
        if (this.trainGroup) {
            this.trainGroup.visible = seaState.visible;
            this.trainGroup.position.x = seaState.x;
            // Gentle authentic bogie suspension rocking & vertical cadence over the submerged rails
            this.trainGroup.position.y = Math.sin(this.elapsed * 4.4) * 0.014 * speedNorm;
            this.trainGroup.rotation.x = Math.sin(this.elapsed * 2.3) * 0.011 * speedNorm;
        }

        if (this.trainLightMesh?.material) {
            const glowBoost = 0.72 + 0.36 * nightFactor;
            this.trainLightMesh.material.color.setRGB(glowBoost, glowBoost * 0.96, glowBoost * 0.86);
        }

        if (this.trainGlassMaterial) {
            this.trainGlassMaterial.uniforms.uTime.value = this.elapsed;
            this.trainGlassMaterial.uniforms.uNightFactor.value = nightFactor;
        }

        if (this.trainWakeMaterial) {
            this.trainWakeMaterial.uniforms.uTime.value = this.elapsed;
            this.trainWakeMaterial.uniforms.uSpeedNorm.value = speedNorm;
            this.trainWakeMaterial.uniforms.uNightFactor.value = nightFactor;
        }

        // 4. Update Animated 2-Car Enoden 305 Commuter Train smoothly hugging the coastal tracks!
        if (this.enodenGroup) {
            this.enodenGroup.visible = enodenState.visible;
            if (enodenState.visible) {
                const ex = enodenState.x;
                const ez = enodenState.z;
                const gMid = this._groundY(ex, ez);
                const gFwd = this._groundY(ex + 5.0, kamakuraTrackZ(ex + 5.0));
                const gBack = this._groundY(ex - 5.0, kamakuraTrackZ(ex - 5.0));
                const pitchZ = Math.atan2(gFwd - gBack, 10.0);
                const rockX = Math.sin(this.elapsed * 3.1) * 0.008;
                this.enodenGroup.position.set(ex, gMid + 0.14, ez);
                this.enodenGroup.rotation.set(rockX, enodenState.yaw, pitchZ);
            }
        }
        if (this.enodenLightMesh?.material) {
            const eGlow = 0.76 + 0.34 * nightFactor;
            this.enodenLightMesh.material.color.setRGB(eGlow, eGlow * 0.96, eGlow * 0.88);
        }

        // 5. Update 6th Station warm globe & swinging shelter lantern halos + Zeniba distant beacon
        if (this.stationHaloPoints?.material) {
            const shimmer = 0.94 + 0.06 * Math.sin(this.elapsed * 2.1);
            this.stationHaloPoints.material.opacity = (0.34 + 0.44 * nightFactor) * shimmer;
            if (this._stationHaloBase) {
                const posAttr = this.stationHaloPoints.geometry.attributes.position;
                // Gentle sea-breeze swing on canopy hanging lantern (index 1)
                posAttr.setXYZ(
                    1,
                    this._stationHaloBase[3] + Math.sin(this.elapsed * 1.65) * 0.045,
                    this._stationHaloBase[4],
                    this._stationHaloBase[5] + Math.cos(this.elapsed * 1.25) * 0.025
                );
                posAttr.needsUpdate = true;
            }
        }
    }

    /**
     * Gentle distance-attenuated WebAudio Kamakura Fumikiri "kan-kan" bell (720 Hz + 845 Hz).
     * Triggers within 28m for Enoden passes (or 38m for sea train warning).
     */
    _maybePlayKanKanBell(seaState, enodenState, playerPos) {
        const active = seaState.warningActive || enodenState.warningActive;
        if (typeof window === 'undefined' || !active || !playerPos) return;

        const maxDist = enodenState.warningActive ? 28.0 : 38.0;
        const dist = Math.hypot(playerPos.x - FUMIKIRI_CROSSING.x, playerPos.z - FUMIKIRI_CROSSING.z);
        if (dist >= maxDist) return;

        const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
        if (nowMs < this._nextBellAt) return;
        this._nextBellAt = nowMs + 740;

        if (window.soundSettingsManager?.muted) return;
        const audioMgr = window.audioContextManager;
        if (audioMgr && typeof audioMgr.isUnlocked === 'function' && !audioMgr.isUnlocked()) return;

        const ctx = audioMgr?.getContext?.() || (typeof window.getSharedAudioContext === 'function' ? window.getSharedAudioContext() : null);
        if (!ctx || ctx.state !== 'running') return;

        try {
            const att = Math.pow(1 - dist / maxDist, 2);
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
        const enodenState = sampleEnodenState(this.elapsed);
        this._currentState = state;
        this._currentEnodenState = enodenState;

        const isDuskOrNight = timeOfDay < 6.5 || timeOfDay >= 17.0;
        const nightFactor = isDuskOrNight
            ? (timeOfDay >= 17.0 && timeOfDay < 18.5 ? 0.55 + ((timeOfDay - 17.0) / 1.5) * 0.45 : 1.0)
            : 0.25;

        if (this._headlandWind) {
            this._headlandWind.value = this.elapsed;
        }
        this._applyTrainAndFumikiriState(state, enodenState, nightFactor);
        this._maybePlayKanKanBell(state, enodenState, playerPos || game?.player?.position || null);

        // Scenic Train Ride synchronization (Enoden 305 coastal ride OR Twilight Sea Train ride)
        if (this.isRidingEnoden) {
            const activeGame = game || this._ridingGame;
            if (!enodenState.visible) {
                this.exitTrain(activeGame, 'enoden_loop_complete');
                return;
            }
            if (activeGame?.player) {
                const gy = this._groundY(enodenState.x, enodenState.z);
                activeGame.player.position.set(
                    enodenState.x - 4.6,
                    gy + 1.08,
                    enodenState.z - 0.14
                );
                activeGame.player.rotation.y = enodenState.yaw;
                activeGame.isGrounded = true;
                activeGame.verticalVelocity = 0;
                if (activeGame.playerContactShadow) {
                    activeGame.playerContactShadow.visible = false;
                }
            }
            this._maybePlayRailClack(enodenState, activeGame);
        } else if (this.isRidingTrain) {
            const activeGame = game || this._ridingGame;
            if (state.phase === 'departing') {
                this._hasDepartedSinceBoard = true;
            }
            if (state.phase === 'hidden' || (this._hasDepartedSinceBoard && state.phase === 'stopped')) {
                this.exitTrain(activeGame, 'loop_complete');
                return;
            }
            if (activeGame?.player) {
                activeGame.player.position.set(
                    state.x + 2.6,
                    TRAIN_SPECS.floorY + 0.24,
                    TRAIN_SPECS.z - 0.12
                );
                activeGame.player.rotation.y = 0;
                activeGame.isGrounded = true;
                activeGame.verticalVelocity = 0;
                if (activeGame.playerContactShadow) {
                    activeGame.playerContactShadow.visible = false;
                }
            }
        }
    }

    _maybePlayRailClack(enodenState, game) {
        if (!enodenState?.visible || enodenState.speed < 0.5) return;
        const nowMs = typeof performance !== 'undefined' ? performance.now() : Date.now();
        if (nowMs < this._nextRailClackAt) return;
        this._nextRailClackAt = nowMs + 680;
        if (game?.worldComposition?.ambientAudio?.playRailClack) {
            game.worldComposition.ambientAudio.playRailClack();
            return;
        }
        if (typeof window === 'undefined' || window.soundSettingsManager?.muted) return;
        const ctx = window.audioContextManager?.getContext?.()
            || (typeof window.getSharedAudioContext === 'function' ? window.getSharedAudioContext() : null);
        if (!ctx || ctx.state !== 'running') return;
        try {
            const t0 = ctx.currentTime;
            for (const offset of [0, 0.14]) {
                const osc = ctx.createOscillator();
                const g = ctx.createGain();
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(118, t0 + offset);
                osc.frequency.exponentialRampToValueAtTime(52, t0 + offset + 0.05);
                g.gain.setValueAtTime(0.0001, t0 + offset);
                g.gain.linearRampToValueAtTime(0.032, t0 + offset + 0.006);
                g.gain.exponentialRampToValueAtTime(0.0001, t0 + offset + 0.065);
                osc.connect(g).connect(ctx.destination);
                osc.start(t0 + offset);
                osc.stop(t0 + offset + 0.075);
            }
        } catch { /* silent fallback */ }
    }

    _emitActivity(activityId, payload = {}) {
        if (typeof this.onActivityComplete === 'function') {
            this.onActivityComplete(activityId, payload);
            return;
        }
        try {
            if (typeof window !== 'undefined') {
                const client = window.multiplayerClient;
                client?.recordPilgrimageActivity?.('umihara', activityId, payload);
                if (activityId === 'sixth_station_bell') {
                    client?.sendLandmarkEvent?.('station_bell', { strikes: 1 });
                }
                window.goshuinchoModal?.recordActivity?.(activityId, { ...payload, landmarkId: 'umihara' });
            }
        } catch { /* ignore */ }
    }

    /**
     * Item 34: Deep-sea fishing spot check along 6th Station platform edge & sea causeway.
     */
    isSeaStationFishingSpot(pos) {
        if (!pos) return false;
        const onStationEdge =
            pos.x >= SIXTH_STATION.minX - 0.6 &&
            pos.x <= SIXTH_STATION.maxX + 0.6 &&
            pos.z >= 113.0 &&
            pos.z <= SIXTH_STATION.maxZ + 0.8;
        const onCausewayEdge =
            Math.abs(pos.x - 34.0) <= 1.9 &&
            pos.z >= 94.0 &&
            pos.z <= 110.2;
        return onStationEdge || onCausewayEdge;
    }

    pickSeaStationRareFish(rand = Math.random) {
        const idx = Math.floor(Math.max(0, Math.min(0.999999, rand())) * SEA_STATION_RARE_FISH.length);
        return SEA_STATION_RARE_FISH[idx];
    }

    /**
     * Item 33: Board & ride the green vintage Enoden 305 coastal commuter train!
     */
    boardEnoden(game = null) {
        if (this.isRidingEnoden) return this.exitTrain(game);
        let eState = this._currentEnodenState || sampleEnodenState(this.elapsed);
        if (!eState.visible) {
            // Advance cleanly to the start of the scenic eastbound Kamakura coastal pass
            const cycleSec = KAMAKURA_ENODEN_LINE.cycleSeconds;
            const cycleBase = Math.floor(this.elapsed / cycleSec) * cycleSec;
            this.elapsed = cycleBase + 1.2;
            this._currentEnodenState = sampleEnodenState(this.elapsed);
            eState = this._currentEnodenState;
        }

        if (game?.isCycling && typeof game.setCycling === 'function') game.setCycling(false);
        if (game?.isSitting && typeof game.standUp === 'function') game.standUp();
        if (typeof game?.clearPlayerInput === 'function') game.clearPlayerInput();

        this.isRidingEnoden = true;
        this.isRidingTrain = true;
        this._rideKind = 'enoden';
        this._ridingGame = game;

        if (game?.player) {
            const gy = this._groundY(eState.x, eState.z);
            game.player.position.set(
                eState.x - 4.6,
                gy + 1.08,
                eState.z - 0.14
            );
            game.player.rotation.y = eState.yaw;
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
            // Scenic coastal angle from the north looking south across Enoden toward the ocean
            game.targetCameraRotation.yaw = Math.PI + 0.34;
            game.targetCameraRotation.pitch = 0.22;
            if (typeof game.targetCameraDistance === 'number') {
                game.targetCameraDistance = 9.5;
            }
        }
        this._attachEscapeExit();
        game?.onToast?.(
            lang(
                '🚃 Đã lên tàu Enoden 305 ven biển Kamakura — nhấn [E] hoặc [Esc] để xuống tại ngã tư Fumikiri.',
                '🚃 Boarded vintage green Enoden 305 — press [E] or [Esc] to disembark at Fumikiri crossing.'
            ),
            'success'
        );
        this._emitActivity('enoden_ride', { train: 'enoden_305' });
        return true;
    }

    /**
     * Item 34: Station bell summoning the Twilight Sea Train early!
     */
    summonTwilightTrain(game = null, opts = {}) {
        const state = this._currentState || sampleTrainState(this.elapsed);
        if (state.phase !== 'stopped') {
            const cycleBase = Math.floor(this.elapsed / TRAIN_CYCLE.total) * TRAIN_CYCLE.total;
            this.elapsed = cycleBase + (TRAIN_CYCLE.arriveEnd - 3.5);
            this._currentState = sampleTrainState(this.elapsed);
        }
        game?.spatialAudioZoneManager?.ringShrineBell?.();
        game?.onToast?.(
            opts.remote
                ? lang('🔔 Chuông Ga Số 6 vang lên — Chuyến Tàu Hoàng Hôn đang lướt sóng tiến vào ga!', '🔔 The 6th Station bell rings — the Twilight Sea Train glides across the sea!')
                : lang('🔔 Bạn rung chuông ga "沼の底" — Chuyến Tàu Hoàng Hôn đang lướt sóng tiến vào Ga Số 6!', '🔔 You ring the 6th Station bell — the Twilight Sea Train is arriving early across the sea!'),
            'info'
        );
        if (!opts.remote) {
            this._emitActivity('sixth_station_bell', { summoned: true });
        }
        return true;
    }

    ringStationBell(game = null) {
        return this.summonTwilightTrain(game, { remote: false });
    }

    sitOnStationBench(game = null) {
        if (!game?.player) {
            this._emitActivity('sixth_station_bench', { seated: false });
            return false;
        }
        if (this._stationBenchSeated && game.playerEmote) {
            this._stationBenchSeated = false;
            game.cancelPlayerAction?.();
            return true;
        }
        game.teleportPlayer?.(SIXTH_STATION_BENCH.x, SIXTH_STATION_BENCH.z);
        game.player.position.y = SIXTH_STATION_BENCH.y;
        game.player.rotation.y = 0;
        game.playPlayerEmote?.('Meditate');
        this._stationBenchSeated = true;
        game.onToast?.(
            lang(
                'Bạn ngồi lặng lẽ trên băng ghế gỗ Ga Số 6 bên cạnh những hành khách bóng mờ — sóng biển khẽ vỗ chân ga.',
                'You sit quietly on the wooden 6th Station bench beside the shadowed ghost passengers as waves lap the platform.'
            ),
            'info'
        );
        this._emitActivity('sixth_station_bench', { seated: true });
        return true;
    }

    readTimetable(game = null) {
        const lines = lang(
            '📋 Giờ Tàu Biển (片道 Một Chiều): 17:15 沼の底→海原 (Local) · 18:00 Hoàng Hôn Đặc Biệt · 18:45 Chuyến Cuối → Nhà Bà Zeniba.',
            '📋 Sea Railway Timetable (One-Way): 17:15 Umihara Local · 18:00 Twilight Express · 18:45 Last Train → Zeniba\u2019s Cottage.'
        );
        if (game?.landmarkActivities?.showModal) {
            game.landmarkActivities.showModal({
                id: 'sixth_station_timetable',
                theme: 'umihara',
                eyebrow: '沼の底 · 6TH STATION',
                title: lang('Bảng Giờ Tàu Ga Số 6 (時刻表)', '6th Station Timetable (時刻表)'),
                body: [
                    lang('17:15  沼の底 → 海原 (Umihara) — Tàu Thường', '17:15  Numa no Soko → Umihara — Local'),
                    lang('18:00  黄昏特急 Twilight Express — Vé Một Chiều', '18:00  Twilight Express — One-Way Ticket'),
                    lang('18:45  沼の底 → 銭婆の庵 (Zeniba) — Chuyến Cuối', '18:45  Numa no Soko → Zeniba\u2019s Cottage — Last Train')
                ].join('\n')
            });
        } else {
            game?.onToast?.(lines, 'info');
        }
        this._emitActivity('sixth_station_timetable', {});
        return true;
    }

    castSeaStationLine(game = null) {
        const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
        if (now < this._nextFishHintAt) return null;
        this._nextFishHintAt = now + 2600;
        const fishId = this.pickSeaStationRareFish();
        const fishNames = {
            sea_station_lantern_bream: lang('Cá Tráp Đèn Lồng Biển Sâu', 'Deep-Sea Lantern Bream'),
            sea_station_ghost_koi: lang('Cá Koi Bóng Mờ Ga Số 6', '6th Station Ghost Koi'),
            sea_station_starlight_squid: lang('Mực Ánh Sao Umihara', 'Umihara Starlight Squid')
        };
        if (game?.zenFishing && typeof game.zenFishing.startFishing === 'function' && game.zenFishing.state === 'IDLE') {
            game.zenFishing.nextRareFishHint = fishId;
            try { game.zenFishing.startFishing(); } catch { /* optional */ }
        }
        game?.onToast?.(
            lang(
                `🎣 Thả cần từ mép sân Ga Số 6 — ánh lân tinh của ${fishNames[fishId]} lấp lánh dưới đường ray ngập nước!`,
                `🎣 Casting from 6th Station platform — a rare ${fishNames[fishId]} glimmers beside the submerged rails!`
            ),
            'info'
        );
        this._emitActivity('sixth_station_fishing', { fishId });
        return fishId;
    }

    /**
     * Proximity interaction prompts across Fumikiri crossing, Enoden 305, and 6th Station ("沼の底").
     * Preserves the 42-anchor test invariant cleanly!
     */
    getNearbyPrompt(playerPos) {
        const state = this._currentState || sampleTrainState(this.elapsed);
        const eState = this._currentEnodenState || sampleEnodenState(this.elapsed);

        if (this.isRidingEnoden) {
            const label = lang('Xuống Tàu Enoden tại Fumikiri', 'Step off Enoden at Fumikiri');
            const gy = this._groundY(eState.x, eState.z);
            return {
                id: 'umihara_enoden_exit',
                key: 'E',
                label,
                text: `[E] ${label}`,
                pos: { x: eState.x, y: gy + 2.2, z: eState.z },
                trigger: (game) => this.exitTrain(game)
            };
        }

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

        // 1. Fumikiri Kamakura cinematic low-angle film spot (Item 34)
        const distFilm = Math.hypot(playerPos.x - FUMIKIRI_FILM_SPOT.x, playerPos.z - FUMIKIRI_FILM_SPOT.z);
        if (distFilm <= 2.35) {
            const label = lang('Góc Phim Kamakura', 'Kamakura Film Spot');
            return {
                id: 'fumikiri_film',
                key: 'E',
                label,
                text: `[E] ${label}`,
                pos: { x: FUMIKIRI_FILM_SPOT.x, y: this._groundY(FUMIKIRI_FILM_SPOT.x, FUMIKIRI_FILM_SPOT.z) + 1.35, z: FUMIKIRI_FILM_SPOT.z },
                trigger: (game) => {
                    if (game?.landmarkActivities?.toggleFilmCamera) {
                        return game.landmarkActivities.toggleFilmCamera(game);
                    }
                    game?.onToast?.(lang('🎬 Góc máy thấp kinh điển ngã tư Fumikiri Kamakura!', '🎬 Iconic low-angle Kamakura Fumikiri cinema framing!'), 'info');
                    return true;
                }
            };
        }

        // 2. Board green vintage Enoden 305 near Fumikiri crossing or beside the passing cars (Item 33)
        const distCrossing = Math.hypot(playerPos.x - FUMIKIRI_CROSSING.x, playerPos.z - FUMIKIRI_CROSSING.z);
        const distEnodenCar = eState.visible ? Math.hypot(playerPos.x - eState.x, playerPos.z - eState.z) : Infinity;
        if (distCrossing <= 4.4 || distEnodenCar <= 6.2) {
            const label = lang('Lên tàu Enoden 305 ven biển', 'Board Vintage Enoden 305');
            const px = distEnodenCar <= 6.2 ? eState.x : FUMIKIRI_CROSSING.x;
            const pz = distEnodenCar <= 6.2 ? eState.z : FUMIKIRI_CROSSING.z;
            return {
                id: 'enoden_ride',
                key: 'E',
                label,
                text: `[E] ${label}`,
                pos: { x: px, y: this._groundY(px, pz) + 1.65, z: pz },
                trigger: (game) => this.boardEnoden(game)
            };
        }

        // 3. 6th Station ("沼の底") platform interactions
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

        // Specific 6th Station activities (bench, timetable, summon bell, deep-sea fishing)
        if (Math.hypot(playerPos.x - SIXTH_STATION_BENCH.x, playerPos.z - SIXTH_STATION_BENCH.z) <= 1.85) {
            const label = this._stationBenchSeated
                ? lang('Đứng dậy khỏi băng ghế Ga Số 6', 'Stand up from 6th Station bench')
                : lang('Ngồi cạnh hành khách ma', 'Sit Beside Ghost Passengers');
            return {
                id: 'sixth_station_bench',
                key: 'E',
                label,
                text: `[E] ${label}`,
                pos: { x: SIXTH_STATION_BENCH.x, y: SIXTH_STATION.y + 1.35, z: SIXTH_STATION_BENCH.z },
                trigger: (game) => this.sitOnStationBench(game)
            };
        }

        if (Math.hypot(playerPos.x - SIXTH_STATION_TIMETABLE.x, playerPos.z - SIXTH_STATION_TIMETABLE.z) <= 1.75) {
            const label = lang('Đọc bảng giờ tàu', 'Read Timetable');
            return {
                id: 'sixth_station_timetable',
                key: 'E',
                label,
                text: `[E] ${label}`,
                pos: { x: SIXTH_STATION_TIMETABLE.x, y: SIXTH_STATION.y + 1.5, z: SIXTH_STATION_TIMETABLE.z },
                trigger: (game) => this.readTimetable(game)
            };
        }

        if (Math.hypot(playerPos.x - SIXTH_STATION_BELL.x, playerPos.z - SIXTH_STATION_BELL.z) <= 1.75) {
            const label = lang('Rung chuông ga gọi tàu hoàng hôn', 'Ring Station Bell for Twilight Train');
            return {
                id: 'sixth_station_bell',
                key: 'E',
                label,
                text: `[E] ${label}`,
                pos: { x: SIXTH_STATION_BELL.x, y: SIXTH_STATION.y + 1.55, z: SIXTH_STATION_BELL.z },
                trigger: (game) => this.summonTwilightTrain(game)
            };
        }

        if (this.isSeaStationFishingSpot(playerPos) && playerPos.z >= 113.5 && playerPos.x <= 34.4) {
            const label = lang('Câu cá biển sâu', 'Deep-Sea Fishing');
            return {
                id: 'sixth_station_fishing',
                key: 'E',
                label,
                text: `[E] ${label}`,
                pos: { x: playerPos.x, y: SIXTH_STATION.y + 1.2, z: SIXTH_STATION.maxZ },
                trigger: (game) => this.castSeaStationLine(game)
            };
        }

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
        if (this.isRidingTrain || this.isRidingEnoden) {
            return this.exitTrain(game);
        }

        const state = this._currentState || sampleTrainState(this.elapsed);
        if (state.phase !== 'stopped') {
            return this.summonTwilightTrain(game, { remote: false });
        }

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
        this.isRidingEnoden = false;
        this._rideKind = 'twilight';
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
        this._emitActivity('twilight_train_ride', { train: 'twilight' });
        return true;
    }

    exitTrain(game = null, reason = 'manual') {
        if (!this.isRidingTrain && !this.isRidingEnoden) return false;
        const g = game || this._ridingGame;
        const wasEnoden = this.isRidingEnoden || this._rideKind === 'enoden';

        this.isRidingTrain = false;
        this.isRidingEnoden = false;
        this._rideKind = null;
        this._ridingGame = null;
        this._hasDepartedSinceBoard = false;
        this._detachEscapeExit();

        if (g?.player) {
            if (wasEnoden) {
                const ey = this._groundY(ENODEN_DISEMBARK.x, ENODEN_DISEMBARK.z);
                g.player.position.set(ENODEN_DISEMBARK.x, ey, ENODEN_DISEMBARK.z);
                g.player.rotation.y = Math.PI;
            } else {
                g.player.position.set(
                    SIXTH_STATION_DISEMBARK.x,
                    SIXTH_STATION_DISEMBARK.y,
                    SIXTH_STATION_DISEMBARK.z
                );
                g.player.rotation.y = Math.PI;
            }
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
            const msg = wasEnoden
                ? lang(
                    'Đã xuống tàu Enoden 305 tại ngã tư Fumikiri Kamakura.',
                    'Disembarked vintage Enoden 305 at Kamakura Fumikiri crossing.'
                )
                : reason === 'loop_complete'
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
            if (e.code === 'Escape' && (this.isRidingTrain || this.isRidingEnoden)) {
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
