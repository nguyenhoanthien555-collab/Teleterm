import * as THREE from '/vendor/three/build/three.module.js';
import { ONSEN_POOL, TEA_PAVILION } from './landmark-layout.js';

/**
 * BAMBOO MEDITATION FOREST SYSTEM (RỪNG TRÚC THIỀN ĐỊNH TÂY BẮC)
 * Northwest Biome: x in [-38, -14], z in [-45, -15]
 * Features:
 * - 120+ Instanced bamboo stalks with segmented culm nodes and natural curvature
 * - Instanced slender bamboo leaf sprays clustered at upper segments
 * - Sprouted bamboo shoots (takenoko) dotting the forest floor
 * - Gentle drifting bamboo leaf particles caught in the mountain breeze
 */
export class BambooForestSystem {
    constructor(scene, terrainSystem) {
        this.scene = scene;
        this.terrain = terrainSystem;
        this.stalkMesh = null;
        this.leafMesh = null;
        this.shootMesh = null;
        this.particles = null;
        this.count = 140;
    }

    // Sweep a narrow cylinder around the sightline. A single ray can miss
    // a slim stalk while it still covers most of the player's face.
    cameraClearance(focus, direction, limit) {
        const data = this.stalkMesh.instanceMatrix.array;
        for (let i = 0; i < this.stalkMesh.count * 16; i += 16) {
            const leanX = data[i + 4] / data[i + 5], leanZ = data[i + 6] / data[i + 5];
            const height = focus.y - data[i + 13];
            const x = focus.x - data[i + 12] - height * leanX;
            const z = focus.z - data[i + 14] - height * leanZ;
            const dx = direction.x - direction.y * leanX;
            const dz = direction.z - direction.y * leanZ;
            const a = dx * dx + dz * dz;
            const b = x * dx + z * dz;
            if (a < 1e-6 || b >= 0) continue;
            const disc = b * b - a * (x * x + z * z - 0.29 ** 2);
            if (disc < 0) continue;
            const hit = (-b - Math.sqrt(disc)) / a;
            const y = height + hit * direction.y;
            if (hit > 0 && y >= 0 && y < 8.5 * data[i + 5]) limit = Math.min(limit, hit - 0.17);
        }
        return limit;
    }

