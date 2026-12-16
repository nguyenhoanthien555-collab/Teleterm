/**
 * Multiplayer Room Manager & Spatial Index
 * TeleTerm Master Architecture v2 - Section 5, 6
 */

const VISIBILITY_RADIUS = 65; // 65 meters visibility threshold

// Capacity belongs to the world, never to a client-supplied slot count.
const doubleSeats = new Set([
    'hub_terrace_bench', 'wayside_sakura_bench', 'river_valley_bench', 'cherry_grove_bench',
    'hilltop_panorama_bench', 'beach_pier_bench', 'beach_shore_bench', 'maple_stream_bench_1',
    'campfire_bench_1', 'campfire_bench_2', 'campfire_bench_3'
]);
const singleSeats = new Set([
    'hub_desk_chair_1', 'hub_desk_chair_2', 'hub_desk_chair_3', 'hub_desk_chair_4',
    'hub_cafe_lounge_chair', 'hub_cafe_lounge_chair_2', 'hub_cafe_lounge_chair_3', 'hub_cafe_lounge_chair_4',
    'bamboo_tea_mat_1', 'bamboo_tea_mat_2', 'maple_picnic_stool_1', 'maple_picnic_stool_2',
    'maple_picnic_stool_3', 'maple_picnic_stool_4'
]);

function clampCoordinate(value, previous, min, max) {
    return Number.isFinite(value) ? Math.max(min, Math.min(max, value)) : previous;
}

function applyPosition(target, pos) {
    target.x = clampCoordinate(pos?.x, target.x, -65, 65);
    target.y = clampCoordinate(pos?.y, target.y, -5, 35);
    // Include the end of the southern pier at z = 100.5.
    target.z = clampCoordinate(pos?.z, target.z, -85, 101);
    return target;
}

class RoomManager {
    constructor() {
        this.players = new Map(); // Map<userId, PlayerState>
        this.seatLocks = new Map(); // Map<anchorId:slot, userId> atomic occupancy lock
    }

    addPlayer(userId, ws, profile, initialPosition = null) {
        const state = {
            id: userId,
            ws,
            username: profile.username || 'Dev_' + userId.slice(0, 5),
            displayName: profile.displayName || profile.username,
            level: profile.level || 1,
            title: profile.title || 'Script Novice',
            presetId: profile.presetId || 'sakura_alice',
            customColors: profile.customColors || { hair: '#ffffff', outfit: '#38bdf8', aura: '#00f0ff' },
            customModelUrl: profile.customModelUrl || null,
            position: applyPosition({ x: 0, y: 0.05, z: 0 }, initialPosition),
            yaw: 0,
            anim: 'idle',
            activeTool: 'NONE',
            snippetLines: [],
            presenceState: 'coding', // coding, typing, building, testing, coffee, away
            speedNorm: 0,
            equippedItem: 'none',
            isDrinking: false,
            seatAnchorId: null,
            seatSlot: 0,
            isFishing: false,
            fishingState: 'idle',
            bobberPos: null,
            isUmbrellaOpen: false,
            isDancing: false,
            voiceMuted: true,
            voiceSpeaking: false,
            petState: null,
            lastActive: Date.now()
        };
        this.players.set(userId, state);
        return state;
    }

    removePlayer(userId) {
        this.releasePlayerSeat(userId);
        const p = this.players.get(userId);
        this.players.delete(userId);
        return p;
    }

    getWs(userId) {
        return this.players.get(userId)?.ws || null;
    }

