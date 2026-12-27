/**
 * TORII FAST-TRAVEL & SPATIAL WARP NETWORK
 * TeleTerm 3D World Exploration System
 * 
 * Spawns 4 Cyberpunk Vermillion & Neon Torii Shrines at key world destinations:
 * 1. Developer Cyber Hub west trail
 * 2. Zen Koi Pond & Maple Valley (x: 23.0, z: -16.0)
 * 3. Alpine Snow Summit Overlook (x: 18.0, z: -60.0)
 * 4. South Beach & Ocean Pier (x: 8.5, z: 72.0)
 * 
 * Features:
 * - Procedural Cyberpunk Torii Mesh with glowing neon core
 * - Ethereal floating beacon sparks particle system
 * - Proximity detection (< 3.5m) with "[E] Fast-Travel Warp" prompt
 * - Interactive 3D Warp Selector Modal
 * - Smooth FOV punch & chromatic flash transition during teleportation
 */

import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const TORII_DESTINATIONS = [
    {
        id: 'hub',
        region: 'developer_hub',
        title: 'Developer Cyber Hub Waystone',
        vi: 'Cổng Dịch Chuyển Trụ Sở Hub',
        desc: 'West entrance approach to the central Developer Co-working Deck',
        descVi: 'Lối vào phía Tây dẫn lên sàn làm việc trung tâm Hub',
        icon: 'laptop',
        pos: { x: 11.6, z: -15.0 },
        rotY: 0.1,
        spawnOffset: { x: 0.0, z: 2.8 }
    },
    {
        id: 'village',
        region: 'village_plaza',
        title: 'Village Plaza Waystone',
        vi: 'Cổng Dịch Chuyển Làng Quê',
        desc: 'Peaceful Japanese countryside square with stone lanterns & paths',
        descVi: 'Quảng trường làng quê thanh bình với đèn đá và đường mòn lát đá',
        icon: 'compass',
        pos: { x: -3.5, y: 0.25, z: -18.0 },
        rotY: 0.0,
        spawnOffset: { x: 0, z: 2.8 }
    },
    {
        id: 'zen_pond',
        region: 'maple_valley',
        title: 'Zen Koi Pond & Maple Valley',
        vi: 'Hồ Cá Koi & Thung Lũng Phong',
        desc: 'Scenic open path entrance overlooking cascading waterfall & koi pond',
        descVi: 'Lối vào thung lũng phong đỏ, ngắm thác nước róc rách và đàn cá koi',
        icon: 'wind',
        pos: { x: 28.0, y: 1.2, z: -25.0 },
        rotY: -0.3,
        spawnOffset: { x: 4.3, z: 0.3 }
    },
    {
        id: 'alpine_summit',
        region: 'hill_overlook',
        title: 'Alpine Snow Summit',
        vi: 'Đỉnh Núi Tuyết Alpine',
        desc: 'Panoramic standalone alpine overlook with open mountain vistas',
        descVi: 'Đỉnh đồi tuyết đứng độc lập nhìn toàn cảnh thế giới và núi tuyết',
        icon: 'compass',
        pos: { x: 25.8, z: -47.2 },
        rotY: -0.12,
        spawnOffset: { x: 0, z: 2.8 }
    },
    {
        id: 'south_pier',
        region: 'coastal_beach',
        title: 'South Beach Dune Waystone',
        vi: 'Cổng Biển Bãi Cát Phía Nam',
        desc: 'Open golden sand dunes facing the ocean surf, clear of the pier deck',
        descVi: 'Bãi cát vàng thoáng đãng trước cầu tàu, gió biển và sóng vỗ rì rào',
        icon: 'globe',
        pos: { x: 10.5, y: -0.15, z: 68.0 },
        rotY: 0.0,
        spawnOffset: { x: 0, z: -3.0 }
    },
    {
        id: 'arashiyama_onsen',
        region: 'bamboo_forest',
        title: 'Arashiyama Onsen Retreat',
        vi: 'Suối Nước Nóng Rừng Trúc',
        desc: 'Secluded bamboo hot spring sanctuary with steaming mineral pools & zen vibe',
        descVi: 'Khu suối khoáng nóng ẩn mình giữa rừng trúc, khói sương bồng bềnh và thanh tịnh',
        icon: 'bath',
        pos: { x: -31.5, y: 0.65, z: -33.5 },
        rotY: 0.45,
        spawnOffset: { x: -2.0, z: -2.0 }
    }
];

