import { poolBank, poolMaterial, updatePool } from './shoreline.js';
import * as THREE from 'three';
import { MAPLE_PONDSIDE, ZEN_POND } from './landmark-layout.js';

const CASCADE_X = 40.55;

/**
 * ZEN KOI POND & ROCK WATERFALL CASCADE SYSTEM
 * Part of TeleTerm Living World & In-World 3D Hologram Ecosystem.
 * 
 * Features:
 * - Organic kidney-shaped pond basin surrounded by mossy river stones and stone lanterns
 * - Cascading rock waterfall connecting the Maple stream to the pond with animated foam
 * - 16 Swimming Koi Fish using InstancedMesh with GPU sinusoidal spine wave deformation
 * - Floating water lilies & lotus blossoms
 * - Bioluminescent glow at dusk/night & eco-cyber attraction to holographic light
 */
export class ZenPondSystem {
    constructor(scene, terrainSystem, waterSystem = null) {
        this.scene = scene;
        this.terrain = terrainSystem;
        this.waterSystem = waterSystem;

        // Pond Basin Center & Boundaries (Autumn Maple Valley, outside Hub workspace)
        this.center = new THREE.Vector3(ZEN_POND.x, 0, ZEN_POND.z);
        this.radiusX = ZEN_POND.radiusX;
        this.radiusZ = ZEN_POND.radiusZ;
        this.waterElevation = 0; // Derived from terrain

        // Meshes
        this.group = new THREE.Group();
        this.group.name = 'ZenPondSystem';
        this.waterMesh = null;
        this.koiMesh = null;
        this.liliesMesh = null;
        this.waterfallMesh = null;
        this.lanternLight = null;

        // Koi Fish State
        this.koiCount = 16;
        this.koiData = [];
        this.koiUniforms = null;
        this._koiDummy = new THREE.Object3D();

        // Koi Feeding State (Item 42)
        this.onActivityComplete = null;
        this._feedTarget = null;
        this._pelletMesh = null;
        this._pellets = [];
        this._splashRing = null;
        this._splashAge = 99;

        // Waterfall State
        this.waterfallUniforms = null;
    }

    build() {
        this.waterElevation = this.terrain.zenPondWaterY;
        this.center.y = this.waterElevation;

        // 1. Build Stone Embankment & Basin
        this.buildPondBasin();

        // 2. Build Translucent Crystalline Water Surface
        this.buildWaterSurface();

        // 3. Build Cascading Rock Waterfall & Plunge Foam
        this.buildWaterfall();

        // 4. Build Floating Water Lilies & Lotus Blossoms
        this.buildWaterLilies();

        // 5. Build Swimming Koi Fish (GPU Vertex Spine Animation)
        this.buildKoiFish();

        // 6. Build Zen Garden Accents: Kasuga Stone Lantern
        this.buildStoneLantern();

        this.scene.add(this.group);
    }

    buildPondBasin() {
        const basinGroup = new THREE.Group();

        poolBank(this, false);

        // Follow the carved basin without leaving a shelf outside the waterline.
        const bedGeo = new THREE.RingGeometry(0, 0.99, 48, 6);
        bedGeo.scale(this.radiusX, this.radiusZ, 1);
        bedGeo.rotateX(-Math.PI / 2);
        const bPos = bedGeo.attributes.position;
        for (let i = 0; i < bPos.count; i++) {
            const x = bPos.getX(i);
            const z = bPos.getZ(i);
            const ground = this.terrain.getTerrainHeight(this.center.x + x, this.center.z + z);
            bPos.setY(i, ground - this.waterElevation + 0.025);
        }
        bedGeo.computeVertexNormals();

        const bedMat = new THREE.MeshStandardMaterial({
            color: 0x1e293b, // Dark alluvial gravel
            roughness: 0.94,
            metalness: 0.05
        });
        const bedMesh = new THREE.Mesh(bedGeo, bedMat);
        bedMesh.position.copy(this.center);
        bedMesh.receiveShadow = true;
        basinGroup.add(bedMesh);

        this.group.add(basinGroup);
    }

