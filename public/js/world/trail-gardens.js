import { CAMPFIRE } from './landmark-layout.js';
import { HUB_DECK } from './hub-layout.js';

// Two static batches, with individually rooted stones on uneven ground.
function azaleas(b, x, z, seed) {
    const y = b.ground(x, z);
    b.rock(0x666652, x, y - .03, z, .31, .18, .24, 0, seed);
    for (let k = 0; k < 4; k++) {
        const a = seed + k * 2.4;
        const px = x + .17 * Math.sin(a), pz = z + .13 * Math.cos(a);
        const py = b.ground(px, pz) + .14 + .05 * Math.sin(a);
        b.rock(k % 2 ? 0x416237 : 0x597640, px, py, pz, .24, .18, .21, 0, a);
        if (k !== 2) b.rock(seed % 2 ? 0xda6b83 : 0xf4cfca, px, py + .155, pz, .069, .042, .077, 0, a);
    }
}

function entrance(b) {
    const { minX, minZ, maxZ } = HUB_DECK.stairs;
    for (const side of [-1, 1]) {
        const edge = side < 0 ? minZ : maxZ;
        for (let i = 0; i < 6; i++) {
            const x = minX + .25 + .34 * i;
            const z = edge + side * (.55 + .14 * Math.sin(2 * i));
            azaleas(b, x, z, i + side);
        }
        // Irregular edging, set just outside the stair rails.
        for (let i = 0; i < 10; i++) {
            const x = minX + .1 + .21 * i, z = edge + side * .18;
            b.rock(0x797c72, x, b.ground(x, z), z, .15, .13, .14, 0, i);
        }
    }
    b.finish();
}

function riverside(b) {
    const { x, z } = CAMPFIRE;
    // Low split-log store beside the east seat, away from the listening lane.
    const px = x + 3.45, pz = z - .28, floor = b.ground(px, pz);
    b.solid(px, pz, .82, 1.48);
    for (const side of [-1, 1]) {
        const end = pz + side * .68;
        b.box(0x563727, px, floor + .055, end, .76, .18, .12);
        for (const sign of [-1, 1]) {
            b.box(0x76503a, px + sign * .31, floor + .42, end, .085, 1.15, .085);
        }
        b.box(0x3b4646, px + side * .237, floor + 1.01, pz, .54, .09, 1.75, 0, 0, -side * .34);
    }
    for (let j = 0; j < 4; j++) {
        for (let i = 0; i < 7 - j; i++) {
            const y = floor + .22 + j * .163, dz = pz + (i - 3 + j * .5) * .187;
            b.drum(0x583a26, px, y, dz, .094, .64, .094, 0, 0, Math.PI / 2);
            b.drum((i + j) % 2 ? 0xe1ae6e : 0xc78e58, px - .321, y, dz, .073, .01, .073, 0, 0, Math.PI / 2);
        }
    }
    // Fan-shaped susuki clumps frame the water without blocking the view.
    for (let k = 0; k < 22; k++) {
        const tx = x + (k % 2 ? 1 : -1) * (2.72 + .14 * k), tz = z + 1.58 + .44 * Math.sin(k * 7);
        const ty = b.ground(tx, tz);
        for (let j = -2; j <= 2; j++) {
            const lean = j * .21, h = .46 + .16 * Math.cos(k + j);
            b.cone(0x82914e, tx - h * .42 * Math.sin(lean), ty + h * .38, tz + .05 * j,
                .035, h, .021, 0, 0, lean);
            if (j === 1 || j === -1) {
                b.rock(0xefd399, tx - h * .88 * Math.sin(lean), ty + h * .88, tz + .05 * j, .028, .105, .033, 0, 0, lean);
            }
        }
    }
    b.finish();
}

export function buildTrailGardens(region) {
    entrance(region('HubAzaleas'));
    riverside(region('RiversideWoodStore'));
}
