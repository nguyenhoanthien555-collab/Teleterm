import { bakeLandscapeTint } from './landscape-tint.js?v=2';
import * as THREE from 'three';
import { AtmosphereSystem } from './atmosphere-system.js?v=47';
import { TimeOfDaySystem } from './time-of-day-system.js?v=47';
import { MountainSystem } from './mountain-system.js?v=37';
import { TerrainSystem } from './terrain-system.js?v=47';
import { WaterSystem } from './water-system.js?v=47';
import { RiceFieldSystem } from './rice-field-system.js?v=47';
import { RiverSystem } from './river-system.js?v=47';
import { BeachSystem } from './beach-system.js?v=47';
import { HUB_DECK } from './hub-layout.js';
import { PathSystem } from './path-system.js?v=38';
import { TreeSystem } from './tree-system.js?v=47';
import { BambooForestSystem } from './bamboo-forest-system.js?v=47';
import { MapleForestSystem } from './maple-forest-system.js?v=47';
import { PineForestSystem } from './pine-forest-system.js?v=47';
import { VegetationSystem } from './vegetation-system.js?v=47';
import { LandmarksSystem } from './landmarks-system.js?v=47';
import { WeatherSystem } from './weather-system.js?v=36';
import { WorldRegionSystem } from './world-region-system.js?v=37';
import { TerrainStreamManager } from './terrain-streaming.js?v=36';
import { AmbientWorldAudioSystem } from './ambient-world-audio.js?v=36';
import { ZenPondSystem } from './zen-pond-system.js?v=47';
import { WildlifeSystem } from './wildlife-system.js?v=37';
import { ToriiWarpSystem } from './torii-warp-system.js?v=42';
import { BambooOnsenSystem } from './bamboo-onsen-system.js?v=47';
import { CampfireSocialSystem } from './campfire-social-system.js?v=42';
import { ModularDeskDecorSystem } from './modular-desk-decor-system.js?v=42';
import { worldContext } from './world-context.js?v=36';
import { ValleyLightPool } from './valley-light-pool.js';
import { AburayaSystem } from './aburaya-system.js';
import { ItomoriSystem } from './itomori-system.js';
import { UmiharaRailwaySystem } from './umihara-railway-system.js';
import { ExpansionBiomeSystem } from './expansion-biome-system.js';

const DYNAMIC_EXPANSION_NAMES = /^(AburayaNoren|AburayaSteam|AburayaTimber_Halos|AburayaCreek|AburayaWaterfall|ItomoriCalderaLake|GoshinbokuShrine_Halos|GoshinbokuPrayerMotes|GoshinbokuGodRays|GoshinbokuCanopy_Needles|WisteriaBlossomRacemes|WisteriaRainPond|TwilightSeaTrain|TwilightTrain_Glass|Enoden305Train|EnodenTrain_Solid|EnodenTrain_Light|FumikiriBarriers|FumikiriLamps|SixthStation_Halo|SuzumeGatePortal|SuzumeGateWater|SuzumeGateGodRays|WeatheringGateMotes|ExpansionSusuki|ExpansionMist)$/;
const FAR_UPDATE_CULL_DIST_SQ = 115 * 115;
const CORE_SHADOW_DIST_SQ = 45 * 45;
const UMIHARA_FAR_STEP_FRAMES = 8;

/**
 * WORLD COMPOSITION ORCHESTRATOR (MASTER SPEC V3 ENGINE)
 * Coordinates all environmental systems into an explorable, living anime metaverse.
 */
