import * as THREE from 'three';
import { RIVER_HALF_WIDTH, RIVER_WATER_Y, riverCenterZ } from './landmark-layout.js';

const nowSec = () => (typeof performance !== 'undefined' ? performance.now() : Date.now()) * 0.001;
const isViLang = () => typeof window !== 'undefined' && window.TeleTermI18n?.getLanguage?.() === 'vi';

export const RIVER_LANTERN_COLORS = Object.freeze({
    vermilion: { hex: 0xff5a36, halo: 0xff7b4d, label: 'Vermilion', labelVi: 'Đỏ Son' },
    gold:      { hex: 0xffcf5c, halo: 0xffe082, label: 'Gold', labelVi: 'Vàng Ấm' },
    white:     { hex: 0xfff8e7, halo: 0xfff3c4, label: 'White', labelVi: 'Trắng Ngà' },
    indigo:    { hex: 0x7aa7ff, halo: 0x93c5fd, label: 'Indigo', labelVi: 'Lam Chàm' }
});

const LANTERN_COLOR_KEYS = Object.keys(RIVER_LANTERN_COLORS);
const LANTERN_MOUTH_X = 48.0;
const LANTERN_SPAWN_MIN_X = -26.0;
const LANTERN_MAX_ACTIVE = 16;

/**
 * TELETERM 3D — SYNCHRONIZED LIVING FIREFLY SWARM & TŌRŌ NAGASHI RIVER LANTERN SYSTEM
 * Milestone 3 + Wave 3 Item 54: Ghibli Atmosphere, Twilight Bioluminescence & Floating River Lanterns
 *
 * Implements:
 * 1. InstancedMesh GPU-rendered bioluminescent fireflies (140 instances)
 * 2. Harmonic 3D drifting movement with individual frequency and phase offsets
 * 3. Twilight-synchronized activation (smoothstep fade in at dusk 18:30, fade out at dawn 05:30)
 * 4. Nighttime Tōrō Nagashi floating river lanterns drifting downstream (pooled max 16 active,
 *    supporting 'vermilion' | 'gold' | 'white' | 'indigo', soft water halo reflections, auto-fade/recycle)
 * 5. Riverbank release prompt helper `getLanternReleasePrompt(playerPos)` & `releaseRiverLantern(color, originPos)`
 */

export class FireflySwarmSystem {
    constructor(scene) {
        this.scene = scene;
        this.fireflyCount = 140;

        this.instancedMesh = null;
        this.fireflies = [];
        this.dummy = new THREE.Object3D();
        this._scratchColor = new THREE.Color();

        // Item 54: Pooled Tōrō Nagashi Floating River Lanterns (max 16 active)
        this.maxLanterns = LANTERN_MAX_ACTIVE;
        this.lanterns = [];
        this.lanternBaseMesh = null;
        this.lanternPaperMesh = null;
        this.lanternHaloMesh = null;
        this.lanternHaloUniforms = null;
        this._lanternIdSeq = 0;
        this._ambientLanternTimer = 3.5;

        this.initSwarm();
        this.initRiverLanterns();

        if (typeof window !== 'undefined') {
            window.fireflySwarmSystem = this;
        }
    }

    initSwarm() {
        // Soft diamond billboard geometry for glowing particle
        const geo = new THREE.OctahedronGeometry(0.042, 0);

        // Bioluminescent warm lime-yellow glow material
        this.material = new THREE.MeshBasicMaterial({
            color: 0xd9f99d, // Lime-200 anime glow
            transparent: true,
            opacity: 0.0,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });

        this.instancedMesh = new THREE.InstancedMesh(geo, this.material, this.fireflyCount);
        this.instancedMesh.castShadow = false;
        this.instancedMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
        this.instancedMesh.frustumCulled = false;

        // Clusters definition
        const clusters = [
            // 1. Campfire Riverside Glade
            { count: 65, center: { x: 15.0, y: 1.1, z: 16.0 }, radius: 7.5, heightRange: 1.6 },
            // 2. Bamboo Onsen Stream
            { count: 45, center: { x: -42.0, y: 2.2, z: -18.0 }, radius: 8.0, heightRange: 1.8 },
            // 3. Central Village Waterway
            { count: 30, center: { x: 2.0, y: 0.8, z: 24.0 }, radius: 6.5, heightRange: 1.4 }
        ];

        let index = 0;
        clusters.forEach(cl => {
            for (let i = 0; i < cl.count && index < this.fireflyCount; i++) {
                const angle = Math.random() * Math.PI * 2;
                const r = Math.sqrt(Math.random()) * cl.radius;

                const basePos = new THREE.Vector3(
                    cl.center.x + Math.cos(angle) * r,
                    cl.center.y + Math.random() * cl.heightRange,
                    cl.center.z + Math.sin(angle) * r
                );

                this.fireflies.push({
                    basePos,
                    currentPos: basePos.clone(),
                    speedX: 0.4 + Math.random() * 0.6,
                    speedY: 0.5 + Math.random() * 0.7,
                    speedZ: 0.3 + Math.random() * 0.5,
                    pulseSpeed: 1.8 + Math.random() * 2.2,
                    phase: Math.random() * Math.PI * 2,
                    scaleBase: 0.7 + Math.random() * 0.6
                });

                index++;
            }
        });

        if (this.scene) {
            this.scene.add(this.instancedMesh);
        }
    }

