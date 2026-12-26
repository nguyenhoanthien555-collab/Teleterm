/**
 * Pure mathematical terrain expansion module for the 480m x 480m Anime Valley ring.
 * Zero DOM / Three.js dependencies so unit tests can import and verify invariants directly in Node.
 *
 * ZERO-DRIFT INVARIANT:
 * Inside core Valley [-62..+62, -82..+100], coreExpandMask(x, z) === 0 identically,
 * guaranteeing 0.000mm height drift on all existing anchors, routes, and terrain meshes.
 */

export const EXPANSION_BOUNDS = Object.freeze({
    minX: -220,
    maxX: 220,
    minZ: -220,
    maxZ: 220
});

const SQRT1_2 = Math.SQRT1_2;
const SUGA_RUN = 17 * Math.SQRT2; // (86,-86) -> (103,-103)

export function smoothstep(edge0, edge1, x) {
    const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
    return t * t * (3 - 2 * t);
}

function lerp(a, b, t) {
    return a + (b - a) * t;
}

/**
 * Returns 0 identically inside [-62..+62, -82..+100], smoothly rising to 1
 * across the transition ring [62..74], [-82..-92], [100..108].
 */
export function coreExpandMask(x, z) {
    return Math.max(
        smoothstep(62, 74, Math.abs(x)),
        smoothstep(82, 92, -z),
        smoothstep(100, 108, z)
    );
}

/**
 * Blends core Valley height into the sculpted outer expansion ring when expandMask > 0.
 * Returns coreHeight bit-for-bit identically whenever expandMask === 0.
 */
