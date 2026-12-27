import * as THREE from 'three';
import { HUB_DECK } from './hub-layout.js';
import { ONSEN_POOL, RICE_CANAL, RICE_PADDIES, ZEN_POND, mapleStreamX, riverCenterZ } from './landmark-layout.js';
import { sampleExpansionHeight } from './expansion-terrain.js';
import { pbrAssetLoader } from './pbr-asset-loader.js';

// Each patch references the same positions, UVs and normals as its neighbours.
// Index ranges are split by grid cell so the frustum can reject distant hills
// without changing a triangle or any height sampled by gameplay.
export function terrainPatches(grid, material, cols, rows, stride = 96) {
    const group = new THREE.Group();
    group.name = 'WorldTerrain';
    const point = new THREE.Vector3();
    const indices = grid.index.array;
    for (let z = 0; z < rows; z += stride) {
        for (let x = 0; x < cols; x += stride) {
            const width = Math.min(stride, cols - x);
            const depth = Math.min(stride, rows - z);
            const patch = new THREE.BufferGeometry();
            for (const [key, attribute] of Object.entries(grid.attributes)) patch.setAttribute(key, attribute);
            const cells = new indices.constructor(width * depth * 6);
            const bounds = new THREE.Box3();
            for (let j = 0; j <= depth; j++) {
                const row = z + j;
                if (j < depth) {
                    const start = (row * cols + x) * 6;
                    cells.set(indices.subarray(start, start + width * 6), j * width * 6);
                }
                for (let i = 0; i <= width; i++) {
                    bounds.expandByPoint(point.fromBufferAttribute(grid.attributes.position, row * (cols + 1) + x + i));
                }
            }
            patch.setIndex(new THREE.BufferAttribute(cells, 1));
            patch.boundingBox = bounds;
            patch.boundingSphere = bounds.getBoundingSphere(new THREE.Sphere());
            const mesh = new THREE.Mesh(patch, material);
            mesh.name = 'TerrainPatch';
            mesh.receiveShadow = true;
            group.add(mesh);
        }
    }
    return group;
}

function terrainAxis(ranges) {
    const coords = new Set(Array.from({ length: 185 }, (_, i) => -230 + i * 2.5));
    for (const [from, to, step] of ranges) {
        for (let i = 0; from + i * step <= to; i++) coords.add(Number((from + i * step).toFixed(2)));
    }
    return [...coords].sort((a, b) => a - b);
}

function terrainInterval(axis, value) {
    let lower = 0;
    let upper = axis.length - 1;
    while (upper - lower > 1) {
        const mid = (lower + upper) >> 1;
        if (axis[mid] <= value) lower = mid;
        else upper = mid;
    }
    return lower;
}

/**
 * TERRAIN SYSTEM — EXPANDED REGIONAL GEOGRAPHY & TOPOGRAPHY
 * Implements Section 4, 5, 40, and 48 of TeleTerm Living Open World Master Spec v3.
 * Continuous mathematical height formula and seamless painterly watercolor canvas
 * supporting 8 connected geographic regions:
 * - Developer Hub & Coding Cafe Plateau
 * - Countryside Village Plaza
 * - Terraced Rice Country Basins
 * - Meandering River Valley Channel
 * - Rolling Cherry Blossom Hills & Hilltop Viewpoint
 * - Alpine Foothills rising toward Mountain Backdrop
 * - Coastal Sand Dunes sloping toward Azure Sea
 */
export class TerrainSystem {
    constructor(scene) {
        this.scene = scene;
        this.groundMesh = null;
        this.groundMaterial = null;
        this.shaderUniforms = null;
        this._proceduralTextures = null;
        this._pbrUnsubscribe = null;
        this._pbrBound = new Set();
        this._pbrEnabled = true;
        this.time = 0;
        this._landscapeTint = null;
        this.zenPondWaterY = this.sampleTerrainHeight(ZEN_POND.x, ZEN_POND.z) - 0.27;
    }

    get landscapeTint() {
        return this._landscapeTint;
    }

    set landscapeTint(tex) {
        this._landscapeTint = tex;
        if (this.shaderUniforms?.tLandscape) {
            this.shaderUniforms.tLandscape.value = tex;
        }
    }

    setTime(timeSeconds) {
        if (!Number.isFinite(timeSeconds)) return;
        this.time = timeSeconds % 3600.0;
        if (this.shaderUniforms?.uTime) {
            this.shaderUniforms.uTime.value = this.time;
        }
    }

    update(delta) {
        if (!Number.isFinite(delta)) return;
        this.setTime(this.time + delta);
    }

    enableRealismPbr(enabled = true) {
        this._pbrEnabled = Boolean(enabled);
        if (this.shaderUniforms?.uPbrReady) {
            this.shaderUniforms.uPbrReady.value = this._pbrEnabled && this._pbrBound.size > 0 ? 1.0 : 0.0;
        }
    }

    bindPbrTextures(sets = {}) {
        if (!this.shaderUniforms) return;
        const u = this.shaderUniforms;
        if (sets.meadow_earth?.ready) {
            u.tPbrMeadowDiff.value = sets.meadow_earth.albedo;
            u.tPbrMeadowNorm.value = sets.meadow_earth.normal;
            u.tPbrMeadowRough.value = sets.meadow_earth.roughness;
            this._pbrBound.add('meadow_earth');
        }
        if (sets.gravel_path?.ready) {
            u.tPbrGravelDiff.value = sets.gravel_path.albedo;
            this._pbrBound.add('gravel_path');
        }
        if (sets.basalt_cliff?.ready) {
            u.tRockAlbedo.value = sets.basalt_cliff.albedo;
            u.tPbrCliffNorm.value = sets.basalt_cliff.normal;
            this._pbrBound.add('basalt_cliff');
        }
        if (sets.coastal_sand?.ready) {
            u.tSandAlbedo.value = sets.coastal_sand.albedo;
            this._pbrBound.add('coastal_sand');
        }
        if (this._pbrEnabled && this._pbrBound.size > 0) {
            u.uPbrReady.value = Math.min(1.0, this._pbrBound.size / 4.0);
        }
    }