    buildWaterSurface() {
        // True organic elliptical water disc (Zero square corners, zero Hub clipping)
        const waterGeo = new THREE.CircleGeometry(1.0, 48);
        waterGeo.scale(this.radiusX, this.radiusZ, 1.0);
        waterGeo.rotateX(-Math.PI / 2);

        // Natural translucent jade/teal water material matching Autumn Maple Valley (Node-safe fallback)
        const waterMat = typeof document !== 'undefined'
            ? poolMaterial(false)
            : new THREE.MeshStandardMaterial({ color: 0x1b6b64, transparent: true, opacity: 0.78, roughness: 0.2 });

        this.waterMesh = new THREE.Mesh(waterGeo, waterMat);
        this.waterMesh.position.set(this.center.x, this.waterElevation + 0.02, this.center.z);
        this.waterMesh.receiveShadow = true;
        this.waterMesh.renderOrder = 4;
        this.group.add(this.waterMesh);

        if (this.waterSystem && this.waterSystem.waterMeshes) {
            this.waterSystem.waterMeshes.push(this.waterMesh);
        }
    }

    buildWaterfall() {
        const fallGroup = new THREE.Group();
        fallGroup.name = 'KoiPondCascade';
        const water = this.waterMesh.position.y;
        const toe = new THREE.Vector3(40.5, water + 0.018, -28.16);
        const lip = new THREE.Vector3(CASCADE_X, water + 0.74, -29.83);
        const course = new THREE.CubicBezierCurve3(lip,
            new THREE.Vector3(40.56, lip.y - 0.04, -29.36),
            new THREE.Vector3(40.48, water + 0.02, -29.10), toe);

        const rockGeo = new THREE.DodecahedronGeometry(1, 1);
        const rockMat = new THREE.MeshStandardMaterial({ color: 0x475459, roughness: 0.88 });
        const boulders = new THREE.InstancedMesh(rockGeo, rockMat, 5);
        boulders.name = 'KoiCascadeBoulders';
        boulders.castShadow = true;
        boulders.receiveShadow = true;
        const stone = new THREE.Object3D();
        const ledge = [
            [40.56, 0.36, -30.06, 0.56, 0.38, 0.49, 0.32],
            [39.66, 0.22, -29.68, 0.53, 0.53, 0.76, 0.71],
            [41.34, 0.26, -29.54, 0.51, 0.52, 0.69, -0.65],
            [39.92, -0.05, -28.95, 0.31, 0.29, 0.43, 1.24],
            [41.14, -0.09, -28.91, 0.33, 0.31, 0.47, -0.4]
        ];
        ledge.forEach(([x, lift, z, sx, sy, sz, yaw], i) => {
            stone.position.set(x, water + lift, z);
            stone.scale.set(sx, sy, sz);
            stone.rotation.set(0, yaw, 0.09);
            stone.updateMatrix();
            boulders.setMatrixAt(i, stone.matrix);
        });
        fallGroup.add(boulders);

        const ribbon = new THREE.PlaneGeometry(1, 1, 8, 24);
        const vertex = ribbon.attributes.position;
        const uv = ribbon.attributes.uv;
        for (let i = 0; i < vertex.count; i++) {
            const t = 1 - uv.getY(i);
            const point = course.getPoint(t);
            const offset = uv.getX(i) - 0.5;
            const width = THREE.MathUtils.lerp(0.60, 1.02, t * t);
            vertex.setXYZ(i, point.x + offset * width, point.y - offset * offset * 0.034, point.z);
        }

        this.waterfallUniforms = { uTime: { value: 0 } };
        const cascadeMat = new THREE.ShaderMaterial({
            uniforms: this.waterfallUniforms,
            vertexShader: `
                varying vec2 vUv;
                void main() {
                    vUv = uv;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `,
            fragmentShader: `
                uniform float uTime;
                varying vec2 vUv;
                void main() {
                    float x = vUv.x;
                    float t = 1.0 - vUv.y;
                    float flow = t * 22.0 - uTime * 8.4;
                    float warp = sin(t * 11.0 - uTime * 1.6 + x * 18.0);
                    float threads = pow(0.5 + 0.5 * sin(x * 78.0 + warp * 1.05), 4.0);
                    float pulse = 0.48 + 0.30 * sin(flow + x * 15.0) + 0.16 * sin(flow * 1.83 - x * 34.0);
                    float foam = 0.12 + threads * pulse * 0.65;
                    float edge = smoothstep(0.0, 0.11, x) * smoothstep(0.0, 0.11, 1.0 - x);
                    float ends = smoothstep(0.0, 0.10, t) * smoothstep(0.0, 0.13, 1.0 - t);
                    vec3 color = mix(vec3(0.14, 0.38, 0.41), vec3(0.74, 0.93, 0.88), foam);
                    gl_FragColor = vec4(color, (0.67 + foam * 0.22) * edge * ends);
                    #include <colorspace_fragment>
                }
            `,
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide
        });
        this.waterfallMesh = new THREE.Mesh(ribbon, cascadeMat);
        this.waterfallMesh.name = 'KoiCascadeRibbon';
        this.waterfallMesh.renderOrder = 5;
        fallGroup.add(this.waterfallMesh);

        const ripplesGeo = new THREE.PlaneGeometry(1.75, 1.15);
        ripplesGeo.rotateX(-Math.PI / 2);
        const ripplesMat = new THREE.ShaderMaterial({
            uniforms: this.waterfallUniforms,
            vertexShader: cascadeMat.vertexShader,
            fragmentShader: `
                uniform float uTime;
                varying vec2 vUv;
                void main() {
                    vec2 p = vUv - 0.5;
                    float r = length(p * 2.0);
                    float wave = pow(0.5 + 0.5 * sin(r * 26.0 - uTime * 6.0), 5.0);
                    float broken = 0.58 + 0.42 * sin(p.x * 43.0 + p.y * 29.0 + uTime);
                    float fade = smoothstep(0.02, 0.19, r) * (1.0 - smoothstep(0.42, 1.0, r));
                    gl_FragColor = vec4(0.43, 0.73, 0.70, wave * fade * broken * 0.30);
                    #include <colorspace_fragment>
                }
            `,
            transparent: true,
            depthWrite: false
        });
        const ripples = new THREE.Mesh(ripplesGeo, ripplesMat);
        ripples.name = 'KoiCascadeRipples';
        ripples.position.set(toe.x, water + 0.009, toe.z + 0.27);
        ripples.renderOrder = 6;
        fallGroup.add(ripples);

        this.group.add(fallGroup);
    }

