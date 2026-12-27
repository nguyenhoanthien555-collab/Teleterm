import * as THREE from 'three';
import {
    createCraftBuilder,
    graniteMoss,
    agedCedar,
    ceramicTile,
    haloGlowTexture
} from './kumorin-craft.js';
import {
    ABURAYA_BRIDGE,
    ABURAYA_TERRACE,
    ABURAYA_FACADE_AABB,
    ABURAYA_ENTRANCE,
    ABURAYA_CHIMNEY,
    ABURAYA_STEAM_VENTS,
    ABURAYA_PIER_COLLIDERS,
    aburayaBridgeArchY,
    aburayaBridgeSlope
} from './aburaya-layout.js';

const lang = (vi, en) => (typeof window !== 'undefined' && window.TeleTermI18n?.getLanguage() === 'vi' ? vi : en);

function createNorenTexture() {
    if (typeof document === 'undefined') {
        const data = new Uint8Array([110, 26, 32, 255]);
        const tex = new THREE.DataTexture(data, 1, 1);
        tex.needsUpdate = true;
        return tex;
    }
    const canvas = document.createElement('canvas');
    canvas.width = 512;
    canvas.height = 256;
    const ctx = canvas.getContext('2d');
    ctx.clearRect(0, 0, 512, 256);

    // 3 split noren curtain panels with subtle vertical seam gaps
    const panels = [
        { x: 10, w: 152 },
        { x: 180, w: 152 },
        { x: 350, w: 152 }
    ];

    for (const [idx, p] of panels.entries()) {
        const grad = ctx.createLinearGradient(0, 0, 0, 256);
        grad.addColorStop(0, idx === 1 ? '#7d1820' : '#212b46');
        grad.addColorStop(0.75, idx === 1 ? '#5e1118' : '#172038');
        grad.addColorStop(1, idx === 1 ? '#450d13' : '#11182b');
        ctx.fillStyle = grad;
        ctx.fillRect(p.x, 8, p.w, 240);

        // Woven indigo-linen horizontal grain & gold trim bands
        ctx.fillStyle = 'rgba(245, 224, 178, 0.08)';
        for (let y = 16; y < 244; y += 6) {
            ctx.fillRect(p.x, y, p.w, 1.5);
        }
        ctx.strokeStyle = '#dfb568';
        ctx.lineWidth = 4;
        ctx.strokeRect(p.x + 8, 16, p.w - 16, 224);

        // Top hanging loops
        ctx.fillStyle = '#2d1c16';
        ctx.fillRect(p.x + 18, 0, 24, 14);
        ctx.fillRect(p.x + p.w - 42, 0, 24, 14);
    }

    // Center circular emblem + bold "湯" (Hot Bath) calligraphy
    ctx.strokeStyle = '#f8e6bd';
    ctx.lineWidth = 7;
    ctx.beginPath();
    ctx.arc(256, 128, 58, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = '#fff3d2';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = 'bold 84px "Yu Mincho", "Hiragino Mincho ProN", Georgia, serif';
    ctx.fillText('湯', 256, 132);

    // Side panel subtle wave crest marks
    ctx.strokeStyle = 'rgba(244, 214, 152, 0.72)';
    ctx.lineWidth = 4;
    for (const cx of [86, 426]) {
        for (let r = 18; r <= 38; r += 10) {
            ctx.beginPath();
            ctx.arc(cx, 154, r, Math.PI * 1.12, Math.PI * 1.88);
            ctx.stroke();
        }
        ctx.beginPath();
        ctx.arc(cx, 92, 16, 0, Math.PI * 2);
        ctx.stroke();
    }

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
}

/**
 * SPIRITED AWAY — ABURAYA RED BRIDGE & 3-TIER BATHHOUSE SANCTUARY
 *
 * Draw-call budget: <= 8 draw calls total:
 *  1. AburayaTimber_Solid  (Red bridge deck/balustrades + 3-tier bathhouse timber/colonnade)
 *  2. AburayaTimber_Light  (Glowing kumiko windows, red bridge lanterns, toro fireboxes)
 *  3. AburayaTimber_Halos  (Warm additive lantern glow halos)
 *  4. AburayaStone_Solid   (Gorge piers, steaming stone terrace, balustrades, 6 toro, 33m chimney)
 *  5. AburayaRoofs_Solid   (Karahafu hood + Tier 1/2/3 curved u^4 oxidized jade-green tiled roofs)
 *  6. AburayaNoren         ("湯" crimson/indigo canvas-textured entrance curtain)
 *  7. AburayaCreek         (Shimmering steaming creek ribbon at y = 2.95m)
 *  8. AburayaSteam         (Soft radial-alpha rising steam plumes: terrace vents + chimney + creek)
 */
export class AburayaSystem {
    constructor(scene, collisionSystem = null, options = {}) {
        this.scene = scene;
        this.collisionSystem = collisionSystem;
        this.onToast = options.onToast || null;

        this.group = new THREE.Group();
        this.group.name = 'AburayaSanctuary';
        this.center = new THREE.Vector3(-84.0, 6.5, -46.0);

        this.elapsed = 0;
        this._nextAdmireAt = 0;
        this._collidersRegistered = false;

        this.haloPoints = null;
        this.norenMesh = null;
        this.creekMaterial = null;
        this.waterfallMaterial = null;
        this.timberLightMesh = null;
        this.steamPoints = null;
        this.steamMaterial = null;
        this.steamData = null;

        this.build();
        if (this.scene) {
            this.scene.add(this.group);
        }
        if (this.collisionSystem) {
            this.registerColliders(this.collisionSystem);
        }
    }

    registerColliders(collisionSystem) {
        if (this._collidersRegistered || !collisionSystem || !Array.isArray(collisionSystem.obstacles)) {
            return;
        }
        this._collidersRegistered = true;

        // Solid Bathhouse Facade AABB (obstacles ONLY — never touch collisionSystem.buildings!)
        collisionSystem.obstacles.push({ ...ABURAYA_FACADE_AABB });

        // Gorge stone pier cutwaters (strictly outside bridge deck Z-corridor [-48.1, -43.9])
        for (const pier of ABURAYA_PIER_COLLIDERS) {
            collisionSystem.obstacles.push({ ...pier });
        }

        // Stone steam vent curbs on the terrace flanks
        for (const vent of ABURAYA_STEAM_VENTS) {
            collisionSystem.obstacles.push({
                minX: vent.x - vent.halfW,
                maxX: vent.x + vent.halfW,
                minZ: vent.z - vent.halfD,
                maxZ: vent.z + vent.halfD
            });
        }
    }

    build() {
        const timber = createCraftBuilder(this.group, agedCedar(), {
            roughness: 0.46,
            metalness: 0.08,
            uvScale: 1.8,
            normalScale: 0.56,
            name: 'AburayaTimber',
            cameraSolid: true,
            haloColor: 0xff8c42,
            haloSize: 2.4,
            haloOpacity: 0.44
        });

        const stone = createCraftBuilder(this.group, graniteMoss(), {
            roughness: 0.88,
            metalness: 0.02,
            uvScale: 2.3,
            normalScale: 0.92,
            name: 'AburayaStone',
            cameraSolid: true
        });

        const roofs = createCraftBuilder(this.group, ceramicTile(), {
            roughness: 0.48,
            metalness: 0.12,
            uvScale: 1.4,
            normalScale: 0.94,
            name: 'AburayaRoofs',
            cameraSolid: true
        });

        this.buildRedBridge(timber, stone);
        this.buildLanternAlley(timber, stone, roofs);
        this.buildSteamingTerrace(timber, stone);
        this.buildBathhouseFacade(timber, stone, roofs);

        const timberResult = timber.finish();
        this.haloPoints = timberResult.haloPoints;
        this.timberLightMesh = timberResult.lightMesh;
        stone.finish();
        roofs.finish();

        this.buildNorenCurtain();
        this.buildSteamingCreek();
        this.buildGorgeWaterfall(stone);
        this.buildSteamPlumes();
    }

    /**
     * 1. Cau Do Aburaya: 26m Arched Vermilion Bridge (x: -80..-54, z: -48.1..-43.9)
     * Matches aburayaBridgeArchY(x) with zero gap/floating!
     */
    buildRedBridge(timber, stone) {
        const { minX, maxX, z: cz, width } = ABURAYA_BRIDGE;
        const vermilion = 0xb5241c;
        const deepLacquer = 0x861a15;
        const brightVermilion = 0xc92c22;
        const darkCedar = 0x381d17;
        const brass = 0xd9aa50;
        const iron = 0x26292d;
        const slate = 0x454a4c;
        const granite = 0x767a72;
        const mossStone = 0x5c6d48;

        // Arched deck planks + longitudinal stringers (26 segments, exact arch follow)
        const segs = 26;
        const stepX = (maxX - minX) / segs;
        for (let i = 0; i < segs; i++) {
            const x0 = minX + i * stepX;
            const x1 = x0 + stepX;
            const xm = (x0 + x1) * 0.5;
            const y0 = aburayaBridgeArchY(x0);
            const y1 = aburayaBridgeArchY(x1);
            const ym = (y0 + y1) * 0.5;
            const pitch = Math.atan2(y1 - y0, stepX);
            const segLen = Math.hypot(stepX, y1 - y0) + 0.03;

            // Lacquered deck planks (top surface sits cleanly at ym)
            timber.box(i % 2 ? vermilion : deepLacquer, segLen, 0.16, width - 0.12, xm, ym - 0.08, cz, 0, 0, pitch);
            // Outer dark timber curb beams
            for (const s of [-1, 1]) {
                const edgeZ = cz + s * (width * 0.5 - 0.14);
                timber.box(darkCedar, segLen, 0.34, 0.24, xm, ym - 0.14, edgeZ, 0, 0, pitch);
                // Multi-bar vermilion balustrades along the arch
                timber.box(brightVermilion, segLen + 0.02, 0.10, 0.14, xm, ym + 1.04, edgeZ, 0, 0, pitch);
                timber.box(vermilion, segLen + 0.02, 0.075, 0.09, xm, ym + 0.62, edgeZ, 0, 0, pitch);
                timber.box(deepLacquer, segLen + 0.02, 0.08, 0.11, xm, ym + 0.20, edgeZ, 0, 0, pitch);
            }
            // Underneath structural crossbeam every 2m
            if (i % 2 === 0) {
                timber.box(darkCedar, 0.24, 0.28, width + 0.34, xm, ym - 0.34, cz, 0, 0, pitch);
            }
        }

        // 14 sculpted vermilion posts per side with golden brass giboshi finials
        const postCount = 14;
        const lanternIndices = new Set([2, 5, 8, 11]);
        for (let i = 0; i < postCount; i++) {
            const t = i / (postCount - 1);
            const px = minX + t * (maxX - minX);
            const py = aburayaBridgeArchY(px);
            const isEnd = i === 0 || i === postCount - 1;
            const isLantern = lanternIndices.has(i);
            const postH = isEnd ? 1.48 : (isLantern ? 2.48 : 1.24);

            for (const s of [-1, 1]) {
                const pz = cz + s * (width * 0.5 - 0.16);
                // Base collar + main post
                timber.box(darkCedar, 0.22, 0.18, 0.22, px, py + 0.09, pz);
                timber.box(vermilion, 0.16, postH, 0.16, px, py + postH * 0.5, pz);
                timber.box(brass, 0.19, 0.06, 0.19, px, py + 1.04, pz);

                if (isLantern) {
                    // Tall lantern post cap + curved iron bracket + glowing red paper lantern (8 total)
                    timber.box(iron, 0.22, 0.08, 0.22, px, py + postH + 0.02, pz);
                    timber.column(brass, 0.04, 0.085, 0.18, px, py + postH + 0.14, pz, 8);
                    const armZ = pz - s * 0.26;
                    timber.box(iron, 0.06, 0.06, 0.44, px, py + postH - 0.10, pz - s * 0.14);
                    timber.lantern(px, py + postH - 0.12, armZ, {
                        style: 'hanging',
                        scale: 0.72,
                        glowColor: 0xff6b3d,
                        addHalo: true
                    });
                } else {
                    // Classic sculpted brass giboshi onion finial on top of every bridge post
                    const capY = py + postH;
                    timber.column(iron, 0.095, 0.105, 0.06, px, capY + 0.03, pz, 10);
                    timber.column(brass, 0.11, 0.085, 0.10, px, capY + 0.11, pz, 10);
                    timber.column(brass, 0.055, 0.11, 0.11, px, capY + 0.21, pz, 10);
                    timber.column(brass, 0.015, 0.045, 0.09, px, capY + 0.30, pz, 8);
                }
            }
        }

        // Intermediate decorative vertical lattice balusters between posts
        for (let i = 0; i < postCount - 1; i++) {
            const x0 = minX + (i / (postCount - 1)) * (maxX - minX);
            const x1 = minX + ((i + 1) / (postCount - 1)) * (maxX - minX);
            for (const frac of [0.33, 0.67]) {
                const bx = x0 + (x1 - x0) * frac;
                const by = aburayaBridgeArchY(bx);
                for (const s of [-1, 1]) {
                    const bz = cz + s * (width * 0.5 - 0.16);
                    timber.box(deepLacquer, 0.055, 0.80, 0.055, bx, by + 0.62, bz);
                }
            }
        }

        // Weathered stone gorge piers extending cleanly down into the creek bed (y = 2.0m < 2.6m)
        const creekFloor = 1.95;
        for (const px of [-74.5, -67.0, -59.5]) {
            const deckY = aburayaBridgeArchY(px) - 0.24;
            const pierH = deckY - creekFloor;
            // Core stone pier shaft + broader mossy cutwater base + capital beam
            stone.box(granite, 1.35, pierH, width + 0.55, px, creekFloor + pierH * 0.5, cz);
            stone.box(slate, 1.72, 1.35, width + 1.55, px, creekFloor + 0.68, cz);
            stone.box(mossStone, 1.58, 0.26, width + 1.15, px, creekFloor + 1.48, cz);
            stone.box(slate, 1.62, 0.32, width + 0.85, px, deckY - 0.14, cz);
            // Cutwater prows on upstream/downstream faces
            for (const s of [-1, 1]) {
                stone.column(granite, 0.56, 0.72, pierH * 0.72, px, creekFloor + pierH * 0.36, cz + s * (width * 0.5 + 0.42), 6);
            }
        }

        // Solid stone abutments at both ends (west terrace edge x = -80, east bank x = -54)
        stone.box(granite, 1.9, 4.7, width + 1.4, minX - 0.55, ABURAYA_BRIDGE.westY - 2.38, cz);
        stone.box(slate, 2.1, 0.35, width + 1.6, minX - 0.55, ABURAYA_BRIDGE.westY - 0.18, cz);
        stone.box(granite, 2.2, 4.4, width + 1.5, maxX + 0.65, ABURAYA_BRIDGE.eastY - 2.22, cz);
        stone.box(slate, 2.4, 0.34, width + 1.7, maxX + 0.65, ABURAYA_BRIDGE.eastY - 0.17, cz);
    }

    /**
     * 2. Steaming Stone Terrace (x: -94..-80, z: -58..-34, y: 6.50m)
     */
    buildSteamingTerrace(timber, stone) {
        const { minX, maxX, minZ, maxZ, y } = ABURAYA_TERRACE;
        const w = maxX - minX;
        const d = maxZ - minZ;
        const cx = (minX + maxX) * 0.5;
        const cz = (minZ + maxZ) * 0.5;

        const slate = 0x454a4d;
        const flagstone = 0x73776f;
        const warmFlag = 0x82847b;
        const mossCurb = 0x566944;
        const glow = 0xffbe62;

        // Solid granite retaining foundation (top flush at y = 6.50)
        stone.box(slate, w + 0.6, 4.6, d + 0.6, cx, y - 2.32, cz);
        stone.box(flagstone, w + 0.1, 0.20, d + 0.1, cx, y - 0.10, cz);

        // Decorative central approach flagstone runner (top at y + 0.025m -> zero z-fighting!)
        for (let i = 0; i < 7; i++) {
            const sx = maxX - 1.0 - i * 1.92;
            stone.box(i % 2 ? warmFlag : 0x6b7068, 1.76, 0.05, 4.15, sx, y, -46.0);
        }
        // Subtle border kerb stones around the terrace perimeter
        stone.box(mossCurb, w + 0.35, 0.14, 0.42, cx, y + 0.04, minZ + 0.16);
        stone.box(mossCurb, w + 0.35, 0.14, 0.42, cx, y + 0.04, maxZ - 0.16);

        // Stone perimeter balustrades (North, South, and East flanks leaving bridge opening clear!)
        const addStoneRailSpan = (x0, z0, x1, z1, posts) => {
            const dx = x1 - x0;
            const dz = z1 - z0;
            const len = Math.hypot(dx, dz);
            const ry = Math.atan2(dx, dz);
            const mx = (x0 + x1) * 0.5;
            const mz = (z0 + z1) * 0.5;
            // Lower curb + mid rail + carved top coping
            stone.box(slate, 0.24, 0.22, len, mx, y + 0.11, mz, 0, ry);
            stone.box(flagstone, 0.18, 0.14, len, mx, y + 0.52, mz, 0, ry);
            stone.box(slate, 0.28, 0.13, len + 0.08, mx, y + 0.92, mz, 0, ry);
            for (let i = 0; i <= posts; i++) {
                const t = i / posts;
                const px = x0 + dx * t;
                const pz = z0 + dz * t;
                stone.box(flagstone, 0.32, 1.06, 0.32, px, y + 0.53, pz);
                stone.box(slate, 0.38, 0.10, 0.38, px, y + 1.08, pz);
            }
        };

        // North edge (z = -57.82) & South edge (z = -34.18)
        addStoneRailSpan(minX + 0.2, minZ + 0.18, maxX - 0.18, minZ + 0.18, 5);
        addStoneRailSpan(minX + 0.2, maxZ - 0.18, maxX - 0.18, maxZ - 0.18, 5);
        // East edge split cleanly around bridge opening [-48.1, -43.9]
        addStoneRailSpan(maxX - 0.18, minZ + 0.18, maxX - 0.18, ABURAYA_BRIDGE.minZ - 0.12, 3);
        addStoneRailSpan(maxX - 0.18, ABURAYA_BRIDGE.maxZ + 0.12, maxX - 0.18, maxZ - 0.18, 3);

        // 6 carved stone toro lanterns (carved stone in `stone` batch; glowing fireboxes + halos in `timber` batch -> 0 extra draw calls!)
        const toroSpots = [
            [-80.8, -49.1],
            [-80.8, -42.9],
            [-81.1, -56.6],
            [-81.1, -35.4],
            [-91.9, -49.8],
            [-91.9, -42.2]
        ];
        for (const [tx, tz] of toroSpots) {
            const s = 0.95;
            stone.column(slate, 0.44 * s, 0.54 * s, 0.24 * s, tx, y + 0.12 * s, tz, 8);
            stone.column(flagstone, 0.20 * s, 0.26 * s, 0.86 * s, tx, y + 0.62 * s, tz, 8);
            stone.column(flagstone, 0.48 * s, 0.22 * s, 0.18 * s, tx, y + 1.12 * s, tz, 8);
            stone.box(slate, 0.78 * s, 0.09 * s, 0.78 * s, tx, y + 1.24 * s, tz);
            for (const i of [-1, 1]) {
                for (const j of [-1, 1]) {
                    stone.box(slate, 0.08 * s, 0.54 * s, 0.08 * s, tx + i * 0.26 * s, y + 1.53 * s, tz + j * 0.26 * s);
                }
            }
            stone.column(slate, 0.62 * s, 0.68 * s, 0.11 * s, tx, y + 1.82 * s, tz, 8);
            stone.column(mossCurb, 0.12 * s, 0.65 * s, 0.34 * s, tx, y + 2.04 * s, tz, 8);
            stone.column(0xc89b4e, 0.05 * s, 0.13 * s, 0.16 * s, tx, y + 2.28 * s, tz, 8);
            // Glowing amber firebox & additive halo routed into `timber` batch
            timber.box(glow, 0.48 * s, 0.48 * s, 0.48 * s, tx, y + 1.53 * s, tz, 0, 0, 0, true);
            timber.halos.push(tx, y + 1.56 * s, tz);
        }

        // 2 carved volcanic stone steam vent basins on the terrace flanks
        for (const vent of ABURAYA_STEAM_VENTS) {
            stone.box(slate, 1.52, 0.34, 1.52, vent.x, y + 0.17, vent.z);
            stone.box(0x2a2f30, 1.10, 0.36, 1.10, vent.x, y + 0.18, vent.z);
            for (let k = -2; k <= 2; k++) {
                timber.box(0x4b3126, 1.12, 0.06, 0.09, vent.x, y + 0.35, vent.z + k * 0.21);
            }
        }
    }

    /**
     * 3. Monumental 3-Tier Aburaya Bathhouse Facade (x: -116..-94, z: -66..-26, y: 6.5..31.0m)
     * + Boiler Chimney at (-112, -62, y: 33.0m)
     */
    buildBathhouseFacade(timber, stone, roofs) {
        const baseY = ABURAYA_TERRACE.y; // 6.50
        const cz = -46.0;

        const crimson = 0xa8211b;
        const brightCrimson = 0xc42a20;
        const deepCrimson = 0x7a1713;
        const darkTimber = 0x261714;
        const walnut = 0x452921;
        const plaster = 0xebd7b2;
        const brass = 0xd9aa50;
        const goldTrim = 0xe3b85b;
        const jadeTile = 0x335a50;
        const jadeRidge = 0x223b35;
        const slate = 0x43484b;
        const brick = 0x5e3c35;
        const darkBrick = 0x49312d;
        const iron = 0x25282c;

        // Heavy granite foundation plinth under entire bathhouse
        stone.box(slate, 22.4, 3.2, 40.4, -105.0, baseY - 1.1, cz);
        stone.box(0x6d7169, 22.6, 0.45, 40.6, -105.0, baseY + 0.22, cz);

        // ============================================================
        // TIER 1 (y: 6.5..13.5m): Crimson Colonnade, Karahafu Hood & Glowing Foyer
        // ============================================================
        const t1Bottom = baseY + 0.35; // 6.85
        const t1Top = 13.5;
        const t1H = t1Top - t1Bottom; // 6.65
        const t1MidY = t1Bottom + t1H * 0.5;

        // Main Tier 1 dark timber core mass (x: -115.6..-95.8, z: -65.2..-26.8)
        timber.box(darkTimber, 19.6, t1H, 38.4, -105.7, t1MidY, cz);
        // Plaster upper frieze wrapping Tier 1
        timber.box(plaster, 19.8, 1.35, 38.6, -105.7, t1Top - 0.72, cz);

        // Grand crimson colonnade along the East facade (x = -94.55)
        const colZ = [-63.5, -59.5, -55.5, -51.5, -49.2, -42.8, -40.5, -36.5, -32.5, -28.5];
        for (const pz of colZ) {
            stone.column(slate, 0.42, 0.48, 0.48, -94.55, baseY + 0.24, pz, 10);
            timber.column(crimson, 0.29, 0.33, t1H - 0.15, -94.55, t1MidY, pz, 12);
            // Brass post collars (bottom, mid, capital)
            timber.column(brass, 0.36, 0.36, 0.22, -94.55, baseY + 0.62, pz, 12);
            timber.column(brass, 0.34, 0.34, 0.16, -94.55, t1Top - 1.25, pz, 12);
            timber.box(walnut, 0.84, 0.28, 0.84, -94.55, t1Top - 0.28, pz);
            timber.box(goldTrim, 0.94, 0.12, 0.94, -94.55, t1Top - 0.08, pz);
        }
        // Colonnade header beam & stepped tokyo bracket frieze
        timber.box(crimson, 0.72, 0.55, 38.8, -94.55, t1Top - 0.45, cz);
        timber.box(goldTrim, 0.92, 0.16, 39.2, -94.45, t1Top - 0.10, cz);
        // Entrance "湯" noren archway crossbar & flank pillars at (-93.95, -46.0)
        for (const s of [-1, 1]) {
            timber.column(brightCrimson, 0.24, 0.26, 4.1, -93.95, baseY + 2.05, cz + s * 2.55, 10);
            timber.column(brass, 0.29, 0.29, 0.16, -93.95, baseY + 0.52, cz + s * 2.55, 10);
            timber.column(brass, 0.29, 0.29, 0.16, -93.95, baseY + 3.62, cz + s * 2.55, 10);
        }
        timber.box(deepCrimson, 0.38, 0.32, 6.2, -93.95, baseY + 4.08, cz);
        timber.box(walnut, 0.14, 0.14, 5.2, -93.92, baseY + 3.66, cz);

        // Recessed glowing shoji grand foyer entrance at (-95.8, -46.0)
        // Brighter warm golden interior hall glow recessed behind the "湯" noren curtain to visibly invite entry
        timber.kumikoWindow(-95.8, baseY + 2.75, cz, 5.4, 4.4, {
            frameColor: walnut,
            glowColor: 0xffdf8e,
            cols: 8,
            rows: 5,
            ry: Math.PI * 0.5,
            depth: 0.22,
            addHalo: true
        });
        // Warm golden interior doorway threshold glow & recessed floor light spill right behind the noren
        timber.box(0xffd780, 0.08, 3.35, 4.45, -95.25, baseY + 1.72, cz, 0, 0, 0, true);
        timber.box(0xffc968, 1.85, 0.04, 4.35, -94.45, baseY + 0.03, cz, 0, 0, 0, true);
        timber.halos.push(-94.15, baseY + 1.95, cz);
        timber.halos.push(-94.15, baseY + 2.95, cz - 1.25);
        timber.halos.push(-94.15, baseY + 2.95, cz + 1.25);
        // Flanking Tier 1 glowing amber bathhouse windows on East facade
        for (const wz of [-61.5, -57.5, -53.5, -38.5, -34.5, -30.5]) {
            timber.kumikoWindow(-95.8, baseY + 3.15, wz, 3.1, 2.9, {
                frameColor: darkTimber,
                glowColor: 0xffb754,
                cols: 5,
                rows: 4,
                ry: Math.PI * 0.5,
                depth: 0.18,
                addHalo: false
            });
        }
        // North & South wing Tier 1 glowing windows
        for (const s of [-1, 1]) {
            const sideZ = cz + s * 19.25;
            const ry = s > 0 ? 0 : Math.PI;
            for (const wx of [-99.5, -104.5, -109.5]) {
                timber.kumikoWindow(wx, baseY + 3.15, sideZ, 3.4, 2.7, {
                    frameColor: walnut,
                    glowColor: 0xffb34e,
                    cols: 5,
                    rows: 4,
                    ry,
                    depth: 0.18,
                    addHalo: false
                });
            }
        }
        // Entrance flank hanging lanterns
        for (const lz of [-48.6, -43.4]) {
            timber.lantern(-93.75, baseY + 3.92, lz, {
                style: 'hanging',
                scale: 0.85,
                glowColor: 0xff7040,
                addHalo: true
            });
        }

        // Grand curved Karahafu entrance hood (jade-green ceramicTile with golden ridge & undulating arch)
        const hoodCourses = 7;
        for (let k = 0; k < hoodCourses; k++) {
            const u = k / (hoodCourses - 1);
            const hw = 8.4 - u * 1.4;
            const hd = 3.8;
            const hoodGeo = new THREE.BoxGeometry(hd, 0.24, hw, 1, 1, 18);
            const pos = hoodGeo.attributes.position;
            for (let i = 0; i < pos.count; i++) {
                const zn = pos.getZ(i) / (hw * 0.5); // -1..1
                // Classic Karahafu bell-curve arch + upturned eaves
                const bell = Math.cos(zn * Math.PI * 0.5);
                const archLift = 1.45 * bell * bell + 0.34 * Math.pow(zn, 4);
                pos.setY(i, pos.getY(i) + archLift);
            }
            hoodGeo.computeVertexNormals();
            roofs.put(hoodGeo, k % 2 ? 0x2c4f46 : jadeTile, -93.8 + (1 - u) * 0.45, 11.8 + u * 0.42, cz);
        }
        // Golden karahafu front bargeboard crest & finial
        roofs.box(goldTrim, 0.24, 0.48, 0.85, -91.85, 13.78, cz);
        roofs.column(goldTrim, 0.08, 0.22, 0.58, -92.15, 14.18, cz, 8);

        // Tier 1 oxidized jade-green wide eave skirt wrapping the north/south wings
        roofs.curvedRoof(jadeTile, 42.6, 1.95, 24.4, -105.0, t1Top - 0.15, cz, {
            flare: 0.72,
            tiers: 1,
            ry: Math.PI * 0.5,
            ridgeColor: jadeRidge,
            trimColor: goldTrim
        });

        // ============================================================
        // TIER 2 (y: 13.5..21.5m): Cantilevered Crimson Balconies + Glowing Kumiko Row + Jade Eaves
        // ============================================================
        const t2Bottom = 13.9;
        const t2Top = 21.5;
        const t2H = t2Top - t2Bottom; // 7.6
        const t2MidY = t2Bottom + t2H * 0.5;

        // Tier 2 main timber mass (x: -114.6..-96.6, z: -63.4..-28.6)
        timber.box(darkTimber, 18.0, t2H, 34.8, -105.6, t2MidY, cz);
        timber.box(plaster, 18.2, 1.55, 35.0, -105.6, t2Top - 0.88, cz);
        // Crimson gallery pillars & horizontal transoms along East facade (x = -95.2)
        for (let i = 0; i <= 8; i++) {
            const pz = -62.4 + i * 4.1;
            timber.box(crimson, 0.38, t2H, 0.38, -95.2, t2MidY, pz);
            timber.box(brass, 0.45, 0.16, 0.45, -95.2, t2Top - 1.15, pz);
            // Cantilevered wooden corbel brackets supporting balcony
            timber.box(walnut, 2.35, 0.32, 0.28, -95.4, t2Bottom + 0.52, pz);
        }
        // Cantilevered vermilion balcony deck + golden balustrade rail projecting to x = -94.15
        timber.box(deepCrimson, 2.45, 0.28, 35.8, -95.25, t2Bottom + 0.82, cz);
        timber.box(brightCrimson, 0.18, 0.16, 36.0, -94.12, t2Bottom + 2.02, cz);
        timber.box(crimson, 0.14, 0.12, 36.0, -94.12, t2Bottom + 1.48, cz);
        timber.box(goldTrim, 0.22, 0.10, 36.2, -94.10, t2Bottom + 0.96, cz);
        for (let i = 0; i <= 32; i++) {
            const bz = -63.4 + (i / 32) * 34.8;
            const isMajor = i % 4 === 0;
            timber.box(isMajor ? brightCrimson : deepCrimson, isMajor ? 0.18 : 0.08, isMajor ? 1.24 : 1.06, isMajor ? 0.18 : 0.08, -94.12, t2Bottom + 1.48, bz);
            if (isMajor) {
                timber.column(goldTrim, 0.06, 0.11, 0.18, -94.12, t2Bottom + 2.18, bz, 8);
            }
        }
        // Side balcony returns (North & South faces)
        for (const s of [-1, 1]) {
            const bz = cz + s * 17.9;
            timber.box(deepCrimson, 18.8, 0.28, 1.85, -105.4, t2Bottom + 0.82, bz);
            timber.box(brightCrimson, 19.0, 0.16, 0.18, -105.4, t2Bottom + 2.02, cz + s * 18.7);
            timber.box(crimson, 19.0, 0.12, 0.14, -105.4, t2Bottom + 1.48, cz + s * 18.7);
        }

        // Long row of 8 glowing amber kumikoWindow shoji bays across Tier 2 East facade
        const t2Glows = [0xffbc58, 0xffcc6e, 0xffae4a, 0xffc662, 0xffcf72, 0xffb852, 0xffca68, 0xffb24c];
        for (let i = 0; i < 8; i++) {
            const wz = -60.35 + i * 4.1;
            timber.kumikoWindow(-96.55, t2Bottom + 3.75, wz, 3.35, 3.65, {
                frameColor: walnut,
                glowColor: t2Glows[i],
                cols: 6,
                rows: 4,
                ry: Math.PI * 0.5,
                depth: 0.22,
                addHalo: i === 1 || i === 3 || i === 4 || i === 6
            });
        }
        // Tier 2 North & South glowing kumiko windows
        for (const s of [-1, 1]) {
            const sideZ = cz + s * 17.45;
            const ry = s > 0 ? 0 : Math.PI;
            for (const wx of [-99.5, -104.5, -109.5]) {
                timber.kumikoWindow(wx, t2Bottom + 3.75, sideZ, 3.5, 3.3, {
                    frameColor: walnut,
                    glowColor: 0xffbe5a,
                    cols: 5,
                    rows: 4,
                    ry,
                    depth: 0.20,
                    addHalo: false
                });
            }
        }
        // Hanging lanterns under Tier 2 upper gallery cornice
        for (const lz of [-58.3, -50.1, -41.9, -33.7]) {
            timber.lantern(-94.35, t2Top - 0.65, lz, {
                style: 'hanging',
                scale: 0.80,
                glowColor: 0xff8244,
                addHalo: true
            });
        }
        // Tier 2 upper crimson eave cornice
        timber.box(crimson, 20.4, 0.58, 37.6, -105.2, t2Top - 0.32, cz);
        timber.box(goldTrim, 20.8, 0.16, 38.0, -105.2, t2Top + 0.02, cz);

        // Tier 2 wide oxidized jade-green curved u^4 eaves
        roofs.curvedRoof(jadeTile, 40.4, 2.45, 22.8, -105.4, t2Top - 0.05, cz, {
            flare: 0.88,
            tiers: 1,
            ry: Math.PI * 0.5,
            ridgeColor: jadeRidge,
            trimColor: goldTrim
        });

        // ============================================================
        // TIER 3 (y: 21.5..31.0m): Yubaba Penthouse Pavilion + Grand Irimoya Roof
        // ============================================================
        const t3Bottom = 22.1;
        const t3Top = 27.1;
        const t3H = t3Top - t3Bottom; // 5.0
        const t3MidY = t3Bottom + t3H * 0.5;

        // Penthouse core (x: -112.8..-98.0, z: -56.4..-35.6)
        timber.box(darkTimber, 14.8, t3H, 20.8, -105.4, t3MidY, cz);
        timber.box(plaster, 15.0, 1.15, 21.0, -105.4, t3Top - 0.62, cz);

        // Ornamental wrap-around crimson veranda + gold rail at Yubaba Penthouse
        timber.box(deepCrimson, 16.8, 0.28, 22.8, -105.4, t3Bottom + 0.35, cz);
        timber.box(brightCrimson, 0.18, 0.16, 23.0, -97.08, t3Bottom + 1.48, cz);
        for (const s of [-1, 1]) {
            timber.box(brightCrimson, 17.0, 0.16, 0.18, -105.4, t3Bottom + 1.48, cz + s * 11.42);
        }
        for (let i = 0; i <= 5; i++) {
            const pz = -56.0 + i * 4.0;
            timber.box(crimson, 0.36, t3H, 0.36, -97.85, t3MidY, pz);
            timber.box(goldTrim, 0.44, 0.16, 0.44, -97.85, t3Top - 0.95, pz);
            timber.box(brightCrimson, 0.18, 1.15, 0.18, -97.08, t3Bottom + 0.96, pz);
            timber.column(goldTrim, 0.06, 0.11, 0.18, -97.08, t3Bottom + 1.62, pz, 8);
        }

        // Tall glowing golden penthouse windows facing East (5 dramatic bays)
        for (let i = 0; i < 5; i++) {
            const wz = -54.0 + i * 4.0;
            const isCenter = i === 2;
            timber.kumikoWindow(-97.95, t3Bottom + 2.55, wz, isCenter ? 3.5 : 3.0, isCenter ? 3.2 : 2.85, {
                frameColor: deepCrimson,
                glowColor: isCenter ? 0xffd978 : 0xffc660,
                cols: 5,
                rows: 4,
                ry: Math.PI * 0.5,
                depth: 0.22,
                addHalo: isCenter || i === 0 || i === 4
            });
        }
        // North & South penthouse windows
        for (const s of [-1, 1]) {
            const sideZ = cz + s * 10.45;
            const ry = s > 0 ? 0 : Math.PI;
            for (const wx of [-101.5, -105.4, -109.3]) {
                timber.kumikoWindow(wx, t3Bottom + 2.55, sideZ, 3.0, 2.75, {
                    frameColor: deepCrimson,
                    glowColor: 0xffc966,
                    cols: 4,
                    rows: 4,
                    ry,
                    depth: 0.20,
                    addHalo: false
                });
            }
        }
        // Penthouse upper golden-crimson eave cornice
        timber.box(crimson, 16.6, 0.54, 22.6, -105.4, t3Top - 0.24, cz);
        timber.box(goldTrim, 17.0, 0.18, 23.0, -105.4, t3Top + 0.06, cz);

        // Grand flared Irimoya twin-ridge oxidized jade-green curved roof (y: 27.0..31.4m)
        roofs.curvedRoof(jadeTile, 26.8, 3.85, 19.6, -105.4, t3Top, cz, {
            flare: 1.05,
            tiers: 2,
            ry: Math.PI * 0.5,
            ridgeColor: jadeRidge,
            trimColor: goldTrim
        });
        // Monumental golden shachihoko ridge-end finials & central crown at y ≈ 31.2m
        for (const s of [-1, 1]) {
            const gz = cz + s * 8.4;
            roofs.box(jadeRidge, 0.72, 0.85, 0.62, -105.4, 30.85, gz);
            roofs.column(goldTrim, 0.14, 0.34, 0.95, -105.4, 31.48, gz, 8);
            roofs.box(goldTrim, 0.22, 0.42, 0.55, -105.4, 31.78, gz + s * 0.22);
        }
        // Central rooftop golden lotus finial
        roofs.column(goldTrim, 0.12, 0.42, 1.15, -105.4, 31.35, cz, 10);

        // ============================================================
        // BOILER CHIMNEY at (-112, -62, y: 6.5..33.0m)
        // ============================================================
        const { x: chX, z: chZ, baseY: chBase, topY: chTop } = ABURAYA_CHIMNEY;
        const chH = chTop - chBase; // 26.5m
        // Heavy square stone-brick firebox base (y: 6.5..14.0m)
        stone.box(darkBrick, 4.4, 7.6, 4.4, chX, chBase + 3.8, chZ);
        stone.box(slate, 4.8, 0.48, 4.8, chX, chBase + 7.6, chZ);
        // Tapered tall brick/slate stack rising to y = 33.0m
        stone.column(brick, 1.18, 1.92, chH - 7.4, chX, chBase + 7.4 + (chH - 7.4) * 0.5, chZ, 8);
        // Iron structural tension hoops along the tall chimney
        for (const ry of [16.5, 20.5, 24.5, 28.5, 31.6]) {
            const t = (ry - (chBase + 7.4)) / (chH - 7.4);
            const r = 1.92 + (1.18 - 1.92) * t + 0.08;
            stone.column(iron, r, r, 0.24, chX, ry, chZ, 8);
        }
        // Flared corbeled brick chimney crown at y = 33.0m
        stone.column(darkBrick, 1.48, 1.24, 0.72, chX, chTop - 0.36, chZ, 8);
        stone.column(iron, 1.54, 1.54, 0.18, chX, chTop + 0.02, chZ, 8);
    }

    /**
     * 4. Iconic "湯" Crimson & Indigo Noren Entrance Curtain at (-93.92, 9.15, -46.0)
     */
    buildNorenCurtain() {
        const tex = createNorenTexture();
        const geo = new THREE.PlaneGeometry(4.65, 1.82, 6, 3);
        // Shift pivot to top rod so gentle wind sway swings naturally from the hanging pole
        geo.translate(0, -0.91, 0);
        const mat = new THREE.MeshStandardMaterial({
            map: tex,
            roughness: 0.90,
            metalness: 0.02,
            side: THREE.DoubleSide,
            transparent: true,
            alphaTest: 0.15
        });
        const mesh = new THREE.Mesh(geo, mat);
        mesh.name = 'AburayaNoren';
        mesh.position.set(-93.90, ABURAYA_TERRACE.y + 3.62, -46.0);
        mesh.rotation.y = Math.PI * 0.5;
        mesh.castShadow = false;
        mesh.receiveShadow = true;
        this.norenMesh = mesh;
        this.group.add(mesh);
    }

    /**
     * 5. Softly Shimmering Steaming Gorge Creek Ribbon under Cau Do Aburaya (y = 2.95m)
     */
    buildSteamingCreek() {
        const segsZ = 28;
        const segsX = 6;
        const zStart = -64.0;
        const zEnd = -30.0;
        const halfW = 4.2;

        const positions = [];
        const uvs = [];
        const indices = [];

        for (let iz = 0; iz <= segsZ; iz++) {
            const v = iz / segsZ;
            const z = zStart + (zEnd - zStart) * v;
            const creekCenterX = -73.0 + Math.sin((z + 46.0) * 0.11) * 0.8;
            for (let ix = 0; ix <= segsX; ix++) {
                const u = ix / segsX;
                const x = creekCenterX + (u - 0.5) * 2 * halfW;
                positions.push(x, 2.95, z);
                uvs.push(u, v);
            }
        }

        const stride = segsX + 1;
        for (let iz = 0; iz < segsZ; iz++) {
            for (let ix = 0; ix < segsX; ix++) {
                const a = iz * stride + ix;
                const b = a + 1;
                const c = a + stride;
                const d = c + 1;
                indices.push(a, c, b, b, c, d);
            }
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geo.setIndex(indices);
        geo.computeVertexNormals();

        const mat = new THREE.ShaderMaterial({
            uniforms: {
                uTime: { value: 0 },
                uWarmGlow: { value: 0.45 }
            },
            vertexShader: `
                varying vec2 vUv;
                void main() {
                    vUv = uv;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `,
            fragmentShader: `
                uniform float uTime;
                uniform float uWarmGlow;
                varying vec2 vUv;
                void main() {
                    float edgeX = smoothstep(0.0, 0.24, vUv.x) * smoothstep(1.0, 0.76, vUv.x);
                    float edgeZ = smoothstep(0.0, 0.14, vUv.y) * smoothstep(1.0, 0.86, vUv.y);
                    float flow = vUv.y * 12.0 - uTime * 1.15;
                    float w1 = sin(flow + sin(vUv.x * 9.0 + uTime * 0.6) * 1.4);
                    float w2 = sin(flow * 1.9 - vUv.x * 13.0 + uTime * 0.85);
                    float shimmer = smoothstep(0.35, 0.95, 0.5 + 0.3 * w1 + 0.2 * w2);

                    // Mineral thermal creek turquoise + dramatic golden bathhouse & red bridge reflections
                    vec3 deepCol = vec3(0.10, 0.28, 0.34);
                    vec3 foamCol = vec3(0.55, 0.79, 0.82);
                    vec3 lanternRefl = vec3(1.05, 0.54, 0.26);
                    vec3 goldFacade = vec3(1.00, 0.78, 0.38);

                    float underBridge = exp(-pow((vUv.y - 0.52) * 4.6, 2.0));
                    float cascadeFoam = exp(-pow((1.0 - vUv.y) * 5.0, 2.0)) * 0.52;
                    float windowBands = (0.5 + 0.5 * sin(vUv.y * 28.0 + uTime * 0.9)) * smoothstep(0.0, 0.65, 1.0 - vUv.x);
                    vec3 col = mix(deepCol, foamCol, clamp(shimmer * 0.42 + cascadeFoam, 0.0, 0.85));
                    col += lanternRefl * underBridge * (0.42 + 0.34 * shimmer) * uWarmGlow;
                    col += goldFacade * windowBands * (0.28 + 0.22 * shimmer) * uWarmGlow;

                    float alpha = edgeX * edgeZ * (0.72 + 0.14 * shimmer);
                    gl_FragColor = vec4(col, alpha);
                }
            `,
            transparent: true,
            depthWrite: false
        });

        const mesh = new THREE.Mesh(geo, mat);
        mesh.name = 'AburayaCreek';
        mesh.matrixAutoUpdate = false;
        mesh.updateMatrix();
        this.creekMaterial = mat;
        this.group.add(mesh);
    }

    /**
     * 1b. Kumorin-grade Staggered Wet Granite Flagstone Promenade & Open Lantern Torii-Frames
     * along East approach (x = -54.0..-38.5, z = -46.0 ± 3.2m), keeping the central 5.6m+ vista
     * straight across Cau Do to the Waterfall & 3-tier Bathhouse 100% open and regal!
     */
    buildLanternAlley(timber, stone, roofs) {
        const cz = ABURAYA_BRIDGE.z; // -46.0
        const startX = -54.0;
        const endX = -38.5;
        const promWidth = 6.4;
        const halfW = promWidth * 0.5; // 3.2m
        const curbZOff = 3.35;

        const darkCedar = 0x352019;
        const crimson = 0xb5241c;
        const deepCrimson = 0x861a15;
        const brass = 0xd9aa50;
        const slate = 0x454a4d;
        const jadeTile = 0x31544b;
        const jointDark = 0x303a2c;
        const mossRibbonA = 0x4e6334;
        const mossRibbonB = 0x44582e;
        const curbMoss = 0x566942;

        // Exact elevation sampler matching TerrainSystem along the East approach ridge,
        // with an analytical fallback when instantiated in unit tests with a mock flat terrain.
        const rawTerrain = this.collisionSystem?.terrain;
        const hasRealTerrain = !!(
            rawTerrain &&
            typeof rawTerrain.getTerrainHeight === 'function' &&
            Math.abs(rawTerrain.getTerrainHeight(-54.0, cz) - ABURAYA_BRIDGE.eastY) < 0.35
        );
        const approachGroundY = (x, z = cz) => {
            if (hasRealTerrain) {
                return rawTerrain.getTerrainHeight(x, z);
            }
            const dx = Math.max(0, x - startX);
            const ridge = ABURAYA_BRIDGE.eastY - 0.082 * dx - 0.00315 * dx * dx;
            const crossDrop = Math.min(0.45, Math.abs(z - cz) * 0.09);
            return ridge - crossDrop;
        };
        const promenadeTopY = (x) => {
            const yc = approachGroundY(x, cz);
            const yn = approachGroundY(x, cz - 1.6);
            const ys = approachGroundY(x, cz + 1.6);
            const tBridge = Math.max(0, Math.min(1, (x - startX) / 1.4));
            const rawTop = Math.max(yc, yn, ys) + 0.018;
            // Meet east bridge threshold (y = 6.27) flush with zero step bump
            return ABURAYA_BRIDGE.eastY * (1 - tBridge) + rawTop * tBridge;
        };

        // 3 pairs of carved stone toro lanterns + bridgehead guardian pair (for baked warm stone light pools)
        const toroXs = [-49.6, -44.2, -39.2];
        const lightPoolXs = [-53.45, ...toroXs];

        // 1. Kumorin-style Staggered Wet Granite Flagstone Promenade (18 rows, x = -54.0..-38.5)
        const rows = 18;
        const rowDx = (endX - startX) / rows;
        const slabPalette = [0x767c74, 0x82867e, 0x6c7268];
        const tint = new THREE.Color();
        const warmGlow = new THREE.Color(0xdca96e);

        for (let i = 0; i < rows; i++) {
            const x0 = startX + i * rowDx;
            const x1 = x0 + rowDx;
            const xm = (x0 + x1) * 0.5;
            const y0 = promenadeTopY(x0);
            const y1 = promenadeTopY(x1);
            const ym = (y0 + y1) * 0.5;
            const pitchZ = Math.atan2(y1 - y0, rowDx);
            const segLen = Math.hypot(rowDx, y1 - y0);

            // Dark recessed joint backing sunk deep (0.85m) so zero flank edge ever floats on hillside
            stone.box(jointDark, segLen + 0.02, 0.85, promWidth + 0.16, xm, ym - 0.024 - 0.425, cz, 0, 0, pitchZ);

            // 7 staggered weathered granite flagstones across the 6.4m width
            let zStart = -halfW;
            const cols = 7;
            for (let j = 0; j < cols; j++) {
                const zNext = j === cols - 1
                    ? halfW
                    : -halfW + ((j + 1) * promWidth) / cols + 0.22 * Math.sin(i * 37 + j * 81);
                const zLocal = (zStart + zNext) * 0.5;
                const colW = zNext - zStart;
                const shoulder = Math.abs(zLocal) > halfW - 0.65;

                let brightness = 0.88 + 0.13 * Math.cos(i * 3 + j * 71) + 0.09 * Math.cos(zLocal * 0.92 + i * 0.74);
                let warmPool = 0;
                for (const lx of lightPoolXs) {
                    const falloff = Math.max(0, 1 - Math.hypot(xm - lx, Math.abs(zLocal) - curbZOff) / 3.9);
                    brightness += 0.36 * falloff;
                    warmPool = Math.max(warmPool, falloff);
                }

                const baseHex = shoulder
                    ? 0x56643c
                    : slabPalette[(i * 5 + j * 3) % slabPalette.length];
                tint.setHex(baseHex).multiplyScalar(brightness);
                if (warmPool > 0.01) {
                    tint.lerp(warmGlow, warmPool * 0.24);
                }

                stone.box(
                    tint,
                    segLen - 0.022,
                    0.24,
                    Math.max(0.24, colW - 0.022),
                    xm,
                    ym - 0.12,
                    cz + zLocal,
                    0,
                    0,
                    pitchZ
                );
                zStart = zNext;
            }

            // Irregular mossy shoulder curb ribbons hugging both edges of the granite promenade
            for (const side of [-1, 1]) {
                const mossW = 0.44 + 0.24 * Math.cos(i * 7.5 + side * 1.4);
                stone.box(
                    i % 2 === 0 ? mossRibbonA : mossRibbonB,
                    segLen - 0.016,
                    0.055,
                    mossW,
                    xm,
                    ym - 0.012,
                    cz + side * (halfW - mossW * 0.5),
                    0,
                    0,
                    pitchZ
                );

                // Low mossy stone retaining curbs flanking z = -46.0 ± 3.35, rooted deep into slope
                const curbZ = cz + side * curbZOff;
                stone.box(slate, segLen + 0.02, 1.05, 0.36, xm, ym - 0.34, curbZ, 0, 0, pitchZ);
                stone.box(
                    i % 2 === 0 ? curbMoss : 0x677266,
                    segLen + 0.01,
                    0.12,
                    0.42,
                    xm,
                    ym + 0.22,
                    curbZ,
                    0,
                    0,
                    pitchZ
                );
            }
        }

        // 2. ~260 Scattered Fallen Crimson & Amber Autumn Leaves hugging stone edges & mossy curbs
        //    (merged into AburayaTimber_Solid -> 0 extra draw calls, crisp warm autumn palette!)
        let leafSeed = 79631;
        const leafRand = () => {
            leafSeed = (Math.imul(leafSeed, 1664525) + 1013904223) >>> 0;
            return leafSeed / 4294967296;
        };
        const leafPalette = [0xa82e24, 0xc7522a, 0xd98a36, 0x8a4224, 0x997c36];
        const leafCount = 260;
        for (let i = 0; i < leafCount; i++) {
            const side = i % 2 === 0 ? 1 : -1;
            const lx = startX + 0.35 + leafRand() * (endX - startX - 0.7);
            // Bias heavily toward mossy shoulders & curb edges while scattering a few across flagstones
            const edgeBias = halfW - 3.05 * Math.pow(leafRand(), 3.6);
            const lz = cz + side * edgeBias;
            const ly0 = promenadeTopY(lx - 0.2);
            const ly1 = promenadeTopY(lx + 0.2);
            const ly = promenadeTopY(lx) + (Math.abs(edgeBias) > halfW - 0.55 ? 0.022 : 0.012);
            const lPitch = Math.atan2(ly1 - ly0, 0.4);
            const w = 0.07 + leafRand() * 0.085;
            const d = 0.11 + leafRand() * 0.11;
            const leafGeo = new THREE.PlaneGeometry(w, d);
            leafGeo.rotateX(-Math.PI * 0.5);
            leafGeo.rotateY(leafRand() * Math.PI * 2);
            timber.put(leafGeo, leafPalette[i % leafPalette.length], lx, ly, lz, 0, 0, lPitch);
        }

        // 3. Pair of Tall Ornate Stone Guardian Lantern Beacons framing the East Bridgehead (x = -53.45)
        const bhY = promenadeTopY(-53.45);
        for (const s of [-1, 1]) {
            const bx = -53.45;
            const bz = cz + s * curbZOff;
            stone.box(slate, 1.18, 1.85, 1.18, bx, bhY - 0.62, bz);
            stone.box(0x6d7269, 0.88, 0.78, 0.88, bx, bhY + 0.68, bz);
            stone.column(0x767c72, 0.24, 0.32, 1.38, bx, bhY + 1.72, bz, 8);
            stone.box(slate, 0.84, 0.14, 0.84, bx, bhY + 2.48, bz);
            timber.box(0xffc966, 0.48, 0.50, 0.48, bx, bhY + 2.78, bz, 0, 0, 0, true);
            timber.halos.push(bx, bhY + 2.80, bz);
            stone.column(0x52643d, 0.12, 0.60, 0.40, bx, bhY + 3.22, bz, 8);
            stone.column(brass, 0.05, 0.12, 0.18, bx, bhY + 3.50, bz, 8);
        }

        // 4. 3 Pairs of Carved Stone Toro Lanterns flanking the stone promenade along z = -46.0 ± 3.35
        for (const tx of toroXs) {
            const ty = promenadeTopY(tx);
            for (const s of [-1, 1]) {
                const tz = cz + s * curbZOff;
                const sc = 0.92;
                // Grounded plinth sinking into embankment
                stone.box(slate, 0.92, 1.10, 0.92, tx, ty - 0.36, tz);
                stone.column(slate, 0.40 * sc, 0.48 * sc, 0.22 * sc, tx, ty + 0.24 * sc, tz, 8);
                stone.column(0x767c74, 0.18 * sc, 0.24 * sc, 0.82 * sc, tx, ty + 0.72 * sc, tz, 8);
                stone.column(0x82867e, 0.44 * sc, 0.20 * sc, 0.18 * sc, tx, ty + 1.20 * sc, tz, 8);
                stone.box(slate, 0.74 * sc, 0.09 * sc, 0.74 * sc, tx, ty + 1.32 * sc, tz);
                for (const i of [-1, 1]) {
                    for (const j of [-1, 1]) {
                        stone.box(slate, 0.075 * sc, 0.50 * sc, 0.075 * sc, tx + i * 0.24 * sc, ty + 1.60 * sc, tz + j * 0.24 * sc);
                    }
                }
                stone.column(slate, 0.58 * sc, 0.64 * sc, 0.10 * sc, tx, ty + 1.88 * sc, tz, 8);
                stone.column(curbMoss, 0.11 * sc, 0.62 * sc, 0.32 * sc, tx, ty + 2.09 * sc, tz, 8);
                stone.column(brass, 0.045 * sc, 0.11 * sc, 0.15 * sc, tx, ty + 2.32 * sc, tz, 8);
                // Warm amber firebox + additive halo routed into AburayaTimber
                timber.box(0xffc062, 0.44 * sc, 0.45 * sc, 0.44 * sc, tx, ty + 1.60 * sc, tz, 0, 0, 0, true);
                timber.halos.push(tx, ty + 1.62 * sc, tz);
            }
        }

        // 5. 3 Tall Open Overhead Crimson Lacquer Lantern Torii-Frames + Catenary Chochin Arches
        //    (beam & catenary clearances >= baseY + 4.45m+, keeping central 5.6m+ vista 100% open!)
        const archXs = [-52.0, -46.8, -41.6];
        for (const ax of archXs) {
            const ay = promenadeTopY(ax);
            const postH = 5.15;
            const beamY = ay + 5.12;
            const nukiY = ay + 4.62;

            for (const s of [-1, 1]) {
                const pz = cz + s * curbZOff;
                // Heavy dark stone pillar footing grounded into embankment
                stone.box(slate, 0.66, 1.15, 0.66, ax, ay - 0.35, pz);
                stone.box(0x636b5e, 0.54, 0.28, 0.54, ax, ay + 0.28, pz);
                // Tall crimson lacquer torii column + brass collars
                timber.column(crimson, 0.15, 0.19, postH, ax, ay + 0.28 + postH * 0.5, pz, 10);
                timber.column(brass, 0.21, 0.21, 0.14, ax, ay + 0.58, pz, 10);
                timber.column(brass, 0.18, 0.18, 0.12, ax, nukiY, pz, 10);
                timber.box(darkCedar, 0.44, 0.16, 0.44, ax, beamY - 0.18, pz);
            }

            // Lower crimson nuki tie-beam + central name plaque block
            timber.box(deepCrimson, 0.20, 0.24, curbZOff * 2 + 1.35, ax, nukiY, cz);
            timber.box(darkCedar, 0.26, 0.50, 0.42, ax, nukiY + 0.26, cz);
            timber.box(brass, 0.28, 0.10, 0.46, ax, nukiY + 0.26, cz);

            // Gently upturned overhead kasagi lacquer lintel (Kumorin u^4 flare) + oxidized jade tile cap
            const kasagiSpan = curbZOff * 2 + 2.15;
            const kasagiGeo = new THREE.BoxGeometry(0.38, 0.28, kasagiSpan, 1, 1, 14);
            const kp = kasagiGeo.attributes.position;
            for (let k = 0; k < kp.count; k++) {
                const u = kp.getZ(k) / (kasagiSpan * 0.5);
                kp.setY(k, kp.getY(k) + 0.34 * u * u * u * u);
            }
            kasagiGeo.computeVertexNormals();
            timber.put(kasagiGeo, crimson, ax, beamY, cz);

            const capGeo = new THREE.BoxGeometry(0.52, 0.14, kasagiSpan + 0.22, 1, 1, 14);
            const cp = capGeo.attributes.position;
            for (let k = 0; k < cp.count; k++) {
                const u = cp.getZ(k) / ((kasagiSpan + 0.22) * 0.5);
                cp.setY(k, cp.getY(k) + 0.36 * u * u * u * u);
            }
            capGeo.computeVertexNormals();
            roofs.put(capGeo, jadeTile, ax, beamY + 0.19, cz);

            // Brass end-caps on upturned kasagi tips
            for (const s of [-1, 1]) {
                timber.box(brass, 0.42, 0.30, 0.12, ax, beamY + 0.34, cz + s * (kasagiSpan * 0.5));
            }

            // Overhead catenary string of glowing chochin lanterns suspended beneath the torii-frame
            const ropeY = nukiY + 0.14;
            const p0 = [ax, ropeY, cz - curbZOff + 0.16];
            const p1 = [ax, ropeY, cz + curbZOff - 0.16];
            timber.catenaryRope(p0, p1, {
                sag: 0.30,
                strands: 1,
                radius: 0.022,
                color: darkCedar,
                shideCount: 0,
                tasselCount: 0
            });
            for (const f of [0.18, 0.34, 0.50, 0.66, 0.82]) {
                const lz = (cz - curbZOff + 0.16) + f * (curbZOff * 2 - 0.32);
                const ly = ropeY - 4 * 0.30 * f * (1 - f) - 0.06;
                timber.lantern(ax, ly, lz, {
                    style: 'hanging',
                    scale: f === 0.50 ? 0.62 : 0.48,
                    glowColor: Math.abs(f - 0.5) < 0.05 ? 0xffb24c : 0xff5a36,
                    addHalo: f === 0.50
                });
            }
        }

        // Extra hanging lantern trim across Tier 2 balcony edge
        for (let i = 0; i < 9; i++) {
            const lz = -61.8 + i * 3.95;
            timber.lantern(-94.15, 16.05, lz, {
                style: 'hanging',
                scale: 0.56,
                glowColor: i % 2 === 0 ? 0xff6238 : 0xffbd59,
                addHalo: i % 2 === 0
            });
        }
    }

    /**
     * 5b. Multi-tier foaming silver Gorge Waterfall plunging 15.2m down the northern basalt wall
     * into the steaming creek — clearly visible from Cau Do Aburaya! (+1 draw call)
     */
    buildGorgeWaterfall() {
        const wfGeo = new THREE.PlaneGeometry(7.2, 15.8, 8, 22);
        const pos = wfGeo.attributes.position;
        for (let i = 0; i < pos.count; i++) {
            const x = pos.getX(i);
            const y = pos.getY(i); // -7.9 .. +7.9
            const t = (7.9 - y) / 15.8; // 0 crest -> 1 plunge pool
            // Gentle stepped rock ledge curve plunging outward toward the creek
            const ledge = Math.sin(t * Math.PI * 2.0) * 0.32;
            const zCurve = t * t * 2.45 + ledge + Math.cos((x / 3.6) * Math.PI * 0.5) * 0.42;
            pos.setZ(i, zCurve);
        }
        wfGeo.computeVertexNormals();

        const wfMat = new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
            uniforms: {
                uTime: { value: 0 },
                uWarmGlow: { value: 0.5 }
            },
            vertexShader: `
                varying vec2 vUv;
                void main() {
                    vUv = uv;
                    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
                }
            `,
            fragmentShader: `
                uniform float uTime;
                uniform float uWarmGlow;
                varying vec2 vUv;
                void main() {
                    float edgeX = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
                    float edgeY = smoothstep(0.0, 0.08, vUv.y) * smoothstep(1.0, 0.90, vUv.y);
                    float v1 = vUv.y * 5.0 + uTime * 1.45;
                    float v2 = vUv.y * 9.5 + uTime * 2.35;
                    float s1 = sin(vUv.x * 26.0 + sin(v1 * 1.3) * 1.2) * 0.5 + 0.5;
                    float s2 = sin(vUv.x * 44.0 - v2 * 0.9) * 0.5 + 0.5;
                    float streaks = smoothstep(0.28, 0.92, s1 * 0.58 + s2 * 0.42);
                    // Mid-drop white splash shelf & roaring plunge pool foam
                    float midSplash = exp(-pow((vUv.y - 0.52) * 14.0, 2.0)) * 0.55;
                    float bottomFoam = exp(-pow(vUv.y * 6.5, 2.0)) * 0.85;
                    vec3 waterCol = vec3(0.46, 0.74, 0.82);
                    vec3 foamCol = vec3(0.94, 0.98, 1.0);
                    vec3 warmBounce = vec3(1.0, 0.58, 0.30) * (0.28 * uWarmGlow * (1.0 - vUv.y * 0.7));
                    vec3 col = mix(waterCol, foamCol, clamp(streaks * 0.75 + midSplash + bottomFoam, 0.0, 1.0)) + warmBounce;
                    float alpha = edgeX * edgeY * clamp(0.48 + streaks * 0.34 + bottomFoam * 0.42, 0.0, 0.92);
                    if (alpha < 0.01) discard;
                    gl_FragColor = vec4(col, alpha);
                }
            `
        });

        const mesh = new THREE.Mesh(wfGeo, wfMat);
        mesh.name = 'AburayaWaterfall';
        mesh.userData.isDynamic = true;
        mesh.position.set(-73.0, 10.6, -60.2);
        mesh.renderOrder = 4;
        this.waterfallMaterial = wfMat;
        this.group.add(mesh);
    }

    /**
     * 6. Unified Soft Radial-Alpha Rising Steam Plumes (1 draw call total):
     *    - 2 steaming terrace vents
     *    - Boiler chimney puffs at (-112, 33, -62)
     *    - Soft low gorge creek mist under Cau Do Aburaya
     */
    buildSteamPlumes() {
        const ventCount = 24;    // 12 per terrace vent
        const chimneyCount = 22; // drifting warm boiler puffs
        const creekCount = 28;   // rich drifting onsen bathhouse steam plumes along river beside Cau Do Aburaya
        const doorwayCount = 12; // subtle rising warm interior mist curling out beneath the "湯" noren entrance
        const total = ventCount + chimneyCount + creekCount + doorwayCount;

        const positions = new Float32Array(total * 3);
        const ages = new Float32Array(total);
        const maxAges = new Float32Array(total);
        const baseSizes = new Float32Array(total);
        const seeds = new Float32Array(total);
        const kinds = new Uint8Array(total); // 0 = vent0, 1 = vent1, 2 = chimney, 3 = creek/bridge steam, 4 = doorway warmth

        const sizeAttr = new Float32Array(total);
        const alphaAttr = new Float32Array(total);

        let rng = 135792468;
        const rand = () => {
            rng = (Math.imul(rng, 1664525) + 1013904223) >>> 0;
            return rng / 4294967296;
        };

        for (let i = 0; i < total; i++) {
            seeds[i] = rand() * Math.PI * 2;
            if (i < ventCount) {
                kinds[i] = i < ventCount / 2 ? 0 : 1;
                maxAges[i] = 3.6 + rand() * 1.6;
                baseSizes[i] = 2.6 + rand() * 1.5;
            } else if (i < ventCount + chimneyCount) {
                kinds[i] = 2;
                maxAges[i] = 6.2 + rand() * 2.8;
                baseSizes[i] = 5.6 + rand() * 2.8;
            } else if (i < ventCount + chimneyCount + creekCount) {
                kinds[i] = 3;
                maxAges[i] = 5.0 + rand() * 2.6;
                baseSizes[i] = 4.6 + rand() * 2.4;
            } else {
                kinds[i] = 4;
                maxAges[i] = 3.2 + rand() * 1.6;
                baseSizes[i] = 2.1 + rand() * 1.2;
            }
            ages[i] = rand() * maxAges[i];
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geo.setAttribute('aSize', new THREE.BufferAttribute(sizeAttr, 1));
        geo.setAttribute('aAlpha', new THREE.BufferAttribute(alphaAttr, 1));

        // Use shared silky circular haloGlowTexture() so drifting onsen plumes NEVER render as square quads!
        const steamTex = haloGlowTexture();
        const mat = new THREE.ShaderMaterial({
            uniforms: {
                uMap: { value: steamTex },
                uTint: { value: new THREE.Color(0xfff5e8) }
            },
            vertexShader: `
                attribute float aSize;
                attribute float aAlpha;
                varying float vAlpha;
                void main() {
                    vAlpha = aAlpha;
                    vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
                    gl_PointSize = clamp(aSize * (280.0 / max(1.0, -mvPosition.z)), 4.0, 148.0);
                    gl_Position = projectionMatrix * mvPosition;
                }
            `,
            fragmentShader: `
                uniform sampler2D uMap;
                uniform vec3 uTint;
                varying float vAlpha;
                void main() {
                    vec4 tex = texture2D(uMap, gl_PointCoord);
                    float a = tex.a * vAlpha;
                    if (a < 0.004) discard;
                    gl_FragColor = vec4(uTint * tex.rgb, a);
                }
            `,
            transparent: true,
            depthWrite: false,
            blending: THREE.NormalBlending
        });

        const points = new THREE.Points(geo, mat);
        points.name = 'AburayaSteam';
        points.frustumCulled = false;

        this.steamPoints = points;
        this.steamMaterial = mat;
        this.steamData = { total, positions, ages, maxAges, baseSizes, seeds, kinds, sizeAttr, alphaAttr };
        this.updateSteam(0);
        this.group.add(points);
    }

    updateSteam(dt) {
        if (!this.steamData) return;
        const { total, positions, ages, maxAges, baseSizes, seeds, kinds, sizeAttr, alphaAttr } = this.steamData;
        const tGlobal = this.elapsed;

        for (let i = 0; i < total; i++) {
            ages[i] += dt;
            if (ages[i] >= maxAges[i]) {
                ages[i] -= maxAges[i];
            }
            const u = ages[i] / maxAges[i];
            const phase = seeds[i];
            const kind = kinds[i];

            let px;
            let py;
            let pz;
            let peakAlpha;

            if (kind === 0 || kind === 1) {
                const vent = ABURAYA_STEAM_VENTS[kind];
                const swirl = tGlobal * 0.7 + phase;
                const spread = 0.25 + u * 1.15;
                px = vent.x + Math.cos(swirl) * spread + u * 0.65;
                py = vent.y + 0.35 + u * 4.4;
                pz = vent.z + Math.sin(swirl * 0.85) * spread;
                peakAlpha = 0.36;
            } else if (kind === 2) {
                // Tall boiler chimney puffs drifting gently eastward
                const drift = u * 7.8;
                const curl = tGlobal * 0.45 + phase;
                px = ABURAYA_CHIMNEY.x + drift + Math.cos(curl) * (0.4 + u * 1.4);
                py = ABURAYA_CHIMNEY.topY + 0.4 + u * 8.5;
                pz = ABURAYA_CHIMNEY.z + Math.sin(curl) * (0.45 + u * 1.9) + u * 1.8;
                peakAlpha = 0.34;
            } else if (kind === 3) {
                // Warm drifting bathhouse steam plumes rising along the thermal river beside Cau Do Aburaya
                const sideBias = (i % 2 === 0 ? 1 : -1) * (2.6 + (i % 5) * 1.85);
                const zPos = -46.0 + sideBias + Math.sin(phase * 1.7) * 2.6;
                const creekX = -73.0 + Math.sin((zPos + 46.0) * 0.11) * 0.8 + Math.cos(phase * 2.3) * 3.8;
                px = creekX + Math.cos(tGlobal * 0.38 + phase) * 2.0 + u * 1.65;
                py = 3.15 + u * 4.2;
                pz = zPos + Math.sin(tGlobal * 0.32 + phase) * 1.35;
                peakAlpha = 0.28;
            } else {
                // Subtle rising warm interior bathhouse vapor drifting out from under the "湯" noren entrance
                const sway = tGlobal * 0.75 + phase;
                px = ABURAYA_ENTRANCE.x - 0.55 + u * 1.55 + Math.cos(sway) * 0.28;
                py = ABURAYA_ENTRANCE.y + 0.35 + u * 3.15;
                pz = ABURAYA_ENTRANCE.z + Math.sin(phase * 2.1) * 1.65 + Math.sin(sway * 0.8) * 0.35;
                peakAlpha = 0.26;
            }

            positions[i * 3] = px;
            positions[i * 3 + 1] = py;
            positions[i * 3 + 2] = pz;

            // Smooth bell fade-in & dissolve-out envelope
            const fadeIn = Math.min(1, u / 0.22);
            const fadeOut = Math.max(0, 1 - Math.max(0, (u - 0.38) / 0.62));
            alphaAttr[i] = fadeIn * fadeOut * fadeOut * peakAlpha;
            sizeAttr[i] = baseSizes[i] * (0.65 + u * 1.15);
        }

        const geo = this.steamPoints.geometry;
        geo.attributes.position.needsUpdate = true;
        geo.attributes.aSize.needsUpdate = true;
        geo.attributes.aAlpha.needsUpdate = true;
    }

    update(delta, timeOfDay = 12, playerPos = null) {
        const dt = Math.min(Math.max(delta || 0, 0), 0.05);
        this.elapsed += dt;

        // Distance gate for cheap far-away updates
        const distSq = playerPos
            ? (playerPos.x - this.center.x) ** 2 + (playerPos.z - this.center.z) ** 2
            : 0;
        const near = distSq < 185 * 185;

        // Dusk/Night warmth boost (17:30..06:30 glows richest like Spirited Away twilight!)
        const isWarmHour = timeOfDay < 6.5 || timeOfDay > 17.2;
        const nightFactor = isWarmHour ? 1.0 : 0.45;

        if (this.haloPoints?.material) {
            const pulse = 0.92 + 0.08 * Math.sin(this.elapsed * 2.2);
            this.haloPoints.material.opacity = (0.28 + 0.36 * nightFactor) * pulse;
        }
        if (this.timberLightMesh?.material) {
            const hdrBoost = 1.05 + 0.72 * nightFactor;
            this.timberLightMesh.material.color.setRGB(hdrBoost, hdrBoost * 0.94, hdrBoost * 0.82);
        }

        if (!near) return;

        if (this.creekMaterial) {
            this.creekMaterial.uniforms.uTime.value = this.elapsed;
            this.creekMaterial.uniforms.uWarmGlow.value = 0.42 + 0.85 * nightFactor;
        }
        if (this.waterfallMaterial) {
            this.waterfallMaterial.uniforms.uTime.value = this.elapsed;
            this.waterfallMaterial.uniforms.uWarmGlow.value = 0.38 + 0.78 * nightFactor;
        }

        if (this.norenMesh) {
            this.norenMesh.rotation.z = Math.sin(this.elapsed * 1.45) * 0.045 + Math.sin(this.elapsed * 2.7) * 0.018;
        }
        if (this.steamMaterial?.uniforms?.uTint) {
            // Subtle warm lantern-lit onsen mist tint at twilight/night, airy pearl mist by day
            this.steamMaterial.uniforms.uTint.value.setRGB(
                1.0,
                0.96 - 0.05 * nightFactor,
                0.92 - 0.12 * nightFactor
            );
        }

        this.updateSteam(dt);
    }

    /**
     * Entrance interaction at (-93.2, -46.0) is owned cleanly by PortalHub
     * (`[E] Bước vào Nhà Tắm Aburaya` -> enters isolated `aburaya_bath` interior realm),
     * so AburayaSystem returns null here to avoid any conflicting static toast prompt.
     * Never registers an InteractionManager anchor (preserves 42-anchor invariant!).
     */
    getNearbyPrompt(playerPos) {
        if (!playerPos) return null;
        return null;
    }

    actionAt(playerPos) {
        return this.getNearbyPrompt(playerPos);
    }

    interact(game = null) {
        const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
        if (now < this._nextAdmireAt) return false;
        this._nextAdmireAt = now + 3500;

        if (game?.playPlayerEmote) {
            game.playPlayerEmote('Bow');
        }
        if (game?.spatialAudioZoneManager?.ringShrineBell) {
            game.spatialAudioZoneManager.ringShrineBell();
        } else {
            this.playFallbackChime();
        }

        const msg = lang(
            'Hơi nước ấm từ Nhà Tắm Aburaya quyện trong ánh đèn lồng đỏ bên Cầu Đỏ hoàng hôn.',
            'Warm steam rises from the Aburaya Bathhouse, glowing gently beside the crimson bridge lanterns.'
        );
        const toast = game?.onToast || this.onToast;
        if (typeof toast === 'function') {
            toast(msg, 'info');
        }
        return true;
    }

    playFallbackChime() {
        try {
            const Ctx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
            if (!Ctx) return;
            const ctx = new Ctx();
            const now = ctx.currentTime;
            for (const [freq, gainVal, dur] of [[392.0, 0.08, 2.2], [587.33, 0.05, 1.8], [783.99, 0.03, 1.4]]) {
                const osc = ctx.createOscillator();
                const g = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, now);
                g.gain.setValueAtTime(0.0001, now);
                g.gain.exponentialRampToValueAtTime(gainVal, now + 0.04);
                g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
                osc.connect(g).connect(ctx.destination);
                osc.start(now);
                osc.stop(now + dur + 0.05);
            }
            setTimeout(() => ctx.close().catch(() => {}), 2600);
        } catch {
            // Silent fallback when audio autoplay is blocked
        }
    }
}
