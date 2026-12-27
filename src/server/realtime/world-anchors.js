'use strict';

/**
 * Authoritative server-side world geometry, anchors, radii, and day-phase map.
 * Coordinates mirror client source-of-truth modules:
 * - public/js/world/hub-layout.js
 * - public/js/world/landmark-layout.js
 * - public/js/interaction/interaction-manager.js
 * - public/js/world/campfire-social-system.js
 * - public/js/world/spatial-boombox-manager.js
 * - public/js/npc/npc-life-system.js
 * - public/js/npc/living-npc-schedule.js
 * - src/server/progression/quest-definitions.js
 */

const WORLD_BOUNDS = Object.freeze({
    valley: Object.freeze({ minX: -220, maxX: 220, minY: -5, maxY: 45, minZ: -220, maxZ: 220 }),
    kumorin: Object.freeze({ minX: -600, maxX: 600, minY: -40, maxY: 150, minZ: -600, maxZ: 600 }),
    ever_after: Object.freeze({ minX: -120, maxX: 120, minY: -5, maxY: 40, minZ: -120, maxZ: 120 }),
    sky_shrine: Object.freeze({ minX: -48, maxX: 48, minY: -5, maxY: 60, minZ: -48, maxZ: 48 }),
    aburaya_bath: Object.freeze({ minX: -18, maxX: 18, minY: -2, maxY: 20, minZ: -15, maxZ: 15 })
});

const PORTAL_GATES = Object.freeze({
    kumorin: Object.freeze({
        gate: Object.freeze({ x: -31.5, z: -24.0 }),
        radius: 3.5,
        arrival: Object.freeze({ x: 0, y: 0, z: 500 }),
        returnPos: Object.freeze({ x: -31.5, y: 1, z: -21.5 })
    }),
    ever_after: Object.freeze({
        gate: Object.freeze({ x: 84.0, z: -76.0 }),
        radius: 4.0,
        arrival: Object.freeze({ x: 0, y: 0, z: 22 }),
        returnPos: Object.freeze({ x: 84.0, y: 13.8, z: -72.5 })
    }),
    sky_shrine: Object.freeze({
        gate: Object.freeze({ x: 78.0, z: 68.0 }),
        radius: 4.5,
        arrival: Object.freeze({ x: 0, y: 0, z: 16 }),
        returnPos: Object.freeze({ x: 78.0, y: 0.2, z: 64.5 })
    }),
    aburaya_bath: Object.freeze({
        gate: Object.freeze({ x: -93.2, z: -46.0 }),
        radius: 6.0,
        arrival: Object.freeze({ x: 0, y: 0, z: 11.2 }),
        exit: Object.freeze({ x: 0, y: 0, z: 13.5 }),
        returnPos: Object.freeze({ x: -90.5, y: 6.50, z: -46.0 })
    })
});

const VALID_WORLDS = Object.freeze(['valley', 'kumorin', 'ever_after', 'sky_shrine', 'aburaya_bath']);

const RADII = Object.freeze({
    seat: 5.5,
    kiosk: 5.5,
    vending: 5.5,
    object: 5.5,
    campfire: 7.0,
    boombox: 7.0,
    npc: 6.5,
    kumorinGate: 3.5
});