    buildWaterLilies() {
        const lilyCount = 14;
        const lilyGeo = new THREE.CircleGeometry(0.38, 14, 0, Math.PI * 1.82); // Notch cutout for authentic Japanese lily pad
        lilyGeo.rotateX(-Math.PI / 2);

        const padMat = new THREE.MeshStandardMaterial({
            color: 0x15803d, // Rich lily green
            roughness: 0.65,
            metalness: 0.1,
            side: THREE.DoubleSide
        });

        this.liliesMesh = new THREE.InstancedMesh(lilyGeo, padMat, lilyCount);
        this.liliesMesh.receiveShadow = true;

        const dummy = new THREE.Object3D();
        const blossomGeo = new THREE.ConeGeometry(0.12, 0.16, 6);
        const blossomMat = new THREE.MeshStandardMaterial({
            color: 0xf472b6, // Lotus pink
            roughness: 0.4
        });
        const blossomGroup = new THREE.Group();

        for (let i = 0; i < lilyCount; i++) {
            const angle = (i / lilyCount) * Math.PI * 2 + 0.3;
            const dist = 0.9 + (i % 4) * 0.65;
            const lx = this.center.x + Math.cos(angle) * (dist * 1.15);
            const lz = this.center.z + Math.sin(angle) * (dist * 0.9);
            const ly = this.waterElevation + 0.025;

            dummy.position.set(lx, ly, lz);
            dummy.scale.setScalar(0.75 + (i % 3) * 0.25);
            dummy.rotation.y = angle * 2.3;
            dummy.updateMatrix();
            this.liliesMesh.setMatrixAt(i, dummy.matrix);

            // Add pink lotus blossom to every 3rd pad
            if (i % 3 === 0) {
                const b = new THREE.Mesh(blossomGeo, blossomMat);
                b.position.set(lx, ly + 0.08, lz);
                b.rotation.y = Math.random() * Math.PI;
                blossomGroup.add(b);
            }
        }
        this.liliesMesh.instanceMatrix.needsUpdate = true;
        this.group.add(this.liliesMesh);
        this.group.add(blossomGroup);
    }

