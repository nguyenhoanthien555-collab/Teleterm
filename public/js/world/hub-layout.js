export const HUB_DECK = {
    x: 22, z: -11, width: 12.5, depth: 10, surfaceY: 1.19,
    stairs: { minX: 13.65, maxX: 15.75, minZ: -13.2, maxZ: -10.8, steps: 6, rise: 0.143 }
};

export const HUB_DESKS = [-4.25, -2.12, 0.01, 2.14].map((x, index) => ({
    id: `hub_desk_chair_${index + 1}`, x, z: -3.1
}));
export const HUB_DESK = { width: 1.68, depth: 0.82, topY: 0.75, chairZ: 0.65, seatY: 0.46 };
export const HUB_BAR = { x: 3.72, z: 1.42, width: 1.02, length: 4.40, stoolX: 2.4, seatY: 0.62 };
export const HUB_STOOLS = [0.4, 1.4, 2.4, 3.4].map((z, index) => ({
    id: `hub_cafe_lounge_chair${index ? `_${index + 1}` : ''}`, x: HUB_BAR.stoolX, z
}));
export const HUB_KIOSK = { x: -4.2, z: 2.8, width: 0.88, depth: 0.68, approachZ: -0.8 };
export const HUB_LOUNGE = {
    id: 'hub_terrace_bench', x: -0.8, z: 4.12, seatY: 0.46, seatHalfSpacing: 0.423,
    table: { x: -0.8, z: 2.78, width: 1.28, depth: 0.62 }
};
export const HUB_RAILS = [
    { x: 0, z: -4.88, width: 12.27, depth: 0.16 },
    { x: 0, z: 4.88, width: 12.27, depth: 0.16 },
    { x: 6.08, z: 0, width: 0.16, depth: 9.76 },
    { x: -6.08, z: -3.56, width: 0.16, depth: 2.64 },
    { x: -6.08, z: 2.56, width: 0.16, depth: 4.64 }
];
export const HUB_PERGOLA = {
    left: -5.55, right: 3.25, front: -1.66, back: -4.67,
    postWidth: .17, height: 2.95, roofY: 3.25, shojiZ: -1.55, bayWidth: 2.14
};
export const HUB_ENTRANCE_POSTS = [HUB_DECK.stairs.minZ, HUB_DECK.stairs.maxZ].map(z => ({
    x: HUB_DECK.stairs.maxX + .18, z, top: HUB_DECK.surfaceY + 2.55, radius: .4, width: .13
}));
export const HUB_ENTRANCE_SIGN = {
    x: HUB_ENTRANCE_POSTS[0].x, z: (HUB_DECK.stairs.minZ + HUB_DECK.stairs.maxZ) / 2,
    y: HUB_DECK.surfaceY + 2.29, width: 1.87, height: .39, depth: .105
};

// Clip the sight line to the pergola's footprint. The front beam, lanterns
// and projecting roof edge need more headroom than a single centre ray.
export function crossesHubRoof(focus, direction, distance) {
    if (direction.y <= 0 || Math.abs(focus.x-HUB_DECK.x)>distance+6.1 ||
        Math.abs(focus.z-HUB_DECK.z)>distance+5.4) return false;
    const left = HUB_DECK.x + HUB_PERGOLA.left - .47;
    const right = HUB_DECK.x + HUB_PERGOLA.right + .47;
    const back = HUB_DECK.z + HUB_PERGOLA.back - .63;
    const front = HUB_DECK.z + HUB_PERGOLA.front + .63;
    let start = Math.max(0,(HUB_DECK.surfaceY+2.25-focus.y)/direction.y);
    let end = distance;
    if (Math.abs(direction.x)<1e-6) {
        if (focus.x<left || focus.x>right) return false;
    } else {
        start = Math.max(start, ((direction.x>0 ? left : right)-focus.x)/direction.x);
        end = Math.min(end, ((direction.x>0 ? right : left)-focus.x)/direction.x);
    }
    if (Math.abs(direction.z)<1e-6) {
        if (focus.z<back || focus.z>front) return false;
    } else {
        start = Math.max(start, ((direction.z>0 ? back : front)-focus.z)/direction.z);
        end = Math.min(end, ((direction.z>0 ? front : back)-focus.z)/direction.z);
    }
    return start <= end;
}

// Sweep the sight line to the crown as well as the camera's chest-height focus.
// A centre ray alone can pass just under the board while it hides the head.
export function hubEntranceClearance(focus, direction, clearance) {
    const sign = HUB_ENTRANCE_SIGN;
    const dx = sign.x - focus.x;
    if (Math.abs(dx) > clearance || Math.abs(direction.x) < .001) return clearance;
    const t = dx / direction.x;
    if (t < 0 || t > clearance + .24) return clearance;
    const gap = Math.abs(focus.z + t * direction.z - sign.z);
    if (gap > (HUB_DECK.stairs.maxZ - HUB_DECK.stairs.minZ) / 2 + .35) return clearance;
    const top = HUB_ENTRANCE_POSTS[0].top;
    const bottom = gap < sign.width / 2 + .14 ? sign.y - sign.height / 2 : top - .09;
    const y = focus.y + t * direction.y;
    const span = Math.max(0, 1 - t / clearance);
    if (y + .54 * span + .14 < bottom || y - 1.22 * span - .14 > top + .09) return clearance;
    return Math.max(.22, Math.min(clearance, t - .29));
}
export const HUB_PLANTERS = [
    { x: -5.55, z: 3.96 }, { x: -5.57, z: -3.78 }, { x: 4.99, z: -4.18 }, { x: 4.98, z: 4.52 }
];
export const CHERRY_GROVE_BENCH = { x: 13.95, z: -19.05, rotationY: Math.PI * 0.24 };

export function hubPosition(x, z) {
    return { x: HUB_DECK.x + x, y: HUB_DECK.surfaceY, z: HUB_DECK.z + z };
}

export function isOnHubDeck(x, z, margin = 0) {
    return Math.abs(x - HUB_DECK.x) <= HUB_DECK.width / 2 + margin &&
        Math.abs(z - HUB_DECK.z) <= HUB_DECK.depth / 2 + margin;
}

export function isOnHubStairs(x, z) {
    const { minX, maxX, minZ, maxZ } = HUB_DECK.stairs;
    return x >= minX && x < maxX && z >= minZ && z <= maxZ;
}

export function hubStepHeight(step) {
    return HUB_DECK.surfaceY - step * HUB_DECK.stairs.rise;
}
