import * as THREE from 'three';
import { HUB_DECK } from './hub-layout.js';
import { ALPINE_OVERLOOK, CAMPFIRE, CEDAR_WOODS, SUMMIT, TEA_PAVILION, MAPLE_TRAIL, RICE_BRIDGE, isOnMapleBridge, isInVillageCourt, isOnRiverBridge } from './landmark-layout.js';
import { ABURAYA_APPROACH_TRAIL } from './aburaya-layout.js';
import { ITOMORI_TRAIL, SUZUME_BRANCH_TRAIL } from './itomori-layout.js';
import { EAST_COAST_SPUR, CAUSEWAY_APPROACH_SPUR } from './umihara-layout.js';

/**
 * PATH SYSTEM — INTERCONNECTED RURAL PATH NETWORK
 * Implements Section 14 & 48 of TeleTerm Living Open World Master Spec v3.
 * Organic dirt and gravel roads guiding player and NPCs to meaningful destinations:
 * - Main Road: Developer Hub -> Village Plaza -> River Bridge -> Coastal Beach
 * - Scenic Branch: Cherry Blossom Grove -> Hilltop Viewpoint
 * - Agricultural Branch: Rice Country dikes & canal flume
 * - Alpine Summit Trail: Winding ascent to the High Mountain Pass & Overlook
 */
export class PathSystem {
    constructor(scene, terrainSystem) {
        this.scene = scene;
        this.terrainSystem = terrainSystem;
        this.pathCurve = null;
        this.branchCurves = [];
        this.trails = [];
    }

    distanceToEdge(x, z) {
        let nearest = Infinity;
        for (const segment of this.trails) {
            if (x < segment.minX || x > segment.maxX || z < segment.minZ || z > segment.maxZ) continue;
            const dx = x - segment.x;
            const dz = z - segment.z;
            const t = Math.max(0, Math.min(1, (dx * segment.dx + dz * segment.dz) / segment.lengthSq));
            nearest = Math.min(nearest, Math.hypot(dx - t * segment.dx, dz - t * segment.dz) - segment.half);
        }
        return nearest;
    }

    createMainCurve() {
        // 1. Primary Arterial Road: Connects North Village through Hub down to South Beach
        // z: -32 (Village) -> 4.2 (Hub) -> 27 (River Bridge) -> 76 (Beach Pier)
        const mainWaypoints = [
            new THREE.Vector3(0.0, 0, -32),  // Village Plaza entrance
            new THREE.Vector3(1.2, 0, -22),  // Village Square
            new THREE.Vector3(1.8, 0, -14),  // Footbridge turn-off
            new THREE.Vector3(2.4, 0, -5),   // Approaching Cafe
            new THREE.Vector3(2.8, 0, 4.2),  // Hub spawn center
            new THREE.Vector3(3.2, 0, 14),   // South of Hub
            new THREE.Vector3(3.9, 0, 20.81),// River Bridge North Abutment
            new THREE.Vector3(4.0, 0, 27.91),// River Bridge Deck Arch Center
            new THREE.Vector3(4.1, 0, 35.01),// River Bridge South Abutment
            new THREE.Vector3(5.5, 0, 45),   // Approaching coastal dunes
            new THREE.Vector3(8.3, 0, 59),   // Dry sand path
            new THREE.Vector3(10.5, 0, 64),  // Finish the bend before the beach gate
            new THREE.Vector3(10.5, 0, 65),  // Warp landing
            new THREE.Vector3(10.5, 0, 68),  // Between the gate posts
            new THREE.Vector3(10.5, 0, 74.5)   // Pier dock entrance
        ];

        const mainCurvePoints = mainWaypoints.map(pt => {
            let y = this.terrainSystem.getTerrainHeight(pt.x, pt.z) + 0.045;
            // Bridge deck waypoints follow bridge arch elevation
            if (pt.z >= 20.81 && pt.z <= 35.01) {
                const span = 35.01 - 20.81;
                const t = (pt.z - 20.81) / span;
                const archY = Math.sin(t * Math.PI) * 0.68 + 0.24;
                y = archY + 0.045;
            }
            return new THREE.Vector3(pt.x, y, pt.z);
        });

        return new THREE.CatmullRomCurve3(mainCurvePoints);
    }

