import * as THREE from 'three';
import {
    createCraftBuilder,
    graniteMoss,
    agedCedar
} from './kumorin-craft.js';
import { forestResources, randomStream } from './kumorin-flora.js';
import {
    SUGA_STAIRS,
    ITOMORI_CRATER,
    GOSHINBOKU_SHRINE,
    ITOMORI_OVERLOOK,
    ITOMORI_CAUSEWAY,
    sugaStairsWorld,
    itomoriCausewayHeight
} from './itomori-layout.js';

let cachedKumorinNeedleMap = undefined;
function getKumorinNeedleMap() {
    if (cachedKumorinNeedleMap === undefined) {
        const res = forestResources();
        cachedKumorinNeedleMap = res?.needles?.map || null;
    }
    return cachedKumorinNeedleMap;
}

const lang = (vi, en) => (typeof window !== 'undefined' && window.TeleTermI18n?.getLanguage?.() === 'vi' ? vi : en);

function createMoteTexture() {
    if (typeof document === 'undefined') {
        const size = 16;
        const pixels = new Uint8Array(size * size * 4);
        for (let y = 0; y < size; y++) {
            for (let x = 0; x < size; x++) {
                const dx = (x + 0.5) / size - 0.5;
                const dy = (y + 0.5) / size - 0.5;
                const d = Math.hypot(dx, dy) * 2;
                const a = Math.max(0, 1 - d);
                const idx = (y * size + x) * 4;
                pixels[idx] = 255;
                pixels[idx + 1] = 236;
                pixels[idx + 2] = 176;
                pixels[idx + 3] = Math.round(a * a * 255);
            }
        }
        const tex = new THREE.DataTexture(pixels, size, size);
        tex.needsUpdate = true;
        return tex;
    }

    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');
    const grad = ctx.createRadialGradient(32, 32, 1, 32, 32, 30);
    grad.addColorStop(0.0, 'rgba(255, 250, 224, 1.0)');
    grad.addColorStop(0.32, 'rgba(255, 214, 122, 0.78)');
    grad.addColorStop(0.68, 'rgba(255, 168, 76, 0.24)');
    grad.addColorStop(1.0, 'rgba(255, 145, 58, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);

    const tex = new THREE.CanvasTexture(canvas);
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
}

/**
 * YOUR NAME (KIMI NO NA WA) — ITOMORI CRATER SANCTUARY
 *
 * Draw-call budget (10 draw calls total across the entire NE mountain sanctuary):
 *  1. SugaStairsStone_Solid  (48 granite-moss steps + flanking mossy retaining walls + gate piers)
 *  2. SugaStairsRails_Solid  (Iconic crimson tubular steel handrails: left, right & center divider)
 *  3. ItomoriRimTimber_Solid (Rim Overlook viewing deck, timber scenic rail fence & trail plaque)
 *  4. ItomoriCauseway_Solid  (Stepping-stone causeway descending from rim to Goshinboku Island)
 *  5. ItomoriCalderaLake     (29.5m emerald mirror lake with Fresnel sky + Kataware-doki comet shimmer)
 *  6. GoshinbokuTree_Solid   (14m gnarled multi-root sacred cedar, braided shimenawa & shide, matte cedar canopy)
 *  7. GoshinbokuShrine_Solid (Stone shrine apron, offering slab & 4 carved tōrō lanterns)
 *  8. GoshinbokuShrine_Light (Emissive lantern fireboxes)
 *  9. GoshinbokuShrine_Halos (Warm additive lantern glow halos)
 * 10. GoshinbokuPrayerMotes  (Golden twilight spirit motes pulsing during Goshinboku prayer)
 */
export class ItomoriSystem {
    constructor(scene, collisionSystem = null, options = {}) {
        this.scene = scene;
        this.collisionSystem = collisionSystem;
        this.onToast = options.onToast || null;

        this.group = new THREE.Group();
        this.group.name = 'ItomoriSanctuary';
        this.center = new THREE.Vector3(ITOMORI_CRATER.cx, ITOMORI_CRATER.rimY, ITOMORI_CRATER.cz);

        this.elapsed = 0;
        this.prayerBurst = 0;
        this._nextPrayAt = 0;

        this.lakeMaterial = null;
        this.haloPoints = null;
        this.motePoints = null;
        this._canopyWind = null;
        this._moteSeeds = [];
        this._lanternPositions = [];
        this._causewayLanterns = [];
        this._collidersRegistered = false;

        this.buildSugaStairs();
        this.buildRimOverlookAndFence();
        this.buildSteppingStoneCauseway();
        this.buildCalderaMirrorLake();
        this.buildGoshinbokuSanctuary();
        this.buildPrayerMotes();

        if (this.scene) {
            this.scene.add(this.group);
        }
        if (this.collisionSystem) {
            this.registerColliders(this.collisionSystem);
        }
    }

    /**
     * Suga Shrine Red-Handrail Stairs:
     * (86, 15.20, -86) -> (103, 22.40, -103), 48 steps, 4.6m wide,
     * flanking mossy retaining walls + iconic crimson steel handrails on sides & center divider.
     * Exact draw calls: 2 (SugaStairsStone_Solid + SugaStairsRails_Solid).
     */
    buildSugaStairs() {
        const stone = createCraftBuilder(this.group, graniteMoss(), {
            roughness: 0.86,
            metalness: 0.02,
            uvScale: 2.3,
            name: 'SugaStairsStone',
            cameraSolid: true
        });
        const rails = createCraftBuilder(this.group, graniteMoss(), {
            roughness: 0.34,
            metalness: 0.52,
            uvScale: 6.0,
            name: 'SugaStairsRails',
            cameraSolid: false
        });

        const { steps, run, rise, baseY, width, halfWidth } = SUGA_STAIRS;
        const stepTread = run / steps; // ~0.5009m
        const stepRise = rise / steps; // 0.15m
        const slopePitch = Math.atan2(rise, run); // ~0.2909 rad
        const slopeLen = Math.hypot(run, rise);

        // Three.js rotateY(ry) maps local (0, 0, +1) -> (sin(ry), 0, cos(ry)).
        // With ry = 3*PI/4, local +Z points along (+SQRT1_2, 0, -SQRT1_2), and rotateX(-slopePitch) pitches +Z upward.
        const ryAlign = Math.PI * 0.75;
        const stepTones = [0x8b8e86, 0x82867e, 0x94968e, 0x7c8178];

        // 1. 48 Granite-Moss Stone Steps + Foundation Under-Ramp
        for (let i = 0; i < steps; i++) {
            const uCenter = (i + 0.5) / steps;
            const topY = baseY + (i + 1) * stepRise;
            const slabH = 0.88;
            const wp = sugaStairsWorld(uCenter, 0);
            const tone = stepTones[(i * 7 + (i % 3)) % stepTones.length];
            stone.box(tone, width, slabH, stepTread + 0.09, wp.x, topY - slabH * 0.5, wp.z, 0, ryAlign, 0);

            // Subtle nosing lip accent every 8 steps (landing rhythm)
            if (i % 8 === 7) {
                stone.box(0x9ea096, width + 0.04, 0.055, 0.11, wp.x, topY - 0.025, wp.z, 0, ryAlign, 0);
            }
        }

        // Base approach threshold apron (u = -0.025) & summit landing apron (u = 0.992, flush at 22.40 — clear of Overlook deck!)
        const basePad = sugaStairsWorld(-0.025, 0);
        stone.box(0x888b82, width + 0.7, 0.72, 1.35, basePad.x, baseY - 0.36, basePad.z, 0, ryAlign, 0);
        const topPad = sugaStairsWorld(0.992, 0);
        stone.box(0x8a8d85, width + 0.9, 0.82, 1.15, topPad.x, SUGA_STAIRS.topY - 0.41, topPad.z, 0, ryAlign, 0);

        // 2. Flanking Mossy Granite Retaining Walls + Coping Stones + Base/Top Gate Piers
        for (const side of [-1, 1]) {
            const wallV = side * (halfWidth + 0.24);
            const mid = sugaStairsWorld(0.47, wallV);
            const midY = baseY + rise * 0.47;

            // Sloped retaining wall body extending deep into hillside
            stone.box(0x6e7369, 0.48, 1.65, slopeLen * 0.95 + 0.4, mid.x, midY - 0.18, mid.z, -slopePitch, ryAlign, 0);
            // Weathered granite coping cap along wall top
            stone.box(0x8c8f86, 0.58, 0.14, slopeLen * 0.95 + 0.5, mid.x, midY + 0.68, mid.z, -slopePitch, ryAlign, 0);

            // Base and top carved stone gate piers (top piers sit cleanly at u = 0.955, v = ±2.54 outside Overlook!)
            for (const [uEnd, yEnd] of [[-0.015, baseY], [0.955, baseY + rise * 0.955]]) {
                const pierP = sugaStairsWorld(uEnd, wallV);
                stone.box(0x747970, 0.68, 1.55, 0.68, pierP.x, yEnd + 0.34, pierP.z, 0, ryAlign, 0);
                stone.box(0x95988f, 0.80, 0.13, 0.80, pierP.x, yEnd + 1.15, pierP.z, 0, ryAlign, 0);
                stone.box(0x626b5c, 0.54, 0.08, 0.54, pierP.x, yEnd + 1.25, pierP.z, 0, ryAlign, 0);
            }
        }

        // 3. Iconic Crimson Tubular Steel Handrails (terminate strictly at u = 0.935 -> ZERO piercing of Overlook deck!)
        const crimsonBright = 0xcc2622;
        const crimsonDeep = 0xa81d1a;
        const ironFlange = 0x3a2a2a;
        const railOffsets = [-2.18, 0.0, 2.18];
        const railEndU = 0.935;
        const railSpanLen = slopeLen * railEndU;

        for (const rv of railOffsets) {
            const isCenter = rv === 0.0;
            const railCol = isCenter ? crimsonBright : crimsonDeep;
            const topH = isCenter ? 0.90 : 0.96;
            const midH = isCenter ? 0.50 : 0.54;
            const midP = sugaStairsWorld(railEndU * 0.5, rv);
            const midY = baseY + rise * (railEndU * 0.5);

            // Continuous sloped upper tubular steel handrail
            const topTube = new THREE.CylinderGeometry(0.036, 0.036, railSpanLen + 0.18, 8);
            topTube.rotateX(Math.PI * 0.5);
            rails.put(topTube, railCol, midP.x, midY + topH, midP.z, -slopePitch, ryAlign, 0);

            // Continuous sloped mid-rail bar
            const midTube = new THREE.CylinderGeometry(0.022, 0.022, railSpanLen + 0.12, 6);
            midTube.rotateX(Math.PI * 0.5);
            rails.put(midTube, crimsonDeep, midP.x, midY + midH, midP.z, -slopePitch, ryAlign, 0);

            // Vertical stanchion posts every ~4 steps up to railEndU
            const postCount = 11;
            for (let k = 0; k <= postCount; k++) {
                const u = (k / postCount) * railEndU;
                const wp = sugaStairsWorld(u, rv);
                const yFloor = baseY + u * rise;
                rails.column(railCol, 0.026, 0.028, topH + 0.04, wp.x, yFloor + topH * 0.5, wp.z, 8);
                rails.column(ironFlange, 0.058, 0.068, 0.055, wp.x, yFloor + 0.025, wp.z, 8);
            }

            // Rounded end return loops at base (u = -0.005) & before summit landing (u = railEndU)
            for (const [uCap, yCap] of [[-0.005, baseY], [railEndU, baseY + rise * railEndU]]) {
                const cp = sugaStairsWorld(uCap, rv);
                rails.column(railCol, 0.038, 0.038, 0.09, cp.x, yCap + topH - 0.01, cp.z, 8);
            }
        }

        stone.finish();
        rails.finish();
    }

    /**
     * Itomori Rim Overlook Deck & Wooden Scenic Fence framing the emerald caldera lake,
     * Goshinboku Island, and the Kataware-doki Twin Tiamat Comet directly ahead.
     * Exact draw calls: 1 (ItomoriRimTimber_Solid).
     */
    buildRimOverlookAndFence() {
        const timber = createCraftBuilder(this.group, agedCedar(), {
            roughness: 0.80,
            metalness: 0.02,
            uvScale: 1.8,
            name: 'ItomoriRimTimber',
            cameraSolid: true
        });

        const { x: ox, y: oy, z: oz } = ITOMORI_OVERLOOK;
        // Overlook deck faces NE toward Goshinboku (125, -130)
        const dirToCraterX = ITOMORI_CRATER.cx - ox; // +22
        const dirToCraterZ = ITOMORI_CRATER.cz - oz; // -27
        const deckYaw = Math.atan2(dirToCraterX, dirToCraterZ); // local +Z faces crater center!
        const cosY = Math.cos(deckYaw);
        const sinY = Math.sin(deckYaw);
        const toWorld = (lx, lz) => ({
            x: ox + lx * cosY + lz * sinY,
            z: oz - lx * sinY + lz * cosY
        });

        // 1. Planked Cedar Overlook Platform (6.8m wide x 4.4m deep, top flush at y = 22.54)
        const plankCount = 15;
        const deckW = 6.8;
        const deckD = 4.4;
        // Single clean cedar transition step bridging Suga stone landing (22.40) -> Elevated Overlook deck (22.54)
        const stepP = toWorld(0, -deckD * 0.5 - 0.24);
        timber.box(0x6c4830, 3.8, 0.14, 0.52, stepP.x, 22.40 + 0.04, stepP.z, 0, deckYaw, 0);
        const plankD = deckD / plankCount;
        const plankTones = [0x6f4b32, 0x795439, 0x67442c, 0x734e35];
        for (let i = 0; i < plankCount; i++) {
            const lz = -deckD * 0.5 + (i + 0.5) * plankD;
            const wp = toWorld(0, lz);
            timber.box(plankTones[i % plankTones.length], deckW, 0.12, plankD - 0.018, wp.x, oy - 0.06, wp.z, 0, deckYaw, 0);
        }

        // Heavy cedar edge beams + grounded timber support piers
        for (const lx of [-3.1, 0.0, 3.1]) {
            for (const lz of [-1.95, 0.0, 1.95]) {
                const wp = toWorld(lx, lz);
                timber.box(0x4a3121, 0.20, 1.85, 0.20, wp.x, oy - 1.02, wp.z, 0, deckYaw, 0);
            }
        }
        for (const lz of [-2.12, 2.12]) {
            const wp = toWorld(0, lz);
            timber.box(0x523624, deckW + 0.14, 0.95, 0.22, wp.x, oy - 0.54, wp.z, 0, deckYaw, 0);
        }
        for (const lx of [-3.32, 3.32]) {
            const wp = toWorld(lx, 0);
            timber.box(0x4a3121, 0.22, 0.95, deckD + 0.10, wp.x, oy - 0.54, wp.z, 0, deckYaw, 0);
        }

        // 2. Front Crater-Edge Scenic Timber Rail (along lz = +2.10 facing the lake)
        const railZ = 2.10;
        const frontPostXs = [-3.25, -1.95, -0.65, 0.65, 1.95, 3.25];
        for (const lx of frontPostXs) {
            const wp = toWorld(lx, railZ);
            timber.box(0x583a27, 0.12, 1.06, 0.12, wp.x, oy + 0.53, wp.z, 0, deckYaw, 0);
            timber.box(0x8a6142, 0.15, 0.045, 0.15, wp.x, oy + 1.07, wp.z, 0, deckYaw, 0);
        }
        const railCenter = toWorld(0, railZ);
        timber.box(0x7c5438, deckW + 0.06, 0.075, 0.12, railCenter.x, oy + 1.02, railCenter.z, 0, deckYaw, 0);
        timber.box(0x66442d, deckW - 0.10, 0.055, 0.075, railCenter.x, oy + 0.56, railCenter.z, 0, deckYaw, 0);

        // Short side wing rails (leaving back entry from Suga Stairs & east rim trail open!)
        const westWing = toWorld(-3.25, 0.65);
        timber.box(0x7c5438, 0.12, 0.075, 2.9, westWing.x, oy + 1.02, westWing.z, 0, deckYaw, 0);
        timber.box(0x66442d, 0.075, 0.055, 2.9, westWing.x, oy + 0.56, westWing.z, 0, deckYaw, 0);
        for (const lz of [-0.75, 0.68]) {
            const wp = toWorld(-3.25, lz);
            timber.box(0x583a27, 0.12, 1.06, 0.12, wp.x, oy + 0.53, wp.z, 0, deckYaw, 0);
        }

        // 3. Curved SW Rim Scenic Fence guiding the player from the Overlook toward the Causeway Head
        const { cx, cz, rimY } = ITOMORI_CRATER;
        const fenceRadius = 31.8;
        const startAng = Math.atan2(oz - cz, ox - cx) - 0.14; // just east of overlook deck
        const endAng = Math.PI * 0.5 + 0.11; // stops cleanly west of causeway opening (x ~ 121.5)
        const segs = 7;
        let prevPt = null;
        for (let i = 0; i <= segs; i++) {
            const ang = startAng + (endAng - startAng) * (i / segs);
            const fx = cx + Math.cos(ang) * fenceRadius;
            const fz = cz + Math.sin(ang) * fenceRadius;
            timber.box(0x583a27, 0.12, 1.12, 0.12, fx, rimY + 0.50, fz);
            timber.box(0x885f40, 0.15, 0.045, 0.15, fx, rimY + 1.08, fz);
            if (prevPt) {
                const mx = (prevPt.x + fx) * 0.5;
                const mz = (prevPt.z + fz) * 0.5;
                const len = Math.hypot(fx - prevPt.x, fz - prevPt.z);
                const segYaw = Math.atan2(fx - prevPt.x, fz - prevPt.z);
                timber.box(0x785035, 0.085, 0.07, len + 0.06, mx, rimY + 0.98, mz, 0, segYaw, 0);
                timber.box(0x64422c, 0.065, 0.055, len + 0.04, mx, rimY + 0.54, mz, 0, segYaw, 0);
            }
            prevPt = { x: fx, z: fz };
        }

        // Small rustic viewing bench on the western corner of the Overlook Deck
        const benchP = toWorld(-2.05, 0.35);
        timber.box(0x7c5337, 1.55, 0.075, 0.44, benchP.x, oy + 0.44, benchP.z, 0, deckYaw, 0);
        for (const bx of [-0.55, 0.55]) {
            const lp = toWorld(-2.05 + bx * 0.9, 0.35);
            timber.box(0x4d3322, 0.09, 0.44, 0.38, lp.x, oy + 0.22, lp.z, 0, deckYaw, 0);
        }

        timber.finish();
    }

    /**
     * Kumorin-style Wet Granite SW Rim Promenade + South Stepping-Stone Causeway:
     * Connects Suga Overlook east edge (x ≈ 108.5, z ≈ -102.5, y = 22.40) smoothly along the
     * scenic timber fence arc (r ≈ 33.4m) into the 6.8m Granite Torii Gate apron (125, -99.5, y = 22.40),
     * then descends cleanly along itomoriCausewayHeight(z) to Goshinboku Island.
     * Exact draw calls: 1 (ItomoriCauseway_Solid — lantern glows route into GoshinbokuShrine!).
     */
    buildSteppingStoneCauseway() {
        const stone = createCraftBuilder(this.group, graniteMoss(), {
            roughness: 0.66,
            metalness: 0.03,
            uvScale: 2.3,
            name: 'ItomoriCauseway',
            cameraSolid: false
        });

        const { cx, width, minZ, maxZ, waterEdgeZ } = ITOMORI_CAUSEWAY;
        const { cx: craterX, cz: craterZ } = ITOMORI_CRATER;
        const stoneTones = [0x767c74, 0x82867e, 0x6c7268, 0x7d8279, 0x888c84];
        const jointDark = 0x303a2c;
        const mossRibbonA = 0x4e6334;
        const mossRibbonB = 0x44592e;
        const rimTopY = 22.41; // +1cm above 22.40 -> ZERO Z-fighting & ZERO step bump!
        const tint = new THREE.Color();
        const warmPool = new THREE.Color(0xdcb072);
        this._causewayLanterns = [];

        const toriiZ = -99.5;
        const toriiY = 22.40;
        const toriiLanternPts = [
            [cx - 3.35, toriiZ + 0.55],
            [cx + 3.35, toriiZ + 0.55]
        ];

        // 0. Kumorin-style Curved SW Rim Wet Granite Promenade connecting Suga Overlook east edge -> Torii Gate Apron
        const promRadius = 33.6;
        const promWidth = 3.5;
        const promHalfW = promWidth * 0.5;
        const arcStart = 2.125;           // meets Suga Overlook east edge cleanly without clipping deck (22.54)
        const arcEnd = Math.PI * 0.5 + 0.095; // blends straight into the 8.6m Torii Granite Apron
        const arcSteps = 18;
        const dAng = (arcEnd - arcStart) / arcSteps;
        const randProm = randomStream(44219);

        for (let i = 0; i < arcSteps; i++) {
            const ang = arcStart + (i + 0.5) * dAng;
            const cA = Math.cos(ang);
            const sA = Math.sin(ang);
            const segArcLen = Math.abs(dAng) * promRadius;
            // Yaw aligning local +Z radially (cA, sA) and local +X tangentially (sA, -cA) along the curved rim
            const tangentYaw = Math.atan2(cA, sA);
            const rx = craterX + cA * promRadius;
            const rz = craterZ + sA * promRadius;

            // Dark recessed joint backing sunk 0.42m deep
            stone.box(jointDark, segArcLen + 0.14, 0.42, promWidth + 0.12, rx, rimTopY - 0.022 - 0.21, rz, 0, tangentYaw, 0);

            // 4 staggered wet granite flagstones across the 3.5m rim promenade
            let rStart = -promHalfW;
            const cols = 4;
            for (let j = 0; j < cols; j++) {
                const rNext = j === cols - 1
                    ? promHalfW
                    : -promHalfW + ((j + 1) * promWidth) / cols + 0.16 * Math.sin(i * 29 + j * 67);
                const rOff = (rStart + rNext) * 0.5;
                const colW = rNext - rStart;
                const sx = craterX + cA * (promRadius + rOff);
                const sz = craterZ + sA * (promRadius + rOff);
                const shoulder = Math.abs(rOff) > promHalfW - 0.45;
                let bright = 0.88 + 0.12 * Math.cos(i * 5 + j * 53) + 0.08 * Math.sin(i * 0.8 + j * 1.1);
                let warm = 0;
                for (const [lx, lz] of toriiLanternPts) {
                    const f = Math.max(0, 1 - Math.hypot(sx - lx, sz - lz) / 4.2);
                    bright += 0.32 * f;
                    warm = Math.max(warm, f);
                }
                tint.setHex(shoulder ? 0x56643c : stoneTones[(i * 3 + j * 5) % stoneTones.length]).multiplyScalar(bright);
                if (warm > 0.01) tint.lerp(warmPool, warm * 0.22);
                stone.box(
                    tint,
                    segArcLen + 0.05,
                    0.22,
                    Math.max(0.26, colW - 0.022),
                    sx,
                    rimTopY - 0.11,
                    sz,
                    0,
                    tangentYaw,
                    0
                );
                rStart = rNext;
            }

            // Irregular mossy shoulder ribbons flanking both curved edges of the rim promenade
            for (const side of [-1, 1]) {
                const mW = 0.36 + 0.16 * Math.cos(i * 6.4 + side);
                const mx = craterX + cA * (promRadius + side * (promHalfW - mW * 0.42));
                const mz = craterZ + sA * (promRadius + side * (promHalfW - mW * 0.42));
                stone.box(
                    i % 2 === 0 ? mossRibbonA : mossRibbonB,
                    segArcLen + 0.06,
                    0.05,
                    mW,
                    mx,
                    rimTopY - 0.008,
                    mz,
                    0,
                    tangentYaw,
                    0
                );
            }
        }

        // 1. Broad Kumorin Wet Granite Torii Gate Apron (x = 120.7..129.3, z = -101.0..-94.6, flush at y = 22.41)
        const apronMinZ = -101.0;
        const apronMaxZ = -94.6;
        const apronW = 8.6;
        const apronHalfW = apronW * 0.5;
        const apronRows = 8;
        const apronDz = (apronMaxZ - apronMinZ) / apronRows;

        for (let i = 0; i < apronRows; i++) {
            const z = apronMinZ + (i + 0.5) * apronDz;
            // Dark recessed joint backing sunk 0.48m deep
            stone.box(jointDark, apronW + 0.16, 0.48, apronDz + 0.02, cx, rimTopY - 0.022 - 0.24, z);

            let xStart = -apronHalfW;
            const cols = 8;
            for (let j = 0; j < cols; j++) {
                const xNext = j === cols - 1
                    ? apronHalfW
                    : -apronHalfW + ((j + 1) * apronW) / cols + 0.20 * Math.sin(i * 41 + j * 79);
                const xLocal = (xStart + xNext) * 0.5;
                const sx = cx + xLocal;
                const colW = xNext - xStart;
                const shoulder = Math.abs(xLocal) > apronHalfW - 0.65;
                let bright = 0.88 + 0.13 * Math.cos(i * 7 + j * 61) + 0.08 * Math.cos(xLocal * 0.85 + i * 0.7);
                let warm = 0;
                for (const [lx, lz] of toriiLanternPts) {
                    const f = Math.max(0, 1 - Math.hypot(sx - lx, z - lz) / 4.2);
                    bright += 0.38 * f;
                    warm = Math.max(warm, f);
                }
                tint.setHex(shoulder ? 0x54623a : stoneTones[(i * 5 + j * 3) % stoneTones.length]).multiplyScalar(bright);
                if (warm > 0.01) tint.lerp(warmPool, warm * 0.25);
                stone.box(
                    tint,
                    Math.max(0.28, colW - 0.022),
                    0.24,
                    apronDz - 0.020,
                    sx,
                    rimTopY - 0.12,
                    z
                );
                xStart = xNext;
            }

            // Mossy shoulder curbs flanking east & west edges of the Torii apron
            for (const side of [-1, 1]) {
                const mW = 0.48 + 0.24 * Math.cos(i * 5.2 + side);
                stone.box(
                    i % 2 === 0 ? mossRibbonA : mossRibbonB,
                    mW,
                    0.055,
                    apronDz - 0.016,
                    cx + side * (apronHalfW - mW * 0.32),
                    rimTopY - 0.006,
                    z
                );
            }
        }

        // Organic weathered mossy curb strips wrapping the South front edge (z = -94.6) + staggered
        // irregular granite stepping-stone slabs feathering cleanly into hillside grass (ZERO step spike!)
        const southCurbSegs = 9;
        for (let k = 0; k < southCurbSegs; k++) {
            const u = (k + 0.5) / southCurbSegs;
            const sx = cx - apronHalfW + u * apronW;
            const mDepth = 0.38 + 0.24 * Math.sin(k * 2.1 + 0.4);
            stone.box(
                k % 2 === 0 ? mossRibbonA : mossRibbonB,
                apronW / southCurbSegs + 0.04,
                0.055,
                mDepth,
                sx,
                rimTopY - 0.009,
                apronMaxZ + mDepth * 0.38
            );
        }

        // 10 irregular granite stepping-stone slabs fanning off the south, east & west apron edges
        const apronFeatherSlabs = [
            // South organic approach stones feathering from Torii apron into rim meadow
            [-2.45, -94.08, 1.24, 0.72,  0.12, 0x6f766c],
            [-0.95, -93.88, 1.36, 0.78, -0.08, 0x7c8178],
            [ 0.55, -93.96, 1.28, 0.76,  0.07, 0x747a70],
            [ 2.10, -94.14, 1.18, 0.70, -0.14, 0x677063],
            [-1.55, -92.98, 1.08, 0.64,  0.18, 0x5c694b],
            [ 0.05, -92.84, 1.22, 0.68, -0.05, 0x767c74],
            [ 1.48, -93.08, 1.04, 0.62,  0.22, 0x626e52],
            [-0.45, -91.95, 0.96, 0.58,  0.11, 0x5a6849],
            // East & west mossy corner shoulder slabs breaking the rectangular footprint
            [ 4.68, -95.45, 0.96, 0.78, -0.16, 0x5a6848],
            [ 4.74, -97.15, 0.88, 0.72,  0.14, 0x687262],
            [-4.68, -95.25, 0.94, 0.74,  0.15, 0x5a6848]
        ];
        for (const [ox, sz, sw, sd, ry, col] of apronFeatherSlabs) {
            const topSlabY = 22.404; // +4mm above 22.40 -> flush with grass, zero step spike!
            stone.box(jointDark, sw + 0.08, 0.32, sd + 0.08, cx + ox, topSlabY - 0.175, sz, 0, ry, 0);
            stone.box(col, sw, 0.14, sd, cx + ox, topSlabY - 0.07, sz, 0, ry, 0);
        }

        // Scattered fallen autumn leaves along the SW rim promenade, Torii apron & feathered perimeter stones
        const leafColors = [0x9c3e26, 0xba6930, 0x857d3a, 0x6b4528];
        for (let i = 0; i < 145; i++) {
            let lx;
            let lz;
            let ly = rimTopY + 0.010;
            if (i < 65) {
                const ang = arcStart + randProm() * (arcEnd - arcStart);
                const side = i % 2 === 0 ? 1 : -1;
                const rOff = side * (promHalfW - 1.55 * Math.pow(randProm(), 3.2));
                lx = craterX + Math.cos(ang) * (promRadius + rOff);
                lz = craterZ + Math.sin(ang) * (promRadius + rOff);
                if (Math.abs(rOff) > promHalfW - 0.45) ly += 0.014;
            } else if (i < 110) {
                const side = i % 2 === 0 ? 1 : -1;
                const xOff = side * (apronHalfW - 3.6 * Math.pow(randProm(), 2.8));
                lx = cx + xOff;
                lz = apronMinZ + 0.25 + randProm() * (apronMaxZ - apronMinZ - 0.5);
                if (Math.abs(xOff) > apronHalfW - 0.55) ly += 0.014;
            } else {
                // Feather leaves organically around south/east/west perimeter stones into the grass edge
                const slab = apronFeatherSlabs[i % apronFeatherSlabs.length];
                lx = cx + slab[0] + (randProm() - 0.5) * 1.65;
                lz = slab[1] + (randProm() - 0.5) * 1.25;
                ly = 22.416;
            }
            const leafGeo = new THREE.PlaneGeometry(0.08 + randProm() * 0.08, 0.11 + randProm() * 0.10);
            leafGeo.rotateX(-Math.PI * 0.5);
            leafGeo.rotateY(randProm() * Math.PI * 2);
            stone.put(leafGeo, leafColors[i % leafColors.length], lx, ly, lz);
        }

        // Low granite entry bollards + MONUMENTAL 6.8m Mossy Granite Torii Gate framing descent at z = -99.5!
        const tSpan = 2.45;
        for (const side of [-1, 1]) {
            stone.column(0x70756c, 0.24, 0.29, 0.88, cx + side * 2.08, toriiY + 0.42, -97.8, 8);
            stone.column(0x90948b, 0.28, 0.25, 0.12, cx + side * 2.08, toriiY + 0.90, -97.8, 8);
            // Torii stone base plinth & inward-canted mossy granite pillar
            stone.column(0x525951, 0.42, 0.50, 0.62, cx + side * tSpan, toriiY + 0.30, toriiZ, 10);
            stone.column(0x747a71, 0.29, 0.36, 6.20, cx + side * (tSpan - 0.10), toriiY + 3.40, toriiZ, 12, 0, 0, side * 0.035);
            // Defer carved stone tōrō beacons to GoshinbokuShrine so all lantern lights/halos share 1 batch!
            this._causewayLanterns.push({ x: cx + side * 3.35, y: rimTopY, z: toriiZ + 0.55, scale: 1.08, addHalo: true });
        }
        // Lower nuki tie-beam + central tablet gakuzuka + curved upturned kasagi lintel
        stone.box(0x7c8178, 6.20, 0.38, 0.32, cx, toriiY + 5.20, toriiZ);
        stone.box(0x5e655b, 0.56, 0.96, 0.36, cx, toriiY + 5.82, toriiZ);
        const kGeo = new THREE.BoxGeometry(7.25, 0.44, 0.58, 14, 1, 1);
        const kp = kGeo.attributes.position;
        for (let i = 0; i < kp.count; i++) {
            const u = kp.getX(i) / 3.625;
            kp.setY(i, kp.getY(i) + 0.42 * u * u * u * u);
        }
        kGeo.computeVertexNormals();
        stone.put(kGeo, 0x626960, cx, toriiY + 6.45, toriiZ);
        const cGeo = new THREE.BoxGeometry(7.55, 0.18, 0.68, 14, 1, 1);
        const cp = cGeo.attributes.position;
        for (let i = 0; i < cp.count; i++) {
            const u = cp.getX(i) / 3.775;
            cp.setY(i, cp.getY(i) + 0.44 * u * u * u * u);
        }
        cGeo.computeVertexNormals();
        stone.put(cGeo, 0x454c46, cx, toriiY + 6.72, toriiZ);
        // Braided shimenawa rope & white shide across the granite Torii
        stone.catenaryRope([cx - 2.25, toriiY + 5.02, toriiZ], [cx + 2.25, toriiY + 5.02, toriiZ], {
            sag: 0.38, strands: 3, radius: 0.08, color: 0xb68e56, shideCount: 5, tasselCount: 2
        });

        // 2. Terraced Descent Slabs from Rim (z = -101.0, y = 22.40) down to Water Edge (z = -118.0, y = 18.05)
        const descentCount = 24;
        const descentDz = (maxZ - waterEdgeZ) / descentCount;
        for (let i = 0; i < descentCount; i++) {
            const z = maxZ - (i + 0.5) * descentDz;
            const yTop = itomoriCausewayHeight(z);
            const yNext = itomoriCausewayHeight(z - descentDz * 0.5);
            const yPrev = itomoriCausewayHeight(z + descentDz * 0.5);
            const pitch = Math.atan2(yPrev - yNext, descentDz);
            const slabDepth = Math.max(1.25, yTop - 16.5);
            const wJitter = width + 0.24 + ((i % 3) - 1) * 0.08;

            stone.box(
                stoneTones[(i * 3) % stoneTones.length],
                wJitter,
                slabDepth,
                descentDz + 0.16,
                cx,
                yTop - slabDepth * 0.5,
                z,
                pitch * 0.45,
                0,
                0
            );

            // Stepped mossy granite cheek parapets lining both sides of the descent
            if (i % 2 === 0 && z > -117.2) {
                for (const side of [-1, 1]) {
                    stone.box(0x5b6457, 0.36, 0.62, descentDz * 1.9, cx + side * (width * 0.5 + 0.24), yTop + 0.18, z);
                    stone.box(0x7c8177, 0.42, 0.09, descentDz * 1.95, cx + side * (width * 0.5 + 0.24), yTop + 0.52, z);
                }
            }
            // Warm glowing stone path lanterns every ~4.2m down the sacred descent (batched in GoshinbokuShrine)
            if (i === 4 || i === 10 || i === 16 || i === 22) {
                for (const side of [-1, 1]) {
                    this._causewayLanterns.push({
                        x: cx + side * (width * 0.5 + 0.44),
                        y: yTop,
                        z,
                        scale: 0.64,
                        addHalo: false
                    });
                }
            }
        }

        // 3. Water-Edge Stepping Stones from z = -118.0 (y = 18.05) across the calm mirror channel onto Goshinboku Island (z = -124.0, y = 18.60)
        const stepCount = 9;
        const stepDz = (waterEdgeZ - minZ) / stepCount;
        for (let i = 0; i < stepCount; i++) {
            const z = waterEdgeZ - (i + 0.5) * stepDz;
            const yTop = itomoriCausewayHeight(z);
            const pierH = Math.max(1.4, yTop - 16.4);

            // Broad central flat-topped granite stepping slab + offset companion shoulder stones
            stone.box(
                stoneTones[(i * 5 + 2) % stoneTones.length],
                width - 0.12,
                0.28,
                stepDz + 0.08,
                cx,
                yTop - 0.14,
                z
            );
            // Submerged rubble pier supporting the stepping stone cleanly below the water surface (17.80m)
            stone.box(
                0x5a6258,
                width - 0.42,
                pierH,
                stepDz + 0.02,
                cx,
                yTop - 0.28 - pierH * 0.5,
                z
            );

            // Natural mossy river boulders tucked along the waterline flanks
            const side = i % 2 === 0 ? -1 : 1;
            stone.column(
                0x677262,
                0.36 + (i % 3) * 0.06,
                0.48 + (i % 3) * 0.07,
                0.65,
                cx + side * (width * 0.5 + 0.22),
                17.80 - 0.12,
                z + 0.15,
                7
            );
        }

        stone.finish();
    }

    /**
     * Emerald Mirror Caldera Lake (CircleGeometry(29.5, 64) at (125, 17.80, -130)):
     * Custom Fresnel mirror ShaderMaterial reading uSkyTopColor, uSkyHorizonColor,
     * uSunDirection, and uKatawareFactor for Makoto Shinkai's twilight comet reflection shimmer!
     * Exact draw calls: 1.
     */
    buildCalderaMirrorLake() {
        const { cx, cz, lakeRadius, waterY, islandRadius } = ITOMORI_CRATER;
        const geo = new THREE.CircleGeometry(lakeRadius, 64);
        geo.rotateX(-Math.PI * 0.5);

        this.lakeMaterial = new THREE.ShaderMaterial({
            uniforms: {
                uTime: { value: 0.0 },
                uSkyTopColor: { value: new THREE.Color(0x1976d2) },
                uSkyHorizonColor: { value: new THREE.Color(0xbbdefb) },
                uSunDirection: { value: new THREE.Vector3(0.35, 0.78, 0.52).normalize() },
                uKatawareFactor: { value: 0.0 },
                uCenter: { value: new THREE.Vector2(cx, cz) },
                uLakeRadius: { value: lakeRadius },
                uIslandRadius: { value: islandRadius }
            },
            vertexShader: `
                varying vec3 vWorldPos;
                varying vec2 vLakeOffset;
                uniform vec2 uCenter;

                void main() {
                    vec4 worldPos = modelMatrix * vec4(position, 1.0);
                    vWorldPos = worldPos.xyz;
                    vLakeOffset = worldPos.xz - uCenter;
                    gl_Position = projectionMatrix * viewMatrix * worldPos;
                }
            `,
            fragmentShader: `
                uniform float uTime;
                uniform vec3 uSkyTopColor;
                uniform vec3 uSkyHorizonColor;
                uniform vec3 uSunDirection;
                uniform float uKatawareFactor;
                uniform float uLakeRadius;
                uniform float uIslandRadius;

                varying vec3 vWorldPos;
                varying vec2 vLakeOffset;

                void main() {
                    float dist = length(vLakeOffset);
                    vec3 viewDir = normalize(cameraPosition - vWorldPos);

                    // Tranquil multi-octave Makoto Shinkai caldera mirror micro-ripples (non-aligned wave axes)
                    vec2 p = vLakeOffset;
                    float oct1 = sin(dot(p, vec2(0.42, 0.27)) + uTime * 0.42);
                    float oct2 = sin(dot(p, vec2(-0.31, 0.58)) - uTime * 0.36 + 1.3);
                    float oct3 = sin(dot(p, vec2(0.87, -0.64)) + uTime * 0.55 + 2.7);
                    float oct4 = sin(dot(p, vec2(-0.74, -0.92)) - uTime * 0.48 + 4.1);
                    vec2 radialDir = p / max(dist, 0.25);
                    float ringRipple = sin(dist * 1.35 - uTime * 0.65) * 0.0014 * smoothstep(2.0, 12.0, dist);
                    vec2 nGrad = vec2(
                        oct1 * 0.0022 - oct2 * 0.0016 + oct3 * 0.0011 - oct4 * 0.0008,
                        oct1 * 0.0014 + oct2 * 0.0022 - oct3 * 0.0009 - oct4 * 0.0011
                    ) + radialDir * ringRipple;
                    vec3 normal = normalize(vec3(nGrad.x, 1.0, nGrad.y));

                    vec3 reflDir = reflect(-viewDir, normal);
                    float reflElev = clamp(reflDir.y, 0.0, 1.0);

                    // Sky reflection with Makoto Shinkai Kataware-doki cobalt -> violet -> amber enrichment + cloud sheen
                    vec3 skyRefl = mix(uSkyHorizonColor, uSkyTopColor, 1.0 - exp(-reflElev * 2.4));
                    float cloudRefl = smoothstep(0.45, 0.85, sin(p.x * 0.14 + uTime * 0.08 + sin(p.y * 0.18) * 1.2) * 0.5 + 0.5);
                    skyRefl = mix(skyRefl, vec3(0.92, 0.94, 0.98), cloudRefl * 0.24 * (1.0 - uKatawareFactor));
                    vec3 kataZenith = vec3(0.06, 0.13, 0.46);
                    vec3 kataMid = vec3(0.54, 0.22, 0.56);
                    vec3 kataHoriz = vec3(1.0, 0.54, 0.18);
                    vec3 kataRefl = mix(kataHoriz, kataMid, smoothstep(0.0, 0.28, reflElev));
                    kataRefl = mix(kataRefl, kataZenith, smoothstep(0.24, 0.75, reflElev));
                    skyRefl = mix(skyRefl, kataRefl, uKatawareFactor * 0.88);

                    // Emerald volcanic caldera depth tint (clearer turquoise shallows near island & shore)
                    float shallowIsland = 1.0 - smoothstep(uIslandRadius - 0.5, uIslandRadius + 5.2, dist);
                    float shallowOuter = smoothstep(uLakeRadius - 5.5, uLakeRadius - 0.3, dist);
                    float shallow = clamp(max(shallowIsland, shallowOuter), 0.0, 1.0);
                    vec3 deepEmerald = vec3(0.032, 0.18, 0.22);
                    vec3 jadeShallow = vec3(0.14, 0.48, 0.40);
                    vec3 waterBody = mix(deepEmerald, jadeShallow, shallow);

                    // Schlick Fresnel mirror blend (high mirror polish like Itomori's still crater lake)
                    float ndotv = max(dot(normal, viewDir), 0.0);
                    float fresnel = clamp(0.22 + 0.76 * pow(1.0 - ndotv, 3.1), 0.0, 0.96);
                    vec3 col = mix(waterBody, skyRefl, fresnel);

                    // Solar specular sparkle
                    vec3 sunDir = normalize(uSunDirection);
                    vec3 halfVec = normalize(sunDir + viewDir);
                    float sunSpec = pow(max(dot(normal, halfVec), 0.0), 140.0) * smoothstep(-0.08, 0.14, sunDir.y);
                    vec3 sunTint = mix(vec3(1.0, 0.95, 0.84), vec3(1.0, 0.68, 0.36), uKatawareFactor);
                    col += sunTint * sunSpec * 0.95;

                    // Kataware-doki Twin Tiamat Comet reflection shimmer across the caldera mirror!
                    vec3 cometDir = normalize(vec3(0.45, 0.42, -0.78));
                    vec3 cometHalf = normalize(cometDir + viewDir);
                    float cometSpec = pow(max(dot(normal, cometHalf), 0.0), 46.0);
                    float cometBroad = pow(max(dot(reflDir, cometDir), 0.0), 14.0);
                    float sA = sin(dot(p, vec2(1.15, 0.72)) + uTime * 1.35);
                    float sB = sin(dot(p, vec2(-0.84, 1.48)) - uTime * 1.12 + 1.7);
                    float sC = sin(dot(p, vec2(1.92, -1.63)) + uTime * 1.68 + 3.1);
                    float shimmer = 0.88 + 0.06 * sA + 0.04 * sB + 0.02 * sC;
                    vec3 cyanGlint = vec3(0.56, 0.92, 1.0) * cometSpec * 1.15;
                    vec3 crimsonGoldGlint = vec3(1.0, 0.42, 0.28) * cometBroad * 0.55;
                    col += (cyanGlint + crimsonGoldGlint) * shimmer * uKatawareFactor;

                    // Soft misty shoreline rim blend
                    float shoreFoam = smoothstep(uLakeRadius - 0.85, uLakeRadius, dist) * 0.18
                        + (1.0 - smoothstep(uIslandRadius - 0.2, uIslandRadius + 0.65, dist)) * 0.16;
                    col = mix(col, vec3(0.76, 0.90, 0.86), clamp(shoreFoam, 0.0, 0.24));

                    gl_FragColor = vec4(col, 0.94);
                    #include <tonemapping_fragment>
                    #include <colorspace_fragment>
                }
            `,
            transparent: true,
            depthWrite: false
        });

        const lakeMesh = new THREE.Mesh(geo, this.lakeMaterial);
        lakeMesh.name = 'ItomoriCalderaLake';
        lakeMesh.position.set(cx, waterY, cz);
        lakeMesh.receiveShadow = true;
        lakeMesh.matrixAutoUpdate = false;
        lakeMesh.updateMatrix();
        this.group.add(lakeMesh);
    }

    /**
     * Goshinboku Sacred Tree (14m ancient cedar + braided 3-strand shimenawa + white shide
     * + matte layered natural cedar canopy tiers) flanked by 4 stone tōrō lanterns.
     * Exact draw calls: 4 (GoshinbokuTree_Solid + GoshinbokuShrine_Solid + _Light + _Halos).
     */
    buildGoshinbokuSanctuary() {
        const { x: gx, y: gy, z: gz } = GOSHINBOKU_SHRINE;

        const tree = createCraftBuilder(this.group, agedCedar(), {
            roughness: 0.92,
            metalness: 0.0,
            uvScale: 2.1,
            name: 'GoshinbokuTree',
            cameraSolid: true
        });
        const shrine = createCraftBuilder(this.group, graniteMoss(), {
            roughness: 0.86,
            metalness: 0.02,
            uvScale: 2.3,
            name: 'GoshinbokuShrine',
            cameraSolid: false,
            haloColor: 0xffbe5a,
            haloSize: 2.6,
            haloOpacity: 0.44
        });

        const barkDark = 0x453224;
        const barkMid = 0x563f2d;
        const barkMoss = 0x4b4730;

        // 1. Monumental ~23.5m Ancient Sacred Cedar Trunk & Flaring Buttress Roots
        tree.column(barkMid, 1.62, 2.08, 5.2, gx, gy + 2.55, gz, 12);
        tree.column(barkDark, 1.24, 1.65, 5.4, gx + 0.08, gy + 7.45, gz - 0.06, 11, 0.04, 0, -0.03);
        tree.column(barkMid, 0.82, 1.26, 5.2, gx - 0.06, gy + 12.4, gz + 0.05, 10, -0.05, 0, 0.04);
        tree.column(barkDark, 0.44, 0.82, 4.8, gx + 0.04, gy + 17.0, gz - 0.03, 9);
        tree.column(barkMid, 0.18, 0.44, 3.6, gx - 0.02, gy + 20.8, gz + 0.02, 8);

        // 7 gnarled buttress roots clutching the mossy sanctuary mound + flanking twin root-ribs
        for (let i = 0; i < 7; i++) {
            const ang = (i / 7) * Math.PI * 2 + 0.25;
            const c = Math.cos(ang);
            const s = Math.sin(ang);
            const rDist = 1.42 + (i % 2) * 0.26;
            const rootLen = 2.6 + (i % 3) * 0.35;
            const tilt = 0.62 + (i % 2) * 0.12;
            const rootGeo = new THREE.CylinderGeometry(0.24, 0.46, rootLen, 7);
            tree.put(
                rootGeo,
                i % 2 === 0 ? barkDark : barkMoss,
                gx + c * rDist,
                gy + 0.62,
                gz + s * rDist,
                0,
                -ang,
                tilt
            );
            // Low sprawling surface root knuckle
            const knuckleGeo = new THREE.CylinderGeometry(0.16, 0.30, 1.65, 6);
            tree.put(
                knuckleGeo,
                barkMoss,
                gx + c * (rDist + 0.82),
                gy + 0.12,
                gz + s * (rDist + 0.82),
                0,
                -ang,
                1.24
            );
        }

        // Twisted twin secondary trunk ribs climbing up to y = 7.2m for ancient sacred silhouette
        for (let i = 0; i < 3; i++) {
            const ang = i * (Math.PI * 2 / 3) + 0.4;
            tree.column(
                i === 0 ? barkMoss : barkDark,
                0.38,
                0.68,
                5.4,
                gx + Math.cos(ang) * 0.78,
                gy + 3.2,
                gz + Math.sin(ang) * 0.78,
                8,
                Math.sin(ang) * 0.14,
                0,
                -Math.cos(ang) * 0.14
            );
        }

        // 2. Massive 3-Strand Braided Shimenawa Rope + Folded White Shide Encircling the Sacred Trunk!
        const ropeY = gy + 2.65;
        const ropeR = 1.56;
        const ropeAnchors = 6;
        for (let i = 0; i < ropeAnchors; i++) {
            const a0 = (i / ropeAnchors) * Math.PI * 2 + 0.18;
            const a1 = ((i + 1) / ropeAnchors) * Math.PI * 2 + 0.18;
            const p0 = [gx + Math.cos(a0) * ropeR, ropeY, gz + Math.sin(a0) * ropeR];
            const p1 = [gx + Math.cos(a1) * ropeR, ropeY, gz + Math.sin(a1) * ropeR];
            tree.catenaryRope(p0, p1, {
                sag: 0.24,
                strands: 3,
                radius: 0.088,
                color: 0xb08954,
                shideCount: i % 2 === 0 ? 2 : 1,
                tasselCount: i % 2 === 0 ? 1 : 0
            });
        }

        // 3. Sweeping Ancient Timber Boughs + Kumorin Alpha-Tested Cedar Needle Crown (+1 DC, zero solid discs!)
        const boughTiers = [
            { y: 7.4,  count: 7, reach: 5.8, sprayLen: 3.15, sprays: 9, spreadTilt: 0.22 },
            { y: 9.8,  count: 8, reach: 5.4, sprayLen: 2.95, sprays: 9, spreadTilt: 0.19 },
            { y: 12.2, count: 8, reach: 4.8, sprayLen: 2.75, sprays: 8, spreadTilt: 0.16 },
            { y: 14.5, count: 7, reach: 4.0, sprayLen: 2.50, sprays: 8, spreadTilt: 0.14 },
            { y: 16.8, count: 6, reach: 3.2, sprayLen: 2.25, sprays: 7, spreadTilt: 0.12 },
            { y: 19.0, count: 6, reach: 2.3, sprayLen: 1.95, sprays: 7, spreadTilt: 0.10 },
            { y: 21.1, count: 5, reach: 1.5, sprayLen: 1.70, sprays: 6, spreadTilt: 0.08 }
        ];

        const needlePos = [];
        const needleUv = [];
        const needleCol = [];
        const needleIdx = [];
        const randCanopy = randomStream(91753);
        const colBase = new THREE.Color();
        const colMid = new THREE.Color();
        const colTip = new THREE.Color();
        const tmpCol = new THREE.Color();

        // Append a gracefully arched & drooping 2-segment alpha-tested cedar spray (6 verts, 4 tris)
        const pushSpray = (ox, oy, oz, dirX, dirY, dirZ, len, wing, tiltRoll, baseHex, midHex, tipHex, droop = 0.24) => {
            const horiz = Math.hypot(dirX, dirZ) || 1;
            const fx = dirX / horiz;
            const fz = dirZ / horiz;
            // Side vector perpendicular to horizontal direction
            const sx = -fz;
            const sz = fx;
            const cosR = Math.cos(tiltRoll);
            const sinR = Math.sin(tiltRoll);
            const wx = sx * cosR;
            const wy = sinR;
            const wz = sz * cosR;

            const shade = 0.80 + randCanopy() * 0.36;
            colBase.setHex(baseHex).multiplyScalar(shade);
            colMid.setHex(midHex).multiplyScalar(shade);
            colTip.setHex(tipHex).multiplyScalar(shade);

            const baseV = needlePos.length / 3;
            const steps = [
                { t: 0.0, wScale: 0.72, yDrop: 0.0, col: colBase },
                { t: 0.52, wScale: 1.0, yDrop: len * (dirY * 0.52 + 0.08), col: colMid },
                { t: 1.0, wScale: 0.86, yDrop: len * (dirY - droop), col: colTip }
            ];
            for (const st of steps) {
                const dist = st.t * len;
                const cxS = ox + fx * dist;
                const cyS = oy + st.yDrop;
                const czS = oz + fz * dist;
                const hw = wing * st.wScale;
                for (const k of [-1, 1]) {
                    needlePos.push(cxS + wx * k * hw, cyS + wy * k * hw, czS + wz * k * hw);
                    needleUv.push(k < 0 ? 0 : 1, st.t);
                    tmpCol.copy(st.col);
                    if (k > 0) tmpCol.multiplyScalar(1.06);
                    needleCol.push(tmpCol.r, tmpCol.g, tmpCol.b);
                }
            }
            // Quad 1 (base -> mid) & Quad 2 (mid -> tip)
            needleIdx.push(
                baseV + 0, baseV + 1, baseV + 3,
                baseV + 0, baseV + 3, baseV + 2,
                baseV + 2, baseV + 3, baseV + 5,
                baseV + 2, baseV + 5, baseV + 4
            );
        };

        for (const [tierIdx, tier] of boughTiers.entries()) {
            const heightRatio = tierIdx / (boughTiers.length - 1); // 0 bottom -> 1 crown
            const baseHex = heightRatio < 0.35 ? 0x132c25 : 0x18382e;
            const midHex = heightRatio < 0.45 ? 0x265239 : 0x326643;
            const tipHex = heightRatio > 0.60 ? 0x56915c : 0x4c8556;

            for (let b = 0; b < tier.count; b++) {
                const ang = (b / tier.count) * Math.PI * 2 + tierIdx * 0.47;
                const c = Math.cos(ang);
                const s = Math.sin(ang);
                const reach = tier.reach * (0.88 + 0.22 * ((b * 5 + tierIdx) % 3) / 2);

                // Sweeping gnarled timber branch reaching outward from trunk
                const branchLen = reach * 0.90;
                const branchGeo = new THREE.CylinderGeometry(0.10, 0.24, branchLen, 6);
                tree.put(
                    branchGeo,
                    barkDark,
                    gx + c * (branchLen * 0.46),
                    gy + tier.y - 0.26,
                    gz + s * (branchLen * 0.46),
                    0,
                    -ang,
                    -(1.28 - tier.spreadTilt * 0.5)
                );

                // Cluster layered drooping Kumorin alpha-tested cedar sprays along the bough (mid + tip fan + volume cross)
                const boughY = gy + tier.y + ((b % 3) - 1) * 0.22;
                for (let k = 0; k < tier.sprays; k++) {
                    const frac = k / tier.sprays;
                    const radialFrac = 0.24 + 0.66 * (k % 3) / 2; // inner collar, mid bough, outer sweep
                    const fanAng = ang + (randCanopy() - 0.5) * 1.15;
                    const fC = Math.cos(fanAng);
                    const fS = Math.sin(fanAng);
                    const sx = gx + c * (reach * radialFrac) + (randCanopy() - 0.5) * 0.45;
                    const sy = boughY + (radialFrac - 0.4) * 0.38 + (randCanopy() - 0.5) * 0.55;
                    const sz = gz + s * (reach * radialFrac) + (randCanopy() - 0.5) * 0.45;
                    const len = tier.sprayLen * (0.78 + randCanopy() * 0.42);
                    const wing = len * (0.50 + randCanopy() * 0.14);
                    // Mix shallow horizontal bough fronds & cross-tilted filler fronds for full 3D silhouette from all angles
                    const roll = (k % 3 === 0 ? 0.62 : 0.26) * (k % 2 === 0 ? 1 : -1) + (randCanopy() - 0.5) * 0.25;
                    const lift = 0.08 + heightRatio * 0.22 + (randCanopy() - 0.5) * 0.22;
                    const droop = 0.24 + (1 - heightRatio) * 0.16;
                    pushSpray(sx, sy, sz, fC, lift, fS, len, wing, roll, baseHex, midHex, tipHex, droop);

                    // Extra underside shadowed layer on lower sweeping boughs
                    if (tierIdx <= 2 && frac < 0.34) {
                        pushSpray(
                            sx, sy - 0.32, sz,
                            fC, -0.05, fS,
                            len * 0.85, wing * 0.88, -roll * 0.6,
                            0x112721, 0x1c3f30, 0x356444,
                            0.36
                        );
                    }
                }

                // Delicate hanging mossy lichen wisps draped beneath the lowest ancient boughs (tiers 0 & 1)
                if (tierIdx <= 1) {
                    const wispCount = tierIdx === 0 ? 5 : 3;
                    for (let w = 0; w < wispCount; w++) {
                        const rW = reach * (0.45 + 0.48 * (w / wispCount));
                        const wx = gx + c * rW + (randCanopy() - 0.5) * 0.7;
                        const wy = boughY - 0.12 - randCanopy() * 0.35;
                        const wz = gz + s * rW + (randCanopy() - 0.5) * 0.7;
                        const wLen = 0.95 + randCanopy() * 1.15;
                        const wWing = 0.16 + randCanopy() * 0.14;
                        const wAng = randCanopy() * Math.PI * 2;
                        const wc = Math.cos(wAng);
                        const ws = Math.sin(wAng);
                        const baseV = needlePos.length / 3;
                        const wShade = 0.82 + randCanopy() * 0.28;
                        const cTop = tmpCol.setHex(0x3a5435).multiplyScalar(wShade).toArray();
                        const cBot = colTip.setHex(0x6c8754).multiplyScalar(wShade).toArray();
                        // Vertical hanging mossy ribbon (uv.y = 1 at bottom tip -> sways gently in wind!)
                        needlePos.push(
                            wx - wc * wWing, wy, wz - ws * wWing,
                            wx + wc * wWing, wy, wz + ws * wWing,
                            wx - wc * wWing * 0.45, wy - wLen, wz - ws * wWing * 0.45,
                            wx + wc * wWing * 0.45, wy - wLen, wz + ws * wWing * 0.45
                        );
                        needleUv.push(0, 0, 1, 0, 0, 1, 1, 1);
                        needleCol.push(...cTop, ...cTop, ...cBot, ...cBot);
                        needleIdx.push(baseV, baseV + 1, baseV + 3, baseV, baseV + 3, baseV + 2);
                    }
                }
            }
        }

        // Lush alpha-tested sacred crown spire crowning Goshinboku at y = 21.5..23.6m
        for (let i = 0; i < 18; i++) {
            const f = i / 18;
            const ang = i * 2.39996;
            const c = Math.cos(ang);
            const s = Math.sin(ang);
            const yCrown = gy + 21.2 + f * 2.1;
            const len = (2.15 - f * 0.95) * (0.88 + randCanopy() * 0.24);
            pushSpray(
                gx + c * 0.18, yCrown, gz + s * 0.18,
                c, 0.34 + f * 0.38, s,
                len, len * 0.56, (i % 2 ? 0.42 : -0.42),
                0x1a3d31, 0x356b46, 0x5d9a62,
                0.14
            );
        }

        const canopyGeo = new THREE.BufferGeometry();
        canopyGeo.setAttribute('position', new THREE.Float32BufferAttribute(needlePos, 3));
        canopyGeo.setAttribute('uv', new THREE.Float32BufferAttribute(needleUv, 2));
        canopyGeo.setAttribute('color', new THREE.Float32BufferAttribute(needleCol, 3));
        canopyGeo.setIndex(needleIdx);
        canopyGeo.computeVertexNormals();

        const canopyMat = new THREE.MeshLambertMaterial({
            map: getKumorinNeedleMap(),
            alphaTest: 0.30,
            vertexColors: true,
            side: THREE.DoubleSide
        });
        this._canopyWind = { value: 0 };
        canopyMat.onBeforeCompile = (shader) => {
            shader.uniforms.windClock = this._canopyWind;
            shader.vertexShader = 'uniform float windClock;\n' + shader.vertexShader.replace(
                '#include <begin_vertex>',
                `#include <begin_vertex>
                float phase = dot(position.xz, vec2(0.42, 0.37)) + position.y * 0.18;
                float sway = sin(phase + windClock * 1.05) + 0.40 * sin(phase * 0.72 + windClock * 2.25);
                transformed.x += uv.y * sway * 0.16;
                transformed.z += uv.y * cos(phase * 0.85 + windClock * 0.92) * 0.10;`
            );
        };
        const canopyMesh = new THREE.Mesh(canopyGeo, canopyMat);
        canopyMesh.name = 'GoshinbokuCanopy_Needles';
        canopyMesh.castShadow = false;
        canopyMesh.receiveShadow = true;
        canopyMesh.matrixAutoUpdate = false;
        canopyMesh.updateMatrix();
        this.group.add(canopyMesh);

        // 4. Sacred Stone Sanctuary Apron, Offering Slab & Carved Stone Tōrō Lanterns (Island + Torii + Causeway)
        // Circular mossy stone shrine ring around the roots
        shrine.column(0x767b72, 3.05, 3.25, 0.20, gx, gy - 0.04, gz, 16);
        shrine.column(0x888c83, 2.55, 2.70, 0.12, gx, gy + 0.06, gz, 16);

        // South prayer offering stone slab facing the incoming stepping-stone causeway
        shrine.box(0x8c9087, 1.45, 0.24, 0.86, gx, gy + 0.14, gz + 3.45);
        shrine.box(0x6e746a, 1.62, 0.12, 1.02, gx, gy + 0.02, gz + 3.45);

        // 6 Carved Stone Tōrō Lanterns encircling the ancient sacred shrine ring (south approach wide open!)
        const lanternAngles = [Math.PI * 0.19, Math.PI * 0.81, -Math.PI * 0.16, -Math.PI * 0.84, Math.PI * 0.02, -Math.PI * 0.50];
        this._lanternPositions = [];
        for (const ang of lanternAngles) {
            const lx = gx + Math.cos(ang) * 4.65;
            const lz = gz + Math.sin(ang) * 4.65;
            shrine.lantern(lx, gy, lz, { style: 'stone', scale: 1.02, glowColor: 0xffc66b, addHalo: true });
            this._lanternPositions.push({ x: lx, z: lz, radius: 0.48 });
        }
        // Also batch the Torii Gate & Causeway stone lanterns into GoshinbokuShrine so all lights/halos share 1 draw call!
        for (const spot of this._causewayLanterns) {
            shrine.lantern(spot.x, spot.y, spot.z, {
                style: 'stone',
                scale: spot.scale,
                glowColor: 0xffc66b,
                addHalo: spot.addHalo
            });
        }

        tree.finish();
        const shrineResult = shrine.finish();
        this.haloPoints = shrineResult.haloPoints;
    }

    /**
     * Golden twilight motes drifting beneath Goshinboku's canopy (surges during prayer).
     * Exact draw calls: 1.
     */
    buildPrayerMotes() {
        const { x: gx, y: gy, z: gz } = GOSHINBOKU_SHRINE;
        const count = 44;
        const positions = new Float32Array(count * 3);
        this._moteSeeds = [];

        for (let i = 0; i < count; i++) {
            const ang = (i / count) * Math.PI * 2 + (i % 5) * 0.41;
            const rad = 1.7 + ((i * 37) % 100) / 100 * 3.8;
            const yOff = 0.5 + ((i * 53) % 100) / 100 * 7.8;
            positions[i * 3] = gx + Math.cos(ang) * rad;
            positions[i * 3 + 1] = gy + yOff;
            positions[i * 3 + 2] = gz + Math.sin(ang) * rad;
            this._moteSeeds.push({
                ang,
                rad,
                yOff,
                speed: 0.38 + (i % 7) * 0.08,
                phase: i * 1.17
            });
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3).setUsage(THREE.DynamicDrawUsage));

        const mat = new THREE.PointsMaterial({
            map: createMoteTexture(),
            color: 0xffd98a,
            size: 0.24,
            transparent: true,
            opacity: 0.34,
            depthWrite: false,
            blending: THREE.AdditiveBlending
        });

        this.motePoints = new THREE.Points(geo, mat);
        this.motePoints.name = 'GoshinbokuPrayerMotes';
        this.motePoints.userData.isDynamic = true;
        this.motePoints.frustumCulled = false;
        this.group.add(this.motePoints);
    }

    /**
     * Registers Goshinboku trunk & lantern cylinder colliders into collisionSystem
     * (strictly rockColliders / rockRegions, never collisionSystem.buildings!).
     */
    registerColliders(collisionSystem) {
        if (!collisionSystem || this._collidersRegistered) return;
        this._collidersRegistered = true;

        const { x: gx, z: gz, trunkRadius } = GOSHINBOKU_SHRINE;
        const solids = [
            { x: gx, z: gz, radius: trunkRadius },
            ...this._lanternPositions
        ];

        if (Array.isArray(collisionSystem.rockColliders)) {
            collisionSystem.rockColliders.push(...solids);
        }
        if (Array.isArray(collisionSystem.rockRegions)) {
            collisionSystem.rockRegions.push({
                rocks: solids,
                minZ: Math.min(...solids.map(s => s.z - s.radius)),
                maxZ: Math.max(...solids.map(s => s.z + s.radius))
            });
        }
    }

    update(delta, timeOfDay = 12, atmosphereUniforms = null, playerPos = null) {
        const dt = Math.min(Math.max(delta || 0, 0), 0.05);
        this.elapsed += dt;
        if (this._canopyWind) {
            this._canopyWind.value = this.elapsed;
        }

        // Compute Kataware-doki factor from shared atmosphere uniform or timeOfDay
        const kataware = atmosphereUniforms?.uKatawareFactor?.value ?? (
            THREE.MathUtils.smoothstep(timeOfDay, 17.5, 17.95) *
            (1.0 - THREE.MathUtils.smoothstep(timeOfDay, 18.4, 18.75))
        );
        const isWarmHour = timeOfDay < 6.5 || timeOfDay > 17.0;
        const glowBias = Math.max(isWarmHour ? 1.0 : 0.38, kataware);

        if (this.haloPoints?.material) {
            const pulse = 0.90 + 0.10 * Math.sin(this.elapsed * 2.1);
            this.haloPoints.material.opacity = (0.22 + 0.34 * glowBias + 0.18 * this.prayerBurst) * pulse;
        }

        // Update Emerald Mirror Caldera Lake uniforms
        if (this.lakeMaterial) {
            const u = this.lakeMaterial.uniforms;
            u.uTime.value = this.elapsed;
            u.uKatawareFactor.value = kataware;
            if (atmosphereUniforms?.uSkyTopColor?.value) {
                u.uSkyTopColor.value.copy(atmosphereUniforms.uSkyTopColor.value);
            }
            if (atmosphereUniforms?.uSkyHorizonColor?.value) {
                u.uSkyHorizonColor.value.copy(atmosphereUniforms.uSkyHorizonColor.value);
            }
            if (atmosphereUniforms?.uSunDirection?.value) {
                u.uSunDirection.value.copy(atmosphereUniforms.uSunDirection.value);
            } else if (atmosphereUniforms?.uSunPosition?.value) {
                u.uSunDirection.value.copy(atmosphereUniforms.uSunPosition.value).normalize();
            }
        }

        // Decay prayer mote surge smoothly
        if (this.prayerBurst > 0) {
            this.prayerBurst = Math.max(0, this.prayerBurst - dt * 0.14);
        }

        // Distance gate for CPU mote animation (save CPU when player is far across the valley)
        const distSq = playerPos
            ? (playerPos.x - GOSHINBOKU_SHRINE.x) ** 2 + (playerPos.z - GOSHINBOKU_SHRINE.z) ** 2
            : 0;
        if (this.motePoints && distSq < 150 * 150) {
            const pos = this.motePoints.geometry.attributes.position;
            const { x: gx, y: gy, z: gz } = GOSHINBOKU_SHRINE;
            const speedBoost = 1.0 + this.prayerBurst * 2.4;

            for (let i = 0; i < this._moteSeeds.length; i++) {
                const s = this._moteSeeds[i];
                s.yOff += dt * s.speed * speedBoost;
                if (s.yOff > 8.6) s.yOff -= 8.1;
                const ang = s.ang + this.elapsed * (0.14 + this.prayerBurst * 0.45);
                const swirlR = s.rad + Math.sin(this.elapsed * 0.9 + s.phase) * 0.28;
                pos.setXYZ(
                    i,
                    gx + Math.cos(ang) * swirlR,
                    gy + s.yOff,
                    gz + Math.sin(ang) * swirlR
                );
            }
            pos.needsUpdate = true;
            this.motePoints.material.opacity = 0.26 + 0.34 * Math.max(kataware, isWarmHour ? 0.65 : 0.15) + 0.42 * this.prayerBurst;
            this.motePoints.material.size = 0.22 + 0.16 * this.prayerBurst + 0.06 * kataware;
        }
    }

    /**
     * Proximity prompt beneath Sacred Goshinboku (125, -130) within 4.8m.
     * Never registers a new InteractionManager anchor (preserves 42-anchor invariant!).
     */
    getNearbyPrompt(playerPos) {
        if (!playerPos) return null;
        const dist = Math.hypot(playerPos.x - GOSHINBOKU_SHRINE.x, playerPos.z - GOSHINBOKU_SHRINE.z);
        if (dist > GOSHINBOKU_SHRINE.promptRadius) return null;

        return {
            id: 'itomori_goshinboku_pray',
            key: 'E',
            label: lang('Cầu nguyện dưới cây Thần Goshinboku', 'Pray beneath Sacred Goshinboku'),
            pos: { x: GOSHINBOKU_SHRINE.x, y: GOSHINBOKU_SHRINE.y, z: GOSHINBOKU_SHRINE.z },
            trigger: (game) => this.interact(game)
        };
    }

    actionAt(playerPos) {
        return this.getNearbyPrompt(playerPos);
    }

    interact(game = null) {
        const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
        if (now < this._nextPrayAt) return false;
        this._nextPrayAt = now + 3800;

        this.prayerBurst = 1.0;

        if (game?.playPlayerEmote) {
            game.playPlayerEmote('Bow');
        }
        if (game?.spatialAudioZoneManager?.ringShrineBell) {
            game.spatialAudioZoneManager.ringShrineBell();
        } else {
            this.playShrineBellChime();
        }

        const msg = lang(
            'Gió hoàng hôn khẽ lay dây shimenawa dưới tán cây Thần Goshinboku — sợi chỉ đỏ musubi nối liền hai bờ thời gian.',
            'Twilight wind stirs the shimenawa beneath Sacred Goshinboku — the crimson thread of musubi binds time across the crater.'
        );
        const toast = game?.onToast || this.onToast;
        if (typeof toast === 'function') {
            toast(msg, 'info');
        }
        return true;
    }

    playShrineBellChime() {
        try {
            const Ctx = typeof window !== 'undefined' && (window.AudioContext || window.webkitAudioContext);
            if (!Ctx) return;
            const ctx = new Ctx();
            const now = ctx.currentTime;
            // Warm bronze kagura-suzu / shrine bell harmonic chord
            for (const [freq, gainVal, dur] of [[523.25, 0.075, 2.8], [783.99, 0.052, 2.3], [1046.5, 0.032, 1.9], [1567.98, 0.018, 1.3]]) {
                const osc = ctx.createOscillator();
                const g = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, now);
                g.gain.setValueAtTime(0.0001, now);
                g.gain.exponentialRampToValueAtTime(gainVal, now + 0.035);
                g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
                osc.connect(g).connect(ctx.destination);
                osc.start(now);
                osc.stop(now + dur + 0.06);
            }
            setTimeout(() => ctx.close().catch(() => {}), 3200);
        } catch {
            // Silent fallback when audio autoplay is blocked
        }
    }
}