    /**
     * Item 54: Initialize pooled instanced meshes for Tōrō Nagashi floating river lanterns
     * (cedar float base + glowing washi paper cube + warm soft water halo reflection = 3 draw calls total).
     */
    initRiverLanterns() {
        const baseGeo = new THREE.BoxGeometry(0.36, 0.055, 0.36);
        const baseMat = new THREE.MeshStandardMaterial({
            color: 0x7c4a26,
            roughness: 0.78,
            metalness: 0.04
        });
        this.lanternBaseMesh = new THREE.InstancedMesh(baseGeo, baseMat, this.maxLanterns);
        this.lanternBaseMesh.name = 'ToroNagashiBases';
        this.lanternBaseMesh.castShadow = false;
        this.lanternBaseMesh.receiveShadow = false;
        this.lanternBaseMesh.frustumCulled = false;
        this.lanternBaseMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

        const paperGeo = new THREE.BoxGeometry(0.24, 0.31, 0.24);
        const paperMat = new THREE.MeshBasicMaterial({
            color: 0xffffff,
            transparent: true,
            opacity: 0.94
        });
        this.lanternPaperMesh = new THREE.InstancedMesh(paperGeo, paperMat, this.maxLanterns);
        this.lanternPaperMesh.name = 'ToroNagashiLanterns';
        this.lanternPaperMesh.castShadow = false;
        this.lanternPaperMesh.receiveShadow = false;
        this.lanternPaperMesh.frustumCulled = false;
        this.lanternPaperMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

        const haloGeo = new THREE.PlaneGeometry(1.15, 1.15);
        haloGeo.rotateX(-Math.PI / 2);
        this.lanternHaloUniforms = {
            uTime: { value: 0 },
            uGlowScale: { value: 1.0 }
        };
        const haloMat = new THREE.ShaderMaterial({
            uniforms: this.lanternHaloUniforms,
            vertexShader: `
                varying vec2 vUv;
                varying vec3 vColor;
                void main() {
                    vUv = uv;
                    #ifdef USE_INSTANCING_COLOR
                        vColor = instanceColor;
                    #else
                        vColor = vec3(1.0, 0.82, 0.45);
                    #endif
                    gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(position, 1.0);
                }
            `,
            fragmentShader: `
                uniform float uTime;
                uniform float uGlowScale;
                varying vec2 vUv;
                varying vec3 vColor;
                void main() {
                    float d = length(vUv - vec2(0.5)) * 2.0;
                    if (d > 1.0) discard;
                    float radial = pow(1.0 - d, 2.2);
                    float shimmer = 0.88 + 0.12 * sin(uTime * 3.1 + d * 6.0);
                    float alpha = radial * 0.56 * shimmer * uGlowScale;
                    gl_FragColor = vec4(vColor * 1.18, alpha);
                }
            `,
            transparent: true,
            blending: THREE.AdditiveBlending,
            depthWrite: false
        });
        this.lanternHaloMesh = new THREE.InstancedMesh(haloGeo, haloMat, this.maxLanterns);
        this.lanternHaloMesh.name = 'ToroNagashiHalos';
        this.lanternHaloMesh.castShadow = false;
        this.lanternHaloMesh.receiveShadow = false;
        this.lanternHaloMesh.frustumCulled = false;
        this.lanternHaloMesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);