export class WorldComposition {
    constructor(scene) {
        this.scene = scene;

        // Subsystems
        this.timeOfDay = new TimeOfDaySystem(scene);
        this.timeOfDaySystem = this.timeOfDay;
        this.atmosphere = new AtmosphereSystem(scene);
        this.atmosphereSystem = this.atmosphere;
        this.terrain = new TerrainSystem(scene);
        this.terrainSystem = this.terrain;
        this.mountains = new MountainSystem(scene, this.terrain);
        this.mountainSystem = this.mountains;
        this.water = new WaterSystem(scene);
        this.waterSystem = this.water;
        this.riceFields = new RiceFieldSystem(scene, this.water, this.terrain);
        this.riceFieldSystem = this.riceFields;
        this.river = new RiverSystem(scene, this.terrain, this.water);
        this.riverSystem = this.river;
        this.beach = new BeachSystem(scene, this.terrain, this.water);
        this.beachSystem = this.beach;
        this.path = new PathSystem(scene, this.terrain);
        this.pathSystem = this.path;
        this.trees = new TreeSystem(scene, this.terrain);
        this.treeSystem = this.trees;
        this.bambooForest = new BambooForestSystem(scene, this.terrain);
        this.mapleForest = new MapleForestSystem(scene, this.terrain, this.water);
        this.pineForest = new PineForestSystem(scene, this.terrain);
        this.landmarks = new LandmarksSystem(scene, this.terrain);
        this.landmarksSystem = this.landmarks;
        this.weather = new WeatherSystem(scene);
        this.weatherSystem = this.weather;
        this.regions = new WorldRegionSystem();
        this.streaming = new TerrainStreamManager();
        this.ambientAudio = new AmbientWorldAudioSystem();
        this.zenPond = new ZenPondSystem(scene, this.terrain, this.water);
        this.wildlife = new WildlifeSystem(scene, this.terrain, this.ambientAudio);
        this.toriiWarp = new ToriiWarpSystem(scene, this.terrain, {
            onToast: (msg, type) => window.openWorld3D?.onToast?.(msg, type),
            onWarp: ({ x, z }) => window.openWorld3D?.teleportPlayer(x, z)
        });
        this.toriiWarpSystem = this.toriiWarp;
        this.bambooOnsen = new BambooOnsenSystem(scene, this.terrain, {
            onToast: (msg, type) => window.openWorld3D?.onToast?.(msg, type),
            onReward: (reward) => {
                if (window.openWorld3D?.addXp && reward.xp) {
                    window.openWorld3D.addXp(reward.xp, reward.reason);
                }
            }
        });
        this.bambooOnsenSystem = this.bambooOnsen;
        this.campfireSocial = new CampfireSocialSystem(scene, this.terrain, this.landmarks?.interactionManager, {
            onToast: (msg, type) => window.openWorld3D?.onToast?.(msg, type),
            onReward: (reward) => {
                if (window.openWorld3D?.addXp && reward.xp) {
                    window.openWorld3D.addXp(reward.xp, reward.reason);
                }
            }
        });
        this.campfireSocialSystem = this.campfireSocial;
        this.deskDecor = new ModularDeskDecorSystem(scene, {
            onToast: (msg, type) => window.openWorld3D?.onToast?.(msg, type),
            onReward: (reward) => {
                if (window.openWorld3D?.addXp && reward.xp) {
                    window.openWorld3D.addXp(reward.xp, reward.reason);
                }
            }
        });
        this.deskDecorSystem = this.deskDecor;
        this.aburaya = null;
        this.itomori = null;
        this.umihara = null;
        this.expansionBiome = null;
        this.collisionSystem = null;
        this.vegetation = null;
        this._expansionVisLayers = [];
        this._lastExpansionVisPos = new THREE.Vector3(Infinity, 0, Infinity);
        this._umiharaFarFrames = 0;
        this._umiharaFarDt = 0;

        worldContext.bind(this);

        if (typeof window !== 'undefined') {
            window.timeOfDaySystem = this.timeOfDay;
        }

        // Ambient Drifting Sakura Petals
        this.petals = null;
        this.startTime = performance.now();
    }