    build(path) {
        const forestGroup = new THREE.Group();
        forestGroup.name = 'BambooForestSystem';

        // 1. Materials
        const culmCanvas = document.createElement('canvas');
        culmCanvas.width = 64;
        culmCanvas.height = 256;
        const cctx = culmCanvas.getContext('2d');

        // Fine vertical grain & bamboo stalk color gradient
        const cgrad = cctx.createLinearGradient(0, 0, 64, 0);
        cgrad.addColorStop(0.0, '#38a169');
        cgrad.addColorStop(0.3, '#48bb78');
        cgrad.addColorStop(0.7, '#68d391');
        cgrad.addColorStop(1.0, '#2f855a');
        cctx.fillStyle = cgrad;
        cctx.fillRect(0, 0, 64, 256);

        // Fine vertical fibrous grain lines
        cctx.strokeStyle = 'rgba(255, 255, 255, 0.09)';
        cctx.lineWidth = 1;
        for (let x = 2; x < 64; x += 3) {
            cctx.beginPath();
            cctx.moveTo(x, 0);
            cctx.lineTo(x, 256);
            cctx.stroke();
        }

        // Pale powdery culm nodes (the characteristic white bloom right at the node rings)
        for (let y = 32; y < 256; y += 64) {
            cctx.fillStyle = '#22543d';
            cctx.fillRect(0, y - 2, 64, 3);
            const bloomGrad = cctx.createLinearGradient(0, y + 1, 0, y + 16);
            bloomGrad.addColorStop(0.0, 'rgba(240, 253, 244, 0.55)');
            bloomGrad.addColorStop(1.0, 'rgba(240, 253, 244, 0.0)');
            cctx.fillStyle = bloomGrad;
            cctx.fillRect(0, y + 1, 64, 15);
        }

        const culmTex = new THREE.CanvasTexture(culmCanvas);
        culmTex.wrapS = THREE.RepeatWrapping;
        culmTex.wrapT = THREE.RepeatWrapping;
        culmTex.repeat.set(1, 4);

        const culmMat = new THREE.MeshStandardMaterial({
            map: culmTex,
            roughness: 0.58,
            metalness: 0.06
        });

        const foliageMat = new THREE.MeshStandardMaterial({
            color: 0x22c55e, // Emerald bamboo foliage
            roughness: 0.72,
            metalness: 0.02,
            side: THREE.DoubleSide
        });

        const shootMat = new THREE.MeshStandardMaterial({
            color: 0x77834e, // Fresh young spring bamboo green
            roughness: 0.68,
            metalness: 0.04,
            side: THREE.DoubleSide
        });

        // The culm texture already carries the node rings. Keep the taper
        // continuous and omit buried caps for these narrow instanced stems.
        const stalkGeo = new THREE.CylinderGeometry(0.065, 0.095, 8.5, 8, 1, true);
        stalkGeo.translate(0, 4.25, 0);

        // 3. Bamboo Foliage Cluster Geometry (Fan of slender pointed leaves)
        const leafClusterGeo = new THREE.BufferGeometry();
        const leafPositions = [];
        const leafNormals = [];
        const leafIndices = [];

        for (let l = 0; l < 6; l++) {
            const angle = (l / 6) * Math.PI * 2 + (l % 2) * 0.3;
            const length = 1.1 + (l % 3) * 0.25;
            const width = 0.18;
            const baseIdx = leafPositions.length / 3;

            const cos = Math.cos(angle);
            const sin = Math.sin(angle);

            // Leaf diamond quad
            leafPositions.push(0, 0, 0);
            leafPositions.push(cos * length * 0.45 - sin * width, length * 0.15, sin * length * 0.45 + cos * width);
            leafPositions.push(cos * length, length * 0.08, sin * length);
            leafPositions.push(cos * length * 0.45 + sin * width, length * 0.15, sin * length * 0.45 - cos * width);

            for (let k = 0; k < 4; k++) leafNormals.push(0, 1, 0);
            leafIndices.push(baseIdx, baseIdx + 1, baseIdx + 2);
            leafIndices.push(baseIdx, baseIdx + 2, baseIdx + 3);
        }

        leafClusterGeo.setAttribute('position', new THREE.Float32BufferAttribute(leafPositions, 3));
        leafClusterGeo.setAttribute('normal', new THREE.Float32BufferAttribute(leafNormals, 3));
        leafClusterGeo.setIndex(leafIndices);

        // 4. Instanced Meshes
        this.stalkMesh = new THREE.InstancedMesh(stalkGeo, culmMat, this.count);
        this.stalkMesh.castShadow = true;
        this.stalkMesh.receiveShadow = true;

        this.leafMesh = new THREE.InstancedMesh(leafClusterGeo, foliageMat, this.count * 2);
        this.leafMesh.castShadow = true;

        // Young Bamboo Sprouts (Natural slender young culms with leaf plumes, replacing primitive cone spam)
        const sproutStalkGeo = new THREE.CylinderGeometry(0.024, 0.045, 1.4, 8, 8);
        sproutStalkGeo.translate(0, 0.70, 0);
        const stPos = sproutStalkGeo.attributes.position;
        for (let i = 0; i < stPos.count; i++) {
            const py = stPos.getY(i);
            stPos.setX(i, stPos.getX(i) + Math.sin(py * 2.2) * 0.05);
        }
        sproutStalkGeo.computeVertexNormals();

        const spPositions = [];
        const spNormals = [];
        const spIndices = [];
        for (let l = 0; l < 4; l++) {
            const angle = (l / 4) * Math.PI * 2 + 0.3;
            const length = 0.52;
            const width = 0.09;
            const baseIdx = spPositions.length / 3;
            const cos = Math.cos(angle);
            const sin = Math.sin(angle);
            const tipY = 1.36;

            spPositions.push(0, tipY, 0);
            spPositions.push(cos * length * 0.5 - sin * width, tipY + 0.10, sin * length * 0.5 + cos * width);
            spPositions.push(cos * length, tipY + 0.05, sin * length);
            spPositions.push(cos * length * 0.5 + sin * width, tipY + 0.10, sin * length * 0.5 - cos * width);

            for (let k = 0; k < 4; k++) spNormals.push(0, 1, 0);
            spIndices.push(baseIdx, baseIdx + 1, baseIdx + 2);
            spIndices.push(baseIdx, baseIdx + 2, baseIdx + 3);
        }

        const p1 = sproutStalkGeo.attributes.position.array;
        const n1 = sproutStalkGeo.attributes.normal.array;
        const idx1 = sproutStalkGeo.index.array;
        const vCount1 = p1.length / 3;

        const mergedPos = new Float32Array(p1.length + spPositions.length);
        mergedPos.set(p1, 0);
        mergedPos.set(spPositions, p1.length);

        const mergedNorm = new Float32Array(n1.length + spNormals.length);
        mergedNorm.set(n1, 0);
        mergedNorm.set(spNormals, n1.length);

        const mergedIndices = new Uint16Array(idx1.length + spIndices.length);
        mergedIndices.set(idx1, 0);
        for (let i = 0; i < spIndices.length; i++) {
            mergedIndices[idx1.length + i] = spIndices[i] + vCount1;
        }

        const shootGeo = new THREE.BufferGeometry();
        shootGeo.setAttribute('position', new THREE.BufferAttribute(mergedPos, 3));
        shootGeo.setAttribute('normal', new THREE.BufferAttribute(mergedNorm, 3));
        shootGeo.setIndex(new THREE.BufferAttribute(mergedIndices, 1));

        const shootCount = 35;
        this.shootMesh = new THREE.InstancedMesh(shootGeo, shootMat, shootCount);
        this.shootMesh.castShadow = true;
        this.shootMesh.receiveShadow = true;

        const dummy = new THREE.Object3D();

        // Path clearance helper for Bamboo Meditation trail
        const roofHalfWidth = TEA_PAVILION.roofRadius * Math.SQRT1_2;
        const isProtected = (x, z, clearance) => {
            // Keep the stone gate in view from both the Onsen and tea house paths.
            if (Math.abs(x + 31.5) < 2.8 + clearance && Math.abs(z + 24) < 5 + clearance) return true;
            if (x > ONSEN_POOL.x - clearance && x < -28.15 + clearance &&
                Math.abs(z + 33.5) < 1.45 + clearance) return true;
            if (Math.abs(x - TEA_PAVILION.x) < roofHalfWidth + clearance &&
                Math.abs(z - TEA_PAVILION.z) < roofHalfWidth + clearance) return true;
            if (Math.hypot((x - ONSEN_POOL.x) / (ONSEN_POOL.radiusX + clearance),
                (z - ONSEN_POOL.z) / (ONSEN_POOL.radiusZ + clearance)) < 1) return true;
            // Exclude Wisteria Rain-Ripple Mirror Pond at (-17.8, -25.2) with generous margin (rX >= 2.05, rZ >= 2.55)
            const pondRx = 2.05 + clearance * 0.35;
            const pondRz = 2.55 + clearance * 0.35;
            if (((x + 17.8) / pondRx) ** 2 + ((z + 25.2) / pondRz) ** 2 < 1.0) return true;
            return path?.distanceToEdge(x, z) < 0.2 + clearance;
        };

        // 5. Generate Organic Clustered Distribution across Northwest Plateau
        // Bounds: x in [-36, -16], z in [-42, -16]
        let placedStalks = 0;
        let shootIdx = 0;

        // Seeded pseudorandom generator for deterministic, stable forest placement
        let seed = 42;
        const rnd = () => {
            seed = (seed * 9301 + 49297) % 233280;
            return seed / 233280;
        };

        for (let i = 0; i < this.count * 2 && placedStalks < this.count; i++) {
            // Cluster centers around grove groves
            const cluster = rnd();
            let bx, bz;
            if (cluster < 0.35) {
                // Grove 1: West edge near terraced slope
                bx = -34.0 + rnd() * 10.0;
                bz = -20.0 - rnd() * 12.0;
            } else if (cluster < 0.70) {
                // Grove 2: North plateau towards mountain foot
                bx = -28.0 + rnd() * 11.0;
                bz = -32.0 - rnd() * 10.0;
            } else {
                // Grove 3: East perimeter near village pathway
                bx = -22.0 + rnd() * 7.0;
                bz = -18.0 - rnd() * 14.0;
            }

            if (isProtected(bx, bz, 1.25)) continue;

            const by = this.terrain.getTerrainHeight(bx, bz);
            const scaleY = 0.85 + rnd() * 0.40;
            const scaleXZ = 0.90 + rnd() * 0.25;
            const leanAngle = (rnd() - 0.5) * 0.12;
            const leanDir = rnd() * Math.PI * 2;

            dummy.position.set(bx, by, bz);
            dummy.scale.set(scaleXZ, scaleY, scaleXZ);
            dummy.rotation.set(
                Math.sin(leanDir) * leanAngle,
                rnd() * Math.PI * 2,
                Math.cos(leanDir) * leanAngle
            );
            dummy.updateMatrix();
            this.stalkMesh.setMatrixAt(placedStalks, dummy.matrix);

            // Foliage cluster 1 (mid-high)
            const foliageH1 = by + (5.5 + rnd() * 1.2) * scaleY;
            dummy.position.set(bx + Math.sin(leanDir) * 0.4, foliageH1, bz + Math.cos(leanDir) * 0.4);
            dummy.scale.set(scaleXZ * 1.2, scaleXZ * 1.2, scaleXZ * 1.2);
            dummy.rotation.set(0.1, rnd() * Math.PI * 2, -0.1);
            dummy.updateMatrix();
            this.leafMesh.setMatrixAt(placedStalks * 2, dummy.matrix);

            // Foliage cluster 2 (treetop plume)
            const foliageH2 = by + (7.6 + rnd() * 0.8) * scaleY;
            dummy.position.set(bx + Math.sin(leanDir) * 0.7, foliageH2, bz + Math.cos(leanDir) * 0.7);
            dummy.scale.set(scaleXZ * 0.95, scaleXZ * 0.95, scaleXZ * 0.95);
            dummy.rotation.set(-0.15, rnd() * Math.PI * 2, 0.15);
            dummy.updateMatrix();
            this.leafMesh.setMatrixAt(placedStalks * 2 + 1, dummy.matrix);

            // Periodically place bamboo shoot near base
            if (shootIdx < shootCount && rnd() < 0.28) {
                const sx = bx + (rnd() - 0.5) * 1.2;
                const sz = bz + (rnd() - 0.5) * 1.2;
                if (!isProtected(sx, sz, 0.5)) {
                    dummy.position.set(sx, this.terrain.getTerrainHeight(sx, sz), sz);
                    dummy.scale.set(0.8 + rnd() * 0.4, 0.8 + rnd() * 0.4, 0.8 + rnd() * 0.4);
                    dummy.rotation.set((rnd() - 0.5) * 0.15, rnd() * Math.PI * 2, (rnd() - 0.5) * 0.15);
                    dummy.updateMatrix();
                    this.shootMesh.setMatrixAt(shootIdx++, dummy.matrix);
                }
            }

            // Per-instance maturity color tint (fresh vs mature vs sunlit bamboo)
            const stalkColor = new THREE.Color();
            const colChoice = rnd();
            if (colChoice < 0.40) {
                stalkColor.setHex(0x87af85); // Fresh vibrant bamboo
            } else if (colChoice < 0.75) {
                stalkColor.setHex(0x77834e); // Mature deep bamboo
            } else {
                stalkColor.setHex(0xb0bd69); // Sunlit golden-green bamboo
            }
            this.stalkMesh.setColorAt(placedStalks, stalkColor);

            const leafColor = new THREE.Color();
            leafColor.setHSL(0.33 + (rnd() - 0.5) * 0.05, 0.72, 0.44 + (rnd() - 0.5) * 0.08);
            this.leafMesh.setColorAt(placedStalks * 2, leafColor);
            this.leafMesh.setColorAt(placedStalks * 2 + 1, leafColor);

            placedStalks++;
        }

        this.stalkMesh.count = placedStalks;
        this.leafMesh.count = placedStalks * 2;
        this.shootMesh.count = shootIdx;
        this.stalkMesh.instanceMatrix.needsUpdate = true;
        if (this.stalkMesh.instanceColor) this.stalkMesh.instanceColor.needsUpdate = true;
        this.leafMesh.instanceMatrix.needsUpdate = true;
        if (this.leafMesh.instanceColor) this.leafMesh.instanceColor.needsUpdate = true;
        this.shootMesh.instanceMatrix.needsUpdate = true;

        forestGroup.add(this.stalkMesh);
        forestGroup.add(this.leafMesh);
        forestGroup.add(this.shootMesh);

        // 6. Floating Bamboo Leaf Particle Effect
        this.buildFloatingLeaves(forestGroup);

        this.scene.add(forestGroup);
    }

