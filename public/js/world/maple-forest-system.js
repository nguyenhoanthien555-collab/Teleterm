import { isOnHubDeck } from './hub-layout.js';
import { dressBank } from './shoreline.js';
import * as THREE from 'three';
import { MAPLE_BRIDGE, getMapleBridgeFloor, isInKoiClearing, mapleStreamX, obstructsOverlook } from './landmark-layout.js';
import { ancientMossyBark } from './kumorin-craft.js';
import { randomStream } from './kumorin-flora.js';

let cachedMomijiSprayTex = null;
function getMomijiSprayTexture() {
    if (cachedMomijiSprayTex) return cachedMomijiSprayTex;
    if (typeof document === 'undefined') {
        const tex = new THREE.DataTexture(new Uint8Array([240, 224, 210, 255]), 1, 1);
        tex.needsUpdate = true;
        cachedMomijiSprayTex = tex;
        return tex;
    }

    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 512;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 512, 512);
    const rand = randomStream(52109);

    // Warm neutral-luminous leaf shades so per-tier & per-instance autumn colors tint vividly
    const leafShades = ['#fff5ec', '#f8e6d6', '#edd3bf', '#e2bfa7', '#d4aa90', '#fffaf4'];

    function drawPalmateMapleLeaf(cx, cy, rot, size, fillStyle) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rot);
        ctx.fillStyle = fillStyle;
        const lobes = [
            { a: -1.32, l: 0.56, w: 0.17 },
            { a: -0.68, l: 0.86, w: 0.22 },
            { a:  0.00, l: 1.06, w: 0.24 },
            { a:  0.68, l: 0.86, w: 0.22 },
            { a:  1.32, l: 0.56, w: 0.17 }
        ];
        ctx.beginPath();
        ctx.moveTo(0, size * 0.15);
        for (const lobe of lobes) {
            const s = Math.sin(lobe.a);
            const c = -Math.cos(lobe.a);
            const px = -c;
            const py = s;
            const len = size * lobe.l;
            const hw = size * lobe.w;
            ctx.quadraticCurveTo(s * len * 0.50 - px * hw, c * len * 0.50 - py * hw, s * len, c * len);
            ctx.quadraticCurveTo(s * len * 0.50 + px * hw, c * len * 0.50 + py * hw, s * size * 0.15, c * size * 0.15);
        }
        ctx.closePath();
        ctx.fill();

        // Delicate midrib & side-lobe veins
        ctx.strokeStyle = 'rgba(110, 62, 44, 0.28)';
        ctx.lineWidth = Math.max(1, size * 0.036);
        ctx.beginPath();
        ctx.moveTo(0, size * 0.12);
        ctx.lineTo(0, -size * 0.74);
        ctx.moveTo(0, -size * 0.06);
        ctx.lineTo(-size * 0.44, -size * 0.48);
        ctx.moveTo(0, -size * 0.06);
        ctx.lineTo(size * 0.44, -size * 0.48);
        ctx.stroke();
        ctx.restore();
    }

    function drawMapleTwig(x, y, angle, len, width, depth) {
        const dx = Math.sin(angle) * len;
        const dy = -Math.cos(angle) * len;
        const mx = x + dx * 0.5 + (rand() - 0.5) * len * 0.14;
        const my = y + dy * 0.5 + (rand() - 0.5) * len * 0.08;

        ctx.strokeStyle = depth >= 2 ? '#5a3d31' : '#734d3e';
        ctx.lineWidth = width;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(mx, my, x + dx, y + dy);
        ctx.stroke();

        if (depth <= 1) {
            const leaves = depth === 0 ? 6 : 4;
            for (let k = 0; k < leaves; k++) {
                const f = depth === 0 ? (0.30 + 0.70 * rand()) : (0.50 + 0.50 * rand());
                const lx = x + dx * f + (rand() - 0.5) * 30;
                const ly = y + dy * f + (rand() - 0.5) * 26;
                const size = 21 + rand() * 22;
                const rot = angle + (rand() - 0.5) * 2.1;
                drawPalmateMapleLeaf(lx, ly, rot, size, leafShades[Math.floor(rand() * leafShades.length)]);
            }
        }
        if (depth === 0) return;

        const branches = depth === 3 ? 11 : (depth === 2 ? 6 : 4);
        for (let i = 0; i < branches; i++) {
            const f = 0.14 + 0.82 * ((i + rand() * 0.75) / branches);
            const side = i % 2 === 0 ? 1 : -1;
            const bx = x + dx * f;
            const by = y + dy * f;
            const subAngle = angle + side * (0.46 + rand() * 0.58);
            const subLen = len * (0.38 + rand() * 0.24) * (1.0 - 0.48 * f);
            drawMapleTwig(bx, by, subAngle, subLen, Math.max(1.8, width * 0.58), depth - 1);
        }
    }

    drawMapleTwig(256, 510,  0.00, 444, 10, 3);
    drawMapleTwig(256, 480, -0.50, 315,  7, 2);
    drawMapleTwig(256, 480,  0.48, 315,  7, 2);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    cachedMomijiSprayTex = tex;
    return tex;
}

/**
 * AUTUMN MAPLE VALLEY SYSTEM (THUNG LŨNG PHONG ĐỎ MÙA THU ĐÔNG BẮC)
 * Northeast Biome: x in [18, 52], z in [-45, -15]
 * Features:
 * - 80+ Instanced Japanese Maple Trees (Momiji) with cascading autumn canopies
 * - Multi-tiered foliage in rich red, vermilion, amber, and golden-orange hues
 * - Natural stony stream channel & rustic wooden footbridge
 * - Drifting autumn maple leaf particle effect
 */
