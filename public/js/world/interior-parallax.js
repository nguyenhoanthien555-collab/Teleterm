import * as THREE from 'three';

/**
 * 3D INTERIOR PARALLAX ROOM SHADER (Zero-Extra-Triangle Interior Mapping)
 * Wave 1 — Item 18
 *
 * Uses analytical tangent-space ray-box intersection inside a single quad/window pane
 * to render deep 3D Japanese architectural interiors (warm tatami/wood walls, glowing
 * ceiling pendant lamp, mid-depth shoji/curtain parallax layer, physical glass Fresnel)
 * shifting smoothly with camera viewing angle at zero extra geometry cost.
 *
 * Supported styles: 'machiya', 'cafe', 'aburaya', 'train', 'coastal'
 * 100% Node-safe (no DOM/WebGL side effects on import or material creation).
 */

export const INTERIOR_PARALLAX_STYLES = Object.freeze({
    machiya: Object.freeze({
        id: 'machiya',
        styleIndex: 0,
        roomDepth: 1.35,
        tiling: [1.0, 1.0],
        frameWidth: 0.055,
        mullions: [2.0, 3.0],
        wallColor: [0.68, 0.56, 0.42],
        floorColor: [0.58, 0.54, 0.34],     // Warm woven tatami straw
        ceilingColor: [0.34, 0.24, 0.16],   // Aged cedar beams
        lampColor: [1.0, 0.80, 0.48],       // Warm lantern/pendant tungsten
        accentColor: [0.84, 0.74, 0.56],    // Shoji washi paper
        frameColor: [0.22, 0.14, 0.09],     // Dark hinoki lattice
        glassTint: [0.76, 0.86, 0.94],
        lampIntensity: 1.45,
        shojiParallax: 0.42
    }),
    cafe: Object.freeze({
        id: 'cafe',
        styleIndex: 1,
        roomDepth: 1.55,
        tiling: [1.0, 1.0],
        frameWidth: 0.045,
        mullions: [2.0, 1.0],
        wallColor: [0.62, 0.46, 0.34],      // Warm espresso timber & brick
        floorColor: [0.38, 0.25, 0.16],     // Polished oak floorboards
        ceilingColor: [0.26, 0.20, 0.16],   // Acoustic dark wood rafters
        lampColor: [1.0, 0.76, 0.42],       // Edison bulb pendant glow
        accentColor: [0.92, 0.78, 0.58],    // Backlit menu & ceramic mugs
        frameColor: [0.18, 0.14, 0.12],     // Matte espresso steel/wood sash
        glassTint: [0.78, 0.87, 0.93],
        lampIntensity: 1.65,
        shojiParallax: 0.36
    }),
    aburaya: Object.freeze({
        id: 'aburaya',
        styleIndex: 2,
        roomDepth: 1.45,
        tiling: [1.0, 1.0],
        frameWidth: 0.06,
        mullions: [3.0, 3.0],
        wallColor: [0.72, 0.32, 0.20],      // Lacquered vermilion & gold fusuma
        floorColor: [0.64, 0.55, 0.32],     // Golden tatami hall
        ceilingColor: [0.38, 0.16, 0.11],   // Crimson coffered ceiling
        lampColor: [1.0, 0.72, 0.32],       // Steamy bathhouse paper lanterns
        accentColor: [0.98, 0.84, 0.52],    // Gold leaf folding screen
        frameColor: [0.34, 0.09, 0.07],     // Deep cinnabar lacquer mullions
        glassTint: [0.92, 0.76, 0.62],
        lampIntensity: 1.85,
        shojiParallax: 0.48
    }),
    train: Object.freeze({
        id: 'train',
        styleIndex: 3,
        roomDepth: 1.15,
        tiling: [1.0, 1.0],
        frameWidth: 0.065,
        mullions: [1.0, 1.0],
        wallColor: [0.74, 0.70, 0.60],      // Vintage cream & walnut Enoden car
        floorColor: [0.30, 0.32, 0.30],     // Ribbed heritage railcar floor
        ceilingColor: [0.80, 0.79, 0.72],   // Rounded cream carriage ceiling
        lampColor: [1.0, 0.92, 0.76],       // Warm fluorescent cabin tube
        accentColor: [0.22, 0.44, 0.34],    // Classic plush green seats
        frameColor: [0.16, 0.28, 0.22],     // Enoden heritage green frame
        glassTint: [0.72, 0.85, 0.96],
        lampIntensity: 1.30,
        shojiParallax: 0.34
    }),
    coastal: Object.freeze({
        id: 'coastal',
        styleIndex: 4,
        roomDepth: 1.40,
        tiling: [1.0, 1.0],
        frameWidth: 0.05,
        mullions: [2.0, 2.0],
        wallColor: [0.82, 0.80, 0.74],      // Sun-bleached seaside plaster
        floorColor: [0.64, 0.54, 0.40],     // Driftwood pine planks
        ceilingColor: [0.74, 0.72, 0.66],   // Whitewashed tongue-and-groove
        lampColor: [1.0, 0.88, 0.68],       // Soft linen coastal pendant
        accentColor: [0.56, 0.76, 0.86],    // Sheer breezy curtain / sea print
        frameColor: [0.86, 0.85, 0.81],     // Painted coastal white wood sash
        glassTint: [0.70, 0.88, 0.98],
        lampIntensity: 1.25,
        shojiParallax: 0.32
    })
});

