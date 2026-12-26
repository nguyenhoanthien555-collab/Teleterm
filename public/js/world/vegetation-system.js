import * as THREE from 'three';
import { COTTAGES } from './landmark-layout.js';
import { isOnHubDeck, isOnHubStairs } from './hub-layout.js';
import { isInVillageCourt, isOnRiverBridge, riverCenterZ, RIVER_HALF_WIDTH, TEA_PAVILION, ZEN_POND, ONSEN_POOL, mapleStreamX } from './landmark-layout.js';

/**
 * VEGETATION SYSTEM (CỎ & HOA ĐỒNG NỘI NHẬT BẢN)
 * Delicate Nanohana Wildflowers, White Daisies & Organic Grass Clusters (No cone spikes!)
 */
export class VegetationSystem {
    constructor(scene, terrainSystem, path) {
        this.scene = scene;
        this.terrainSystem = terrainSystem;
        this.path = path;
        this.grassMesh = null;
        this.yellowFlowerMesh = null;
        this.whiteFlowerMesh = null;
        this.seed = 0x4235;
        this.patches = [];
        this.lastView = new THREE.Vector3(Infinity, 0, Infinity);
    }

    random() {
        this.seed = (Math.imul(1664525, this.seed) + 1013904223) >>> 0;
        return this.seed / 4294967296;
    }

    // Retain the full bounds so a teleport can immediately restore any patch.
    // Compact the visible prefix only after traversing 3 m, never per blade per frame.
    updateView(view) {
        if (!view || this.lastView.distanceToSquared(view) < 9) return;
        this.lastView.copy(view);
        for (const { mesh, source } of this.patches) {
            const buffer = mesh.instanceMatrix;
            let end = 0;
            for (let i = 0; i < source.length; i += 16) {
                const dx = source[i + 12] - view.x, dz = source[i + 14] - view.z;
                if (dx * dx + dz * dz > 35 * 35) continue;
                for (let j = 0; j < 16; j++) buffer.array[end++] = source[i + j];
            }
            mesh.count = end / 16;
            if (!end) continue;
            buffer.clearUpdateRanges();
            buffer.addUpdateRange(0, end);
            buffer.needsUpdate = true;
        }
    }

    verge() {
        const curve = this.routes[Math.floor(this.random() * this.routes.length)];
        const t = this.random();
        const p = curve.getPointAt(t);
        const normal = curve.getTangentAt(t);
        const offset = (this.random() > 0.5 ? 1 : -1) * (1.15 + this.random() ** 2 * 1.95);
        return { x: p.x - normal.z * offset, z: p.z + normal.x * offset };
    }

    clear(x, z) {
        if (COTTAGES.some(c => x > c.minX && x < c.maxX && z > c.minZ && z < c.maxZ)) return false;
        if (z > 48 || Math.abs(z - riverCenterZ(x)) < RIVER_HALF_WIDTH + 0.3 ||
            (z > -8 && z < 18 && x < -11) || (z < -14 && z > -50 && Math.abs(x - mapleStreamX(z)) < 1.4) ||
            isOnHubDeck(x, z, 0.25) || isOnHubStairs(x, z) || isInVillageCourt(x, z) ||
            isOnRiverBridge(x, z) || this.path.distanceToEdge(x, z) < 0.1) return false;
        if (Math.abs(x - TEA_PAVILION.x) < 3 && Math.abs(z - TEA_PAVILION.z) < 3) return false;
        // Keep Suzume Courtyard flooded mirror basin (84.0, -76.0) glass-smooth
        const dxSuzume = x - 84.0;
        const dzSuzume = z + 76.0;
        if (dxSuzume * dxSuzume + dzSuzume * dzSuzume < 7.0 * 7.0) return false;
        return [ZEN_POND, ONSEN_POOL].every(p =>
            ((x - p.x) / (p.radiusX + 0.7)) ** 2 + ((z - p.z) / (p.radiusZ + 0.7)) ** 2 > 1);
    }