const SEAT_ANCHORS = Object.freeze({
    // Hub coding desks (HUB_DECK = { x: 22, z: -11, surfaceY: 1.19 }, desk z = -3.1 + 0.65)
    hub_desk_chair_1: Object.freeze({ x: 17.75, y: 1.19, z: -13.45, capacity: 1, category: 'coding_desk' }),
    hub_desk_chair_2: Object.freeze({ x: 19.88, y: 1.19, z: -13.45, capacity: 1, category: 'coding_desk' }),
    hub_desk_chair_3: Object.freeze({ x: 22.01, y: 1.19, z: -13.45, capacity: 1, category: 'coding_desk' }),
    hub_desk_chair_4: Object.freeze({ x: 24.14, y: 1.19, z: -13.45, capacity: 1, category: 'coding_desk' }),

    // Hub cafe stools (HUB_BAR.stoolX = 2.4, z = [0.4, 1.4, 2.4, 3.4])
    hub_cafe_lounge_chair: Object.freeze({ x: 24.4, y: 1.19, z: -10.6, capacity: 1, category: 'cafe_stool' }),
    hub_cafe_lounge_chair_2: Object.freeze({ x: 24.4, y: 1.19, z: -9.6, capacity: 1, category: 'cafe_stool' }),
    hub_cafe_lounge_chair_3: Object.freeze({ x: 24.4, y: 1.19, z: -8.6, capacity: 1, category: 'cafe_stool' }),
    hub_cafe_lounge_chair_4: Object.freeze({ x: 24.4, y: 1.19, z: -7.6, capacity: 1, category: 'cafe_stool' }),

    // Hub terrace bench
    hub_terrace_bench: Object.freeze({ x: 21.2, y: 1.19, z: -6.88, capacity: 2, category: 'bench' }),

    // Valley scenic benches
    wayside_sakura_bench: Object.freeze({ x: 5.5, y: 0.245, z: -6.0, capacity: 2, category: 'bench' }),
    river_valley_bench: Object.freeze({ x: 8.5, y: 0.24, z: 19.2, capacity: 2, category: 'bench' }),
    cherry_grove_bench: Object.freeze({ x: 13.95, y: 1.15, z: -19.05, capacity: 2, category: 'bench' }),
    hilltop_panorama_bench: Object.freeze({ x: 34.0, y: 4.58, z: -48.0, capacity: 2, category: 'bench' }),
    beach_pier_bench: Object.freeze({ x: 8.95, y: 0.2, z: 98.0, capacity: 2, category: 'bench' }),
    beach_shore_bench: Object.freeze({ x: 22.0, y: 0.0, z: 67.2, capacity: 2, category: 'bench' }),
    maple_stream_bench_1: Object.freeze({ x: 38.8, y: 0.0, z: -31.45, capacity: 2, category: 'bench' }),

    // Bamboo tea pavilion tatami mats
    bamboo_tea_mat_1: Object.freeze({ x: -22.85, y: 1.058, z: -25.0, capacity: 1, category: 'tatami' }),
    bamboo_tea_mat_2: Object.freeze({ x: -21.15, y: 1.058, z: -25.0, capacity: 1, category: 'tatami' }),

    // Maple picnic stools
    maple_picnic_stool_1: Object.freeze({ x: 42.0, y: 1.45, z: -30.75, capacity: 1, category: 'stool' }),
    maple_picnic_stool_2: Object.freeze({ x: 40.75, y: 1.45, z: -32.0, capacity: 1, category: 'stool' }),
    maple_picnic_stool_3: Object.freeze({ x: 42.0, y: 1.45, z: -33.25, capacity: 1, category: 'stool' }),
    maple_picnic_stool_4: Object.freeze({ x: 43.25, y: 1.45, z: -32.0, capacity: 1, category: 'stool' }),

    // Campfire cedar log benches
    campfire_bench_1: Object.freeze({ x: 11.75, y: 0.55, z: 18.2, capacity: 2, category: 'campfire_log' }),
    campfire_bench_2: Object.freeze({ x: 14.0, y: 0.55, z: 16.15, capacity: 2, category: 'campfire_log' }),
    campfire_bench_3: Object.freeze({ x: 16.25, y: 0.55, z: 18.2, capacity: 2, category: 'campfire_log' })
});

const OBJECT_ANCHORS = Object.freeze({
    hub_kiosk_terminal: Object.freeze({ x: 17.8, y: 1.19, z: -9.0 }),
    hub_barista_spot: Object.freeze({ x: 26.61, y: 1.19, z: -9.58 }),
    village_vending_machine: Object.freeze({ x: 3.6, y: 0.12, z: -21.5 }),
    village_vintage_bicycle: Object.freeze({ x: 3.8, y: 0.1, z: -19.5 }),
    'vintage-bicycle': Object.freeze({ x: 3.8, y: 0.1, z: -19.5 }),
    alpine_overlook_telescope: Object.freeze({ x: 34.85, y: 4.58, z: -46.45 }),
    'notice-board-village': Object.freeze({ x: 0.7, y: 0.12, z: -23.5 }),
    'notice-board-hub': Object.freeze({ x: 8.1, y: 0.12, z: -10.0 }),
    campfire_hearth: Object.freeze({ x: 14.0, y: 0.55, z: 18.5 }),
    campfire_party_boombox: Object.freeze({ x: 15.1, y: 0.8, z: 16.2 }),
    zen_pomodoro_sanctuary: Object.freeze({ x: 36.0, y: 0.8, z: -24.5 }),
    kumorin_gate: Object.freeze({ x: -31.5, y: 0.0, z: -24.0 })
});