    buildAll() {
        // Pass 01: Atmosphere, Lighting & Depth Fog
        this.atmosphere.build();

        // Pass 02: Alpine Mountain Backdrop
        this.mountains.build();

        // Pass 03: Continuous Organic Topography
        this.terrain.build();

        // Pass 04: Terraced Rice Paddies & Concrete Drainage Flumes
        this.riceFields.build();

        // Pass 05: Meandering River Valley, Arched Bridge & Stepping Stones
        this.river.build();

        // Pass 05b: Zen Koi Pond, Cascading Waterfall & Water Lilies
        if (this.zenPond) this.zenPond.build();

        // Pass 06: Coastal Beach Dunes, Wet Sand & Wooden Fishing Pier
        this.beach.build();

        // Pass 07: Interconnected Country Road & Hilltop Trail Network
        this.path.build();

        // Pass 08: Blooming Cherry Blossom Avenue & Hillside Canopies
        this.trees.build(this.path);

        // Pass 08b: Bamboo Meditation Forest (Northwest: 120+ Instanced bamboo & falling leaves)
        this.bambooForest.build(this.path);

        // Pass 08bb: Arashiyama Onsen Retreat (Northwest: Hot spring basin, Taiko-bashi, steam particles, tray)
        if (this.bambooOnsen) this.bambooOnsen.build();

        // Pass 08bbb: Lakeside Campfire Social & Synchronized Lofi Radio (North river terrace)
        if (this.campfireSocial) {
            if (!this.campfireSocial.interactionManager && window.openWorld3D?.interactionManager) {
                this.campfireSocial.interactionManager = window.openWorld3D.interactionManager;
            }
            this.campfireSocial.build();
        }

        // Pass 08c: Autumn Maple Valley (Northeast: 80+ Instanced maples, stream & falling leaves)
        this.mapleForest.build(this.path);

        // Pass 08d: Alpine Pine Woods & Mountain Trail (Far North: 70+ Instanced conical pines & rocks)
        this.pineForest.build(this.path);

        // Pass 09: Delicate Wildflowers & Organic Grass Tufts
        this.vegetation = new VegetationSystem(this.scene, this.terrain, this.path);
        this.vegetation.build();

        // Pass 10: Environmental Landmarks: Hub Co-working Deck, Notice Board, Vending Machine, Telescope
        this.landmarks.build();

        // Pass 10b: Modular Desk Decor & Personal Focus Zones (Hub coding desks)
        if (this.deskDecor) {
            this.deskDecor.build();
        }

        // Pass 11: Drifting Sakura Petals Simulation
        this.buildFloatingPetals();

        // Pass 11b: Living Wildlife Ecosystem (Flocking Birds, Perching Birds & Diurnal Insects)
        if (this.wildlife) this.wildlife.build();

        // Pass 11c: Seamless Expansion Ring Landmarks (Aburaya Sanctuary, Itomori Crater, Umihara Sea Railway)
        this.aburaya = new AburayaSystem(this.scene, this.collisionSystem);
        this.itomori = new ItomoriSystem(this.scene, this.collisionSystem);
        this.umihara = new UmiharaRailwaySystem(this.scene, this.collisionSystem || { terrain: this.terrain });
        this.expansionBiome = new ExpansionBiomeSystem(this.scene, this.terrain);
        if (this.collisionSystem) {
            this.attachCollisionSystem(this.collisionSystem);
        }
        this._tagDynamicExpansionMeshes();
        this._setupExpansionVisibilityLayers();

        // Pass 12: Hook World Weather to Verification Engine state
        if (typeof window !== 'undefined') {
            window.addEventListener('teleterm:verification-status', (e) => {
                if (e.detail?.status) this.setVerificationStatus(e.detail.status);
            });
            window.teletermSetVerificationStatus = (status) => this.setVerificationStatus(status);

            // Public multiplayer hosts do not run a private ADE workspace.
            if (!document.body.classList.contains('game-only')) {
                fetch('/api/ade/verify/last')
                    .then(r => r.json())
                    .then(data => {
                        if (data.success && data.result?.status) {
                            this.setVerificationStatus(data.result.status);
                        }
                    })
                    .catch(() => {});
            }
        }

        // Pass 13: GPU Offload & Static Matrix Freeze (Zero CPU matrix recomputation bottleneck)
        this.terrain.landscapeTint = bakeLandscapeTint(this);
        this.localLights = new ValleyLightPool(this.scene);
        this.optimizeStaticMeshesForGpu();
    }