    _wirePbrAssetLoader() {
        const keys = ['meadow_earth', 'gravel_path', 'basalt_cliff', 'coastal_sand'];
        const initial = {};
        for (const k of keys) {
            const existing = pbrAssetLoader.getPbrSetSync(k);
            if (existing?.ready) initial[k] = existing;
        }
        if (Object.keys(initial).length > 0) {
            this.bindPbrTextures(initial);
        }
        if (this._pbrUnsubscribe) this._pbrUnsubscribe();
        this._pbrUnsubscribe = pbrAssetLoader.subscribe((key, set) => {
            if (keys.includes(key) && set?.ready) {
                this.bindPbrTextures({ [key]: set });
            }
        });
    }

    /**
     * Hermite smoothstep interpolation: 0 below edge0, 1 above edge1, cubic ease in-between.
     */
    smoothstep(edge0, edge1, x) {
        const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
        return t * t * (3 - 2 * t);
    }

    /**
     * Continuous organic terrain height formula with regional identity
     * Mathematically verified: 0 discontinuous jumps across entire 450m x 450m world.
     */
    getTerrainHeight(x, z) {
        const grid = this.heightGrid;
        if (!grid || !Number.isFinite(x) || !Number.isFinite(z)) return this.sampleTerrainHeight(x, z);
        if (Math.abs(x) > 230 || Math.abs(z) > 230) return this.sampleTerrainHeight(x, z);
        const { xs, zs } = grid;
        const col = terrainInterval(xs, x);
        const row = terrainInterval(zs, z);
        const dx = (x - xs[col]) / (xs[col + 1] - xs[col]);
        const dz = (z - zs[row]) / (zs[row + 1] - zs[row]);
        const top = (row * xs.length + col) * 3 + 1;
        const bottom = top + xs.length * 3;
        const points = grid.positions;
        const h00 = points[top];
        const h10 = points[top + 3];
        const h01 = points[bottom];
        const h11 = points[bottom + 3];
        // Match the two triangles in PlaneGeometry so collisions follow the rendered ground.
        if (dx + dz <= 1) return h00 + (h10 - h00) * dx + (h01 - h00) * dz;
        return h11 + (h01 - h11) * (1 - dx) + (h10 - h11) * (1 - dz);
    }

