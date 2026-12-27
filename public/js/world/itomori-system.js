import * as THREE from 'three';
import {
    createCraftBuilder,
    graniteMoss,
    agedCedar,
    ancientMossyBark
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

export const ITOMORI_RARE_FISH = Object.freeze([
    'itomori_comet_carp',
    'itomori_twilight_ayu',
    'itomori_jade_eel'
]);

const ITOMORI_OVERLOOK_BENCH = Object.freeze({ x: 105.5, y: 22.54, z: -104.0 });
const ITOMORI_OMIKUJI_POS = Object.freeze({ x: 99.0, y: 22.4, z: -100.0 });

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
 * Draw-call budget (<= 12 draw calls total across the entire NE mountain sanctuary):
 *  1. SugaStairsStone_Solid  (48 granite-moss steps + flanking mossy retaining walls + gate piers)
 *  2. SugaStairsRails_Solid  (Iconic crimson tubular steel handrails: left, right & center divider)
 *  3. ItomoriRimTimber_Solid (Rim Overlook viewing deck, timber scenic rail fence & trail plaque)
 *  4. ItomoriCauseway_Solid  (Stepping-stone causeway descending from rim to Goshinboku Island)
 *  5. ItomoriCalderaLake     (29.5m deep emerald caldera mirror lake with canopy silhouette + comet shimmer)
 *  6. GoshinbokuTree_Solid   (29m colossal mossy ancient cedar, buttress roots, alcove, braided shimenawa)
 *  7. GoshinbokuCanopy_Needles (Dense 9-tier umbrella-dome cedar canopy + island Kumorin ferns/moss tufts)
 *  8. GoshinbokuShrine_Solid (Stone shrine apron, offering slab, alcove hokora, mossy boulders & toro lanterns)
 *  9. GoshinbokuShrine_Light (Emissive lantern fireboxes + warm alcove shrine glow)
 * 10. GoshinbokuShrine_Halos (Warm additive lantern glow halos via haloGlowTexture)
 * 11. GoshinbokuGodRays      (3 subtle volumetric golden-sun / Kataware-amber canopy light shafts)
 * 12. GoshinbokuPrayerMotes  (Golden twilight spirit motes pulsing during Goshinboku prayer)
 */
export class ItomoriSystem {
    constructor(scene, collisionSystem = null, options = {}) {
        this.scene = scene;
        this.collisionSystem = collisionSystem;
        this.onToast = options.onToast || null;
        this.onActivityComplete = options.onActivityComplete || null;

        this.group = new THREE.Group();
        this.group.name = 'ItomoriSanctuary';
        this.center = new THREE.Vector3(ITOMORI_CRATER.cx, ITOMORI_CRATER.rimY, ITOMORI_CRATER.cz);

        this.elapsed = 0;
        this.prayerBurst = 0;
        this._nextPrayAt = 0;
        this.katawareShowerRemaining = 0;
        this.katawareShowerDuration = 15;
        this._katawareGame = null;
        this._katawareMoodApplied = false;
        this._overlookSeated = false;
        this._savedOverlookCam = null;
        this._nextFishHintAt = 0;

        this.lakeMaterial = null;
        this.godRayMaterial = null;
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

                    // Sky reflection with restrained daylight saturation + Makoto Shinkai Kataware-doki cobalt -> violet -> amber enrichment
                    vec3 deepSkyTop = mix(uSkyTopColor, uSkyTopColor * vec3(0.76, 0.86, 0.96), 0.35 * (1.0 - uKatawareFactor));
                    vec3 richSkyHoriz = mix(uSkyHorizonColor, uSkyHorizonColor * vec3(0.84, 0.92, 0.96), 0.32 * (1.0 - uKatawareFactor));
                    vec3 skyRefl = mix(richSkyHoriz, deepSkyTop, 1.0 - exp(-reflElev * 2.5));
                    float cloudRefl = smoothstep(0.52, 0.88, sin(p.x * 0.14 + uTime * 0.08 + sin(p.y * 0.18) * 1.2) * 0.5 + 0.5);
                    skyRefl = mix(skyRefl, vec3(0.90, 0.93, 0.97), cloudRefl * 0.10 * (1.0 - uKatawareFactor));
                    vec3 kataZenith = vec3(0.06, 0.13, 0.46);
                    vec3 kataMid = vec3(0.54, 0.22, 0.56);
                    vec3 kataHoriz = vec3(1.0, 0.54, 0.18);
                    vec3 kataRefl = mix(kataHoriz, kataMid, smoothstep(0.0, 0.28, reflElev));
                    kataRefl = mix(kataRefl, kataZenith, smoothstep(0.24, 0.75, reflElev));
                    skyRefl = mix(skyRefl, kataRefl, uKatawareFactor * 0.90);

                    // Deep volcanic emerald-teal caldera water absorption (rich jewel tone, zero baby-blue washout)
                    float shallowIsland = 1.0 - smoothstep(uIslandRadius - 0.5, uIslandRadius + 5.6, dist);
                    float shallowOuter = smoothstep(uLakeRadius - 5.8, uLakeRadius - 0.3, dist);
                    float shallow = clamp(max(shallowIsland, shallowOuter), 0.0, 1.0);
                    vec3 deepEmerald = vec3(0.018, 0.14, 0.18);
                    vec3 jadeShallow = vec3(0.09, 0.38, 0.33);
                    vec3 waterBody = mix(deepEmerald, jadeShallow, shallow);

                    // Soft dark-emerald reflected canopy silhouette beneath colossal Goshinboku + crater wall rim shade
                    float ang = atan(p.y, p.x);
                    float canopyLobing = 1.45 * sin(ang * 5.0 + 0.6) + 0.85 * cos(ang * 9.0 - 1.1) + 0.45 * sin(ang * 13.0 + uTime * 0.22);
                    float canopyOuterR = uIslandRadius + 12.5 + canopyLobing;
                    float canopyShadow = 1.0 - smoothstep(uIslandRadius + 1.5, canopyOuterR, dist);
                    float rimWallShadow = smoothstep(uLakeRadius - 7.5, uLakeRadius - 0.4, dist) * 0.36;
                    vec3 canopyReflCol = mix(vec3(0.022, 0.095, 0.082), vec3(0.045, 0.068, 0.115), uKatawareFactor * 0.65);

                    // Balanced Schlick Fresnel mirror blend so deep emerald water holds depth even in bright noon
                    float ndotv = max(dot(normal, viewDir), 0.0);
                    float fresnel = clamp(0.14 + 0.74 * pow(1.0 - ndotv, 3.4), 0.0, 0.88);
                    vec3 reflCol = mix(skyRefl, canopyReflCol, clamp(canopyShadow * 0.62 + rimWallShadow, 0.0, 0.76));
                    vec3 col = mix(waterBody, reflCol, fresnel);
                    col = mix(col, col * vec3(0.68, 0.82, 0.78), canopyShadow * 0.34);

                    // Solar specular sparkle
                    vec3 sunDir = normalize(uSunDirection);
                    vec3 halfVec = normalize(sunDir + viewDir);
                    float sunSpec = pow(max(dot(normal, halfVec), 0.0), 150.0) * smoothstep(-0.08, 0.14, sunDir.y);
                    vec3 sunTint = mix(vec3(1.0, 0.95, 0.84), vec3(1.0, 0.68, 0.36), uKatawareFactor);
                    col += sunTint * sunSpec * (0.95 * (1.0 - canopyShadow * 0.65));

                    // Kataware-doki Twin Tiamat Comet reflection shimmer across the caldera mirror!
                    vec3 cometDir = normalize(vec3(0.45, 0.42, -0.78));
                    vec3 cometHalf = normalize(cometDir + viewDir);
                    float cometSpec = pow(max(dot(normal, cometHalf), 0.0), 46.0);
                    float cometBroad = pow(max(dot(reflDir, cometDir), 0.0), 14.0);
                    float sA = sin(dot(p, vec2(1.15, 0.72)) + uTime * 1.35);
                    float sB = sin(dot(p, vec2(-0.84, 1.48)) - uTime * 1.12 + 1.7);
                    float sC = sin(dot(p, vec2(1.92, -1.63)) + uTime * 1.68 + 3.1);
                    float shimmer = 0.88 + 0.06 * sA + 0.04 * sB + 0.02 * sC;
                    vec3 cyanGlint = vec3(0.56, 0.92, 1.0) * cometSpec * 1.25;
                    vec3 crimsonGoldGlint = vec3(1.0, 0.42, 0.28) * cometBroad * 0.60;
                    col += (cyanGlint + crimsonGoldGlint) * shimmer * uKatawareFactor;

                    // Soft misty shoreline rim blend (restrained so island boulders & moss shine cleanly)
                    float shoreFoam = smoothstep(uLakeRadius - 0.85, uLakeRadius, dist) * 0.15
                        + (1.0 - smoothstep(uIslandRadius - 0.15, uIslandRadius + 0.55, dist)) * 0.13;
                    col = mix(col, vec3(0.68, 0.84, 0.80), clamp(shoreFoam, 0.0, 0.20));

                    gl_FragColor = vec4(col, 0.95);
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
     * Colossal ~29.5m Ancient Sacred Goshinboku Cedar/Camphor (deeply furrowed mossy bark,
     * 6 organic twisted trunk tiers, 5 climbing bark ribs, 9 gnarled buttress roots, south
     * sacred hollow shrine alcove, thick braided shimenawa, 9-tier umbrella-dome canopy with
     * ~1,150+ alpha-tested sprays & island Kumorin ferns, mossy boulders, stone lanterns & god-rays).
     * Exact draw calls: 6 (GoshinbokuTree_Solid + GoshinbokuCanopy_Needles + GoshinbokuShrine_Solid/_Light/_Halos + GoshinbokuGodRays).
     */
    buildGoshinbokuSanctuary() {
        const { x: gx, y: gy, z: gz } = GOSHINBOKU_SHRINE;

        const tree = createCraftBuilder(this.group, ancientMossyBark(), {
            roughness: 0.94,
            metalness: 0.0,
            uvScale: 1.65,
            normalScale: 1.25,
            name: 'GoshinbokuTree',
            cameraSolid: true
        });
        const shrine = createCraftBuilder(this.group, graniteMoss(), {
            roughness: 0.86,
            metalness: 0.02,
            uvScale: 2.3,
            normalScale: 0.85,
            name: 'GoshinbokuShrine',
            cameraSolid: false,
            haloColor: 0xffbe5a,
            haloSize: 2.4,
            haloOpacity: 0.44
        });

        // Natural weathered tones that let ancientMossyBark's 512px furrows & emerald moss pockets shine cleanly
        const barkLight = 0xa89988;
        const barkMid = 0x958574;
        const barkDark = 0x7a6b5c;
        const barkMoss = 0x7e8d6e;
        const barkHollow = 0x261d17;

        const makeGnarledTier = (rTop, rBot, h, segs, flutes, twistPhase, gnarlAmp) => {
            const g = new THREE.CylinderGeometry(rTop, rBot, h, segs, 4);
            const p = g.attributes.position;
            for (let i = 0; i < p.count; i++) {
                const vx = p.getX(i);
                const vy = p.getY(i);
                const vz = p.getZ(i);
                const r = Math.hypot(vx, vz);
                if (r > 0.01) {
                    const ang = Math.atan2(vz, vx);
                    const vNorm = (vy + h * 0.5) / h;
                    const flute = 1.0
                        + gnarlAmp * Math.sin(ang * flutes + vNorm * 1.45 + twistPhase)
                        + gnarlAmp * 0.52 * Math.cos(ang * (flutes + 2) - vNorm * 2.1 + twistPhase * 1.7);
                    // Slight organic belly bulge near lower third
                    const belly = 1.0 + 0.045 * Math.sin(vNorm * Math.PI);
                    p.setX(i, vx * flute * belly);
                    p.setZ(i, vz * flute * belly);
                }
            }
            g.computeVertexNormals();
            return g;
        };

        // 1. Colossal ~29m Ancient Sacred Cedar Trunk: 6 Organic Twisted & Fluted Tiers (base radius ~2.65m)
        const trunkTiers = [
            { y: 2.65,  h: 5.4, rTop: 2.22, rBot: 2.68, ox:  0.00, oz:  0.00, rx:  0.015, rz: -0.018, flutes: 7, phase: 0.2, gnarl: 0.075, col: barkMid },
            { y: 7.55,  h: 5.5, rTop: 1.82, rBot: 2.28, ox:  0.12, oz: -0.09, rx:  0.040, rz: -0.032, flutes: 6, phase: 1.1, gnarl: 0.068, col: barkDark },
            { y: 12.50, h: 5.4, rTop: 1.38, rBot: 1.85, ox: -0.07, oz:  0.08, rx: -0.045, rz:  0.036, flutes: 6, phase: 2.3, gnarl: 0.062, col: barkLight },
            { y: 17.25, h: 5.1, rTop: 0.94, rBot: 1.40, ox:  0.08, oz: -0.05, rx:  0.035, rz: -0.025, flutes: 5, phase: 3.4, gnarl: 0.055, col: barkMid },
            { y: 21.70, h: 4.8, rTop: 0.54, rBot: 0.96, ox: -0.04, oz:  0.04, rx: -0.030, rz:  0.022, flutes: 5, phase: 4.5, gnarl: 0.048, col: barkDark },
            { y: 25.55, h: 4.1, rTop: 0.22, rBot: 0.56, ox:  0.02, oz: -0.02, rx:  0.018, rz: -0.015, flutes: 4, phase: 5.4, gnarl: 0.042, col: barkMid }
        ];
        for (const t of trunkTiers) {
            const g = makeGnarledTier(t.rTop, t.rBot, t.h, 14, t.flutes, t.phase, t.gnarl);
            tree.put(g, t.col, gx + t.ox, gy + t.y, gz + t.oz, t.rx, 0, t.rz);
        }

        // Gnarled ancient bark burrs & mossy shoulder burls inspired by Jomon Sugi
        const burrs = [
            { ang: 0.55,  r: 2.15, y: 2.2,  sx: 0.95, sy: 1.15, sz: 0.78, col: barkMoss },
            { ang: 2.25,  r: 2.08, y: 3.8,  sx: 1.05, sy: 1.35, sz: 0.85, col: barkDark },
            { ang: 3.85,  r: 1.92, y: 5.6,  sx: 0.88, sy: 1.18, sz: 0.76, col: barkMoss },
            { ang: -0.95, r: 1.85, y: 6.4,  sx: 0.92, sy: 1.10, sz: 0.72, col: barkLight },
            { ang: 1.20,  r: 1.62, y: 9.2,  sx: 0.76, sy: 0.98, sz: 0.68, col: barkDark },
            { ang: 4.70,  r: 1.48, y: 11.4, sx: 0.72, sy: 0.92, sz: 0.64, col: barkMoss }
        ];
        for (const b of burrs) {
            const burrGeo = new THREE.DodecahedronGeometry(0.68, 1);
            burrGeo.scale(b.sx, b.sy, b.sz);
            tree.put(burrGeo, b.col, gx + Math.cos(b.ang) * (b.r * 0.82), gy + b.y, gz + Math.sin(b.ang) * (b.r * 0.82), 0.15, -b.ang, 0.12);
        }

        // 5 Heavy Climbing Mossy Bark Ribs spiraling up to y = 10.6m
        const ribAngles = [0.22, 1.35, 2.55, 3.82, 5.10];
        for (let i = 0; i < ribAngles.length; i++) {
            const ang = ribAngles[i];
            const ribH = 6.8 + (i % 3) * 1.45;
            const rad = 1.68 + (i % 2) * 0.22;
            const ribGeo = makeGnarledTier(0.32, 0.76, ribH, 8, 4, i * 1.3, 0.08);
            tree.put(
                ribGeo,
                i % 2 === 0 ? barkMoss : barkDark,
                gx + Math.cos(ang) * rad,
                gy + ribH * 0.48,
                gz + Math.sin(ang) * rad,
                Math.sin(ang) * 0.11,
                -ang,
                -Math.cos(ang) * 0.11
            );
        }

        // 9 Smooth Tapered Curved Arching Buttress Roots (CatmullRomCurve3 tubes starting inside
        // trunk at y = 2.85m, flaring organically outward, and plunging deeply below ground y = -0.45m
        // -> ZERO straight cut-log cylinder ends sticking out of the island moss!)
        const makeTaperedArchRoot = (ctrlPts, rStart, rEnd, tubularSegs = 14, radialSegs = 8, seed = 0) => {
            const curve = new THREE.CatmullRomCurve3(ctrlPts);
            const frames = curve.computeFrenetFrames(tubularSegs, false);
            const pos = [];
            const idx = [];
            const stride = radialSegs + 1;
            const pt = new THREE.Vector3();
            const nVec = new THREE.Vector3();
            const bVec = new THREE.Vector3();

            for (let i = 0; i <= tubularSegs; i++) {
                const t = i / tubularSegs;
                curve.getPointAt(t, pt);
                nVec.copy(frames.normals[i]);
                bVec.copy(frames.binormals[i]);
                // Smooth exponential-feeling organic root taper + buttress base flare
                const baseFlare = Math.pow(1 - t, 2.2) * 0.16 * rStart;
                const rad = THREE.MathUtils.lerp(rStart, rEnd, Math.pow(t, 0.78)) + baseFlare;
                for (let j = 0; j <= radialSegs; j++) {
                    const ang = (j / radialSegs) * Math.PI * 2;
                    // Subtle vertical buttress ridge fluting
                    const flute = 1.0 + 0.12 * Math.sin(ang * 3 + t * 2.5 + seed) + 0.06 * Math.cos(ang * 5 - seed);
                    const cA = Math.cos(ang) * rad * flute;
                    const sA = Math.sin(ang) * rad * flute;
                    pos.push(
                        pt.x + nVec.x * cA + bVec.x * sA,
                        pt.y + nVec.y * cA + bVec.y * sA,
                        pt.z + nVec.z * cA + bVec.z * sA
                    );
                }
            }
            for (let i = 0; i < tubularSegs; i++) {
                const rowA = i * stride;
                const rowB = rowA + stride;
                for (let j = 0; j < radialSegs; j++) {
                    idx.push(rowA + j, rowB + j, rowB + j + 1, rowA + j, rowB + j + 1, rowA + j + 1);
                }
            }
            const g = new THREE.BufferGeometry();
            g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
            g.setIndex(idx);
            g.computeVertexNormals();
            return g;
        };

        const rootAngles = [
            Math.PI * 0.29, // SE alcove framing arch root (wide clear of offering slab!)
            Math.PI * 0.71, // SW alcove framing arch root (wide clear of offering slab!)
            Math.PI * 0.92,
            Math.PI * 1.13,
            Math.PI * 1.34,
            Math.PI * 1.56,
            Math.PI * 1.78,
            Math.PI * 1.98,
            Math.PI * 0.14
        ];
        for (let i = 0; i < rootAngles.length; i++) {
            const ang = rootAngles[i];
            const c = Math.cos(ang);
            const s = Math.sin(ang);
            const tX = -s;
            const tZ = c;
            const isAlcoveFrame = i <= 1;
            const curveSign = i % 2 === 0 ? 1 : -1;
            const reach = isAlcoveFrame ? 4.35 : (4.10 + (i % 3) * 0.34);
            const bend = isAlcoveFrame ? (i === 0 ? -0.32 : 0.32) : curveSign * (0.28 + (i % 2) * 0.16);
            const ctrlPts = [
                new THREE.Vector3(gx + c * 1.38, gy + 2.88 + (i % 2) * 0.25, gz + s * 1.38),
                new THREE.Vector3(gx + c * 2.28 + tX * bend * 0.25, gy + 1.52, gz + s * 2.28 + tZ * bend * 0.25),
                new THREE.Vector3(gx + c * 3.12 + tX * bend * 0.72, gy + 0.54, gz + s * 3.12 + tZ * bend * 0.72),
                new THREE.Vector3(gx + c * (reach * 0.88) + tX * bend, gy + 0.12, gz + s * (reach * 0.88) + tZ * bend),
                new THREE.Vector3(gx + c * reach + tX * bend * 1.15, gy - 0.45, gz + s * reach + tZ * bend * 1.15)
            ];
            const rootGeo = makeTaperedArchRoot(
                ctrlPts,
                isAlcoveFrame ? 0.56 : 0.52,
                0.12,
                14,
                8,
                i * 1.35
            );
            tree.put(rootGeo, i % 2 === 0 ? barkDark : barkMoss, 0, 0, 0);

            // Secondary slender surface root tendril branching gently and plunging underground (y = -0.38m)
            if (i >= 2 && i % 2 === 0) {
                const subAng = ang + 0.14 * curveSign;
                const sc = Math.cos(subAng);
                const ss = Math.sin(subAng);
                const subPts = [
                    new THREE.Vector3(gx + c * 2.55, gy + 0.62, gz + s * 2.55),
                    new THREE.Vector3(gx + sc * 3.45, gy + 0.24, gz + ss * 3.45),
                    new THREE.Vector3(gx + sc * 4.25, gy + 0.04, gz + ss * 4.25),
                    new THREE.Vector3(gx + sc * 4.75, gy - 0.38, gz + ss * 4.75)
                ];
                tree.put(makeTaperedArchRoot(subPts, 0.24, 0.07, 10, 6, i * 2.1), barkMid, 0, 0, 0);
            }
        }

        // Sacred Hollow Shrine Alcove facing South Causeway (z+) cleanly revealed in front of trunk (gz + 2.66)
        // directly behind the offering stone slab and framed by the two arching SE/SW buttress roots!
        const alcoveZ = gz + 2.66;
        // Deep gnarled hollow shrine surround & overarching mossy bark brow emerging cleanly from trunk
        tree.box(barkDark, 1.98, 2.55, 0.92, gx, gy + 1.24, alcoveZ - 0.32);
        // Pitch-dark recessed sacred hollow chamber cavity tucked cleanly behind gnarled bark arch
        tree.box(0x16100c, 1.12, 1.82, 0.42, gx, gy + 0.98, alcoveZ - 0.20);
        // Organic curved gnarled bark cheek pillars & overhanging brow arch framing the hollow mouth
        for (const side of [-1, 1]) {
            const cheekPts = [
                new THREE.Vector3(gx + side * 0.88, gy - 0.28, alcoveZ + 0.34),
                new THREE.Vector3(gx + side * 0.78, gy + 0.72, alcoveZ + 0.30),
                new THREE.Vector3(gx + side * 0.66, gy + 1.62, alcoveZ + 0.26),
                new THREE.Vector3(gx + side * 0.22, gy + 2.26, alcoveZ + 0.20)
            ];
            tree.put(makeTaperedArchRoot(cheekPts, 0.36, 0.24, 10, 7, side * 1.4), side > 0 ? barkMoss : barkDark, 0, 0, 0);
        }
        const browPts = [
            new THREE.Vector3(gx - 0.88, gy + 2.00, alcoveZ + 0.30),
            new THREE.Vector3(gx - 0.42, gy + 2.34, alcoveZ + 0.26),
            new THREE.Vector3(gx, gy + 2.46, alcoveZ + 0.24),
            new THREE.Vector3(gx + 0.42, gy + 2.34, alcoveZ + 0.26),
            new THREE.Vector3(gx + 0.88, gy + 2.00, alcoveZ + 0.30)
        ];
        tree.put(makeTaperedArchRoot(browPts, 0.28, 0.28, 12, 7, 3.1), barkMoss, 0, 0, 0);
        // Carved stone miniature hokora shrine, offering vessels & warm glowing sanctuary light clearly visible inside!
        shrine.box(0x747a70, 1.06, 0.24, 0.74, gx, gy + 0.14, alcoveZ + 0.16);
        shrine.box(0x888d84, 0.58, 0.52, 0.44, gx, gy + 0.52, alcoveZ + 0.08);
        // Pitched carved mossy granite hokora roof eaves
        shrine.box(0x525c4e, 0.88, 0.12, 0.66, gx, gy + 0.82, alcoveZ + 0.08);
        shrine.box(0x465242, 0.62, 0.12, 0.46, gx, gy + 0.92, alcoveZ + 0.08);
        // Tiny ceramic offering bowl & pair of white sake vessels on the hokora apron
        shrine.column(0xe2dccb, 0.12, 0.07, 0.09, gx, gy + 0.30, alcoveZ + 0.38, 10);
        shrine.column(0xeae4d6, 0.045, 0.06, 0.13, gx - 0.26, gy + 0.32, alcoveZ + 0.35, 8);
        shrine.column(0xeae4d6, 0.045, 0.06, 0.13, gx + 0.26, gy + 0.32, alcoveZ + 0.35, 8);
        // Warm glowing inner sanctuary lantern flame + soft inviting halo right inside the open hollow!
        shrine.box(0xffcc6e, 0.30, 0.34, 0.20, gx, gy + 0.54, alcoveZ + 0.24, 0, 0, 0, true);
        shrine.halos.push(gx, gy + 0.72, alcoveZ + 0.36);

        // 2. Thick Multi-Strand Braided Shimenawa Rope + Fluttering White Shide Encircling Widened Trunk!
        const ropeY = gy + 3.05;
        const ropeR = 2.30;
        const ropeAnchors = 8;
        for (let i = 0; i < ropeAnchors; i++) {
            const a0 = (i / ropeAnchors) * Math.PI * 2 + 0.14;
            const a1 = ((i + 1) / ropeAnchors) * Math.PI * 2 + 0.14;
            const p0 = [gx + Math.cos(a0) * ropeR, ropeY, gz + Math.sin(a0) * ropeR];
            const p1 = [gx + Math.cos(a1) * ropeR, ropeY, gz + Math.sin(a1) * ropeR];
            tree.catenaryRope(p0, p1, {
                sag: 0.26,
                strands: 3,
                radius: 0.112,
                color: 0xc29858,
                shideCount: i % 2 === 0 ? 2 : 1,
                tasselCount: i % 2 === 0 ? 1 : 0
            });
        }

        // 3. Sweeping Ancient Timber Boughs + 3x Denser 9-Tier Umbrella-Dome Cedar Canopy (~1,150+ sprays, 1 DC!)
        const boughTiers = [
            { y: 6.6,  count: 8, reach: 9.1, sprayLen: 4.25, sprays: 11, coreSprays: 20, spreadTilt: 0.24 },
            { y: 9.0,  count: 9, reach: 9.4, sprayLen: 4.15, sprays: 11, coreSprays: 22, spreadTilt: 0.21 },
            { y: 11.4, count: 9, reach: 8.8, sprayLen: 3.95, sprays: 11, coreSprays: 22, spreadTilt: 0.19 },
            { y: 13.8, count: 9, reach: 7.9, sprayLen: 3.70, sprays: 10, coreSprays: 20, spreadTilt: 0.16 },
            { y: 16.2, count: 8, reach: 6.8, sprayLen: 3.40, sprays: 10, coreSprays: 18, spreadTilt: 0.14 },
            { y: 18.6, count: 8, reach: 5.7, sprayLen: 3.10, sprays: 9,  coreSprays: 16, spreadTilt: 0.12 },
            { y: 21.0, count: 7, reach: 4.5, sprayLen: 2.80, sprays: 9,  coreSprays: 14, spreadTilt: 0.10 },
            { y: 23.2, count: 6, reach: 3.3, sprayLen: 2.45, sprays: 8,  coreSprays: 12, spreadTilt: 0.08 },
            { y: 25.4, count: 6, reach: 2.2, sprayLen: 2.15, sprays: 7,  coreSprays: 10, spreadTilt: 0.06 }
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
        const pushSpray = (ox, oy, oz, dirX, dirY, dirZ, len, wing, tiltRoll, baseHex, midHex, tipHex, droop = 0.24, uvTipScale = 1.0) => {
            const horiz = Math.hypot(dirX, dirZ) || 1;
            const fx = dirX / horiz;
            const fz = dirZ / horiz;
            const sx = -fz;
            const sz = fx;
            const cosR = Math.cos(tiltRoll);
            const sinR = Math.sin(tiltRoll);
            const wx = sx * cosR;
            const wy = sinR;
            const wz = sz * cosR;

            const shade = 0.80 + randCanopy() * 0.34;
            colBase.setHex(baseHex).multiplyScalar(shade);
            colMid.setHex(midHex).multiplyScalar(shade);
            colTip.setHex(tipHex).multiplyScalar(shade);

            const baseV = needlePos.length / 3;
            const steps = [
                { t: 0.0, wScale: 0.76, yDrop: 0.0, col: colBase },
                { t: 0.52, wScale: 1.05, yDrop: len * (dirY * 0.52 + 0.09), col: colMid },
                { t: 1.0, wScale: 0.88, yDrop: len * (dirY - droop), col: colTip }
            ];
            for (const st of steps) {
                const dist = st.t * len;
                const cxS = ox + fx * dist;
                const cyS = oy + st.yDrop;
                const czS = oz + fz * dist;
                const hw = wing * st.wScale;
                for (const k of [-1, 1]) {
                    needlePos.push(cxS + wx * k * hw, cyS + wy * k * hw, czS + wz * k * hw);
                    needleUv.push(k < 0 ? 0 : 1, st.t * uvTipScale);
                    tmpCol.copy(st.col);
                    if (k > 0) tmpCol.multiplyScalar(1.06);
                    needleCol.push(tmpCol.r, tmpCol.g, tmpCol.b);
                }
            }
            needleIdx.push(
                baseV + 0, baseV + 1, baseV + 3,
                baseV + 0, baseV + 3, baseV + 2,
                baseV + 2, baseV + 3, baseV + 5,
                baseV + 2, baseV + 5, baseV + 4
            );
        };

        for (const [tierIdx, tier] of boughTiers.entries()) {
            const heightRatio = tierIdx / (boughTiers.length - 1); // 0 bottom -> 1 crown
            const baseHex = heightRatio < 0.35 ? 0x0f251e : 0x163428;
            const midHex = heightRatio < 0.45 ? 0x245037 : 0x326a45;
            const tipHex = heightRatio > 0.55 ? 0x72ab64 : 0x5c9b61;

            // Dense deep-emerald shaded inner core layer hugging the trunk & mid-boughs (eliminates hollow see-through core!)
            const innerCoreR = Math.max(0.85, tier.reach * 0.32);
            for (let ic = 0; ic < tier.coreSprays; ic++) {
                const ang = (ic / tier.coreSprays) * Math.PI * 2 + tierIdx * 0.73 + (randCanopy() - 0.5) * 0.25;
                const c = Math.cos(ang);
                const s = Math.sin(ang);
                const rStart = 0.65 + randCanopy() * innerCoreR;
                const sx = gx + c * rStart;
                const sy = gy + tier.y + (randCanopy() - 0.45) * 1.45;
                const sz = gz + s * rStart;
                const len = tier.sprayLen * (0.90 + randCanopy() * 0.32);
                const wing = len * (0.64 + randCanopy() * 0.16);
                const roll = (ic % 2 === 0 ? 1 : -1) * (0.28 + randCanopy() * 0.52);
                pushSpray(
                    sx, sy, sz,
                    c, 0.04 + heightRatio * 0.18 + (randCanopy() - 0.5) * 0.22, s,
                    len, wing, roll,
                    0x0c211b, 0x163428, 0x265239,
                    0.22 + (1 - heightRatio) * 0.14
                );
            }

            for (let b = 0; b < tier.count; b++) {
                const ang = (b / tier.count) * Math.PI * 2 + tierIdx * 0.47;
                const c = Math.cos(ang);
                const s = Math.sin(ang);
                const reach = tier.reach * (0.90 + 0.18 * ((b * 5 + tierIdx) % 3) / 2);

                // Heavy sweeping gnarled ancient bough reaching outward from trunk
                const branchLen = reach * 0.90;
                const rBranchBot = Math.max(0.14, 0.36 * (1 - heightRatio * 0.55));
                const rBranchTop = Math.max(0.08, rBranchBot * 0.45);
                const branchGeo = new THREE.CylinderGeometry(rBranchTop, rBranchBot, branchLen, 6);
                tree.put(
                    branchGeo,
                    tierIdx <= 2 && b % 2 === 0 ? barkMoss : barkDark,
                    gx + c * (branchLen * 0.46),
                    gy + tier.y - 0.30,
                    gz + s * (branchLen * 0.46),
                    0,
                    -ang,
                    -(1.30 - tier.spreadTilt * 0.45)
                );

                // Secondary forked sub-bough on lower sweeping limbs for organic silhouette
                if (tierIdx <= 4 && b % 2 === 0) {
                    const forkAng = ang + (b % 4 === 0 ? 0.32 : -0.32);
                    const fc = Math.cos(forkAng);
                    const fs = Math.sin(forkAng);
                    const subLen = reach * 0.48;
                    const subGeo = new THREE.CylinderGeometry(0.07, 0.16, subLen, 5);
                    tree.put(
                        subGeo,
                        barkMid,
                        gx + c * (reach * 0.44) + fc * (subLen * 0.38),
                        gy + tier.y + 0.08,
                        gz + s * (reach * 0.44) + fs * (subLen * 0.38),
                        0,
                        -forkAng,
                        -1.15
                    );
                }

                // Multi-layered lush cedar sprays along inner, mid & outer rim of each bough
                const boughY = gy + tier.y + ((b % 3) - 1) * 0.26;
                for (let k = 0; k < tier.sprays; k++) {
                    const frac = k / tier.sprays;
                    const radialFrac = 0.18 + 0.78 * (k % 4) / 3; // dense inner collar -> mid -> full outer rim
                    const fanAng = ang + (randCanopy() - 0.5) * 1.22;
                    const fC = Math.cos(fanAng);
                    const fS = Math.sin(fanAng);
                    const sx = gx + c * (reach * radialFrac) + (randCanopy() - 0.5) * 0.60;
                    const sy = boughY + (radialFrac - 0.38) * 0.45 + (randCanopy() - 0.5) * 0.72;
                    const sz = gz + s * (reach * radialFrac) + (randCanopy() - 0.5) * 0.60;
                    const len = tier.sprayLen * (0.82 + randCanopy() * 0.40);
                    const wing = len * (0.56 + randCanopy() * 0.16);
                    const roll = (k % 3 === 0 ? 0.66 : 0.25) * (k % 2 === 0 ? 1 : -1) + (randCanopy() - 0.5) * 0.26;
                    const lift = 0.08 + heightRatio * 0.24 + (randCanopy() - 0.5) * 0.24;
                    const droop = 0.24 + (1 - heightRatio) * 0.16;

                    // Outer sprays catch sunlit olive-emerald rim; inner sprays stay deep shaded jade
                    const sBase = radialFrac < 0.45 ? 0x0c211b : baseHex;
                    const sMid = radialFrac < 0.45 ? 0x163428 : midHex;
                    const sTip = radialFrac > 0.68 ? tipHex : 0x3b764c;
                    pushSpray(sx, sy, sz, fC, lift, fS, len, wing, roll, sBase, sMid, sTip, droop);

                    // Underside deep-emerald shadowed umbrella layer on sweeping lower & mid boughs
                    if (tierIdx <= 3 && frac < 0.36) {
                        pushSpray(
                            sx, sy - 0.38, sz,
                            fC, -0.06, fS,
                            len * 0.88, wing * 0.92, -roll * 0.55,
                            0x0a1c17, 0x143025, 0x28543a,
                            0.38
                        );
                    }
                }

                // Hanging mossy lichen wisps draped beneath the lowest 3 ancient bough tiers
                if (tierIdx <= 2) {
                    const wispCount = tierIdx === 0 ? 5 : (tierIdx === 1 ? 4 : 2);
                    for (let w = 0; w < wispCount; w++) {
                        const rW = reach * (0.36 + 0.56 * (w / wispCount));
                        const wx = gx + c * rW + (randCanopy() - 0.5) * 0.85;
                        const wy = boughY - 0.14 - randCanopy() * 0.42;
                        const wz = gz + s * rW + (randCanopy() - 0.5) * 0.85;
                        const wLen = 1.15 + randCanopy() * 1.45;
                        const wWing = 0.17 + randCanopy() * 0.15;
                        const wAng = randCanopy() * Math.PI * 2;
                        const wc = Math.cos(wAng);
                        const ws = Math.sin(wAng);
                        const baseV = needlePos.length / 3;
                        const wShade = 0.82 + randCanopy() * 0.28;
                        const cTop = tmpCol.setHex(0x3a5435).multiplyScalar(wShade).toArray();
                        const cBot = colTip.setHex(0x6e8c56).multiplyScalar(wShade).toArray();
                        needlePos.push(
                            wx - wc * wWing, wy, wz - ws * wWing,
                            wx + wc * wWing, wy, wz + ws * wWing,
                            wx - wc * wWing * 0.42, wy - wLen, wz - ws * wWing * 0.42,
                            wx + wc * wWing * 0.42, wy - wLen, wz + ws * wWing * 0.42
                        );
                        needleUv.push(0, 0, 1, 0, 0, 1, 1, 1);
                        needleCol.push(...cTop, ...cTop, ...cBot, ...cBot);
                        needleIdx.push(baseV, baseV + 1, baseV + 3, baseV, baseV + 3, baseV + 2);
                    }
                }
            }
        }

        // Lush Broad Layered Umbrella-Dome Crown crowning Goshinboku up to y = 29.5m!
        for (let i = 0; i < 46; i++) {
            const f = i / 46;
            const ang = i * 2.39996;
            const c = Math.cos(ang);
            const s = Math.sin(ang);
            const domeR = (1 - f * 0.78) * 2.45;
            const yCrown = gy + 25.4 + Math.sin(f * Math.PI * 0.5) * 3.8;
            const len = (3.15 - f * 1.25) * (0.86 + randCanopy() * 0.26);
            pushSpray(
                gx + c * domeR, yCrown, gz + s * domeR,
                c, 0.22 + f * 0.46, s,
                len, len * 0.62, (i % 2 ? 0.36 : -0.36),
                0x163428, 0x356e46, 0x72ab64,
                0.16 * (1 - f * 0.6)
            );
        }

        // Lush Deep-Emerald Kumorin Ferns & Mossy Undergrowth carpeting the Central Sanctuary Island (0 extra DCs!)
        const randIsland = randomStream(62819);
        for (let i = 0; i < 215; i++) {
            const ang = randIsland() * Math.PI * 2;
            const rad = 2.45 + randIsland() * 3.75;
            const fx = gx + Math.cos(ang) * rad;
            const fz = gz + Math.sin(ang) * rad;
            // Keep the south causeway entry & offering apron clear for clean walking & sightlines
            if (fz > gz + 2.35 && Math.abs(fx - gx) < 1.85) continue;
            const fronds = 3 + (i % 2);
            const tuftScale = 0.58 + randIsland() * 0.62;
            for (let f = 0; f < fronds; f++) {
                const fa = (f / fronds) * Math.PI * 2 + randIsland() * 0.6;
                const fc = Math.cos(fa);
                const fs = Math.sin(fa);
                const fLen = 0.60 * tuftScale;
                const fWing = fLen * 0.48;
                pushSpray(
                    fx, gy + 0.02, fz,
                    fc, 0.52 + randIsland() * 0.28, fs,
                    fLen, fWing, (f % 2 ? 0.26 : -0.26),
                    0x16301d, 0x315930, 0x648a46,
                    0.34,
                    0.45 // gentle ground-level wind sway
                );
            }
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
                transformed.x += uv.y * sway * 0.15;
                transformed.z += uv.y * cos(phase * 0.85 + windClock * 0.92) * 0.09;`
            );
        };
        const canopyMesh = new THREE.Mesh(canopyGeo, canopyMat);
        canopyMesh.name = 'GoshinbokuCanopy_Needles';
        canopyMesh.castShadow = false;
        canopyMesh.receiveShadow = true;
        canopyMesh.matrixAutoUpdate = false;
        canopyMesh.updateMatrix();
        this.group.add(canopyMesh);

        // 4. Sacred Stone Sanctuary Apron, Rich Dark-Emerald Island Moss Carpet, Offering Slab,
        //    Mossy Outcrop Boulders, Wildflowers & Carved Toro Lanterns (0 extra DCs!)
        // Rich dark-emerald textured moss carpet blanketing the bright island turf around the roots & shore
        const mossCarpetColors = [0x2d4526, 0x263c21, 0x364f2c, 0x22361d, 0x314a28];
        // Broad low central mossy earth bed under the shrine ring & root hollows
        shrine.column(0x283e22, 5.75, 6.22, 0.22, gx, gy - 0.085, gz, 24);
        const randMoss = randomStream(73109);
        for (let m = 0; m < 28; m++) {
            const mAng = (m / 28) * Math.PI * 2 + (randMoss() - 0.5) * 0.22;
            const mRad = m < 12 ? (2.95 + randMoss() * 1.15) : (4.35 + randMoss() * 1.65);
            const mx = gx + Math.cos(mAng) * mRad;
            const mz = gz + Math.sin(mAng) * mRad;
            // Keep offering stone slab cleanly uncovered
            if (mz > gz + 3.1 && Math.abs(mx - gx) < 1.35) continue;
            const padR = 1.05 + randMoss() * 0.78;
            const padGeo = new THREE.DodecahedronGeometry(padR, 1);
            padGeo.scale(1.12, 0.14 + randMoss() * 0.06, 0.94);
            shrine.put(
                padGeo,
                mossCarpetColors[m % mossCarpetColors.length],
                mx,
                gy - 0.02 + (m < 12 ? 0.03 : -0.02),
                mz,
                0,
                mAng,
                0
            );
        }

        // Circular mossy stone shrine ring around the broadened roots
        shrine.column(0x747a70, 3.35, 3.60, 0.22, gx, gy - 0.05, gz, 18);
        shrine.column(0x84897f, 2.85, 3.02, 0.12, gx, gy + 0.05, gz, 18);

        // South prayer offering stone slab facing the incoming stepping-stone causeway
        shrine.box(0x8c9087, 1.50, 0.24, 0.88, gx, gy + 0.14, gz + 3.88);
        shrine.box(0x6e746a, 1.68, 0.12, 1.04, gx, gy + 0.02, gz + 3.88);

        // Denser mossy granite outcrop boulders clutching the arching roots & edging the island shore (0 extra DCs!)
        const boulderTones = [0x55644f, 0x475943, 0x676f63, 0x3f523c, 0x70776b];
        for (let i = 0; i < 34; i++) {
            const isRootRock = i < 12;
            const ang = isRootRock
                ? (i / 12) * Math.PI * 2 + 0.82
                : ((i - 12) / 22) * Math.PI * 2 + 0.18;
            const rad = isRootRock ? (3.05 + (i % 3) * 0.34) : (5.45 + (i % 4) * 0.28);
            const bx = gx + Math.cos(ang) * rad;
            const bz = gz + Math.sin(ang) * rad;
            // Keep south causeway entrance & offering slab completely unobstructed
            if (bz > gz + 2.4 && Math.abs(bx - gx) < 2.2) continue;
            const rBase = isRootRock ? (0.46 + (i % 3) * 0.15) : (0.52 + (i % 4) * 0.18);
            const rGeo = new THREE.DodecahedronGeometry(rBase, 1);
            rGeo.scale(1.22 + (i % 2) * 0.26, 0.56 + (i % 3) * 0.14, 1.04);
            const by = isRootRock ? (gy + rBase * 0.18) : (gy - 0.16 + rBase * 0.14);
            shrine.put(rGeo, boulderTones[i % boulderTones.length], bx, by, bz, 0.08 * (i % 3), ang, 0.06);
        }

        // Tiny white & pale-cream wildflower clusters scattered across the island moss (0 extra DCs!)
        const randFlowers = randomStream(41827);
        const flowerCols = [0xf7f5eb, 0xf2eedc, 0xe8f0e4, 0xfbf4d8];
        for (let i = 0; i < 42; i++) {
            const ang = randFlowers() * Math.PI * 2;
            const rad = 3.1 + randFlowers() * 2.85;
            const fx = gx + Math.cos(ang) * rad;
            const fz = gz + Math.sin(ang) * rad;
            if (fz > gz + 2.3 && Math.abs(fx - gx) < 1.95) continue;
            for (let b = 0; b < 3; b++) {
                const bx = fx + (randFlowers() - 0.5) * 0.34;
                const bz = fz + (randFlowers() - 0.5) * 0.34;
                const by = gy + 0.10 + randFlowers() * 0.16;
                shrine.put(new THREE.OctahedronGeometry(0.055 + randFlowers() * 0.025, 0), flowerCols[(i + b) % flowerCols.length], bx, by, bz, 0, randFlowers() * 3.14, 0);
            }
        }

        // 6 Carved Stone Toro Lanterns encircling the ancient sacred shrine ring (south approach wide open!)
        const lanternAngles = [Math.PI * 0.20, Math.PI * 0.80, -Math.PI * 0.15, -Math.PI * 0.85, Math.PI * 0.02, -Math.PI * 0.50];
        this._lanternPositions = [];
        for (const ang of lanternAngles) {
            const lx = gx + Math.cos(ang) * 5.02;
            const lz = gz + Math.sin(ang) * 5.02;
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

        // 5. Subtle Volumetric Canopy God-Rays (1 DC — 3 angled translucent shafts slanting onto the south shrine!)
        this.buildCanopyGodRays(gx, gy, gz);
    }

    /**
     * 3 angled soft additive volumetric light shafts filtering down through the dense eastern
     * Goshinboku canopy onto the south offering slab (1 draw call).
     */
    buildCanopyGodRays(gx, gy, gz) {
        const shaftSpecs = [
            { topX: gx + 5.2, topY: gy + 17.5, topZ: gz + 0.8,  botX: gx + 0.1,  botY: gy + 0.35, botZ: gz + 3.65, rTop: 0.55, rBot: 2.35 },
            { topX: gx + 6.6, topY: gy + 15.8, topZ: gz + 2.8,  botX: gx + 1.5,  botY: gy + 0.35, botZ: gz + 4.45, rTop: 0.45, rBot: 1.95 },
            { topX: gx + 3.8, topY: gy + 19.2, topZ: gz - 0.6,  botX: gx - 1.15, botY: gy + 0.35, botZ: gz + 2.95, rTop: 0.48, rBot: 2.05 }
        ];

        const posArr = [];
        const normArr = [];
        const uvArr = [];
        const idxArr = [];
        const tmpDir = new THREE.Vector3();
        const tmpUp = new THREE.Vector3(0, 1, 0);
        const tmpQuat = new THREE.Quaternion();
        const tmpMat = new THREE.Matrix4();
        const tmpVec = new THREE.Vector3();
        const tmpNorm = new THREE.Vector3();
        const normMat = new THREE.Matrix3();

        for (const s of shaftSpecs) {
            const top = new THREE.Vector3(s.topX, s.topY, s.topZ);
            const bot = new THREE.Vector3(s.botX, s.botY, s.botZ);
            tmpDir.subVectors(top, bot);
            const len = tmpDir.length();
            tmpDir.divideScalar(len);
            const mid = top.clone().add(bot).multiplyScalar(0.5);

            tmpQuat.setFromUnitVectors(tmpUp, tmpDir);
            tmpMat.compose(mid, tmpQuat, new THREE.Vector3(1, 1, 1));
            normMat.getNormalMatrix(tmpMat);

            const cyl = new THREE.CylinderGeometry(s.rTop, s.rBot, len, 14, 1, true);
            const cPos = cyl.attributes.position;
            const cNorm = cyl.attributes.normal;
            const cUv = cyl.attributes.uv;
            const baseV = posArr.length / 3;

            for (let i = 0; i < cPos.count; i++) {
                tmpVec.fromBufferAttribute(cPos, i).applyMatrix4(tmpMat);
                posArr.push(tmpVec.x, tmpVec.y, tmpVec.z);
                tmpNorm.fromBufferAttribute(cNorm, i).applyMatrix3(normMat).normalize();
                normArr.push(tmpNorm.x, tmpNorm.y, tmpNorm.z);
                uvArr.push(cUv.getX(i), cUv.getY(i));
            }
            const cIdx = cyl.index.array;
            for (let i = 0; i < cIdx.length; i++) {
                idxArr.push(baseV + cIdx[i]);
            }
            cyl.dispose();
        }

        const rayGeo = new THREE.BufferGeometry();
        rayGeo.setAttribute('position', new THREE.Float32BufferAttribute(posArr, 3));
        rayGeo.setAttribute('normal', new THREE.Float32BufferAttribute(normArr, 3));
        rayGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvArr, 2));
        rayGeo.setIndex(idxArr);
        rayGeo.computeBoundingSphere();

        this.godRayMaterial = new THREE.ShaderMaterial({
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
            blending: THREE.AdditiveBlending,
            uniforms: {
                uTime: { value: 0.0 },
                uIntensity: { value: 0.075 },
                uKatawareFactor: { value: 0.0 }
            },
            vertexShader: `
                varying vec2 vUv;
                varying vec3 vViewNormal;
                varying vec3 vViewDir;
                void main() {
                    vUv = uv;
                    vec4 mvPos = modelViewMatrix * vec4(position, 1.0);
                    vViewNormal = normalize(normalMatrix * normal);
                    vViewDir = normalize(-mvPos.xyz);
                    gl_Position = projectionMatrix * mvPos;
                }
            `,
            fragmentShader: `
                uniform float uTime;
                uniform float uIntensity;
                uniform float uKatawareFactor;
                varying vec2 vUv;
                varying vec3 vViewNormal;
                varying vec3 vViewDir;

                void main() {
                    // Smooth vertical fade at both canopy entry (vUv.y -> 1) and mossy ground (vUv.y -> 0)
                    float vFade = smoothstep(0.0, 0.34, vUv.y) * smoothstep(1.0, 0.56, vUv.y);
                    // Ultra-soft radial edge fade using view-angle Fresnel so cylinder edges never appear hard
                    float ndv = abs(dot(normalize(vViewNormal), normalize(vViewDir)));
                    float edgeFade = pow(clamp(ndv, 0.0, 1.0), 3.0);
                    float shimmer = 0.85 + 0.15 * sin(vUv.x * 12.566 + uTime * 0.45 + vUv.y * 3.0);
                    float alpha = vFade * edgeFade * shimmer * uIntensity;
                    if (alpha < 0.002) discard;

                    vec3 sunGold = vec3(1.0, 0.91, 0.66);
                    vec3 kataAmber = vec3(1.0, 0.62, 0.34);
                    vec3 col = mix(sunGold, kataAmber, uKatawareFactor * 0.85);
                    gl_FragColor = vec4(col, alpha);
                }
            `
        });

        const rayMesh = new THREE.Mesh(rayGeo, this.godRayMaterial);
        rayMesh.name = 'GoshinbokuGodRays';
        rayMesh.renderOrder = 8;
        rayMesh.matrixAutoUpdate = false;
        rayMesh.updateMatrix();
        this.group.add(rayMesh);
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
            { x: gx, z: gz, radius: Math.max(trunkRadius, 2.28) },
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

        // Compute Kataware-doki factor from shared atmosphere uniform or timeOfDay,
        // boosted temporarily during the 15s Kumihimo & Twin Tiamat Comet Shower!
        let showerBoost = 0;
        if (this.katawareShowerRemaining > 0) {
            this.katawareShowerRemaining = Math.max(0, this.katawareShowerRemaining - dt);
            showerBoost = Math.min(1, this.katawareShowerRemaining / 2.2);
            if (this.katawareShowerRemaining === 0 && this._katawareMoodApplied) {
                this._katawareMoodApplied = false;
                const g = this._katawareGame;
                if (g && !g.inIsolatedRealm) {
                    g.dayNightCycle?.setEnvironmentMoodOverride?.(null);
                }
            }
        }

        const baseKataware = atmosphereUniforms?.uKatawareFactor?.value ?? (
            THREE.MathUtils.smoothstep(timeOfDay, 17.5, 17.95) *
            (1.0 - THREE.MathUtils.smoothstep(timeOfDay, 18.4, 18.75))
        );
        const kataware = Math.max(baseKataware, showerBoost);
        const isWarmHour = timeOfDay < 6.5 || timeOfDay > 17.0;
        const glowBias = Math.max(isWarmHour ? 1.0 : 0.38, kataware);

        if (this.haloPoints?.material) {
            const pulse = 0.90 + 0.10 * Math.sin(this.elapsed * 2.1);
            this.haloPoints.material.opacity = (0.22 + 0.34 * glowBias + 0.18 * this.prayerBurst + 0.20 * showerBoost) * pulse;
        }

        if (this.godRayMaterial) {
            const daySun = THREE.MathUtils.smoothstep(timeOfDay, 6.0, 8.2) * (1.0 - THREE.MathUtils.smoothstep(timeOfDay, 18.6, 19.8));
            const rayAmp = Math.max(daySun * 0.14, kataware * 0.24) + this.prayerBurst * 0.12 + showerBoost * 0.18;
            this.godRayMaterial.uniforms.uTime.value = this.elapsed;
            this.godRayMaterial.uniforms.uKatawareFactor.value = kataware;
            this.godRayMaterial.uniforms.uIntensity.value = rayAmp;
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
            const speedBoost = 1.0 + this.prayerBurst * 2.4 + showerBoost * 1.9;

            for (let i = 0; i < this._moteSeeds.length; i++) {
                const s = this._moteSeeds[i];
                s.yOff += dt * s.speed * speedBoost;
                if (s.yOff > 8.6) s.yOff -= 8.1;
                const ang = s.ang + this.elapsed * (0.14 + this.prayerBurst * 0.45 + showerBoost * 0.65);
                const swirlR = s.rad + Math.sin(this.elapsed * 0.9 + s.phase) * (0.28 + showerBoost * 0.42);
                pos.setXYZ(
                    i,
                    gx + Math.cos(ang) * swirlR,
                    gy + s.yOff,
                    gz + Math.sin(ang) * swirlR
                );
            }
            pos.needsUpdate = true;
            this.motePoints.material.opacity = Math.min(1, 0.26 + 0.34 * Math.max(kataware, isWarmHour ? 0.65 : 0.15) + 0.42 * this.prayerBurst + 0.28 * showerBoost);
            this.motePoints.material.size = 0.22 + 0.16 * this.prayerBurst + 0.06 * kataware + 0.14 * showerBoost;
        }
    }

    /**
     * Item 32: Caldera Island & causeway water-edge fishing spot hook.
     */
    isCalderaFishingSpot(pos) {
        if (!pos) return false;
        const distIsland = Math.hypot(pos.x - ITOMORI_CRATER.cx, pos.z - ITOMORI_CRATER.cz);
        const onIslandShore = distIsland >= 3.2 && distIsland <= ITOMORI_CRATER.islandRadius + 1.2;
        const onCausewayWater = Math.abs(pos.x - ITOMORI_CAUSEWAY.cx) <= 2.4 &&
            pos.z >= ITOMORI_CAUSEWAY.minZ - 0.5 && pos.z <= -114.5;
        return onIslandShore || onCausewayWater;
    }

    pickCalderaRareFish(rand = Math.random) {
        const idx = Math.floor(Math.max(0, Math.min(0.999999, rand())) * ITOMORI_RARE_FISH.length);
        return ITOMORI_RARE_FISH[idx];
    }

    /**
     * Item 30: Trigger 15-second Kataware-doki Sunset & Twin Tiamat Comet Shower.
     */
    triggerKatawareShower(game = null, durationSec = 15, opts = {}) {
        const dur = Math.max(3, Number(durationSec) || 15);
        this.katawareShowerDuration = dur;
        this.katawareShowerRemaining = Math.max(this.katawareShowerRemaining, dur);
        this.prayerBurst = 1.0;
        if (game) this._katawareGame = game;

        const g = game || this._katawareGame;
        if (g && !g.inIsolatedRealm) {
            g.dayNightCycle?.setEnvironmentMoodOverride?.('kataware');
            g.postProcessing?.setGradingMood?.('kataware');
            this._katawareMoodApplied = true;
        }

        if (g?.spatialAudioZoneManager?.ringShrineBell) {
            g.spatialAudioZoneManager.ringShrineBell();
        } else {
            this.playShrineBellChime();
        }

        const msg = opts.remote
            ? lang(
                '☄ Hoàng hôn Kataware-doki bừng sáng trên hồ Itomori — Mưa Sao Chổi Tiamat đôi đang rơi!',
                '☄ Kataware-doki glows across Itomori Crater — the Twin Tiamat Comet Shower fills the twilight sky!'
            )
            : lang(
                '☄ Bạn dâng Kuchikamizake & buộc sợi chỉ đỏ Kumihimo — 15 giây Kataware-doki và Mưa Sao Chổi Tiamat đôi bừng sáng!',
                '☄ You offer Kuchikamizake & tie the crimson Kumihimo — 15 seconds of Kataware-doki and Twin Tiamat Comet Shower ignite!'
            );
        const toast = g?.onToast || this.onToast;
        if (typeof toast === 'function') toast(msg, 'success');

        if (!opts.remote) {
            this._emitActivity('itomori_kumihimo', { durationSec: dur, stamp: 'itomori_kumihimo' });
        }
        return true;
    }

    offerKumihimo(game = null) {
        const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
        if (now < this._nextPrayAt) return false;
        this._nextPrayAt = now + 3800;

        if (game?.playPlayerEmote) {
            const played = game.playPlayerEmote('TieKumihimo');
            if (played === false) {
                const prayed = game.playPlayerEmote('Pray');
                if (prayed === false) game.playPlayerEmote('Bow');
            }
        }
        return this.triggerKatawareShower(game, 15, { remote: false });
    }

    /**
     * Item 29: Suga Overlook Deck Bench sit prompt facing the emerald caldera lake.
     */
    sitAtOverlookBench(game = null) {
        if (!game?.player) {
            this._emitActivity('itomori_overlook_bench', { seated: false });
            return false;
        }
        if (this._overlookSeated && game.playerEmote) {
            this._overlookSeated = false;
            game.cancelPlayerAction?.();
            if (this._savedOverlookCam && game.targetCameraRotation) {
                game.targetCameraRotation.yaw = this._savedOverlookCam.yaw;
                game.targetCameraRotation.pitch = this._savedOverlookCam.pitch;
                if (typeof this._savedOverlookCam.dist === 'number') {
                    game.targetCameraDistance = this._savedOverlookCam.dist;
                }
            }
            this._savedOverlookCam = null;
            return true;
        }

        game.teleportPlayer?.(ITOMORI_OVERLOOK_BENCH.x, ITOMORI_OVERLOOK_BENCH.z);
        game.player.position.y = ITOMORI_OVERLOOK_BENCH.y;
        const dx = ITOMORI_CRATER.cx - ITOMORI_OVERLOOK_BENCH.x;
        const dz = ITOMORI_CRATER.cz - ITOMORI_OVERLOOK_BENCH.z;
        game.player.rotation.y = Math.atan2(dx, dz);

        if (game.targetCameraRotation) {
            this._savedOverlookCam = {
                yaw: game.targetCameraRotation.yaw,
                pitch: game.targetCameraRotation.pitch,
                dist: game.targetCameraDistance
            };
            game.targetCameraRotation.yaw = Math.atan2(-dx, -dz);
            game.targetCameraRotation.pitch = 0.08;
            if (typeof game.targetCameraDistance === 'number') {
                game.targetCameraDistance = 5.4;
            }
        }

        game.playPlayerEmote?.('Meditate');
        this._overlookSeated = true;
        const toast = game.onToast || this.onToast;
        toast?.(
            lang(
                'Bạn ngồi trên băng ghế Đài Quan Sát Suga — cả hồ miệng núi lửa Itomori và vệt sao chổi trải rộng trước mắt.',
                'You sit on the Suga Overlook bench — Itomori Crater Lake and the comet sky unfold before you.'
            ),
            'info'
        );
        this._emitActivity('itomori_overlook_bench', { seated: true });
        return true;
    }

    /**
     * Item 32: Caldera Island fishing spot hook returning a rare Itomori fish hint.
     */
    castCalderaLine(game = null) {
        const now = typeof performance !== 'undefined' ? performance.now() : Date.now();
        if (now < this._nextFishHintAt) return null;
        this._nextFishHintAt = now + 2600;

        const fishId = this.pickCalderaRareFish();
        const fishNames = {
            itomori_comet_carp: lang('Cá Chép Sao Chổi Itomori', 'Itomori Comet Carp'),
            itomori_twilight_ayu: lang('Cá Ayu Hoàng Hôn Itomori', 'Itomori Twilight Ayu'),
            itomori_jade_eel: lang('Lươn Ngọc Bích Miệng Núi Lửa', 'Itomori Jade Eel')
        };
        if (game?.zenFishing && typeof game.zenFishing.startFishing === 'function' && game.zenFishing.state === 'IDLE') {
            game.zenFishing.nextRareFishHint = fishId;
            try { game.zenFishing.startFishing(); } catch { /* optional */ }
        }
        const toast = game?.onToast || this.onToast;
        toast?.(
            lang(
                `🎣 Mặt hồ miệng núi lửa gợn sóng bạc — có bóng ${fishNames[fishId]} bơi dưới làn nước ngọc!`,
                `🎣 Silver ripples cross the caldera mirror — a rare ${fishNames[fishId]} shimmers beneath the jade surface!`
            ),
            'info'
        );
        this._emitActivity('itomori_fishing', { fishId });
        return fishId;
    }

    _emitActivity(activityId, payload = {}) {
        if (typeof this.onActivityComplete === 'function') {
            this.onActivityComplete(activityId, payload);
            return;
        }
        try {
            if (typeof window !== 'undefined') {
                const client = window.multiplayerClient;
                client?.recordPilgrimageActivity?.('itomori', activityId, payload);
                if (activityId === 'itomori_kumihimo') {
                    client?.sendLandmarkEvent?.('itomori_kumihimo', { durationMs: (payload.durationSec || 15) * 1000 });
                }
                window.goshuinchoModal?.recordActivity?.(activityId, { ...payload, landmarkId: 'itomori' });
            }
        } catch { /* ignore */ }
    }

    /**
     * Proximity prompts across Itomori Sanctuary (Goshinboku Kumihimo, Suga Overlook Bench,
     * Rim Torii Omikuji delegation, and Caldera Island rare fishing spot).
     * Preserves the 42-anchor invariant cleanly!
     */
    getNearbyPrompt(playerPos) {
        if (!playerPos) return null;

        // 1. Goshinboku Hollow Shrine Alcove (Item 30)
        const distShrine = Math.hypot(playerPos.x - GOSHINBOKU_SHRINE.x, playerPos.z - GOSHINBOKU_SHRINE.z);
        if (distShrine <= GOSHINBOKU_SHRINE.promptRadius) {
            return {
                id: 'itomori_kumihimo',
                key: 'E',
                label: lang('Dâng Kuchikamizake & Buộc Dây Đỏ Kumihimo', 'Offer Kuchikamizake & Tie Red Kumihimo'),
                pos: { x: GOSHINBOKU_SHRINE.x, y: GOSHINBOKU_SHRINE.y, z: GOSHINBOKU_SHRINE.z },
                trigger: (game) => this.offerKumihimo(game)
            };
        }

        // 2. Suga Overlook Deck Bench (Item 29)
        const distBench = Math.hypot(playerPos.x - ITOMORI_OVERLOOK_BENCH.x, playerPos.z - ITOMORI_OVERLOOK_BENCH.z);
        if (distBench <= 2.4) {
            return {
                id: 'itomori_overlook_bench',
                key: 'E',
                label: this._overlookSeated
                    ? lang('Đứng dậy khỏi đài quan sát', 'Stand up from overlook bench')
                    : lang('Ngồi ngắm hồ miệng núi lửa', 'Sit & Watch Caldera Lake'),
                pos: { x: ITOMORI_OVERLOOK_BENCH.x, y: ITOMORI_OVERLOOK_BENCH.y, z: ITOMORI_OVERLOOK_BENCH.z },
                trigger: (game) => this.sitAtOverlookBench(game)
            };
        }

        // 3. Rim Torii Omikuji Fortune Rack (Item 31)
        const distOmikuji = Math.hypot(playerPos.x - ITOMORI_OMIKUJI_POS.x, playerPos.z - ITOMORI_OMIKUJI_POS.z);
        if (distOmikuji <= 2.8) {
            return {
                id: 'itomori_omikuji',
                key: 'E',
                label: lang('Rút quẻ Omikuji', 'Draw Omikuji Fortune'),
                pos: { x: ITOMORI_OMIKUJI_POS.x, y: ITOMORI_OMIKUJI_POS.y, z: ITOMORI_OMIKUJI_POS.z },
                trigger: (game) => {
                    if (game?.landmarkActivities?.interact) {
                        return game.landmarkActivities.interact('itomori_omikuji', game);
                    }
                    const toast = game?.onToast || this.onToast;
                    toast?.(lang('🎋 Quẻ Đại Cát (大吉) — Sợi chỉ đỏ musubi đang dẫn lối cho bạn!', '🎋 Great Blessing (大吉) — The crimson thread of musubi guides your path!'), 'success');
                    this._emitActivity('itomori_omikuji', { fortune: 'dai_kichi', tied: false });
                    return true;
                }
            };
        }

        // 4. Caldera Island Fishing Spot (Item 32)
        if (this.isCalderaFishingSpot(playerPos)) {
            return {
                id: 'itomori_fishing',
                key: 'E',
                label: lang('Câu cá hồ miệng núi lửa', 'Fish Caldera Lake'),
                pos: { x: playerPos.x, y: ITOMORI_CRATER.islandY, z: playerPos.z },
                trigger: (game) => this.castCalderaLine(game)
            };
        }

        return null;
    }

    actionAt(playerPos) {
        return this.getNearbyPrompt(playerPos);
    }

    interact(game = null) {
        return this.offerKumihimo(game);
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