const _materialCache = new Map();

const VERTEX_SHADER = /* glsl */`
    precision highp float;

    varying vec2 vUv;
    varying vec3 vWorldPos;
    varying vec3 vWorldNormal;
    varying vec3 vWorldTangent;
    varying vec3 vWorldBitangent;

    void main() {
        vUv = uv;
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWorldPos = worldPos.xyz;

        mat3 normalMatWorld = mat3(modelMatrix);
        vec3 wn = normalize(normalMatWorld * normal);
        vec3 upRef = abs(wn.y) > 0.92 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
        vec3 wt = normalize(cross(upRef, wn));
        vec3 wb = normalize(cross(wn, wt));

        vWorldNormal = wn;
        vWorldTangent = wt;
        vWorldBitangent = wb;

        gl_Position = projectionMatrix * viewMatrix * worldPos;
    }
`;

const FRAGMENT_SHADER = /* glsl */`
    precision highp float;

    uniform float uStyleIndex;
    uniform float uRoomDepth;
    uniform vec2 uRoomTiling;
    uniform float uFrameWidth;
    uniform vec2 uMullions;
    uniform vec3 uWallColor;
    uniform vec3 uFloorColor;
    uniform vec3 uCeilingColor;
    uniform vec3 uLampColor;
    uniform vec3 uAccentColor;
    uniform vec3 uFrameColor;
    uniform vec3 uGlassTint;
    uniform vec3 uSkyColor;
    uniform float uLampIntensity;
    uniform float uShojiParallax;
    uniform float uNightGlow;
    uniform float uTime;

    varying vec2 vUv;
    varying vec3 vWorldPos;
    varying vec3 vWorldNormal;
    varying vec3 vWorldTangent;
    varying vec3 vWorldBitangent;

    float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 43.21);
        return fract(p.x * p.y);
    }

    vec3 shadeRoomSurface(int hitFace, vec3 p, float depth, float seed, float lampGlow) {
        // Normalize room coordinates: x in [-0.5, 0.5], y in [-0.5, 0.5], z in [0, depth]
        float zNorm = clamp(p.z / max(depth, 0.05), 0.0, 1.0);

        // Pendant ceiling lamp position & soft inverse-square warm falloff
        vec3 lampPos = vec3(0.0, 0.44, depth * 0.46);
        float dLamp = length(p - lampPos);
        float lampAtten = 1.0 / (0.28 + dLamp * dLamp * 2.15);
        float roomWarmth = (0.36 + 0.64 * lampGlow) * uLampIntensity;

        vec3 albedo = uWallColor;
        vec3 emissive = vec3(0.0);

        if (hitFace == 0) {
            // FLOOR: Tatami mats (machiya/aburaya) or wood planks (cafe/coastal) or railcar floor (train)
            albedo = uFloorColor;
            if (uStyleIndex < 0.5 || abs(uStyleIndex - 2.0) < 0.5) {
                // Tatami mat woven texture + dark cloth border strips
                vec2 tatamiUv = vec2(p.x + 0.5, zNorm) * vec2(2.0, 2.0);
                vec2 cell = fract(tatamiUv);
                float border = step(0.94, max(cell.x, cell.y)) + step(min(cell.x, cell.y), 0.05);
                float weave = 0.94 + 0.06 * sin(p.x * 95.0) * cos(p.z * 70.0);
                albedo *= weave;
                albedo = mix(albedo, vec3(0.14, 0.16, 0.11), clamp(border, 0.0, 1.0) * 0.65);
            } else {
                // Timber plank seams / carriage ribbing
                float planks = 0.90 + 0.10 * sin((p.x + 0.5) * 42.0);
                float seam = smoothstep(0.94, 0.99, abs(sin((p.x + 0.5) * 24.0)));
                albedo *= planks * (1.0 - seam * 0.25);
            }
            // Floor ambient occlusion near walls
            float edgeAo = smoothstep(0.0, 0.18, 0.5 - abs(p.x)) * smoothstep(0.0, 0.22, 1.0 - zNorm);
            albedo *= 0.62 + 0.38 * edgeAo;
        } else if (hitFace == 1) {
            // CEILING: Wood rafters + glowing ceiling pendant lamp
            albedo = uCeilingColor;
            float beam = smoothstep(0.82, 0.94, abs(sin(p.x * 18.84)));
            albedo *= (1.0 - beam * 0.28);

            // Pendant lamp shade + radiant core centered at (0, depth * 0.46)
            vec2 lampDelta = vec2(p.x, p.z - depth * 0.46);
            float lampR = length(lampDelta);
            float shadeRim = smoothstep(0.24, 0.16, lampR);
            float bulbCore = smoothstep(0.14, 0.02, lampR);
            float halo = exp(-lampR * 4.2) * 0.65;
            emissive += uLampColor * (bulbCore * 2.4 + shadeRim * 0.95 + halo) * roomWarmth;
        } else {
            // WALLS (Left, Right, Back): Wainscotting, shoji/fusuma panels, shelves or train opposite window
            float wallU = (hitFace == 2) ? (p.x + 0.5) : zNorm;
            float wallV = p.y + 0.5;
            albedo = uWallColor;

            // Lower cedar wainscotting dado rail
            float dado = 1.0 - smoothstep(0.26, 0.29, wallV);
            albedo = mix(albedo, uFrameColor * 1.45, dado * 0.72);

            // Vertical structural timber posts
            float post = smoothstep(0.90, 0.97, abs(cos(wallU * 9.4247)));
            albedo = mix(albedo, uFrameColor * 1.25, post * 0.75);

            if (uStyleIndex < 0.5) {
                // Machiya: warm shoji paper back screen + subtle hanging scroll tokonoma
                float shojiPanel = smoothstep(0.30, 0.33, wallV) * (1.0 - smoothstep(0.84, 0.87, wallV));
                float gridX = smoothstep(0.88, 0.95, abs(sin(wallU * 25.13)));
                float gridY = smoothstep(0.88, 0.95, abs(sin(wallV * 31.41)));
                vec3 washi = mix(uAccentColor, uFrameColor, clamp(gridX + gridY, 0.0, 1.0) * 0.65);
                albedo = mix(albedo, washi, shojiPanel * 0.78);
                if (hitFace == 2) {
                    emissive += uLampColor * shojiPanel * 0.28 * roomWarmth;
                }
            } else if (abs(uStyleIndex - 1.0) < 0.5) {
                // Cafe: glowing warm counter shelf & menu board on back wall
                if (hitFace == 2) {
                    float shelf1 = smoothstep(0.03, 0.0, abs(wallV - 0.52));
                    float shelf2 = smoothstep(0.03, 0.0, abs(wallV - 0.70));
                    albedo = mix(albedo, uFrameColor, clamp(shelf1 + shelf2, 0.0, 1.0) * 0.8);
                    float backBarGlow = smoothstep(0.32, 0.68, wallV) * smoothstep(0.15, 0.5, 0.5 - abs(p.x));
                    emissive += uLampColor * backBarGlow * 0.42 * roomWarmth;
                }
            } else if (abs(uStyleIndex - 2.0) < 0.5) {
                // Aburaya: gold fusuma screen + steaming lantern glow
                float goldPanel = smoothstep(0.28, 0.32, wallV) * (1.0 - smoothstep(0.84, 0.88, wallV));
                albedo = mix(albedo, uAccentColor, goldPanel * 0.68);
                float steamWave = 0.5 + 0.5 * sin(wallU * 10.0 + uTime * 0.7 + wallV * 5.0);
                emissive += uLampColor * (0.26 + 0.16 * steamWave) * goldPanel * roomWarmth;
            } else if (abs(uStyleIndex - 3.0) < 0.5) {
                // Train: plush green bench below + opposite carriage window silhouette
                float seatBand = smoothstep(0.10, 0.14, wallV) * (1.0 - smoothstep(0.36, 0.40, wallV));
                albedo = mix(albedo, uAccentColor, seatBand * 0.85);
                if (hitFace == 2) {
                    float oppWin = smoothstep(0.44, 0.48, wallV) * (1.0 - smoothstep(0.82, 0.86, wallV))
                        * smoothstep(0.08, 0.14, wallU) * smoothstep(0.08, 0.14, 1.0 - wallU);
                    vec3 oppSky = mix(uSkyColor * 0.75, uLampColor * 0.35, uNightGlow);
                    albedo = mix(albedo, oppSky, oppWin * 0.85);
                    emissive += oppSky * oppWin * 0.45;
                }
            } else {
                // Coastal: bright seaside plaster & framed wave print
                if (hitFace == 2) {
                    float frame = step(abs(p.x), 0.22) * step(abs(p.y - 0.08), 0.16);
                    albedo = mix(albedo, uAccentColor, frame * 0.72);
                }
            }

            // Corner & ceiling crevice AO for crisp architectural 3D volume
            float cornerAo = smoothstep(0.0, 0.14, wallV) * smoothstep(0.0, 0.14, 1.0 - wallV);
            albedo *= 0.68 + 0.32 * cornerAo;
        }

        // Warm interior illumination from ceiling pendant lamp + gentle warm fill
        vec3 lit = albedo * (vec3(0.18, 0.16, 0.15) + uLampColor * lampAtten * 0.88 * roomWarmth);
        // Subtle per-room hue & occupancy variation
        float occupancy = mix(0.68, 1.12, seed);
        return lit * occupancy + emissive * occupancy;
    }

    void main() {
        vec3 N = normalize(vWorldNormal);
        vec3 T = normalize(vWorldTangent);
        vec3 B = normalize(vWorldBitangent);

        // Camera view vector pointing FROM eye INTO the window pane
        vec3 viewToFrag = normalize(vWorldPos - cameraPosition);
        vec3 viewToEye = -viewToFrag;

        // Tangent-space ray direction entering the room (+Z points inward along -N)
        vec3 rayTS = vec3(
            dot(viewToFrag, T),
            dot(viewToFrag, B),
            max(dot(viewToFrag, -N), 0.06)
        );
        vec3 rd = normalize(rayTS);

        // Room cell tiling & deterministic per-window seed
        vec2 tiledUv = vUv * uRoomTiling;
        vec2 cellId = floor(tiledUv);
        vec2 localUv = fract(tiledUv);
        float roomSeed = hash21(cellId + floor(vWorldPos.xz * 0.25));

        float depth = max(0.35, uRoomDepth);
        vec3 ro = vec3(localUv - 0.5, 0.0);

        // Analytical Ray-Box Intersection against [-0.5, 0.5] x [-0.5, 0.5] x [0, depth]
        vec3 invRd = 1.0 / (abs(rd) + vec3(1e-5)) * sign(rd + vec3(1e-6));
        vec3 tSide = (vec3(step(0.0, rd.x) - 0.5, step(0.0, rd.y) - 0.5, depth) - ro) * invRd;
        float tX = max(tSide.x, 0.0001);
        float tY = max(tSide.y, 0.0001);
        float tBack = max(tSide.z, 0.0001);

        float tMin = min(min(tX, tY), tBack);
        int hitFace = 2; // 0 = floor, 1 = ceiling, 2 = back wall, 3 = side wall
        if (tMin == tY) {
            hitFace = (rd.y < 0.0) ? 0 : 1;
        } else if (tMin == tX) {
            hitFace = 3;
        }

        vec3 hitPos = ro + rd * tMin;

        // Blend daytime ambient room presence vs cozy dusk/night interior glow
        float lampGlow = clamp(0.45 + 0.55 * uNightGlow, 0.35, 1.25);
        vec3 interiorCol = shadeRoomSurface(hitFace, hitPos, depth, roomSeed, lampGlow);

        // Mid-depth parallax shoji screen / curtain / hanging strap layer at z = depth * uShojiParallax
        float midZ = depth * clamp(uShojiParallax, 0.18, 0.72);
        if (tMin > midZ / max(rd.z, 0.06)) {
            float tMid = midZ / max(rd.z, 0.06);
            vec2 midXY = ro.xy + rd.xy * tMid;
            if (abs(midXY.x) < 0.5 && abs(midXY.y) < 0.5) {
                vec2 mUv = midXY + 0.5;
                if (uStyleIndex < 0.5 || abs(uStyleIndex - 2.0) < 0.5) {
                    // Sliding half-open shoji screen panel shifting in true 3D parallax!
                    float slideEdge = 0.34 + 0.24 * fract(roomSeed * 7.31);
                    float onScreen = step(mUv.x, slideEdge);
                    if (onScreen > 0.5) {
                        float gx = smoothstep(0.86, 0.95, abs(sin(mUv.x * 28.0)));
                        float gy = smoothstep(0.86, 0.95, abs(sin(mUv.y * 28.0)));
                        float lattice = clamp(gx + gy, 0.0, 1.0);
                        vec3 backlitWashi = uAccentColor * (0.48 + 0.75 * lampGlow) * uLampColor;
                        vec3 shojiCol = mix(backlitWashi, uFrameColor * 0.85, lattice * 0.88);
                        interiorCol = mix(interiorCol, shojiCol, mix(0.68, 0.94, lattice));
                    }
                } else if (abs(uStyleIndex - 3.0) < 0.5) {
                    // Hanging Enoden train hand-straps swaying gently in mid-cabin parallax
                    float sway = sin(uTime * 1.8 + roomSeed * 6.28) * 0.025;
                    float strapX = fract((mUv.x + sway) * 3.0) - 0.5;
                    float strapRing = smoothstep(0.11, 0.07, abs(length(vec2(strapX, (mUv.y - 0.68) * 1.4)) - 0.07));
                    float strapCord = step(abs(strapX), 0.025) * step(0.74, mUv.y);
                    float strapMask = clamp(strapRing + strapCord, 0.0, 1.0);
                    interiorCol = mix(interiorCol, vec3(0.88, 0.86, 0.80), strapMask * 0.82);
                } else {
                    // Soft sheer curtain / cafe pendant silhouette at edges
                    float curtainMask = smoothstep(0.24, 0.06, min(mUv.x, 1.0 - mUv.x));
                    float fold = 0.88 + 0.12 * sin(mUv.x * 50.0);
                    vec3 curtainCol = uAccentColor * fold * (0.55 + 0.45 * lampGlow);
                    interiorCol = mix(interiorCol, curtainCol, curtainMask * 0.55);
                }
            }
        }

        // Physical exterior glass Fresnel reflection (sky & daylight bounce)
        float NdotV = clamp(dot(N, viewToEye), 0.0, 1.0);
        float fresnel = 0.04 + 0.96 * pow(1.0 - NdotV, 4.5);
        float dayReflection = mix(0.62, 0.24, clamp(uNightGlow, 0.0, 1.0));
        vec3 reflDir = reflect(-viewToEye, N);
        vec3 skyRefl = mix(uGlassTint * 0.65, uSkyColor, smoothstep(-0.1, 0.55, reflDir.y));
        vec3 glazedCol = mix(interiorCol, skyRefl, clamp(fresnel * dayReflection + 0.06, 0.0, 0.76));

        // Crisp exterior window sash & wooden/metal mullions
        float outerFrame = step(localUv.x, uFrameWidth) + step(1.0 - uFrameWidth, localUv.x)
            + step(localUv.y, uFrameWidth) + step(1.0 - uFrameWidth, localUv.y);
        float mullionW = uFrameWidth * 0.48;
        float mx = (uMullions.x > 1.01) ? step(abs(fract(localUv.x * uMullions.x) - 0.5), mullionW) * step(0.08, localUv.x) * step(localUv.x, 0.92) : 0.0;
        float my = (uMullions.y > 1.01) ? step(abs(fract(localUv.y * uMullions.y) - 0.5), mullionW) * step(0.08, localUv.y) * step(localUv.y, 0.92) : 0.0;
        float frameMask = clamp(outerFrame + mx + my, 0.0, 1.0);

        vec3 frameLit = uFrameColor * mix(0.95, 0.42, clamp(uNightGlow, 0.0, 1.0));
        vec3 finalCol = mix(glazedCol, frameLit, frameMask);

        gl_FragColor = vec4(max(finalCol, vec3(0.0)), 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
    }
`;

