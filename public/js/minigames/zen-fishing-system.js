import * as THREE from 'three';
import { oceanDisplacement } from '../world/ocean-shader.js?v=40';

const CAST_SECONDS = 0.55;
const AUTO_REEL_MS = 2400;

/**
 * ZEN FISHING SYSTEM (MINIGAME CÂU CÁ THƯ GIÃN)
 * TeleTerm 3D — Social Break-time & Cozy Vibes (Sprint 2.2)
 * 
 * Features:
 * - Fishing across all 4 water biomes: Onsen Retreat, Zen Koi Pond, River Valley, and South Ocean Pier
 * - Zero-GC Catenary Fishing Line rendering using THREE.Line with dynamic Float32Array buffer
 * - Dual Mode: Active Mode (Click during 1.8s bite window for +30% high rarity) vs AFK Mode (Auto-reels for coders gõ lệnh / nghe lofi)
 * - 12 Dev-themed fish species across Common, Rare, Epic, Legendary, and Mythical tiers
 * - Water ripples & splash particles on bite and reel
 * - Fish Dex integration with catch log, record weight, and Dev Coin payouts
 */

import { detectWaterTarget, FISH_SPECIES, rollFishCatch } from './fishing-rules.mjs?v=release-integrity-1';
export { FISH_SPECIES };

export class ZenFishingSystem {
    constructor(scene, terrainSystem, options = {}) {
        this.scene = scene;
        this.terrain = terrainSystem;
        this.onToast = options.onToast || console.log;
        this.onCatch = options.onCatch || null;
        this.oceanTime = options.oceanTime;

        // FSM State: 'IDLE' | 'CASTING' | 'FLOATING' | 'NIBBLE' | 'BITE' | 'REELING'
        this.state = 'IDLE';
        this.stateTimer = 0;
        this.biteWindowTimer = 0;
        this.isAfkMode = false;

        // Spatial positions
        this.rodTipWorldPos = new THREE.Vector3();
        this.castOrigin = new THREE.Vector3();
        this.bobberPos = new THREE.Vector3();
        this.targetWaterY = 0;
        this.currentWaterBiome = 'river';

        // 3D Visual Objects
        this.group = new THREE.Group();
        this.group.name = 'ZenFishingMinigameGroup';
        this.group.renderOrder = 11;

        // Zero-GC Line Rendering (10 points fixed Float32Array)
        this.linePointsCount = 10;
        this.linePositions = new Float32Array(this.linePointsCount * 3);
        this.lineGeometry = new THREE.BufferGeometry();
        this.lineGeometry.setAttribute('position', new THREE.BufferAttribute(this.linePositions, 3));
        this.lineGeometry.attributes.position.setUsage(THREE.DynamicDrawUsage);

        this.lineMesh = new THREE.Line(
            this.lineGeometry,
            new THREE.LineBasicMaterial({
                color: 0xe2e8f0,
                transparent: true,
                opacity: 0.65,
                linewidth: 1
            })
        );
        this.lineMesh.frustumCulled = false;
        this.lineMesh.visible = false;
        this.group.add(this.lineMesh);

        // Bobber Mesh (Red and white lacquered float)
        this.bobberMesh = this.buildBobberMesh();
        this.bobberMesh.visible = false;
        this.group.add(this.bobberMesh);

        // Ripple Mesh (concentric rings on water surface)
        this.rippleMesh = this.buildRippleMesh();
        this.rippleMesh.visible = false;
        this.group.add(this.rippleMesh);

        // Splash Particles (Zero-GC Pre-allocated pool)
        this.splashParticles = this.buildSplashParticles();
        this.group.add(this.splashParticles);

        this.scene.add(this.group);

        // Catch Log & Storage
        this.catchLog = this.loadCatchLog();

        // Audio synthesizer
        this.audioCtx = null;
    }

