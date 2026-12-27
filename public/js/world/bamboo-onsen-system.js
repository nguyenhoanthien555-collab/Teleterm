import { poolBank, poolMaterial, updatePool } from './shoreline.js';
import * as THREE from '/vendor/three/build/three.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ONSEN_BRIDGE, ONSEN_POOL, getOnsenBridgeFloor } from './landmark-layout.js';

function mergeNormalizedGeos(geos) {
    if (!geos.length) return null;
    if (geos.length === 1) return geos[0];
    const hasMixedIndex = geos.some(g => g.index) && geos.some(g => !g.index);
    const hasAllUv = geos.every(g => g.attributes.uv);
    const normalized = geos.map(g => {
        const src = hasMixedIndex && g.index ? g.toNonIndexed() : g.clone();
        if (!src.attributes.normal) src.computeVertexNormals();
        if (!hasAllUv && src.attributes.uv) src.deleteAttribute('uv');
        return src;
    });
    const merged = mergeGeometries(normalized);
    for (const g of normalized) g.dispose();
    return merged;
}

function paintVertexColor(geo, color) {
    const count = geo.attributes.position.count;
    const arr = new Float32Array(count * 3);
    const r = color.r, g = color.g, b = color.b;
    for (let i = 0; i < count; i++) {
        const o = i * 3;
        arr[o] = r;
        arr[o + 1] = g;
        arr[o + 2] = b;
    }
    geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
    return geo;
}

/**
 * ARASHIYAMA ONSEN RETREAT SYSTEM (SUỐI NƯỚC NÓNG RỪNG TRÚC)
 * TeleTerm 3D — Social Break-time & Cozy Vibes (Sprint 2.1)
 * 
 * Location: Northwest Bamboo Glade (Center x: -28.0, z: -30.0)
 * 
 * Features:
 * - Natural volcanic river stones embankment using InstancedMesh (Zero extra draw calls)
 * - Translucent warm azure mineral spring water with animated gentle ripples
 * - Zero-GC Steam Particles system (Pre-allocated Float32Array buffer pool)
 * - Traditional Japanese Taiko-bashi (Red Drum Bridge) over mineral stream
 * - Floating Hinoki Wooden Bath Tray with Matcha tea set and mini cyberpunk laptop
 * - Kasuga Toro carved stone lanterns with warm ambient amber glow
 * - Interactive Onsen Soaking spot with avatar relaxation state and Zen Focus Pomodoro rewards
 * - Strictly 0 additional cast shadow meshes to maintain global shadow budget <= 453
 */
export class BambooOnsenSystem {
    constructor(scene, terrainSystem, options = {}) {
        this.scene = scene;
        this.terrain = terrainSystem;
        this.onToast = options.onToast || null;
        this.onReward = options.onReward || null;

        // Spatial Center (Northwest serene bamboo clearing)
        this.center = new THREE.Vector3(ONSEN_POOL.x, 0, ONSEN_POOL.z);
        this.radiusX = ONSEN_POOL.radiusX;
        this.radiusZ = ONSEN_POOL.radiusZ;
        this.waterY = 0.5;

        // Scene Graph Groups
        this.group = new THREE.Group();
        this.group.name = 'BambooOnsenSystem';

        // Meshes & Components
        this.waterMesh = null;
        this.steamParticles = null;
        this.steamPositions = null;
        this.steamLifes = null;
        this.steamCount = 32;
        this.floatingTray = null;
        this.lanternLights = [];
        this.rippleMesh = null;

        // Player Soaking State
        this.isPlayerSoaking = false;
        this.soakTimer = 0;
        this.soakTotalSeconds = 0;
        this.originalPlayerY = null;
        this.savedCameraOffset = null;

        // Animation clock
        this.elapsedTime = 0;
    }

