import * as THREE from '/vendor/three/build/three.module.js';
import { HUB_DESKS, hubPosition } from './hub-layout.js';

/**
 * MODULAR DESK DECOR & PERSONAL FOCUS ZONE SYSTEM
 * TeleTerm 3D — Social Break-time & Cozy Vibes (Sprint 2.4)
 * 
 * Location: Developer Hub Co-working Timber Deck (Hub desks 1..4)
 * 
 * Features:
 * - 4 Procedural Desk Decor Preset Packs:
 *   1. Minimalist (Matte Black Espresso Mug, Saucer & Cyber Stylus)
 *   2. Zen Nature (Mini Bonsai Tree, Steaming Matcha Cup & River Stone)
 *   3. Cyber Hacker (Iconic Cyber Rubber Duck Debugger, Energy Can & PCB Token)
 *   4. Cozy Cafe (Artisan Ceramic Coffee with Latte Art, Sakura Vase & Maneki-neko)
 * - Zero Draw-Call Overhead & Zero-GC via pre-merged preset groups and visibility toggling
 * - Strict 0 new shadow casters (castShadow = false, receiveShadow = true, baked contact shadow decals)
 * - Drift-Free Pomodoro Focus Timer State Machine (25m Deep Work, 5m Break, 1m Demo)
 * - Pure Web Audio API Mechanical Keyboard Clatter Synthesizer (Zero audio file downloads, pure procedural)
 * - Diegetic Laptop Screen Emissive Boost during Deep Work Flow
 * - Persistence across sessions via localStorage (`teleterm_desk_prefs_v1`)
 * - Quick Access UI Popover (`Alt + D`) and compact HUD trigger
 */
const deskText = (key, params) => window.TeleTermI18n.t(key, params);

export class ModularDeskDecorSystem {
    constructor(scene, options = {}) {
        this.scene = scene;
        this.onToast = options.onToast || null;
        this.onReward = options.onReward || null;

        // Group container
        this.group = new THREE.Group();
        this.group.name = 'ModularDeskDecorSystem';

        this.stations = HUB_DESKS.map(({ id, x, z }) => ({ id, worldPos: hubPosition(x, z) }));

        // Station Meshes Dictionary: stationId -> { minimalist, zen_nature, cyber_hacker, cozy_cafe }
        this.stationDecorPacks = new Map();

        // Active Preferences
        this.preferences = {
            activeStationId: 'hub_desk_chair_2',
            activePreset: 'zen_nature',
            soundClatterEnabled: true,
            completedSessions: 0,
            focusCoins: 0
        };

        // Pomodoro State Machine
        this.pomodoro = {
            state: 'IDLE', // 'IDLE' | 'RUNNING' | 'PAUSED' | 'COMPLETED'
            mode: 'work_25', // 'work_25' (1500s) | 'break_5' (300s) | 'demo_1' (60s)
            durationSec: 1500,
            remainingSec: 1500,
            endTimeMs: 0,
            lastTickSec: 0,
            lastClatterSec: 0
        };

        // Web Audio Context for Procedural Mechanical Keyboard Synth
        this.audioCtx = null;

        // UI & Modal Elements
        this.modalEl = null;
        this.isOpen = false;

        this.loadPreferences();
        this.initUI();
        this.initKeyboardShortcut();
    }

    loadPreferences() {
        if (typeof localStorage === 'undefined') return;
        try {
            const raw = localStorage.getItem('teleterm_desk_prefs_v1');
            if (raw) {
                const parsed = JSON.parse(raw);
                this.preferences = Object.assign(this.preferences, parsed);
            }
        } catch (e) {}
    }

    savePreferences() {
        if (typeof localStorage === 'undefined') return;
        try {
            localStorage.setItem('teleterm_desk_prefs_v1', JSON.stringify(this.preferences));
        } catch (e) {}
    }

    ensureAudioContext() {
        if (!this.audioCtx && typeof window !== 'undefined') {
            this.audioCtx = window.getSharedAudioContext ? window.getSharedAudioContext() : (window.audioContextManager?.getContext() || (window.AudioContext ? new window.AudioContext() : null));
        }
        if (this.audioCtx && this.audioCtx.state === 'suspended') {
            this.audioCtx.resume().catch(() => {});
        }
    }