    build() {
        const pathGroup = new THREE.Group();
        this.pathCurve = this.createMainCurve();

        // 2. Hilltop Overlook & Cherry Grove Branch: Curves gracefully along the western entrance of Developer Hub
        const hillWaypoints = [
            new THREE.Vector3(2.6, 0, -3.0),
            new THREE.Vector3(8.5, 0, -6.5),
            new THREE.Vector3(11.2, 0, -11.5), // West approach to Hub, directly in front of access steps with 3.0m clearance
            new THREE.Vector3(10.8, 0, -17.5), // Sweeps wide and completely clear of NW deck corner (deck at x: 15.75, z: -16.0)
            new THREE.Vector3(14.5, 0, -21.5), // Curves north of Hub deck into hillside Cherry Grove
            new THREE.Vector3(22.0, 0, -23.5),
            new THREE.Vector3(27.5, 0, -26.0),
            new THREE.Vector3(MAPLE_TRAIL[1].x, 0, MAPLE_TRAIL[1].z),
            new THREE.Vector3(31.5, 0, -35.0), // High ridge
            new THREE.Vector3(32.8, 0, ALPINE_OVERLOOK.gravelPad.z + 1.76)  // Smooth approach ending at viewing pad perimeter
        ];

        const hillCurvePoints = hillWaypoints.map(pt => {
            const y = this.terrainSystem.getTerrainHeight(pt.x, pt.z) + 0.045;
            return new THREE.Vector3(pt.x, y, pt.z);
        });
        const hillCurve = new THREE.CatmullRomCurve3(hillCurvePoints);
        this.branchCurves.push(hillCurve);

        const stairsZ = (HUB_DECK.stairs.minZ + HUB_DECK.stairs.maxZ) / 2;
        const approach = new THREE.CatmullRomCurve3([[11.1, -11.6], [12.3, -11.9], [HUB_DECK.stairs.minX + 0.08, stairsZ]]
            .map(([x, z]) => new THREE.Vector3(x, this.terrainSystem.getTerrainHeight(x, z) + 0.042, z)));
        this.branchCurves.push(approach);

        // Approach the south entrance stones, then skirt the fountain on the west.
        const bambooWaypoints = [
            new THREE.Vector3(1.2, 0, -22.0),
            new THREE.Vector3(-8.0, 0, -23.0),
            new THREE.Vector3(-17, 0, -20.65),
            new THREE.Vector3(TEA_PAVILION.x, 0, TEA_PAVILION.z + 4.5),
            new THREE.Vector3(-26.5, 0, -23.4),
            new THREE.Vector3(-26.0, 0, -28.0),
            new THREE.Vector3(-31.0, 0, -33.5),
            new THREE.Vector3(-36.0, 0, -33.7)
        ];
        const bambooCurvePoints = bambooWaypoints.map(pt => {
            const y = this.terrainSystem.getTerrainHeight(pt.x, pt.z) + 0.045;
            return new THREE.Vector3(pt.x, y, pt.z);
        });
        const bambooCurve = new THREE.CatmullRomCurve3(bambooCurvePoints);
        this.bambooCurve = bambooCurve;
        this.branchCurves.push(bambooCurve);

        // 4. Maple Valley Branch follows the dry approach to the footbridge and picnic glade.
        const mapleCurvePoints = MAPLE_TRAIL.slice(1).map(({ x, z }) => {
            const y = this.terrainSystem.getTerrainHeight(x, z) + 0.045;
            return new THREE.Vector3(x, y, z);
        });
        const mapleCurve = new THREE.CatmullRomCurve3(mapleCurvePoints);
        this.branchCurves.push(mapleCurve);

        // 5. Alpine Trail Ascent to Mountain Summit Overlook:
        const alpineWaypoints = [
            new THREE.Vector3(0.0, 0, -32.0),
            new THREE.Vector3(4.5, 0, -40.0),
            new THREE.Vector3(10.0, 0, -48.0),
            new THREE.Vector3(4.0, 0, -54.0),
            new THREE.Vector3(2.0, 0, -58.0),
            new THREE.Vector3(1.5, 0, -62.0),
            new THREE.Vector3(SUMMIT.x, 0, SUMMIT.z)
        ];
        const alpineCurvePoints = alpineWaypoints.map(pt => {
            const y = this.terrainSystem.getTerrainHeight(pt.x, pt.z) + 0.055;
            return new THREE.Vector3(pt.x, y, pt.z);
        });
        const alpineCurve = new THREE.CatmullRomCurve3(alpineCurvePoints);
        this.branchCurves.push(alpineCurve);

        // Texture: Warm sun-baked Japanese rural loam with wheel tracks & fine gravel
        const canvas = document.createElement('canvas');
        canvas.width = 512;
        canvas.height = 512;
        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#bc9d77';
        ctx.fillRect(0, 0, 512, 512);

        const rutGrad = ctx.createLinearGradient(0, 0, 512, 0);
        rutGrad.addColorStop(0.0, 'rgba(92, 111, 69, 0.68)');
        rutGrad.addColorStop(0.12, 'rgba(171, 145, 109, 0)');
        rutGrad.addColorStop(0.29, 'rgba(105, 78, 54, 0.23)');
        rutGrad.addColorStop(0.50, 'rgba(201, 176, 139, 0.34)');
        rutGrad.addColorStop(0.71, 'rgba(105, 78, 54, 0.23)');
        rutGrad.addColorStop(0.88, 'rgba(171, 145, 109, 0)');
        rutGrad.addColorStop(1.0, 'rgba(92, 111, 69, 0.68)');
        ctx.fillStyle = rutGrad;
        ctx.fillRect(0, 0, 512, 512);

        for (let i = 0; i < 430; i++) {
            ctx.fillStyle = (Math.random() > 0.45) ? 'rgba(92, 67, 45, 0.42)' : 'rgba(235, 215, 185, 0.34)';
            ctx.beginPath();
            ctx.arc(Math.random() * 512, Math.random() * 512, 0.6 + Math.random() * 2.0, 0, Math.PI * 2);
            ctx.fill();
        }

        const tex = new THREE.CanvasTexture(canvas);
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
        tex.anisotropy = 8;
        tex.colorSpace = THREE.SRGBColorSpace;

        const pathMat = new THREE.MeshStandardMaterial({
            map: tex,
            roughness: 0.92,
            metalness: 0.02,
            side: THREE.DoubleSide,
            polygonOffset: true,
            // A large slope bias draws the path over tyres and shoes at low camera angles.
            polygonOffsetFactor: -0.25,
            polygonOffsetUnits: -1
        });

        // Generate Ribbon Mesh for Main Path
        const mainMesh = this.generateRibbonMesh(this.pathCurve, 120, 2.6, pathMat);
        pathGroup.add(mainMesh);

        // Generate Ribbon Mesh for Hilltop Branch
        const hillMesh = this.generateRibbonMesh(hillCurve, 60, 2.2, pathMat);
        pathGroup.add(hillMesh);
        pathGroup.add(this.generateRibbonMesh(approach, 12, 2.12, pathMat));

        // Generate Ribbon Mesh for Bamboo Forest Branch
        const bambooMesh = this.generateRibbonMesh(bambooCurve, 45, 2.0, pathMat, true);
        pathGroup.add(bambooMesh);

        // Generate Ribbon Mesh for Maple Valley Branch
        const mapleMesh = this.generateRibbonMesh(mapleCurve, 35, 1.8, pathMat, true, 4.2);
        pathGroup.add(mapleMesh);

        // Generate Ribbon Mesh for Alpine Ascent Branch
        const alpineMesh = this.generateRibbonMesh(alpineCurve, 50, 2.0, pathMat, true);
        pathGroup.add(alpineMesh);

        const links = [
            // Walk from the shopfronts along the north edge of the square to Hanami Lane.
            [[-5.9, -26.2], [-5.9, -24.8], [-5.3, -23]],
            [[6.5, -26.4], [6.5, -24.8], [5.9, -23.6], [4.7, -23.3]],
            [[6.2, -24], [7.7, -22.3], [10.3, -20.7], [12.7, -20.3]],
            [[-26, -28], [-26.9, -34], [-26.2, -40], [CEDAR_WOODS.x, CEDAR_WOODS.z], [-25, -55], [-24, -60]],
            [[2.56, 1], [-1, 0.4], [-5, 2], [-8, RICE_BRIDGE.z], [RICE_BRIDGE.x + RICE_BRIDGE.span / 2, RICE_BRIDGE.z]],
            [[3.2, 14], [6, 15.5], [9, 15.6], [11.5, 16.55], [CAMPFIRE.x - 1.1, CAMPFIRE.z - 1.25]]
        ];
        for (const link of links) {
            const branch = new THREE.CatmullRomCurve3(link.map(([x, z]) =>
                new THREE.Vector3(x, this.terrainSystem.getTerrainHeight(x, z), z)));
            this.branchCurves.push(branch);
            const [endX, endZ] = link[link.length - 1];
            const endsAtBridge = endX === RICE_BRIDGE.x + RICE_BRIDGE.span / 2 && endZ === RICE_BRIDGE.z;
            pathGroup.add(this.generateRibbonMesh(branch, 24, 1.65, pathMat, !endsAtBridge));
        }

        // Expansion ring dirt/stone trails connecting core Valley to Aburaya, Itomori, Suzume & Umihara
        const expansionTrails = [
            { waypoints: ABURAYA_APPROACH_TRAIL, segments: 24, width: 2.0, roundEnd: false },
            { waypoints: ITOMORI_TRAIL, segments: 48, width: 2.1, roundEnd: false },
            { waypoints: SUZUME_BRANCH_TRAIL, segments: 14, width: 1.65, roundEnd: true },
            { waypoints: EAST_COAST_SPUR, segments: 40, width: 1.9, roundEnd: true },
            { waypoints: CAUSEWAY_APPROACH_SPUR, segments: 18, width: 2.0, roundEnd: false }
        ];
        for (const spec of expansionTrails) {
            const branch = new THREE.CatmullRomCurve3(spec.waypoints.map(([x, z]) =>
                new THREE.Vector3(x, this.terrainSystem.getTerrainHeight(x, z) + 0.042, z)));
            this.branchCurves.push(branch);
            pathGroup.add(this.generateRibbonMesh(branch, spec.segments, spec.width, pathMat, spec.roundEnd));
        }

        // Generate Round Level Gravel Viewing Pad before the bench
        const pad = ALPINE_OVERLOOK.gravelPad;
        const padMesh = this.buildHilltopViewingPad(pad.x, pad.z, pad.radius, pathMat);
        pathGroup.add(padMesh);

        this.scene.add(pathGroup);
    }

