import * as THREE from '/vendor/three/build/three.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { COTTAGES, GALLERY, isInKoiClearing, obstructsOverlook } from './landmark-layout.js';

/**
 * TREE SYSTEM (RỪNG HOA ANH ĐÀO THÔN QUÊ - SAKURA GROVE)
 * Slender, Elegant Tapered Trunks, Elevated Fluffy Canopies & Wide Open Mountain Sightlines
 */
export class TreeSystem {
    constructor(scene, terrainSystem) {
        this.scene = scene;
        this.terrainSystem = terrainSystem;
        this.trees = [];
    }

    build(path) {
        // 1. Procedural Lush Watercolor Sakura Blossom Petal Texture
        const bCanvas = document.createElement('canvas');
        bCanvas.width = 512;
        bCanvas.height = 512;
        const bctx = bCanvas.getContext('2d');

        // Soft pastel blush pink base
        bctx.fillStyle = '#d6a3ae';
        bctx.fillRect(0, 0, 512, 512);

        const drawPetalCluster = (cx, cy, r, petalColor, centerColor) => {
            for (let i = 0; i < 5; i++) {
                const angle = (i * Math.PI * 2) / 5;
                const px = cx + Math.cos(angle) * (r * 0.52);
                const py = cy + Math.sin(angle) * (r * 0.52);
                bctx.fillStyle = petalColor;
                bctx.beginPath();
                bctx.ellipse(px, py, r * 0.44, r * 0.3, angle, 0, Math.PI * 2);
                bctx.fill();
            }
            bctx.fillStyle = centerColor;
            bctx.beginPath();
            bctx.arc(cx, cy, r * 0.16, 0, Math.PI * 2);
            bctx.fill();
        };

        const petalColors = ['#e8c0c9', '#e3aebd', '#d797ab', '#f2d4d8', '#c88399'];
        for (let i = 0; i < 760; i++) {
            const bx = (i * 99.71) % 512;
            const by = (i * 219.83) % 512;
            const br = 3.5 + (i * 3.91) % 8;
            bctx.globalAlpha = .42 + (i * .21) % .42;
            drawPetalCluster(bx, by, br, petalColors[i % petalColors.length], '#b97b8a');
        }
        bctx.globalAlpha = 1;

        const blossomTex = new THREE.CanvasTexture(bCanvas);
        blossomTex.wrapS = THREE.RepeatWrapping;
        blossomTex.wrapT = THREE.RepeatWrapping;
        blossomTex.repeat.set(2, 2);
        blossomTex.colorSpace = THREE.SRGBColorSpace;
        blossomTex.anisotropy = 4;

        const blossomMat = new THREE.MeshStandardMaterial({
            map: blossomTex,
            emissive: 0xfbcfe8,
            emissiveIntensity: 0.027,
            vertexColors: true,
            roughness: 0.84,
            metalness: 0.02,
            shadowSide: THREE.DoubleSide
        });

        // Warm Organic Cherry Bark Material (Weathered cedar & loam)
        const trunkMat = new THREE.MeshStandardMaterial({
            color: 0x634b3d,
            roughness: 0.88,
            shadowSide: THREE.DoubleSide
        });

        // Rich Japanese Mountain Evergreen / Cedar Material (Sugi & Hinoki)
        const cedarMat = new THREE.MeshStandardMaterial({
            color: 0x56805e,
            roughness: 0.78,
            metalness: 0.02,
            emissive: 0x0f291e,
            emissiveIntensity: 0.04,
            vertexColors: true,
            shadowSide: THREE.DoubleSide
        });

        // 2. Comprehensive Multi-Biome Tree Population (50+ Trees)
        // Layered across Eastern Hillside Grove, Alpine Foothills, River Valley, and Village Outskirts
        const treePlacements = [
            // --- Wayside Hero Sakura & Hub Environs ---
            { x: 10.4,  z: -5.5,  s: 0.88, rot: -0.35, mat: blossomMat },
            { x: 5.5,   z: -9.5,  s: 1.15, rot: 0.45,  mat: blossomMat },
            { x: 12.0,  z: -2.0,  s: 1.10, rot: -0.20, mat: blossomMat },
            { x: 6.8,   z: 8.5,   s: 1.15, rot: 0.30,  mat: blossomMat }, // Shifted clear of main road

            // --- Eastern Hillside Cherry Blossom Grove & Trail Avenue ---
            { x: 5.6,   z: -18.5, s: 1.20, rot: 0.25,  mat: blossomMat }, // Shifted 5.2m west of trail
            { x: 5.8,   z: -13.0, s: 1.15, rot: -0.30, mat: blossomMat }, // Shifted 5.4m west of trail and steps
            { x: 19.5,  z: -27.5, s: 1.25, rot: -0.40, mat: blossomMat },
            { x: 18.0,  z: -26.0, s: 1.25, rot: 0.50,  mat: blossomMat }, // Shifted clear of hill ascent trail
            { x: 29.8,  z: -19.2, s: 1.08, rot: -0.25, mat: blossomMat }, // Nudged clear of Hub 2F Machiya east balcony & eaves
            { x: 27.0,  z: -28.0, s: 1.15, rot: 0.60,  mat: blossomMat },
            { x: 22.0,  z: -34.0, s: 1.20, rot: -0.45, mat: blossomMat },
            { x: 29.0,  z: -36.0, s: 1.30, rot: 0.15,  mat: blossomMat },
            { x: 36.5,  z: -32.5, s: 1.10, rot: -0.55, mat: blossomMat }, // Shifted clear of maple branch
            { x: 35.0,  z: -42.0, s: 1.25, rot: 0.35,  mat: blossomMat },
            { x: 28.0,  z: -48.0, s: 1.20, rot: -0.20, mat: blossomMat },
            { x: 38.5,  z: -45.5, s: 1.15, rot: -0.30, mat: blossomMat },

            // --- North Village Perimeter & Distant Foothill Woods ---
            { x: -5.0,  z: -36.0, s: 1.25, rot: 0.20,  mat: cedarMat },
            { x: 2.0,   z: -38.0, s: 1.20, rot: -0.40, mat: blossomMat },
            { x: 8.0,   z: -35.0, s: 1.15, rot: 0.35,  mat: cedarMat },
            { x: -12.0, z: -42.0, s: 1.30, rot: -0.15, mat: cedarMat },
            { x: -2.0,  z: -48.0, s: 1.25, rot: 0.50,  mat: cedarMat },
            { x: 14.0,  z: -46.0, s: 1.35, rot: -0.35, mat: cedarMat },
            { x: -22.0, z: -52.0, s: 1.30, rot: 0.25,  mat: cedarMat },
            { x: -32.0, z: -50.0, s: 1.20, rot: -0.40, mat: cedarMat },
            { x: -16.0, z: -58.0, s: 1.15, rot: 0.45,  mat: cedarMat },
            { x: 0.0,   z: -62.0, s: 1.30, rot: -0.20, mat: cedarMat },
            { x: 18.0,  z: -58.0, s: 1.25, rot: 0.30,  mat: cedarMat },
            { x: 26.0,  z: -56.0, s: 1.20, rot: -0.50, mat: cedarMat },

            // --- Western Agricultural Ridge Windbreak Copse (Completely clear of active rice paddies) ---
            { x: -16.0, z: -17.5, s: 1.25, rot: 0.35,  mat: cedarMat },
            { x: -44.5, z: -4.0,  s: 1.30, rot: 0.40,  mat: cedarMat },
            { x: -46.0, z: 6.0,   s: 1.25, rot: -0.30, mat: cedarMat },
            { x: -45.0, z: 16.0,  s: 1.20, rot: 0.25,  mat: cedarMat },
            { x: -47.0, z: 22.0,  s: 1.35, rot: -0.40, mat: cedarMat },

            // --- River Valley Margins & Riverside Shady Banks ---
            { x: 8.5,   z: 16.5,  s: 1.25, rot: 0.50,  mat: blossomMat },
            { x: 16.0,  z: 17.0,  s: 1.30, rot: -0.35, mat: blossomMat },
            { x: 22.0,  z: 18.5,  s: 1.20, rot: 0.25,  mat: cedarMat },
            { x: 28.0,  z: 22.0,  s: 1.35, rot: -0.45, mat: cedarMat },
            { x: -8.5,  z: 18.5,  s: 1.20, rot: -0.30, mat: blossomMat },
            { x: -18.0, z: 19.0,  s: 1.25, rot: 0.40,  mat: cedarMat },
            { x: -28.0, z: 22.0,  s: 1.30, rot: -0.25, mat: cedarMat },
            { x: 12.0,  z: 36.0,  s: 1.25, rot: 0.35,  mat: blossomMat },
            { x: 20.0,  z: 37.5,  s: 1.20, rot: -0.40, mat: cedarMat },
            { x: -6.0,  z: 35.5,  s: 1.15, rot: 0.20,  mat: cedarMat },
            { x: -16.0, z: 36.0,  s: 1.25, rot: -0.30, mat: cedarMat },

            // --- Southern Coastal Dunes Wind-Bent Pines ---
            { x: 12.0,  z: 48.0,  s: 1.15, rot: 0.60,  mat: cedarMat },
            { x: 18.0,  z: 52.0,  s: 1.10, rot: -0.50, mat: cedarMat },
            { x: 2.0,   z: 50.0,  s: 1.15, rot: 0.40,  mat: cedarMat },
            { x: -8.0,  z: 54.0,  s: 1.20, rot: -0.35, mat: cedarMat },
            { x: 24.0,  z: 60.0,  s: 1.05, rot: 0.70,  mat: cedarMat }
        ];

        const template = this.buildOrganicTree(1, 0, trunkMat, blossomMat);
        const trunks = [];
        const canopies = [];
        for (const mesh of template.children) {
            mesh.updateMatrix();
            mesh.geometry.applyMatrix4(mesh.matrix);
            (mesh.material === trunkMat ? trunks : canopies).push(mesh.geometry);
        }
        const trunkGeometry = mergeGeometries(trunks);
        const foliageGeometry = mergeGeometries(canopies);
        for (const mesh of template.children) mesh.geometry.dispose();

        // Spatial batches share one model. Offscreen trees drop out in groups with tight bounds.
        const cells = new Map();
        const cellSize = 24;
        for (const tree of treePlacements) {
            const { x, z, s: scale, rot, mat } = tree;
            if (path?.distanceToEdge(x, z) < 0.62 * scale || obstructsOverlook(x, z, 2.9 * scale) || isInKoiClearing(x, z)) continue;
            if (COTTAGES.some(h => x > h.minX - 1 && x < h.maxX + 1 && z > h.minZ - 1 && z < h.maxZ + 1)) continue;
            if (Math.hypot(x - GALLERY.x, z - GALLERY.z) < GALLERY.width * .75) continue;
            const y = this.terrainSystem.getTerrainHeight(x, z);
            const position = new THREE.Vector3(x, y, z);
            this.trees.push({ position, scale, rotation: rot, type: mat === cedarMat ? 'cedar' : 'sakura' });
            const key = `${Math.floor(x / cellSize)}:${Math.floor(z / cellSize)}`;
            if (!cells.has(key)) cells.set(key, []);
            cells.get(key).push({ position, scale, rot, mat });
        }

        const dummy = new THREE.Object3D();
        const tint = new THREE.Color();
        const addInstances = (name, geometry, material, trees) => {
            if (!trees.length) return;
            const mesh = new THREE.InstancedMesh(geometry, material, trees.length);
            mesh.name = name;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            mesh.userData.mustCastShadow = true;
            for (const [i, tree] of trees.entries()) {
                dummy.position.copy(tree.position);
                const variation = Math.sin(tree.position.x * 7.31 + tree.position.z * 2.41);
                dummy.rotation.y = tree.rot + variation * 2.6;
                const width = tree.mat === cedarMat ? .76 : .92;
                dummy.scale.set(width * (1.02 + .11*variation), 1.02 + .09*variation, width * (1 - .1*variation));
                dummy.scale.multiplyScalar(tree.scale);
                dummy.updateMatrix();
                mesh.setMatrixAt(i, dummy.matrix);
                if (material === blossomMat) tint.setRGB(1.12, 1 + .18 * variation, .97 + .09 * variation);
                else tint.setRGB(1 + .21*variation, .98 + .16*variation, 1 - .11*variation);
                mesh.setColorAt(i, tint);
            }
            mesh.instanceMatrix.needsUpdate = true;
            mesh.computeBoundingSphere();
            this.scene.add(mesh);
        };

        for (const trees of cells.values()) {
            addInstances('TreeTrunks', trunkGeometry, trunkMat, trees);
            addInstances('SakuraCanopies', foliageGeometry, blossomMat, trees.filter(tree => tree.mat === blossomMat));
            addInstances('CedarCanopies', foliageGeometry, cedarMat, trees.filter(tree => tree.mat === cedarMat));
        }
    }