export class MapleForestSystem {
    constructor(scene, terrainSystem, waterSystem = null) {
        this.scene = scene;
        this.terrain = terrainSystem;
        this.waterSystem = waterSystem;
        this.trunkMesh = null;
        this.tier1Mesh = null;
        this.tier2Mesh = null;
        this.tier3Mesh = null;
        this.tier4Mesh = null;
        this.particles = null;
        this.streamMeshes = [];
        this.footbridgeMesh = null;
        this.count = 90;
        this._windUniform = { value: 0 };
        this._sunDirUniform = { value: new THREE.Vector3(0.35, 0.78, 0.52).normalize() };
        this._sunColorUniform = { value: new THREE.Color(0xfff0d4) };
        this._explicitSunSynced = false;
    }

    /**
     * Update sun direction (and optional warm sunlight color) for backlit autumn foliage SSS.
     */
    setSunDirection(dir, sunColor = null) {
        if (dir && typeof dir.x === 'number') {
            this._sunDirUniform.value.copy(dir).normalize();
            this._explicitSunSynced = true;
        }
        if (sunColor && typeof sunColor.r === 'number') {
            this._sunColorUniform.value.copy(sunColor);
        }
    }

    _syncGlobalSun() {
        if (this._explicitSunSynced || typeof window === 'undefined') return;
        const globalDir = window.openWorld3D?.dayNightCycle?.sunDirection
            || window.ghibliSkyDome?.skyMaterial?.uniforms?.uSunPosition?.value;
        if (globalDir && (globalDir.x || globalDir.y || globalDir.z)) {
            this._sunDirUniform.value.copy(globalDir).normalize();
        }
        const globalColor = window.ghibliSkyDome?.skyMaterial?.uniforms?.uSunGlowColor?.value;
        if (globalColor) {
            this._sunColorUniform.value.copy(globalColor);
        }
    }

    isNearTrail(x, z, clearance) {
        return this.path?.distanceToEdge(x, z) < clearance - 1;
    }

