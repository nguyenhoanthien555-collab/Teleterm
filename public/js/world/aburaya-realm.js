import * as THREE from 'three';
import {
    createCraftBuilder,
    agedCedar,
    graniteMoss,
    ceramicTile,
    enamelPaintedMetal,
    haloGlowTexture
} from './kumorin-craft.js';
import { setEnvironmentMood } from './pc-max-materials.js';
import { ABURAYA_HERBAL_RECIPES, ABURAYA_DEFAULT_BATH } from './landmark-activities.js';

export const ABURAYA_BATH_BOUNDS = Object.freeze({
    minX: -18,
    maxX: 18,
    minY: -2,
    maxY: 20,
    minZ: -15,
    maxZ: 15
});

export const ABURAYA_BATH_SPAWN = Object.freeze({ x: 0, z: 11.2 });
export const ABURAYA_BATH_SOAK_POS = Object.freeze({ x: -4.2, y: 0.16, z: -2.5 });
export const ABURAYA_PRIVATE_BATH_SOAK_POS = Object.freeze({ x: 8.0, y: 0.16, z: -5.4 });

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

function safeSetEnvMood(scene, moodKey) {
    try {
        setEnvironmentMood(scene, moodKey);
    } catch {
        // Safe fallback in headless Node environments without WebGL
    }
}

/**
 * Continuous walkable elevation inside the Grand Aburaya Bathhouse Interior:
 * - Ground floor lobby & wet granite hall: y = 0.0
 * - Stepped cedar entry into Main Grand Herbal Bath & Private Cedar Bath: y = 0.0 -> 0.16
 * - Walkable Grand Red-Carpeted Staircase (x: 11.0..15.0, z: 5.5 -> -3.5): y = 0.0 -> 5.4
 * - 2nd-Floor Overlook Gallery Balcony (East landing, North gallery, West gallery): y = 5.4
 */
export function aburayaBathHeight(x, z) {
    // 1. Walkable Grand Red-Carpeted Staircase
    if (x >= 11.0 && x <= 15.0 && z >= -3.5 && z <= 5.5) {
        const t = clamp((5.5 - z) / 9.0, 0, 1);
        return t * 5.4;
    }

    // 2. 2nd-Floor Overlook Gallery Balcony (East upper landing, North & West balconies)
    if (
        (x >= 11.0 && z <= -3.5) ||
        (z <= -10.35) ||
        (x <= -12.95 && z <= 7.55)
    ) {
        return 5.4;
    }

    // 3. Main Grand Herbal Bath soaking basin & stepped cedar south entry
    if (x >= -8.6 && x <= 0.6 && z >= -6.1 && z <= 1.1) {
        return 0.16;
    }
    if (x >= -5.6 && x <= -2.4 && z > 1.1 && z <= 1.75) {
        const t = clamp((1.75 - z) / 0.65, 0, 1);
        return t * 0.16;
    }

    // 4. Upper Private Cedar Bath soaking basin & stepped cedar south entry
    if (x >= 5.85 && x <= 10.25 && z >= -8.45 && z <= -2.35) {
        return 0.16;
    }
    if (x >= 7.15 && x <= 8.95 && z > -2.35 && z <= -1.75) {
        const t = clamp((-1.75 - z) / 0.60, 0, 1);
        return t * 0.16;
    }

    return 0;
}

// ---------------------------------------------------------------------------
// Procedural Canvas Textures (with headless Node DataTexture fallbacks)
// ---------------------------------------------------------------------------
function makeFallbackTex(r, g, b, a = 255) {
    const tex = new THREE.DataTexture(new Uint8Array([r, g, b, a]), 1, 1);
    tex.needsUpdate = true;
    return tex;
}

function createApothecaryWallTexture() {
    if (typeof document === 'undefined') return makeFallbackTex(94, 58, 38, 255);
    const canvas = document.createElement('canvas');
    canvas.width = 1024;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#382016';
    ctx.fillRect(0, 0, 1024, 512);

    const herbs = [
        '薬草', '柚子', '艾葉', '陳皮', '当帰', '菖蒲', '生姜', '桂皮',
        '紅花', '薄荷', '竜胆', '甘草', '茴香', '桃葉', '松葉', '米糠'
    ];
    const cols = 12;
    const rows = 6;
    const padX = 16;
    const padY = 14;
    const cellW = (1024 - padX * 2) / cols;
    const cellH = (512 - padY * 2) / rows;

    for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
            const x = padX + c * cellW + 3;
            const y = padY + r * cellH + 3;
            const w = cellW - 6;
            const h = cellH - 6;

            // Aged cedar drawer face with warm subtle tonal variance
            const shade = ((r * 7 + c * 13) % 5) * 6;
            ctx.fillStyle = `rgb(${102 + shade}, ${64 + Math.floor(shade * 0.7)}, ${40 + Math.floor(shade * 0.4)})`;
            ctx.fillRect(x, y, w, h);

            // Recessed bevel border
            ctx.strokeStyle = '#24120c';
            ctx.lineWidth = 2.5;
            ctx.strokeRect(x, y, w, h);
            ctx.strokeStyle = 'rgba(235, 190, 130, 0.16)';
            ctx.lineWidth = 1;
            ctx.strokeRect(x + 2, y + 2, w - 4, h - 4);

            // Ivory calligraphy herbal label tag on left of drawer
            ctx.fillStyle = '#efe0be';
            ctx.fillRect(x + 7, y + 7, 22, h - 14);
            ctx.strokeStyle = '#754d2d';
            ctx.lineWidth = 1;
            ctx.strokeRect(x + 7, y + 7, 22, h - 14);

            const label = herbs[(r * cols + c) % herbs.length];
            ctx.fillStyle = '#24160e';
            ctx.font = 'bold 14px "Yu Mincho", "Hiragino Mincho ProN", Georgia, serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            ctx.fillText(label[0], x + 18, y + h * 0.36);
            ctx.fillText(label[1], x + 18, y + h * 0.67);

            // Antique brass ring pull on right side of drawer
            const px = x + w * 0.66;
            const py = y + h * 0.52;
            ctx.fillStyle = '#c89b46';
            ctx.beginPath();
            ctx.arc(px, py, 5.5, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#6b4a18';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(px, py + 5, 7, 0, Math.PI * 2);
            ctx.stroke();
        }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
}

function createInteriorNorenTexture() {
    if (typeof document === 'undefined') return makeFallbackTex(138, 28, 30, 255);
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 512, 256);

    const panels = [
        { x: 10, w: 152 },
        { x: 180, w: 152 },
        { x: 350, w: 152 }
    ];
    for (const [idx, p] of panels.entries()) {
        const grad = ctx.createLinearGradient(0, 0, 0, 256);
        grad.addColorStop(0, idx === 1 ? '#8c1b22' : '#242f4d');
        grad.addColorStop(1, idx === 1 ? '#571016' : '#141d32');
        ctx.fillStyle = grad;
        ctx.fillRect(p.x, 8, p.w, 240);
        ctx.strokeStyle = '#e5be6d';
        ctx.lineWidth = 4;
        ctx.strokeRect(p.x + 8, 16, p.w - 16, 224);
    }

    ctx.strokeStyle = '#fff0c8';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(256, 128, 56, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#fff5d8';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 84px "Yu Mincho", "Hiragino Mincho ProN", Georgia, serif';
    ctx.fillText('湯', 256, 132);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
}

function createTokenBoardTexture() {
    if (typeof document === 'undefined') return makeFallbackTex(76, 44, 28, 255);
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#331c14';
    ctx.fillRect(0, 0, 512, 256);
    ctx.strokeStyle = '#c89a48';
    ctx.lineWidth = 6;
    ctx.strokeRect(8, 8, 496, 240);

    const tags = ['薬湯', '柚子湯', '塩湯', '菖蒲', '薬草', '檜湯', '大浴', '番台'];
    for (let row = 0; row < 2; row++) {
        for (let col = 0; col < 8; col++) {
            const x = 26 + col * 58;
            const y = 24 + row * 108;
            ctx.fillStyle = (row + col) % 2 === 0 ? '#dfc28d' : '#cfa86c';
            ctx.fillRect(x, y, 42, 88);
            ctx.strokeStyle = '#5c381f';
            ctx.lineWidth = 2;
            ctx.strokeRect(x, y, 42, 88);

            // Red hanging cord hole
            ctx.fillStyle = '#a6261f';
            ctx.beginPath();
            ctx.arc(x + 21, y + 12, 4, 0, Math.PI * 2);
            ctx.fill();

            const txt = tags[(row * 3 + col) % tags.length];
            ctx.fillStyle = '#24140c';
            ctx.font = 'bold 18px "Yu Mincho", Georgia, serif';
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';
            for (let k = 0; k < Math.min(txt.length, 2); k++) {
                ctx.fillText(txt[k], x + 21, y + 38 + k * 24);
            }
        }
    }

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    return tex;
}

