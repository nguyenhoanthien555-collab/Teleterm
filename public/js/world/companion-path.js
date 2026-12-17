import { PIER, isOnPier, pierHalfWidth } from './landmark-layout.js';

// The bench seat runs along local X. Include room for the dog's head and tail.
export function benchFootprints(anchors) {
    return Array.from(anchors).filter(a => a.category === 'bench').map(a => ({
        center: a.position, c: Math.cos(a.rotationY), s: Math.sin(a.rotationY),
        width: a.seatHalfSpacing ? 1.32 : 1.22, depth: 0.76
    }));
}

export function keepOnDeck(point, owner) {
    if (!isOnPier(owner.x, owner.z) || point.z < PIER.start) return;
    point.z = Math.min(point.z, PIER.start + PIER.length - 0.43);
    const half = pierHalfWidth(point.z) - 0.43;
    point.x = Math.max(PIER.x - half, Math.min(PIER.x + half, point.x));
}

// Resolve both the desired resting spot and actual steps. For a blocked route
// first walk parallel to the seat, then round the nearer armrest.
export function avoidBenches(point, benches, owner, from = null) {
    for (const {center, c, s, width, depth} of benches) {
        const dx = point.x - center.x, dz = point.z - center.z;
        if (Math.abs(dx) > 4 || Math.abs(dz) > 4) continue;
        let x = c * dx - s * dz, z = s * dx + c * dz;
        if (Math.abs(x) < width && Math.abs(z) < depth) {
            const side = s * (owner.x - center.x) + c * (owner.z - center.z);
            if (width - Math.abs(x) < depth - Math.abs(z)) x = (Math.sign(x) || 1) * width;
            else z = (Math.sign(side) || Math.sign(z) || 1) * depth;
        }
        if (from) {
            const ax = from.x - center.x, az = from.z - center.z;
            const u = c * ax - s * az, v = s * ax + c * az;
            if (Math.abs(u) < width + 0.06 && Math.abs(v) >= depth - 0.01 &&
                Math.abs(v) < 3 && v * z < 0) {
                x = (Math.sign(u + x) || 1) * (width + 0.32);
                z = Math.sign(v) * (depth + 0.08);
            }
        }
        point.x = center.x + c * x + s * z;
        point.z = center.z - s * x + c * z;
    }
}
