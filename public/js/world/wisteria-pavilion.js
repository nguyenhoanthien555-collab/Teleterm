import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createCraftBuilder, agedCedar } from './kumorin-craft.js';

/**
 * THE GARDEN OF WORDS (KOTONOHA NO NIWA) — WISTERIA RAIN PAVILION ENHANCEMENT
 *
 * Enhances the existing Zen Tea Pavilion (-22, -25) with:
 *  1. Deep cedar drip-edge eave trim + 2 rear-corner hammered copper rain chains (kusari-doi)
 *     + mossy river stone rim framing the adjacent mirror pond (1 batched draw call)
 *  2. 1 InstancedMesh (~140 multi-petal drooping lavender/wisteria racemes) along the west,
 *     north, and east eaves with vertex-shader wind sway — leaving the south entrance lane
 *     (x in [-1.1, 1.1], z > 1.8) and seated camera lanes (yaw = ±0.57) 100% open! (1 draw call)
 *  3. Adjacent Rain-Ripple Mirror Pond at (-17.8, groundY + 0.04, -25.2) (rX = 1.55, rZ = 2.1,
 *     >= 2.4m clear of bambooCurve) with poetic concentric expanding raindrop rings when
 *     rainOpacity > 0.05 and calm jade mirror reflection in clear weather! (1 draw call)
 *
 * Total draw calls added: EXACTLY 3.
 */

const POND_WORLD_X = -17.8;
const POND_WORLD_Z = -25.2;
const POND_RX = 1.55;
const POND_RZ = 2.1;

function createSeededRandom(seedInit) {
    let seed = seedInit >>> 0;
    return () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
    };
}

/**
 * Builds a single drooping multi-petal wisteria raceme geometry anchored at y = 0,
 * hanging down to y = -1.0, with rich vertex color gradient (deep violet stem -> soft lavender -> pale lilac tips).
 */
function buildWisteriaRacemeGeometry() {
    const parts = [];
    const colTmp = new THREE.Color();

    const addPart = (geo, hexColor, x, y, z, rx = 0, ry = 0, rz = 0) => {
        let g = geo.index ? geo.toNonIndexed() : geo;
        if (geo.index) geo.dispose();
        if (rx) g.rotateX(rx);
        if (rz) g.rotateZ(rz);
        if (ry) g.rotateY(ry);
        if (x || y || z) g.translate(x, y, z);

        if (!g.attributes.normal) g.computeVertexNormals();
        for (const attr of Object.keys(g.attributes)) {
            if (attr !== 'position' && attr !== 'normal') g.deleteAttribute(attr);
        }

        const count = g.attributes.position.count;
        colTmp.setHex(hexColor);
        const colors = new Float32Array(count * 3);
        for (let i = 0; i < count; i++) {
            colors[i * 3] = colTmp.r;
            colors[i * 3 + 1] = colTmp.g;
            colors[i * 3 + 2] = colTmp.b;
        }
        g.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        parts.push(g);
    };

    // Delicate vine stem anchoring the cluster to the cedar eave
    addPart(new THREE.CylinderGeometry(0.008, 0.004, 0.92, 4), 0x4d6b47, 0, -0.46, 0);

    // 7 cascading floret tiers tapering gracefully from broad upper blossoms to pale drooping tip buds
    const tiers = [
        { y: -0.10, r: 0.088, h: 0.16, color: 0x7b56b8, florets: 3 },
        { y: -0.24, r: 0.082, h: 0.16, color: 0x8f69c9, florets: 3 },
        { y: -0.39, r: 0.072, h: 0.15, color: 0xa480db, florets: 3 },
        { y: -0.53, r: 0.062, h: 0.14, color: 0xb796e8, florets: 3 },
        { y: -0.67, r: 0.050, h: 0.13, color: 0xcab0f2, florets: 2 },
        { y: -0.80, r: 0.038, h: 0.12, color: 0xdcc8f8, florets: 2 },
        { y: -0.92, r: 0.025, h: 0.11, color: 0xeee4ff, florets: 1 }
    ];

    for (let ti = 0; ti < tiers.length; ti++) {
        const tier = tiers[ti];
        for (let f = 0; f < tier.florets; f++) {
            const ang = (f / tier.florets) * Math.PI * 2 + ti * 0.95;
            const spread = tier.florets > 1 ? tier.r * 0.56 : 0;
            const ox = Math.cos(ang) * spread;
            const oz = Math.sin(ang) * spread;
            const petalGeo = new THREE.ConeGeometry(tier.r * 0.72, tier.h, 5);
            petalGeo.rotateX(Math.PI); // Taper downward like hanging wisteria petals
            addPart(
                petalGeo,
                tier.color,
                ox,
                tier.y,
                oz,
                Math.sin(ang) * 0.18,
                ang,
                -Math.cos(ang) * 0.18
            );
        }
    }

    const merged = mergeGeometries(parts, false);
    for (const p of parts) p.dispose();
    return merged;
}