    optimizeStaticMeshesForGpu() {
        this.details = [];
        this.lastDetailView = new THREE.Vector3(Infinity, 0, Infinity);
        this.scene.updateMatrixWorld(true);
        let frozenMeshes = 0;
        let frozenGroups = 0;
        let instancedOptimized = 0;
        let prunedShadowCasters = 0;
        const tmpWorldSphere = new THREE.Sphere();

        const optimize = obj => {
            const isDynamic = obj.userData?.isDynamic || obj.userData?.isAvatar || obj.userData?.isNpc ||
                (obj.name && DYNAMIC_EXPANSION_NAMES.test(obj.name));
            if (isDynamic || obj.isCamera || obj.isLight) return;

            // 1. Static Matrix Freeze across all static meshes, groups and Object3D
            if (obj.matrixAutoUpdate) {
                obj.updateMatrix();
                obj.matrixAutoUpdate = false;
                if (obj.isMesh) frozenMeshes++;
                else frozenGroups++;
            }

            // 2. Hardware VRAM Caching for InstancedMeshes
            if (obj.isInstancedMesh && obj.frustumCulled && obj.instanceMatrix.usage === THREE.StaticDrawUsage) {
                if (!obj.boundingSphere) obj.computeBoundingSphere();
                instancedOptimized++;

                // Instanced foliage/grass/flowers receive shadows but do not cast
                if (obj.castShadow && !obj.userData?.mustCastShadow) {
                    obj.castShadow = false;
                    obj.receiveShadow = true;
                    prunedShadowCasters++;
                }
            }

            // 3. Selective Shadow Pruning for tiny static sub-props & distant non-hero meshes
            if (obj.isMesh && obj.castShadow && !obj.isInstancedMesh) {
                if (obj.geometry) {
                    if (!obj.geometry.boundingSphere) {
                        obj.geometry.computeBoundingSphere();
                    }
                    const bs = obj.geometry.boundingSphere;
                    if (bs && !obj.userData?.mustCastShadow) {
                        tmpWorldSphere.copy(bs).applyMatrix4(obj.matrixWorld);
                        const distSqFromCore = tmpWorldSphere.center.x * tmpWorldSphere.center.x + tmpWorldSphere.center.z * tmpWorldSphere.center.z;
                        // Prune small props < 0.35m radius and distant non-hero meshes > 45m from core center
                        if (bs.radius < 0.35 || distSqFromCore > CORE_SHADOW_DIST_SQ) {
                            obj.castShadow = false;
                            prunedShadowCasters++;
                        }
                    }
                }
            }
            // Restrict distance culling to static opaque leaves. Keep silhouettes,
            // animated parts, lights, text and interaction markers at all ranges.
            if (obj.visible && obj.isMesh && !obj.children.length && !obj.isInstancedMesh && !obj.isSkinnedMesh &&
                !obj.name && obj.material?.isMeshStandardMaterial && !obj.material.transparent &&
                !obj.material.emissive?.getHex() && !obj.userData?.mustCastShadow) {
                if (!obj.geometry.boundingSphere) obj.geometry.computeBoundingSphere();
                const sphere = obj.geometry.boundingSphere.clone().applyMatrix4(obj.matrixWorld);
                if (sphere.radius < 1.25) {
                    const range = 16 + sphere.radius * 18;
                    this.details.push({ mesh: obj, center: sphere.center, nearSq: range ** 2, farSq: (range + 3) ** 2 });
                }
            }
            for (const child of obj.children) optimize(child);
        };
        for (const child of this.scene.children) optimize(child);
        // The world root stays at the origin. Re-composing it every pass
        // forces even frozen descendants to multiply their world matrices.
        // Dynamic branches retain their own matrixAutoUpdate setting.
        this.scene.updateMatrix();
        this.scene.matrixAutoUpdate = false;
        this.scene.updateMatrixWorld(true);

        console.log(`[GPU Optimization] Matrix frozen: ${frozenMeshes} meshes, ${frozenGroups} groups. Instanced cached: ${instancedOptimized}. Pruned shadow casters: ${prunedShadowCasters}.`);
    }

    attachCollisionSystem(collisionSystem) {
        if (!collisionSystem) return;
        this.collision = collisionSystem;
        this.collisionSystem = collisionSystem;
        if (this.umihara) this.umihara.collisionSystem = collisionSystem;
        this.aburaya?.registerColliders?.(collisionSystem);
        this.itomori?.registerColliders?.(collisionSystem);
        this.umihara?.registerColliders?.(collisionSystem);
    }

    _tagDynamicExpansionMeshes() {
        const dynamicObjects = [
            this.aburaya?.norenMesh,
            this.aburaya?.steamPoints,
            this.aburaya?.haloPoints,
            this.itomori?.motePoints,
            this.itomori?.haloPoints,
            this.umihara?.trainGroup,
            this.umihara?.enodenGroup,
            this.umihara?.enodenLightMesh,
            this.umihara?.barrierInstanced,
            this.umihara?.lampInstanced,
            this.umihara?.stationHaloPoints
        ];
        for (const obj of dynamicObjects) {
            if (!obj) continue;
            obj.userData ||= {};
            obj.userData.isDynamic = true;
        }
    }