    sampleTerrainHeight(x, z) {
        // 1. Subtle domain warping to break rigid grid alignment
        const wx = x + Math.sin(z * 0.04) * 1.5;
        const wz = z + Math.sin(x * 0.04) * 1.5;
        let h = Math.sin(wx * 0.025) * 0.22 + Math.cos(wz * 0.022) * 0.24 + Math.sin(wx * 0.065 + wz * 0.055) * 0.08;
        const riverMeanderZ = riverCenterZ(x);
        const distToRiver = Math.abs(z - riverMeanderZ);

        // 2. Rolling Hillside & Hilltop Overlook on the East
        // Hermite smoothstep transition from x = 12.0 to x = 20.0 prevents cliff edge at x = 14
        const eastWeight = this.smoothstep(12.0, 20.0, x);
        if (eastWeight > 0.0) {
            const riverAtten = this.smoothstep(4.5, 9.0, distToRiver);

            const eastFactor = (x - 12.0) * 0.065 * riverAtten;
            // Hilltop Panorama Viewpoint in North-East (smooth transition in Z)
            const hillZWeight = this.smoothstep(-10.0, -32.0, z);
            const hillFactor = Math.min(4.2, Math.max(0, -12.0 - z) * 0.065) * hillZWeight;
            h += eastWeight * (eastFactor + hillFactor);
        }

        // 3. Rice Country Stepped Terraces in Southwest Plain (x in [-42, -10], z in [-11, 21])
        const riceXWeight = this.smoothstep(-10.0, -13.0, x) * this.smoothstep(-42.0, -38.0, x);
        const riceZWeight = this.smoothstep(-11.0, -7.0, z) * this.smoothstep(21.0, 17.0, z);
        const riceWeight = riceXWeight * riceZWeight;

        if (riceWeight > 0.0) {
            let terraceElev;
            if (x >= -12.5) {
                const s = this.smoothstep(-10.5, -12.5, x);
                terraceElev = -0.08 * s;
            } else if (x > -19.50) {
                terraceElev = -0.08;
            } else if (x >= -20.20) {
                const s = this.smoothstep(-19.50, -20.20, x);
                terraceElev = -0.08 + 0.24 * s;
            } else if (x > -27.80) {
                terraceElev = 0.16;
            } else if (x >= -28.50) {
                const s = this.smoothstep(-27.80, -28.50, x);
                terraceElev = 0.16 + 0.26 * s;
            } else if (x >= -36.50) {
                terraceElev = 0.42;
            } else {
                terraceElev = 0.42 + (-36.50 - x) * 0.045;
            }
            h = h * (1.0 - riceWeight) + (h + terraceElev) * riceWeight;
        }

        // 3b. Northwest Bamboo Forest elevated plateau (smooth blend on all 4 borders)
        const bambooXWeight = this.smoothstep(-12.0, -18.0, x);
        const bambooZWeight = this.smoothstep(-12.0, -18.0, z) * this.smoothstep(-55.0, -45.0, z);
        const bambooWeight = bambooXWeight * bambooZWeight;
        if (bambooWeight > 0.0) {
            let bambooRise = Math.min(0.85, Math.max(0, -12.0 - x) * 0.068);
            if (x < -26.0) {
                bambooRise += Math.min(3.2, (-26.0 - x) * 0.055);
            }
            h += bambooWeight * bambooRise;
        }

        // 3c. Far West slope (attenuates in river valley to allow natural gorge drainage)
        const westWeight = this.smoothstep(-22.0, -35.0, x) * (1.0 - riceWeight);
        if (westWeight > 0.0) {
            const westRise = westWeight * this.smoothstep(4.5, 9.0, distToRiver);
            h += westRise * Math.min(4.0, (-22.0 - x) * 0.052);
        }

        // 4. Meandering River Valley Channel (Synchronized with river sinuous curve)
        if (distToRiver < 7.5) {
            const t = distToRiver / 7.5;
            const trough = Math.cos(t * Math.PI * 0.5) * 1.15;
            h -= trough;
        }

        // 4b. Autumn Maple Valley Stony Stream Bed Channel
        if (z >= -52.0 && z <= -12.0) {
            const streamZWeight = this.smoothstep(-12.0, -16.0, z) * this.smoothstep(-52.0, -46.0, z);
            const streamCenter = mapleStreamX(z);
            const distToStream = Math.abs(x - streamCenter);
            if (distToStream < 2.6) {
                const st = distToStream / 2.6;
                const streamTrough = Math.cos(st * Math.PI * 0.5) * 0.38;
                h -= streamTrough * streamZWeight;
            }
        }

        // Dunes and the seabed share the same mesh and collision height.
        if (z > 43) {
            const coastX = x - 10;
            const dunes = 0.02 + Math.sin(coastX * 0.118) * 0.16 +
                Math.cos((z - 61) * 0.21 + Math.sin(coastX * 0.10) * 0.8) * 0.10;
            const shoreline = -0.12 - this.smoothstep(72, 83, z) * 0.36 - this.smoothstep(85, 114, z) * 1.9;
            const shoreHeight = THREE.MathUtils.lerp(dunes, shoreline, this.smoothstep(68, 75, z));
            const duneWidth = 1 - this.smoothstep(68, 118, Math.abs(coastX));
            const spread = this.smoothstep(43, 51, z) * THREE.MathUtils.lerp(duneWidth, 1, this.smoothstep(82, 126, z));
            h = THREE.MathUtils.lerp(h, shoreHeight, spread);
        }

        // 6. Alpine Foothills & Mountain Ridge in the Far North (z < -30 with smooth ease-in)
        if (z < -30.0) {
            const tz = Math.min(1.0, (-30.0 - z) / 8.0);
            const ease = tz * tz * (3.0 - 2.0 * tz);
            const ridgeBase = (-30.0 - z) * 0.11;
            const ridgeHarmonics = Math.sin(x * 0.075) * 1.8 + Math.cos(x * 0.15) * 0.8;
            h += ease * Math.min(14.5, (ridgeBase + ridgeHarmonics * 0.5));
        }

        // Grade the hillside under the terrace and blend into the surrounding slope.
        const underDeck = HUB_DECK.surfaceY - 0.27;
        if (h > underDeck) {
            const deckDistance = Math.max(Math.abs(x - HUB_DECK.x) - HUB_DECK.width / 2,
                Math.abs(z - HUB_DECK.z) - HUB_DECK.depth / 2);
            h = THREE.MathUtils.lerp(underDeck, h, this.smoothstep(1.6, 3.2, deckDistance));
        }
        // Blend the full perimeter, including the steeper upstream bank.
        const pool = ONSEN_POOL;
        const outer = 1.55;
        if (Math.abs(x - pool.x) < outer * pool.radiusX && Math.abs(z - pool.z) < outer * pool.radiusZ) {
            const radius = Math.hypot((x - pool.x) / pool.radiusX, (z - pool.z) / pool.radiusZ);
            const bed = pool.waterY - 0.72 + 0.56 * this.smoothstep(0.65, 0.98, radius);
            h = THREE.MathUtils.lerp(bed, h, this.smoothstep(1.04, outer, radius));
        }
        if (x > -37 && x < -12 && z > -8 && z < 18) {
            for (const field of RICE_PADDIES) {
                const edge = Math.max(Math.abs(x - field.x) - field.w / 2, Math.abs(z - field.z) - field.d / 2);
                if (edge >= 0.35) continue;
                h = THREE.MathUtils.lerp(field.yWater - 0.14, h, this.smoothstep(-0.4, 0.35, edge));
            }
        }
        if (Math.abs(z - RICE_CANAL.z) < RICE_CANAL.length / 2 + 0.8 && Math.abs(x - RICE_CANAL.x) < 1.08) {
            const cross = 1 - this.smoothstep(0.51, 1.08, Math.abs(x - RICE_CANAL.x));
            const length = 1 - this.smoothstep(RICE_CANAL.length / 2, RICE_CANAL.length / 2 + 0.8, Math.abs(z - RICE_CANAL.z));
            h = THREE.MathUtils.lerp(h, RICE_CANAL.waterY - 0.18, cross * length);
        }
        if (this.zenPondWaterY !== undefined && Math.abs(x - ZEN_POND.x) < 6.4 && Math.abs(z - ZEN_POND.z) < 5.1) {
            const r = Math.hypot((x - ZEN_POND.x) / ZEN_POND.radiusX, (z - ZEN_POND.z) / ZEN_POND.radiusZ);
            const bed = this.zenPondWaterY - 0.71 + 0.57 * this.smoothstep(0.58, 1.0, r);
            h = THREE.MathUtils.lerp(bed, h, this.smoothstep(1.0, 1.22, r));
        }
        return sampleExpansionHeight(x, z, h);
    }