// NPCs patrol autonomously across the valley on client-side schedules.
// Include every scheduled stop + quest targetPos so legitimate players
// talking to an NPC anywhere along its route are never falsely rejected.
const NPC_KNOWN_SPOTS = Object.freeze({
    lumina: Object.freeze([
        Object.freeze({ x: 17.75, z: -13.45 }),
        Object.freeze({ x: 20.7, z: -10.45 }),
        Object.freeze({ x: 24.05, z: -9.4 }),
        Object.freeze({ x: 8.5, z: 19.2 }),
        Object.freeze({ x: -22.0, z: -25.0 }),
        Object.freeze({ x: -22.85, z: -25.0 }),
        Object.freeze({ x: 6.2, z: -0.5 }),
        Object.freeze({ x: 0.0, z: 0.0 })
    ]),
    sakura: Object.freeze([
        Object.freeze({ x: 5.5, z: -6.0 }),
        Object.freeze({ x: 13.95, z: -19.05 }),
        Object.freeze({ x: 38.8, z: -31.45 }),
        Object.freeze({ x: 34.0, z: -48.0 }),
        Object.freeze({ x: -18.0, z: -25.0 })
    ]),
    ren: Object.freeze([
        Object.freeze({ x: 19.88, z: -13.45 }),
        Object.freeze({ x: 23.3, z: -10.45 }),
        Object.freeze({ x: 34.0, z: -48.0 }),
        Object.freeze({ x: 10.5, z: 98.0 }),
        Object.freeze({ x: 8.8, z: 0.05 }),
        Object.freeze({ x: -28.0, z: 12.0 })
    ]),
    kaede: Object.freeze([
        Object.freeze({ x: 2.8, z: -21.5 }),
        Object.freeze({ x: 16.75, z: -9.0 }),
        Object.freeze({ x: 18.85, z: -9.0 }),
        Object.freeze({ x: 42.0, z: -30.75 }),
        Object.freeze({ x: 5.5, z: -6.0 }),
        Object.freeze({ x: 5.0, z: -2.0 })
    ]),
    kaito: Object.freeze([
        Object.freeze({ x: 26.6, z: -9.6 }),
        Object.freeze({ x: 24.4, z: -9.6 })
    ])
});

function getDayPhase(gameTime) {
    if (!Number.isFinite(gameTime)) return undefined;
    const h = ((gameTime % 24) + 24) % 24;
    if (h >= 5.0 && h < 8.0) return 'dawn';
    if (h >= 8.0 && h < 17.0) return 'midday';
    if (h >= 17.0 && h < 20.0) return 'twilight';
    return 'night';
}

function clampCoordinate(value, previous, min, max) {
    return Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : previous;
}

function clampToWorldBounds(pos, worldId = 'valley', fallback = { x: 0, y: 0, z: 0 }) {
    const bounds = Object.hasOwn(WORLD_BOUNDS, worldId) ? WORLD_BOUNDS[worldId] : WORLD_BOUNDS.valley;
    return {
        x: clampCoordinate(pos?.x, fallback.x, bounds.minX, bounds.maxX),
        y: clampCoordinate(pos?.y, fallback.y, bounds.minY, bounds.maxY),
        z: clampCoordinate(pos?.z, fallback.z, bounds.minZ, bounds.maxZ)
    };
}

function isFinitePosition(pos) {
    return Boolean(pos && Number.isFinite(pos.x) && Number.isFinite(pos.z));
}

function isWithinRadius(pos, target, radius) {
    return isFinitePosition(pos) && isFinitePosition(target) &&
        Math.hypot(pos.x - target.x, pos.z - target.z) <= radius;
}

function isWithinAnySpot(pos, spots, radius) {
    if (!isFinitePosition(pos) || !Array.isArray(spots) || spots.length === 0) return false;
    return spots.some(spot => isWithinRadius(pos, spot, radius));
}

function getSeatAnchor(anchorId) {
    if (typeof anchorId !== 'string' || !Object.hasOwn(SEAT_ANCHORS, anchorId)) return null;
    return SEAT_ANCHORS[anchorId];
}

function getSeatCapacity(anchorId) {
    return getSeatAnchor(anchorId)?.capacity || 0;
}

function getObjectAnchor(anchorId) {
    if (typeof anchorId !== 'string' || !Object.hasOwn(OBJECT_ANCHORS, anchorId)) return null;
    return OBJECT_ANCHORS[anchorId];
}

function getNpcSpots(npcName) {
    if (typeof npcName !== 'string') return null;
    const key = npcName.trim().toLowerCase();
    return Object.hasOwn(NPC_KNOWN_SPOTS, key) ? NPC_KNOWN_SPOTS[key] : null;
}

module.exports = {
    WORLD_BOUNDS,
    PORTAL_GATES,
    VALID_WORLDS,
    RADII,
    SEAT_ANCHORS,
    OBJECT_ANCHORS,
    NPC_KNOWN_SPOTS,
    getDayPhase,
    clampCoordinate,
    clampToWorldBounds,
    isFinitePosition,
    isWithinRadius,
    isWithinAnySpot,
    getSeatAnchor,
    getSeatCapacity,
    getObjectAnchor,
    getNpcSpots
};