    build(path) {
        this.path = path;
        const mapleGroup = new THREE.Group();
        mapleGroup.name = 'MapleForestSystem';

        // 1. PBR Mossy Bark & Hand-Painted Alpha-Tested Japanese Momiji Leaf-Spray Materials
        const barkTex = ancientMossyBark();
        const barkPbr = barkTex.userData?.pbr;
        const barkMat = new THREE.MeshStandardMaterial({
            color: 0x948070,
            map: barkTex,
            normalMap: barkPbr?.normalMap || null,
            normalScale: new THREE.Vector2(barkPbr?.normalScale || 1.0, barkPbr?.normalScale || 1.0),
            roughnessMap: barkPbr?.roughnessMap || null,
            roughness: barkPbr?.roughnessMap ? 1.0 : 0.90,
            metalness: 0.0,
            shadowSide: THREE.DoubleSide
        });

        const leafTex = getMomijiSprayTexture();
        const windUniform = this._windUniform;
        const sunDirUniform = this._sunDirUniform;
        const sunColorUniform = this._sunColorUniform;
        const createMomijiMat = (hexColor, sssTintHex, cacheKey) => {
            const mat = new THREE.MeshStandardMaterial({
                color: hexColor,
                map: leafTex,
                alphaTest: 0.34,
                vertexColors: true,
                side: THREE.DoubleSide,
                roughness: 0.76,
                metalness: 0.01
            });
            mat.customProgramCacheKey = () => cacheKey;
            mat.onBeforeCompile = (shader) => {
                shader.uniforms.uMapleWind = windUniform;
                shader.uniforms.uSunDir = sunDirUniform;
                shader.uniforms.uSunColor = sunColorUniform;
                shader.uniforms.uSssTint = { value: new THREE.Color(sssTintHex) };
                shader.uniforms.uSssStrength = { value: 1.05 };

                // Spherical canopy normal bending around each momiji pad center + wind sway
                shader.vertexShader = 'uniform float uMapleWind;\nvarying vec3 vFoliageWorldPos;\nvarying float vFoliageTip;\n'
                    + shader.vertexShader
                        .replace(
                            '#include <beginnormal_vertex>',
                            `#include <beginnormal_vertex>
                            vec3 mRadial = position + vec3(0.0, 0.32, 0.0);
                            vec3 mSphereNorm = mRadial / max(length(mRadial), 1e-4);
                            objectNormal = normalize(mix(objectNormal, mSphereNorm, 0.78));`
                        )
                        .replace(
                            '#include <begin_vertex>',
                            `#include <begin_vertex>
                            float mPhase = dot(instanceMatrix[3].xz, vec2(0.19, 0.27)) + position.x * 0.7 + position.z * 0.6;
                            float mSway = sin(mPhase + uMapleWind * 1.35) + 0.40 * sin(mPhase * 1.4 - uMapleWind * 2.45);
                            transformed.x += uv.y * mSway * 0.075;
                            transformed.z += uv.y * cos(mPhase * 0.85 + uMapleWind * 1.15) * 0.055;
                            #ifdef USE_INSTANCING
                                vec4 mWorld = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
                            #else
                                vec4 mWorld = modelMatrix * vec4(transformed, 1.0);
                            #endif
                            vFoliageWorldPos = mWorld.xyz;
                            vFoliageTip = uv.y;`
                        );

                // Backlit translucent autumn maple SSS glow + animated dappled sun shimmer
                shader.fragmentShader = 'uniform float uMapleWind;\nuniform vec3 uSunDir;\nuniform vec3 uSunColor;\nuniform vec3 uSssTint;\nuniform float uSssStrength;\nvarying vec3 vFoliageWorldPos;\nvarying float vFoliageTip;\n'
                    + shader.fragmentShader.replace(
                        '#include <opaque_fragment>',
                        `vec3 fSunDir = normalize(uSunDir);
                        float fSunElev = smoothstep(-0.05, 0.24, fSunDir.y);
                        vec3 fViewDir = normalize(cameraPosition - vFoliageWorldPos);
                        float fBackWrap = pow(clamp(dot(fViewDir, -fSunDir) * 0.55 + 0.45, 0.0, 1.0), 2.6);
                        float fDirectBack = pow(clamp(dot(fViewDir, -fSunDir), 0.0, 1.0), 4.6);
                        float fTipMask = mix(0.48, 1.0, clamp(vFoliageTip, 0.0, 1.0));
                        float fDappleWave = sin(vFoliageWorldPos.x * 1.42 + vFoliageWorldPos.z * 1.16 + uMapleWind * 1.32)
                            * cos(vFoliageWorldPos.y * 1.55 - vFoliageWorldPos.x * 0.82 + uMapleWind * 0.94);
                        float fDapple = 0.87 + 0.13 * fDappleWave;
                        vec3 fSssGlow = diffuseColor.rgb * uSssTint * uSunColor
                            * (fBackWrap * 0.40 + fDirectBack * 0.68) * fTipMask * uSssStrength * fSunElev * fDapple;
                        outgoingLight = outgoingLight * mix(1.0, fDapple, 0.22 * fSunElev) + fSssGlow;
                        #include <opaque_fragment>`
                    );
            };
            return mat;
        };

        // Vibrant Kyoto autumn momiji palette (crimson, vermilion/amber, persimmon gold, deep wine)
        const redMat = createMomijiMat(0xc43428, 0xff7042, 'maple-red-sss-v1');
        const amberMat = createMomijiMat(0xdc6b27, 0xff9b3d, 'maple-amber-sss-v1');
        const goldMat = createMomijiMat(0xe0962f, 0xffcc52, 'maple-gold-sss-v1');
        const wineMat = createMomijiMat(0x8c222a, 0xf2564e, 'maple-wine-sss-v1');

        // Helper: Self-contained buffer geometry merger preserving position, normal & UV
        const mergeGeos = (geos) => {
            const merged = new THREE.BufferGeometry();
            const positions = [];
            const normals = [];
            const uvs = [];
            for (const g of geos) {
                const nonIndexed = g.index ? g.toNonIndexed() : g;
                const pos = nonIndexed.attributes.position;
                const norm = nonIndexed.attributes.normal;
                const uv = nonIndexed.attributes.uv;
                for (let i = 0; i < pos.count; i++) {
                    positions.push(pos.getX(i), pos.getY(i), pos.getZ(i));
                    if (norm) normals.push(norm.getX(i), norm.getY(i), norm.getZ(i));
                    else normals.push(0, 1, 0);
                    if (uv) uvs.push(uv.getX(i), uv.getY(i));
                    else uvs.push(0, 0);
                }
            }
            merged.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
            merged.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
            merged.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
            return merged;
        };

        // 2. Geometry: Sculpted Organic Branching Japanese Maple Armature (with preserved bark UVs)
        const baseTrunk = new THREE.CylinderGeometry(0.14, 0.25, 2.25, 10, 3);
        const btPos = baseTrunk.attributes.position;
        for (let i = 0; i < btPos.count; i++) {
            const vx = btPos.getX(i);
            const vy = btPos.getY(i);
            const vz = btPos.getZ(i);
            const ang = Math.atan2(vz, vx);
            const flute = 1.0 + 0.08 * Math.sin(ang * 4 + vy * 1.8);
            const bend = Math.sin((vy + 1.125) * 1.1) * 0.08;
            btPos.setXYZ(i, vx * flute + bend, vy, vz * flute);
        }
        baseTrunk.computeVertexNormals();
        baseTrunk.translate(0, 1.12, 0);

        const flare = new THREE.CylinderGeometry(0.24, 0.48, 0.56, 10, 2);
        const flPos = flare.attributes.position;
        for (let i = 0; i < flPos.count; i++) {
            const vx = flPos.getX(i);
            const vz = flPos.getZ(i);
            const ang = Math.atan2(vz, vx);
            const rootRidge = 1.0 + 0.16 * Math.cos(ang * 5);
            flPos.setX(i, vx * rootRidge);
            flPos.setZ(i, vz * rootRidge);
        }
        flare.computeVertexNormals();
        flare.translate(0, 0.24, 0);

        // Model each spreading maple bough & sub-twig between trunk and crown pad centers
        const bough = (ax, ay, az, bx, by, bz, rTop, rBot) => {
            const axis = new THREE.Vector3(bx - ax, by - ay, bz - az);
            const branch = new THREE.CylinderGeometry(rTop, rBot, axis.length(), 7);
            branch.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(
                new THREE.Vector3(0, 1, 0), axis.normalize()));
            return branch.translate((ax + bx) * 0.5, (ay + by) * 0.5, (az + bz) * 0.5);
        };
        const b1 = bough(0, 1.32, 0, -1.10, 2.75,  0.30, 0.072, 0.135);
        const b2 = bough(0, 1.46, 0,  1.20, 2.95, -0.35, 0.072, 0.132);
        const b3 = bough(0, 2.04, 0,  0.15, 3.65,  0.45, 0.068, 0.125);
        const b4 = bough(0.08, 2.85, 0.22, -0.15, 4.10, -0.15, 0.052, 0.085);
        const b1Sub = bough(-0.62, 2.15, 0.18, -1.65, 2.82, -0.25, 0.036, 0.065);
        const b2Sub = bough( 0.68, 2.30, -0.20, 1.72, 3.05,  0.25, 0.036, 0.065);

