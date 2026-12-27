import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createCraftBuilder, agedCedar } from './kumorin-craft.js';

/**
 * THE GARDEN OF WORDS (KOTONOHA NO NIWA) — WISTERIA RAIN PAVILION ENHANCEMENT
 *
 * Enhances the existing Zen Tea Pavilion (-22, -25) with:
 *  1. Rain-damp dark hinoki cedar drip-edge eave trim + 2 rear-corner hammered copper rain chains
 *     (kusari-doi) + mossy river stone rim framing the adjacent mirror pond (1 batched draw call)
 *  2. 1 InstancedMesh (~140 delicate layered alpha-tested painted petal wisteria raceme sprays)
 *     along the west, north, and east eaves with vertex-shader wind sway — leaving the south
 *     entrance lane (x in [-1.1, 1.1], z > 1.8) and seated camera lanes (yaw = ±0.57) 100% open! (1 DC)
 *  3. Adjacent Shinjuku Gyoen Crystal Dark Mirror Pond at (-17.8, groundY + 0.04, -25.2)
 *     (rX = 1.55, rZ = 2.1, >= 2.4m clear of bambooCurve) with organic jittered multi-scale
 *     raindrop ripples when rainOpacity > 0.05 (zero uniform grid rings!) and deep mirror reflections! (1 DC)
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

let cachedWisteriaPetalTexture = null;

/**
 * Procedural alpha-cutout hanging Japanese wisteria (fuji) raceme texture (256x512).
 * Renders a slender sage-green drooping stem draped with ~70 delicate overlapping teardrop
 * blossoms tapering organically from rich violet-lavender upper clusters to pearl-white buds.
 * Includes headless Node DataTexture fallback.
 */
