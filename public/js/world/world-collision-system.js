import { Matrix4 } from 'three';
import { EXPANSION_BOUNDS } from './expansion-terrain.js';
import { aburayaWalkableHeight, constrainAburayaBridge } from './aburaya-layout.js';
import { itomoriWalkableHeight, constrainSugaStairs, constrainItomori } from './itomori-layout.js';
import { umiharaWalkableHeight, constrainUmihara } from './umihara-layout.js';
import { weatheringGateWalkableHeight, constrainWeatheringGate } from './weathering-layout.js';
import { COTTAGES, GALLERY, pierFloor } from './landmark-layout.js';
import { SUMMIT_SHRINE, SUMMIT_LAMPS, CEDAR_LAMPS } from './northern-layout.js';
import {
    HUB_DECK, HUB_DESKS, HUB_DESK, HUB_BAR, HUB_KIOSK, HUB_LOUNGE, HUB_RAILS, HUB_PERGOLA, HUB_PLANTERS, HUB_ENTRANCE_POSTS,
    hubPosition, hubStepHeight, isOnHubDeck, isOnHubStairs
} from './hub-layout.js';
import { ALPINE_CRAGS, PIER, VILLAGE_BOARD, isOnFootbridge, isOnPier, pierHalfWidth, riceBermHeight, riverStoneAt, MAPLE_PONDSIDE, ONSEN_BRIDGE, RICE_BRIDGE, RIVER_BRIDGE, TEA_PAVILION, teaStepAt, onTeaPaver, VILLAGE_COURT, ZEN_POND,
    getMapleBridgeFloor, getOnsenBridgeFloor, getOverlookFloor, getRiceBridgeFloor, isInVillageCourt, isOnMapleBridge, isOnRiverBridge, riverBridgeHeight } from './landmark-layout.js';

// Machine, recycling bin and bicycle share a pad. The gap between the bin
// and the rack is narrower than a walking avatar.
const VENDING_PAD = { minX: 3.10, minZ: -22.10, maxX: 4.10, maxZ: -20.10 };

function hubObstacle(x, z, width, depth) {
    const pos = hubPosition(x, z);
    return { minX: pos.x - width / 2, maxX: pos.x + width / 2, minZ: pos.z - depth / 2, maxZ: pos.z + depth / 2 };
}

// TreeSystem batches the same leaning trunk with different yaw and non-uniform
// scale. Cache its inverse so nameplates need no mesh raycasts or allocations.
function labelTrunks(scene) {
    const trunks = [];
    const local = new Matrix4().makeRotationZ(-.06).setPosition(.12, 2.8, 0);
    const instance = new Matrix4();
    for (const mesh of scene?.children ?? []) {
        if (mesh.name !== 'TreeTrunks' || !mesh.isInstancedMesh) continue;
        mesh.updateWorldMatrix(true, false);
        for (let i = 0; i < mesh.count; i++) {
            mesh.getMatrixAt(i, instance);
            instance.premultiply(mesh.matrixWorld).multiply(local);
            const m = instance.elements;
            const rx = Math.abs(m[4])*2.8 + Math.hypot(m[0],m[8])*.36;
            const rz = Math.abs(m[6])*2.8 + Math.hypot(m[2],m[10])*.36;
            trunks.push({ minX:m[12]-rx, maxX:m[12]+rx, minZ:m[14]-rz, maxZ:m[14]+rz,
                inverse:instance.clone().invert().elements });
        }
    }
    return trunks;
}

/**
 * WORLD COLLISION & WALKABLE SURFACE SYSTEM
 * Resolves walkable deck heights, arched bridges, stepping stones,
 * and solid obstacle collision boxes to ensure characters never walk
 * through bridge decks, handrails, or furniture.
 */