        const trunkGeo = mergeGeos([baseTrunk, flare, b1, b2, b3, b4, b1Sub, b2Sub]);

        // Helper: Lush Multi-Layered Crossing Fanned Momiji Leaf-Spray Pad (replaces faceted Dodecahedron!)
        // Layered horizontal-to-angled arched spray cards look full, feathery & 3D from ALL angles including top-down!
        const createMomijiSprayPadGeo = (rx, ry, rz, seed) => {
            const pos = [];
            const uv = [];
            const colors = [];
            const indices = [];
            const rand = randomStream(seed);
            const colInner = new THREE.Color();
            const colMid = new THREE.Color();
            const colTip = new THREE.Color();

            const pushSprayCard = (ox, oy, oz, dirX, dirY, dirZ, len, wing, roll, arch, brightBoost) => {
                const horiz = Math.hypot(dirX, dirZ) || 1;
                const fx = dirX / horiz;
                const fz = dirZ / horiz;
                const sx = -fz;
                const sz = fx;
                const cosR = Math.cos(roll);
                const sinR = Math.sin(roll);
                const wx = sx * cosR;
                const wy = sinR;
                const wz = sz * cosR;

                const shade = (0.86 + rand() * 0.26) * brightBoost;
                colInner.setRGB(0.62 * shade, 0.48 * shade, 0.46 * shade);
                colMid.setRGB(0.96 * shade, 0.88 * shade, 0.82 * shade);
                colTip.setRGB(1.16 * shade, 1.08 * shade, 0.94 * shade);

                const baseV = pos.length / 3;
                const steps = [
                    { t: 0.0,  w: 0.64, yArch: 0.0,  col: colInner },
                    { t: 0.52, w: 1.04, yArch: arch, col: colMid },
                    { t: 1.0,  w: 0.88, yArch: -arch * 0.35, col: colTip }
                ];
                for (const st of steps) {
                    const dist = st.t * len;
                    const cx = ox + fx * dist;
                    const cy = oy + st.t * len * dirY + st.yArch;
                    const cz = oz + fz * dist;
                    const hw = wing * st.w;
                    for (const k of [-1, 1]) {
                        pos.push(cx + wx * k * hw, cy + wy * k * hw, cz + wz * k * hw);
                        uv.push(k < 0 ? 0 : 1, st.t);
                        const sideShade = k > 0 ? 1.05 : 0.96;
                        colors.push(st.col.r * sideShade, st.col.g * sideShade, st.col.b * sideShade);
                    }
                }
                indices.push(
                    baseV + 0, baseV + 1, baseV + 3,
                    baseV + 0, baseV + 3, baseV + 2,
                    baseV + 2, baseV + 3, baseV + 5,
                    baseV + 2, baseV + 5, baseV + 4
                );
            };

            const avgR = (rx + rz) * 0.5;
            // Layer 1: 7 broad radiating Japanese momiji umbrella sprays (lush top-down + horizontal cascade)
            for (let i = 0; i < 7; i++) {
                const ang = (i / 7) * Math.PI * 2 + (rand() - 0.5) * 0.25;
                const c = Math.cos(ang);
                const s = Math.sin(ang);
                const len = avgR * (0.86 + rand() * 0.28);
                const wing = len * (0.58 + rand() * 0.14);
                const roll = (i % 2 === 0 ? 1 : -1) * (0.20 + rand() * 0.24);
                pushSprayCard(
                    -c * 0.22 * avgR, -ry * 0.16 + (rand() - 0.5) * ry * 0.22, -s * 0.22 * avgR,
                    c, 0.08 + rand() * 0.12, s,
                    len, wing, roll, ry * 0.42, 0.96
                );
            }
            // Layer 2: 4 steeper crossing mid-dome sprays (rich 3D volume from eye-level side views!)
            for (let i = 0; i < 4; i++) {
                const ang = (i / 4) * Math.PI * 2 + 0.42 + (rand() - 0.5) * 0.28;
                const c = Math.cos(ang);
                const s = Math.sin(ang);
                const len = avgR * (0.74 + rand() * 0.22);
                const wing = len * (0.62 + rand() * 0.12);
                const roll = (i % 2 === 0 ? 1 : -1) * (0.48 + rand() * 0.28);
                pushSprayCard(
                    -c * 0.18 * avgR, ry * 0.08, -s * 0.18 * avgR,
                    c, 0.24 + rand() * 0.16, s,
                    len, wing, roll, ry * 0.48, 1.04
                );
            }
            // Layer 3: 3 upper sunlit canopy cap sprays crowning the bough pad
            for (let i = 0; i < 3; i++) {
                const ang = (i / 3) * Math.PI * 2 + 1.05;
                const c = Math.cos(ang);
                const s = Math.sin(ang);
                const len = avgR * (0.64 + rand() * 0.18);
                const wing = len * 0.64;
                pushSprayCard(
                    -c * 0.24 * avgR, ry * 0.28, -s * 0.24 * avgR,
                    c, 0.16 + rand() * 0.12, s,
                    len, wing, (i % 2 === 0 ? 0.16 : -0.16), ry * 0.36, 1.12
                );
            }

            const geo = new THREE.BufferGeometry();
            geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
            geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
            geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
            geo.setIndex(indices);
            geo.computeVertexNormals();
            return geo;
        };