/**
 * Create a zero-extra-triangle 3D Interior Parallax ShaderMaterial.
 * @param {'machiya'|'cafe'|'aburaya'|'train'|'coastal'} [style='machiya']
 * @param {object} [options]
 * @returns {THREE.ShaderMaterial}
 */
export function createInteriorParallaxMaterial(style = 'machiya', options = {}) {
    const preset = INTERIOR_PARALLAX_STYLES[style] || INTERIOR_PARALLAX_STYLES.machiya;
    const tiling = options.tiling || preset.tiling;
    const mullions = options.mullions || preset.mullions;
    const sharedNightUniform = options.atmosphereUniforms?.uNightGlowIntensity;
    const sharedSkyUniform = options.atmosphereUniforms?.uSkyHorizonColor;

    const uniforms = {
        uStyleIndex: { value: preset.styleIndex },
        uRoomDepth: { value: options.roomDepth ?? preset.roomDepth },
        uRoomTiling: { value: new THREE.Vector2(tiling[0], tiling[1]) },
        uFrameWidth: { value: options.frameWidth ?? preset.frameWidth },
        uMullions: { value: new THREE.Vector2(mullions[0], mullions[1]) },
        uWallColor: { value: new THREE.Color(...preset.wallColor) },
        uFloorColor: { value: new THREE.Color(...preset.floorColor) },
        uCeilingColor: { value: new THREE.Color(...preset.ceilingColor) },
        uLampColor: { value: new THREE.Color(...preset.lampColor) },
        uAccentColor: { value: new THREE.Color(...preset.accentColor) },
        uFrameColor: { value: new THREE.Color(...preset.frameColor) },
        uGlassTint: { value: new THREE.Color(...preset.glassTint) },
        uSkyColor: sharedSkyUniform || { value: new THREE.Color(0xbadff8) },
        uLampIntensity: { value: options.lampIntensity ?? preset.lampIntensity },
        uShojiParallax: { value: options.shojiParallax ?? preset.shojiParallax },
        uNightGlow: sharedNightUniform || { value: options.nightGlow ?? 0.65 },
        uTime: { value: 0.0 }
    };

    const material = new THREE.ShaderMaterial({
        name: `InteriorParallax_${preset.id}`,
        uniforms,
        vertexShader: VERTEX_SHADER,
        fragmentShader: FRAGMENT_SHADER,
        side: options.side ?? THREE.FrontSide
    });

    material.userData = {
        ...(material.userData || {}),
        isInteriorParallax: true,
        interiorParallaxStyle: preset.id
    };

    return material;
}