    _setupExpansionVisibilityLayers() {
        this._expansionVisLayers = [];
        this._suzumeVisBound = false;
        this._weatheringVisBound = false;
        const addLayer = (obj, x, z, showDist, hideDist = showDist + 8) => {
            if (!obj) return;
            this._expansionVisLayers.push({ obj, x, z, showSq: showDist * showDist, hideSq: hideDist * hideDist });
        };
        this._addExpansionVisLayer = addLayer;

        // Keep iconic distant silhouettes visible from Hub while culling secondary & far detail layers
        // so Hub follow-cam draw calls remain safely <= 360.
        if (this.aburaya?.group) {
            for (const name of ['AburayaTimber_Halos', 'AburayaNoren', 'AburayaCreek', 'AburayaSteam', 'AburayaWaterfall']) {
                addLayer(this.aburaya.group.getObjectByName(name), -84, -46, 72, 80);
            }
        }
        if (this.itomori?.group) {
            addLayer(this.itomori.group.getObjectByName('SugaStairsStone_Solid'), 94.5, -94.5, 84, 92);
            addLayer(this.itomori.group.getObjectByName('SugaStairsRails_Solid'), 94.5, -94.5, 80, 88);
            addLayer(this.itomori.group.getObjectByName('ItomoriRimTimber_Solid'), 104.3, -104.3, 88, 96);
            for (const name of [
                'ItomoriCauseway_Solid',
                'ItomoriCalderaLake',
                'GoshinbokuShrine_Solid',
                'GoshinbokuShrine_Light',
                'GoshinbokuShrine_Halos',
                'GoshinbokuPrayerMotes'
            ]) {
                addLayer(this.itomori.group.getObjectByName(name), 125, -130, 88, 96);
            }
            addLayer(this.itomori.group.getObjectByName('GoshinbokuCanopy_Needles'), 125, -130, 96, 106);
        }
        if (this.umihara?.group) {
            addLayer(this.umihara.group.getObjectByName('KamakuraFumikiri'), 34, 56, 50, 56);
            addLayer(this.umihara.group.getObjectByName('UmiharaTracks_Solid'), 34, 116.5, 82, 90);
            addLayer(this.umihara.group.getObjectByName('UmiharaCatenary_Solid'), 34, 116.5, 86, 94);
            addLayer(this.umihara.group.getObjectByName('SixthStationPlatform'), 34, 112.5, 90, 98);
            addLayer(this.umihara.group.getObjectByName('SixthStation_Sign'), 34, 112.5, 74, 82);
            addLayer(this.umihara.group.getObjectByName('SixthStation_Halo'), 34, 112.5, 82, 90);
            addLayer(this.umihara.group.getObjectByName('TwilightTrain_Wake'), 34, 116.5, 88, 96);
        }
        if (this.landmarks?.wisteriaPavilion?.group) {
            addLayer(this.landmarks.wisteriaPavilion.group, -22, -25, 36, 41);
        }
        if (this.bambooOnsen?.group) {
            addLayer(this.bambooOnsen.group, -36, -38, 48, 54);
        }
        if (this.campfireSocial?.group) {
            addLayer(this.campfireSocial.group, 14, 18.5, 48, 56);
        }
    }

    _bindPortalGateVisibilityLayers() {
        if ((this._suzumeVisBound && this._weatheringVisBound) || !this.scene || !this._addExpansionVisLayer) return false;
        let boundNew = false;
        if (!this._suzumeVisBound) {
            const suzume = this.scene.getObjectByName('SuzumeValleyGate');
            if (suzume) {
                this._addExpansionVisLayer(suzume, 84, -76, 78, 86);
                this._addExpansionVisLayer(suzume.getObjectByName('SuzumeGateWater'), 84, -76, 66, 74);
                this._addExpansionVisLayer(suzume.getObjectByName('SuzumeGatePortal'), 84, -76, 66, 74);
                this._suzumeVisBound = true;
                boundNew = true;
            }
        }
        if (!this._weatheringVisBound) {
            const weathering = this.scene.getObjectByName('WeatheringValleyGate');
            if (weathering) {
                this._addExpansionVisLayer(weathering, 78, 68, 78, 86);
                this._addExpansionVisLayer(weathering.getObjectByName('WeatheringGateMotes'), 78, 68, 64, 72);
                this._weatheringVisBound = true;
                boundNew = true;
            }
        }
        return boundNew;
    }