    buildHilltopViewingPad(padX, padZ, radius, mat) {
        const segments = 32;
        const rings = 4;
        const geo = new THREE.BufferGeometry();
        const positions = [];
        const uvs = [];
        const normals = [];
        const indices = [];

        // Center vertex
        const lift = ALPINE_OVERLOOK.gravelPad.lift;
        const centerY = this.terrainSystem.getTerrainHeight(padX, padZ) + lift;
        positions.push(padX, centerY, padZ);
        uvs.push(0.5, 0.5);
        normals.push(0, 1, 0);

        for (let r = 1; r <= rings; r++) {
            const rad = (r / rings) * radius;
            for (let s = 0; s < segments; s++) {
                const theta = (s / segments) * Math.PI * 2;
                const px = padX + Math.cos(theta) * rad;
                const pz = padZ + Math.sin(theta) * rad;
                const py = this.terrainSystem.getTerrainHeight(px, pz) + lift;
                positions.push(px, py, pz);
                uvs.push(0.5 + Math.cos(theta) * (r / rings) * 0.5, 0.5 + Math.sin(theta) * (r / rings) * 0.5);
                normals.push(0, 1, 0);
            }
        }

        // Indices for innermost ring from center
        for (let s = 0; s < segments; s++) {
            const next = (s + 1) % segments;
            indices.push(0, 1 + s, 1 + next);
        }

        // Indices for outer concentric rings
        for (let r = 1; r < rings; r++) {
            const innerStart = 1 + (r - 1) * segments;
            const outerStart = 1 + r * segments;
            for (let s = 0; s < segments; s++) {
                const next = (s + 1) % segments;
                const i0 = innerStart + s;
                const i1 = innerStart + next;
                const o0 = outerStart + s;
                const o1 = outerStart + next;
                indices.push(i0, o0, i1);
                indices.push(i1, o0, o1);
            }
        }

        geo.setIndex(indices);
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
        geo.computeVertexNormals();

        const padMesh = new THREE.Mesh(geo, mat);
        padMesh.renderOrder = 2;
        padMesh.receiveShadow = true;
        return padMesh;
    }

