import { ALPINE_CRAGS } from './landmark-layout.js';
import { buildNorthernTrail } from './northern-trail.js';
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * DISTANT MOUNTAIN BACKDROP & 3D ALPINE FOOTHILLS CRAGS SYSTEM (V5 MASTERWORK)
 * Authentic Japanese Anime Countryside Panoramic Vista (Shinkai / KyoAni Style)
 * Colossal Alpine Peaks, Mount Fuji Silhouette, Misty Blue Ridges,
 * and Physical 3D Midground Rock Massifs anchoring the mountain ridgeline.
 */
export class MountainSystem {
    constructor(scene, terrainSystem = null) {
        this.scene = scene;
        this.terrain = terrainSystem;
        this.mountainMesh = null;
        this.cragsGroup = null;
    }

    build() {
        const width = 2048;
        const height = 1024;
        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');

        ctx.clearRect(0, 0, width, height);

        const traceMassif = (points) => {
            if (!points.length) return;
            ctx.beginPath();
            ctx.moveTo(points[0].x, points[0].y);
            for (let i = 1; i < points.length - 1; i++) {
                const midX = (points[i].x + points[i + 1].x) * 0.5;
                const midY = (points[i].y + points[i + 1].y) * 0.5;
                ctx.quadraticCurveTo(points[i].x, points[i].y, midX, midY);
            }
            const last = points[points.length - 1];
            ctx.lineTo(last.x, last.y);
            ctx.lineTo(width, height);
            ctx.lineTo(0, height);
            ctx.closePath();
        };
        const drawMountainMassif = (points, fillStyle) => {
            traceMassif(points);
            ctx.fillStyle = fillStyle;
            ctx.fill();
        };

        // --- Gemini 4 Argon Directive: Southern Ocean Opening Mask ---
        // x in [0, 2048] where x = 0 and x = 2048 represent True South (+Z), x = 1024 is True North (-Z)
        const getSouthernOceanOpeningMask = (x) => {
            const distFromSouth = Math.min(x, width - x);
            const openRadius = 340;
            const transitionEnd = 520;
            if (distFromSouth <= openRadius) return 0.0;
            if (distFromSouth >= transitionEnd) return 1.0;
            const t = (distFromSouth - openRadius) / (transitionEnd - openRadius);
            return t * t * (3.0 - 2.0 * t);
        };

        const applyOceanOpening = (points, ridgeDetail, smoothFuji = false) => {
            const ridge = [];
            for (let index = 0; index < points.length - 1; index++) {
                const start = points[index];
                const end = points[index + 1];
                const segments = Math.max(1, Math.ceil((end.x - start.x) / 22));
                for (let step = 0; step < segments; step++) {
                    const t = step / segments;
                    const x = THREE.MathUtils.lerp(start.x, end.x, t);
                    // Preserve iconic smooth volcanic catenary flanks on Mount Fuji (x ≈ 1024)
                    const fujiCalm = smoothFuji
                        ? 1.0 - 0.88 * Math.exp(-Math.pow((x - 1024) / 145, 2))
                        : 1.0;
                    const detail = (0.68 * Math.sin(x * 0.042 + 0.6) + 0.32 * Math.sin(x * 0.091 - 0.4))
                        * Math.sin(t * Math.PI) * ridgeDetail * fujiCalm;
                    const y = THREE.MathUtils.lerp(start.y, end.y, t) + detail;
                    ridge.push({ x, y: height - (height - y) * getSouthernOceanOpeningMask(x) });
                }
            }
            ridge.push({ x: width, y: height });
            return ridge;
        };

        // Helper for soft painterly Bezier snow mantles with atmospheric alpha fade
        const drawSoftSnowMantle = (topPts, bottomPts, yTop, yBottom, stops) => {
            ctx.beginPath();
            ctx.moveTo(topPts[0].x, topPts[0].y);
            for (let i = 1; i < topPts.length - 1; i++) {
                const mx = (topPts[i].x + topPts[i + 1].x) * 0.5;
                const my = (topPts[i].y + topPts[i + 1].y) * 0.5;
                ctx.quadraticCurveTo(topPts[i].x, topPts[i].y, mx, my);
            }
            const lastTop = topPts[topPts.length - 1];
            ctx.lineTo(lastTop.x, lastTop.y);
            ctx.lineTo(bottomPts[0].x, bottomPts[0].y);
            for (let i = 1; i < bottomPts.length - 1; i++) {
                const mx = (bottomPts[i].x + bottomPts[i + 1].x) * 0.5;
                const my = (bottomPts[i].y + bottomPts[i + 1].y) * 0.5;
                ctx.quadraticCurveTo(bottomPts[i].x, bottomPts[i].y, mx, my);
            }
            const lastBot = bottomPts[bottomPts.length - 1];
            ctx.lineTo(lastBot.x, lastBot.y);
            ctx.closePath();

            const grad = ctx.createLinearGradient(0, yTop, 0, yBottom);
            for (const [stop, color] of stops) grad.addColorStop(stop, color);
            ctx.fillStyle = grad;
            ctx.fill();
        };

        // --- LAYER 1: Colossal Snow-Capped Alpine Massif & Iconic Mount Fuji Silhouette ---
        // Facing -Z at x: 1024 directly in the player's view
        const rawFarPoints = [
            { x: 0,    y: 550 },
            { x: 140,  y: 500 },
            { x: 270,  y: 432 },
            { x: 360,  y: 382 },
            { x: 430,  y: 312 },
            { x: 482,  y: 256 },  // Western High Horn Peak (rounded painterly crest)
            { x: 542,  y: 314 },
            { x: 640,  y: 388 },
            { x: 752,  y: 318 },  // Western Sentinel Ridge
            { x: 856,  y: 356 },  // Mount Fuji West Apron
            { x: 916,  y: 294 },  // Graceful Concave West Flank
            { x: 964,  y: 208 },
            { x: 996,  y: 132 },
            { x: 1013, y: 104 },  // Mount Fuji West Crater Rim
            { x: 1024, y: 108 },  // Iconic Subtle Volcanic Crown Dip
            { x: 1035, y: 104 },  // Mount Fuji East Crater Rim
            { x: 1052, y: 132 },
            { x: 1084, y: 208 },  // Graceful Concave East Flank
            { x: 1132, y: 294 },
            { x: 1192, y: 356 },  // Mount Fuji East Apron
            { x: 1292, y: 308 },  // Eastern Sentinel Ridge
            { x: 1398, y: 382 },
            { x: 1496, y: 318 },
            { x: 1564, y: 262 },  // Eastern High Horn Peak
            { x: 1626, y: 318 },
            { x: 1716, y: 392 },
            { x: 1820, y: 458 },
            { x: 1920, y: 505 },
            { x: 2048, y: 550 }
        ];
        const farPoints = applyOceanOpening(rawFarPoints, 5.2, true);

        const farGrad = ctx.createLinearGradient(0, 100, 0, 780);
        farGrad.addColorStop(0.0, '#667fa3');
        farGrad.addColorStop(0.42, '#8ba4c2');
        farGrad.addColorStop(0.80, '#b8cce0');
        farGrad.addColorStop(1.0, 'rgba(184, 204, 224, 0.92)');
        drawMountainMassif(farPoints, farGrad);

        // Soft Luminous Snowcaps & Painterly Atmospheric Contour Shading
        ctx.save();
        traceMassif(farPoints);
        ctx.clip();

        // Mount Fuji Luminous Draped Snowcap (top generously above summit so clip hugs the Bezier rim cleanly)
        drawSoftSnowMantle(
            [
                { x: 906, y: 266 }, { x: 954, y: 188 }, { x: 990, y: 112 },
                { x: 1024, y: 88 }, { x: 1058, y: 112 }, { x: 1094, y: 188 }, { x: 1142, y: 266 }
            ],
            [
                { x: 1142, y: 266 }, { x: 1110, y: 248 }, { x: 1084, y: 274 },
                { x: 1054, y: 246 }, { x: 1024, y: 278 }, { x: 994, y: 248 },
                { x: 964, y: 272 }, { x: 936, y: 248 }, { x: 906, y: 266 }
            ],
            102, 280,
            [
                [0.0,  'rgba(244, 248, 253, 0.92)'],
                [0.45, 'rgba(226, 237, 248, 0.74)'],
                [0.78, 'rgba(192, 212, 232, 0.28)'],
                [1.0,  'rgba(184, 204, 224, 0.0)']
            ]
        );

        // Gentle Atmospheric West-Slope Shadow Veil on Fuji (soft cel-watercolor depth)
        drawSoftSnowMantle(
            [
                { x: 916, y: 276 }, { x: 960, y: 192 }, { x: 992, y: 116 }, { x: 1024, y: 90 }
            ],
            [
                { x: 1024, y: 318 }, { x: 1002, y: 296 }, { x: 974, y: 308 }, { x: 916, y: 276 }
            ],
            104, 318,
            [
                [0.0,  'rgba(130, 158, 196, 0.26)'],
                [0.62, 'rgba(148, 174, 206, 0.16)'],
                [1.0,  'rgba(184, 204, 224, 0.0)']
            ]
        );

        // Western High Horn Soft Atmospheric Snowcap
        drawSoftSnowMantle(
            [
                { x: 416, y: 336 }, { x: 450, y: 276 }, { x: 482, y: 238 },
                { x: 516, y: 274 }, { x: 554, y: 336 }
            ],
            [
                { x: 554, y: 336 }, { x: 518, y: 320 }, { x: 484, y: 340 },
                { x: 450, y: 320 }, { x: 416, y: 336 }
            ],
            252, 342,
            [
                [0.0,  'rgba(232, 241, 249, 0.72)'],
                [0.55, 'rgba(205, 221, 237, 0.42)'],
                [1.0,  'rgba(184, 204, 224, 0.0)']
            ]
        );

        // Eastern High Horn Soft Atmospheric Snowcap
        drawSoftSnowMantle(
            [
                { x: 1496, y: 342 }, { x: 1532, y: 282 }, { x: 1564, y: 244 },
                { x: 1600, y: 280 }, { x: 1638, y: 342 }
            ],
            [
                { x: 1638, y: 342 }, { x: 1600, y: 326 }, { x: 1566, y: 346 },
                { x: 1532, y: 326 }, { x: 1496, y: 342 }
            ],
            258, 348,
            [
                [0.0,  'rgba(232, 241, 249, 0.72)'],
                [0.55, 'rgba(205, 221, 237, 0.42)'],
                [1.0,  'rgba(184, 204, 224, 0.0)']
            ]
        );

        // Delicate Aerial Haze Veil separating Layer 1 from Layer 2
        const farHaze = ctx.createLinearGradient(0, 390, 0, 740);
        farHaze.addColorStop(0.0, 'rgba(188, 210, 232, 0.0)');
        farHaze.addColorStop(1.0, 'rgba(188, 210, 232, 0.32)');
        ctx.fillStyle = farHaze;
        ctx.fillRect(0, 390, width, 350);
        ctx.restore();

        // --- LAYER 2: Rolling Indigo/Blue Mountain Ridges (Dãy Sườn Núi Lam Chiều) ---
        const rawMidPoints = [
            { x: 0,    y: 630 },
            { x: 160,  y: 560 },
            { x: 340,  y: 472 },
            { x: 440,  y: 424 },
            { x: 496,  y: 396 },
            { x: 640,  y: 468 },
            { x: 780,  y: 378 },
            { x: 920,  y: 432 },
            { x: 1024, y: 388 },  // Soft Saddle below Mount Fuji
            { x: 1140, y: 362 },
            { x: 1280, y: 422 },
            { x: 1440, y: 368 },
            { x: 1558, y: 424 },
            { x: 1658, y: 472 },
            { x: 1780, y: 530 },
            { x: 1920, y: 580 },
            { x: 2048, y: 630 }
        ];
        const midPoints = applyOceanOpening(rawMidPoints, 4.5);
        const midGrad = ctx.createLinearGradient(0, 355, 0, 850);
        midGrad.addColorStop(0.0, '#587490');
        midGrad.addColorStop(0.5, '#738ea8');
        midGrad.addColorStop(1.0, '#a2b8cb');
        drawMountainMassif(midPoints, midGrad);

        // --- LAYER 3: Verdant Forested Foothills & Soft Misty Cedar Treeline Ridge ---
        const rawNearPoints = [
            { x: 0,    y: 720 },
            { x: 160,  y: 660 },
            { x: 340,  y: 582 },
            { x: 440,  y: 552 },
            { x: 520,  y: 534 },
            { x: 710,  y: 568 },
            { x: 880,  y: 506 },
            { x: 1024, y: 534 },
            { x: 1160, y: 498 },
            { x: 1340, y: 542 },
            { x: 1520, y: 514 },
            { x: 1608, y: 552 },
            { x: 1708, y: 600 },
            { x: 1890, y: 670 },
            { x: 2048, y: 720 }
        ];
        const nearPoints = applyOceanOpening(rawNearPoints, 3.2);

        const sampleNearY = (x) => {
            for (let i = 0; i < nearPoints.length - 1; i++) {
                const p0 = nearPoints[i], p1 = nearPoints[i + 1];
                if (x >= p0.x && x <= p1.x) {
                    const span = Math.max(1e-4, p1.x - p0.x);
                    return THREE.MathUtils.lerp(p0.y, p1.y, (x - p0.x) / span);
                }
            }
            return height;
        };

        const buildCedarRidgePoints = (liftScale, phase) => {
            const pts = [];
            for (let x = 0; x <= width; x += 14) {
                const mask = getSouthernOceanOpeningMask(x);
                const baseY = sampleNearY(x);
                const undulation = (5.4 + 2.9 * Math.sin(x * 0.068 + phase)
                    + 1.9 * Math.cos(x * 0.142 - phase * 1.4)
                    + 1.0 * Math.sin(x * 0.24 + phase * 0.7)) * liftScale * mask;
                pts.push({ x, y: baseY - undulation });
            }
            return pts;
        };

        // Distant misty cedar crown veil softly rising behind the main forested foothill
        const backCedarPts = buildCedarRidgePoints(1.22, 0.4);
        const backCedarGrad = ctx.createLinearGradient(0, 480, 0, 880);
        backCedarGrad.addColorStop(0.0, 'rgba(54, 92, 81, 0.56)');
        backCedarGrad.addColorStop(0.52, 'rgba(84, 120, 108, 0.34)');
        backCedarGrad.addColorStop(1.0, 'rgba(143, 168, 157, 0.0)');
        drawMountainMassif(backCedarPts, backCedarGrad);

        // Foreground undulating dark-emerald cedar foothill fading seamlessly into valley mist
        const frontCedarPts = buildCedarRidgePoints(0.76, 2.1);
        const nearGrad = ctx.createLinearGradient(0, 485, 0, 920);
        nearGrad.addColorStop(0.0, '#2a5145');
        nearGrad.addColorStop(0.24, '#3e6659');
        nearGrad.addColorStop(0.60, '#5f8276');
        nearGrad.addColorStop(1.0, '#8fa89d');
        drawMountainMassif(frontCedarPts, nearGrad);

        // --- LAYER 4: Soft Horizon Valley Mist (Lớp Sương Mai Chân Núi) ---
        const mist = ctx.createLinearGradient(0, 720, 0, height);
        mist.addColorStop(0.0, 'rgba(208, 230, 248, 0)');
        mist.addColorStop(0.45, 'rgba(189, 214, 233, 0.27)');
        mist.addColorStop(1.0, 'rgba(189, 214, 233, 0.72)');
        ctx.fillStyle = mist;
        ctx.fillRect(0, 720, width, height - 720);

        // Clear Southern Ocean quadrant in Layer 4 so open ocean has 0% mist obstruction per Argon spec
        ctx.save();
        ctx.globalCompositeOperation = 'destination-out';
        for (let x = 0; x < width; x++) {
            const mask = getSouthernOceanOpeningMask(x);
            if (mask < 1.0) {
                const clearFactor = 1.0 - mask;
                ctx.fillStyle = `rgba(0, 0, 0, ${clearFactor})`;
                ctx.fillRect(x, 0, 1, height);
            }
        }
        ctx.restore();

        const tex = new THREE.CanvasTexture(canvas);
        tex.wrapS = THREE.RepeatWrapping;
        tex.colorSpace = THREE.SRGBColorSpace;

        // Panoramic Cylinder: Radius 350m, Height 146m, Position y: 43.3m (preserves exact 0.417 rad horizon angle while enclosing Itomori Caldera)
        // At rotation.y = 0, u = 0.50 directly towers in True North (-Z), and u = 0.0/1.0 is True South (+Z ocean opening)
        const cylGeo = new THREE.CylinderGeometry(350, 350, 146, 128, 1, true);

        const cylMat = new THREE.MeshBasicMaterial({
            map: tex,
            side: THREE.DoubleSide,
            transparent: true,
            alphaTest: 0.01,
            depthWrite: false,
            fog: false // Never washed out by distance fog!
        });

        this.mountainMesh = new THREE.Mesh(cylGeo, cylMat);
        this.mountainMesh.position.set(0, 43.3, 0);
        this.mountainMesh.rotation.y = 0.0;
        this.scene.add(this.mountainMesh);

        // 2. Physical 3D Midground Alpine Crags & Rock Massifs (Argon Phase 3 Spec)
        if (this.terrain) {
            this.buildMidgroundAlpineCrags();
            buildNorthernTrail(this.scene, this.terrain);
        }
    }

