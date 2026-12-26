/**
 * Pure mathematical layout, elevation, surface, and containment module for
 * Your Name (Kimi no Na wa): Itomori Crater, Suga Red-Handrail Stairs,
 * Stepping-Stone Causeway, and Goshinboku Sacred Tree Island.
 *
 * Zero DOM / Three.js dependencies so Node unit tests and runtime modules
 * can import and verify every spatial invariant directly.
 */

const SQRT1_2 = Math.SQRT1_2;

/**
 * NE mountain trail spur from Maple/Alpine foothills to the foot of Suga Stairs.
 * Clears every ALPINE_CRAG by >= 4.0m and branches at (76, -78) toward Suzume Door (84, -76).
 */
export const ITOMORI_TRAIL = Object.freeze([
    Object.freeze([38.5, -40.5]),
    Object.freeze([47.5, -42.5]),
    Object.freeze([53.5, -49.5]),
    Object.freeze([60.0, -58.0]),
    Object.freeze([68.0, -68.0]),
    Object.freeze([76.0, -78.0]),
    Object.freeze([86.0, -86.0])
]);

export const SUZUME_BRANCH_TRAIL = Object.freeze([
    Object.freeze([76.0, -78.0]),
    Object.freeze([80.0, -77.0]),
    Object.freeze([84.0, -76.0])
]);

const SUGA_BASE_X = 86.0;
const SUGA_BASE_Z = -86.0;
const SUGA_TOP_X = 103.0;
const SUGA_TOP_Z = -103.0;
const SUGA_RUN = Math.hypot(SUGA_TOP_X - SUGA_BASE_X, SUGA_TOP_Z - SUGA_BASE_Z); // 24.04163056...

export const SUGA_STAIRS = Object.freeze({
    base: Object.freeze({ x: SUGA_BASE_X, y: 15.20, z: SUGA_BASE_Z }),
    top: Object.freeze({ x: SUGA_TOP_X, y: 22.40, z: SUGA_TOP_Z }),
    baseY: 15.20,
    topY: 22.40,
    run: SUGA_RUN,
    rise: 7.20,
    width: 4.6,
    halfWidth: 2.3,
    railHalfWidth: 2.16,
    steps: 48,
    yaw: Math.PI * 0.25,
    dirX: SQRT1_2,
    dirZ: -SQRT1_2
});

export const ITOMORI_CRATER = Object.freeze({
    cx: 125.0,
    cz: -130.0,
    lakeRadius: 29.5,
    waterY: 17.80,
    islandRadius: 6.5,
    islandY: 18.60,
    rimY: 22.40
});

export const GOSHINBOKU_SHRINE = Object.freeze({
    x: 125.0,
    y: 18.60,
    z: -130.0,
    promptRadius: 4.8,
    trunkRadius: 1.65
});

export const ITOMORI_OVERLOOK = Object.freeze({
    x: 104.3,
    y: 22.54,
    z: -104.3,
    radius: 3.6
});

export const ITOMORI_CAUSEWAY = Object.freeze({
    cx: 125.0,
    minX: 123.4,
    maxX: 126.6,
    width: 3.2,
    minZ: -124.0,
    maxZ: -101.0,
    rimHeadMaxZ: -97.0,
    waterEdgeZ: -118.0,
    rimY: 22.40,
    waterEdgeY: 18.05,
    islandY: 18.60
});

function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
}

function smoothstep01(t) {
    const c = clamp(t, 0, 1);
    return c * c * (3 - 2 * c);
}

/**
 * Projects world (x, z) into Suga Stairs local coordinates:
 * - u in [0, 1]: normalized progression from base (86, -86) to rim landing (103, -103)
 * - v (meters): signed lateral offset perpendicular to stair centerline (+SE / -NW)
 */
export function sugaStairsLocal(x, z) {
    const sx = x - SUGA_BASE_X;
    const sz = z - SUGA_BASE_Z;
    const along = (sx - sz) * SQRT1_2;
    const v = (sx + sz) * SQRT1_2;
    return {
        u: along / SUGA_RUN,
        v
    };
}

/**
 * Converts Suga Stairs local (u, v) back to world { x, z }.
 */
