/**
 * TELETERM 3D — LIVING OPEN WORLD METAVERSE ENGINE (MASTER SPEC V3)
 * Full 8-Region Open World:
 * - Developer Hub & Co-working Deck
 * - Countryside Village Plaza
 * - Terraced Flooded Rice Country & Modern Concrete Flumes
 * - Meandering River Valley & Arched Timber Road Bridge
 * - Blooming Cherry Blossom Avenue & Hillside Grove
 * - Alpine Foothills & Panoramic Snowy Mountain Massif
 * - Coastal Sand Dunes, Wet Sand Shoreline & Wooden Pier Dock
 * 
 * Subsystems:
 * - Humanoid Avatar Contract & Retargeting Engine
 * - Living NPC System with Autonomous Schedules & Dynamic Status Badges
 * - Seating & Semantic Interactive Anchors
 * - Developer Presence System (Sanitized local terminal & AI activity)
 * - Surface-aware Procedural Web Audio Footstep Engine
 * - Dynamic Weather, 24-hr Lighting Cycle & Procedural Ambient Nature Audio
 */

import { TrailGuide } from './ui/trail-guide.js?v=3';
import * as THREE from '/vendor/three/build/three.module.js';
import { GLTFLoader } from '/vendor/three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from '/vendor/three/examples/jsm/utils/SkeletonUtils.js';
import { WorldComposition } from './world/world-composition.js?v=46';
import { CrowdRenderer } from './animation/crowd-renderer.js';
import { HUB_DECK, HUB_BAR, HUB_PERGOLA, HUB_ENTRANCE_POSTS, crossesHubRoof, hubEntranceClearance, hubPosition, isOnHubDeck, isOnHubStairs } from './world/hub-layout.js';
import { WorldCollisionSystem } from './world/world-collision-system.js?v=39';
import { ALPINE_OVERLOOK, MAPLE_PONDSIDE, VILLAGE_BOARD } from './world/landmark-layout.js';
import { OverheadUiSystem } from './ui/overhead-ui-system.js?v=36';
import { FootstepAudioSystem } from './world/footstep-audio-system.js?v=36';
import { FootfallEffects } from './world/footfall-effects.js';
import { SurfaceDetector } from './world/surface-detector.js?v=37';
import { HumanoidContract } from './animation/humanoid-contract.js?v=36';
import { AvatarRetargeter } from './animation/avatar-retargeter.js?v=48';
import { DEFAULT_AVATAR_PRESET, applyAvatarPalette, applyAvatarPreset, normalizeAvatarPreset } from './animation/avatar-styling.js?v=2';
import { InteractionManager } from './interaction/interaction-manager.js?v=39';
import { updateBicycle } from './interaction/bicycle-motion.js';
import { updateCycleRig } from './world/cycle-rig.js';
import { PlayerLocomotion, getGaitSpeed } from './interaction/player-locomotion.js?v=5';
import { buildValleyRenewal } from './world/valley-renewal.js';
import { openVending } from './shop/vending.js';
import { KumorinPortal } from './world/kumorin-portal.js';
import { PortalHub } from './world/portal-hub.js';
import { LandmarkActivitySystem } from './world/landmark-activities.js';
import { StreamingGrassSystem } from './world/streaming-grass-system.js';
import { preloadRealismPbrAssets } from './world/pbr-asset-loader.js';
import { ensureGoshuinchoModal } from './ui/goshuincho-modal.js';
import { getInteractionIcon, resolveInteractionIconKey } from './hud-widgets.js';
import { NpcLifeSystem } from './npc/npc-life-system.js?v=40';
import { DeveloperPresenceSystem } from './presence/developer-presence.js?v=36';
import { createHandheldItemMesh, attachHandheld } from './inventory/handheld-items.js';
import { GRIP_PROFILES, ITEM_REGISTRY } from './inventory/player-inventory.js?v=28';
import { InWorldHologramSystem } from './ui/inworld-hologram-system.js?v=37';
import { worldContext } from './world/world-context.js?v=36';
import { QuestManager } from './quest/quest-manager.js?v=5';
import { QuestTrackerHud } from './ui/quest-tracker-hud.js';
import { NoticeBoardModal } from './ui/notice-board-modal.js?v=4';
import { EmoteWheel } from './ui/emote-wheel.js?v=3';
import { MinimapRadarSystem } from './ui/minimap-radar-system.js?v=38';
import { PhotoModeSystem } from './camera/photo-mode-system.js?v=39';
import { themeManager } from './ui/theme-manager.js';
import { spatialAudioZoneManager } from './world/spatial-audio-zone-manager.js';
import { DynamicWeatherSpatialSystem } from './world/dynamic-weather-spatial-system.js';
import { visualNovelDialogueModal } from './ui/visual-novel-dialogue-modal.js';
import { persistenceManager } from './core/persistence-manager.js';
import { dynamicQualityScaler } from './core/dynamic-quality-scaler.js';
import { DayNightCycleSystem } from './world/day-night-cycle.js?v=3';
import { GroupEmoteSyncManager } from './animation/group-emote-sync.js';
import { LivingNpcScheduleManager } from './npc/living-npc-schedule.js';
import { photoStudioModal } from './ui/photo-studio-modal.js';
import { DiegeticTerminalKiosk } from './world/diegetic-terminal-kiosk.js?v=3';
import { TimeOfDayQuestManager } from './quest/time-of-day-quest-manager.js?v=2';
import { XpShopModal } from './ui/xp-shop-modal.js';
import { InworldPhotoBillboard } from './world/inworld-photo-billboard.js';
import { ZenFishingSystem } from './minigames/zen-fishing-system.js?v=42';
import { FishDexModal } from './minigames/fish-dex-modal.js?v=41';
import { ThermalGovernor } from './core/thermal-governor.js?v=47';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const interactionCandidates = [];
const interactionCandidatePool = [];
function addInteractionCandidate(type, data, distance, position, height, icon, actionText, actionId = '') {
    const index = interactionCandidates.length;
    const candidate = interactionCandidatePool[index] ??= {};
    const resolvedId = actionId || data?.id || data?.actionId || data?.uuid || '';
    candidate.type = type;
    candidate.key = type + ':' + resolvedId;
    candidate.actionId = resolvedId;
    candidate.data = data;
    candidate.dist = distance;
    candidate.posX = position.x;
    candidate.posY = height;
    candidate.posZ = position.z;
    candidate.icon = icon;
    candidate.actionText = actionText;
    interactionCandidates.push(candidate);
}

const _tempPromptPos = new THREE.Vector3();
const _tempProj = new THREE.Vector3();
const _tempFootContact = new THREE.Vector3();
const _contactUp = new THREE.Vector3(0, 1, 0);
const _contactNormal = new THREE.Vector3();
const _contactTargetQuat = new THREE.Quaternion();
const MAX_CONTACT_SLOPE = Math.tan(32 * Math.PI / 180);
const anchorPrompts = {
    seat: ['chair', 'prompt_sit', 'Sit', 0.95],
    cafe_stool: ['coffee', 'prompt_bar_stool', 'Sit at Bar', 1.0],
    coding_desk: ['terminal', 'prompt_coding_desk', 'Sit at Coding Desk', 1.0],
    vending_machine: ['coffee', 'prompt_buy_drink', 'Buy Drink', 1.2],
    terminal_kiosk: ['terminal', 'prompt_terminal', 'Terminal', 1.35],
    bicycle: ['bike', 'prompt_ride', 'Ride bicycle', 0.95],
    trail_sign: ['compass', 'trail_map', 'Valley guide', 1.5],
    notice_board: ['file-text', 'prompt_notice_board', 'Read Notice Board', 1.25],
    telescope: ['compass', 'anchor_alpine_telescope', 'Look through telescope', 1.25],
    party_boombox: ['music', 'prompt_boombox', 'Use Boombox', 0.85],
    cooking_hearth: ['flame', 'prompt_cook', 'Cook at the Campfire', 0.85],
    pomodoro_sanctuary: ['clock', 'prompt_pomodoro', 'Start Pomodoro', 0.95],
};
const movementKeys = {
    KeyW: 'forward', ArrowUp: 'forward',
    KeyS: 'backward', ArrowDown: 'backward',
    KeyA: 'left', ArrowLeft: 'left',
    KeyD: 'right', ArrowRight: 'right',
    KeyC: 'walk', ShiftLeft: 'sprint', ShiftRight: 'sprint'
};
const gameplayOverlaySelector = [
    '.cyber-modal-overlay', '.vn-overlay', '.anime-dialogue-overlay',
    '.radial-emote-overlay', '.mobile-tools-drawer-overlay', '#photo-studio-modal',
    '#modal-fish-dex', '#modal-goshuincho', '#modal-campfire-cooking', '#modal-zen-pomodoro',
    '#modal-boombox-controls', '#desk-decor-modal', '#valley-vending[open]', '#xp-shop-modal',
    '#trail-atlas[open]', '#private-host-dialog[open]', '#telescope-view'
].map(selector => `${selector}:not(.hidden):not([hidden]):not([style*="display: none"])`).join(',');
const isTextInput = element => !!(element?.isContentEditable || element?.closest?.('input, textarea, select, .xterm'));
const EMOTE_DURATION = {
    Wave: 2.4, Bow: 1.8, Pray: 3.6, VibeDance: 4.8, Dance: 4.8, Celebrate: 3.0,
    DrinkCan: 2.4, Coffee: 2.4, Stretch: 3.6, Chatting: 3.3,
    TieKumihimo: 3.2, PetCat: 2.2, PourBucket: 2.4, RoastMarshmallow: 3.8,
    ReleaseLantern: 2.6, EatRamen: 3.4,
    Meditate: Infinity, Zen: Infinity, Thinking: Infinity, PhotoPose: Infinity, Reading: Infinity, Vibing: Infinity, Binoculars: Infinity
};
import { PerformanceManager } from './world/performance-manager.js';

export class OpenWorld3D {
    constructor(options = {}) {
        this.canvas = document.getElementById('open-world-canvas');
        window.THREE = THREE;
        this.THREE = THREE;
        this.onToast = options.onToast || console.log;
        window.createHandheldItemMesh = (itemDef) => this.createHandheldItemMesh(itemDef);
        this.onNpcInteract = options.onNpcInteract || null;
        this.onToggleUi = options.onToggleUi || null;

        this.scene = null;
        this.camera = null;
        this.renderer = null;
        this.lastFrameTime = performance.now();
        this.renderFrame = () => this.animate();
        this.worldStartTime = performance.now();
        this.isRenderingPaused = typeof window !== 'undefined' && !!window.desktopLauncher?.isLauncherVisible;

        // Game & Exploration State
        this.isExploreMode = true;
        this.nearbyNpc = null;
        this.nearbyAnchor = null;
        this.isCycling = false;
        this.isSitting = false;
        this.currentSeatAnchor = null;

        // Player & Kinematics
        this.player = null;
        this.playerMesh = null;
        this.playerBones = {};
        this.retargeter = null;
        this.kinematics = null; // compatibility alias
        this.footstepAudio = null;
        this.surfaceDetector = null;
        this.playerContactShadow = null;
        this.playerPresenceBadge = null;

        // Subsystem Managers
        this.worldComposition = null;
        this.collisionSystem = null;
        this.overheadUi = null;
        this.interactionManager = null;
        this.npcLifeSystem = null;
        this.developerPresence = null;

        // Camera: Spacious third-person anime perspective (expanded FOV to eliminate cramped/claustrophobic feel)
        this.cameraRotation = { yaw: -0.57, pitch: 0.06 };
        this.targetCameraRotation = { yaw: -0.57, pitch: 0.06 };
        this.cameraDistance = 5.4;
        this.targetCameraDistance = 5.4;
        this.mouseSensitivity = 0.005;
        this.invertY = false;
        this.cameraFov = 72;
        this.isPointerDown = false;
        this.previousPointer = { x: 0, y: 0 };
        this.cameraTouchId = null;
        this.pinchTouchId = null;
        this.joystickTouchId = null;
        this.lastTouchPos = { x: 0, y: 0 };
        this.pinchDistStart = null;

        // Controls State
        this.keys = {
            forward: false,
            backward: false,
            left: false,
            right: false,
            sprint: false,
            jump: false
        };
        this.joystickVector = { x: 0, y: 0 };
        this.pressedMovementKeys = new Set();
        this.locomotion = new PlayerLocomotion();
        this.samplePlayerGround = (x, z) => this.getTerrainHeight(x, z);
        this.cameraFollowY = null;
        this.cameraFocus = new THREE.Vector3();
        this.cameraSweep = new THREE.Vector3();
        this.cameraLiftedSweep = new THREE.Vector3();
        this.cameraShoulderSweep = new THREE.Vector3();
        this.cameraLowSweep = new THREE.Vector3();
        this.cameraCrown = new THREE.Vector3();
        this.cameraPitchLimit = null;
        this.cameraSightline = new THREE.Raycaster();
        this.cameraHits = [];
        this.playerEmote = null;
        this.mobileEmotesButton = document.getElementById('btn-mobile-emotes');
        this.cancelActionButton = document.getElementById('btn-mobile-stop-action');

        // Biomechanical Aerial & Jump Kinematics State (Argon Master Continuous Kinematics)
        this.verticalVelocity = 0;
        this.isGrounded = true;
        this.jumpState = 'GROUNDED'; // 'GROUNDED', 'ANTICIPATION', 'AIRBORNE', 'LANDING'
        this.jumpTimer = 0;
        this.jumpBufferTimer = 0;
        this.coyoteTimer = 0;
        this.jumpConsumed = false;
        this.landingSpringTime = 999;
        this.jumpWasHeld = false;

        // Entities
        this.npcs = [];
        this.interactPromptEl = document.getElementById('world-interact-prompt');
        this.chatPanel = document.getElementById('mmo-chat-container');
        this.activeInteractTarget = null;
        this.interactTargetKey = null;

        this.init();
    }

    init() {
        if (!this.canvas) return;

        // 1. Scene, Camera, Renderer
        this.scene = new THREE.Scene();
        this.crowdRenderer = new CrowdRenderer(this.scene);
        this.scene.onBeforeRender = (renderer, scene, camera) => {
            this.crowdRenderer.draw(this.inIsolatedRealm ? null : window.multiplayerClient?.remotePlayers, camera, renderer);
        };
        this.scene.onAfterRender = () => this.crowdRenderer.restore();

        const isForceLandscape = document.body.classList.contains('force-landscape') && window.innerWidth < window.innerHeight;
        const width = isForceLandscape ? window.innerHeight : window.innerWidth;
        const height = isForceLandscape ? window.innerWidth : window.innerHeight;

        this.camera = new THREE.PerspectiveCamera(this.cameraFov, width / height, 0.1, 850);

        const isMobileDevice = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || window.innerWidth <= 768 || window.matchMedia('(pointer: coarse)').matches;
        this.isMobileDevice = isMobileDevice;
        document.body.classList.toggle('touch-wide', isMobileDevice && width > height && height <= 420);

        // Load Initial Graphics Quality Settings from LocalStorage or Defaults
        let initialGfx = {
            platform: isMobileDevice ? 'mobile' : 'pc',
            preset: isMobileDevice ? 'medium' : 'high',
            dpr: isMobileDevice ? 1.0 : 1.25,
            antiAliasing: true,
            shadowQuality: isMobileDevice ? '512' : '1024',
            modelSmoothing: isMobileDevice ? 'standard' : 'high',
            shaderMode: isMobileDevice ? 'vanilla' : 'enhanced',
            fpsCap: 60,
            nametags: 'focus'
        };
        try {
            const raw = localStorage.getItem('teleterm_graphics_settings');
            if (raw) {
                const parsed = JSON.parse(raw);
                if (parsed) initialGfx = { ...initialGfx, ...parsed };
            }
        } catch (e) {}

        // Desktop PC graphics quality protection: prevent stale mobile settings from downgrading PC graphics
        if (!isMobileDevice && initialGfx.platform === 'mobile' && !initialGfx.userExplicitMobile) {
            initialGfx.platform = 'pc';
            initialGfx.preset = (initialGfx.preset === 'custom') ? 'custom' : 'high';
            initialGfx.dpr = Math.max(initialGfx.dpr || 1.25, 1.25);
            initialGfx.shadowQuality = (initialGfx.shadowQuality === 'off') ? 'off' : '1024';
            initialGfx.shaderMode = 'enhanced';
            initialGfx.modelSmoothing = 'high';
        }

        this.graphicsSettings = initialGfx;
        this.fpsCap = initialGfx.fpsCap !== undefined ? initialGfx.fpsCap : 60;
        this.lastRenderTime = 0;
        this.sunFlareMesh = null;
        this.postProcessing = null;

        this.renderer = new THREE.WebGLRenderer({
            canvas: this.canvas,
            antialias: !!initialGfx.antiAliasing,
            alpha: false,
            powerPreference: 'high-performance'
        });
        this.renderer.info.autoReset = false;
        // Three restores the renderer first. Keep the same animation loop and session.
        this.contextLost = false;
        this.canvas.addEventListener('webglcontextlost', event => {
            event.preventDefault();
            this.contextLost = true;
            this.awaitingRedraw = false;
            this.clearPlayerInput();
            if (this.retargeter) this.retargeter.speedNorm = this.retargeter.targetSpeedNorm = 0;
            document.body.classList.add('world-recovering');
            window.multiplayerClient?.sendMovementTick?.();
        });
        this.canvas.addEventListener('webglcontextrestored', () => {
            if (!this.contextLost) return;
            this.renderer.shadowMap.needsUpdate = true;
            this.awaitingRedraw = true;
        });
        this.renderer.setSize(width, height, false);
        this.renderer.setPixelRatio(initialGfx.dpr || (isMobileDevice ? 1.0 : 1.25));
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = initialGfx.shaderMode === 'enhanced' ? 0.98 : 0.96;

        this.renderer.shadowMap.enabled = initialGfx.shadowQuality !== 'off';
        this.renderer.shadowMap.type = THREE.PCFShadowMap;

        // Soft camera-facing anime fill light to illuminate character & face gently without glare
        this.avatarFrontLight = new THREE.DirectionalLight(0xfff8f0, 0.10);
        this.avatarFrontLight.position.set(0, 1.5, 3.0);
        this.avatarFrontLight.castShadow = false; // Never casts shadows, purely soft anime fill light
        this.camera.add(this.avatarFrontLight);
        this.scene.add(this.camera);

        this.worldComposition = new WorldComposition(this.scene);
        this.worldComposition.buildAll();
        buildValleyRenewal(this.scene, this.worldComposition.terrain);
        this.streamingGrass = new StreamingGrassSystem(this.scene, this.worldComposition.terrain, {
            pathSystem: this.worldComposition.path,
            enabled: initialGfx.platform !== 'mobile' && initialGfx.preset !== 'low'
        });
        this.streamingGrass.build();
        this._worldElapsedTime = 0;
        this._shadowAnimFrame = 0;
        this.cameraObstacles = [
            ...(this.worldComposition.mountains.cragsGroup?.children ?? []),
            ...this.scene.children.filter(object => /^(TreeTrunks|SakuraCanopies|CedarCanopies)$/.test(object.name))
        ];
        this.cameraPosts = [...HUB_ENTRANCE_POSTS];
        this.scene.traverse(obj => {
            if (obj.isMesh && obj.userData.cameraSolid) this.cameraObstacles.push(obj);
            if (obj.userData.cameraPosts) this.cameraPosts.push(...obj.userData.cameraPosts);
        });
        this.worldComposition.toriiWarp.group.traverse(obj => {
            if (obj.isMesh && !obj.material.transparent) this.cameraObstacles.push(obj);
        });
        for (const { destination: { pos, rotY = 0 }, groundY } of this.worldComposition.toriiWarp.shrines) {
            for (const side of [-1.8, 1.8]) {
                this.cameraPosts.push({ x: pos.x + side * Math.cos(rotY), z: pos.z - side * Math.sin(rotY),
                    top: groundY + 4.2, radius: .72 });
            }
        }
        for (const x of [HUB_PERGOLA.left, HUB_PERGOLA.right]) {
            for (const z of [HUB_PERGOLA.front, HUB_PERGOLA.back]) {
                this.cameraPosts.push({ x: HUB_DECK.x + x, z: HUB_DECK.z + z, top: HUB_DECK.surfaceY + 2.95, radius: .85 });
            }
        }
        const maple = this.worldComposition.mapleForest;
        this.mapleCameraObstacles = [maple.trunkMesh, maple.tier1Mesh, maple.tier2Mesh, maple.tier3Mesh, maple.tier4Mesh].filter(Boolean);
        const pine = this.worldComposition.pineForest;
        this.pineCameraObstacles = [pine.trunkMesh, pine.crownTier1Mesh, pine.crownTier2Mesh, pine.boulderMesh].filter(Boolean);
        this.wildlife = this.worldComposition.wildlife;
        this.toriiWarp = this.worldComposition.toriiWarp;

        // 2b. Initialize Minecraft-inspired Sun Shader FX & Apply Initial Graphics Specs
        this.initSunShaderFx();
        this.applyGraphicsSettings(this.graphicsSettings);
        this.optimizeSceneTexturesForGpu();
        this.initPostProcessing();

        // 2c. World Collision & Walkable Elevation System
        this.collisionSystem = new WorldCollisionSystem(this.worldComposition.terrain, this.worldComposition);

        // 2d. Overhead Screen-Space UI System (Clamped, Distance Scaled, View-Cone Culled)
        this.overheadUi = new OverheadUiSystem(this.scene, this.camera);
        this.overheadUi.registerPanel('village', this.worldComposition.landmarks.villagePoster);
        if (this.overheadUi && initialGfx.nametags) {
            this.overheadUi.setNametagMode(initialGfx.nametags);
        }

        // 3. Audio & Ground Surface Detection Engine
        this.footstepAudio = new FootstepAudioSystem();
        this.footfallEffects = new FootfallEffects(this.scene);
        this.surfaceDetector = new SurfaceDetector(this.worldComposition);
        this.worldComposition.surfaceDetector = this.surfaceDetector;
        this.worldComposition.attachCollisionSystem?.(this.collisionSystem);
        this.worldComposition.collision = this.collisionSystem;
        worldContext.bind(this.worldComposition);
        window.worldContext = worldContext;
        window.worldComposition = this.worldComposition;
        window.modularDeskDecor = this.worldComposition.deskDecor;

        // 3a. Thermal & Battery Performance Governor (Argon v2)
        this.thermalGovernor = new ThermalGovernor(this);
        window.thermalGovernor = this.thermalGovernor;

        // 3b. In-World 3D Holographic Windows & Cyber Projection System
        this.inworldHologram = new InWorldHologramSystem(this.scene);
        this.inworldHologram.setEnabled(window.universalSettingsStore?.get('gameui', 'inworldHolograms') ?? true);
        window.inworldHologramSystem = this.inworldHologram;

        // 3c. Tactical Mini-Map HUD Radar System (Removed per user directive)
        this.minimapRadar = null;
        this.minimapRadarSystem = null;
        window.minimapRadarSystem = null;

        // 3d. Anime Photo Mode & Kinetic Drone Camera System
        this.photoMode = new PhotoModeSystem(this, {
            onToast: (msg, type) => this.onToast?.(msg, type)
        });
        this.photoModeSystem = this.photoMode;
        window.photoModeSystem = this.photoMode;

        // 3e. Spatial Audio 3D & Zone BGM Crossfader
        this.spatialAudioZoneManager = spatialAudioZoneManager;
        window.spatialAudioZoneManager = spatialAudioZoneManager;

        // 3f. Dynamic Biome Weather & Spatial Atmosphere System
        this.dynamicWeather = new DynamicWeatherSpatialSystem(this.scene, this.worldComposition.terrain);
        this.dynamicWeatherSystem = this.dynamicWeather;
        window.dynamicWeatherSpatialSystem = this.dynamicWeather;

        // 3g. Visual Novel Dialogue & Quest Engine
        this.visualNovelDialogue = visualNovelDialogueModal;
        window.visualNovelDialogueModal = visualNovelDialogueModal;

        // 3h. Day/Night Celestial Cycle & Atmospheric Shader Sync
        const weatherSun = this.worldComposition?.weather?.sunLight || this.worldComposition?.weatherSystem?.sunLight;
        const weatherHemi = this.worldComposition?.weather?.hemiLight || this.worldComposition?.weatherSystem?.hemiLight;
        this.dayNightCycle = new DayNightCycleSystem(this.scene, {
            directionalLight: weatherSun,
            ambientLight: weatherHemi
        });
        window.dayNightCycleSystem = this.dayNightCycle;
        const weatherSysRef = this.worldComposition?.weather || this.worldComposition?.weatherSystem;
        if (weatherSysRef) {
            weatherSysRef.sunDirectionSource = this.dayNightCycle.sunDirection;
        }
        const lighting = this.worldComposition.timeOfDay;
        lighting.clock = this.dayNightCycle;
        if (lighting.isLocked) this.dayNightCycle.lockTime(lighting.time);
        this.dayNightCycle.updateSunDirection?.();
        weatherSysRef?.syncSunLight?.(this.player?.position, this.dayNightCycle.sunDirection);
        window.multiplayerClient?.attachWorldClock?.(this.dayNightCycle);

        // 3i. Group Emote Synchronization (Vibe Harmony Engine)
        this.groupEmoteSync = new GroupEmoteSyncManager(this.scene);
        window.groupEmoteSyncManager = this.groupEmoteSync;

        // 3j. Dynamic Quality Scaler (Performance Governor)
        this.qualityScaler = dynamicQualityScaler;
        this.qualityScaler.setRenderer(this.renderer);
        this.qualityScaler.setWeatherSystem(this.dynamicWeather);
        this.qualityScaler.setAudioManager(this.spatialAudioZoneManager);
        window.dynamicQualityScaler = this.qualityScaler;

        // 3k. Photo Studio Modal
        this.photoStudio = photoStudioModal;
        this.photoStudio.world = this;
        this.photoStudio.renderer = this.renderer;
        this.photoStudio.scene = this.scene;
        this.photoStudio.camera = this.camera;
        this.photoStudio.canvas = this.canvas;
        window.photoStudioModal = this.photoStudio;

        // 4. Interaction & NPC Life Subsystems
        this.interactionManager = new InteractionManager();
        this.interactionManager.setTerrainSystem(this.collisionSystem || this.terrain);
        if (this.worldComposition?.landmarks?.syncAnchorPositions) {
            this.worldComposition.landmarks.syncAnchorPositions(this.interactionManager);
        }
        if (this.worldComposition?.campfireSocial) {
            this.worldComposition.campfireSocial.registerSeatAnchors(this.interactionManager);
        }
        this.npcLifeSystem = new NpcLifeSystem(this.collisionSystem, this.interactionManager, this.overheadUi);

        // 3l. Living NPC Dynamic Schedule Manager
        this.livingNpcSchedule = new LivingNpcScheduleManager(this.scene, this.npcLifeSystem, this.groupEmoteSync, this);
        window.livingNpcScheduleManager = this.livingNpcSchedule;

        // 3m. Diegetic Terminal Kiosk (Interactive 3D screen at Hub with 3D keystroke audio)
        this.diegeticKiosk = new DiegeticTerminalKiosk(this.scene, this.camera,
            this.worldComposition.landmarks.terminalCanvasStreamer.texture);
        window.diegeticTerminalKiosk = this.diegeticKiosk;

        // 3n. Time-of-Day Quest Controller
        this.timeOfDayQuestManager = new TimeOfDayQuestManager(this.dayNightCycle);
        window.timeOfDayQuestManager = this.timeOfDayQuestManager;

        // 3o. Cyberpunk XP Reward Shop Modal (Hotkey [K])
        this.xpShopModal = new XpShopModal(persistenceManager);
        window.xpShopModal = this.xpShopModal;

        // 3p. In-World Photo Billboard & Multiplayer Showcase
        this.photoBillboard = new InworldPhotoBillboard(this.scene, this.worldComposition.terrain);
        for (const face of [this.photoBillboard.screenMesh, this.photoBillboard.rearMesh]) {
            face.updateWorldMatrix(true, false);
            this.overheadUi.registerPanel(face === this.photoBillboard.screenMesh ? 'gallery' : 'gallery-back',
                { matrix: face.matrixWorld, ...face.geometry.parameters });
        }
        this.cameraObstacles.push(this.photoBillboard.frame);
        window.inworldPhotoBillboard = this.photoBillboard;

        // 3q. Zen Fishing Minigame & Fish Dex Modal (Sprint 2.2)
        this.zenFishing = new ZenFishingSystem(this.scene, this.terrain, {
            oceanTime: () => this.worldComposition.beach.oceanMat?.uniforms.uTime.value ?? 0,
            onToast: (msg, type) => this.onToast?.(msg, type),
            onCatch: (fish, weight) => {}
        });
        window.zenFishing = this.zenFishing;

        this.fishDexModal = new FishDexModal(this.zenFishing, {
            onToast: (msg, type) => this.onToast?.(msg, type)
        });
        window.fishDexModal = this.fishDexModal;

        const btnFishDex = document.getElementById('btn-open-fish-dex');
        if (btnFishDex) {
            btnFishDex.addEventListener('click', () => {
                this.fishDexModal?.toggle();
            });
        }

        this.goshuinchoModal = ensureGoshuinchoModal({ hotkey: false });
        const btnGoshuincho = document.getElementById('btn-open-goshuincho');
        if (btnGoshuincho) {
            btnGoshuincho.addEventListener('click', () => {
                this.goshuinchoModal?.toggle();
            });
        }
        const btnPhotoStudio = document.getElementById('btn-open-photo-studio');
        if (btnPhotoStudio) {
            btnPhotoStudio.addEventListener('click', () => {
                if (this.photoStudio?.isOpen) this.photoStudio.close();
                else this.photoStudio?.open();
            });
        }

        this.developerPresence = new DeveloperPresenceSystem({
            onPresenceChange: (state, text) => this.onPlayerPresenceChange(state, text)
        });

        // 5. Load Characters & Avatars
        this.loadAnimeCharacterAndNpcs();

        // 6. Bind Input Controls
        this.bindInputEvents();
        this.initVirtualJoystick();

        // 7. Listen to Global Developer Events for Sanitized Presence Broadcast
        window.addEventListener('teleterm:command-executed', (e) => {
            if (this.developerPresence && e.detail?.command) {
                this.developerPresence.handleCommandExecuted(e.detail.command);
            }
        });
        window.addEventListener('teleterm:ai-state', (e) => {
            if (this.developerPresence && e.detail?.isThinking !== undefined) {
                this.developerPresence.handleAiActive(e.detail.isThinking);
            }
        });

        // 7b. Genshin Impact-Style Quest Engine, Notice Board & Radial Emote Wheel
        this.questManager = new QuestManager({
            onToast: (msg, type) => this.onToast(msg, type)
        });
        window.questManager = this.questManager;

        this.noticeBoardModal = new NoticeBoardModal(this.questManager, {
            onToast: (msg, type) => this.onToast(msg, type)
        });
        window.noticeBoardModal = this.noticeBoardModal;

        this.questTrackerHud = new QuestTrackerHud(this.questManager, {
            onOpenNoticeBoard: () => this.noticeBoardModal.open()
        });
        window.questTrackerHud = this.questTrackerHud;

        this.emoteWheel = new EmoteWheel(this.questManager, {
            onToast: (msg, type) => this.onToast(msg, type)
        });
        window.emoteWheel = this.emoteWheel;

        // Register Developer Hub Notice Board Anchor & Prop
        this.initNoticeBoardProp();
        this.trailGuide = new TrailGuide(this);

        // Milestone 4: Shared Pomodoro Zen Garden Focus Sanctuary
        const { x: zenX, z: zenZ } = MAPLE_PONDSIDE.bowl;
        const zenY = this.getTerrainHeight(zenX, zenZ);
        if (window.ZenGardenPomodoroSystem) {
            this.zenGardenPomodoro = new window.ZenGardenPomodoroSystem(this.scene, zenY);
        } else if (window.zenGardenPomodoro) {
            this.zenGardenPomodoro = window.zenGardenPomodoro;
        }
        if (this.interactionManager) {
            this.interactionManager.registerAnchor({
                id: 'zen_pomodoro_sanctuary',
                type: 'custom',
                category: 'pomodoro_sanctuary',
                labelKey: 'anchor_pomodoro_sanctuary',
                label: 'Zen Pomodoro Focus 🧘',
                position: { x: zenX, y: zenY, z: zenZ },
                interactionRadius: 3.5,
                action: () => {
                    if (window.zenGardenPomodoro) window.zenGardenPomodoro.open();
                }
            });
        }

        // Listen for quest state updates to refresh overhead markers
        window.addEventListener('teleterm:quest-updated', (e) => {
            this.syncNpcQuestMarkers(e.detail);
        });

        // 7c. Performance Monitoring & Dynamic Resolution Scaling (DRS) Engine
        this.performanceManager = new PerformanceManager(this);
        window.teleterm3DBenchmark = {
            start: (options) => this.performanceManager.startBenchmark(typeof options === 'string' ? { label: options } : (options || {})),
            mark: (segment) => this.performanceManager.markBenchmarkSegment(segment),
            stop: () => this.performanceManager.stopBenchmark(true)
        };
        this.performanceManager.onTelemetryUpdate = (data) => {
            const fpsEl = document.getElementById('top-fps-chip');
            const ftEl = document.getElementById('top-frametime-chip');
            const badgeEl = document.getElementById('top-gfx-profile-badge');
            const smoothFps = Math.min(240, Math.max(1, Math.round(data.avgFps ?? data.fps ?? 60)));
            if (fpsEl) fpsEl.textContent = smoothFps;
            if (ftEl) ftEl.textContent = data.frameTimeMs;
            if (badgeEl) badgeEl.textContent = data.profile.toUpperCase();
        };
        window.performanceManager = this.performanceManager;

        window.addEventListener('resize', () => this.onWindowResize());

        // 8. Render Loop
        this.kumorin = new KumorinPortal(this);
        this.portalHub = new PortalHub(this);
        this.landmarkActivities = new LandmarkActivitySystem({
            scene: this.scene,
            game: this,
            getGroundY: (x, z) => this.getTerrainHeight(x, z),
            onToast: (msg, type) => this.onToast?.(msg, type)
        }).attach(this);
        window.landmarkActivities = this.landmarkActivities;
        const weatherSys = this.worldComposition?.weatherSystem || this.worldComposition?.weather;
        const ambientAudio = this.worldComposition?.ambientAudio;
        if (weatherSys?.setUmbrellaRainAudioHook && ambientAudio?.playRaindropTick) {
            weatherSys.setUmbrellaRainAudioHook((pos, onUmbrella) => ambientAudio.playRaindropTick(pos, onUmbrella));
        }
        import('./world/interior-parallax.js').then(({ applyInteriorParallaxWindows }) => {
            try {
                if (this.worldComposition?.landmarks?.group) applyInteriorParallaxWindows(this.worldComposition.landmarks.group, 'machiya');
                if (this.worldComposition?.aburaya?.group) applyInteriorParallaxWindows(this.worldComposition.aburaya.group, 'aburaya');
            } catch {}
        }).catch(() => {});
        for (const gate of [this.portalHub.suzumeGate?.group, this.portalHub.weatheringGate?.group]) {
            gate?.traverse(obj => {
                if (obj.isMesh && obj.userData?.cameraSolid) this.cameraObstacles.push(obj);
            });
        }
        this.animate();
    }