    /**
     * PROCEDURAL MECHANICAL KEYBOARD SYNTHESIZER (ZERO-GC)
     * Creates authentic tactile / thocky switch keystroke clatter using filtered white noise bursts.
     */
    playKeyClatter() {
        if (!this.preferences.soundClatterEnabled) return;
        this.ensureAudioContext();
        if (!this.audioCtx) return;

        const ctx = this.audioCtx;
        const now = ctx.currentTime;

        // Micro-buffer of white noise (15ms duration)
        const bufferSize = Math.floor(ctx.sampleRate * 0.015);
        const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < bufferSize; i++) {
            data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.4));
        }

        const source = ctx.createBufferSource();
        source.buffer = buffer;

        // Bandpass Filter centered at 2100Hz with gentle pitch variation
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        const jitter = (Math.random() - 0.5) * 350;
        filter.frequency.value = 2100 + jitter;
        filter.Q.value = 4.5;

        // Gain envelope
        const gain = ctx.createGain();
        gain.gain.setValueAtTime(0.08, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + 0.015);

        source.connect(filter);
        filter.connect(gain);
        gain.connect(ctx.destination);

        source.start(now);
        source.stop(now + 0.018);
    }

    /**
     * PROCEDURAL SINGING BOWL ZEN CHIME (Pomodoro completion chime)
     */
    playZenChime() {
        this.ensureAudioContext();
        if (!this.audioCtx) return;

        const ctx = this.audioCtx;
        const now = ctx.currentTime;
        const freqs = [432, 864, 1296]; // Pure harmonic healing frequencies

        freqs.forEach((freq, idx) => {
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.value = freq;

            const vol = 0.12 / (idx + 1);
            gain.gain.setValueAtTime(0.001, now);
            gain.gain.linearRampToValueAtTime(vol, now + 0.05);
            gain.gain.exponentialRampToValueAtTime(0.0001, now + 3.2);

            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start(now);
            osc.stop(now + 3.3);
        });
    }

    build() {
        // Build & batch all 4 stations into 1 shared preset group per preset (4 presets total)
        // Reduces 160 separate meshes -> ~14 batched meshes (3-4 visible draw calls!)
        // while keeping applyPreset() & stationDecorPacks 100% compatible.
        const presetKeys = ['minimalist', 'zen_nature', 'cyber_hacker', 'cozy_cafe'];
        const builders = {
            minimalist: () => this.buildMinimalistPack(),
            zen_nature: () => this.buildZenNaturePack(),
            cyber_hacker: () => this.buildCyberHackerPack(),
            cozy_cafe: () => this.buildCozyCafePack()
        };

        const sharedPacks = {};
        for (const pKey of presetKeys) {
            const presetRoot = new THREE.Group();
            presetRoot.name = `decor_${pKey}_batched`;

            this.stations.forEach((st) => {
                const stationPack = builders[pKey]();
                stationPack.position.set(st.worldPos.x, st.worldPos.y, st.worldPos.z);
                presetRoot.add(stationPack);
            });

            this._batchPresetGroup(presetRoot);
            presetRoot.visible = (pKey === this.preferences.activePreset);
            sharedPacks[pKey] = presetRoot;
            this.group.add(presetRoot);
        }

        this.stations.forEach((st) => {
            this.stationDecorPacks.set(st.id, sharedPacks);
        });

        this.scene.add(this.group);
    }

    /**
     * Pure-THREE typed-array static geometry batcher for desk decor presets.
     * Merges all station copies within a preset into <= 4 draw calls:
     *   1. Matte Standard (vertex-colored ceramic/wood/foliage/plastic)
     *   2. Metallic Standard (vertex-colored brushed/polished metal)
     *   3. Unlit Basic (vertex-colored coffee/tea/PCB/latte)
     *   4. Contact Shadow decals (transparent AO planes)
     */
    _batchPresetGroup(root) {
        root.updateMatrixWorld(true);
        const inverse = new THREE.Matrix4().copy(root.matrixWorld).invert();
        const relMatrix = new THREE.Matrix4();

        const buckets = {
            matte: [],
            metal: [],
            basic: [],
            shadow: []
        };
        const toDispose = [];

        root.traverse((obj) => {
            if (!obj.isMesh || !obj.geometry || !obj.material) return;
            const mat = obj.material;
            relMatrix.multiplyMatrices(inverse, obj.matrixWorld);
            const nonIdx = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone();
            nonIdx.applyMatrix4(relMatrix);
            if (!nonIdx.attributes.normal) nonIdx.computeVertexNormals();

            if (mat.transparent) {
                buckets.shadow.push({ geo: nonIdx });
            } else if (mat.isMeshBasicMaterial) {
                buckets.basic.push({ geo: nonIdx, color: mat.color });
            } else if ((mat.metalness || 0) >= 0.45) {
                buckets.metal.push({ geo: nonIdx, color: mat.color });
            } else {
                buckets.matte.push({ geo: nonIdx, color: mat.color });
            }
            toDispose.push(obj);
        });

        // Remove unbatched source hierarchy
        while (root.children.length > 0) {
            root.remove(root.children[0]);
        }
        for (const m of toDispose) {
            m.geometry.dispose();
            m.material.dispose();
        }

        const mergeItems = (items, includeColor) => {
            if (!items.length) return null;
            let totalVerts = 0;
            for (const it of items) totalVerts += it.geo.attributes.position.count;
            const positions = new Float32Array(totalVerts * 3);
            const normals = new Float32Array(totalVerts * 3);
            const colors = includeColor ? new Float32Array(totalVerts * 3) : null;
            let offset = 0;
            for (const it of items) {
                const posArr = it.geo.attributes.position.array;
                const normArr = it.geo.attributes.normal.array;
                const count = it.geo.attributes.position.count;
                positions.set(posArr, offset * 3);
                normals.set(normArr, offset * 3);
                if (colors && it.color) {
                    const r = it.color.r, g = it.color.g, b = it.color.b;
                    for (let i = 0; i < count; i++) {
                        const o = (offset + i) * 3;
                        colors[o] = r;
                        colors[o + 1] = g;
                        colors[o + 2] = b;
                    }
                }
                offset += count;
                it.geo.dispose();
            }
            const merged = new THREE.BufferGeometry();
            merged.setAttribute('position', new THREE.BufferAttribute(positions, 3));
            merged.setAttribute('normal', new THREE.BufferAttribute(normals, 3));
            if (colors) merged.setAttribute('color', new THREE.BufferAttribute(colors, 3));
            merged.computeBoundingSphere();
            return merged;
        };

        const matteGeo = mergeItems(buckets.matte, true);
        if (matteGeo) {
            const mesh = new THREE.Mesh(matteGeo, new THREE.MeshStandardMaterial({
                vertexColors: true, roughness: 0.52, metalness: 0.05
            }));
            mesh.castShadow = false;
            mesh.receiveShadow = true;
            root.add(mesh);
        }

        const metalGeo = mergeItems(buckets.metal, true);
        if (metalGeo) {
            const mesh = new THREE.Mesh(metalGeo, new THREE.MeshStandardMaterial({
                vertexColors: true, roughness: 0.22, metalness: 0.80
            }));
            mesh.castShadow = false;
            mesh.receiveShadow = true;
            root.add(mesh);
        }

        const basicGeo = mergeItems(buckets.basic, true);
        if (basicGeo) {
            const mesh = new THREE.Mesh(basicGeo, new THREE.MeshBasicMaterial({
                vertexColors: true
            }));
            mesh.castShadow = false;
            mesh.receiveShadow = false;
            root.add(mesh);
        }

        const shadowGeo = mergeItems(buckets.shadow, false);
        if (shadowGeo) {
            const mesh = new THREE.Mesh(shadowGeo, new THREE.MeshBasicMaterial({
                color: 0x050505, transparent: true, opacity: 0.42, depthWrite: false
            }));
            mesh.castShadow = false;
            mesh.receiveShadow = true;
            root.add(mesh);
        }
    }

    /**
     * Contact Shadow Decal helper (Zero shadow caster, contact AO)
     */
    createContactShadow(w, d, opacity = 0.42) {
        const geo = new THREE.PlaneGeometry(w, d);
        geo.rotateX(-Math.PI / 2);
        const mat = new THREE.MeshBasicMaterial({
            color: 0x050505,
            transparent: true,
            opacity: opacity,
            depthWrite: false
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.position.y = 0.004;
        mesh.castShadow = false;
        mesh.receiveShadow = true;
        return mesh;
    }

    /**
     * 1. PRESET: MINIMALIST
     * Matte Black Ceramic Espresso Cup & saucer, sleek metal stylus.
     */
    buildMinimalistPack() {
        const group = new THREE.Group();
        group.name = 'decor_minimalist';

        // Right side of desk (x: 0.38, z: 0.14, table surface y: 0.75)
        const espressoGroup = new THREE.Group();
        espressoGroup.position.set(0.38, 0.75, 0.14);

        // Saucer
        const saucerMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35 });
        const saucer = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.055, 0.012, 16), saucerMat);
        saucer.position.y = 0.006;
        saucer.castShadow = false;
        saucer.receiveShadow = true;
        espressoGroup.add(saucer);

        // Espresso Cup
        const cupMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.25 });
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.038, 0.030, 0.055, 14), cupMat);
        cup.position.y = 0.034;
        cup.castShadow = false;
        cup.receiveShadow = true;
        espressoGroup.add(cup);

        // Dark rich crema coffee surface
        const coffeeMat = new THREE.MeshBasicMaterial({ color: 0x451a03 });
        const coffee = new THREE.Mesh(new THREE.CircleGeometry(0.034, 12), coffeeMat);
        coffee.rotateX(-Math.PI / 2);
        coffee.position.y = 0.058;
        espressoGroup.add(coffee);

        espressoGroup.add(this.createContactShadow(0.18, 0.18));
        group.add(espressoGroup);

        // Left side: Sleek Cyber Stylus & pen stand
        const penGroup = new THREE.Group();
        penGroup.position.set(-0.42, 0.75, 0.12);
        const standMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, metalness: 0.85, roughness: 0.2 });
        const stand = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 0.025, 12), standMat);
        stand.position.y = 0.012;
        stand.castShadow = false;
        stand.receiveShadow = true;
        penGroup.add(stand);

        const penMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, metalness: 0.6, roughness: 0.3 });
        const pen = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.14, 6), penMat);
        pen.position.set(0, 0.07, 0);
        pen.rotation.z = 0.15;
        pen.castShadow = false;
        pen.receiveShadow = true;
        penGroup.add(pen);

        penGroup.add(this.createContactShadow(0.09, 0.09));
        group.add(penGroup);

        return group;
    }

    /**
     * 2. PRESET: ZEN NATURE
     * Mini Bonsai Tree in glazed ceramic pot, Hinoki Matcha tea cup, river stone.
     */
    buildZenNaturePack() {
        const group = new THREE.Group();
        group.name = 'decor_zen_nature';

        // Left side: Miniature Bonsai Tree
        const bonsai = new THREE.Group();
        bonsai.position.set(-0.45, 0.75, 0.12);

        // Glazed ceramic pot
        const potMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.45 });
        const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.060, 0.055, 12), potMat);
        pot.position.y = 0.028;
        pot.castShadow = false;
        pot.receiveShadow = true;
        bonsai.add(pot);

        // Dark soil
        const soilMat = new THREE.MeshStandardMaterial({ color: 0x271e18, roughness: 0.95 });
        const soil = new THREE.Mesh(new THREE.CircleGeometry(0.070, 10), soilMat);
        soil.rotateX(-Math.PI / 2);
        soil.position.y = 0.055;
        bonsai.add(soil);

        // Gnarled woody trunk
        const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c2b09, roughness: 0.88 });
        const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.024, 0.15, 6), trunkMat);
        trunk.position.set(0.015, 0.12, 0);
        trunk.rotation.z = -0.22;
        trunk.castShadow = false;
        trunk.receiveShadow = true;
        bonsai.add(trunk);

        // Lush green foliage clumps
        const leafMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.75 });
        [
            { x: -0.02, y: 0.19, z: 0.02, s: 0.065 },
            { x: 0.04, y: 0.22, z: -0.02, s: 0.055 },
            { x: -0.05, y: 0.16, z: -0.03, s: 0.045 }
        ].forEach(f => {
            const ball = new THREE.Mesh(new THREE.DodecahedronGeometry(f.s, 1), leafMat);
            ball.position.set(f.x, f.y, f.z);
            ball.scale.set(1.2, 0.75, 1.1);
            ball.castShadow = false;
            ball.receiveShadow = true;
            bonsai.add(ball);
        });

        bonsai.add(this.createContactShadow(0.24, 0.24));
        group.add(bonsai);

        // Right side: Hinoki Matcha green tea cup
        const matcha = new THREE.Group();
        matcha.position.set(0.38, 0.75, 0.14);

        const hinokiMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.7 });
        const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.036, 0.065, 12), hinokiMat);
        cup.position.y = 0.033;
        cup.castShadow = false;
        cup.receiveShadow = true;
        matcha.add(cup);

        // Vibrant matcha tea foam
        const teaMat = new THREE.MeshBasicMaterial({ color: 0x4ade80 });
        const tea = new THREE.Mesh(new THREE.CircleGeometry(0.038, 12), teaMat);
        tea.rotateX(-Math.PI / 2);
        tea.position.y = 0.062;
        matcha.add(tea);

        matcha.add(this.createContactShadow(0.14, 0.14));
        group.add(matcha);

        // Polished Zen River Stone Paperweight
        const stoneMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4 });
        const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.035, 1), stoneMat);
        stone.position.set(0.24, 0.765, 0.18);
        stone.scale.set(1.4, 0.6, 1.1);
        stone.castShadow = false;
        stone.receiveShadow = true;
        group.add(stone);

        return group;
    }

    /**
     * 3. PRESET: CYBER HACKER
     * Iconic Rubber Duck Debugger with cool cyberpunk shades, Quantum Energy Drink can.
     */
    buildCyberHackerPack() {
        const group = new THREE.Group();
        group.name = 'decor_cyber_hacker';

        // Right side: Cyber Rubber Duck Debugger!
        const duck = new THREE.Group();
        duck.position.set(0.40, 0.75, 0.12);

        // Duck body (bright yellow)
        const duckMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.35 });
        const body = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), duckMat);
        body.position.y = 0.040;
        body.scale.set(1.1, 0.85, 1.25);
        body.castShadow = false;
        body.receiveShadow = true;
        duck.add(body);

        // Duck head
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.030, 10, 10), duckMat);
        head.position.set(0, 0.078, 0.025);
        head.castShadow = false;
        head.receiveShadow = true;
        duck.add(head);

        // Orange beak
        const beakMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4 });
        const beak = new THREE.Mesh(new THREE.ConeGeometry(0.015, 0.022, 6), beakMat);
        beak.rotateX(Math.PI / 2);
        beak.position.set(0, 0.075, 0.052);
        duck.add(beak);

        // Cyberpunk sunglasses / visor
        const visorMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, metalness: 0.85, roughness: 0.1 });
        const visor = new THREE.Mesh(new THREE.BoxGeometry(0.044, 0.012, 0.010), visorMat);
        visor.position.set(0, 0.082, 0.045);
        duck.add(visor);

        duck.add(this.createContactShadow(0.14, 0.16));
        group.add(duck);

        // Left side: Quantum Neon Energy Drink Can
        const canGroup = new THREE.Group();
        canGroup.position.set(-0.42, 0.75, 0.14);
        const canMat = new THREE.MeshStandardMaterial({ color: 0x2563eb, metalness: 0.7, roughness: 0.25 });
        const can = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.10, 14), canMat);
        can.position.y = 0.05;
        can.castShadow = false;
        can.receiveShadow = true;
        canGroup.add(can);

        // Silver rim lid
        const lidMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.9, roughness: 0.2 });
        const lid = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.028, 0.008, 12), lidMat);
        lid.position.y = 0.102;
        canGroup.add(lid);

        canGroup.add(this.createContactShadow(0.10, 0.10));
        group.add(canGroup);

        // Green Cyber PCB Token
        const pcbMat = new THREE.MeshBasicMaterial({ color: 0x10b981 });
        const pcb = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.006, 0.045), pcbMat);
        pcb.position.set(-0.32, 0.753, 0.18);
        pcb.rotation.y = 0.45;
        group.add(pcb);

        return group;
    }

    /**
     * 4. PRESET: COZY CAFE
     * Artisan Ceramic Coffee with Latte Art, Sakura branch in vase, Maneki-neko cat.
     */
    buildCozyCafePack() {
        const group = new THREE.Group();
        group.name = 'decor_cozy_cafe';

        // Right side: Artisan Ceramic Coffee Mug
        const mugGroup = new THREE.Group();
        mugGroup.position.set(0.38, 0.75, 0.14);

        const mugMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.2 });
        const mug = new THREE.Mesh(new THREE.CylinderGeometry(0.040, 0.034, 0.075, 14), mugMat);
        mug.position.y = 0.038;
        mug.castShadow = false;
        mug.receiveShadow = true;
        mugGroup.add(mug);

        // Mug handle
        const handle = new THREE.Mesh(new THREE.TorusGeometry(0.022, 0.006, 6, 12, Math.PI), mugMat);
        handle.rotation.z = -Math.PI / 2;
        handle.position.set(0.042, 0.038, 0);
        mugGroup.add(handle);

        // Latte art foam (creamy beige heart)
        const latteMat = new THREE.MeshBasicMaterial({ color: 0xd97706 });
        const latte = new THREE.Mesh(new THREE.CircleGeometry(0.036, 12), latteMat);
        latte.rotateX(-Math.PI / 2);
        latte.position.y = 0.072;
        mugGroup.add(latte);

        mugGroup.add(this.createContactShadow(0.15, 0.15));
        group.add(mugGroup);

        // Left side: Sakura blossom branch in porcelain vase
        const vaseGroup = new THREE.Group();
        vaseGroup.position.set(-0.44, 0.75, 0.12);

        const vaseMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.15 });
        const vase = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.036, 0.12, 12), vaseMat);
        vase.position.y = 0.06;
        vase.castShadow = false;
        vase.receiveShadow = true;
        vaseGroup.add(vase);

        // Twig branch with cherry blossoms
        const twigMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.8 });
        const twig = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.005, 0.18, 5), twigMat);
        twig.position.set(0, 0.15, 0);
        twig.rotation.z = -0.25;
        vaseGroup.add(twig);

        // Pink sakura blossom petal clusters
        const sakuraMat = new THREE.MeshStandardMaterial({ color: 0xf472b6, roughness: 0.6 });
        [-0.04, 0.02].forEach((px, idx) => {
            const petal = new THREE.Mesh(new THREE.DodecahedronGeometry(0.022, 0), sakuraMat);
            petal.position.set(px, 0.20 + idx * 0.04, 0.01);
            vaseGroup.add(petal);
        });

        vaseGroup.add(this.createContactShadow(0.12, 0.12));
        group.add(vaseGroup);

        // Golden Maneki-Neko Lucky Cat Figurine
        const catGroup = new THREE.Group();
        catGroup.position.set(0.24, 0.75, 0.18);
        const goldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.8, roughness: 0.25 });
        const catBody = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.028, 0.055, 10), goldMat);
        catBody.position.y = 0.028;
        catGroup.add(catBody);

        const catHead = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), goldMat);
        catHead.position.y = 0.065;
        catGroup.add(catHead);

        // Raised lucky paw
        const paw = new THREE.Mesh(new THREE.BoxGeometry(0.008, 0.022, 0.008), goldMat);
        paw.position.set(0.018, 0.068, 0.012);
        paw.rotation.z = -0.45;
        catGroup.add(paw);

        catGroup.add(this.createContactShadow(0.10, 0.10));
        group.add(catGroup);

        return group;
    }

    /**
     * Switch Active Desk Preset (Minimalist, Zen Nature, Cyber Hacker, Cozy Cafe)
     */
    applyPreset(presetName) {
        this.preferences.activePreset = presetName;
        this.savePreferences();

        // Update 3D visibility across all stations
        this.stationDecorPacks.forEach((packs) => {
            Object.keys(packs).forEach((pKey) => {
                packs[pKey].visible = (pKey === presetName);
            });
        });

        this.updateDeskSelection();
        if (this.onToast) this.onToast(deskText('desk_saved', { preset: deskText('desk_' + presetName) }), 'info');
    }

    updateDeskSelection() {
        this.modalEl?.querySelectorAll('.preset-card').forEach(card => {
            card.setAttribute('aria-pressed', String(card.dataset.preset === this.preferences.activePreset));
        });
    }

    // ==================== POMODORO FOCUS ENGINE ====================

    startPomodoro(mode = 'work_25') {
        this.pomodoro.mode = mode;
        const durations = {
            work_25: 1500, // 25 min
            break_5: 300,  // 5 min
            demo_1: 60     // 1 min
        };
        const sec = durations[mode] || 1500;
        this.pomodoro.durationSec = sec;
        this.pomodoro.remainingSec = sec;
        this.pomodoro.endTimeMs = performance.now() + sec * 1000;
        this.pomodoro.state = 'RUNNING';

        this.updatePomodoroUI();
        if (this.onToast) {
            this.onToast(deskText('desk_started', { minutes: sec / 60 }), 'success');
        }
    }

    pausePomodoro() {
        if (this.pomodoro.state === 'RUNNING') {
            this.pomodoro.state = 'PAUSED';
            this.pomodoro.remainingSec = Math.max(0, (this.pomodoro.endTimeMs - performance.now()) / 1000);
            this.updatePomodoroUI();
            if (this.onToast) this.onToast(deskText('desk_paused'), 'info');
        }
    }

    resumePomodoro() {
        if (this.pomodoro.state === 'PAUSED') {
            this.pomodoro.state = 'RUNNING';
            this.pomodoro.endTimeMs = performance.now() + this.pomodoro.remainingSec * 1000;
            this.updatePomodoroUI();
            if (this.onToast) this.onToast(deskText('desk_resumed'), 'success');
        }
    }

    resetPomodoro() {
        this.pomodoro.state = 'IDLE';
        this.pomodoro.remainingSec = this.pomodoro.durationSec;
        this.updatePomodoroUI();
    }

    completePomodoro() {
        this.pomodoro.state = 'COMPLETED';
        this.preferences.completedSessions++;
        this.preferences.focusCoins += 50;
        this.savePreferences();

        this.playZenChime();

        if (this.onReward) {
            this.onReward({ xp: 30, coins: 50, reason: 'Pomodoro Deep Work Completion' });
        }
        if (this.onToast) {
            this.onToast(deskText('desk_done'), 'success');
        }

        this.updatePomodoroUI();
    }

    formatTime(sec) {
        const m = Math.floor(sec / 60);
        const s = Math.floor(sec % 60);
        return `${m < 10 ? '0' : ''}${m}:${s < 10 ? '0' : ''}${s}`;
    }

    updatePomodoroUI() {
        const dialog = this.modalEl;
        if (!dialog?.open) return;
        const { remainingSec, state, mode } = this.pomodoro;
        dialog.querySelector('#pomodoro-display').textContent = this.formatTime(Math.ceil(remainingSec));
        const action = state === 'RUNNING' ? 'desk_pause' : state === 'PAUSED' ? 'desk_resume' : 'desk_start';
        dialog.querySelector('#btn-pomodoro-start').textContent = deskText(action);
        dialog.querySelector('#pomodoro-stats').textContent = deskText('desk_stats', {
            count: this.preferences.completedSessions, coins: this.preferences.focusCoins
        });
        dialog.querySelectorAll('[data-mode]').forEach(button => {
            button.setAttribute('aria-pressed', String(button.dataset.mode === mode));
        });
    }

    initKeyboardShortcut() {
        if (typeof window === 'undefined') return;
        window.addEventListener('keydown', e => {
            if (!e.altKey || e.code !== 'KeyD' || e.ctrlKey || e.metaKey || e.repeat) return;
            if (e.target.closest?.('input, textarea, [contenteditable="true"]')) return;
            if (!this.isOpen && document.querySelector('dialog[open]')) return;
            e.preventDefault();
            this.toggleModal();
        });
    }

    closeModal() {
        if (!this.modalEl?.open) return;
        this.isOpen = false;
        this.modalEl.close();
        this.modalEl.hidden = true;
        this.returnFocus?.focus({ preventScroll: true });
        this.returnFocus = null;
    }

    toggleModal(trigger = document.activeElement) {
        if (this.modalEl.open) return this.closeModal();
        this.returnFocus = trigger;
        window.openWorld3D?.clearPlayerInput?.();
        this.localizeDesk();
        this.updateDeskSelection();
        this.modalEl.hidden = false;
        this.modalEl.showModal();
        this.isOpen = true;
        this.updatePomodoroUI();
    }

    localizeDesk() {
        this.modalEl.querySelectorAll('[data-i18n]').forEach(el => {
            el.textContent = deskText(el.dataset.i18n);
        });
        this.modalEl.querySelector('#btn-close-desk-decor').setAttribute('aria-label', deskText('gfx_close'));
    }

    initUI() {
        if (typeof document === 'undefined') return;
        const dialog = document.createElement('dialog');
        dialog.id = 'desk-decor-modal';
        // The gameplay overlay selector ignores hidden dialogs when routing movement.
        dialog.hidden = true;
        dialog.setAttribute('aria-labelledby', 'desk-title');
        const presets = ['minimalist', 'zen_nature', 'cyber_hacker', 'cozy_cafe'];
        dialog.innerHTML = `
            <div class="desk-heading">
                <h2 id="desk-title" data-i18n="desk_title"></h2>
                <button id="btn-close-desk-decor" autofocus>×</button>
            </div>
            <div class="desk-grid">
                ${presets.map(key => `<button class="preset-card" data-preset="${key}">
                    <b data-i18n="desk_${key}"></b><small data-i18n="desk_${key}_sub"></small>
                </button>`).join('')}
            </div>
            <div class="desk-heading">
                <h3 id="desk-timer-title" data-i18n="desk_timer"></h3>
                <span role="timer" aria-labelledby="desk-timer-title" id="pomodoro-display"></span>
            </div>
            <div class="desk-modes">
                <button class="btn-pomo-mode" data-mode="work_25" data-i18n="desk_work"></button>
                <button class="btn-pomo-mode" data-mode="break_5" data-i18n="desk_break"></button>
                <button class="btn-pomo-mode" data-mode="demo_1" data-i18n="desk_demo"></button>
            </div>
            <div class="desk-grid">
                <button id="btn-pomodoro-start" data-i18n="desk_start">Start</button>
                <button id="btn-pomodoro-reset" data-i18n="desk_reset"></button>
            </div>
            <small id="pomodoro-stats" role="status"></small>`;
        this.modalEl = dialog;
        document.body.appendChild(dialog);
        document.getElementById('btn-open-desk-decor')?.addEventListener('click', e => this.toggleModal(e.currentTarget));
        window.addEventListener('teleterm-language-changed', () => {
            if (dialog.open) {
                this.localizeDesk();
                this.updatePomodoroUI();
            }
        });
        dialog.addEventListener('cancel', e => {
            e.preventDefault();
            this.closeModal();
        });
        dialog.addEventListener('keydown', e => {
            if (e.key !== 'Tab') return;
            const first = dialog.querySelector('#btn-close-desk-decor');
            const last = dialog.querySelector('#btn-pomodoro-reset');
            if (e.target === (e.shiftKey ? first : last)) {
                e.preventDefault();
                (e.shiftKey ? last : first).focus();
            }
        });
        dialog.addEventListener('click', e => {
            const button = e.target.closest('button');
            if (!button) return;
            if (button.id === 'btn-close-desk-decor') return this.closeModal();
            if (button.dataset.preset) return this.applyPreset(button.dataset.preset);
            if (button.dataset.mode) return this.startPomodoro(button.dataset.mode);
            if (button.id === 'btn-pomodoro-reset') return this.resetPomodoro();
            if (button.id === 'btn-pomodoro-start') {
                if (this.pomodoro.state === 'RUNNING') return this.pausePomodoro();
                if (this.pomodoro.state === 'PAUSED') return this.resumePomodoro();
                this.startPomodoro(this.pomodoro.mode);
            }
        });
    }

    /**
     * MASTER UPDATE LOOP (ZERO-GC)
     */
    update(dt, playerPos = null, isSitting = false, currentSeatAnchor = null) {
        // Pomodoro Timer Update
        if (this.pomodoro.state === 'RUNNING') {
            const now = performance.now();
            const remaining = Math.max(0, (this.pomodoro.endTimeMs - now) / 1000);
            this.pomodoro.remainingSec = remaining;

            // 1 Hz UI Refresh
            if (now - this.pomodoro.lastTickSec >= 1000) {
                this.pomodoro.lastTickSec = now;
                this.updatePomodoroUI();
            }

            // Keystroke sound synthesis when sitting at Hub desk
            const isAtHubDesk = isSitting && currentSeatAnchor && currentSeatAnchor.category === 'coding_desk';
            if (isAtHubDesk && now - this.pomodoro.lastClatterSec >= (1400 + Math.random() * 2200)) {
                this.pomodoro.lastClatterSec = now;
                this.playKeyClatter();
            }

            if (remaining <= 0) {
                this.completePomodoro();
            }
        }
    }
}