        this.lanterns = [];
        for (let i = 0; i < this.maxLanterns; i++) {
            this.lanterns.push({
                id: 0,
                active: false,
                colorKey: 'gold',
                x: 0,
                z: 0,
                lateralOffset: 0,
                speed: 0.78,
                age: 0,
                maxAge: 72.0,
                phase: Math.random() * Math.PI * 2,
                yaw: Math.random() * Math.PI * 2,
                isAmbient: false
            });
            this._hideLanternSlot(i);
            this._scratchColor.setHex(RIVER_LANTERN_COLORS.gold.hex);
            this.lanternPaperMesh.setColorAt(i, this._scratchColor);
            this._scratchColor.setHex(RIVER_LANTERN_COLORS.gold.halo);
            this.lanternHaloMesh.setColorAt(i, this._scratchColor);
        }
        this._commitLanternBuffers(true);

        if (this.scene) {
            this.scene.add(this.lanternBaseMesh);
            this.scene.add(this.lanternPaperMesh);
            this.scene.add(this.lanternHaloMesh);
        }
    }

    _hideLanternSlot(index) {
        this.dummy.position.set(0, -100, 0);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.setScalar(0.0001);
        this.dummy.updateMatrix();
        this.lanternBaseMesh?.setMatrixAt(index, this.dummy.matrix);
        this.lanternPaperMesh?.setMatrixAt(index, this.dummy.matrix);
        this.lanternHaloMesh?.setMatrixAt(index, this.dummy.matrix);
    }

    _commitLanternBuffers(includeColors = false) {
        if (this.lanternBaseMesh) this.lanternBaseMesh.instanceMatrix.needsUpdate = true;
        if (this.lanternPaperMesh) {
            this.lanternPaperMesh.instanceMatrix.needsUpdate = true;
            if (includeColors && this.lanternPaperMesh.instanceColor) this.lanternPaperMesh.instanceColor.needsUpdate = true;
        }
        if (this.lanternHaloMesh) {
            this.lanternHaloMesh.instanceMatrix.needsUpdate = true;
            if (includeColors && this.lanternHaloMesh.instanceColor) this.lanternHaloMesh.instanceColor.needsUpdate = true;
        }
    }

    /**
     * Release a Tōrō Nagashi floating river lantern downstream along the valley river.
     * Supports 'vermilion' | 'gold' | 'white' | 'indigo' (max 16 active; recycles oldest when full).
     */
    releaseRiverLantern(color = 'gold', originPos = null, options = {}) {
        let colorKey = String(color || 'gold').toLowerCase();
        if (colorKey === 'random') {
            colorKey = LANTERN_COLOR_KEYS[Math.floor(Math.random() * LANTERN_COLOR_KEYS.length)];
        }
        if (!Object.hasOwn(RIVER_LANTERN_COLORS, colorKey)) {
            colorKey = 'gold';
        }
        const palette = RIVER_LANTERN_COLORS[colorKey];

        // Pick first inactive slot, or recycle the oldest active lantern
        let slotIdx = this.lanterns.findIndex(l => !l.active);
        if (slotIdx === -1) {
            slotIdx = 0;
            let oldestAge = -1;
            for (let i = 0; i < this.lanterns.length; i++) {
                if (this.lanterns[i].age > oldestAge) {
                    oldestAge = this.lanterns[i].age;
                    slotIdx = i;
                }
            }
        }

        const startX = Number.isFinite(originPos?.x)
            ? THREE.MathUtils.clamp(originPos.x, LANTERN_SPAWN_MIN_X, LANTERN_MOUTH_X - 8.0)
            : (options.isAmbient ? LANTERN_SPAWN_MIN_X + Math.random() * 14.0 : 12.0 + (Math.random() - 0.5) * 3.0);
        const lateral = Number.isFinite(originPos?.z)
            ? THREE.MathUtils.clamp((originPos.z - riverCenterZ(startX)) * 0.45, -2.4, 2.4)
            : (Math.random() - 0.5) * 3.4;

        const lantern = this.lanterns[slotIdx];
        lantern.id = ++this._lanternIdSeq;
        lantern.active = true;
        lantern.colorKey = colorKey;
        lantern.x = startX;
        lantern.lateralOffset = lateral;
        lantern.z = riverCenterZ(startX) + lateral;
        lantern.speed = 0.68 + Math.random() * 0.34;
        lantern.age = 0;
        lantern.maxAge = 72.0;
        lantern.phase = Math.random() * Math.PI * 2;
        lantern.yaw = Math.random() * Math.PI * 2;
        lantern.isAmbient = Boolean(options.isAmbient);

        this._scratchColor.setHex(palette.hex);
        this.lanternPaperMesh?.setColorAt(slotIdx, this._scratchColor);
        this._scratchColor.setHex(palette.halo);
        this.lanternHaloMesh?.setColorAt(slotIdx, this._scratchColor);

        this._updateLanternSlotTransform(slotIdx, nowSec(), 0.25);
        this._commitLanternBuffers(true);

        return {
            id: lantern.id,
            color: colorKey,
            x: lantern.x,
            z: lantern.z,
            activeCount: this.getActiveLanternCount()
        };
    }

    getActiveLanternCount() {
        let count = 0;
        for (let i = 0; i < this.lanterns.length; i++) {
            if (this.lanterns[i].active) count++;
        }
        return count;
    }

    /**
     * Proximity prompt near the valley river bank for releasing a Tōrō Nagashi river lantern.
     */
    getLanternReleasePrompt(playerPos) {
        if (!playerPos || !Number.isFinite(playerPos.x) || !Number.isFinite(playerPos.z)) return null;
        if (playerPos.x < -25.0 || playerPos.x > 36.0) return null;

        const centerZ = riverCenterZ(playerPos.x);
        const bankDist = Math.abs(playerPos.z - centerZ);
        if (bankDist < RIVER_HALF_WIDTH - 0.8 || bankDist > RIVER_HALF_WIDTH + 3.8) return null;

        const vi = isViLang();
        const label = vi ? 'Thả đèn hoa đăng Tōrō Nagashi' : 'Release Floating River Lantern (Tōrō Nagashi)';
        const targetZ = centerZ + Math.sign(playerPos.z - centerZ || 1) * (RIVER_HALF_WIDTH - 1.2);
        return {
            id: 'release_river_lantern',
            actionId: 'river_lantern',
            type: 'river_lantern',
            key: 'E',
            label,
            text: `[E] ${label}`,
            pos: { x: playerPos.x, y: RIVER_WATER_Y + 0.9, z: targetZ },
            trigger: (game, color = 'random') => {
                const chosen = color === 'random'
                    ? LANTERN_COLOR_KEYS[this._lanternIdSeq % LANTERN_COLOR_KEYS.length]
                    : color;
                const result = this.releaseRiverLantern(chosen, { x: playerPos.x, z: targetZ });
                const ret = game?.retargeter || game?.playerRetargeter;
                ret?.setAnimation?.('ReleaseLantern');
                if (typeof window !== 'undefined') {
                    window.goshuinchoModal?.recordActivity?.('river_lantern', { color: chosen });
                }
                if (game?.onToast) {
                    const cMeta = RIVER_LANTERN_COLORS[result.color];
                    game.onToast(
                        vi
                            ? `Đã thả đèn hoa đăng ${cMeta.labelVi} trôi theo dòng sông.`
                            : `Released a ${cMeta.label} Tōrō Nagashi lantern onto the river.`,
                        'success'
                    );
                }
                return result;
            }
        };
    }

    _updateLanternSlotTransform(index, time, fadeScale) {
        const l = this.lanterns[index];
        const bob = Math.sin(time * 2.1 + l.phase) * 0.022;
        const roll = Math.sin(time * 1.45 + l.phase) * 0.055;
        const pitch = Math.cos(time * 1.3 + l.phase) * 0.045;
        const y = RIVER_WATER_Y + 0.03 + bob;
        const s = Math.max(0.001, fadeScale);

        // Cedar base
        this.dummy.position.set(l.x, y, l.z);
        this.dummy.rotation.set(pitch, l.yaw + Math.sin(time * 0.5 + l.phase) * 0.22, roll);
        this.dummy.scale.set(s, s, s);
        this.dummy.updateMatrix();
        this.lanternBaseMesh?.setMatrixAt(index, this.dummy.matrix);

        // Glowing washi lantern body
        this.dummy.position.set(l.x, y + 0.175 * s, l.z);
        this.dummy.scale.set(s, s, s);
        this.dummy.updateMatrix();
        this.lanternPaperMesh?.setMatrixAt(index, this.dummy.matrix);

        // Warm soft halo reflection on water surface
        const haloPulse = (0.92 + 0.12 * Math.sin(time * 3.4 + l.phase)) * s;
        this.dummy.position.set(l.x, RIVER_WATER_Y + 0.024, l.z);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.set(haloPulse, 1, haloPulse);
        this.dummy.updateMatrix();
        this.lanternHaloMesh?.setMatrixAt(index, this.dummy.matrix);
    }

    updateRiverLanterns(delta, timeOfDay = 12.0, time = nowSec()) {
        if (!this.lanternPaperMesh) return;

        const isNight = timeOfDay >= 18.5 || timeOfDay <= 5.5;
        if (this.lanternHaloUniforms) {
            this.lanternHaloUniforms.uTime.value = time;
            this.lanternHaloUniforms.uGlowScale.value = isNight ? 1.0 : 0.45;
        }

        // Gently populate a few ambient lanterns at night so the river glows organically
        if (isNight) {
            this._ambientLanternTimer -= delta;
            if (this._ambientLanternTimer <= 0) {
                this._ambientLanternTimer = 11.0 + Math.random() * 8.0;
                const ambientCount = this.lanterns.filter(l => l.active && l.isAmbient).length;
                if (ambientCount < 4 && this.getActiveLanternCount() < this.maxLanterns - 4) {
                    this.releaseRiverLantern('random', null, { isAmbient: true });
                }
            }
        }

        let anyActive = false;
        let dirty = false;
        for (let i = 0; i < this.lanterns.length; i++) {
            const l = this.lanterns[i];
            if (!l.active) continue;
            dirty = true;
            l.age += delta;
            l.x += l.speed * delta;
            const meander = Math.sin(time * 0.65 + l.phase) * 0.35;
            l.z = riverCenterZ(l.x) + l.lateralOffset + meander;

            // Fade in gently on release, fade out smoothly near river mouth or max age
            const fadeIn = Math.min(1.0, l.age / 0.85);
            const mouthDist = LANTERN_MOUTH_X - l.x;
            const fadeOutMouth = THREE.MathUtils.clamp(mouthDist / 5.5, 0, 1);
            const fadeOutAge = THREE.MathUtils.clamp((l.maxAge - l.age) / 4.0, 0, 1);
            const fade = fadeIn * Math.min(fadeOutMouth, fadeOutAge);

            if (l.x >= LANTERN_MOUTH_X || l.age >= l.maxAge || fade <= 0.005) {
                l.active = false;
                this._hideLanternSlot(i);
                continue;
            }

            anyActive = true;
            this._updateLanternSlotTransform(i, time, fade);
        }

        if (this.lanternBaseMesh) this.lanternBaseMesh.visible = anyActive;
        if (this.lanternPaperMesh) this.lanternPaperMesh.visible = anyActive;
        if (this.lanternHaloMesh) this.lanternHaloMesh.visible = anyActive;
        if (dirty) {
            this._commitLanternBuffers(false);
        }
    }

    /**
     * Updates firefly positions and Tōrō Nagashi river lanterns according to celestial time-of-day.
     */
    update(delta, timeOfDay = 12.0) {
        const time = nowSec();

        // Always update river lanterns regardless of daylight firefly culling
        this.updateRiverLanterns(delta, timeOfDay, time);

        if (!this.instancedMesh) return;

        // 1. Calculate Twilight Activation Factor
        // Active between 18:30 and 05:30
        let targetOpacity = 0.0;
        if (timeOfDay >= 19.5 || timeOfDay <= 4.5) {
            targetOpacity = 0.68;
        } else if (timeOfDay >= 18.0 && timeOfDay < 19.5) {
            // Dusk transition
            targetOpacity = ((timeOfDay - 18.0) / 1.5) * 0.68;
        } else if (timeOfDay > 4.5 && timeOfDay <= 6.0) {
            // Dawn transition
            targetOpacity = (1.0 - ((timeOfDay - 4.5) / 1.5)) * 0.68;
        }

        this.material.opacity = THREE.MathUtils.lerp(this.material.opacity, targetOpacity, Math.min(1.0, delta * 3.0));

        // Skip expensive firefly matrix calculations if completely invisible in full daylight
        if (this.material.opacity < 0.01) {
            this.instancedMesh.visible = false;
            return;
        }
        this.instancedMesh.visible = true;

        // 2. Harmonic organic floating drift
        for (let i = 0; i < this.fireflies.length; i++) {
            const f = this.fireflies[i];

            const dx = Math.sin(time * f.speedX + f.phase) * 0.55;
            const dy = Math.sin(time * f.speedY + f.phase * 1.5) * 0.35;
            const dz = Math.cos(time * f.speedZ + f.phase) * 0.55;

            this.dummy.position.set(
                f.basePos.x + dx,
                f.basePos.y + dy,
                f.basePos.z + dz
            );

            // Subtle breathing pulse scale
            const pulse = 0.65 + 0.35 * Math.sin(time * f.pulseSpeed + f.phase);
            const scale = f.scaleBase * pulse;
            this.dummy.scale.set(scale, scale, scale);

            this.dummy.updateMatrix();
            this.instancedMesh.setMatrixAt(i, this.dummy.matrix);
        }

        this.instancedMesh.instanceMatrix.needsUpdate = true;
    }
}
