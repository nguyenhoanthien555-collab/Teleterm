export const TEA_PAVILION = { x: -22, z: -25, deckSize: 4.8, deckTop: 0.24, roofRadius: 4.35 };
export const TEA_STEPS = [
    { width: 1.4, depth: 0.38, dz: 2.44, top: 0.21 },
    { width: 1.6, depth: 0.44, dz: 2.65, top: 0.11 }
];
export const TEA_PAVERS = [
    { dx: 0.10, dz: 3.12 }, { dx: -0.15, dz: 3.65 }, { dx: 0.12, dz: 4.18 }
];
export function teaStepAt(x, z) {
    return TEA_STEPS.find(s => Math.abs(x - TEA_PAVILION.x) <= s.width / 2 &&
        Math.abs(z - TEA_PAVILION.z - s.dz) <= s.depth / 2);
}
export function onTeaPaver(x, z) {
    return TEA_PAVERS.some(p => (x - TEA_PAVILION.x - p.dx) ** 2 +
        (z - TEA_PAVILION.z - p.dz) ** 2 <= 0.32 ** 2);
}

export const ONSEN_POOL = { x: -36, z: -38, radiusX: 4.8, radiusZ: 3.6, waterY: 2.70, exitZ: -33.65 };
export const ONSEN_BRIDGE = { x: -31.5, z: -38, span: 4.2, width: 1.6 };
export const ZEN_POND = { x: 38, z: -26, radiusX: 5.2, radiusZ: 4 };
export const RICE_PADDIES = [
    { x: -16.175, width: 7.45, levels: [0.075, 0.096, 0.123] },
    { x: -23.975, width: 7.94, levels: [0.276, 0.279, 0.291] },
    { x: -32.30, width: 8.44, levels: [0.524, 0.505, 0.497] }
].flatMap((tier, i) => [-3.325, 5, 13.325].map((z, row) => ({
    id: `paddy_t${i + 1}_${['north', 'central', 'south'][row]}`,
    x: tier.x, z, w: tier.width, d: 8.10, yWater: tier.levels[row],
    density: i === 0 ? 9 : 8, tint: [0x84cc16, 0x65a30d, 0xa3e635][(row + i) % 3]
})));
export const RICE_CANAL = { x: -11.8, z: 5, length: 25.2, waterY: -0.08, width: 0.92 };
export const RICE_BRIDGE = { x: RICE_CANAL.x, z: 0.82, span: 2.15, width: 1.4, deckLift: 0.045 };
export const RICE_BERMS = [
    ...[-12.5, -19.85, -28.1, -36.5].map((x, i) => ({
        x, z: RICE_CANAL.z, w: 0.58, d: RICE_CANAL.length, top: [0.18, 0.37, 0.64, 0.64][i]
    })),
    ...[-7.4, RICE_BRIDGE.z, 9.25, 17.4].flatMap(z =>
        [-16.175, -23.975, -32.30].map((x, i) => ({
            x, z, w: [7.55, 8.45, 8.60][i], d: 0.57, top: [0.18, 0.37, 0.64][i]
        })))
];

export function riceBermHeight(x, z) {
    let top = -Infinity;
    for (const berm of RICE_BERMS) {
        if (Math.abs(x - berm.x) <= berm.w / 2 && Math.abs(z - berm.z) <= berm.d / 2) {
            top = Math.max(top, berm.top);
        }
    }
    return top;
}

export const PIER = { x: 10.5, rampStart: 74.5, start: 76, length: 24, width: 3.4, headWidth: 5.9, headLength: 4, top: 0.20, benchOffsetX: -1.55 };
export const VILLAGE_BOARD = { x: 1.2, z: -23.5 };
export const SUMMIT = { x: 0, z: -66.8 };
export const CEDAR_WOODS = { x: -25, z: -47 };
export const CAMPFIRE = { x: 14, z: 18.5 };
export const RIVER_HALF_WIDTH = 4.9;

// Keep the visible alpine silhouettes and the sliding volumes on the same footprint.
export const ALPINE_CRAGS = [
    [26, -62, 7.5, 9.2, 6.5, 0.35],
    [32, -58, 6.8, 8.4, 5.8, -0.22],
    [21, -58, 5.5, 6.8, 5.2, 0.78],
    [38, -64, 8.2, 11, 7, 0.15],
    [-25, -62, 7.2, 8.8, 6.4, -0.42],
    [-32, -58, 6.5, 8.2, 5.6, 0.31],
    [-19, -54, 5.4, 6.5, 4.8, -0.65],
    [-37, -65, 8, 10.5, 7.2, -0.18],
    [-8, -68, 6.2, 7.5, 5.5, 0.52],
    [9, -68, 6.2, 7.5, 5.5, -0.45],
    [-2, -75, 5.8, 7, 5, 0.12],
    [5, -74, 6.5, 8, 5.2, 0.88],
    [16, -44, 4.2, 4.8, 3.8, 0.28],
    [-14, -44, 4, 4.6, 3.6, -0.35],
    [42, -48, 5.2, 6.2, 4.5, 0.65],
    [-42, -48, 5, 6, 4.2, -0.55]
].map(([x, z, sx, sy, sz, rotY]) => ({ x, z, sx, sy, sz, rotY, radius: Math.max(sx, sz) * 0.94 }));