export class WorldCollisionSystem {
    constructor(terrainSystem, world = null) {
        this.terrain = terrainSystem;
        this.bounds = { ...EXPANSION_BOUNDS };
        this.labelTrunks = labelTrunks(world?.scene);
        this.buildings = [
            ...COTTAGES.map(h => ({...h, roofY:(this.terrain?.getTerrainHeight(h.x,h.z) ?? 0)+4.6})),
            ...(world?.scene?.userData?.valleySolids ?? []).filter(b => Number.isFinite(b.roofY))
        ];

        // Labels use the actual timber, not the wider camera buffers or walk colliders.
        const {left,right,back,front,postWidth,height,roofY,shojiZ,bayWidth} = HUB_PERGOLA;
        const floor = HUB_DECK.surfaceY;
        this.labelSolids = [
            ...HUB_ENTRANCE_POSTS.map(({x,z,width,top})=>({
                minX:x-width/2, maxX:x+width/2, minZ:z-width/2, maxZ:z+width/2,
                minY:floor, roofY:top
            })),
            ...[left,right].flatMap(x=>[back,front].map(z=>({
                ...hubObstacle(x,z,postWidth,postWidth), minY:floor, roofY:floor+height
            }))),
            { ...hubObstacle((left+right)/2,(back+front)/2+shojiZ,3*bayWidth+2.15,.09),
                minY:floor+roofY-2.6-1.05/2, roofY:floor+roofY-1.32+1.68/2 }
        ];
        const hubObstacles = [
            ...HUB_DESKS.map(({ x, z }) => hubObstacle(x, z, HUB_DESK.width, HUB_DESK.depth)),
            hubObstacle(HUB_BAR.x, HUB_BAR.z, HUB_BAR.width, HUB_BAR.length),
            hubObstacle(HUB_BAR.x + 1.88, HUB_BAR.z, 0.43, 4.03),
            hubObstacle(HUB_KIOSK.x, HUB_KIOSK.z, HUB_KIOSK.width, HUB_KIOSK.depth),
            hubObstacle(HUB_LOUNGE.table.x, HUB_LOUNGE.table.z, HUB_LOUNGE.table.width, HUB_LOUNGE.table.depth),
            ...HUB_RAILS.map(({ x, z, width, depth }) => hubObstacle(x, z, width, depth)),
            ...HUB_PLANTERS.map(({ x, z }) => hubObstacle(x, z, 0.77, 0.55)),
            ...[HUB_PERGOLA.left, HUB_PERGOLA.right].flatMap(x =>
                [HUB_PERGOLA.back, HUB_PERGOLA.front].map(z => hubObstacle(x, z, 0.21, 0.21)))
        ];
        this.hubObstacleCount = hubObstacles.length;
        const { bowl, lantern } = MAPLE_PONDSIDE;
        this.obstacles = [
            ...hubObstacles,
            ...COTTAGES,
            ...(world?.scene?.userData?.valleySolids ?? []),
            { minX: TEA_PAVILION.x - 0.35, maxX: TEA_PAVILION.x + 0.35,
                minZ: TEA_PAVILION.z - 0.25, maxZ: TEA_PAVILION.z + 0.25 },
            // Village Vending Machine (Roadside Rest Stop)
            VENDING_PAD,
            // Village Notice Board
            { minX: VILLAGE_BOARD.x - 1.03, minZ: VILLAGE_BOARD.z - 0.14, maxX: VILLAGE_BOARD.x + 1.03, maxZ: VILLAGE_BOARD.z + 0.14 },
            // Parked Vintage Bicycle in Village Roadside Rest Stop
            { minX: 3.20, minZ: -20.10, maxX: 4.40, maxZ: -18.90 },
            // Village Ramen Stall counter (solid body; front serving area stays walkable)
            { minX: 6.75, minZ: -18.65, maxX: 8.85, maxZ: -17.75 },
            // Maple Stream Rest Stop: Round Timber Picnic Tea Table (Solid obstacle)
            { minX: 41.15, minZ: -32.85, maxX: 42.85, maxZ: -31.15 },
            { minX: bowl.x - 0.8, minZ: bowl.z - 0.45, maxX: bowl.x + 0.8, maxZ: bowl.z + 0.45 }
        ];

        // 3D Physical Rocks & Alpine Crag Massifs (Cylinder / Circle Colliders for smooth sliding)
        const foothillRocks = ALPINE_CRAGS;
        const riverBoulders = [
            { x: -8.0, z: 25.41, radius: 1.1 },
            { x: -5.0, z: 30.91, radius: 1.0 },
            { x: 12.0, z: 24.71, radius: 1.2 },
            { x: 16.0, z: 30.71, radius: 1.1 },
            { x: 22.0, z: 29.41, radius: 1.0 }
        ];
        const koiLantern = [{ ...lantern, radius: 0.44 }];
        this.rockColliders = [...foothillRocks, ...riverBoulders, ...koiLantern];
        const rows = new Map();
        const solid = (x, z, radius) => {
            const row = Math.floor(z / 6);
            if (!rows.has(row)) rows.set(row, []);
            rows.get(row).push({ x, z, radius });
        };
        solid(SUMMIT_SHRINE.x, SUMMIT_SHRINE.z, SUMMIT_SHRINE.radius);
        for (const lamp of [...SUMMIT_LAMPS, ...CEDAR_LAMPS]) solid(lamp.x, lamp.z, .29);
        for (const dx of [-2.1, 2.1]) {
            for (const dz of [-2.1, 2.1]) solid(TEA_PAVILION.x + dx, TEA_PAVILION.z + dz, 0.1);
        }
        for (const tree of world?.trees?.trees ?? []) {
            solid(tree.position.x, tree.position.z, tree.scale * 0.43);
        }
        // Forest instances are rooted at their local origins. Read their
        // placement once at build time, then only visit nearby rows.
        for (const [mesh, radius] of [[world?.pineForest?.trunkMesh, 0.26],
            [world?.pineForest?.boulderMesh, 0.68], [world?.mapleForest?.trunkMesh, 0.24],
            [world?.bambooForest?.stalkMesh, 0.1]]) {
            if (!mesh) continue;
            const data = mesh.instanceMatrix.array;
            for (let i = 0; i < mesh.count * 16; i += 16) {
                solid(data[i + 12], data[i + 14], radius * Math.hypot(data[i], data[i + 1], data[i + 2]));
            }
        }
        for (const gate of world?.toriiWarp?.group?.children ?? []) {
            for (const offset of [-1.8, 1.8]) {
                solid(gate.position.x + Math.cos(gate.rotation.y) * offset,
                    gate.position.z - Math.sin(gate.rotation.y) * offset, 0.32);
            }
        }
        for (const sign of world?.scene?.children ?? []) {
            if (sign.name === 'TrailSign') solid(sign.position.x, sign.position.z, 0.12);
        }
        // A row of circles follows the rotated plinth without blocking the nearby path.
        for (let i = -3; i <= 3; i++) {
            const offset = i * (GALLERY.width - GALLERY.depth) / 6;
            solid(GALLERY.x + offset * Math.cos(GALLERY.yaw), GALLERY.z - offset * Math.sin(GALLERY.yaw), GALLERY.depth / 2);
        }
        this.rockRegions = [foothillRocks, riverBoulders, koiLantern, ...rows.values()].map(rocks => ({
            rocks,
            minZ: Math.min(...rocks.map(rock => rock.z - rock.radius)),
            maxZ: Math.max(...rocks.map(rock => rock.z + rock.radius))
        }));
    }