    claimSeatAnchor(anchorId, userId, slot = 0) {
        const player = this.players.get(userId);
        if (!player) return { success: false, reason: 'UNKNOWN_PLAYER' };
        if (!anchorId) {
            this.releasePlayerSeat(userId);
            return { success: true };
        }
        const capacity = doubleSeats.has(anchorId) ? 2 : singleSeats.has(anchorId) ? 1 : 0;
        if (!Number.isInteger(slot) || slot < 0 || slot >= capacity) {
            return { success: false, reason: 'INVALID_SLOT' };
        }
        const key = anchorId + ':' + slot;
        const owner = this.seatLocks.get(key);
        if (owner && owner !== userId) {
            const other = 1 - slot;
            const availableSlot = capacity === 2 && !this.seatLocks.has(anchorId + ':' + other) ? other : undefined;
            return { success: false, reason: 'SEAT_OCCUPIED', availableSlot };
        }
        if (owner !== userId) {
            this.releasePlayerSeat(userId);
            this.seatLocks.set(key, userId);
            player.seatAnchorId = anchorId;
            player.seatSlot = slot;
        }
        return { success: true };
    }

    releasePlayerSeat(userId) {
        const player = this.players.get(userId);
        const id = player?.seatAnchorId;
        if (!id) return null;
        const key = id + ':' + player.seatSlot;
        if (this.seatLocks.get(key) === userId) this.seatLocks.delete(key);
        player.seatAnchorId = null;
        player.seatSlot = 0;
        return id;
    }

    releaseSeatAnchor(anchorId, userId) {
        if (this.players.get(userId)?.seatAnchorId !== anchorId) return false;
        return !!this.releasePlayerSeat(userId);
    }

    getPlayer(userId) {
        return this.players.get(userId);
    }

    findPlayer(targetIdOrName) {
        if (!targetIdOrName) return null;
        if (this.players.has(targetIdOrName)) {
            return this.players.get(targetIdOrName);
        }
        const lower = String(targetIdOrName).trim().toLowerCase();
        for (const player of this.players.values()) {
            if (player.id.toLowerCase() === lower ||
                player.username.toLowerCase() === lower ||
                player.displayName.toLowerCase() === lower) {
                return player;
            }
        }
        return null;
    }

    updatePlayerMovement(userId, pos, yaw, anim, holoTool = null, extra = {}) {
        const p = this.players.get(userId);
        if (!p) return;

        // Reject the whole pose when a competing player won the seat.
        if (extra.seatAnchorId !== undefined) {
            const requested = extra.seatAnchorId ? String(extra.seatAnchorId).slice(0, 64) : null;
            const result = this.claimSeatAnchor(requested, userId, extra.seatSlot ?? 0);
            if (!result.success) return result;
        }
        p.jumpState = extra.jumpState || 'GROUNDED';
        p.verticalVelocity = extra.verticalVelocity || 0;
        p.moveSpeed = extra.moveSpeed;
        applyPosition(p.position, pos);
        if (typeof yaw === 'number') p.yaw = yaw;
        if (anim) p.anim = anim;
        if (holoTool) p.activeTool = holoTool;
        if (typeof extra.speedNorm === 'number') p.speedNorm = Math.max(0, Math.min(1.0, extra.speedNorm));
        if (extra.equippedItem !== undefined) p.equippedItem = String(extra.equippedItem).slice(0, 48);
        if (extra.isDrinking !== undefined) p.isDrinking = Boolean(extra.isDrinking);
        if (extra.isFishing !== undefined) p.isFishing = Boolean(extra.isFishing);
        if (extra.fishingState !== undefined) p.fishingState = String(extra.fishingState).slice(0, 24);
        if (extra.bobberPos !== undefined) p.bobberPos = extra.bobberPos;
        p.lastActive = Date.now();
        return { success: true };
    }

    updateHoloState(userId, tool, lines = null) {
        const p = this.players.get(userId);
        if (!p) return;
        p.activeTool = tool || 'NONE';
        if (lines && Array.isArray(lines)) {
            p.snippetLines = lines;
        }
        p.lastActive = Date.now();
    }

    updatePresence(userId, presenceState) {
        const p = this.players.get(userId);
        if (p && presenceState) {
            p.presenceState = presenceState;
            p.lastActive = Date.now();
        }
    }