    buildKoiFish() {
        // Low-poly stylized Japanese Koi Fish geometry:
        // Torso tapered from head to tail, pectoral fins, dorsal fin, caudal fin
        const fishGeo = new THREE.BufferGeometry();
        
        // 8 Body cross-sections along Z axis (head at Z=-0.45, tail at Z=+0.45)
        const vertices = [];
        const uvs = [];
        const indices = [];

        const segments = 7;
        const rings = 6;
        for (let i = 0; i <= segments; i++) {
            const tz = i / segments; // 0 to 1
            const z = -0.42 + tz * 0.84;
            // Spindle profile (widest at tz=0.3)
            const radius = Math.sin(tz * Math.PI) * (0.09 + 0.04 * (1.0 - tz));
            const yRadius = radius * 1.25; // Lateral compression

            for (let j = 0; j <= rings; j++) {
                const tr = (j / rings) * Math.PI * 2;
                const x = Math.cos(tr) * radius;
                const y = Math.sin(tr) * yRadius;
                vertices.push(x, y, z);
                uvs.push(j / rings, tz);
            }
        }

        // Indices for body cylinder rings
        for (let i = 0; i < segments; i++) {
            for (let j = 0; j < rings; j++) {
                const a = i * (rings + 1) + j;
                const b = a + (rings + 1);
                indices.push(a, b, a + 1);
                indices.push(a + 1, b, b + 1);
            }
        }

        // Add Caudal Tail Fin (triangles extending back from Z=0.42 to 0.65)
        const tailBaseIdx = vertices.length / 3;
        vertices.push(
            0.0,  0.02, 0.42, // Tail root top
            0.0, -0.02, 0.42, // Tail root bot
            0.0,  0.12, 0.64, // Tail tip top
            0.0, -0.10, 0.64  // Tail tip bot
        );
        uvs.push(0.5, 0.85, 0.5, 0.85, 0.5, 1.0, 0.5, 1.0);
        indices.push(tailBaseIdx, tailBaseIdx + 1, tailBaseIdx + 2);
        indices.push(tailBaseIdx + 1, tailBaseIdx + 3, tailBaseIdx + 2);

        fishGeo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
        fishGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        fishGeo.setIndex(indices);
        fishGeo.computeVertexNormals();

        // Custom Shader Material for Swimming Koi Fish:
        // GPU Sinusoidal Spine Wave: x' = x + A_max * pow(clamp(z/L, 0.0, 1.0), 1.6) * sin(time * freq - kappa*z + phi)
        this.koiUniforms = {
            uTime: { value: 0 },
            uBioluminescent: { value: 0.0 }
        };

        const koiShaderMat = new THREE.ShaderMaterial({
            uniforms: this.koiUniforms,
            vertexShader: `
                uniform float uTime;
                varying vec2 vUv;
                varying vec3 vNormal;
                varying vec3 vWorldPos;

                void main() {
                    vUv = uv;
                    vec3 pos = position;

                    // Sinusoidal spine wave along body Z axis
                    // Head (z < 0) remains stable, body and tail (z > 0) flex organically
                    float zNorm = clamp((pos.z + 0.42) / 0.84, 0.0, 1.0);
                    float flexFactor = pow(zNorm, 1.6);
                    
                    // High-frequency natural swimming undulation
                    float wave = sin(uTime * 6.5 - pos.z * 7.5);
                    pos.x += wave * 0.065 * flexFactor;

                    // Transform via instance matrix
                    vec4 worldPos = instanceMatrix * vec4(pos, 1.0);
                    vWorldPos = worldPos.xyz;
                    vNormal = normalize((instanceMatrix * vec4(normal, 0.0)).xyz);
                    gl_Position = projectionMatrix * viewMatrix * worldPos;
                }
            `,
            fragmentShader: `
                uniform float uBioluminescent;
                varying vec2 vUv;
                varying vec3 vNormal;
                varying vec3 vWorldPos;

                void main() {
                    // Japanese Koi Color Patterns:
                    // Kohaku (Pure white base with vermilion-orange patches)
                    vec3 whiteBase = vec3(0.96, 0.95, 0.92);
                    vec3 redPatch = vec3(0.92, 0.22, 0.08);
                    vec3 goldPatch = vec3(0.95, 0.72, 0.12);
                    vec3 blackPatch = vec3(0.12, 0.12, 0.14);

                    // Procedural spotted markings on scales
                    float pattern = sin(vUv.x * 6.28) * sin(vUv.y * 14.0 + vWorldPos.x * 0.8);
                    vec3 color = whiteBase;

                    if (pattern > 0.15) {
                        color = redPatch;
                    } else if (pattern < -0.65) {
                        color = blackPatch;
                    } else if (vUv.y > 0.7) {
                        color = mix(color, redPatch, 0.5);
                    }

                    // Sunlight lighting
                    vec3 lightDir = normalize(vec3(0.4, 0.8, 0.3));
                    float diff = max(dot(vNormal, lightDir), 0.2);
                    vec3 litColor = color * (0.55 + diff * 0.55);

                    // Bioluminescent night glow
                    vec3 glowColor = vec3(0.2, 0.9, 0.7) * uBioluminescent * 0.6;
                    litColor += glowColor;

                    gl_FragColor = vec4(litColor, 0.92);
                }
            `,
            transparent: true,
            side: THREE.DoubleSide
        });

        this.koiMesh = new THREE.InstancedMesh(fishGeo, koiShaderMat, this.koiCount);
        this.koiMesh.castShadow = true;
        this.koiMesh.frustumCulled = false;

        // Initialize organic swim paths for each Koi fish
        for (let i = 0; i < this.koiCount; i++) {
            this.koiData.push({
                angle: (i / this.koiCount) * Math.PI * 2,
                orbitRadiusX: 1.6 + (i % 5) * 0.55,
                orbitRadiusZ: 1.2 + (i % 4) * 0.48,
                speed: 0.45 + (i % 3) * 0.15,
                depthOffset: -0.18 - (i % 4) * 0.08,
                phase: Math.random() * Math.PI * 2
            });
        }

        this.updateKoiPositions(0);
        this.group.add(this.koiMesh);
    }