// ---------------------------------------------------------------------------
// Custom Shaders: Herbal Caustic Bathwater, Dragon Spout Streams & Light Shafts
// ---------------------------------------------------------------------------
function createBathwaterMaterial(spoutLocalUv = new THREE.Vector2(0.5, 0.08)) {
    return new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        uniforms: {
            uTime: { value: 0 },
            uSpoutUv: { value: spoutLocalUv },
            uDeepColor: { value: new THREE.Color(ABURAYA_DEFAULT_BATH.deep) },
            uShallowColor: { value: new THREE.Color(ABURAYA_DEFAULT_BATH.shallow) }
        },
        vertexShader: /* glsl */ `
            uniform float uTime;
            varying vec2 vUv;
            varying vec3 vWorldPos;
            void main() {
                vUv = uv;
                vec3 p = position;
                p.y += sin(p.x * 1.9 + uTime * 1.6) * 0.008 + cos(p.z * 2.1 - uTime * 1.35) * 0.008;
                vec4 wp = modelMatrix * vec4(p, 1.0);
                vWorldPos = wp.xyz;
                gl_Position = projectionMatrix * viewMatrix * wp;
            }
        `,
        fragmentShader: /* glsl */ `
            uniform float uTime;
            uniform vec2 uSpoutUv;
            uniform vec3 uDeepColor;
            uniform vec3 uShallowColor;
            varying vec2 vUv;
            varying vec3 vWorldPos;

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
                vec2 p = vWorldPos.xz;
                float t = uTime;

                // Dual organic caustic interference waves
                float n1 = noise(p * 1.45 + vec2(t * 0.24, -t * 0.18));
                float n2 = noise(p * 2.55 - vec2(t * 0.19, t * 0.27));
                float caustic = pow(clamp(1.0 - abs(n1 - n2) * 2.4, 0.0, 1.0), 2.4);

                // Expanding concentric rings from dragon-head hot-spring splash point
                float dSpout = length((vUv - uSpoutUv) * vec2(1.3, 1.0));
                float ringWave = sin(dSpout * 38.0 - t * 4.4) * 0.5 + 0.5;
                float ringMask = exp(-dSpout * 4.2);
                float splashFoam = exp(-dSpout * 13.5) * (0.72 + 0.28 * sin(t * 9.0 + n1 * 6.0));

                // Herbal mineral bath tint (live-updated by Kamaji Apothecary recipes)
                vec3 deepEmerald = uDeepColor;
                vec3 herbalTurquoise = uShallowColor;
                vec3 amberCaustic = vec3(0.98, 0.78, 0.42);
                vec3 lanternBounce = vec3(1.00, 0.68, 0.34);
                vec3 foamWhite = vec3(0.92, 0.96, 0.92);

                vec3 V = normalize(cameraPosition - vWorldPos);
                float fresnel = pow(1.0 - clamp(V.y, 0.0, 1.0), 2.6);

                float edgeDist = min(min(vUv.x, 1.0 - vUv.x), min(vUv.y, 1.0 - vUv.y));
                float rimFoam = (1.0 - smoothstep(0.0, 0.075, edgeDist)) * (0.35 + 0.35 * n1);

                vec3 col = mix(deepEmerald, herbalTurquoise, clamp(0.35 + n1 * 0.45 + caustic * 0.35, 0.0, 1.0));
                col += amberCaustic * caustic * 0.36;
                col += lanternBounce * (0.14 + 0.42 * fresnel + 0.16 * ringWave * ringMask);
                col = mix(col, foamWhite, clamp(splashFoam + rimFoam * 0.45 + ringWave * ringMask * 0.18, 0.0, 0.92));

                float alpha = clamp(0.76 + fresnel * 0.18 + splashFoam * 0.22, 0.0, 0.94);
                gl_FragColor = vec4(col, alpha);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
            }
        `
    });
}

function createPouringStreamMaterial() {
    return new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        side: THREE.DoubleSide,
        uniforms: {
            uTime: { value: 0 }
        },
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
                float flow = vUv.x * 11.0 - uTime * 5.8;
                float s1 = sin(flow + sin(vUv.y * 16.0) * 0.9) * 0.5 + 0.5;
                float s2 = sin(flow * 1.8 - vUv.y * 24.0) * 0.5 + 0.5;
                float foam = smoothstep(0.32, 0.92, s1 * 0.6 + s2 * 0.4);
                float endSplash = smoothstep(0.72, 1.0, vUv.x) * 0.55;
                vec3 waterCol = vec3(0.42, 0.80, 0.78);
                vec3 brightFoam = vec3(0.98, 0.95, 0.88);
                vec3 col = mix(waterCol, brightFoam, clamp(foam * 0.65 + endSplash, 0.0, 1.0));
                float alpha = clamp(0.55 + foam * 0.30 + endSplash * 0.25, 0.0, 0.92);
                gl_FragColor = vec4(col, alpha);
            }
        `
    });
}

function createLightShaftMaterial() {
    return new THREE.ShaderMaterial({
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
        uniforms: {
            uTime: { value: 0 }
        },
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
                float edgeX = sin(vUv.x * 3.14159265);
                edgeX = pow(max(edgeX, 0.0), 1.8);
                float topFade = smoothstep(1.0, 0.76, vUv.y);
                float botFade = smoothstep(0.0, 0.55, vUv.y);
                float shimmer = 0.86 + 0.14 * sin(vUv.x * 9.0 + uTime * 0.45 + vUv.y * 3.0);
                vec3 warmSun = vec3(1.0, 0.72, 0.36);
                float alpha = edgeX * topFade * botFade * 0.095 * shimmer;
                if (alpha < 0.002) discard;
                gl_FragColor = vec4(warmSun, alpha);
            }
        `
    });
}

/**
 * SPIRITED AWAY — GRAND ABURAYA BATHHOUSE INTERIOR (Multi-Tier Isolated Realm)
 *
 * Implements the exact isolated-realm contract matching SuzumeRealm & WeatheringRealm:
 *   - scene, worldId = 'aburaya_bath', isIsolatedRealm = true, bounds
 *   - getTerrainHeight(x, z), getWalkableHeight(x, z), resolveCollision(px, pz, nx, nz, r)
 *   - surfaceAt(x, z), cameraClearance(focus, dir, dist), syncShadow(game), update(delta, game)
 */
export class AburayaRealm {
    constructor() {
        this.worldId = 'aburaya_bath';
        this.isIsolatedRealm = true;
        this.bounds = ABURAYA_BATH_BOUNDS;
        this.solids = [];
        this.time = 0;

        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x1c0f0d);
        this.scene.fog = new THREE.FogExp2(0x2c1712, 0.0145);
        safeSetEnvMood(this.scene, 'kataware');

        this.bathWaterMaterials = [];
        this.spoutStreamMaterial = null;
        this.lightShaftMaterial = null;
        this.steamPoints = null;
        this.steamData = null;
        this.floatingBuckets = [];
        this.norenMesh = null;
        this.hearthLight = null;
        this.hearthEmberMat = null;
        this.haloMeshes = [];

        this.activeHerbalRecipe = null;
        this._targetDeep = new THREE.Color(ABURAYA_DEFAULT_BATH.deep);
        this._targetShallow = new THREE.Color(ABURAYA_DEFAULT_BATH.shallow);
        this._targetSteam = new THREE.Color(ABURAYA_DEFAULT_BATH.steam);
        this.herbalFloatMesh = null;
        this._herbalFloatSeeds = [];
        this._floatDummy = new THREE.Object3D();
        this._splashRing = null;
        this._splashAge = 99;
        this._bellPulse = 0;