    build() {
        this.waterY = ONSEN_POOL.waterY;
        this.center.y = this.waterY;

        // 1. Build Volcanic River Stone Embankment (InstancedMesh)
        this.buildStoneEmbankment();

        // 2. Build Translucent Warm Azure Mineral Water Surface
        this.buildMineralWater();

        // 3. Build Zero-GC Steam Vapor Particles Pool
        this.buildSteamParticles();

        // 4. Build Taiko-bashi (Red Arched Drum Wooden Bridge)
        this.buildDrumBridge();

        // 5. Build Floating Hinoki Wooden Bath Tray
        this.buildFloatingTray();

        // 6. Build Kasuga Toro Stone Lanterns with Amber Glow
        this.buildStoneLanterns();

        // 7. Build Avatar Soaking Ripple Effect
        this.buildSoakingRipples();

        this.scene.add(this.group);
    }

    /**
     * 1. Volcanic Stone Basin Ring using InstancedMesh
     * Zero new shadow casters (castShadow = false, receiveShadow = true)
     */
    buildStoneEmbankment() {
        poolBank(this, true);
    }

    /**
     * 2. Warm Azure Mineral Spring Water
     */
    buildMineralWater() {
        const waterGeo = new THREE.CircleGeometry(this.radiusX - 0.2, 32);
        waterGeo.rotateX(-Math.PI / 2);
        waterGeo.scale(1.0, 1.0, this.radiusZ / this.radiusX);

        // Water Material: Soft turquoise mineral thermal spring
        const waterMat = poolMaterial(true);

        this.waterMesh = new THREE.Mesh(waterGeo, waterMat);
        this.waterMesh.name = 'OnsenMineralWater';
        this.waterMesh.position.set(this.center.x, this.waterY, this.center.z);
        this.waterMesh.receiveShadow = true;
        this.group.add(this.waterMesh);
    }

    /**
     * 3. Zero-GC Steam Particles Pool
     * Static Float32Array allocations; scalar math in update loop
     */
    buildSteamParticles() {
        const count = this.steamCount;
        const positions = new Float32Array(count * 3);
        const lifes = new Float32Array(count);
        const maxLife = 3.2;

        for (let i = 0; i < count; i++) {
            const angle = Math.random() * Math.PI * 2;
            const r = Math.sqrt(Math.random()) * (this.radiusX - 0.8);
            const px = this.center.x + Math.cos(angle) * r;
            const pz = this.center.z + Math.sin(angle) * (r * (this.radiusZ / this.radiusX));
            const py = this.waterY + Math.random() * 1.8;

            positions[i * 3] = px;
            positions[i * 3 + 1] = py;
            positions[i * 3 + 2] = pz;
            lifes[i] = Math.random() * maxLife;
        }

        const pGeo = new THREE.BufferGeometry();
        pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

        // Procedural soft cloud sprite canvas
        const canvas = document.createElement('canvas');
        canvas.width = 64;
        canvas.height = 64;
        const ctx = canvas.getContext('2d');
        const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
        grad.addColorStop(0.0, 'rgba(255, 255, 255, 0.45)');
        grad.addColorStop(0.4, 'rgba(240, 253, 250, 0.25)');
        grad.addColorStop(1.0, 'rgba(204, 251, 241, 0.0)');
        ctx.fillStyle = grad;
        ctx.fillRect(0, 0, 64, 64);

        const steamTex = new THREE.CanvasTexture(canvas);
        const steamMat = new THREE.PointsMaterial({
            map: steamTex,
            size: 2.25,
            transparent: true,
            opacity: 0.19,
            depthWrite: false,
            blending: THREE.NormalBlending
        });

        this.steamParticles = new THREE.Points(pGeo, steamMat);
        this.steamParticles.name = 'OnsenSteamVapor';
        this.steamPositions = positions;
        this.steamLifes = lifes;
        this.group.add(this.steamParticles);
    }

