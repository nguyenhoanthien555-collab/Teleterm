/**
 * Pure mathematical layout, elevation, surface, and containment definitions for
 * Spirited Away's Aburaya Red Bridge (Cau Do Aburaya) & 3-Tier Bathhouse.
 *
 * Zero DOM / Three.js dependencies so Node unit tests and server/client modules
 * can import and verify spatial invariants directly.
 */

export const ABURAYA_APPROACH_TRAIL = Object.freeze([
    Object.freeze([-36.0, -33.7]),
    Object.freeze([-42.0, -33.0]),
    Object.freeze([-48.0, -35.5]),
    Object.freeze([-52.5, -41.5]),
    Object.freeze([-54.0, -46.0])
]);

export const ABURAYA_BRIDGE = Object.freeze({
    x: -67.0,
    z: -46.0,
    minX: -80.0,
    maxX: -54.0,
    minZ: -48.1,
    maxZ: -43.9,
    span: 26.0,
    width: 4.2,
    railInset: 0.28,
    westY: 6.50,
    eastY: 6.27,
    archHeight: 1.85
});

export const ABURAYA_TERRACE = Object.freeze({
    minX: -94.0,
    maxX: -80.0,
    minZ: -58.0,
    maxZ: -34.0,
    y: 6.50,
    railInset: 0.22
});

export const ABURAYA_FACADE_AABB = Object.freeze({
    minX: -116.0,
    maxX: -93.8,
    minZ: -66.0,
    maxZ: -26.0
});

export const ABURAYA_ENTRANCE = Object.freeze({
    x: -93.2,
    y: 6.50,
    z: -46.0,
    radius: 4.2
});

export const ABURAYA_CHIMNEY = Object.freeze({
    x: -112.0,
    z: -62.0,
    baseY: 6.50,
    topY: 33.0
});

export const ABURAYA_STEAM_VENTS = Object.freeze([
    Object.freeze({ x: -87.5, y: 6.50, z: -53.8, halfW: 0.72, halfD: 0.72 }),
    Object.freeze({ x: -87.5, y: 6.50, z: -38.2, halfW: 0.72, halfD: 0.72 })
]);

// Stone gorge pier cutwaters strictly outside the bridge deck Z-corridor [-48.1, -43.9]
// so players walking atop the arched bridge never snag on 2D AABB colliders.
export const ABURAYA_PIER_COLLIDERS = Object.freeze(
    [-74.5, -67.0, -59.5].flatMap((px) => [
        Object.freeze({ minX: px - 0.85, maxX: px + 0.85, minZ: -49.25, maxZ: -48.35 }),
        Object.freeze({ minX: px - 0.85, maxX: px + 0.85, minZ: -43.65, maxZ: -42.75 })
    ])
);

function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
}

/**
 * Exact center-line arch height for x in [ABURAYA_BRIDGE.minX, ABURAYA_BRIDGE.maxX].
 * Clamps t to [0, 1] and preserves exact endpoint values (6.50 at west, 6.27 at east).
 */
export function aburayaBridgeArchY(x) {
    const { minX, maxX, westY, eastY, archHeight } = ABURAYA_BRIDGE;
    const t = clamp((x - minX) / (maxX - minX), 0, 1);
    if (t === 0) return westY;
    if (t === 1) return eastY;
    return westY + (eastY - westY) * t + archHeight * Math.sin(Math.PI * t);
}

/**
 * First derivative dy/dx of the bridge arch at x, for exact plank/rail pitch alignment.
 */
export function aburayaBridgeSlope(x) {
    const { minX, maxX, westY, eastY, archHeight } = ABURAYA_BRIDGE;
    const span = maxX - minX;
    const t = clamp((x - minX) / span, 0, 1);
    return ((eastY - westY) + archHeight * Math.PI * Math.cos(Math.PI * t)) / span;
}

export function isOnAburayaBridge(x, z) {
    return (
        x >= ABURAYA_BRIDGE.minX &&
        x <= ABURAYA_BRIDGE.maxX &&
        z >= ABURAYA_BRIDGE.minZ &&
        z <= ABURAYA_BRIDGE.maxZ
    );
}

export function isOnAburayaTerrace(x, z) {
    return (
        x >= ABURAYA_TERRACE.minX &&
        x <= ABURAYA_TERRACE.maxX &&
        z >= ABURAYA_TERRACE.minZ &&
        z <= ABURAYA_TERRACE.maxZ
    );
}

/**
 * Returns the exact bridge arch height when (x, z) is on Cau Do Aburaya, else null.
 */
export function aburayaBridgeHeight(x, z) {
    if (x < ABURAYA_BRIDGE.minX || x > ABURAYA_BRIDGE.maxX) return null;
    if (z !== undefined && (z < ABURAYA_BRIDGE.minZ || z > ABURAYA_BRIDGE.maxZ)) return null;
    return aburayaBridgeArchY(x);
}

/**
 * Returns walkable elevation on Aburaya Bridge or Steaming Stone Terrace, else null.
 */
export function aburayaWalkableHeight(x, z) {
    const bridgeY = aburayaBridgeHeight(x, z);
    if (bridgeY !== null) return bridgeY;
    if (isOnAburayaTerrace(x, z)) return ABURAYA_TERRACE.y;
    return null;
}

/**
 * Returns footstep surface identifier on Aburaya structures, else null.
 */
export function aburayaSurfaceAt(x, z) {
    if (isOnAburayaBridge(x, z)) return 'wood_bridge';
    if (isOnAburayaTerrace(x, z)) return 'stone_pavement';
    return null;
}

/**
 * Lateral railing containment on Cau Do Aburaya and perimeter balustrade containment
 * on the Steaming Stone Terrace (leaving the bridge threshold at x = -80 open).
 */
export function constrainAburayaBridge(x, z, r = 0.28) {
    const minBridgeZ = -47.82 + r;
    const maxBridgeZ = -44.18 - r;

    if (isOnAburayaBridge(x, z)) {
        return {
            x,
            z: clamp(z, minBridgeZ, maxBridgeZ)
        };
    }

    if (isOnAburayaTerrace(x, z)) {
        const inset = ABURAYA_TERRACE.railInset + r;
        let resX = Math.max(x, ABURAYA_FACADE_AABB.maxX + r);
        const resZ = clamp(z, ABURAYA_TERRACE.minZ + inset, ABURAYA_TERRACE.maxZ - inset);
        const inBridgeOpening = resZ >= ABURAYA_BRIDGE.minZ && resZ <= ABURAYA_BRIDGE.maxZ;
        if (!inBridgeOpening) {
            resX = Math.min(resX, ABURAYA_TERRACE.maxX - inset);
        }
        return { x: resX, z: resZ };
    }

    return { x, z };
}
