import * as THREE from '/vendor/three/build/three.module.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { HUB_DECK, HUB_DESKS, HUB_STOOLS, CHERRY_GROVE_BENCH } from './hub-layout.js';
import { ALPINE_OVERLOOK, MAPLE_PONDSIDE, TEA_PAVILION, TEA_STEPS, TEA_PAVERS, VILLAGE_BOARD, VILLAGE_COURT, getOverlookFloor } from './landmark-layout.js';
import { batchFurniture, buildDeveloperHubFurniture, buildParkBench, createFurnitureMaterials } from './hub-furniture.js?v=5';
import { buildVillage, carpentry } from './village-carpentry.js';
import { enhanceTeaPavilionWithWisteria } from './wisteria-pavilion.js';

function mergeLandmarkGeometries(geos, preserveUv = true) {
    if (!geos.length) return null;
    if (geos.length === 1) return geos[0];
    const hasMixedIndex = geos.some(g => g.index) && geos.some(g => !g.index);
    const hasAllUv = preserveUv && geos.every(g => g.attributes.uv);
    const hasAllColor = geos.every(g => g.attributes.color);
    const normalized = geos.map(g => {
        const src = hasMixedIndex && g.index ? g.toNonIndexed() : g.clone();
        if (!src.attributes.normal) src.computeVertexNormals();
        for (const attrName of Object.keys(src.attributes)) {
            if (attrName === 'position' || attrName === 'normal') continue;
            if (attrName === 'uv' && hasAllUv) continue;
            if (attrName === 'color' && hasAllColor) continue;
            src.deleteAttribute(attrName);
        }
        return src;
    });
    const merged = mergeGeometries(normalized);
    for (const g of normalized) g.dispose();
    return merged;
}

