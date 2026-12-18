import { dressBank } from './shoreline.js';
import * as THREE from 'three';
import { batchFurniture } from './hub-furniture.js?v=5';
import { RIVER_BRIDGE, RIVER_STONES, RIVER_WATER_Y, riverBridgeHeight, riverCenterZ } from './landmark-layout.js';

/**
 * RIVER SYSTEM — MEANDERING RIVER VALLEY & BRIDGES
 * Implements Section 8, 48, and 49 of TeleTerm Living Open World Master Spec v3.
 * Features:
 * - Meandering riverbed with dynamic flowing cyan water
 * - Natural rounded gravel banks & river stones
 * - Arched timber road bridge connecting Developer Hub/Village to Beach
 * - Natural river stone stepping-stones crossing
 * - Riverside reeds & shoreline transitions
 */
export class RiverSystem {
    constructor(scene, terrainSystem, waterSystem) {
        this.scene = scene;
        this.terrainSystem = terrainSystem;
        this.waterSystem = waterSystem;
        this.riverMeshes = [];
        this.bridgeMesh = null;
    }

    build() {
        const riverGroup = new THREE.Group();

        // 1. Single Continuous Meandering River Water Surface Ribbon (Zero seam bands, zero z-fighting)
        const riverWidth = 13.2;
        const riverLength = 200.0;
        const riverY = RIVER_WATER_Y;
        const segX = 136;
        const segZ = 8;

        if (!this.waterSystem.streamMat) this.waterSystem.initMaterials();

        const riverGeo = new THREE.PlaneGeometry(riverLength, riverWidth, segX, segZ);
        riverGeo.rotateX(-Math.PI / 2);
        const rPos = riverGeo.attributes.position;
        for (let i = 0; i < rPos.count; i++) {
            const vx = rPos.getX(i);
            const vz = rPos.getZ(i);
            rPos.setXYZ(i, vx, riverY, vz + riverCenterZ(vx));
        }
        // Scale UV coordinates so water ripples repeat every 2.5m along river flow
        const rUv = riverGeo.attributes.uv;
        for (let i = 0; i < rUv.count; i++) {
            rUv.setX(i, rUv.getX(i) * 54.0);
        }
        riverGeo.computeVertexNormals();

        const riverMesh = new THREE.Mesh(riverGeo, this.waterSystem.streamMat);
        riverMesh.renderOrder = 2;
        riverMesh.receiveShadow = true;
        riverGroup.add(riverMesh);
        this.riverMeshes.push(riverMesh);
        this.waterSystem.waterMeshes.push(riverMesh);

        // 3. Arched Timber River Bridge (Main crossing at x: 4.0, perfectly centered over water channel)
        this.buildArchedRiverBridge(riverGroup, RIVER_BRIDGE.x, RIVER_BRIDGE.z);

        // 4. River Stepping Stones (Alternative natural crossing at x: -16.0)
        this.buildSteppingStones(riverGroup);

        // 5. River Reeds & Bank Boulders
        this.buildRiverDetails(riverGroup);

        // 120 FPS Static Matrix Freezing
        riverGroup.traverse(child => {
            if (child.isMesh) {
                child.matrixAutoUpdate = false;
                child.updateMatrix();
            }
        });

        this.scene.add(riverGroup);
    }

