import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { graniteMoss, agedCedar } from './kumorin-craft.js';
import { coreExpandMask } from './expansion-terrain.js';
import {
    ITOMORI_TRAIL,
    SUZUME_BRANCH_TRAIL,
    SUGA_STAIRS,
    ITOMORI_CRATER,
    ITOMORI_OVERLOOK,
    ITOMORI_CAUSEWAY,
    sugaStairsLocal
} from './itomori-layout.js';
import {
    ABURAYA_APPROACH_TRAIL,
    ABURAYA_BRIDGE,
    ABURAYA_TERRACE,
    ABURAYA_FACADE_AABB
} from './aburaya-layout.js';
import {
    EAST_COAST_SPUR,
    CAUSEWAY_APPROACH_SPUR,
    UMIHARA_RAIL,
    SIXTH_STATION,
    SEA_CAUSEWAY
} from './umihara-layout.js';
import { SUZUME_GATE_POS } from './suzume-realm.js';
import { WEATHERING_GATE_POS } from './weathering-layout.js';

function createRng(seedInit) {
    let seed = seedInit >>> 0;
    return () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
    };
}

function distToPolyline(x, z, pts) {
    let best = Infinity;
    for (let i = 0; i < pts.length - 1; i++) {
        const [ax, az] = pts[i];
        const [bx, bz] = pts[i + 1];
        const dx = bx - ax;
        const dz = bz - az;
        const lenSq = dx * dx + dz * dz;
        const t = lenSq > 1e-6 ? Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / lenSq)) : 0;
        const d = Math.hypot(x - (ax + dx * t), z - (az + dz * t));
        if (d < best) best = d;
    }
    return best;
}

function isNearBox(x, z, box, margin) {
    return x >= box.minX - margin && x <= box.maxX + margin && z >= box.minZ - margin && z <= box.maxZ + margin;
}

function buildBasaltRockGeo() {
    const geo = new THREE.DodecahedronGeometry(1.0, 1);
    const pos = geo.attributes.position;
    for (let i = 0; i < pos.count; i++) {
        let vx = pos.getX(i);
        let vy = pos.getY(i);
        let vz = pos.getZ(i);
        // Flatten facets into stepped angular volcanic basalt strata
        const step = 0.86 + 0.16 * Math.sin(vx * 3.1 + vz * 2.7) + 0.12 * Math.cos(vy * 4.2);
        vx *= step;
        vy *= vy < 0 ? 0.85 : 1.08;
        vz *= step * (0.90 + 0.14 * Math.sin(vx * 1.9 - vy * 2.3));
        pos.setXYZ(i, vx, vy, vz);
    }
    geo.computeVertexNormals();
    return geo;
}

function buildCedarTrunkGeo() {
    const g = new THREE.CylinderGeometry(0.14, 0.42, 1.0, 7);
    g.translate(0, 0.5, 0);
    return g;
}

function buildCedarCrownGeo() {
    const parts = [];
    const tiers = [
        { y: 0.34, rBot: 0.25, rTop: 0.08, h: 0.22 },
        { y: 0.50, rBot: 0.22, rTop: 0.07, h: 0.21 },
        { y: 0.65, rBot: 0.18, rTop: 0.055, h: 0.20 },
        { y: 0.79, rBot: 0.14, rTop: 0.04, h: 0.18 },
        { y: 0.91, rBot: 0.095, rTop: 0.015, h: 0.17 }
    ];
    for (let i = 0; i < tiers.length; i++) {
        const t = tiers[i];
        const cone = new THREE.CylinderGeometry(t.rTop, t.rBot, t.h, 7);
        const non = cone.index ? cone.toNonIndexed() : cone;
        if (cone.index) cone.dispose();
        non.rotateY(i * 0.48);
        non.translate(0, t.y, 0);
        for (const k of Object.keys(non.attributes)) {
            if (k !== 'position' && k !== 'normal' && k !== 'uv') non.deleteAttribute(k);
        }
        parts.push(non);
    }
    const merged = mergeGeometries(parts, false);
    for (const p of parts) p.dispose();
    return merged;
}