function bakeColorAttribute(geo, color) {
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
 * LANDMARKS & ENVIRONMENTAL STORYTELLING SYSTEM
 * Implements Section 40, 48, and 49 of TeleTerm Living Open World Master Spec v3.
 * Features:
 * - Developer Hub & Co-working Deck: Coding desks, glowing laptops, cafe counter, coffee cups
 * - Public Hologram Terminal Kiosk & Info Pillar
 * - Countryside Village: Notice board, retro vending machine, stone lanterns
 * - Hilltop Alpine Panorama Viewpoint & Observation Telescope
 * - Wayside Cherry Blossom Bench, Vintage Bicycle, Utility Poles & Wires
 */
/**
 * In-World Dynamic ConPTY Terminal Canvas Streamer
 * Streams real-time terminal output, test results and system status
 * onto Three.js 3D monitor and laptop screens via dynamic CanvasTexture.
 */
class TerminalCanvasStreamer {
    constructor() {
        this.width = 512;
        this.height = 256;
        this.canvas = document.createElement('canvas');
        this.canvas.width = this.width;
        this.canvas.height = this.height;
        this.ctx = this.canvas.getContext('2d');
        this.texture = new THREE.CanvasTexture(this.canvas);
        this.texture.colorSpace = THREE.SRGBColorSpace;
        this.texture.generateMipmaps = false;
        this.texture.minFilter = THREE.LinearFilter;
        this.texture.magFilter = THREE.LinearFilter;

        this.lines = [
            '// TELETERM 3D CONPTY LIVE STREAM',
            '=======================================',
            'SESSION: PowerShell [conpty-active]',
            'RUNTIME: Three.js WebGL + ConPTY',
            'BIOME: Eastern Sakura Grove Hub',
            'STATUS: Ready for commands & tests...',
            '---------------------------------------',
            '$ Waiting for live execution stream...'
        ];
        this.maxLines = 11;
        this.dirty = true;
        this.cursorVisible = true;
        this.lastRenderTime = 0;
        this.systemStatus = { cpu: 18, testStatus: 'IDLE' };

        this.render(0);

        if (typeof window !== 'undefined') {
            window.addEventListener('teleterm:terminal-output', (e) => {
                if (e.detail?.data) this.appendData(e.detail.data);
            });
            window.addEventListener('teleterm:verification-status', (e) => {
                if (e.detail?.status) {
                    this.systemStatus.testStatus = e.detail.status;
                    this.appendData(`[TEST] Verification Status: ${e.detail.status}`);
                }
            });
        }
    }

    stripAnsi(text) {
        if (!text) return '';
        return text
            .replace(/\x1b\][^\x07\x1b]*(\x07|\x1b\\|[\n\r])/g, '') // OSC sequences (window titles, shell hooks)
            .replace(/\x1b\[[0-9;?<=>]*[a-zA-Z~]/g, '')             // CSI sequences (colors, cursor, dec modes)
            .replace(/\x1b[()][AB012]/g, '')                         // Character set selection
            .replace(/\x1b[@-Z\\-_]/g, '')                           // 2-character escape sequences
            .replace(/[\x00-\x08\x0b-\x0c\x0e-\x1f\x7f]/g, '')       // C0 control codes
            .replace(/\r/g, '');
    }

    appendData(text) {
        if (!text) return;
        const clean = this.stripAnsi(text);
        const newLines = clean.split('\n').map(l => l.trimEnd()).filter(l => l.length > 0);

        for (const line of newLines) {
            this.lines.push(line.length > 46 ? line.slice(0, 46) + '…' : line);
        }

        while (this.lines.length > this.maxLines) {
            this.lines.shift();
        }
        this.dirty = true;
    }

    update(time) {
        const blink = Math.floor(time * 2.5) % 2 === 0;
        if (blink !== this.cursorVisible) {
            this.cursorVisible = blink;
            this.dirty = true;
        }

        const now = (typeof performance !== 'undefined') ? performance.now() : Date.now();
        // Throttle texture uploads to ~30 FPS (at least 33ms interval) to prevent GPU bandwidth thrashing
        if (this.dirty && (now - this.lastRenderTime >= 33)) {
            this.lastRenderTime = now;
            this.render(time);
            this.texture.needsUpdate = true;
            this.dirty = false;
        }
    }

    render(time) {
        const ctx = this.ctx;
        const w = this.width;
        const h = this.height;

        ctx.fillStyle = '#050813';
        ctx.fillRect(0, 0, w, h);

        // Scanlines
        ctx.fillStyle = 'rgba(0, 240, 255, 0.04)';
        for (let y = 0; y < h; y += 4) {
            ctx.fillRect(0, y, w, 1);
        }

        // Header
        ctx.fillStyle = '#0c1427';
        ctx.fillRect(0, 0, w, 28);
        ctx.fillStyle = '#00f0ff';
        ctx.fillRect(0, 27, w, 1);

        const dotColor = this.systemStatus.testStatus === 'FAILED' ? '#f43f5e' :
                         this.systemStatus.testStatus === 'PASSED' ? '#10b981' : '#00f0ff';
        ctx.fillStyle = dotColor;
        ctx.beginPath();
        ctx.arc(14, 14, 5, 0, Math.PI * 2);
        ctx.fill();

        ctx.font = 'bold 12px "JetBrains Mono", Consolas, monospace';
        ctx.fillStyle = '#38bdf8';
        ctx.fillText('CONPTY TERMINAL STREAM', 26, 18);

        ctx.font = '11px "JetBrains Mono", Consolas, monospace';
        ctx.fillStyle = '#94a3b8';
        ctx.fillText(`TESTS: ${this.systemStatus.testStatus}`, w - 140, 18);

        // Lines
        ctx.font = '13px "JetBrains Mono", Consolas, monospace';
        const startY = 48;
        const lineHeight = 18;

        for (let i = 0; i < this.lines.length; i++) {
            const line = this.lines[i];
            const y = startY + i * lineHeight;

            if (line.includes('PASS') || line.includes('[OK]') || line.includes('PASSED')) {
                ctx.fillStyle = '#34d399';
            } else if (line.includes('FAIL') || line.includes('Error') || line.includes('FAILED')) {
                ctx.fillStyle = '#f43f5e';
            } else if (line.startsWith('$') || line.startsWith('>')) {
                ctx.fillStyle = '#38bdf8';
            } else if (line.startsWith('//') || line.includes('=')) {
                ctx.fillStyle = '#fbcfe8';
            } else {
                ctx.fillStyle = '#cbd5e1';
            }

            ctx.fillText(line, 14, y);

            if (i === this.lines.length - 1 && this.cursorVisible) {
                const textWidth = ctx.measureText(line).width;
                ctx.fillStyle = '#00f0ff';
                ctx.fillRect(16 + textWidth, y - 11, 8, 14);
            }
        }
    }
}

export class LandmarksSystem {
    constructor(scene, terrainSystem) {
        this.scene = scene;
        this.terrainSystem = terrainSystem;
        this.terminalCanvasStreamer = new TerminalCanvasStreamer();
        this.lanternLights = [];
        this.lanternMaterials = [];
        this.wisteriaPavilion = null;
        this._lastUpdateTime = null;
        this._pendingSignposts = null;
        this._stoneLanternStoneMat = null;
        this._stoneLanternGlowMat = null;
        this._utilityPoleMat = null;
        this.furnitureMaterials = createFurnitureMaterials();

        if (typeof window !== 'undefined') {
            window.teletermStreamOutput = (text) => this.terminalCanvasStreamer.appendData(text);
        }
    }

    build() {
        const startIdx = this.scene ? this.scene.children.length : 0;
        this._pendingSignposts = [];

        // 1. DEVELOPER HUB & CO-WORKING DECK (Main Social & Coding Space)
        this.buildDeveloperHubDeck();
        buildVillage(this.scene, this.terrainSystem, this.furnitureMaterials.paper);

        // 2. WAYSIDE SAKURA BENCH (Under blooming cherry tree - clear unencumbered vista)
        this.buildWoodenBench(5.5, -6.0, -0.3);

        // 2b. RIVER VALLEY VISTA BENCH (Overlooking river meander & arched bridge on north bluff)
        this.buildWoodenBench(8.5, 19.2, -Math.PI * 0.22);

        // 2c. CHERRY GROVE HILLSIDE BENCH (Under sakura canopy on east hill)
        const { x, z, rotationY } = CHERRY_GROVE_BENCH;
        this.buildWoodenBench(x, z, rotationY);

        // 3. VILLAGE SQUARE LANDMARKS: Notice Board, Retro Vending Machine & Vintage Bicycle Parking
        // Placed along East side of village road in a dedicated rural rest stop (completely clear of rice fields)
        this.buildVillageCourtyard();
        this.buildVillageNoticeBoard(VILLAGE_BOARD.x, VILLAGE_BOARD.z, 0.0);
        this.buildRetroVendingMachine(3.6, -21.5, -Math.PI * 0.5);
        this.buildVintageBicycle(3.8, -19.5, -Math.PI * 0.45);

        // 4. HILLTOP ALPINE PANORAMA VIEWPOINT (Overlook snow peaks)
        this.buildHilltopPanoramaViewpoint(ALPINE_OVERLOOK.x, ALPINE_OVERLOOK.z);

        // 5. JAPANESE COUNTRYSIDE UTILITY POLES & OVERHEAD WIRES
        this.buildUtilityPoles();

        // 6. WEATHERED STONE LANTERNS (Warm ambient lighting at night)
        this.buildStoneLantern(-0.15, -12.6);
        this.buildStoneLantern(3.2, -23.8);
        this.buildStoneLantern(14.55, -14.35);

        // 7. RUSTIC WOODEN DIRECTION SIGNPOSTS
        this.buildSignpost(4.5, -2.5, 0.2, 'SAKURA HUB');
        this.buildSignpost(1.35, 18.5, 2.8, 'RIVER  /  BEACH');
        this.buildSignpost(0.58, 2.05, 1.38, 'RICE TERRACES');
        this.buildSignpost(5.35, 13.64, -1.5, 'CAMPFIRE');
        this.buildSignpost(-5.6, -21.25, 1.9, 'TEA  /  ONSEN');
        this.buildSignpost(2.4, -30.25, -0.36, 'SUMMIT TRAIL');

        // 8. RUSTIC RIVERSIDE CAMPFIRE — Upgraded to full CampfireSocialSystem with Lofi Radio & Seating
        // this.buildCampfire(12.5, 19.2);

        // 9. ZEN TEA PAVILION (Bamboo Meditation Forest at Northwest)
        this.buildZenTeaPavilion(TEA_PAVILION.x, TEA_PAVILION.z);

        // 10. MAPLE STREAM REST STOP (Autumn Maple Valley at Northeast)
        this.buildMapleStreamRestStop(42.0, -32.0);

        // Flush all collected trail signposts into 1 shared atlas + 1 cameraSolid board batch
        this._flushSignposts();

        // Normalize non-hero landmark shadow casting BEFORE cross-landmark static batching
        for (const landmark of this.scene.children.slice(startIdx)) {
            if (landmark.name === 'DeveloperHub' || landmark.name === 'HillsideCottage') continue;
            landmark.traverse(child => {
                if (child.isMesh) {
                    const name = child.name;
                    const majorCaster = /Canopy|umbrella|PavilionRoof|NoticeBoard/.test(name);
                    if (!majorCaster) child.castShadow = false;
                }
            });
        }

        // Batch all static landmark meshes by material / PBR vertex-color bucket
        this._batchStaticLandmarks(startIdx);
    }

    _batchLocalGroupByVertexColor(group, namePrefix) {
        group.updateMatrixWorld(true);
        const inverse = new THREE.Matrix4().copy(group.matrixWorld).invert();
        const relMatrix = new THREE.Matrix4();
        const buckets = new Map();
        const sources = [];

        group.traverse(obj => {
            if (!obj.isMesh || obj.isInstancedMesh || obj.isSkinnedMesh || !obj.geometry || !obj.material) return;
            if (obj.userData?.isDynamic || obj.material.transparent) return;
            const mat = obj.material;
            let key;
            let useVertexColor = false;
            if (mat.isMeshStandardMaterial && !mat.map && !mat.normalMap && !mat.roughnessMap && !(mat.emissive && mat.emissive.getHex() !== 0)) {
                const isMetal = (mat.metalness ?? 0) >= 0.35 ? 1 : 0;
                key = `vc:${isMetal}:${mat.side}:${obj.castShadow ? 1 : 0}`;
                useVertexColor = true;
            } else {
                key = `mat:${mat.id}:${obj.castShadow ? 1 : 0}`;
            }
            if (!buckets.has(key)) buckets.set(key, { useVertexColor, meshes: [] });
            buckets.get(key).meshes.push(obj);
            sources.push(obj);
        });

        for (const [key, entry] of buckets.entries()) {
            const { useVertexColor, meshes } = entry;
            if (!useVertexColor && meshes.length < 2) continue;
            const geos = [];
            let roughSum = 0;
            let metalSum = 0;
            for (const mesh of meshes) {
                relMatrix.multiplyMatrices(inverse, mesh.matrixWorld);
                const geo = mesh.geometry.clone().applyMatrix4(relMatrix);
                if (useVertexColor) {
                    bakeColorAttribute(geo, mesh.material.color);
                    roughSum += (mesh.material.roughness ?? 0.8);
                    metalSum += (mesh.material.metalness ?? 0);
                }
                geos.push(geo);
            }
            const merged = mergeLandmarkGeometries(geos, !useVertexColor);
            for (const g of geos) g.dispose();
            if (!merged) continue;
            merged.computeBoundingSphere();

            const first = meshes[0];
            const material = useVertexColor
                ? new THREE.MeshStandardMaterial({
                    vertexColors: true,
                    roughness: roughSum / meshes.length,
                    metalness: metalSum / meshes.length,
                    side: first.material.side
                })
                : first.material;

            const batched = new THREE.Mesh(merged, material);
            batched.name = `${namePrefix}_${key}`;
            batched.castShadow = first.castShadow;
            batched.receiveShadow = true;
            group.add(batched);

            for (const mesh of meshes) {
                mesh.removeFromParent();
                mesh.geometry.dispose();
            }
        }
    }

    _batchStaticLandmarks(startIdx) {
        if (!this.scene) return;
        this.scene.updateMatrixWorld(true);
        const lanternMatSet = new Set(this.lanternMaterials);
        const buckets = new Map();
        const skipRoots = new Set([this.parkedBike].filter(Boolean));
        if (this.wisteriaPavilion?.group) skipRoots.add(this.wisteriaPavilion.group);

        const collect = (obj) => {
            if (!obj || skipRoots.has(obj) || obj.userData?.isDynamic || obj.userData?.skipBatch) return;
            if (obj.name === 'DeveloperHub' || obj.name === 'HillsideCottage' || obj.name === 'HanamiLanternWalk' || obj.name === 'WisteriaRainPavilion') return;
            if (obj.isMesh && !obj.isInstancedMesh && !obj.isSkinnedMesh && !obj.name && obj.geometry && obj.material) {
                const mat = obj.material;
                if (!mat.transparent && !(mat.isMeshBasicMaterial && mat.map)) {
                    const camSolid = obj.userData?.cameraSolid ? 1 : 0;
                    const cast = obj.castShadow ? 1 : 0;
                    const isLanternMat = lanternMatSet.has(mat);
                    const hasEmissive = !!(mat.emissive && mat.emissive.getHex() !== 0);
                    let key;
                    let useVertexColor = false;

                    if (isLanternMat || hasEmissive || mat.map || mat.normalMap || mat.roughnessMap || !mat.isMeshStandardMaterial || mat.isMeshPhysicalMaterial) {
                        key = `mat:${mat.id}:${cast}:${mat.side}:${camSolid}`;
                    } else {
                        const isMetal = (mat.metalness ?? 0) >= 0.35 ? 1 : 0;
                        key = `vc:${isMetal}:${cast}:${mat.side}:${camSolid}`;
                        useVertexColor = true;
                    }
                    if (!buckets.has(key)) {
                        buckets.set(key, { useVertexColor, camSolid: !!camSolid, meshes: [] });
                    }
                    buckets.get(key).meshes.push(obj);
                }
            }
            for (const child of obj.children) collect(child);
        };

        for (const root of this.scene.children.slice(startIdx)) {
            collect(root);
        }

        const batchGroup = new THREE.Group();
        batchGroup.name = 'LandmarksStaticBatches';
        let batchIndex = 0;

        for (const entry of buckets.values()) {
            const { useVertexColor, camSolid, meshes } = entry;
            if (meshes.length < 2) continue;
            const geos = [];
            let roughSum = 0;
            let metalSum = 0;
            for (const mesh of meshes) {
                const geo = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld);
                if (useVertexColor) {
                    bakeColorAttribute(geo, mesh.material.color);
                    roughSum += (mesh.material.roughness ?? 0.8);
                    metalSum += (mesh.material.metalness ?? 0);
                }
                geos.push(geo);
            }
            const merged = mergeLandmarkGeometries(geos, !useVertexColor);
            for (const g of geos) g.dispose();
            if (!merged) continue;
            merged.computeBoundingSphere();

            const first = meshes[0];
            const material = useVertexColor
                ? new THREE.MeshStandardMaterial({
                    vertexColors: true,
                    roughness: roughSum / meshes.length,
                    metalness: metalSum / meshes.length,
                    side: first.material.side
                })
                : first.material;

            const mesh = new THREE.Mesh(merged, material);
            mesh.name = `LandmarksBatch_${batchIndex++}`;
            mesh.castShadow = first.castShadow;
            mesh.receiveShadow = !first.material.isMeshBasicMaterial && !lanternMatSet.has(first.material);
            if (camSolid) mesh.userData.cameraSolid = true;
            batchGroup.add(mesh);

            for (const src of meshes) {
                src.removeFromParent();
                src.geometry.dispose();
            }
        }

        if (batchGroup.children.length > 0) {
            this.scene.add(batchGroup);
        }
    }

    /**
     * Injects exact geometry-derived world Y coordinates into InteractionManager
     * for all raised platforms (Hub timber deck, Zen Tea Pavilion tatami mats).
     */
    syncAnchorPositions(interactionManager) {
        if (!interactionManager) return;
        const hubAnchors = [
            ...HUB_DESKS.map(desk => desk.id), ...HUB_STOOLS.map(stool => stool.id),
            'hub_kiosk_terminal', 'hub_barista_spot'
        ];
        for (const id of hubAnchors) interactionManager.setAnchorWorldY(id, HUB_DECK.surfaceY);

        // 2. Zen Tea Pavilion tatami mats top surface (pavilion group Y + matGroup Y + half mat height)
        const pavGroupY = this.terrainSystem.getTerrainHeight(TEA_PAVILION.x, TEA_PAVILION.z);
        const tatamiTopY = pavGroupY + 0.25 + 0.015;
        interactionManager.setAnchorWorldY('bamboo_tea_mat_1', tatamiTopY);
        interactionManager.setAnchorWorldY('bamboo_tea_mat_2', tatamiTopY);

        // Ground all outdoor anchors (benches, stools, vending machine, bike)
        interactionManager.syncAnchorHeights();
        const { x, z } = ALPINE_OVERLOOK.telescope;
        interactionManager.setAnchorWorldY('alpine_overlook_telescope', getOverlookFloor(this.terrainSystem, x, z));
    }

    buildDeveloperHubDeck() {
        const hub = buildDeveloperHubFurniture(this.terrainSystem, this.furnitureMaterials, this.terminalCanvasStreamer.texture);
        const lamp = new THREE.PointLight(0xffbb76, 0, 8, 2);
        lamp.position.set(1.72, 2.42, 0.52);
        hub.add(lamp);
        this.lanternLights.push(lamp);
        this.lanternMaterials.push(this.furnitureMaterials.paper);
        this.scene.add(hub);
    }

    buildVillageCourtyard() {
        const { x, z, width, depth, surfaceLift } = VILLAGE_COURT;
        const columns = 13;
        const rows = 12;
        const stepX = width / columns;
        const stepZ = depth / rows;
        const thickness = 0.046;
        const tile = new THREE.BoxGeometry(stepX - 0.017, thickness, stepZ - 0.017);
        const stone = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96 });
        const beddingGeometry = new THREE.PlaneGeometry(width, depth, columns, rows);
        beddingGeometry.rotateX(-Math.PI / 2);
        const beddingPositions = beddingGeometry.getAttribute('position');
        for (let i = 0; i < beddingPositions.count; i++) {
            const wx = x + beddingPositions.getX(i);
            const wz = z + beddingPositions.getZ(i);
            beddingPositions.setY(i, this.terrainSystem.getTerrainHeight(wx, wz) + 0.012);
        }
        beddingGeometry.computeVertexNormals();
        const bedding = new THREE.Mesh(beddingGeometry, new THREE.MeshStandardMaterial({ color: 0x756e61, roughness: 1 }));
        bedding.position.set(x, 0, z);
        bedding.receiveShadow = true;
        this.scene.add(bedding);

        const slabs = new THREE.InstancedMesh(tile, stone, columns * rows);
        slabs.name = 'VillageFlagstoneCourt';
        slabs.receiveShadow = true;
        const colors = [0x8c8574, 0xa59c86, 0x9e998c, 0xaba899, 0x777b72].map(color => new THREE.Color(color));
        const transform = new THREE.Object3D();
        const up = new THREE.Vector3(0, 1, 0);
        for (let row = 0; row < rows; row++) {
            for (let col = 0; col < columns; col++) {
                const wx = x + (col + 0.5) * stepX - width / 2;
                const wz = z + (row + 0.5) * stepZ - depth / 2;
                const edge = row === 0 || col === 0 || row === rows - 1 || col === columns - 1;
                const index = row * columns + col;
                transform.position.set(wx, this.terrainSystem.getTerrainHeight(wx, wz) + surfaceLift - thickness / 2, wz);
                transform.quaternion.setFromUnitVectors(up, this.terrainSystem.getTerrainNormal(wx, wz));
                transform.updateMatrix();
                slabs.setMatrixAt(index, transform.matrix);
                slabs.setColorAt(index, colors[edge ? 4 : (row * 7 + col * 11 + (index % 7)) % 4]);
            }
        }
        slabs.computeBoundingSphere();
        this.scene.add(slabs);
    }

    /**
     * VILLAGE COMMUNITY NOTICE BOARD
     */
    buildVillageNoticeBoard(x, z, rotY) {
        const boardGroup = new THREE.Group();
        const ty = this.terrainSystem.getTerrainHeight(x, z) + VILLAGE_COURT.surfaceLift;
        boardGroup.position.set(x, ty, z);
        boardGroup.rotation.y = rotY;

        boardGroup.name = 'VillageNoticeBoard';
        const { walnut, frame, oxide } = this.furnitureMaterials;
        for (const x of [-1.02, 1.02]) {
            const post = new THREE.Mesh(new THREE.BoxGeometry(0.13, 2.16, 0.14), walnut);
            post.position.set(x, 1.08, 0);
            boardGroup.add(post);
            const shoe = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.17, 0.23, 1, 0.019), frame);
            shoe.position.set(x, 0.079, 0);
            boardGroup.add(shoe);
        }
        const backBoard = new THREE.Mesh(new RoundedBoxGeometry(2.05, 1.08, 0.10, 1, 0.028), walnut);
        backBoard.position.set(0, 1.35, 0);
        boardGroup.add(backBoard);

        for (const z of [-0.18, 0.18]) {
            const roof = new THREE.Mesh(new THREE.BoxGeometry(2.35, 0.085, 0.40), oxide);
            roof.position.set(0, 2.13, z);
            roof.rotation.x = Math.sign(z) * 0.32;
            boardGroup.add(roof);
        }

        const canvas = document.createElement('canvas');
        canvas.width = 768;
        canvas.height = 384;
        const ctx = canvas.getContext('2d');
        const map = new THREE.CanvasTexture(canvas);
        map.colorSpace = THREE.SRGBColorSpace;
        const poster = new THREE.Mesh(new THREE.PlaneGeometry(1.89, 0.95), new THREE.MeshBasicMaterial({ map }));
        map.anisotropy = 4;
        const paint = () => {
            const vi = window.TeleTermI18n?.currentLang === 'vi';
            ctx.fillStyle = '#304944';
            ctx.fillRect(0, 0, 768, 384);
            ctx.fillStyle = '#f7e4be';
            ctx.font = 'bold 56px Georgia, serif';
            ctx.textAlign = 'center';
            ctx.fillText(vi ? 'Làng Sakura' : 'Sakura Village', 384, 68);
            const destinations = vi
                ? [['SÂN','SAKURA'], ['SÔNG','BẾN TÀU'], ['ONSEN','RỪNG TRE']]
                : [['SAKURA','TERRACE'], ['RIVER','& PIER'], ['BAMBOO','ONSEN']];
            const colors = ['#e6d9ba', '#cddbdd', '#e0bda9'];
            for (const [i, title] of destinations.entries()) {
                const px = 30 + i * 244;
                ctx.fillStyle = colors[i];
                ctx.fillRect(px, 98, 218, 248);
                ctx.fillStyle = '#a65543';
                ctx.beginPath();
                ctx.arc(px + 109, 110, 6, 0, 2 * Math.PI);
                ctx.fill();
                ctx.fillStyle = '#172e29';
                ctx.font = 'bold 40px system-ui, sans-serif';
                ctx.fillText(title[0], px + 109, 169, 196);
                ctx.fillText(title[1], px + 109, 214, 196);
                ctx.strokeStyle = '#6b8474';
                ctx.lineWidth = 7;
                ctx.beginPath();
                ctx.moveTo(px + 37, 312);
                ctx.quadraticCurveTo(px + 102, 324 - i * 45, px + 136, 252 + i * 19);
                ctx.lineTo(px + 182, 247);
                ctx.stroke();
            }
            map.needsUpdate = true;
        };
        paint();
        window.addEventListener('teleterm-language-changed', paint);
        map.addEventListener('dispose', () => window.removeEventListener('teleterm-language-changed', paint));
        poster.position.set(0, 1.35, 0.053);
        boardGroup.add(poster);
        // Batching removes the original mesh. Keep only the static panel transform.
        poster.updateWorldMatrix(true, false);
        this.villagePoster = { matrix: poster.matrixWorld.clone(), ...poster.geometry.parameters };
        batchFurniture(boardGroup);
        this.scene.add(boardGroup);
    }

    /**
     * RETRO JAPANESE VENDING MACHINE (Red/White nostalgic drinks)
     */
    buildRetroVendingMachine(x, z, rotY) {
        const vm = new THREE.Group();
        const ty = this.terrainSystem.getTerrainHeight(x, z) + VILLAGE_COURT.surfaceLift;
        vm.position.set(x, ty, z);
        vm.rotation.y = rotY;

        vm.name = 'VillageVendingMachine';
        const { oxide, ceramic, frame, jade, brass, paper } = this.furnitureMaterials;
        const box = (material, dimensions, position, radius = 0.02) => {
            const part = new THREE.Mesh(new RoundedBoxGeometry(...dimensions, 1, radius), material);
            part.position.set(...position);
            part.receiveShadow = true;
            vm.add(part);
        };
        box(oxide, [0.88, 1.68, 0.64], [0, 0.94, 0], 0.065);
        box(frame, [0.69, 0.70, 0.065], [-0.02, 1.11, 0.341]);
        box(ceramic, [0.76, 0.20, 0.06], [0, 1.63, 0.337], 0.028);
        box(frame, [0.52, 0.16, 0.07], [-0.063, 0.44, 0.355]);
        box(brass, [0.085, 0.19, 0.045], [0.304, 0.71, 0.355], 0.01);
        box(frame, [1.54, 0.105, 0.99], [0.17, 0.047, -0.027], 0.026);
        box(jade, [0.33, 0.63, 0.36], [0.69, 0.37, 0.018], 0.039);
        box(frame, [0.33, 0.095, 0.36], [0.69, 0.69, 0.018], 0.029);
        const glass = new THREE.MeshStandardMaterial({ color: 0xcde6df, transparent: true, depthWrite: false, opacity: 0.18, roughness: 0.23 });
        box(glass, [0.65, 0.65, 0.018], [-0.02, 1.11, 0.44], 0.008);

        const cans = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.040, 0.039, 0.125, 9), ceramic, 15);
        const matrix = new THREE.Matrix4();
        const tint = [0x6eac89, 0xe8ba71, 0xca8067, 0x549e94, 0xaab564].map(value => new THREE.Color(value));
        for (let row = 0; row < 3; row++) {
            const y = 0.844 + row * 0.205;
            box(paper, [0.62, 0.018, 0.084], [-0.02, y, 0.394], 0.006);
            for (let column = 0; column < 5; column++) {
                const index = row * 5 + column;
                matrix.makeTranslation(-0.265 + column * 0.12, y + 0.073, 0.397);
                cans.setMatrixAt(index, matrix);
                cans.setColorAt(index, tint[(row + column) % tint.length]);
            }
        }
        vm.add(cans);
        batchFurniture(vm);

        this.scene.add(vm);
    }

    /**
     * HILLTOP ALPINE PANORAMA VIEWPOINT & OBSERVATION TELESCOPE
     */
    buildHilltopPanoramaViewpoint(x, z) {
        const vp = new THREE.Group();
        const ty = this.terrainSystem.getTerrainHeight(x, z);
        vp.position.set(x, ty, z);

        // Panoramic Bench facing distant snowy alpine massif
        this.buildWoodenBench(x, z, ALPINE_OVERLOOK.benchYaw, getOverlookFloor(this.terrainSystem, x, z));

        // Articulated Scenic Park Observation Telescope (Mounted on left side of panoramic bench)
        const castIronMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, metalness: 0.88, roughness: 0.35 });
        const enamelMat = new THREE.MeshStandardMaterial({ color: 0x334155, metalness: 0.65, roughness: 0.3 });
        const brassMat = new THREE.MeshStandardMaterial({ color: 0xd97706, metalness: 0.85, roughness: 0.22 });
        const lensMat = new THREE.MeshPhysicalMaterial({
            color: 0x0284c7,
            metalness: 0.1,
            roughness: 0.05,
            clearcoat: 1.0,
            clearcoatRoughness: 0.05
        });
        const rubberMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.95 });

        const tele = new THREE.Group();
        const { x: teleX, z: teleZ, rotationY } = ALPINE_OVERLOOK.telescope;
        const teleY = getOverlookFloor(this.terrainSystem, teleX, teleZ);
        tele.position.set(teleX, teleY, teleZ);
        tele.rotation.y = rotationY;
        tele.name = 'AlpineOverlookTelescope';

        // 1. Stepped Octagonal Cast-Iron Base Plate with non-slip standing platform
        const basePlate = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.40, 0.06, 8), castIronMat);
        basePlate.position.y = 0.03;
        basePlate.castShadow = true;
        basePlate.receiveShadow = true;
        tele.add(basePlate);

        const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.26, 0.06, 8), castIronMat);
        collar.position.y = 0.09;
        collar.castShadow = true;
        tele.add(collar);

        // Non-slip standing step platform for children / viewing comfort
        const stepPlatform = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.10, 0.28), castIronMat);
        stepPlatform.position.set(0, 0.05, 0.32);
        stepPlatform.castShadow = true;
        stepPlatform.receiveShadow = true;
        tele.add(stepPlatform);

        // 2. Fluted Pedestal Column
        const lowerCol = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.11, 0.52, 12), enamelMat);
        lowerCol.position.y = 0.36;
        lowerCol.castShadow = true;
        tele.add(lowerCol);

        const midRing = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.105, 0.04, 12), brassMat);
        midRing.position.y = 0.63;
        tele.add(midRing);

        const upperCol = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.42, 12), enamelMat);
        upperCol.position.y = 0.85;
        upperCol.castShadow = true;
        tele.add(upperCol);

        // Coin/Token Mechanism Box with brass coin slot
        const coinBox = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.16, 0.10), castIronMat);
        coinBox.position.set(0, 0.88, 0.07);
        coinBox.castShadow = true;
        tele.add(coinBox);

        const coinSlot = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.015, 0.01), brassMat);
        coinSlot.position.set(0, 0.92, 0.125);
        tele.add(coinSlot);

        // 3. Swivel Yolk Mount
        const yolkHub = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.08, 12), castIronMat);
        yolkHub.position.y = 1.08;
        tele.add(yolkHub);

        [-0.105, 0.105].forEach(ax => {
            const arm = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.20, 0.07), castIronMat);
            arm.position.set(ax, 1.18, 0);
            arm.castShadow = true;
            tele.add(arm);

            const knob = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.025, 12), brassMat);
            knob.rotation.z = Math.PI / 2;
            knob.position.set(ax * 1.25, 1.24, 0);
            tele.add(knob);
        });

        // 4. Optical head aligned with the pond below the overlook.
        const headGroup = new THREE.Group();
        headGroup.position.set(0, 1.24, 0);
        const target = ALPINE_OVERLOOK.telescope.target;
        headGroup.rotation.x = Math.atan2(target.y - teleY - 1.24, Math.hypot(target.x - teleX, target.z - teleZ));

        // Central prism housing
        const prismBox = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.10, 0.22), enamelMat);
        prismBox.castShadow = true;
        headGroup.add(prismBox);

        // Top focus adjustment dial
        const focusDial = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.02, 12), brassMat);
        focusDial.position.set(0, 0.06, -0.02);
        headGroup.add(focusDial);

        // Twin Optical Barrels (Binocular design)
        [-0.055, 0.055].forEach(bx => {
            // Main barrel
            const barrel = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.046, 0.38, 12), enamelMat);
            barrel.rotation.x = Math.PI / 2;
            barrel.position.set(bx, 0, -0.16);
            barrel.castShadow = true;
            headGroup.add(barrel);

            // Objective lens sunshade hood
            const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.044, 0.08, 12), castIronMat);
            hood.rotation.x = Math.PI / 2;
            hood.position.set(bx, 0, -0.38);
            headGroup.add(hood);

            // Antireflective coated glass objective lens
            const lens = new THREE.Mesh(new THREE.CircleGeometry(0.042, 16), lensMat);
            lens.position.set(bx, 0, -0.36);
            lens.rotation.y = Math.PI;
            headGroup.add(lens);

            // Rubber eyepiece at viewer side
            const eyeCup = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.026, 0.06, 12), rubberMat);
            eyeCup.rotation.x = Math.PI / 2;
            eyeCup.position.set(bx, 0, 0.13);
            headGroup.add(eyeCup);
        });

        tele.add(headGroup);
        this.scene.add(tele);
    }

    buildWoodenBench(x, z, rotY, y = this.terrainSystem.getTerrainHeight(x, z)) {
        const benchGroup = new THREE.Group();
        benchGroup.position.set(x, y, z);
        benchGroup.rotation.y = rotY;

        buildParkBench(benchGroup, this.furnitureMaterials);
        this.scene.add(benchGroup);
    }

    /**
     * VINTAGE JAPANESE COUNTRYSIDE BICYCLE (Mamachari / Retro Roadster)
     * Features: Spoked wheels with chrome rims, step-through twin-tube frame,
     * front fork, curved cruiser handlebars with leather grips, woven wire basket,
     * sprung leather saddle, chain guard, luggage rack, and deployed kickstand.
     */
    buildVintageBicycle(x, z, rotY = 0) {
        const bikeGroup = new THREE.Group();
        const ty = this.terrainSystem.getTerrainHeight(x, z) + VILLAGE_COURT.surfaceLift;
        bikeGroup.position.set(x, ty, z);
        bikeGroup.rotation.y = rotY;

        // Subgroup to allow realistic lean angle (roll along local X axis) on kickstand
        const bikeBody = new THREE.Group();
        bikeBody.rotation.x = 0.13; // ~7.5 deg natural kickstand lean
        bikeGroup.add(bikeBody);

        // Materials
        const frameMat = new THREE.MeshStandardMaterial({
            color: 0x1e3a8a, // Japanese retro deep navy enamel
            roughness: 0.35,
            metalness: 0.4
        });
        const chromeMat = new THREE.MeshStandardMaterial({
            color: 0xe2e8f0,
            roughness: 0.15,
            metalness: 0.9
        });
        const tireMat = new THREE.MeshStandardMaterial({
            color: 0x18181b,
            roughness: 0.95,
            metalness: 0.05
        });
        const leatherMat = new THREE.MeshStandardMaterial({
            color: 0x5c2c16,
            roughness: 0.75,
            metalness: 0.05
        });
        const basketMat = new THREE.MeshStandardMaterial({
            color: 0x334155,
            roughness: 0.5,
            metalness: 0.7
        });
        const lensMat = new THREE.MeshBasicMaterial({
            color: 0xfef08a
        });
        const reflectorMat = new THREE.MeshStandardMaterial({
            color: 0xdc2626,
            roughness: 0.2,
            metalness: 0.3
        });
        const amberReflectorMat = new THREE.MeshStandardMaterial({
            color: 0xf59e0b,
            roughness: 0.2,
            metalness: 0.3
        });

        // WHEEL BUILDER (With Chrome Rim, Black Rubber Tire, Axle Hub, and Real Wire Spokes!)
        const wheelRadius = 0.325;
        const makeSpokedWheel = (wx) => {
            const wGroup = new THREE.Group();
            wGroup.position.set(wx, wheelRadius, 0);

            // 1. Rubber Tire
            const tire = new THREE.Mesh(new THREE.TorusGeometry(0.30, 0.024, 10, 32), tireMat);
            tire.castShadow = true;
            wGroup.add(tire);

            // 2. Polished Chrome Rim
            const rim = new THREE.Mesh(new THREE.TorusGeometry(0.285, 0.012, 8, 32), chromeMat);
            wGroup.add(rim);

            // 3. Central Axle Hub
            const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.07, 12), chromeMat);
            hub.rotation.x = Math.PI / 2;
            wGroup.add(hub);

            // 4. Chrome Axle End Nuts
            [-0.038, 0.038].forEach(nz => {
                const nut = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.015, 6), chromeMat);
                nut.rotation.x = Math.PI / 2;
                nut.position.z = nz;
                wGroup.add(nut);
            });

            // 5. Wire Spokes (6 double-ended spoke cylinders = 12 spokes radiating from hub to rim)
            const spokeGeo = new THREE.CylinderGeometry(0.0022, 0.0022, 0.56, 4);
            for (let i = 0; i < 6; i++) {
                const angle = (i * Math.PI) / 6;
                const spoke = new THREE.Mesh(spokeGeo, chromeMat);
                spoke.rotation.z = angle;
                wGroup.add(spoke);
            }

            // 6. Spoke Amber Reflector
            const reflector = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.02, 0.015), amberReflectorMat);
            reflector.position.set(0, 0.16, 0);
            wGroup.add(reflector);

            return wGroup;
        };

        // Front & Rear Wheels
        bikeBody.add(makeSpokedWheel(-0.48)); // Rear wheel
        bikeBody.add(makeSpokedWheel(0.48));  // Front wheel
        for (const wheel of bikeBody.children) wheel.name = 'wheel';

        // FENDERS (MUDGUARDS)
        // Rear Fender with chrome strut stay
        const rearFender = new THREE.Mesh(new THREE.TorusGeometry(0.315, 0.016, 6, 20, Math.PI * 0.75), frameMat);
        rearFender.position.set(-0.48, wheelRadius, 0);
        rearFender.rotation.z = Math.PI * 0.45;
        bikeBody.add(rearFender);

        const rearFenderStay = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, 0.32, 4), chromeMat);
        rearFenderStay.position.set(-0.64, wheelRadius + 0.12, 0);
        rearFenderStay.rotation.z = -0.4;
        bikeBody.add(rearFenderStay);

        // Front Fender
        const frontFender = new THREE.Mesh(new THREE.TorusGeometry(0.315, 0.016, 6, 16, Math.PI * 0.5), frameMat);
        frontFender.position.set(0.48, wheelRadius, 0);
        frontFender.rotation.z = Math.PI * 0.35;
        bikeBody.add(frontFender);

        // FRAME TUBING HELPER (Cylinder between two 3D points)
        const addTube = (p1, p2, radius, mat = frameMat) => {
            const v1 = new THREE.Vector3(...p1);
            const v2 = new THREE.Vector3(...p2);
            const dir = new THREE.Vector3().subVectors(v2, v1);
            const len = dir.length();
            const mid = new THREE.Vector3().addVectors(v1, v2).multiplyScalar(0.5);

            const tube = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, len, 8), mat);
            tube.position.copy(mid);
            tube.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.clone().normalize());
            tube.castShadow = true;
            bikeBody.add(tube);
            return tube;
        };

        // 1. Bottom Bracket shell
        const bbShell = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 0.07, 10), frameMat);
        bbShell.rotation.x = Math.PI / 2;
        bbShell.position.set(-0.08, 0.28, 0);
        bikeBody.add(bbShell);

        // 2. Seat Tube
        addTube([-0.08, 0.28, 0], [-0.16, 0.64, 0], 0.015);

        // 3. Head Tube
        addTube([0.38, 0.44, 0], [0.42, 0.72, 0], 0.018);

        // 4. Down Tube (BB to Head Tube Lower)
        addTube([-0.08, 0.28, 0], [0.38, 0.46, 0], 0.016);

        // 5. Vintage Curved Twin Top Tubes (Classic Mamachari Step-Through Elegance)
        addTube([-0.16, 0.58, 0], [0.40, 0.66, 0], 0.014);
        addTube([-0.13, 0.46, 0], [0.39, 0.54, 0], 0.012);

        // 6. Chain Stays (BB to Rear Axle - Twin tubes)
        addTube([-0.08, 0.28, 0.028], [-0.48, wheelRadius, 0.035], 0.011);
        addTube([-0.08, 0.28, -0.028], [-0.48, wheelRadius, -0.035], 0.011);

        // 7. Seat Stays (Seat Cluster to Rear Axle - Twin tubes)
        addTube([-0.16, 0.64, 0.018], [-0.48, wheelRadius, 0.035], 0.011);
        addTube([-0.16, 0.64, -0.018], [-0.48, wheelRadius, -0.035], 0.011);

        // 8. Front Fork Blades (Crown to Front Axle - Twin chrome blades)
        addTube([0.38, 0.44, 0.025], [0.48, wheelRadius, 0.035], 0.012, chromeMat);
        addTube([0.38, 0.44, -0.025], [0.48, wheelRadius, -0.035], 0.012, chromeMat);

        // STEERING & HANDLEBARS
        // Quill Stem
        addTube([0.42, 0.72, 0], [0.43, 0.82, 0], 0.013, chromeMat);
        addTube([0.43, 0.82, 0], [0.46, 0.83, 0], 0.012, chromeMat);

        // Swept-Back Handlebars (North Road style cruiser bars)
        const hBarGroup = new THREE.Group();
        hBarGroup.position.set(0.46, 0.83, 0);

        // Center crossbar
        const barCenter = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.38, 8), chromeMat);
        barCenter.rotation.x = Math.PI / 2;
        hBarGroup.add(barCenter);

        // Curved ends with leather grips
        [-0.19, 0.19].forEach(sideZ => {
            const gripCurve = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.14, 8), chromeMat);
            gripCurve.position.set(-0.06, -0.02, sideZ);
            gripCurve.rotation.y = sideZ > 0 ? -0.4 : 0.4;
            hBarGroup.add(gripCurve);

            // Vintage leather hand grip
            const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.015, 0.10, 8), leatherMat);
            grip.position.set(-0.09, -0.02, sideZ);
            grip.rotation.y = sideZ > 0 ? -0.4 : 0.4;
            hBarGroup.add(grip);

            // Chrome brake lever
            const lever = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.008, 0.014), chromeMat);
            lever.position.set(-0.05, -0.03, sideZ * 0.9);
            lever.rotation.z = -0.3;
            hBarGroup.add(lever);
        });

        // Retro Chrome Bell on left handlebar
        const bell = new THREE.Mesh(new THREE.SphereGeometry(0.022, 8, 8, 0, Math.PI * 2, 0, Math.PI * 0.6), chromeMat);
        bell.position.set(0.01, 0.025, 0.11);
        hBarGroup.add(bell);

        bikeBody.add(hBarGroup);

        // BULLET HEADLIGHT (Vintage Chrome with warm light lens)
        const lamp = new THREE.Group();
        lamp.position.set(0.46, 0.64, 0);
        const lampBody = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.02, 0.07, 10), chromeMat);
        lampBody.rotation.z = Math.PI / 2;
        lamp.add(lampBody);
        const lampLens = new THREE.Mesh(new THREE.SphereGeometry(0.028, 8, 8, 0, Math.PI * 2, 0, Math.PI * 0.5), lensMat);
        lampLens.rotation.z = -Math.PI / 2;
        lampLens.position.x = 0.035;
        lamp.add(lampLens);
        bikeBody.add(lamp);

        // FRONT WIRE BASKET (Iconic Japanese Mamachari Basket)
        const basket = new THREE.Group();
        basket.position.set(0.56, 0.72, 0);

        const bBottom = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.015, 0.32), basketMat);
        basket.add(bBottom);
        const bFront = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.18, 0.32), basketMat);
        bFront.position.set(0.12, 0.09, 0);
        basket.add(bFront);
        const bBack = new THREE.Mesh(new THREE.BoxGeometry(0.01, 0.18, 0.32), basketMat);
        bBack.position.set(-0.12, 0.09, 0);
        basket.add(bBack);
        const bLeft = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.01), basketMat);
        bLeft.position.set(0, 0.09, -0.16);
        basket.add(bLeft);
        const bRight = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.18, 0.01), basketMat);
        bRight.position.set(0, 0.09, 0.16);
        basket.add(bRight);

        // Basket support strut down to front axle
        addTube([0.56, 0.64, 0], [0.48, wheelRadius, 0], 0.006, chromeMat);
        bikeBody.add(basket);

        // COMFORTABLE SPRUNG LEATHER SADDLE
        const saddleGroup = new THREE.Group();
        saddleGroup.position.set(-0.16, 0.64, 0);

        const seatPost = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.12, 8), chromeMat);
        seatPost.position.y = 0.04;
        saddleGroup.add(seatPost);

        // Chrome dual suspension springs
        [-0.04, 0.04].forEach(sz => {
            const spring = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.04, 6), chromeMat);
            spring.position.set(-0.06, 0.08, sz);
            saddleGroup.add(spring);
        });

        const seatTop = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.035, 0.18), leatherMat);
        seatTop.position.set(0, 0.11, 0);
        seatTop.castShadow = true;
        saddleGroup.add(seatTop);

        const seatNose = new THREE.Mesh(new THREE.ConeGeometry(0.04, 0.12, 6), leatherMat);
        seatNose.rotation.z = Math.PI / 2;
        seatNose.position.set(0.12, 0.105, 0);
        saddleGroup.add(seatNose);

        bikeBody.add(saddleGroup);

        // REAR LUGGAGE CARRIER RACK
        const rackGroup = new THREE.Group();
        rackGroup.position.set(-0.42, 0.62, 0);
        const rackPlatform = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.015, 0.15), chromeMat);
        rackGroup.add(rackPlatform);

        // Struts to rear axle
        addTube([-0.42, 0.62, 0.06], [-0.48, wheelRadius, 0.035], 0.006, chromeMat);
        addTube([-0.42, 0.62, -0.06], [-0.48, wheelRadius, -0.035], 0.006, chromeMat);

        // Red rear reflector
        const rearReflector = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.015, 8), reflectorMat);
        rearReflector.rotation.z = Math.PI / 2;
        rearReflector.position.set(-0.14, 0, 0);
        rackGroup.add(rearReflector);

        bikeBody.add(rackGroup);

        // DRIVETRAIN (Chainring, Crankset, Pedals, Chain Guard)
        const driveGroup = new THREE.Group();
        driveGroup.name = 'drive';
        driveGroup.position.set(-0.08, 0.28, 0);

        // Chainring disc
        const chainring = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.008, 12), chromeMat);
        chainring.rotation.x = Math.PI / 2;
        chainring.position.z = 0.035;
        driveGroup.add(chainring);

        // Mamachari protective chain case / guard
        const chainGuard = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.075, 0.016), frameMat);
        chainGuard.position.set(-0.16, 0.01, 0.04);
        driveGroup.add(chainGuard);

        // Crank arms & Pedals
        const crankR = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.12, 0.01), chromeMat);
        crankR.position.set(0.04, 0.04, 0.05);
        crankR.rotation.z = -0.4;
        driveGroup.add(crankR);

        const pedalR = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.02, 0.05), tireMat);
        pedalR.position.set(0.07, 0.09, 0.08);
        driveGroup.add(pedalR);

        const crankL = new THREE.Mesh(new THREE.BoxGeometry(0.014, 0.12, 0.01), chromeMat);
        crankL.position.set(-0.04, -0.04, -0.05);
        crankL.rotation.z = -0.4;
        driveGroup.add(crankL);

        const pedalL = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.02, 0.05), tireMat);
        pedalL.position.set(-0.07, -0.09, -0.08);
        driveGroup.add(pedalL);

        bikeBody.add(driveGroup);

        // DEPLOYED SIDE KICKSTAND (Firmly grounded)
        addTube([-0.12, 0.28, -0.03], [-0.14, 0.01, -0.20], 0.009, chromeMat);
        const kickstandFoot = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.01, 0.03), chromeMat);
        kickstandFoot.position.set(-0.14, 0.005, -0.20);
        bikeBody.add(kickstandFoot);
        bikeBody.children.at(-2).name = kickstandFoot.name = 'stand';

        // Only the moving rig needs separate spokes, cranks and pedals.
        this.bikeTemplate = bikeBody.clone();
        this.parkedBike = bikeBody;
        // Clear stand mesh names on parked copy only so parkedBike batches cleanly down to ~3 draw calls
        bikeBody.traverse(o => {
            if (o.isMesh) {
                o.name = '';
                o.castShadow = false;
            }
        });
        this._batchLocalGroupByVertexColor(bikeBody, 'ParkedBike');

        // RUSTIC TIMBER PARKING RACK STAND (Behind rear wheel)
        const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c3f2b, roughness: 0.9 });
        const rackStand = new THREE.Group();
        rackStand.position.set(-0.70, 0, 0);

        const timberBase = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.08, 0.30), woodMat);
        timberBase.position.y = 0.04;
        rackStand.add(timberBase);

        [-0.08, 0.08].forEach(sz => {
            const chock = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.16, 0.05), woodMat);
            chock.position.set(0, 0.12, sz);
            rackStand.add(chock);
        });
        bikeGroup.add(rackStand);

        // A permanent wayfinding sign keeps the rental point legible even
        // when another player is riding out of the rack.
        const post = new THREE.Mesh(new THREE.BoxGeometry(.075, 1.38, .075), woodMat);
        post.position.set(-.38, .69, -.39);
        bikeGroup.add(post);
        const face = document.createElement('canvas');
        face.width = 192;
        face.height = 144;
        const ctx = face.getContext('2d');
        ctx.fillStyle = '#154842';
        ctx.fillRect(0, 0, 192, 144);
        ctx.strokeStyle = '#ffe7b5';
        ctx.lineWidth = 4;
        ctx.strokeRect(6, 6, 180, 132);
        ctx.lineWidth = 7;
        ctx.lineJoin = ctx.lineCap = 'round';
        for (const x of [50, 142]) {
            ctx.beginPath();
            ctx.arc(x, 91, 27, 0, Math.PI * 2);
            ctx.stroke();
        }
        ctx.stroke(new Path2D('M50 91 L75 54 L123 54 L93 91 Z M93 91 L69 39 M57 39 H81 M142 91 L115 29 H134'));
        const map = new THREE.CanvasTexture(face);
        map.colorSpace = THREE.SRGBColorSpace;
        const marker = new THREE.Mesh(new THREE.BoxGeometry(.56, .42, .06),
            new THREE.MeshStandardMaterial({map, roughness:.85}));
        marker.position.set(-.38, 1.43, -.39);
        marker.name = 'CycleRentalSign';
        bikeGroup.add(marker);
        batchFurniture(rackStand);

        this.scene.add(bikeGroup);
        return bikeGroup;
    }

    updateBikeRack(riding, peers) {
        const display = this.parkedBike;
        if (!display) return;
        let occupied = riding;
        if (!occupied && peers?.size) {
            const rack = display.parent.position;
            const limit = display.visible ? 9 : 16;
            for (const peer of peers.values()) {
                if (!peer.isCycling || !peer.group?.visible) continue;
                const dx = peer.group.position.x - rack.x;
                const dz = peer.group.position.z - rack.z;
                if (dx * dx + dz * dz <= limit) {
                    occupied = true;
                    break;
                }
            }
        }
        display.visible = !occupied;
    }

    buildUtilityPoles() {
        const poleMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.85 });
        const wireMat = new THREE.LineBasicMaterial({ color: 0x27272a, linewidth: 1.5 });

        const poleCoords = [
            { x: 3.8, z: -8.5 },
            { x: 3.2, z: -25.0 }
        ];

        const poleTops = [];
        poleCoords.forEach(c => {
            const pole = new THREE.Group();
            const ty = this.terrainSystem.getTerrainHeight(c.x, c.z);
            pole.position.set(c.x, ty, c.z);

            const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.16, 7.2, 8), poleMat);
            shaft.position.y = 3.6;
            shaft.castShadow = true;
            pole.add(shaft);

            const arm = new THREE.Mesh(new THREE.BoxGeometry(1.6, 0.08, 0.08), poleMat);
            arm.position.y = 6.4;
            pole.add(arm);

            this.scene.add(pole);
            poleTops.push(new THREE.Vector3(c.x, ty + 6.8, c.z));
        });

        if (poleTops.length >= 2) {
            const p1 = poleTops[0];
            const p2 = poleTops[1];
            const mid = new THREE.Vector3().addVectors(p1, p2).multiplyScalar(0.5);
            mid.y -= 0.65;

            const wireCurve = new THREE.QuadraticBezierCurve3(p1, mid, p2);
            const wireGeo = new THREE.BufferGeometry().setFromPoints(wireCurve.getPoints(24));
            const wireLine = new THREE.Line(wireGeo, wireMat);
            this.scene.add(wireLine);
        }
    }

    buildStoneLantern(x, z) {
        const lantern = new THREE.Group();
        const ty = this.terrainSystem.getTerrainHeight(x, z);
        lantern.position.set(x, ty, z);

        if (!this._stoneLanternStoneMat) {
            this._stoneLanternStoneMat = new THREE.MeshStandardMaterial({ color: 0x71717a, roughness: 0.95 });
        }
        if (!this._stoneLanternGlowMat) {
            this._stoneLanternGlowMat = new THREE.MeshStandardMaterial({
                color: 0xffedd5,
                emissive: 0xfbbf24,
                emissiveIntensity: 0.85,
                roughness: 0.35
            });
            this.lanternMaterials.push(this._stoneLanternGlowMat);
        }
        const stoneMat = this._stoneLanternStoneMat;
        const lightMat = this._stoneLanternGlowMat;

        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.18, 6), stoneMat);
        base.position.y = 0.09;
        lantern.add(base);

        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.45, 6), stoneMat);
        shaft.position.y = 0.38;
        lantern.add(shaft);

        const chamber = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.22, 0.28), lightMat);
        chamber.position.y = 0.68;
        lantern.add(chamber);

        for (let i = 0; i < 4; i++) {
            const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.047, 0.24, 0.047), stoneMat);
            pillar.position.set(i & 1 ? 0.14 : -0.14, 0.68, i & 2 ? 0.14 : -0.14);
            lantern.add(pillar);
        }

        // Warm glowing point light for dusk/night
        const pointLight = new THREE.PointLight(0xf59e0b, 1.8, 11.0, 1.8);
        pointLight.position.set(0, 0.68, 0);
        lantern.add(pointLight);
        this.lanternLights.push(pointLight);

        const roof = new THREE.Mesh(new THREE.ConeGeometry(0.36, 0.18, 6), stoneMat);
        roof.position.y = 0.86;
        lantern.add(roof);

        lantern.castShadow = true;
        this.scene.add(lantern);
    }

    buildSignpost(x, z, rotY, text = '-> WAYPOINT') {
        const sign = new THREE.Group();
        const ty = this.terrainSystem.getTerrainHeight(x, z);
        sign.position.set(x, ty, z);
        sign.rotation.y = rotY;
        sign.name = 'TrailSign';
        sign.userData.label = text;
        this.scene.add(sign);

        // During build(), defer mesh creation to _flushSignposts() so all 7 signs share 1 atlas + 1 board batch
        if (this._pendingSignposts) {
            this._pendingSignposts.push({ x, y: ty, z, rotY, text, group: sign });
            return;
        }

        const woodMat = new THREE.MeshStandardMaterial({ color: 0x854d0e, roughness: 0.9 });
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.03, 6), woodMat);
        post.position.y = 0.515;
        sign.add(post);

        const face = document.createElement('canvas');
        face.width = 384;
        face.height = 108;
        const paint = face.getContext('2d');
        paint.fillStyle = '#704521';
        paint.fillRect(0, 0, face.width, face.height);
        paint.strokeStyle = '#c49864';
        paint.strokeRect(9, 9, 366, 90);
        paint.font = 'bold 28px sans-serif';
        paint.textAlign = 'center';
        paint.textBaseline = 'middle';
        paint.fillStyle = '#fff0d1';
        paint.fillText(text, 192, 55, 342);
        const signTexture = new THREE.CanvasTexture(face);
        signTexture.colorSpace = THREE.SRGBColorSpace;
        const signMat = new THREE.MeshStandardMaterial({ map: signTexture, roughness: 0.88 });
        const board = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.35, 0.07), woodMat);
        board.position.y = 1.2;
        board.userData.cameraSolid = true;
        sign.add(board);
        const panel = new THREE.PlaneGeometry(1.22, 0.34);
        for (const side of [-1, 1]) {
            const label = new THREE.Mesh(panel, signMat);
            label.position.set(0, 1.2, side * 0.036);
            label.rotation.y = side > 0 ? 0 : Math.PI;
            sign.add(label);
        }
    }

    _flushSignposts() {
        const list = this._pendingSignposts;
        this._pendingSignposts = null;
        if (!list || !list.length) return;

        const tileW = 384;
        const tileH = 108;
        const count = list.length;
        const atlas = document.createElement('canvas');
        atlas.width = tileW;
        atlas.height = tileH * count;
        const paint = atlas.getContext('2d');

        const woodMat = new THREE.MeshStandardMaterial({ color: 0x854d0e, roughness: 0.9 });
        const postGroup = new THREE.Group();
        const boardGeos = [];
        const labelGeos = [];
        const dummy = new THREE.Object3D();

        for (let i = 0; i < count; i++) {
            const item = list[i];
            const yOff = i * tileH;
            paint.fillStyle = '#704521';
            paint.fillRect(0, yOff, tileW, tileH);
            paint.strokeStyle = '#c49864';
            paint.strokeRect(9, yOff + 9, 366, 90);
            paint.font = 'bold 28px sans-serif';
            paint.textAlign = 'center';
            paint.textBaseline = 'middle';
            paint.fillStyle = '#fff0d1';
            paint.fillText(item.text, 192, yOff + 55, 342);

            dummy.position.set(item.x, item.y, item.z);
            dummy.rotation.set(0, item.rotY, 0);
            dummy.scale.set(1, 1, 1);
            dummy.updateMatrix();

            // Post (merged into global static matte batch)
            const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.06, 1.03, 6), woodMat);
            post.position.set(0, 0.515, 0);
            post.applyMatrix4(dummy.matrix);
            post.castShadow = false;
            post.receiveShadow = true;
            postGroup.add(post);

            // Board (merged into 1 cameraSolid mesh)
            const boardGeo = new THREE.BoxGeometry(1.24, 0.35, 0.07);
            boardGeo.translate(0, 1.2, 0);
            boardGeo.applyMatrix4(dummy.matrix);
            boardGeos.push(boardGeo);

            // Front & back label planes mapped to row i in vertical atlas (WebGL flipY = true)
            const vTop = 1 - (i / count);
            const vBottom = 1 - ((i + 1) / count);
            for (const side of [-1, 1]) {
                const planeGeo = new THREE.PlaneGeometry(1.22, 0.34);
                const uvAttr = planeGeo.attributes.uv;
                for (let k = 0; k < uvAttr.count; k++) {
                    const v = uvAttr.getY(k);
                    uvAttr.setY(k, v > 0.5 ? vTop : vBottom);
                }
                if (side < 0) planeGeo.rotateY(Math.PI);
                planeGeo.translate(0, 1.2, side * 0.036);
                planeGeo.applyMatrix4(dummy.matrix);
                labelGeos.push(planeGeo);
            }
        }

        this.scene.add(postGroup);

        const mergedBoards = mergeLandmarkGeometries(boardGeos, false);
        for (const g of boardGeos) g.dispose();
        if (mergedBoards) {
            mergedBoards.computeBoundingSphere();
            const boardsMesh = new THREE.Mesh(mergedBoards, woodMat);
            boardsMesh.name = 'TrailSignBoards';
            boardsMesh.castShadow = false;
            boardsMesh.receiveShadow = true;
            boardsMesh.userData.cameraSolid = true;
            this.scene.add(boardsMesh);
        }

        const atlasTex = new THREE.CanvasTexture(atlas);
        atlasTex.colorSpace = THREE.SRGBColorSpace;
        const signMat = new THREE.MeshStandardMaterial({ map: atlasTex, roughness: 0.88 });
        const mergedLabels = mergeLandmarkGeometries(labelGeos, true);
        for (const g of labelGeos) g.dispose();
        if (mergedLabels) {
            mergedLabels.computeBoundingSphere();
            const labelsMesh = new THREE.Mesh(mergedLabels, signMat);
            labelsMesh.name = 'TrailSignLabels';
            labelsMesh.castShadow = false;
            labelsMesh.receiveShadow = true;
            this.scene.add(labelsMesh);
        }
    }

    /**
     * RUSTIC CAMPFIRE WITH REAL FLICKERING POINT LIGHT (Master Spec v4 Section 65)
     */
    buildCampfire(x, z) {
        const fireGroup = new THREE.Group();
        const ty = this.terrainSystem.getTerrainHeight(x, z);
        fireGroup.position.set(x, ty, z);

        // Ring of weathered river stones
        const stoneMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.95 });
        for (let i = 0; i < 8; i++) {
            const angle = (i * Math.PI * 2) / 8;
            const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.12, 0), stoneMat);
            stone.position.set(Math.cos(angle) * 0.55, 0.08, Math.sin(angle) * 0.55);
            stone.scale.set(1.2, 0.8, 1.0);
            stone.rotation.set(Math.random(), Math.random(), Math.random());
            fireGroup.add(stone);
        }

        // Charred firewood logs in tipi formation
        const logMat = new THREE.MeshStandardMaterial({ color: 0x271e18, roughness: 0.95 });
        for (let i = 0; i < 5; i++) {
            const angle = (i * Math.PI * 2) / 5;
            const log = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.65, 6), logMat);
            log.position.set(Math.cos(angle) * 0.18, 0.22, Math.sin(angle) * 0.18);
            log.rotation.x = Math.cos(angle) * 0.45;
            log.rotation.z = Math.sin(angle) * 0.45;
            fireGroup.add(log);
        }

        // Glowing hot charcoal ember bed
        const emberMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
        const embers = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.42, 0.06, 12), emberMat);
        embers.position.y = 0.04;
        fireGroup.add(embers);

        // Stylized flame core
        const flameMat = new THREE.MeshBasicMaterial({ color: 0xfbbf24, transparent: true, opacity: 0.85 });
        const flameCore = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.48, 8), flameMat);
        flameCore.position.y = 0.32;
        fireGroup.add(flameCore);

        // Warm flickering point light
        const fireLight = new THREE.PointLight(0xf97316, 2.2, 9.0, 1.8);
        fireLight.position.set(0, 0.5, 0);
        fireLight.castShadow = true;
        fireGroup.add(fireLight);
        this.campfireLight = fireLight;

        this.scene.add(fireGroup);
    }

    /**
     * ZEN TEA PAVILION (CHÒI TRÀ ĐẠO THIỀN ĐỊNH - RỪNG TRÚC TÂY BẮC)
     * Elevated wooden pavilion with tatami floor mats, shishi-odoshi bamboo fountain & stone lantern.
     */
    buildZenTeaPavilion(x, z) {
        const pavilion = new THREE.Group();
        const ty = this.terrainSystem.getTerrainHeight(x, z);
        pavilion.position.set(x, ty, z);

        const woodMat = new THREE.MeshStandardMaterial({ color: 0x422d1d, roughness: 0.86 });
        const postMat = new THREE.MeshStandardMaterial({ color: 0x543824, roughness: 0.82 });
        const roofMat = new THREE.MeshStandardMaterial({
            color: 0x334155, // Elegant Japanese charcoal-slate kawara tile
            roughness: 0.62,
            metalness: 0.12,
            side: THREE.FrontSide
        });
        const hinokiMat = new THREE.MeshStandardMaterial({
            color: 0x855a36, // Warm Japanese Hinoki cypress timber
            roughness: 0.78,
            metalness: 0.02
        });
        const ridgeMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.65 });
        const tatamiMat = new THREE.MeshStandardMaterial({ color: 0xa3b18a, roughness: 0.85 }); // Woven straw reed
        const borderMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.5 }); // Black fabric edge
        const bambooMat = new THREE.MeshStandardMaterial({ color: 0x6b7f4a, roughness: 0.86, metalness: 0.02 });
        const stoneMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.94 });
        const waterMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.1, transparent: true, opacity: 0.8 });

        // 1. Raised Timber Deck (4.8m x 4.8m x 0.16m, deck top at relative y = 0.24)
        const deckGeo = new THREE.BoxGeometry(TEA_PAVILION.deckSize, 0.16, TEA_PAVILION.deckSize);
        const deckMesh = new THREE.Mesh(deckGeo, woodMat);
        deckMesh.position.y = 0.16;
        deckMesh.receiveShadow = true;
        deckMesh.castShadow = true;
        pavilion.add(deckMesh);

        // Timber Skirt Fascia / Apron boards (0.75m deep) to solidly seal all slope gaps into terrain
        const fasciaH = 0.75;
        const fasciaNS = new THREE.BoxGeometry(4.84, fasciaH, 0.08);
        [-2.38, 2.38].forEach(fz => {
            const fMesh = new THREE.Mesh(fasciaNS, postMat);
            fMesh.position.set(0, 0.16 - fasciaH / 2, fz);
            fMesh.castShadow = true;
            fMesh.receiveShadow = true;
            pavilion.add(fMesh);
        });
        const fasciaEW = new THREE.BoxGeometry(0.08, fasciaH, 4.84);
        [-2.38, 2.38].forEach(fx => {
            const fMesh = new THREE.Mesh(fasciaEW, postMat);
            fMesh.position.set(fx, 0.16 - fasciaH / 2, 0);
            fMesh.castShadow = true;
            fMesh.receiveShadow = true;
            pavilion.add(fMesh);
        });

        // Foundation Grounding: 9 Terrain-Sampled Drop Stilts & Carved Stone Plinths
        // Corners, mid-edges, and center pier
        const footingOffsets = [
            [-2.2, -2.2], [0, -2.2], [2.2, -2.2],
            [-2.2,  0.0], [0,  0.0], [2.2,  0.0],
            [-2.2,  2.2], [0,  2.2], [2.2,  2.2]
        ];

        footingOffsets.forEach(([fx, fz]) => {
            const cornerTerrainY = this.terrainSystem.getTerrainHeight(x + fx, z + fz);
            const relGround = cornerTerrainY - ty;
            const stiltTop = 0.08; // Bottom of timber deck
            const stiltBottom = Math.min(relGround - 0.20, stiltTop - 0.35);
            const stiltLen = stiltTop - stiltBottom;
            const stiltY = (stiltTop + stiltBottom) / 2;

            // Deep-anchored timber foundation post
            const stilt = new THREE.Mesh(new THREE.BoxGeometry(0.18, stiltLen, 0.18), postMat);
            stilt.position.set(fx, stiltY, fz);
            stilt.castShadow = true;
            stilt.receiveShadow = true;
            pavilion.add(stilt);

            // Carved stone foundation plinth resting firmly on ground
            const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.25, 0.36, 8), stoneMat);
            plinth.position.set(fx, Math.min(relGround + 0.06, stiltTop - 0.18), fz);
            plinth.castShadow = true;
            plinth.receiveShadow = true;
            pavilion.add(plinth);
        });

        // South Entrance Steps leading from path up onto the deck
        for (const { width, depth, dz, top } of TEA_STEPS) {
            const step = new THREE.Mesh(new THREE.BoxGeometry(width, 0.14, depth), woodMat);
            step.position.set(0, top - 0.07, dz);
            step.receiveShadow = true;
            pavilion.add(step);
        }

        TEA_PAVERS.forEach(({ dx, dz }) => {
            const py = this.terrainSystem.getTerrainHeight(x + dx, z + dz) - ty;
            const paver = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.36, 0.12, 7), stoneMat);
            paver.position.set(dx, py + 0.04, dz);
            paver.rotation.y = Math.random() * Math.PI;
            paver.castShadow = true;
            paver.receiveShadow = true;
            pavilion.add(paver);
        });

        // 2. Corner Pillars (4 timber posts)
        // Keep the camera proxies on the parent because batchFurniture merges the posts.
        pavilion.userData.cameraPosts = [];
        [-2.1, 2.1].forEach(px => {
            [-2.1, 2.1].forEach(pz => {
                const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 2.5, 8), postMat);
                post.position.set(px, 1.41, pz);
                // Protect the seated silhouette even when the centre ray
                // narrowly misses the slim timber column.
                pavilion.userData.cameraPosts.push({ x: x + px, z: z + pz, top: ty + 2.66, radius: .47 });
                post.castShadow = true;
                pavilion.add(post);

                // Eave bracket complex (Masu-gumi)
                const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.32), postMat);
                bracket.position.set(px, 2.68, pz);
                bracket.castShadow = true;
                pavilion.add(bracket);
            });
        });

        // 3. Eaves Beam Trusses
        const beamGeo = new THREE.BoxGeometry(4.6, 0.12, 0.14);
        [-2.1, 2.1].forEach(bz => {
            const beam = new THREE.Mesh(beamGeo, postMat);
            beam.position.set(0, 2.66, bz);
            beam.castShadow = true;
            pavilion.add(beam);
        });
        const beamGeoZ = new THREE.BoxGeometry(0.14, 0.12, 4.6);
        [-2.1, 2.1].forEach(bx => {
            const beam = new THREE.Mesh(beamGeoZ, postMat);
            beam.position.set(bx, 2.66, 0);
            beam.castShadow = true;
            pavilion.add(beam);
        });

        // 4. Traditional Two-Tier Japanese Hipped Roof (Irimoya / Shikoro-buki architecture)
        // Lower flared eave canopy tier (protects tatami deck from wind and rain)
        const lowerRoofGeo = new THREE.CylinderGeometry(2.76, TEA_PAVILION.roofRadius, 0.59, 4, 1, true);
        lowerRoofGeo.rotateY(Math.PI / 4);
        const lowerRoof = new THREE.Mesh(lowerRoofGeo, roofMat);
        lowerRoof.name = 'PavilionRoofEaves';
        lowerRoof.userData.cameraSolid = true;
        lowerRoof.position.y = 2.86;
        lowerRoof.castShadow = true;
        pavilion.add(lowerRoof);

        // Underside Eaves Cedar Soffit (Keshō Nodaita - authentic warm Hinoki lining receiving lantern glow)
        const lowerUndersideGeo = new THREE.CylinderGeometry(2.74, 4.33, 0.59, 4, 1, true);
        lowerUndersideGeo.rotateY(Math.PI / 4);
        const hinokiUndersideMat = new THREE.MeshStandardMaterial({
            color: 0xa8714a,
            roughness: 0.72,
            metalness: 0.02,
            emissive: 0x543824,
            emissiveIntensity: 0.45,
            side: THREE.BackSide
        });
        const lowerUnderside = new THREE.Mesh(lowerUndersideGeo, hinokiUndersideMat);
        lowerUnderside.name = 'PavilionSoffit';
        lowerUnderside.userData.cameraSolid = true;
        lowerUnderside.position.y = 2.85;
        lowerUnderside.receiveShadow = true;
        pavilion.add(lowerUnderside);

        // Upper main roof tier
        const upperRoofGeo = new THREE.ConeGeometry(3.30, 1.10, 4, 1, true);
        upperRoofGeo.rotateY(Math.PI / 4);
        const upperRoof = new THREE.Mesh(upperRoofGeo, roofMat);
        upperRoof.name = 'PavilionRoof';
        upperRoof.position.y = 3.65;
        upperRoof.castShadow = true;
        pavilion.add(upperRoof);
        for (const [height, radius] of [[2.57, TEA_PAVILION.roofRadius], [3.1, 3.3]]) {
            const fascia = new THREE.Mesh(new THREE.CylinderGeometry(radius, radius, 0.11, 4), ridgeMat);
            fascia.rotation.y = Math.PI / 4;
            fascia.position.y = height;
            pavilion.add(fascia);
        }

        // Timber Ridge Capping (Mune) & Ridge finials
        const ridgeBeamX = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.12, 0.14), ridgeMat);
        ridgeBeamX.position.set(0, 4.22, 0);
        ridgeBeamX.castShadow = true;
        pavilion.add(ridgeBeamX);

        const finial = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.32, 6), ridgeMat);
        finial.position.set(0, 4.38, 0);
        finial.castShadow = true;
        pavilion.add(finial);

        // Interior Hinoki Cypress Ceiling Board (seals the hollow roof cone with warm cedar wood)
        const ceilingGeo = new THREE.BoxGeometry(4.55, 0.04, 4.55);
        const ceilingMesh = new THREE.Mesh(ceilingGeo, hinokiMat);
        ceilingMesh.name = 'PavilionCeiling';
        ceilingMesh.userData.cameraSolid = true;
        ceilingMesh.position.y = 2.68;
        ceilingMesh.receiveShadow = true;
        pavilion.add(ceilingMesh);

        // Exposed Hinoki carpentry rafters under the ceiling
        for (let r = -2; r <= 2; r++) {
            const rBeam = new THREE.Mesh(new THREE.BoxGeometry(4.52, 0.06, 0.08), hinokiMat);
            rBeam.position.set(0, 2.64, r * 0.95);
            rBeam.castShadow = true;
            pavilion.add(rBeam);
        }

        [-1.1, 1.1].forEach(rx => {
            const rBeamZ = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.06, 4.52), hinokiMat);
            rBeamZ.position.set(rx, 2.64, 0);
            rBeamZ.castShadow = true;
            pavilion.add(rBeamZ);
        });

        // Hanging Japanese Paper Lantern (Chochin) with warm interior illumination
        const lanternGroup = new THREE.Group();
        lanternGroup.position.set(0, 2.43, -1.32);
        lanternGroup.scale.setScalar(0.72);

        const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.14, 6), borderMat);
        cord.position.y = 0.21;
        lanternGroup.add(cord);

        const lanternMat = new THREE.MeshStandardMaterial({
            color: 0xffedd5,
            emissive: 0xfde047,
            emissiveIntensity: 0.95,
            roughness: 0.4
        });
        this.lanternMaterials.push(lanternMat);
        const lanternBody = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, 0.36, 12), lanternMat);
        lanternGroup.add(lanternBody);

        const capMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });
        [-0.18, 0.18].forEach(cy => {
            const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 0.03, 12), capMat);
            cap.position.y = cy;
            lanternGroup.add(cap);
        });

        const pavilionLight = new THREE.PointLight(0xfef08a, 1.85, 8.5);
        pavilionLight.position.set(0, 0, 0);
        lanternGroup.add(pavilionLight);
        this.lanternLights.push(pavilionLight);

        pavilion.add(lanternGroup);

        const joinery = carpentry(pavilion, this.furnitureMaterials.paper);
        joinery.box(0x673923, 4.28, .12, .14, 0, 2.66, -1.32);
        // Thin cedar boards laid over the dark deck. Reveal the substrate in the joints.
        const plankDepth = TEA_PAVILION.deckSize / 24;
        for (let i = 0; i < 24; i++) {
            joinery.box([0x915632, 0x995f3b, 0x8a5031, 0x945b36][i % 4],
                TEA_PAVILION.deckSize, .012, plankDepth - .007, 0, .238, (i - 11.5) * plankDepth);
        }
        for (const side of [-1, 1]) {
            joinery.box(0x613e28, .13, .10, .54, side*1.93, 2.62, 2.3);
            joinery.lantern(side*1.93, 2.1, 2.36);
            joinery.box(0x854329, .16, .86, .16, side*1.87, 2.36, 2.1, 0, -side*.78);
            joinery.box(0x6d3527, 5.99, .13, .17, 0, 2.49, side*2.91);
            joinery.box(0xc48a51, 6.07, .039, .182, 0, 2.57, side*2.91);
            // A slatted half-screen across the back, preserving the view across the tea table.
            for (let i=0; i<9; i++) {
                joinery.box(0x975834,.065,1.08,.068,side*(.17+i*.219),.76,-2.11);
            }
            joinery.box(0x5a382b,2.05,.09,.13,side*1.015,1.28,-2.11);
            // Short side panels leave the central camera lane open above the steps.
            for (let i = 0; i < 2; i++) {
                const dx = side*(1.13+i*.47);
                joinery.box(0x2a5b59,.445,.24,.028,dx,2.37,2.19);
                joinery.box(0xecd5ad,.095,.095,.034,dx,2.36,2.19,0,.785);
            }
        }
        // 5. Tatami Meditation Mats on deck
        const buildTatamiMat = (tx, tz) => {
            const matGroup = new THREE.Group();
            matGroup.position.set(tx, 0.25, tz);

            const matCore = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.03, 0.8), tatamiMat);
            matGroup.add(matCore);

            // Black cloth border strips
            [-0.39, 0.39].forEach(bz => {
                const bStrip = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.035, 0.05), borderMat);
                bStrip.position.z = bz;
                matGroup.add(bStrip);
                joinery.box(0xe1af58, 1.19, .003, .009, tx, .268, tz + bz * .96);
            });
            for (let i = -13; i <= 13; i++) {
                joinery.box(0xbec799, .009, .003, .728, tx + i * .042, .265, tz);
            }

            pavilion.add(matGroup);
        };

        buildTatamiMat(-0.85, 0.0); // Tatami Mat #1
        buildTatamiMat(0.85, 0.0);  // Tatami Mat #2

        // Low tea table in center
        joinery.box(0x613320, .7, .048, .5, 0, .396, 0);
        joinery.box(0x9d3926, .55, .018, .36, 0, .429, 0);
        for (const side of [-1, 1]) {
            joinery.box(0x492919, .048, .13, .39, side*.205, .308, 0);
            joinery.box(0xe0af60, .55, .012, .012, 0, .443, side*.174);
            joinery.box(0xe0af60, .012, .012, .338, side*.269, .443, 0);
        }
        joinery.finish();

        // Small cast-iron kettle with a loop handle, flanked by two cups of tea.
        const vessel = (geometry, material, px, py, pz) => {
            const mesh = new THREE.Mesh(geometry, material);
            mesh.position.set(px, py, pz);
            mesh.castShadow = true;
            pavilion.add(mesh);
            return mesh;
        };
        vessel(new THREE.SphereGeometry(.109, 16, 10), ridgeMat, 0, .508, -.035).scale.y = .73;
        vessel(new THREE.CylinderGeometry(.066, .08, .019, 16), hinokiMat, 0, .577, -.035);
        vessel(new THREE.SphereGeometry(.018, 8, 6), ridgeMat, 0, .599, -.035);
        vessel(new THREE.TorusGeometry(.095, .009, 6, 16, Math.PI), ridgeMat, 0, .54, -.035);
        vessel(new THREE.CylinderGeometry(.016, .035, .105, 10), ridgeMat, 0, .548, .073).rotation.x = .89;
        for (const side of [-1, 1]) {
            vessel(new THREE.CylinderGeometry(.057, .039, .081, 12), tatamiMat, side*.18, .479, .045);
            vessel(new THREE.CylinderGeometry(.047, .047, .003, 12), woodMat, side*.18, .521, .045);
        }

        // 6. Shishi-odoshi (Bamboo water fountain rocker)
        const fountainGroup = new THREE.Group();
        fountainGroup.position.set(-2.8, 0, 1.2);

        // Fulcrum bamboo stand
        [-0.15, 0.15].forEach(fz => {
            const fPost = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.65, 8), bambooMat);
            fPost.position.set(0, 0.32, fz);
            fountainGroup.add(fPost);
        });
        const pivotRod = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.36, 8), bambooMat);
        pivotRod.rotation.x = Math.PI / 2;
        pivotRod.position.y = 0.52;
        fountainGroup.add(pivotRod);

        // Rocking bamboo pipe
        const rockerPipe = new THREE.Group();
        rockerPipe.position.set(0, 0.52, 0);

        const pipeGeo = new THREE.CylinderGeometry(0.03, 0.035, 0.72, 8);
        pipeGeo.rotateZ(Math.PI / 2);
        const pipeMesh = new THREE.Mesh(pipeGeo, bambooMat);
        pipeMesh.position.x = 0.15;
        rockerPipe.add(pipeMesh);
        fountainGroup.add(rockerPipe);
        rockerPipe.userData.isDynamic = true;
        this.shishiOdoshiPipe = rockerPipe;

        // Steady bamboo water supply spout
        const spout = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.45, 8), bambooMat);
        spout.rotation.z = -0.5;
        spout.position.set(-0.25, 0.75, 0);
        fountainGroup.add(spout);

        // Tsukubai carved stone water basin
        const basin = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 0.30, 0.32, 12), stoneMat);
        basin.position.set(0.42, 0.16, 0);
        basin.castShadow = true;
        fountainGroup.add(basin);

        const basinWater = new THREE.Mesh(new THREE.CircleGeometry(0.28, 12), waterMat);
        basinWater.rotateX(-Math.PI / 2);
        basinWater.position.set(0.42, 0.30, 0);
        fountainGroup.add(basinWater);

        // Add fountainGroup to pavilion; global _batchStaticLandmarks merges static posts/spout/basin while preserving dynamic rockerPipe
        pavilion.add(fountainGroup);

        // 7. Stone Lantern framing Entrance Approach (shifted clear of entrance steps)
        this.buildStoneLantern(x + 2.55, z + 2.8);

        this.scene.add(pavilion);
        this.wisteriaPavilion = enhanceTeaPavilionWithWisteria(pavilion, this.scene, { x, z }, ty);
        return pavilion;
    }

    /**
     * MAPLE STREAM REST STOP (KHU NGHỈ CHÂN VEN SUỐI PHONG ĐỎ - ĐÔNG BẮC)
     * Features: Round timber picnic table, stump stools & stream viewing bench.
     */
    buildMapleStreamRestStop(x, z) {
        const restGroup = new THREE.Group();
        const ty = this.terrainSystem.getTerrainHeight(x, z);
        restGroup.position.set(x, ty, z);

        const woodMat = new THREE.MeshStandardMaterial({ color: 0x5a3d28, roughness: 0.88 });
        const postMat = new THREE.MeshStandardMaterial({ color: 0x452c1e, roughness: 0.92 });

        // 1. Round Timber Picnic Table
        const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.85, 0.85, 0.08, 16), woodMat);
        tableTop.position.y = 0.72;
        tableTop.castShadow = true;
        restGroup.add(tableTop);

        const tablePost = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 0.68, 10), postMat);
        tablePost.position.y = 0.34;
        tablePost.castShadow = true;
        restGroup.add(tablePost);

        // 2. Log Stump Stools (4 seats around picnic table at radius 1.25m)
        // Solidly grounded into terrain, with height 0.44m so top surface sits at gy + 0.44m
        for (let i = 0; i < 4; i++) {
            const angle = (i * Math.PI) / 2;
            const sx = Math.cos(angle) * 1.25;
            const sz = Math.sin(angle) * 1.25;
            const wx = x + sx;
            const wz = z + sz;
            const gy = this.terrainSystem.getTerrainHeight(wx, wz);
            // Height of stool is 0.44m above local ground, extending 0.18m into ground for solid anchor
            const topY = gy + 0.44;
            const bottomY = Math.min(gy, ...[-.26,.26].flatMap(dx => [-.26,.26].map(dz =>
                this.terrainSystem.getTerrainHeight(wx+dx, wz+dz)))) - .1;
            const totalH = topY - bottomY;
            const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, totalH, 12), postMat);
            // In restGroup local space:
            stool.position.set(sx, (bottomY + topY) * 0.5 - ty, sz);
            stool.castShadow = true;
            stool.receiveShadow = true;
            restGroup.add(stool);
            const seat = new THREE.Mesh(new THREE.CylinderGeometry(.246,.25,.048,16), this.furnitureMaterials.oak);
            seat.position.set(sx, topY - ty - .015, sz);
            restGroup.add(seat);
        }

        // Ceramic teapot & cup on tea table
        const teaSetMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35 });
        const teapot = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.085, 0.12, 12), teaSetMat);
        teapot.position.set(0.08, 0.82, -0.05);
        teapot.castShadow = true;
        restGroup.add(teapot);

        const teacup = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.025, 0.05, 10), teaSetMat);
        teacup.position.set(-0.15, 0.78, 0.12);
        teacup.castShadow = true;
        restGroup.add(teacup);

        batchFurniture(restGroup);
        this.scene.add(restGroup);

        const { bench, sign } = MAPLE_PONDSIDE;
        this.buildWoodenBench(bench.x, bench.z, bench.rotationY);
        this.buildSignpost(sign.x, sign.z, sign.rotationY, 'MAPLE REST STOP');

        return restGroup;
    }

    update(time, timeOfDaySystem = null, viewPos = null, skipWisteria = false) {
        if (!viewPos || Math.hypot(viewPos.x - HUB_DECK.x, viewPos.z - HUB_DECK.z) < 32) {
            this.terminalCanvasStreamer.update(time);
        }

        if (this.campfireLight) {
            const flicker = Math.sin(time * 11.5) * 0.35 + Math.cos(time * 16.3) * 0.25;
            this.campfireLight.intensity = Math.max(1.2, 2.2 + flicker);
        }

        // Animated Shishi-odoshi bamboo pipe rocker cycle (~6.5 sec period)
        if (this.shishiOdoshiPipe) {
            const cycle = (time % 6.5) / 6.5; // 0.0 to 1.0
            if (cycle < 0.75) {
                // Filling with water: tilts forward slowly from 0.0 to 0.48 rad
                const t = cycle / 0.75;
                this.shishiOdoshiPipe.rotation.z = t * 0.48;
            } else if (cycle < 0.85) {
                // Snaps back rapidly and thuds on the stone
                const snapT = (cycle - 0.75) / 0.10;
                this.shishiOdoshiPipe.rotation.z = (1.0 - snapT) * 0.48;
            } else {
                // Resting on stone
                this.shishiOdoshiPipe.rotation.z = 0.0;
            }
        }

        if (this.wisteriaPavilion && !skipWisteria) {
            const withinWisteriaRange = !viewPos || ((viewPos.x - TEA_PAVILION.x) ** 2 + (viewPos.z - TEA_PAVILION.z) ** 2 <= 115 * 115);
            if (withinWisteriaRange) {
                const dt = this._lastUpdateTime == null ? 0.016 : Math.min(Math.max(time - this._lastUpdateTime, 0), 0.05);
                const liveRain = typeof window !== 'undefined'
                    ? (window.openWorld3D?.world?.weather?.rainParticles?.material?.opacity
                        ?? window.weatherSystem?.rainParticles?.material?.opacity
                        ?? timeOfDaySystem?.clock?.globalAtmosphereUniforms?.uWetnessIntensity?.value
                        ?? 0)
                    : 0;
                this.wisteriaPavilion.update(dt, liveRain, time);
            }
        }
        this._lastUpdateTime = time;

        // Dynamic Day/Night lighting updates for lanterns and holographic screens
        if (timeOfDaySystem) {
            const lanternIntensity = timeOfDaySystem.lanternPointLightIntensity || 0;

            if (this.lanternLights && this.lanternLights.length > 0) {
                for (let i = 0; i < this.lanternLights.length; i++) {
                    const l = this.lanternLights[i];
                    if (l) {
                        l.intensity = lanternIntensity;
                    }
                }
            }

            if (this.lanternMaterials && this.lanternMaterials.length > 0) {
                const emissiveFactor = Math.min(0.86, Math.max(0.05, lanternIntensity * 0.36));
                for (let i = 0; i < this.lanternMaterials.length; i++) {
                    const m = this.lanternMaterials[i];
                    if (m) {
                        m.emissiveIntensity = emissiveFactor;
                    }
                }
            }

        }
    }

    updateTerminalStream(text) {
        if (this.terminalCanvasStreamer) {
            this.terminalCanvasStreamer.appendData(text);
        }
    }
}
