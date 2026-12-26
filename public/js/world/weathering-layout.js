/**
 * Pure mathematical layout, elevation, and containment helpers for the
 * Weathering With You half-submerged coastal ruin stairs at (78.0, 68.0).
 * Zero DOM / Three.js imports so Node unit tests verify every step seam directly.
 */

export const WEATHERING_GATE_POS = Object.freeze({ x: 78.0, y: -0.20, z: 68.0 });

export const WEATHERING_BOARDWALK = Object.freeze({
    minX: 76.7,
    maxX: 79.3,
    minZ: 59.5,
    maxZ: 64.6,
    y: 0.18
});

export const WEATHERING_STAIRS = Object.freeze({
    minX: 76.68,
    maxX: 79.32,
    startZ: 64.6,
    endZ: 68.2,
    startY: 0.18,
    endY: 2.92,
    steps: 12
});

export const WEATHERING_LANDING = Object.freeze({
    minX: 76.1,
    maxX: 79.9,
    minZ: 68.2,
    maxZ: 71.15,
    y: 2.92
});

const clamp = (v, min, max) => (v < min ? min : (v > max ? max : v));

export function isOnWeatheringBoardwalk(x, z) {
    const b = WEATHERING_BOARDWALK;
    return x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ;
}

export function isOnWeatheringStairs(x, z) {
    const s = WEATHERING_STAIRS;
    return x >= s.minX && x <= s.maxX && z >= s.startZ && z <= s.endZ;
}

export function isOnWeatheringLanding(x, z) {
    const l = WEATHERING_LANDING;
    return x >= l.minX && x <= l.maxX && z >= l.minZ && z <= l.maxZ;
}

export function weatheringGateWalkableHeight(x, z) {
    if (isOnWeatheringLanding(x, z)) return WEATHERING_LANDING.y;
    if (isOnWeatheringStairs(x, z)) {
        const s = WEATHERING_STAIRS;
        const t = clamp((z - s.startZ) / (s.endZ - s.startZ), 0, 1);
        return s.startY + (s.endY - s.startY) * t;
    }
    if (isOnWeatheringBoardwalk(x, z)) return WEATHERING_BOARDWALK.y;
    return null;
}

export function constrainWeatheringGate(x, z, r = 0.28) {
    let resX = x;
    let resZ = z;
    const s = WEATHERING_STAIRS;
    const l = WEATHERING_LANDING;
    const margin = r + 0.45;

    // 1. Inside concrete stairs between cheek walls (mouth at z = 64.6 & top at z = 68.2 open!)
    if (resZ >= s.startZ && resZ <= s.endZ && resX >= s.minX - margin && resX <= s.maxX + margin) {
        resX = clamp(resX, s.minX + r, s.maxX - r);
        return { x: resX, z: resZ };
    }

    // 2. Inside top rooftop landing (south/east/west parapets closed, north stair entry open!)
    if (resZ > s.endZ && resZ <= l.maxZ + margin && resX >= l.minX - margin && resX <= l.maxX + margin) {
        const inMouth = resX >= s.minX + r && resX <= s.maxX - r;
        resX = clamp(resX, l.minX + r, l.maxX - r);
        resZ = Math.min(resZ, l.maxZ - r);
        if (!inMouth && resZ < l.minZ + r) {
            resZ = l.minZ + r;
        }
        return { x: resX, z: resZ };
    }

    return { x: resX, z: resZ };
}