        const tier1Geo = createMomijiSprayPadGeo(2.45, 0.62, 2.25, 1101);
        const tier2Geo = createMomijiSprayPadGeo(2.20, 0.58, 1.98, 2203);
        const tier3Geo = createMomijiSprayPadGeo(1.92, 0.54, 1.75, 3307);
        const tier4Geo = createMomijiSprayPadGeo(1.65, 0.48, 1.50, 4409);

        // 3. Instanced Meshes
        this.trunkMesh = new THREE.InstancedMesh(trunkGeo, barkMat, this.count);
        this.trunkMesh.castShadow = true;
        this.trunkMesh.receiveShadow = true;

        this.tier1Mesh = new THREE.InstancedMesh(tier1Geo, redMat, this.count);
        this.tier1Mesh.castShadow = true;
        this.tier1Mesh.receiveShadow = true;

        this.tier2Mesh = new THREE.InstancedMesh(tier2Geo, amberMat, this.count);
        this.tier2Mesh.castShadow = true;
        this.tier2Mesh.receiveShadow = true;

        this.tier3Mesh = new THREE.InstancedMesh(tier3Geo, goldMat, this.count);
        this.tier3Mesh.castShadow = true;
        this.tier3Mesh.receiveShadow = true;

        this.tier4Mesh = new THREE.InstancedMesh(tier4Geo, wineMat, this.count);
        this.tier4Mesh.castShadow = true;
        this.tier4Mesh.receiveShadow = true;

        const dummy = new THREE.Object3D();
        const instTint = new THREE.Color();

        // 4. Distribution across Northeast Maple Valley (x: [20, 50], z: [-44, -16])
        let seed = 1337;
        const rnd = () => {
            seed = (seed * 9301 + 49297) % 233280;
            return seed / 233280;
        };

        let placed = 0;
        for (let i = 0; i < this.count; i++) {
            // Clustered across slopes and stream banks
            const mx = 20.0 + rnd() * 30.0;
            const mz = -44.0 + rnd() * 28.0;
            if (obstructsOverlook(mx, mz, 2.8)) continue;

            // Stream corridor clearance: stream center is at 32.0 + sin(mz * 0.18) * 3.5
            const streamCenter = mapleStreamX(mz);
            const distToStream = Math.abs(mx - streamCenter);

            // Avoid planting directly inside stream bed
            if (distToStream < 1.6) {
                continue;
            }

            // Path Clearance: Ensure 2.6m clearance along walking paths (Hilltop Trail & Maple Branch)
            if (this.isNearTrail(mx, mz, 2.6)) {
                continue;
            }

            // Avoid Tea Table Area at (42.0, -32.0)
            const distToPicnic = Math.hypot(mx - 42.0, mz - -32.0);
            if (distToPicnic < 3.8) {
                continue;
            }

            if (isInKoiClearing(mx, mz)) continue;
            const scale = 0.85 + rnd() * 0.35;
            const rotY = rnd() * Math.PI * 2;
            const tilt = (rnd() - 0.5) * 0.16;
            if (isOnHubDeck(mx, mz, scale * 3.45)) continue;
            const my = this.terrain.getTerrainHeight(mx, mz);

            // Sculpted Multi-Branch Trunk
            dummy.position.set(mx, my, mz);
            dummy.scale.set(scale, scale, scale);
            dummy.rotation.set(tilt, rotY, tilt * 0.5);
            dummy.updateMatrix();
            this.trunkMesh.setMatrixAt(placed, dummy.matrix);

            // Canopy Pad 1 (Mounted at Left Bough tip)
            const b1Offset = new THREE.Vector3(-1.10 * scale, 2.75 * scale, 0.30 * scale).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
            dummy.position.set(mx + b1Offset.x, my + b1Offset.y, mz + b1Offset.z);
            dummy.scale.set(scale, scale, scale);
            dummy.rotation.set(tilt * 0.5, rotY + 0.3, 0.12);
            dummy.updateMatrix();
            this.tier1Mesh.setMatrixAt(placed, dummy.matrix);

            // Canopy Pad 2 (Mounted at Right Bough tip)
            const b2Offset = new THREE.Vector3(1.20 * scale, 2.95 * scale, -0.35 * scale).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
            dummy.position.set(mx + b2Offset.x, my + b2Offset.y, mz + b2Offset.z);
            dummy.scale.set(scale * 0.95, scale * 0.95, scale * 0.95);
            dummy.rotation.set(-0.1, rotY + 1.2, -tilt);
            dummy.updateMatrix();
            this.tier2Mesh.setMatrixAt(placed, dummy.matrix);

            // Canopy Pad 3 (Mounted at Upper Central Bough tip)
            const b3Offset = new THREE.Vector3(0.15 * scale, 3.65 * scale, 0.45 * scale).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
            dummy.position.set(mx + b3Offset.x, my + b3Offset.y, mz + b3Offset.z);
            dummy.scale.set(scale * 0.88, scale * 0.88, scale * 0.88);
            dummy.rotation.set(-tilt, rotY + 2.1, 0);
            dummy.updateMatrix();
            this.tier3Mesh.setMatrixAt(placed, dummy.matrix);

            // Canopy Pad 4 (Mounted at Crown Summit)
            const b4Offset = new THREE.Vector3(-0.15 * scale, 4.15 * scale, -0.15 * scale).applyAxisAngle(new THREE.Vector3(0, 1, 0), rotY);
            dummy.position.set(mx + b4Offset.x, my + b4Offset.y, mz + b4Offset.z);
            dummy.scale.set(scale * 0.80, scale * 0.80, scale * 0.80);
            dummy.rotation.set(0.05, rotY + 0.8, -0.05);
            dummy.updateMatrix();
            this.tier4Mesh.setMatrixAt(placed, dummy.matrix);

            // Subtle Kyoto autumn per-tree hue/luminance richness across crimson, vermilion, amber & gold
            const vShift = Math.sin(mx * 0.71 + mz * 0.53);
            this.tier1Mesh.setColorAt(placed, instTint.setRGB(1.04 + 0.12 * vShift, 0.92 + 0.14 * vShift, 0.88));
            this.tier2Mesh.setColorAt(placed, instTint.setRGB(1.06 - 0.08 * vShift, 0.96 + 0.16 * vShift, 0.86));
            this.tier3Mesh.setColorAt(placed, instTint.setRGB(1.05 + 0.10 * vShift, 1.00 - 0.10 * vShift, 0.85));
            this.tier4Mesh.setColorAt(placed, instTint.setRGB(1.02 + 0.14 * vShift, 0.90 + 0.12 * vShift, 0.90));

            placed++;
        }