export function sugaStairsWorld(u, v = 0) {
    const along = u * SUGA_RUN;
    return {
        x: SUGA_BASE_X + (along + v) * SQRT1_2,
        z: SUGA_BASE_Z + (-along + v) * SQRT1_2
    };
}

/**
 * Walkable height along Suga Red-Handrail Stairs:
 * returns 15.20 + u * 7.20 when u in [0, 1] and |v| <= 2.3, else null.
 */
export function sugaStairsHeight(x, z) {
    const { u, v } = sugaStairsLocal(x, z);
    if (u < 0 || u > 1 || Math.abs(v) > SUGA_STAIRS.halfWidth) return null;
    if (u === 0) return SUGA_STAIRS.baseY;
    if (u === 1) return SUGA_STAIRS.topY;
    return SUGA_STAIRS.baseY + u * SUGA_STAIRS.rise;
}

/**
 * Clamps lateral drift inside the Suga Stairs handrails (|v| <= 2.16 - r) while on the flight.
 */
export function constrainSugaStairs(x, z, r = 0.28) {
    const { u, v } = sugaStairsLocal(x, z);
    if (u >= 0 && u <= 1 && Math.abs(v) <= SUGA_STAIRS.halfWidth) {
        const maxV = Math.max(0, SUGA_STAIRS.railHalfWidth - r);
        if (Math.abs(v) > maxV) {
            return sugaStairsWorld(u, clamp(v, -maxV, maxV));
        }
    }
    return { x, z };
}

/**
 * Smooth stepping-stone causeway elevation profile:
 * - z in [-101.0, -97.0]: flat rim threshold landing at 22.40m
 * - z in [-118.0, -101.0]: smooth C1 descent from 22.40m (z=-101) to 18.05m (z=-118)
 * - z in [-123.5, -118.0]: smooth C1 rise from 18.05m (z=-118) to 18.60m (z=-123.5)
 * - z in [-124.0, -123.5]: seamless island join at 18.60m
 */
export function itomoriCausewayHeight(z) {
    const { minZ, maxZ, waterEdgeZ, rimY, waterEdgeY, islandY } = ITOMORI_CAUSEWAY;
    if (z >= maxZ) return rimY;
    if (z <= minZ) return islandY;
    if (z >= waterEdgeZ) {
        const t = (z - waterEdgeZ) / (maxZ - waterEdgeZ);
        return waterEdgeY + (rimY - waterEdgeY) * smoothstep01(t);
    }
    const islandEdgeZ = ITOMORI_CRATER.cz + ITOMORI_CRATER.islandRadius; // -123.5
    if (z <= islandEdgeZ) return islandY;
    const t = (waterEdgeZ - z) / (waterEdgeZ - islandEdgeZ);
    return waterEdgeY + (islandY - waterEdgeY) * smoothstep01(t);
}

export function isOnItomoriCauseway(x, z, includeRimHead = true) {
    const maxZ = includeRimHead ? ITOMORI_CAUSEWAY.rimHeadMaxZ : ITOMORI_CAUSEWAY.maxZ;
    return (
        x >= ITOMORI_CAUSEWAY.minX &&
        x <= ITOMORI_CAUSEWAY.maxX &&
        z >= ITOMORI_CAUSEWAY.minZ &&
        z <= maxZ
    );
}

export function isOnItomoriIsland(x, z) {
    const dx = x - ITOMORI_CRATER.cx;
    const dz = z - ITOMORI_CRATER.cz;
    return dx * dx + dz * dz <= ITOMORI_CRATER.islandRadius * ITOMORI_CRATER.islandRadius;
}

export function isOnItomoriOverlook(x, z) {
    const dx = x - ITOMORI_OVERLOOK.x;
    const dz = z - ITOMORI_OVERLOOK.z;
    return dx * dx + dz * dz <= ITOMORI_OVERLOOK.radius * ITOMORI_OVERLOOK.radius;
}

/**
 * Authoritative walkable height across Suga Stairs, Itomori Rim Overlook Deck,
 * Stepping-Stone Causeway, and Goshinboku Sacred Island. Returns null outside
 * engineered walkable structures (so terrain handles the surrounding rim/trails).
 */
