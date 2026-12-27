import * as THREE from '/vendor/three/build/three.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { COTTAGES, GALLERY, isInKoiClearing, obstructsOverlook } from './landmark-layout.js';
import { agedCedar } from './kumorin-craft.js';
import { forestResources, randomStream } from './kumorin-flora.js';

let cachedSakuraSprayTex = null;
function getSakuraSprayTexture() {
    if (cachedSakuraSprayTex) return cachedSakuraSprayTex;
    if (typeof document === 'undefined') {
        const tex = new THREE.DataTexture(new Uint8Array([248, 210, 224, 255]), 1, 1);
        tex.needsUpdate = true;
        cachedSakuraSprayTex = tex;
        return tex;
    }

    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 512;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 512, 512);
    const rand = randomStream(73419);

    const blossomPalettes = [
        { petal: '#fff5f8', inner: '#f7c5d7', center: '#d97c93' },
        { petal: '#fde2eb', inner: '#f2b1c7', center: '#cf6d86' },
        { petal: '#f9cada', inner: '#e79ab6', center: '#c45f7b' },
        { petal: '#fff0f4', inner: '#f5bdd0', center: '#e08fa4' },
        { petal: '#f3b6cb', inner: '#de87a6', center: '#b85a74' }
    ];

    function drawSakuraFlower(cx, cy, r, rot, pal) {
        ctx.save();
        ctx.translate(cx, cy);
        ctx.rotate(rot);
        for (let i = 0; i < 5; i++) {
            const a = (i * Math.PI * 2) / 5;
            ctx.save();
            ctx.rotate(a);
            ctx.fillStyle = pal.petal;
            ctx.beginPath();
            ctx.moveTo(0, -r * 0.14);
            ctx.quadraticCurveTo(-r * 0.42, -r * 0.56, -r * 0.14, -r * 0.98);
            // Authentic delicate sakura petal notch at tip
            ctx.lineTo(0, -r * 0.84);
            ctx.lineTo(r * 0.14, -r * 0.98);
            ctx.quadraticCurveTo(r * 0.42, -r * 0.56, 0, -r * 0.14);
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = pal.inner;
            ctx.beginPath();
            ctx.ellipse(0, -r * 0.36, r * 0.14, r * 0.22, 0, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }
        ctx.fillStyle = pal.center;
        ctx.beginPath();
        ctx.arc(0, 0, r * 0.18, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    function drawSakuraTwig(x, y, angle, len, width, depth) {
        const dx = Math.sin(angle) * len;
        const dy = -Math.cos(angle) * len;
        const mx = x + dx * 0.5 + (rand() - 0.5) * len * 0.12;
        const my = y + dy * 0.5 + (rand() - 0.5) * len * 0.08;

        ctx.strokeStyle = depth >= 2 ? '#513733' : '#6c4943';
        ctx.lineWidth = width;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.quadraticCurveTo(mx, my, x + dx, y + dy);
        ctx.stroke();

        if (depth <= 1) {
            const count = depth === 0 ? 7 : 4;
            for (let k = 0; k < count; k++) {
                const f = depth === 0 ? (0.24 + 0.76 * rand()) : (0.45 + 0.55 * rand());
                const fx = x + dx * f + (rand() - 0.5) * 34;
                const fy = y + dy * f + (rand() - 0.5) * 30;
                const r = 13 + rand() * 14;
                const pal = blossomPalettes[Math.floor(rand() * blossomPalettes.length)];
                drawSakuraFlower(fx, fy, r, rand() * Math.PI * 2, pal);
            }
        }
        if (depth === 0) return;

        const subs = depth === 3 ? 11 : (depth === 2 ? 6 : 4);
        for (let i = 0; i < subs; i++) {
            const f = 0.16 + 0.80 * ((i + rand() * 0.72) / subs);
            const side = i % 2 === 0 ? 1 : -1;
            const bx = x + dx * f;
            const by = y + dy * f;
            const subAngle = angle + side * (0.45 + rand() * 0.62);
            const subLen = len * (0.38 + rand() * 0.24) * (1.0 - 0.45 * f);
            drawSakuraTwig(bx, by, subAngle, subLen, Math.max(1.8, width * 0.58), depth - 1);
        }
    }

    drawSakuraTwig(256, 510,  0.00, 438, 10, 3);
    drawSakuraTwig(256, 476, -0.48, 308,  7, 2);
    drawSakuraTwig(256, 476,  0.46, 308,  7, 2);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    cachedSakuraSprayTex = tex;
    return tex;
}

/**
 * TREE SYSTEM (RỪNG HOA ANH ĐÀO THÔN QUÊ - SAKURA GROVE)
 * Slender, Elegant Tapered Trunks, Elevated Fluffy Canopies & Wide Open Mountain Sightlines
 */
export class TreeSystem {
    constructor(scene, terrainSystem) {
        this.scene = scene;
        this.terrainSystem = terrainSystem;
        this.trees = [];
        this._sunDirUniform = { value: new THREE.Vector3(0.35, 0.78, 0.52).normalize() };
        this._sunColorUniform = { value: new THREE.Color(0xfff0d4) };
        this._explicitSunSynced = false;
    }

    /**
     * Update sun direction (and optional warm sunlight color) for backlit foliage SSS.
     * @param {THREE.Vector3} dir
     * @param {THREE.Color} [sunColor]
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

    build(path) {
        const windUniform = { value: 0 };
        const sunDirUniform = this._sunDirUniform;
        const sunColorUniform = this._sunColorUniform;
        const attachFoliageShaders = (mat, { amp, canopyCenter, normalBlend, sssTint, sssStrength, cacheKey }) => {
            mat.customProgramCacheKey = () => cacheKey;
            mat.onBeforeCompile = (shader) => {
                shader.uniforms.uTreeWind = windUniform;
                shader.uniforms.uSunDir = sunDirUniform;
                shader.uniforms.uSunColor = sunColorUniform;
                shader.uniforms.uSssTint = { value: new THREE.Color(sssTint) };
                shader.uniforms.uSssStrength = { value: sssStrength };

                // 1. Spherical Canopy Normal Bending + Wind Sway + World Position Varying
                shader.vertexShader = 'uniform float uTreeWind;\nvarying vec3 vFoliageWorldPos;\nvarying float vFoliageTip;\n'
                    + shader.vertexShader
                        .replace(
                            '#include <beginnormal_vertex>',
                            `#include <beginnormal_vertex>
                            vec3 fRadial = position - vec3(${canopyCenter[0].toFixed(2)}, ${canopyCenter[1].toFixed(2)}, ${canopyCenter[2].toFixed(2)}) + vec3(0.0, 0.35, 0.0);
                            vec3 fSphereNorm = fRadial / max(length(fRadial), 1e-4);
                            objectNormal = normalize(mix(objectNormal, fSphereNorm, ${normalBlend.toFixed(2)}));`
                        )
                        .replace(
                            '#include <begin_vertex>',
                            `#include <begin_vertex>
                            float tPhase = dot(instanceMatrix[3].xz, vec2(0.14, 0.21)) + position.y * 0.22;
                            float tSway = sin(tPhase + uTreeWind * 1.12) + 0.38 * sin(tPhase * 1.3 - uTreeWind * 2.18);
                            transformed.x += uv.y * tSway * ${amp.toFixed(3)};
                            transformed.z += uv.y * cos(tPhase * 0.8 + uTreeWind * 0.96) * ${(amp * 0.72).toFixed(3)};
                            #ifdef USE_INSTANCING
                                vec4 fWorld = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
                            #else
                                vec4 fWorld = modelMatrix * vec4(transformed, 1.0);
                            #endif
                            vFoliageWorldPos = fWorld.xyz;
                            vFoliageTip = uv.y;`
                        );

                // 2. Backlit Foliage Subsurface Scattering (SSS) + Animated Dappled Sun Shimmer
                shader.fragmentShader = 'uniform float uTreeWind;\nuniform vec3 uSunDir;\nuniform vec3 uSunColor;\nuniform vec3 uSssTint;\nuniform float uSssStrength;\nvarying vec3 vFoliageWorldPos;\nvarying float vFoliageTip;\n'
                    + shader.fragmentShader.replace(
                        '#include <opaque_fragment>',
                        `vec3 fSunDir = normalize(uSunDir);
                        float fSunElev = smoothstep(-0.05, 0.24, fSunDir.y);
                        vec3 fViewDir = normalize(cameraPosition - vFoliageWorldPos);
                        float fBackWrap = pow(clamp(dot(fViewDir, -fSunDir) * 0.55 + 0.45, 0.0, 1.0), 2.8);
                        float fDirectBack = pow(clamp(dot(fViewDir, -fSunDir), 0.0, 1.0), 5.0);
                        float fTipMask = mix(0.45, 1.0, clamp(vFoliageTip, 0.0, 1.0));
                        float fDappleWave = sin(vFoliageWorldPos.x * 1.38 + vFoliageWorldPos.z * 1.12 + uTreeWind * 1.25)
                            * cos(vFoliageWorldPos.y * 1.62 - vFoliageWorldPos.x * 0.85 + uTreeWind * 0.88);
                        float fDapple = 0.88 + 0.12 * fDappleWave;
                        vec3 fSssGlow = diffuseColor.rgb * uSssTint * uSunColor
                            * (fBackWrap * 0.36 + fDirectBack * 0.64) * fTipMask * (uSssStrength * 0.34) * fSunElev * fDapple;
                        outgoingLight = outgoingLight * mix(1.0, fDapple, 0.18 * fSunElev) + fSssGlow;
                        #include <opaque_fragment>`
                    );
            };
        };

        // 1. Alpha-Tested Hand-Painted Sakura Blossom Twig Spray Material
        const blossomTex = getSakuraSprayTexture();
        const blossomMat = new THREE.MeshStandardMaterial({
            map: blossomTex,
            alphaTest: 0.30,
            side: THREE.DoubleSide,
            emissive: 0x000000,
            emissiveIntensity: 0.0,
            vertexColors: true,
            roughness: 0.86,
            metalness: 0.0
        });
        attachFoliageShaders(blossomMat, {
            amp: 0.095,
            canopyCenter: [0.22, 5.45, 0.0],
            normalBlend: 0.78,
            sssTint: 0xffd2e2,
            sssStrength: 0.92,
            cacheKey: 'tree-sakura-sss-v1'
        });

        // 2. PBR Aged Cedar / Cherry Bark Material (with auto-bound normalMap + roughnessMap)
        const barkTex = agedCedar();
        const barkPbr = barkTex.userData?.pbr;
        const trunkMat = new THREE.MeshStandardMaterial({
            color: 0x8f7465,
            map: barkTex,
            normalMap: barkPbr?.normalMap || null,
            normalScale: new THREE.Vector2(barkPbr?.normalScale || 0.75, barkPbr?.normalScale || 0.75),
            roughnessMap: barkPbr?.roughnessMap || null,
            roughness: barkPbr?.roughnessMap ? 1.0 : 0.88,
            metalness: 0.0,
            shadowSide: THREE.DoubleSide
        });

        // 3. Kumorin-Grade Alpha-Tested Mountain Evergreen / Cedar Material (Sugi & Hinoki)
        const needleMap = forestResources()?.needles?.map || null;
        const cedarMat = new THREE.MeshStandardMaterial({
            map: needleMap,
            alphaTest: 0.30,
            side: THREE.DoubleSide,
            roughness: 0.84,
            metalness: 0.01,
            vertexColors: true
        });
        attachFoliageShaders(cedarMat, {
            amp: 0.085,
            canopyCenter: [0.18, 4.95, 0.0],
            normalBlend: 0.72,
            sssTint: 0xb6e878,
            sssStrength: 0.74,
            cacheKey: 'tree-cedar-sss-v1'
        });

        // 2. Comprehensive Multi-Biome Tree Population (50+ Trees)
        // Layered across Eastern Hillside Grove, Alpine Foothills, River Valley, and Village Outskirts
        const treePlacements = [
            // --- Wayside Hero Sakura & Hub Environs ---
            { x: 10.4,  z: -5.5,  s: 0.88, rot: -0.35, mat: blossomMat },
            { x: 5.5,   z: -9.5,  s: 1.15, rot: 0.45,  mat: blossomMat },
            { x: 12.0,  z: -2.0,  s: 1.10, rot: -0.20, mat: blossomMat },
            { x: 6.8,   z: 8.5,   s: 1.15, rot: 0.30,  mat: blossomMat }, // Shifted clear of main road

            // --- Eastern Hillside Cherry Blossom Grove & Trail Avenue ---
            { x: 5.6,   z: -18.5, s: 1.20, rot: 0.25,  mat: blossomMat }, // Shifted 5.2m west of trail
            { x: 5.8,   z: -13.0, s: 1.15, rot: -0.30, mat: blossomMat }, // Shifted 5.4m west of trail and steps
            { x: 19.5,  z: -27.5, s: 1.25, rot: -0.40, mat: blossomMat },
            { x: 18.0,  z: -26.0, s: 1.25, rot: 0.50,  mat: blossomMat }, // Shifted clear of hill ascent trail
            { x: 29.8,  z: -19.2, s: 1.08, rot: -0.25, mat: blossomMat }, // Nudged clear of Hub 2F Machiya east balcony & eaves
            { x: 27.0,  z: -28.0, s: 1.15, rot: 0.60,  mat: blossomMat },
            { x: 22.0,  z: -34.0, s: 1.20, rot: -0.45, mat: blossomMat },
            { x: 29.0,  z: -36.0, s: 1.30, rot: 0.15,  mat: blossomMat },
            { x: 36.5,  z: -32.5, s: 1.10, rot: -0.55, mat: blossomMat }, // Shifted clear of maple branch
            { x: 35.0,  z: -42.0, s: 1.25, rot: 0.35,  mat: blossomMat },
            { x: 28.0,  z: -48.0, s: 1.20, rot: -0.20, mat: blossomMat },
            { x: 38.5,  z: -45.5, s: 1.15, rot: -0.30, mat: blossomMat },

            // --- North Village Perimeter & Distant Foothill Woods ---
            { x: -5.0,  z: -36.0, s: 1.25, rot: 0.20,  mat: cedarMat },
            { x: 2.0,   z: -38.0, s: 1.20, rot: -0.40, mat: blossomMat },
            { x: 8.0,   z: -35.0, s: 1.15, rot: 0.35,  mat: cedarMat },
            { x: -12.0, z: -42.0, s: 1.30, rot: -0.15, mat: cedarMat },
            { x: -2.0,  z: -48.0, s: 1.25, rot: 0.50,  mat: cedarMat },
            { x: 14.0,  z: -46.0, s: 1.35, rot: -0.35, mat: cedarMat },
            { x: -22.0, z: -52.0, s: 1.30, rot: 0.25,  mat: cedarMat },
            { x: -32.0, z: -50.0, s: 1.20, rot: -0.40, mat: cedarMat },
            { x: -16.0, z: -58.0, s: 1.15, rot: 0.45,  mat: cedarMat },
            { x: 0.0,   z: -62.0, s: 1.30, rot: -0.20, mat: cedarMat },
            { x: 18.0,  z: -58.0, s: 1.25, rot: 0.30,  mat: cedarMat },
            { x: 26.0,  z: -56.0, s: 1.20, rot: -0.50, mat: cedarMat },

            // --- Western Agricultural Ridge Windbreak Copse (Completely clear of active rice paddies) ---
            { x: -16.0, z: -17.5, s: 1.25, rot: 0.35,  mat: cedarMat },
            { x: -44.5, z: -4.0,  s: 1.30, rot: 0.40,  mat: cedarMat },
            { x: -46.0, z: 6.0,   s: 1.25, rot: -0.30, mat: cedarMat },
            { x: -45.0, z: 16.0,  s: 1.20, rot: 0.25,  mat: cedarMat },
            { x: -47.0, z: 22.0,  s: 1.35, rot: -0.40, mat: cedarMat },

            // --- River Valley Margins & Riverside Shady Banks ---
            { x: 8.5,   z: 16.5,  s: 1.25, rot: 0.50,  mat: blossomMat },
            { x: 16.0,  z: 17.0,  s: 1.30, rot: -0.35, mat: blossomMat },
            { x: 22.0,  z: 18.5,  s: 1.20, rot: 0.25,  mat: cedarMat },
            { x: 28.0,  z: 22.0,  s: 1.35, rot: -0.45, mat: cedarMat },
            { x: -8.5,  z: 18.5,  s: 1.20, rot: -0.30, mat: blossomMat },
            { x: -18.0, z: 19.0,  s: 1.25, rot: 0.40,  mat: cedarMat },
            { x: -28.0, z: 22.0,  s: 1.30, rot: -0.25, mat: cedarMat },
            { x: 12.0,  z: 36.0,  s: 1.25, rot: 0.35,  mat: blossomMat },
            { x: 20.0,  z: 37.5,  s: 1.20, rot: -0.40, mat: cedarMat },
            { x: -6.0,  z: 35.5,  s: 1.15, rot: 0.20,  mat: cedarMat },
            { x: -16.0, z: 36.0,  s: 1.25, rot: -0.30, mat: cedarMat },

            // --- Southern Coastal Dunes Wind-Bent Pines (strictly clear of Enoden track, dirt paths & coastal road!) ---
            { x: 12.0,  z: 45.2,  s: 1.15, rot: 0.60,  mat: cedarMat },
            { x: 18.0,  z: 45.0,  s: 1.10, rot: -0.50, mat: cedarMat },
            { x: 2.0,   z: 47.4,  s: 1.15, rot: 0.40,  mat: cedarMat },
            { x: -8.0,  z: 47.4,  s: 1.20, rot: -0.35, mat: cedarMat },
            { x: 25.5,  z: 67.8,  s: 1.05, rot: 0.70,  mat: cedarMat }
        ];

        const template = this.buildOrganicTree(1, 0, trunkMat, blossomMat);
        const trunks = [];
        for (const mesh of template.children) {
            mesh.updateMatrix();
            mesh.geometry.applyMatrix4(mesh.matrix);
            if (mesh.material === trunkMat) trunks.push(mesh.geometry);
        }
        const trunkGeometry = mergeGeometries(trunks);
        const sakuraFoliageGeometry = this.buildSakuraCanopyGeometry(1);
        const cedarFoliageGeometry = this.buildCedarCanopyGeometry(1);
        for (const mesh of template.children) mesh.geometry.dispose();

        // Spatial batches share one model. Offscreen trees drop out in groups with tight bounds.
        const cells = new Map();
        const cellSize = 24;
        for (const tree of treePlacements) {
            const { x, z, s: scale, rot, mat } = tree;
            if (path?.distanceToEdge(x, z) < 0.62 * scale || obstructsOverlook(x, z, 2.9 * scale) || isInKoiClearing(x, z)) continue;
            if (COTTAGES.some(h => x > h.minX - 1 && x < h.maxX + 1 && z > h.minZ - 1 && z < h.maxZ + 1)) continue;
            if (Math.hypot(x - GALLERY.x, z - GALLERY.z) < GALLERY.width * .75) continue;
            const y = this.terrainSystem.getTerrainHeight(x, z);
            const position = new THREE.Vector3(x, y, z);
            this.trees.push({ position, scale, rotation: rot, type: mat === cedarMat ? 'cedar' : 'sakura' });
            const key = `${Math.floor(x / cellSize)}:${Math.floor(z / cellSize)}`;
            if (!cells.has(key)) cells.set(key, []);
            cells.get(key).push({ position, scale, rot, mat });
        }

        const dummy = new THREE.Object3D();
        const tint = new THREE.Color();
        const addInstances = (name, geometry, material, trees) => {
            if (!trees.length) return;
            const mesh = new THREE.InstancedMesh(geometry, material, trees.length);
            mesh.name = name;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            mesh.userData.mustCastShadow = true;
            for (const [i, tree] of trees.entries()) {
                dummy.position.copy(tree.position);
                const variation = Math.sin(tree.position.x * 7.31 + tree.position.z * 2.41);
                dummy.rotation.y = tree.rot + variation * 2.6;
                const width = tree.mat === cedarMat ? .76 : .92;
                dummy.scale.set(width * (1.02 + .11*variation), 1.02 + .09*variation, width * (1 - .1*variation));
                dummy.scale.multiplyScalar(tree.scale);
                dummy.updateMatrix();
                mesh.setMatrixAt(i, dummy.matrix);
                if (material === blossomMat) tint.setRGB(1.06, 0.96 + 0.08 * variation, 0.99 + 0.05 * variation);
                else if (material === cedarMat) tint.setRGB(0.95 + 0.14 * variation, 0.98 + 0.10 * variation, 0.96 - 0.08 * variation);
                else tint.setRGB(1 + .12 * variation, .98 + .10 * variation, 1 - .08 * variation);
                mesh.setColorAt(i, tint);
            }
            if (material === blossomMat || material === cedarMat) {
                mesh.onBeforeRender = () => {
                    windUniform.value = (typeof performance !== 'undefined' ? performance.now() : Date.now()) * 0.001;
                    this._syncGlobalSun();
                };
            }
            mesh.instanceMatrix.needsUpdate = true;
            mesh.computeBoundingSphere();
            this.scene.add(mesh);
        };

        for (const trees of cells.values()) {
            addInstances('TreeTrunks', trunkGeometry, trunkMat, trees);
            addInstances('SakuraCanopies', sakuraFoliageGeometry, blossomMat, trees.filter(tree => tree.mat === blossomMat));
            addInstances('CedarCanopies', cedarFoliageGeometry, cedarMat, trees.filter(tree => tree.mat === cedarMat));
        }
    }

    /**
     * Multi-layered alpha-tested Sakura blossom twig spray cloud crowning the trunk & 8 bough nodes.
     * Crossing arched blossom sprays look lush, feathery & 3D from eye-level, underneath & overhead!
     */
    buildSakuraCanopyGeometry(scale = 1) {
        const pos = [];
        const uv = [];
        const colors = [];
        const indices = [];
        const rand = randomStream(41893);
        const colBase = new THREE.Color();
        const colMid = new THREE.Color();
        const colTip = new THREE.Color();

        const pushBlossomSpray = (ox, oy, oz, dirX, dirY, dirZ, len, wing, roll, arch, sunBias) => {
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

            const shade = (0.88 + rand() * 0.22) * sunBias;
            colBase.setRGB(0.78 * shade, 0.64 * shade, 0.72 * shade);
            colMid.setRGB(0.98 * shade, 0.90 * shade, 0.94 * shade);
            colTip.setRGB(1.08 * shade, 1.02 * shade, 1.05 * shade);

            const baseV = pos.length / 3;
            const steps = [
                { t: 0.0,  w: 0.68, yArch: 0.0,          col: colBase },
                { t: 0.52, w: 1.05, yArch: arch,         col: colMid },
                { t: 1.0,  w: 0.88, yArch: -arch * 0.32, col: colTip }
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
                    const sTint = k > 0 ? 1.04 : 0.96;
                    colors.push(st.col.r * sTint, st.col.g * sTint, st.col.b * sTint);
                }
            }
            indices.push(
                baseV + 0, baseV + 1, baseV + 3,
                baseV + 0, baseV + 3, baseV + 2,
                baseV + 2, baseV + 3, baseV + 5,
                baseV + 2, baseV + 5, baseV + 4
            );
        };

        const addBlossomCluster = (cx, cy, cz, radius, cardCount, sunBias) => {
            for (let k = 0; k < cardCount; k++) {
                const ang = (k / cardCount) * Math.PI * 2 + rand() * 0.55;
                const c = Math.cos(ang);
                const s = Math.sin(ang);
                const len = radius * (0.95 + rand() * 0.35);
                const wing = len * (0.64 + rand() * 0.16);
                const roll = (k % 2 === 0 ? 1 : -1) * (0.20 + rand() * 0.42);
                const lift = -0.05 + (k % 3) * 0.14 + (rand() - 0.5) * 0.14;
                pushBlossomSpray(
                    (cx - c * radius * 0.25) * scale,
                    (cy + (rand() - 0.5) * radius * 0.32) * scale,
                    (cz - s * radius * 0.25) * scale,
                    c, lift, s,
                    len * scale, wing * scale, roll, radius * 0.26 * scale, sunBias
                );
            }
        };

        // Central sunlit crown blossom cloud
        addBlossomCluster(0.30, 6.42, 0.0, 2.05, 14, 1.08);

        // 8 spreading bough blossom clusters + soft outer trailing sprays
        for (let i = 0; i < 8; i++) {
            const a = i * 2.4;
            const cos = Math.cos(a);
            const sin = Math.sin(a);
            const reach = 1.94 + 0.44 * Math.cos(i * 1.72);
            const height = 4.92 + 0.29 * i + 0.14 * Math.sin(i * 4);
            addBlossomCluster(reach * cos, height, reach * sin, 1.65, 9, 0.96 + i * 0.018);

            for (let j = 0; j < 2; j++) {
                const theta = a + (j === 0 ? -0.32 : 0.32);
                const outer = reach + 1.08;
                addBlossomCluster(
                    outer * Math.cos(theta),
                    height - 0.26 + 0.22 * Math.sin(i + j * 2),
                    outer * Math.sin(theta),
                    1.02,
                    4,
                    1.02
                );
            }
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        return geo;
    }

    /**
     * Kumorin-grade alpha-tested Japanese Sugi/Hinoki mountain cedar crown (layered arching needle boughs).
     */
    buildCedarCanopyGeometry(scale = 1) {
        const pos = [];
        const uv = [];
        const colors = [];
        const indices = [];
        const rand = randomStream(61273);
        const colBase = new THREE.Color();
        const colMid = new THREE.Color();
        const colTip = new THREE.Color();

        const pushCedarSpray = (ox, oy, oz, dirX, dirY, dirZ, len, wing, roll, droop, heightRatio) => {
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

            const shade = 0.84 + rand() * 0.30;
            colBase.setHex(heightRatio < 0.4 ? 0x102921 : 0x16382b).multiplyScalar(shade);
            colMid.setHex(heightRatio < 0.5 ? 0x26583c : 0x326c47).multiplyScalar(shade);
            colTip.setHex(heightRatio > 0.55 ? 0x5d955f : 0x487f52).multiplyScalar(shade);

            const baseV = pos.length / 3;
            const steps = [
                { t: 0.0,  w: 0.72, yDrop: 0.0,                      col: colBase },
                { t: 0.52, w: 1.05, yDrop: len * (dirY * 0.52 + 0.07), col: colMid },
                { t: 1.0,  w: 0.86, yDrop: len * (dirY - droop),     col: colTip }
            ];
            for (const st of steps) {
                const dist = st.t * len;
                const cx = ox + fx * dist;
                const cy = oy + st.yDrop;
                const cz = oz + fz * dist;
                const hw = wing * st.w;
                for (const k of [-1, 1]) {
                    pos.push(cx + wx * k * hw, cy + wy * k * hw, cz + wz * k * hw);
                    uv.push(k < 0 ? 0 : 1, st.t);
                    const sTint = k > 0 ? 1.06 : 0.95;
                    colors.push(st.col.r * sTint, st.col.g * sTint, st.col.b * sTint);
                }
            }
            indices.push(
                baseV + 0, baseV + 1, baseV + 3,
                baseV + 0, baseV + 3, baseV + 2,
                baseV + 2, baseV + 3, baseV + 5,
                baseV + 2, baseV + 5, baseV + 4
            );
        };

        const tiers = [
            { y: 2.95, count: 12, reach: 3.15, lift: -0.02, droop: 0.30 },
            { y: 3.95, count: 12, reach: 2.95, lift:  0.04, droop: 0.27 },
            { y: 4.95, count: 12, reach: 2.65, lift:  0.10, droop: 0.24 },
            { y: 5.90, count: 10, reach: 2.25, lift:  0.16, droop: 0.20 },
            { y: 6.75, count: 9,  reach: 1.75, lift:  0.24, droop: 0.16 },
            { y: 7.45, count: 8,  reach: 1.25, lift:  0.38, droop: 0.10 }
        ];
        for (let ti = 0; ti < tiers.length; ti++) {
            const tier = tiers[ti];
            const hRatio = ti / (tiers.length - 1);
            for (let i = 0; i < tier.count; i++) {
                const ang = (i / tier.count) * Math.PI * 2 + ti * 0.67 + (rand() - 0.5) * 0.28;
                const c = Math.cos(ang);
                const s = Math.sin(ang);
                const len = tier.reach * (0.84 + rand() * 0.34);
                const wing = len * (0.58 + rand() * 0.14);
                const roll = (i % 2 === 0 ? 1 : -1) * (0.22 + rand() * 0.40);
                pushCedarSpray(
                    (0.18 + c * 0.24) * scale,
                    (tier.y + (rand() - 0.5) * 0.32) * scale,
                    (s * 0.24) * scale,
                    c, tier.lift + (rand() - 0.5) * 0.14, s,
                    len * scale, wing * scale, roll, tier.droop, hRatio
                );
            }
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
        geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        return geo;
    }

    buildOrganicTree(scale, baseRotation, trunkMat, blossomMat) {
        const group = new THREE.Group();
        group.rotation.y = baseRotation;

        // Slender, Graceful Tapered Trunk (Height 5.4m - 6.6m) with slight natural wabi-sabi lean
        const trunkH = 5.6 * scale;
        const trunk = new THREE.Mesh(
            new THREE.CylinderGeometry(0.18 * scale, 0.36 * scale, trunkH, 8),
            trunkMat
        );
        trunk.position.set(0.12 * scale, trunkH / 2, 0);
        trunk.rotation.z = -0.06;
        trunk.castShadow = true;
        group.add(trunk);

        // Flared Root Collar & Buttress Roots (Bám rễ sâu vào đất, không cụt lủn)
        const flareH = 0.7 * scale;
        const rootFlare = new THREE.Mesh(
            new THREE.CylinderGeometry(0.36 * scale, 0.62 * scale, flareH, 8),
            trunkMat
        );
        rootFlare.position.set(0.12 * scale, flareH / 2 - 0.04, 0);
        rootFlare.castShadow = true;
        group.add(rootFlare);

        // 3 Organic Surface Roots spreading into the turf
        for (let r = 0; r < 3; r++) {
            const rAng = (r * Math.PI * 2) / 3 + 0.35;
            const rMesh = new THREE.Mesh(
                new THREE.ConeGeometry(0.15 * scale, 0.72 * scale, 5),
                trunkMat
            );
            rMesh.rotation.x = Math.PI / 2;
            rMesh.rotation.z = rAng;
            rMesh.position.set(
                0.12 * scale + Math.cos(rAng) * 0.40 * scale,
                0.06 * scale,
                Math.sin(rAng) * 0.40 * scale
            );
            rMesh.castShadow = true;
            group.add(rMesh);
        }

        // Each branch grows out from the leaning trunk to support the alpha-tested blossom/needle crown.
        const up = new THREE.Vector3(0, 1, 0);
        function branch(a, b, base, end) {
            const axis = new THREE.Vector3().subVectors(b, a);
            const mesh = new THREE.Mesh(new THREE.CylinderGeometry(end, base, axis.length(), 6), trunkMat);
            mesh.quaternion.setFromUnitVectors(up, axis.normalize());
            mesh.position.lerpVectors(a, b, 0.5);
            group.add(mesh);
        }
        for (let i = 0; i < 8; i++) {
            const a = i * 2.4;
            const cos = Math.cos(a), sin = Math.sin(a);
            const reach = 1.94 + .44 * Math.cos(i * 1.72);
            const height = 4.92 + .29 * i + .14 * Math.sin(i * 4);
            const trunkPoint = new THREE.Vector3(.17, 2.67 + i*.31, 0).multiplyScalar(scale);
            const elbow = new THREE.Vector3(.18 + .56 * reach*cos, height - 1.14, .56*reach*sin).multiplyScalar(scale);
            const tip = new THREE.Vector3(reach*cos, height, reach*sin).multiplyScalar(scale);
            branch(trunkPoint, elbow, .16*scale, .11*scale);
            branch(elbow, tip, .12*scale, .044*scale);
        }

        return group;
    }
}
