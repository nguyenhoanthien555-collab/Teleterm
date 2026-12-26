import { isOnHubDeck, isOnHubStairs } from './hub-layout.js';
import {
    ALPINE_OVERLOOK, CAMPFIRE, ONSEN_BRIDGE, ONSEN_POOL, RICE_BRIDGE, RICE_CANAL, RICE_PADDIES,
    RIVER_HALF_WIDTH, TEA_PAVILION, teaStepAt, onTeaPaver, ZEN_POND, isInVillageCourt, isOnFootbridge, isOnMapleBridge,
    isOnPier, isOnRiverBridge, mapleStreamX, riceBermHeight, riverCenterZ, riverStoneAt
} from './landmark-layout.js';
import { SurfaceRegistry } from './surface-registry.js?v=30';
import { aburayaSurfaceAt } from './aburaya-layout.js';
import { itomoriSurfaceAt } from './itomori-layout.js';
import { umiharaSurfaceAt } from './umihara-layout.js';

/**
 * SURFACE DETECTOR — UNIFIED SPATIAL GROUND QUERY ENGINE
 * Implements Section 15, 33, 34, and 36 of TeleTerm Living Open World Master Spec v3.
 * Queries world coordinates (x, z) against geographic geometry and returns
 * full semantic surface definitions from the central SurfaceRegistry.
 */
export class SurfaceDetector {
    constructor(worldComposition) {
        this.world = worldComposition;

    }

    /**
     * Resolves the full semantic surface metadata object at world position (x, z)
     * @returns {Object} Surface metadata from SurfaceRegistry
     */
    detectSurface(x, z) {
        const id = this.detect(x, z);
        return SurfaceRegistry.get(id);
    }

    /**
     * Resolves the surface material string id at world position (x, z)
     * @param {number} x
     * @param {number} z
     * @returns {'wood' | 'water' | 'dirt' | 'sand' | 'wet_sand' | 'gravel' | 'stone' | 'concrete' | 'grass'}
     */
    detect(x, z) {
        if (!this.world) return 'grass_meadow';

        if (isOnHubDeck(x, z) || isOnHubStairs(x, z)) {
            return 'wood_deck';
        }

        if (isOnFootbridge(x, z, RICE_BRIDGE) || isOnFootbridge(x, z, ONSEN_BRIDGE) ||
            isOnRiverBridge(x, z) || isOnMapleBridge(x, z)) return 'wood_bridge';
        if (isOnPier(x, z)) return 'wood_pier';
        if (riverStoneAt(x, z)) return 'stone_pavement';
        if (teaStepAt(x, z)) return 'wood_deck';
        if (onTeaPaver(x, z)) return 'stone_pavement';
        if (Math.abs(x - TEA_PAVILION.x) <= TEA_PAVILION.deckSize / 2 &&
            Math.abs(z - TEA_PAVILION.z) <= TEA_PAVILION.deckSize / 2) return 'tatami_mat';
        for (const pool of [ONSEN_POOL, ZEN_POND]) {
            if (((x - pool.x) / pool.radiusX) ** 2 + ((z - pool.z) / pool.radiusZ) ** 2 <= 1) return 'water_shallow';
        }
        if (z >= -50 && z <= -14 && Math.abs(x - mapleStreamX(z)) < 1) return 'water_shallow';

        // Hilltop Viewpoint Gravel Viewing Pad
        const pad = ALPINE_OVERLOOK.gravelPad;
        if (Math.hypot(x - pad.x, z - pad.z) <= pad.radius) {
            return 'gravel_shoulder';
        }

        // 3. VILLAGE PLAZA STONE PAVEMENT
        if (isInVillageCourt(x, z)) {
            return 'stone_pavement';
        }

        // Expansion engineered surfaces (Aburaya bridge/terrace, Itomori stairs/causeway/crater, Umihara causeway/6th Station)
        const expansionSurface = aburayaSurfaceAt(x, z) || itomoriSurfaceAt(x, z) || umiharaSurfaceAt(x, z);
        if (expansionSurface) return expansionSurface;

        if (Math.abs(z - RICE_CANAL.z) <= RICE_CANAL.length / 2) {
            if (Number.isFinite(riceBermHeight(x, z))) return 'dirt_path';
            const dx = Math.abs(x - RICE_CANAL.x);
            if (dx <= RICE_CANAL.width / 2) return 'water_shallow';
            if (dx <= RICE_CANAL.width / 2 + 0.12) return 'concrete_drain';
            for (const field of RICE_PADDIES) {
                if (Math.abs(x - field.x) <= field.w / 2 && Math.abs(z - field.z) <= field.d / 2) return 'water_shallow';
            }
        }

        const bank = Math.abs(z - riverCenterZ(x));
        if (bank <= RIVER_HALF_WIDTH) return 'water_deep';
        if (Math.hypot(x - CAMPFIRE.x, z - CAMPFIRE.z) < 3.2) return 'gravel_shoulder';
        const trail = this.world.path?.distanceToEdge?.(x, z) ?? Infinity;
        if (trail <= 0) return 'dirt_path';
        if (bank < 7.2 || trail < 0.44) return 'gravel_shoulder';

        // 7. COASTAL BEACH & SHORELINE
        // Ocean open sea water
        if (z >= 86.0) {
            return 'water_deep';
        }
        // Wet sand shoreline band (tide line)
        if (z >= 74.0 && z < 86.0) {
            return 'sand_wet';
        }
        // Dry beach sand dunes
        if (z >= 48.0 && z < 74.0) {
            return 'sand_dry';
        }

        if (x >= 31.5 && x <= 36.5 && z >= -50.5 && z <= -45.5) {
            return 'wood_deck'; // Alpine Overlook platform
        }

        // 8c. REGIONAL BIOME ECOLOGICAL SURFACES
        if (x >= -38.0 && x <= -14.0 && z >= -45.0 && z <= -15.0) {
            return 'moss_loam'; // Bamboo Forest ground
        }
        if (x >= 18.0 && x <= 52.0 && z >= -45.0 && z <= -15.0) {
            return 'leaf_litter'; // Autumn Maple Valley ground
        }
        if (z < -45.0) {
            return 'rocky_soil'; // Alpine Mountain Trail ground
        }

        // 9. DEFAULT COUNTRYSIDE MEADOW & PASTURE
        return 'grass_meadow';
    }
}