    get inIsolatedRealm() {
        return Boolean(this.kumorin?.active || this.portalHub?.active);
    }

    updatePortalGateVisibility(viewPos) {
        if (!viewPos || !this.portalHub || this.portalHub.active) return;
        const gates = [
            { group: this.portalHub.suzumeGate?.group, x: 84.0, z: -76.0, showSq: 82 * 82, hideSq: 88 * 88 },
            { group: this.portalHub.weatheringGate?.group, x: 78.0, z: 68.0, showSq: 82 * 82, hideSq: 88 * 88 }
        ];
        for (const g of gates) {
            if (!g.group) continue;
            const dx = viewPos.x - g.x;
            const dz = viewPos.z - g.z;
            const dSq = dx * dx + dz * dz;
            g.group.visible = dSq < (g.group.visible ? g.hideSq : g.showSq);
        }
    }

    getTerrainHeight(x, z) {
        if (this.collisionSystem) {
            return this.collisionSystem.getWalkableHeight(x, z);
        }
        if (this.worldComposition) {
            return this.worldComposition.getTerrainHeight(x, z);
        }
        return 0;
    }

    /* =========================================================================
       CHARACTER & AVATAR LOADING
       ========================================================================= */
    loadAnimeCharacterAndNpcs() {
        this.player = new THREE.Group();
        const startX = 2.8;
        const startZ = 4.2;
        const startY = this.getTerrainHeight(startX, startZ);
        this.player.position.set(startX, startY, startZ);
        this.player.rotation.y = 0.04;
        this.scene.add(this.player);
        if (this.inworldHologram) {
            this.inworldHologram.setLocalAvatar(this.player);
        }

        // Soft Radial Contact Shadow Under Character
        const sCanvas = document.createElement('canvas');
        sCanvas.width = 128;
        sCanvas.height = 128;
        const sctx = sCanvas.getContext('2d');
        const sRad = sctx.createRadialGradient(64, 64, 4, 64, 64, 58);
        sRad.addColorStop(0.0, 'rgba(0, 0, 0, 0.56)');
        sRad.addColorStop(0.5, 'rgba(0, 0, 0, 0.26)');
        sRad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
        sctx.fillStyle = sRad;
        sctx.fillRect(0, 0, 128, 128);
        const sTex = new THREE.CanvasTexture(sCanvas);

        const shadowGeo = new THREE.PlaneGeometry(0.9, 0.9);
        shadowGeo.rotateX(-Math.PI / 2);
        const shadowMat = new THREE.MeshBasicMaterial({
            map: sTex,
            transparent: true,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -1,
            polygonOffsetUnits: -2
        });
        this.playerContactShadow = new THREE.Mesh(shadowGeo, shadowMat);
        this.playerContactShadow.position.set(startX, startY + 0.022, startZ);
        this.scene.add(this.playerContactShadow);
        this.updatePlayerContactShadow(0);

        // A paper lantern marks the spawn point until the complete rig is ready.
        const fallbackBody = new THREE.Group();
        fallbackBody.name = 'ArrivalLantern';
        const paper = new THREE.MeshBasicMaterial({ color: 0xffcf87 });
        const frame = new THREE.MeshStandardMaterial({ color: 0x5a2d22 });
        const globe = new THREE.Mesh(new THREE.SphereGeometry(.21, 14, 10), paper);
        globe.scale.y = 1.3;
        fallbackBody.add(globe);
        const cap = new THREE.CylinderGeometry(.126, .126, .055, 14);
        for (const y of [-.243, .243]) {
            const ring = new THREE.Mesh(cap, frame);
            ring.position.y = y;
            fallbackBody.add(ring);
        }
        fallbackBody.position.y = .98;
        this.player.add(fallbackBody);

        const loader = new GLTFLoader();
        const avatarUrl = document.getElementById('player-avatar-preload')?.href ?? '/models/anime-character.glb';
        const loadAvatar = attempt => loader.load(
            avatarUrl,
            (gltf) => {
                fallbackBody.removeFromParent();
                globe.geometry.dispose();
                cap.dispose();
                frame.dispose();
                paper.dispose();
                const baseModel = gltf.scene;

                const box = new THREE.Box3().setFromObject(baseModel);
                const size = box.getSize(new THREE.Vector3());
                const targetHeight = 1.68;
                const scale = targetHeight / (size.y || 1);
                baseModel.scale.set(scale, scale, scale);

                this.upgradeAnimeMaterials(baseModel);

                // Attach Avatar Retargeter to Player (preserve seated animation if already sitting)
                const defaultAnim = this.isSitting ? (this.currentSeatAnchor?.defaultAnim || 'SitIdle') : 'Idle';
                this.retargeter = new AvatarRetargeter(baseModel, { defaultAnim });
                this.kinematics = this.retargeter;
                this.setupFootstepAudio();
                if (this.overheadUi && this.retargeter.mappedBones?.Head) {
                    this.overheadUi.setHeadBone('player', this.retargeter.mappedBones.Head);
                }

                baseModel.position.y = 0;
                this.playerMesh = baseModel;
                this.playerMesh.userData ||= {};
                this.playerMesh.userData.isAvatar = true;
                this.characterMeshMaster = SkeletonUtils.clone(baseModel);
                this.player.add(baseModel);

                // Build 4 Autonomous 3D Anime NPCs
                this.buildClonedAnimeNpcs(baseModel);
                if (this.currentSeatAnchor) this.retargeter.setSeatConfig(this.currentSeatAnchor);
                this.retargeter.update(1 / 60);

                if (window.multiplayerClient && typeof window.multiplayerClient.onMasterMeshLoaded === 'function') {
                    window.multiplayerClient.onMasterMeshLoaded(this.characterMeshMaster);
                }

                // Initialize Developer Presence Overhead Badge
                this.initPlayerBadge();

                let savedPreset = DEFAULT_AVATAR_PRESET;
                try {
                    const sp = localStorage.getItem('teleterm_avatar_preset');
                    if (sp) savedPreset = sp;
                } catch (e) {}
                this.setPreset(savedPreset);
                this.applyGraphicsSettings(this.graphicsSettings);

                // Sync handheld item with player inventory
                if (window.playerInventory && typeof window.playerInventory.getEquippedItem === 'function') {
                    const item = window.playerInventory.getEquippedItem();
                    if (item) {
                        this.equipHandheldItem(item);
                    }
                }
            },
            undefined,
            err => {
                if (attempt < 2 && fallbackBody.parent) {
                    setTimeout(() => {
                        if (fallbackBody.parent) loadAvatar(attempt + 1);
                    }, 900 * (attempt + 1));
                    return;
                }
                console.warn('[OpenWorld3D] GLTF load error:', err);
                this.onToast(window.TeleTermI18n?.t('toast_model_error') || 'Could not load avatar.', 'error');
            }
        );
        loadAvatar(0);
    }

    updatePlayerProfile(profile) {
        if (!profile) return;
        this.playerName = profile.displayName || profile.username || 'Developer';
        this.playerLevel = profile.level || 1;
        this.overheadUi?.updateBadgeContent('player', undefined, {
            name: this.playerName,
            level: this.playerLevel
        });
    }

    initPlayerBadge() {
        if (!this.overheadUi) return;
        this.updatePlayerProfile(window.multiplayerClient?.myProfile);
        const initialStatus = this.developerPresence ? this.developerPresence.getStatusText() : '*vibing*';
        const level = this.playerLevel || 1;
        const name = this.playerName || 'Developer';
        this.overheadUi.registerBadge('player', {
            name: name,
            level: level,
            borderColor: '#00f0ff',
            statusColor: '#38bdf8',
            glowColor: 'rgba(0, 240, 255, 0.4)',
            rootObj: this.player,
            headBone: this.retargeter?.mappedBones?.Head || null,
            heightOffset: 1.95,
            statusText: initialStatus
        });

        // Listen for level progression updates
        window.addEventListener('teleterm:level-up', (e) => {
            if (e.detail?.level) {
                this.playerLevel = e.detail.level;
                if (this.overheadUi) {
                    this.overheadUi.updateBadgeLevel('player', this.playerLevel);
                }
            }
        });
        window.addEventListener('teleterm:xp-awarded', (e) => {
            if (e.detail?.level) {
                this.playerLevel = e.detail.level;
                if (this.overheadUi) {
                    this.overheadUi.updateBadgeLevel('player', this.playerLevel);
                }
            }
        });
    }

    updatePlayerBadge(statusText) {
        if (this.overheadUi) {
            this.overheadUi.updateBadgeContent('player', statusText || '*vibing*');
        }
    }

    onPlayerPresenceChange(state, text) {
        this.updatePlayerBadge(text);
        if (state === 'celebrating' && !this.isSitting) this.playPlayerEmote('Celebrate');
    }

    setupFootstepAudio() {
        if (!this.retargeter) return;
        if (!this.footstepAudio) this.footstepAudio = new FootstepAudioSystem();
        if (!this.surfaceDetector) this.surfaceDetector = new SurfaceDetector(this.worldComposition);

        this.retargeter.onFootPlant = (foot, isRunning) => {
            if (!this.player || !this.surfaceDetector || !this.footstepAudio || !this.isGrounded || this.isSitting) return;
            const ankle = this.retargeter.mappedBones[foot === 'left' ? 'LeftFoot' : 'RightFoot'];
            const contact = ankle?.getWorldPosition(_tempFootContact) ?? this.player.position;
            const surface = this.kumorin?.active ? (Math.abs(contact.x) < 3 && contact.z > 400 ? 'stone' : 'dirt')
                : this.portalHub?.active ? (
                    this.portalHub.activeWorldId === 'sky_shrine' ? 'concrete'
                    : this.portalHub.activeWorldId === 'aburaya_bath' ? (this.portalHub.realms?.aburaya_bath?.surfaceAt?.(contact.x, contact.z) || 'wood')
                    : 'grass_meadow'
                )
                : this.surfaceDetector.detect(contact.x, contact.z);
            this.footstepAudio.playFootstep(surface, isRunning);
            if (!this.inIsolatedRealm && (isRunning || surface === 'sand_dry' || surface === 'water_shallow')) {
                this.footfallEffects?.spawn(contact.x, this.getTerrainHeight(contact.x, contact.z), contact.z, surface, isRunning ? 1 : 0.58);
            }
        };
    }

    upgradeAnimeMaterials(model) {
        model.traverse(child => {
            if (child.isMesh) {
                const cName = child.name || '';
                const mName = Array.isArray(child.material)
                    ? child.material.map(m => m?.name || '').join(' ')
                    : (child.material?.name || '');
                const isFacePart = /Face|Eye|Brow|Mouth|Lash/i.test(cName) || /Face|Eye|Brow|Mouth|Lash/i.test(mName);

                // Full character & prop silhouette shadows: only exclude face/eyes/mouth/eyelashes so anime faces stay bright
                child.castShadow = !isFacePart;
                child.receiveShadow = !isFacePart;
                if (child.isSkinnedMesh && child.boundingBox) {
                    // Allow for animated limbs, cloth, and root motion beyond the rest-pose box.
                    child.boundingSphere = child.boundingBox.getBoundingSphere(new THREE.Sphere());
                    child.boundingSphere.radius += 0.50;
                }
                if (child.material) {
                    const upgradeMat = (mat) => {
                        const name = mat.name || '';
                        if (name.startsWith('Field')) return mat;
                        const isCloth = name.includes('CLOTH') || name.includes('Onepiece') || name.includes('Tops') || name.includes('Shoes');
                        const isSkin = name.includes('SKIN');
                        const isHair = name.includes('HAIR');
                        const isEyeline = name.includes('FaceEyeline');
                        const isBrow = name.includes('FaceBrow');
                        const isMouth = name.includes('FaceMouth');
                        const isIris = name.includes('EyeIris');
                        const isHighlight = name.includes('EyeHighlight');
                        const isEyeWhite = name.includes('EyeWhite');
                        const isFaceSkin = name.includes('Face_00_SKIN');

                        // Set explicit layering renderOrder on the mesh so transparent decals render in correct anatomical depth
                        if (isFaceSkin || isMouth) child.renderOrder = 0;
                        else if (isEyeWhite) child.renderOrder = 1;
                        else if (isIris) child.renderOrder = 2;
                        else if (isHighlight) child.renderOrder = 3;
                        else if (isBrow) child.renderOrder = 4;
                        else if (isEyeline) child.renderOrder = 5;

                        if (mat.map) {
                            mat.map.generateMipmaps = true;
                            mat.map.minFilter = THREE.LinearMipmapLinearFilter;
                            mat.map.magFilter = THREE.LinearFilter;
                            mat.map.anisotropy = 16;
                        }

                        // 1. Crisp Facial Feature Decals: Eyelines & Brows (Zero emissive blowout, anti-aliased contour retention)
                        if (isEyeline || isBrow) {
                            let decalColor = new THREE.Color(0xffffff);
                            if (isEyeline) decalColor.setHex(0x181820);
                            else if (isBrow) decalColor.setHex(0x2a1818);

                            return new THREE.MeshStandardMaterial({
                                name: mat.name,
                                map: mat.map || null,
                                color: decalColor,
                                emissive: new THREE.Color(0x000000),
                                emissiveIntensity: 0.0,
                                roughness: 0.75,
                                metalness: 0.0,
                                transparent: true,
                                forceSinglePass: true,
                                opacity: 1.0,
                                alphaTest: 0.02,
                                depthWrite: false,
                                polygonOffset: true,
                                polygonOffsetFactor: isEyeline ? -2.0 : -1.0,
                                polygonOffsetUnits: isEyeline ? -4.0 : -2.0,
                                side: THREE.DoubleSide
                            });
                        }

                        // 1b. Internal 3D Mouth Cavity (Teeth, Tongue, Cavity Atlas):
                        // Do NOT use polygonOffset (prevents pushing cavity forward through lips/chin)
                        // Use alphaTest: 0.5 with transparent: false to discard compression noise (eliminates dark specks around chin)
                        // Disable shadow casting/receiving to prevent dark internal self-shadowing
                        if (isMouth) {
                            child.castShadow = false;
                            child.receiveShadow = false;
                            child.renderOrder = 0;
                            return new THREE.MeshStandardMaterial({
                                name: mat.name,
                                map: mat.map || null,
                                color: new THREE.Color(0xffffff),
                                emissive: new THREE.Color(0x000000),
                                emissiveIntensity: 0.0,
                                roughness: 0.75,
                                metalness: 0.0,
                                transparent: false,
                                alphaTest: 0.5,
                                depthWrite: true,
                                polygonOffset: false,
                                side: THREE.DoubleSide
                            });
                        }

                        // 2. Anime Eyes: Luminous Iris, Specular Highlight, Crisp Sclera
                        if (isIris || isHighlight || isEyeWhite) {
                            return new THREE.MeshStandardMaterial({
                                name: mat.name,
                                map: mat.map || null,
                                color: mat.color ? mat.color.clone() : new THREE.Color(0xffffff),
                                emissive: isHighlight ? new THREE.Color(0xffffff) : (isIris ? new THREE.Color(0x112233) : new THREE.Color(0x000000)),
                                emissiveIntensity: isHighlight ? 0.35 : 0.05,
                                roughness: isHighlight ? 0.1 : 0.35,
                                metalness: 0.0,
                                transparent: true,
                                forceSinglePass: true,
                                alphaTest: (isIris || isHighlight) ? 0.01 : 0.0,
                                depthWrite: false,
                                side: THREE.DoubleSide
                            });
                        }

                        // 3. Delicate Anime Skin: Soft healthy peach complexion, zero emissive blowout, clear contours & natural depth
                        if (isSkin || isFaceSkin) {
                            return new THREE.MeshStandardMaterial({
                                name: mat.name,
                                map: mat.map || null,
                                color: new THREE.Color(mat.map ? 0xfff4ed : 0xffdfcd),
                                roughness: 0.73,
                                alphaTest: mat.alphaTest || 0,
                                side: mat.side
                            });
                        }

                        // 4. Refined Dress & Clothing Materials ("chỉn chu hơn" - tailored fabric sheen & crisp pleats)
                        if (isCloth) {
                            return new THREE.MeshPhysicalMaterial({
                                name: mat.name,
                                map: mat.map || null,
                                color: mat.color ? mat.color.clone() : new THREE.Color(0xffffff),
                                emissive: new THREE.Color(0x000000),
                                emissiveIntensity: 0.0,
                                roughness: 0.82,
                                metalness: 0.0,
                                sheen: 0.18,
                                sheenRoughness: 0.66,
                                sheenColor: new THREE.Color(0xf4e2d0),
                                transparent: mat.transparent || false,
                                forceSinglePass: true,
                                alphaTest: mat.alphaTest > 0 ? mat.alphaTest : 0.35,
                                depthWrite: true,
                                side: THREE.DoubleSide
                            });
                        }

                        // 5. Stylized Soft Anime Hair (Gentle diffuse with subtle non-glossy sheen)
                        if (isHair) {
                            return new THREE.MeshPhysicalMaterial({
                                name: mat.name,
                                map: mat.map || null,
                                color: mat.color ? mat.color.clone() : new THREE.Color(0xffffff),
                                emissive: new THREE.Color(0x000000),
                                emissiveIntensity: 0.0,
                                roughness: 0.82,
                                metalness: 0.0,
                                sheen: 0.22,
                                sheenRoughness: 0.65,
                                sheenColor: new THREE.Color(0xfff7ed),
                                clearcoat: 0.0,
                                clearcoatRoughness: 0.90,
                                transmission: 0.0,
                                thickness: 0.0,
                                ior: 1.0,
                                transparent: mat.transparent || false,
                                forceSinglePass: true,
                                alphaTest: mat.alphaTest > 0 ? mat.alphaTest : 0.45,
                                depthWrite: true,
                                side: THREE.DoubleSide
                            });
                        }

                        return mat.clone();
                    };

                    if (Array.isArray(child.material)) {
                        child.material = child.material.map(m => upgradeMat(m));
                    } else {
                        child.material = upgradeMat(child.material);
                    }
                }
            }
        });
    }

    cloneAnimeModelSafely(sourceModel) {
        const clone = SkeletonUtils.clone(sourceModel);
        clone.traverse(child => {
            if (!child.isMesh || !child.material) return;
            // SkeletonUtils remaps each skin to this clone's bones. Geometry and textures are shared.
            child.material = Array.isArray(child.material)
                ? child.material.map(material => material.clone())
                : child.material.clone();
        });
        return clone;
    }

