import { instances, dressBank } from './shoreline.js';
import { buildParkBench } from './hub-furniture.js?v=5';
import { PIER, pierFloor } from './landmark-layout.js';

const CAST_ANGLES = [0.29, 0.125, -0.29, -0.125, 0];
import * as THREE from 'three';
import { WaterTextureGenerator } from './water-texture-generator.js?v=37';
import { createStylizedOceanMaterial } from './ocean-shader.js?v=40';
import { pbrAssetLoader } from './pbr-asset-loader.js';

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
        this.tidalSheenMesh = null;
        this.tidalSheenUniforms = null;
        this.pierWoodMat = null;
        this._pbrUnsubscribe = null;
        this.time = 0;
    }

    build() {
        const beachGroup = new THREE.Group();
        beachGroup.name = 'CoastalBeach';

        this.buildOceanWater(beachGroup);
        this.buildTidalSheenBand(beachGroup);
        this.buildWoodenPier(beachGroup, PIER.x, PIER.start, PIER.length);
        this.buildBeachProps(beachGroup);
        this.buildHeadlands(beachGroup);
        this.buildDunePlants(beachGroup);

        // Permanent props and shader-animated water use static transforms.
        beachGroup.traverse(child => {
            if (child.isMesh) {
                child.matrixAutoUpdate = false;
                child.updateMatrix();
            }
        });

        this._wirePbrAssets();
        this.scene.add(beachGroup);
    }

    _wirePbrAssets() {
        const applyCedar = (set) => {
            if (!set?.ready || !this.pierWoodMat) return;
            this.pierWoodMat.normalMap = set.normal;
            this.pierWoodMat.normalScale = new THREE.Vector2(0.55, 0.55);
            this.pierWoodMat.roughnessMap = set.roughness;
            this.pierWoodMat.needsUpdate = true;
        };
        const existingCedar = pbrAssetLoader.getPbrSetSync('aged_cedar');
        if (existingCedar?.ready) applyCedar(existingCedar);

        if (this._pbrUnsubscribe) this._pbrUnsubscribe();
        this._pbrUnsubscribe = pbrAssetLoader.subscribe((key, set) => {
            if (key === 'aged_cedar' && set?.ready) applyCedar(set);
        });
    }

    /**
     * Subtle oscillating wet-sand shoreline tidal sheen film conforming to the beach terrain.
     * Adds genuine specular sky reflection (roughness: 0.14) and capillary sand darkening
     * right along the wave swash zone without interfering with terrain collisions.
     */
    buildTidalSheenBand(group) {
        const width = 152;
        const depth = 13.5;
        const segX = 76;
        const segZ = 14;
        const geo = new THREE.PlaneGeometry(width, depth, segX, segZ);
        geo.rotateX(-Math.PI / 2);

        const centerX = 10.0;
        const centerZ = 75.5;
        const pos = geo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
            const wx = pos.getX(i) + centerX;
            const wz = pos.getZ(i) + centerZ;
            const wy = this.terrainSystem.getTerrainHeight(wx, wz) + 0.016;
            pos.setXYZ(i, wx, wy, wz);
        }
        geo.computeVertexNormals();

        const uniforms = {
            uTime: { value: 0.0 }
        };
        this.tidalSheenUniforms = uniforms;

        const mat = new THREE.MeshStandardMaterial({
            color: new THREE.Color(0x5a4c3c),
            roughness: 0.14,
            metalness: 0.06,
            transparent: true,
            opacity: 0.62,
            depthWrite: false,
            polygonOffset: true,
            polygonOffsetFactor: -1,
            polygonOffsetUnits: -2
        });
        mat.name = 'CoastalWetSandTidalSheen';
        mat.onBeforeCompile = (shader) => {
            shader.uniforms.uTime = uniforms.uTime;
            shader.vertexShader = shader.vertexShader.replace(
                '#include <common>',
                `#include <common>
                 varying vec3 vShoreWorldPos;`
            );
            shader.vertexShader = shader.vertexShader.replace(
                '#include <worldpos_vertex>',
                `#include <worldpos_vertex>
                 vShoreWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;`
            );
            shader.fragmentShader = shader.fragmentShader.replace(
                '#include <common>',
                `#include <common>
                 uniform float uTime;
                 varying vec3 vShoreWorldPos;`
            );
            shader.fragmentShader = shader.fragmentShader.replace(
                '#include <dithering_fragment>',
                `float swash = sin(uTime * 0.85 + vShoreWorldPos.x * 0.11) * 1.15
                             + sin(uTime * 1.42 - vShoreWorldPos.x * 0.27) * 0.45;
                 float waveFront = 74.2 + swash;
                 float landFade = smoothstep(waveFront - 4.4, waveFront + 0.8, vShoreWorldPos.z);
                 float seaFade = 1.0 - smoothstep(79.0, 82.0, vShoreWorldPos.z);
                 float edgeX = 1.0 - smoothstep(58.0, 74.0, abs(vShoreWorldPos.x - 10.0));
                 float pulse = 0.72 + 0.28 * sin(uTime * 0.85 + vShoreWorldPos.x * 0.11 - 0.65);
                 float foam = smoothstep(waveFront - 0.35, waveFront + 0.05, vShoreWorldPos.z)
                            * (1.0 - smoothstep(waveFront + 0.05, waveFront + 0.55, vShoreWorldPos.z));
                 gl_FragColor.rgb = mix(gl_FragColor.rgb, vec3(0.92, 0.96, 0.99), foam * 0.42);
                 gl_FragColor.a *= landFade * seaFade * edgeX * pulse;
                 #include <dithering_fragment>`
            );
        };

        this.tidalSheenMesh = new THREE.Mesh(geo, mat);
        this.tidalSheenMesh.name = 'WetSandTidalSheen';
        this.tidalSheenMesh.renderOrder = 3;
        this.tidalSheenMesh.receiveShadow = true;
        group.add(this.tidalSheenMesh);
    }

    buildOceanWater(group) {
        // Expansive coastal ocean covering the entire southern horizon (z: 70 to 330, x: -250 to 250)
        const oceanGeo = new THREE.PlaneGeometry(500, 260, 120, 56);
        oceanGeo.rotateX(-Math.PI / 2);
        // Concentrate wave vertices around the walkable beach and the pier.
        // Beyond the headlands only the silhouette of the swell is visible.
        const grid = oceanGeo.attributes.position;
        for (let i = 0; i < grid.count; i++) {
            const x = grid.getX(i) / 250;
            const depth = (grid.getZ(i) + 130) / 260;
            grid.setX(i, 250 * x * (.46 + .54 * x * x));
            grid.setZ(i, 260 * depth * (.42 + .58 * depth) - 130);
        }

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

    buildHeadlands(group) {
        const islands = [], pines = [];
        // Scenic western cove headlands only — keeping central-to-eastern southern ocean horizon 100% open.
        for (const [x, z, width, height] of [[-34, 134, 16, 8], [-15, 129, 8, 3.8],
            [-79, 130, 28, 10], [-108, 138, 22, 9]]) {
            for (let i = -3; i <= 3; i++) {
                const px = x + width * i * 0.35;
                const pz = z + Math.sin(i * 2.53) * 2;
                const h = height * (1 - Math.abs(i) * 0.24) * (1 + Math.sin(i * 4.2) * 0.2);
                islands.push([px, -1, pz, width * 0.53, h + 1, width * 0.44, 0x586766, i * 0.15]);
                islands.push([px, h * 0.59, pz, width * 0.43, h * 0.46, width * 0.41, i % 2 ? 0x426e62 : 0x527769, i * 0.15]);
                // Keep the lighthouse plinth crest at (-79, 130) unobstructed by pine canopies.
                if (x === -79 && i === 0) continue;
                for (let j = -1; j <= 1; j++) {
                    const sx = 1.32 + Math.sin(i * 2.1 + j * 1.7) * 0.26;
                    const sy = 1.24 + Math.cos(i * 1.6 - j * 2.3) * 0.24;
                    const sz = 1.26 + Math.sin(i * 1.3 + j * 2.9) * 0.24;
                    pines.push([
                        px + j * 1.28,
                        h * 0.94 + sy * 0.42,
                        pz + Math.cos(i * 1.9 + j * 2.1) * 1.05,
                        sx, sy, sz,
                        0x32524c,
                        i * 0.7 + j * 1.3,
                        Math.sin(i + j * 2.1) * 0.08
                    ]);
                }
            }
        }
        instances(group, 'CoastalIslets', new THREE.DodecahedronGeometry(1, 0), islands);
        instances(group, 'IslandCypress', new THREE.IcosahedronGeometry(1, 1), pines);
        const outcrops = [];
        for (let i = 0; i < 57; i++) {
            const x = -49 + i * 2;
            if (Math.abs(x - PIER.x) < 3.5) continue;
            const z = 75 + Math.cos(i * 2.1) * 1.45;
            outcrops.push([x, this.terrainSystem.getTerrainHeight(x, z), z, 0.21 + 0.10 * Math.cos(i)]);
        }
        dressBank(group, outcrops, 'ShoreGravel');
    }

    fishingOffset(position, yaw, orbit) {
        // Test against the requested heading, independent of the smoothed camera.
        if (!this.pierLamps || Math.abs(position.x - PIER.x) > PIER.headWidth / 2 + orbit ||
            position.z < PIER.start - orbit || position.z > PIER.start + PIER.length + orbit) return CAST_ANGLES[0];
        angle: for (const offset of CAST_ANGLES) {
            const dx = Math.sin(yaw + offset), dz = Math.cos(yaw + offset);
            for (const lamp of this.pierLamps) {
                const x = lamp.x - position.x, z = lamp.z - position.z;
                const along = dx * x + dz * z;
                if (along > 0 && along <= orbit + 0.25 && Math.abs(x * dz - z * dx) < 0.48) continue angle;
            }
            return offset;
        }
        return 0;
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
            color: 0xaa7d53,
            map: grainTexture,
            roughness: 0.88,
            metalness: 0.02
        });
        this.pierWoodMat = woodMat;
        const pilingMat = new THREE.MeshStandardMaterial({
            color: 0x3b2414,
            roughness: 0.95
        });

        const pierWidth = PIER.width;
        const plankCount = 56, headCount = 12, rampCount = 5;
        const placement = new THREE.Matrix4();
        const deck = new THREE.InstancedMesh(
            new THREE.BoxGeometry(1, 0.08, 1), woodMat, plankCount + headCount + rampCount
        );
        deck.name = 'HarbourDeck';
        deck.receiveShadow = true;
        deck.castShadow = true;
        const plankTint = new THREE.Color();

        // Shear the ramp planks in Y so their edges meet the same surface as the feet.
        let index = 0;
        const layBoards = (from, to, width, count) => {
            const span = (to - from) / count;
            const floor = z => pierFloor(this.terrainSystem, z);
            const slope = (floor(to) - floor(from)) / (to - from);
            for (let i = 0; i < count; i++, index++) {
                const z = from + (i + 0.5) * span;
                placement.makeScale(width, 1, span - 0.008);
                placement.elements[9] = slope * (span - 0.008);
                placement.setPosition(0, floor(z) - 0.04, z - pier.position.z);
                deck.setMatrixAt(index, placement);
                deck.setColorAt(index, plankTint.setScalar(0.91 + 0.09 * Math.sin(index * 2.23)));
            }
        };
        const head = startZ + pierLength - PIER.headLength;
        layBoards(PIER.rampStart, startZ, pierWidth, rampCount);
        layBoards(startZ, head, pierWidth, plankCount);
        layBoards(head, startZ + pierLength, PIER.headWidth, headCount);
        deck.computeBoundingSphere();
        pier.add(deck);

        // Heavy support pilings into seabed
        const pilingPairs = 8;
        const pilings = new THREE.InstancedMesh(
            new THREE.CylinderGeometry(0.14, 0.14, 2.2, 8), pilingMat, pilingPairs * 2
        );
        // The last pair supports the wide head, leaving the bench approach clear.
        const pilingOffset = index => (index === pilingPairs - 1 ? PIER.headWidth : pierWidth) / 2 - 0.25;
        for (let j = 0; j < pilingPairs; j++) {
            const z = (j / (pilingPairs - 1) - 0.5) * (pierLength - 2.0);
            pilings.setMatrixAt(j * 2, placement.makeTranslation(-pilingOffset(j), -0.65, z));
            pilings.setMatrixAt(j * 2 + 1, placement.makeTranslation(pilingOffset(j), -0.65, z));
        }
        pilings.computeBoundingSphere();
        pier.add(pilings);

        // Seaside Resting Bench at tip of dock (Full wooden bench with backrest)
        const dockBenchMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.90 });
        const dockIronMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.7 });
        const benchGroup = new THREE.Group();
        benchGroup.position.set(PIER.benchOffsetX, PIER.top, (pierLength - PIER.headLength) / 2);

        buildParkBench(benchGroup, { oak: dockBenchMat, frame: dockIronMat });
        pier.add(benchGroup);

        // Rope wraps and lanterns sit over the existing posts, outside the center lane.
        const wraps = [], lamps = [], shades = [];
        this.pierLamps = [];
        for (const side of [-1, 1]) {
            for (let i = 0; i < pilingPairs; i++) {
                const x = side * pilingOffset(i);
                const z = (i / (pilingPairs - 1) - 0.5) * (pierLength - 2);
                for (let j = 0; j < 3; j++) {
                    wraps.push([x, 0.285 + j * 0.044, z, 0.155, 0.04, 0.155, j === 1 ? 0xb38558 : 0xe2c08a]);
                }
                if (i !== 0 && i !== 3 && i !== 6) continue;
                this.pierLamps.push({x: pier.position.x + x, z: pier.position.z + z});
                shades.push([x, 0.72, z, 0.12, 0.62, 0.12, 0x654129]);
                shades.push([x, 1.05, z, 0.35, 0.07, 0.35, 0x48362b]);
                shades.push([x, 1.48, z, 0.43, 0.10, 0.43, 0x344546]);
                shades.push([x, 1.56, z, 0.25, 0.07, 0.25, 0x344546]);
                lamps.push([x, 1.25, z, 0.26, 0.36, 0.26, 0xffdf95]);
                for (const dx of [-0.14, 0.14]) {
                    for (const dz of [-0.14, 0.14]) shades.push([x + dx, 1.25, z + dz, 0.028, 0.37, 0.028, 0x563727]);
                }
            }
        }
        // Edge joists under the boards and painted net floats tied to the outside posts.
        for (const side of [-1, 1]) {
            shades.push([side * (pierWidth / 2 - 0.11), 0.02, -PIER.headLength / 2, 0.19, 0.2, pierLength - PIER.headLength, 0x563626]);
            shades.push([side * (PIER.headWidth / 2 - 0.11), 0.02, (pierLength - PIER.headLength) / 2, 0.19, 0.2, PIER.headLength, 0x563626]);
            const x = side * pilingOffset(pilingPairs - 1);
            const z = pierLength / 2 - 1;
            wraps.push([x, 0.48, z, 0.152, 0.08, 0.152, 0x503324]);
            for (let j = 0; j < 3; j++) {
                wraps.push([x + side * 0.29, 0.12 + j * 0.12, z, 0.115, 0.12, 0.115, j === 1 ? 0xfff6cf : 0xc64b29]);
            }
            shades.push([x + side * 0.14, 0.43, z, 0.32, 0.036, 0.036, 0xcdab72]);
        }
        instances(pier, 'MooringRope', new THREE.CylinderGeometry(1, 1, 1, 10), wraps);
        instances(pier, 'PierLampTimber', new THREE.BoxGeometry(), shades);
        instances(pier, 'PierLampPaper', new THREE.BoxGeometry(), lamps,
            new THREE.MeshStandardMaterial({ emissive: 0xfd9738, emissiveIntensity: 0.83 }));
        group.add(pier);
    }

    buildBeachProps(group) {
        // 1. Weathered Driftwood logs
        const logMat = new THREE.MeshStandardMaterial({ color: 0x7c6a58, roughness: 0.92 });
        const logCoords = [
            { x: -8.0, z: 73.0, rotY: 0.4 },
            { x: 2.0,  z: 71.0, rotY: -0.6 },
            { x: 17.5, z: 71.5, rotY: 0.55 },
            { x: 45.5, z: 71.8, rotY: -0.35 }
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
            { x: -26.0, z: 67.0 },
            // Shade the open-beach seat cleanly south of the z = 63.2 seawall (11m clear of Enoden track).
            { x: 23.2, z: 66.8 }
        ].forEach(pos => {
            const uGroup = new THREE.Group();
            uGroup.position.set(pos.x, this.terrainSystem.getTerrainHeight(pos.x, pos.z), pos.z);

            const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.4, 8), poleMat);
            pole.position.y = 1.2;
            pole.userData.cameraSolid = true;
            uGroup.add(pole);

            const canopy = new THREE.Mesh(canopyGeometry, canopyMaterial);
            canopy.position.y = 2.23;
            canopy.userData.cameraSolid = true;
            canopy.castShadow = true;
            canopy.receiveShadow = true;
            uGroup.add(canopy);

            group.add(uGroup);
        });

        // 3. Seaside Wooden Bench on Beach Sand Dunes (Grounded seating under umbrella)
        const benchMat = new THREE.MeshStandardMaterial({ color: 0x5c4033, roughness: 0.90 });
        const benchIronMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.7 });
        const shoreBench = new THREE.Group();
        shoreBench.position.set(22.0, this.terrainSystem.getTerrainHeight(22.0, 67.2), 67.2);

        buildParkBench(shoreBench, { oak: benchMat, frame: benchIronMat });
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
        // Sync oscillating wet-sand shoreline darkening & tidal sheen
        if (this.tidalSheenUniforms?.uTime) {
            this.tidalSheenUniforms.uTime.value = safeTime;
        }
        if (typeof this.terrainSystem?.setTime === 'function') {
            this.terrainSystem.setTime(safeTime);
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