    // Only correct landings inside buildings and the vending pad. Seats, decks and bridges
    // have their own arrival poses and must not be displaced by this check.
    buildingExit(x, z) {
        const pad = VENDING_PAD;
        if (x > pad.minX - .28 && x < pad.maxX + .28 && z > pad.minZ - .28 && z < pad.maxZ + .28) {
            return this.resolveCollision(x, z, pad.minX - .42, z);
        }
        const b = this.buildings.find(h => x >= h.minX && x <= h.maxX && z >= h.minZ && z <= h.maxZ);
        if (!b) return null;
        const dz = .42 + (b.awning ?? .48);
        const choices = [[b.minX-.42,z],[b.maxX+.42,z],[x,b.minZ-dz],[x,b.maxZ+dz]];
        let best = null, distance = Infinity;
        for (const [u,v] of choices) {
            const clear = this.resolveCollision(u,v,u,v);
            const d = (u-x)**2+(v-z)**2;
            if (d < distance && Math.hypot(clear.x-u,clear.z-v) < .001) {
                best = clear;
                distance = d;
            }
        }
        return best ?? this.resolveCollision(x,z,x,z);
    }

    labelOccluded(from, to) {
        if (this.buildingOccludes(from, to) || this.buildingOccludes(from, to, this.labelSolids)) return true;
        const dx = to.x-from.x, dy = to.y-from.y, dz = to.z-from.z;
        for (const trunk of this.labelTrunks) {
            if ((from.x<trunk.minX && to.x<trunk.minX) || (from.x>trunk.maxX && to.x>trunk.maxX) ||
                (from.z<trunk.minZ && to.z<trunk.minZ) || (from.z>trunk.maxZ && to.z>trunk.maxZ)) continue;
            const m = trunk.inverse;
            const y = m[1]*from.x + m[5]*from.y + m[9]*from.z + m[13];
            const vy = m[1]*dx + m[5]*dy + m[9]*dz;
            let lo = 0, hi = 1;
            if (vy) {
                lo = Math.max(lo, ((vy>0 ? -2.8 : 2.8)-y)/vy);
                hi = Math.min(hi, ((vy>0 ? 2.8 : -2.8)-y)/vy);
                if (hi<lo) continue;
            } else if (Math.abs(y)>2.8) continue;
            const x = m[0]*from.x + m[4]*from.y + m[8]*from.z + m[12];
            const z = m[2]*from.x + m[6]*from.y + m[10]*from.z + m[14];
            const vx = m[0]*dx + m[4]*dy + m[8]*dz;
            const vz = m[2]*dx + m[6]*dy + m[10]*dz;
            // Minimize x² + z² - radius² on the clipped segment. Radius tapers
            // from .36 at the base to .18 at the crown.
            const r = .27 - y*(.18/5.6), vr = -vy*(.18/5.6);
            const a = vx*vx + vz*vz - vr*vr;
            const b = 2*(x*vx + z*vz - r*vr);
            const c = x*x + z*z - r*r;
            const t = a>0 ? Math.max(lo,Math.min(hi,-b/(2*a))) : (a*(lo+hi)+b<0 ? hi : lo);
            if ((a*t+b)*t+c <= 0) return true;
        }
        return false;
    }