    build() {
        if (!this.path?.pathCurve) return;
        this.routes = [this.path.pathCurve, this.path.pathCurve, ...this.path.branchCurves];

        // 1. DELICATE WILDFLOWERS (Nanohana & Daisies)
        // Scaled realistically: tiny, subtle floral accents (Radius 0.018m)
        const flowerGeo = new THREE.OctahedronGeometry(.042, 0);
        flowerGeo.scale(1, .63, 1);

        // Standard materials so flowers receive soft sunlight & ambient bounce (No neon LED glow!)
        const yellowMat = new THREE.MeshStandardMaterial({
            color: 0xeab308, // Soft golden rapeseed yellow
            roughness: 0.72,
            metalness: 0.02
        });
        const whiteMat = new THREE.MeshStandardMaterial({
            color: 0xf1f5f9, // Soft white daisy
            roughness: 0.75,
            metalness: 0.02
        });

        const fCount = 1200;
        this.yellowFlowerMesh = new THREE.InstancedMesh(flowerGeo, yellowMat, fCount);
        this.whiteFlowerMesh = new THREE.InstancedMesh(flowerGeo, whiteMat, Math.floor(fCount * 0.45));

        const dummy = new THREE.Object3D();
        let yIdx = 0;
        let wIdx = 0;

        for (let i = 0; i < fCount; i++) {
            const { x: fx, z: fz } = this.verge();
            if (!this.clear(fx, fz)) continue;
            const ty = this.terrainSystem.getTerrainHeight(fx, fz);
            const fy = ty + 0.03 + this.random() * 0.05;
            const scale = 0.65 + this.random() * 0.5;

            dummy.position.set(fx, fy, fz);
            dummy.scale.set(scale, scale * 1.2, scale);
            dummy.updateMatrix();

            this.yellowFlowerMesh.setMatrixAt(yIdx++, dummy.matrix);

            if (i % 2 === 0 && wIdx < Math.floor(fCount * 0.45)) {
                dummy.position.set(fx + 0.08, ty + 0.025 + this.random() * 0.04, fz + 0.08);
                dummy.scale.set(scale * 0.8, scale * 0.9, scale * 0.8);
                dummy.updateMatrix();
                this.whiteFlowerMesh.setMatrixAt(wIdx++, dummy.matrix);
            }
        }

        this.yellowFlowerMesh.count = yIdx;
        this.whiteFlowerMesh.count = wIdx;
        this.yellowFlowerMesh.instanceMatrix.needsUpdate = true;
        this.whiteFlowerMesh.instanceMatrix.needsUpdate = true;
        this.yellowFlowerMesh.receiveShadow = true;
        this.whiteFlowerMesh.receiveShadow = true;
        this.scene.add(this.yellowFlowerMesh);
        this.scene.add(this.whiteFlowerMesh);

        // 2. ORGANIC GRASS BLADE CLUSTERS (Slender, delicate foliage tufts)
        this.buildOrganicGrassTufts();
        for (const mesh of [this.yellowFlowerMesh, this.whiteFlowerMesh, this.grassMesh]) {
            mesh.computeBoundingSphere();
            mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
            this.patches.push({ mesh, source: mesh.instanceMatrix.array.slice(0, mesh.count * 16) });
        }
    }

    buildOrganicGrassTufts() {
        const bladeW = 0.027;
        const bladeH = 0.19;
        const bladeGeo = new THREE.BufferGeometry();

        // 2 intersecting slender grass blades forming a delicate tapered natural cross-tuft
        const vertices = new Float32Array([
            // Blade 1 (tapered to fine tip)
            -bladeW, 0, 0,
             bladeW, 0, 0,
             -0.055, bladeH, 0.02,
            // Blade 2 (angled ~70 degrees, tapered to tip)
             0, 0, -bladeW,
             0, 0,  bladeW,
             0.04, bladeH * 0.86, 0.043
        ]);

        bladeGeo.setAttribute('position', new THREE.BufferAttribute(vertices, 3));
        bladeGeo.computeVertexNormals();

        const grassMat = new THREE.MeshStandardMaterial({
            color: 0x83ab59, // Vibrant spring pasture green harmonious with watercolor meadow
            roughness: 0.72,
            metalness: 0.02,
            side: THREE.DoubleSide
        });

        const gCount = 9800;
        this.grassMesh = new THREE.InstancedMesh(bladeGeo, grassMat, gCount);
        const dummy = new THREE.Object3D();

        let gIdx = 0;
        for (let i = 0; i < gCount; i++) {
            let gx, gz;
            if (i < 5750) {
                ({ x: gx, z: gz } = this.verge());
            } else {
                // Wind-swept patches rather than a uniform scatter or empty hills.
                const clump = Math.floor(i / 28);
                gx = 43 * Math.sin(clump * 4.27) + (this.random() - .5) * 4.8;
                gz = -6 + 47 * Math.cos(clump * 7.73) + (this.random() - .5) * 2.35;
            }
            if (!this.clear(gx, gz)) continue;
            const gy = this.terrainSystem.getTerrainHeight(gx, gz);
            const scale = .58 + this.random() * .62 + (i >= 5750 ? .53 : 0);

            dummy.position.set(gx, gy, gz);
            dummy.rotation.y = this.random() * Math.PI * 2;
            dummy.scale.set(scale, scale, scale);
            dummy.updateMatrix();

            this.grassMesh.setMatrixAt(gIdx++, dummy.matrix);
        }

        this.grassMesh.count = gIdx;
        this.grassMesh.instanceMatrix.needsUpdate = true;
        this.grassMesh.receiveShadow = true;
        this.scene.add(this.grassMesh);
    }
}