        this.setupLights();
        this.setupColliders();
        this.buildInterior();
        this.buildWaterAndSpouts();
        this.buildHerbalFloats();
        this.buildSplashRing();
        this.buildLightShafts();
        this.buildSteamPlumes();
    }

    setupLights() {
        // Warm golden clerestory sky bounce + deep cedar floor bounce
        this.hemiLight = new THREE.HemisphereLight(0xffcb8c, 0x3b2117, 1.24);
        this.scene.add(this.hemiLight);

        // Key diagonal golden sunset/clerestory light casting soft shadows across the grand hall
        this.sunLight = new THREE.DirectionalLight(0xffb466, 1.48);
        this.sunLight.position.set(16, 19, 10);
        this.sunLight.target.position.set(-4, 0, -3);
        this.sunLight.castShadow = true;
        this.sunLight.shadow.mapSize.set(1024, 1024);
        this.sunLight.shadow.camera.near = 2;
        this.sunLight.shadow.camera.far = 52;
        this.sunLight.shadow.camera.left = -20;
        this.sunLight.shadow.camera.right = 20;
        this.sunLight.shadow.camera.top = 18;
        this.sunLight.shadow.camera.bottom = -18;
        this.sunLight.shadow.bias = -0.0005;
        this.sunLight.shadow.normalBias = 0.025;
        this.scene.add(this.sunLight);
        this.scene.add(this.sunLight.target);

        this._sunDir = new THREE.Vector3().subVectors(this.sunLight.position, this.sunLight.target.position).normalize();
        this._sunRight = new THREE.Vector3().crossVectors(new THREE.Vector3(0, 1, 0), this._sunDir).normalize();
        this._sunUp = new THREE.Vector3().crossVectors(this._sunDir, this._sunRight).normalize();

        // Warm interior lantern & hearth point lights (no shadow maps -> 60 FPS!)
        this.bathLight = new THREE.PointLight(0xffb764, 24, 28, 1.55);
        this.bathLight.position.set(-4.0, 6.8, -2.5);
        this.scene.add(this.bathLight);

        this.hearthLight = new THREE.PointLight(0xff6b26, 26, 20, 1.65);
        this.hearthLight.position.set(-2.0, 2.3, -9.0);
        this.scene.add(this.hearthLight);

        this.lobbyLight = new THREE.PointLight(0xffaa56, 20, 26, 1.55);
        this.lobbyLight.position.set(5.5, 5.8, 8.2);
        this.scene.add(this.lobbyLight);

        this.galleryLight = new THREE.PointLight(0xff9c4a, 18, 28, 1.55);
        this.galleryLight.position.set(-8.0, 11.2, -7.5);
        this.scene.add(this.galleryLight);
    }

    addSolid(minX, maxX, minZ, maxZ) {
        this.solids.push({
            x: (minX + maxX) * 0.5,
            z: (minZ + maxZ) * 0.5,
            halfX: (maxX - minX) * 0.5,
            halfZ: (maxZ - minZ) * 0.5
        });
    }

    setupColliders() {
        // 1. 2F Overlook Balcony / Ground-floor architectural separator walls
        //    (keeps y = 0 and y = 5.4 strictly separated everywhere except the staircase foot!)
        this.addSolid(-13.0, 11.2, -10.55, -10.15);   // North Kamaji wall & 2F north balustrade
        this.addSolid(-13.15, -12.75, -10.35, 7.55);  // West wash station wall & 2F west balustrade
        this.addSolid(-16.8, -12.75, 7.35, 7.75);     // West 2F balcony south end rail
        this.addSolid(10.88, 11.22, -10.35, 5.50);    // Staircase west stringer & east landing rail
        this.addSolid(14.78, 15.12, -3.50, 5.50);     // Staircase east stringer wall
        this.addSolid(14.78, 16.8, -3.70, -3.30);     // East upper landing south rail

        // 2. Reception Desk & Bath-Token Rack (ground lobby, x: 4.2..8.2, z: 7.8..9.8)
        this.addSolid(4.2, 8.2, 7.8, 9.8);

        // 3. Main Grand Herbal Bath rim curbs (x: -9.0..1.0, z: -6.5..1.5), leaving south entry (-5.6..-2.4) open!
        this.addSolid(-9.05, -8.45, -6.55, 1.55);     // West rim
        this.addSolid(-9.05, 1.05, -6.55, -5.95);     // North rim & dragon pedestal
        this.addSolid(0.45, 1.05, -6.55, 1.55);       // East rim
        this.addSolid(-9.05, -5.60, 0.95, 1.55);      // South-west rim
        this.addSolid(-2.40, 1.05, 0.95, 1.55);       // South-east rim

        // 4. Upper Private Cedar Bath rim curbs (x: 5.5..10.6, z: -8.8..-2.0), leaving south entry (7.15..8.95) open!
        this.addSolid(5.45, 5.95, -8.85, -1.95);      // West rim & bamboo screen
        this.addSolid(5.45, 10.65, -8.85, -8.35);     // North rim & dragon pedestal
        this.addSolid(10.15, 10.65, -8.85, -1.95);    // East rim
        this.addSolid(5.45, 7.15, -2.45, -1.95);      // South-west rim
        this.addSolid(8.95, 10.65, -2.45, -1.95);     // South-east rim

        // 5. Flanking hall lobby pillars at (x = ±9.6, z = 6.5)
        this.addSolid(-10.02, -9.18, 6.08, 6.92);
        this.addSolid(9.18, 10.02, 6.08, 6.92);
    }

    buildInterior() {
        const timber = createCraftBuilder(this.scene, agedCedar(), {
            roughness: 0.44,
            metalness: 0.08,
            uvScale: 1.8,
            normalScale: 0.62,
            name: 'AburayaIntTimber',
            cameraSolid: true,
            haloColor: 0xffa04a,
            haloSize: 2.0,
            haloOpacity: 0.44
        });

        const stone = createCraftBuilder(this.scene, graniteMoss(), {
            roughness: 0.56,
            metalness: 0.05,
            uvScale: 2.4,
            normalScale: 0.85,
            name: 'AburayaIntStone',
            cameraSolid: true
        });

        const tiles = createCraftBuilder(this.scene, ceramicTile(), {
            roughness: 0.34,
            metalness: 0.08,
            uvScale: 2.0,
            normalScale: 0.82,
            name: 'AburayaIntTiles',
            cameraSolid: true
        });

        const brass = createCraftBuilder(this.scene, enamelPaintedMetal(), {
            roughness: 0.28,
            metalness: 0.72,
            uvScale: 1.6,
            normalScale: 0.45,
            name: 'AburayaIntBrass',
            cameraSolid: false
        });

        const crimson = 0xab201a;
        const brightCrimson = 0xc62a20;
        const deepCrimson = 0x7a1612;
        const darkWalnut = 0x2a1813;
        const warmCedar = 0x7c4b30;
        const hinoki = 0xb98552;
        const warmPlaster = 0xe8d4ae;
        const agedPlaster = 0xdcc59b;
        const wetGranite = 0x626761;
        const darkSlate = 0x3b4042;
        const mossCurb = 0x526444;
        const jadeTile = 0x2c5c52;
        const creamTile = 0xd6c7a5;
        const goldBrass = 0xdca94a;
        const brightGold = 0xecc063;
        const castIron = 0x23262a;
        const brick = 0x6e372b;
        const carpetRed = 0x991b1c;

        // =====================================================================
        // 1. GRAND ATRIUM SHELL, FLOORS & COFFERED TIMBER CEILING (36m x 30m x 20m)
        // =====================================================================
        // Wet granite flagstone bath hall floor (z: -14.8..+6.5)
        stone.box(darkSlate, 35.6, 0.36, 21.4, 0, -0.22, -4.2);
        const flagCols = 14;
        const flagRows = 9;
        const tileW = 34.0 / flagCols;
        const tileD = 20.6 / flagRows;
        for (let r = 0; r < flagRows; r++) {
            for (let c = 0; c < flagCols; c++) {
                const fx = -17.0 + (c + 0.5) * tileW;
                const fz = -14.1 + (r + 0.5) * tileD;
                // Skip open interior basins of both baths so underwater tile bed shows cleanly!
                const inMain = fx > -8.6 && fx < 0.6 && fz > -6.1 && fz < 1.1;
                const inPriv = fx > 5.8 && fx < 10.2 && fz > -8.4 && fz < -2.3;
                if (inMain || inPriv) continue;
                const shade = (r + c) % 2 === 0 ? wetGranite : 0x565b55;
                stone.box(shade, tileW - 0.05, 0.08, tileD - 0.05, fx, -0.04, fz);
            }
        }

        // Polished warm cedar reception lobby deck (z: +6.5..+14.8)
        timber.box(darkWalnut, 35.6, 0.28, 8.4, 0, -0.16, 10.65);
        for (let i = 0; i < 12; i++) {
            const pz = 6.75 + i * 0.68;
            timber.box(i % 2 === 0 ? warmCedar : 0x6e4129, 34.4, 0.04, 0.64, 0, -0.02, pz);
        }
        // Subtle transition stone threshold between reception lobby & wet bath hall
        stone.box(darkSlate, 34.2, 0.06, 0.36, 0, -0.01, 6.50);

        // Outer structural walls (East x=+17.4, West x=-17.4, North z=-14.4, South z=+14.4)
        // Lower dark-walnut dado + upper warm cream shoji/plaster frieze up to y = 18.2m
        // North wall
        timber.box(darkWalnut, 35.6, 5.6, 0.8, 0, 2.8, -14.4);
        timber.box(warmPlaster, 35.6, 12.6, 0.8, 0, 11.9, -14.4);
        // South wall (with grand exit door recess at x = 0)
        timber.box(darkWalnut, 13.8, 5.6, 0.8, -10.8, 2.8, 14.4);
        timber.box(darkWalnut, 13.8, 5.6, 0.8, 10.8, 2.8, 14.4);
        timber.box(darkWalnut, 8.0, 1.4, 0.8, 0, 4.9, 14.4);
        timber.box(warmPlaster, 35.6, 12.6, 0.8, 0, 11.9, 14.4);
        // West wall
        timber.box(darkWalnut, 0.8, 5.6, 29.6, -17.4, 2.8, 0);
        timber.box(warmPlaster, 0.8, 12.6, 29.6, -17.4, 11.9, 0);
        // East wall
        timber.box(darkWalnut, 0.8, 5.6, 29.6, 17.4, 2.8, 0);
        timber.box(warmPlaster, 0.8, 12.6, 29.6, 17.4, 11.9, 0);

        // Grand dark-walnut horizontal cornice bands & vertical wall pilasters
        for (const cy of [5.45, 9.8, 14.8, 17.6]) {
            timber.box(darkWalnut, 35.0, 0.36, 0.42, 0, cy, -13.95);
            timber.box(darkWalnut, 35.0, 0.36, 0.42, 0, cy, 13.95);
            timber.box(darkWalnut, 0.42, 0.36, 28.4, -16.95, cy, 0);
            timber.box(darkWalnut, 0.42, 0.36, 28.4, 16.95, cy, 0);
        }

        // Glowing warm amber shoji clerestory windows along upper walls (y = 12.3m)
        for (const wz of [-9.5, -3.5, 2.5, 8.5]) {
            timber.kumikoWindow(16.95, 12.3, wz, 4.4, 3.8, {
                frameColor: darkWalnut,
                glowColor: 0xffc970,
                cols: 6,
                rows: 4,
                ry: -Math.PI * 0.5,
                depth: 0.22,
                addHalo: true
            });
            timber.kumikoWindow(-16.95, 12.3, wz, 4.4, 3.8, {
                frameColor: darkWalnut,
                glowColor: 0xffb960,
                cols: 6,
                rows: 4,
                ry: Math.PI * 0.5,
                depth: 0.22,
                addHalo: false
            });
        }
        for (const wx of [-10.5, -3.5, 3.5, 10.5]) {
            timber.kumikoWindow(wx, 12.3, -13.95, 4.8, 3.8, {
                frameColor: darkWalnut,
                glowColor: 0xffbe64,
                cols: 6,
                rows: 4,
                ry: 0,
                depth: 0.22,
                addHalo: wx === -3.5 || wx === 3.5
            });
            timber.kumikoWindow(wx, 12.3, 13.95, 4.8, 3.8, {
                frameColor: darkWalnut,
                glowColor: 0xffcc74,
                cols: 6,
                rows: 4,
                ry: Math.PI,
                depth: 0.22,
                addHalo: wx === -3.5 || wx === 3.5
            });
        }

        // Soaring coffered dark-walnut ceiling with hammer-beam rafters & central lantern skylight (y = 17.6..19.2m)
        timber.box(0x20120e, 36.0, 0.5, 30.0, 0, 18.8, 0);
        // Sloped side eaves giving authentic Japanese temple ceiling volume
        timber.box(darkWalnut, 35.2, 0.42, 7.6, 0, 17.65, -10.8, 0.24, 0, 0);
        timber.box(darkWalnut, 35.2, 0.42, 7.6, 0, 17.65, 10.8, -0.24, 0, 0);
        for (const bx of [-13.0, -7.8, -2.6, 2.6, 7.8, 13.0]) {
            timber.box(darkWalnut, 0.52, 0.72, 28.4, bx, 17.4, 0);
            timber.box(crimson, 0.58, 0.16, 28.4, bx, 17.02, 0);
            brass.box(goldBrass, 0.62, 0.12, 0.62, bx, 17.02, -10.35);
            brass.box(goldBrass, 0.62, 0.12, 0.62, bx, 17.02, 6.5);
        }
        for (const bz of [-10.35, -4.5, 1.5, 6.5]) {
            timber.box(darkWalnut, 34.4, 0.62, 0.48, 0, 17.7, bz);
        }
        // Central glowing Sekizenkan-inspired lantern skylight well (x: -4..+4, z: -5..+1, y = 18.2m)
        timber.box(crimson, 8.8, 0.55, 6.6, 0, 18.25, -2.0);
        timber.box(0xffdd94, 7.6, 0.18, 5.4, 0, 18.42, -2.0, 0, 0, 0, true);
        for (let k = -2; k <= 2; k++) {
            timber.box(darkWalnut, 0.12, 0.22, 5.4, k * 1.45, 18.30, -2.0);
        }
        for (let k = -1; k <= 1; k++) {
            timber.box(darkWalnut, 7.6, 0.22, 0.12, 0, 18.30, -2.0 + k * 1.65);
        }

        // Grand crimson-lacquer structural atrium columns with gleaming brass collars!
        const majorPillars = [
            [-12.95, -10.35], [-7.8, -10.35], [-2.6, -10.35], [2.6, -10.35], [7.8, -10.35], [11.05, -10.35],
            [-12.95, -4.5], [-12.95, 1.5], [-12.95, 7.45],
            [11.05, -3.5], [11.05, 5.45],
            [-9.6, 6.5], [9.6, 6.5]
        ];
        for (const [px, pz] of majorPillars) {
            const tall = !(px === 11.05 && pz === 5.45);
            const colH = tall ? 17.4 : 5.5;
            stone.column(darkSlate, 0.42, 0.48, 0.46, px, 0.23, pz, 10);
            timber.column(crimson, 0.30, 0.34, colH, px, colH * 0.5, pz, 12);
            brass.column(goldBrass, 0.38, 0.38, 0.24, px, 0.58, pz, 12);
            brass.column(goldBrass, 0.36, 0.36, 0.18, px, 5.18, pz, 12);
            if (tall) {
                brass.column(goldBrass, 0.35, 0.35, 0.18, px, 10.2, pz, 12);
                brass.column(brightGold, 0.36, 0.36, 0.20, px, 16.6, pz, 12);
                timber.box(darkWalnut, 0.92, 0.34, 0.92, px, 16.95, pz);
            }
        }

        // =====================================================================
        // 2. TWO GIANT STEAMING HERBAL SOAKING BATHS
        // =====================================================================
        // 2A. Main Grand Herbal Bath (x: -9.0..1.0, z: -6.5..1.5)
        // Dark tiled underwater basin floor (y = -0.35) & submerged sitting bench ledge (y = 0.08)
        tiles.box(jadeTile, 9.2, 0.14, 7.2, -4.0, -0.35, -2.5);
        tiles.box(0x234a43, 9.0, 0.44, 0.72, -4.0, -0.06, -5.65);
        tiles.box(0x234a43, 0.72, 0.44, 6.8, -8.15, -0.06, -2.5);
        tiles.box(0x234a43, 0.72, 0.44, 6.8, 0.15, -0.06, -2.5);
        // Carved mossy granite outer rim curbs (y = 0..0.44) leaving south entry (-5.6..-2.4) open!
        stone.box(wetGranite, 0.62, 0.46, 8.0, -8.74, 0.23, -2.5);
        stone.box(wetGranite, 10.1, 0.46, 0.62, -4.0, 0.23, -6.24);
        stone.box(wetGranite, 0.62, 0.46, 8.0, 0.74, 0.23, -2.5);
        stone.box(wetGranite, 3.45, 0.46, 0.62, -7.32, 0.23, 1.24);
        stone.box(wetGranite, 3.45, 0.46, 0.62, -0.68, 0.23, 1.24);
        // Chamfered mossy top coping lips on granite rims
        stone.box(mossCurb, 0.70, 0.08, 8.1, -8.74, 0.47, -2.5);
        stone.box(mossCurb, 10.2, 0.08, 0.70, -4.0, 0.47, -6.24);
        stone.box(mossCurb, 0.70, 0.08, 8.1, 0.74, 0.47, -2.5);
        stone.box(mossCurb, 3.52, 0.08, 0.70, -7.32, 0.47, 1.24);
        stone.box(mossCurb, 3.52, 0.08, 0.70, -0.68, 0.47, 1.24);
        // Open stepped hinoki cedar south entry (x: -5.6..-2.4, z: 0.9..1.75)
        timber.box(hinoki, 3.22, 0.12, 0.56, -4.0, 0.06, 1.48);
        timber.box(warmCedar, 3.22, 0.22, 0.58, -4.0, 0.11, 0.96);
        // Ornate carved stone plinth & Golden-Brass Dragon-Head Spout at (-4.0, 1.38, -6.18)
        this.buildDragonSpout(stone, brass, -4.0, -6.20, 0);

        // 2B. Upper Private Cedar Bath (x: 5.5..10.6, z: -8.8..-2.0)
        tiles.box(0x285449, 4.4, 0.14, 6.2, 8.05, -0.35, -5.4);
        // Thick hinoki cedar timber walls & coping rims (leaving south entry 7.15..8.95 open!)
        timber.box(hinoki, 0.50, 0.50, 6.85, 5.70, 0.25, -5.4);
        timber.box(hinoki, 5.15, 0.50, 0.50, 8.05, 0.25, -8.60);
        timber.box(hinoki, 0.50, 0.50, 6.85, 10.40, 0.25, -5.4);
        timber.box(hinoki, 1.70, 0.50, 0.50, 6.30, 0.25, -2.20);
        timber.box(hinoki, 1.70, 0.50, 0.50, 9.80, 0.25, -2.20);
        brass.box(goldBrass, 0.54, 0.08, 0.54, 5.70, 0.52, -8.60);
        brass.box(goldBrass, 0.54, 0.08, 0.54, 10.40, 0.52, -8.60);
        brass.box(goldBrass, 0.54, 0.08, 0.54, 5.70, 0.52, -2.20);
        brass.box(goldBrass, 0.54, 0.08, 0.54, 10.40, 0.52, -2.20);
        // Stepped cedar entry (x: 7.15..8.95)
        timber.box(warmCedar, 1.82, 0.14, 0.54, 8.05, 0.07, -1.96);
        timber.box(hinoki, 1.82, 0.22, 0.54, 8.05, 0.11, -2.42);
        // Dragon-Head Spout on north rim of Private Cedar Bath
        this.buildDragonSpout(stone, brass, 8.05, -8.52, 0);

        // Bamboo privacy screen framing west side of Private Cedar Bath (x = 5.65, z = -8.2..-3.0)
        timber.box(darkWalnut, 0.12, 2.25, 0.12, 5.65, 1.62, -8.1);
        timber.box(darkWalnut, 0.12, 2.25, 0.12, 5.65, 1.62, -5.6);
        timber.box(darkWalnut, 0.12, 2.25, 0.12, 5.65, 1.62, -3.1);
        timber.box(warmCedar, 0.14, 0.10, 5.15, 5.65, 2.68, -5.6);
        timber.box(warmCedar, 0.14, 0.10, 5.15, 5.65, 0.88, -5.6);
        for (let i = 0; i < 22; i++) {
            const bz = -7.95 + i * 0.225;
            timber.column(i % 2 ? 0x89945a : 0x76834c, 0.036, 0.040, 1.90, 5.65, 1.78, bz, 6);
        }
        // Two carved stone toro lanterns flanking the Private Cedar Bath
        for (const [lx, lz] of [[4.85, -8.65], [4.85, -2.15]]) {
            stone.column(darkSlate, 0.34, 0.42, 0.20, lx, 0.10, lz, 8);
            stone.column(wetGranite, 0.15, 0.20, 0.72, lx, 0.56, lz, 8);
            stone.box(darkSlate, 0.62, 0.08, 0.62, lx, 0.96, lz);
            timber.box(0xffc366, 0.38, 0.40, 0.38, lx, 1.20, lz, 0, 0, 0, true);
            timber.halos.push(lx, 1.22, lz);
            stone.column(mossCurb, 0.10, 0.52, 0.28, lx, 1.52, lz, 8);
        }

        // =====================================================================
        // 3. STORYTELLING PROPS: WASHING STATIONS, HINOKI STOOLS, BUCKETS & TOWELS
        // =====================================================================
        // West wall ceramic tile wainscot + 5 brass shower tap washing stations along x = -12.7
        tiles.box(creamTile, 0.22, 2.4, 17.6, -12.78, 1.2, -1.4);
        tiles.box(jadeTile, 0.24, 0.24, 17.6, -12.76, 2.42, -1.4);
        tiles.box(jadeTile, 0.24, 0.34, 17.6, -12.76, 0.17, -1.4);
        stone.box(darkSlate, 0.68, 0.18, 15.2, -12.35, 0.09, -1.4);

        for (let i = 0; i < 5; i++) {
            const wz = -6.8 + i * 2.55;
            // Warm bath mirror with cedar frame
            timber.box(darkWalnut, 0.08, 0.92, 0.68, -12.64, 1.48, wz);
            tiles.box(0xb6ccd0, 0.04, 0.78, 0.54, -12.59, 1.48, wz);
            // Brass shelf & twin hot/cold shower faucets + overhead shower pipe
            timber.box(hinoki, 0.26, 0.06, 0.85, -12.52, 0.82, wz);
            brass.box(goldBrass, 0.18, 0.08, 0.36, -12.56, 0.62, wz);
            brass.column(goldBrass, 0.025, 0.025, 1.25, -12.62, 1.25, wz + 0.28, 6);
            brass.column(brightGold, 0.075, 0.03, 0.10, -12.46, 1.88, wz + 0.28, 8, 0, 0, -0.5);
            // Low hinoki washing stool & wooden pouring bucket
            timber.box(hinoki, 0.34, 0.06, 0.44, -11.78, 0.34, wz);
            timber.box(warmCedar, 0.30, 0.32, 0.06, -11.78, 0.16, wz - 0.16);
            timber.box(warmCedar, 0.30, 0.32, 0.06, -11.78, 0.16, wz + 0.16);
            this.buildHinokiBucket(timber, brass, -12.15, 0.18, wz - 0.38, i % 2 === 0);
        }

        // Perched hinoki buckets & folded cream towels on the bath rims
        this.buildHinokiBucket(timber, brass, -8.74, 0.51, -0.35, true);
        this.buildHinokiBucket(timber, brass, 0.74, 0.51, -4.45, false);
        this.buildHinokiBucket(timber, brass, 5.70, 0.50, -3.55, true);
        // Folded white/cream onsen towels on rim ledges
        for (const [tx, ty, tz, ry] of [
            [-8.74, 0.54, -4.2, 0.12],
            [0.74, 0.54, -0.6, -0.18],
            [9.95, 0.53, -2.2, 0.25]
        ]) {
            timber.box(0xf4ead4, 0.38, 0.065, 0.26, tx, ty, tz, 0, ry);
            timber.box(0xe9dcc0, 0.36, 0.045, 0.24, tx, ty + 0.055, tz, 0, ry + 0.08);
        }

        // =====================================================================
        // 4. KAMAJI'S HERBAL APOTHECARY DRAWER WALL & GLOWING BOILER HEARTH (z = -10.35)
        // =====================================================================
        // Structural timber backing wall under North 2F Balcony (z = -10.4)
        timber.box(darkWalnut, 24.4, 5.4, 0.44, -0.9, 2.7, -10.45);
        // Arch-topped brick Boiler Hearth at center (x = -2.0, z = -10.2)
        stone.box(brick, 4.6, 3.6, 0.92, -2.0, 1.8, -10.22);
        stone.box(darkSlate, 5.1, 0.30, 1.24, -2.0, 0.15, -10.12);
        stone.box(darkSlate, 4.9, 0.26, 1.04, -2.0, 3.68, -10.22);
        // Deep firebox recess + cast-iron furnace arch & vertical grate bars
        stone.box(0x160b08, 2.6, 1.85, 0.42, -2.0, 1.25, -9.96);
        brass.box(castIron, 2.95, 0.18, 0.16, -2.0, 2.20, -9.74);
        for (let k = -3; k <= 3; k++) {
            brass.column(castIron, 0.032, 0.032, 1.85, -2.0 + k * 0.38, 1.25, -9.74, 6);
        }
        // Gleaming brass boiler tank hood & rising curved steam pipes climbing into the rafters!
        brass.column(0x9b6d2e, 0.95, 1.05, 1.35, -2.0, 4.45, -10.25, 12);
        brass.column(goldBrass, 1.08, 1.08, 0.14, -2.0, 4.02, -10.25, 12);
        brass.column(goldBrass, 1.08, 1.08, 0.14, -2.0, 4.88, -10.25, 12);
        for (const px of [-3.4, -2.6, -1.4, -0.6]) {
            brass.column(goldBrass, 0.11, 0.11, 13.6, px, 10.6, -10.18, 10);
            for (const ry of [5.4, 8.8, 12.6, 16.0]) {
                brass.column(brightGold, 0.16, 0.16, 0.12, px, ry, -10.18, 10);
            }
        }
        // Horizontal collector manifold pipe & brass pressure valve wheels
        brass.column(goldBrass, 0.13, 0.13, 4.2, -2.0, 4.72, -9.85, 10, 0, 0, Math.PI * 0.5);
        for (const vx of [-3.4, -0.6]) {
            brass.column(crimson, 0.24, 0.24, 0.05, vx, 3.2, -9.66, 12, Math.PI * 0.5);
            brass.column(brightGold, 0.07, 0.07, 0.12, vx, 3.2, -9.70, 8, Math.PI * 0.5);
        }

        // Glowing molten boiler coal bed mesh (animated flicker in update!)
        const emberMat = new THREE.MeshBasicMaterial({
            color: new THREE.Color(2.2, 0.72, 0.18),
            toneMapped: false
        });
        this.hearthEmberMat = emberMat;
        const emberMesh = new THREE.Mesh(new THREE.BoxGeometry(2.45, 0.55, 0.55), emberMat);
        emberMesh.position.set(-2.0, 0.62, -9.92);
        this.scene.add(emberMesh);
        timber.halos.push(-2.0, 1.15, -9.62);

        // Towering Herbal Apothecary Drawer Cabinets flanking Kamaji's Boiler Hearth (left & right wings)
        const apothTex = createApothecaryWallTexture();
        const apothMat = new THREE.MeshStandardMaterial({
            map: apothTex,
            roughness: 0.52,
            metalness: 0.12
        });
        for (const [cx, cw] of [[-8.6, 7.6], [4.6, 7.8]]) {
            timber.box(darkWalnut, cw + 0.36, 4.75, 0.68, cx, 2.42, -10.22);
            const panel = new THREE.Mesh(new THREE.PlaneGeometry(cw, 4.45), apothMat);
            panel.position.set(cx, 2.42, -9.86);
            panel.receiveShadow = true;
            this.scene.add(panel);
            // Low cedar apothecary counter shelf with herb jars
            timber.box(warmCedar, cw + 0.24, 0.12, 0.55, cx, 0.96, -9.74);
        }

        // =====================================================================
        // 5. WALKABLE GRAND RED-CARPETED STAIRCASE (x: 11.2..14.8, z: 5.5 -> -3.5)
        //    -> 2ND-FLOOR OVERLOOK GALLERY BALCONY (y = 5.4m)
        // =====================================================================
        const steps = 24;
        const stairStartZ = 5.5;
        const stairEndZ = -3.5;
        const stairRise = 5.4;
        const dzStep = (stairStartZ - stairEndZ) / steps;
        const dyStep = stairRise / steps;

        // Solid under-stair cedar carriage housing
        for (let i = 0; i < steps; i++) {
            const zFront = stairStartZ - i * dzStep;
            const zMid = zFront - dzStep * 0.5;
            const yTop = (i + 1) * dyStep;
            // Cedar tread + riser + solid backing
            timber.box(warmCedar, 3.64, yTop, dzStep + 0.02, 13.0, yTop * 0.5, zMid);
            // Rich crimson brocade stair runner carpet (2.3m wide center runner)
            timber.box(carpetRed, 2.34, 0.035, dzStep + 0.01, 13.0, yTop + 0.015, zMid);
            // Gleaming brass carpet rod tucked at each riser crease
            brass.column(goldBrass, 0.024, 0.024, 2.44, 13.0, yTop - dyStep + 0.04, zFront - 0.03, 6, 0, 0, Math.PI * 0.5);
        }

        // Sloped crimson-lacquer stair stringer walls & handrails on x = 11.10 & x = 14.90
        const stairLen = Math.hypot(stairStartZ - stairEndZ, stairRise);
        const stairPitch = Math.atan2(stairRise, stairStartZ - stairEndZ);
        for (const sx of [11.08, 14.92]) {
            timber.box(darkWalnut, 0.26, 0.65, stairLen + 0.4, sx, stairRise * 0.5 + 0.1, (stairStartZ + stairEndZ) * 0.5, stairPitch, 0, 0);
            timber.box(brightCrimson, 0.18, 0.14, stairLen + 0.3, sx, stairRise * 0.5 + 1.05, (stairStartZ + stairEndZ) * 0.5, stairPitch, 0, 0);
            timber.box(crimson, 0.12, 0.10, stairLen + 0.2, sx, stairRise * 0.5 + 0.62, (stairStartZ + stairEndZ) * 0.5, stairPitch, 0, 0);
            // Foot & top ornate vermilion newel posts with golden giboshi caps
            for (const [nz, ny] of [[5.52, 0.0], [-3.52, 5.4]]) {
                timber.box(brightCrimson, 0.24, 1.32, 0.24, sx, ny + 0.66, nz);
                brass.column(brightGold, 0.08, 0.13, 0.24, sx, ny + 1.42, nz, 10);
                brass.column(goldBrass, 0.03, 0.08, 0.12, sx, ny + 1.58, nz, 8);
            }
            // Intermediate stair balusters
            for (let k = 1; k < 10; k++) {
                const frac = k / 10;
                const bz = stairStartZ - frac * (stairStartZ - stairEndZ);
                const by = frac * stairRise;
                timber.box(deepCrimson, 0.07, 0.96, 0.07, sx, by + 0.55, bz);
            }
        }
        // Welcoming stair-foot hanging lanterns
        timber.lantern(11.08, 3.6, 5.52, { style: 'hanging', scale: 0.72, glowColor: 0xff8442, addHalo: true });
        timber.lantern(14.92, 3.6, 5.52, { style: 'hanging', scale: 0.72, glowColor: 0xff8442, addHalo: true });

        // 2ND-FLOOR OVERLOOK GALLERY BALCONY DECK (y = 5.4m)
        // East upper landing (x: 11.0..17.0, z: -14.0..-3.5)
        timber.box(warmCedar, 6.2, 0.36, 10.6, 14.05, 5.22, -8.75);
        timber.box(darkWalnut, 6.2, 5.05, 10.6, 14.05, 2.52, -8.75); // solid ground-floor backing under east landing
        // North 2F overlook gallery (x: -17.0..11.2, z: -14.0..-10.35)
        timber.box(warmCedar, 28.4, 0.36, 3.75, -2.9, 5.22, -12.18);
        // West 2F overlook gallery (x: -17.0..-12.95, z: -10.35..7.55)
        timber.box(warmCedar, 4.15, 0.36, 18.0, -14.95, 5.22, -1.4);
        timber.box(darkWalnut, 4.15, 5.05, 18.0, -14.95, 2.52, -1.4); // solid backing behind west washing wall
        // Crimson lacquer fascia trim running around the entire 2F balcony rim
        timber.box(crimson, 24.4, 0.42, 0.24, -0.9, 5.24, -10.28);
        timber.box(crimson, 0.24, 0.42, 18.0, -12.90, 5.24, -1.4);
        timber.box(crimson, 0.24, 0.42, 7.0, 11.04, 5.24, -6.95);
        brass.box(goldBrass, 24.4, 0.08, 0.28, -0.9, 5.44, -10.26);
        brass.box(goldBrass, 0.28, 0.08, 18.0, -12.88, 5.44, -1.4);

        // 2F Crimson-Lacquer Balustrades with golden corner caps overlooking the grand bath!
        const addBalconyRail = (x0, z0, x1, z1, posts) => {
            const dx = x1 - x0;
            const dz = z1 - z0;
            const len = Math.hypot(dx, dz);
            const ry = Math.atan2(dx, dz);
            const mx = (x0 + x1) * 0.5;
            const mz = (z0 + z1) * 0.5;
            timber.box(brightCrimson, 0.14, 0.11, len, mx, 6.46, mz, 0, ry);
            timber.box(crimson, 0.10, 0.08, len, mx, 5.96, mz, 0, ry);
            timber.box(deepCrimson, 0.12, 0.12, len, mx, 5.48, mz, 0, ry);
            for (let i = 0; i <= posts; i++) {
                const f = i / posts;
                const px = x0 + dx * f;
                const pz = z0 + dz * f;
                const major = i === 0 || i === posts || i % 4 === 0;
                timber.box(major ? brightCrimson : deepCrimson, major ? 0.18 : 0.065, major ? 1.16 : 0.96, major ? 0.18 : 0.065, px, major ? 5.98 : 5.96, pz);
                if (major) {
                    brass.column(brightGold, 0.06, 0.105, 0.18, px, 6.64, pz, 8);
                }
            }
        };
        addBalconyRail(-12.95, -10.35, 11.05, -10.35, 24);  // North balcony overlooking Grand Bath
        addBalconyRail(-12.95, -10.35, -12.95, 7.50, 16);   // West balcony overlooking Grand Bath
        addBalconyRail(-16.85, 7.50, -12.95, 7.50, 4);      // West balcony south end
        addBalconyRail(11.05, -10.35, 11.05, -3.50, 8);     // East upper landing west edge
        addBalconyRail(14.92, -3.50, 16.85, -3.50, 2);      // East upper landing south lip

        // 2F Glowing Shoji Guest-Suite Sliding Doors along North & West Gallery Walls
        for (const gx of [-11.0, -5.5, 0.0, 5.5, 12.2]) {
            timber.kumikoWindow(gx, 7.35, -13.92, 3.6, 3.4, {
                frameColor: darkWalnut,
                glowColor: 0xffc668,
                cols: 6,
                rows: 4,
                ry: 0,
                depth: 0.18,
                addHalo: false
            });
        }
        for (const gz of [-6.5, -1.0, 4.2]) {
            timber.kumikoWindow(-16.92, 7.35, gz, 3.6, 3.4, {
                frameColor: darkWalnut,
                glowColor: 0xffbe62,
                cols: 6,
                rows: 4,
                ry: Math.PI * 0.5,
                depth: 0.18,
                addHalo: false
            });
        }

        // Hanging Red-and-Cream Chochin Lanterns along the 2F Gallery Eaves!
        for (const lx of [-10.2, -5.2, -0.2, 4.8, 9.6]) {
            timber.lantern(lx, 9.55, -10.20, {
                style: 'hanging',
                scale: 0.78,
                glowColor: Math.abs(lx) < 1 ? 0xffcb6e : 0xff7040,
                addHalo: true
            });
        }
        for (const lz of [-7.5, -2.5, 2.5, 6.4]) {
            timber.lantern(-12.80, 9.55, lz, {
                style: 'hanging',
                scale: 0.76,
                glowColor: lz < 0 ? 0xff7642 : 0xffc566,
                addHalo: true
            });
        }

        // 2F Corridor Hanging Scrolls (Kakejiku) & Cedar Pedestal Accent Pieces (0 extra draw calls)
        for (const sx of [-8.25, -2.75, 2.75, 8.85]) {
            timber.box(0x6e3a28, 0.86, 1.82, 0.05, sx, 7.65, -13.94);
            timber.box(0xf4e8cd, 0.68, 1.44, 0.06, sx, 7.68, -13.92);
            timber.box(0xc84b31, 0.24, 0.24, 0.07, sx, 7.98, -13.90);
            brass.column(goldBrass, 0.03, 0.03, 0.96, sx, 6.72, -13.91, 6, 0, 0, Math.PI * 0.5);
            brass.column(goldBrass, 0.03, 0.03, 0.96, sx, 8.56, -13.91, 6, 0, 0, Math.PI * 0.5);
        }
        for (const sz of [-3.75, 1.65]) {
            timber.box(0x6e3a28, 0.05, 1.82, 0.86, -16.94, 7.65, sz);
            timber.box(0xf4e8cd, 0.06, 1.44, 0.68, -16.92, 7.68, sz);
            timber.box(0x3a645a, 0.07, 0.28, 0.22, -16.90, 7.95, sz);
            brass.column(goldBrass, 0.03, 0.03, 0.96, -16.91, 6.72, sz, 6, Math.PI * 0.5);
            brass.column(goldBrass, 0.03, 0.03, 0.96, -16.91, 8.56, sz, 6, Math.PI * 0.5);
        }

        // =====================================================================
        // 6. RECEPTION DESK & BATH-TOKEN RACK (x = 6.2, z = 8.8)
        // =====================================================================
        timber.box(darkWalnut, 3.8, 1.08, 1.55, 6.2, 0.54, 8.8);
        timber.box(warmCedar, 4.04, 0.12, 1.78, 6.2, 1.12, 8.8);
        timber.box(crimson, 3.84, 0.14, 0.10, 6.2, 0.94, 9.58);
        // Decorative wooden kumiko ribs across desk front
        for (let k = -4; k <= 4; k++) {
            timber.box(hinoki, 0.08, 0.84, 0.08, 6.2 + k * 0.42, 0.50, 9.58);
        }
        // Ledger book, brass service bell & warm reception desk lantern
        timber.box(0x8d2b24, 0.48, 0.06, 0.34, 5.4, 1.21, 8.95, 0, 0.16);
        timber.box(0xf3e5c5, 0.44, 0.02, 0.30, 5.4, 1.245, 8.95, 0, 0.16);
        brass.column(brightGold, 0.04, 0.11, 0.09, 6.35, 1.22, 9.15, 10);
        timber.box(darkWalnut, 0.32, 0.54, 0.32, 7.55, 1.45, 8.85);
        timber.box(0xffcc70, 0.24, 0.40, 0.24, 7.55, 1.46, 8.85, 0, 0, 0, true);
        timber.halos.push(7.55, 1.48, 8.85);

        // Wooden Bath-Token (Fuda) Rack behind reception counter
        const tokenTex = createTokenBoardTexture();
        const tokenMat = new THREE.MeshStandardMaterial({ map: tokenTex, roughness: 0.55, metalness: 0.08 });
        timber.box(darkWalnut, 3.1, 1.65, 0.16, 6.2, 1.95, 7.98);
        const tokenBoard = new THREE.Mesh(new THREE.PlaneGeometry(2.85, 1.42), tokenMat);
        tokenBoard.position.set(6.2, 1.95, 8.08);
        this.scene.add(tokenBoard);

        // =====================================================================
        // 7. GRAND "湯" EXIT DOUBLE DOORS (x = 0, z = 13.8)
        // =====================================================================
        // Ornate crimson archway framing the exit doors
        for (const s of [-1, 1]) {
            timber.column(brightCrimson, 0.26, 0.28, 4.6, s * 2.65, 2.3, 13.85, 10);
            brass.column(goldBrass, 0.32, 0.32, 0.18, s * 2.65, 0.55, 13.85, 10);
            brass.column(goldBrass, 0.32, 0.32, 0.18, s * 2.65, 4.15, 13.85, 10);
            // Flanking warm lobby floor lanterns
            timber.box(darkWalnut, 0.46, 1.15, 0.46, s * 3.55, 0.58, 13.25);
            timber.box(0xffc96b, 0.34, 0.72, 0.34, s * 3.55, 0.68, 13.25, 0, 0, 0, true);
            timber.halos.push(s * 3.55, 0.72, 13.25);
        }
        timber.box(deepCrimson, 6.4, 0.44, 0.52, 0, 4.55, 13.85);
        brass.box(brightGold, 6.5, 0.12, 0.56, 0, 4.82, 13.85);
        // Glowing warm evening-bridge shoji double doors
        timber.kumikoWindow(0, 2.15, 14.08, 4.8, 4.2, {
            frameColor: crimson,
            glowColor: 0xffd584,
            cols: 8,
            rows: 5,
            ry: Math.PI,
            depth: 0.22,
            addHalo: true
        });
        // Brass double-door pull handles
        brass.box(brightGold, 0.08, 0.44, 0.12, -0.22, 1.35, 13.90);
        brass.box(brightGold, 0.08, 0.44, 0.12, 0.22, 1.35, 13.90);
        // Warm welcome rush mat inside entrance
        timber.box(0x9f8556, 4.4, 0.03, 2.2, 0, 0.015, 12.1);
        timber.box(crimson, 4.55, 0.025, 2.35, 0, 0.01, 12.1);

        // Interior "湯" Noren Valance Curtain hanging inside the Exit Archway
        const norenGeo = new THREE.PlaneGeometry(4.6, 1.42, 6, 3);
        norenGeo.translate(0, -0.71, 0);
        const norenMat = new THREE.MeshStandardMaterial({
            map: createInteriorNorenTexture(),
            roughness: 0.88,
            metalness: 0.02,
            side: THREE.DoubleSide,
            transparent: true,
            alphaTest: 0.15
        });
        const noren = new THREE.Mesh(norenGeo, norenMat);
        noren.position.set(0, 4.28, 13.55);
        this.norenMesh = noren;
        this.scene.add(noren);

        // Finalize all 4 PBR Craft Builders
        const tRes = timber.finish();
        if (tRes.haloPoints) this.haloMeshes.push(tRes.haloPoints);
        stone.finish();
        tiles.finish();
        brass.finish();
    }

    /**
     * Sculpted Golden-Brass Dragon-Head Hot-Spring Water Spout mounted on a carved granite plinth.
     */
    buildDragonSpout(stone, brass, x, z, yaw = 0) {
        const gold = 0xdfb04e;
        const brightGold = 0xf2c868;
        const bronze = 0x8f6629;
        const slate = 0x454a4d;

        // Carved mossy stone pedestal
        stone.box(slate, 1.15, 1.36, 0.86, x, 0.68, z, 0, yaw);
        stone.box(0x6c7068, 1.28, 0.16, 0.96, x, 1.40, z, 0, yaw);
        // Ornate wall escutcheon ring
        brass.column(bronze, 0.38, 0.42, 0.14, x, 1.26, z + 0.44, 12, Math.PI * 0.5);
        // Dragon neck & sculpted head projecting south (+Z) over the bath
        brass.box(gold, 0.36, 0.34, 0.52, x, 1.28, z + 0.66);
        brass.box(brightGold, 0.30, 0.20, 0.44, x, 1.36, z + 0.94); // upper snout
        brass.box(bronze, 0.24, 0.12, 0.36, x, 1.16, z + 0.88);     // open lower jaw
        // Swept golden dragon horns & flowing mane crests
        for (const s of [-1, 1]) {
            brass.column(brightGold, 0.02, 0.06, 0.42, x + s * 0.18, 1.56, z + 0.60, 6, -0.55, 0, -s * 0.28);
            brass.box(gold, 0.10, 0.26, 0.22, x + s * 0.22, 1.32, z + 0.58, 0, 0, s * 0.25);
            brass.box(0xff9a38, 0.05, 0.05, 0.06, x + s * 0.15, 1.40, z + 0.88); // glinting eyes
        }
        // Cylindrical brass spout pipe inside open jaws
        brass.column(bronze, 0.065, 0.075, 0.34, x, 1.24, z + 0.98, 10, Math.PI * 0.5);
    }

    buildHinokiBucket(timber, brass, x, y, z, hasTowel = false) {
        timber.column(0xc18e58, 0.15, 0.13, 0.22, x, y + 0.11, z, 12);
        timber.column(0x6e4226, 0.135, 0.135, 0.03, x, y + 0.21, z, 12);
        brass.column(0xdca94a, 0.154, 0.152, 0.025, x, y + 0.06, z, 12);
        brass.column(0xdca94a, 0.146, 0.144, 0.025, x, y + 0.17, z, 12);
        if (hasTowel) {
            timber.box(0xf5ecda, 0.22, 0.05, 0.16, x, y + 0.24, z, 0, 0.35);
        }
    }

    buildWaterAndSpouts() {
        // 1. Main Grand Herbal Bath Water Surface (x: -8.45..0.45, z: -5.95..0.95, y = 0.34m)
        const mainWaterMat = createBathwaterMaterial(new THREE.Vector2(0.50, 0.10));
        this.bathWaterMaterials.push(mainWaterMat);
        const mainWaterGeo = new THREE.PlaneGeometry(8.95, 6.95, 28, 22);
        mainWaterGeo.rotateX(-Math.PI * 0.5);
        const mainWater = new THREE.Mesh(mainWaterGeo, mainWaterMat);
        mainWater.position.set(-4.0, 0.45, -2.5);
        mainWater.renderOrder = 2;
        this.scene.add(mainWater);

        // 2. Upper Private Cedar Bath Water Surface (x: 5.95..10.15, z: -8.35..-2.45, y = 0.45m)
        const privWaterMat = createBathwaterMaterial(new THREE.Vector2(0.50, 0.11));
        this.bathWaterMaterials.push(privWaterMat);
        const privWaterGeo = new THREE.PlaneGeometry(4.25, 5.95, 16, 20);
        privWaterGeo.rotateX(-Math.PI * 0.5);
        const privWater = new THREE.Mesh(privWaterGeo, privWaterMat);
        privWater.position.set(8.05, 0.45, -5.4);
        privWater.renderOrder = 2;
        this.scene.add(privWater);

        // 3. Animated Parabolic Translucent Water Streams pouring from both Dragon Spouts!
        const streamMat = createPouringStreamMaterial();
        this.spoutStreamMaterial = streamMat;

        const addWaterStream = (sx, sz) => {
            const pts = [];
            for (let i = 0; i <= 12; i++) {
                const t = i / 12;
                const y = 1.24 - t * t * 0.96;
                const z = sz + 1.08 + t * 0.88;
                pts.push(new THREE.Vector3(sx, y, z));
            }
            const curve = new THREE.CatmullRomCurve3(pts);
            const tubeGeo = new THREE.TubeGeometry(curve, 16, 0.068, 8, false);
            const mesh = new THREE.Mesh(tubeGeo, streamMat);
            mesh.renderOrder = 3;
            this.scene.add(mesh);
        };
        addWaterStream(-4.0, -6.20);
        addWaterStream(8.05, -8.52);

        // 4. Gently Bobbing Floating Hinoki Buckets on the steaming bathwater!
        const bucketMat = new THREE.MeshStandardMaterial({
            color: 0xc8955c,
            map: agedCedar(),
            roughness: 0.48,
            metalness: 0.05
        });
        const hoopMat = new THREE.MeshStandardMaterial({
            color: 0xdca94a,
            roughness: 0.3,
            metalness: 0.72
        });
        const spots = [
            { x: -6.8, z: -3.9, phase: 0.0 },
            { x: -1.4, z: -1.1, phase: 2.1 },
            { x: 7.4, z: -4.2, phase: 4.0 }
        ];
        for (const sp of spots) {
            const g = new THREE.Group();
            const body = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.14, 0.20, 12), bucketMat);
            const hoop = new THREE.Mesh(new THREE.CylinderGeometry(0.164, 0.160, 0.025, 12), hoopMat);
            hoop.position.y = 0.04;
            g.add(body, hoop);
            g.position.set(sp.x, 0.48, sp.z);
            this.scene.add(g);
            this.floatingBuckets.push({ group: g, baseY: 0.48, phase: sp.phase });
        }
    }

    buildHerbalFloats() {
        const count = 42;
        const geo = new THREE.CylinderGeometry(0.085, 0.085, 0.016, 10);
        const mat = new THREE.MeshStandardMaterial({
            color: 0xf2c230,
            roughness: 0.42,
            metalness: 0.04
        });
        const inst = new THREE.InstancedMesh(geo, mat, count);
        inst.name = 'AburayaHerbalFloats';
        inst.visible = false;
        inst.castShadow = false;
        inst.receiveShadow = true;
        inst.frustumCulled = false;

        let rng = 7731921;
        const rand = () => {
            rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0;
            return rng / 4294967296;
        };
        for (let i = 0; i < count; i++) {
            const inMain = i < 28;
            const x = inMain ? (-8.0 + rand() * 7.8) : (6.3 + rand() * 3.4);
            const z = inMain ? (-5.4 + rand() * 5.8) : (-7.9 + rand() * 5.0);
            this._herbalFloatSeeds.push({
                x, z,
                phase: rand() * Math.PI * 2,
                radius: 0.12 + rand() * 0.22,
                speed: 0.45 + rand() * 0.55,
                scale: 0.72 + rand() * 0.55
            });
        }
        this.herbalFloatMesh = inst;
        this.scene.add(inst);
    }

    buildSplashRing() {
        const geo = new THREE.RingGeometry(0.14, 0.40, 20);
        geo.rotateX(-Math.PI * 0.5);
        const mat = new THREE.MeshBasicMaterial({
            color: 0xdff5ff,
            transparent: true,
            opacity: 0,
            depthWrite: false,
            side: THREE.DoubleSide
        });
        const ring = new THREE.Mesh(geo, mat);
        ring.name = 'AburayaWashSplashRing';
        ring.visible = false;
        ring.position.set(-11.5, 0.05, -1.0);
        this._splashRing = ring;
        this.scene.add(ring);
    }

    /**
     * Kamaji Herbal Apothecary live bath tinting (`yuzu` | `hinoki` | `sakura` | `matcha` | null).
     * Updates BOTH Main Grand Bath and Upper Private Cedar Bath water colors, steam tint,
     * and floating citrus/chip/petal/leaf discs live.
     */
    setHerbalBath(recipeId) {
        const recipe = recipeId ? (ABURAYA_HERBAL_RECIPES[recipeId] || null) : null;
        this.activeHerbalRecipe = recipe ? recipe.id : null;
        const palette = recipe || ABURAYA_DEFAULT_BATH;

        this._targetDeep.setHex(palette.deep);
        this._targetShallow.setHex(palette.shallow);
        this._targetSteam.setHex(palette.steam);
        if (recipe && typeof window !== 'undefined') {
            window.goshuinchoModal?.recordActivity?.('herbal_brew', { landmarkId: 'aburaya', recipeId: recipe.id });
        }

        if (this.herbalFloatMesh) {
            this.herbalFloatMesh.visible = !!recipe;
            if (recipe) {
                this.herbalFloatMesh.material.color.setHex(recipe.float);
                this._updateHerbalFloats(0);
            }
        }
        return recipe;
    }

    _updateHerbalFloats(t) {
        if (!this.herbalFloatMesh || !this.herbalFloatMesh.visible) return;
        const d = this._floatDummy;
        const isPetal = this.activeHerbalRecipe === 'sakura' || this.activeHerbalRecipe === 'matcha';
        for (let i = 0; i < this._herbalFloatSeeds.length; i++) {
            const s = this._herbalFloatSeeds[i];
            const ang = t * s.speed + s.phase;
            d.position.set(
                s.x + Math.cos(ang) * s.radius,
                0.352 + Math.sin(t * 2.1 + s.phase) * 0.008,
                s.z + Math.sin(ang * 0.85) * s.radius
            );
            d.rotation.set(
                Math.sin(ang * 1.2) * 0.14,
                ang * 0.6,
                Math.cos(ang * 1.1) * 0.14
            );
            d.scale.set(s.scale, isPetal ? 0.45 : 1.0, isPetal ? s.scale * 1.35 : s.scale);
            d.updateMatrix();
            this.herbalFloatMesh.setMatrixAt(i, d.matrix);
        }
        this.herbalFloatMesh.instanceMatrix.needsUpdate = true;
    }

    splashWater(x = -11.5, z = -1.0) {
        if (!this._splashRing) return;
        this._splashRing.position.set(x, 0.06, z);
        this._splashRing.scale.setScalar(0.5);
        this._splashRing.visible = true;
        this._splashRing.material.opacity = 0.72;
        this._splashAge = 0;
    }

    ringBathhouseBell() {
        this._bellPulse = 1.0;
    }

    buildLightShafts() {
        const mat = createLightShaftMaterial();
        this.lightShaftMaterial = mat;
        const shaftSpecs = [
            { x: 7.2, y: 8.6, z: -5.5, w: 4.8, h: 14.5, rx: 0.14, ry: -0.35, rz: 0.56 },
            { x: 3.0, y: 8.4, z: -1.5, w: 5.4, h: 15.0, rx: 0.10, ry: -0.25, rz: 0.54 },
            { x: -1.8, y: 8.4, z: -2.8, w: 5.8, h: 15.2, rx: 0.08, ry: -0.18, rz: 0.52 },
            { x: -5.5, y: 8.2, z: 2.2, w: 4.8, h: 14.2, rx: 0.12, ry: -0.22, rz: 0.55 },
            { x: 2.5, y: 7.8, z: 8.2, w: 4.4, h: 13.0, rx: -0.22, ry: 0.15, rz: 0.42 }
        ];
        for (const s of shaftSpecs) {
            const mesh = new THREE.Mesh(new THREE.PlaneGeometry(s.w, s.h), mat);
            mesh.position.set(s.x, s.y, s.z);
            mesh.rotation.set(s.rx, s.ry, s.rz);
            mesh.renderOrder = 4;
            this.scene.add(mesh);
        }
    }

    buildSteamPlumes() {
        const total = 96;
        const positions = new Float32Array(total * 3);
        const ages = new Float32Array(total);
        const maxAges = new Float32Array(total);
        const baseSizes = new Float32Array(total);
        const seeds = new Float32Array(total);
        const originsX = new Float32Array(total);
        const originsY = new Float32Array(total);
        const originsZ = new Float32Array(total);
        const riseHeights = new Float32Array(total);
        const sizeAttr = new Float32Array(total);
        const alphaAttr = new Float32Array(total);

        let rng = 246813579;
        const rand = () => {
            rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0;
            return rng / 4294967296;
        };

        for (let i = 0; i < total; i++) {
            seeds[i] = rand() * Math.PI * 2;
            if (i < 54) {
                // Main Grand Herbal Bath drifting warm steam
                originsX[i] = -8.1 + rand() * 8.2;
                originsY[i] = 0.52;
                originsZ[i] = -5.6 + rand() * 6.2;
                riseHeights[i] = 4.6 + rand() * 3.0;
                baseSizes[i] = 3.2 + rand() * 2.2;
                maxAges[i] = 4.5 + rand() * 2.4;
            } else if (i < 80) {
                // Upper Private Cedar Bath warm steam
                originsX[i] = 6.2 + rand() * 3.7;
                originsY[i] = 0.52;
                originsZ[i] = -8.0 + rand() * 5.2;
                riseHeights[i] = 4.2 + rand() * 2.5;
                baseSizes[i] = 2.8 + rand() * 1.9;
                maxAges[i] = 4.2 + rand() * 2.2;
            } else {
                // Kamaji Boiler & Brass Steam Pipe venting wisps
                originsX[i] = -3.6 + rand() * 3.2;
                originsY[i] = 4.2 + rand() * 3.5;
                originsZ[i] = -9.6 + rand() * 0.8;
                riseHeights[i] = 3.8 + rand() * 2.4;
                baseSizes[i] = 2.4 + rand() * 1.6;
                maxAges[i] = 3.6 + rand() * 1.8;
            }
            ages[i] = rand() * maxAges[i];
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geo.setAttribute('aSize', new THREE.BufferAttribute(sizeAttr, 1));
        geo.setAttribute('aAlpha', new THREE.BufferAttribute(alphaAttr, 1));

        // Strictly use silky circular haloGlowTexture() -> ZERO square quads!
        const mat = new THREE.ShaderMaterial({
            uniforms: {
                uMap: { value: haloGlowTexture() },
                uTint: { value: new THREE.Color(0xffe9cf) }
            },
            vertexShader: /* glsl */ `
                attribute float aSize;
                attribute float aAlpha;
                varying float vAlpha;
                void main() {
                    vAlpha = aAlpha;
                    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
                    gl_PointSize = clamp(aSize * (260.0 / max(1.0, -mvPosition.z)), 4.0, 136.0);
                    gl_Position = projectionMatrix * mvPosition;
                }
            `,
            fragmentShader: /* glsl */ `
                uniform sampler2D uMap;
                uniform vec3 uTint;
                varying float vAlpha;
                void main() {
                    vec4 tex = texture2D(uMap, gl_PointCoord);
                    float a = tex.a * vAlpha;
                    if (a < 0.004) discard;
                    gl_FragColor = vec4(uTint * tex.rgb, a);
                }
            `,
            transparent: true,
            depthWrite: false,
            blending: THREE.NormalBlending
        });

        const points = new THREE.Points(geo, mat);
        points.name = 'AburayaInteriorSteam';
        points.frustumCulled = false;
        points.renderOrder = 5;
        this.steamPoints = points;
        this.steamData = {
            total, positions, ages, maxAges, baseSizes, seeds,
            originsX, originsY, originsZ, riseHeights, sizeAttr, alphaAttr
        };
        this.updateSteam(0);
        this.scene.add(points);
    }

    updateSteam(dt) {
        if (!this.steamData) return;
        const {
            total, positions, ages, maxAges, baseSizes, seeds,
            originsX, originsY, originsZ, riseHeights, sizeAttr, alphaAttr
        } = this.steamData;
        const t = this.time;

        for (let i = 0; i < total; i++) {
            ages[i] += dt;
            if (ages[i] >= maxAges[i]) ages[i] -= maxAges[i];
            const u = ages[i] / maxAges[i];
            const ph = seeds[i];

            const swirl = t * 0.55 + ph;
            const spread = 0.2 + u * 0.95;
            positions[i * 3] = originsX[i] + Math.cos(swirl) * spread;
            positions[i * 3 + 1] = originsY[i] + u * riseHeights[i];
            positions[i * 3 + 2] = originsZ[i] + Math.sin(swirl * 0.85) * spread;

            const fadeIn = Math.min(1, u / 0.22);
            const fadeOut = Math.max(0, 1 - Math.max(0, (u - 0.36) / 0.64));
            alphaAttr[i] = fadeIn * fadeOut * fadeOut * 0.24;
            sizeAttr[i] = baseSizes[i] * (0.65 + u * 1.15);
        }

        const geo = this.steamPoints.geometry;
        geo.attributes.position.needsUpdate = true;
        geo.attributes.aSize.needsUpdate = true;
        geo.attributes.aAlpha.needsUpdate = true;
    }

    // -------------------------------------------------------------------------
    // Isolated-Realm Collision, Elevation, Surface & Shadow Contract
    // -------------------------------------------------------------------------
    getTerrainHeight(x, z) {
        return aburayaBathHeight(x, z);
    }

    getWalkableHeight(x, z) {
        return aburayaBathHeight(x, z);
    }

    surfaceAt(x, z) {
        // Staircase & 2nd-floor overlook balcony decks
        if (
            (x >= 11.0 && x <= 15.0 && z >= -3.5 && z <= 5.5) ||
            (x >= 11.0 && z <= -3.5) ||
            (z <= -10.35) ||
            (x <= -12.95 && z <= 7.55)
        ) {
            return 'wood';
        }
        // Polished cedar reception lobby & private cedar bath deck
        if (z >= 6.5 || (x >= 5.4 && x <= 10.7 && z >= -8.9 && z <= -1.8)) {
            return 'wood';
        }
        // Wet granite bath hall flagstones & main granite bath rim
        return 'stone_pavement';
    }

    resolveCollision(px, pz, nx, nz, r = 0.28) {
        let x = nx;
        let z = nz;
        for (const s of this.solids) {
            const dx = x - s.x;
            const dz = z - s.z;
            const rx = s.halfX + r;
            const rz = s.halfZ + r;
            if (Math.abs(dx) >= rx || Math.abs(dz) >= rz) continue;
            if (rx - Math.abs(dx) < rz - Math.abs(dz)) {
                x = s.x + (Math.sign(px - s.x) || 1) * rx;
            } else {
                z = s.z + (Math.sign(pz - s.z) || 1) * rz;
            }
        }
        return {
            x: clamp(x, -16.6 + r, 16.6 - r),
            z: clamp(z, -13.6 + r, 13.6 - r)
        };
    }

    cameraClearance(focus, direction, distance) {
        for (let t = 0.25; t < distance; t += 0.26) {
            const x = focus.x + direction.x * t;
            const y = focus.y + direction.y * t;
            const z = focus.z + direction.z * t;
            if (
                Math.abs(x) > 16.85 ||
                Math.abs(z) > 13.85 ||
                y > 17.6 ||
                y < this.getWalkableHeight(x, z) + 0.22
            ) {
                return Math.max(0.25, t - 0.22);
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
            sun.position.copy(sun.target.position).addScaledVector(f, 24);
            sun.target.updateMatrixWorld();
            sun.updateMatrixWorld();
        }
    }

    update(delta, game) {
        const dt = Math.min(Math.max(delta || 0, 0), 0.1);
        this.time += dt;
        const t = this.time;

        const lerpRate = Math.min(1, dt * 2.4);
        for (const m of this.bathWaterMaterials) {
            m.uniforms.uTime.value = t;
            if (m.uniforms.uDeepColor) m.uniforms.uDeepColor.value.lerp(this._targetDeep, lerpRate);
            if (m.uniforms.uShallowColor) m.uniforms.uShallowColor.value.lerp(this._targetShallow, lerpRate);
        }
        if (this.steamPoints?.material?.uniforms?.uTint) {
            this.steamPoints.material.uniforms.uTint.value.lerp(this._targetSteam, lerpRate);
        }
        if (this.herbalFloatMesh?.visible) {
            this._updateHerbalFloats(t);
        }
        if (this._splashRing && this._splashAge < 0.85) {
            this._splashAge += dt;
            const u = Math.min(1, this._splashAge / 0.85);
            this._splashRing.scale.setScalar(0.5 + u * 2.8);
            this._splashRing.material.opacity = (1 - u) * 0.68;
            if (u >= 1) this._splashRing.visible = false;
        }
        if (this._bellPulse > 0) {
            this._bellPulse = Math.max(0, this._bellPulse - dt * 0.55);
        }
        if (this.spoutStreamMaterial) {
            this.spoutStreamMaterial.uniforms.uTime.value = t;
        }
        if (this.lightShaftMaterial) {
            this.lightShaftMaterial.uniforms.uTime.value = t;
        }

        // Gentle bobbing of floating wooden hinoki buckets
        for (const b of this.floatingBuckets) {
            b.group.position.y = b.baseY + Math.sin(t * 1.45 + b.phase) * 0.014;
            b.group.rotation.z = Math.sin(t * 1.1 + b.phase) * 0.045;
            b.group.rotation.x = Math.cos(t * 0.95 + b.phase) * 0.035;
        }

        // Subtle warm convection sway on interior "湯" exit noren
        if (this.norenMesh) {
            this.norenMesh.rotation.x = Math.sin(t * 1.25) * 0.035 + Math.sin(t * 2.3) * 0.015;
        }

        // Living warm flicker on Kamaji's Boiler Hearth firelight & embers
        const flicker = 0.88 + 0.12 * Math.sin(t * 7.3) * Math.cos(t * 4.1) + 0.06 * Math.sin(t * 13.5);
        if (this.hearthLight) {
            this.hearthLight.intensity = 25.0 * flicker;
        }
        if (this.hearthEmberMat) {
            this.hearthEmberMat.color.setRGB(2.2 * flicker, 0.72 * flicker, 0.18 * flicker);
        }
        for (const h of this.haloMeshes) {
            if (h.material) {
                h.material.opacity = 0.40 + 0.07 * Math.sin(t * 2.1) + this._bellPulse * 0.22;
            }
        }

        this.updateSteam(dt);
        this.syncShadow(game);
    }
}