    generateRibbonMesh(curve, segments, width, mat, roundEnd = false, overlap = 1.35) {
        const length = curve.getLength();
        const slope = Math.abs(curve.getPoint(1).y - curve.getPoint(0).y) > 1;
        const steps = Math.max(segments, Math.ceil(length / (slope ? 0.21 : 0.4)));
        const slices = slope ? 10 : 6;
        const positions = [], uvs = [], indices = [], colors = [];
        let prev;
        for (let i = 0; i <= steps; i++) {
            const t = i / steps;
            // Fade out the green shoulder where another dirt road runs underneath.
            const junction = curve === this.pathCurve ? 0 : 1 - THREE.MathUtils.smoothstep(t * length, overlap, overlap + 1.55);
            const pt = curve.getPointAt(t);
            const tangent = curve.getTangentAt(t);
            const lateral = new THREE.Vector3(-tangent.z, 0, tangent.x).normalize();
            // Feather unpaved approaches into grass, retaining square joints at steps and bridges.
            const end = roundEnd ? Math.max(0, 1 - (1 - t) * length / width) : 0;
            const half = (width / 2 + 0.045 * Math.sin(pt.x * 3 + pt.z * 2.8))
                * Math.sqrt(1 - .99 * end * end)
                * (overlap > 2 ? .04 + .96 * THREE.MathUtils.smoothstep(t * length, 0, 1.25) : 1);
            if (prev) {
                const dx = pt.x - prev.x, dz = pt.z - prev.z;
                const pad = half + 2;
                this.trails.push({
                    x: prev.x, z: prev.z, dx, dz, lengthSq: Math.max(1e-8, dx * dx + dz * dz), half,
                    minX: Math.min(prev.x, pt.x) - pad, maxX: Math.max(prev.x, pt.x) + pad,
                    minZ: Math.min(prev.z, pt.z) - pad, maxZ: Math.max(prev.z, pt.z) + pad
                });
            }
            prev = pt;
            for (let j = 0; j <= slices; j++) {
                const u = j / slices;
                const offset = (1 - 2 * u) * half;
                const x = pt.x + lateral.x * offset, z = pt.z + lateral.z * offset;
                const b = positions.length / 3;
                positions.push(x, this.terrainSystem.getTerrainHeight(x, z) + .022 + .012 * junction - .035 * end ** 4, z);
                if (curve === this.pathCurve) {
                    const sand = THREE.MathUtils.smoothstep(z, 45, 70);
                    const edge = Math.abs(2 * u - 1) ** 5;
                    colors.push(1 + sand * (.32 + edge * 1.04), 1 + sand * (.39 + edge * .28), 1 + sand * (.52 + edge * .62));
                }
                uvs.push(.5 + (u - .5) * (1 - .5 * junction), length * t / 3.25);
                if (!i || !j) continue;
                const a = b - slices - 2;
                const cx = (x + positions[a * 3]) / 2, cz = (z + positions[a * 3 + 2]) / 2;
                if (isInVillageCourt(cx, cz) || isOnRiverBridge(cx, cz) || isOnMapleBridge(cx, cz)) continue;
                indices.push(a, b - 1, a + 1, a + 1, b - 1, b);
            }
        }
        const geo = new THREE.BufferGeometry();
        geo.setIndex(indices);
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geo.computeVertexNormals();
        if (colors.length) {
            geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
            mat = mat.clone();
            mat.vertexColors = true;
        }
        const mesh = new THREE.Mesh(geo, mat);
        mesh.receiveShadow = true;
        mesh.renderOrder = 2;
        return mesh;
    }
}