    updateProfileInfo(userId, updatedFields) {
        const p = this.players.get(userId);
        if (p) {
            if (updatedFields.level) p.level = updatedFields.level;
            if (updatedFields.title) p.title = updatedFields.title;
            if (updatedFields.presetId) p.presetId = updatedFields.presetId;
            if (updatedFields.customColors) p.customColors = updatedFields.customColors;
            if (updatedFields.customModelUrl !== undefined) p.customModelUrl = updatedFields.customModelUrl;
        }
    }

    updatePlayerCustom(userId, fields = {}) {
        const p = this.players.get(userId);
        if (p) {
            Object.assign(p, fields);
            p.lastActive = Date.now();
        }
    }

    inRange(center, target) {
        const dx = center.position.x - target.position.x;
        const dz = center.position.z - target.position.z;
        return dx * dx + dz * dz <= VISIBILITY_RADIUS * VISIBILITY_RADIUS;
    }

    getNearbyPlayers(userId, snapshots = this.getAllPlayerSnapshots()) {
        const center = this.players.get(userId);
        if (!center) return [];
        return snapshots.filter(target => target.id !== userId && this.inRange(center, target));
    }

    updatePlayerPet(userId, petData) {
        const p = this.players.get(userId);
        if (!p) return null;
        p.petState = {
            petId: petData.petId || 'pet_' + userId.slice(0, 8),
            species: petData.species || 'shiba',
            state: petData.state || 'IDLE',
            position: petData.position ? {
                x: Number(petData.position.x) || 0,
                y: Number(petData.position.y) || 0,
                z: Number(petData.position.z) || 0
            } : { x: 0, y: 0, z: 0 },
            velocity: petData.velocity ? {
                x: Number(petData.velocity.x) || 0,
                y: Number(petData.velocity.y) || 0,
                z: Number(petData.velocity.z) || 0
            } : { x: 0, y: 0, z: 0 },
            yaw: typeof petData.yaw === 'number' ? petData.yaw : 0,
            happiness: typeof petData.happiness === 'number' ? petData.happiness : 80,
            stamina: typeof petData.stamina === 'number' ? petData.stamina : 100,
            lastUpdate: Date.now()
        };
        return p.petState;
    }

    getNearbyPets(viewer) {
        const list = [];
        for (const [userId, target] of this.players.entries()) {
            if (target.petState && target !== viewer && this.inRange(viewer, target)) {
                list.push({
                    ownerId: userId,
                    ownerName: target.displayName || target.username,
                    ...target.petState
                });
            }
        }
        return list;
    }

    getAllPlayerSnapshots() {
        const list = [];
        for (const target of this.players.values()) {
            list.push({
                id: target.id,
                username: target.displayName || target.username,
                level: target.level,
                title: target.title,
                presetId: target.presetId,
                customColors: target.customColors,
                customModelUrl: target.customModelUrl,
                position: target.position,
                yaw: target.yaw,
                anim: target.anim,
                speedNorm: target.speedNorm || 0,
                moveSpeed: target.moveSpeed,
                jumpState: target.jumpState || 'GROUNDED',
                verticalVelocity: target.verticalVelocity || 0,
                equippedItem: target.equippedItem || 'none',
                isDrinking: Boolean(target.isDrinking),
                seatAnchorId: target.seatAnchorId || null,
                seatSlot: target.seatSlot || 0,
                isFishing: Boolean(target.isFishing),
                fishingState: target.fishingState || 'idle',
                bobberPos: target.bobberPos || null,
                activeTool: target.activeTool || 'NONE',
                snippetLines: target.snippetLines || [],
                presenceState: target.presenceState,
                isUmbrellaOpen: Boolean(target.isUmbrellaOpen),
                isDancing: Boolean(target.isDancing),
                voiceMuted: Boolean(target.voiceMuted !== false),
                voiceSpeaking: Boolean(target.voiceSpeaking)
            });
        }
        return list;
    }
}

module.exports = new RoomManager();