    buildBobberMesh() {
        const bGroup = new THREE.Group();
        bGroup.name = 'FishingBobber';

        const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 });
        const redMat = new THREE.MeshStandardMaterial({ color: 0xf73823, emissive: 0x8b2211, roughness: 0.3 });

        // Bottom white half-sphere
        const bottom = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), whiteMat);
        bGroup.add(bottom);

        // Top red half-sphere
        const top = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), redMat);
        bGroup.add(top);

        // Antenna stem
        const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.14, 8), redMat);
        antenna.position.y = 0.07;
        bGroup.add(antenna);
        bGroup.scale.setScalar(1.45);

        return bGroup;
    }

    buildRippleMesh() {
        const geo = new THREE.RingGeometry(0.25, 0.31, 32);
        geo.rotateX(-Math.PI / 2);
        const mat = new THREE.MeshBasicMaterial({
            color: 0xbae6fd,
            transparent: true,
            opacity: 0.65,
            side: THREE.DoubleSide,
            depthWrite: false
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.name = 'BobberRipples';
        return mesh;
    }

    buildSplashParticles() {
        const pCount = 18;
        const positions = new Float32Array(pCount * 3);
        const velocities = [];

        for (let i = 0; i < pCount; i++) {
            velocities.push({ x: 0, y: 0, z: 0, life: 0 });
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geo.attributes.position.setUsage(THREE.DynamicDrawUsage);

        const mat = new THREE.PointsMaterial({
            color: 0xe0f2fe,
            size: 0.16,
            transparent: true,
            opacity: 0.85,
            depthWrite: false
        });

        const p = new THREE.Points(geo, mat);
        p.userData = { velocities, pCount };
        p.visible = false;
        return p;
    }

    triggerSplash(x, y, z) {
        if (!this.splashParticles) return;
        const p = this.splashParticles;
        p.visible = true;
        const pos = p.geometry.attributes.position;
        const vel = p.userData.velocities;

        for (let i = 0; i < p.userData.pCount; i++) {
            pos.setXYZ(i, x, y, z);
            const angle = Math.random() * Math.PI * 2;
            const speed = 0.8 + Math.random() * 1.6;
            vel[i].x = Math.cos(angle) * speed * 0.5;
            vel[i].y = 1.2 + Math.random() * 1.5;
            vel[i].z = Math.sin(angle) * speed * 0.5;
            vel[i].life = 0.65;
        }
        pos.needsUpdate = true;
    }

    /**
     * Detects water surface elevation and biome type at coordinates
     */
    /**
     * Start Cast Action (Initiated by Left Click or Spacebar while holding bamboo_rod)
     */
    castLine(playerPos, playerHeading) {
        if (!playerPos || ![playerPos.x, playerPos.y, playerPos.z, playerHeading].every(Number.isFinite)) return;
        if (this.state !== 'IDLE') {
            // If already in BITE window, click = ACTIVE REEL!
            if (this.state === 'BITE') {
                this.reelFish(true); // Active mode catch!
                return;
            }
            // If in waiting or nibble state, reel in without catch
            this.cancelFishing();
            return;
        }

        const i18n = window.TeleTermI18n;
        const isVi = i18n?.getLanguage() === 'vi';
        const directionX = Math.sin(playerHeading);
        const directionZ = Math.cos(playerHeading);
        let targetX, targetZ, waterInfo;
        for (const distance of [5.2, 4, 6.4, 3]) {
            targetX = playerPos.x + directionX * distance;
            targetZ = playerPos.z + directionZ * distance;
            waterInfo = detectWaterTarget(targetX, targetZ, window.multiplayerClient?.worldId);
            if (waterInfo) break;
        }
        if (!waterInfo) {
            this.onToast?.(isVi ? 'Hãy quay mặt về phía mặt nước để câu cá.' : 'Face the water to cast your line.', 'info');
            return;
        }

        const composition = window.openWorld3D?.worldComposition;
        this.targetWaterY = waterInfo.biome === 'onsen' ? composition?.bambooOnsen?.waterY ?? waterInfo.waterY
            : waterInfo.biome === 'zen_pond' ? composition?.zenPond?.waterElevation ?? waterInfo.waterY
                : waterInfo.waterY;
        this.currentWaterBiome = waterInfo.biome;

        this.bobberPos.set(targetX, this.targetWaterY, targetZ);
        const client = window.multiplayerClient;
        const bag = window.playerInventory;
        const rodId = bag?.slots?.[bag.equippedSlot]?.id;
        if (bag && !['item_bamboo_rod', 'item_golden_rod'].includes(rodId)) return;
        if (Number.isInteger(bag?.inventoryRevision)) {
            const operationId = client?.createInventoryOperationId();
            if (!client?.isConnected || !client.sendFishCast(this.bobberPos, operationId, rodId)) {
                this.onToast?.(isVi ? 'Đang kết nối lại. Hãy quăng cần sau.' : 'Reconnecting. Try casting again when connected.', 'info');
                return;
            }
            this.serverCast = { operationId, sentAt: Date.now(), biteAt: null };
        }

        this.bobberMesh.position.copy(this.bobberPos);
        this.bobberMesh.visible = true;

        this.rippleMesh.position.set(targetX, this.targetWaterY + 0.01, targetZ);
        this.rippleMesh.visible = false;
        this.lineMesh.visible = true;

        this.state = 'CASTING';
        this.stateTimer = CAST_SECONDS;

        this.playWhooshSound();

        if (this.onToast) {
            this.onToast(isVi ? 'Đang quăng cần câu... 🎣' : 'Casting fishing line... 🎣', 'info');
        }
    }

    cancelFishing() {
        if (this.serverCast) window.multiplayerClient?.sendFishCancel(this.serverCast.operationId);
        this.serverCast = null;
        this.state = 'IDLE';
        this.lineMesh.visible = false;
        this.bobberMesh.visible = false;
        this.rippleMesh.visible = false;
    }

    handleDisconnect() {
        // The server drops an unclaimed cast on disconnect. Already sent inventory
        // operations instead replay with their original ID after reconnecting.
        if (!this.serverCast || this.state === 'REELING') return;
        this.serverCast = null;
        this.cancelFishing();
        this.onToast?.(window.TeleTermI18n?.currentLang === 'vi'
            ? 'Mất kết nối. Hãy thả câu lại khi kết nối được khôi phục.'
            : 'Connection lost. Cast again after reconnecting.', 'error');
    }

    expireCast() {
        this.cancelFishing();
        this.onToast?.(window.TeleTermI18n?.currentLang === 'vi'
            ? 'Cá đã tuột câu. Hãy thả câu lại.' : 'The fish got away. Cast again.', 'error');
    }

    /**
     * Active or AFK Reel In
     */
    reelFish(isActiveClick = false) {
        if (this.state !== 'BITE') return;
        if (this.serverCast) {
            const now = Date.now();
            if (now >= this.serverCast.expiresAt) return this.expireCast();
            if (now >= this.serverCast.biteAt + AUTO_REEL_MS) isActiveClick = false;
        }

        this.state = 'REELING';
        this.stateTimer = 0.8;

        this.triggerSplash(this.bobberPos.x, this.bobberPos.y, this.bobberPos.z);
        this.playSplashSound();

        if (this.serverCast) {
            if (!window.multiplayerClient?.sendFishCatch(this.serverCast.operationId, isActiveClick)) {
                this.onToast?.('Connection lost. Cast again after reconnecting.', 'warning');
                this.cancelFishing();
            }
            return;
        }

        // Calculate Loot Table
        const caughtFish = rollFishCatch(this.currentWaterBiome, isActiveClick);
        const weight = (caughtFish.minWeight + Math.random() * (caughtFish.maxWeight - caughtFish.minWeight)).toFixed(1);

        this.recordCatch(caughtFish, parseFloat(weight));

        setTimeout(() => {
            if (this.state !== 'REELING') return;
            this.celebrateCatch(caughtFish, weight, isActiveClick);
            this.cancelFishing();
        }, 600);
    }

    handleServerCast(packet) {
        if (this.serverCast?.operationId !== packet.operationId) return;
        if (!packet.success) {
            this.onToast?.(packet.error === 'fishing_rod_required'
                ? 'Equip a fishing rod before casting.' : 'Move closer to the water before casting.', 'warning');
            this.cancelFishing();
            return;
        }
        const client = window.multiplayerClient;
        const offset = client?.rttMs != null ? client.serverTimeOffset : packet.serverTime - Date.now();
        this.serverCast.biteAt = packet.biteAt - offset;
        this.serverCast.expiresAt = (packet.expiresAt ?? packet.biteAt + 7000) - offset;
    }

    handleServerCatch(packet) {
        if (this.serverCast?.operationId !== packet.operationId) return;
        if (!packet.success && packet.error === 'fishing_window_closed') return this.expireCast();
        this.cancelFishing();
        if (!packet.success) {
            this.onToast?.(packet.error === 'inventory_full'
                ? 'Inventory is full. Free a slot before fishing.' : 'The catch could not be saved. Try another cast.', 'warning');
            return;
        }
        const fish = FISH_SPECIES.find(species => species.id === packet.fishId);
        if (!fish) return;
        this.recordCatch(fish, packet.weight, true);
        this.celebrateCatch(fish, Number(packet.weight).toFixed(1), packet.activeReel);
    }

    /**
     * Sync an authoritative server catch into the local Fish Dex catchLog
     * without duplicating coins, XP, or inventory items.
     */
    recordServerCatch(result) {
        if (!result || result.success === false) return false;
        const opId = result.operationId;
        if (!this._recordedServerCatchOps) this._recordedServerCatchOps = new Set();
        if (opId && this._recordedServerCatchOps.has(opId)) return false;
        const fishId = result.fishId || result.fish?.id;
        const fish = FISH_SPECIES.find(species => species.id === fishId) || result.fish;
        if (!fish || !fish.id) return false;
        const weight = Number(result.weight);
        if (opId) {
            this._recordedServerCatchOps.add(opId);
            if (this._recordedServerCatchOps.size > 128) {
                const oldest = this._recordedServerCatchOps.values().next().value;
                this._recordedServerCatchOps.delete(oldest);
            }
        }
        this.recordCatch(fish, Number.isFinite(weight) ? weight : (fish.minWeight || 1), true);
        return true;
    }

    recordCatch(fish, weight, authoritative = false) {
        const w = Number(weight) || 0;
        if (!this.catchLog[fish.id]) {
            this.catchLog[fish.id] = { count: 0, maxWeight: 0 };
        }
        this.catchLog[fish.id].count += 1;
        if (w > Number(this.catchLog[fish.id].maxWeight || 0)) {
            this.catchLog[fish.id].maxWeight = w;
        }
        this.saveCatchLog();

        // Award Dev Coins & XP
        if (!authoritative && window.openWorld3D?.addXp) {
            window.openWorld3D.addXp(Math.round(fish.value * 0.8), `Caught ${fish.name}`);
        }

        // Add caught fish to player's bag
        if (!authoritative && window.playerInventory?.addItem) {
            window.playerInventory.addItem({
                id: fish.id,
                name: fish.name,
                vi: fish.vi,
                icon: 'fish',
                type: 'raw_fish',
                holdable: true,
                handPose: 'small_can',
                gripProfile: 'small_can',
                value: fish.value || 30,
                weight: parseFloat(weight)
            });
        }

        if (this.onCatch) {
            this.onCatch(fish, weight);
        }
    }

    celebrateCatch(fish, weight, isActive) {
        const i18n = window.TeleTermI18n;
        const isVi = i18n && i18n.getLanguage() === 'vi';

        const name = isVi ? fish.vi : fish.name;
        const tier = isVi ? fish.tierVi : fish.tier.toUpperCase();
        const modeText = isActive ? (isVi ? '⚡ Giật cần chủ động (+30% Thưởng)' : '⚡ Active Strike (+30% Bonus)') : '💤 AFK Catch';

        const bannerHtml = `
            <div style="font-weight: 700; font-size: 15px; color: ${fish.color}; margin-bottom: 2px;">
                🎉 ${isVi ? 'ĐÃ CÂU ĐƯỢC' : 'CAUGHT'}: ${name}!
            </div>
            <div style="font-size: 12px; color: #cbd5e1;">
                [${tier}] • ${weight} kg
            </div>
            <div style="font-size: 11px; color: #94a3b8; font-style: italic; margin-top: 4px;">
                "${isVi ? fish.descVi : fish.desc}"
            </div>
        `;

        if (this.onToast) {
            this.onToast(bannerHtml, 'success');
        }
    }

    loadCatchLog() {
        try {
            const data = localStorage.getItem('teleterm_fish_dex_log');
            return data ? JSON.parse(data) : {};
        } catch (e) {
            return {};
        }
    }

    saveCatchLog() {
        try {
            localStorage.setItem('teleterm_fish_dex_log', JSON.stringify(this.catchLog));
        } catch (e) {}
    }

    /**
     * Web Audio SFX synthesis
     */
    playWhooshSound() {
        try {
            const ctx = this.getAudioContext();
            if (!ctx) return;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.frequency.setValueAtTime(320, ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(120, ctx.currentTime + 0.25);
            gain.gain.setValueAtTime(0.15, ctx.currentTime);
            gain.gain.linearRampToValueAtTime(0.0, ctx.currentTime + 0.25);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start();
            osc.stop(ctx.currentTime + 0.25);
        } catch (e) {}
    }

    playSplashSound() {
        try {
            const ctx = this.getAudioContext();
            if (!ctx) return;
            const osc = ctx.createOscillator();
            const gain = ctx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(540, ctx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(180, ctx.currentTime + 0.35);
            gain.gain.setValueAtTime(0.25, ctx.currentTime);
            gain.gain.linearRampToValueAtTime(0.0, ctx.currentTime + 0.35);
            osc.connect(gain);
            gain.connect(ctx.destination);
            osc.start();
            osc.stop(ctx.currentTime + 0.35);
        } catch (e) {}
    }

    getAudioContext() {
        if (!this.audioCtx && typeof window !== 'undefined') {
            this.audioCtx = window.getSharedAudioContext ? window.getSharedAudioContext() : (window.audioContextManager?.getContext() || (window.AudioContext ? new window.AudioContext() : null));
        }
        if (this.audioCtx && this.audioCtx.state === 'suspended') {
            this.audioCtx.resume().catch(() => {});
        }
        return this.audioCtx;
    }

    /**
     * Zero-GC Tick Loop Update
     */
    update(delta, playerPos = null, rodTipObject = null) {
        if (this.state !== 'IDLE') {
            if (!rodTipObject?.parent?.visible) {
                this.cancelFishing();
                return;
            }
            rodTipObject.getWorldPosition(this.rodTipWorldPos);
            if (this.currentWaterBiome === 'south_pier' && this.oceanTime) {
                const { x, y, z } = this.bobberPos;
                this.targetWaterY = y + oceanDisplacement(x, z, this.oceanTime());
                this.rippleMesh.position.y = this.targetWaterY + 0.045;
            }
        }

        // A suspended tab can miss the entire bite. Reconcile before any cue
        // or input is exposed, without replaying intermediate fishing states.
        if (this.serverCast?.biteAt && this.state !== 'REELING') {
            const now = Date.now();
            if (now >= this.serverCast.expiresAt) return this.expireCast();
            if (now >= this.serverCast.biteAt + AUTO_REEL_MS) {
                this.state = 'BITE';
                return this.reelFish(false);
            }
        }
        // FSM Updates
        if (this.state === 'CASTING') {
            if (this.stateTimer === CAST_SECONDS) this.castOrigin.copy(this.rodTipWorldPos);
            this.stateTimer -= delta;
            const t = 1 - Math.max(0, this.stateTimer) / CAST_SECONDS;
            this.bobberMesh.position.lerpVectors(this.castOrigin, this.bobberPos, t);
            this.bobberMesh.position.y += 4 * 1.05 * t * (1 - t) + t * (this.targetWaterY - this.bobberPos.y);
            if (this.stateTimer <= 0) {
                this.rippleMesh.visible = true;
                this.state = 'FLOATING';
                this.stateTimer = 4.0 + Math.random() * 4.0; // 4s - 8s wait
                this.triggerSplash(this.bobberPos.x, this.targetWaterY, this.bobberPos.z);
                this.playSplashSound();
            }
        } else if (this.state === 'FLOATING') {
            this.stateTimer -= delta;
            const now = Date.now();
            if (this.serverCast && !this.serverCast.biteAt && now - this.serverCast.sentAt > 4000) {
                this.onToast?.('The cast timed out. Try again.', 'warning');
                this.cancelFishing();
                return;
            }
            if (this.serverCast ? this.serverCast.biteAt && now + 1000 >= this.serverCast.biteAt : this.stateTimer <= 0) {
                this.state = 'NIBBLE';
                this.stateTimer = 1.0;
            }
        } else if (this.state === 'NIBBLE') {
            this.stateTimer -= delta;
            // Bobber twitches down
            this.bobberMesh.position.y = this.targetWaterY - 0.04;
            if (this.serverCast ? Date.now() >= this.serverCast.biteAt : this.stateTimer <= 0) {
                this.state = 'BITE';
                this.stateTimer = 2.4; // 2.4s bite window
                this.biteWindowTimer = 1.8;
                this.triggerSplash(this.bobberPos.x, this.targetWaterY, this.bobberPos.z);
                this.playSplashSound();

                if (window.multiplayerClient && typeof window.multiplayerClient.sendFishBite === 'function') {
                    window.multiplayerClient.sendFishBite(this.bobberPos);
                }

                const i18n = window.TeleTermI18n;
                const isVi = i18n && i18n.getLanguage() === 'vi';
                if (this.onToast) {
                    this.onToast(isVi ? 'Cá cắn câu! Kéo cá ngay!' : 'Bite! Reel now!', 'warning');
                }
            }
        } else if (this.state === 'BITE') {
            this.stateTimer -= delta;
            this.biteWindowTimer -= delta;

            // Plunge down and shake
            this.bobberMesh.position.y = this.targetWaterY - 0.08 + Math.sin(this.stateTimer * 20.0) * 0.03;

            // AFK auto-reel fallback if bite window expires
            if (!this.serverCast && this.stateTimer <= 0) {
                this.reelFish(false); // AFK catch!
            }
        } else if (this.state === 'REELING') {
            this.stateTimer -= delta;
            // Arc bobber back toward player
            if (playerPos) {
                this.bobberMesh.position.lerp(this.rodTipWorldPos, 1 - Math.exp(-8 * delta));
            }
        }

        // Bobber floating oscillation
        if (this.state === 'FLOATING') {
            const time = performance.now() / 1000;
            this.bobberMesh.position.y = this.targetWaterY + 0.025 + Math.sin(time * 3.0) * 0.02;
            if (this.rippleMesh) {
                const rScale = 1.0 + (time % 1.5) * 0.8;
                this.rippleMesh.scale.set(rScale, rScale, rScale);
                this.rippleMesh.material.opacity = Math.max(0.0, 0.65 - (time % 1.5) * 0.4);
            }
        }

        // Zero-GC Line Rendering Update (Scalar math catenary bezier from tip to bobber)
        if (this.lineMesh.visible) {
            const p = this.linePositions;
            const startX = this.rodTipWorldPos.x;
            const startY = this.rodTipWorldPos.y;
            const startZ = this.rodTipWorldPos.z;

            const endX = this.bobberMesh.position.x;
            const endY = this.bobberMesh.position.y + 0.08;
            const endZ = this.bobberMesh.position.z;

            const n = this.linePointsCount;
            for (let i = 0; i < n; i++) {
                const t = i / (n - 1);
                const x = startX + (endX - startX) * t;
                const z = startZ + (endZ - startZ) * t;

                // Natural catenary sagging curve
                const sag = Math.sin(t * Math.PI) * (this.state === 'FLOATING' ? 0.35 : 0.05);
                const y = startY + (endY - startY) * t - sag;

                const idx = i * 3;
                p[idx] = x;
                p[idx + 1] = y;
                p[idx + 2] = z;
            }
            this.lineGeometry.attributes.position.needsUpdate = true;
        }

        // Update Splash Particles
        if (this.splashParticles && this.splashParticles.visible) {
            const p = this.splashParticles;
            const pos = p.geometry.attributes.position;
            const vel = p.userData.velocities;
            let anyAlive = false;

            for (let i = 0; i < p.userData.pCount; i++) {
                if (vel[i].life > 0) {
                    anyAlive = true;
                    vel[i].life -= delta;
                    vel[i].y -= 9.8 * delta; // Gravity
                    pos.setXYZ(
                        i,
                        pos.getX(i) + vel[i].x * delta,
                        pos.getY(i) + vel[i].y * delta,
                        pos.getZ(i) + vel[i].z * delta
                    );
                }
            }
            pos.needsUpdate = true;
            if (!anyAlive) p.visible = false;
        }
    }
}
