/**
 * Pure mathematical layout, elevation, surface, containment, and train schedule module for
 * Kamakura Fumikiri Coastal Crossing & Spirited Away Umihara Sea Railway (6th Station).
 *
 * Zero DOM / Three.js dependencies so Node unit tests and server/client modules
 * can import and verify spatial invariants and deterministic train kinematics directly.
 */

export const EAST_COAST_SPUR = Object.freeze([
    Object.freeze([6.4, 48.2]),
    Object.freeze([16.0, 48.2]),
    Object.freeze([25.2, 48.4]),
    Object.freeze([34.0, 49.0]),
    Object.freeze([34.0, 56.0]),
    Object.freeze([38.5, 60.2]),
    Object.freeze([52.0, 60.2]),
    Object.freeze([66.0, 62.5]),
    Object.freeze([74.5, 67.0])
]);

export const CAUSEWAY_APPROACH_SPUR = Object.freeze([
    Object.freeze([34.0, 56.0]),
    Object.freeze([34.0, 65.0]),
    Object.freeze([34.0, 74.0])
]);

export const FUMIKIRI_CROSSING = Object.freeze({
    x: 34.0,
    z: 56.0,
    trackMinX: -28.0,
    trackMaxX: 112.0,
    postWest: Object.freeze([31.2, 54.4]),
    postEast: Object.freeze([36.8, 57.6])
});

export const KAMAKURA_ENODEN_LINE = Object.freeze({
    westPortalX: -28.0,
    eastPortalX: 112.0,
    curveStartX: 25.0,
    curveEndX: 10.0,
    eastZ: 56.0,
    westZ: 53.8,
    gaugeHalf: 0.55,
    carLength: 10.4,
    carGap: 0.45,
    totalLength: 21.25,
    width: 2.38,
    cycleSeconds: 48.0,
    crossingTriggerDist: 26.0
});

// Compact post AABBs (0.52m x 0.52m) leaving a wide 5.08m crossing lane between posts.
export const FUMIKIRI_POST_COLLIDERS = Object.freeze([
    Object.freeze({
        minX: FUMIKIRI_CROSSING.postWest[0] - 0.26,
        maxX: FUMIKIRI_CROSSING.postWest[0] + 0.26,
        minZ: FUMIKIRI_CROSSING.postWest[1] - 0.26,
        maxZ: FUMIKIRI_CROSSING.postWest[1] + 0.26
    }),
    Object.freeze({
        minX: FUMIKIRI_CROSSING.postEast[0] - 0.26,
        maxX: FUMIKIRI_CROSSING.postEast[0] + 0.26,
        minZ: FUMIKIRI_CROSSING.postEast[1] - 0.26,
        maxZ: FUMIKIRI_CROSSING.postEast[1] + 0.26
    })
]);

export const UMIHARA_RAIL = Object.freeze({
    z: 116.5,
    minX: -140.0,
    maxX: 160.0,
    railTopY: -0.34,
    waterY: -0.28,
    gaugeHalf: 0.55
});

export const SEA_CAUSEWAY = Object.freeze({
    minX: 32.8,
    maxX: 35.2,
    minZ: 74.0,
    maxZ: 109.1,
    y: -0.14
});

export const STATION_STEPS = Object.freeze({
    minX: 32.8,
    maxX: 35.2,
    startZ: 109.1,
    endZ: 110.3,
    startY: -0.14,
    endY: 0.52
});

export const SIXTH_STATION = Object.freeze({
    minX: 27.0,
    maxX: 41.0,
    minZ: 110.3,
    maxZ: 114.7,
    y: 0.52,
    stopX: 34.0
});

export const SIXTH_STATION_LAMP = Object.freeze({
    x: 38.2,
    y: 3.2,
    z: 112.4
});

export const SIXTH_STATION_DISEMBARK = Object.freeze({
    x: 34.0,
    y: 0.52,
    z: 112.5
});

export const TRAIN_SPECS = Object.freeze({
    z: UMIHARA_RAIL.z,
    length: 25.8,
    width: 2.5,
    carLength: 12.6,
    carGap: 0.6,
    floorY: 0.48
});

export const TRAIN_CYCLE = Object.freeze({
    total: 90,
    arriveEnd: 32,
    stopEnd: 50,
    departEnd: 82
});