    // Clip the camera-to-head segment against each closed facade. Only the
    // portion below the eaves masks a name, so high camera angles still work.
    buildingOccludes(from, to, solids = this.buildings) {
        const dx = to.x-from.x, dz = to.z-from.z, dy = to.y-from.y;
        for (const b of solids) {
            if ((from.x < b.minX && to.x < b.minX) || (from.x > b.maxX && to.x > b.maxX) ||
                (from.z < b.minZ && to.z < b.minZ) || (from.z > b.maxZ && to.z > b.maxZ)) continue;
            let start = 0, end = 1;
            if (dx) {
                start = Math.max(start, ((dx>0 ? b.minX : b.maxX)-from.x)/dx);
                end = Math.min(end, ((dx>0 ? b.maxX : b.minX)-from.x)/dx);
            }
            if (dz) {
                start = Math.max(start, ((dz>0 ? b.minZ : b.maxZ)-from.z)/dz);
                end = Math.min(end, ((dz>0 ? b.maxZ : b.minZ)-from.z)/dz);
            }
            if (start <= end && from.y+dy*(dy<0 ? end : start) <= b.roofY &&
                from.y+dy*(dy<0 ? start : end) >= (b.minY ?? -Infinity)) return true;
        }
        return false;
    }

    /**
     * Compute true grounded elevation including bridges, timber decks, and platforms
     */
    getWalkableHeight(x, z) {
        if (isOnHubDeck(x, z)) {
            return HUB_DECK.surfaceY;
        }
        if (isOnHubStairs(x, z)) {
            const { minX, maxX, steps } = HUB_DECK.stairs;
            const index = Math.min(steps - 1, Math.floor((maxX - x) / ((maxX - minX) / steps)));
            return hubStepHeight(index);
        }
        const rawY = this.terrain ? this.terrain.getTerrainHeight(x, z) : 0;
        if (isInVillageCourt(x, z)) return rawY + VILLAGE_COURT.surfaceLift;

        // 1. ARCHED TIMBER RIVER BRIDGE (Connecting Hub/Village to Beach)
        // Bridge center is at x = 4.0, z = 27.91. Width = 3.6m (x: 2.2 to 5.8), Span = 14.2m (z: 20.81 to 35.01)
        if (isOnRiverBridge(x, z)) {
            const t = (z - RIVER_BRIDGE.z) / RIVER_BRIDGE.span + 0.5;
            return Math.max(rawY, riverBridgeHeight(t));
        }

        if (isOnFootbridge(x, z, RICE_BRIDGE)) return Math.max(rawY, getRiceBridgeFloor(this.terrain));
        if (isOnFootbridge(x, z, ONSEN_BRIDGE)) return Math.max(rawY, getOnsenBridgeFloor(this.terrain, x));
        if (x < -12 && z > -8 && z < 18) return Math.max(rawY, riceBermHeight(x, z));
        const stone = riverStoneAt(x, z);
        if (stone) return Math.max(rawY, stone.topY);
        if (isOnPier(x, z)) return Math.max(rawY, pierFloor(this.terrain, z));

        // 5. ZEN TEA PAVILION TIMBER DECK (Bamboo Forest: x in [-24.4, -19.6], z in [-27.4, -22.6])
        if (Math.abs(x - TEA_PAVILION.x) <= TEA_PAVILION.deckSize / 2 &&
            Math.abs(z - TEA_PAVILION.z) <= TEA_PAVILION.deckSize / 2) {
            const pavBaseY = this.terrain ? this.terrain.getTerrainHeight(TEA_PAVILION.x, TEA_PAVILION.z) : 0.85;
            const pavDeckY = pavBaseY + TEA_PAVILION.deckTop;
            return Math.max(rawY, pavDeckY);
        }

        const step = teaStepAt(x, z);
        if (step) return Math.max(rawY, (this.terrain?.getTerrainHeight(TEA_PAVILION.x, TEA_PAVILION.z) ?? 0) + step.top);
        if (onTeaPaver(x, z)) return rawY + 0.10;

        if (isOnMapleBridge(x, z)) {
            return Math.max(rawY, getMapleBridgeFloor(this.terrain, x));
        }

        // Expansion walkable surfaces (Aburaya bridge/terrace, Itomori stairs/overlook/causeway/island, Umihara causeway/steps/6th Station)
        const aburayaY = aburayaWalkableHeight(x, z);
        if (aburayaY !== null) return aburayaY;
        const itomoriY = itomoriWalkableHeight(x, z);
        if (itomoriY !== null) return itomoriY;
        const umiharaY = umiharaWalkableHeight(x, z);
        if (umiharaY !== null) return umiharaY;
        const weatheringY = weatheringGateWalkableHeight(x, z);
        if (weatheringY !== null) return weatheringY;

        // The circular overlook follows the hillside at each gravel vertex.
        return this.terrain ? getOverlookFloor(this.terrain, x, z, rawY) : rawY;
    }