    buildFloatingLeaves(group) {
        const pCount = 65;
        const pGeo = new THREE.BufferGeometry();
        const positions = new Float32Array(pCount * 3);
        const velocities = [];

        for (let i = 0; i < pCount; i++) {
            positions[i * 3]     = -36.0 + Math.random() * 22.0;
            positions[i * 3 + 1] = 1.2 + Math.random() * 7.0;
            positions[i * 3 + 2] = -42.0 + Math.random() * 26.0;

            velocities.push({
                x: 0.15 + Math.random() * 0.35,
                y: -0.12 - Math.random() * 0.18,
                z: 0.10 + Math.random() * 0.25
            });
        }

        pGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));

        const canvas = document.createElement('canvas');
        canvas.width = 32;
        canvas.height = 32;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#86efac';
        ctx.beginPath();
        ctx.ellipse(16, 16, 14, 4, Math.PI / 3, 0, Math.PI * 2);
        ctx.fill();

        const pTex = new THREE.CanvasTexture(canvas);
        const pMat = new THREE.PointsMaterial({
            map: pTex,
            size: 0.35,
            transparent: true,
            opacity: 0.85,
            depthWrite: false
        });

        this.particles = new THREE.Points(pGeo, pMat);
        this.particles.userData = { vel: velocities };
        group.add(this.particles);
    }

    update(delta) {
        if (!this.particles || !this.particles.userData.vel) return;
        const pos = this.particles.geometry.attributes.position;
        const vel = this.particles.userData.vel;
        for (let i = 0; i < pos.count; i++) {
            let px = pos.getX(i) + vel[i].x * delta;
            let py = pos.getY(i) + vel[i].y * delta;
            let pz = pos.getZ(i) + vel[i].z * delta;

            px += Math.sin(py * 2.0 + i) * 0.012;

            if (py < 0.2) {
                py = 6.0 + Math.random() * 3.0;
                px = -36.0 + Math.random() * 22.0;
                pz = -42.0 + Math.random() * 26.0;
            }

            pos.setXYZ(i, px, py, pz);
        }
        pos.needsUpdate = true;
    }
}