export function sampleExpansionHeight(x, z, coreHeight) {
    const mask = coreExpandMask(x, z);
    if (mask <= 0) return coreHeight;

    let h = coreHeight;

    // 1. Far West Cliffs (x < -118): rise smoothly to 16..20m framing Aburaya Valley
    const westCliffX = smoothstep(-116, -150, x);
    const westCliffZ = 1 - smoothstep(15, 65, z);
    if (westCliffX > 0 && westCliffZ > 0) {
        const cliffH = 18.0 + Math.sin(z * 0.065) * 1.4 + Math.cos(x * 0.05 + z * 0.04) * 1.1;
        h = lerp(h, cliffH, westCliffX * westCliffZ);
    }

    // 2. West Gorge Creek Bed (x: -78..-60, z: -62..-34 -> creek bed y = 2.6m)
    const gorgeZ = smoothstep(-68, -60, z) * smoothstep(-28, -36, z);
    if (gorgeZ > 0 && x > -80.0 && x < -59.5) {
        const creekX = -73.0 + Math.sin((z + 46) * 0.11) * 0.8;
        const gorgeW = (1 - smoothstep(2.0, 5.5, Math.abs(x - creekX))) * gorgeZ;
        h = lerp(h, 2.6, gorgeW);
    }

    // 3. Aburaya Terrace (x: -116..-80, z: -68..-32 -> recessed 4.5cm at y = 6.455m so
    // green terrain stays cleanly beneath AburayaStone_Solid flagstones at y = 6.50m with zero z-fighting,
    // while aburayaWalkableHeight keeps player feet flush at 6.50m)
    const abDx = Math.max(-116 - x, x - (-80), 0);
    const abDz = Math.max(-68 - z, z - (-32), 0);
    const abDist = Math.hypot(abDx, abDz);
    if (abDist < 4.8) {
        const abWeight = 1 - smoothstep(0, 4.8, abDist);
        h = lerp(h, 6.455, abWeight);
    }

    // 4. Itomori Caldera (center 125, -130)
    // Rim (r=32..40m): 22.4..25.0m; inner crater (r<27m): 14.2m; Goshinboku island (r<6.5m): 18.6m
    const dxC = x - 125;
    const dzC = z + 130;
    const rC = Math.hypot(dxC, dzC);
    if (rC < 66) {
        const backRim = smoothstep(-5, -35, dzC);
        const rimH = 22.4 + 2.6 * backRim;
        let calderaH;
        if (rC <= 6.5) {
            calderaH = 18.6;
        } else if (rC < 10.5) {
            calderaH = lerp(18.6, 14.2, smoothstep(6.5, 10.5, rC));
        } else if (rC <= 25.5) {
            calderaH = 14.2;
        } else if (rC < 32.5) {
            calderaH = lerp(14.2, rimH, smoothstep(25.5, 32.5, rC));
        } else if (rC <= 41.5) {
            calderaH = rimH;
        } else {
            calderaH = lerp(rimH, 15.2, smoothstep(41.5, 62, rC));
        }
        const calderaBlend = 1 - smoothstep(42, 66, rC);
        h = lerp(h, calderaH, calderaBlend);
    }

    // 4b. Smooth SW-to-S rim walk shelf (r = 30.8..39.5m) connecting Overlook (104.3,-104.3)
    // to Causeway Head (125,-99) cleanly at y = 22.40m (zero drop/step jump).
    if (rC >= 29.8 && rC <= 41.5 && dzC > 8.0 && dxC < 8.0) {
        const shelfW = smoothstep(29.8, 31.2, rC) * (1 - smoothstep(38.8, 41.5, rC)) *
            smoothstep(8.0, 14.0, dzC) * (1 - smoothstep(4.0, 8.0, dxC));
        h = lerp(h, 22.40, shelfW);
    }

    // 4c. Recess grass strictly beneath Overlook cedar deck (104.3, -104.3) and Causeway stone rim apron
    const rOv = Math.hypot(x - 104.3, z + 104.3);
    if (rOv < 3.4) {
        const ovRecess = 1 - smoothstep(2.4, 3.4, rOv);
        h = lerp(h, 22.24, ovRecess);
    }
    const cwDx = Math.max(122.9 - x, x - 127.1, 0);
    const cwDz = Math.max(-101.2 - z, z - (-96.6), 0);
    const cwDist = Math.hypot(cwDx, cwDz);
    if (cwDist < 1.2) {
        h = lerp(h, 22.24, 1 - smoothstep(0.0, 1.2, cwDist));
    }

    // 5. Suga Stairs Hillside Ramp: (86, -86, y=15.2m) -> (103, -103, y=22.4m)
    const sx = x - 86;
    const sz = z + 86;
    const sProj = (sx - sz) * SQRT1_2;
    const vProj = (sx + sz) * SQRT1_2;
    if (sProj > -6 && sProj < SUGA_RUN + 5 && Math.abs(vProj) < 9.5) {
        const u = Math.max(0, Math.min(1, sProj / SUGA_RUN));
        const stairsH = 15.2 + u * 7.2;
        const wAlong = smoothstep(-6, 0, sProj) * (1 - smoothstep(SUGA_RUN, SUGA_RUN + 5, sProj));
        const wAcross = 1 - smoothstep(3.2, 9.5, Math.abs(vProj));
        h = lerp(h, stairsH, wAlong * wAcross);
    }

    // 6. Suzume Ruin Courtyard (84, -76, r=7m -> graded flat y = 13.80m)
    const rSuz = Math.hypot(x - 84, z + 76);
    if (rSuz < 10.0) {
        const suzW = 1 - smoothstep(7.0, 10.0, rSuz);
        h = lerp(h, 13.8, suzW);
    }

    // 7. East Coastal Shelf (x: 58..92, z: 52..76 -> y = 0.05..0.15m) & Weathering Tide Cove (78, 68 -> -0.20m)
    const eastShelfX = smoothstep(58, 68, x) * (1 - smoothstep(92, 114, x));
    const eastShelfZ = smoothstep(44, 52, z) * (1 - smoothstep(76, 92, z));
    const eastShelfW = eastShelfX * eastShelfZ;
    if (eastShelfW > 0) {
        const shelfH = lerp(0.12, -0.15, smoothstep(62, 76, z)) + Math.sin(x * 0.14) * 0.03;
        h = lerp(h, shelfH, eastShelfW);
    }
    const rCove = Math.hypot(x - 78, z - 68);
    if (rCove < 8.5) {
        const coveW = 1 - smoothstep(2.5, 8.5, rCove);
        h = lerp(h, -0.20, coveW);
    }

    // 8. Smooth outer shoreline drop outside core beach into southern sea (x outside [-72..72], z > 76)
    const farCoastDip = smoothstep(76, 102, z) * smoothstep(72, 94, Math.abs(x));
    if (farCoastDip > 0) {
        h = lerp(h, -1.15, farCoastDip);
    }

    // 9. Umihara Sea Shoal (z > 102, x: -170..190 -> y = -1.15m, 0.87m below ocean -0.28m)
    const southSeaZ = smoothstep(102, 110, z);
    if (southSeaZ > 0) {
        const shoalX = smoothstep(-188, -170, x) * (1 - smoothstep(190, 208, x));
        const seaTarget = lerp(-1.45, -1.15, shoalX);
        h = lerp(h, seaTarget, southSeaZ);
    }

    return lerp(coreHeight, h, mask);
}