    buildClonedAnimeNpcs(sourceModel) {
        const npcDefs = [
            { id: 'lumina', name: 'Lumina', role: 'AI Architect & Researcher', icon: 'zap', x: 6.2, z: -0.5, rotY: Math.PI * 0.95 },
            { id: 'sakura', name: 'Sakura', role: 'Spring Priestess & UI Designer', icon: 'coffee', x: 5.5, z: -6.0, rotY: -0.3 },
            { id: 'ren', name: 'Ren', role: 'Tech Scholar & Systems Hacker', icon: 'lock', x: 8.8, z: -0.5, rotY: Math.PI * 0.95 },
            { id: 'kaede', name: 'Kaede', role: 'Mechanical & Graphics Engineer', icon: 'gauge', x: -1.7, z: -20.2, rotY: Math.PI * 0.25 },
            { id: 'kaito', name: 'Kaito', role: 'Artisan Barista & Coffee Master', icon: 'coffee', ...this.interactionManager.getAnchor('hub_barista_spot').position, rotY: -Math.PI * 0.5 }
        ];

        npcDefs.forEach((def, index) => {
            const npcGroup = new THREE.Group();
            npcGroup.userData.isNpc = true;
            const ny = def.y !== undefined ? def.y : this.getTerrainHeight(def.x, def.z);
            npcGroup.position.set(def.x, ny, def.z);
            npcGroup.rotation.y = def.rotY;

            let npcMesh = null;
            let npcRetargeter = null;
            try {
                npcMesh = this.cloneAnimeModelSafely(sourceModel);
                npcRetargeter = new AvatarRetargeter(npcMesh, { defaultAnim: 'Idle', phaseOffset: index * 1.43 });
                this.applyNpcCustomStyling(npcMesh, npcRetargeter, def.id);
                npcGroup.add(npcMesh);
                npcRetargeter.update(1 / 60);
            } catch (e) {
                console.warn('[OpenWorld3D] NPC clone fallback:', e);
            }

            // Smart Contact AO patch: subtle foot-sole AO under real directional shadows, full soft shadow when shadows are off/distant.
            const contact = this.playerContactShadow.clone();
            contact.name = 'NpcContactShadow';
            contact.material = contact.material.clone();
            const realShadowsOn = !!(this.renderer?.shadowMap?.enabled && this.graphicsSettings?.shadowQuality !== 'off');
            contact.material.opacity = realShadowsOn ? 0.18 : 0.55;
            contact.scale.setScalar(realShadowsOn ? 0.58 : 0.96);
            contact.position.set(0, .024, 0);
            contact.quaternion.identity();
            npcGroup.userData.contactShadow = contact;
            npcGroup.add(contact);

            // Register with Autonomous NPC Life System
            if (npcRetargeter && this.npcLifeSystem) {
                this.npcLifeSystem.registerNpc(npcGroup, npcRetargeter, def.id);
            }
            if (npcRetargeter && this.groupEmoteSync) {
                this.groupEmoteSync.registerDancer(def.id, npcRetargeter, () => npcGroup.position, true);
            }

            // Subtle Soft Ground Aura
            const auraColor = (
                def.id === 'lumina' ? 0x00f0ff :
                def.id === 'sakura' ? 0xf472b6 :
                def.id === 'ren' ? 0xa855f7 :
                def.id === 'kaede' ? 0x10b981 :
                0xf59e0b
            );
            const ringGeo = new THREE.RingGeometry(0.39, 0.418, 24);
            ringGeo.rotateX(-Math.PI / 2);
            const ring = new THREE.Mesh(
                ringGeo,
                new THREE.MeshBasicMaterial({ color: auraColor, transparent: true, opacity: 0.30, depthWrite: false })
            );
            ring.position.y = 0.025;
            ring.visible = false;
            npcGroup.add(ring);

            Object.assign(npcGroup.userData, { id: def.id, name: def.name, ring, retargeter: npcRetargeter });
            this.npcs.push(npcGroup);
            this.scene.add(npcGroup);
        });
    }

    applyNpcCustomStyling(npcMesh, npcRetargeter, npcId) {
        if (!npcMesh) return;

        const PALETTES = {
            lumina: {
                hair: new THREE.Color('#dbeafe'),
                brow: new THREE.Color('#93c5fd'),
                eyes: new THREE.Color('#00f0ff'),
                dress: new THREE.Color('#1e293b'),
                ruffles: new THREE.Color('#cbd5e1'),
                ribbon: new THREE.Color('#00f0ff'),
                shoes: new THREE.Color('#0f172a'),
                shoesTrim: new THREE.Color('#38bdf8')
            },
            sakura: {
                hair: new THREE.Color('#f472b6'),
                brow: new THREE.Color('#fb7185'),
                eyes: new THREE.Color('#fb7185'),
                dress: new THREE.Color('#edb8ba'),
                ruffles: new THREE.Color('#f7e1cd'),
                ribbon: new THREE.Color('#9e344e'),
                shoes: new THREE.Color('#602d3a'),
                shoesTrim: new THREE.Color('#d6aa8e')
            },
            ren: {
                hair: new THREE.Color('#8b5cf6'),
                brow: new THREE.Color('#7c3aed'),
                eyes: new THREE.Color('#c084fc'),
                dress: new THREE.Color('#1e1b4b'),
                ruffles: new THREE.Color('#312e81'),
                ribbon: new THREE.Color('#a855f7'),
                shoes: new THREE.Color('#18181b'),
                shoesTrim: new THREE.Color('#6366f1')
            },
            kaede: {
                hair: new THREE.Color('#d97706'),
                brow: new THREE.Color('#b45309'),
                eyes: new THREE.Color('#f59e0b'),
                dress: new THREE.Color('#064e3b'),
                ruffles: new THREE.Color('#78350f'),
                ribbon: new THREE.Color('#b45309'),
                shoes: new THREE.Color('#451a03'),
                shoesTrim: new THREE.Color('#92400e')
            },
            kaito: {
                hair: new THREE.Color('#3e2723'),
                brow: new THREE.Color('#271b16'),
                eyes: new THREE.Color('#d97706'),
                dress: new THREE.Color('#29453c'),
                ruffles: new THREE.Color('#e6d0aa'),
                ribbon: new THREE.Color('#b45309'),
                shoes: new THREE.Color('#292524'),
                shoesTrim: new THREE.Color('#78350f')
            }
        };

        const palette = PALETTES[npcId];
        if (palette) applyAvatarPalette(npcMesh, palette);
        const communicator = npcMesh.getObjectByName('AvatarEarpiece');
        if (communicator) communicator.visible = false;

        // Attach distinct 3D anime accessory to Head bone
        const headBone = npcRetargeter?.mappedBones?.Head;
        const targetParent = headBone || npcMesh;
        let accessory = null;

        if (npcId === 'lumina') {
            accessory = this.createLuminaAccessory();
        } else if (npcId === 'sakura') {
            accessory = this.createSakuraAccessory();
        } else if (npcId === 'ren') {
            accessory = this.createRenAccessory();
        } else if (npcId === 'kaede') {
            accessory = this.createKaedeAccessory();
        } else if (npcId === 'kaito') {
            accessory = this.createKaitoAccessory();
        }

        if (accessory && targetParent) {
            accessory.traverse(part => { if (part.isMesh) part.castShadow = true; });
            targetParent.add(accessory);
        }

        if (npcId === 'kaito' && npcRetargeter?.mappedBones?.Chest) {
            const apron = this.createBaristaApron();
            apron.traverse(part => { if (part.isMesh) part.castShadow = true; });
            npcRetargeter.mappedBones.Chest.add(apron);
        }
    }

    createBaristaApron() {
        const apron = new THREE.Group();
        apron.name = 'accessory_kaito_apron';
        const linen = new THREE.MeshStandardMaterial({ color: 0xaa7956, roughness: 0.94 });
        const trim = new THREE.MeshStandardMaterial({ color: 0xd0a977, roughness: 0.86 });
        const silhouette = new THREE.Shape();
        silhouette.moveTo(-0.072, 0.047);
        silhouette.lineTo(0.072, 0.047);
        silhouette.lineTo(0.107, -0.130);
        silhouette.quadraticCurveTo(0, -0.161, -0.107, -0.130);
        silhouette.closePath();
        const cloth = new THREE.Mesh(new THREE.ShapeGeometry(silhouette, 7), linen);
        cloth.position.z = 0.118;
        cloth.rotation.x = -0.085;
        apron.add(cloth);
        const pocket = new THREE.Mesh(new RoundedBoxGeometry(0.103, 0.062, 0.013, 1, 0.008), trim);
        pocket.position.set(0.012, -0.065, 0.126);
        apron.add(pocket);
        return apron;
    }