export const EXPANSION_WARP_DESTINATIONS = [
    {
        id: 'umihara_station',
        isExpansion: true,
        title: 'Umihara Enoden Crossing',
        vi: 'Ga Biển Umihara & Enoden',
        desc: 'Vintage green coastal tram crossing beside sparkling Kamakura surf',
        descVi: 'Ngã tư đường sắt Enoden ven biển Kamakura lộng gió',
        icon: 'compass',
        pos: { x: 33.5, z: 54.0 },
        spawnOffset: { x: 0, z: 0 }
    },
    {
        id: 'itomori_crater',
        isExpansion: true,
        title: 'Itomori Crater Overlook',
        vi: 'Hồ Thiên Thạch Itomori',
        desc: 'Panoramic caldera lake vista facing the sacred Goshinboku cedar',
        descVi: 'Đài ngắm toàn cảnh hồ miệng núi lửa và cây thiêng Goshinboku',
        icon: 'sparkles',
        pos: { x: 105.5, z: -104.0 },
        spawnOffset: { x: 0, z: 0 }
    },
    {
        id: 'suga_stairs',
        isExpansion: true,
        title: 'Suga Shrine Red Stairs',
        vi: 'Cầu Thang Đỏ Đền Suga',
        desc: 'Iconic crimson-railed stairway overlooking the twilight valley',
        descVi: 'Bậc cầu thang tay vịn đỏ nổi tiếng nhìn xuống thung lũng',
        icon: 'compass',
        pos: { x: 86.0, z: -86.0 },
        spawnOffset: { x: 0, z: 0 }
    },
    {
        id: 'aburaya_bridge',
        isExpansion: true,
        title: 'Aburaya Vermilion Bridge',
        vi: 'Cầu Đỏ Nhà Tắm Aburaya',
        desc: 'Steaming grand lantern bathhouse perched across the mountain creek',
        descVi: 'Cầu đỏ dẫn vào đại sảnh nhà tắm thảo mộc đèn lồng ấm áp',
        icon: 'bath',
        pos: { x: -86.0, z: -46.0 },
        spawnOffset: { x: 0, z: 0 }
    },
    {
        id: 'suzume_door',
        isExpansion: true,
        title: 'Suzume White Door Gate',
        vi: 'Cánh Cổng Trắng Suzume',
        desc: 'Standalone white door standing in the mirrored bathhouse ruin pool',
        descVi: 'Cánh cửa trắng đứng giữa mặt hồ gương dẫn vào cõi Tokoyo',
        icon: 'globe',
        pos: { x: 84.0, z: -72.5 },
        spawnOffset: { x: 0, z: 0 }
    }
];

export class ToriiWarpSystem {
    constructor(scene, terrainSystem, options = {}) {
        this.scene = scene;
        this.terrain = terrainSystem;
        this.onToast = options.onToast || console.log;
        this.onWarp = options.onWarp || null;

        this.shrines = [];
        this.nearbyShrine = null;
        this.isWarping = false;
        this.flashOverlay = null;

        this.initVisuals();
        this.initDOM();
    }