function buildSusukiClumpGeo() {
    const parts = [];
    for (let b = 0; b < 5; b++) {
        const ang = (b / 5) * Math.PI * 2 + (b % 2) * 0.3;
        const lean = 0.22 + (b % 3) * 0.11;
        const h = 1.15 + (b % 3) * 0.28;
        const blade = new THREE.PlaneGeometry(0.16, h, 1, 3);
        const pos = blade.attributes.position;
        for (let i = 0; i < pos.count; i++) {
            const uy = (pos.getY(i) + h * 0.5) / h; // 0 base -> 1 tip
            const taper = uy < 0.68 ? 1.0 - uy * 0.35 : (1.0 - uy) * 2.2 + 0.15;
            pos.setX(i, pos.getX(i) * taper);
            pos.setY(i, uy * h);
            pos.setZ(i, uy * uy * lean * h);
        }
        blade.rotateY(ang);
        blade.computeVertexNormals();
        const non = blade.index ? blade.toNonIndexed() : blade;
        if (blade.index) blade.dispose();
        parts.push(non);
    }
    const merged = mergeGeometries(parts, false);
    for (const p of parts) p.dispose();
    return merged;
}

/**
 * EXPANSION BIOME SYSTEM — KUMORIN-GRADE 480m FORESTS, BASALT CLIFFS,
 * SWAYING SUSUKI MEADOWS & VALLEY HEIGHT-MIST
 *
 * Strictly zero objects inside core [-62..62, -82..100] (coreExpandMask > 0.05).
 * Spatial 64m cell visibility keeps active draw calls compact (~8–14 DCs near any landmark,
 * <= 4 distant silhouette meshes visible from Hub!).
 */
export class ExpansionBiomeSystem {
    constructor(scene, terrain) {
        this.scene = scene;
        this.terrain = terrain;
        this.group = new THREE.Group();
        this.group.name = 'ExpansionBiomeSystem';

        this.cells = new Map();
        this.cliffMeshes = [];
        this.susukiMaterial = null;
        this.mistMaterial = null;
        this.elapsed = 0;
        this._lastViewPos = new THREE.Vector3(Infinity, 0, Infinity);

        this.build();
        if (this.scene) {
            this.scene.add(this.group);
        }
    }

    _height(x, z) {
        return this.terrain ? this.terrain.getTerrainHeight(x, z) : 0;
    }

    _isExcludedForTrees(x, z) {
        // Strict core zero-drift boundary
        if (coreExpandMask(x, z) <= 0.06) return true;
        // Trails
        if (distToPolyline(x, z, ITOMORI_TRAIL) < 4.2) return true;
        if (distToPolyline(x, z, SUZUME_BRANCH_TRAIL) < 4.0) return true;
        if (distToPolyline(x, z, ABURAYA_APPROACH_TRAIL) < 4.6) return true;
        if (distToPolyline(x, z, EAST_COAST_SPUR) < 4.5) return true;
        if (distToPolyline(x, z, CAUSEWAY_APPROACH_SPUR) < 4.5) return true;
        // Suga Stairs corridor & Overlook sightline
        const sl = sugaStairsLocal(x, z);
        if (sl.u > -0.14 && sl.u < 1.18 && Math.abs(sl.v) < 5.6) return true;
        if (Math.hypot(x - ITOMORI_OVERLOOK.x, z - ITOMORI_OVERLOOK.z) < 6.4) return true;
        // Sightline cone from Overlook (104.3,-104.3) -> Goshinboku (125,-130) & SW Rim -> Causeway
        if (x > 100 && x < 130 && z > -134 && z < -93) return true;
        // Itomori caldera bowl + causeway
        const rC = Math.hypot(x - ITOMORI_CRATER.cx, z - ITOMORI_CRATER.cz);
        if (rC < 36.2) return true;
        if (isNearBox(x, z, { minX: ITOMORI_CAUSEWAY.minX, maxX: ITOMORI_CAUSEWAY.maxX, minZ: ITOMORI_CAUSEWAY.minZ, maxZ: ITOMORI_CAUSEWAY.rimHeadMaxZ }, 4.2)) return true;
        // Aburaya bridge, alley, terrace, bathhouse & creek
        if (isNearBox(x, z, ABURAYA_BRIDGE, 4.8)) return true;
        if (x > -56 && x < -38 && z > -55 && z < -37) return true;
        if (isNearBox(x, z, ABURAYA_TERRACE, 3.8)) return true;
        if (isNearBox(x, z, ABURAYA_FACADE_AABB, 4.0)) return true;
        if (x > -80 && x < -65 && z > -68 && z < -30) return true;
        // Suzume Ruin courtyard
        if (Math.hypot(x - SUZUME_GATE_POS.x, z - SUZUME_GATE_POS.z) < 8.8) return true;
        // Weathering coastal stairs & approach
        if (Math.hypot(x - WEATHERING_GATE_POS.x, z - WEATHERING_GATE_POS.z) < 7.8) return true;
        if (x > 74 && x < 82 && z > 57 && z < 73) return true;
        // Umihara Sea Railway & South Ocean
        if (z > 64.5) return true;
        if (Math.abs(z - UMIHARA_RAIL.z) < 6.0) return true;
        if (isNearBox(x, z, SIXTH_STATION, 6.0) || isNearBox(x, z, SEA_CAUSEWAY, 4.0)) return true;
        return false;
    }

