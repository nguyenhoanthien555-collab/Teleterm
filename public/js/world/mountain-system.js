import { ALPINE_CRAGS } from './landmark-layout.js';
import { buildNorthernTrail } from './northern-trail.js';
import * as THREE from 'three';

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
            ctx.beginPath();
            ctx.moveTo(points[0].x, points[0].y);
            for (let i = 1; i < points.length; i++) {
                ctx.lineTo(points[i].x, points[i].y);
            }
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

        const applyOceanOpening = (points, ridgeDetail) => {
            const ridge = [];
            for (let index = 0; index < points.length - 1; index++) {
                const start = points[index];
                const end = points[index + 1];
                const segments = Math.max(1, Math.ceil((end.x - start.x) / 12));
                for (let step = 0; step < segments; step++) {
                    const t = step / segments;
                    const x = THREE.MathUtils.lerp(start.x, end.x, t);
                    const detail = (0.64 * Math.sin(x * 0.104) + 0.36 * Math.sin(x * 0.237)) * Math.sin(t * Math.PI) * ridgeDetail;
                    const y = THREE.MathUtils.lerp(start.y, end.y, t) + detail;
                    ridge.push({ x, y: height - (height - y) * getSouthernOceanOpeningMask(x) });
                }
            }
            ridge.push({ x: width, y: height });
            return ridge;
        };

        // --- LAYER 1: Colossal Snow-Capped Alpine Massif (Dãy Núi Tuyết Hùng Vĩ) ---
        // Facing -Z at x: 1024 directly in the player's view
        const rawFarPoints = [
            { x: 0,    y: 540 },
            { x: 120,  y: 490 },
            { x: 260,  y: 420 },
            { x: 340,  y: 380 },
            { x: 420,  y: 300 },
            { x: 480,  y: 240 },  // Western High Horn Peak
            { x: 560,  y: 330 },
            { x: 680,  y: 390 },
            { x: 790,  y: 280 },  // Western Sentinel Peak
            { x: 880,  y: 340 },
            { x: 940,  y: 220 },  // West Ridge Shoulder
            { x: 980,  y: 160 },
            { x: 1024, y: 95 },   // GRAND CENTRAL SUMMIT (Mount Fuji / Northern Alps Massif)
            { x: 1068, y: 160 },
            { x: 1110, y: 220 },  // East Ridge Shoulder
            { x: 1180, y: 330 },
            { x: 1260, y: 270 },  // Eastern Sentinel Peak
            { x: 1380, y: 380 },
            { x: 1480, y: 310 },
            { x: 1568, y: 250 },  // Eastern High Horn Peak
            { x: 1628, y: 300 },
            { x: 1708, y: 380 },
            { x: 1780, y: 440 },
            { x: 1880, y: 490 },
            { x: 2048, y: 540 }
        ];
        const farPoints = applyOceanOpening(rawFarPoints, 8.5);

        const farGrad = ctx.createLinearGradient(0, 95, 0, 800);
        farGrad.addColorStop(0.0, '#607393');
        farGrad.addColorStop(0.35, '#7387a3');
        farGrad.addColorStop(0.70, '#94a9be');
        farGrad.addColorStop(1.0, '#b8cad9');
        drawMountainMassif(farPoints, farGrad);

        // Sunlit Snow Caps & Cel-Shaded Glacial Facets
        ctx.save();
        traceMassif(farPoints);
        ctx.clip();
        // Grand Central Summit Snowcap (Brilliant Stark White with Soft Sky-Blue Shadow Facets)
        ctx.beginPath();
        ctx.moveTo(880, 310);
        ctx.lineTo(950, 220);
        ctx.lineTo(980, 160);
        ctx.lineTo(1024, 95);  // High Crest
        ctx.lineTo(1068, 160);
        ctx.lineTo(1100, 220);
        ctx.lineTo(1160, 310);
        ctx.lineTo(1120, 280);
        ctx.lineTo(1080, 330);
        ctx.lineTo(1050, 290);
        ctx.lineTo(1024, 340);
        ctx.lineTo(990, 280);
        ctx.lineTo(960, 320);
        ctx.lineTo(920, 275);
        ctx.closePath();
        const snowGradC = ctx.createLinearGradient(1024, 95, 1024, 340);
        snowGradC.addColorStop(0.0, '#eaf2f6');
        snowGradC.addColorStop(0.60, '#d3e4ee');
        snowGradC.addColorStop(1.0, 'rgba(215, 235, 255, 0.35)');
        ctx.fillStyle = snowGradC;
        ctx.fill();

        // Shaded Left Snow Facet (Cel-shaded glacial couloir)
        ctx.beginPath();
        ctx.moveTo(980, 160);
        ctx.lineTo(1024, 95);
        ctx.lineTo(1024, 340);
        ctx.lineTo(990, 280);
        ctx.lineTo(960, 320);
        ctx.lineTo(950, 220);
        ctx.closePath();
        ctx.fillStyle = 'rgba(180, 210, 245, 0.42)';
        ctx.fill();

        // Western High Horn Snowcap
        ctx.beginPath();
        ctx.moveTo(410, 330);
        ctx.lineTo(480, 240);
        ctx.lineTo(540, 330);
        ctx.lineTo(500, 305);
        ctx.lineTo(480, 325);
        ctx.lineTo(450, 295);
        ctx.closePath();
        ctx.fillStyle = '#d9e5ed';
        ctx.fill();

        // Eastern High Horn Snowcap
        ctx.beginPath();
        ctx.moveTo(1510, 330);
        ctx.lineTo(1580, 250);
        ctx.lineTo(1650, 330);
        ctx.lineTo(1620, 305);
        ctx.lineTo(1580, 325);
        ctx.lineTo(1540, 295);
        ctx.closePath();
        ctx.fillStyle = '#d9e5ed';
        ctx.fill();
        ctx.restore();

        // --- LAYER 2: Rolling Indigo/Blue Mountain Ridges (Dãy Sườn Núi Lam Chiều) ---
        const rawMidPoints = [
            { x: 0,    y: 630 },
            { x: 160,  y: 560 },
            { x: 340,  y: 470 },
            { x: 440,  y: 420 },
            { x: 490,  y: 390 },
            { x: 640,  y: 470 },
            { x: 780,  y: 370 },
            { x: 920,  y: 430 },
            { x: 1024, y: 380 },  // Saddle below Grand Summit
            { x: 1140, y: 350 },
            { x: 1280, y: 420 },
            { x: 1440, y: 360 },
            { x: 1558, y: 420 },
            { x: 1658, y: 470 },
            { x: 1780, y: 530 },
            { x: 1920, y: 580 },
            { x: 2048, y: 630 }
        ];
        const midPoints = applyOceanOpening(rawMidPoints, 6.0);
        const midGrad = ctx.createLinearGradient(0, 350, 0, 850);
        midGrad.addColorStop(0.0, '#536d85');
        midGrad.addColorStop(0.5, '#6b849b');
        midGrad.addColorStop(1.0, '#9bafbd');
        drawMountainMassif(midPoints, midGrad);

        // --- LAYER 3: Verdant Forested Foothills (Đồi Thông & Rừng Bách Xanh) ---
        const rawNearPoints = [
            { x: 0,    y: 720 },
            { x: 160,  y: 660 },
            { x: 340,  y: 580 },
            { x: 440,  y: 550 },
            { x: 520,  y: 530 },
            { x: 710,  y: 570 },
            { x: 880,  y: 500 },
            { x: 1024, y: 530 },
            { x: 1160, y: 490 },
            { x: 1340, y: 540 },
            { x: 1520, y: 510 },
            { x: 1608, y: 550 },
            { x: 1708, y: 600 },
            { x: 1890, y: 670 },
            { x: 2048, y: 720 }
        ];
        const nearPoints = applyOceanOpening(rawNearPoints, 4.0);
        const nearGrad = ctx.createLinearGradient(0, 490, 0, 920);
        nearGrad.addColorStop(0.0, '#4b6e62');
        nearGrad.addColorStop(0.5, '#638475');
        nearGrad.addColorStop(1.0, '#8fa497');
        drawMountainMassif(nearPoints, nearGrad);

        // Crisp Micro Pine Tree Silhouettes along foothill ridgeline (culled in southern ocean opening)
        ctx.fillStyle = '#102e21';
        for (let i = 0; i < nearPoints.length - 1; i++) {
            const p0 = nearPoints[i];
            const p1 = nearPoints[i + 1];
            const steps = Math.max(1, Math.round((p1.x - p0.x) / 13));
            for (let s = 0; s < steps; s++) {
                const px = p0.x + (p1.x - p0.x) * (s / steps);
                const py = p0.y + (p1.y - p0.y) * (s / steps);
                if (getSouthernOceanOpeningMask(px) < 0.05) continue;
                const treeH = 7 + Math.sin(s * 3.7 + i) * 3.5;
                ctx.beginPath();
                ctx.moveTo(px - 3.5, py + 2);
                ctx.lineTo(px, py - treeH);
                ctx.lineTo(px + 3.5, py + 2);
                ctx.closePath();
                ctx.fill();
            }
        }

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

        // 16 Major Alpine Massifs along the northern ridgeline z in [-78, -44]
        ALPINE_CRAGS.forEach(c => {
            const gy = this.terrain ? this.terrain.getTerrainHeight(c.x, c.z) : 6.0;
            const granite = new THREE.DodecahedronGeometry(1, 3);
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
            granite.computeVertexNormals();
            const cragMesh = new THREE.Mesh(granite, graniteMat);
            cragMesh.position.set(c.x, gy + c.sy * 0.42, c.z);
            cragMesh.scale.set(c.sx, c.sy, c.sz);
            cragMesh.rotation.set(0.12, c.rotY, -0.08);
            cragMesh.castShadow = false; // Distant alpine mountain crags (z: -120 to -180m) do not cast dynamic shadow
            cragMesh.receiveShadow = true;
            cragMesh.matrixAutoUpdate = false;
            cragMesh.updateMatrix();
            cragGroup.add(cragMesh);

        });

        cragGroup.matrixAutoUpdate = false;
        cragGroup.updateMatrix();
        this.scene.add(cragGroup);
        this.cragsGroup = cragGroup;
    }
}