    /**
     * Polymorphic compatibility for systems expecting terrain.getTerrainHeight(x, z)
     */
    getTerrainHeight(x, z) {
        return this.getWalkableHeight(x, z);
    }

    /**
     * Resolve 2D circle-vs-AABB box collisions with sliding response
     */
    resolveCollision(oldX, oldZ, newX, newZ, radius = 0.28) {
        let resX = newX;
        let resZ = newZ;

        // 1. Constrain to bridge deck when on the river bridge
        if (isOnRiverBridge(oldX, newZ)) {
            const railClearance = RIVER_BRIDGE.width / 2 - RIVER_BRIDGE.railInset - 0.065 - radius;
            resX = Math.max(RIVER_BRIDGE.x - railClearance, Math.min(RIVER_BRIDGE.x + railClearance, resX));
        } else if (Math.abs(newZ - RIVER_BRIDGE.z) < RIVER_BRIDGE.span / 2 - 0.42) {
            const left = RIVER_BRIDGE.x - RIVER_BRIDGE.width / 2;
            const right = RIVER_BRIDGE.x + RIVER_BRIDGE.width / 2;
            if (oldX < left && newX > left - radius) resX = Math.min(oldX, left - radius);
            if (oldX > right && newX < right + radius) resX = Math.max(oldX, right + radius);
        }

        const stairs = HUB_DECK.stairs;
        if (resX >= stairs.minX && resX <= stairs.maxX) {
            if (oldZ >= stairs.minZ && oldZ <= stairs.maxZ) {
                resZ = Math.max(stairs.minZ + radius, Math.min(stairs.maxZ - radius, resZ));
            } else if (oldZ < stairs.minZ) {
                resZ = Math.min(stairs.minZ - radius, resZ);
            } else {
                resZ = Math.max(stairs.maxZ + radius, resZ);
            }
        }

        if (isOnPier(oldX, oldZ) && newZ >= PIER.start) {
            resZ = Math.min(PIER.start + PIER.length - radius, newZ);
            const half = pierHalfWidth(resZ) - radius;
            resX = Math.max(PIER.x - half, Math.min(PIER.x + half, resX));
        }

        // 2. Solid obstacle boxes
        const obstacleStart = isOnHubDeck(resX, resZ, radius) ? 0 : this.hubObstacleCount;
        for (let index = obstacleStart; index < this.obstacles.length; index++) {
            const box = this.obstacles[index];
            // Check if (resX, resZ) inside expanded box
            const minX = box.minX - radius;
            const maxX = box.maxX + radius;
            const minZ = box.minZ - radius;
            const maxZ = box.maxZ + radius;

            if (resX > minX && resX < maxX && resZ > minZ && resZ < maxZ) {
                // Determine minimal push-out axis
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

        // 3. Physical Rocks & Alpine Crag Massifs (Smooth circle-vs-circle sliding response)
        for (const region of this.rockRegions) {
            if (resZ <= region.minZ - radius || resZ >= region.maxZ + radius) continue;
            for (const rock of region.rocks) {
                let dx = resX - rock.x;
                let dz = resZ - rock.z;
                const distSq = dx * dx + dz * dz;
                const minDist = rock.radius + radius;
                if (distSq >= minDist * minDist) continue;

                let dist = Math.sqrt(distSq);
                if (dist < 0.001) {
                    dx = oldX - rock.x;
                    dz = oldZ !== rock.z ? oldZ - rock.z : 1;
                    dist = Math.hypot(dx, dz);
                }
                resX = rock.x + dx / dist * minDist;
                resZ = rock.z + dz / dist * minDist;
            }
        }

        // Keep players and pets dry on the outside of the koi pond's stone rim.
        const dxPond = resX - ZEN_POND.x;
        const dzPond = resZ - ZEN_POND.z;
        const pondX = ZEN_POND.radiusX + 0.56 + radius;
        const pondZ = ZEN_POND.radiusZ + 0.56 + radius;
        if (Math.abs(dxPond) < pondX && Math.abs(dzPond) < pondZ) {
            const dist = Math.hypot(dxPond / pondX, dzPond / pondZ);
            if (dist > 1e-6 && dist < 1) {
                resX = ZEN_POND.x + dxPond / dist;
                resZ = ZEN_POND.z + dzPond / dist;
            } else if (dist <= 1e-6) {
                resZ = ZEN_POND.z - pondZ;
            }
        }

        // 4. Central Northern Alpine Mountain Cliff Face Boundary (restricted to x in [-46, 46])
        // Keeps the [10, 35] alpine trail corridor to z = -85 unchanged while opening West Gorge (x < -46) and NE Itomori (x > 46).
        const wasInNorthBand = oldX >= -46.0 && oldX <= 46.0;
        const isInNorthBand = resX >= -46.0 && resX <= 46.0;
        if (wasInNorthBand) {
            const inCorridorEntrance = (oldX >= 10.0 && oldX <= 35.0) || (resX >= 10.0 && resX <= 35.0);
            if (inCorridorEntrance && (oldZ <= -68.0 || resZ <= -68.0)) {
                // Inside the alpine corridor: lateral canyon walls at [10, 35] and back cliff at -85
                if (resX < 10.0 + radius) resX = 10.0 + radius;
                if (resX > 35.0 - radius) resX = 35.0 - radius;
                if (resZ < -85.0 + radius) resZ = -85.0 + radius;
            } else if (isInNorthBand && resZ < -68.0 + radius) {
                // Central northern cliff face at z = -68.0
                resZ = -68.0 + radius;
            }
        } else if (resZ < -68.0 + radius) {
            // Approaching the central massif laterally from West Gorge (x < -46) or NE Itomori (x > 46)
            if (oldX < -46.0 && resX > -46.0 - radius) resX = -46.0 - radius;
            if (oldX > 46.0 && resX < 46.0 + radius) resX = 46.0 + radius;
        }

        // 5. Expansion ring structural containment (Aburaya bridge/terrace, Suga stairs, Itomori lake, Umihara crossing/causeway/6th Station)
        const aburayaPos = constrainAburayaBridge(resX, resZ, radius);
        resX = aburayaPos.x;
        resZ = aburayaPos.z;

        const sugaPos = constrainSugaStairs(resX, resZ, radius);
        const itomoriPos = constrainItomori(sugaPos.x, sugaPos.z, radius);
        resX = itomoriPos.x;
        resZ = itomoriPos.z;

        const umiharaPos = constrainUmihara(resX, resZ, radius);
        resX = umiharaPos.x;
        resZ = umiharaPos.z;

        const weatheringPos = constrainWeatheringGate(resX, resZ, radius);
        resX = weatheringPos.x;
        resZ = weatheringPos.z;

        // 6. Clamp southern ocean wade depth (~waist/chest deep) outside pier & 6th Station causeway
        if (resZ > 74.0 && !isOnPier(resX, resZ) && Math.abs(resX - 34.0) > 9.5 && resX > -65.0) {
            const groundH = this.terrain?.getTerrainHeight?.(resX, resZ);
            if (Number.isFinite(groundH) && groundH < -0.68) {
                const prevH = this.terrain?.getTerrainHeight?.(oldX, oldZ);
                if (Number.isFinite(prevH) && prevH >= -0.68) {
                    resX = oldX;
                    resZ = oldZ;
                } else {
                    resZ = Math.min(resZ, 78.0);
                }
            }
        }

        return { x: resX, z: resZ };
    }
}