    buildArchedRiverBridge(group, bridgeX, bridgeZ) {
        const bridge = new THREE.Group();
        bridge.name = 'RiverTimberBridge';
        bridge.position.set(bridgeX, 0, bridgeZ);

        const woodMat = new THREE.MeshStandardMaterial({
            color: 0xc29367,
            roughness: 0.90,
            metalness: 0.02
        });
        const postMat = new THREE.MeshStandardMaterial({
            color: 0x644d3f,
            roughness: 0.90
        });
        const stoneMat = new THREE.MeshStandardMaterial({
            color: 0x80796a,
            roughness: 0.92
        });
        const capMat = new THREE.MeshStandardMaterial({
            color: 0xb69561, metalness: 0.48, roughness: 0.40
        });

        const { span: spanLength, width: bridgeWidth, rise, railInset } = RIVER_BRIDGE;
        const plankCount = 32;
        const thickness = 0.09;
        const plankLength = spanLength / plankCount;
        const plankGeo = new THREE.BoxGeometry(bridgeWidth, thickness, plankLength - 0.006);
        const planks = new THREE.InstancedMesh(plankGeo, woodMat, plankCount);
        planks.name = 'RiverBridgePlanks';
        planks.receiveShadow = true;
        const plankTransform = new THREE.Object3D();
        const tint = new THREE.Color();

        // Arched bridge deck planks spanning from bank to bank with tangential slope rotation
        for (let i = 0; i < plankCount; i++) {
            const t = (i + 0.5) / plankCount;
            const pz = (t - 0.5) * spanLength;
            const angle = Math.atan2(Math.cos(t * Math.PI) * Math.PI * rise, spanLength);
            plankTransform.position.set(0, riverBridgeHeight(t) - Math.cos(angle) * thickness / 2, pz);
            plankTransform.rotation.x = -angle;
            plankTransform.updateMatrix();
            planks.setMatrixAt(i, plankTransform.matrix);
            tint.setScalar(0.77 + 0.21 * (0.5 + 0.5 * Math.sin(i * 2.41)));
            planks.setColorAt(i, tint);
        }
        planks.computeBoundingSphere();
        bridge.add(planks);

        // Bridge Handrails & Side Posts (East and West sides)
        const railX = bridgeWidth / 2 - railInset;
        [-railX, railX].forEach(hx => {
            const numPosts = 10;
            const postHeight = 0.82;

            // Vertical posts along arch
            for (let j = 0; j < numPosts; j++) {
                const pt = j / (numPosts - 1);
                const pz = (pt - 0.5) * spanLength;
                const pyDeck = riverBridgeHeight(pt);
                const isEndPost = (j === 0 || j === numPosts - 1);
                const postThickness = isEndPost ? 0.18 : 0.12;

                const post = new THREE.Mesh(
                    new THREE.BoxGeometry(postThickness, postHeight, postThickness),
                    postMat
                );
                post.position.set(hx, pyDeck + postHeight / 2, pz);
                post.castShadow = false;
                bridge.add(post);

                // Decorative brass/timber cap on end posts (authentic Japanese giboshi motif)
                if (isEndPost) {
                    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.10, 0.14, 8), capMat);
                    cap.position.set(hx, pyDeck + postHeight + 0.07, pz);
                    bridge.add(cap);
                }
            }

            // Curved Upper Handrail following the arch perfectly (eliminating flat horizontal mismatch)
            const railPoints = [];
            const midRailPoints = [];
            const railSteps = 24;
            for (let k = 0; k <= railSteps; k++) {
                const kt = k / railSteps;
                const kz = (kt - 0.5) * spanLength;
                const kyDeck = riverBridgeHeight(kt);
                railPoints.push(new THREE.Vector3(hx, kyDeck + postHeight, kz));
                midRailPoints.push(new THREE.Vector3(hx, kyDeck + postHeight * 0.52, kz));
            }

            const railCurve = new THREE.CatmullRomCurve3(railPoints);
            const railGeo = new THREE.TubeGeometry(railCurve, 28, 0.065, 8, false);
            const rail = new THREE.Mesh(railGeo, postMat);
            rail.castShadow = false;
            bridge.add(rail);

            const midRailCurve = new THREE.CatmullRomCurve3(midRailPoints);
            const midRailGeo = new THREE.TubeGeometry(midRailCurve, 28, 0.04, 8, false);
            const midRail = new THREE.Mesh(midRailGeo, postMat);
            midRail.castShadow = false;
            bridge.add(midRail);
        });

        // Sturdy Support Pilings driven through water deep into submerged riverbed
        [-1.25, 1.25].forEach(px => {
            [-spanLength * 0.26, spanLength * 0.26].forEach(pz => {
                const bottomY = -1.45;
                const topY = riverBridgeHeight(pz / spanLength + 0.5) - 0.03;
                const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.20, 0.20, topY - bottomY, 8), postMat);
                pillar.position.set(px, (topY + bottomY) / 2, pz);
                pillar.castShadow = true;
                bridge.add(pillar);
            });
        });

        // Carved Stone Bridge Abutments (Foundations on North and South road approaches)
        const sillWidth = (bridgeWidth + .5) / 7;
        const masonry = new THREE.InstancedMesh(new THREE.BoxGeometry(sillWidth - .009, .392, 1.2), stoneMat, 56);
        const block = new THREE.Matrix4();
        let index = 0;
        for (const az of [-spanLength / 2, spanLength / 2]) {
            for (let row = 0; row < 4; row++) {
                for (let col = -3; col <= 3; col++) {
                    block.makeTranslation(col * sillWidth, RIVER_BRIDGE.baseY - .206 - row * .4, az);
                    masonry.setMatrixAt(index, block);
                    masonry.setColorAt(index, tint.setScalar(.83 + .2 * Math.cos(col * 4 + row)));
                    index++;
                }
            }
        }
        masonry.castShadow = masonry.receiveShadow = true;
        bridge.add(masonry);

        batchFurniture(bridge);
        group.add(bridge);
        this.bridgeMesh = bridge;
    }

    buildSteppingStones(group) {
        const stoneMat = new THREE.MeshStandardMaterial({
            color: 0x64748b,
            roughness: 0.92,
            metalness: 0.05
        });

        for (const [i, { x, z, radius, topY }] of RIVER_STONES.entries()) {
            const baseY = Math.min(this.terrainSystem.getTerrainHeight(x, z) - 0.12, topY - 0.12);
            const stoneGeo = new THREE.CylinderGeometry(radius, radius * 1.13, topY - baseY, 12);
            const stone = new THREE.Mesh(stoneGeo, stoneMat);
            stone.position.set(x, (topY + baseY) / 2, z);
            stone.rotation.y = i * 1.7;
            stone.castShadow = false;
            stone.receiveShadow = true;
            group.add(stone);
        }
    }

    buildRiverDetails(group) {
        const points = [];
        for (const side of [-1, 1]) {
            for (let i = 0; i < 53; i++) {
                const x = -58 + i * 2.27 + Math.sin(i * 2.5 + side);
                if (Math.abs(x - RIVER_BRIDGE.x) < 2.85 || Math.abs(x + 16) < 2.1) continue;
                const z = riverCenterZ(x) + side * (5.8 + 0.64 * Math.cos(i * 1.75 + side));
                const y = Math.max(RIVER_WATER_Y - 0.08, this.terrainSystem.getTerrainHeight(x, z));
                points.push([x, y, z, 0.44 + 0.19 * Math.sin(i * 2.36)]);
            }
        }
        dressBank(group, points, 'RiverGravel');
    }
}