        this.trunkMesh.count = placed;
        this.tier1Mesh.count = placed;
        this.tier2Mesh.count = placed;
        this.tier3Mesh.count = placed;
        this.tier4Mesh.count = placed;

        this.trunkMesh.instanceMatrix.needsUpdate = true;
        this.tier1Mesh.instanceMatrix.needsUpdate = true;
        this.tier2Mesh.instanceMatrix.needsUpdate = true;
        this.tier3Mesh.instanceMatrix.needsUpdate = true;
        this.tier4Mesh.instanceMatrix.needsUpdate = true;
        if (this.tier1Mesh.instanceColor) this.tier1Mesh.instanceColor.needsUpdate = true;
        if (this.tier2Mesh.instanceColor) this.tier2Mesh.instanceColor.needsUpdate = true;
        if (this.tier3Mesh.instanceColor) this.tier3Mesh.instanceColor.needsUpdate = true;
        if (this.tier4Mesh.instanceColor) this.tier4Mesh.instanceColor.needsUpdate = true;

        mapleGroup.add(this.trunkMesh);
        mapleGroup.add(this.tier1Mesh);
        mapleGroup.add(this.tier2Mesh);
        mapleGroup.add(this.tier3Mesh);
        mapleGroup.add(this.tier4Mesh);

        // 5. Build Stony Stream Corridor & Footbridge
        this.buildStreamCorridor(mapleGroup);
        this.buildStreamFootbridge(mapleGroup);

        // 6. Floating Autumn Leaves Particles
        this.buildFallingMapleLeaves(mapleGroup);

        // 120 FPS Static Matrix Freezing
        mapleGroup.traverse(child => {
            if (child.isMesh) {
                child.matrixAutoUpdate = false;
                child.updateMatrix();
            }
        });