const WINDOW_NAME_PATTERN = /window|shoji|glass|pane|glaze|vitrine|carriage_win|storefront/i;

function isLikelyWindowMesh(mesh, options) {
    if (!mesh || !mesh.isMesh) return false;
    if (typeof options.predicate === 'function') return Boolean(options.predicate(mesh));
    if (mesh.userData?.isWindow === true) return true;
    if (mesh.userData?.skipInteriorParallax === true) return false;
    if (WINDOW_NAME_PATTERN.test(mesh.name || '')) return true;

    const mat = mesh.material;
    if (mat && !Array.isArray(mat)) {
        if (mat.userData?.isWindow === true) return true;
        if (WINDOW_NAME_PATTERN.test(mat.name || '')) return true;
    }
    return false;
}

/**
 * Traverse a building/prop Object3D hierarchy and upgrade matching window meshes
 * with the zero-extra-triangle 3D Interior Parallax ShaderMaterial.
 *
 * @param {THREE.Object3D} root
 * @param {'machiya'|'cafe'|'aburaya'|'train'|'coastal'} [style='machiya']
 * @param {object} [options]
 * @returns {{ material: THREE.ShaderMaterial, count: number, meshes: THREE.Mesh[] }}
 */
export function applyInteriorParallaxWindows(root, style = 'machiya', options = {}) {
    const preset = INTERIOR_PARALLAX_STYLES[style] || INTERIOR_PARALLAX_STYLES.machiya;
    const useCache = !options.atmosphereUniforms && !options.tiling && !options.roomDepth && options.cache !== false;
    const cacheKey = preset.id;

    let material;
    if (useCache && _materialCache.has(cacheKey)) {
        material = _materialCache.get(cacheKey);
    } else {
        material = createInteriorParallaxMaterial(preset.id, options);
        if (useCache) _materialCache.set(cacheKey, material);
    }

    const meshes = [];
    if (root && typeof root.traverse === 'function') {
        root.traverse((obj) => {
            if (!isLikelyWindowMesh(obj, options)) return;
            if (obj.material?.userData?.isInteriorParallax && !options.force) return;
            obj.material = material;
            obj.userData = {
                ...(obj.userData || {}),
                interiorParallaxStyle: preset.id
            };
            meshes.push(obj);
        });
    }

    return { material, count: meshes.length, meshes };
}
