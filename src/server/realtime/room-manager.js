/**
 * Multiplayer Room Manager & Spatial Index
 * TeleTerm Master Architecture v2 - Section 5, 6
 */

const {
    PORTAL_GATES,
    VALID_WORLDS,
    RADII,
    clampCoordinate,
    clampToWorldBounds,
    getSeatAnchor,
    getSeatCapacity,
    isWithinRadius
} = require('./world-anchors');
const { getPilgrimageLandmark } = require('../progression/quest-definitions');

const VISIBILITY_RADIUS = 65; // 65 meters visibility threshold

// --- Goshuincho landmark events (strict server-side allowlists) ---
const LANDMARK_EVENT_COOLDOWN_MS = 1200;
const EMA_WISH_MAX_CHARS = 120;
const EMA_WISH_STORE_CAP = 30;
const HERBAL_RECIPE_IDS = Object.freeze(['yuzu', 'hinoki', 'sakura', 'matcha']);
const LANTERN_COLORS = Object.freeze(['vermilion', 'gold', 'white', 'indigo']);
const KATAWARE_DOKI_MS = 15000;
const LANDMARK_EVENT_RULES = Object.freeze({
    aburaya_herbal_brew: Object.freeze({ landmarks: ['aburaya'] }),
    bath_bell: Object.freeze({ landmarks: ['aburaya'] }),
    itomori_kumihimo: Object.freeze({ landmarks: ['itomori'] }),
    ema_wish: Object.freeze({ landmarks: null }),
    suzume_tojimari: Object.freeze({ landmarks: ['ever_after'] }),
    shrine_bell: Object.freeze({ landmarks: ['sky_shrine', 'kumorin'] }),
    station_bell: Object.freeze({ landmarks: ['umihara'] }),
    river_lantern: Object.freeze({ landmarks: ['itomori', 'ever_after', 'wisteria', 'kumorin', 'aburaya'] }),
    koi_feed: Object.freeze({ landmarks: ['wisteria'] })
});
const LANDMARK_EVENT_TYPES = Object.freeze(Object.keys(LANDMARK_EVENT_RULES));