    updateExpansionVisibility(viewPos) {
        if (!viewPos || !this._expansionVisLayers.length) return;
        const boundNew = this._bindPortalGateVisibilityLayers();
        if (!boundNew && this._lastExpansionVisPos.distanceToSquared(viewPos) < 4.0) return;
        this._lastExpansionVisPos.copy(viewPos);
        const vx = viewPos.x;
        const vz = viewPos.z;
        for (const layer of this._expansionVisLayers) {
            const dx = vx - layer.x;
            const dz = vz - layer.z;
            const dSq = dx * dx + dz * dz;
            layer.obj.visible = dSq < (layer.obj.visible ? layer.hideSq : layer.showSq);
        }
    }

    setVerificationStatus(status) {
        this.verificationStatus = status;
        if (this.weather && this.weather.setVerificationStatus) {
            this.weather.setVerificationStatus(status);
        }
        if (this.atmosphere && this.atmosphere.setVerificationStatus) {
            this.atmosphere.setVerificationStatus(status);
        }
        if (this.petals && this.petals.material) {
            this.petals.material.opacity = (status === 'FAILED') ? 0.15 : 0.88;
        }
    }

    getTerrainHeight(x, z) {
        return this.terrain.getTerrainHeight(x, z);
    }

    buildFloatingPetals() {
        const isMobile = typeof window !== 'undefined' && (/Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || window.innerWidth <= 768);
        const pCount = isMobile ? 60 : 200;
        const petalGeo = new THREE.BufferGeometry();
        const positions = new Float32Array(pCount * 3);
        const velocities = [];

        for (let i = 0; i < pCount; i++) {
            positions[i * 3]     = (Math.random() - 0.5) * 65;
            positions[i * 3 + 1] = 1.0 + Math.random() * 12;
            positions[i * 3 + 2] = (Math.random() - 0.5) * 65;

            velocities.push({
                x: 0.32 + Math.random() * 0.42,
                y: -0.16 - Math.random() * 0.25,
                z: 0.26 + Math.random() * 0.35
            });
        }

        petalGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

        const pCanvas = document.createElement('canvas');
        pCanvas.width = 64;
        pCanvas.height = 64;
        const pctx = pCanvas.getContext('2d');
        pctx.fillStyle = '#fbcfe8';
        pctx.beginPath();
        pctx.ellipse(32, 32, 22, 14, Math.PI / 4, 0, Math.PI * 2);
        pctx.fill();

        const pTex = new THREE.CanvasTexture(pCanvas);
        const petalMat = new THREE.PointsMaterial({
            map: pTex,
            size: 0.16,
            transparent: true,
            opacity: 0.88,
            depthWrite: false
        });

        this.petals = new THREE.Points(petalGeo, petalMat);
        this.petals.userData = { vel: velocities };
        this.scene.add(this.petals);
    }

    _isWithinFarCull(origin, x, z) {
        if (!origin) return true;
        const dx = origin.x - x;
        const dz = origin.z - z;
        return (dx * dx + dz * dz) <= FAR_UPDATE_CULL_DIST_SQ;
    }

    _advanceUmihara(delta, timeHour, playerPos, game) {
        if (!this.umihara) return;
        // UmiharaRailwaySystem.update() clamps each delta to 0.1s; advance overflow cleanly on catch-up ticks
        if (delta > 0.1 && typeof this.umihara.elapsed === 'number') {
            this.umihara.elapsed = (this.umihara.elapsed + (delta - 0.1)) % 36000;
            this.umihara.update(0.1, timeHour, playerPos, game);
        } else {
            this.umihara.update(delta, timeHour, playerPos, game);
        }
    }