    buildStoneLantern() {
        // Traditional Japanese Kasuga Stone Lantern (Tōrō) on pond shore
        const lanternGroup = new THREE.Group();
        const { x: lx, z: lz } = MAPLE_PONDSIDE.lantern;
        const ly = this.terrain.getTerrainHeight(lx, lz);
        lanternGroup.position.set(lx, ly, lz);

        const stoneMat = new THREE.MeshStandardMaterial({
            color: 0x64748b,
            roughness: 0.9
        });

        // 1. Base pedestal
        const base = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.5, 0.25, 6), stoneMat);
        base.position.y = 0.125;
        lanternGroup.add(base);

        // 2. Shaft pillar
        const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 0.8, 6), stoneMat);
        shaft.position.y = 0.65;
        lanternGroup.add(shaft);

        // 3. Middle platform
        const mid = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.35, 0.15, 6), stoneMat);
        mid.position.y = 1.1;
        lanternGroup.add(mid);

        // 4. Firebox with glowing lantern core
        const coreGeo = new THREE.BoxGeometry(0.32, 0.35, 0.32);
        const coreMat = new THREE.MeshBasicMaterial({ color: 0xfef08a }); // Warm lantern candlelight
        const core = new THREE.Mesh(coreGeo, coreMat);
        core.position.y = 1.35;
        lanternGroup.add(core);

        // 5. Pagoda roof
        const roof = new THREE.Mesh(new THREE.ConeGeometry(0.65, 0.35, 6), stoneMat);
        roof.position.y = 1.7;
        lanternGroup.add(roof);

        // Warm point light for night illumination
        this.lanternLight = new THREE.PointLight(0xfef08a, 0.8, 8.0);
        this.lanternLight.position.set(0, 1.35, 0);
        lanternGroup.add(this.lanternLight);

        this.group.add(lanternGroup);
    }

    /**
     * Item 42: Throw sinking koi food pellets toward the player's side of the pond,
     * spawning a water splash ring and swarming all 16 koi toward the food!
     */
    feedKoi(game = null, opts = {}) {
        const p = game?.player?.position;
        let tx = this.center.x - this.radiusX * 0.42;
        let tz = this.center.z;
        if (p) {
            const dx = p.x - this.center.x;
            const dz = p.z - this.center.z;
            const len = Math.hypot(dx, dz) || 1;
            const nx = dx / len;
            const nz = dz / len;
            tx = this.center.x + nx * this.radiusX * 0.56;
            tz = this.center.z + nz * this.radiusZ * 0.56;
        }

        this._ensureFeedingVisuals();
        this._feedTarget = { x: tx, z: tz, remaining: 9.0, duration: 9.0 };

        // Scatter 10 sinking pellets around the throw point
        this._pellets.length = 0;
        for (let i = 0; i < 10; i++) {
            const ang = (i / 10) * Math.PI * 2 + (i % 3) * 0.25;
            const r = 0.14 + (i % 4) * 0.16;
            this._pellets.push({
                x: tx + Math.cos(ang) * r,
                z: tz + Math.sin(ang) * r,
                y: this.waterElevation + 0.12 + (i % 3) * 0.04,
                sinkSpeed: 0.055 + (i % 4) * 0.014,
                age: 0,
                life: 4.5 + (i % 3) * 1.1
            });
        }
        if (this._pelletMesh) {
            this._pelletMesh.visible = true;
            this._updateFeedingVisuals(0);
        }
        if (this._splashRing) {
            this._splashRing.position.set(tx, this.waterElevation + 0.04, tz);
            this._splashRing.scale.setScalar(0.35);
            this._splashRing.material.opacity = 0.78;
            this._splashRing.visible = true;
            this._splashAge = 0;
        }

        if (!opts.remote && typeof this.onActivityComplete === 'function') {
            this.onActivityComplete('koi_feed', { x: tx, z: tz });
        }
        return { x: tx, z: tz };
    }

    _ensureFeedingVisuals() {
        if (!this._pelletMesh) {
            const geo = new THREE.SphereGeometry(0.042, 6, 5);
            const mat = new THREE.MeshStandardMaterial({
                color: 0xd9a14a,
                roughness: 0.72,
                metalness: 0.04
            });
            this._pelletMesh = new THREE.InstancedMesh(geo, mat, 10);
            this._pelletMesh.name = 'ZenPondKoiPellets';
            this._pelletMesh.castShadow = false;
            this._pelletMesh.visible = false;
            this._pelletMesh.frustumCulled = false;
            this.group.add(this._pelletMesh);
        }
        if (!this._splashRing) {
            const rGeo = new THREE.RingGeometry(0.14, 0.34, 24);
            rGeo.rotateX(-Math.PI * 0.5);
            const rMat = new THREE.MeshBasicMaterial({
                color: 0xe8fbff,
                transparent: true,
                opacity: 0,
                depthWrite: false,
                side: THREE.DoubleSide
            });
            this._splashRing = new THREE.Mesh(rGeo, rMat);
            this._splashRing.name = 'ZenPondFeedSplashRing';
            this._splashRing.visible = false;
            this._splashRing.renderOrder = 5;
            this.group.add(this._splashRing);
        }
    }

    _updateFeedingVisuals(dt) {
        if (this._splashRing && this._splashAge < 1.35) {
            this._splashAge += dt;
            const u = Math.min(1, this._splashAge / 1.35);
            this._splashRing.scale.setScalar(0.35 + u * 4.2);
            this._splashRing.material.opacity = (1 - u) * 0.75;
            if (u >= 1) this._splashRing.visible = false;
        }
        if (this._pelletMesh && this._pelletMesh.visible) {
            let alive = 0;
            const d = this._koiDummy;
            for (let i = 0; i < this._pellets.length; i++) {
                const pel = this._pellets[i];
                pel.age += dt;
                if (pel.age < pel.life) {
                    alive++;
                    pel.y = Math.max(this.waterElevation - 0.34, pel.y - pel.sinkSpeed * dt);
                    const s = Math.max(0.05, 1 - (pel.age / pel.life) * 0.85);
                    d.position.set(pel.x, pel.y, pel.z);
                    d.rotation.set(0, 0, 0);
                    d.scale.setScalar(s);
                } else {
                    d.position.set(0, -999, 0);
                    d.scale.setScalar(0.001);
                }
                d.updateMatrix();
                this._pelletMesh.setMatrixAt(i, d.matrix);
            }
            this._pelletMesh.instanceMatrix.needsUpdate = true;
            if (alive === 0) this._pelletMesh.visible = false;
        }
    }

    updateKoiPositions(time, playerPos = null, delta = 0.016) {
        if (!this.koiMesh) return;

        const feed = this._feedTarget;
        const feedStrength = feed && feed.remaining > 0
            ? Math.min(1, feed.remaining / 1.8)
            : 0;
        const dummy = this._koiDummy;

        for (let i = 0; i < this.koiCount; i++) {
            const k = this.koiData[i];

            // Advance orbital swim angle around pond basin (faster when swarming food)
            k.angle += k.speed * (0.015 * (1 + feedStrength * 0.95));

            // Subtle Lissajous perturbation
            let x = this.center.x + Math.cos(k.angle) * k.orbitRadiusX + Math.sin(k.angle * 2.3 + k.phase) * 0.4;
            let z = this.center.z + Math.sin(k.angle) * k.orbitRadiusZ + Math.cos(k.angle * 1.8 + k.phase) * 0.4;
            let y = this.waterElevation + k.depthOffset + Math.sin(time * 1.2 + k.phase) * 0.04;

            // Swarm eagerly toward thrown koi food pellets!
            if (feedStrength > 0.01) {
                const swarmR = 0.45 + (i % 5) * 0.24;
                const swarmAng = k.angle * 1.7 + k.phase;
                const fx = feed.x + Math.cos(swarmAng) * swarmR;
                const fz = feed.z + Math.sin(swarmAng) * swarmR;
                const blend = feedStrength * 0.78;
                x = x * (1 - blend) + fx * blend;
                z = z * (1 - blend) + fz * blend;
                y = y * (1 - blend * 0.65) + (this.waterElevation - 0.06) * (blend * 0.65);
            } else if (playerPos) {
                // Eco-Cyber Reactivity: If player is standing within 6m of pond shore with active hologram,
                // Koi gently veer toward the light source!
                const distToPlayer = Math.hypot(playerPos.x - this.center.x, playerPos.z - this.center.z);
                if (distToPlayer < 7.5) {
                    const steerX = (playerPos.x - x) * 0.08;
                    const steerZ = (playerPos.z - z) * 0.08;
                    x += steerX;
                    z += steerZ;
                }
            }

            // Derive heading forward vector for natural orientation
            const nextAngle = k.angle + 0.05;
            let nextX = this.center.x + Math.cos(nextAngle) * k.orbitRadiusX;
            let nextZ = this.center.z + Math.sin(nextAngle) * k.orbitRadiusZ;
            if (feedStrength > 0.01) {
                const swarmR = 0.45 + (i % 5) * 0.24;
                const nextSwarmAng = nextAngle * 1.7 + k.phase;
                const blend = feedStrength * 0.78;
                nextX = nextX * (1 - blend) + (feed.x + Math.cos(nextSwarmAng) * swarmR) * blend;
                nextZ = nextZ * (1 - blend) + (feed.z + Math.sin(nextSwarmAng) * swarmR) * blend;
            }
            const heading = Math.atan2(nextX - x, nextZ - z);

            dummy.position.set(x, y, z);
            dummy.rotation.set(0, heading, 0);
            dummy.scale.set(0.9, 0.9, 0.9);
            dummy.updateMatrix();

            this.koiMesh.setMatrixAt(i, dummy.matrix);
        }
        this.koiMesh.instanceMatrix.needsUpdate = true;
    }

    update(delta, timeOfDay = null, playerPos = null) {
        const dt = Math.min(Math.max(delta || 0, 0), 0.1);
        const time = (typeof performance !== 'undefined' ? performance.now() : Date.now()) * 0.001;

        if (this._feedTarget) {
            this._feedTarget.remaining = Math.max(0, this._feedTarget.remaining - dt);
            if (this._feedTarget.remaining <= 0) this._feedTarget = null;
        }
        this._updateFeedingVisuals(dt);

        if (this.waterMesh?.material?.userData?.poolUniforms) updatePool(this.waterMesh, time, timeOfDay);
        // Update Waterfall Shaders
        if (this.waterfallUniforms) {
            this.waterfallUniforms.uTime.value = time;
        }

        // Update Koi Fish Swimming & Shaders
        if (this.koiUniforms) {
            this.koiUniforms.uTime.value = time;
            // Nighttime bioluminescence
            const isNight = timeOfDay != null && (timeOfDay < 5 || timeOfDay >= 20);
            this.koiUniforms.uBioluminescent.value = isNight ? 1.0 : 0.0;
            if (this.lanternLight) {
                this.lanternLight.intensity = isNight ? 1.4 : 0.2;
            }
        }

        // Update Swimming Koi transforms along paths
        this.updateKoiPositions(time, playerPos, dt);
    }
}