const BARRIER_DOWN_RAD = (-88 * Math.PI) / 180;

function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
}

function smoothstep(edge0, edge1, x) {
    const t = clamp((x - edge0) / (edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
}

export function isOnSeaCauseway(x, z) {
    return (
        x >= SEA_CAUSEWAY.minX &&
        x <= SEA_CAUSEWAY.maxX &&
        z >= SEA_CAUSEWAY.minZ &&
        z <= SEA_CAUSEWAY.maxZ
    );
}

export function isOnStationSteps(x, z) {
    return (
        x >= STATION_STEPS.minX &&
        x <= STATION_STEPS.maxX &&
        z >= STATION_STEPS.startZ &&
        z <= STATION_STEPS.endZ
    );
}

export function isOnSixthStation(x, z) {
    return (
        x >= SIXTH_STATION.minX &&
        x <= SIXTH_STATION.maxX &&
        z >= SIXTH_STATION.minZ &&
        z <= SIXTH_STATION.maxZ
    );
}

/**
 * Continuous walkable elevation across the shallow sea causeway (-0.14m),
 * the 4 concrete steps (-0.14m -> 0.52m), and the 6th Station platform (0.52m).
 * Returns null outside Umihara walkable structures.
 */
export function umiharaWalkableHeight(x, z) {
    if (isOnSixthStation(x, z)) {
        return SIXTH_STATION.y;
    }
    if (isOnStationSteps(x, z)) {
        const span = STATION_STEPS.endZ - STATION_STEPS.startZ;
        const t = clamp((z - STATION_STEPS.startZ) / span, 0, 1);
        return STATION_STEPS.startY + (STATION_STEPS.endY - STATION_STEPS.startY) * t;
    }
    if (isOnSeaCauseway(x, z)) {
        return SEA_CAUSEWAY.y;
    }
    return null;
}

/**
 * Footstep surface identifier for Umihara stepping causeway, steps, and 6th Station.
 */
export function umiharaSurfaceAt(x, z) {
    if (isOnSeaCauseway(x, z) || isOnStationSteps(x, z) || isOnSixthStation(x, z)) {
        return 'stone_pavement';
    }
    return null;
}

/**
 * Constrains player movement around Fumikiri crossing posts, along the shallow sea causeway
 * for z > 84, and inside the 6th Station perimeter (leaving the step entrance x in [32.8, 35.2],
 * z = 110.3 completely open for smooth two-way passage).
 */
export function constrainUmihara(x, z, r = 0.28) {
    let resX = x;
    let resZ = z;

    // 1. Small Fumikiri crossing post colliders (push out along minimal axis)
    for (const box of FUMIKIRI_POST_COLLIDERS) {
        const minX = box.minX - r;
        const maxX = box.maxX + r;
        const minZ = box.minZ - r;
        const maxZ = box.maxZ + r;
        if (resX > minX && resX < maxX && resZ > minZ && resZ < maxZ) {
            const dLeft = resX - minX;
            const dRight = maxX - resX;
            const dTop = resZ - minZ;
            const dBottom = maxZ - resZ;
            const minDist = Math.min(dLeft, dRight, dTop, dBottom);
            if (minDist === dLeft) resX = minX;
            else if (minDist === dRight) resX = maxX;
            else if (minDist === dTop) resZ = minZ;
            else resZ = maxZ;
        }
    }

    const captureMargin = r + 0.65;
    const stepMinX = STATION_STEPS.minX + r;
    const stepMaxX = STATION_STEPS.maxX - r;
    const inStepOpening = resX >= stepMinX && resX <= stepMaxX;

    // 2. Shallow sea causeway & concrete steps containment for z > 84
    if (
        resZ > 84.0 &&
        resZ < STATION_STEPS.endZ &&
        resX >= SEA_CAUSEWAY.minX - captureMargin &&
        resX <= SEA_CAUSEWAY.maxX + captureMargin
    ) {
        resX = clamp(resX, SEA_CAUSEWAY.minX + r, SEA_CAUSEWAY.maxX - r);
        return { x: resX, z: resZ };
    }

    // 3. 6th Station platform perimeter containment (south tracks edge, east/west edges,
    //    and north edge everywhere outside the step entrance x in [32.8, 35.2]).
    const nearStationX =
        resX >= SIXTH_STATION.minX - captureMargin &&
        resX <= SIXTH_STATION.maxX + captureMargin;
    const onOrNearStationZ =
        resZ >= SIXTH_STATION.minZ &&
        resZ <= SIXTH_STATION.maxZ + captureMargin;
    const northSlipGuard =
        !inStepOpening &&
        resZ >= SIXTH_STATION.minZ - 0.72 &&
        resZ < SIXTH_STATION.minZ;

    if (nearStationX && (onOrNearStationZ || northSlipGuard)) {
        resX = clamp(resX, SIXTH_STATION.minX + r, SIXTH_STATION.maxX - r);
        resZ = Math.min(resZ, SIXTH_STATION.maxZ - r);
        const insideEntranceAfterClamp = resX >= stepMinX && resX <= stepMaxX;
        if (!insideEntranceAfterClamp) {
            resZ = Math.max(resZ, SIXTH_STATION.minZ + r);
        }
    }

    return { x: resX, z: resZ };
}

/**
 * Deterministic 90-second Umihara Twilight Train & Kamakura Fumikiri schedule.
 * - 0..32s  ('approaching'): glides East -140 -> +34 with smooth cubic deceleration to 0 m/s
 * - 32..50s ('stopped'):     18s dwell at 6th Station (x = 34.0)
 * - 50..82s ('departing'):   glides East +34 -> +160 with smooth cubic ease-out acceleration
 * - 82..90s ('hidden'):      off-horizon reset before next cycle
 */
export function sampleTrainState(timeSec = 0) {
    const { total, arriveEnd, stopEnd, departEnd } = TRAIN_CYCLE;
    const safeTime = Number.isFinite(timeSec) ? timeSec : 0;
    const t = ((safeTime % total) + total) % total;

    const startX = UMIHARA_RAIL.minX;
    const stopX = SIXTH_STATION.stopX;
    const endX = UMIHARA_RAIL.maxX;

    let x = startX;
    let speed = 0;
    let phase = 'hidden';
    let visible = false;

    if (t < arriveEnd) {
        phase = 'approaching';
        visible = true;
        const u = t / arriveEnd;
        const inv = 1 - u;
        const ease = 1 - inv * inv * inv;
        x = startX + (stopX - startX) * ease;
        speed = ((stopX - startX) / arriveEnd) * 3 * inv * inv;
    } else if (t < stopEnd) {
        phase = 'stopped';
        visible = true;
        x = stopX;
        speed = 0;
    } else if (t < departEnd) {
        phase = 'departing';
        visible = true;
        const departDur = departEnd - stopEnd;
        const u = (t - stopEnd) / departDur;
        // Smooth cubic departure: zero initial velocity & jerk-free acceleration into the horizon.
        const ease = u * u * (0.4 + 0.6 * u);
        x = stopX + (endX - stopX) * ease;
        speed = ((endX - stopX) / departDur) * (0.8 * u + 1.8 * u * u);
    } else {
        phase = 'hidden';
        visible = false;
        x = startX;
        speed = 0;
    }

    // Kamakura Fumikiri barrier lowers smoothly ahead of arrival (12..16s), stays down through
    // arrival + 6th Station stop, and lifts smoothly after departure clears (55..59s).
    const lowerAmount = smoothstep(12.0, 16.0, t) * (1 - smoothstep(55.0, 59.0, t));
    const barrierAngle = lowerAmount > 0 ? BARRIER_DOWN_RAD * lowerAmount : 0;
    const warningActive = t >= 10.5 && t < 59.5;
    const flashOn = warningActive ? (Math.floor(t * 2.4) % 2 === 0) : false;

    return {
        x,
        speed,
        phase,
        barrierAngle,
        flashOn,
        visible,
        warningActive
    };
}

/**
 * Continuous coastal track centerline Z along the Kamakura Enoden Line (x in [-28, 112]).
 * Runs straight along z = 56.0 across Fumikiri & the East Coast (x >= 25), and curves
 * smoothly north to z = 53.8 (x <= 10) to clear the coastal harbour houses cleanly.
 */
export function kamakuraTrackZ(x) {
    const { curveEndX, curveStartX, westZ, eastZ } = KAMAKURA_ENODEN_LINE;
    if (x >= curveStartX) return eastZ;
    if (x <= curveEndX) return westZ;
    const u = (x - curveEndX) / (curveStartX - curveEndX);
    const s = u * u * (3 - 2 * u);
    return westZ + (eastZ - westZ) * s;
}

/**
 * Analytical tangent yaw (radians around +Y) aligning local +X along the eastbound track tangent.
 */
export function kamakuraTrackYaw(x) {
    const { curveEndX, curveStartX, westZ, eastZ } = KAMAKURA_ENODEN_LINE;
    if (x >= curveStartX || x <= curveEndX) return 0;
    const span = curveStartX - curveEndX;
    const u = (x - curveEndX) / span;
    const dzdx = ((eastZ - westZ) / span) * 6 * u * (1 - u);
    return -Math.atan(dzdx);
}

/**
 * Deterministic 48-second bidirectional Kamakura Enoden 305 Commuter Train schedule:
 * - 0..19s:  eastbound from West Tunnel (-26) past Fumikiri (x=34) into East Tunnel (+114)
 * - 19..24s: hidden pause inside East Headland Tunnel
 * - 24..43s: westbound from East Tunnel (+114) past Fumikiri (x=34) into West Tunnel (-26)
 * - 43..48s: hidden pause inside West Coastal Tunnel
 *
 * Synchronizes Fumikiri crossing barriers & red warning beacons smoothly when within 26m of x=34.
 */
export function sampleEnodenState(timeSec = 0) {
    const {
        westPortalX,
        eastPortalX,
        cycleSeconds,
        crossingTriggerDist
    } = KAMAKURA_ENODEN_LINE;
    const safeTime = Number.isFinite(timeSec) ? timeSec : 0;
    const t = ((safeTime % cycleSeconds) + cycleSeconds) % cycleSeconds;

    // Start/end deeply enough inside portals that the 21.25m 2-car consist hides cleanly
    const minRunX = westPortalX - 8.5;
    const maxRunX = eastPortalX + 8.5;
    const runSpan = maxRunX - minRunX;
    const legDur = 19.0;

    let x = minRunX;
    let dir = 1;
    let speed = 0;
    let visible = false;
    let phase = 'hidden_west';

    if (t < legDur) {
        const u = t / legDur;
        // Smooth gentle ease at tunnel portals, crisp steady coastal cruise across Fumikiri
        const ease = u + 0.06 * Math.sin(u * Math.PI) * (0.5 - u);
        x = minRunX + runSpan * clamp(ease, 0, 1);
        dir = 1;
        speed = runSpan / legDur;
        visible = true;
        phase = 'eastbound';
    } else if (t < 24.0) {
        x = maxRunX;
        dir = -1;
        speed = 0;
        visible = false;
        phase = 'hidden_east';
    } else if (t < 24.0 + legDur) {
        const u = (t - 24.0) / legDur;
        const ease = u + 0.06 * Math.sin(u * Math.PI) * (0.5 - u);
        x = maxRunX - runSpan * clamp(ease, 0, 1);
        dir = -1;
        speed = runSpan / legDur;
        visible = true;
        phase = 'westbound';
    } else {
        x = minRunX;
        dir = 1;
        speed = 0;
        visible = false;
        phase = 'hidden_west';
    }

    const z = kamakuraTrackZ(x);
    const yaw = kamakuraTrackYaw(x);
    const distToCrossing = Math.abs(x - FUMIKIRI_CROSSING.x);

    // Lower crossing barriers smoothly as Enoden enters within 26m of x=34, lift cleanly once tail clears
    const lowerAmount = visible
        ? (1 - smoothstep(crossingTriggerDist - 6.0, crossingTriggerDist, distToCrossing))
        : 0;
    const barrierAngle = lowerAmount > 0 ? BARRIER_DOWN_RAD * lowerAmount : 0;
    const warningActive = visible && distToCrossing <= crossingTriggerDist + 2.5;
    const flashOn = warningActive ? (Math.floor(t * 2.6) % 2 === 0) : false;

    return {
        x,
        z,
        yaw,
        dir,
        speed,
        visible,
        phase,
        distToCrossing,
        barrierDown: lowerAmount,
        barrierAngle,
        warningActive,
        flashOn
    };
}