function getWisteriaPetalTexture() {
    if (cachedWisteriaPetalTexture) return cachedWisteriaPetalTexture;

    if (typeof document === 'undefined') {
        const w = 32;
        const h = 64;
        const pixels = new Uint8Array(w * h * 4);
        for (let y = 0; y < h; y++) {
            const v = y / (h - 1); // 0 bottom tip -> 1 top stem in DataTexture
            const t = 1.0 - v;     // 0 top -> 1 bottom tip
            const halfW = (0.44 * (1.0 - t * 0.78) + 0.04) * w * 0.5;
            for (let x = 0; x < w; x++) {
                const dx = Math.abs(x - w * 0.5);
                const inside = dx < halfW ? 1 : 0;
                const idx = (y * w + x) * 4;
                pixels[idx] = Math.round(176 + t * 72);
                pixels[idx + 1] = Math.round(140 + t * 102);
                pixels[idx + 2] = Math.round(234 + t * 20);
                pixels[idx + 3] = inside ? 230 : 0;
            }
        }
        const tex = new THREE.DataTexture(pixels, w, h);
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.needsUpdate = true;
        cachedWisteriaPetalTexture = tex;
        return tex;
    }

    const canvas = document.createElement('canvas');
    canvas.width = 256;
    canvas.height = 512;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 256, 512);

    const rand = createSeededRandom(204917);

    // 1. Delicate sage-green hanging central rachis vine & tiny upper sepals
    ctx.strokeStyle = 'rgba(84, 118, 72, 0.92)';
    ctx.lineCap = 'round';
    ctx.lineWidth = 4.5;
    ctx.beginPath();
    ctx.moveTo(128, 6);
    ctx.quadraticCurveTo(123, 210, 130, 476);
    ctx.stroke();

    // Small tender green upper calyx leaflets near anchor
    for (let i = 0; i < 6; i++) {
        const side = i % 2 === 0 ? -1 : 1;
        const ly = 16 + i * 16;
        ctx.save();
        ctx.translate(128 + side * 8, ly);
        ctx.rotate(side * (0.45 + rand() * 0.25));
        ctx.fillStyle = 'rgba(92, 126, 78, 0.90)';
        ctx.beginPath();
        ctx.ellipse(0, 0, 12, 5.5, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    // 2. Layered overlapping teardrop wisteria blossoms from dense upper cluster to delicate pearl tip buds
    // Colors stay bright & pastel so vertex-color gradient (lavender -> lilac -> pearl-white) tints cleanly!
    const drawFloret = (x, y, rx, ry, rot, baseColor, highlightColor) => {
        ctx.save();
        ctx.translate(x, y);
        ctx.rotate(rot);

        // Soft teardrop petal silhouette
        ctx.fillStyle = baseColor;
        ctx.beginPath();
        ctx.moveTo(0, -ry);
        ctx.bezierCurveTo(rx * 1.15, -ry * 0.35, rx * 0.95, ry * 0.75, 0, ry);
        ctx.bezierCurveTo(-rx * 0.95, ry * 0.75, -rx * 1.15, -ry * 0.35, 0, -ry);
        ctx.closePath();
        ctx.fill();

        // Delicate luminous translucent inner petal fold
        ctx.fillStyle = highlightColor;
        ctx.beginPath();
        ctx.ellipse(0, ry * 0.14, rx * 0.56, ry * 0.58, 0, 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
    };

    const totalBlossoms = 74;
    for (let i = 0; i < totalBlossoms; i++) {
        const t = i / (totalBlossoms - 1); // 0 top -> 1 bottom tip
        const y = 26 + t * 462 + (rand() - 0.5) * 14;
        // Graceful botanical taper: widest near upper third, slender pointed buds at bottom
        const envelope = Math.pow(1.0 - t, 0.82) * (0.55 + 0.45 * Math.sin(Math.min(1, t * 2.8) * Math.PI * 0.5));
        const maxSpread = 12 + envelope * 78;
        const side = (i % 2 === 0 ? -1 : 1) * (0.18 + Math.pow(rand(), 0.75) * 0.82);
        const x = 128 + side * maxSpread;

        const scale = 0.46 + (1.0 - t * 0.58) * (0.65 + rand() * 0.35);
        const rx = 14 * scale;
        const ry = 21 * scale;
        const rot = side * (0.28 + rand() * 0.36);

        // Rich lavender-violet near top -> soft lilac middle -> translucent pearl-white buds at tip
        const r = Math.round(THREE.MathUtils.lerp(178, 248, Math.pow(t, 0.85)) + (rand() - 0.5) * 14);
        const g = Math.round(THREE.MathUtils.lerp(144, 238, Math.pow(t, 0.92)) + (rand() - 0.5) * 12);
        const b = Math.round(THREE.MathUtils.lerp(236, 255, t));
        const baseColor = `rgba(${Math.min(255, r)}, ${Math.min(255, g)}, ${Math.min(255, b)}, 0.96)`;
        const hiColor = `rgba(${Math.min(255, r + 28)}, ${Math.min(255, g + 26)}, 255, 0.72)`;

        drawFloret(x, y, rx, ry, rot, baseColor, hiColor);
    }

    // Final tender pearl-white drooping tip bud
    drawFloret(129, 494, 7.5, 13.0, 0.04, 'rgba(246, 240, 255, 0.95)', 'rgba(255, 255, 255, 0.85)');

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = 4;
    tex.needsUpdate = true;
    cachedWisteriaPetalTexture = tex;
    return tex;
}

/**
 * Builds a delicate 3-vane crossed, subtly curved alpha-tested hanging wisteria petal spray
 * anchored at y = 0, draping smoothly down to y = -1.02 with a rich lavender -> lilac -> pearl-white
 * vertex-color gradient (replaces chunky solid cones!).
 */
function buildWisteriaRacemeGeometry() {
    const parts = [];
    const colTop = new THREE.Color(0x9a78d4);
    const colMid = new THREE.Color(0xcfb6f6);
    const colTip = new THREE.Color(0xffffff);
    const colTmp = new THREE.Color();

    const vaneAngles = [0, Math.PI / 3, (2 * Math.PI) / 3];
    for (let v = 0; v < vaneAngles.length; v++) {
        const plane = new THREE.PlaneGeometry(0.32, 1.02, 2, 5);
        // Anchor top at y = 0, hanging down to y = -1.02
        plane.translate(0, -0.51, 0);

        const pos = plane.attributes.position;
        const colors = new Float32Array(pos.count * 3);
        const bowSign = v % 2 === 0 ? 1 : -1;

        for (let i = 0; i < pos.count; i++) {
            const x = pos.getX(i);
            const y = pos.getY(i);
            const t = Math.max(0, Math.min(1, -y / 1.02)); // 0 at eave -> 1 at tip

            // Gentle botanical S-drape curvature & subtle petal cupping across width
            const bowZ = bowSign * Math.sin(t * Math.PI) * 0.032 + Math.abs(x) * 0.12 * bowSign;
            pos.setZ(i, pos.getZ(i) + bowZ);

            // Smooth lavender -> soft lilac -> pearl-white gradient along hanging length
            if (t < 0.55) {
                colTmp.copy(colTop).lerp(colMid, t / 0.55);
            } else {
                colTmp.copy(colMid).lerp(colTip, (t - 0.55) / 0.45);
            }
            // Subtle per-vane brightness variation for volumetric depth
            colTmp.multiplyScalar(v === 1 ? 0.94 : 1.0);
            colors[i * 3] = colTmp.r;
            colors[i * 3 + 1] = colTmp.g;
            colors[i * 3 + 2] = colTmp.b;
        }

        plane.rotateY(vaneAngles[v]);
        plane.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        plane.computeVertexNormals();

        let g = plane.index ? plane.toNonIndexed() : plane;
        if (plane.index) plane.dispose();
        for (const attr of Object.keys(g.attributes)) {
            if (attr !== 'position' && attr !== 'normal' && attr !== 'uv' && attr !== 'color') {
                g.deleteAttribute(attr);
            }
        }
        parts.push(g);
    }

    const merged = mergeGeometries(parts, false);
    for (const p of parts) p.dispose();
    return merged;
}

/**
 * Enhances the Zen Tea Pavilion with Garden of Words wisteria eaves, rear-corner copper rain chains,
 * and an adjacent Shinjuku Gyoen Rain-Ripple Mirror Pond.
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
    // DRAW CALL 1: Rain-Damp Dark Hinoki Trim + 2 Copper Rain Chains + Pond Rim Stones
    // =========================================================================
    const craft = createCraftBuilder(root, agedCedar(), {
        roughness: 0.48,
        metalness: 0.14,
        uvScale: 1.8,
        normalScale: 0.62,
        name: 'WisteriaTrimAndChains',
        cameraSolid: false
    });

    const deepCedar = 0x3b2416;
    const warmTrim = 0x5c3923;
    const copperBright = 0xb86b3a;
    const copperPatina = 0x7e543a;
    const darkBronze = 0x453124;

    // 1a. Rain-damp dark hinoki drip-edge trim along West, North, and East Eaves (south entrance untouched!)
    const eaveY = 2.47;
    const eaveSpan = 5.96;
    craft.box(deepCedar, 0.12, 0.15, eaveSpan, -2.91, eaveY, 0);
    craft.box(warmTrim, 0.18, 0.045, eaveSpan + 0.08, -2.92, eaveY + 0.095, 0);
    craft.box(deepCedar, 0.12, 0.15, eaveSpan, 2.91, eaveY, 0);
    craft.box(warmTrim, 0.18, 0.045, eaveSpan + 0.08, 2.92, eaveY + 0.095, 0);
    craft.box(deepCedar, eaveSpan + 0.16, 0.15, 0.14, 0, eaveY, -2.95);
    craft.box(warmTrim, eaveSpan + 0.22, 0.045, 0.19, 0, eaveY + 0.095, -2.96);

    for (const sx of [-2.74, 2.74]) {
        craft.box(0x4b311f, 0.055, 0.055, 5.2, sx, 2.42, -0.25);
    }
    craft.box(0x4b311f, 5.56, 0.055, 0.055, 0, 2.42, -2.76);

    // 1b. Two Rear-Corner Hammered Copper Rain Chains (kusari-doi)
    const chainCorners = [
        { x: -2.28, z: -2.28 },
        { x: 2.28, z: -2.28 }
    ];
    for (const corner of chainCorners) {
        craft.column(darkBronze, 0.095, 0.042, 0.14, corner.x, 2.44, corner.z, 8);
        craft.column(darkBronze, 0.008, 0.008, 2.18, corner.x, 1.32, corner.z, 5);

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
            craft.column(0xd0834d, 0.072, 0.070, 0.016, corner.x, cupY + 0.056, corner.z, 8);
        }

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
    // DRAW CALL 2: InstancedMesh (~140 Delicate Alpha-Tested Wisteria Petal Sprays) + Wind Sway
    // =========================================================================
    const racemePositions = [];
    const pushRaceme = (x, y, z, lenScale, widthScale, rotY, tintHex) => {
        if (z > 1.8 && Math.abs(x) <= 1.25) return;
        racemePositions.push({ x, y, z, lenScale, widthScale, rotY, tintHex });
    };

    const wisteriaTints = [0xffffff, 0xf6ecff, 0xe8d6ff, 0xfbf4ff, 0xdcc6fa, 0xeee0ff];

    for (let i = 0; i < 44; i++) {
        const t = i / 43;
        const z = -2.85 + t * 4.85;
        const row = i % 2;
        const x = (row === 0 ? -2.92 : -2.68) + (rand() - 0.5) * 0.14;
        const edgeFade = Math.sin(t * Math.PI);
        const lenScale = 0.64 + 0.60 * edgeFade + rand() * 0.22;
        pushRaceme(x, 2.46 - row * 0.04, z, lenScale, 0.88 + rand() * 0.34, rand() * Math.PI * 2, wisteriaTints[i % wisteriaTints.length]);
    }

    for (let i = 0; i < 48; i++) {
        const t = i / 47;
        const x = -2.88 + t * 5.76;
        const row = i % 2;
        const z = (row === 0 ? -2.94 : -2.68) + (rand() - 0.5) * 0.14;
        const lenScale = 0.66 + 0.50 * Math.sin(t * Math.PI) + rand() * 0.24;
        pushRaceme(x, 2.46 - row * 0.04, z, lenScale, 0.90 + rand() * 0.32, rand() * Math.PI * 2, wisteriaTints[(i + 2) % wisteriaTints.length]);
    }

    for (let i = 0; i < 44; i++) {
        const t = i / 43;
        const z = -2.85 + t * 4.85;
        const row = i % 2;
        const x = (row === 0 ? 2.92 : 2.68) + (rand() - 0.5) * 0.14;
        const edgeFade = Math.sin(t * Math.PI);
        const lenScale = 0.70 + 0.62 * edgeFade + rand() * 0.22;
        pushRaceme(x, 2.46 - row * 0.04, z, lenScale, 0.90 + rand() * 0.34, rand() * Math.PI * 2, wisteriaTints[(i + 4) % wisteriaTints.length]);
    }

    for (const side of [-1, 1]) {
        for (let k = 0; k < 2; k++) {
            const x = side * (2.35 + k * 0.38);
            const z = 2.66 + (rand() - 0.5) * 0.10;
            pushRaceme(x, 2.46, z, 0.56 + rand() * 0.22, 0.88, rand() * Math.PI * 2, wisteriaTints[k % wisteriaTints.length]);
        }
    }

    const racemeGeo = buildWisteriaRacemeGeometry();
    const swayUniforms = {
        uTime: { value: 0.0 },
        uWindStrength: { value: 1.0 }
    };

    const racemeMat = new THREE.MeshStandardMaterial({
        map: getWisteriaPetalTexture(),
        alphaTest: 0.28,
        vertexColors: true,
        roughness: 0.66,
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
                float gust = sin(uTime * 1.45 + phase) * 0.082 + sin(uTime * 2.85 + phase * 1.7) * 0.030;
                float crossGust = cos(uTime * 1.18 + phase * 0.85) * 0.052;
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
    // DRAW CALL 3: Shinjuku Gyoen Crystal Dark Mirror Pond + Organic Jittered Raindrop Ripples
    // =========================================================================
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
                return fract(sin(p) * 43758.5453123);
            }

            float hash12(vec2 p) {
                return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
            }

            mat2 rot2(float a) {
                float c = cos(a);
                float s = sin(a);
                return mat2(c, -s, s, c);
            }

            // Organic jittered multi-scale stochastic raindrop ripple layer (zero uniform grid rings!)
            // Each cell changes drop position on EVERY new cycle & varies drop period, radius, and onset!
            float organicRainLayer(vec2 p, float scale, float baseSpeed, float time, float angle) {
                vec2 rp = rot2(angle) * p * scale;
                vec2 id = floor(rp);
                vec2 f = fract(rp);
                float accum = 0.0;

                for (int y = -1; y <= 1; y++) {
                    for (int x = -1; x <= 1; x++) {
                        vec2 nbr = vec2(float(x), float(y));
                        vec2 cellId = id + nbr;
                        vec2 cellSeed = hash22(cellId);

                        // Stochastic per-cell cadence so drops never pulse synchronously
                        float speed = baseSpeed * (0.76 + 0.52 * cellSeed.x);
                        float rawCycle = time * speed + cellSeed.y * 17.31;
                        float cycleIdx = floor(rawCycle);
                        float phase = fract(rawCycle);

                        // Re-randomize drop landing spot & size for every individual raindrop cycle!
                        vec2 dropRnd = hash22(cellId + vec2(cycleIdx * 19.7, cycleIdx * 37.3));
                        float activeGate = step(0.18, hash12(cellId + vec2(cycleIdx * 7.1, 3.7)));

                        vec2 dropPos = nbr + vec2(0.12, 0.12) + dropRnd * 0.76 - f;
                        float d = length(dropPos);

                        float maxR = 0.56 + 0.38 * dropRnd.x;
                        float radius = pow(phase, 0.82) * maxR;
                        float fade = (1.0 - phase) * (1.0 - phase) * smoothstep(0.0, 0.07, phase);

                        float ring1 = exp(-pow((d - radius) * 26.0, 2.0));
                        float ring2 = exp(-pow((d - radius * 0.64) * 32.0, 2.0)) * 0.50;
                        float ring3 = exp(-pow((d - radius * 0.36) * 38.0, 2.0)) * 0.24;
                        accum += (ring1 + ring2 + ring3) * fade * activeGate;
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

                // Shinjuku Gyoen crystal dark mirror pond reflecting pavilion timber, lush canopy & wisteria!
                float dapple1 = sin(vMetricXZ.x * 2.4 + vMetricXZ.y * 1.7 + sin(uTime * 0.38) * 0.35);
                float dapple2 = cos(vMetricXZ.x * 3.9 - vMetricXZ.y * 2.8 - uTime * 0.25);
                float canopyDapple = 0.5 + 0.32 * dapple1 + 0.18 * dapple2;

                vec3 deepMirror = vec3(0.025, 0.095, 0.090);
                vec3 lushCanopyRefl = vec3(0.095, 0.24, 0.165);
                vec3 pavilionShadow = vec3(0.04, 0.055, 0.055);
                float pavilionMask = smoothstep(0.25, -0.88, normPos.x) * (1.0 - smoothstep(0.35, 0.92, abs(normPos.y)));

                vec3 skyRefl = mix(vec3(0.46, 0.64, 0.70), vec3(0.36, 0.45, 0.52), clamp(uRainOpacity * 1.2, 0.0, 1.0));
                vec3 wisteriaRefl = vec3(0.56, 0.45, 0.76) * smoothstep(0.05, -0.85, normPos.x) * 0.26;

                float calmWave = sin(vMetricXZ.x * 4.2 + uTime * 0.85) * cos(vMetricXZ.y * 3.6 - uTime * 0.70) * 0.011;
                vec3 nrm = normalize(vec3(calmWave, 1.0, calmWave * 0.75));
                float fresnel = clamp(0.16 + 0.76 * pow(1.0 - max(dot(nrm, viewDir), 0.0), 3.1), 0.0, 0.90);

                vec3 baseWater = mix(deepMirror, lushCanopyRefl, canopyDapple * 0.68);
                baseWater = mix(baseWater, pavilionShadow, pavilionMask * 0.52);
                vec3 col = mix(baseWater, skyRefl + wisteriaRefl, fresnel);

                // Organic jittered multi-scale raindrop ripples (4 golden-angle rotated layers) whenever rainOpacity > 0.05
                float rainActive = smoothstep(0.05, 0.20, uRainOpacity);
                if (rainActive > 0.001) {
                    float r1 = organicRainLayer(vMetricXZ, 1.25, 0.58, uTime, 0.18);
                    float r2 = organicRainLayer(vMetricXZ + vec2(2.73, 1.41), 1.85, 0.78, uTime + 1.19, 1.27);
                    float r3 = organicRainLayer(vMetricXZ - vec2(1.62, 3.84), 2.55, 0.96, uTime + 2.63, 2.39);
                    float r4 = organicRainLayer(vMetricXZ + vec2(-3.11, 2.27), 0.92, 0.46, uTime + 4.07, 3.81);
                    float ripples = clamp(r1 * 0.52 + r2 * 0.42 + r3 * 0.34 + r4 * 0.36, 0.0, 1.45);
                    vec3 rippleSilver = vec3(0.80, 0.91, 0.96);
                    col = mix(col, rippleSilver, clamp(ripples * 0.50 * rainActive, 0.0, 0.74));
                }

                // Subtle shore shadow under mossy boulders
                col *= mix(1.0, 0.64, smoothstep(0.70, 1.0, edgeDist));

                gl_FragColor = vec4(col, 0.94 * edgeAlpha);
                #include <tonemapping_fragment>
                #include <colorspace_fragment>
            }
        `,
        transparent: true,
        depthWrite: false
    });

    const pondMesh = new THREE.Mesh(pondGeo, pondMat);
    pondMesh.name = 'WisteriaRainPond';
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
    let rainOverride = false;
    let rainBlend = 0;
    let poemIndex = 0;
    const lang = (vi, en) => (typeof window !== 'undefined' && window.TeleTermI18n?.getLanguage?.() === 'vi' ? vi : en);
    const fallbackPoems = [
        ['鳴る神の 少し響みて さし曇り 雨も降らぬか 君を留めむ', 'Sấm ngân khẽ, trời phủ mây — phải chi mưa rơi xuống để em giữ anh ở lại.', 'A faint rumble of thunder, the sky clouding — if only rain would fall to keep you here.'],
        ['鳴る神の 少し響みて 降らずとも 我は留まらむ 妹し留めば', 'Dẫu sấm khẽ vang mà mưa chẳng rơi, anh vẫn ở lại — nếu em giữ anh.', 'Though thunder rumbles faint and no rain falls, I will stay — if you ask me to.']
    ];

    const controller = {
        group: root,
        wisteriaMesh,
        pondMesh,
        center: { x: cx, y: (groundY ?? 0) + 0.24, z: cz },
        onActivityComplete: null,
        get isRaining() {
            return rainOverride;
        },
        /**
         * Item 40: Toggle gentle Garden of Words drizzle ambience at the Wisteria Pavilion.
         */
        togglePavilionRain(force) {
            rainOverride = typeof force === 'boolean' ? force : !rainOverride;
            return rainOverride;
        },
        sitAtPavilion(game = null) {
            if (!game?.player) return false;
            game.teleportPlayer?.(cx, cz - 0.35);
            game.player.position.y = (groundY ?? 0) + 0.24;
            game.player.rotation.y = 0;
            game.playPlayerEmote?.('Coffee');
            return true;
        },
        enjoyTeaAndTanka(game = null) {
            if (game?.landmarkActivities?.interact) {
                return game.landmarkActivities.interact('wisteria_tea', game);
            }
            this.sitAtPavilion(game);
            const [jp, vi, en] = fallbackPoems[poemIndex++ % fallbackPoems.length];
            game?.onToast?.(`🍵 ${jp} — ${lang(vi, en)}`, 'success');
            if (typeof this.onActivityComplete === 'function') {
                this.onActivityComplete('wisteria_tea', { stamp: 'wisteria_tea', rain: rainOverride });
            } else if (typeof window !== 'undefined') {
                window.multiplayerClient?.recordPilgrimageActivity?.('wisteria', 'wisteria_tea', {});
                window.goshuinchoModal?.recordActivity?.('wisteria_tea', { landmarkId: 'wisteria', stamp: 'wisteria_tea' });
            }
            return true;
        },
        getNearbyPrompt(playerPos) {
            if (!playerPos) return null;
            const dist = Math.hypot(playerPos.x - cx, playerPos.z - cz);
            if (dist > 3.2) return null;
            const label = lang('Thưởng Trà & Đọc Thơ Tanka', 'Sip Tea & Read Tanka');
            return {
                id: 'wisteria_tea',
                key: 'E',
                label,
                text: `[E] ${label}`,
                pos: { x: cx, y: (groundY ?? 0) + 1.4, z: cz },
                trigger: (game) => this.enjoyTeaAndTanka(game)
            };
        },
        actionAt(playerPos) {
            return this.getNearbyPrompt(playerPos);
        },
        update(delta, rainOpacity = 0, time = null) {
            const dt = Math.min(Math.max(delta || 0, 0), 0.05);
            localTime = typeof time === 'number' ? time : (localTime + dt);

            const targetRain = rainOverride ? 0.78 : 0;
            rainBlend += (targetRain - rainBlend) * Math.min(1, dt * 2.5);
            const rain = Math.max(rainBlend, Math.max(0, Math.min(1, rainOpacity || 0)));
            swayUniforms.uTime.value = localTime;
            swayUniforms.uWindStrength.value = 0.85 + rain * 0.65;

            pondUniforms.uTime.value = localTime;
            pondUniforms.uRainOpacity.value = rain;
        }
    };

    return controller;
}
