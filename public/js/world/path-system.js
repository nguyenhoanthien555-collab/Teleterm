import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HUB_DECK } from './hub-layout.js';
import { ALPINE_OVERLOOK, CAMPFIRE, CEDAR_WOODS, SUMMIT, TEA_PAVILION, MAPLE_TRAIL, RICE_BRIDGE, isOnMapleBridge, isInVillageCourt, isOnRiverBridge } from './landmark-layout.js';
import { ABURAYA_APPROACH_TRAIL } from './aburaya-layout.js';
import { ITOMORI_TRAIL, SUZUME_BRANCH_TRAIL } from './itomori-layout.js';
import { EAST_COAST_SPUR, CAUSEWAY_APPROACH_SPUR } from './umihara-layout.js';
import { pbrAssetLoader } from './pbr-asset-loader.js';

/**
 * PATH SYSTEM — INTERCONNECTED RURAL PATH NETWORK
 * Implements Section 14 & 48 of TeleTerm Living Open World Master Spec v3.
 * Organic dirt and gravel roads guiding player and NPCs to meaningful destinations:
 * - Main Road: Developer Hub -> Village Plaza -> River Bridge -> Coastal Beach
 * - Scenic Branch: Cherry Blossom Grove -> Hilltop Viewpoint
 * - Agricultural Branch: Rice Country dikes & canal flume
 * - Alpine Summit Trail: Winding ascent to the High Mountain Pass & Overlook
 */
export class PathSystem {
    constructor(scene, terrainSystem) {
        this.scene = scene;
        this.terrainSystem = terrainSystem;
        this.pathCurve = null;
        this.branchCurves = [];
        this.trails = [];
        this.pathMaterials = [];
        this.shaderUniforms = null;
        this._pbrUnsubscribe = null;
        this._pbrBound = new Set();
        this._pbrEnabled = true;
        this.wetness = 0.30;
    }

    setWetness(wetness = 0.30) {
        this.wetness = THREE.MathUtils.clamp(Number.isFinite(wetness) ? wetness : 0.30, 0.0, 1.0);
        if (this.shaderUniforms?.uRainWetness) {
            this.shaderUniforms.uRainWetness.value = this.wetness;
        }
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
        if (sets.gravel_path?.ready) {
            u.tGravelDiff.value = sets.gravel_path.albedo;
            u.tGravelNorm.value = sets.gravel_path.normal;
            this._pbrBound.add('gravel_path');
        }
        if (sets.asphalt_wet?.ready) {
            u.tAsphaltDiff.value = sets.asphalt_wet.albedo;
            u.tAsphaltNorm.value = sets.asphalt_wet.normal;
            u.tAsphaltRough.value = sets.asphalt_wet.roughness;
            this._pbrBound.add('asphalt_wet');
        }
        if (this._pbrEnabled && this._pbrBound.size > 0) {
            u.uPbrReady.value = Math.min(1.0, this._pbrBound.size / 2.0);
        }
    }