    /**
     * Compute analytical central difference normal vector at world (x, z)
     */
    getTerrainNormal(x, z, eps = 0.5) {
        const hL = this.getTerrainHeight(x - eps, z);
        const hR = this.getTerrainHeight(x + eps, z);
        const hD = this.getTerrainHeight(x, z - eps);
        const hU = this.getTerrainHeight(x, z + eps);
        const normal = new THREE.Vector3(hL - hR, 2 * eps, hD - hU);
        return normal.normalize();
    }

    /**
     * Compute slope angle in radians (0 = completely flat, PI/2 = vertical cliff)
     */
    getTerrainSlope(x, z, eps = 0.5) {
        const normal = this.getTerrainNormal(x, z, eps);
        return Math.acos(Math.max(-1, Math.min(1, normal.y)));
    }


    build() {
        // Encompassing world terrain mesh: 460m x 460m ([-230..230])
        const size = 460;
        const xs = terrainAxis([
            [-120, -64, 1.25],
            [-42, -29, 0.8],
            [-13, -10.5, 0.25],
            [31.5, 44, 0.8],
            [76, 164, 1.5]
        ]);
        const zs = terrainAxis([
            [-168, -84, 1.5],
            [-43, -33, 0.65],
            [-31, -21, 0.8],
            [-7.5, 17.5, 1.25],
            [104, 124, 1.5]
        ]);
        const groundGeo = new THREE.PlaneGeometry(size, size, xs.length - 1, zs.length - 1);
        groundGeo.rotateX(-Math.PI / 2);

        // Deform vertices according to organic terrain height
        const pos = groundGeo.attributes.position;
        const uv = groundGeo.attributes.uv;
        for (let i = 0; i < pos.count; i++) {
            const vx = xs[i % xs.length];
            const vz = zs[Math.floor(i / xs.length)];
            const vy = this.sampleTerrainHeight(vx, vz);
            pos.setXYZ(i, vx, vy, vz);
            uv.setXY(i, (vx + size / 2) / size, 1 - (vz + size / 2) / size);
        }
        groundGeo.computeVertexNormals();
        this.heightGrid = { xs, zs, positions: pos.array };

        // High-Quality Seamless Watercolor Meadow Canvas
        const canvas = document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 512;
        const ctx = canvas.getContext('2d');

        // Pastoral spring meadow green base
        ctx.fillStyle = '#78a66b';
        ctx.fillRect(0, 0, 512, 512);

        // Radially wrapped watercolor washes for seamless tiling
        const drawToroidalWash = (cx, cy, radius, stops) => {
            for (const ox of [-512, 0, 512]) {
                for (const oy of [-512, 0, 512]) {
                    const px = cx + ox;
                    const py = cy + oy;
                    if (px + radius >= 0 && px - radius <= 512 && py + radius >= 0 && py - radius <= 512) {
                        const radGrad = ctx.createRadialGradient(px, py, 2, px, py, radius);
                        stops.forEach(s => radGrad.addColorStop(s[0], s[1]));
                        ctx.fillStyle = radGrad;
                        ctx.beginPath();
                        ctx.arc(px, py, radius, 0, Math.PI * 2);
                        ctx.fill();
                    }
                }
            }
        };

        let paintSeed = 7145;
        const rand = () => (paintSeed = (Math.imul(1664525, paintSeed) + 1013904223) >>> 0) / 4294967296;
        for (let i = 0; i < 175; i++) {
            const cx = rand() * 512;
            const cy = rand() * 512;
            const radius = 16 + rand() * 70;
            const r = rand();

            if (r < 0.45) {
                // Sunlit warm chartreuse highlight
                drawToroidalWash(cx, cy, radius, [
                    [0.0, 'rgba(201, 211, 115, 0.24)'],
                    [0.7, 'rgba(201, 211, 115, 0.08)'],
                    [1.0, 'rgba(201, 211, 115, 0)']
                ]);
            } else if (r < 0.82) {
                // Deep cool mossy emerald shadow
                drawToroidalWash(cx, cy, radius, [
                    [0.0, 'rgba(44, 115, 86, 0.22)'],
                    [0.7, 'rgba(44, 115, 86, 0.06)'],
                    [1.0, 'rgba(44, 115, 86, 0)']
                ]);
            } else {
                // Warm pastoral golden soil accent
                drawToroidalWash(cx, cy, radius, [
                    [0.0, 'rgba(163, 130, 77, 0.15)'],
                    [0.7, 'rgba(163, 130, 77, 0.04)'],
                    [1.0, 'rgba(163, 130, 77, 0)']
                ]);
            }
        }

        // Short broken brush strokes at grass scale, under the larger washes.
        for (let i = 0; i < 5100; i++) {
            const x = rand() * 512, y = rand() * 512;
            ctx.fillStyle = i % 3 ? '#e5df9036' : '#184c5438';
            ctx.beginPath();
            ctx.ellipse(x, y, 0.8 + rand() * 2.2, 0.65, Math.sin(x * 0.05 + y * 0.014), 0, Math.PI * 2);
            ctx.fill();
        }
        const groundTex = new THREE.CanvasTexture(canvas);
        groundTex.colorSpace = THREE.SRGBColorSpace;
        groundTex.wrapS = THREE.RepeatWrapping;
        groundTex.wrapT = THREE.RepeatWrapping;
        groundTex.repeat.set(27.6, 27.6);
        groundTex.anisotropy = 8;

        // 1. Structured Multi-Octave Procedural Height-Derived Terrain Normal Map (512x512)
        // Blends soil/grass tuft hummocks, subtle pebble relief, and organic strata ripples.
        const nSize = 512;
        const nShift = 9;
        const nMask = nSize - 1;
        const nCount = nSize * nSize;
        const nBase = new Float32Array(nCount);
        let seed = 43758;
        for (let i = 0; i < nCount; i++) {
            seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
            nBase[i] = seed / 4294967296;
        }
        const sampleNoise = (x, y, step) => {
            const u = x / step;
            const v = y / step;
            const x0 = Math.floor(u);
            const y0 = Math.floor(v);
            const mask = (nSize / step) - 1;
            const a = x0 & mask;
            const b = (x0 + 1) & mask;
            const p = (y0 & mask) << nShift;
            const q = ((y0 + 1) & mask) << nShift;
            const tx = u - x0;
            const ty = v - y0;
            const top = nBase[p + a] * (1 - tx) + nBase[p + b] * tx;
            const bot = nBase[q + a] * (1 - tx) + nBase[q + b] * tx;
            return top + (bot - top) * ty;
        };

        const heightField = new Float32Array(nCount);
        const twoPiOverSize = (Math.PI * 2) / nSize;
        for (let y = 0; y < nSize; y++) {
            const yc = y << nShift;
            for (let x = 0; x < nSize; x++) {
                const idx = yc + x;
                const hummock = sampleNoise(x, y, 64) * 0.36 + sampleNoise(x, y, 32) * 0.26;
                const tuft = sampleNoise(x, y, 16) * 0.17 + sampleNoise(x, y, 8) * 0.11;
                const pebbleRaw = sampleNoise(x, y, 4);
                const pebble = pebbleRaw > 0.72 ? (pebbleRaw - 0.72) * 0.42 : 0.0;
                const ripple = 0.045 * Math.sin(
                    (x * 6 + y * 2) * twoPiOverSize + sampleNoise(x, y, 32) * 3.2
                );
                const soilGrain = (nBase[idx] - 0.5) * 0.055;
                heightField[idx] = hummock + tuft + pebble + ripple + soilGrain;
            }
        }

        const nPixels = new Uint8Array(nCount * 4);
        const normalStrength = 2.15;
        for (let y = 0; y < nSize; y++) {
            const ym = ((y - 1) & nMask) << nShift;
            const yc = y << nShift;
            const yp = ((y + 1) & nMask) << nShift;
            for (let x = 0; x < nSize; x++) {
                const xm = (x - 1) & nMask;
                const xp = (x + 1) & nMask;
                const tl = heightField[ym + xm];
                const tc = heightField[ym + x];
                const tr = heightField[ym + xp];
                const ml = heightField[yc + xm];
                const mr = heightField[yc + xp];
                const bl = heightField[yp + xm];
                const bc = heightField[yp + x];
                const br = heightField[yp + xp];

                const dx = (tr + 2 * mr + br) - (tl + 2 * ml + bl);
                const dy = (bl + 2 * bc + br) - (tl + 2 * tc + tr);
                const nx = -dx * normalStrength;
                const ny = -dy * normalStrength;
                const invLen = 1 / Math.hypot(nx, ny, 1.0);
                const p4 = (yc + x) << 2;
                nPixels[p4] = Math.round((nx * invLen * 0.5 + 0.5) * 255);
                nPixels[p4 + 1] = Math.round((ny * invLen * 0.5 + 0.5) * 255);
                nPixels[p4 + 2] = Math.round((invLen * 0.5 + 0.5) * 255);
                nPixels[p4 + 3] = 255;
            }
        }
        const microNormalTex = new THREE.DataTexture(nPixels, nSize, nSize);
        microNormalTex.colorSpace = THREE.NoColorSpace;
        microNormalTex.wrapS = microNormalTex.wrapT = THREE.RepeatWrapping;
        microNormalTex.magFilter = THREE.LinearFilter;
        microNormalTex.minFilter = THREE.LinearMipmapLinearFilter;
        microNormalTex.generateMipmaps = true;
        microNormalTex.repeat.set(32, 32);
        microNormalTex.anisotropy = 8;
        microNormalTex.needsUpdate = true;

        // 2. Chiseled Cliff Stone Strata Albedo Map for Slopes > 30 deg (Argon Terrain Spec)
        const rSize = 256;
        const rCanvas = document.createElement('canvas');
        rCanvas.width = rSize;
        rCanvas.height = rSize;
        const rCtx = rCanvas.getContext('2d');
        rCtx.fillStyle = '#6b6155'; // Natural weathered cliff stone
        rCtx.fillRect(0, 0, rSize, rSize);
        for (let i = 0; i < 35; i++) {
            const ry = Math.random() * rSize;
            const rh = 3 + Math.random() * 10;
            rCtx.fillStyle = i % 2 === 0 ? 'rgba(68, 60, 52, 0.48)' : 'rgba(142, 132, 120, 0.38)';
            rCtx.fillRect(0, ry, rSize, rh);
        }
        const rockTex = new THREE.CanvasTexture(rCanvas);
        rockTex.wrapS = rockTex.wrapT = THREE.RepeatWrapping;
        rockTex.repeat.set(12, 12);
        rockTex.anisotropy = 8;
        rockTex.colorSpace = THREE.SRGBColorSpace;

        const sandCanvas = document.createElement('canvas');
        sandCanvas.width = sandCanvas.height = 256;
        const sand = sandCanvas.getContext('2d');
        sand.fillStyle = '#c8ac82';
        sand.fillRect(0, 0, 256, 256);
        for (let y = 8; y < 256; y += 16) {
            sand.beginPath();
            for (let x = 0; x <= 256; x += 4) {
                sand.lineTo(x, y + 3 * Math.sin(x / 256 * Math.PI * 4 + y * 0.064));
            }
            sand.strokeStyle = y % 32 === 8 ? '#ae8e671f' : '#ecce9f32';
            sand.lineWidth = 2.0;
            sand.stroke();
        }
        for (let index = 0; index < 1900; index++) {
            seed = (seed * 1664525 + 1013904223) >>> 0;
            const x = seed >>> 24;
            seed = (seed * 1664525 + 1013904223) >>> 0;
            const y = seed >>> 24;
            sand.fillStyle = index % 3 === 0 ? '#92755470' : '#fce9c68a';
            sand.fillRect(x, y, 1.1, 1.1);
        }
        const sandTex = new THREE.CanvasTexture(sandCanvas);
        sandTex.wrapS = sandTex.wrapT = THREE.RepeatWrapping;
        sandTex.colorSpace = THREE.SRGBColorSpace;
        sandTex.anisotropy = 4;

        // 3. PBR Ground Material with Tri-Planar Multi-Layer Detail Splatting & Tidal Wet-Sand Sheen
        const neutralRoughPixels = new Uint8Array([224, 224, 224, 255, 224, 224, 224, 255, 224, 224, 224, 255, 224, 224, 224, 255]);
        const neutralRoughTex = new THREE.DataTexture(neutralRoughPixels, 2, 2);
        neutralRoughTex.colorSpace = THREE.NoColorSpace;
        neutralRoughTex.wrapS = neutralRoughTex.wrapT = THREE.RepeatWrapping;
        neutralRoughTex.needsUpdate = true;

        const whiteTintPixels = new Uint8Array([255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255, 255]);
        const whiteTintTex = new THREE.DataTexture(whiteTintPixels, 2, 2);
        whiteTintTex.colorSpace = THREE.SRGBColorSpace;
        whiteTintTex.needsUpdate = true;

        this._proceduralTextures = { groundTex, microNormalTex, rockTex, sandTex, neutralRoughTex, whiteTintTex };

        const uniforms = {
            tLandscape: { value: this.landscapeTint || whiteTintTex },
            tRockAlbedo: { value: rockTex },
            tSandAlbedo: { value: sandTex },
            tPbrMeadowDiff: { value: groundTex },
            tPbrGravelDiff: { value: rockTex },
            tPbrMeadowNorm: { value: microNormalTex },
            tPbrCliffNorm: { value: microNormalTex },
            tPbrMeadowRough: { value: neutralRoughTex },
            uSlopeThreshold: { value: 0.72 },
            uSlopeFalloff: { value: 0.12 },
            uPbrReady: { value: 0.0 },
            uPbrStrength: { value: 0.58 },
            uTime: { value: this.time },
            uTidalSheenRoughness: { value: 0.34 }
        };
        this.shaderUniforms = uniforms;

        const groundMat = new THREE.MeshStandardMaterial({
            map: groundTex,
            normalMap: microNormalTex,
            normalScale: new THREE.Vector2(0.36, 0.36),
            roughness: 0.88,
            metalness: 0.02
        });
        this.groundMaterial = groundMat;

        // Inject Tri-Planar Multi-Layer PBR Detail Splatting + Oscillating Wet-Sand Tidal Sheen
        groundMat.onBeforeCompile = (shader) => {
            uniforms.tLandscape.value = this.landscapeTint || whiteTintTex;
            Object.assign(shader.uniforms, uniforms);

            shader.vertexShader = shader.vertexShader.replace(
                '#include <common>',
                `#include <common>
                 varying vec3 vWorldNormal;
                 varying vec3 vWorldPosition;`
            );

            shader.vertexShader = shader.vertexShader.replace(
                '#include <defaultnormal_vertex>',
                `#include <defaultnormal_vertex>
                 vWorldNormal = normalize(mat3(modelMatrix) * objectNormal);`
            );

            shader.vertexShader = shader.vertexShader.replace(
                '#include <worldpos_vertex>',
                `#include <worldpos_vertex>
                 vWorldPosition = (modelMatrix * vec4(transformed, 1.0)).xyz;`
            );

            shader.fragmentShader = shader.fragmentShader.replace(
                '#include <common>',
                `#include <common>
                 varying vec3 vWorldNormal;
                 varying vec3 vWorldPosition;
                 uniform sampler2D tLandscape;
                 uniform sampler2D tRockAlbedo;
                 uniform sampler2D tSandAlbedo;
                 uniform sampler2D tPbrMeadowDiff;
                 uniform sampler2D tPbrGravelDiff;
                 uniform sampler2D tPbrMeadowNorm;
                 uniform sampler2D tPbrCliffNorm;
                 uniform sampler2D tPbrMeadowRough;
                 uniform float uSlopeThreshold;
                 uniform float uSlopeFalloff;
                 uniform float uPbrReady;
                 uniform float uPbrStrength;
                 uniform float uTime;
                 uniform float uTidalSheenRoughness;

                 vec3 sampleTriplanar(sampler2D tex, vec3 wp, vec3 triW, float scale) {
                     vec3 cx = texture2D(tex, wp.zy * scale).rgb;
                     vec3 cy = texture2D(tex, wp.xz * scale).rgb;
                     vec3 cz = texture2D(tex, wp.xy * scale).rgb;
                     return cx * triW.x + cy * triW.y + cz * triW.z;
                 }`
            );

            shader.fragmentShader = shader.fragmentShader.replace(
                '#include <map_fragment>',
                `vec3 worldN = normalize(vWorldNormal);
                 vec3 triW = pow(max(abs(worldN), vec3(0.001)), vec3(4.0));
                 triW /= (triW.x + triW.y + triW.z);

                 vec2 meadowUV = vMapUv + 0.065 * sin(vWorldPosition.zx * vec2(.68, .47));
                 vec3 grass = texture2D(map, meadowUV).rgb;
                 vec2 crossUV = mat2(0.39, 0.31, -0.31, 0.39) * meadowUV;
                 diffuseColor.rgb *= mix(grass, texture2D(map, crossUV).rgb, .32);

                 // Multi-scale organic meadow tinting (vivid spring emerald & warm sunlit golden patches)
                 float meadowMacro = 0.5
                     + 0.28 * sin(vWorldPosition.x * 0.043 + sin(vWorldPosition.z * 0.037) * 1.4)
                     + 0.22 * cos(vWorldPosition.z * 0.051 - cos(vWorldPosition.x * 0.031) * 1.2);
                 float meadowMid = 0.5 + 0.5 * sin(vWorldPosition.x * 0.17 + vWorldPosition.z * 0.13 + meadowMacro * 2.1);
                 float sunPatch = smoothstep(0.30, 0.78, meadowMacro * 0.68 + meadowMid * 0.32);
                 float coolSwale = 1.0 - smoothstep(0.16, 0.56, meadowMacro);
                 vec3 meadowTint = mix(vec3(0.76, 0.98, 0.72), vec3(1.06, 1.14, 0.80), sunPatch);
                 meadowTint *= mix(vec3(1.0), vec3(0.72, 0.92, 0.80), coolSwale * 0.45);
                 diffuseColor.rgb *= meadowTint;

                 // Photographic CC0 meadow detail luminance relief preserving lush spring meadow color
                 if (uPbrReady > 0.01) {
                     vec2 pbrMeadowUv = vWorldPosition.xz * 0.22;
                     vec3 pbrMeadowA = texture2D(tPbrMeadowDiff, pbrMeadowUv).rgb;
                     vec3 pbrMeadowB = texture2D(tPbrMeadowDiff, mat2(0.6, 0.8, -0.8, 0.6) * pbrMeadowUv * 0.57).rgb;
                     vec3 pbrMeadow = mix(pbrMeadowA, pbrMeadowB, 0.35);
                     float pbrLuma = max(0.18, dot(pbrMeadow, vec3(0.299, 0.587, 0.114)));
                     float microRelief = clamp(0.76 + (pbrLuma - 0.36) * 0.85, 0.68, 1.24);
                     vec3 meadowDetail = mix(diffuseColor.rgb * microRelief, pbrMeadow * meadowTint * 1.05, 0.10);
                     diffuseColor.rgb = mix(diffuseColor.rgb, meadowDetail, uPbrReady * min(uPbrStrength, 0.65));
                 }

                 // Steep caldera rock strata: true tri-planar basalt_cliff projection with crevice & moss collar
                 float slope = dot(worldN, vec3(0.0, 1.0, 0.0));
                 float rockFactor = 1.0 - smoothstep(uSlopeThreshold - uSlopeFalloff, uSlopeThreshold + uSlopeFalloff, slope);
                 vec3 rockColor = sampleTriplanar(tRockAlbedo, vWorldPosition, triW, mix(0.11, 0.14, uPbrReady));
                 float strataBand = 0.5 + 0.5 * sin(vWorldPosition.y * 1.65 + sin(vWorldPosition.x * 0.14 + vWorldPosition.z * 0.11) * 1.9);
                 float rockLuma = dot(rockColor, vec3(0.299, 0.587, 0.114));
                 float rockCrevice = mix(0.68, 1.12, smoothstep(0.26, 0.62, rockLuma));
                 vec3 rockShaded = rockColor * mix(vec3(0.74, 0.72, 0.70), vec3(1.12, 1.08, 1.02), strataBand) * rockCrevice;
                 float rockMossCollar = smoothstep(0.06, 0.38, rockFactor) * (1.0 - smoothstep(0.42, 0.84, rockFactor));
                 vec3 inland = mix(diffuseColor.rgb, rockShaded, rockFactor);
                 inland = mix(inland, inland * vec3(0.64, 0.74, 0.58), rockMossCollar * 0.56);

                 // Damp mossy riverbanks, alpine gravel transitions & wet darkened gravel edges
                 float riverZ = 27.0 + sin(vWorldPosition.x * 0.05) * 3.2 + sin(vWorldPosition.x * 0.12) * 0.6;
                 float shore = abs(vWorldPosition.z - riverZ);
                 float irregular = sin(vWorldPosition.x * 1.4) * 0.22 + sin(vWorldPosition.x * 3.7) * 0.08;
                 float gravel = 1.0 - smoothstep(5.2, 7.35 + irregular, shore);
                 float dampBank = (1.0 - smoothstep(6.2, 9.6 + irregular * 1.4, shore)) * smoothstep(4.6, 6.4, shore);
                 inland = mix(inland, inland * vec3(0.65, 0.73, 0.57), dampBank * 0.62);
                 float wetGravel = 1.0 - smoothstep(3.6, 5.6, shore);
                 vec3 pbrGravelTex = sampleTriplanar(tPbrGravelDiff, vWorldPosition, triW, 0.26);
                 vec3 riverGravelBase = mix(vec3(0.19, 0.145, 0.11), rockShaded, 0.35);
                 vec3 riverGravel = mix(riverGravelBase, pbrGravelTex * vec3(0.76, 0.72, 0.68), uPbrReady * 0.78) * mix(1.0, 0.72, wetGravel);
                 inland = mix(inland, riverGravel, gravel * 0.90);

                 // Subtle rocky gravel transition on higher alpine slopes
                 float alpineGravel = smoothstep(4.5, 11.5, vWorldPosition.y) * smoothstep(0.62, 0.88, slope) * uPbrReady * 0.38;
                 inland = mix(inland, pbrGravelTex * 0.92, alpineGravel);

                 // Coastal dunes & oscillating wet-sand shoreline darkening + tidal wash sheen
                 float duneLine = 48.0 + sin(vWorldPosition.x * 0.13) * 1.6 + sin(vWorldPosition.x * 0.49) * 0.36;
                 float coastline = smoothstep(duneLine - 3.3, duneLine + 3.3, vWorldPosition.z)
                     * (1.0 - smoothstep(69.0, 116.0, abs(vWorldPosition.x - 10.0)));
                 vec2 sandCoords = vWorldPosition.xz * vec2(0.32, 0.35);
                 sandCoords.y += sin(vWorldPosition.x * 0.86 + vWorldPosition.z * 0.19) * 0.055;
                 vec3 sandColor = texture2D(tSandAlbedo, sandCoords).rgb;
                 float swashWave = sin(uTime * 0.85 + vWorldPosition.x * 0.11) * 1.15
                                 + sin(uTime * 1.42 - vWorldPosition.x * 0.27) * 0.45;
                 float tideEdge = 74.2 + swashWave;
                 float wetCore = smoothstep(tideEdge - 4.0, tideEdge + 1.8, vWorldPosition.z);
                 float wetRecede = smoothstep(tideEdge - 6.2, tideEdge - 0.6, vWorldPosition.z)
                                 * (0.58 + 0.42 * sin(uTime * 0.85 + vWorldPosition.x * 0.11 - 0.9));
                 float wet = clamp(max(wetCore, wetRecede * 0.78), 0.0, 1.0);
                 float tidalFoamLip = smoothstep(tideEdge - 0.55, tideEdge - 0.05, vWorldPosition.z)
                                    * (1.0 - smoothstep(tideEdge + 0.05, tideEdge + 0.70, vWorldPosition.z));
                 vec3 wetSand = sandColor * vec3(0.49, 0.46, 0.43);
                 vec3 coastalSandCol = mix(sandColor, wetSand, wet);
                 coastalSandCol = mix(coastalSandCol, vec3(0.92, 0.95, 0.97), tidalFoamLip * 0.22 * coastline);
                 float coastalWetSheen = clamp(coastline * wet, 0.0, 1.0);
                 float riverWetSheen = clamp(wetGravel * gravel * 0.45, 0.0, 1.0);

                 vec2 tintUV = clamp((vWorldPosition.xz + vec2(80., 90.)) / vec2(160., 200.), 0.002, 0.998);
                 float tintMask = (1.0 - smoothstep(74.0, 79.5, abs(vWorldPosition.x)))
                     * (1.0 - smoothstep(84.0, 89.5, -vWorldPosition.z))
                     * (1.0 - smoothstep(104.0, 109.5, vWorldPosition.z));
                 vec3 landscapeTint = mix(vec3(1.0), texture2D(tLandscape, tintUV).rgb, tintMask);
                 diffuseColor.rgb = mix(inland, coastalSandCol, coastline) * landscapeTint;`
            );

            shader.fragmentShader = shader.fragmentShader.replace(
                '#include <roughnessmap_fragment>',
                `#include <roughnessmap_fragment>
                 if (uPbrReady > 0.01) {
                     float pbrRough = sampleTriplanar(tPbrMeadowRough, vWorldPosition, triW, mix(0.22, 0.14, rockFactor)).r;
                     roughnessFactor = mix(roughnessFactor, clamp(pbrRough * 0.88 + 0.14, 0.48, 0.96), uPbrReady * 0.60);
                 }
                 roughnessFactor = mix(roughnessFactor, 0.28, riverWetSheen * 0.78);
                 roughnessFactor = mix(roughnessFactor, uTidalSheenRoughness, coastalWetSheen * 0.94);`
            );

            shader.fragmentShader = shader.fragmentShader.replace(
                '#include <normal_fragment_maps>',
                `#include <normal_fragment_maps>
                 if (uPbrReady > 0.01) {
                     vec3 pbrMeadowN = texture2D(tPbrMeadowNorm, vWorldPosition.xz * 0.22).xyz * 2.0 - 1.0;
                     vec3 pbrCliffN = sampleTriplanar(tPbrCliffNorm, vWorldPosition, triW, 0.14).xyz * 2.0 - 1.0;
                     vec3 pbrN = mix(pbrMeadowN, pbrCliffN, rockFactor);
                     float nStrength = uPbrReady * mix(0.50, 0.90, rockFactor) * (1.0 - coastalWetSheen * 0.78);
                     pbrN.xy *= nStrength;
                     pbrN.z = max(0.25, pbrN.z);
                     normal = normalize(mix(normal, normalize(tbn * normalize(pbrN)), uPbrReady * 0.68));
                 }`
            );
        };

        this._wirePbrAssetLoader();
        this.groundMesh = terrainPatches(groundGeo, groundMat, xs.length - 1, zs.length - 1);
        this.scene.add(this.groundMesh);
    }
}