        this.scene.add(mapleGroup);
    }

    buildStreamCorridor(group) {
        // Single Continuous Stony Stream Channel with Water & River Stones (Zero triangle artifacts poking through grass)
        // Route: z from -50.0 (Northern Alpine Gorge) to -14.0 (Valley River Confluence), x = 32.0 + sin(z * 0.18) * 3.5
        const segCount = 90;
        const streamWidth = 2.0;
        const positions = [];
        const uvs = [];
        const indices = [];

        const bedPositions = [];
        const bedUvs = [];
        const bedIndices = [];

        let prevWaterY = Infinity;
        const bridgeClearance = (x, z) => {
            const distance = Math.abs(z - MAPLE_BRIDGE.z) - MAPLE_BRIDGE.width / 2;
            if (distance > 0.7) return Infinity;
            return getMapleBridgeFloor(this.terrain, x) - 0.07 + Math.max(0, distance - 0.18) * 0.68;
        };

        // Continuous quad strip following the meandering hillside channel
        for (let i = 0; i <= segCount; i++) {
            const t = i / segCount;
            const z = -50.0 + t * 36.0;
            const x = mapleStreamX(z);

            // Direction tangent dx/dz
            const dx = Math.cos(z * 0.18) * 0.18 * 3.5;
            const dz = 1.0;
            const len = Math.hypot(dx, dz);
            // Perpendicular normal in horizontal plane
            const nx = -dz / len;
            const nz = dx / len;

            const halfW = streamWidth / 2;
            const xL = x - nx * halfW;
            const zL = z - nz * halfW;
            const xR = x + nx * halfW;
            const zR = z + nz * halfW;

            const centerH = this.terrain.getTerrainHeight(x, z);
            const leftH = this.terrain.getTerrainHeight(xL, zL);
            const rightH = this.terrain.getTerrainHeight(xR, zR);
            // Monotonic downhill water elevation (Argon Hydrology Spec)
            const rawWaterY = Math.max(centerH + 0.10, (leftH + rightH) * 0.5 - 0.08);
            const waterY = Math.min(prevWaterY, rawWaterY);
            prevWaterY = waterY;

            // Cap each bank independently under the sloped deck, leaving the
            // upstream channel visible all the way to the abutments.
            const leftY = Math.min(waterY, bridgeClearance(xL, zL));
            const rightY = Math.min(waterY, bridgeClearance(xR, zR));
            positions.push(xL, leftY, zL);
            positions.push(xR, rightY, zR);

            uvs.push(t * 12, 0);
            uvs.push(t * 12, 1);

            if (i < segCount) {
                const base = i * 2;
                indices.push(base, base + 1, base + 2);
                indices.push(base + 1, base + 3, base + 2);
            }

            // Dark stone / gravel bed ribbon underneath (seals gaps and forms authentic stream channel)
            const bedW = streamWidth + 0.39 + Math.sin(i * 1.56) * 0.17;
            const bHalfW = bedW / 2;
            const bxL = x - nx * bHalfW;
            const bzL = z - nz * bHalfW;
            const bxR = x + nx * bHalfW;
            const bzR = z + nz * bHalfW;
            const bedFloorY = waterY - 0.22;

            bedPositions.push(bxL, leftY - 0.05, bzL);
            bedPositions.push(x, bedFloorY, z);
            bedPositions.push(bxR, rightY - 0.05, bzR);

            bedUvs.push(0, t * 12.0);
            bedUvs.push(0.5, t * 12.0);
            bedUvs.push(1, t * 12.0);

            if (i < segCount) {
                const bBase = i * 3;
                const bNext = (i + 1) * 3;
                // Left channel slope
                bedIndices.push(bBase, bBase + 1, bNext);
                bedIndices.push(bNext, bBase + 1, bNext + 1);
                // Right channel slope
                bedIndices.push(bBase + 1, bBase + 2, bNext + 1);
                bedIndices.push(bNext + 1, bBase + 2, bNext + 2);
            }
        }

        // 1. Gravel Channel Bed Mesh
        const bedGeo = new THREE.BufferGeometry();
        bedGeo.setAttribute('position', new THREE.Float32BufferAttribute(bedPositions, 3));
        bedGeo.setAttribute('uv', new THREE.Float32BufferAttribute(bedUvs, 2));
        bedGeo.setIndex(bedIndices);
        bedGeo.computeVertexNormals();

        const channelMat = new THREE.MeshStandardMaterial({
            color: 0x797564, // Wet river gravel
            roughness: 0.90,
            metalness: 0.05
        });
        const bedMesh = new THREE.Mesh(bedGeo, channelMat);
        bedMesh.receiveShadow = true;
        group.add(bedMesh);

        // 2. Translucent Mountain Stream Surface
        const streamGeo = new THREE.BufferGeometry();
        streamGeo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        streamGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        streamGeo.setIndex(indices);
        streamGeo.computeVertexNormals();

        const streamWaterMat = (this.waterSystem && this.waterSystem.streamMat) ? this.waterSystem.streamMat : new THREE.MeshStandardMaterial({
            color: 0x0284c7,
            roughness: 0.05,
            metalness: 0.24,
            transparent: true,
            opacity: 0.82,
            depthWrite: false
        });

        const streamMesh = new THREE.Mesh(streamGeo, streamWaterMat);
        streamMesh.renderOrder = 3;
        streamMesh.receiveShadow = true;
        group.add(streamMesh);
        this.streamMeshes.push(streamMesh);
        if (this.waterSystem && this.waterSystem.waterMeshes) {
            this.waterSystem.waterMeshes.push(streamMesh);
        }

        const points = [];
        for (let i = 0; i <= segCount; i += 2) {
            const z = -50 + (i / segCount) * 36;
            if (Math.abs(z - MAPLE_BRIDGE.z) < 1.35) continue;
            for (const side of [-1, 1]) {
                const x = mapleStreamX(z) + side * (1.13 + 0.12 * Math.cos(i + side));
                if (this.isNearTrail(x, z, 0.9) && Math.abs(z - MAPLE_BRIDGE.z) > 5) continue;
                const y = Math.max(this.terrain.getTerrainHeight(x, z), positions[i * 6 + 1] - 0.08);
                points.push([x, y, z, 0.37 + 0.14 * Math.sin(i * 2.7 + side)]);
            }
        }
        // Set a low stone sill across the upstream lip where the path mesh
        // meets the descending channel. Keep it outside the walking surface.
        const lipZ = MAPLE_BRIDGE.z - MAPLE_BRIDGE.width / 2 - 0.61;
        for (let i = -2; i <= 2; i++) {
            const x = mapleStreamX(lipZ) + i * 0.47;
            const z = lipZ + Math.cos(i * 2.3) * 0.12;
            points.push([x, this.terrain.getTerrainHeight(x, z) + 0.05, z, 0.37 + Math.sin(i) * 0.07]);
        }
        dressBank(group, points, 'MapleShingle');
    }

    buildStreamFootbridge(group) {
        // Both stone abutments meet the banks of the creek upstream of the pond.
        const { x: bx, z: bz, span, width } = MAPLE_BRIDGE;
        const rise = getMapleBridgeFloor(this.terrain, bx + span / 2) - getMapleBridgeFloor(this.terrain, bx - span / 2);
        const slope = Math.atan2(rise, span);

        const bridgeGroup = new THREE.Group();
        bridgeGroup.name = 'MapleCreekFootbridge';
        bridgeGroup.rotation.z = slope;
        bridgeGroup.position.set(bx, getMapleBridgeFloor(this.terrain) - 0.13 / Math.cos(slope), bz);

        const woodMat = new THREE.MeshStandardMaterial({
            color: 0x5c3d28,
            roughness: 0.86
        });
        const postMat = new THREE.MeshStandardMaterial({
            color: 0x452c1e,
            roughness: 0.90
        });
        const stoneMat = new THREE.MeshStandardMaterial({
            color: 0x64748b,
            roughness: 0.92
        });

        // 1. Dual Carved Stone Abutment Piers embedded into creek banks
        [-1.38, 1.38].forEach(ax => {
            const abutment = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.44, 1.48), stoneMat);
            abutment.position.set(ax, -0.16, 0);
            abutment.castShadow = true;
            abutment.receiveShadow = true;
            bridgeGroup.add(abutment);
        });

        // 2. Dual Longitudinal Heavy Timber Stringers (Concealed beneath deck planks)
        [-0.45, 0.45].forEach(sz => {
            const stringer = new THREE.Mesh(new THREE.BoxGeometry(3.1, 0.14, 0.14), postMat);
            stringer.position.set(0, 0.0, sz);
            stringer.castShadow = false;
            bridgeGroup.add(stringer);
        });

        // 3. 12 Individual Transverse Weathered Timber Planks
        const plankCount = 12;
        const spanW = span;
        const plankSpacing = spanW / plankCount;
        for (let p = 0; p < plankCount; p++) {
            const px = -spanW / 2 + (p + 0.5) * plankSpacing;
            const plankGeo = new THREE.BoxGeometry(plankSpacing * 0.96, 0.08, width);
            const plank = new THREE.Mesh(plankGeo, woodMat);
            plank.position.set(px, 0.09 + (p % 2 === 0 ? 0.005 : -0.005), 0);
            plank.rotation.y = (p % 3 - 1) * 0.012; // subtle rustic artisanal variance
            plank.castShadow = false;
            plank.receiveShadow = true;
            bridgeGroup.add(plank);
        }

        // 4. Sturdy Timber Handrails & Posts
        [-0.65, 0.65].forEach(rz => {
            // Upper protective rounded log rail
            const railGeo = new THREE.CylinderGeometry(0.045, 0.045, 3.0, 8);
            railGeo.rotateZ(Math.PI / 2);
            const railMesh = new THREE.Mesh(railGeo, postMat);
            railMesh.position.set(0, 0.56, rz);
            railMesh.castShadow = true;
            bridgeGroup.add(railMesh);

            // Mid safety rail
            const midRailGeo = new THREE.CylinderGeometry(0.03, 0.03, 3.0, 8);
            midRailGeo.rotateZ(Math.PI / 2);
            const midRail = new THREE.Mesh(midRailGeo, postMat);
            midRail.position.set(0, 0.28, rz);
            midRail.castShadow = false;
            bridgeGroup.add(midRail);

            // Vertical support posts
            [-1.35, 0, 1.35].forEach(px => {
                const post = new THREE.Mesh(new THREE.BoxGeometry(0.10, 0.58, 0.10), postMat);
                post.position.set(px, 0.28, rz);
                post.castShadow = false;
                bridgeGroup.add(post);

                // Post pyramid chamfer cap
                const cap = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.08, 4), postMat);
                cap.position.set(px, 0.60, rz);
                cap.rotation.y = Math.PI / 4;
                bridgeGroup.add(cap);
            });
        });

        bridgeGroup.matrixAutoUpdate = false;
        bridgeGroup.updateMatrix();
        group.add(bridgeGroup);
        this.footbridgeMesh = bridgeGroup;
    }

    buildFallingMapleLeaves(group) {
        const pCount = 75;
        const pGeo = new THREE.BufferGeometry();
        const positions = new Float32Array(pCount * 3);
        const velocities = [];

        for (let i = 0; i < pCount; i++) {
            positions[i * 3]     = 20.0 + Math.random() * 30.0;
            positions[i * 3 + 1] = 1.5 + Math.random() * 6.5;
            positions[i * 3 + 2] = -44.0 + Math.random() * 28.0;

            velocities.push({
                x: 0.22 + Math.random() * 0.45,
                y: -0.15 - Math.random() * 0.20,
                z: 0.15 + Math.random() * 0.35
            });
        }

        pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

        // Crimson maple leaf texture
        const canvas = document.createElement('canvas');
        canvas.width = 32;
        canvas.height = 32;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#dc2626';
        ctx.beginPath();
        ctx.moveTo(16, 31);
        for (const [x, y] of [[15, 24], [2, 21], [7, 18], [1, 9], [11, 13],
            [16, 0], [21, 13], [31, 9], [25, 18], [30, 21], [17, 24]]) ctx.lineTo(x, y);
        ctx.closePath();
        ctx.fill();

        const pTex = new THREE.CanvasTexture(canvas);
        const pMat = new THREE.PointsMaterial({
            map: pTex,
            size: 0.19,
            transparent: true,
            opacity: 0.88,
            depthWrite: false
        });

        this.particles = new THREE.Points(pGeo, pMat);
        this.particles.userData = { vel: velocities };
        group.add(this.particles);
    }

    update(delta) {
        if (this._windUniform) {
            this._windUniform.value = (this._windUniform.value + Math.min(Math.max(delta || 0, 0), 0.1)) % 36000;
        }
        this._syncGlobalSun();
        if (!this.particles || !this.particles.userData.vel) return;
        const pos = this.particles.geometry.attributes.position;
        const vel = this.particles.userData.vel;
        for (let i = 0; i < pos.count; i++) {
            let px = pos.getX(i) + vel[i].x * delta;
            let py = pos.getY(i) + vel[i].y * delta;
            let pz = pos.getZ(i) + vel[i].z * delta;

            px += Math.sin(py * 2.5 + i) * 0.015;

            if (py < 0.2) {
                py = 6.0 + Math.random() * 3.5;
                px = 20.0 + Math.random() * 30.0;
                pz = -44.0 + Math.random() * 28.0;
            }

            pos.setXYZ(i, px, py, pz);
        }
        pos.needsUpdate = true;
    }
}