    _wirePbrAssetLoader() {
        const keys = ['gravel_path', 'asphalt_wet'];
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

    distanceToEdge(x, z) {
        let nearest = Infinity;
        for (const segment of this.trails) {
            if (x < segment.minX || x > segment.maxX || z < segment.minZ || z > segment.maxZ) continue;
            const dx = x - segment.x;
            const dz = z - segment.z;
            const t = Math.max(0, Math.min(1, (dx * segment.dx + dz * segment.dz) / segment.lengthSq));
            nearest = Math.min(nearest, Math.hypot(dx - t * segment.dx, dz - t * segment.dz) - segment.half);
        }
        return nearest;
    }

    createMainCurve() {
        // 1. Primary Arterial Road: Connects North Village through Hub down to South Beach
        // z: -32 (Village) -> 4.2 (Hub) -> 27 (River Bridge) -> 76 (Beach Pier)
        const mainWaypoints = [
            new THREE.Vector3(0.0, 0, -32),  // Village Plaza entrance
            new THREE.Vector3(1.2, 0, -22),  // Village Square
            new THREE.Vector3(1.8, 0, -14),  // Footbridge turn-off
            new THREE.Vector3(2.4, 0, -5),   // Approaching Cafe
            new THREE.Vector3(2.8, 0, 4.2),  // Hub spawn center
            new THREE.Vector3(3.2, 0, 14),   // South of Hub
            new THREE.Vector3(3.9, 0, 20.81),// River Bridge North Abutment
            new THREE.Vector3(4.0, 0, 27.91),// River Bridge Deck Arch Center
            new THREE.Vector3(4.1, 0, 35.01),// River Bridge South Abutment
            new THREE.Vector3(5.5, 0, 45),   // Approaching coastal dunes
            new THREE.Vector3(8.3, 0, 59),   // Dry sand path
            new THREE.Vector3(10.5, 0, 64),  // Finish the bend before the beach gate
            new THREE.Vector3(10.5, 0, 65),  // Warp landing
            new THREE.Vector3(10.5, 0, 68),  // Between the gate posts
            new THREE.Vector3(10.5, 0, 74.5)   // Pier dock entrance
        ];

        const mainCurvePoints = mainWaypoints.map(pt => {
            let y = this.terrainSystem.getTerrainHeight(pt.x, pt.z) + 0.045;
            // Bridge deck waypoints follow bridge arch elevation
            if (pt.z >= 20.81 && pt.z <= 35.01) {
                const span = 35.01 - 20.81;
                const t = (pt.z - 20.81) / span;
                const archY = Math.sin(t * Math.PI) * 0.68 + 0.24;
                y = archY + 0.045;
            }
            return new THREE.Vector3(pt.x, y, pt.z);
        });

        return new THREE.CatmullRomCurve3(mainCurvePoints);
    }

    build() {
        const pathGroup = new THREE.Group();
        this.pathCurve = this.createMainCurve();

        // 2. Hilltop Overlook & Cherry Grove Branch: Curves gracefully along the western entrance of Developer Hub
        const hillWaypoints = [
            new THREE.Vector3(2.6, 0, -3.0),
            new THREE.Vector3(8.5, 0, -6.5),
            new THREE.Vector3(11.2, 0, -11.5), // West approach to Hub, directly in front of access steps with 3.0m clearance
            new THREE.Vector3(10.8, 0, -17.5), // Sweeps wide and completely clear of NW deck corner (deck at x: 15.75, z: -16.0)
            new THREE.Vector3(14.5, 0, -21.5), // Curves north of Hub deck into hillside Cherry Grove
            new THREE.Vector3(22.0, 0, -23.5),
            new THREE.Vector3(27.5, 0, -26.0),
            new THREE.Vector3(MAPLE_TRAIL[1].x, 0, MAPLE_TRAIL[1].z),
            new THREE.Vector3(31.5, 0, -35.0), // High ridge
            new THREE.Vector3(32.8, 0, ALPINE_OVERLOOK.gravelPad.z + 1.76)  // Smooth approach ending at viewing pad perimeter
        ];

        const hillCurvePoints = hillWaypoints.map(pt => {
            const y = this.terrainSystem.getTerrainHeight(pt.x, pt.z) + 0.045;
            return new THREE.Vector3(pt.x, y, pt.z);
        });
        const hillCurve = new THREE.CatmullRomCurve3(hillCurvePoints);
        this.branchCurves.push(hillCurve);

        const stairsZ = (HUB_DECK.stairs.minZ + HUB_DECK.stairs.maxZ) / 2;
        const approach = new THREE.CatmullRomCurve3([[11.1, -11.6], [12.3, -11.9], [HUB_DECK.stairs.minX + 0.08, stairsZ]]
            .map(([x, z]) => new THREE.Vector3(x, this.terrainSystem.getTerrainHeight(x, z) + 0.042, z)));
        this.branchCurves.push(approach);

        // Approach the south entrance stones, then skirt the fountain on the west.
        const bambooWaypoints = [
            new THREE.Vector3(1.2, 0, -22.0),
            new THREE.Vector3(-8.0, 0, -23.0),
            new THREE.Vector3(-17, 0, -20.65),
            new THREE.Vector3(TEA_PAVILION.x, 0, TEA_PAVILION.z + 4.5),
            new THREE.Vector3(-26.5, 0, -23.4),
            new THREE.Vector3(-26.0, 0, -28.0),
            new THREE.Vector3(-31.0, 0, -33.5),
            new THREE.Vector3(-36.0, 0, -33.7)
        ];
        const bambooCurvePoints = bambooWaypoints.map(pt => {
            const y = this.terrainSystem.getTerrainHeight(pt.x, pt.z) + 0.045;
            return new THREE.Vector3(pt.x, y, pt.z);
        });
        const bambooCurve = new THREE.CatmullRomCurve3(bambooCurvePoints);
        this.bambooCurve = bambooCurve;
        this.branchCurves.push(bambooCurve);

        // 4. Maple Valley Branch follows the dry approach to the footbridge and picnic glade.
        const mapleCurvePoints = MAPLE_TRAIL.slice(1).map(({ x, z }) => {
            const y = this.terrainSystem.getTerrainHeight(x, z) + 0.045;
            return new THREE.Vector3(x, y, z);
        });
        const mapleCurve = new THREE.CatmullRomCurve3(mapleCurvePoints);
        this.branchCurves.push(mapleCurve);

        // 5. Alpine Trail Ascent to Mountain Summit Overlook:
        const alpineWaypoints = [
            new THREE.Vector3(0.0, 0, -32.0),
            new THREE.Vector3(4.5, 0, -40.0),
            new THREE.Vector3(10.0, 0, -48.0),
            new THREE.Vector3(4.0, 0, -54.0),
            new THREE.Vector3(2.0, 0, -58.0),
            new THREE.Vector3(1.5, 0, -62.0),
            new THREE.Vector3(SUMMIT.x, 0, SUMMIT.z)
        ];
        const alpineCurvePoints = alpineWaypoints.map(pt => {
            const y = this.terrainSystem.getTerrainHeight(pt.x, pt.z) + 0.055;
            return new THREE.Vector3(pt.x, y, pt.z);
        });
        const alpineCurve = new THREE.CatmullRomCurve3(alpineCurvePoints);
        this.branchCurves.push(alpineCurve);

        // Texture: Warm sun-baked Japanese rural loam with wheel tracks & fine gravel
        const canvas = document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 512;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#bc9d77';
        ctx.fillRect(0, 0, 512, 512);

        const rutGrad = ctx.createLinearGradient(0, 0, 512, 0);
        rutGrad.addColorStop(0.0, 'rgba(92, 111, 69, 0.68)');
        rutGrad.addColorStop(0.12, 'rgba(171, 145, 109, 0)');
        rutGrad.addColorStop(0.29, 'rgba(105, 78, 54, 0.23)');
        rutGrad.addColorStop(0.50, 'rgba(201, 176, 139, 0.34)');
        rutGrad.addColorStop(0.71, 'rgba(105, 78, 54, 0.23)');
        rutGrad.addColorStop(0.88, 'rgba(171, 145, 109, 0)');
        rutGrad.addColorStop(1.0, 'rgba(92, 111, 69, 0.68)');
        ctx.fillStyle = rutGrad;
        ctx.fillRect(0, 0, 512, 512);

        for (let i = 0; i < 430; i++) {
            ctx.fillStyle = (Math.random() > 0.45) ? 'rgba(92, 67, 45, 0.42)' : 'rgba(235, 215, 185, 0.34)';
            ctx.beginPath();
            ctx.arc(Math.random() * 512, Math.random() * 512, 0.6 + Math.random() * 2.0, 0, Math.PI * 2);
            ctx.fill();
        }

        const tex = new THREE.CanvasTexture(canvas);
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.anisotropy = 8;
        tex.colorSpace = THREE.SRGBColorSpace;

        const flatNormalPixels = new Uint8Array([
            128, 128, 255, 255, 128, 128, 255, 255,
            128, 128, 255, 255, 128, 128, 255, 255
        ]);
        const flatNormalTex = new THREE.DataTexture(flatNormalPixels, 2, 2);
        flatNormalTex.colorSpace = THREE.NoColorSpace;
        flatNormalTex.wrapS = flatNormalTex.wrapT = THREE.RepeatWrapping;
        flatNormalTex.needsUpdate = true;

        const flatRoughPixels = new Uint8Array([
            224, 224, 224, 255, 224, 224, 224, 255,
            224, 224, 224, 255, 224, 224, 224, 255
        ]);
        const flatRoughTex = new THREE.DataTexture(flatRoughPixels, 2, 2);
        flatRoughTex.colorSpace = THREE.NoColorSpace;
        flatRoughTex.wrapS = flatRoughTex.wrapT = THREE.RepeatWrapping;
        flatRoughTex.needsUpdate = true;

        const pathUniforms = {
            uPbrReady: { value: 0.0 },
            uPbrBlend: { value: 0.72 },
            uRainWetness: { value: this.wetness },
            tGravelDiff: { value: tex },
            tGravelNorm: { value: flatNormalTex },
            tAsphaltDiff: { value: tex },
            tAsphaltNorm: { value: flatNormalTex },
            tAsphaltRough: { value: flatRoughTex }
        };
        this.shaderUniforms = pathUniforms;

        const pathMat = new THREE.MeshStandardMaterial({
            map: tex,
            normalMap: flatNormalTex,
            normalScale: new THREE.Vector2(0.55, 0.55),
            roughness: 0.90,
            metalness: 0.02,
            side: THREE.DoubleSide,
            polygonOffset: true,
            // A large slope bias draws the path over tyres and shoes at low camera angles.
            polygonOffsetFactor: -0.25,
            polygonOffsetUnits: -1
        });
        pathMat.name = 'RuralPathPbrMaterial';
        pathMat.customProgramCacheKey = () => 'teleterm-path-pbr-v1';
        pathMat.onBeforeCompile = (shader) => {
            Object.assign(shader.uniforms, pathUniforms);

            shader.vertexShader = shader.vertexShader.replace(
                '#include <common>',
                `#include <common>
                 varying vec3 vPathWorldPos;`
            );
            shader.vertexShader = shader.vertexShader.replace(
                '#include <worldpos_vertex>',
                `#include <worldpos_vertex>
                 vPathWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
            );

            shader.fragmentShader = shader.fragmentShader.replace(
                '#include <common>',
                `#include <common>
                 varying vec3 vPathWorldPos;
                 uniform float uPbrReady;
                 uniform float uPbrBlend;
                 uniform float uRainWetness;
                 uniform sampler2D tGravelDiff;
                 uniform sampler2D tGravelNorm;
                 uniform sampler2D tAsphaltDiff;
                 uniform sampler2D tAsphaltNorm;
                 uniform sampler2D tAsphaltRough;`
            );

            shader.fragmentShader = shader.fragmentShader.replace(
                '#include <map_fragment>',
                `#include <map_fragment>
                 // Determine weathered arterial asphalt vs countryside gravel blend
                 float arterialZ = (1.0 - smoothstep(34.0, 44.0, vPathWorldPos.z))
                                 * smoothstep(-34.0, -24.0, vPathWorldPos.z);
                 float arterialX = 1.0 - smoothstep(8.5, 16.5, abs(vPathWorldPos.x - 2.4));
                 float centerTrack = 1.0 - smoothstep(0.28, 0.48, abs(vMapUv.x - 0.5));
                 float wearNoise = 0.5 + 0.5 * sin(vPathWorldPos.x * 0.37 + sin(vPathWorldPos.z * 0.29) * 1.8);
                 float asphaltMask = clamp(arterialZ * arterialX * centerTrack * mix(0.42, 0.86, wearNoise), 0.0, 1.0);

                 // Organic puddle distribution concentrated in wheel ruts & shallow depressions
                 float rutL = 1.0 - smoothstep(0.02, 0.16, abs(vMapUv.x - 0.29));
                 float rutR = 1.0 - smoothstep(0.02, 0.16, abs(vMapUv.x - 0.71));
                 float rutBias = max(rutL, rutR);
                 float pNoiseA = 0.5 + 0.5 * sin(vPathWorldPos.x * 0.41 + vPathWorldPos.z * 0.33 + sin(vPathWorldPos.z * 0.73) * 1.5);
                 float pNoiseB = 0.5 + 0.5 * cos(vPathWorldPos.x * 0.92 - vPathWorldPos.z * 0.81);
                 float puddleField = pNoiseA * 0.65 + pNoiseB * 0.35 + rutBias * 0.26;
                 float coastalDryMask = 1.0 - smoothstep(46.0, 56.0, vPathWorldPos.z);
                 float puddleMask = smoothstep(0.76 - uRainWetness * 0.28, 0.92 - uRainWetness * 0.22, puddleField)
                                  * smoothstep(0.05, 0.25, uRainWetness) * coastalDryMask;
                 float dampRim = smoothstep(0.64 - uRainWetness * 0.26, 0.84 - uRainWetness * 0.22, puddleField)
                               * smoothstep(0.05, 0.25, uRainWetness) * coastalDryMask;

                 if (uPbrReady > 0.01) {
                     vec2 worldUv = vPathWorldPos.xz * 0.34;
                     vec3 gravelCol = texture2D(tGravelDiff, worldUv).rgb;
                     vec3 asphaltCol = texture2D(tAsphaltDiff, worldUv * 0.82).rgb;
                     vec3 blendedPbr = mix(gravelCol, asphaltCol * vec3(1.12, 1.10, 1.08), asphaltMask);
                     // Preserve rural warm shoulder feathering from base Canvas2D map
                     float shoulderFade = 1.0 - smoothstep(0.36, 0.49, abs(vMapUv.x - 0.5));
                     vec3 pbrPath = mix(diffuseColor.rgb * 0.92, mix(diffuseColor.rgb * 0.6 + blendedPbr * 0.55, blendedPbr * 1.05, 0.58), shoulderFade);
                     diffuseColor.rgb = mix(diffuseColor.rgb, pbrPath, uPbrReady * uPbrBlend);
                 }
                 // Capillary darkening of damp rims & rainwater puddles
                 diffuseColor.rgb *= mix(1.0, 0.74, dampRim * 0.55);
                 diffuseColor.rgb *= mix(1.0, 0.62, puddleMask * 0.75);`
            );

            shader.fragmentShader = shader.fragmentShader.replace(
                '#include <roughnessmap_fragment>',
                `#include <roughnessmap_fragment>
                 if (uPbrReady > 0.01) {
                     float asphaltRough = texture2D(tAsphaltRough, vPathWorldPos.xz * 0.28).r;
                     float dryPathRough = mix(0.88, clamp(asphaltRough * 0.95 + 0.08, 0.46, 0.92), asphaltMask);
                     roughnessFactor = mix(roughnessFactor, dryPathRough, uPbrReady * 0.82);
                 }
                 roughnessFactor = mix(roughnessFactor, 0.50, dampRim * 0.65);
                 roughnessFactor = mix(roughnessFactor, 0.30, puddleMask * 0.92);`
            );

            shader.fragmentShader = shader.fragmentShader.replace(
                '#include <normal_fragment_maps>',
                `#include <normal_fragment_maps>
                 if (uPbrReady > 0.01) {
                     vec2 nUv = vPathWorldPos.xz * 0.34;
                     vec3 gNorm = texture2D(tGravelNorm, nUv).xyz * 2.0 - 1.0;
                     vec3 aNorm = texture2D(tAsphaltNorm, nUv * 0.82).xyz * 2.0 - 1.0;
                     vec3 pathN = mix(gNorm, aNorm, asphaltMask);
                     float nWeight = uPbrReady * mix(0.70, 0.55, asphaltMask) * (1.0 - puddleMask * 0.92);
                     pathN.xy *= nWeight;
                     pathN.z = max(0.30, pathN.z);
                     normal = normalize(tbn * normalize(pathN));
                 }`
            );
        };
        this.pathMaterials.push(pathMat);
        this._wirePbrAssetLoader();

        // Generate Ribbon Mesh for Main Path (retains vertex colors for coastal sand blending)
        const mainMesh = this.generateRibbonMesh(this.pathCurve, 120, 2.6, pathMat);
        pathGroup.name = 'RuralPathNetwork';
        pathGroup.add(mainMesh);

        // Pool all shared-pathMat static ribbons + hilltop viewing pad into 1 single merged draw call
        const mergedPathGeos = [];
        const addSharedPathMesh = (mesh) => {
            const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
            for (const attr of Object.keys(g.attributes)) {
                if (attr !== 'position' && attr !== 'normal' && attr !== 'uv') {
                    g.deleteAttribute(attr);
                }
            }
            mergedPathGeos.push(g);
            mesh.geometry.dispose();
        };

        // Generate Ribbon Mesh for Hilltop Branch (feathered round endcap at viewing pad)
        addSharedPathMesh(this.generateRibbonMesh(hillCurve, 60, 2.2, pathMat, true));
        addSharedPathMesh(this.generateRibbonMesh(approach, 12, 2.12, pathMat, true));

        // Generate Ribbon Mesh for Bamboo Forest Branch
        addSharedPathMesh(this.generateRibbonMesh(bambooCurve, 45, 2.0, pathMat, true));

        // Generate Ribbon Mesh for Maple Valley Branch
        addSharedPathMesh(this.generateRibbonMesh(mapleCurve, 35, 1.8, pathMat, true, 4.2));

        // Generate Ribbon Mesh for Alpine Ascent Branch
        addSharedPathMesh(this.generateRibbonMesh(alpineCurve, 50, 2.0, pathMat, true));

        const links = [
            // Walk from the shopfronts along the north edge of the square to Hanami Lane.
            [[-5.9, -26.2], [-5.9, -24.8], [-5.3, -23]],
            [[6.5, -26.4], [6.5, -24.8], [5.9, -23.6], [4.7, -23.3]],
            [[6.2, -24], [7.7, -22.3], [10.3, -20.7], [12.7, -20.3]],
            [[-26, -28], [-26.9, -34], [-26.2, -40], [CEDAR_WOODS.x, CEDAR_WOODS.z], [-25, -55], [-24, -60]],
            [[2.56, 1], [-1, 0.4], [-5, 2], [-8, RICE_BRIDGE.z], [RICE_BRIDGE.x + RICE_BRIDGE.span / 2, RICE_BRIDGE.z]],
            [[3.2, 14], [6, 15.5], [9, 15.6], [11.5, 16.55], [CAMPFIRE.x - 1.1, CAMPFIRE.z - 1.25]]
        ];
        for (const link of links) {
            const branch = new THREE.CatmullRomCurve3(link.map(([x, z]) =>
                new THREE.Vector3(x, this.terrainSystem.getTerrainHeight(x, z), z)));
            this.branchCurves.push(branch);
            const [endX, endZ] = link[link.length - 1];
            const endsAtBridge = endX === RICE_BRIDGE.x + RICE_BRIDGE.span / 2 && endZ === RICE_BRIDGE.z;
            addSharedPathMesh(this.generateRibbonMesh(branch, 24, 1.65, pathMat, !endsAtBridge));
        }

        // Expansion ring dirt/stone trails connecting core Valley to Aburaya, Itomori, Suzume & Umihara
        const expansionTrails = [
            { waypoints: ABURAYA_APPROACH_TRAIL, segments: 24, width: 2.0, roundEnd: true },
            { waypoints: ITOMORI_TRAIL, segments: 48, width: 2.1, roundEnd: true },
            { waypoints: SUZUME_BRANCH_TRAIL, segments: 14, width: 1.65, roundEnd: true },
            { waypoints: EAST_COAST_SPUR, segments: 40, width: 1.9, roundEnd: true },
            { waypoints: CAUSEWAY_APPROACH_SPUR, segments: 18, width: 2.0, roundEnd: true }
        ];
        for (const spec of expansionTrails) {
            const branch = new THREE.CatmullRomCurve3(spec.waypoints.map(([x, z]) =>
                new THREE.Vector3(x, this.terrainSystem.getTerrainHeight(x, z) + 0.042, z)));
            this.branchCurves.push(branch);
            addSharedPathMesh(this.generateRibbonMesh(branch, spec.segments, spec.width, pathMat, spec.roundEnd));
        }

        // Generate Round Level Gravel Viewing Pad before the bench
        const pad = ALPINE_OVERLOOK.gravelPad;
        addSharedPathMesh(this.buildHilltopViewingPad(pad.x, pad.z, pad.radius, pathMat));

        if (mergedPathGeos.length > 0) {
            const mergedGeo = mergeGeometries(mergedPathGeos, false);
            for (const g of mergedPathGeos) g.dispose();
            const mergedMesh = new THREE.Mesh(mergedGeo, pathMat);
            mergedMesh.name = 'RuralPathMergedBranches';
            mergedMesh.receiveShadow = true;
            mergedMesh.renderOrder = 2;
            mergedMesh.matrixAutoUpdate = false;
            mergedMesh.updateMatrix();
            pathGroup.add(mergedMesh);
        }

        this.scene.add(pathGroup);
    }

    buildHilltopViewingPad(padX, padZ, radius, mat) {
        const segments = 32;
        const rings = 4;
        const geo = new THREE.BufferGeometry();
        const positions = [];
        const uvs = [];
        const normals = [];
        const indices = [];

        // Center vertex
        const lift = ALPINE_OVERLOOK.gravelPad.lift;
        const centerY = this.terrainSystem.getTerrainHeight(padX, padZ) + lift;
        positions.push(padX, centerY, padZ);
        uvs.push(0.5, 0.5);
        normals.push(0, 1, 0);

        for (let r = 1; r <= rings; r++) {
            const rad = (r / rings) * radius;
            for (let s = 0; s < segments; s++) {
                const theta = (s / segments) * Math.PI * 2;
                const px = padX + Math.cos(theta) * rad;
                const pz = padZ + Math.sin(theta) * rad;
                const py = this.terrainSystem.getTerrainHeight(px, pz) + lift;
                positions.push(px, py, pz);
                uvs.push(0.5 + Math.cos(theta) * (r / rings) * 0.5, 0.5 + Math.sin(theta) * (r / rings) * 0.5);
                normals.push(0, 1, 0);
            }
        }

        // Indices for innermost ring from center
        for (let s = 0; s < segments; s++) {
            const next = (s + 1) % segments;
            indices.push(0, 1 + s, 1 + next);
        }

        // Indices for outer concentric rings
        for (let r = 1; r < rings; r++) {
            const innerStart = 1 + (r - 1) * segments;
            const outerStart = 1 + r * segments;
            for (let s = 0; s < segments; s++) {
                const next = (s + 1) % segments;
                const i0 = innerStart + s;
                const i1 = innerStart + next;
                const o0 = outerStart + s;
                const o1 = outerStart + next;
                indices.push(i0, o0, i1);
                indices.push(i1, o0, o1);
            }
        }

        geo.setIndex(indices);
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
        geo.computeVertexNormals();

        const padMesh = new THREE.Mesh(geo, mat);
        padMesh.renderOrder = 2;
        padMesh.receiveShadow = true;
        return padMesh;
    }

    generateRibbonMesh(curve, segments, width, mat, roundEnd = false, overlap = 1.35) {
        const length = curve.getLength();
        const slope = Math.abs(curve.getPoint(1).y - curve.getPoint(0).y) > 1;
        const steps = Math.max(segments, Math.ceil(length / (slope ? 0.21 : 0.4)));
        const slices = slope ? 10 : 6;
        const positions = [], uvs = [], indices = [], colors = [];
        let prev;
        for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            // Fade out the green shoulder where another dirt road runs underneath.
            const junction = curve === this.pathCurve ? 0 : 1 - THREE.MathUtils.smoothstep(t * length, overlap, overlap + 1.55);
            const pt = curve.getPointAt(t);
            const tangent = curve.getTangentAt(t);
            const lateral = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
            // Feather unpaved approaches into grass, retaining square joints at steps and bridges.
            const end = roundEnd ? Math.max(0, 1 - (1 - t) * length / width) : 0;
            const half = (width / 2 + 0.045 * Math.sin(pt.x * 3 + pt.z * 2.8))
                * Math.sqrt(1 - .99 * end * end)
                * (overlap > 2 ? .04 + .96 * THREE.MathUtils.smoothstep(t * length, 0, 1.25) : 1);
            if (prev) {
                const dx = pt.x - prev.x, dz = pt.z - prev.z;
                const pad = half + 2;
                this.trails.push({
                    x: prev.x, z: prev.z, dx, dz, lengthSq: Math.max(1e-8, dx * dx + dz * dz), half,
                    minX: Math.min(prev.x, pt.x) - pad, maxX: Math.max(prev.x, pt.x) + pad,
                    minZ: Math.min(prev.z, pt.z) - pad, maxZ: Math.max(prev.z, pt.z) + pad
                });
            }
            prev = pt;
            for (let j = 0; j <= slices; j++) {
                const u = j / slices;
                const offset = (1 - 2 * u) * half;
                const x = pt.x + lateral.x * offset, z = pt.z + lateral.z * offset;
                const b = positions.length / 3;
                positions.push(x, this.terrainSystem.getTerrainHeight(x, z) + .022 + .012 * junction - .035 * end ** 4, z);
                if (curve === this.pathCurve) {
                    const sand = THREE.MathUtils.smoothstep(z, 45, 70);
                    const edge = Math.abs(2 * u - 1) ** 5;
                    colors.push(1 + sand * (.32 + edge * 1.04), 1 + sand * (.39 + edge * .28), 1 + sand * (.52 + edge * .62));
                }
                uvs.push(.5 + (u - .5) * (1 - .5 * junction), length * t / 3.25);
                if (!i || !j) continue;
                const a = b - slices - 2;
                const cx = (x + positions[a * 3]) / 2, cz = (z + positions[a * 3 + 2]) / 2;
                if (isInVillageCourt(cx, cz) || isOnRiverBridge(cx, cz) || isOnMapleBridge(cx, cz)) continue;
                indices.push(a, b - 1, a + 1, a + 1, b - 1, b);
            }
        }
        const geo = new THREE.BufferGeometry();
        geo.setIndex(indices);
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geo.computeVertexNormals();
        if (colors.length) {
            geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
            mat = mat.clone();
            mat.vertexColors = true;
            this.pathMaterials.push(mat);
        }
        const mesh = new THREE.Mesh(geo, mat);
        mesh.receiveShadow = true;
        mesh.renderOrder = 2;
        return mesh;
    }
}