export function pierHalfWidth(z) {
    const end = PIER.start + PIER.length;
    if (z < PIER.rampStart || z > end) return 0;
    return (z >= end - PIER.headLength ? PIER.headWidth : PIER.width) / 2;
}

export function isOnPier(x, z) {
    const halfWidth = pierHalfWidth(z);
    return halfWidth > 0 && Math.abs(x - PIER.x) <= halfWidth;
}

export function pierFloor(terrain, z) {
    if (z >= PIER.start) return PIER.top;
    const toe = (terrain?.getTerrainHeight(PIER.x, PIER.rampStart) ?? 0) + 0.022;
    const progress = Math.max(0, (z - PIER.rampStart) / (PIER.start - PIER.rampStart));
    return toe + (PIER.top - toe) * progress;
}

export function isOnFootbridge(x, z, bridge) {
    return Math.abs(x - bridge.x) <= bridge.span / 2 && Math.abs(z - bridge.z) <= bridge.width / 2;
}

export function riverStoneAt(x, z) {
    if (Math.abs(x + 16) > 1.2 || z < 17 || z > 31) return null;
    return RIVER_STONES.find(stone => (x - stone.x) ** 2 + (z - stone.z) ** 2 <= (stone.radius * 0.966) ** 2);
}

export function mapleStreamX(z) {
    return 32 + Math.sin(z * 0.18) * 3.5;
}

const mapleCrossingZ = -31.5;
export const MAPLE_BRIDGE = { x: mapleStreamX(mapleCrossingZ), z: mapleCrossingZ, span: 3.2, width: 1.55 };
export const MAPLE_PONDSIDE = {
    bench: { x: 38.8, z: -31.45, rotationY: -0.19, exitOffset: { x: 0, z: 0.72 } },
    sign: { x: 36.8, z: -30.57, rotationY: -0.93 },
    bowl: { x: 36.15, z: -33.05 },
    lantern: { x: 40.35, z: -31.2 }
};
export const MAPLE_TRAIL = [
    { x: 26, z: -22 }, { x: 29, z: -28.7 },
    { x: MAPLE_BRIDGE.x - 2.35, z: MAPLE_BRIDGE.z },
    { x: MAPLE_BRIDGE.x, z: MAPLE_BRIDGE.z },
    { x: MAPLE_BRIDGE.x + 2.35, z: MAPLE_BRIDGE.z },
    { x: 38.5, z: -32.7 }, { x: 40.6, z: -32.8 }
];

export function isOnMapleBridge(x, z) {
    return isOnFootbridge(x, z, MAPLE_BRIDGE);
}

export function isInKoiClearing(x, z) {
    const { bench, bowl } = MAPLE_PONDSIDE;
    return Math.hypot((x - ZEN_POND.x) / (ZEN_POND.radiusX + 2.1), (z - ZEN_POND.z) / (ZEN_POND.radiusZ + 2.1)) < 1 ||
        Math.hypot(x - bench.x, z - bench.z) < 2.2 || Math.hypot(x - bowl.x, z - bowl.z) < 1.8;
}
export const RIVER_WATER_Y = -0.28;

export function riverCenterZ(x) {
    return 27 + Math.sin(x * 0.05) * 3.2 + Math.sin(x * 0.12) * 0.6;
}

export function getRiceBridgeFloor(terrain) {
    const { x, z, span, deckLift } = RICE_BRIDGE;
    return Math.max(riceBermHeight(x - span / 2, z), RICE_CANAL.waterY + 0.23, terrain?.getTerrainHeight(x + span / 2, z) ?? 0,
        terrain?.getTerrainHeight(x - span / 2, z) ?? 0) + deckLift;
}

export function getMapleBridgeFloor(terrain, x = MAPLE_BRIDGE.x) {
    const { x: center, z, span } = MAPLE_BRIDGE;
    const waterY = terrain?.zenPondWaterY ?? 1.1;
    const left = Math.max(waterY + 0.24, terrain?.getTerrainHeight(center - span / 2, z) ?? 0);
    const right = Math.max(waterY + 0.24, terrain?.getTerrainHeight(center + span / 2, z) ?? 0);
    return left + (right - left) * ((x - center) / span + 0.5) + 0.07;
}