    /**
     * 4. Taiko-bashi (Red Drum Wooden Bridge)
     * Arched vermillion pedestrian crossing over the hot spring outlet channel
     */
    buildDrumBridge() {
        const { x, z, span, width } = ONSEN_BRIDGE;
        const group = new THREE.Group();
        group.name = 'TaikoBashiDrumBridge';
        group.position.set(x, 0, z);
        const wood = new THREE.MeshStandardMaterial({ color: 0xa24632, roughness: 0.84 });
        const lacquer = new THREE.MeshStandardMaterial({ color: 0x463432, roughness: 0.74 });
        const count = 16;
        const length = span / count;
        const planks = new THREE.InstancedMesh(new THREE.BoxGeometry(length - 0.005, 0.08, width), wood, count);
        planks.name = 'OnsenBridgeDeck';
        planks.receiveShadow = true;
        const pose = new THREE.Object3D();
        const floor = px => getOnsenBridgeFloor(this.terrain, x + px);
        for (let i = 0; i < count; i++) {
            const px = (i + 0.5) * length - span / 2;
            const slope = Math.atan2(floor(px + length / 2) - floor(px - length / 2), length);
            pose.position.set(px, floor(px) - 0.04 * Math.cos(slope), 0);
            pose.rotation.z = slope;
            pose.updateMatrix();
            planks.setMatrixAt(i, pose.matrix);
        }
        group.add(planks);
        const lacquerGeos = [];
        for (const side of [-width / 2 + 0.07, width / 2 - 0.07]) {
            const points = [];
            for (let i = 0; i <= 8; i++) {
                const px = (i / 8 - 0.5) * span;
                const y = floor(px);
                points.push(new THREE.Vector3(px, y + 0.65, side));
                if (i % 2 === 0) {
                    const postGeo = new THREE.BoxGeometry(0.075, 0.66, 0.075);
                    postGeo.translate(px, y + 0.32, side);
                    lacquerGeos.push(postGeo);
                }
                if (i === 0 || i === 4 || i === 8) {
                    const bed = Math.min(y - 0.12, this.terrain.getTerrainHeight(x + px, z + side) - 0.12);
                    const supportGeo = new THREE.BoxGeometry(0.14, y - bed, 0.14);
                    supportGeo.translate(px, (y + bed) / 2, side);
                    lacquerGeos.push(supportGeo);
                }
            }
            lacquerGeos.push(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(points), 24, 0.039, 8, false));
        }
        const mergedLacquerGeo = mergeNormalizedGeos(lacquerGeos);
        for (const g of lacquerGeos) g.dispose();
        if (mergedLacquerGeo) {
            mergedLacquerGeo.computeBoundingSphere();
            const lacquerMesh = new THREE.Mesh(mergedLacquerGeo, lacquer);
            lacquerMesh.name = 'OnsenBridgeRailsAndPosts';
            lacquerMesh.castShadow = false;
            lacquerMesh.receiveShadow = true;
            group.add(lacquerMesh);
        }
        this.group.add(group);
    }

    /**
     * 5. Floating Hinoki Wooden Bath Tray
     * Floating tea ceremony set & miniature laptop
     */
    buildFloatingTray() {
        const trayGroup = new THREE.Group();
        trayGroup.name = 'OnsenFloatingTray';
        trayGroup.position.set(this.center.x - 1.4, this.waterY + 0.02, this.center.z + 1.2);

        // Batch wooden tray + ceramic teapot & cup into 1 vertex-colored matte mesh
        const trayGeo = paintVertexColor(new THREE.BoxGeometry(0.72, 0.04, 0.52), new THREE.Color(0xd97706));
        const potGeo = paintVertexColor(new THREE.CylinderGeometry(0.07, 0.08, 0.10, 10), new THREE.Color(0x0d9488));
        potGeo.translate(-0.16, 0.07, -0.10);
        const cupGeo = paintVertexColor(new THREE.CylinderGeometry(0.045, 0.035, 0.07, 8), new THREE.Color(0xf5f5f4));
        cupGeo.translate(-0.16, 0.055, 0.10);

        const mergedMatteGeo = mergeNormalizedGeos([trayGeo, potGeo, cupGeo]);
        trayGeo.dispose(); potGeo.dispose(); cupGeo.dispose();
        if (mergedMatteGeo) {
            const matteMat = new THREE.MeshStandardMaterial({
                vertexColors: true,
                roughness: 0.42,
                metalness: 0.08
            });
            const matteMesh = new THREE.Mesh(mergedMatteGeo, matteMat);
            matteMesh.castShadow = false;
            matteMesh.receiveShadow = true;
            trayGroup.add(matteMesh);
        }

        // Mini Cyberpunk Laptop base (metallic)
        const laptopBaseMat = new THREE.MeshStandardMaterial({
            color: 0x1e293b,
            roughness: 0.35,
            metalness: 0.7
        });
        const laptopBase = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.015, 0.18), laptopBaseMat);
        laptopBase.position.set(0.16, 0.025, 0);
        trayGroup.add(laptopBase);

        // Screen glowing slightly
        const screenMat = new THREE.MeshBasicMaterial({
            color: 0x38bdf8 // Cyan code glow
        });
        const screen = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.01), screenMat);
        screen.position.set(0.16, 0.10, -0.09);
        screen.rotation.x = 0.22;
        trayGroup.add(screen);

        this.floatingTray = trayGroup;
        this.group.add(trayGroup);
    }

    /**
     * 6. Kasuga Toro (Stone Lanterns) with Warm Amber Glow
     * Batched by material (1 stone mesh + 1 glowing chamber mesh) while keeping dynamic PointLights separate.
     */
    buildStoneLanterns() {
        const stoneMat = new THREE.MeshStandardMaterial({
            color: 0x64748b, // Grey granite
            roughness: 0.85,
            metalness: 0.08
        });

        const glowMat = new THREE.MeshBasicMaterial({
            color: 0xfbbf24 // Warm paper lantern glow
        });

        const lanternOffsets = [
            { x: -5.2, z: -2.8 },
            { x: -4.8, z: 3.2 }
        ];

        const stoneGeos = [];
        const glowGeos = [];

        lanternOffsets.forEach((offset, idx) => {
            const lx = this.center.x + offset.x;
            const ly = this.waterY + 0.1;
            const lz = this.center.z + offset.z;

            const lGroup = new THREE.Group();
            lGroup.name = `KasugaLantern_${idx}`;
            lGroup.position.set(lx, ly, lz);

            const baseGeo = new THREE.CylinderGeometry(0.38, 0.44, 0.22, 6);
            baseGeo.translate(lx, ly + 0.11, lz);
            stoneGeos.push(baseGeo);

            const pillarGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.85, 6);
            pillarGeo.translate(lx, ly + 0.64, lz);
            stoneGeos.push(pillarGeo);

            const chamberGeo = new THREE.CylinderGeometry(0.28, 0.28, 0.35, 6);
            chamberGeo.translate(lx, ly + 1.20, lz);
            glowGeos.push(chamberGeo);

            const roofGeo = new THREE.ConeGeometry(0.55, 0.30, 6);
            roofGeo.translate(lx, ly + 1.52, lz);
            stoneGeos.push(roofGeo);

            const finialGeo = new THREE.SphereGeometry(0.09, 8, 8);
            finialGeo.translate(lx, ly + 1.72, lz);
            stoneGeos.push(finialGeo);

            // Ambient gentle warm point light (castShadow = false for budget safety)
            const pLight = new THREE.PointLight(0xf59e0b, 0.95, 7.5, 2.0);
            pLight.position.y = 1.20;
            pLight.castShadow = false;
            lGroup.add(pLight);
            this.lanternLights.push(pLight);

            this.group.add(lGroup);
        });

        const mergedStone = mergeNormalizedGeos(stoneGeos);
        for (const g of stoneGeos) g.dispose();
        if (mergedStone) {
            mergedStone.computeBoundingSphere();
            const stoneMesh = new THREE.Mesh(mergedStone, stoneMat);
            stoneMesh.name = 'KasugaLanternsStone';
            stoneMesh.castShadow = false;
            stoneMesh.receiveShadow = true;
            this.group.add(stoneMesh);
        }

        const mergedGlow = mergeNormalizedGeos(glowGeos);
        for (const g of glowGeos) g.dispose();
        if (mergedGlow) {
            mergedGlow.computeBoundingSphere();
            const glowMesh = new THREE.Mesh(mergedGlow, glowMat);
            glowMesh.name = 'KasugaLanternsGlow';
            glowMesh.castShadow = false;
            glowMesh.receiveShadow = false;
            this.group.add(glowMesh);
        }
    }

    /**
     * 7. Avatar Soaking Water Ripples (Concentric ring)
     */
    buildSoakingRipples() {
        const ringGeo = new THREE.RingGeometry(0.55, 0.60, 40);
        ringGeo.rotateX(-Math.PI / 2);

        const ringMat = new THREE.MeshBasicMaterial({
            color: 0xccfbf1,
            transparent: true,
            opacity: 0.0,
            side: THREE.DoubleSide,
            depthWrite: false
        });

        this.rippleMesh = new THREE.Mesh(ringGeo, ringMat);
        this.rippleMesh.name = 'OnsenSoakingRipples';
        this.rippleMesh.matrixAutoUpdate = true;
        this.rippleMesh.position.set(this.center.x, this.waterY + 0.02, this.center.z);
        this.group.add(this.rippleMesh);
    }

    /**
     * Proximity prompt for interaction
     */
    getNearbyPrompt(playerPos) {
        if (!playerPos || !this.isWithinPool(playerPos, 1.2)) return null;

        const i18n = window.TeleTermI18n;
        const isVi = i18n && i18n.getLanguage() === 'vi';

        if (this.isPlayerSoaking) {
            return {
                text: isVi ? '[E] Rời khỏi suối nước nóng' : '[E] Step out of Hot Spring',
                action: () => this.toggleSoaking(playerPos)
            };
        }

        return {
            text: isVi ? '[E] Ngâm mình thư giãn (Suối Nước Nóng)' : '[E] Soak & Relax in Hot Spring',
            action: () => this.toggleSoaking(playerPos)
        };
    }

    isWithinPool(playerPos, margin) {
        const x = (playerPos.x - this.center.x) / (this.radiusX + margin);
        const z = (playerPos.z - this.center.z) / (this.radiusZ + margin);
        return x * x + z * z <= 1;
    }

    /**
     * Toggle Player Soaking State
     */
    toggleSoaking(playerPos) {
        const i18n = window.TeleTermI18n;
        const isVi = i18n && i18n.getLanguage() === 'vi';

        if (this.isPlayerSoaking) {
            // Exit soaking
            this.isPlayerSoaking = false;
            if (this.rippleMesh) this.rippleMesh.material.opacity = 0.0;

            const toastMsg = isVi
                ? `Đã hoàn thành phiên ngâm mình! Bạn đã thư giãn trong ${Math.round(this.soakTotalSeconds)} giây.`
                : `Stepped out of the hot spring! You relaxed for ${Math.round(this.soakTotalSeconds)} seconds.`;

            if (this.onToast) this.onToast(toastMsg, 'info');
            this.soakTotalSeconds = 0;
            if (playerPos) {
                playerPos.x = this.center.x;
                playerPos.z = ONSEN_POOL.exitZ;
            }
        } else {
            // Enter soaking
            this.isPlayerSoaking = true;
            this.soakTimer = 0;
            this.soakTotalSeconds = 0;

            // Place avatar into water center-left
            if (playerPos) {
                playerPos.x = this.center.x - 0.8;
                playerPos.z = this.center.z + 0.5;
            }

            if (this.rippleMesh) {
                this.rippleMesh.position.set(this.center.x - 0.8, this.waterY + 0.02, this.center.z + 0.5);
                this.rippleMesh.material.opacity = 0.32;
            }

            const toastMsg = isVi
                ? 'Đang ngâm mình trong suối khoáng Arashiyama... (Tích lũy Zen Focus Time + Dev Coins)'
                : 'Soaking in Arashiyama Onsen... (Accumulating Zen Focus Time + Dev Coins)';

            if (this.onToast) this.onToast(toastMsg, 'success');
        }
    }

    /**
     * Zero-GC Tick Loop Update
     */
    update(delta, timeOfDay = 12, playerPos = null) {
        this.elapsedTime += delta;
        const time = this.elapsedTime;

        if (this.waterMesh) updatePool(this.waterMesh, time, timeOfDay);

        // 2. Zero-GC Steam Particles Update (Pre-allocated scalar operations)
        if (this.steamParticles && this.steamPositions) {
            const count = this.steamCount;
            const pos = this.steamParticles.geometry.attributes.position;
            const positions = this.steamPositions;
            const lifes = this.steamLifes;
            const maxLife = 3.2;

            for (let i = 0; i < count; i++) {
                lifes[i] += delta;
                const idx = i * 3;

                // Drift upwards
                positions[idx + 1] += 0.42 * delta;
                // Subtle gentle horizontal sway
                positions[idx] += Math.sin(time * 1.5 + i * 0.7) * 0.17 * delta;
                positions[idx + 2] += Math.cos(time * 1.2 + i * 0.9) * 0.012 * delta;

                // Recycle particle smoothly back to pool surface
                if (lifes[i] > maxLife || positions[idx + 1] > this.waterY + 2.4) {
                    lifes[i] = 0;
                    const angle = Math.random() * Math.PI * 2;
                    const r = Math.sqrt(Math.random()) * (this.radiusX - 0.6);
                    positions[idx] = this.center.x + Math.cos(angle) * r;
                    positions[idx + 1] = this.waterY + 0.05 + Math.random() * 0.15;
                    positions[idx + 2] = this.center.z + Math.sin(angle) * (r * (this.radiusZ / this.radiusX));
                }
            }
            pos.needsUpdate = true;
        }

        // 3. Floating Hinoki Bath Tray Physics (Gentle bob & roll)
        if (this.floatingTray) {
            this.floatingTray.position.y = this.waterY + 0.02 + Math.sin(time * 2.2) * 0.018;
            this.floatingTray.rotation.z = Math.sin(time * 1.8) * 0.028;
            this.floatingTray.rotation.x = Math.cos(time * 1.4) * 0.022;
        }

        // 4. Kasuga Toro Lantern Lights (Intensify at dusk/night: 18h - 6h)
        const isNight = timeOfDay >= 18.0 || timeOfDay <= 6.0;
        const targetIntensity = isNight ? 1.4 : 0.45;
        this.lanternLights.forEach((light) => {
            light.intensity += (targetIntensity - light.intensity) * delta * 2.0;
        });

        // 5. Soaking Player Zen Focus Loop & Ripples
        if (this.isPlayerSoaking && playerPos && !this.isWithinPool(playerPos, 0.35)) {
            this.toggleSoaking(playerPos);
        }
        if (this.isPlayerSoaking) {
            this.soakTimer += delta;
            this.soakTotalSeconds += delta;

            // Keep ripples centered on the soaking avatar and pulse outward
            if (this.rippleMesh) {
                if (playerPos) {
                    this.rippleMesh.position.set(playerPos.x, this.waterY + 0.02, playerPos.z);
                }
                const scale = 1.0 + (this.soakTimer % 2.5) * 0.6;
                this.rippleMesh.scale.set(scale, scale, scale);
                this.rippleMesh.updateMatrix();
                this.rippleMesh.updateMatrixWorld(true);
                this.rippleMesh.material.opacity = Math.max(0.0, 0.32 - (this.soakTimer % 2.5) * 0.128);
            }

            // Award Zen Focus Dev Coins every 30 seconds
            if (this.soakTimer >= 30.0) {
                this.soakTimer = 0;
                if (this.onReward) {
                    this.onReward({ coins: 15, xp: 25, reason: 'Zen Focus Hot Spring Soaking' });
                }
                const i18n = window.TeleTermI18n;
                const isVi = i18n && i18n.getLanguage() === 'vi';
                if (this.onToast) {
                    this.onToast(isVi ? '+15 Dev Coins từ Suối Nước Nóng Arashiyama! ♨️' : '+15 Dev Coins from Arashiyama Onsen! ♨️', 'success');
                }
            }
        }
    }
}