/**
 * Enhances the Zen Tea Pavilion with Garden of Words wisteria eaves, rear-corner copper rain chains,
 * and an adjacent Rain-Ripple Mirror Pond.
 */
export function enhanceTeaPavilionWithWisteria(pavilionGroup, parentScene, teaCenter, groundY) {
    const root = new THREE.Group();
    root.name = 'GardenOfWordsWisteria';
    root.userData.isDynamic = true;

    const cx = teaCenter?.x ?? -22;
    const cz = teaCenter?.z ?? -25;
    const pondLocalX = POND_WORLD_X - cx; // +4.2
    const pondLocalZ = POND_WORLD_Z - cz; // -0.2

    // =========================================================================
    // DRAW CALL 1: Deep Cedar Drip-Edge Trim + 2 Copper Rain Chains + Pond Rim Stones
    // =========================================================================
    const craft = createCraftBuilder(root, agedCedar(), {
        roughness: 0.68,
        metalness: 0.12,
        uvScale: 1.8,
        name: 'WisteriaTrimAndChains',
        cameraSolid: false
    });

    const deepCedar = 0x3b2416;
    const warmTrim = 0x5c3923;
    const copperBright = 0xb86b3a;
    const copperPatina = 0x7e543a;
    const darkBronze = 0x453124;

    // 1a. Deep Cedar Drip-Edge Trim along West, North, and East Eaves (south entrance untouched!)
    const eaveY = 2.47;
    const eaveSpan = 5.96;
    // West eave drip-edge + soffit rain molding
    craft.box(deepCedar, 0.12, 0.15, eaveSpan, -2.91, eaveY, 0);
    craft.box(warmTrim, 0.18, 0.045, eaveSpan + 0.08, -2.92, eaveY + 0.095, 0);
    // East eave drip-edge + soffit rain molding
    craft.box(deepCedar, 0.12, 0.15, eaveSpan, 2.91, eaveY, 0);
    craft.box(warmTrim, 0.18, 0.045, eaveSpan + 0.08, 2.92, eaveY + 0.095, 0);
    // North eave drip-edge (deepens the back overhang)
    craft.box(deepCedar, eaveSpan + 0.16, 0.15, 0.14, 0, eaveY, -2.95);
    craft.box(warmTrim, eaveSpan + 0.22, 0.045, 0.19, 0, eaveY + 0.095, -2.96);

    // Subtle timber vine trellis runners under west/north/east eaves for the wisteria stems
    for (const sx of [-2.74, 2.74]) {
        craft.box(0x4b311f, 0.055, 0.055, 5.2, sx, 2.42, -0.25);
    }
    craft.box(0x4b311f, 5.56, 0.055, 0.055, 0, 2.42, -2.76);

    // 1b. Two Rear-Corner Hammered Copper Rain Chains (kusari-doi) at (-2.1, -2.1) & (2.1, -2.1)
    // Positioned right outside the rear corner pillars so they never clip the 0.09m timber posts
    const chainCorners = [
        { x: -2.28, z: -2.28 },
        { x: 2.28, z: -2.28 }
    ];
    for (const corner of chainCorners) {
        // Copper gutter funnel elbow under eave corner
        craft.column(darkBronze, 0.095, 0.042, 0.14, corner.x, 2.44, corner.z, 8);
        // Hanging vertical guide rod
        craft.column(darkBronze, 0.008, 0.008, 2.18, corner.x, 1.32, corner.z, 5);

        // 10 flared hammered-copper lotus/tulip cups descending to the catch basin
        for (let k = 0; k < 10; k++) {
            const cupY = 2.24 - k * 0.205;
            craft.column(
                k % 2 === 0 ? copperBright : copperPatina,
                0.068,
                0.028,
                0.115,
                corner.x,
                cupY,
                corner.z,
                8
            );
            // Rim lip collar
            craft.column(0xd0834d, 0.072, 0.070, 0.016, corner.x, cupY + 0.056, corner.z, 8);
        }

        // Granite splash catch-bowl anchored at the base of each rain chain
        craft.column(0x5d645d, 0.23, 0.19, 0.16, corner.x, 0.08, corner.z, 9);
        craft.column(0x4a534c, 0.18, 0.16, 0.05, corner.x, 0.15, corner.z, 9);
    }

    // 1c. Mossy River Stones Framing the Adjacent Rain-Ripple Mirror Pond
    const rand = createSeededRandom(531904);
    const stoneCount = 26;
    const stoneTones = [0x636b61, 0x576156, 0x72786e, 0x4f5a4f, 0x6b7166];
    for (let i = 0; i < stoneCount; i++) {
        const ang = (i / stoneCount) * Math.PI * 2 + (rand() - 0.5) * 0.14;
        const rJitter = 0.96 + rand() * 0.14;
        const sx = pondLocalX + Math.cos(ang) * (POND_RX + 0.12) * rJitter;
        const sz = pondLocalZ + Math.sin(ang) * (POND_RZ + 0.12) * rJitter;
        const stoneR = 0.18 + rand() * 0.18;
        const stoneH = 0.14 + rand() * 0.14;
        const stoneGeo = new THREE.DodecahedronGeometry(stoneR, 0);
        stoneGeo.scale(1.25, stoneH / stoneR, 1.05);
        craft.put(
            stoneGeo,
            stoneTones[i % stoneTones.length],
            sx,
            0.03 + stoneH * 0.25,
            sz,
            (rand() - 0.5) * 0.25,
            rand() * Math.PI * 2,
            (rand() - 0.5) * 0.25
        );
    }

    craft.finish();

    // =========================================================================
    // DRAW CALL 2: InstancedMesh (~140 Drooping Wisteria Racemes) + Wind Sway Shader
    // =========================================================================
    const racemePositions = [];
    const pushRaceme = (x, y, z, lenScale, widthScale, rotY, tintHex) => {
        // Strictly guarantee south entrance lane (x in [-1.1, 1.1], z > 1.8) remains 100% open!
        if (z > 1.8 && Math.abs(x) <= 1.25) return;
        racemePositions.push({ x, y, z, lenScale, widthScale, rotY, tintHex });
    };

    const wisteriaTints = [0xffffff, 0xf2e4ff, 0xe4d0ff, 0xf7ecff, 0xd8c2fa, 0xebdcff];

    // West eave curtain (~44 racemes across outer & inner overhang rows)
    for (let i = 0; i < 44; i++) {
        const t = i / 43;
        const z = -2.85 + t * 4.85; // stops cleanly before south corner camera lane (z <= 2.0)
        const row = i % 2;
        const x = (row === 0 ? -2.92 : -2.68) + (rand() - 0.5) * 0.14;
        const edgeFade = Math.sin(t * Math.PI);
        const lenScale = 0.62 + 0.58 * edgeFade + rand() * 0.22;
        pushRaceme(x, 2.46 - row * 0.04, z, lenScale, 0.85 + rand() * 0.35, rand() * Math.PI * 2, wisteriaTints[i % wisteriaTints.length]);
    }

    // North eave curtain (~48 racemes framing the serene back view)
    for (let i = 0; i < 48; i++) {
        const t = i / 47;
        const x = -2.88 + t * 5.76;
        const row = i % 2;
        const z = (row === 0 ? -2.94 : -2.68) + (rand() - 0.5) * 0.14;
        const lenScale = 0.64 + 0.48 * Math.sin(t * Math.PI) + rand() * 0.24;
        pushRaceme(x, 2.46 - row * 0.04, z, lenScale, 0.88 + rand() * 0.34, rand() * Math.PI * 2, wisteriaTints[(i + 2) % wisteriaTints.length]);
    }

    // East eave curtain (~44 racemes drooping poetically toward the Rain-Ripple Mirror Pond!)
    for (let i = 0; i < 44; i++) {
        const t = i / 43;
        const z = -2.85 + t * 4.85;
        const row = i % 2;
        const x = (row === 0 ? 2.92 : 2.68) + (rand() - 0.5) * 0.14;
        const edgeFade = Math.sin(t * Math.PI);
        const lenScale = 0.68 + 0.60 * edgeFade + rand() * 0.22;
        pushRaceme(x, 2.46 - row * 0.04, z, lenScale, 0.88 + rand() * 0.36, rand() * Math.PI * 2, wisteriaTints[(i + 4) % wisteriaTints.length]);
    }

    // Delicate far-corner south accents ONLY at |x| >= 2.15 (well outside [-1.1, 1.1] & seated camera yaw ±0.57)
    for (const side of [-1, 1]) {
        for (let k = 0; k < 2; k++) {
            const x = side * (2.35 + k * 0.38);
            const z = 2.66 + (rand() - 0.5) * 0.10;
            pushRaceme(x, 2.46, z, 0.55 + rand() * 0.22, 0.86, rand() * Math.PI * 2, wisteriaTints[k % wisteriaTints.length]);
        }
    }

    const racemeGeo = buildWisteriaRacemeGeometry();
    const swayUniforms = {
        uTime: { value: 0.0 },
        uWindStrength: { value: 1.0 }
    };

    const racemeMat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.72,
        metalness: 0.0,
        side: THREE.DoubleSide
    });
    racemeMat.onBeforeCompile = (shader) => {
        shader.uniforms.uTime = swayUniforms.uTime;
        shader.uniforms.uWindStrength = swayUniforms.uWindStrength;
        shader.vertexShader = shader.vertexShader
            .replace(
                '#include <common>',
                `#include <common>
                uniform float uTime;
                uniform float uWindStrength;`
            )
            .replace(
                '#include <begin_vertex>',
                `#include <begin_vertex>
                float hang = max(0.0, -position.y);
                float bend = pow(hang, 1.55);
                #ifdef USE_INSTANCING
                    float phase = instanceMatrix[3][0] * 1.37 + instanceMatrix[3][2] * 1.19;
                #else
                    float phase = 0.0;
                #endif
                float gust = sin(uTime * 1.45 + phase) * 0.075 + sin(uTime * 2.85 + phase * 1.7) * 0.028;
                float crossGust = cos(uTime * 1.18 + phase * 0.85) * 0.048;
                transformed.x += gust * bend * uWindStrength;
                transformed.z += crossGust * bend * uWindStrength;`
            );
    };

    const wisteriaMesh = new THREE.InstancedMesh(racemeGeo, racemeMat, racemePositions.length);
    wisteriaMesh.name = 'WisteriaBlossomRacemes';
    wisteriaMesh.castShadow = false;
    wisteriaMesh.receiveShadow = true;
    wisteriaMesh.userData.isDynamic = true;

    const dummy = new THREE.Object3D();
    const instColor = new THREE.Color();
    for (let i = 0; i < racemePositions.length; i++) {
        const r = racemePositions[i];
        dummy.position.set(r.x, r.y, r.z);
        dummy.rotation.set(0, r.rotY, 0);
        dummy.scale.set(r.widthScale, r.lenScale, r.widthScale);
        dummy.updateMatrix();
        wisteriaMesh.setMatrixAt(i, dummy.matrix);
        instColor.setHex(r.tintHex);
        wisteriaMesh.setColorAt(i, instColor);
    }
    wisteriaMesh.instanceMatrix.needsUpdate = true;
    if (wisteriaMesh.instanceColor) wisteriaMesh.instanceColor.needsUpdate = true;
    wisteriaMesh.computeBoundingSphere();
    root.add(wisteriaMesh);

    // =========================================================================
    // DRAW CALL 3: Adjacent Rain-Ripple Mirror Pond (-17.8, groundY + 0.04, -25.2)
    // =========================================================================
    // Scale vertices directly so fragment shader local metric coords keep raindrop rings circular!
    const pondGeo = new THREE.CircleGeometry(1.0, 48);
    pondGeo.rotateX(-Math.PI * 0.5);
    const pPos = pondGeo.attributes.position;
    for (let i = 0; i < pPos.count; i++) {
        pPos.setX(i, pPos.getX(i) * POND_RX);
        pPos.setZ(i, pPos.getZ(i) * POND_RZ);
    }
    pondGeo.computeVertexNormals();
    pondGeo.computeBoundingSphere();

    const pondUniforms = {
        uTime: { value: 0.0 },
        uRainOpacity: { value: 0.0 },
        uRadii: { value: new THREE.Vector2(POND_RX, POND_RZ) }
    };

    const pondMat = new THREE.ShaderMaterial({
        uniforms: pondUniforms,
        vertexShader: `
            varying vec2 vMetricXZ;
            varying vec3 vWorldPos;

            void main() {
                vMetricXZ = position.xz;
                vec4 worldPos = modelMatrix * vec4(position, 1.0);
                vWorldPos = worldPos.xyz;
                gl_Position = projectionMatrix * viewMatrix * worldPos;
            }
        `,
        fragmentShader: `
            uniform float uTime;
            uniform float uRainOpacity;
            uniform vec2 uRadii;

            varying vec2 vMetricXZ;
            varying vec3 vWorldPos;

            vec2 hash22(vec2 p) {
                p = vec2(dot(p, vec2(127.1, 311.7)), dot(p, vec2(269.5, 183.3)));
                return fract(sin(p) * 43758.5453);
            }

            // Concentric expanding raindrop rings across a tiled metric grid
            float rainRingLayer(vec2 p, float scale, float speed, float time) {
                vec2 g = p * scale;
                vec2 id = floor(g);
                vec2 f = fract(g);
                float accum = 0.0;

                for (int y = -1; y <= 1; y++) {
                    for (int x = -1; x <= 1; x++) {
                        vec2 nbr = vec2(float(x), float(y));
                        vec2 cellId = id + nbr;
                        vec2 rnd = hash22(cellId);
                        float phase = fract(time * speed + rnd.x * 6.2831 + rnd.y * 1.91);
                        vec2 dropPos = nbr + vec2(0.18, 0.18) + rnd * 0.64 - f;
                        float d = length(dropPos);

                        float radius = phase * 0.88;
                        float fade = (1.0 - phase) * (1.0 - phase) * smoothstep(0.0, 0.08, phase);
                        // Primary + delicate inner harmonic concentric ring
                        float ring1 = exp(-pow((d - radius) * 24.0, 2.0));
                        float ring2 = exp(-pow((d - radius * 0.66) * 28.0, 2.0)) * 0.55;
                        accum += (ring1 + ring2) * fade;
                    }
                }
                return accum;
            }

            void main() {
                vec2 normPos = vMetricXZ / uRadii;
                float edgeDist = length(normPos);
                if (edgeDist > 1.0) discard;

                float edgeAlpha = 1.0 - smoothstep(0.84, 1.0, edgeDist);
                vec3 viewDir = normalize(cameraPosition - vWorldPos);

                // Garden of Words Shinjuku Gyoen jade-bamboo mirror palette
                float canopyDapple = 0.5 + 0.5 * sin(vMetricXZ.x * 2.6 + vMetricXZ.y * 1.9 + sin(uTime * 0.45) * 0.4);
                vec3 deepJade = vec3(0.06, 0.20, 0.18);
                vec3 bambooRefl = vec3(0.16, 0.36, 0.26);
                vec3 skyRefl = mix(vec3(0.56, 0.72, 0.76), vec3(0.42, 0.52, 0.58), clamp(uRainOpacity * 1.2, 0.0, 1.0));
                vec3 wisteriaTint = vec3(0.58, 0.48, 0.74) * smoothstep(0.1, -0.9, normPos.x) * 0.22;

                float calmWave = sin(vMetricXZ.x * 4.5 + uTime * 0.9) * cos(vMetricXZ.y * 3.8 - uTime * 0.75) * 0.014;
                vec3 nrm = normalize(vec3(calmWave, 1.0, calmWave * 0.8));
                float fresnel = clamp(0.18 + 0.74 * pow(1.0 - max(dot(nrm, viewDir), 0.0), 3.0), 0.0, 0.92);

                vec3 baseWater = mix(deepJade, bambooRefl, canopyDapple * 0.65);
                vec3 col = mix(baseWater, skyRefl + wisteriaTint, fresnel);

                // Expanding concentric raindrop ripples whenever rainOpacity > 0.05
                float rainActive = smoothstep(0.05, 0.22, uRainOpacity);
                if (rainActive > 0.001) {
                    float r1 = rainRingLayer(vMetricXZ, 1.35, 0.62, uTime);
                    float r2 = rainRingLayer(vMetricXZ + vec2(3.1, 1.7), 2.15, 0.85, uTime + 1.37);
                    float r3 = rainRingLayer(vMetricXZ - vec2(1.9, 4.2), 1.75, 0.74, uTime + 2.81);
                    float ripples = clamp((r1 * 0.55 + r2 * 0.42 + r3 * 0.38), 0.0, 1.4);
                    vec3 rippleSilver = vec3(0.78, 0.91, 0.95);
                    col = mix(col, rippleSilver, clamp(ripples * 0.52 * rainActive, 0.0, 0.72));
                }

                // Subtle shore shadow under mossy stones
                col *= mix(1.0, 0.72, smoothstep(0.72, 1.0, edgeDist));

                gl_FragColor = vec4(col, 0.92 * edgeAlpha);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
            }
        `,
        transparent: true,
        depthWrite: false
    });

    const pondMesh = new THREE.Mesh(pondGeo, pondMat);
    pondMesh.name = 'WisteriaRainPond';
    // If mounted on pavilionGroup (at teaCenter, groundY), local y = 0.04 puts pond at exact groundY + 0.04!
    pondMesh.position.set(pondLocalX, 0.04, pondLocalZ);
    pondMesh.receiveShadow = true;
    pondMesh.userData.isDynamic = true;
    root.add(pondMesh);

    if (pavilionGroup) {
        pavilionGroup.add(root);
    } else if (parentScene) {
        root.position.set(cx, groundY ?? 0, cz);
        parentScene.add(root);
    }

    let localTime = 0;

    return {
        group: root,
        wisteriaMesh,
        pondMesh,
        update(delta, rainOpacity = 0, time = null) {
            const dt = Math.min(Math.max(delta || 0, 0), 0.05);
            localTime = typeof time === 'number' ? time : (localTime + dt);

            const rain = Math.max(0, Math.min(1, rainOpacity || 0));
            swayUniforms.uTime.value = localTime;
            // Gentle breeze in clear weather, slightly livelier rain-breeze when raining
            swayUniforms.uWindStrength.value = 0.85 + rain * 0.65;

            pondUniforms.uTime.value = localTime;
            pondUniforms.uRainOpacity.value = rain;
        }
    };
}