    initVisuals() {
        const toriiGroup = new THREE.Group();
        toriiGroup.name = 'ToriiWarpNetwork';

        // Materials
        const pillarMat = new THREE.MeshStandardMaterial({
            color: 0xcc2200, // Japanese Vermillion Red
            roughness: 0.35,
            metalness: 0.15
        });

        const blackLacqueredMat = new THREE.MeshStandardMaterial({
            color: 0x111111,
            roughness: 0.2,
            metalness: 0.4
        });

        const neonGlowMat = new THREE.MeshBasicMaterial({
            color: 0xda7756, // Claude Signature Terracotta
            wireframe: false
        });

        const moteCanvas = document.createElement('canvas');
        moteCanvas.width = moteCanvas.height = 32;
        const context = moteCanvas.getContext('2d');
        const shape = context.createRadialGradient(16, 16, 0, 16, 16, 16);
        shape.addColorStop(0, 'rgba(255,255,255,1)');
        shape.addColorStop(.27, 'rgba(255,255,255,.76)');
        shape.addColorStop(.58, 'rgba(255,255,255,.23)');
        shape.addColorStop(1, 'rgba(255,255,255,0)');
        context.fillStyle = shape;
        context.fillRect(0, 0, 32, 32);
        const moteMaterial = new THREE.PointsMaterial({
            map: new THREE.CanvasTexture(moteCanvas), color: 0xfab176, size: .10,
            transparent: true, opacity: .75, depthWrite: false, blending: THREE.AdditiveBlending
        });

        // Shared non-indexed geometry pools merged across all Torii gates (kept in sibling group so toriiWarp.group.children stays strictly the 6 shrineRoots)
        const vermilionShadowGeos = [];
        const vermilionFlatGeos = [];
        const blackLacqueredGeos = [];
        const neonRingGeos = [];
        const pushTransformed = (pool, geo, px, py, pz, groundY, destX, destZ, rotY) => {
            const g = geo.index ? geo.toNonIndexed() : geo.clone();
            if (g.attributes.uv) g.deleteAttribute('uv');
            g.translate(px, py, pz);
            g.rotateY(rotY);
            g.translate(destX, groundY, destZ);
            g.computeVertexNormals();
            pool.push(g);
        };

        TORII_DESTINATIONS.forEach((dest) => {
            const shrineRoot = new THREE.Group();
            shrineRoot.userData = { destination: dest };

            // Sample terrain height with 3-point plinth grounding per Argon spec
            const getH = (x, z) => {
                if (!this.terrain) return 0;
                if (typeof this.terrain.getTerrainHeight === 'function') return this.terrain.getTerrainHeight(x, z);
                if (typeof this.terrain.getHeightAt === 'function') return this.terrain.getHeightAt(x, z);
                return 0;
            };

            const rotY = dest.rotY || 0;
            shrineRoot.rotation.y = rotY;
            const r = 1.8;
            const yC = getH(dest.pos.x, dest.pos.z);
            const yL = getH(dest.pos.x - r * Math.cos(rotY), dest.pos.z + r * Math.sin(rotY));
            const yR = getH(dest.pos.x + r * Math.cos(rotY), dest.pos.z - r * Math.sin(rotY));
            const groundY = Math.max(yC, yL, yR);

            shrineRoot.position.set(dest.pos.x, groundY, dest.pos.z);

            // 1. Two Main Pillars (shadow-casting vermilion batch)
            const pillarGeo = new THREE.CylinderGeometry(0.22, 0.26, 4.2, 12);
            pushTransformed(vermilionShadowGeos, pillarGeo, -1.8, 2.1, 0, groundY, dest.pos.x, dest.pos.z, rotY);
            pushTransformed(vermilionShadowGeos, pillarGeo, 1.8, 2.1, 0, groundY, dest.pos.x, dest.pos.z, rotY);
            pillarGeo.dispose();

            // Pillar Bases (Extended Black stone plinths to prevent air gaps on slopes)
            for (const [pillarX, terrainY] of [[-r, yL], [r, yR]]) {
                const height = groundY - terrainY + 0.61;
                const baseGeo = new THREE.CylinderGeometry(0.35, 0.43, height, 12);
                pushTransformed(blackLacqueredGeos, baseGeo, pillarX, 0.35 - height / 2, 0, groundY, dest.pos.x, dest.pos.z, rotY);
                baseGeo.dispose();
            }

            // 2. Horizontal Beams (Kasagi & Shimaki)
            const topBeamGeo = new THREE.BoxGeometry(4.8, 0.32, 0.45);
            pushTransformed(vermilionShadowGeos, topBeamGeo, 0, 4.1, 0, groundY, dest.pos.x, dest.pos.z, rotY);
            topBeamGeo.dispose();

            // Curved Cap Roof Lintel (Black lacquered top)
            const capGeo = new THREE.BoxGeometry(5.1, 0.14, 0.52);
            pushTransformed(blackLacqueredGeos, capGeo, 0, 4.3, 0, groundY, dest.pos.x, dest.pos.z, rotY);
            capGeo.dispose();

            // Tie-Beam (Nuki) - Underneath top beam; keep castShadow false for shadow budget compliance
            const tieBeamGeo = new THREE.BoxGeometry(4.2, 0.22, 0.28);
            pushTransformed(vermilionFlatGeos, tieBeamGeo, 0, 3.3, 0, groundY, dest.pos.x, dest.pos.z, rotY);
            tieBeamGeo.dispose();

            // 3. Central Glowing Cyber Tablet / Crest
            const tabletGeo = new THREE.BoxGeometry(0.6, 0.8, 0.08);
            pushTransformed(blackLacqueredGeos, tabletGeo, 0, 3.7, 0, groundY, dest.pos.x, dest.pos.z, rotY);
            tabletGeo.dispose();

            const ringGeo = new THREE.TorusGeometry(0.18, 0.03, 8, 16);
            pushTransformed(neonRingGeos, ringGeo, 0, 3.7, 0.05, groundY, dest.pos.x, dest.pos.z, rotY);
            ringGeo.dispose();

            // 4. Ground Teleportation Ring (Pedestal)
            const groundRingGeo = new THREE.RingGeometry(1.68, 1.75, 64);
            groundRingGeo.rotateX(-Math.PI / 2);
            const ring = groundRingGeo.attributes.position;
            for (let i = 0; i < ring.count; i++) {
                const x = ring.getX(i), z = ring.getZ(i);
                const wx = dest.pos.x + x * Math.cos(rotY) + z * Math.sin(rotY);
                const wz = dest.pos.z + z * Math.cos(rotY) - x * Math.sin(rotY);
                ring.setY(i, getH(wx, wz) - groundY);
            }
            const groundRingMat = new THREE.MeshBasicMaterial({
                color: 0xda7756,
                side: THREE.DoubleSide,
                transparent: true,
                opacity: 0.24,
                depthWrite: false
            });
            const groundRing = new THREE.Mesh(groundRingGeo, groundRingMat);
            groundRing.position.set(0, 0.05, 0);
            shrineRoot.add(groundRing);

            // 5. Light Source
            const shrineLight = new THREE.PointLight(0xd49746, 1.5, 12, 1.8);
            shrineLight.position.set(0, 2.5, 0);
            shrineRoot.add(shrineLight);

            // 6. Ethereal Particles Beacon
            const particleCount = 24;
            const particleGeo = new THREE.BufferGeometry();
            const positions = new Float32Array(particleCount * 3);
            for (let i = 0; i < particleCount; i++) {
                positions[i * 3 + 0] = (Math.random() - 0.5) * 2.8;
                positions[i * 3 + 1] = Math.random() * 4.0;
                positions[i * 3 + 2] = (Math.random() - 0.5) * 1.5;
            }
            particleGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));
            const particles = new THREE.Points(particleGeo, moteMaterial);
            particles.userData = {
                startingPositions: positions.slice(),
                speeds: new Float32Array(particleCount).map(() => 0.25 + Math.random() * 0.42)
            };
            shrineRoot.add(particles);

            toriiGroup.add(shrineRoot);
            this.shrines.push({
                root: shrineRoot,
                destination: dest,
                particles,
                groundRing,
                light: shrineLight,
                groundY
            });
        });

        // Build sibling static batch (4 merged meshes instead of 42 individual gate meshes)
        const staticBatchGroup = new THREE.Group();
        staticBatchGroup.name = 'ToriiWarpStaticBatch';
        const addMergedBatch = (pool, mat, castShadow, label) => {
            if (pool.length === 0) return;
            const merged = mergeGeometries(pool, false);
            for (const g of pool) g.dispose();
            const mesh = new THREE.Mesh(merged, mat);
            mesh.name = label;
            mesh.castShadow = castShadow;
            mesh.receiveShadow = true;
            mesh.matrixAutoUpdate = false;
            mesh.updateMatrix();
            staticBatchGroup.add(mesh);
        };
        addMergedBatch(vermilionShadowGeos, pillarMat, true, 'ToriiVermilionPillars');
        addMergedBatch(vermilionFlatGeos, pillarMat, false, 'ToriiVermilionTieBeams');
        addMergedBatch(blackLacqueredGeos, blackLacqueredMat, false, 'ToriiBlackLacquer');
        addMergedBatch(neonRingGeos, neonGlowMat, false, 'ToriiCrestRings');
        staticBatchGroup.matrixAutoUpdate = false;
        staticBatchGroup.updateMatrix();
        this.staticBatchGroup = staticBatchGroup;
        this.scene.add(staticBatchGroup);

        this.scene.add(toriiGroup);
        this.group = toriiGroup;

        // 120 FPS Static Matrix Freezing: Disable matrix updates for static Torii gate geometry
        toriiGroup.traverse(child => {
            if (child.isMesh) {
                child.matrixAutoUpdate = false;
                child.updateMatrix();
            }
        });
    }

    initDOM() {
        // Flash overlay for warp visual feedback
        if (!document.getElementById('torii-warp-flash')) {
            const flash = document.createElement('div');
            flash.id = 'torii-warp-flash';
            flash.style.cssText = `
                position: fixed; inset: 0; z-index: 99998;
                background: radial-gradient(circle, rgba(0, 240, 255, 0.8) 0%, rgba(255, 255, 255, 0.95) 40%, rgba(24, 24, 26, 0.8) 100%);
                opacity: 0; pointer-events: none;
                transition: opacity 0.35s cubic-bezier(0.16, 1, 0.3, 1);
            `;
            document.body.appendChild(flash);
            this.flashOverlay = flash;
        }

        // Warp Modal
        if (!document.getElementById('modal-torii-warp')) {
            const modalHTML = `
                <div id="modal-torii-warp" class="cyber-modal-overlay hidden">
                    <div class="cyber-modal-card torii-warp-card" role="dialog" aria-modal="true" aria-labelledby="torii-warp-title">
                        <div class="modal-header">
                            <span id="torii-warp-title" class="modal-title"><span class="tt-icon tt-icon-20" data-icon="orbit"></span> Fast Travel</span>
                            <button id="btn-close-torii-modal" class="modal-close-btn" title="Close"><span class="tt-icon tt-icon-16" data-icon="x"></span></button>
                        </div>
                        <div class="torii-warp-body">
                            <div class="torii-warp-subtitle" id="torii-warp-subtitle">
                                Select a Torii Waystone destination to warp instantaneously across the valley.
                            </div>
                            <div class="torii-dest-grid" id="torii-destinations-list">
                                <!-- Dynamic Destinations -->
                            </div>
                        </div>
                        <div class="modal-footer">
                            <button id="btn-cancel-torii-modal" class="cyber-btn-outline">Cancel</button>
                        </div>
                    </div>
                </div>
            `;
            document.body.insertAdjacentHTML('beforeend', modalHTML);

            // Add styles for the warp card
            const style = document.createElement('style');
            style.textContent = `
                .torii-warp-card {
                    max-width: 680px; width: 92vw;
                    background: rgba(19, 45, 41, 0.96) !important;
                    border: 1.5px solid rgba(230, 203, 144, 0.42) !important;
                    box-shadow: 0 16px 48px rgba(6, 23, 18, 0.72) !important;
                    border-radius: 14px;
                }
                .torii-warp-body {
                    padding: 12px 18px;
                    max-height: 68vh;
                    overflow-y: auto;
                    display: flex; flex-direction: column; gap: 8px;
                }
                .torii-warp-subtitle {
                    font-size: 0.84rem; color: #cedacf;
                }
                .torii-dest-grid {
                    display: grid; grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
                    gap: 8px; margin-top: 2px;
                }
                .torii-dest-card {
                    display: flex; align-items: center; gap: 10px;
                    background: #1d3933;
                    border: 1px solid rgba(230, 203, 144, 0.22);
                    border-radius: 10px; padding: 9px 12px;
                    cursor: pointer; text-align: left;
                    transition: background-color 0.15s ease, border-color 0.15s ease, transform 0.15s ease;
                }
                .torii-dest-card:not(:disabled):hover,
                .torii-dest-card:focus-visible {
                    background: rgba(239, 187, 114, 0.16);
                    border-color: #efbb72;
                    transform: translateY(-2px);
                }
                .torii-dest-card.current {
                    opacity: 0.58; cursor: not-allowed;
                    border-color: rgba(230, 203, 144, 0.14);
                }
                .torii-dest-icon {
                    width: 36px; height: 36px; min-width: 36px; min-height: 36px;
                    display: flex; align-items: center; justify-content: center;
                    flex-shrink: 0;
                }
                .torii-dest-icon .tt-icon,
                .torii-dest-icon svg {
                    width: 24px !important; height: 24px !important; max-width: 24px !important; max-height: 24px !important;
                }
                .torii-dest-info {
                    display: flex; flex-direction: column; gap: 2px; min-width: 0; flex: 1;
                }
                .torii-dest-title {
                    font-size: 0.92rem; font-weight: 700; color: #fff8e8;
                }
                .torii-dest-desc {
                    font-size: 0.74rem; color: #cedacf; line-height: 1.3;
                }
                .torii-dest-badge {
                    display: inline-flex; align-items: center; gap: 5px;
                    font-size: 0.68rem; color: #efbb72; font-weight: 600; text-transform: uppercase;
                    margin-top: 2px;
                }
                .torii-dest-badge .tt-icon,
                .torii-dest-badge svg {
                    width: 12px !important; height: 12px !important; max-width: 12px !important; max-height: 12px !important;
                    flex-shrink: 0;
                }
            `;
            document.head.appendChild(style);

            // Bind modal buttons
            document.getElementById('btn-close-torii-modal')?.addEventListener('click', () => this.closeWarpModal());
            document.getElementById('btn-cancel-torii-modal')?.addEventListener('click', () => this.closeWarpModal());
        }
    }

    update(delta, playerPos) {
        if (!playerPos) return;

        const time = performance.now() * 0.001;
        this.shrines.forEach((shrine) => {
            const visible = shrine.root.position.distanceToSquared(playerPos) < 40 ** 2;
            shrine.particles.visible = visible;
            shrine.groundRing.visible = visible;
            if (!visible) return;

            shrine.groundRing.material.opacity = .23 + Math.sin(time * 2) * .075;
            const positions = shrine.particles.geometry.attributes.position;
            const { startingPositions, speeds } = shrine.particles.userData;
            for (let i = 0; i < speeds.length; i++) {
                const offset = i * 3;
                positions.setXYZ(i, startingPositions[offset] + Math.sin(time * 1.05 + i * 2.1) * .16,
                    (startingPositions[offset + 1] + speeds[i] * time) % 4.0,
                    startingPositions[offset + 2] + Math.cos(time * .9 + i * 2.1) * .12);
            }
            positions.needsUpdate = true;
        });

        this.updateNearbyShrine(playerPos);
    }

    updateNearbyShrine(playerPos) {
        let closest = null;
        let closestDistanceSq = 3.5 ** 2;
        this.shrines.forEach((shrine) => {
            const dx = playerPos.x - shrine.destination.pos.x;
            const dz = playerPos.z - shrine.destination.pos.z;
            const dy = playerPos.y - shrine.groundY;
            const distanceSq = dx * dx + dz * dz + dy * dy;
            if (distanceSq < closestDistanceSq) {
                closest = shrine;
                closestDistanceSq = distanceSq;
            }
        });

        this.nearbyShrine = closest;
    }

    getNearbyPrompt(playerPos) {
        if (playerPos) this.updateNearbyShrine(playerPos);
        if (!this.nearbyShrine || this.isWarping) return null;
        const i18n = window.TeleTermI18n;
        const isVi = i18n && i18n.getLanguage() === 'vi';
        const name = isVi ? this.nearbyShrine.destination.vi : this.nearbyShrine.destination.title;
        return {
            text: isVi ? `[E] Cổng Dịch Chuyển — ${name}` : `[E] Fast-Travel Warp — ${name}`,
            action: () => this.openWarpModal()
        };
    }

    openWarpModal() {
        const modal = document.getElementById('modal-torii-warp');
        const list = document.getElementById('torii-destinations-list');
        if (!modal || !list || this.isWarping) return;

        const i18n = window.TeleTermI18n;
        const isVi = i18n && i18n.getLanguage() === 'vi';
        const titleEl = document.getElementById('torii-warp-title');
        if (titleEl) {
            const icon = titleEl.querySelector('.tt-icon');
            titleEl.textContent = isVi ? ' Dịch chuyển nhanh' : ' Fast Travel';
            if (icon) titleEl.prepend(icon);
        }
        const subEl = document.getElementById('torii-warp-subtitle');
        if (subEl) {
            subEl.textContent = isVi
                ? 'Chọn một cổng Torii để dịch chuyển tức thì trong thung lũng.'
                : 'Select a Torii Waystone destination to warp instantaneously across the valley.';
        }
        const cancelBtn = document.getElementById('btn-cancel-torii-modal');
        if (cancelBtn) cancelBtn.textContent = isVi ? 'Hủy' : 'Cancel';
        const closeBtn = document.getElementById('btn-close-torii-modal');
        if (closeBtn) {
            closeBtn.title = isVi ? 'Đóng' : 'Close';
            closeBtn.setAttribute('aria-label', isVi ? 'Đóng' : 'Close');
        }

        list.innerHTML = '';
        const appendDestCard = (dest, isCurrent = false) => {
            const title = isVi ? dest.vi : dest.title;
            const desc = isVi ? dest.descVi : dest.desc;

            const iconHtml = window.TeleTermIcons
                ? window.TeleTermIcons.render(dest.icon, { size: 24, className: 'tt-icon-accent' })
                : `<span class="tt-icon tt-icon-24 tt-icon-accent" data-icon="${dest.icon}"></span>`;

            const badgeIcon = isCurrent
                ? (window.TeleTermIcons ? window.TeleTermIcons.render('map', { size: 12 }) : '')
                : (window.TeleTermIcons ? window.TeleTermIcons.render('zap', { size: 12, className: 'tt-icon-accent' }) : '');
            const badgeText = isCurrent
                ? (isVi ? 'Vị trí hiện tại' : 'Current Location')
                : (isVi ? 'Dịch chuyển' : 'Warp');

            const card = document.createElement('button');
            card.type = 'button';
            card.disabled = !!isCurrent;
            card.className = `torii-dest-card ${isCurrent ? 'current' : ''}`;
            card.innerHTML = `
                <span class="torii-dest-icon">${iconHtml}</span>
                <span class="torii-dest-info">
                    <span class="torii-dest-title">${title}</span>
                    <span class="torii-dest-desc">${desc}</span>
                    <span class="torii-dest-badge">${badgeIcon} <span>${badgeText}</span></span>
                </span>
            `;

            if (!isCurrent) {
                card.addEventListener('click', () => {
                    this.executeWarp(dest);
                    this.closeWarpModal();
                });
            }

            list.appendChild(card);
        };

        TORII_DESTINATIONS.forEach((dest) => {
            const isCurrent = this.nearbyShrine && this.nearbyShrine.destination.id === dest.id;
            appendDestCard(dest, isCurrent);
        });

        const expHeading = document.createElement('div');
        expHeading.style.cssText = 'grid-column: 1 / -1; margin-top: 10px; padding: 4px 2px 2px; font-size: 0.72rem; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: #efbb72; border-top: 1px solid rgba(230,203,144,0.18);';
        expHeading.textContent = isVi ? 'Địa Danh Anime Mở Rộng' : 'Anime Landmarks';
        list.appendChild(expHeading);
        EXPANSION_WARP_DESTINATIONS.forEach((dest) => appendDestCard(dest, false));

        if (window.TeleTermIcons) {
            window.TeleTermIcons.hydrate(modal);
        }

        modal.classList.remove('hidden');
        list.querySelector('button:not(:disabled)')?.focus({ preventScroll: true });
    }

    closeWarpModal() {
        const modal = document.getElementById('modal-torii-warp');
        if (modal) modal.classList.add('hidden');
        window.openWorld3D?.canvas?.focus({ preventScroll: true });
    }

    executeWarp(destination) {
        if (this.isWarping || !destination) return;
        this.isWarping = true;
        const world = window.openWorld3D;
        world?.clearPlayerInput();

        // Play warp chord audio
        this.playWarpSound();

        // 1. Flash effect
        if (this.flashOverlay) {
            this.flashOverlay.style.opacity = '1';
        }

        // 2. Camera FOV Punch
        const origFov = window.openWorld3D?.camera?.fov || 75;
        if (window.openWorld3D?.camera) {
            window.openWorld3D.camera.fov = Math.min(100, origFov + 18);
            window.openWorld3D.camera.updateProjectionMatrix();
        }

        setTimeout(() => {
            try {
                const x = destination.pos.x + (destination.spawnOffset?.x ?? 0);
                const z = destination.pos.z + (destination.spawnOffset?.z ?? 2.5);
                const y = world?.getTerrainHeight(x, z) ?? this.terrain?.getTerrainHeight?.(x, z) ?? 0;
                const region = world?.worldComposition.regions.getRegionAt(x, z).id;
                const clear = world?.collisionSystem.resolveCollision(x, z, x, z);
                const surface = world?.surfaceDetector.detectSurface(x, z);
                if (!Number.isFinite(y) || (!destination.isExpansion && region && region !== destination.region) ||
                    (clear && Math.hypot(clear.x - x, clear.z - z) > 0.1 && !destination.isExpansion) ||
                    (surface && !surface.walkable && !destination.isExpansion)) {
                    throw new Error('Landing is unavailable');
                }
                if (this.onWarp) this.onWarp({ x, y, z });
                else world?.teleportPlayer(x, z);
                window.teletermNetwork?.sendPlayerMove?.({ x, y, z });

                const isVi = window.TeleTermI18n?.getLanguage() === 'vi';
                const name = isVi ? destination.vi : destination.title;
                this.onToast(isVi ? `Đã dịch chuyển đến ${name}!` : `Warped to ${name}!`, 'success');
            } catch (error) {
                console.error('[ToriiWarpSystem] Could not warp to', destination.id, error);
                const isVi = window.TeleTermI18n?.getLanguage() === 'vi';
                this.onToast(isVi ? 'Không thể dịch chuyển.' : 'Could not travel to this destination.', 'error');
            } finally {
                this.restoreWarpView(origFov);
            }
        }, 320);
    }

    restoreWarpView(originalFov) {
        if (this.flashOverlay) this.flashOverlay.style.opacity = '0';
        const camera = window.openWorld3D?.camera;
        const startFov = camera?.fov ?? originalFov;
        const start = performance.now();
        const restore = () => {
            const progress = Math.min(1, (performance.now() - start) / 300);
            if (camera) {
                camera.fov = THREE.MathUtils.lerp(startFov, originalFov, 1 - (1 - progress) ** 3);
                camera.updateProjectionMatrix();
            }
            if (progress < 1) requestAnimationFrame(restore);
            else this.isWarping = false;
        };
        requestAnimationFrame(restore);
    }

    playWarpSound() {
        try {
            const audioCtx = window.getSharedAudioContext ? window.getSharedAudioContext() : (window.audioContextManager?.getContext() || window._teletermAudioCtx);
            if (!audioCtx) return;

            const osc = audioCtx.createOscillator();
            const gain = audioCtx.createGain();

            osc.type = 'sine';
            osc.frequency.setValueAtTime(440, audioCtx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(880, audioCtx.currentTime + 0.35);

            gain.gain.setValueAtTime(0.2, audioCtx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.45);

            osc.connect(gain);
            gain.connect(audioCtx.destination);

            osc.start();
            osc.stop(audioCtx.currentTime + 0.46);
        } catch (e) {
            // Audio context not ready
        }
    }
}
