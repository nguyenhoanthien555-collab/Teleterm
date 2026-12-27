import * as THREE from 'three';
import { COTTAGES, ONSEN_POOL, RICE_CANAL, RICE_PADDIES, RIVER_HALF_WIDTH, TEA_PAVILION, ZEN_POND, isInVillageCourt, isOnMapleBridge, isOnRiverBridge, mapleStreamX, riverCenterZ } from './landmark-layout.js';
import { isOnHubDeck, isOnHubStairs } from './hub-layout.js';
import { aburayaSurfaceAt } from './aburaya-layout.js';
import { itomoriSurfaceAt } from './itomori-layout.js';
import { umiharaSurfaceAt } from './umihara-layout.js';

export const DEFAULT_GRASS_RADIUS = 32;
export const DEFAULT_GRASS_GRID = 128; // 128 x 128 = 16,384 slots (~12,868 active inside 32m ring)

function hash2D(ix, iz, salt = 0) {
    let h = Math.imul(ix, 374761393) ^ Math.imul(iz, 668265263) ^ Math.imul(salt, 1442695041);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function createCurvedBladeGeometry() {
    // 3-blade fanned organic meadow tuft (18 vertices, 9 triangles) — zero draw calls added!
    const pos = [];
    const nor = [];
    const tip = [];
    const idx = [];
    const blades = [
        { ox:  0.000, oz:  0.000, yaw:  0.00, h: 0.195, w: 0.022, bend: 0.055 },
        { ox: -0.055, oz:  0.035, yaw:  2.10, h: 0.155, w: 0.019, bend: 0.068 },
        { ox:  0.052, oz: -0.028, yaw: -2.05, h: 0.168, w: 0.020, bend: 0.062 }
    ];
    for (let b = 0; b < blades.length; b++) {
        const { ox, oz, yaw, h, w, bend } = blades[b];
        const c = Math.cos(yaw);
        const s = Math.sin(yaw);
        const base = pos.length / 3;
        const rows = [
            [-w,        0.00,        0.004,       0.00],
            [ w,        0.00,        0.004,       0.00],
            [-w * 0.78, h * 0.48,    bend * 0.25, 0.48],
            [ w * 0.78, h * 0.48,    bend * 0.25, 0.48],
            [ 0.0,      h,           bend,        1.00]
        ];
        for (const [lx, ly, lz, t] of rows) {
            pos.push(ox + lx * c + lz * s, ly, oz - lx * s + lz * c);
            // Soft upward-biased normals for lush velvety meadow shading
            nor.push(0.18 * s, 0.94, 0.18 * c);
            tip.push(t);
        }
        idx.push(
            base + 0, base + 1, base + 2,
            base + 1, base + 3, base + 2,
            base + 2, base + 3, base + 4
        );
    }
    const geo = new THREE.BufferGeometry();
    geo.setIndex(idx);
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute('aTip', new THREE.Float32BufferAttribute(tip, 1));
    geo.computeBoundingSphere();
    return geo;
}

/**
 * STREAMING GRASS SYSTEM — 12,000+ Curved 3D Grass Blades & Wildflowers in 1 Draw Call.
 * Streams smoothly in a 32m toroidal ring around the player, sampling terrain height,
 * skipping water/paths/buildings cleanly, matching underlying ground biome color at the root,
 * swaying with GPU wind gusts, and bending/parting radially away from uPlayerPos.
 */
export class StreamingGrassSystem {
    constructor(scene, terrainSystem, options = {}) {
        this.scene = scene;
        this.terrainSystem = terrainSystem;
        this.pathSystem = options.pathSystem || null;
        this.radius = options.radius || DEFAULT_GRASS_RADIUS;
        this.gridSize = Math.max(110, Math.floor(options.gridSize || DEFAULT_GRASS_GRID));
        this.instanceCount = this.gridSize * this.gridSize;
        this.cellStep = (this.radius * 2) / this.gridSize;
        this.enabled = options.enabled !== false;

        this.mesh = null;
        this.material = null;
        this.geometry = null;
        this.metaAttr = null;
        this.shaderUniforms = null;

        this._cellKeysX = new Int32Array(this.instanceCount);
        this._cellKeysZ = new Int32Array(this.instanceCount);
        this._cellKeysX.fill(0x7fffffff);
        this._cellKeysZ.fill(0x7fffffff);

        this._lastCenterGX = 0x7fffffff;
        this._lastCenterGZ = 0x7fffffff;
        this._lastPlayerPos = new THREE.Vector3(0, 0, 0);
        this._time = 0;
        this._dummy = new THREE.Object3D();
        this._zeroMatrix = new THREE.Matrix4().makeScale(0, 0, 0);
        this._tmpColor = new THREE.Color();
        this._activeCount = 0;
    }

    isGrassAllowed(x, z) {
        if (!Number.isFinite(x) || !Number.isFinite(z)) return false;
        if (Math.abs(x) > 224 || Math.abs(z) > 224) return false;

        // Coastal beach dunes & ocean
        if (z > 46.8 && Math.abs(x - 10.0) < 110.0) return false;
        if (z > 82.0) return false;

        // River valley channel & banks
        if (Math.abs(z - riverCenterZ(x)) < RIVER_HALF_WIDTH + 0.65) return false;

        // Maple valley stony stream
        if (z < -13.5 && z > -50.5 && Math.abs(x - mapleStreamX(z)) < 1.65) return false;

        // Terraced rice paddies & irrigation canal
        if (z > -8.5 && z < 18.5 && x < -10.8 && x > -38.0) return false;
        if (Math.abs(z - RICE_CANAL.z) <= RICE_CANAL.length / 2 + 0.6 && Math.abs(x - RICE_CANAL.x) < 1.2) return false;
        for (const field of RICE_PADDIES) {
            if (Math.abs(x - field.x) <= field.w / 2 + 0.35 && Math.abs(z - field.z) <= field.d / 2 + 0.35) return false;
        }

        // Hub deck, stairs, village court, tea pavilion, bridges & cottages
        if (isOnHubDeck(x, z, 0.45) || isOnHubStairs(x, z)) return false;
        if (isInVillageCourt(x, z) || isOnRiverBridge(x, z) || isOnMapleBridge(x, z)) return false;
        if (Math.abs(x - TEA_PAVILION.x) < 3.4 && Math.abs(z - TEA_PAVILION.z) < 3.4) return false;
        for (const c of COTTAGES) {
            if (x > c.minX - 0.35 && x < c.maxX + 0.35 && z > c.minZ - 0.35 && z < c.maxZ + 0.35) return false;
        }

        // Ponds & hot spring pools
        for (const pool of [ZEN_POND, ONSEN_POOL]) {
            const rx = (x - pool.x) / (pool.radiusX + 0.9);
            const rz = (z - pool.z) / (pool.radiusZ + 0.9);
            if (rx * rx + rz * rz <= 1.0) return false;
        }

        // Suzume flooded mirror basin (84.0, -76.0)
        const dxSuz = x - 84.0;
        const dzSuz = z + 76.0;
        if (dxSuz * dxSuz + dzSuz * dzSuz < 7.6 * 7.6) return false;

        // Expansion engineered stone/wood/water zones
        const expSurf = aburayaSurfaceAt(x, z) || itomoriSurfaceAt(x, z) || umiharaSurfaceAt(x, z);
        if (expSurf) return false;

        // Paths & roads
        if (this.pathSystem && typeof this.pathSystem.distanceToEdge === 'function') {
            if (this.pathSystem.distanceToEdge(x, z) < 0.22) return false;
        }

        // Skip steep cliffs & submerged seabed
        if (this.terrainSystem) {
            const h = this.terrainSystem.getTerrainHeight(x, z);
            if (h < -0.32) return false;
            if (typeof this.terrainSystem.getTerrainNormal === 'function') {
                const n = this.terrainSystem.getTerrainNormal(x, z, 0.6);
                if (n && n.y < 0.78) return false;
            }
        }

        return true;
    }

    _sampleGroundColor(x, z, outColor) {
        // Matches TerrainSystem's organic meadow macro tinting + regional biome palettes at blade root
        const meadowMacro = 0.5
            + 0.28 * Math.sin(x * 0.043 + Math.sin(z * 0.037) * 1.4)
            + 0.22 * Math.cos(z * 0.051 - Math.cos(x * 0.031) * 1.2);
        const sunPatch = THREE.MathUtils.smoothstep(meadowMacro, 0.26, 0.76);

        // Base vibrant Japanese spring meadow
        let r = THREE.MathUtils.lerp(0.15, 0.33, sunPatch);
        let g = THREE.MathUtils.lerp(0.45, 0.66, sunPatch);
        let b = THREE.MathUtils.lerp(0.10, 0.16, sunPatch);

        // Northwest Bamboo Forest cool mossy loam
        if (x < -12 && z < -12 && z > -55) {
            const bw = THREE.MathUtils.smoothstep(-x, 12, 22) * THREE.MathUtils.smoothstep(-z, 12, 20);
            r = THREE.MathUtils.lerp(r, 0.11, bw * 0.55);
            g = THREE.MathUtils.lerp(g, 0.40, bw * 0.55);
            b = THREE.MathUtils.lerp(b, 0.16, bw * 0.55);
        }

        // Northeast Autumn Maple warm golden-olive understory
        if (x > 16 && z < -12 && z > -54) {
            const mw = THREE.MathUtils.smoothstep(x, 16, 28) * THREE.MathUtils.smoothstep(-z, 12, 22);
            r = THREE.MathUtils.lerp(r, 0.44, mw * 0.50);
            g = THREE.MathUtils.lerp(g, 0.48, mw * 0.50);
            b = THREE.MathUtils.lerp(b, 0.12, mw * 0.50);
        }

        // Far North Alpine cool highland sedge
        if (z < -42) {
            const aw = THREE.MathUtils.smoothstep(-z, 42, 65);
            r = THREE.MathUtils.lerp(r, 0.16, aw * 0.45);
            g = THREE.MathUtils.lerp(g, 0.42, aw * 0.45);
            b = THREE.MathUtils.lerp(b, 0.19, aw * 0.45);
        }

        outColor.setRGB(r, g, b);
        return outColor;
    }

    build() {
        if (this.mesh) return this.mesh;

        this.geometry = createCurvedBladeGeometry();

        const metaArray = new Float32Array(this.instanceCount * 4);
        this.metaAttr = new THREE.InstancedBufferAttribute(metaArray, 4);
        this.metaAttr.setUsage(THREE.DynamicDrawUsage);
        this.geometry.setAttribute('aGrassMeta', this.metaAttr);

        const uniforms = {
            uTime: { value: 0.0 },
            uWindIntensity: { value: 1.0 },
            uWindDir: { value: new THREE.Vector2(0.84, 0.54) },
            uPlayerPos: { value: new THREE.Vector3(0, 0, 0) },
            uPlayerRadius: { value: 1.45 },
            uPlayerBendStrength: { value: 0.92 },
            uRingRadius: { value: this.radius },
            uDaylight: { value: 1.0 }
        };
        this.shaderUniforms = uniforms;

        this.material = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            roughness: 0.78,
            metalness: 0.0,
            side: THREE.DoubleSide
        });
        this.material.name = 'StreamingGrassMaterial';
        this.material.customProgramCacheKey = () => 'teleterm-streaming-grass-v1';
        this.material.onBeforeCompile = (shader) => {
            Object.assign(shader.uniforms, uniforms);

            shader.vertexShader = shader.vertexShader.replace(
                '#include <common>',
                `#include <common>
                 attribute float aTip;
                 attribute vec4 aGrassMeta;
                 uniform float uTime;
                 uniform float uWindIntensity;
                 uniform vec2 uWindDir;
                 uniform vec3 uPlayerPos;
                 uniform float uPlayerRadius;
                 uniform float uPlayerBendStrength;
                 uniform float uRingRadius;
                 varying float vBladeTip;
                 varying float vFlowerType;`
            );

            shader.vertexShader = shader.vertexShader.replace(
                '#include <begin_vertex>',
                `#include <begin_vertex>
                 vBladeTip = aTip;
                 vFlowerType = aGrassMeta.z;

                 float phase = aGrassMeta.x;
                 float curveAmt = aGrassMeta.y;
                 float flowerType = aGrassMeta.z;

                 // Instance world anchor (from instanceMatrix translation column)
                 vec3 instOrigin = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
                 float distToPlayer = length(instOrigin.xz - uPlayerPos.xz);

                 // Early-out inactive slots & thin outer-ring tufts beyond 19.5m before wind/parting math
                 if (aGrassMeta.w <= 0.001 || (distToPlayer > 19.5 && fract(aGrassMeta.x * 13.73) > 0.52)) {
                     transformed = vec3(0.0);
                 } else {
                 // Smooth distance fade at outer edge of 32m ring (zero popping!)
                 float edgeFade = 1.0 - smoothstep(uRingRadius - 4.5, uRingRadius, distToPlayer);
                 transformed *= edgeFade;

                 // Natural 3D arch curve & delicate wildflower head flare on occasional blades
                 float bendW = aTip * aTip;
                 transformed.z += bendW * curveAmt;
                 if (flowerType > 0.5 && aTip > 0.62) {
                     float blossom = smoothstep(0.62, 1.0, aTip);
                     transformed.x *= 1.0 + blossom * 1.85;
                     transformed.y *= 1.0 + blossom * 0.14;
                 }

                 // Rolling GPU wind gust wave + fine blade-tip flutter
                 float gustField = sin(instOrigin.x * 0.15 + instOrigin.z * 0.11 - uTime * 2.15 + phase)
                                 + 0.45 * sin(instOrigin.x * 0.37 - instOrigin.z * 0.29 - uTime * 3.4 + phase * 1.7);
                 float windSway = (0.045 + 0.085 * uWindIntensity) * gustField * bendW * edgeFade;
                 float flutter = 0.015 * uWindIntensity * sin(uTime * 5.8 + phase * 3.1) * bendW * edgeFade;

                 // Radial player/bicycle parting away from uPlayerPos
                 vec2 awayVec = instOrigin.xz - uPlayerPos.xz;
                 float awayDist = length(awayVec);
                 float heightGate = 1.0 - smoothstep(1.2, 2.8, abs(instOrigin.y - uPlayerPos.y));
                 float pushFactor = (1.0 - smoothstep(0.12, uPlayerRadius, awayDist)) * heightGate * edgeFade;
                 vec2 pushDir = awayDist > 0.001 ? (awayVec / awayDist) : vec2(1.0, 0.0);

                 vec3 worldDisp = vec3(
                     uWindDir.x * windSway + uWindDir.y * flutter + pushDir.x * pushFactor * uPlayerBendStrength * 0.34 * bendW,
                     -pushFactor * 0.17 * bendW - abs(windSway) * 0.16,
                     uWindDir.y * windSway - uWindDir.x * flutter + pushDir.y * pushFactor * uPlayerBendStrength * 0.34 * bendW
                 );

                 // Convert world displacement into instance local space via inverse upper-left 3x3
                 mat3 instRotScale = mat3(instanceMatrix);
                 float lenX = max(0.0001, length(instRotScale[0]));
                 float lenY = max(0.0001, length(instRotScale[1]));
                 float lenZ = max(0.0001, length(instRotScale[2]));
                 vec3 axX = instRotScale[0] / lenX;
                 vec3 axY = instRotScale[1] / lenY;
                 vec3 axZ = instRotScale[2] / lenZ;
                 transformed += vec3(
                     dot(worldDisp, axX) / lenX,
                     dot(worldDisp, axY) / lenY,
                     dot(worldDisp, axZ) / lenZ
                 );
                 }`
            );

            shader.fragmentShader = shader.fragmentShader.replace(
                '#include <common>',
                `#include <common>
                 uniform float uDaylight;
                 varying float vBladeTip;
                 varying float vFlowerType;`
            );

            shader.fragmentShader = shader.fragmentShader.replace(
                '#include <color_fragment>',
                `#include <color_fragment>
                 // Root matches underlying ground color with subtle grounded AO; tip lifts to vibrant sunlit meadow green
                 vec3 rootCol = diffuseColor.rgb * 0.62;
                 vec3 tipCol = diffuseColor.rgb * vec3(1.12, 1.30, 0.78) + vec3(0.025, 0.065, 0.0) * uDaylight;
                 vec3 bladeCol = mix(rootCol, tipCol, smoothstep(0.05, 0.92, vBladeTip));

                 // Occasional wildflower blossoms right in the same 1 InstancedMesh draw call
                 if (vFlowerType > 0.5 && vBladeTip > 0.66) {
                     float petalMask = smoothstep(0.66, 0.88, vBladeTip);
                     vec3 petalCol = vFlowerType < 1.5
                         ? vec3(0.92, 0.72, 0.10)  // Golden Nanohana
                         : (vFlowerType < 2.5
                             ? vec3(0.92, 0.93, 0.90)  // Crisp White Daisy
                             : vec3(0.92, 0.50, 0.64)); // Vivid Clover/Sakura Pink
                     bladeCol = mix(bladeCol, petalCol, petalMask);
                 }
                 // Blend smoothly into cool moonlight at night so grass never glows bright daytime green
                 vec3 nightTint = bladeCol * vec3(0.24, 0.30, 0.42);
                 diffuseColor.rgb = mix(nightTint, bladeCol, clamp(uDaylight, 0.0, 1.0));`
            );
        };

        this.mesh = new THREE.InstancedMesh(this.geometry, this.material, this.instanceCount);
        this.mesh.name = 'StreamingGrassField';
        this.mesh.userData.skipGTAO = true;
        this.mesh.frustumCulled = false;
        this.mesh.receiveShadow = true;
        this.mesh.castShadow = false;
        this.mesh.visible = this.enabled;
        this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

        // Initialize instance colors buffer so Three.js binds USE_INSTANCING_COLOR
        const initColor = new THREE.Color(0x5d8242);
        for (let i = 0; i < this.instanceCount; i++) {
            this.mesh.setMatrixAt(i, this._zeroMatrix);
            this.mesh.setColorAt(i, initColor);
        }
        this.mesh.instanceMatrix.needsUpdate = true;
        if (this.mesh.instanceColor) {
            this.mesh.instanceColor.setUsage(THREE.DynamicDrawUsage);
            this.mesh.instanceColor.needsUpdate = true;
        }

        if (this.scene) {
            this.scene.add(this.mesh);
        }

        this._streamAround(0, 0, true);
        return this.mesh;
    }

    _updateCell(slotIdx, gx, gz) {
        const jx = (hash2D(gx, gz, 11) - 0.5) * this.cellStep * 0.92;
        const jz = (hash2D(gx, gz, 23) - 0.5) * this.cellStep * 0.92;
        const wx = gx * this.cellStep + jx;
        const wz = gz * this.cellStep + jz;

        const m4 = slotIdx * 4;
        if (!this.isGrassAllowed(wx, wz)) {
            this.mesh.setMatrixAt(slotIdx, this._zeroMatrix);
            this.metaAttr.array[m4] = 0;
            this.metaAttr.array[m4 + 1] = 0;
            this.metaAttr.array[m4 + 2] = 0;
            this.metaAttr.array[m4 + 3] = 0;
            return false;
        }

        const wy = this.terrainSystem ? this.terrainSystem.getTerrainHeight(wx, wz) : 0;
        const rScale = hash2D(gx, gz, 37);
        const rYaw = hash2D(gx, gz, 53);
        const rTilt = hash2D(gx, gz, 71);
        const rFlower = hash2D(gx, gz, 97);
        const rPhase = hash2D(gx, gz, 131);

        const heightScale = 0.68 + rScale * 0.95;
        const widthScale = 0.85 + rTilt * 0.55;
        const dummy = this._dummy;
        dummy.position.set(wx, wy - 0.012, wz);
        dummy.rotation.set((rTilt - 0.5) * 0.24, rYaw * Math.PI * 2, (rScale - 0.5) * 0.18);
        dummy.scale.set(widthScale, heightScale, widthScale);
        dummy.updateMatrix();
        this.mesh.setMatrixAt(slotIdx, dummy.matrix);

        this._sampleGroundColor(wx, wz, this._tmpColor);
        const shade = 0.90 + rScale * 0.20;
        this._tmpColor.multiplyScalar(shade);
        this.mesh.setColorAt(slotIdx, this._tmpColor);

        // ~4.5% wildflowers mixed organically into the meadow grass
        let flowerType = 0.0;
        if (rFlower > 0.955) {
            flowerType = rFlower > 0.985 ? 3.0 : (rFlower > 0.970 ? 2.0 : 1.0);
        }

        this.metaAttr.array[m4] = rPhase * Math.PI * 2;
        this.metaAttr.array[m4 + 1] = 0.025 + rTilt * 0.065;
        this.metaAttr.array[m4 + 2] = flowerType;
        this.metaAttr.array[m4 + 3] = heightScale;
        return true;
    }

    _streamAround(centerX, centerZ, forceFull = false) {
        if (!this.mesh) return;
        const N = this.gridSize;
        const halfN = N >> 1;
        const centerGX = Math.round(centerX / this.cellStep);
        const centerGZ = Math.round(centerZ / this.cellStep);

        if (!forceFull && centerGX === this._lastCenterGX && centerGZ === this._lastCenterGZ) {
            return;
        }
        this._lastCenterGX = centerGX;
        this._lastCenterGZ = centerGZ;

        let dirty = false;
        let active = 0;

        for (let dz = -halfN; dz < halfN; dz++) {
            const gz = centerGZ + dz;
            const tz = ((gz % N) + N) % N;
            const rowOffset = tz * N;
            for (let dx = -halfN; dx < halfN; dx++) {
                const gx = centerGX + dx;
                const tx = ((gx % N) + N) % N;
                const slot = rowOffset + tx;
                if (forceFull || this._cellKeysX[slot] !== gx || this._cellKeysZ[slot] !== gz) {
                    this._cellKeysX[slot] = gx;
                    this._cellKeysZ[slot] = gz;
                    if (this._updateCell(slot, gx, gz)) active++;
                    dirty = true;
                } else if (this.metaAttr.array[slot * 4 + 3] > 0) {
                    active++;
                }
            }
        }

        this._activeCount = active;
        if (dirty) {
            this.mesh.instanceMatrix.needsUpdate = true;
            if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
            this.metaAttr.needsUpdate = true;
        }
    }

    setEnabled(enabled) {
        this.enabled = Boolean(enabled);
        if (this.mesh) {
            this.mesh.visible = this.enabled;
        }
    }

    setDaylight(factor) {
        if (this.shaderUniforms?.uDaylight) {
            this.shaderUniforms.uDaylight.value = THREE.MathUtils.clamp(
                Number.isFinite(factor) ? factor : 1.0,
                0.0,
                1.0
            );
        }
    }

    update(delta = 0, playerPos = null, windIntensity = 1.0, time = null) {
        if (!this.mesh || !this.enabled) return;

        if (Number.isFinite(time)) {
            this._time = time % 3600.0;
        } else if (Number.isFinite(delta)) {
            this._time = (this._time + delta) % 3600.0;
        }

        if (this.shaderUniforms) {
            this.shaderUniforms.uTime.value = this._time;
            this.shaderUniforms.uWindIntensity.value = THREE.MathUtils.clamp(
                Number.isFinite(windIntensity) ? windIntensity : 1.0,
                0.0,
                3.0
            );
        }

        if (playerPos && Number.isFinite(playerPos.x) && Number.isFinite(playerPos.z)) {
            const py = Number.isFinite(playerPos.y)
                ? playerPos.y
                : (this.terrainSystem ? this.terrainSystem.getTerrainHeight(playerPos.x, playerPos.z) : 0);
            if (this.shaderUniforms) {
                this.shaderUniforms.uPlayerPos.value.set(playerPos.x, py, playerPos.z);
            }
            const movedSq = (playerPos.x - this._lastPlayerPos.x) ** 2 + (playerPos.z - this._lastPlayerPos.z) ** 2;
            const forceTeleport = movedSq > 196; // > 14m teleport rebuilds full ring immediately
            this._lastPlayerPos.set(playerPos.x, py, playerPos.z);
            this._streamAround(playerPos.x, playerPos.z, forceTeleport);
        }
    }

    dispose() {
        if (this.mesh && this.mesh.parent) {
            this.mesh.parent.remove(this.mesh);
        }
        this.geometry?.dispose?.();
        this.material?.dispose?.();
        this.mesh = null;
        this.geometry = null;
        this.material = null;
        this.metaAttr = null;
        this.shaderUniforms = null;
    }
}