    buildOrganicTree(scale, baseRotation, trunkMat, blossomMat) {
        const group = new THREE.Group();
        group.rotation.y = baseRotation;

        // Slender, Graceful Tapered Trunk (Height 5.4m - 6.6m) with slight natural wabi-sabi lean
        const trunkH = 5.6 * scale;
        const trunk = new THREE.Mesh(
            new THREE.CylinderGeometry(0.18 * scale, 0.36 * scale, trunkH, 8),
            trunkMat
        );
        trunk.position.set(0.12 * scale, trunkH / 2, 0);
        trunk.rotation.z = -0.06;
        trunk.castShadow = true;
        group.add(trunk);

        // Flared Root Collar & Buttress Roots (Bám rễ sâu vào đất, không cụt lủn)
        const flareH = 0.7 * scale;
        const rootFlare = new THREE.Mesh(
            new THREE.CylinderGeometry(0.36 * scale, 0.62 * scale, flareH, 8),
            trunkMat
        );
        rootFlare.position.set(0.12 * scale, flareH / 2 - 0.04, 0);
        rootFlare.castShadow = true;
        group.add(rootFlare);

        // 3 Organic Surface Roots spreading into the turf
        for (let r = 0; r < 3; r++) {
            const rAng = (r * Math.PI * 2) / 3 + 0.35;
            const rMesh = new THREE.Mesh(
                new THREE.ConeGeometry(0.15 * scale, 0.72 * scale, 5),
                trunkMat
            );
            rMesh.rotation.x = Math.PI / 2;
            rMesh.rotation.z = rAng;
            rMesh.position.set(
                0.12 * scale + Math.cos(rAng) * 0.40 * scale,
                0.06 * scale,
                Math.sin(rAng) * 0.40 * scale
            );
            rMesh.castShadow = true;
            group.add(rMesh);
        }

        // Each branch grows out from the leaning trunk to the heart of a flower spray.
        const up = new THREE.Vector3(0, 1, 0);
        function branch(a, b, base, end) {
            const axis = new THREE.Vector3().subVectors(b, a);
            const mesh = new THREE.Mesh(new THREE.CylinderGeometry(end, base, axis.length(), 6), trunkMat);
            mesh.quaternion.setFromUnitVectors(up, axis.normalize());
            mesh.position.lerpVectors(a, b, 0.5);
            group.add(mesh);
        }
        // Small interlocking, flattened crowns leave windows of sky between the outer boughs.
        // All share one merged draw per spatial cell. Smooth normals keep the low-poly tiers soft.
        const spray = (x, y, z, radius, depth, seed) => {
            const geo = new THREE.IcosahedronGeometry(1, radius > 1.18 ? 1 : 0);
            const pos = geo.attributes.position;
            const normals = geo.attributes.normal;
            const colors = new Float32Array(pos.count * 3);
            for (let i = 0; i < pos.count; i++) {
                const u = pos.getX(i), v = pos.getY(i), w = pos.getZ(i);
                const ripple = Math.sin(3.6*u + 2.3*w + seed) * .095 + Math.sin(w*4 - v*2.4) * .048;
                pos.setXYZ(i, u * radius * (1 + ripple), (v + ripple) * depth, w * radius * (.93 - ripple));
                const normal = new THREE.Vector3(u, v * 1.1 + .38, w).normalize();
                normals.setXYZ(i, normal.x, normal.y, normal.z);
                const sun = .79 + v * .22 + .12 * Math.sin(seed * 1.23) + ripple;
                colors.set([sun * (1 + .1*v), sun * (.89 + .11*v), sun * (1 - .14*v)], i * 3);
            }
            geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
            const mesh = new THREE.Mesh(geo, blossomMat);
            mesh.position.set(x, y, z).multiplyScalar(scale);
            mesh.rotation.y = seed * .73;
            mesh.scale.setScalar(scale);
            group.add(mesh);
        };
        spray(.3, 6.42, 0, 1.97, 1.12, 1);
        for (let i = 0; i < 8; i++) {
            const a = i * 2.4;
            const cos = Math.cos(a), sin = Math.sin(a);
            const reach = 1.94 + .44 * Math.cos(i * 1.72);
            const height = 4.92 + .29 * i + .14 * Math.sin(i * 4);
            const trunkPoint = new THREE.Vector3(.17, 2.67 + i*.31, 0).multiplyScalar(scale);
            const elbow = new THREE.Vector3(.18 + .56 * reach*cos, height - 1.14, .56*reach*sin).multiplyScalar(scale);
            const tip = new THREE.Vector3(reach*cos, height, reach*sin).multiplyScalar(scale);
            branch(trunkPoint, elbow, .16*scale, .11*scale);
            branch(elbow, tip, .12*scale, .044*scale);
            spray(reach*cos, height, reach*sin, 1.68, .91, i+2);
            for (let j = 0; j < 3; j++) {
                const theta = a + (j-1)*.34;
                const outer = reach + 1.24;
                spray(outer*Math.cos(theta), height - .28 + .25 * Math.sin(i+j*2), outer*Math.sin(theta),
                    .74 + .16*Math.sin(i+j), .49, i*5+j);
            }
        }

        return group;
    }
}