    _getCell(x, z) {
        const cx = Math.floor(x / 64);
        const cz = Math.floor(z / 64);
        const key = `${cx},${cz}`;
        let cell = this.cells.get(key);
        if (!cell) {
            cell = {
                cx: cx * 64 + 32,
                cz: cz * 64 + 32,
                trunks: [],
                crowns: [],
                susuki: [],
                meshes: []
            };
            this.cells.set(key, cell);
        }
        return cell;
    }

    build() {
        const rand = createRng(8241973);
        const dummy = new THREE.Object3D();
        const color = new THREE.Color();

        // Shared procedural matte Kumorin textures
        const rockTex = graniteMoss();
        const barkTex = agedCedar();

        // 1. VOLCANIC BASALT & MOSSY GORGE CLIFFS (Always-on distant landmark framing!)
        const rockPlacements = [];
        const pushRock = (x, y, z, sx, sy, sz, rx, ry, rz, hex) => {
            rockPlacements.push({ x, y, z, sx, sy, sz, rx, ry, rz, hex });
        };

        // 1a. Itomori Crater 360° Basalt Inner Wall Mask (completely hides stretched brown heightfield!)
        const { cx: icx, cz: icz, lakeRadius } = ITOMORI_CRATER;
        const craterRocks = 96;
        const basaltPalette = [0x4c4d4a, 0x57564e, 0x434643, 0x5e5c52, 0x4f5646, 0x3f433f];
        for (let i = 0; i < craterRocks; i++) {
            const ang = (i / craterRocks) * Math.PI * 2 + (rand() - 0.5) * 0.04;
            const px = icx + Math.cos(ang) * (lakeRadius - 0.8 + rand() * 2.8);
            const pz = icz + Math.sin(ang) * (lakeRadius - 0.8 + rand() * 2.8);
            // Leave wide clean opening for the south causeway descent + Torii gate
            if (pz > -108.5 && Math.abs(px - ITOMORI_CAUSEWAY.cx) < 5.8) continue;
            // Lower rocks near Overlook sightline so view across the mirror lake stays panoramic
            const isOverlookArc = Math.hypot(px - ITOMORI_OVERLOOK.x, pz - ITOMORI_OVERLOOK.z) < 12.0;
            const backWallBoost = pz < -138 ? 1.8 : 0.0;
            const hScale = (isOverlookArc ? 3.2 : 4.6 + rand() * 3.2) + backWallBoost * 0.5;
            const wScale = 3.2 + rand() * 2.6;
            const dScale = 2.6 + rand() * 2.2;
            const yBase = isOverlookArc ? 18.0 : 18.6 + rand() * 1.4 + backWallBoost * 0.35;
            pushRock(
                px, yBase, pz,
                wScale, hScale, dScale,
                (rand() - 0.5) * 0.35,
                -ang + Math.PI * 0.5 + (rand() - 0.5) * 0.45,
                (rand() - 0.5) * 0.25,
                basaltPalette[i % basaltPalette.length]
            );
            // Secondary upper shoulder moss crag along outer lip (except Overlook arc)
            if (!isOverlookArc && i % 2 === 0) {
                const ox = icx + Math.cos(ang) * (lakeRadius + 2.4 + rand() * 1.8);
                const oz = icz + Math.sin(ang) * (lakeRadius + 2.4 + rand() * 1.8);
                pushRock(
                    ox, 21.8 + rand() * 0.9 + backWallBoost * 0.4, oz,
                    2.8 + rand() * 2.1, 2.2 + rand() * 1.8, 2.4 + rand() * 1.6,
                    (rand() - 0.5) * 0.3, rand() * Math.PI * 2, (rand() - 0.5) * 0.3,
                    0x53604a
                );
            }
        }

        // 1b. Aburaya Gorge Cliff Walls & Monumental Backdrop Crags (x: -135..-52)
        // North waterfall headwall & flanks (cradling the cascading silver waterfall at x ≈ -73, z ≈ -62)
        const gorgeSpecs = [
            // North cliff cleanly BEHIND waterfall plane (z = -60.2) + wide flanking rock walls
            { x: -73.0, z: -65.2, y: 11.2, sx: 7.2, sy: 10.8, sz: 4.0 },
            { x: -80.8, z: -61.6, y: 10.5, sx: 4.4, sy: 10.0, sz: 3.8 },
            { x: -65.2, z: -61.6, y: 9.8, sx: 4.2, sy: 9.5, sz: 3.8 },
            // North & South steep walls flanking creek gorge
            { x: -79.0, z: -53.2, y: 5.6, sx: 3.4, sy: 4.8, sz: 3.8 },
            { x: -58.5, z: -53.5, y: 5.8, sx: 3.6, sy: 5.0, sz: 4.0 },
            { x: -79.2, z: -38.8, y: 5.4, sx: 3.5, sy: 4.6, sz: 3.8 },
            { x: -58.2, z: -38.5, y: 5.4, sx: 3.5, sy: 4.6, sz: 3.8 },
            { x: -73.0, z: -31.5, y: 5.2, sx: 5.0, sy: 4.4, sz: 3.6 }
        ];
        for (const s of gorgeSpecs) {
            pushRock(s.x, s.y, s.z, s.sx, s.sy, s.sz, (rand() - 0.5) * 0.16, rand() * Math.PI, (rand() - 0.5) * 0.14, basaltPalette[Math.floor(rand() * basaltPalette.length)]);
        }
        // Monumental western backdrop cliff amphitheater behind Aburaya Bathhouse
        for (let z = -76; z <= -18; z += 7.5) {
            const x = -121 - rand() * 8;
            pushRock(
                x, 12.5 + rand() * 5.0, z + (rand() - 0.5) * 2.5,
                6.2 + rand() * 3.8, 11.5 + rand() * 6.5, 5.5 + rand() * 3.2,
                (rand() - 0.5) * 0.2, rand() * Math.PI, (rand() - 0.5) * 0.16,
                z % 2 === 0 ? 0x4b5344 : 0x4a4c49
            );
        }

        // 1c. Coastal reef & sea cliff rocks near Weathering cove flanks & far beach
        for (const [rx, rz, rs] of [
            [69.5, 67.5, 2.2], [86.5, 67.0, 2.6], [89.0, 72.5, 3.0],
            [96.0, 70.0, 3.6], [-78.0, 78.0, 3.8], [-92.0, 76.0, 4.4],
            [108.0, 76.0, 4.2], [-108.0, 80.0, 4.8]
        ]) {
            const ry = this._height(rx, rz);
            pushRock(rx, ry + rs * 0.2, rz, rs * 1.4, rs * 0.9, rs * 1.1, (rand() - 0.5) * 0.25, rand() * Math.PI, (rand() - 0.5) * 0.25, 0x4b504e);
        }

        const rockGeo = buildBasaltRockGeo();
        const rockMat = new THREE.MeshStandardMaterial({
            map: rockTex,
            roughness: 0.93,
            metalness: 0.02
        });
        const cliffMesh = new THREE.InstancedMesh(rockGeo, rockMat, rockPlacements.length);
        cliffMesh.name = 'ExpansionBasaltCliffs';
        cliffMesh.receiveShadow = true;
        cliffMesh.castShadow = false;
        rockPlacements.forEach((p, i) => {
            dummy.position.set(p.x, p.y, p.z);
            dummy.rotation.set(p.rx, p.ry, p.rz);
            dummy.scale.set(p.sx, p.sy, p.sz);
            dummy.updateMatrix();
            cliffMesh.setMatrixAt(i, dummy.matrix);
            color.setHex(p.hex);
            cliffMesh.setColorAt(i, color);
        });
        cliffMesh.instanceMatrix.needsUpdate = true;
        if (cliffMesh.instanceColor) cliffMesh.instanceColor.needsUpdate = true;
        cliffMesh.computeBoundingSphere();
        this.group.add(cliffMesh);
        this.cliffMeshes.push(cliffMesh);

        // 2. CATHEDRAL-SCALE KUMORIN CEDARS (18–32m), AUTUMN MAPLES & COASTAL PINES
        const cedarPalette = [0x1f3d29, 0x264b31, 0x2c5737, 0x1a3322, 0x34613b];
        const maplePalette = [0x9e3422, 0xb84626, 0x87261c, 0xc96628];

        const addTree = (x, z, h, wScale, paletteHex) => {
            if (this._isExcludedForTrees(x, z)) return;
            const y = this._height(x, z);
            if (y < -0.1) return;
            const cell = this._getCell(x, z);
            const rotY = rand() * Math.PI * 2;
            const leanX = (rand() - 0.5) * 0.08;
            const leanZ = (rand() - 0.5) * 0.08;
            cell.trunks.push({ x, y: y - 0.35, z, sx: wScale * 1.15, sy: h * 0.56, sz: wScale * 1.15, rx: leanX, ry: rotY, rz: leanZ, hex: 0x453124 });
            cell.crowns.push({ x, y: y - 0.25, z, sx: wScale * h * 0.72, sy: h, sz: wScale * h * 0.72, rx: leanX * 0.7, ry: rotY, rz: leanZ * 0.7, hex: paletteHex });
        };

        // 2a. Dense Cedar Ring Encircling Suzume Ruin Courtyard (r = 9.2..21m)
        for (let i = 0; i < 34; i++) {
            const ang = (i / 34) * Math.PI * 2 + (rand() - 0.5) * 0.14;
            const r = 9.2 + rand() * 11.5;
            addTree(
                SUZUME_GATE_POS.x + Math.cos(ang) * r,
                SUZUME_GATE_POS.z + Math.sin(ang) * r,
                20 + rand() * 12,
                0.88 + rand() * 0.42,
                cedarPalette[i % cedarPalette.length]
            );
        }

        // 2b. Majestic Forest Wrapping Itomori Outer Caldera Ridge (r = 37..80m)
        for (let i = 0; i < 118; i++) {
            const ang = (i / 118) * Math.PI * 2 + (rand() - 0.5) * 0.08;
            const r = 37.5 + rand() * 42.0;
            const x = icx + Math.cos(ang) * r;
            const z = icz + Math.sin(ang) * r;
            const isMaple = rand() < 0.22;
            const pal = isMaple ? maplePalette : cedarPalette;
            addTree(x, z, isMaple ? 11 + rand() * 6 : 18 + rand() * 14, isMaple ? 1.05 : 0.85 + rand() * 0.45, pal[Math.floor(rand() * pal.length)]);
        }

        // 2c. Suga Stairs Flanking Woodland (mystical shrine approach framing!)
        for (let k = 0; k < 22; k++) {
            const u = 0.05 + (k / 22) * 0.90;
            const side = k % 2 === 0 ? -1 : 1;
            const v = side * (6.2 + rand() * 10.5);
            const sx = SUGA_STAIRS.base.x + (u * SUGA_STAIRS.run + v) * Math.SQRT1_2;
            const sz = SUGA_STAIRS.base.z + (-u * SUGA_STAIRS.run + v) * Math.SQRT1_2;
            const isMaple = rand() < 0.28;
            const pal = isMaple ? maplePalette : cedarPalette;
            addTree(sx, sz, isMaple ? 10 + rand() * 6 : 16 + rand() * 12, isMaple ? 1.0 : 0.82 + rand() * 0.35, pal[Math.floor(rand() * pal.length)]);
        }

        // 2d. Lush Aburaya Gorge Cedars & Crimson Maples
        for (let i = 0; i < 105; i++) {
            const x = -158 + rand() * 96;
            const z = -96 + rand() * 116;
            const isMaple = rand() < 0.30;
            const pal = isMaple ? maplePalette : cedarPalette;
            addTree(x, z, isMaple ? 11 + rand() * 7 : 19 + rand() * 14, isMaple ? 1.05 : 0.88 + rand() * 0.42, pal[Math.floor(rand() * pal.length)]);
        }

        // 2e. Wind-Bent Coastal Black Pines behind Kamakura Fumikiri & Far Outer Rim Fill
        for (let i = 0; i < 28; i++) {
            const x = 44 + rand() * 58;
            const z = 42 + rand() * 20;
            addTree(x, z, 11 + rand() * 6, 0.9 + rand() * 0.35, cedarPalette[i % cedarPalette.length]);
        }
        // Broad outer valley horizon silhouettes so NO bare green hill rim exists in any 360° panorama
        for (let i = 0; i < 90; i++) {
            const ang = (i / 90) * Math.PI * 2;
            const r = 115 + rand() * 82;
            const x = Math.cos(ang) * r;
            const z = Math.sin(ang) * r;
            if (z > 62) continue;
            addTree(x, z, 22 + rand() * 14, 1.0 + rand() * 0.48, cedarPalette[i % cedarPalette.length]);
        }

        // 3. WINDSWEPT SILVER-GOLD PAMPAS GRASS (SUSUKI) & FERNS
        const addSusuki = (x, z, s) => {
            if (coreExpandMask(x, z) <= 0.05) return;
            if (distToPolyline(x, z, ITOMORI_TRAIL) < 2.2) return;
            if (distToPolyline(x, z, SUZUME_BRANCH_TRAIL) < 2.2) return;
            if (distToPolyline(x, z, ABURAYA_APPROACH_TRAIL) < 2.6) return;
            const sl = sugaStairsLocal(x, z);
            if (sl.u > -0.06 && sl.u < 1.06 && Math.abs(sl.v) < 3.4) return;
            if (Math.hypot(x - ITOMORI_OVERLOOK.x, z - ITOMORI_OVERLOOK.z) < 4.2) return;
            if (Math.hypot(x - SUZUME_GATE_POS.x, z - SUZUME_GATE_POS.z) < 6.6) return;
            if (isNearBox(x, z, ABURAYA_BRIDGE, 2.8) || isNearBox(x, z, ABURAYA_TERRACE, 2.4) || isNearBox(x, z, ABURAYA_FACADE_AABB, 1.8)) return;
            const rC = Math.hypot(x - icx, z - icz);
            if (rC > 7.0 && rC < 30.8) return; // keep lake water clear
            if (isNearBox(x, z, { minX: ITOMORI_CAUSEWAY.minX, maxX: ITOMORI_CAUSEWAY.maxX, minZ: ITOMORI_CAUSEWAY.minZ, maxZ: ITOMORI_CAUSEWAY.rimHeadMaxZ }, 2.6)) return;
            if (z > -104.0 && z < -89.0 && Math.abs(x - ITOMORI_CAUSEWAY.cx) < 5.6) return;
            if (z > 64.0) return;

            const y = this._height(x, z);
            const cell = this._getCell(x, z);
            const isGold = rand() < 0.65;
            cell.susuki.push({
                x, y: y - 0.05, z,
                sx: s * (0.85 + rand() * 0.35),
                sy: s * (0.85 + rand() * 0.45),
                sz: s * (0.85 + rand() * 0.35),
                ry: rand() * Math.PI * 2,
                hex: isGold ? 0xd8c89c : 0x5c7a48
            });
        };

        // Carpet Itomori outer rim slopes with golden windswept susuki plumes
        for (let i = 0; i < 420; i++) {
            const ang = rand() * Math.PI * 2;
            const r = 32.2 + rand() * 26.0;
            addSusuki(icx + Math.cos(ang) * r, icz + Math.sin(ang) * r, 0.85 + rand() * 0.65);
        }
        // Suga Stairs & Suzume hillside flanks
        for (let i = 0; i < 160; i++) {
            const u = rand() * 1.05;
            const side = rand() < 0.5 ? -1 : 1;
            const v = side * (3.6 + rand() * 11.0);
            addSusuki(SUGA_STAIRS.base.x + (u * SUGA_STAIRS.run + v) * Math.SQRT1_2, SUGA_STAIRS.base.z + (-u * SUGA_STAIRS.run + v) * Math.SQRT1_2, 0.8 + rand() * 0.55);
        }
        for (let i = 0; i < 110; i++) {
            const ang = rand() * Math.PI * 2;
            const r = 6.8 + rand() * 10.5;
            addSusuki(SUZUME_GATE_POS.x + Math.cos(ang) * r, SUZUME_GATE_POS.z + Math.sin(ang) * r, 0.78 + rand() * 0.5);
        }
        // Goshinboku sacred island shoreline reed ring
        for (let i = 0; i < 36; i++) {
            const ang = (i / 36) * Math.PI * 2;
            const rx = icx + Math.cos(ang) * (5.2 + rand() * 0.8);
            const rz = icz + Math.sin(ang) * (5.2 + rand() * 0.8);
            if (rz > -125.0 && Math.abs(rx - icx) < 2.2) continue;
            const cell = this._getCell(rx, rz);
            cell.susuki.push({ x: rx, y: 18.52, z: rz, sx: 0.75, sy: 0.85 + rand() * 0.35, sz: 0.75, ry: rand() * Math.PI * 2, hex: 0xe6d4a4 });
        }

        // Build per-cell instanced meshes (compact draw calls + smooth distance culling!)
        const trunkGeo = buildCedarTrunkGeo();
        const crownGeo = buildCedarCrownGeo();
        const susukiGeo = buildSusukiClumpGeo();

        const trunkMat = new THREE.MeshStandardMaterial({ map: barkTex, roughness: 0.94, metalness: 0.0 });
        const crownMat = new THREE.MeshStandardMaterial({ roughness: 0.88, metalness: 0.0 });
        this.susukiMaterial = new THREE.MeshStandardMaterial({
            roughness: 0.84,
            metalness: 0.0,
            side: THREE.DoubleSide
        });
        this.susukiMaterial.userData.uTime = { value: 0 };
        this.susukiMaterial.onBeforeCompile = (shader) => {
            shader.uniforms.uTime = this.susukiMaterial.userData.uTime;
            shader.vertexShader = shader.vertexShader
                .replace('#include <common>', `#include <common>\nuniform float uTime;`)
                .replace('#include <begin_vertex>', `
                    #include <begin_vertex>
                    float swayH = clamp(position.y, 0.0, 2.0);
                    float wPhase = instanceMatrix[3].x * 0.14 + instanceMatrix[3].z * 0.11 + uTime * 1.65;
                    transformed.x += sin(wPhase) * 0.16 * swayH * swayH;
                    transformed.z += cos(wPhase * 0.82) * 0.10 * swayH * swayH;
                `);
        };

        for (const cell of this.cells.values()) {
            if (cell.trunks.length) {
                const tMesh = new THREE.InstancedMesh(trunkGeo, trunkMat, cell.trunks.length);
                const cMesh = new THREE.InstancedMesh(crownGeo, crownMat, cell.crowns.length);
                tMesh.receiveShadow = true;
                cMesh.receiveShadow = true;
                tMesh.castShadow = false;
                cMesh.castShadow = false;
                tMesh.name = 'ExpansionTreeTrunks';
                cMesh.name = 'ExpansionTreeCrowns';
                cell.trunks.forEach((p, i) => {
                    dummy.position.set(p.x, p.y, p.z);
                    dummy.rotation.set(p.rx, p.ry, p.rz);
                    dummy.scale.set(p.sx, p.sy, p.sz);
                    dummy.updateMatrix();
                    tMesh.setMatrixAt(i, dummy.matrix);
                    color.setHex(p.hex);
                    tMesh.setColorAt(i, color);
                });
                cell.crowns.forEach((p, i) => {
                    dummy.position.set(p.x, p.y, p.z);
                    dummy.rotation.set(p.rx, p.ry, p.rz);
                    dummy.scale.set(p.sx, p.sy, p.sz);
                    dummy.updateMatrix();
                    cMesh.setMatrixAt(i, dummy.matrix);
                    color.setHex(p.hex);
                    cMesh.setColorAt(i, color);
                });
                tMesh.instanceMatrix.needsUpdate = true;
                cMesh.instanceMatrix.needsUpdate = true;
                if (tMesh.instanceColor) tMesh.instanceColor.needsUpdate = true;
                if (cMesh.instanceColor) cMesh.instanceColor.needsUpdate = true;
                tMesh.computeBoundingSphere();
                cMesh.computeBoundingSphere();
                this.group.add(tMesh, cMesh);
                cell.meshes.push({ mesh: tMesh, showSq: 118 * 118, hideSq: 132 * 132 });
                cell.meshes.push({ mesh: cMesh, showSq: 145 * 145, hideSq: 162 * 162 });
            }
            if (cell.susuki.length) {
                const sMesh = new THREE.InstancedMesh(susukiGeo, this.susukiMaterial, cell.susuki.length);
                sMesh.name = 'ExpansionSusuki';
                sMesh.userData.isDynamic = true;
                sMesh.receiveShadow = true;
                sMesh.castShadow = false;
                cell.susuki.forEach((p, i) => {
                    dummy.position.set(p.x, p.y, p.z);
                    dummy.rotation.set(0, p.ry, 0);
                    dummy.scale.set(p.sx, p.sy, p.sz);
                    dummy.updateMatrix();
                    sMesh.setMatrixAt(i, dummy.matrix);
                    color.setHex(p.hex);
                    sMesh.setColorAt(i, color);
                });
                sMesh.instanceMatrix.needsUpdate = true;
                if (sMesh.instanceColor) sMesh.instanceColor.needsUpdate = true;
                sMesh.computeBoundingSphere();
                this.group.add(sMesh);
                cell.meshes.push({ mesh: sMesh, showSq: 84 * 84, hideSq: 96 * 96 });
            }
        }

        // 4. VALLEY HEIGHT-MIST RIBBONS (1 single translucent shader draw call!)
        this._buildValleyMist();
    }