function sanitizeWishText(value) {
    if (typeof value !== 'string') return '';
    return value
        .normalize('NFKC')
        .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069\ufeff]/g, ' ')
        .replace(/[<>&"'`\\]/g, '')
        .replace(/\s+/g, ' ')
        .trim()
        .slice(0, EMA_WISH_MAX_CHARS)
        .trim();
}

function applyPosition(target, pos, worldId) {
    const clamped = clampToWorldBounds(pos, worldId, target);
    target.x = clamped.x;
    target.y = clamped.y;
    target.z = clamped.z;
    return target;
}

class RoomManager {
    constructor() {
        this.players = new Map(); // Map<userId, PlayerState>
        this.seatLocks = new Map(); // Map<anchorId:slot, userId> atomic occupancy lock
        this.landmarkCooldowns = new Map(); // userId -> { event, stamp } last accepted timestamps
        this.emaWishes = []; // rolling store, newest last, capped at EMA_WISH_STORE_CAP
        this.emaWishSeq = 0;
    }

    addPlayer(userId, ws, profile, initialPosition = null) {
        const state = {
            id: userId,
            worldId: 'valley',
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
            isCycling: false,
            seatAnchorId: null,
            seatSlot: 0,
            isFishing: false,
            fishingState: 'idle',
            bobberPos: null,
            isUmbrellaOpen: false,
            isDancing: false,
            voiceMuted: true,
            voiceSpeaking: false,
            lastActive: Date.now()
        };
        this.players.set(userId, state);
        return state;
    }

    changeWorld(userId, worldId) {
        const p = this.players.get(userId);
        if (!p || !VALID_WORLDS.includes(worldId) || p.worldId === worldId) {
            return { success: false, reason: 'INVALID_WORLD' };
        }
        const prevWorld = p.worldId;
        // Valley is always an available safe exit, even if an asset fails to load.
        const entering = worldId !== 'valley';
        if (entering) {
            const portal = Object.hasOwn(PORTAL_GATES, worldId) ? PORTAL_GATES[worldId] : null;
            if (!portal || prevWorld !== 'valley') {
                return { success: false, reason: 'INVALID_WORLD' };
            }
            if (!isWithinRadius(p.position, portal.gate, portal.radius)) {
                return { success: false, reason: 'GATE_TOO_FAR' };
            }
        }
        this.releasePlayerSeat(userId);
        const portal = entering
            ? PORTAL_GATES[worldId]
            : (Object.hasOwn(PORTAL_GATES, prevWorld) ? PORTAL_GATES[prevWorld] : PORTAL_GATES.kumorin);
        const position = entering ? { ...portal.arrival } : { ...portal.returnPos };
        if (entering) {
            // Fill free standing spots along the arrival approach, leaving the return gate clear.
            const baseX = portal.arrival.x;
            const baseZ = portal.arrival.z;
            const nearby = Array.from(this.players.values()).filter(
                other => other.worldId === worldId && Math.hypot(other.position.x - baseX, other.position.z - baseZ) < 12
            );
            arrival: for (let row = 0; row < 7; row++) {
                for (const dx of [0, -1.4, 1.4, -2.8, 2.8]) {
                    const x = baseX + dx;
                    const z = baseZ - row * 1.4;
                    if (nearby.some(other => Math.hypot(other.position.x - x, other.position.z - z) < 1.2)) continue;
                    position.x = x;
                    position.z = z;
                    break arrival;
                }
            }
        }
        delete p.petState;
        Object.assign(p, {
            worldId, position, yaw: entering ? Math.PI : 0, anim: 'idle', speedNorm: 0,
            moveSpeed: 0, verticalVelocity: 0, jumpState: 'GROUNDED', isCycling: false,
            isFishing: false, fishingState: 'idle', bobberPos: null, isDancing: false, isDrinking: false
        });
        return { success: true, worldId, position: { ...position } };
    }

    removePlayer(userId) {
        this.releasePlayerSeat(userId);
        this.landmarkCooldowns.delete(userId);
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
        if (player.worldId !== 'valley') return { success: false, reason: 'INVALID_WORLD' };
        const seatAnchor = getSeatAnchor(anchorId);
        const capacity = seatAnchor?.capacity || getSeatCapacity(anchorId);
        if (!Number.isInteger(slot) || slot < 0 || slot >= capacity) {
            return { success: false, reason: 'INVALID_SLOT' };
        }
        const key = anchorId + ':' + slot;
        const owner = this.seatLocks.get(key);
        if (owner !== userId && !isWithinRadius(player.position, seatAnchor, RADII.seat)) {
            return { success: false, reason: 'SEAT_TOO_FAR' };
        }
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
        p.isCycling = extra.isCycling === true && p.worldId === 'valley' && !p.seatAnchorId;
        p.moveSpeed = Number.isFinite(extra.moveSpeed) ? Math.max(0, Math.min(p.isCycling ? 11 : 7.2, extra.moveSpeed)) : undefined;
        applyPosition(p.position, pos, p.worldId);
        if (typeof yaw === 'number') p.yaw = yaw;
        if (anim) p.anim = anim;
        if (holoTool) p.activeTool = holoTool;
        if (typeof extra.speedNorm === 'number') p.speedNorm = Math.max(0, Math.min(1.0, extra.speedNorm));
        if (extra.equippedItem !== undefined) p.equippedItem = String(extra.equippedItem).slice(0, 48);
        if (extra.isDrinking !== undefined) p.isDrinking = Boolean(extra.isDrinking);
        if (extra.isFishing !== undefined) p.isFishing = Boolean(extra.isFishing);
        if (extra.fishingState !== undefined) p.fishingState = String(extra.fishingState).slice(0, 24);
        if (extra.bobberPos !== undefined) p.bobberPos = extra.bobberPos;
        if (p.isCycling) Object.assign(p, {
            anim: 'idle', jumpState: 'GROUNDED', verticalVelocity: 0, equippedItem: 'none',
            isFishing: false, fishingState: 'idle', bobberPos: null, isDancing: false,
            isDrinking: false, isUmbrellaOpen: false, activeTool: 'NONE'
        });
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

    /** True when the player is physically inside a landmark's authoritative zone (world + radius). */
    isAtLandmark(player, landmarkId) {
        const landmark = getPilgrimageLandmark(landmarkId);
        if (!player || !landmark) return false;
        if (landmark.world !== 'valley' && player.worldId === landmark.world) return true;
        if (landmark.world !== 'valley' && !landmark.alsoValley) return false;
        if (player.worldId !== 'valley' || !landmark.radius) return false;
        return Math.hypot(player.position.x - landmark.valleyPos.x, player.position.z - landmark.valleyPos.z) <= landmark.radius;
    }

    /**
     * Per-player cooldown gate (>= 1200ms). \`channel\` separates landmark events from stamp packets
     * so a bell + a stamp fired together by one action are not mutually blocking.
     */
    takeLandmarkCooldown(userId, channel = 'event', now = Date.now()) {
        const entry = this.landmarkCooldowns.get(userId) || {};
        if (now - (entry[channel] || 0) < LANDMARK_EVENT_COOLDOWN_MS) return false;
        entry[channel] = now;
        this.landmarkCooldowns.set(userId, entry);
        return true;
    }

    addEmaWish(userId, text, now = Date.now()) {
        const clean = sanitizeWishText(text);
        const player = this.players.get(userId);
        if (!clean || !player) return null;
        const wish = {
            id: ++this.emaWishSeq,
            text: clean,
            author: String(player.displayName || player.username || 'Traveler').replace(/[<>&"'\`]/g, '').slice(0, 24),
            ts: now
        };
        this.emaWishes.push(wish);
        while (this.emaWishes.length > EMA_WISH_STORE_CAP) this.emaWishes.shift();
        return wish;
    }

    getEmaWishes() {
        return this.emaWishes.map(wish => ({ ...wish }));
    }

    /**
     * Validate + sanitize one landmark_event. Returns { ok, payload } with a server-built payload
     * (never echoes raw client objects) or { ok:false, reason }.
     */
    buildLandmarkEvent(userId, eventType, rawPayload, now = Date.now()) {
        const player = this.players.get(userId);
        if (!player) return { ok: false, reason: 'UNKNOWN_PLAYER' };
        if (typeof eventType !== 'string' || !Object.hasOwn(LANDMARK_EVENT_RULES, eventType)) {
            return { ok: false, reason: 'INVALID_EVENT' };
        }
        const rule = LANDMARK_EVENT_RULES[eventType];
        if (rule.landmarks && !rule.landmarks.some(id => this.isAtLandmark(player, id))) {
            return { ok: false, reason: 'NOT_AT_LANDMARK' };
        }
        const input = rawPayload && typeof rawPayload === 'object' && !Array.isArray(rawPayload) ? rawPayload : {};
        const origin = { x: Math.round(player.position.x * 100) / 100, z: Math.round(player.position.z * 100) / 100 };
        let payload;
        switch (eventType) {
            case 'aburaya_herbal_brew': {
                if (typeof input.recipeId !== 'string' || !HERBAL_RECIPE_IDS.includes(input.recipeId)) {
                    return { ok: false, reason: 'INVALID_RECIPE' };
                }
                payload = { recipeId: input.recipeId };
                break;
            }
            case 'itomori_kumihimo':
                payload = { durationMs: KATAWARE_DOKI_MS, startedAt: now, origin };
                break;
            case 'ema_wish': {
                const wish = this.addEmaWish(userId, input.text, now);
                if (!wish) return { ok: false, reason: 'INVALID_WISH' };
                payload = { wish };
                break;
            }
            case 'suzume_tojimari':
                payload = { shockwave: 'golden', origin };
                break;
            case 'shrine_bell':
            case 'station_bell':
            case 'bath_bell': {
                const strikes = Number.isInteger(input.strikes) ? Math.max(1, Math.min(3, input.strikes)) : 1;
                payload = { strikes, origin };
                break;
            }
            case 'river_lantern': {
                const color = LANTERN_COLORS.includes(input.color) ? input.color : 'vermilion';
                payload = { color, origin };
                break;
            }
            case 'koi_feed':
                payload = { origin };
                break;
            default:
                return { ok: false, reason: 'INVALID_EVENT' };
        }
        return { ok: true, payload, player };
    }


    inRange(center, target) {
        if (center.worldId !== target.worldId) return false;
        const dx = center.position.x - target.position.x;
        const dz = center.position.z - target.position.z;
        return dx * dx + dz * dz <= VISIBILITY_RADIUS * VISIBILITY_RADIUS;
    }

    getNearbyPlayers(userId, snapshots = this.getAllPlayerSnapshots()) {
        const center = this.players.get(userId);
        if (!center) return [];
        return snapshots.filter(target => target.id !== userId && this.inRange(center, target));
    }

    getAllPlayerSnapshots() {
        const list = [];
        for (const target of this.players.values()) {
            list.push({
                id: target.id,
                worldId: target.worldId,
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
                isCycling: Boolean(target.isCycling),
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
module.exports.RoomManager = RoomManager;
module.exports.LANDMARK_EVENT_RULES = LANDMARK_EVENT_RULES;
module.exports.LANDMARK_EVENT_TYPES = LANDMARK_EVENT_TYPES;
module.exports.LANDMARK_EVENT_COOLDOWN_MS = LANDMARK_EVENT_COOLDOWN_MS;
module.exports.EMA_WISH_MAX_CHARS = EMA_WISH_MAX_CHARS;
module.exports.EMA_WISH_STORE_CAP = EMA_WISH_STORE_CAP;
module.exports.HERBAL_RECIPE_IDS = HERBAL_RECIPE_IDS;
module.exports.sanitizeWishText = sanitizeWishText;
