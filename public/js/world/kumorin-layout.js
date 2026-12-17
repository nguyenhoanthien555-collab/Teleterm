// Metres in a separate world. Negative Z is north.
export const KUMORIN_FLIGHTS = [466, 452, 438];
export const KUMORIN_BOUNDS = Object.freeze({ minX: -600, maxX: 600, minZ: -600, maxZ: 600 });
export const KUMORIN_PLACES = Object.freeze({
    arrival: { x: 0, z: 500 }, torii: { x: 0, z: 470 }, shrine: { x: 0, z: 410 },
    lake: { x: -294, z: -30 }, ridge: { x: 356, z: -30 }, sanctuary: { x: 0, z: -470 }
});
export const LAKE_Y = 18;

const clamp = x => Math.max(0, Math.min(1, x));
const smooth = x => { const t = clamp(x); return t * t * (3 - 2 * t); };
export function stairHeight(z) {
    let count = 0;
    for (const start of KUMORIN_FLIGHTS) {
        count += Math.max(0, Math.min(16, Math.ceil((start - z) / .65)));
    }
    return count * .15;
}

// The trail splits around the arrival shrine, then branches into a complete loop.
export function trailX(z, branch) {
    const path = Math.sin(Math.PI * clamp((380 - z) / 820));
    const bypass = smooth((450 - z) / 28) * smooth((z - 371) / 30);
    return branch * (bypass * 13 + path * (branch < 0 ? 202 : 356));
}
export function trailDistance(x, z) {
    if (z > 520 || z < -510) return Infinity;
    const centre = (z > 450 || z < 385) ? Math.abs(x) : Infinity;
    return Math.min(centre, Math.abs(x - trailX(z, x < 0 ? -1 : 1)));
}
export function lakeRadius(x, z) {
    return Math.hypot((x + 294) / 83, (z + 30) / 65);
}
export function forestHeight(x, z, walk = true) {
    const ax = Math.abs(x);
    // Flatten the aisle into a sequence of stone treads and landings.
    const blend = Math.max(smooth((ax - 11) / 25), smooth((401 - z) / 33), smooth((z - 520) / 28));
    let terrace = 0;
    for (const start of KUMORIN_FLIGHTS) terrace += 2.4 * clamp((start - z) / 10.4);
    if (ax <= 5 && z >= 401 && z <= 520) return walk ? stairHeight(z) : terrace - .18;
    if (!blend) return terrace;
    const base = 7.2 + 64 * smooth((400 - z) / 885);
    const hills = Math.sin(x / 45 + z / 58) * 3 + Math.sin(x / 17 - z / 25) * 1.25 +
        Math.sin(x / 9) * Math.sin(z / 8) * .43 + Math.cos(z / 100) * Math.sin(x / 83) * 6;
    const ridge = 43 * smooth(1 - Math.hypot(x - 356, z + 30) / 242);
    const rim = 50 * smooth((Math.max(ax, Math.abs(z)) - 520) / 110);
    const lake = lakeRadius(x, z);
    const basin = LAKE_Y + (lake - 1) * 5.5;
    const north = 1 - smooth((Math.hypot(x,z+470) - 9) / 33);
    const dry = (base + ridge + hills + rim) * (1 - north) + 71 * north;
    const land = lake >= 2.42 ? dry : basin + (dry - basin) * smooth((lake - 1) / 1.42);
    return terrace + (land - terrace) * blend;
}
