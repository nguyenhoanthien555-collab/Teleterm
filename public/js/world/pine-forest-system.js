import * as THREE from 'three';
import { ancientMossyBark, graniteMoss } from './kumorin-craft.js';
import { forestResources, randomStream } from './kumorin-flora.js';

// Flank the cedar walk without planting across its northern sight line.
const cedarRows = [
    [-28.5,-48], [-21.4,-49], [-28.8,-52.2], [-21.7,-53.5],
    [-28.3,-56], [-20.7,-57.8], [-27.8,-60.6], [-20.4,-61.4]
];

/**
 * ALPINE PINE WOODS & MOUNTAIN TRAIL SYSTEM (RỪNG THÔNG TUYẾT CHÍNH BẮC)
 * Far North Biome: z in [-85, -45], x in [-45, 45]
 * Features:
 * - 70+ Instanced Conical Mountain Pines (Matsue & Alpine Firs)
 * - Scaling with elevation up the mountain slopes (6m to 12m height)
 * - Deep emerald needle foliage with subtle snow-kissed caps
 * - Craggy alpine boulders and mossy stones around tree root mounds
 */
export class PineForestSystem {
    constructor(scene, terrainSystem) {
        this.scene = scene;
        this.terrain = terrainSystem;
        this.trunkMesh = null;
        this.crownTier1Mesh = null;
        this.crownTier2Mesh = null;
        this.crownTier3Mesh = null;
        this.boulderMesh = null;
        this.count = 75 + cedarRows.length;
        this._sunDirUniform = { value: new THREE.Vector3(0.35, 0.78, 0.52).normalize() };
        this._sunColorUniform = { value: new THREE.Color(0xfff0d4) };
        this._explicitSunSynced = false;
    }