    createLuminaAccessory() {
        const group = new THREE.Group();
        group.name = 'accessory_lumina_visor';

        // Ear clip mount on right temple
        const clipGeo = new THREE.BoxGeometry(0.02, 0.04, 0.03);
        const clipMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.9, roughness: 0.2 });
        const clip = new THREE.Mesh(clipGeo, clipMat);
        clip.position.set(0.088, 0.05, 0.04);
        group.add(clip);

        // Curved holographic neon glass visor across forehead/eyes
        const visorGeo = new THREE.CylinderGeometry(0.098, 0.098, 0.028, 24, 1, true, -Math.PI * 0.15, Math.PI * 0.45);
        const visorMat = new THREE.MeshStandardMaterial({
            color: 0x00f0ff,
            emissive: 0x00f0ff,
            emissiveIntensity: 0.75,
            transparent: true,
            opacity: 0.72,
            roughness: 0.1,
            metalness: 0.3,
            side: THREE.DoubleSide
        });
        const visor = new THREE.Mesh(visorGeo, visorMat);
        visor.position.set(0.0, 0.048, 0.015);
        group.add(visor);

        // Glowing holographic data diamond on temple
        const diamondGeo = new THREE.OctahedronGeometry(0.016, 0);
        const diamondMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
        const diamond = new THREE.Mesh(diamondGeo, diamondMat);
        diamond.position.set(0.095, 0.065, 0.045);
        group.add(diamond);

        return group;
    }

    createSakuraAccessory() {
        const group = new THREE.Group();
        group.name = 'accessory_sakura_kanzashi';

        // 5 petals forming delicate sakura blossom kanzashi on left hair
        const flowerGroup = new THREE.Group();
        flowerGroup.position.set(-0.085, 0.085, 0.045);
        flowerGroup.rotation.set(0.2, -0.6, 0.4);

        const petalMat = new THREE.MeshStandardMaterial({
            color: 0xf472b6,
            emissive: 0xfb7185,
            emissiveIntensity: 0.25,
            roughness: 0.5
        });

        for (let i = 0; i < 5; i++) {
            const angle = (i * Math.PI * 2) / 5;
            const petal = new THREE.Mesh(new THREE.ConeGeometry(0.014, 0.032, 6), petalMat);
            petal.rotation.z = angle + Math.PI / 2;
            petal.position.set(Math.cos(angle) * 0.016, Math.sin(angle) * 0.016, 0);
            flowerGroup.add(petal);
        }

        // Golden central flower core
        const coreMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 0.4 });
        const core = new THREE.Mesh(new THREE.SphereGeometry(0.01, 8, 8), coreMat);
        flowerGroup.add(core);

        // Dangling red-gold tassel cord
        const cordMat = new THREE.MeshBasicMaterial({ color: 0xe11d48 });
        const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.002, 0.05, 4), cordMat);
        cord.position.set(0, -0.032, 0.005);
        flowerGroup.add(cord);
        const bead = new THREE.Mesh(new THREE.SphereGeometry(0.006, 6, 6), coreMat);
        bead.position.set(0, -0.058, 0.005);
        flowerGroup.add(bead);

        group.add(flowerGroup);
        return group;
    }

    createRenAccessory() {
        const group = new THREE.Group();
        group.name = 'accessory_ren_hairclip';

        const clipGroup = new THREE.Group();
        clipGroup.position.set(0.088, 0.08, 0.035);
        clipGroup.rotation.set(-0.2, 0.6, -0.3);

        // Dark obsidian metal barrette
        const barretteMat = new THREE.MeshStandardMaterial({ color: 0x1e1b4b, metalness: 0.9, roughness: 0.2 });
        const barrette = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.045, 0.012), barretteMat);
        clipGroup.add(barrette);

        // Glowing faceted octagonal amethyst violet crystal
        const gemMat = new THREE.MeshStandardMaterial({
            color: 0x8b5cf6,
            emissive: 0xa855f7,
            emissiveIntensity: 0.65,
            roughness: 0.2,
            metalness: 0.1
        });
        const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.016, 0), gemMat);
        gem.position.set(0.008, 0.0, 0.002);
        clipGroup.add(gem);

        // Silver filigree cross-pin
        const pinMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.8, roughness: 0.3 });
        const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.002, 0.002, 0.055, 6), pinMat);
        pin.rotation.z = Math.PI / 4;
        clipGroup.add(pin);

        group.add(clipGroup);
        return group;
    }

    createKaedeAccessory() {
        const group = new THREE.Group();
        group.name = 'accessory_kaede_goggles';

        const goggleGroup = new THREE.Group();
        goggleGroup.position.set(0.0, 0.088, 0.082);
        goggleGroup.rotation.set(-0.35, 0, 0);

        // Dark brown leather strap around hair
        const strapMat = new THREE.MeshStandardMaterial({ color: 0x3e2723, roughness: 0.85 });
        const strap = new THREE.Mesh(new THREE.TorusGeometry(0.098, 0.007, 6, 24, Math.PI), strapMat);
        strap.rotation.x = Math.PI / 2;
        strap.position.set(0, 0, -0.02);
        goggleGroup.add(strap);

        // Steampunk brass eye-pieces with amber lenses
        const brassMat = new THREE.MeshStandardMaterial({
            color: 0xb45309,
            metalness: 0.85,
            roughness: 0.35
        });
        const lensMat = new THREE.MeshStandardMaterial({
            color: 0xf59e0b,
            emissive: 0xf59e0b,
            emissiveIntensity: 0.35,
            transparent: true,
            opacity: 0.65,
            roughness: 0.1
        });

        [-0.038, 0.038].forEach(gx => {
            const rim = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.006, 8, 16), brassMat);
            rim.position.set(gx, 0, 0.01);
            goggleGroup.add(rim);

            const lens = new THREE.Mesh(new THREE.CircleGeometry(0.022, 16), lensMat);
            lens.position.set(gx, 0, 0.012);
            goggleGroup.add(lens);
        });

        // Connecting brass bridge
        const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.025, 0.005, 0.005), brassMat);
        bridge.position.set(0, 0, 0.014);
        goggleGroup.add(bridge);

        group.add(goggleGroup);
        return group;
    }

    createKaitoAccessory() {
        const group = new THREE.Group();
        group.name = 'accessory_kaito_beret';

        const beretGroup = new THREE.Group();
        beretGroup.position.set(0.015, 0.125, -0.01);
        beretGroup.rotation.set(-0.15, 0.12, -0.15); // Slanted stylish barista beret

        // Beret crown
        const beretMat = new THREE.MeshStandardMaterial({
            color: 0x1c1917, // Charcoal barista fabric
            roughness: 0.9,
            metalness: 0.05
        });
        const crownGeo = new THREE.CylinderGeometry(0.108, 0.088, 0.045, 16);
        const crown = new THREE.Mesh(crownGeo, beretMat);
        beretGroup.add(crown);

        // Beret top button
        const button = new THREE.Mesh(new THREE.SphereGeometry(0.01, 8, 8), beretMat);
        button.position.set(0, 0.024, 0);
        beretGroup.add(button);

        // Golden Coffee Bean Emblem Pin
        const goldMat = new THREE.MeshStandardMaterial({
            color: 0xf59e0b,
            metalness: 0.85,
            roughness: 0.25,
            emissive: 0xd97706,
            emissiveIntensity: 0.2
        });
        const beanL = new THREE.Mesh(new THREE.SphereGeometry(0.009, 8, 8), goldMat);
        beanL.scale.set(0.7, 1.2, 0.7);
        beanL.position.set(0.088, 0.0, 0.035);
        beanL.rotation.set(0.2, 0.4, 0.3);
        beretGroup.add(beanL);

        group.add(beretGroup);
        return group;
    }

    createKatanaAccessory() {
        const group = new THREE.Group();
        group.name = 'accessory_ronin_katana';

        // 1. Obi Sash Mount (Frog & Cinch Loop)
        // Physically fastens to the left waist/hip of the avatar, eliminating any floating air gap
        const mountMat = new THREE.MeshPhysicalMaterial({
            color: 0x1e1b4b, // Dark indigo samurai silk sash / leather frog
            roughness: 0.65,
            metalness: 0.05,
            sheen: 0.4,
            sheenColor: new THREE.Color(0x38bdf8)
        });
        const goldMat = new THREE.MeshPhysicalMaterial({
            color: 0xd97706, // Polished brass fitting
            roughness: 0.18,
            metalness: 0.95,
            clearcoat: 0.5,
            clearcoatRoughness: 0.15
        });
        const cordMat = new THREE.MeshPhysicalMaterial({
            color: 0xe11d48, // Crimson silk sageo cord
            roughness: 0.72,
            metalness: 0.0,
            sheen: 0.8,
            sheenColor: new THREE.Color(0xffa0b0)
        });

        // Obi waist cinch loop bridging from pelvis/waist (-0.07m) out to the scabbard (-0.125m)
        const frogGeo = new THREE.BoxGeometry(0.065, 0.038, 0.045);
        const frog = new THREE.Mesh(frogGeo, mountMat);
        frog.position.set(-0.095, -0.012, 0.005);
        frog.rotation.set(0.12, 0.04, 0.18);
        group.add(frog);

        // Ornate brass Kurigata cord fitting mounted on the exterior waist band
        const kurigataGeo = new THREE.TorusGeometry(0.012, 0.004, 6, 12);
        const kurigata = new THREE.Mesh(kurigataGeo, goldMat);
        kurigata.position.set(-0.122, -0.01, 0.012);
        kurigata.rotation.y = Math.PI / 2;
        group.add(kurigata);

        // Hanging silk Sageo tassel cord dangling gracefully along the hip
        const tassel = new THREE.Mesh(new THREE.CylinderGeometry(0.003, 0.004, 0.14, 6), cordMat);
        tassel.position.set(-0.118, -0.085, 0.008);
        tassel.rotation.z = -0.15;
        group.add(tassel);

        const bead = new THREE.Mesh(new THREE.SphereGeometry(0.007, 6, 6), goldMat);
        bead.position.set(-0.115, -0.16, 0.006);
        group.add(bead);

        // 2. Katana Assembly (Hilt, Guard, Scabbard)
        // Positioned snug against the left hip surface, canted naturally (hilt up-forward, scabbard down-backward)
        const katanaGroup = new THREE.Group();
        katanaGroup.name = 'katana_scabbard_anchor';
        katanaGroup.position.set(-0.125, -0.015, 0.010);
        katanaGroup.rotation.set(0.35, 0.06, 0.18);

        // Lacquered black scabbard (saya) with authentic Japanese urushi clearcoat
        const sayaMat = new THREE.MeshPhysicalMaterial({
            color: 0x18181b,
            roughness: 0.12,
            metalness: 0.10,
            clearcoat: 0.92,
            clearcoatRoughness: 0.08
        });
        const saya = new THREE.Mesh(new THREE.CylinderGeometry(0.013, 0.011, 0.70, 8), sayaMat);
        saya.position.y = -0.22;
        katanaGroup.add(saya);

        // Golden Kojiri (scabbard end-cap)
        const kojiri = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.008, 0.025, 8), goldMat);
        kojiri.position.y = -0.56;
        katanaGroup.add(kojiri);

        // Golden brass guard (tsuba) resting at waist level
        const tsuba = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.038, 0.008, 12), goldMat);
        tsuba.position.y = 0.14;
        katanaGroup.add(tsuba);

        // Golden Habaki (blade collar)
        const habaki = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.018, 8), goldMat);
        habaki.position.y = 0.13;
        katanaGroup.add(habaki);

        // Braided cord hilt (tsuka)
        const tsukaMat = new THREE.MeshStandardMaterial({ color: 0x3f3f46, roughness: 0.8 });
        const tsuka = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.013, 0.22, 8), tsukaMat);
        tsuka.position.y = 0.25;
        katanaGroup.add(tsuka);

        // Pommel (kashira)
        const kashira = new THREE.Mesh(new THREE.SphereGeometry(0.016, 8, 8), goldMat);
        kashira.position.y = 0.36;
        katanaGroup.add(kashira);

        // Crimson Sageo cord ring around saya near mouth (koiguchi)
        const ring = new THREE.Mesh(new THREE.TorusGeometry(0.017, 0.004, 6, 12), cordMat);
        ring.position.y = 0.08;
        ring.rotation.x = Math.PI / 2;
        katanaGroup.add(ring);

        group.add(katanaGroup);
        return group;
    }

    createKemonoEarsAccessory() {
        const group = new THREE.Group();
        group.name = 'accessory_kemono_ears';

        // Attached to Head bone
        const outerMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.75 });
        const innerMat = new THREE.MeshStandardMaterial({ color: 0xfce7f3, roughness: 0.6 });

        [-0.065, 0.065].forEach((ex, idx) => {
            const earGroup = new THREE.Group();
            earGroup.position.set(ex, 0.16, 0.02);
            earGroup.rotation.set(-0.15, 0, idx === 0 ? 0.25 : -0.25);

            const outer = new THREE.Mesh(new THREE.ConeGeometry(0.038, 0.085, 4), outerMat);
            outer.rotation.y = Math.PI / 4;
            earGroup.add(outer);

            const inner = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.065, 4), innerMat);
            inner.position.set(0, -0.005, 0.012);
            inner.rotation.y = Math.PI / 4;
            earGroup.add(inner);

            group.add(earGroup);
        });

        return group;
    }

    setPreset(presetId) {
        this.savedPreset = normalizeAvatarPreset(presetId);
        try {
            localStorage.setItem('teleterm_avatar_preset', this.savedPreset);
        } catch (e) {}

        if (!this.playerMesh) return;

        // Ensure player mesh has unique material instances so tinting never affects shared assets
        if (!this.playerMaterialsCloned) {
            this.playerMesh.traverse(child => {
                if (child.isMesh && child.material) {
                    if (Array.isArray(child.material)) {
                        child.material = child.material.map(m => m.clone());
                    } else {
                        child.material = child.material.clone();
                    }
                }
            });
            this.playerMaterialsCloned = true;
        }

        this.applyAvatarAppearance(this.playerMesh, this.savedPreset);

        // 2. Remove any previous player accessory
        if (this.playerAccessory) {
            if (this.playerAccessory.parent) {
                this.playerAccessory.parent.remove(this.playerAccessory);
            }
            this.playerAccessory = null;
        }

        // 3. Attach distinct 3D accessory
        const headBone = this.retargeter?.mappedBones?.Head;
        const hipsBone = this.retargeter?.mappedBones?.Hips;

        if (this.savedPreset === 'sakura_alice') {
            this.playerAccessory = this.createSakuraAccessory();
            if (headBone) headBone.add(this.playerAccessory);
            else this.playerMesh.add(this.playerAccessory);
        } else if (this.savedPreset === 'hacker_hoodie') {
            this.playerAccessory = this.createLuminaAccessory();
            if (headBone) headBone.add(this.playerAccessory);
            else this.playerMesh.add(this.playerAccessory);
        } else if (this.savedPreset === 'kimono_ronin') {
            this.playerAccessory = this.createKatanaAccessory();
            if (hipsBone) hipsBone.add(this.playerAccessory);
            else this.playerMesh.add(this.playerAccessory);
        } else if (this.savedPreset === 'kemono_coder') {
            this.playerAccessory = this.createKemonoEarsAccessory();
            if (headBone) headBone.add(this.playerAccessory);
            else this.playerMesh.add(this.playerAccessory);
        }
        if (this.playerAccessory) {
            this.playerAccessory.traverse(part => { if (part.isMesh) part.castShadow = true; });
        }
    }

    applyAvatarAppearance(model, presetId) {
        if (model) applyAvatarPreset(model, presetId);
    }

    createHandheldItemMesh(itemDef) {
        return createHandheldItemMesh(ITEM_REGISTRY[itemDef?.id ?? itemDef] ?? itemDef);
    }

    setHandheldItem(owner, itemDef) {
        const mesh = owner.retargeter?.mappedBones?.RightHand ? this.createHandheldItemMesh(itemDef) : null;
        if (mesh) {
            mesh.traverse(part => { if (part.isMesh) part.castShadow = true; });
        }
        const profile = itemDef && GRIP_PROFILES[itemDef.gripProfile || itemDef.handPose || 'small_can'];
        attachHandheld(owner, mesh, profile);
    }

    equipHandheldItem(itemDef) {
        if (this.isCycling) this.setCycling(false);
        if (this.playerEmote || this.isSitting) this.cancelPlayerAction({ keepVehicle: true });
        this.unequipHandheldItem();
        itemDef = ITEM_REGISTRY[itemDef?.id ?? itemDef] ?? itemDef;
        if (!itemDef?.holdable || !this.retargeter?.mappedBones?.RightHand) return;
        this.setHandheldItem(this, itemDef);
        this.currentlyEquippedItemDef = this.equippedItemDef = itemDef;
    }

    unequipHandheldItem() {
        if (this.isDrinkingHolding) this.stopDrinkingHold();
        this.pendingCast = null;
        this.currentlyEquippedItemDef = this.equippedItemDef = null;
        this.zenFishing?.cancelFishing();
        this.setHandheldItem(this, null);
    }

    triggerDrinkAnimation(onSip, onFinish) {
        if (!this.retargeter) {
            if (onFinish) onFinish();
            return;
        }

        this.retargeter.playDrinkAnimation(
            2.4,
            () => {
                this.playDrinkSound();
                if (onSip) onSip();
            },
            () => {
                if (onFinish) onFinish();
            }
        );
    }

    startDrinkingHold(onSip, onFinish) {
        if (!this.retargeter?.startDrinkingHold) return;
        this.isDrinkingHolding = true;
        this.isPointerDown = false;
        this.retargeter.startDrinkingHold(
            () => {
                this.playDrinkSound();
                if (onSip) onSip();
            },
            () => {
                this.isDrinkingHolding = false;
                if (onFinish) onFinish();
            }
        );
    }

    stopDrinkingHold() {
        this.isDrinkingHolding = false;
        if (this.retargeter?.stopDrinkingHold) {
            this.retargeter.stopDrinkingHold();
        }
    }

    useHeldItem() {
        if (!this.rodTipObject) return this.useEquippedDrink();
        if (!this.canControlPlayer() || this.getGameplayOverlay() || !this.isGrounded || this.isSitting) return false;
        if (this.playerEmote) this.cancelPlayerAction();
        if (this.locomotion.speed > 0.06 || !this.handheldItemMesh?.visible) {
            this.onToast(window.TeleTermI18n?.getLanguage() === 'vi' ? 'Dừng lại để thả câu.' : 'Stop moving to cast.', 'info');
            return false;
        }
        this.zenFishing.castLine(this.player.position, this.player.rotation.y);
        return true;
    }

    useEquippedDrink() {
        if (this.isDrinkingHolding || !this.retargeter || !this.canControlPlayer() || this.getGameplayOverlay() ||
            !this.handheldItemMesh || this.retargeter.holdingUmbrella || (!this.isSitting && (!this.isGrounded || this.locomotion.speed > 0.06))) return false;
        const inventory = window.playerInventory;
        const item = inventory?.getEquippedItem();
        if (!item || !['DrinkCan', 'Coffee'].includes(item.useAnimation)) {
            return false;
        }

        if (!this.isSitting) this.cancelPlayerAction();
        const slot = inventory.equippedSlot;
        this.startDrinkingHold(null, () => {
            if (inventory.equippedSlot !== slot || inventory.getEquippedItem()?.id !== item.id) return;
            inventory.removeItem(slot);
            window.dispatchEvent(new CustomEvent('teleterm:drink-item', { detail: { itemId: item.id } }));
        });
        return true;
    }

    playDrinkSound() {
        try {
            if (!this.audioCtx) {
                this.audioCtx = window.getSharedAudioContext ? window.getSharedAudioContext() : (window.audioContextManager?.getContext() || (window.AudioContext ? new window.AudioContext() : null));
            }
            if (!this.audioCtx) return;
            const ctx = this.audioCtx;
            if (ctx.state === 'suspended') ctx.resume().catch(() => {});

            const volScale = (window.soundSettings ? window.soundSettings.getEffectivePlayerSoundsVolume() : 1.0);
            const t = ctx.currentTime;
            // 1. Pop / tab seal break
            const osc = ctx.createOscillator();
            const oscGain = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(320, t);
            osc.frequency.exponentialRampToValueAtTime(140, t + 0.08);
            oscGain.gain.setValueAtTime(0.12 * volScale, t);
            oscGain.gain.exponentialRampToValueAtTime(0.001, t + 0.08);
            osc.connect(oscGain);
            oscGain.connect(ctx.destination);
            osc.start(t);
            osc.stop(t + 0.09);

            // 2. Soft drink sip / swallow
            const bufferSize = ctx.sampleRate * 0.35;
            const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
            const data = buffer.getChannelData(0);
            for (let i = 0; i < bufferSize; i++) {
                data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (ctx.sampleRate * 0.08));
            }
            const noise = ctx.createBufferSource();
            noise.buffer = buffer;
            const filter = ctx.createBiquadFilter();
            filter.type = 'bandpass';
            filter.frequency.setValueAtTime(800, t + 0.1);
            filter.frequency.exponentialRampToValueAtTime(450, t + 0.4);
            filter.Q.value = 3.0;

            const noiseGain = ctx.createGain();
            noiseGain.gain.setValueAtTime(0.08 * volScale, t + 0.1);
            noiseGain.gain.exponentialRampToValueAtTime(0.001, t + 0.45);

            noise.connect(filter);
            filter.connect(noiseGain);
            noiseGain.connect(ctx.destination);
            noise.start(t + 0.1);
        } catch (e) {}
    }

    playVendingSound() {
        try {
            if (!this.audioCtx) {
                this.audioCtx = window.getSharedAudioContext ? window.getSharedAudioContext() : (window.audioContextManager?.getContext() || (window.AudioContext ? new window.AudioContext() : null));
            }
            if (!this.audioCtx) return;
            const ctx = this.audioCtx;
            if (ctx.state === 'suspended') ctx.resume().catch(() => {});

            const volScale = (window.soundSettings ? window.soundSettings.getEffectivePlayerSoundsVolume() : 1.0);
            const t = ctx.currentTime;
            // Mechanical motor buzz
            const osc = ctx.createOscillator();
            const oscGain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(120, t);
            osc.frequency.setValueAtTime(90, t + 0.4);
            oscGain.gain.setValueAtTime(0.10 * volScale, t);
            oscGain.gain.exponentialRampToValueAtTime(0.001, t + 0.5);
            osc.connect(oscGain);
            oscGain.connect(ctx.destination);
            osc.start(t);
            osc.stop(t + 0.52);

            // Can drop clatter into metal tray at t + 0.38
            const clatter = ctx.createOscillator();
            const clatterGain = ctx.createGain();
            clatter.type = 'triangle';
            clatter.frequency.setValueAtTime(480, t + 0.38);
            clatter.frequency.exponentialRampToValueAtTime(180, t + 0.6);
            clatterGain.gain.setValueAtTime(0.20 * volScale, t + 0.38);
            clatterGain.gain.exponentialRampToValueAtTime(0.001, t + 0.62);
            clatter.connect(clatterGain);
            clatterGain.connect(ctx.destination);
            clatter.start(t + 0.38);
            clatter.stop(t + 0.63);
        } catch (e) {}
    }

    playBicycleBellSound() {
        try {
            if (!this.audioCtx) {
                this.audioCtx = window.getSharedAudioContext ? window.getSharedAudioContext() : (window.audioContextManager?.getContext() || (window.AudioContext ? new window.AudioContext() : null));
            }
            if (!this.audioCtx) return;
            const ctx = this.audioCtx;
            if (ctx.state === 'suspended') ctx.resume().catch(() => {});

            const t = ctx.currentTime;
            // High crisp dual-tone vintage bell strike: 2450Hz and 2750Hz with bright harmonics
            [
                { offset: 0.00, freq: 2450, gain: 0.22 },
                { offset: 0.12, freq: 2750, gain: 0.25 }
            ].forEach(strike => {
                const strikeTime = t + strike.offset;
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(strike.freq, strikeTime);

                const harmonic = ctx.createOscillator();
                const harmGain = ctx.createGain();
                harmonic.type = 'triangle';
                harmonic.frequency.setValueAtTime(strike.freq * 1.5, strikeTime);

                gain.gain.setValueAtTime(strike.gain, strikeTime);
                gain.gain.exponentialRampToValueAtTime(0.0001, strikeTime + 0.42);

                harmGain.gain.setValueAtTime(strike.gain * 0.35, strikeTime);
                harmGain.gain.exponentialRampToValueAtTime(0.0001, strikeTime + 0.28);

                osc.connect(gain);
                gain.connect(ctx.destination);
                harmonic.connect(harmGain);
                harmGain.connect(ctx.destination);

                osc.start(strikeTime);
                harmonic.start(strikeTime);
                osc.stop(strikeTime + 0.45);
                harmonic.stop(strikeTime + 0.30);
            });
        } catch (e) {}
    }

    toggleThinkingPose() {
        if (this.retargeter) {
            const cur = this.retargeter.getAnimation();
            const next = cur === 'Thinking' ? 'Idle' : 'Thinking';
            if (next === 'Idle') this.cancelPlayerAction();
            else if (!this.playPlayerEmote(next)) return;
            if (this.onToast) {
                const t = window.TeleTermI18n ? window.TeleTermI18n.t.bind(window.TeleTermI18n) : null;
                const msg = next === 'Thinking' 
                    ? (t ? t('toast_pose_thinking') : 'Status: Contemplating / Deep in Thought')
                    : (t ? t('toast_pose_standing') : 'Status: Natural Standing');
                this.onToast(msg, 'info');
            }
        }
    }

    initNoticeBoardProp() {
        if (!this.interactionManager) return;
        this.interactionManager.registerAnchor({
            id: 'notice-board-village',
            type: 'notice_board',
            name: 'Village Notice Board',
            position: { ...VILLAGE_BOARD, y: this.getTerrainHeight(VILLAGE_BOARD.x, VILLAGE_BOARD.z) },
            interactionRadius: 2.6
        });
        const nbPos = { x: 8.1, y: this.getTerrainHeight(8.1, -10), z: -10 };
        this.interactionManager.registerAnchor({
            id: 'notice-board-hub',
            type: 'notice_board',
            name: 'Notice Board',
            position: nbPos,
            interactionRadius: 2.8
        });

        // Create stylized anime wooden bulletin board with glowing holographic parchment
        const boardGroup = new THREE.Group();
        const groundY = this.getTerrainHeight(nbPos.x, nbPos.z);
        boardGroup.position.set(nbPos.x, groundY, nbPos.z);
        boardGroup.rotation.y = 1.15;

        // Wooden posts
        const postMat = new THREE.MeshStandardMaterial({ color: 0x451a03, roughness: 0.8 });
        const postGeo = new THREE.CylinderGeometry(0.06, 0.07, 1.8, 8);
        const postLeft = new THREE.Mesh(postGeo, postMat);
        postLeft.position.set(-0.65, 0.9, 0);
        const postRight = new THREE.Mesh(postGeo, postMat);
        postRight.position.set(0.65, 0.9, 0);
        boardGroup.add(postLeft, postRight);

        // Wooden board backing
        const boardBackMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.7 });
        const boardBackGeo = new THREE.BoxGeometry(1.5, 0.95, 0.08);
        const boardBack = new THREE.Mesh(boardBackGeo, boardBackMat);
        boardBack.position.set(0, 1.25, 0);
        boardGroup.add(boardBack);

        // Keep the heading above passing avatars. Input hints belong to the HUD.
        const canvas = document.createElement('canvas');
        canvas.width = 768;
        canvas.height = 466;
        const ctx = canvas.getContext('2d');
        const noticeTex = new THREE.CanvasTexture(canvas);
        noticeTex.colorSpace = THREE.SRGBColorSpace;
        noticeTex.anisotropy = 4;
        const paint = () => {
            ctx.fillStyle = '#203e38';
            ctx.fillRect(0, 0, 768, 466);
            ctx.strokeStyle = '#d2a565';
            ctx.lineWidth = 8;
            ctx.strokeRect(14, 14, 740, 438);
            ctx.fillStyle = '#fff1cd';
            ctx.font = 'bold 108px Georgia, serif';
            ctx.textAlign = 'center';
            ctx.fillText(this.questManager.getLang() === 'vi' ? 'Nhiệm vụ' : 'Quests', 384, 143, 650);
            for (const side of [-1, 1]) {
                ctx.save();
                ctx.translate(384+side*164, 306);
                ctx.rotate(side*.055);
                ctx.fillStyle = '#112924';
                ctx.fillRect(-143,-101,296,220);
                ctx.fillStyle = side < 0 ? '#f5e6c8' : '#edd3a9';
                ctx.fillRect(-148,-110,296,220);
                ctx.fillStyle = '#aa3825';
                ctx.beginPath();
                ctx.arc(0,-91,13,0,Math.PI*2);
                ctx.fill();
                if (side < 0) {
                    ctx.strokeStyle = '#304944';
                    ctx.lineWidth = 13;
                    ctx.lineJoin = 'round';
                    ctx.stroke(new Path2D('M0 -28 Q-36 -50 -88 -42 V56 Q-36 48 0 70 Q36 48 88 56 V-42 Q36 -50 0 -28 V70'));
                } else {
                    ctx.beginPath();
                    ctx.arc(0,10,72,0,Math.PI*2);
                    ctx.fill();
                    ctx.fillStyle = '#ffcf6e';
                    ctx.fill(new Path2D('M0 -45 L16 -8 54 10 16 27 0 65 -16 27 -54 10 -16 -8 Z'));
                }
                ctx.restore();
            }
            noticeTex.needsUpdate = true;
        };
        paint();
        window.addEventListener('teleterm-language-changed', paint);
        noticeTex.addEventListener('dispose', () => window.removeEventListener('teleterm-language-changed', paint));
        const noticeMat = new THREE.MeshBasicMaterial({ map: noticeTex });
        const noticeMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.35, 0.82), noticeMat);
        noticeMesh.position.set(0, 1.25, 0.045);
        boardGroup.add(noticeMesh);

        this.scene.add(boardGroup);
        noticeMesh.updateWorldMatrix(true, false);
        this.overheadUi.registerPanel('quests', { matrix: noticeMesh.matrixWorld, ...noticeMesh.geometry.parameters });
    }

    syncNpcQuestMarkers(detail) {
        if (!this.overheadUi) return;
        const { activeQuest, quests } = detail || {};
        if (!quests) return;

        const npcMarkers = { lumina: null, sakura: null, ren: null, kaede: null };
        quests.forEach(q => {
            const giver = (q.giverNpc || '').toLowerCase();
            if (npcMarkers[giver] !== undefined) {
                if (q.status === 'READY_TO_CLAIM') {
                    npcMarkers[giver] = 'claimable';
                } else if (q.status === 'AVAILABLE' && npcMarkers[giver] !== 'claimable') {
                    npcMarkers[giver] = 'available';
                }
            }
        });

        // If current active quest objective involves talking to an NPC:
        if (['talk_npc', 'dance_near_npc'].includes(activeQuest?.currentStep?.type)) {
            const target = (activeQuest.currentStep.target || '').toLowerCase();
            if (npcMarkers[target] !== undefined) {
                npcMarkers[target] = activeQuest.isReadyToClaim ? 'claimable' : 'available';
            }
        }

        Object.entries(npcMarkers).forEach(([npcId, marker]) => {
            this.overheadUi.setQuestMarker(npcId, marker);
        });
    }

    /* =========================================================================
       GRAPHICS QUALITY & MINECRAFT-INSPIRED SHADERS SYSTEM
       ========================================================================= */
    initSunShaderFx() {
        if (this.sunFlareMesh) return;
        // Procedural Volumetric Radiant Sun Flare Billboard in sky (Ghibli God Rays & Corona)
        const canvas = document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 512;
        const ctx = canvas.getContext('2d');
        const rad = ctx.createRadialGradient(256, 256, 12, 256, 256, 248);
        rad.addColorStop(0.0, 'rgba(255, 255, 255, 1.0)');
        rad.addColorStop(0.12, 'rgba(255, 248, 220, 0.98)'); // Radiant anime sun core
        rad.addColorStop(0.28, 'rgba(254, 240, 138, 0.85)'); // Golden Ghibli corona
        rad.addColorStop(0.55, 'rgba(251, 146, 60, 0.35)');  // Warm peach atmospheric dispersion
        rad.addColorStop(0.80, 'rgba(244, 63, 94, 0.10)');   // Subtle sunset hue
        rad.addColorStop(1.0, 'rgba(0, 0, 0, 0.0)');
        ctx.fillStyle = rad;
        ctx.fillRect(0, 0, 512, 512);

        // Add 12 golden cinematic volumetric god-rays
        ctx.lineWidth = 4;
        for (let i = 0; i < 6; i++) {
            const angle = (i * Math.PI) / 6;
            ctx.strokeStyle = (i % 2 === 0) ? 'rgba(254, 240, 138, 0.45)' : 'rgba(255, 255, 255, 0.30)';
            ctx.beginPath();
            ctx.moveTo(256 + Math.cos(angle) * 240, 256 + Math.sin(angle) * 240);
            ctx.lineTo(256 - Math.cos(angle) * 240, 256 - Math.sin(angle) * 240);
            ctx.stroke();
        }

        const tex = new THREE.CanvasTexture(canvas);
        const geo = new THREE.PlaneGeometry(85, 85);
        const mat = new THREE.MeshBasicMaterial({
            map: tex,
            transparent: true,
            opacity: 0.95,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
            side: THREE.DoubleSide
        });

        this.sunFlareMesh = new THREE.Mesh(geo, mat);
        this.sunFlareMesh.position.set(45, 30, -55).normalize().multiplyScalar(280);
        this.sunFlareMesh.visible = (this.graphicsSettings?.shaderMode === 'enhanced');
        this.scene.add(this.sunFlareMesh);

        this._sunCamDir = new THREE.Vector3();
        this._sunToDir = new THREE.Vector3();
    }

    updateSunShaderFx() {
        const sun = this.dayNightCycle?.sunDirection;
        if (!this.sunFlareMesh || !this.camera || !sun) return;
        const volumetricActive = Boolean(this.postProcessing?.enabled && this.postProcessing?.volumetricPass?.enabled);
        this.sunFlareMesh.visible = !volumetricActive && sun.y > 0.075;
        if (!this.sunFlareMesh.visible) return;
        this.sunFlareMesh.position.copy(sun).multiplyScalar(270).add(this.camera.position);
        this.sunFlareMesh.quaternion.copy(this.camera.quaternion);

        // Sun direction from camera (zero allocations)
        this._sunToDir.copy(this.sunFlareMesh.position).sub(this.camera.position).normalize();
        this.camera.getWorldDirection(this._sunCamDir);
        const dot = this._sunCamDir.dot(this._sunToDir);

        const focus = THREE.MathUtils.smoothstep(dot, 0.55, 0.99);
        this.sunFlareMesh.material.opacity = focus * (0.12 + 0.01 * Math.sin(performance.now() * 0.0016));
        this.sunFlareMesh.scale.setScalar(0.53 + focus * 0.10);
    }

    initPostProcessing() {
        if (this.postProcessingLoad || this.graphicsSettings.platform === 'mobile') return;
        this.postProcessingLoad = import('./world/cinematic-post-processing.js?v=9')
            .then(({ CinematicPostProcessing }) => {
                this.postProcessing = new CinematicPostProcessing(this.renderer, this.scene, this.camera);
                if (this.dayNightCycle) this.dayNightCycle.postProcessing = this.postProcessing;
                const preset = (this.graphicsSettings?.platform === 'mobile') ? 'low'
                    : (this.graphicsSettings?.shaderMode === 'realism' ? 'realism' : (this.graphicsSettings?.preset || 'high'));
                this.postProcessing.setQualityPreset(preset);
                if (this.portalHub?.activeWorldId === 'ever_after') {
                    this.postProcessing.setGradingMood?.('ever_after');
                } else if (this.portalHub?.activeWorldId === 'aburaya_bath') {
                    this.postProcessing.setGradingMood?.('kataware');
                } else if (this.portalHub?.activeWorldId === 'sky_shrine') {
                    const shrine = this.portalHub.realms?.sky_shrine;
                    this.postProcessing.setGradingMood?.(shrine?.isSunshineActive ? 'sky_shrine_sun' : 'sky_shrine_storm');
                }
                console.log('[CinematicPostProcessing] Pipeline initialized with preset:', preset);
            })
            .catch(err => {
                console.warn('[CinematicPostProcessing] Failed to load module, continuing with standard renderer:', err);
            });
    }

    applyGraphicsSettings(settings) {
        if (!settings) return;
        this.graphicsSettings = { ...this.graphicsSettings, ...settings };
        if (settings.preset || settings.shaderMode || settings.platform) {
            try {
                if (typeof localStorage !== 'undefined') {
                    localStorage.setItem('teleterm_graphics_settings', JSON.stringify(this.graphicsSettings));
                }
            } catch (e) {}
        }
        this.updatePcMaxEnvironmentMaterials();

        if (this.postProcessing && (settings.preset || settings.platform || settings.shaderMode)) {
            const effectivePreset = this.graphicsSettings.platform === 'mobile' ? 'low'
                : (this.graphicsSettings.shaderMode === 'realism' ? 'realism' : this.graphicsSettings.preset);
            this.postProcessing.setQualityPreset(effectivePreset);
        }
        if (settings.platform) this.initPostProcessing();

        // Synchronize hardware platform profile with PerformanceManager and RiceFieldSystem
        if (settings.platform) {
            if (this.performanceManager) {
                this.performanceManager.applyProfile(settings.platform, false);
            }
            if (this.worldComposition?.riceFieldSystem?.setFoliageProfile) {
                this.worldComposition.riceFieldSystem.setFoliageProfile(settings.platform);
            }
        }

        // 1. Resolution Scale (DPR)
        if (this.renderer && settings.dpr !== undefined) {
            if (this.performanceManager) this.performanceManager.applyResolution(settings.dpr);
            else if (this.renderer.getPixelRatio() !== settings.dpr) this.renderer.setPixelRatio(settings.dpr);
        }

        // 2. Anti-Aliasing (Khử răng cưa & canvas rendering quality)
        if (this.canvas) {
            this.canvas.style.imageRendering = 'auto';
        }

        // 3. Shadow Quality (Off, 512 Basic, 1024 PCF, 2048 PCF Soft)
        if (this.renderer) {
            const weatherSys = this.worldComposition?.weatherSystem || this.worldComposition?.weather;
            if (this.graphicsSettings.shadowQuality === 'off') {
                this.renderer.shadowMap.enabled = false;
                if (weatherSys?.sunLight) {
                    weatherSys.sunLight.castShadow = false;
                }
            } else {
                this.renderer.shadowMap.enabled = true;
                const size = parseInt(this.graphicsSettings.shadowQuality, 10) || 512;
                // Depth comparison textures in Three r186 use PCF at every shadow resolution.
                this.renderer.shadowMap.type = THREE.PCFShadowMap;

                if (weatherSys?.sunLight) {
                    const sl = weatherSys.sunLight;
                    sl.castShadow = true;
                    sl.shadow.mapSize.width = size;
                    sl.shadow.mapSize.height = size;
                    const isRealismShadow = this.graphicsSettings?.preset === 'realism' || this.graphicsSettings?.shaderMode === 'realism';
                    const d = size <= 512 ? 18 : ((size >= 4096 || (isRealismShadow && size >= 2048)) ? 18 : 23);
                    sl.shadow.camera.near = 1.0;
                    sl.shadow.camera.far = 95;
                    sl.shadow.camera.left = -d;
                    sl.shadow.camera.right = d;
                    sl.shadow.camera.top = d;
                    sl.shadow.camera.bottom = -d;
                    sl.shadow.bias = (size >= 4096 || isRealismShadow) ? -0.00009 : -0.00012;
                    sl.shadow.normalBias = (size >= 4096 || isRealismShadow) ? 0.024 : 0.030;
                    sl.shadow.radius = size >= 4096 ? 1.6 : (isRealismShadow ? 1.8 : (size >= 1024 ? 2 : 1.5));
                    sl.shadow.camera.updateProjectionMatrix();
                    if (sl.shadow.map && (sl.shadow.map.width !== size || sl.shadow.map.height !== size)) {
                        sl.shadow.map.dispose();
                        sl.shadow.map = null;
                    }
                    weatherSys.syncSunLight?.(this.player?.position, this.dayNightCycle?.sunDirection);
                }
            }
            this.kumorin?.weather?.syncShadow?.(this, 0);
            if (this.portalHub?.active) this.portalHub.realms[this.portalHub.activeWorldId]?.syncShadow?.(this);
            this.updatePlayerContactShadow(0);
            if (this.npcLifeSystem?.agents) {
                for (const agent of this.npcLifeSystem.agents) agent.updateContactShadow?.(0);
            }
            this.renderer.shadowMap.needsUpdate = true;
        }

        // 4. Model Smoothing & Anisotropy
        const anisotropy = (this.graphicsSettings.modelSmoothing === 'high')
            ? Math.min(16, this.renderer ? this.renderer.capabilities.getMaxAnisotropy() : 8)
            : Math.min(4, this.renderer ? this.renderer.capabilities.getMaxAnisotropy() : 2);

        const updateModelTextures = (model) => {
            if (!model) return;
            model.traverse(child => {
                if (child.isMesh && child.material) {
                    const mats = Array.isArray(child.material) ? child.material : [child.material];
                    mats.forEach(mat => {
                        if (mat.map && mat.map.anisotropy !== anisotropy) {
                            mat.map.generateMipmaps = true;
                            mat.map.minFilter = THREE.LinearMipmapLinearFilter;
                            mat.map.magFilter = THREE.LinearFilter;
                            mat.map.anisotropy = anisotropy;
                            mat.map.needsUpdate = true;
                        }
                    });
                }
            });
        };
        if (this.playerMesh) updateModelTextures(this.playerMesh);
        if (this.npcs) this.npcs.forEach(npc => updateModelTextures(npc));

        // 5. Shader Mode (Vanilla Stylized vs Enhanced Anime Shader)
        this.setShaderMode(this.graphicsSettings.shaderMode || 'vanilla');

        // 5b. Sync streaming grass & progressive CC0 PBR asset preloading
        const tier = this.graphicsSettings.preset === 'realism' || this.graphicsSettings.shaderMode === 'realism'
            ? 'realism' : (this.graphicsSettings.preset || 'high');
        this.streamingGrass?.setEnabled(this.graphicsSettings.platform !== 'mobile' && tier !== 'low');
        if (this.graphicsSettings.platform !== 'mobile' && (tier === 'high' || tier === 'max' || tier === 'realism')) {
            preloadRealismPbrAssets({ tier, renderer: this.renderer });
        }

        // 6. Frame Rate Cap / Tiết kiệm pin
        this.fpsCap = this.graphicsSettings.fpsCap ?? 60;

        // 7. Smart Nametag culling mode
        if (this.overheadUi && settings.nametags) {
            this.overheadUi.setNametagMode(settings.nametags);
        }

        // 8. Environmental Time of Day Mode (auto cycle vs locked hour)
        if (settings.timeOfDayMode !== undefined) {
            const todSystem = this.worldComposition?.timeOfDay || window.timeOfDaySystem;
            if (todSystem) {
                if (!settings.timeOfDayMode || settings.timeOfDayMode === 'auto') {
                    todSystem.lockTime(null);
                } else {
                    const parts = String(settings.timeOfDayMode).split(':');
                    const h = parseFloat(parts[0]) || 0;
                    const m = parseFloat(parts[1]) || 0;
                    todSystem.lockTime(h + m / 60);
                }
            }
        }
    }

    updatePcMaxEnvironmentMaterials() {
        const isRealism = this.graphicsSettings?.preset === 'realism' || this.graphicsSettings?.shaderMode === 'realism';
        const enabled = (this.graphicsSettings?.platform === 'pc' && (this.graphicsSettings?.preset === 'max' || this.graphicsSettings?.preset === 'high')) || isRealism;
        const enhanceSurfaces = this.graphicsSettings?.preset === 'max' || isRealism;
        if (!enabled) {
            this.pcMaxMaterialEnhancer?.setRealismMode?.(false);
            this.pcMaxMaterialEnhancer?.setEnabled(false);
            return;
        }

        if (this.pcMaxMaterialEnhancer) {
            this.pcMaxMaterialEnhancer.setEnabled(true, enhanceSurfaces);
            this.pcMaxMaterialEnhancer.setRealismMode?.(isRealism);
            return;
        }

        this.pcMaxMaterialEnhancerLoad ||= import('./world/pc-max-materials.js?v=43')
            .then(({ PcMaxMaterialEnhancer }) => {
                this.pcMaxMaterialEnhancer ||= new PcMaxMaterialEnhancer(this.scene, this.renderer);
                const stillRealism = this.graphicsSettings?.preset === 'realism' || this.graphicsSettings?.shaderMode === 'realism';
                const stillEnabled = (this.graphicsSettings?.platform === 'pc' && (this.graphicsSettings?.preset === 'max' || this.graphicsSettings?.preset === 'high')) || stillRealism;
                const stillEnhance = stillEnabled && (this.graphicsSettings?.preset === 'max' || stillRealism);
                this.pcMaxMaterialEnhancer.setEnabled(stillEnabled, stillEnhance);
                this.pcMaxMaterialEnhancer.setRealismMode?.(stillEnabled && stillRealism);
            })
            .catch((error) => console.warn('[PC Max] Could not load environment material upgrade:', error));
    }

    setShaderMode(mode) {
        const isRealism = (mode === 'realism');
        const isEnhanced = (mode === 'enhanced' || isRealism);

        // Sun corona, god rays & bloom (hidden when volumetric shader handles light in Realism)
        if (this.sunFlareMesh) {
            this.sunFlareMesh.visible = (mode === 'enhanced');
        }

        // Tone Mapping Exposure & Warmth - Calibrated eye-friendly exposure in Realism & Max modes
        if (this.renderer) {
            this.renderer.toneMappingExposure = isRealism ? 0.96 : (isEnhanced ? 0.98 : 0.96);
        }

        // Camera-mounted soft avatar fill light (kept restrained to avoid flashbulb glare)
        if (this.avatarFrontLight) {
            this.avatarFrontLight.intensity = isEnhanced ? 0.10 : 0.08;
        }

        // Water System: Natural silk sky reflections without blinding chrome glare
        const ws = this.worldComposition?.waterSystem || this.worldComposition?.water;
        if (ws) {
            if (ws.waterMat) {
                ws.waterMat.roughness = isEnhanced ? 0.08 : 0.10;
                ws.waterMat.metalness = isEnhanced ? 0.18 : 0.12;
                ws.waterMat.bumpScale = isEnhanced ? 0.026 : 0.012;
            }
            if (ws.streamMat) {
                ws.streamMat.roughness = isEnhanced ? 0.09 : 0.11;
                ws.streamMat.metalness = isEnhanced ? 0.20 : 0.14;
                ws.streamMat.bumpScale = isEnhanced ? 0.028 : 0.014;
            }
            if (ws.paddyWaterMat) {
                ws.paddyWaterMat.roughness = isEnhanced ? 0.12 : 0.14;
                ws.paddyWaterMat.metalness = isEnhanced ? 0.14 : 0.10;
            }
        }

        // Atmosphere System: Restrained anime rim lighting on characters and trees
        const as = this.worldComposition?.atmosphereSystem || this.worldComposition?.atmosphere;
        if (as) {
            if (as.rimLight) {
                as.rimLight.userData.dayIntensity = isEnhanced ? 0.28 : 0.18;
                as.rimLight.color.setHex(0xfff1e6); // Soft warm golden anime rim
            }
            if (as.sunLight) {
                as.sunLight.intensity = isEnhanced ? 0.65 : 0.45;
            }
        }

        // Ghibli Atmospheric Depth Fog (Crisp horizon haze)
        if (this.scene) {
            if (isEnhanced) {
                this.scene.fog = new THREE.FogExp2(0xa8d4f8, 0.0019);
            } else {
                this.scene.fog = null;
            }
        }
    }

    optimizeSceneTexturesForGpu() {
        if (!this.renderer || !this.scene) return;
        const profile = this.performanceManager?.activeProfile || 'pc';
        const maxAnisotropy = this.renderer.capabilities?.getMaxAnisotropy?.() || 1;
        const targetAnisotropy = (profile === 'pc')
            ? Math.min(maxAnisotropy, 16)
            : (profile === 'web' ? Math.min(maxAnisotropy, 4) : Math.min(maxAnisotropy, 2));
        let count = 0;

        const isPowerOfTwo = (image) => {
            if (!image || !image.width || !image.height) return true;
            return (image.width & (image.width - 1)) === 0 && (image.height & (image.height - 1)) === 0;
        };

        this.scene.traverse((obj) => {
            if (obj.material) {
                const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
                mats.forEach(mat => {
                    ['map', 'normalMap', 'roughnessMap', 'metalnessMap', 'alphaMap', 'bumpMap'].forEach(slot => {
                        if (mat[slot] && mat[slot].isTexture && mat[slot].anisotropy !== targetAnisotropy) {
                            mat[slot].anisotropy = targetAnisotropy;
                            if (mat[slot].image && isPowerOfTwo(mat[slot].image)) {
                                mat[slot].generateMipmaps = true;
                            }
                            mat[slot].needsUpdate = true;
                            count++;
                        }
                    });
                });
            }
        });
        console.log(`[GPU Optimization] Applied ${targetAnisotropy}x hardware anisotropic filtering to ${count} scene textures (${profile.toUpperCase()} profile).`);
    }

    setTheme(theme) {
        if (!this.scene) return;
        const isLight = (theme === 'light');

        // Calibrate tone mapping exposure & atmospheric lighting
        if (this.renderer) {
            const isRealism = Boolean(this.postProcessing?.isRealismMode?.() || this.graphicsSettings?.shaderMode === 'realism');
            this.renderer.toneMappingExposure = isRealism ? 0.96 : (isLight ? 0.98 : 0.95);
        }

        const atmos = this.worldComposition?.atmosphereSystem || this.worldComposition?.atmosphere;
        if (atmos) {
            if (isLight) {
                // Claude Paper Cream: Pristine, warm, bright anime daytime
                if (atmos.sunLight) {
                    atmos.sunLight.color.setHex(0xfff8ee);
                    atmos.sunLight.intensity = 1.30;
                }
                if (atmos.hemiLight) {
                    atmos.hemiLight.color.setHex(0xe8f0fe);
                    atmos.hemiLight.groundColor.setHex(0x86efac);
                    atmos.hemiLight.intensity = 0.68;
                }
                if (this.scene.fog) {
                    this.scene.fog.color.setHex(0xdbeafe);
                }
            } else {
                // Claude Obsidian: Calming warm twilight / evening ambience
                if (atmos.sunLight) {
                    atmos.sunLight.color.setHex(0xffd7a8);
                    atmos.sunLight.intensity = 1.15;
                }
                if (atmos.hemiLight) {
                    atmos.hemiLight.color.setHex(0xa5b4fc);
                    atmos.hemiLight.groundColor.setHex(0x1e293b);
                    atmos.hemiLight.intensity = 0.55;
                }
                if (this.scene.fog) {
                    this.scene.fog.color.setHex(0x1e1b4b);
                }
            }
        }
        console.log(`[OpenWorld3D] Theme calibrated to: ${theme}`);
    }

    /* =========================================================================
       SEATING & INTERACTIVE ANCHORS
       ========================================================================= */
    alignToSeat(anchor) {
        const seatPos = this.interactionManager.getSeatSlotPosition(anchor.id, 'player', this.player.position) || anchor.position;
        this.player.position.x = seatPos.x;
        this.player.position.z = seatPos.z;
        const ty = seatPos.y !== undefined ? seatPos.y : this.getTerrainHeight(seatPos.x, seatPos.z);
        this.player.position.y = ty;
        this.player.rotation.y = anchor.rotationY || 0;

        this.updatePlayerContactShadow(0);
    }

    sitDown(anchor) {
        if (this.isCycling) this.setCycling(false);
        if (this.isSitting) return;
        if (!anchor) return;
        if (!this.interactionManager.claimAnchor(anchor.id, 'player', this.player.position)) {
            if (this.onToast) {
                const i18n = window.TeleTermI18n;
                const isVi = i18n?.getLanguage?.() === 'vi';
                const occupantId = this.interactionManager.getOccupants?.(anchor.id)?.[0];
                const occName = occupantId
                    ? (this.npcs.find(n => n.userData?.id === occupantId)?.userData?.name ??
                        window.multiplayerClient?.remotePlayers?.get(occupantId)?.username)
                    : null;
                const msg = occName
                    ? (isVi ? `Ghế đang có ${occName} ngồi` : `Occupied by ${occName}`)
                    : (i18n ? i18n.t('toast_seat_occupied') : 'This seat is currently occupied!');
                this.onToast(msg, 'warning');
            }
            return;
        }
        this.cancelPlayerAction();
        // Flush standing position before locking the seat so server proximity matches immediately.
        window.multiplayerClient?.sendMovementTick?.();
        this.isSitting = true;
        this.currentSeatAnchor = anchor;
        this.seatRevision = (this.seatRevision || 0) + 1;
        this.resetJump();
        this.locomotion.reset();
        this.alignToSeat(anchor);

        if (this.retargeter) {
            if (this.retargeter.setSeatConfig) {
                this.retargeter.setSeatConfig(anchor);
            }
            this.retargeter.setAnimation(anchor.defaultAnim || 'SitIdle');
        }

        // Dynamic katana pose adjustment when seated (rests gently along chair side)
        if (this.playerAccessory && this.playerAccessory.name === 'accessory_ronin_katana') {
            const anchorK = this.playerAccessory.getObjectByName('katana_scabbard_anchor');
            if (anchorK) {
                anchorK.rotation.x = 0.58;
                anchorK.position.z = -0.015;
            }
        }

        if (this.onToast) {
            const t = window.TeleTermI18n ? window.TeleTermI18n.t.bind(window.TeleTermI18n) : null;
            const anchorLabel = (t && anchor.labelKey) ? t(anchor.labelKey) : anchor.label;
            this.onToast(t ? t('toast_seated', { label: anchorLabel }) : `Seated: ${anchorLabel}`, 'info');
        }

        window.dispatchEvent(new CustomEvent('teleterm:sit-down', {
            detail: { category: anchor.category, anchorId: anchor.id }
        }));
    }

    loadCustomModel(modelUrl) {
        if (!modelUrl) return;
        const loader = new GLTFLoader();
        loader.load(
            modelUrl,
            (gltf) => {
                const newModel = gltf.scene;
                const inspection = HumanoidContract.mapSkeleton(newModel);
                console.log('[OpenWorld3D] Custom model inspection:', inspection);

                if (!inspection.isCompatible) {
                    if (this.onToast) {
                        const t = window.TeleTermI18n ? window.TeleTermI18n.t.bind(window.TeleTermI18n) : null;
                        this.onToast(t ? t('toast_model_incompatible') : 'Model incompatible with Humanoid bone structure!', 'warning');
                    }
                    return;
                }

                if (this.playerMesh) {
                    this.player.remove(this.playerMesh);
                }

                const box = new THREE.Box3().setFromObject(newModel);
                const size = box.getSize(new THREE.Vector3());
                const targetHeight = 1.68;
                const scale = targetHeight / (size.y || 1);
                newModel.scale.set(scale, scale, scale);

                this.upgradeAnimeMaterials(newModel);

                newModel.position.y = 0;
                this.playerMesh = newModel;
                this.playerMesh.userData ||= {};
                this.playerMesh.userData.isAvatar = true;
                this.characterMeshMaster = newModel;
                this.player.add(newModel);

                if (window.multiplayerClient && typeof window.multiplayerClient.onMasterMeshLoaded === 'function') {
                    window.multiplayerClient.onMasterMeshLoaded(newModel);
                }

                const curAnim = this.isSitting ? (this.currentSeatAnchor?.defaultAnim || 'SitIdle') : (this.retargeter ? this.retargeter.getAnimation() : 'Idle');
                this.retargeter = new AvatarRetargeter(newModel, { defaultAnim: curAnim });
                this.kinematics = this.retargeter;
                this.setupFootstepAudio();
                if (this.overheadUi && this.retargeter.mappedBones?.Head) {
                    this.overheadUi.setHeadBone('player', this.retargeter.mappedBones.Head);
                }
                this.applyGraphicsSettings(this.graphicsSettings);

                if (this.onToast) {
                    const t = window.TeleTermI18n ? window.TeleTermI18n.t.bind(window.TeleTermI18n) : null;
                    this.onToast(t ? t('toast_avatar_loaded', { status: inspection.status }) : `Custom avatar loaded (${inspection.status})!`, 'info');
                }
            },
            undefined,
            (err) => {
                console.error('[OpenWorld3D] GLTF custom model load error:', err);
                if (this.onToast) {
                    const t = window.TeleTermI18n ? window.TeleTermI18n.t.bind(window.TeleTermI18n) : null;
                    this.onToast(t ? t('toast_model_error') : 'Error loading 3D model.', 'error');
                }
            }
        );
    }

    standUp() {
        if (!this.isSitting) return;
        const anchor = this.currentSeatAnchor;
        const position = this.player.position;
        if (anchor) {
            const yaw = anchor.rotationY || 0;
            const offsetX = anchor.category === 'bench' ? Math.sin(yaw) * 0.65 : (anchor.exitOffset?.x ?? 0);
            const offsetZ = anchor.category === 'bench' ? Math.cos(yaw) * 0.65 : (anchor.exitOffset?.z ?? 0);
            const x = position.x + offsetX;
            const z = position.z + offsetZ;
            const exit = this.collisionSystem?.resolveCollision(position.x, position.z, x, z);
            position.set(exit?.x ?? x, this.getTerrainHeight(exit?.x ?? x, exit?.z ?? z), exit?.z ?? z);
            this.interactionManager.releaseAnchor(anchor.id, 'player');
        }
        this.isSitting = false;
        this.currentSeatAnchor = null;
        this.isCinematicCamera = false;
        this.locomotion.reset();
        this.resetJump();
        this.retargeter?.setSeatConfig(null);
        this.retargeter?.setAnimation('Idle');

        // Restore upright standing katana pose
        if (this.playerAccessory && this.playerAccessory.name === 'accessory_ronin_katana') {
            const anchorK = this.playerAccessory.getObjectByName('katana_scabbard_anchor');
            if (anchorK) {
                anchorK.rotation.x = 0.35;
                anchorK.position.z = 0.010;
            }
        }
    }

    resetJump() {
        this.keys.jump = false;
        this.jumpConsumed = false;
        this.jumpWasHeld = false;
        this.jumpBufferTimer = 0;
        this.jumpTimer = 0;
        this.coyoteTimer = 0;
        this.verticalVelocity = 0;
        this.landingSpringTime = 999;
        this.isGrounded = true;
        this.jumpState = 'GROUNDED';
        if (this.retargeter) {
            this.retargeter.setJumpState('GROUNDED');
            this.retargeter.landingSpringTime = 999;
            this.retargeter.airBlendWeight = 0;
            this.retargeter.airTime = 0;
        }
    }

    teleportPlayer(x, z) {
        if (this.isCycling) this.setCycling(false);
        if (!this.player) return;
        if (this.isSitting) this.standUp();
        this.clearPlayerInput();
        this.playerEmote = null;
        if (this.retargeter && Object.hasOwn(EMOTE_DURATION, this.retargeter.getAnimation())) {
            this.retargeter.phaseLockEmoteTime = null;
            this.retargeter.setAnimation('Idle');
        }
        this.resetJump();
        this.retargeter?.footContact.reset();
        const exit = !this.inIsolatedRealm && this.collisionSystem?.buildingExit?.(x,z);
        if (exit) ({x,z} = exit);
        const position = this.player.position.set(x, this.getTerrainHeight(x, z), z);
        this.cameraFollowY = position.y;
        this.updatePlayerContactShadow(0);
        this.zenFishing?.cancelFishing();
        this.updateCamera(0);
        window.multiplayerClient?.sendMovementTick?.();
        return position;
    }

    getGameplayOverlay() {
        return document.querySelector(gameplayOverlaySelector);
    }

    canControlPlayer() {
        return !this.contextLost && !this.kumorin?.busy && !this.kumorin?.dialog.open &&
            !this.portalHub?.busy && !this.portalHub?.dialog?.open &&
            this.isExploreMode && !document.body.classList.contains('mode-focus') &&
            !window.desktopLauncher?.isLauncherVisible && !window.isPhotoModeActive &&
            !this.isTypingInDiegeticKiosk && !this.worldComposition?.toriiWarp?.isWarping;
    }

    setAutoRun(active) {
        if (active && (!this.canControlPlayer() || this.getGameplayOverlay())) return;
        if (active) this.cancelPlayerAction();
        this.keys.autoRun = active;
        this.autoRunButton?.setAttribute('aria-pressed', String(active));
    }

    clearPlayerInput() {
        this.setAutoRun(false);
        this.pressedMovementKeys.clear();
        for (const key in this.keys) this.keys[key] = false;
        this.jumpConsumed = false;
        this.jumpWasHeld = false;
        this.jumpBufferTimer = 0;
        this.releaseJoystick();
        this.isPointerDown = false;
        this.cameraTouchId = null;
        this.pinchTouchId = null;
        this.pinchDistStart = null;
        if (this.isDrinkingHolding) this.stopDrinkingHold();
        this.locomotion.reset();
    }

    handleInteractAction(expectedKey = null) {
        if (!this.canControlPlayer() || this.getGameplayOverlay() || isTextInput(document.activeElement)) return false;
        this.checkInteractions();
        const target = this.activeInteractTarget;
        if (!target || (expectedKey !== null && target.key !== expectedKey)) return false;
        this.setAutoRun(false);
        this.activateInteraction(target);
        if (this.getGameplayOverlay() || this.isTypingInDiegeticKiosk) this.clearPlayerInput();
        this.checkInteractions(!this.canControlPlayer() || !!this.getGameplayOverlay());
        return true;
    }

    playPlayerEmote(animation) {
        if (this.isCycling) this.setCycling(false);
        if (!this.retargeter || !this.isGrounded || !this.canControlPlayer()) return false;
        this.cancelPlayerAction();
        this.playerEmote = { animation, remaining: EMOTE_DURATION[animation] ?? 3.0 };
        this.retargeter.setAnimation(animation);
        this.timeOfDayQuestManager?.onPlayerEmote(animation, this);
        return true;
    }

    canCancelPlayerAction() {
        const pose = this.retargeter?.getAnimation();
        return this.isSitting || this.isCycling || !!this.keys.autoRun ||
            this.isDrinkingHolding || !!this.retargeter?.drinkAnimState ||
            !!(this.zenFishing && this.zenFishing.state !== 'IDLE') ||
            !!this.worldComposition?.bambooOnsen?.isPlayerSoaking ||
            !!this.worldComposition?.umihara?.isRidingTrain ||
            (pose != null && Object.hasOwn(EMOTE_DURATION, pose));
    }

    cancelPlayerAction({ keepVehicle = false } = {}) {
        if (!this.canCancelPlayerAction()) return false;

        const wasDrinking = this.isDrinkingHolding || !!this.retargeter?.drinkAnimState;
        if (this.keys.autoRun) this.setAutoRun(false);
        if (this.isCycling && !keepVehicle) this.setCycling(false);
        if (this.isDrinkingHolding) this.stopDrinkingHold();
        if (this.retargeter?.drinkAnimState) this.retargeter.drinkAnimState = null;
        if (this.isSitting && !wasDrinking) this.standUp();
        if (this.zenFishing?.state && this.zenFishing.state !== 'IDLE') this.zenFishing.cancelFishing();
        const onsen = this.worldComposition?.bambooOnsen;
        if (onsen?.isPlayerSoaking) onsen.toggleSoaking(this.player.position);
        const umihara = this.worldComposition?.umihara;
        if (umihara?.isRidingTrain) umihara.exitTrain(this);

        this.playerEmote = null;
        if (this.retargeter && Object.hasOwn(EMOTE_DURATION, this.retargeter.getAnimation())) {
            this.retargeter.phaseLockEmoteTime = null;
            this.retargeter.setAnimation('Idle');
        }
        return true;
    }

    updatePlayerAction(delta, blocked) {
        const emote = this.playerEmote;
        if (emote && this.retargeter?.getAnimation() !== emote.animation) this.playerEmote = null;
        else if (emote && (emote.remaining -= delta) <= 0) this.cancelPlayerAction();

        const show = !blocked && this.canCancelPlayerAction();
        if (show !== this.showCancelAction) {
            this.showCancelAction = show;
            this.cancelActionButton?.classList.toggle('hidden', !show);
            this.mobileEmotesButton?.classList.toggle('hidden', show);
        }
        if (this.mobileCastButton) {
            const state = this.zenFishing?.state;
            const action = blocked || !this.rodTipObject || this.isSitting ? null :
                state === 'IDLE' ? 'action_cast' : state === 'BITE' ? 'action_reel' :
                state === 'CASTING' ? 'action_casting' : state === 'REELING' ? 'action_reeling' : 'action_waiting';
            if (action !== this.castAction) {
                this.castAction = action;
                this.mobileCastButton.classList.toggle('hidden', !action);
                if (action) {
                    this.mobileCastButton.disabled = state !== 'IDLE' && state !== 'BITE';
                    this.mobileCastButton.dataset.i18n = action;
                    this.mobileCastButton.textContent = window.TeleTermI18n?.t(action) || 'Cast';
                }
            }
        }
        if (this.mobileDrinkButton) {
            const drink = this.currentlyEquippedItemDef?.useAnimation;
            const canDrink = !blocked && !this.isDrinkingHolding && (drink === 'DrinkCan' || drink === 'Coffee');
            if (canDrink !== this.showDrinkAction) {
                this.showDrinkAction = canDrink;
                this.mobileDrinkButton.classList.toggle('hidden', !canDrink);
            }
        }
    }

    openKiosk() {
        this.diegeticKiosk?.setFocus(true);
    }

    updateCycleRig(owner, parent, rig, riding, distance, delta) {
        updateCycleRig(owner, parent, rig, this.worldComposition?.landmarks?.bikeTemplate, riding, distance, delta);
        if (owner?.cycleVisual?.bike && !owner.cycleVisual.shadowsEnabled) {
            owner.cycleVisual.bike.traverse(part => { if (part.isMesh) part.castShadow = true; });
            owner.cycleVisual.shadowsEnabled = true;
        }
    }

    setCycling(riding) {
        if (this.isCycling === riding) return;
        if (riding) {
            this.cancelPlayerAction();
            window.playerInventory?.unequip();
            this.player.rotation.y = 0;
        }
        this.clearPlayerInput();
        this.resetJump();
        this.isCycling = riding;
        this.updateCycleRig(this, this.player, this.retargeter, riding, 0, 0);
        const button = document.getElementById('btn-mobile-jump');
        const label = button?.querySelector('[data-i18n]');
        if (label) {
            label.dataset.i18n = riding ? 'action_bell' : 'action_jump';
            label.textContent = window.TeleTermI18n?.t(label.dataset.i18n) ?? (riding ? 'Bell' : 'Jump');
            const icon = button.querySelector('.tt-icon');
            if (icon && window.TeleTermIcons) icon.innerHTML = window.TeleTermIcons.render(riding ? 'bell' : 'chevron-up', { size: 16 });
        }
    }

    requestJump() {
        if (this.isCycling) return this.playBicycleBellSound();
        this.cancelPlayerAction();
        this.jumpBufferTimer = 0.14;
    }

    bindInputEvents() {
        // Ensure 3D viewport canvas can capture DOM focus cleanly
        this.canvas.setAttribute('tabindex', '0');

        const focusWorldCanvas = () => {
            if (document.activeElement && document.activeElement !== this.canvas && document.activeElement !== document.body) {
                try { document.activeElement.blur(); } catch (e) {}
            }
            try { this.canvas.focus(); } catch (e) {}
        };

        // Prevent browser context menu on 3D canvas
        this.canvas.addEventListener('contextmenu', (e) => {
            e.preventDefault();
        });

        this.isDrinkingHolding = false;

        // Desktop Mouse Drag Orbit Controls & single-click item use (Sections 11 & 12)
        this.canvas.addEventListener('mousedown', (e) => {
            if (!this.canControlPlayer() || this.getGameplayOverlay()) return;
            focusWorldCanvas();

            const isExplore = document.body.classList.contains('mode-explore');
            const equippedItem = window.playerInventory?.getEquippedItem() || this.equippedItemDef;
            if (e.button === 2 && isExplore && this.useEquippedDrink()) {
                e.preventDefault();
                e.stopPropagation();
                return;
            }

            if (isExplore && this.rodTipObject && equippedItem?.id === this.equippedItemDef?.id) {
                if (e.button === 2) {
                    // Right click with bamboo rod: Open Fish Dex encyclopedia
                    e.preventDefault();
                    e.stopPropagation();
                    this.fishDexModal?.toggle();
                    return;
                }
            }

            // Normal left-click / orbit behavior
            this.pendingCast = e.button === 0 && (this.rodTipObject || ['DrinkCan', 'Coffee'].includes(equippedItem?.useAnimation)) ? { x: e.clientX, y: e.clientY } : null;
            this.isPointerDown = true;
            this.previousPointer.x = e.clientX;
            this.previousPointer.y = e.clientY;
        });

        this.canvas.addEventListener('pointerdown', () => {
            if (this.canControlPlayer() && !this.getGameplayOverlay()) focusWorldCanvas();
        });

        window.addEventListener('mousemove', (e) => {
            if (!this.isPointerDown || this.isDrinkingHolding) return;
            if (this.pendingCast && Math.hypot(e.clientX - this.pendingCast.x, e.clientY - this.pendingCast.y) > 5) {
                this.pendingCast = null;
            }
            const deltaX = e.clientX - this.previousPointer.x;
            const deltaY = e.clientY - this.previousPointer.y;

            const sensX = this.mouseSensitivity || 0.005;
            const sensY = (this.mouseSensitivity ? this.mouseSensitivity * 0.8 : 0.004) * (this.invertY ? -1 : 1);

            this.targetCameraRotation.yaw -= deltaX * sensX;
            this.targetCameraRotation.pitch = Math.max(-0.22, Math.min(0.52, this.targetCameraRotation.pitch + deltaY * sensY));

            this.previousPointer.x = e.clientX;
            this.previousPointer.y = e.clientY;
        });

        // Live Reactive Universal Settings Listener
        window.addEventListener('teleterm:setting-changed', (e) => {
            const { category, key, value } = e.detail || {};
            if (category === 'controls') {
                if (key === 'mouseSensitivity') this.mouseSensitivity = parseFloat(value);
                if (key === 'invertY') this.invertY = Boolean(value);
                if (key === 'cameraFov' && this.camera) {
                    const fov = parseInt(value, 10);
                    if (fov >= 50 && fov <= 110) {
                        this.camera.fov = fov;
                        this.camera.updateProjectionMatrix();
                    }
                }
                if (key === 'cameraDistance') {
                    this.targetCameraDistance = parseFloat(value);
                }
            }
            if (category === 'gameui') {
                if (key === 'inworldHolograms') {
                    this.inworldHologram?.setEnabled(Boolean(value));
                }
                if (key === 'showMinimap' && this.minimapRadarSystem) {
                    this.minimapRadarSystem.setVisible(Boolean(value));
                }
            }
        });

        window.addEventListener('mouseup', (e) => {
            if (this.pendingCast && this.isPointerDown && e.button === 0 && e.target === this.canvas) {
                this.useHeldItem();
            }
            this.pendingCast = null;
            this.isPointerDown = false;
        });

        this.canvas.addEventListener('wheel', (e) => {
            if (!this.canControlPlayer() || this.getGameplayOverlay()) return;
            e.preventDefault();
            this.targetCameraDistance = Math.max(2.6, Math.min(10.0, this.targetCameraDistance + e.deltaY * 0.005));
        }, { passive: false });

        // Prevent iOS Safari multi-touch browser gesture zoom
        ['gesturestart', 'gesturechange', 'gestureend'].forEach(evt => {
            window.addEventListener(evt, (e) => e.preventDefault(), { passive: false });
            document.addEventListener(evt, (e) => e.preventDefault(), { passive: false });
        });

        // Touch Orbit & Pinch Zoom (Strict separation of joystick thumb vs camera orbit vs pinch zoom)
        window.addEventListener('touchstart', (e) => {
            if (!this.canControlPlayer() || this.getGameplayOverlay()) return;
            for (let i = 0; i < e.changedTouches.length; i++) {
                const touch = e.changedTouches[i];
                const target = touch.target;

                if (target && (
                    target.tagName === 'BUTTON' ||
                    target.tagName === 'INPUT' ||
                    target.tagName === 'TEXTAREA' ||
                    target.tagName === 'SELECT' ||
                    target.tagName === 'A' ||
                    target.closest('button') ||
                    target.closest('a') ||
                    target.closest('input') ||
                    target.closest('textarea') ||
                    target.closest('select') ||
                    target.closest('#virtual-joystick-zone') || 
                    target.closest('.mobile-rpg-actions') || 
                    target.closest('#player-inventory-hotbar') ||
                    target.closest('.cyber-top-nav') || 
                    target.closest('#deck-terminal-screen') || 
                    target.closest('.cyber-thumb-deck') ||
                    target.closest('.thumb-scroll-track') ||
                    target.closest('.t-btn') ||
                    target.closest('#mmo-chat-container') ||
                    target.closest('.mmo-chat-container') ||
                    target.closest('.floating-chat-pill') ||
                    target.closest('#btn-floating-chat-open') ||
                    target.closest('#lofi-vibe-panel') ||
                    target.closest('.lofi-vibe-panel') ||
                    target.closest('.btn-toggle-terminal') ||
                    target.closest('.world-interact-prompt') ||
                    target.closest('.anime-dialogue-card') ||
                    target.closest('.anime-dialogue-overlay') ||
                    target.closest('.vn-overlay') ||
                    target.closest('.vn-card-wrap') ||
                    target.closest('.radial-emote-overlay') ||
                    target.closest('#hud-sessions-deck') ||
                    target.closest('#top-xp-hud-capsule') ||
                    target.closest('.tools-drawer') ||
                    target.closest('#tools-drawer-overlay') ||
                    target.closest('.cyber-modal-overlay') ||
                    target.closest('.cyber-modal-card') ||
                    target.closest('.modal') ||
                    target.closest('.dialog') ||
                    target.closest('.modal-backdrop') ||
                    target.closest('.mobile-tools-drawer-overlay') ||
                    target.closest('.mobile-tools-drawer-sheet') ||
                    target.closest('#trail-atlas, #trail-bearing, #kumorin-guide, #kumorin-dialog, #portal-realm-guide, #portal-realm-dialog') ||
                    target.closest('#modal-mobile-full-tools') ||
                    target.closest('.mob-tool-tile') ||
                    target.closest('[data-mob-action]') ||
                    target.closest('.nav-tab-btn') ||
                    target.closest('.mobile-tools-trigger-btn') ||
                    target.closest('#btn-mobile-tools-drawer')
                )) {
                    continue;
                }

                if (this.cameraTouchId === null && touch.identifier !== this.joystickTouchId) {
                    this.cameraTouchId = touch.identifier;
                    this.lastTouchPos.x = touch.clientX;
                    this.lastTouchPos.y = touch.clientY;
                    if (e.cancelable) e.preventDefault();
                } else if (this.pinchTouchId === null && touch.identifier !== this.cameraTouchId && touch.identifier !== this.joystickTouchId) {
                    this.pinchTouchId = touch.identifier;
                    let tCam = null;
                    for (let j = 0; j < e.touches.length; j++) {
                        if (e.touches[j].identifier === this.cameraTouchId) {
                            tCam = e.touches[j];
                            break;
                        }
                    }
                    if (tCam) {
                        const dx = tCam.clientX - touch.clientX;
                        const dy = tCam.clientY - touch.clientY;
                        this.pinchDistStart = Math.hypot(dx, dy);
                    }
                    if (e.cancelable) e.preventDefault();
                }
            }
        }, { passive: false });

        window.addEventListener('touchmove', (e) => {
            // 1. Two-finger Pinch Zoom (ONLY between camera touches, joystick thumb never triggers pinch zoom)
            if (this.cameraTouchId !== null && this.pinchTouchId !== null) {
                let tCam = null;
                let tPinch = null;
                for (let i = 0; i < e.touches.length; i++) {
                    if (e.touches[i].identifier === this.cameraTouchId) tCam = e.touches[i];
                    else if (e.touches[i].identifier === this.pinchTouchId) tPinch = e.touches[i];
                }

                if (tCam && tPinch) {
                    if (e.cancelable) e.preventDefault();
                    const dx = tCam.clientX - tPinch.clientX;
                    const dy = tCam.clientY - tPinch.clientY;
                    const dist = Math.hypot(dx, dy);
                    if (this.pinchDistStart && this.pinchDistStart > 0) {
                        const factor = this.pinchDistStart / Math.max(1, dist);
                        this.targetCameraDistance = Math.max(2.2, Math.min(7.5, this.targetCameraDistance * factor));
                    }
                    this.pinchDistStart = dist;
                    this.lastTouchPos.x = tCam.clientX;
                    this.lastTouchPos.y = tCam.clientY;
                    return;
                } else {
                    this.pinchTouchId = null;
                    this.pinchDistStart = null;
                }
            }

            // 2. Single-finger Camera Orbit (Rotates smoothly while joystick thumb is held)
            if (this.cameraTouchId === null) return;

            for (let i = 0; i < e.changedTouches.length; i++) {
                const touch = e.changedTouches[i];
                if (touch.identifier === this.cameraTouchId) {
                    if (e.cancelable) e.preventDefault();
                    let deltaX = touch.clientX - this.lastTouchPos.x;
                    let deltaY = touch.clientY - this.lastTouchPos.y;

                    const isForceLandscape = document.body.classList.contains('force-landscape') && window.innerWidth < window.innerHeight;
                    if (isForceLandscape) {
                        const rawDx = deltaX;
                        const rawDy = deltaY;
                        deltaX = rawDy;
                        deltaY = -rawDx;
                    }

                    this.targetCameraRotation.yaw -= deltaX * 0.0075;
                    this.targetCameraRotation.pitch = Math.max(-0.25, Math.min(0.52, this.targetCameraRotation.pitch + deltaY * 0.006));

                    this.lastTouchPos.x = touch.clientX;
                    this.lastTouchPos.y = touch.clientY;
                    break;
                }
            }
        }, { passive: false });

        const endTouch = (e) => {
            for (let i = 0; i < e.changedTouches.length; i++) {
                const id = e.changedTouches[i].identifier;
                if (id === this.joystickTouchId) {
                    this.releaseJoystick();
                }
                if (id === this.pinchTouchId) {
                    this.pinchTouchId = null;
                    this.pinchDistStart = null;
                }
                if (id === this.cameraTouchId) {
                    this.cameraTouchId = null;
                    if (this.pinchTouchId !== null) {
                        for (let j = 0; j < e.touches.length; j++) {
                            if (e.touches[j].identifier === this.pinchTouchId) {
                                this.cameraTouchId = this.pinchTouchId;
                                this.lastTouchPos.x = e.touches[j].clientX;
                                this.lastTouchPos.y = e.touches[j].clientY;
                                break;
                            }
                        }
                        this.pinchTouchId = null;
                        this.pinchDistStart = null;
                    }
                }
            }
        };

        window.addEventListener('touchend', endTouch, { passive: true });
        window.addEventListener('touchcancel', endTouch, { passive: true });

        // Keyboard Controls
        const focusLost = () => this.clearPlayerInput();
        window.addEventListener('blur', focusLost);
        document.addEventListener('visibilitychange', () => {
            if (document.hidden) focusLost();
        });
        document.addEventListener('focusin', e => {
            if (isTextInput(e.target)) focusLost();
        });

        window.addEventListener('keydown', (e) => {
            if (!this.canControlPlayer()) return;
            const overlay = this.getGameplayOverlay();
            const code = e.code;
            if (code === 'Escape') {
                if (this.worldComposition?.umihara?.isRidingTrain && !overlay) {
                    e.preventDefault();
                    this.worldComposition.umihara.exitTrain(this);
                    return;
                }
                if (this.isCycling && !overlay) return this.setCycling(false);
                this.setAutoRun(false);
                let close;
                switch (overlay?.id) {
                    case 'desk-decor-modal':
                        e.preventDefault();
                        e.stopPropagation();
                        if (!e.repeat) this.worldComposition?.deskDecor?.closeModal();
                        return;
                    case 'modal-player-inventory':
                        close = () => window.playerInventory?.closeInventory();
                        break;
                    case 'modal-torii-warp':
                        close = () => this.worldComposition?.toriiWarp?.closeWarpModal();
                        break;
                    case 'modal-notice-board':
                        close = () => this.noticeBoardModal?.close();
                        break;
                    case 'photo-studio-modal':
                        close = () => this.photoStudio?.close();
                        break;
                    case 'modal-fish-dex':
                        close = () => this.fishDexModal?.close();
                        break;
                    case 'modal-goshuincho':
                        close = () => this.goshuinchoModal?.close();
                        break;
                    case 'modal-graphics-settings':
                        close = () => window.graphicsManager?.close();
                        break;
                    case 'portal-realm-dialog':
                        close = () => overlay.close?.();
                        break;
                    case 'modal-zen-pomodoro':
                        close = () => this.zenGardenPomodoro?.close();
                        break;
                    case 'modal-boombox-controls':
                        close = () => overlay.querySelector('#btn-close-boombox')?.click();
                        break;
                    case 'trail-atlas':
                        close = () => this.trailGuide.dialog.close();
                        break;
                    case 'telescope-view':
                        close = () => this.closeTelescope();
                        break;
                    default: {
                        const lofiPanel = document.getElementById('lofi-vibe-panel');
                        if (this.emoteWheel?.isOpen) close = () => this.emoteWheel.close();
                        else if (window.radialEmoteWheel?.isOpen) close = () => window.radialEmoteWheel.close();
                        else if (!overlay && lofiPanel && !lofiPanel.classList.contains('hidden')) close = () => lofiPanel.classList.add('hidden');
                        else if (!overlay && !isTextInput(e.target) && this.canCancelPlayerAction()) close = () => this.cancelPlayerAction();
                        break;
                    }
                }
                if (close && !e.repeat) {
                    e.preventDefault();
                    e.stopPropagation();
                    close();
                    focusWorldCanvas();
                }
                return;
            }

            const closeStudio = (code === 'KeyO' || code === 'KeyP') && overlay?.id === 'photo-studio-modal';
            const closeEmotes = code === 'KeyG' && this.emoteWheel?.isOpen;
            if ((closeStudio || closeEmotes) && !isTextInput(e.target) && !e.repeat) {
                e.preventDefault();
                e.stopPropagation();
                if (closeStudio) this.photoStudio.close();
                if (closeEmotes) this.emoteWheel.close();
                focusWorldCanvas();
                return;
            }
            if (overlay || isTextInput(e.target) || e.ctrlKey || e.metaKey || e.altKey) return;
            if (code === 'Space' && e.target?.closest?.('button, [role="button"]')) return;

            if (code === 'KeyR' && !e.repeat) {
                this.setAutoRun(!this.keys.autoRun);
                return;
            }
            const movement = movementKeys[code];
            if (!movement && !['Space', 'KeyB', 'KeyE', 'KeyZ', 'KeyG', 'KeyO', 'KeyP', 'KeyJ', 'KeyH'].includes(code)) return;
            e.preventDefault();
            e.stopPropagation();
            if (e.repeat) return;

            focusWorldCanvas();
            if (movement) {
                if (movement !== 'sprint' && movement !== 'walk') {
                    this.setAutoRun(false);
                    this.cancelPlayerAction({ keepVehicle: true });
                }
                this.pressedMovementKeys.add(code);
                this.keys[movement] = true;
                return;
            }

            switch (code) {
                case 'Space':
                    this.requestJump();
                    this.keys.jump = true;
                    break;
                case 'KeyE':
                    this.handleInteractAction();
                    break;
                case 'KeyZ':
                    this.toggleThinkingPose();
                    break;
                case 'KeyG':
                    this.emoteWheel?.toggle();
                    break;
                case 'KeyO':
                case 'KeyP':
                    if (this.photoStudio?.isOpen) this.photoStudio.close();
                    else this.photoStudio?.open();
                    break;
                case 'KeyB':
                    this.trailGuide.open();
                    break;
                case 'KeyJ':
                    this.goshuinchoModal?.toggle();
                    break;
                case 'KeyH':
                    this.onToggleUi?.();
                    break;
            }
        }, { capture: true });

        window.addEventListener('keyup', (e) => {
            const movement = movementKeys[e.code];
            if (movement) {
                this.pressedMovementKeys.delete(e.code);
                this.keys[movement] = Array.from(this.pressedMovementKeys).some(code => movementKeys[code] === movement);
            } else if (e.code === 'Space') {
                this.keys.jump = false;
                this.jumpWasHeld = false;
                this.jumpConsumed = false;
            }
        }, { capture: true });

        this.interactPromptEl?.addEventListener('click', (e) => {
            e.stopPropagation();
            this.handleInteractAction(this.interactTargetKey);
        });
        document.getElementById('btn-mobile-jump')?.addEventListener('click', () => {
            if (this.canControlPlayer() && !this.getGameplayOverlay()) this.requestJump();
        });
        this.mobileEmotesButton?.addEventListener('click', () => {
            if (this.canControlPlayer() && !this.getGameplayOverlay()) this.emoteWheel?.open();
        });
        this.mobileCastButton = document.getElementById('btn-mobile-cast');
        this.mobileCastButton?.addEventListener('click', () => this.useHeldItem());
        this.autoRunButton = document.getElementById('btn-auto-run');
        this.autoRunButton?.addEventListener('click', () => this.setAutoRun(!this.keys.autoRun));
        this.mobileDrinkButton = document.getElementById('btn-mobile-drink');
        this.mobileDrinkButton?.addEventListener('click', () => this.useEquippedDrink());
        this.cancelActionButton?.addEventListener('click', () => {
            if (this.canControlPlayer() && !this.getGameplayOverlay()) this.cancelPlayerAction();
        });
    }

    initVirtualJoystick() {
        const joystickZone = document.getElementById('virtual-joystick-zone');
        const stick = document.getElementById('virtual-joystick-stick');
        if (!joystickZone || !stick) return;

        let startX = 0, startY = 0;
        const maxDist = 42;
        this.joystickStick = stick;

        joystickZone.addEventListener('touchstart', (e) => {
            if (!this.canControlPlayer() || this.getGameplayOverlay() || this.joystickTouchId !== null) return;
            e.preventDefault();
            this.canvas.focus({ preventScroll: true });
            const touch = e.changedTouches[0];
            this.setAutoRun(false);
            this.joystickTouchId = touch.identifier;
            const rect = joystickZone.getBoundingClientRect();
            startX = rect.left + rect.width / 2;
            startY = rect.top + rect.height / 2;
        }, { passive: false });

        joystickZone.addEventListener('touchmove', (e) => {
            e.preventDefault();
            for (let i = 0; i < e.changedTouches.length; i++) {
                const touch = e.changedTouches[i];
                if (touch.identifier === this.joystickTouchId) {
                    let dx = touch.clientX - startX;
                    let dy = touch.clientY - startY;

                    const isForceLandscape = document.body.classList.contains('force-landscape') && window.innerWidth < window.innerHeight;
                    if (isForceLandscape) {
                        const rawDx = dx;
                        const rawDy = dy;
                        dx = rawDy;
                        dy = -rawDx;
                    }

                    const dist = Math.hypot(dx, dy);
                    if (dist > maxDist) {
                        dx = (dx / dist) * maxDist;
                        dy = (dy / dist) * maxDist;
                    }

                    stick.style.transform = `translate(${dx}px, ${dy}px)`;
                    this.joystickVector.x = dx / maxDist;
                    this.joystickVector.y = -dy / maxDist;
                    if (dist / maxDist > 0.14) this.cancelPlayerAction({ keepVehicle: true });
                    break;
                }
            }
        }, { passive: false });

    }

    releaseJoystick() {
        this.joystickTouchId = null;
        this.joystickVector.x = 0;
        this.joystickVector.y = 0;
        this.joystickStick?.style.removeProperty('transform');
    }

    pauseRendering() {
        this.clearPlayerInput();
        this.isRenderingPaused = true;
    }

    resumeRendering() {
        this.isRenderingPaused = false;
        this.lastFrameTime = performance.now();
        this.lastRenderTime = performance.now();
    }

    /* =========================================================================
       ANIMATE & SIMULATION LOOP
       ========================================================================= */
    animate() {
        requestAnimationFrame(this.renderFrame);

        if (this.isRenderingPaused || document.hidden) {
            this.lastFrameTime = performance.now();
            return;
        }

        if (this.contextLost) {
            if (!this.awaitingRedraw) return;
            // Submit a frame at the frozen position before accepting new input.
            this.renderWorldFrame(0, this.inIsolatedRealm, this.thermalGovernor?.isCoolingMode);
            if (!this.renderer.info.render.calls || this.renderer.getContext().isContextLost()) return;
            this.clearPlayerInput();
            this.lastRenderTime = this.lastFrameTime = performance.now();
            this.contextLost = this.awaitingRedraw = false;
            document.body.classList.remove('world-recovering');
            return;
        }

        const now = performance.now();

        // 0. Thermal Governor & Hardware Heat Protection (Lead Architect Argon v2)
        if (this.thermalGovernor) {
            if (!this.thermalGovernor.shouldRenderFrame(now, this.lastRenderTime)) {
                return;
            }
        } else {
            if (document.hidden) {
                this.lastFrameTime = performance.now();
                return;
            }
            if (this.fpsCap > 0) {
                const targetInterval = 1000 / this.fpsCap;
                if (now - this.lastRenderTime < (targetInterval - 1.5)) {
                    return;
                }
            }
        }
        const interval = this.thermalGovernor?.targetInterval ?? (this.fpsCap ? 1000 / this.fpsCap : 0);
        const remainder = interval ? Math.max(-1.5, Math.min(interval, now - this.lastRenderTime - interval)) : 0;
        this.lastRenderTime = now - remainder;

        const frameMs = now - this.lastFrameTime;
        const delta = Math.min(frameMs / 1000, 0.1);
        this.lastFrameTime = now;
        const cooling = this.thermalGovernor?.isCoolingMode;
        const adjustQuality = (!this.thermalGovernor || this.thermalGovernor.currentState === 'ACTIVE') &&
            !cooling && (this.fpsCap === 0 || this.fpsCap >= 50);
        let phaseStart = performance.now();

        const inputBlocked = !this.canControlPlayer() || !!this.getGameplayOverlay() || isTextInput(document.activeElement);
        if (inputBlocked && !this.inputWasBlocked) this.clearPlayerInput();
        this.inputWasBlocked = inputBlocked;
        if (!window.isPhotoModeActive) {
            this.updatePlayerMovement(delta);
            this.updateCamera(delta);
        }
        window.playerInventory?.syncHeldVisibility?.();
        // Resolve the bite before painting the controls, including the first actionable frame.
        this.zenFishing?.update(delta, this.player?.position ?? null, this.rodTipObject);
        this.updatePlayerAction(delta, inputBlocked);
        this.checkInteractions(inputBlocked);
        const inForest = this.inIsolatedRealm;
        if (!inForest) this.trailGuide?.update(inputBlocked);

        // 1. Update Autonomous NPC Life Simulation (with Animation Distance LOD)
        if (!inForest && this.npcLifeSystem) {
            this.npcLifeSystem.update(delta, this.player ? this.player.position : null);
        }
        const gameplayUpdateMs = performance.now() - phaseStart;

        // 2. Update Environmental Composition (Weather, Water, Shoreline Foam, Streaming, Audio)
        phaseStart = performance.now();
        this._worldElapsedTime = (this._worldElapsedTime || 0) + delta;
        this.dayNightCycle?.advance(delta);
        if (this.kumorin?.active) {
            this.kumorin.update(delta);
        } else if (this.portalHub?.active) {
            this.portalHub.update(delta, this);
        } else {
            if (this.worldComposition) {
                this.worldComposition.terrain?.setTime?.(this._worldElapsedTime);
                this.worldComposition.update(delta, this.player?.position, this.camera.position, {
                    atmosphereUniforms: this.dayNightCycle?.globalAtmosphereUniforms ?? null,
                    game: this
                });
            }
            const sunY = this.dayNightCycle?.sunDirection?.y ?? 1.0;
            this.streamingGrass?.setDaylight?.(THREE.MathUtils.clamp((sunY + 0.08) / 0.38, 0.0, 1.0));
            this.streamingGrass?.update(delta, this.player?.position, this.getAmbientWindIntensity(), this._worldElapsedTime);
            this.landmarkActivities?.update(delta, this.player?.position, 'valley', this);
            const ambAudio = this.worldComposition?.ambientAudio;
            if (ambAudio?.setListenerPosition && this.camera) {
                ambAudio.setListenerPosition(this.camera.position);
                const wState = this.dynamicWeather?.getCurrentWeather?.() || 'none';
                ambAudio.setRaining?.(wState === 'rain' || wState === 'storm' || this.worldComposition?.weather?.verificationStatus === 'rain');
            }
            this.updatePortalGateVisibility(this.camera?.position || this.player?.position);
            this.portalHub?.update?.(delta, this);
        }

        // 3. Update Realtime Multiplayer Remote Entities
        if (window.multiplayerClient) {
            window.multiplayerClient.update(delta, this.camera);
        }
        if (!inForest) this.worldComposition.landmarks.updateBikeRack(this.isCycling, window.multiplayerClient?.remotePlayers);

        // 3b. Update In-World 3D Holograms (Local & Remote Peer Screens)
        if (this.inworldHologram) {
            this.inworldHologram.update(delta, this.retargeter);
        }



        // 3d. Update Anime Photo Mode & Kinetic Drone
        if (this.photoMode && this.photoMode.isActive) {
            this.photoMode.update(delta);
        }

        // 3e. Update Spatial Audio 3D & Zone BGM Crossfader
        if (this.spatialAudioZoneManager && this.player) {
            this.spatialAudioZoneManager.update(delta, this.player.position, this.camera);
        }

        // 3f. Update Dynamic Biome Weather System (GPU Instanced Particles)
        if (!inForest && this.dynamicWeather && this.player) {
            this.dynamicWeather.update(delta, this.player.position, this.dayNightCycle?.time ?? this.worldComposition?.timeOfDay?.time ?? 12.0);
        }

        // 3h. Update Day/Night Celestial Cycle & Atmospheric Shader Sync
        if (!inForest && this.dayNightCycle) {
            const curWeather = this.dynamicWeather ? this.dynamicWeather.getCurrentWeather() : 'none';
            this.dayNightCycle.updateLighting(delta, curWeather);
            this.worldComposition?.weather?.applyStormLight(this.dayNightCycle);
            const { sunDirection, globalAtmosphereUniforms } = this.dayNightCycle;
            this.worldComposition?.weather?.syncSunLight?.(this.player?.position, sunDirection);
            this.worldComposition?.beach?.updateLighting(sunDirection, globalAtmosphereUniforms.uSkyHorizonColor.value);
            this.worldComposition?.water?.updateLighting(sunDirection, globalAtmosphereUniforms.uSkyHorizonColor.value);
            this.worldComposition?.mountains?.updateLighting(sunDirection.y);
        }

        // 3i. Update Group Emote Synchronization (Vibe Harmony)
        if (this.groupEmoteSync && this.player) {
            this.groupEmoteSync.update(delta, this.player.position, this.retargeter);
        }

        // 3j. Update Living NPC Dynamic Schedule Manager
        if (!inForest && this.livingNpcSchedule) {
            const timeHour = this.dayNightCycle ? this.dayNightCycle.time : 12.0;
            const curWeather = this.dynamicWeather ? this.dynamicWeather.getCurrentWeather() : 'none';
            this.livingNpcSchedule.update(delta, timeHour, curWeather);
            if (this.livingNpcSchedule.umbrellas) {
                for (const [npcId, umbrella] of this.livingNpcSchedule.umbrellas) {
                    if (!umbrella) continue;
                    const agent = this.npcLifeSystem?.getAgent?.(npcId);
                    const shouldCast = agent ? !!agent.nearShadow : true;
                    if (umbrella.userData._castShadow !== shouldCast) {
                        umbrella.traverse(part => { if (part.isMesh) part.castShadow = shouldCast; });
                        umbrella.userData._castShadow = shouldCast;
                    }
                }
            }
        }

        // 3k. Update Dynamic Quality Scaler (Performance Governor)
        if (this.qualityScaler && adjustQuality) {
            this.qualityScaler.update(frameMs / 1000);
        }

        // 3l. Update Diegetic Terminal Kiosk (distance-gated beyond 48m from Hub)
        if (!inForest && this.diegeticKiosk && this.player) {
            const kdx = this.player.position.x - 12;
            const kdz = this.player.position.z + 10;
            if (kdx * kdx + kdz * kdz <= 48 * 48) {
                this.diegeticKiosk.update(delta);
            }
        }

        // 3m. Update Time-of-Day Quest Manager (throttled to every 15 frames)
        if (!inForest && this.timeOfDayQuestManager && this.dayNightCycle) {
            this._perfFrameTick = ((this._perfFrameTick || 0) + 1);
            if (this._perfFrameTick % 15 === 0) {
                this.timeOfDayQuestManager.update();
            }
        }

        // 3n. Update Spatial Party Boombox Audio Position
        if (window.spatialBoomboxManager) {
            window.spatialBoomboxManager.update(delta);
        }

        // 3o. Update Zen Garden Pomodoro Focus System & Auras (skip when idle and >55m away)
        const pomodoroSys = this.zenGardenPomodoro || window.zenGardenPomodoro;
        if (pomodoroSys) {
            const pPos = this.player?.position;
            const zdx = pPos ? (pPos.x - 36) : 0;
            const zdz = pPos ? (pPos.z + 26) : 0;
            if (pomodoroSys.state !== 'IDLE' || !pPos || (zdx * zdx + zdz * zdz <= 55 * 55)) {
                pomodoroSys.update(delta, pPos || null);
            }
        }

        // 4. Update 3D Comic Speech Bubbles
        if (window.mmoChat) {
            window.mmoChat.updateSpeechBubblesPositions(this.camera, this);
        }

        // 5. Update Screen-Space Overhead Badges (Safety-clamped, Distance-scaled)
        if (!inForest && this.overheadUi) {
            this.overheadUi.update();
        }
        window.multiplayerClient?.projectPeerPlates?.(this.camera);

        // 6. Update Minecraft BSL/Complementary Sun Shader FX (Warmth, Corona & Specular Shimmer)
        if (this.sunFlareMesh) {
            if (this.graphicsSettings?.shaderMode === 'enhanced') this.updateSunShaderFx();
            else this.sunFlareMesh.visible = false;
        }
        this.footfallEffects?.update(delta, this.renderer.getPixelRatio());
        if (!inForest && this.player) this.worldComposition.localLights.update(this.player.position);

        // Shadow pass sync AFTER player movement, retargeter, NPC animation, and sunLight/Kumorin light updates (zero 1-frame lag)
        if (this.thermalGovernor) {
            this.thermalGovernor.governShadows(this.player ? this.player.position : null);
        }
        if (this.renderer?.shadowMap?.enabled && !cooling && (!this.thermalGovernor || this.thermalGovernor.currentState === 'ACTIVE')) {
            const p = this.player?.position;
            const movingOrAnimating = !!(
                this.locomotion?.speed > 0.02 ||
                !this.isGrounded ||
                this.isCycling ||
                this.playerEmote ||
                this.isDrinkingHolding ||
                (this.zenFishing && this.zenFishing.state !== 'IDLE')
            );
            const posChanged = p && (
                this._lastShadowPx === undefined ||
                Math.abs(p.x - this._lastShadowPx) > 0.12 ||
                Math.abs(p.y - this._lastShadowPy) > 0.08 ||
                Math.abs(p.z - this._lastShadowPz) > 0.12
            );
            const sunDir = this.dayNightCycle?.sunDirection;
            const sunChanged = sunDir && (
                this._lastShadowSx === undefined ||
                Math.abs(sunDir.x - this._lastShadowSx) > 0.003 ||
                Math.abs(sunDir.y - this._lastShadowSy) > 0.003 ||
                Math.abs(sunDir.z - this._lastShadowSz) > 0.003
            );
            const animTick = movingOrAnimating && ((++this._shadowAnimFrame & 1) === 0);
            if (posChanged || sunChanged || animTick) {
                this.renderer.shadowMap.needsUpdate = true;
                if (p) {
                    this._lastShadowPx = p.x;
                    this._lastShadowPy = p.y;
                    this._lastShadowPz = p.z;
                }
                if (sunDir) {
                    this._lastShadowSx = sunDir.x;
                    this._lastShadowSy = sunDir.y;
                    this._lastShadowSz = sunDir.z;
                }
            }
        }
        const sceneUpdateMs = performance.now() - phaseStart;

        phaseStart = performance.now();
        this.renderWorldFrame(delta, inForest, cooling);
        const renderSubmitMs = performance.now() - phaseStart;

        // 7. Dynamic Resolution Scaling (DRS) & Telemetry Recording
        if (this.performanceManager) {
            this.performanceManager.recordFrame(frameMs, { gameplayUpdateMs, sceneUpdateMs, renderSubmitMs }, adjustQuality);
        }
    }

    renderWorldFrame(delta, inForest, cooling) {
        this.renderer.info.reset();
        if (!inForest && this.postProcessing?.enabled && !cooling) {
            this.postProcessing.setScene?.(this.scene);
            if (this.dayNightCycle?.sunDirection) {
                this.postProcessing.setSunDirection?.(this.dayNightCycle.sunDirection);
            }
            this.postProcessing.render(delta);
        } else {
            this.renderer.render(this.scene, this.camera);
        }
    }

    updatePlayerContactShadow(delta = 0) {
        const contact = this.playerContactShadow;
        if (!contact || !contact.material || !this.player) return;

        const pos = this.player.position;
        const px = pos.x;
        const py = pos.y;
        const pz = pos.z;
        const floor = this.getTerrainHeight(px, pz);
        const lift = Math.min(1.0, Math.max(0.0, py - floor));

        const realShadowsActive = !!(this.renderer?.shadowMap?.enabled && this.graphicsSettings?.shadowQuality !== 'off');
        const isSoaking = !!this.worldComposition?.bambooOnsen?.isPlayerSoaking;

        let targetOpacity;
        let targetScale;
        if (realShadowsActive) {
            if (this.isSitting || this.isCycling || isSoaking) {
                targetOpacity = 0.0;
                targetScale = 0.58;
            } else {
                const airFade = Math.max(0.0, 1.0 - lift * 2.2);
                targetOpacity = 0.20 * airFade;
                targetScale = 0.58 + lift * 0.12;
            }
        } else {
            if (isSoaking) {
                targetOpacity = 0.0;
                targetScale = 0.90;
            } else if (this.isSitting) {
                targetOpacity = 0.36;
                targetScale = 0.85;
            } else if (this.isCycling) {
                targetOpacity = 0.48;
                targetScale = 1.05;
            } else {
                const airFade = Math.max(0.0, 1.0 - lift * 0.72);
                targetOpacity = 0.58 * airFade;
                targetScale = 1.0 + lift * 0.32;
            }
        }

        const blend = delta > 0 ? Math.min(1.0, delta * 14.0) : 1.0;
        contact.material.opacity += (targetOpacity - contact.material.opacity) * blend;
        const curScale = contact.scale.x || targetScale;
        contact.scale.setScalar(curScale + (targetScale - curScale) * blend);
        contact.visible = contact.material.opacity > 0.004;

        // 4-point slope/stair normal sampling (clamped <= 32 deg) to prevent hill/stair clipping
        const eps = 0.18;
        const hL = this.getTerrainHeight(px - eps, pz);
        const hR = this.getTerrainHeight(px + eps, pz);
        const hB = this.getTerrainHeight(px, pz - eps);
        const hF = this.getTerrainHeight(px, pz + eps);
        let dhdx = (hR - hL) / (2 * eps);
        let dhdz = (hF - hB) / (2 * eps);
        const horizLen = Math.hypot(dhdx, dhdz);
        if (horizLen > MAX_CONTACT_SLOPE) {
            const s = MAX_CONTACT_SLOPE / horizLen;
            dhdx *= s;
            dhdz *= s;
        }
        _contactNormal.set(-dhdx, 1.0, -dhdz).normalize();
        _contactTargetQuat.setFromUnitVectors(_contactUp, _contactNormal);
        if (delta > 0) contact.quaternion.slerp(_contactTargetQuat, blend);
        else contact.quaternion.copy(_contactTargetQuat);

        const avgH = (hL + hR + hB + hF) * 0.25;
        const surfaceY = Math.min(floor + 0.04, Math.max(floor, avgH));
        const slopeLift = Math.min(0.022, horizLen * 0.035);
        contact.position.set(px, surfaceY + 0.022 + slopeLift, pz);
    }

    getAmbientWindIntensity() {
        if (this.portalHub?.activeWorldId === 'sky_shrine') return 1.85;
        if (this.portalHub?.activeWorldId === 'ever_after') return 1.55;
        if (this.portalHub?.activeWorldId === 'aburaya_bath') return 0.15;
        const p = this.player?.position;
        if (p && (p.z > 48 || (p.x > 85 && p.z < -85))) return 1.35;
        return 1.0;
    }

    updatePlayerMovement(delta) {
        if (!this.player || delta <= 0) return;
        const windIntensity = this.getAmbientWindIntensity();
        if (this.isCycling) {
            const { position, rotation } = this.player;
            rotation.y = updateBicycle(this.locomotion, position, this.keys, this.joystickVector,
                this.cameraRotation.yaw, delta, this.collisionSystem, rotation.y);
            position.y = this.getTerrainHeight(position.x, position.z);
            this.updatePlayerContactShadow(delta);
            this.retargeter?.update(delta, false, false, { cycling: true, travelDistance: 0, windIntensity });
            this.updateCycleRig(this, this.player, this.retargeter, true, this.locomotion.distance, delta);
            return;
        }
        if (this.isSitting) {
            this.updatePlayerContactShadow(delta);
            this.retargeter?.update(delta, false, false, { windIntensity });
            return;
        }
        if (this.worldComposition?.umihara?.isRidingTrain) {
            this.retargeter?.update(delta, false, false, { windIntensity: 1.25 });
            return;
        }

        const position = this.player.position;
        const previousYaw = this.player.rotation.y;
        this.locomotion.update(position, this.keys, this.joystickVector, this.cameraRotation.yaw, delta, this.isGrounded, this.collisionSystem, previousYaw);
        const { distance, speed } = this.locomotion;
        let clink = 0;
        if (this.clinkPartnerId) {
            const peer = window.multiplayerClient?.remotePlayers.get(this.clinkPartnerId)?.group.position;
            const remaining = this.clinkUntil - performance.now();
            if (!peer || remaining <= 0 || !this.isGrounded || this.locomotion.facing !== null ||
                !Object.hasOwn(window.TeleTermDrinks, this.equippedItemDef?.id) || this.isDrinkingHolding ||
                position.distanceTo(peer) > 2.8) {
                this.clinkPartnerId = null;
                this.clinkUntil = 0;
            } else {
                if (position.distanceToSquared(peer) > .01) {
                    this.locomotion.facing = Math.atan2(peer.x - position.x, peer.z - position.z);
                }
                if (remaining < 750) clink = Math.sin(remaining * Math.PI / 750);
            }
        }
        this.player.rotation.y = this.locomotion.turn(previousYaw, delta, this.isGrounded);
        const turnDistance = this.isGrounded ? Math.abs(this.player.rotation.y - previousYaw) * 0.23 : 0;

        const floor = this.getTerrainHeight(position.x, position.z);
        this.updatePlayerJump(delta, floor, speed);
        this.updatePlayerContactShadow(delta);
        this.retargeter?.update(delta, speed > 0.06, speed > 3.8, {
            clink,
            windIntensity,
            fishingState: this.zenFishing?.state,
            moveSpeed: speed,
            travelDistance: distance,
            turnDistance,
            hologramTyping: this.isGrounded && this.inworldHologram?.enabled && this.inworldHologram.localHolo?.visible,
            groundHeight: this.samplePlayerGround,
            groundClearance: Math.max(0, position.y - floor)
        });
    }

    updatePlayerJump(delta, floor, speed) {
        const position = this.player.position;
        if (this.keys.jump && !this.jumpWasHeld) this.jumpBufferTimer = 0.14;
        this.jumpWasHeld = this.keys.jump;
        this.coyoteTimer = this.isGrounded ? 0.10 : Math.max(0, this.coyoteTimer - delta);

        if (this.isGrounded && floor < position.y - 0.24) {
            if (this.jumpState === 'ANTICIPATION') {
                this.launchJump(speed);
            } else {
                this.isGrounded = false;
                this.jumpState = 'AIRBORNE';
            }
        }

        if (this.jumpState === 'LANDING') {
            this.landingSpringTime += delta;
            if (this.landingSpringTime >= 0.45) this.jumpState = 'GROUNDED';
        }
        const canLaunch = (this.isGrounded && this.jumpState !== 'ANTICIPATION' &&
            (this.jumpState !== 'LANDING' || this.landingSpringTime >= 0.065)) ||
            (!this.isGrounded && this.coyoteTimer > 0);
        if (canLaunch && this.jumpBufferTimer > 0) {
            this.jumpConsumed = true;
            this.jumpBufferTimer = 0;
            if (this.isGrounded) {
                this.jumpState = 'ANTICIPATION';
                this.jumpTimer = 0.075;
            } else {
                this.launchJump(speed);
            }
        }
        this.jumpBufferTimer = Math.max(0, this.jumpBufferTimer - delta);

        if (this.jumpState === 'ANTICIPATION') {
            position.y = floor;
            this.jumpTimer -= delta;
            if (this.jumpTimer > 0) {
                this.retargeter?.setJumpState('ANTICIPATION');
                return;
            }
            this.launchJump(speed);
            delta = Math.max(0, -this.jumpTimer);
        }

        if (!this.isGrounded) {
            const previousVelocity = this.verticalVelocity;
            this.verticalVelocity = Math.max(-16, previousVelocity - 21.0 * delta);
            position.y += (previousVelocity + this.verticalVelocity) * 0.5 * delta;
            if (position.y > floor || this.verticalVelocity > 0) {
                this.retargeter?.setJumpState('AIRBORNE', this.verticalVelocity);
                return;
            }

            this.jumpState = 'LANDING';
            this.landingSpringTime = 0;
            this.isGrounded = true;
            const impact = Math.abs(this.verticalVelocity);
            this.retargeter?.triggerLanding(impact, getGaitSpeed(speed));
            if (impact > 2 && this.footstepAudio && this.surfaceDetector) {
                const ground = this.surfaceDetector.detect(position.x, position.z);
                this.footstepAudio.playFootstep(ground, impact > 4.6);
                this.footfallEffects?.spawn(position.x, floor, position.z, ground, Math.min(2, impact * 0.30));
            }
        }

        this.verticalVelocity = 0;
        position.y = floor;
        this.retargeter?.setJumpState(this.jumpState);
    }

    launchJump(speed) {
        this.jumpState = 'AIRBORNE';
        this.isGrounded = false;
        this.coyoteTimer = 0;
        this.verticalVelocity = 4.8 + 0.55 * getGaitSpeed(speed);
    }

    updateCamera(delta) {
        if (!this.player || !this.camera || this.isCinematicCamera) return;

        const smooth = 1 - Math.exp(-15 * delta);
        this.cameraRotation.yaw += (this.targetCameraRotation.yaw - this.cameraRotation.yaw) * smooth;
        this.cameraRotation.pitch += (this.targetCameraRotation.pitch - this.cameraRotation.pitch) * smooth;
        this.cameraDistance += (this.targetCameraDistance - this.cameraDistance) * smooth;

        const position = this.player.position;
        // Kneeling on the tatami puts the avatar below the standing aim point.
        // Ease down with the pose so the exit control stays clear of the table.
        const followY = position.y - (this.isSitting && this.currentSeatAnchor?.category === 'tatami' ? .56 : 0);
        if (this.cameraFollowY === null || Math.abs(this.cameraFollowY - followY) > 2.4) {
            this.cameraFollowY = followY;
        } else {
            const heightResponse = this.isGrounded ? 9 : 5;
            this.cameraFollowY += (followY - this.cameraFollowY) * (1 - Math.exp(-heightResponse * delta));
        }
        const orbit = Math.cos(this.cameraRotation.pitch) * this.cameraDistance;
        // See the float past the avatar without changing the player's input heading.
        const fishing = this.zenFishing && this.zenFishing.state !== 'IDLE';
        const offset = this.fishingCameraOffset ?? 0;
        const shoulder = fishing ? this.worldComposition.beach.fishingOffset(position, this.cameraRotation.yaw, orbit) : 0;
        this.fishingCameraOffset = delta ? offset + (shoulder - offset) * (1 - Math.exp(-7 * delta)) : 0;
        const viewYaw = this.cameraRotation.yaw + this.fishingCameraOffset;
        const x = position.x + Math.sin(viewYaw) * orbit;
        const y = this.cameraFollowY + Math.sin(this.cameraRotation.pitch) * this.cameraDistance + 1.65;
        const z = position.z + Math.cos(viewYaw) * orbit;
        const focusYOffset = this.isCycling ? 1.42 : 1.22;
        const focus = this.cameraFocus.set(position.x, this.cameraFollowY + focusYOffset, position.z);
        const direction = this.cameraSweep.set(x, Math.max(y, this.getTerrainHeight(x, z) + 0.45), z).sub(focus);
        let desiredDistance = direction.length();
        direction.divideScalar(desiredDistance);
        const extraObstacles = position.x > 20 && position.z < -17 && position.z > -52 ? this.mapleCameraObstacles
            : position.z < -43 ? this.pineCameraObstacles : null;
        let clearance = this.traceCameraClearance(focus, direction, desiredDistance, extraObstacles);
        if (this.isCycling && !this.inIsolatedRealm && this.collisionSystem?.buildings) {
            const bx = focus.x + direction.x * clearance;
            const bz = focus.z + direction.z * clearance;
            const by = focus.y + direction.y * clearance;
            for (const b of this.collisionSystem.buildings) {
                if (bx > b.minX - 0.55 && bx < b.maxX + 0.55 && bz > b.minZ - 0.55 && bz < b.maxZ + 0.55 && by < (b.roofY ?? 6) + 0.45) {
                    for (let t = 0.6; t < clearance; t += 0.35) {
                        const sx = focus.x + direction.x * t;
                        const sz = focus.z + direction.z * t;
                        const sy = focus.y + direction.y * t;
                        if (sx > b.minX - 0.55 && sx < b.maxX + 0.55 && sz > b.minZ - 0.55 && sz < b.maxZ + 0.55 && sy < (b.roofY ?? 6) + 0.45) {
                            clearance = Math.max(0.95, t - 0.35);
                            break;
                        }
                    }
                    break;
                }
            }
        }
        const pitch = this.cameraRotation.pitch;
        const autoFrame = !this.inIsolatedRealm && !fishing && !this.isSitting &&
            this.cameraDistance > 3 && pitch > .06;
        if (!delta || !autoFrame) this.cameraPitchLimit = null;
        if (autoFrame) {
            const maple = extraObstacles === this.mapleCameraObstacles;
            const gate = isOnHubDeck(position.x,position.z) && clearance < 2.8 &&
                hubEntranceClearance(focus,direction,desiredDistance) < 2.8;
            const overhead = gate || crossesHubRoof(focus,direction,desiredDistance) ||
                (maple && (clearance < 2.8 || this.mapleCrownBlocked(focus,direction,clearance)));
            // Lower only the view, leaving the movement heading and requested
            // zoom intact. Ease back to the original pitch after clearing cover.
            if (overhead || this.cameraPitchLimit !== null) {
                const limit = Math.min(pitch,this.cameraPitchLimit ?? pitch);
                const angle = !delta ? .06 :
                    THREE.MathUtils.damp(limit,overhead ? .06 : pitch,overhead ? 14 : 6,delta);
                const radius = Math.cos(angle)*this.cameraDistance;
                const low = this.cameraLowSweep.set(Math.sin(viewYaw)*radius,
                    Math.sin(angle)*this.cameraDistance+.43,Math.cos(viewYaw)*radius);
                low.y = Math.max(low.y,this.getTerrainHeight(focus.x+low.x,focus.z+low.z)+.45-focus.y);
                const length = low.length();
                low.divideScalar(length);
                const available = this.traceCameraClearance(focus,low,length,extraObstacles);
                // Continue the blend even if an intermediate angle grazes a
                // beam. The collision sweep still limits each frame's orbit.
                this.cameraPitchLimit = overhead || angle < pitch-.002 ? angle : null;
                if (available >= Math.min(2.8,clearance)) {
                    direction.copy(low);
                    clearance = available;
                    desiredDistance = length;
                }
            }
        }
        if (clearance < 1.05) {
            const lifted = this.cameraLiftedSweep.copy(direction);
            lifted.y += 1.12 - clearance;
            lifted.normalize();
            const liftedClearance = this.traceCameraClearance(focus, lifted, desiredDistance, extraObstacles);
            const shoulder = this.cameraShoulderSweep;
            const lateralX = direction.z * 0.82;
            const lateralZ = -direction.x * 0.82;
            let chosen = liftedClearance;
            if (chosen < 0.85) {
                for (const side of [-1, 1]) {
                    shoulder.copy(direction);
                    shoulder.x += side * lateralX;
                    shoulder.z += side * lateralZ;
                    shoulder.y += 0.58;
                    shoulder.normalize();
                    const shoulderClearance = this.traceCameraClearance(focus, shoulder, desiredDistance, extraObstacles);
                    if (shoulderClearance > chosen) {
                        chosen = shoulderClearance;
                        lifted.copy(shoulder);
                    }
                }
            }
            if (chosen > clearance) {
                clearance = chosen;
                direction.copy(lifted);
            }
        }
        if (!delta || this.cameraClearance == null || clearance < this.cameraClearance) {
            this.cameraClearance = clearance;
        } else {
            this.cameraClearance += (clearance - this.cameraClearance) * (1 - Math.exp(-4.5 * delta));
        }
        this.camera.position.copy(focus).addScaledVector(direction, this.cameraClearance);
        this.camera.lookAt(focus);
    }

    mapleCrownBlocked(focus, direction, distance) {
        const origin = this.cameraCrown.copy(focus);
        origin.y += .86;
        const sight = this.cameraLiftedSweep.copy(direction).multiplyScalar(distance);
        sight.y -= .86;
        const ray = this.cameraSightline;
        ray.near = .08;
        ray.far = sight.length();
        ray.set(origin,sight.normalize());
        this.cameraHits.length = 0;
        ray.intersectObjects(this.mapleCameraObstacles,false,this.cameraHits);
        return this.cameraHits.length > 0;
    }

    traceCameraClearance(focus, direction, desiredDistance, extraObstacles) {
        const ray = this.cameraSightline;
        ray.set(focus, direction);
        ray.near = 0.08;
        ray.far = desiredDistance + 0.25;
        const hits = this.cameraHits;
        hits.length = 0;
        if (!this.inIsolatedRealm) {
            ray.intersectObjects(this.cameraObstacles, false, hits);
            if (extraObstacles) ray.intersectObjects(extraObstacles, false, hits);
        }
        let clearance = Math.min(desiredDistance, hits.length ? hits[0].distance - 0.24 : desiredDistance);
        if (this.inIsolatedRealm) {
            clearance = this.collisionSystem?.cameraClearance?.(focus, direction, clearance) ?? clearance;
        } else if (focus.x < -8 && focus.x > -45 && focus.z < -9 && focus.z > -51) {
            clearance = this.worldComposition.bambooForest.cameraClearance(focus, direction, clearance);
        }
        // A centre ray misses posts beside the lens. Leave a margin for the near plane.
        const horizontal = direction.x ** 2 + direction.z ** 2;
        if (!this.inIsolatedRealm && horizontal > .01) {
            clearance = hubEntranceClearance(focus, direction, clearance);
            for (const post of this.cameraPosts) {
                const dx = post.x - focus.x, dz = post.z - focus.z;
                const t = (dx * direction.x + dz * direction.z) / horizontal;
                if (t < 1.5 || t > clearance + post.radius || focus.y + direction.y * t > post.top + .25) continue;
                const gap = post.radius ** 2 - (dx - direction.x * t) ** 2 - (dz - direction.z * t) ** 2;
                if (gap > 0) clearance = Math.min(clearance, t - Math.sqrt(gap / horizontal));
            }
        }
        for (let distance = 0.5; distance < clearance; distance += 0.5) {
            const ground = this.getTerrainHeight(focus.x + direction.x * distance, focus.z + direction.z * distance);
            if (focus.y + direction.y * distance < ground + 0.22) {
                clearance = distance - 0.25;
                break;
            }
        }
        return Math.max(0.22, clearance);
    }

    checkInteractions(blocked = false) {
        const i18n = window.TeleTermI18n;
        const playerPos = this.player?.position;
        interactionCandidates.length = 0;

        if (!blocked && playerPos && !this.isDrinkingHolding && (!this.zenFishing || this.zenFishing.state === 'IDLE')) {
            const umihara = this.worldComposition?.umihara;
            if (umihara?.isRidingTrain) {
                const ridePrompt = umihara.getNearbyPrompt(playerPos);
                if (ridePrompt) {
                    addInteractionCandidate('umihara', ridePrompt, 0, ridePrompt.pos, ridePrompt.pos.y,
                        'log-out', ridePrompt.label);
                }
            } else if (this.isCycling) {
                addInteractionCandidate('cycle_exit', null, 0, playerPos, playerPos.y + 1.25, 'log-out', i18n?.t('prompt_dismount') ?? 'Dismount');
            } else if (this.isSitting) {
                addInteractionCandidate('seat_exit', null, 0, playerPos, playerPos.y + 1.25, 'chair', i18n?.t('prompt_stand') ?? 'Stand Up');
            } else if (this.isGrounded && this.kumorin?.actionAt(playerPos)) {
                const action = this.kumorin.actionAt(playerPos);
                addInteractionCandidate('kumorin', action, 0, playerPos, playerPos.y + 1.4, 'compass', action.label);
            } else if (this.isGrounded && this.portalHub?.actionAt(playerPos)) {
                const action = this.portalHub.actionAt(playerPos);
                addInteractionCandidate('portal_hub', action, 0, playerPos, playerPos.y + 1.4, 'compass', action.label);
            } else if (this.isGrounded && !this.inIsolatedRealm) {
                this.collectNearbyAnchors(playerPos, i18n);
                this.collectNearbyNpcs(playerPos, i18n);

                const warp = this.worldComposition?.toriiWarp;
                const warpPrompt = warp?.getNearbyPrompt(playerPos);
                if (warpPrompt) {
                    const { destination, groundY } = warp.nearbyShrine;
                    const distance = Math.hypot(playerPos.x - destination.pos.x, playerPos.z - destination.pos.z);
                    addInteractionCandidate('torii_warp', destination, distance, destination.pos, groundY + 1.8,
                        'compass', warpPrompt.text.replace(/^\[E\]\s*/, ''));
                }

                const onsen = this.worldComposition?.bambooOnsen;
                const onsenPrompt = onsen?.getNearbyPrompt(playerPos);
                if (onsenPrompt) {
                    const distance = Math.hypot(playerPos.x - onsen.center.x, playerPos.z - onsen.center.z);
                    addInteractionCandidate('onsen_soak', onsen, onsen.isPlayerSoaking ? 0 : distance,
                        onsen.center, onsen.waterY + 1.2, 'bath', onsenPrompt.text.replace(/^\[E\]\s*/, ''));
                }

                const expansionCandidates = [
                    ['aburaya', this.worldComposition?.aburaya, 'sparkles', 1.4],
                    ['itomori', this.worldComposition?.itomori, 'sparkles', 1.4],
                    ['umihara', umihara, 'compass', 0.0],
                    ['wisteria', this.worldComposition?.landmarks?.wisteriaPavilion, 'coffee', 1.2],
                    ['landmark_activity', this.landmarkActivities, 'sparkles', 1.35],
                    ['pet_cat', this.worldComposition?.wildlife?.getPetPrompt ? { getNearbyPrompt: (p) => this.worldComposition.wildlife.getPetPrompt(p) } : null, 'heart', 0.85],
                    ['river_lantern', window.fireflySwarmSystem?.getLanternReleasePrompt ? { getNearbyPrompt: (p) => window.fireflySwarmSystem.getLanternReleasePrompt(p) } : null, 'sparkles', 0.9]
                ];
                for (const [type, sys, icon, yOffset] of expansionCandidates) {
                    const prompt = type === 'landmark_activity'
                        ? sys?.getNearbyPrompt?.(playerPos, 'valley', this)
                        : sys?.getNearbyPrompt?.(playerPos);
                    if (prompt) {
                        const pos = prompt.pos || playerPos;
                        const distance = Math.hypot(playerPos.x - pos.x, playerPos.z - pos.z);
                        const actionId = prompt.id || prompt.actionId || '';
                        const resolvedIcon = resolveInteractionIconKey(type, actionId) || icon;
                        addInteractionCandidate(type, prompt, distance, pos, (pos.y ?? playerPos.y) + yOffset,
                            resolvedIcon, prompt.label || (prompt.text || '').replace(/^\[E\]\s*/, ''), actionId);
                    }
                }

                // Subtle fishing cast prompt when standing near coastal pier/shore with rod equipped
                if (!interactionCandidates.length && this.rodTipObject &&
                    ((playerPos.z > 78 && Math.abs(playerPos.x - 10.5) < 4.5) || Math.hypot(playerPos.x - 32.2, playerPos.z + 26.0) < 4.2)) {
                    const castLabel = i18n?.getLanguage?.() === 'vi' ? 'Quăng cần câu cá [Chuột trái]' : 'Cast Fishing Line [Left Click]';
                    addInteractionCandidate('fish_cast_hint', null, 1.5, playerPos, playerPos.y + 1.35, 'fish', castLabel);
                }
            }
        }

        let target = null;
        let bestScore = Infinity;
        if (playerPos) {
            const aimX = -Math.sin(this.cameraRotation.yaw);
            const aimZ = -Math.cos(this.cameraRotation.yaw);
            for (const candidate of interactionCandidates) {
                const dx = candidate.posX - playerPos.x;
                const dz = candidate.posZ - playerPos.z;
                const ahead = (dx * aimX + dz * aimZ) / Math.max(0.5, Math.hypot(dx, dz));
                const sticky = candidate.key === this.interactTargetKey ? 0.16 : 0;
                const station = candidate.data?.type === 'vending_machine' || candidate.data?.type === 'bicycle';
                // The radio sits on a stump above the logs. Prefer it within arm's
                // reach, without penalising its height against ground-level seats.
                const radio = candidate.data?.category === 'party_boombox' && dx*dx + dz*dz <= .9*.9;
                const occupiedPenalty = candidate.type === 'anchor' && candidate.data?.type === 'seat' &&
                    this.interactionManager?.isOccupied(candidate.data.id) ? 0.35 : 0;
                const score = radio ? Math.hypot(dx, dz) - .35 :
                    station ? candidate.dist - 1 : candidate.dist + 0.6 * (1 - ahead) + occupiedPenalty - sticky;
                if (score < bestScore) {
                    bestScore = score;
                    target = candidate;
                }
            }
        }
        this.activeInteractTarget = target;
        this.interactTargetKey = target?.key ?? null;
        this.nearbyAnchor = target?.type === 'anchor' ? target.data : null;
        this.nearbyNpc = target?.type === 'npc' ? target.data : null;
        this.updatePromptScreenPosition();
    }

    collectNearbyAnchors(playerPos, i18n) {
        const manager = this.interactionManager;
        if (!manager) return;
        for (const anchor of manager.anchors.values()) {
            const prompt = anchorPrompts[anchor.category] ?? anchorPrompts[anchor.type];
            const isSeat = anchor.type === 'seat';
            if (!prompt && typeof anchor.action !== 'function') continue;

            const capacity = anchor.capacity || (anchor.category === 'bench' ? 2 : 1);
            const occupiedSingle = isSeat && capacity === 1 && manager.isOccupied(anchor.id);
            const position = isSeat && capacity > 1
                ? (manager.getSeatSlotPosition(anchor.id, 'player', playerPos) ?? anchor.position)
                : anchor.position;
            const y = position.y ?? anchor.position.y ?? this.getTerrainHeight(position.x, position.z);
            const dx = playerPos.x - position.x;
            const dy = playerPos.y - y;
            const dz = playerPos.z - position.z;
            const distanceSq = dx * dx + dy * dy + dz * dz;
            const radius = anchor.interactionRadius ?? 2.2;
            if (distanceSq > radius * radius) continue;
            if (isOnHubDeck(position.x, position.z) && !isOnHubDeck(playerPos.x, playerPos.z) &&
                !isOnHubStairs(playerPos.x, playerPos.z)) continue;

            const icon = prompt?.[0] ?? 'circle';
            const height = y + (prompt?.[3] ?? 0.95);
            let label = prompt ? (i18n?.t(prompt[1]) ?? prompt[2]) : (anchor.label || 'Interact');
            if (occupiedSingle) {
                const isVi = i18n?.getLanguage?.() === 'vi';
                const occupantId = manager.getOccupants(anchor.id)?.[0];
                const occName = occupantId
                    ? (this.npcs.find(npc => npc.userData.id === occupantId)?.userData.name ??
                        window.multiplayerClient?.remotePlayers?.get(occupantId)?.username)
                    : null;
                label = occName
                    ? (isVi ? `Đang có ${occName} ngồi` : `Occupied by ${occName}`)
                    : (isVi ? 'Ghế đã có người ngồi' : 'Seat occupied');
            } else if (isSeat && capacity > 1) {
                const occupantId = manager.getOccupants(anchor.id)?.[0];
                if (occupantId) {
                    const name = this.npcs.find(npc => npc.userData.id === occupantId)?.userData.name ??
                        window.multiplayerClient?.remotePlayers?.get(occupantId)?.username;
                    label = name
                        ? (i18n?.t('prompt_sit_together', { name }) ?? `Sit Together (next to ${name})`)
                        : (i18n?.t('prompt_share_bench') ?? 'Share Bench');
                }
            }
            addInteractionCandidate('anchor', anchor, Math.sqrt(distanceSq), position, height, icon, label);
        }
    }

    collectNearbyNpcs(playerPos, i18n) {
        const time = (performance.now() - this.worldStartTime) / 1000;
        const barFront = hubPosition(HUB_BAR.stoolX, HUB_BAR.z);
        for (const npc of this.npcs) {
            if (isOnHubDeck(npc.position.x, npc.position.z) && !isOnHubDeck(playerPos.x, playerPos.z) &&
                !isOnHubStairs(playerPos.x, playerPos.z)) {
                if (npc.userData?.ring) npc.userData.ring.visible = false;
                continue;
            }
            const dx = playerPos.x - npc.position.x;
            const dy = playerPos.y - npc.position.y;
            const dz = playerPos.z - npc.position.z;
            const distanceSq = dx * dx + dy * dy + dz * dz;
            const ring = npc.userData?.ring;
            if (ring) {
                ring.visible = distanceSq < 12.96;
                if (ring.visible) ring.material.opacity = 0.42 + Math.sin(time * 3) * 0.11;
            }
            // Allow guest-facing Slow Bar ordering directly in front of the counter without walking behind it.
            if (npc.userData?.id === 'kaito' && isOnHubDeck(playerPos.x, playerPos.z)) {
                const bx = playerPos.x - barFront.x;
                const bz = playerPos.z - barFront.z;
                const bDist = Math.hypot(bx, bz);
                if (playerPos.x <= HUB_DECK.x + HUB_BAR.x - 0.3 && bDist <= 2.35 && Math.abs(bz) <= HUB_BAR.length / 2 + 0.25) {
                    const isVi = i18n?.getLanguage?.() === 'vi';
                    // Keep score gently behind adjacent cafe stools so sitting on stools 1-4 stays easy.
                    addInteractionCandidate('npc', npc, bDist + 0.45,
                        hubPosition(HUB_BAR.x - 0.55, HUB_BAR.z), HUB_DECK.surfaceY + 1.35,
                        'coffee', isVi ? 'Đặt đồ tại Slow Bar (Kaito)' : 'Order at Slow Bar (Kaito)');
                    continue;
                }
            }
            if (distanceSq > 12.25) continue;
            const name = npc.userData?.name || 'NPC';
            addInteractionCandidate('npc', npc, Math.sqrt(distanceSq), npc.position, npc.position.y + 1.35,
                'message-circle', i18n?.t('prompt_talk', { name }) ?? `Talk (${name})`);
        }
    }

    activateInteraction({ type, data }) {
        if (type === 'cycle_exit') {
            this.setCycling(false);
        } else if (type === 'kumorin') {
            this.kumorin.interact(data);
        } else if (type === 'portal_hub') {
            this.portalHub.interact(data);
        } else if (type === 'aburaya' || type === 'itomori' || type === 'umihara' || type === 'wisteria' || type === 'pet_cat' || type === 'river_lantern') {
            if (data?.trigger) {
                data.trigger(this);
            } else if (type === 'river_lantern') {
                const res = window.fireflySwarmSystem?.releaseRiverLantern?.('gold', this.player?.position);
                if (res?.ok !== false) {
                    this.playPlayerEmote?.('ReleaseLantern');
                    window.multiplayerClient?.sendLandmarkEvent?.('river_lantern', { color: 'gold' });
                }
            }
        } else if (type === 'landmark_activity') {
            this.landmarkActivities?.interact?.(data, this);
        } else if (type === 'fish_cast_hint') {
            this.useHeldItem?.();
        } else if (type === 'seat_exit') {
            this.standUp();
        } else if (type === 'torii_warp') {
            this.worldComposition.toriiWarp.openWarpModal();
        } else if (type === 'onsen_soak') {
            data.toggleSoaking(this.player.position);
            this.teleportPlayer(this.player.position.x, this.player.position.z);
            this.playerEmote = null;
            this.retargeter?.setAnimation(data.isPlayerSoaking ? 'Meditate' : 'Idle');
        } else if (type === 'npc') {
            const npcId = (data.userData?.id || 'lumina').toLowerCase();
            window.dispatchEvent(new CustomEvent('teleterm:npc-talk', {
                detail: { npcName: data.userData.name, npcId }
            }));
            if (this.visualNovelDialogue) {
                const dialogue = this.getNpcVnDialogueData(npcId);
                this.visualNovelDialogue.open(npcId, dialogue.lines, dialogue.choices);
            } else {
                this.onNpcInteract?.(npcId);
            }
        } else if (type === 'anchor') {
            this.activateAnchor(data);
        }
    }

    activateAnchor(anchor) {
        const i18n = window.TeleTermI18n;
        switch (anchor.type) {
            case 'seat':
                this.sitDown(anchor);
                return;
            case 'terminal_kiosk':
                this.openKiosk();
                return;
            case 'notice_board':
                this.noticeBoardModal?.open();
                return;
            case 'telescope':
                this.openTelescope(anchor);
                return;
            case 'bicycle':
                this.setCycling(true);
                this.playBicycleBellSound();
                window.dispatchEvent(new CustomEvent('teleterm:interact-object', { detail: { target: 'vintage-bicycle' } }));
                this.onToast(i18n?.t('toast_bicycle_bell') ?? 'The vintage bicycle bell chimes.', 'info');
                return;
            case 'vending_machine':
                void this.vendGreenTea();
                return;
            default:
                anchor.action?.();
        }
    }

    openTelescope(anchor) {
        if (this.telescopeFov !== undefined) return;
        if (!this.telescopeOverlay) {
            const overlay = document.createElement('div');
            overlay.id = 'telescope-view';
            overlay.className = 'telescope-view hidden';
            overlay.setAttribute('role', 'dialog');
            overlay.setAttribute('aria-modal', 'true');
            const title = document.createElement('span');
            const close = document.createElement('button');
            close.type = 'button';
            close.addEventListener('click', () => this.closeTelescope());
            const zoom = document.createElement('input');
            zoom.type = 'range';
            zoom.min = '12';
            zoom.max = '52';
            zoom.addEventListener('input', () => {
                this.camera.fov = 64 - Number(zoom.value);
                this.camera.updateProjectionMatrix();
            });
            const controls = document.createElement('label');
            controls.append('− ', zoom, ' +');
            overlay.append(title, controls, close);
            let drag;
            overlay.addEventListener('pointerdown', e => {
                if (e.target !== overlay) return;
                overlay.setPointerCapture(e.pointerId);
                drag = { id: e.pointerId, x: e.clientX, y: e.clientY };
            });
            overlay.addEventListener('lostpointercapture', () => { drag = null; });
            overlay.addEventListener('pointermove', e => {
                if (drag?.id !== e.pointerId) return;
                const sensitivity = THREE.MathUtils.degToRad(this.camera.fov) / overlay.clientHeight;
                const angles = new THREE.Euler().setFromQuaternion(this.camera.quaternion, 'YXZ');
                angles.y += (e.clientX - drag.x) * sensitivity;
                angles.x = THREE.MathUtils.clamp(angles.x + (e.clientY - drag.y) * sensitivity, -1.2, 1.2);
                this.camera.quaternion.setFromEuler(angles);
                drag.x = e.clientX;
                drag.y = e.clientY;
            });
            document.body.append(overlay);
            this.telescopeOverlay = overlay;
        }
        const vi = window.TeleTermI18n?.getLanguage?.() === 'vi';
        const title = vi ? 'Đài quan sát · Kéo để nhìn quanh' : 'Valley lookout · Drag to look around';
        const zoom = this.telescopeOverlay.querySelector('input');
        zoom.value = '37';
        zoom.setAttribute('aria-label', vi ? 'Độ phóng đại' : 'Zoom');
        this.telescopeOverlay.firstElementChild.textContent = title;
        this.telescopeOverlay.lastElementChild.textContent = vi ? 'Rời kính' : 'Leave telescope';
        this.telescopeOverlay.setAttribute('aria-label', title);
        const { target } = ALPINE_OVERLOOK.telescope;
        const at = anchor.position;
        const yaw = anchor.rotationY;
        this.telescopeFov = this.camera.fov;
        this.telescopeNear = this.camera.near;
        // Exclude the viewer, their gear and the eyepiece even when they
        // approach from the valley side of the tripod.
        this.camera.near = 4.5;
        this.isCinematicCamera = true;
        this.camera.position.set(at.x - Math.sin(yaw) * 0.68, at.y + 1.24, at.z - Math.cos(yaw) * 0.68);
        this.camera.lookAt(target.x, target.y, target.z);
        this.camera.fov = 27;
        this.camera.updateProjectionMatrix();
        document.body.classList.add('telescope-active');
        this.telescopeOverlay.classList.remove('hidden');
        this.telescopeOverlay.lastElementChild.focus({ preventScroll: true });
    }

    closeTelescope() {
        if (this.telescopeFov === undefined) return;
        this.camera.fov = this.telescopeFov;
        this.camera.near = this.telescopeNear;
        this.telescopeNear = undefined;
        this.telescopeFov = undefined;
        this.camera.updateProjectionMatrix();
        this.isCinematicCamera = false;
        document.body.classList.remove('telescope-active');
        this.telescopeOverlay.classList.add('hidden');
        this.updateCamera(0);
        this.canvas.focus({ preventScroll: true });
    }

    async vendGreenTea() {
        openVending(this);
    }

    updatePromptScreenPosition() {
        const prompt = this.interactPromptEl;
        const target = this.activeInteractTarget;
        if (!prompt) return;
        if (!target || !this.camera) {
            prompt.classList.add('hidden');
            prompt.style.display = 'none';
            return;
        }

        // Update text and SVG only when the action changes. The position can change every frame.
        const i18n = window.TeleTermI18n;
        const contentKey = target.icon + '|' + target.actionText + '|' + i18n?.currentLang;
        const contentChanged = this.promptContentKey !== contentKey;
        if (contentChanged) {
            this.promptContentKey = contentKey;
            prompt.querySelector('.interact-prompt-prefix').textContent = i18n?.t('prompt_press') ?? 'Press';
            prompt.querySelector('.interact-prompt-to').textContent = i18n?.t('prompt_to') ?? 'to';
            prompt.querySelector('#interact-prompt-text').textContent = target.actionText;
            const svgIcon = getInteractionIcon(target.type, target.actionId || target.icon, { size: 14 }) || window.TeleTermIcons?.render(target.icon, { size: 14 }) || '';
            prompt.querySelector('#interact-prompt-icon').innerHTML = svgIcon;
            prompt.setAttribute('aria-label', target.actionText);
        }
        prompt.classList.toggle('touch-prompt', this.isMobileDevice);
        prompt.classList.toggle('seat-exit', target.type === 'seat_exit');
        prompt.style.display = 'flex';
        prompt.classList.remove('hidden');

        const rotated = document.body.classList.contains('force-landscape') && window.innerWidth < window.innerHeight;
        const width = rotated ? window.innerHeight : window.innerWidth;
        const height = rotated ? window.innerWidth : window.innerHeight;
        if (contentChanged || this.promptViewportWidth !== width) {
            this.promptViewportWidth = width;
            this.promptEdgeMargin = prompt.offsetWidth / 2 + 12;
            this.promptHeight = prompt.offsetHeight + 12;
        }
        _tempPromptPos.set(target.posX, target.posY, target.posZ);
        _tempProj.copy(_tempPromptPos).project(this.camera);
        const screenX = (_tempProj.x * 0.5 + 0.5) * width;
        const screenY = (0.5 - _tempProj.y * 0.5) * height;
        const chat = !this.isMobileDevice && this.chatPanel && !this.chatPanel.classList.contains('chat-closed')
            ? this.chatPanel.getBoundingClientRect() : null;
        const overChat = chat && screenX - this.promptEdgeMargin < chat.right && screenX + this.promptEdgeMargin > chat.left &&
            screenY - this.promptHeight < chat.bottom && screenY > chat.top;
        const overAvatar = Math.abs(screenX - width / 2) < this.promptEdgeMargin + height * 0.10 &&
            screenY > height * 0.24 && screenY - this.promptHeight < height * 0.88;
        const topLeftHudZone = screenX < 290 && screenY < 260;
        const docked = this.isMobileDevice || target.type === 'seat_exit' || overAvatar || overChat || topLeftHudZone ||
            screenY < 112 || screenY > height - 118 || _tempProj.z < -1 || _tempProj.z > 1 ||
            Math.abs(_tempProj.x) > 0.79 || Math.abs(_tempProj.y) > 0.77 ||
            screenX < this.promptEdgeMargin || screenX > width - this.promptEdgeMargin;
        prompt.classList.toggle('docked-bottom', docked);
        if (docked) return;

        prompt.style.left = `${screenX}px`;
        prompt.style.top = `${screenY}px`;
    }

    setExploreMode(isExplore) {
        this.isExploreMode = isExplore;
        if (!isExplore) {
            this.clearPlayerInput();
            this.checkInteractions(true);
        }
    }

    onWindowResize() {
        if (!this.camera || !this.renderer) return;
        const isForceLandscape = document.body.classList.contains('force-landscape') && window.innerWidth < window.innerHeight;
        const width = isForceLandscape ? window.innerHeight : window.innerWidth;
        const height = isForceLandscape ? window.innerWidth : window.innerHeight;

        this.camera.aspect = width / height;
        this.camera.updateProjectionMatrix();
        this.renderer.setSize(width, height, false);
        if (this.postProcessing) {
            this.postProcessing.onResize(width, height);
        }
        const isMobileDevice = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || window.innerWidth <= 768 || window.matchMedia('(pointer: coarse)').matches;
        this.isMobileDevice = isMobileDevice;
        document.body.classList.toggle('touch-wide', isMobileDevice && width > height && height <= 420);
    }

    getNpcVnDialogueData(npcId) {
        const id = (npcId || 'lumina').toLowerCase();
        const toast = this.onToast ? this.onToast.bind(this) : console.log;

        if (id === 'kaito') {
            return {
                lines: [
                    {
                        en: "Welcome to the café! I'm Kaito. How about an iced coffee or a matcha for the road?",
                        vi: "Chào bạn, mình là Kaito. Bạn muốn mang theo một ly cà phê đá hay matcha cho chuyến đi không?",
                        emotion: "Joy"
                    }
                ],
                choices: [
                    {
                        icon: 'coffee',
                        text: { en: "See the drinks menu", vi: "Xem thực đơn đồ uống" },
                        afterClose: () => openVending(this)
                    },
                    {
                        icon: 'users',
                        text: { en: "Just saying hello", vi: "Mình ghé chào bạn thôi" },
                        action: () => this.playPlayerEmote('Wave')
                    }
                ]
            };
        }

        if (id.includes('sakura')) {
            return {
                lines: [
                    {
                        en: "Greetings, developer. The fragrant lotus tea and gentle breeze by our tranquil pond bring peace to the soul.",
                        vi: "Chào bạn. Hương sen ban mai bên hồ tĩnh tâm thật êm dịu, giúp tâm trí người lập trình lắng đọng lại...",
                        emotion: "Serene"
                    },
                    {
                        en: "Look at the cherry petals and maple leaves floating in the wind. Would you care to join me in meditation or share a warm cup?",
                        vi: "Những cánh hoa anh đào và lá phong đang lững lờ trôi theo gió. Bạn có muốn cùng ngồi thiền định một chút không?",
                        emotion: "Kind"
                    }
                ],
                choices: [
                    {
                        icon: 'sparkles',
                        text: { en: "Meditate in Zen posture", vi: "Ngồi thiền định thanh lọc tâm trí" },
                        action: () => {
                            this.playPlayerEmote('Meditate');
                            toast("Bạn cùng Sakura tĩnh tâm thiền định. Tinh thần đạt trạng thái Zen! (+50 XP)", "success");
                        }
                    },
                    {
                        icon: 'users',
                        text: { en: "Bow respectfully to Sakura", vi: "Cúi chào trang trọng phong cách Nhật" },
                        action: () => {
                            this.playPlayerEmote('Bow');
                            toast("Sakura khẽ cúi đầu mỉm cười đáp lễ bạn rất nhã nhặn.", "info");
                        }
                    },
                    {
                        icon: 'coffee',
                        text: { en: "Sip refreshing green tea", vi: "Thưởng thức một ngụm trà xanh" },
                        action: () => {
                            this.playPlayerEmote('DrinkCan');
                            toast("Hương trà thơm ngát giúp bạn hồi phục năng lượng!", "info");
                        }
                    }
                ]
            };
        } else if (id.includes('ren')) {
            return {
                lines: [
                    {
                        en: "System scan complete: Core telemetry healthy, 60 FPS steady, zero memory leaks across all biomes.",
                        vi: "Kiểm tra hệ thống: Nhân kernel ổn định, 60 FPS mượt mà, không phát hiện rò rỉ bộ nhớ ở bất kỳ vùng nào.",
                        emotion: "Stoic"
                    },
                    {
                        en: "The Torii Gate Network has successfully established warp links across the Hub, Zen Pond, Summit, and Coast. Stay vigilant, architect.",
                        vi: "Hệ thống Cổng Torii đã liên kết trọn vẹn 4 vùng địa hình. Hãy để ý bản đồ radar chiến thuật [M] khi di chuyển.",
                        emotion: "Focus"
                    }
                ],
                choices: [
                    {
                        icon: 'shield',
                        text: { en: "Confirm all system metrics nominal", vi: "Báo cáo toàn bộ chỉ số hệ thống đạt chuẩn" },
                        action: () => {
                            toast("Ren gật đầu tán thành: 'Bản build hoàn hảo, tiến hành giữ nhịp 24/7!' (+60 XP)", "success");
                        }
                    },
                    {
                        icon: 'users',
                        text: { en: "Salute the System Auditor", vi: "Cúi chào chuyên viên kiểm định Ren" },
                        action: () => {
                            this.playPlayerEmote('Bow');
                            toast("Ren nghiêm cẩn gật đầu chào lại bạn.", "info");
                        }
                    }
                ]
            };
        } else if (id.includes('kaede')) {
            return {
                lines: [
                    {
                        en: "Yahoo! You're here! I just ran our full automated verification suite, and all 4 living world systems passed with flying colors!",
                        vi: "A! Bạn tới rồi! Mình vừa chạy xong toàn bộ bộ kiểm thử tự động, cả 4 hệ thống thế giới mở đều vượt qua xuất sắc!",
                        emotion: "Cheer"
                    },
                    {
                        en: "Open Photo Mode [P] right now! The alpine snowy ridge and coastal sunset look absolutely breathtaking in anime style!",
                        vi: "Bật chế độ Chụp ảnh [P] lên ngay đi! Dãy núi tuyết và hoàng hôn trên bãi biển lúc này lên hình anime đẹp xỉu luôn đó!",
                        emotion: "Excited"
                    }
                ],
                choices: [
                    {
                        icon: 'camera',
                        text: { en: "Strike a cute Photo Pose (V-Sign)", vi: "Tạo dáng V-sign chụp ảnh cùng Kaede" },
                        action: () => {
                            this.playPlayerEmote('PhotoPose');
                            toast("Bức ảnh kỉ niệm tuyệt đẹp cùng Kaede đã được lưu! (+50 XP)", "success");
                        }
                    },
                    {
                        icon: 'sparkles',
                        text: { en: "Toast to a clean release (Kanpai!)", vi: "Cùng nâng ly chúc mừng bản phát hành (Kanpai!)" },
                        action: () => {
                            this.playPlayerEmote('DrinkCan');
                            toast("Kanpai! Chúc mừng hệ thống vận hành trơn tru không tì vết!", "success");
                        }
                    }
                ]
            };
        } else {
            // Lumina (Default)
            return {
                lines: [
                    {
                        en: "Welcome to TeleTerm 3D! I'm optimizing the WebGL2 shaders and real-time multiplayer presence engine.",
                        vi: "Chào mừng bạn đến với TeleTerm 3D! Mình đang tinh chỉnh cụm shader WebGL2 và hệ thống hiện diện mạng MMO thời gian thực.",
                        emotion: "Joy"
                    },
                    {
                        en: "Notice how fluid the new anime gestures and secondary spring bone physics feel? Zero stiffness, completely organic!",
                        vi: "Bạn có thấy các cử chỉ anime và chuyển động lò xo thứ cấp mượt mà không? Không hề bị giật cục hay gượng gạo chút nào luôn!",
                        emotion: "Proud"
                    }
                ],
                choices: [
                    {
                        icon: 'sparkles',
                        text: { en: "Dance with Lumina (Vibe Dance)", vi: "Nhảy điệu Vibe Dance cùng Lumina" },
                        action: () => {
                            this.playPlayerEmote('VibeDance');
                            toast("Bạn và Lumina cùng nhún nhảy theo nhịp điệu anime thật vui tươi! (+50 XP)", "success");
                        }
                    },
                    {
                        icon: 'users',
                        text: { en: "Wave back cheerfully", vi: "Vẫy tay chào lại Lumina thân thiện" },
                        action: () => {
                            this.playPlayerEmote('Wave');
                            toast("Lumina mỉm cười rạng rỡ vẫy tay chào bạn!", "info");
                        }
                    },
                    {
                        icon: 'cpu',
                        text: { en: "Inquire about 60 FPS GPU optimization", vi: "Hỏi về bí quyết tối ưu GPU đạt 60 FPS" },
                        action: () => {
                            toast("Lumina chia sẻ: 'GPU Instancing cho hạt thời tiết và exponential decay cho chuyển động là chìa khóa!' (+40 XP)", "info");
                        }
                    }
                ]
            };
        }
    }
}
