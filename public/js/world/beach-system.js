import { PIER } from './landmark-layout.js';
import * as THREE from 'three';
import { WaterTextureGenerator } from './water-texture-generator.js?v=37';
import { createStylizedOceanMaterial } from './ocean-shader.js?v=39';

/**
 * BEACH & COASTAL SYSTEM — AZURE OCEAN, SHORELINE & WOODEN PIER
 * Implements Section 9, 48, and 49 of TeleTerm Living Open World Master Spec v3.
 * Features:
 * - Coastal dry sand dunes transitioning to wet sand tide-line
 * - Layered gentle ocean water with oscillating shoreline surf
 * - Dynamic white foam crest edge
 * - Rustic wooden fishing dock / pier extending into the sea
 * - Weathered driftwood logs, seashells & beach umbrellas
 */
export class BeachSystem {
    constructor(scene, terrainSystem, waterSystem) {
        this.scene = scene;
        this.terrainSystem = terrainSystem;
        this.waterSystem = waterSystem;
        this.oceanMesh = null;
        this.oceanMat = null;
        this.time = 0;
    }

    build() {
        const beachGroup = new THREE.Group();
        beachGroup.name = 'CoastalBeach';

        this.buildOceanWater(beachGroup);
        this.buildWoodenPier(beachGroup, PIER.x, PIER.start, PIER.length);
        this.buildBeachProps(beachGroup);
        this.buildDunePlants(beachGroup);

        // Permanent props and shader-animated water use static transforms.
        beachGroup.traverse(child => {
            if (child.isMesh) {
                child.matrixAutoUpdate = false;
                child.updateMatrix();
            }
        });

        this.scene.add(beachGroup);
    }

    buildOceanWater(group) {
        // Expansive coastal ocean covering the entire southern horizon (z: 70 to 330, x: -250 to 250)
        const oceanGeo = new THREE.PlaneGeometry(500, 260, 192, 96);
        oceanGeo.rotateX(-Math.PI / 2);

        // Expand bounding box on Y to prevent accidental camera frustum culling per Argon directive
        oceanGeo.computeBoundingBox();
        if (oceanGeo.boundingBox) {
            oceanGeo.boundingBox.min.y -= 2.0;
            oceanGeo.boundingBox.max.y += 2.0;
        }
        oceanGeo.computeBoundingSphere();
        if (oceanGeo.boundingSphere) {
            oceanGeo.boundingSphere.radius += 2.5;
        }

        // Shared Procedural Textures (Normal, Voronoi Seafoam, Solar Caustics)
        const textures = WaterTextureGenerator.getSharedTextures(THREE);
        this.oceanMat = createStylizedOceanMaterial(textures.normalMap, textures.foamMap, textures.causticMap);

        this.oceanMesh = new THREE.Mesh(oceanGeo, this.oceanMat);
        this.oceanMesh.position.set(0.0, -0.28, 200.0);
        this.oceanMesh.renderOrder = 10; // Gemini 4 Argon: render after ground and pier for clean alpha-blending
        this.oceanMesh.receiveShadow = true;
        group.add(this.oceanMesh);
    }