    /**
     * Update sun direction (and optional warm sunlight color) for backlit pine needle SSS.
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
        const pineGroup = new THREE.Group();
        pineGroup.name = 'PineForestSystem';

        // 1. PBR Mossy Bark, Granite Boulders & Alpha-Tested Kumorin Conifer Needle Materials
        const barkTex = ancientMossyBark();
        const barkPbr = barkTex.userData?.pbr;
        const barkMat = new THREE.MeshStandardMaterial({
            color: 0x8e7c6c,
            map: barkTex,
            normalMap: barkPbr?.normalMap || null,
            normalScale: new THREE.Vector2(barkPbr?.normalScale || 1.1, barkPbr?.normalScale || 1.1),
            roughnessMap: barkPbr?.roughnessMap || null,
            roughness: barkPbr?.roughnessMap ? 1.0 : 0.92,
            metalness: 0.0
        });

        const needleMap = forestResources()?.needles?.map || null;
        const pineWind = { value: 0 };
        const sunDirUniform = this._sunDirUniform;
        const sunColorUniform = this._sunColorUniform;
        const createPineNeedleMat = (tintHex, sssTintHex, cacheKey) => {
            const mat = new THREE.MeshStandardMaterial({
                color: tintHex,
                map: needleMap,
                alphaTest: 0.30,
                side: THREE.DoubleSide,
                vertexColors: true,
                roughness: 0.84,
                metalness: 0.01
            });
            mat.customProgramCacheKey = () => cacheKey;
            mat.onBeforeCompile = (shader) => {
                shader.uniforms.uPineWind = pineWind;
                shader.uniforms.uSunDir = sunDirUniform;
                shader.uniforms.uSunColor = sunColorUniform;
                shader.uniforms.uSssTint = { value: new THREE.Color(sssTintHex) };
                shader.uniforms.uSssStrength = { value: 0.72 };

                // Spherical canopy normal bending + mountain wind sway
                shader.vertexShader = 'uniform float uPineWind;\nvarying vec3 vFoliageWorldPos;\nvarying float vFoliageTip;\n'
                    + shader.vertexShader
                        .replace(
                            '#include <beginnormal_vertex>',
                            `#include <beginnormal_vertex>
                            vec3 pRadial = position - vec3(0.0, 0.95, 0.0) + vec3(0.0, 0.42, 0.0);
                            vec3 pSphereNorm = pRadial / max(length(pRadial), 1e-4);
                            objectNormal = normalize(mix(objectNormal, pSphereNorm, 0.74));`
                        )
                        .replace(
                            '#include <begin_vertex>',
                            `#include <begin_vertex>
                            float pPhase = dot(instanceMatrix[3].xz, vec2(0.11, 0.17)) + position.y * 0.25;
                            float pSway = sin(pPhase + uPineWind * 1.05) + 0.36 * sin(pPhase * 1.25 - uPineWind * 2.10);
                            transformed.x += uv.y * pSway * 0.09;
                            transformed.z += uv.y * cos(pPhase * 0.85 + uPineWind * 0.92) * 0.065;
                            #ifdef USE_INSTANCING
                                vec4 pWorld = modelMatrix * instanceMatrix * vec4(transformed, 1.0);
                            #else
                                vec4 pWorld = modelMatrix * vec4(transformed, 1.0);
                            #endif
                            vFoliageWorldPos = pWorld.xyz;
                            vFoliageTip = uv.y;`
                        );

                // Backlit conifer needle SSS glow + subtle animated dappled forest sun
                shader.fragmentShader = 'uniform float uPineWind;\nuniform vec3 uSunDir;\nuniform vec3 uSunColor;\nuniform vec3 uSssTint;\nuniform float uSssStrength;\nvarying vec3 vFoliageWorldPos;\nvarying float vFoliageTip;\n'
                    + shader.fragmentShader.replace(
                        '#include <opaque_fragment>',
                        `vec3 fSunDir = normalize(uSunDir);
                        float fSunElev = smoothstep(-0.05, 0.24, fSunDir.y);
                        vec3 fViewDir = normalize(cameraPosition - vFoliageWorldPos);
                        float fBackWrap = pow(clamp(dot(fViewDir, -fSunDir) * 0.55 + 0.45, 0.0, 1.0), 3.0);
                        float fDirectBack = pow(clamp(dot(fViewDir, -fSunDir), 0.0, 1.0), 5.2);
                        float fTipMask = mix(0.40, 1.0, clamp(vFoliageTip, 0.0, 1.0));
                        float fDappleWave = sin(vFoliageWorldPos.x * 1.28 + vFoliageWorldPos.z * 1.08 + uPineWind * 1.15)
                            * cos(vFoliageWorldPos.y * 1.48 - vFoliageWorldPos.x * 0.78 + uPineWind * 0.84);
                        float fDapple = 0.89 + 0.11 * fDappleWave;
                        vec3 fSssGlow = diffuseColor.rgb * uSssTint * uSunColor
                            * (fBackWrap * 0.34 + fDirectBack * 0.58) * fTipMask * uSssStrength * fSunElev * fDapple;
                        outgoingLight = outgoingLight * mix(1.0, fDapple, 0.18 * fSunElev) + fSssGlow;
                        #include <opaque_fragment>`
                    );
            };
            return mat;
        };

        const needleLowerMat = createPineNeedleMat(0xdbe8dc, 0x92d668, 'pine-lower-sss-v1');
        const needleMidMat = createPineNeedleMat(0xe2eee2, 0xa8e076, 'pine-mid-sss-v1');
        const needleCapMat = createPineNeedleMat(0xeaf4ec, 0xc2ec96, 'pine-cap-sss-v1');

        const stoneTex = graniteMoss();
        const stonePbr = stoneTex.userData?.pbr;
        const stoneMat = new THREE.MeshStandardMaterial({
            color: 0x858d82,
            map: stoneTex,
            normalMap: stonePbr?.normalMap || null,
            normalScale: new THREE.Vector2(stonePbr?.normalScale || 0.8, stonePbr?.normalScale || 0.8),
            roughnessMap: stonePbr?.roughnessMap || null,
            roughness: stonePbr?.roughnessMap ? 1.0 : 0.94
        });

        // 2. Geometries: Fluted Tapered Pine Trunk + Layered Alpha-Tested Conifer Needle Bough Tiers
        const trunkGeo = new THREE.CylinderGeometry(0.10, 0.34, 6.2, 10, 4);
        const tPos = trunkGeo.attributes.position;
        for (let i = 0; i < tPos.count; i++) {
            const vx = tPos.getX(i);
            const vy = tPos.getY(i);
            const vz = tPos.getZ(i);
            const ang = Math.atan2(vz, vx);
            const baseFlare = vy < -2.2 ? (1.0 + ((-2.2 - vy) / 0.9) * 0.34 * (1 + 0.22 * Math.cos(ang * 5))) : 1.0;
            const flute = 1.0 + 0.06 * Math.sin(ang * 4 + vy * 1.2);
            tPos.setX(i, vx * flute * baseFlare);
            tPos.setZ(i, vz * flute * baseFlare);
        }
        trunkGeo.computeVertexNormals();
        trunkGeo.translate(0, 3.1, 0);

        // Helper: Layered Alpha-Tested Kumorin Conifer Needle Bough Tier (replaces faceted ConeGeometry!)
        const createPineSprayTierGeo = (radius, height, subLayers, spraysPerLayer, baseHex, midHex, tipHex, seed, isApex = false) => {
            const pos = [];
            const uv = [];
            const colors = [];
            const indices = [];
            const rand = randomStream(seed);
            const colBase = new THREE.Color();
            const colMid = new THREE.Color();
            const colTip = new THREE.Color();

            const pushPineSpray = (ox, oy, oz, dirX, dirY, dirZ, len, wing, roll, droop, bright) => {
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

                const shade = (0.82 + rand() * 0.32) * bright;
                colBase.setHex(baseHex).multiplyScalar(shade);
                colMid.setHex(midHex).multiplyScalar(shade);
                colTip.setHex(tipHex).multiplyScalar(shade);

                const baseV = pos.length / 3;
                const steps = [
                    { t: 0.0,  w: 0.72, yDrop: 0.0,                        col: colBase },
                    { t: 0.52, w: 1.05, yDrop: len * (dirY * 0.52 + 0.06), col: colMid },
                    { t: 1.0,  w: 0.86, yDrop: len * (dirY - droop),       col: colTip }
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

            for (let li = 0; li < subLayers; li++) {
                const lf = subLayers > 1 ? li / (subLayers - 1) : 0.5;
                const layerY = height * (0.06 + lf * 0.80);
                const layerReach = radius * (isApex ? (1.0 - lf * 0.74) : (1.0 - lf * 0.28));
                const count = Math.max(5, Math.round(spraysPerLayer * (1.0 - lf * (isApex ? 0.35 : 0.14))));
                for (let i = 0; i < count; i++) {
                    const ang = (i / count) * Math.PI * 2 + li * 0.78 + (rand() - 0.5) * 0.28;
                    const c = Math.cos(ang);
                    const s = Math.sin(ang);
                    const len = layerReach * (0.86 + rand() * 0.30);
                    const wing = len * (0.58 + rand() * 0.14);
                    const roll = (i % 2 === 0 ? 1 : -1) * (0.22 + rand() * 0.38);
                    const lift = isApex ? (0.16 + lf * 0.44) : (-0.04 + lf * 0.18);
                    const droop = isApex ? (0.16 * (1 - lf * 0.65)) : (0.28 - lf * 0.08);
                    pushPineSpray(
                        c * 0.14, layerY + (rand() - 0.5) * 0.18, s * 0.14,
                        c, lift + (rand() - 0.5) * 0.10, s,
                        len, wing, roll, droop, 0.94 + lf * 0.14
                    );
                }
            }
            if (isApex) {
                // Soft natural ascending leader tuft crowning the alpine pine peak
                for (let k = 0; k < 4; k++) {
                    const ang = (k / 4) * Math.PI * 2 + 0.35;
                    pushPineSpray(0, height * 0.78, 0, Math.cos(ang), 0.78, Math.sin(ang), 0.82, 0.44, k % 2 ? 0.32 : -0.32, 0.05, 1.12);
                }
            }

            const geo = new THREE.BufferGeometry();
            geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
            geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
            geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
            geo.setIndex(indices);
            geo.computeVertexNormals();
            return geo;
        };

        const tier1Geo = createPineSprayTierGeo(2.35, 2.25, 3, 7, 0x0e2b20, 0x22553a, 0x417751, 3101, false);
        const tier2Geo = createPineSprayTierGeo(1.92, 2.15, 3, 6, 0x133326, 0x2c6343, 0x4f875c, 4207, false);
        const tier3Geo = createPineSprayTierGeo(1.42, 2.25, 3, 6, 0x1a3e2e, 0x3b7451, 0x6c9c7d, 5309, true);

        const boulderGeo = new THREE.DodecahedronGeometry(0.85, 1);

        // 3. Instanced Meshes
        this.trunkMesh = new THREE.InstancedMesh(trunkGeo, barkMat, this.count);
        this.trunkMesh.castShadow = true;
        this.trunkMesh.receiveShadow = true;

        const updatePineWind = () => {
            pineWind.value = (typeof performance !== 'undefined' ? performance.now() : Date.now()) * 0.001;
            this._syncGlobalSun();
        };

        this.crownTier1Mesh = new THREE.InstancedMesh(tier1Geo, needleLowerMat, this.count);
        this.crownTier1Mesh.castShadow = true;
        this.crownTier1Mesh.receiveShadow = true;
        this.crownTier1Mesh.onBeforeRender = updatePineWind;

        this.crownTier2Mesh = new THREE.InstancedMesh(tier2Geo, needleMidMat, this.count);
        this.crownTier2Mesh.castShadow = true;
        this.crownTier2Mesh.receiveShadow = true;
        this.crownTier2Mesh.onBeforeRender = updatePineWind;

        this.crownTier3Mesh = new THREE.InstancedMesh(tier3Geo, needleCapMat, this.count);
        this.crownTier3Mesh.castShadow = true;
        this.crownTier3Mesh.receiveShadow = true;
        this.crownTier3Mesh.onBeforeRender = updatePineWind;

        const boulderCount = 30;
        this.boulderMesh = new THREE.InstancedMesh(boulderGeo, stoneMat, boulderCount);
        this.boulderMesh.castShadow = true;
        this.boulderMesh.receiveShadow = true;

        const dummy = new THREE.Object3D();

        // 4. Distribution across Alpine Foothills (z < -45, x in [-45, 45])
        let seed = 9991;
        const rnd = () => {
            seed = (seed * 9301 + 49297) % 233280;
            return seed / 233280;
        };

        let placed = 0;
        let bPlaced = 0;

        for (let i = 0; i < this.count; i++) {
            const row = cedarRows[i - (this.count - cedarRows.length)];
            const px = row ? row[0] : -42 + rnd() * 84;
            const pz = row ? row[1] : -46 - rnd() * 34;
            if (!row && cedarRows.some(([x,z]) => Math.hypot(px-x,pz-z) < 2.4)) continue;

            // Exclude Aburaya East Promenade & bridgehead corridor
            if (px < -35.0 && pz > -54.0) {
                continue;
            }

            // Exclude Alpine Overlook observation deck at (34.0, -48.0)
            const distToOverlook = Math.hypot(px - 34.0, pz - -48.0);
            if (distToOverlook < 4.5) {
                continue;
            }

            // Exclude Alpine Ascent trail corridor (2.5m buffer)
            if (path?.distanceToEdge(px, pz) < 1.7) {
                continue;
            }

            // Exclude central trail corridor around (0, pz) if near village approach
            if (Math.abs(px) < 3.0 && pz > -55.0) {
                continue;
            }

            const py = this.terrain.getTerrainHeight(px, pz);
            // Elevation scaling: trees grow larger and denser on high mountain terrain
            const elevBonus = Math.min(.31, Math.max(0, py * 0.048));
            const scale = 0.90 + rnd() * 0.45 + elevBonus;
            const rotY = rnd() * Math.PI * 2;
            const tilt = (rnd() - 0.5) * 0.08;

            // Trunk
            dummy.position.set(px, py, pz);
            dummy.scale.set(scale, scale * 1.15, scale);
            dummy.rotation.set(tilt, rotY, tilt);
            dummy.updateMatrix();
            this.trunkMesh.setMatrixAt(placed, dummy.matrix);

            // Tier 1 Crown (Base skirt)
            dummy.position.set(px, py + 3.22 * scale, pz);
            dummy.scale.set(scale, scale, scale);
            dummy.rotation.set(0, rotY, 0);
            dummy.updateMatrix();
            this.crownTier1Mesh.setMatrixAt(placed, dummy.matrix);

            // Tier 2 Crown (Mid cone)
            dummy.position.set(px, py + 4.2 * scale, pz);
            dummy.scale.set(scale * 0.92, scale * 0.95, scale * 0.92);
            dummy.rotation.set(0, rotY + 0.5, 0);
            dummy.updateMatrix();
            this.crownTier2Mesh.setMatrixAt(placed, dummy.matrix);

            // Tier 3 Crown (Snow-dusted apex)
            dummy.position.set(px, py + 5.8 * scale, pz);
            dummy.scale.set(scale * 0.85, scale * 0.9, scale * 0.85);
            dummy.rotation.set(0, rotY + 1.0, 0);
            dummy.updateMatrix();
            this.crownTier3Mesh.setMatrixAt(placed, dummy.matrix);

            // Occasional boulder beside tree root
            if (!row && bPlaced < boulderCount && rnd() < 0.42 && path?.distanceToEdge(px, pz) > 2.1) {
                const bx = px + (rnd() - 0.5) * 2.2;
                const bz = pz + (rnd() - 0.5) * 2.2;
                const by = this.terrain.getTerrainHeight(bx, bz) + 0.2;
                dummy.position.set(bx, by, bz);
                dummy.scale.set(0.6 + rnd() * 0.6, 0.4 + rnd() * 0.4, 0.6 + rnd() * 0.6);
                dummy.rotation.set(rnd() * Math.PI, rnd() * Math.PI, rnd() * Math.PI);
                dummy.updateMatrix();
                this.boulderMesh.setMatrixAt(bPlaced++, dummy.matrix);
            }

            placed++;
        }

        this.trunkMesh.count = placed;
        this.crownTier1Mesh.count = placed;
        this.crownTier2Mesh.count = placed;
        this.crownTier3Mesh.count = placed;
        this.boulderMesh.count = bPlaced;

        this.trunkMesh.instanceMatrix.needsUpdate = true;
        this.crownTier1Mesh.instanceMatrix.needsUpdate = true;
        this.crownTier2Mesh.instanceMatrix.needsUpdate = true;
        this.crownTier3Mesh.instanceMatrix.needsUpdate = true;
        this.boulderMesh.instanceMatrix.needsUpdate = true;

        pineGroup.add(this.trunkMesh);
        pineGroup.add(this.crownTier1Mesh);
        pineGroup.add(this.crownTier2Mesh);
        pineGroup.add(this.crownTier3Mesh);
        pineGroup.add(this.boulderMesh);

        this.scene.add(pineGroup);
    }
}