    update(delta, playerPos = null, viewPos = playerPos, options = null) {
        let opts = options;
        if (viewPos && typeof viewPos.x !== 'number') {
            opts = viewPos;
            viewPos = playerPos;
        }
        this.vegetation?.updateView(viewPos);
        this.updateExpansionVisibility(viewPos);
        if (viewPos && this.details && this.lastDetailView.distanceToSquared(viewPos) > 2.25) {
            this.lastDetailView.copy(viewPos);
            for (const { mesh, center, nearSq, farSq } of this.details) {
                mesh.visible = center.distanceToSquared(viewPos) < (mesh.visible ? farSq : nearSq);
            }
        }
        // Dynamic 24-minute Day/Night environmental cycle
        if (this.timeOfDay) {
            this.timeOfDay.update(delta, this.weather ? this.weather.verificationStatus : null);
        }

        // Atmosphere sky, depth fog & world wind sync with time of day
        if (this.atmosphere && this.atmosphere.update) {
            this.atmosphere.update(this.timeOfDay, delta);
        }

        // Water ripples & specular flow driven by world wind
        if (this.water) {
            this.water.update(delta, this.atmosphere?.wind);
        }

        // Coastal beach foam oscillation
        if (this.beach) {
            this.beach.update(delta);
        }

        // Weather, lighting cycle & rain/fireflies
        if (this.weather) {
            this.weather.update(delta, this.timeOfDay ? this.timeOfDay.time : null, playerPos);
        }

        // Landmarks & campfire/lantern lighting
        const elapsedSec = (performance.now() - this.startTime) / 1000;
        const timeHour = this.timeOfDay ? this.timeOfDay.time : 12;
        const atmosphereUniforms = opts?.atmosphereUniforms ?? this.timeOfDay?.clock?.globalAtmosphereUniforms ?? null;
        const game = opts?.game ?? (typeof window !== 'undefined' ? window.openWorld3D : null);

        const cullOrigin = viewPos || playerPos;

        if (this.landmarks && this.landmarks.update) {
            this.landmarks.update(elapsedSec, this.timeOfDay, viewPos, Boolean(this.landmarks.wisteriaPavilion));
        }
        if (this.landmarks?.wisteriaPavilion && this._isWithinFarCull(cullOrigin, -22, -25)) {
            const rainOpacity = Math.max(
                this.weather?.rainParticles?.material?.opacity ?? 0,
                atmosphereUniforms?.uWetnessIntensity?.value ?? 0,
                game?.dynamicWeather?.rainIntensity ?? 0
            );
            this.landmarks.wisteriaPavilion.update(delta, rainOpacity, elapsedSec);
        }

        // Seamless expansion landmarks (Aburaya Sanctuary, Itomori Crater, Umihara Sea Railway & Train)
        if (this.aburaya) {
            const ax = this.aburaya.center ? this.aburaya.center.x : -84;
            const az = this.aburaya.center ? this.aburaya.center.z : -46;
            if (this._isWithinFarCull(cullOrigin, ax, az)) {
                this.aburaya.update(delta, timeHour, playerPos);
            }
        }
        if (this.itomori) {
            const ix = this.itomori.center ? this.itomori.center.x : 125;
            const iz = this.itomori.center ? this.itomori.center.z : -130;
            if (this._isWithinFarCull(cullOrigin, ix, iz)) {
                this.itomori.update(delta, timeHour, atmosphereUniforms, playerPos);
            }
        }
        if (this.umihara) {
            const nearUmihara = this.umihara.isRidingTrain || this._isWithinFarCull(cullOrigin, 34, 112.5);
            if (nearUmihara) {
                const totalDt = delta + this._umiharaFarDt;
                this._umiharaFarDt = 0;
                this._umiharaFarFrames = 0;
                this._advanceUmihara(totalDt, timeHour, playerPos, game);
            } else {
                // Keep train clock/position advancing at low cadence (~every 8 frames) so trains never freeze
                this._umiharaFarDt += delta;
                this._umiharaFarFrames++;
                if (this._umiharaFarFrames >= UMIHARA_FAR_STEP_FRAMES) {
                    const stepDt = this._umiharaFarDt;
                    this._umiharaFarDt = 0;
                    this._umiharaFarFrames = 0;
                    this._advanceUmihara(stepDt, timeHour, playerPos, game);
                }
            }
        }
        if (this.expansionBiome) {
            const kataware = atmosphereUniforms?.uKatawareFactor?.value ?? (
                THREE.MathUtils.smoothstep(timeHour, 17.5, 17.95) *
                (1.0 - THREE.MathUtils.smoothstep(timeHour, 18.4, 18.75))
            );
            this.expansionBiome.update(delta, viewPos, timeHour, kataware);
        }

        // Bamboo and maple forest leaf simulations
        if (this.bambooForest && this.bambooForest.update) {
            this.bambooForest.update(delta);
        }
        if (this.mapleForest && this.mapleForest.update) {
            this.mapleForest.update(delta);
        }

        // Zen Koi Pond & Waterfall simulation
        if (this.zenPond && this.zenPond.update) {
            const zx = this.zenPond.center ? this.zenPond.center.x : 40.5;
            const zz = this.zenPond.center ? this.zenPond.center.z : -25.5;
            if (this._isWithinFarCull(cullOrigin, zx, zz)) {
                this.zenPond.update(delta, this.timeOfDay ? this.timeOfDay.time : null, playerPos);
            }
        }

        // Living wildlife simulation (Flocking Boids, Perched birds FSM & Insects)
        if (this.wildlife && this.wildlife.update) {
            this.wildlife.update(delta, this.timeOfDay ? this.timeOfDay.time : null, playerPos);
        }

        // Torii Waystone Fast-Travel Shrines simulation & proximity check
        if (this.toriiWarp && this.toriiWarp.update) {
            this.toriiWarp.update(delta, playerPos);
        }

        // Arashiyama Onsen Retreat simulation & steam update
        if (this.bambooOnsen && this.bambooOnsen.update) {
            const ox = this.bambooOnsen.center ? this.bambooOnsen.center.x : -28;
            const oz = this.bambooOnsen.center ? this.bambooOnsen.center.z : -30;
            if (this.bambooOnsen.isPlayerSoaking || this._isWithinFarCull(cullOrigin, ox, oz)) {
                this.bambooOnsen.update(delta, this.timeOfDay ? this.timeOfDay.time : null, playerPos);
            }
        }

        // Lakeside Campfire Social & Synchronized Lofi Radio simulation & orbit camera
        if (this.campfireSocial && this.campfireSocial.update) {
            this.campfireSocial.update(
                delta,
                playerPos,
                window.openWorld3D?.camera,
                window.openWorld3D?.isSitting,
                window.openWorld3D?.currentSeatAnchor
            );
        }

        // Modular Desk Decor & Pomodoro Focus Timer update
        if (this.deskDecor && this.deskDecor.update) {
            if (viewPos && this.deskDecor.group) {
                const dx = viewPos.x - HUB_DECK.x, dz = viewPos.z - HUB_DECK.z;
                const range = this.deskDecor.group.visible ? 32 : 28;
                this.deskDecor.group.visible = dx * dx + dz * dz < range * range;
            }
            this.deskDecor.update(
                delta,
                playerPos,
                window.openWorld3D?.isSitting,
                window.openWorld3D?.currentSeatAnchor
            );
        }

        // Region and streaming updates
        if (playerPos) {
            const currentReg = this.regions.update(playerPos.x, playerPos.z);
            this.streaming.update(playerPos.x, playerPos.z);
            if (this.ambientAudio) {
                this.ambientAudio.updateRegionAndEnvironment(currentReg.id, this.weather.timeOfDay);
            }
        }

        // Drifting sakura petals simulation
        if (this.petals && this.petals.userData && this.petals.userData.vel) {
            const time = (performance.now() - this.startTime) / 1000;
            const pos = this.petals.geometry.attributes.position;
            const vel = this.petals.userData.vel;
            for (let i = 0; i < pos.count; i++) {
                if (!vel[i]) continue;
                let px = pos.getX(i) + vel[i].x * delta * 4;
                let py = pos.getY(i) + vel[i].y * delta * 3.5;
                let pz = pos.getZ(i) + vel[i].z * delta * 4;

                px += Math.sin(time * 1.4 + i) * 0.012;

                if (py < 0.1) {
                    py = 10 + Math.random() * 3.5;
                    px = (Math.random() - 0.5) * 65;
                    pz = (Math.random() - 0.5) * 65;
                }

                pos.setXYZ(i, px, py, pz);
            }
            pos.needsUpdate = true;
        }
    }
}