    _buildValleyMist() {
        const parts = [];
        const addDisc = (x, y, z, rx, rz, kind) => {
            const g = new THREE.PlaneGeometry(rx * 2, rz * 2, 1, 1);
            g.rotateX(-Math.PI * 0.5);
            g.translate(x, y, z);
            const non = g.index ? g.toNonIndexed() : g;
            if (g.index) g.dispose();
            const count = non.attributes.position.count;
            const kindArr = new Float32Array(count);
            kindArr.fill(kind);
            non.setAttribute('aKind', new THREE.BufferAttribute(kindArr, 1));
            parts.push(non);
        };
        // Aburaya Gorge low drifting mist bank + Itomori Caldera mirror lake mist veil
        addDisc(-73.0, 4.15, -46.0, 14.0, 18.0, 0.0);
        addDisc(ITOMORI_CRATER.cx, 18.25, ITOMORI_CRATER.cz, 28.0, 28.0, 1.0);
        addDisc(ITOMORI_CRATER.cx, 19.05, ITOMORI_CRATER.cz, 25.0, 25.0, 1.0);

        const merged = mergeGeometries(parts, false);
        for (const p of parts) p.dispose();

        this.mistMaterial = new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
            uniforms: {
                uTime: { value: 0 },
                uTint: { value: new THREE.Color(0xeef6fb) },
                uOpacity: { value: 0.24 }
            },
            vertexShader: `
                attribute float aKind;
                varying vec2 vUv;
                varying float vKind;
                void main() {
                    vUv = uv;
                    vKind = aKind;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `,
            fragmentShader: `
                uniform float uTime;
                uniform vec3 uTint;
                uniform float uOpacity;
                varying vec2 vUv;
                varying float vKind;

                float hash(vec2 p) {
                    p = fract(p * vec2(127.1, 311.7));
                    p += dot(p, p + 34.5);
                    return fract(p.x * p.y);
                }
                float noise(vec2 p) {
                    vec2 i = floor(p);
                    vec2 f = fract(p);
                    f = f * f * (3.0 - 2.0 * f);
                    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
                               mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
                }

                void main() {
                    vec2 centered = (vUv - 0.5) * 2.0;
                    float r = length(centered);
                    float edgeFade = 1.0 - smoothstep(0.45, 0.98, r);
                    // Clear center of Itomori lake around Goshinboku island so sacred roots stay sharp
                    float islandHole = vKind > 0.5 ? smoothstep(0.20, 0.44, r) : 1.0;
                    vec2 drift = vUv * 4.5 + vec2(uTime * 0.032, -uTime * 0.018);
                    float wisp = noise(drift) * 0.6 + noise(drift * 2.2 - uTime * 0.025) * 0.4;
                    float alpha = edgeFade * islandHole * smoothstep(0.28, 0.82, wisp) * uOpacity;
                    if (alpha < 0.005) discard;
                    gl_FragColor = vec4(uTint, alpha);
                }
            `
        });
        const mistMesh = new THREE.Mesh(merged, this.mistMaterial);
        mistMesh.name = 'ExpansionMist';
        mistMesh.userData.isDynamic = true;
        mistMesh.renderOrder = 6;
        this.group.add(mistMesh);
    }

    update(delta, viewPos = null, timeHour = 12, katawareFactor = 0) {
        this.elapsed += Math.min(delta || 0, 0.05);
        if (this.susukiMaterial?.userData?.uTime) {
            this.susukiMaterial.userData.uTime.value = this.elapsed;
        }
        if (this.mistMaterial) {
            this.mistMaterial.uniforms.uTime.value = this.elapsed;
            const isNight = timeHour >= 20 || timeHour < 5.5;
            const tint = this.mistMaterial.uniforms.uTint.value;
            if (katawareFactor > 0.05) {
                tint.setRGB(1.0, 0.78, 0.68).lerp(new THREE.Color(0xedf4fa), 1.0 - katawareFactor);
                this.mistMaterial.uniforms.uOpacity.value = 0.28;
            } else if (isNight) {
                tint.setRGB(0.28, 0.36, 0.52);
                this.mistMaterial.uniforms.uOpacity.value = 0.20;
            } else {
                tint.setRGB(0.92, 0.96, 0.99);
                this.mistMaterial.uniforms.uOpacity.value = 0.21;
            }
        }
        if (!viewPos || this._lastViewPos.distanceToSquared(viewPos) < 9.0) return;
        this._lastViewPos.copy(viewPos);
        const vx = viewPos.x;
        const vz = viewPos.z;
        for (const cell of this.cells.values()) {
            const dx = vx - cell.cx;
            const dz = vz - cell.cz;
            const dSq = dx * dx + dz * dz;
            for (const entry of cell.meshes) {
                entry.mesh.visible = dSq < (entry.mesh.visible ? entry.hideSq : entry.showSq);
            }
        }
    }
}