export function itomoriWalkableHeight(x, z) {
    const stairY = sugaStairsHeight(x, z);
    if (stairY !== null) {
        const { u } = sugaStairsLocal(x, z);
        if (u >= 0.99 && isOnItomoriOverlook(x, z)) return ITOMORI_OVERLOOK.y;
        return stairY;
    }

    if (isOnItomoriIsland(x, z)) {
        return ITOMORI_CRATER.islandY;
    }

    if (isOnItomoriCauseway(x, z, true)) {
        return itomoriCausewayHeight(z);
    }

    if (isOnItomoriOverlook(x, z)) {
        return ITOMORI_OVERLOOK.y;
    }

    return null;
}

/**
 * Footstep surface classification for SurfaceDetector across Itomori Sanctuary.
 */
export function itomoriSurfaceAt(x, z) {
    if (sugaStairsHeight(x, z) !== null) return 'stone_pavement';
    if (isOnItomoriCauseway(x, z, true)) return 'stone_pavement';
    if (isOnItomoriOverlook(x, z)) return 'wood_deck';

    const dx = x - ITOMORI_CRATER.cx;
    const dz = z - ITOMORI_CRATER.cz;
    const distSq = dx * dx + dz * dz;
    if (distSq <= ITOMORI_CRATER.islandRadius * ITOMORI_CRATER.islandRadius) {
        return distSq <= 3.1 * 3.1 ? 'stone_pavement' : 'grass_meadow';
    }
    if (distSq < ITOMORI_CRATER.lakeRadius * ITOMORI_CRATER.lakeRadius) {
        return 'water_deep';
    }
    return null;
}

/**
 * Constrains player movement along Suga Stairs handrails and keeps the player
 * safely out of the deep Itomori caldera lake outside the causeway & central island.
 */
export function constrainItomori(x, z, r = 0.28) {
    let cur = constrainSugaStairs(x, z, r);
    const px = cur.x;
    const pz = cur.z;

    const dx = px - ITOMORI_CRATER.cx;
    const dz = pz - ITOMORI_CRATER.cz;
    const dist = Math.hypot(dx, dz);

    const outerSafeR = ITOMORI_CRATER.lakeRadius + r;
    const innerSafeR = Math.max(0.5, ITOMORI_CRATER.islandRadius - r);

    // Check south stepping-stone causeway corridor FIRST so there is zero rim barrier gap
    // between outerSafeR (z = -100.22) and the rim threshold apron (z = -97.0).
    const minCauseX = ITOMORI_CAUSEWAY.minX + r;
    const maxCauseX = ITOMORI_CAUSEWAY.maxX - r;
    const inCausewayZ = pz >= ITOMORI_CAUSEWAY.minZ - 0.60 && pz <= ITOMORI_CAUSEWAY.rimHeadMaxZ + 0.50;

    if (inCausewayZ && px >= minCauseX && px <= maxCauseX) {
        return { x: px, z: pz };
    }

    // Guide players approaching near the causeway head or stepping near the flanks onto the stones
    const inRimFunnel = pz >= -102.0 && pz <= ITOMORI_CAUSEWAY.rimHeadMaxZ + 0.50;
    const funnelHalf = ITOMORI_CAUSEWAY.width * 0.5 + (inRimFunnel ? 2.2 : 1.65);
    if (inCausewayZ && dist < outerSafeR + (inRimFunnel ? 1.5 : 0) && Math.abs(px - ITOMORI_CAUSEWAY.cx) <= funnelHalf) {
        return {
            x: clamp(px, minCauseX, maxCauseX),
            z: pz
        };
    }

    // Safe outside the caldera lake or safely inside Goshinboku Island
    if (dist >= outerSafeR || dist <= innerSafeR) {
        return { x: px, z: pz };
    }

    // Otherwise push radially back to whichever dry shoreline is closer (island vs outer rim)
    const midR = (ITOMORI_CRATER.islandRadius + ITOMORI_CRATER.lakeRadius) * 0.5;
    const targetR = dist < midR ? innerSafeR : outerSafeR;
    const invDist = dist > 1e-6 ? 1 / dist : 1;
    const nx = dist > 1e-6 ? dx * invDist : 0;
    const nz = dist > 1e-6 ? dz * invDist : 1;

    return {
        x: ITOMORI_CRATER.cx + nx * targetR,
        z: ITOMORI_CRATER.cz + nz * targetR
    };
}