    updateLighting(sunElevation) {
        if (!this.mountainMesh) return;
        const day = THREE.MathUtils.smoothstep(sunElevation, -0.12, 0.23);
        this.mountainMesh.material.color.setRGB(0.36 + day * 0.64, 0.48 + day * 0.52, 0.69 + day * 0.31);
        this.mountainMesh.material.opacity = 0.68 + day * 0.19;
    }

    buildMidgroundAlpineCrags() {
        const cragGroup = new THREE.Group();
        cragGroup.name = 'AlpineMidgroundCrags';

        // Alpine Granite Cliff Material with PBR roughness and subtle moss/strata
        const graniteMat = new THREE.MeshStandardMaterial({
            color: 0xffffff,
            vertexColors: true,
            flatShading: true,
            roughness: 0.88,
            metalness: 0.05
        });

        const snow = new THREE.Color(0xe6efef);

        // 16 Major Alpine Massifs merged into 1 single draw call along the northern ridgeline z in [-78, -44]
        const cragGeos = [];
        const tmpMat = new THREE.Matrix4();
        const tmpPos = new THREE.Vector3();
        const tmpQuat = new THREE.Quaternion();
        const tmpEuler = new THREE.Euler(0.12, 0, -0.08);
        const tmpScale = new THREE.Vector3();

        ALPINE_CRAGS.forEach(c => {
            const gy = this.terrain ? this.terrain.getTerrainHeight(c.x, c.z) : 6.0;
            const granite = new THREE.DodecahedronGeometry(1, 2);
            const vertices = granite.attributes.position;
            const colors = [];
            const foot = new THREE.Color(0x53624d);
            const peak = new THREE.Color(0x999aa1);
            const color = new THREE.Color();
            for (let i = 0; i < vertices.count; i++) {
                const x = vertices.getX(i), y = vertices.getY(i), z = vertices.getZ(i);
                const strata = Math.sin(y * 27 + x * 6 + z * 3) * 0.08;
                // Vary the profile per ridge, leaving the collision footprint at the base.
                const flute = Math.sin(x * 9 + c.x) * Math.cos(z * 7 + y * 2 + c.z);
                const taper = 0.90 - y * 0.18 + strata * 0.64 + flute * 0.07;
                const altitude = y + flute * 0.09;
                vertices.setXYZ(i, x * taper, altitude, z * taper);
                color.lerpColors(foot, peak, THREE.MathUtils.smoothstep(y, -0.44, 0.85));
                color.multiplyScalar(0.9 + strata);
                // Snow follows the actual sculpted surface, including ravines.
                const snowline = Math.max(0.46, (10.3 - gy) / c.sy - 0.42);
                color.lerp(snow, THREE.MathUtils.smoothstep(altitude + strata, snowline, snowline + 0.18));
                colors.push(color.r, color.g, color.b);
            }
            granite.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
            const nonIdx = granite.index ? granite.toNonIndexed() : granite;
            if (nonIdx !== granite) granite.dispose();
            nonIdx.computeVertexNormals();
            tmpPos.set(c.x, gy + c.sy * 0.42, c.z);
            tmpEuler.set(0.12, c.rotY, -0.08);
            tmpQuat.setFromEuler(tmpEuler);
            tmpScale.set(c.sx, c.sy, c.sz);
            tmpMat.compose(tmpPos, tmpQuat, tmpScale);
            nonIdx.applyMatrix4(tmpMat);
            // Strip uv if inconsistent across geometries
            if (nonIdx.attributes.uv) nonIdx.deleteAttribute('uv');
            cragGeos.push(nonIdx);
        });

        const mergedCrags = mergeGeometries(cragGeos, false);
        for (const g of cragGeos) g.dispose();
        const cragMesh = new THREE.Mesh(mergedCrags, graniteMat);
        cragMesh.castShadow = false; // Distant alpine mountain crags (z: -120 to -180m) do not cast dynamic shadow
        cragMesh.receiveShadow = true;
        cragMesh.matrixAutoUpdate = false;
        cragMesh.updateMatrix();
        cragGroup.add(cragMesh);

        cragGroup.matrixAutoUpdate = false;
        cragGroup.updateMatrix();
        this.scene.add(cragGroup);
        this.cragsGroup = cragGroup;
    }
}