    buildWoodenPier(group, startX, startZ, pierLength) {
        const pier = new THREE.Group();
        pier.position.set(startX, 0, startZ + pierLength / 2);

        const grainCanvas = document.createElement('canvas');
        grainCanvas.width = 256;
        grainCanvas.height = 64;
        const grain = grainCanvas.getContext('2d');
        grain.fillStyle = '#d2beb0';
        grain.fillRect(0, 0, grainCanvas.width, grainCanvas.height);
        for (let y = 2; y < grainCanvas.height; y += 3) {
            grain.beginPath();
            grain.moveTo(0, y);
            for (let x = 0; x <= grainCanvas.width; x += 8) {
                grain.lineTo(x, y + 1.5 * Math.sin(x * 0.044 + y * 0.31) + Math.sin(x * 0.016 - y * 0.6));
            }
            grain.strokeStyle = y % 2 ? '#674d3656' : '#fcdec898';
            grain.lineWidth = 0.8;
            grain.stroke();
        }
        const grainTexture = new THREE.CanvasTexture(grainCanvas);
        grainTexture.colorSpace = THREE.SRGBColorSpace;
        grainTexture.anisotropy = 4;
        const woodMat = new THREE.MeshStandardMaterial({
            color: 0x886447,
            map: grainTexture,
            roughness: 0.88,
            metalness: 0.02
        });
        const pilingMat = new THREE.MeshStandardMaterial({
            color: 0x3b2414,
            roughness: 0.95
        });

        const pierWidth = PIER.width;
        const plankCount = 36;
        const segLen = (pierLength - PIER.headLength) / plankCount;
        const placement = new THREE.Matrix4();
        const deck = new THREE.InstancedMesh(
            new THREE.BoxGeometry(pierWidth, 0.08, segLen * 0.92), woodMat, plankCount
        );
        deck.receiveShadow = true;
        const plankTint = new THREE.Color();

        // Deck planks (top surface elevated to exactly y = 0.20m)
        for (let i = 0; i < plankCount; i++) {
            const z = (i - plankCount / 2 + 0.5) * segLen;
            deck.setMatrixAt(i, placement.makeTranslation(0, PIER.top - 0.04, z - PIER.headLength / 2));
            plankTint.setScalar(0.91 + 0.09 * Math.sin(i * 2.23));
            deck.setColorAt(i, plankTint);
        }
        deck.computeBoundingSphere();
        pier.add(deck);

        // Heavy support pilings into seabed
        const pilingPairs = 8;
        const pilings = new THREE.InstancedMesh(
            new THREE.CylinderGeometry(0.14, 0.14, 2.2, 8), pilingMat, pilingPairs * 2
        );
        const pilingOffset = pierWidth / 2 - 0.25;
        for (let j = 0; j < pilingPairs; j++) {
            const z = (j / (pilingPairs - 1) - 0.5) * (pierLength - 2.0);
            pilings.setMatrixAt(j * 2, placement.makeTranslation(-pilingOffset, -0.65, z));
            pilings.setMatrixAt(j * 2 + 1, placement.makeTranslation(pilingOffset, -0.65, z));
        }
        pilings.computeBoundingSphere();
        pier.add(pilings);

        // Pier end terminal platform (wider tee at sea end, top surface y = 0.20m)
        const teeMat = woodMat;
        const tee = new THREE.Mesh(new THREE.BoxGeometry(PIER.headWidth, 0.08, PIER.headLength), teeMat);
        tee.position.set(0, PIER.top - 0.04, (pierLength - PIER.headLength) / 2);
        tee.castShadow = true;
        pier.add(tee);

        // Seaside Resting Bench at tip of dock (Full wooden bench with backrest)
        const dockBenchMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.90 });
        const dockIronMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.7 });
        const benchGroup = new THREE.Group();
        benchGroup.position.set(0, PIER.top, tee.position.z);

        for (let i = 0; i < 3; i++) {
            const plank = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.04, 0.12), dockBenchMat);
            plank.position.set(0, 0.44, -0.12 + i * 0.14);
            plank.castShadow = false;
            benchGroup.add(plank);
        }
        for (let i = 0; i < 2; i++) {
            const bPlank = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 0.04), dockBenchMat);
            bPlank.position.set(0, 0.65 + i * 0.16, -0.22);
            bPlank.castShadow = false;
            benchGroup.add(bPlank);
        }
        [-0.6, 0.6].forEach(lx => {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.44, 0.4), dockIronMat);
            leg.position.set(lx, 0.22, 0);
            benchGroup.add(leg);
        });
        pier.add(benchGroup);

        group.add(pier);
    }

    buildBeachProps(group) {
        // 1. Weathered Driftwood logs
        const logMat = new THREE.MeshStandardMaterial({ color: 0x7c6a58, roughness: 0.92 });
        const logCoords = [
            { x: -8.0, z: 66.0, rotY: 0.4 },
            { x: 2.0,  z: 71.0, rotY: -0.6 },
            { x: 26.0, z: 64.0, rotY: 0.8 },
            { x: 38.0, z: 69.0, rotY: -0.3 }
        ];

        logCoords.forEach(c => {
            const log = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 3.2, 7), logMat);
            log.position.set(c.x, this.terrainSystem.getTerrainHeight(c.x, c.z) + 0.11, c.z);
            log.rotation.z = Math.PI / 2;
            log.rotation.y = c.rotY;
            log.castShadow = true;
            log.receiveShadow = true;
            group.add(log);
        });

        // 2. Coastal Umbrellas & Loungers for Developer Relaxation
        const umbrellaColors = [new THREE.Color(0xbf6748), new THREE.Color(0xf1dfbd)];
        const canopyMaterial = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.88 });
        const cone = new THREE.ConeGeometry(1.42, 0.51, 12, 1, true);
        const canopyGeometry = cone.toNonIndexed();
        cone.dispose();
        const colors = new Float32Array(canopyGeometry.attributes.position.count * 3);
        for (let vertex = 0; vertex < canopyGeometry.attributes.position.count; vertex++) {
            umbrellaColors[Math.floor(vertex / 3) % 2].toArray(colors, vertex * 3);
        }
        canopyGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        const poleMat = new THREE.MeshStandardMaterial({ color: 0x5e4a35, roughness: 0.8 });

        [
            { x: -4.0, z: 58.0 },
            { x: 22.0, z: 56.0 }
        ].forEach(pos => {
            const uGroup = new THREE.Group();
            uGroup.position.set(pos.x, this.terrainSystem.getTerrainHeight(pos.x, pos.z), pos.z);

            const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.4, 8), poleMat);
            pole.position.y = 1.2;
            uGroup.add(pole);

            const canopy = new THREE.Mesh(canopyGeometry, canopyMaterial);
            canopy.position.y = 2.23;
            canopy.castShadow = true;
            canopy.receiveShadow = true;
            uGroup.add(canopy);

            group.add(uGroup);
        });

        // 3. Seaside Wooden Bench on Beach Sand Dunes (Grounded seating under umbrella)
        const benchMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.90 });
        const benchIronMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.7 });
        const shoreBench = new THREE.Group();
        shoreBench.position.set(22, this.terrainSystem.getTerrainHeight(22, 56), 56);

        for (let i = 0; i < 3; i++) {
            const plank = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.04, 0.12), benchMat);
            plank.position.set(0, 0.44, -0.12 + i * 0.14);
            plank.castShadow = false;
            shoreBench.add(plank);
        }
        for (let i = 0; i < 2; i++) {
            const bPlank = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.12, 0.04), benchMat);
            bPlank.position.set(0, 0.65 + i * 0.16, -0.22);
            bPlank.castShadow = false;
            shoreBench.add(bPlank);
        }
        [-0.6, 0.6].forEach(lx => {
            const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.44, 0.4), benchIronMat);
            leg.position.set(lx, 0.22, 0);
            shoreBench.add(leg);
        });
        group.add(shoreBench);
    }

    buildDunePlants(group) {
        const grass = new THREE.InstancedMesh(
            new THREE.ConeGeometry(0.055, 0.34, 3),
            new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.96 }),
            192
        );
        const transform = new THREE.Object3D();
        const color = new THREE.Color();
        let seed = 5162;
        const random = () => {
            seed = (seed * 1664525 + 1013904223) >>> 0;
            return seed / 4294967296;
        };
        for (let clump = 0; clump < 48; clump++) {
            const side = clump % 2 === 0 ? 1 : -1;
            const x = 10.5 + side * (6 + random() * 34);
            const z = 48 + random() * 24;
            for (let blade = 0; blade < 4; blade++) {
                const px = x + (random() - 0.5) * 0.31;
                const pz = z + (random() - 0.5) * 0.31;
                const scale = 0.7 + random() * 0.8;
                transform.position.set(px, this.terrainSystem.getTerrainHeight(px, pz) + 0.13 * scale, pz);
                transform.rotation.set((random() - 0.5) * 0.7, random() * Math.PI * 2, (random() - 0.5) * 0.8);
                transform.scale.set(0.68, scale, 0.58);
                transform.updateMatrix();
                grass.setMatrixAt(clump * 4 + blade, transform.matrix);
                grass.setColorAt(clump * 4 + blade, color.setHSL(0.16 + random() * 0.055, 0.4, 0.29 + random() * 0.18));
            }
        }
        grass.instanceMatrix.needsUpdate = true;
        grass.instanceColor.needsUpdate = true;
        grass.computeBoundingSphere();
        grass.receiveShadow = true;
        group.add(grass);
    }

    update(delta) {
        this.time += delta;
        // Modulo 3600 per Argon directive to prevent precision jitter
        const safeTime = this.time % 3600.0;

        // Update GPU Ocean Shader Uniform
        if (this.oceanMat && this.oceanMat.uniforms && this.oceanMat.uniforms.uTime) {
            this.oceanMat.uniforms.uTime.value = safeTime;
        }
    }

    updateLighting(sunDirection, horizonColor) {
        const uniforms = this.oceanMat?.uniforms;
        if (!uniforms || !sunDirection) return;
        uniforms.uSunPosition.value.copy(sunDirection).multiplyScalar(600);
        uniforms.uSkyColor.value.copy(horizonColor);
        uniforms.uDaylight.value = THREE.MathUtils.smoothstep(sunDirection.y, -0.10, 0.28);
    }
}