export function getOnsenBridgeFloor(terrain, x) {
    const { x: center, z, span } = ONSEN_BRIDGE;
    const left = Math.max(ONSEN_POOL.waterY + 0.13, terrain?.getTerrainHeight(center - span / 2, z) ?? 0);
    const right = Math.max(ONSEN_POOL.waterY + 0.13, terrain?.getTerrainHeight(center + span / 2, z) ?? 0);
    const t = Math.max(0, Math.min(1, (x - center) / span + 0.5));
    return left + (right - left) * t + Math.sin(t * Math.PI) * 0.23 + 0.05;
}

export const RIVER_STONES = Array.from({ length: 9 }, (_, i) => ({
    x: -16 + Math.sin(i * 1.5) * 0.43,
    z: riverCenterZ(-16) - 4.9 + i * 1.225,
    radius: 0.60,
    topY: -0.035 + 0.024 * Math.sin(i * 1.9)
}));
export const ALPINE_OVERLOOK = {
    x: 34, z: -48, halfSize: 2.5, platformLift: 0.06,
    telescope: { x: 34.85, z: -46.45, target: { x: 38.4, y: 2.55, z: -26.2 } },
    gravelPad: { x: 33.2, z: -46.5, radius: 2.6 }
};
ALPINE_OVERLOOK.telescope.rotationY = Math.atan2(
    ALPINE_OVERLOOK.telescope.x - ALPINE_OVERLOOK.telescope.target.x,
    ALPINE_OVERLOOK.telescope.z - ALPINE_OVERLOOK.telescope.target.z
);
ALPINE_OVERLOOK.benchYaw = Math.atan2(ALPINE_OVERLOOK.telescope.target.x - ALPINE_OVERLOOK.x,
    ALPINE_OVERLOOK.telescope.target.z - ALPINE_OVERLOOK.z);

export function obstructsOverlook(x, z, footprint) {
    const at = ALPINE_OVERLOOK.telescope;
    const sx = -Math.sin(at.rotationY);
    const sz = -Math.cos(at.rotationY);
    const dx = x - at.x;
    const dz = z - at.z;
    const distance = dx * sx + dz * sz;
    return distance > -3 && distance < 27 && Math.abs(dx * sz - dz * sx) < footprint + distance * 0.075;
}
export const ZEN_SANCTUARY = { x: 36, z: -24.5, radius: 15 };
export const VILLAGE_COURT = { x: 0.9, z: -21.8, width: 8.4, depth: 7.2, surfaceLift: 0.04 };
export const GALLERY = { x: 11.6, z: -6.65, yaw: -.50, width: 3.4, depth: .8 };
// Facades face the square, the workshop terrace and the west irrigation lane.
// Collision, grass exclusion and foundations share the same footprint.
export const COTTAGES = [
    { x: -5.9, z: -28.3, yaw: 0, width: 5.5, depth: 4.2, cloth: 0x245968 },
    { x: 6.5, z: -28.7, yaw: 0, width: 6.4, depth: 4.6, cloth: 0xa5402b },
    { x: 34.7, z: -9.7, yaw: -Math.PI / 2, width: 6.2, depth: 4.8, cloth: 0x32605a },
    { x: -42.4, z: 10.1, yaw: Math.PI / 2, width: 5.1, depth: 4.4, cloth: 0x96552b }
].map(h => {
    const dx = (h.yaw ? h.depth : h.width) / 2;
    const dz = (h.yaw ? h.width : h.depth) / 2;
    return { ...h, minX: h.x - dx, maxX: h.x + dx, minZ: h.z - dz, maxZ: h.z + dz };
});
export const RIVER_BRIDGE = { x: 4, z: 27.91, span: 14.2, width: 3.6, baseY: 0.24, rise: 0.68, railInset: 0.12 };

export function isInVillageCourt(x, z, inset = 0) {
    return Math.abs(x - VILLAGE_COURT.x) <= VILLAGE_COURT.width / 2 - inset &&
        Math.abs(z - VILLAGE_COURT.z) <= VILLAGE_COURT.depth / 2 - inset;
}

export function riverBridgeHeight(progress) {
    return RIVER_BRIDGE.baseY + Math.sin(Math.PI * progress) * RIVER_BRIDGE.rise;
}

export function isOnRiverBridge(x, z) {
    return Math.abs(x - RIVER_BRIDGE.x) <= RIVER_BRIDGE.width / 2 &&
        Math.abs(z - RIVER_BRIDGE.z) <= RIVER_BRIDGE.span / 2;
}

export function getOverlookFloor(terrain, x, z, ground = terrain.getTerrainHeight(x, z)) {
    const { x: centerX, z: centerZ, halfSize, platformLift } = ALPINE_OVERLOOK;
    if (Math.abs(x - centerX) > halfSize || Math.abs(z - centerZ) > halfSize) return ground;
    return Math.max(ground, terrain.getTerrainHeight(centerX, centerZ) + platformLift);
}
