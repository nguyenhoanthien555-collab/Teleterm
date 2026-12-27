/**
 * Realtime WebSocket Gateway & 12 Hz World Dispatcher
 * TeleTerm Master Architecture v2 - Section 5, 6
 */

const WebSocket = require('ws');
const { isDeepStrictEqual } = require('util');
const roomManager = require('./room-manager');
const { clockSnapshot } = require('./world-clock');
const chatService = require('../social/chat-service');
const xpService = require('../progression/xp-service');
const profileRepo = require('../persistence/profile-repository');
const economy = require('./economy');
const {
    RADII,
    OBJECT_ANCHORS,
    clampToWorldBounds,
    isWithinRadius
} = require('./world-anchors');
const { DRINKS } = require('../../../public/js/shop/drinks.js');
const { detectWaterTarget, rollFishCatch } = require('../../../public/js/minigames/fishing-rules.mjs');
const security = require('../auth/security');
const { LANDMARK_FISH, getPilgrimageLandmark } = require('../progression/quest-definitions');
const logger = require('../logger');

const TICK_RATE_HZ = 12; // 12 updates per second (approx 83.3ms)
const HEARTBEAT_INTERVAL_MS = 25_000;
const FISHING_RODS = new Set(['item_bamboo_rod', 'item_golden_rod']);
const COOKED_FISH = new Set(['item_grilled_fish', 'item_burnt_fish']);

function isRawFish(item) {
    return item && Object.hasOwn(economy.FISH_SELL_PRICES, item.id) && !COOKED_FISH.has(item.id);
}

function grantInventoryXp(userId, profile, amount, reason) {
    profileRepo.save(profile);
    const xp = xpService.awardDirectXp(userId, amount, reason);
    Object.assign(profile, profileRepo.get(userId));
    return xp;
}

class RealtimeGateway {
    constructor() {
        this.wss = new WebSocket.Server({ noServer: true, maxPayload: 16 * 1024 });
        this.tickTimer = null;
        this.heartbeatTimer = null;
        this.activeCookings = new Map(); // userId -> { startTime, fishId, slotIndex }
        this.activeFishing = new Map();
        this.boomboxState = {
            id: 'party_boombox_north_terrace',
            position: { x: 15.1, y: 0.8, z: 16.2 },
            isPlaying: true,
            currentTrackId: 'midnight_sakura',
            currentTrackTitle: 'Midnight Sakura Lo-Fi',
            trackStartTimestamp: Date.now(),
            pauseOffsetMs: 0
        };
        this.playerEmoteCooldowns = new Map(); // userId -> lastEmoteTimestamp
        this.skyShrineSunshineCooldowns = new Map(); // userId -> lastSunshineTimestamp

        // Milestone 4: Shared Pomodoro Zen Garden Session (Argon Spec: 25m Focus / 5m Break / Buff Persistence)
        this.pomodoroSession = {
            state: 'IDLE', // 'IDLE' | 'FOCUS_ACTIVE' | 'BREAK_ACTIVE'
            durationSec: 1500, // 25m
            breakDurationSec: 300, // 5m
            startedAt: 0,
            endsAt: 0,
            participants: new Set(),
            center: { x: 36.0, y: 0.8, z: -24.5 },
            radius: 15.0
        };

        this.telemetry = {
            packetsIn: 0,
            packetsOut: 0,
            bytesIn: 0,
            bytesOut: 0,
            seatCollisions: 0,
            startedAt: Date.now()
        };

        this.init();
    }

    init() {
        this.wss.on('connection', (ws, request) => {
            let currentUserId = null;
            let packetWindowStarted = Date.now();
            let packetCount = 0;
            ws.isAlive = true;

            // Browser WebSocket implementations automatically answer protocol-level pings.
            ws.on('pong', () => {
                ws.isAlive = true;
            });

            ws.on('message', (data) => {
                try {
                    this.telemetry.packetsIn += 1;
                    this.telemetry.bytesIn += data.length || 0;
                    if (Date.now() - packetWindowStarted >= 1000) {
                        packetWindowStarted = Date.now();
                        packetCount = 0;
                    }
                    packetCount += 1;
                    if (packetCount > 60) return ws.close(4408, 'rate limit exceeded');
                    const raw = data.toString();
                    const packet = JSON.parse(raw);
                    if (!packet || typeof packet.type !== 'string' || packet.type.length > 32) return;

                    currentUserId = this.handlePacket(ws, currentUserId, packet, request.authSession);
                } catch (err) {
                    logger.error('[RealtimeGateway] Packet parse error:', err.message);
                }
            });

            ws.on('close', () => {
                if (currentUserId && roomManager.getWs(currentUserId) === ws) {
                    this.removePlayer(currentUserId);
                }
            });

            ws.on('error', (err) => {
                logger.error('[RealtimeGateway] WebSocket error:', err.message);
            });
        });

        // 12 Hz Replication Tick Loop
        this.tickTimer = setInterval(() => {
            this.broadcastWorldSnapshots();
        }, 1000 / TICK_RATE_HZ);

        // Keep idle/background game sockets alive through proxies and detect dead peers.
        this.heartbeatTimer = setInterval(() => {
            for (const ws of this.wss.clients) {
                if (ws.readyState !== WebSocket.OPEN) continue;
                if (ws.isAlive === false) {
                    ws.terminate();
                    continue;
                }

                ws.isAlive = false;
                ws.ping();
            }
        }, HEARTBEAT_INTERVAL_MS);
        this.heartbeatTimer.unref?.();

        // Milestone 3: Authoritative Game Time Chrono-Sync (Argon Spec: 24m = 24h, 10s broadcast)
        this.serverGameTime = {
            gameTime: 12.0, // High noon default
            cycleMinutes: 24, // 24 minutes per full day/night cycle
            lastTick: Date.now()
        };

        this.timeSyncTimer = setInterval(() => {
            this.broadcastToAll({ type: 'time_sync', ...clockSnapshot(this.serverGameTime) });
        }, 10000);
        this.timeSyncTimer.unref?.();

        // Milestone 4: Pomodoro State Machine 1Hz Tick Loop
        this.pomodoroTimer = setInterval(() => {
            this.updatePomodoroSession();
        }, 1000);
        this.pomodoroTimer.unref?.();

        // Listen for Server-Authoritative Level Ups and broadcast celebration
        xpService.onLevelUp((evt) => {
            roomManager.updateProfileInfo(evt.userId, { level: evt.newLevel, title: evt.title });
            this.broadcastToAll({
                type: 'level_up_event',
                userId: evt.userId,
                username: evt.username,
                newLevel: evt.newLevel,
                title: evt.title
            });
        });
    }

    handlePacket(ws, currentUserId, packet, authenticatedSession) {
        if (currentUserId && roomManager.getWs(currentUserId) !== ws) return currentUserId;
        switch (packet.type) {
            case 'join': {
                if (currentUserId) return currentUserId;
                const customName = typeof packet.username === 'string' && packet.username.trim() 
                    ? packet.username.trim() 
                    : (typeof packet.customUser === 'string' && packet.customUser.trim() ? packet.customUser.trim() : null);
                const userId = authenticatedSession?.userId
                    || (customName ? 'dev_' + customName.toLowerCase().replace(/[^a-z0-9_]/g, '') : null)
                    || ('guest_' + Math.random().toString(36).slice(2, 8));
                const displayName = authenticatedSession?.displayName || authenticatedSession?.username || customName || ('Developer ' + userId.slice(-4));
                const profile = profileRepo.transaction(() => {
                    profileRepo.getOrCreate(userId, {
                        username: displayName,
                        displayName,
                        avatarUrl: authenticatedSession?.avatarUrl,
                        presetId: !authenticatedSession && customName?.toLowerCase().includes('kaede') ? 'kemono_coder' : 'sakura_alice'
                    });
                    return economy.getReadyProfile(userId);
                });

                const existing = roomManager.getPlayer(userId);
                const previousSocket = existing?.ws;
                const state = existing || roomManager.addPlayer(userId, ws, profile, packet.position || null);
                if (previousSocket) {
                    if (state.worldId !== 'valley') roomManager.changeWorld(userId, 'valley');
                    state.ws = ws;
                    previousSocket.close(4409, 'session replaced');
                }

                ws.deltaSnapshots = packet.deltaSnapshots === true;
                ws.visibleStates = new Map();
                ws.fullSnapshotAt = 0;
                // Send welcome sync packet to the joined player
                this.sendToClient(ws, {
                    type: 'welcome',
                    profile: {
                        id: profile.id,
                        username: profile.username,
                        displayName: profile.displayName,
                        level: profile.level,
                        totalXp: profile.totalXp,
                        currentLevelXp: profile.currentLevelXp,
                        nextLevelReq: xpService.getXpRequiredForNextLevel(profile.level),
                        title: profile.title,
                        ...(authenticatedSession?.userId
                            ? economy.inventorySnapshot(profile)
                            : { teleCoins: profile.teleCoins }),
                        presetId: profile.presetId,
                        customColors: profile.customColors,
                        customModelUrl: profile.customModelUrl
                    },
                    pilgrimage: profileRepo.getPilgrimage(userId),
                    emaWishes: roomManager.getEmaWishes(),
                    chatHistory: chatService.getHistory(),
                    players: roomManager.getNearbyPlayers(userId),
                    roster: Array.from(roomManager.players.values(), p => ({ id: p.id, username: p.displayName || p.username })),
                    boomboxState: {
                        ...this.boomboxState,
                        serverTime: Date.now()
                    },
                    timeSync: clockSnapshot(this.serverGameTime),
                    pomodoroSession: {
                        state: this.pomodoroSession.state,
                        endsAt: this.pomodoroSession.endsAt,
                        remainingSec: this.pomodoroSession.state === 'IDLE' ? 0 : Math.max(0, Math.ceil((this.pomodoroSession.endsAt - Date.now()) / 1000)),
                        participants: Array.from(this.pomodoroSession.participants),
                        serverTime: Date.now()
                    },
                });

                // Presence is global. Position and appearance arrive via nearby snapshots.
                if (!existing) this.broadcastToAll({
                    type: 'player_join',
                    player: { id: state.id, username: state.displayName || state.username }
                }, userId);

                return userId;
            }

            case 'time_sync': {
                const clientSendTime = Number(packet.clientSendTime) || Date.now();
                this.sendToClient(ws, {
                    type: 'time_sync_ack',
                    clientSendTime,
                    serverReceiveTime: Date.now()
                });
                return currentUserId;
            }

            case 'world_change': {
                if (!currentUserId) return currentUserId;
                const result = roomManager.changeWorld(currentUserId, packet.worldId);
                if (result.success) {
                    this.activeFishing.delete(currentUserId);
                    this.activeCookings.delete(currentUserId);
                    this.pomodoroSession.participants.delete(currentUserId);
                    ws.visibleStates.clear();
                    ws.fullSnapshotAt = 0;
                }
                this.sendToClient(ws, { type: 'world_changed', ...result });
                return currentUserId;
            }

            case 'move': {
                if (!currentUserId) return currentUserId;
                const { position, yaw, anim, holoTool, speedNorm, equippedItem, isDrinking, seatAnchorId, seatSlot, isFishing, fishingState, bobberPos } = packet;
                const finite = value => typeof value === 'number' && Number.isFinite(value);
                const safePosition = position && typeof position === 'object' ? {
                    x: finite(position.x) ? position.x : undefined,
                    y: finite(position.y) ? position.y : undefined,
                    z: finite(position.z) ? position.z : undefined
                } : {};
                const safeYaw = finite(yaw) ? Math.max(-Math.PI * 2, Math.min(Math.PI * 2, yaw)) : undefined;
                const allowedAnims = [
                    'idle', 'walk', 'run', 'sprint', 'jump', 'sit', 
                    'SitIdle', 'SitTyping', 'SitThinking', 'SitCoffee', 'SitLookingAtView', 'SitRelaxed', 'SitVibing',
                    'dance', 'vibe_dance', 'VibeDance', 'Dance', 'typing', 'fishing_cast', 'fishing_wait', 'fishing_catch', 
                    'wave', 'Wave', 'bow', 'Bow', 'cheer', 'Celebrate', 'Cheer', 'drink_use',
                    'meditate', 'Meditate', 'zen', 'Zen', 'stretch', 'Stretch', 'coffee', 'Coffee', 'vibing', 'Vibing', 'photo', 'PhotoPose'
                ];
                const safeAnim = typeof anim === 'string' && allowedAnims.includes(anim) ? anim : 'idle';
                const safeHoloTool = typeof holoTool === 'string' && ['NONE', 'TERM', 'CODEX', 'AGY', 'ADE'].includes(holoTool) ? holoTool : null;
                
                const extra = {
                    speedNorm: finite(speedNorm) ? speedNorm : 0,
                    isCycling: packet.isCycling === true,
                    moveSpeed: finite(packet.moveSpeed) ? packet.moveSpeed : undefined,
                    jumpState: ['ANTICIPATION', 'AIRBORNE', 'LANDING'].includes(packet.jumpState)
                        ? packet.jumpState : (safeAnim === 'jump' ? 'AIRBORNE' : 'GROUNDED'),
                    verticalVelocity: finite(packet.verticalVelocity) ? Math.max(-18, Math.min(8, packet.verticalVelocity)) : 0,
                    equippedItem: typeof equippedItem === 'string' ? equippedItem : 'none',
                    isDrinking: Boolean(isDrinking),
                    seatAnchorId: typeof seatAnchorId === 'string' ? seatAnchorId : null,
                    seatSlot: seatSlot === undefined ? 0 : Number.isInteger(seatSlot) ? seatSlot : -1,
                    isFishing: Boolean(isFishing),
                    fishingState: typeof fishingState === 'string' ? fishingState : 'idle',
                    bobberPos: bobberPos && finite(bobberPos.x) && finite(bobberPos.y) && finite(bobberPos.z) ? {
                        x: Number(bobberPos.x.toFixed(3)),
                        y: Number(bobberPos.y.toFixed(3)),
                        z: Number(bobberPos.z.toFixed(3))
                    } : null
                };

                const result = roomManager.updatePlayerMovement(currentUserId, safePosition, safeYaw, safeAnim, safeHoloTool, extra);
                if (result?.success && roomManager.getPlayer(currentUserId)?.isCycling) this.activeFishing.delete(currentUserId);
                if (result && !result.success) {
                    this.telemetry.seatCollisions++;
                    this.sendToClient(ws, {
                        type: 'seat_rejected', reason: result.reason,
                        availableSlot: result.availableSlot,
                        seatAnchorId: extra.seatAnchorId.slice(0, 64), seatSlot: extra.seatSlot,
                        revision: Number.isSafeInteger(packet.seatRevision) ? packet.seatRevision : 0
                    });
                }
                return currentUserId;
            }

            case 'holo_state': {
                if (!currentUserId) return currentUserId;
                const { tool, lines } = packet;
                const safeTool = typeof tool === 'string' && ['NONE', 'TERM', 'CODEX', 'AGY', 'ADE'].includes(tool) ? tool : 'NONE';
                const safeLines = security.getServerMode() !== 'game' && Array.isArray(lines)
                    ? lines.slice(-8).map(l => String(l).slice(0, 80))
                    : [];
                roomManager.updateHoloState(currentUserId, safeTool, safeLines);
                this.broadcastToAll({
                    type: 'holo_update',
                    playerId: currentUserId,
                    tool: safeTool,
                    lines: safeLines
                }, currentUserId);
                return currentUserId;
            }

            case 'presence': {
                if (!currentUserId) return currentUserId;
                if (typeof packet.state === 'string' && ['coding', 'typing', 'building', 'testing', 'coffee', 'away'].includes(packet.state)) {
                    roomManager.updatePresence(currentUserId, packet.state);
                }
                return currentUserId;
            }

            case 'chat': {
                if (!currentUserId) return currentUserId;
                const profile = profileRepo.get(currentUserId);
                if (!profile) return currentUserId;

                const result = chatService.postMessage(profile, packet.text, 'global');
                if (result.success) {
                    this.broadcastToAll({
                        type: 'chat_message',
                        message: result.message
                    });
                } else {
                    this.sendToClient(ws, {
                        type: 'chat_error',
                        error: result.error,
                        retryAfterSec: result.retryAfterSec
                    });
                }
                return currentUserId;
            }

            case 'whisper': {
                if (!currentUserId) return currentUserId;
                const profile = profileRepo.get(currentUserId);
                if (!profile) return currentUserId;

                const targetPlayer = roomManager.findPlayer(packet.recipientId || packet.recipientName);
                if (!targetPlayer) {
                    this.sendToClient(ws, {
                        type: 'chat_error',
                        error: 'recipient_not_found',
                        target: packet.recipientName || packet.recipientId,
                        message: `Player "${packet.recipientName || packet.recipientId}" is not online.`
                    });
                    return currentUserId;
                }

                const recipientName = targetPlayer.displayName || targetPlayer.username;
                const sharePin = packet.sharePin === true;
                if (sharePin && roomManager.getPlayer(currentUserId).worldId !== targetPlayer.worldId) {
                    this.sendToClient(ws, { type: 'chat_error', error: 'different_world', message: 'Meet in the same world to share a pin.' });
                    return currentUserId;
                }
                const result = chatService.postMessage(profile, sharePin ? 'Meet here' : packet.text, 'whisper', targetPlayer.id, recipientName);
                if (result.success) {
                    if (sharePin) {
                        const { x, z } = roomManager.getPlayer(currentUserId).position;
                        result.message.pin = { x, z };
                    }
                    // Send to recipient if not sending to self
                    if (targetPlayer.ws && targetPlayer.ws.readyState === WebSocket.OPEN && targetPlayer.id !== currentUserId) {
                        this.sendToClient(targetPlayer.ws, {
                            type: 'chat_whisper',
                            message: result.message
                        });
                    }
                    // Echo back to sender
                    this.sendToClient(ws, {
                        type: 'chat_whisper',
                        message: result.message
                    });
                } else {
                    this.sendToClient(ws, {
                        type: 'chat_error',
                        error: result.error,
                        retryAfterSec: result.retryAfterSec
                    });
                }
                return currentUserId;
            }

            case 'avatar_update': {
                if (!currentUserId) return currentUserId;
                const profile = profileRepo.get(currentUserId);
                if (profile) {
                    if (typeof packet.presetId === 'string' && /^[a-z0-9_-]{1,64}$/i.test(packet.presetId)) profile.presetId = packet.presetId;
                    if (packet.customColors && typeof packet.customColors === 'object' && !Array.isArray(packet.customColors)) {
                        const colorKeys = ['hair', 'eyes', 'outfit', 'aura'];
                        const colors = Object.fromEntries(colorKeys
                            .filter(key => typeof packet.customColors[key] === 'string' && /^#[0-9a-f]{6}$/i.test(packet.customColors[key]))
                            .map(key => [key, packet.customColors[key]]));
                        if (Object.keys(colors).length) profile.customColors = { ...profile.customColors, ...colors };
                    }
                    // Model URLs are set only by the authenticated, validated upload endpoint.
                    if (packet.customModelUrl !== undefined && packet.customModelUrl === profile.customModelUrl) {
                        profile.customModelUrl = packet.customModelUrl;
                    }
                    profileRepo.save(profile);

                    roomManager.updateProfileInfo(currentUserId, {
                        presetId: profile.presetId,
                        customColors: profile.customColors,
                        customModelUrl: profile.customModelUrl
                    });

                    this.broadcastToAll({
                        type: 'avatar_changed',
                        userId: currentUserId,
                        presetId: profile.presetId,
                        customColors: profile.customColors,
                        customModelUrl: profile.customModelUrl
                    });
                }
                return currentUserId;
            }

            case 'umbrella_sync': {
                if (!currentUserId) return currentUserId;
                const isOpen = Boolean(packet.isOpen) && !roomManager.getPlayer(currentUserId)?.isCycling;
                roomManager.updatePlayerCustom(currentUserId, { isUmbrellaOpen: isOpen });
                this.broadcastToAll({
                    type: 'umbrella_update',
                    playerId: currentUserId,
                    isOpen: isOpen
                }, currentUserId);
                return currentUserId;
            }

            case 'fish_cast': {
                if (!currentUserId) return currentUserId;
                const player = roomManager.getPlayer(currentUserId);
                const { bobberPos, operationId, rodId } = packet;
                if (!economy.isValidOperationId(operationId)) {
                    this.sendToClient(ws, { type: 'fish_cast_ack', success: false, operationId, error: 'invalid_operation_id' });
                    return currentUserId;
                }
                const water = Number.isFinite(bobberPos?.x) && Number.isFinite(bobberPos?.z)
                    ? detectWaterTarget(bobberPos.x, bobberPos.z, player.worldId) : null;
                if (player.isCycling || !water || Math.hypot(bobberPos.x - player.position.x, bobberPos.z - player.position.z) > 8) {
                    this.sendToClient(ws, { type: 'fish_cast_ack', success: false, operationId, error: 'cast_near_water' });
                    return currentUserId;
                }
                const now = Date.now();
                const pending = this.activeFishing.get(currentUserId);
                if (pending?.expiresAt > now && pending.operationId === operationId) {
                    this.sendToClient(ws, { type: 'fish_cast_ack', success: true, operationId, biteAt: pending.biteAt, expiresAt: pending.expiresAt, serverTime: now });
                    return currentUserId;
                }
                const profile = profileRepo.get(currentUserId);
                if (!FISHING_RODS.has(rodId) || !profile?.inventory?.some(item => item?.id === rodId)) {
                    if (authenticatedSession) this.sendToClient(ws, { type: 'fish_cast_ack', success: false, operationId, error: 'fishing_rod_required' });
                    return currentUserId;
                }
                const position = { x: bobberPos.x, y: player.worldId === 'valley' && Number.isFinite(bobberPos.y) ? bobberPos.y : water.waterY, z: bobberPos.z };
                const biteAt = now + (rodId === 'item_golden_rod' ? 4600 : 5500) + Math.round(Math.random() * 3000);
                const expiresAt = biteAt + 7000;
                this.activeFishing.set(currentUserId, { operationId, biteAt, expiresAt, position, biome: water.biome });
                roomManager.updatePlayerCustom(currentUserId, { isFishing: true, fishingState: 'waiting', bobberPos: position });
                this.sendToClient(ws, { type: 'fish_cast_ack', success: true, operationId, biteAt, expiresAt, serverTime: now });
                this.broadcastToAll({ type: 'fish_cast_update', playerId: currentUserId, bobberPos: position }, currentUserId);
                return currentUserId;
            }

            case 'fish_bite': {
                const session = this.activeFishing.get(currentUserId);
                const now = Date.now();
                if (!session || now < session.biteAt - 250 || now >= session.expiresAt || session.biteShown) return currentUserId;
                session.biteShown = true;
                roomManager.updatePlayerCustom(currentUserId, { fishingState: 'bite' });
                this.broadcastToAll({ type: 'fish_bite_update', playerId: currentUserId, bobberPos: session.position }, currentUserId);
                return currentUserId;
            }

            case 'fish_catch': {
                if (!currentUserId || !authenticatedSession) return currentUserId;
                const session = this.activeFishing.get(currentUserId);
                const { operationId } = packet;
                const now = Date.now();
                let result;
                try {
                    result = economy.inventoryAction(currentUserId, operationId, 'fishing_catch', profile => {
                        if (!session || session.operationId !== operationId || now < session.biteAt - 250 || now > session.expiresAt) {
                            return { success: false, error: 'fishing_window_closed' };
                        }
                        const activeReel = packet.activeReel === true && now < session.biteAt + 2600;
                        const fish = rollFishCatch(session.biome, activeReel);
                        const weight = Number((fish.minWeight + Math.random() * (fish.maxWeight - fish.minWeight)).toFixed(1));
                        const item = economy.addItem(profile, {
                            id: fish.id, name: fish.name, vi: fish.vi, icon: fish.icon, type: 'raw_fish',
                            holdable: true, handPose: 'small_can', gripProfile: 'small_can', value: fish.value, weight
                        });
                        if (!item) return { success: false, error: 'inventory_full' };
                        const previous = profile.fishDex?.[fish.id];
                        profile.fishDex = { ...profile.fishDex, [fish.id]: {
                            count: (previous?.count || 0) + 1, maxWeight: Math.max(previous?.maxWeight || 0, weight)
                        } };
                        const xp = grantInventoryXp(currentUserId, profile, Math.round(fish.value * 0.8), 'Zen Fishing');
                        return { success: true, item, fishId: fish.id, fishName: fish.name, rarity: fish.tier, weight, activeReel, xp };
                    }, { requireOperationId: true });
                } catch (error) {
                    if (error.code !== 'profile_store_unavailable') throw error;
                    result = { success: false, operationId, error: error.code };
                }
                this.sendToClient(ws, { type: 'fish_catch_ack', ...result });
                if (!result.success || result.replayed) return currentUserId;
                this.activeFishing.delete(currentUserId);
                roomManager.updatePlayerCustom(currentUserId, { isFishing: false, fishingState: 'idle', bobberPos: null });
                const { fishId, fishName, rarity, weight } = result;
                this.broadcastToAll({ type: 'fish_catch_update', playerId: currentUserId, fishId, fishName, rarity, weight }, currentUserId);
                if (rarity !== 'common') {
                    const player = roomManager.getPlayer(currentUserId);
                    const announcement = '🎣 [' + player.displayName + '] caught a ' + rarity.toUpperCase() + ' ' + fishName + ' (' + weight.toFixed(1) + 'kg)!';
                    const res = chatService.postMessage({ id: 'system', username: 'System', displayName: 'Zen Fishing', level: 99, title: 'Master Angler' }, announcement, 'global');
                    if (res.success) this.broadcastToAll({ type: 'chat_message', message: res.message });
                }
                return currentUserId;
            }

            case 'fish_cancel': {
                if (!economy.isValidOperationId(packet.operationId) || this.activeFishing.get(currentUserId)?.operationId !== packet.operationId || !this.activeFishing.delete(currentUserId)) {
                    return currentUserId;
                }
                roomManager.updatePlayerCustom(currentUserId, { isFishing: false, fishingState: 'idle', bobberPos: null });
                this.broadcastToAll({ type: 'fish_cancel_update', playerId: currentUserId }, currentUserId);
                return currentUserId;
            }

            case 'clink_drinks_req': {
                if (!currentUserId) return currentUserId;
                const targetPlayerId = packet.targetUserId;
                const sender = roomManager.players.get(currentUserId);
                const target = roomManager.players.get(targetPlayerId);

                const now = Date.now();
                if (sender && target && sender !== target && sender.ws === ws &&
                    roomManager.inRange(sender, target) && target.ws?.readyState === WebSocket.OPEN &&
                    Math.hypot(sender.position.x - target.position.x, sender.position.y - target.position.y,
                        sender.position.z - target.position.z) <= 2.8 &&
                    [sender, target].every(p => !p.isDrinking && !p.seatAnchorId &&
                        Object.hasOwn(DRINKS, p.equippedItem) && !(p.clinkUntil > now))) {
                    sender.clinkUntil = target.clinkUntil = now + 1200;
                    const executionTimestamp = now + 150;
                    const payload = {
                        type: 'clink_drinks_event',
                        player1Id: currentUserId,
                        player2Id: targetPlayerId,
                        executionTimestamp
                    };
                    this.sendToClient(sender.ws, payload);
                    this.sendToClient(target.ws, payload);
                } else {
                    this.sendToClient(ws, { type: 'clink_drinks_err' });
                }
                return currentUserId;
            }

            case 'vibe_dance_sync': {
                if (!currentUserId) return currentUserId;
                const isDancing = Boolean(packet.isDancing) && !roomManager.getPlayer(currentUserId)?.isCycling;
                roomManager.updatePlayerCustom(currentUserId, { isDancing: isDancing });
                const serverStartTime = Date.now();
                this.broadcastToAll({
                    type: 'vibe_dance_update',
                    playerId: currentUserId,
                    isDancing: isDancing,
                    serverStartTime: serverStartTime
                }, currentUserId);
                return currentUserId;
            }

            case 'photo_share': {
                if (!currentUserId) return currentUserId;
                // Security limit: valid base64 image data URL under 120KB
                const rawUrl = typeof packet.photoDataUrl === 'string' && packet.photoDataUrl.length < 120 * 1024 ? packet.photoDataUrl : null;
                const mimeMatch = rawUrl && /^data:image\/(png|jpeg|jpg|webp);base64,/i.exec(rawUrl);
                const photoDataUrl = mimeMatch && rawUrl.length > mimeMatch[0].length ? rawUrl : null;
                const caption = typeof packet.caption === 'string' ? packet.caption.slice(0, 100) : 'TeleTerm 3D Snapshot';
                if (photoDataUrl) {
                    this.broadcastToAll({
                        type: 'photo_billboard_update',
                        senderId: currentUserId,
                        photoDataUrl: photoDataUrl,
                        caption: caption,
                        timestamp: Date.now()
                    });
                }
                return currentUserId;
            }

            case 'voice_signal': {
                if (!currentUserId) return currentUserId;
                const { targetId, signal } = packet;
                if (!targetId || !signal) return currentUserId;
                const targetPlayer = roomManager.players.get(targetId);
                if (targetPlayer && roomManager.inRange(roomManager.getPlayer(currentUserId), targetPlayer) && targetPlayer.ws && targetPlayer.ws.readyState === WebSocket.OPEN) {
                    this.sendToClient(targetPlayer.ws, {
                        type: 'voice_signal',
                        senderId: currentUserId,
                        signal: signal
                    });
                }
                return currentUserId;
            }

            case 'voice_state': {
                if (!currentUserId) return currentUserId;
                const muted = Boolean(packet.muted);
                const speaking = Boolean(packet.speaking);
                roomManager.updatePlayerCustom(currentUserId, { voiceMuted: muted, voiceSpeaking: speaking });
                this.broadcastToAll({
                    type: 'voice_state_update',
                    playerId: currentUserId,
                    muted: muted,
                    speaking: speaking
                }, currentUserId);
                return currentUserId;
            }

            case 'cook_start': {
                if (!currentUserId || !authenticatedSession) return currentUserId;
                const { slotIndex, operationId } = packet;
                if (!economy.isValidOperationId(operationId)) {
                    this.sendToClient(ws, { type: 'cook_start_err', operationId, error: 'invalid_operation_id', message: 'Invalid cooking operation.' });
                    return currentUserId;
                }
                const player = roomManager.getPlayer(currentUserId);
                if (player?.worldId !== 'valley') {
                    this.sendToClient(ws, { type: 'cook_start_err', operationId, error: 'wrong_world', message: 'Return to the campfire first.' });
                    return currentUserId;
                }
                if (!isWithinRadius(player.position, OBJECT_ANCHORS.campfire_hearth, RADII.campfire)) {
                    this.sendToClient(ws, { type: 'cook_start_err', operationId, error: 'too_far', message: 'Move closer to the campfire hearth.' });
                    return currentUserId;
                }
                const item = Number.isInteger(slotIndex) ? profileRepo.get(currentUserId)?.inventory?.[slotIndex] : null;
                if (!isRawFish(item)) {
                    this.sendToClient(ws, { type: 'cook_start_err', operationId, error: 'no_raw_fish', message: 'Select a raw fish to roast.' });
                    return currentUserId;
                }
                const now = Date.now();
                const previous = this.activeCookings.get(currentUserId);
                const session = previous?.operationId === operationId && previous.expiresAt > now
                    ? previous : { operationId, startTime: now, expiresAt: now + 90000, slotIndex, item };
                this.activeCookings.set(currentUserId, session);
                this.sendToClient(ws, {
                    type: 'cook_start_ack', operationId, startTime: session.startTime, serverTime: now,
                    fishId: session.item.id, slotIndex: session.slotIndex, targetMinSec: 4, targetMaxSec: 12
                });
                this.broadcastToAll({ type: 'campfire_sizzle_update', playerId: currentUserId, isCooking: true }, currentUserId);
                return currentUserId;
            }

            case 'cook_finish': {
                if (!currentUserId || !authenticatedSession) return currentUserId;
                const session = this.activeCookings.get(currentUserId);
                const now = Date.now();
                const { operationId } = packet;
                let result;
                try {
                    result = economy.inventoryAction(currentUserId, operationId, 'cook_finish', profile => {
                        if (!session || session.operationId !== operationId || session.expiresAt <= now) {
                            return { success: false, error: 'no_active_cooking' };
                        }
                        const { slotIndex } = session;
                        const rawItem = profile.inventory[slotIndex];
                        if (!isDeepStrictEqual(rawItem, session.item)) return { success: false, error: 'fish_slot_changed' };
                        const elapsedSec = (now - session.startTime) / 1000;
                        if (elapsedSec < 4) return { success: true, outcome: 'RAW', item: rawItem, slotIndex, elapsedSec, awardedXp: 0 };
                        const perfect = elapsedSec <= 12;
                        const item = {
                            id: perfect ? 'item_grilled_fish' : 'item_burnt_fish',
                            name: perfect ? 'Campfire Skewered Fish' : 'Burnt Fish',
                            vi: perfect ? 'Cá Nướng Xiên Lửa Trại' : 'Cá Cháy Khét',
                            icon: 'flame', type: 'consumable', holdable: true, handPose: 'small_can',
                            gripProfile: 'small_can', useAnimation: 'DrinkCan', useSound: 'drink_soft',
                            model: perfect ? 'grilled_fish' : 'burnt_fish', slotIndex
                        };
                        economy.removeItem(profile, slotIndex);
                        profile.inventory[slotIndex] = item;
                        const xp = grantInventoryXp(currentUserId, profile, perfect ? 35 : 5, 'Campfire Roasting');
                        return { success: true, outcome: perfect ? 'PERFECT_ROAST' : 'BURNT', elapsedSec, item, slotIndex, awardedXp: xp.awarded, xp };
                    }, { requireOperationId: true });
                } catch (error) {
                    if (error.code !== 'profile_store_unavailable') throw error;
                    result = { success: false, operationId, error: error.code };
                }
                this.sendToClient(ws, { type: result.success ? 'cook_finish_ack' : 'cook_finish_err', ...result });
                if (session && session.operationId === operationId && result.error !== 'profile_store_unavailable') {
                    this.activeCookings.delete(currentUserId);
                    this.broadcastToAll({
                        type: 'campfire_sizzle_update', playerId: currentUserId, isCooking: false, outcome: result.outcome
                    }, currentUserId);
                }
                return currentUserId;
            }

            case 'cook_cancel': {
                if (!economy.isValidOperationId(packet.operationId) || this.activeCookings.get(currentUserId)?.operationId !== packet.operationId || !this.activeCookings.delete(currentUserId)) {
                    return currentUserId;
                }
                this.broadcastToAll({ type: 'campfire_sizzle_update', playerId: currentUserId, isCooking: false }, currentUserId);
                return currentUserId;
            }

            case 'trade_buy':
            case 'trade_sell': {
                if (!currentUserId) return currentUserId;
                const player = roomManager.getPlayer(currentUserId);
                if (player?.worldId !== 'valley') {
                    this.sendToClient(ws, { type: packet.type + '_ack', success: false, error: 'wrong_world', operationId: packet.operationId });
                    return currentUserId;
                }
                if (!economy.isValidOperationId(packet.operationId)) {
                    this.sendToClient(ws, { type: packet.type + '_ack', success: false, error: 'invalid_operation_id', operationId: packet.operationId });
                    return currentUserId;
                }
                // CyberShopSystem is opened globally via hotkey [B] anywhere inside Valley (no physical shop stall).
                const trade = packet.type === 'trade_buy' ? economy.buy : packet.allFish === true ? economy.sellAllFish : economy.sell;
                try {
                    this.sendToClient(ws, { type: packet.type + '_ack', ...trade(currentUserId, packet) });
                } catch (error) {
                    if (error.code !== 'profile_store_unavailable') throw error;
                    this.sendToClient(ws, { type: packet.type + '_ack', success: false, error: error.code, operationId: packet.operationId });
                }
                return currentUserId;
            }

            case 'emote_trigger': {
                if (!currentUserId) return currentUserId;
                const now = Date.now();
                const lastEmote = this.playerEmoteCooldowns.get(currentUserId) || 0;
                if (now - lastEmote < 1500) {
                    this.sendToClient(ws, {
                        type: 'emote_rejected',
                        reason: 'cooldown_active',
                        retryAfterMs: 1500 - (now - lastEmote)
                    });
                    return currentUserId;
                }

                this.playerEmoteCooldowns.set(currentUserId, now);
                const emoteId = String(packet.emoteId || 'wave').slice(0, 32);

                this.broadcastToAll({
                    type: 'emote_broadcast',
                    playerId: currentUserId,
                    emoteId: emoteId,
                    timestamp: now
                });
                return currentUserId;
            }

            case 'boombox_sync_req': {
                if (!currentUserId) return currentUserId;
                this.sendToClient(ws, {
                    type: 'boombox_state',
                    ...this.boomboxState,
                    serverTime: Date.now()
                });
                return currentUserId;
            }

            case 'boombox_interact': {
                if (!currentUserId) return currentUserId;
                const player = roomManager.getPlayer(currentUserId);
                if (player?.worldId !== 'valley') return currentUserId;
                const boomboxPos = this.boomboxState.position || OBJECT_ANCHORS.campfire_party_boombox;
                if (!isWithinRadius(player.position, boomboxPos, RADII.boombox)) return currentUserId;
                const { action, position } = packet;

                if (action === 'play') {
                    this.boomboxState.isPlaying = true;
                    this.boomboxState.trackStartTimestamp = Date.now();
                    this.boomboxState.pauseOffsetMs = 0;
                } else if (action === 'pause') {
                    this.boomboxState.isPlaying = false;
                    this.boomboxState.pauseOffsetMs = Date.now() - this.boomboxState.trackStartTimestamp;
                } else if (action === 'next_track') {
                    const tracks = [
                        { id: 'midnight_sakura', title: 'Midnight Sakura Lo-Fi' },
                        { id: 'autumn_river', title: 'Autumn River Chillhop' },
                        { id: 'cyber_glade', title: 'Cyber Glade Synth Vibe' }
                    ];
                    const curIdx = tracks.findIndex(t => t.id === this.boomboxState.currentTrackId);
                    const nextTrack = tracks[(curIdx + 1) % tracks.length];
                    this.boomboxState.currentTrackId = nextTrack.id;
                    this.boomboxState.currentTrackTitle = nextTrack.title;
                    this.boomboxState.trackStartTimestamp = Date.now();
                    this.boomboxState.pauseOffsetMs = 0;
                    this.boomboxState.isPlaying = true;
                } else if (action === 'deploy') {
                    if (!position || typeof position !== 'object' ||
                        !Number.isFinite(position.x) || !Number.isFinite(position.y) || !Number.isFinite(position.z)) {
                        return currentUserId;
                    }
                    const clamped = clampToWorldBounds(position, 'valley', boomboxPos);
                    if (!isWithinRadius(player.position, clamped, RADII.boombox)) return currentUserId;
                    this.boomboxState.position = clamped;
                } else {
                    return currentUserId;
                }

                this.broadcastToAll({
                    type: 'boombox_state_update',
                    ...this.boomboxState,
                    serverTime: Date.now(),
                    triggeredBy: currentUserId
                });
                return currentUserId;
            }

            case 'time_sync_req': {
                if (!currentUserId) return currentUserId;
                this.sendToClient(ws, { type: 'time_sync', ...clockSnapshot(this.serverGameTime) });
                return currentUserId;
            }

            case 'time_set_req': {
                if (!currentUserId || !authenticatedSession?.isOwner || security.getServerMode() === 'game') return currentUserId;
                if (Number.isFinite(packet.gameTime)) {
                    this.serverGameTime.gameTime = Math.max(0, Math.min(24, packet.gameTime));
                    this.serverGameTime.lastTick = Date.now();
                    this.broadcastToAll({ type: 'time_sync', ...clockSnapshot(this.serverGameTime) });
                }
                return currentUserId;
            }

            case 'pomodoro_sync_req': {
                if (!currentUserId) return currentUserId;
                const remainingSec = Math.max(0, Math.ceil((this.pomodoroSession.endsAt - Date.now()) / 1000));
                this.sendToClient(ws, {
                    type: 'pomodoro_sync',
                    state: this.pomodoroSession.state,
                    endsAt: this.pomodoroSession.endsAt,
                    startedAt: this.pomodoroSession.startedAt,
                    durationSec: this.pomodoroSession.durationSec,
                    remainingSec: this.pomodoroSession.state === 'IDLE' ? 0 : remainingSec,
                    participants: Array.from(this.pomodoroSession.participants),
                    center: this.pomodoroSession.center,
                    radius: this.pomodoroSession.radius,
                    serverTime: Date.now()
                });
                return currentUserId;
            }

            case 'pomodoro_start': {
                if (!currentUserId) return currentUserId;
                const player = roomManager.getPlayer(currentUserId);
                if (this.pomodoroSession.state !== 'IDLE' || !this.isNearPomodoro(player)) return currentUserId;
                const duration = 1500;
                this.pomodoroSession.state = 'FOCUS_ACTIVE';
                this.pomodoroSession.durationSec = duration;
                this.pomodoroSession.startedAt = Date.now();
                this.pomodoroSession.endsAt = Date.now() + duration * 1000;
                this.pomodoroSession.participants.add(currentUserId);
                this.broadcastPomodoroSync();
                return currentUserId;
            }

            case 'pomodoro_join': {
                if (!currentUserId) return currentUserId;
                const player = roomManager.getPlayer(currentUserId);
                if (this.pomodoroSession.state !== 'FOCUS_ACTIVE' || !this.isNearPomodoro(player)) return currentUserId;
                this.pomodoroSession.participants.add(currentUserId);
                this.broadcastPomodoroSync();
                return currentUserId;
            }

            case 'pomodoro_leave': {
                if (!currentUserId) return currentUserId;
                this.pomodoroSession.participants.delete(currentUserId);
                this.broadcastPomodoroSync();
                return currentUserId;
            }

            case 'sky_shrine_sunshine': {
                if (!currentUserId) return currentUserId;
                const player = roomManager.getPlayer(currentUserId);
                if (!player || player.worldId !== 'sky_shrine') return currentUserId;
                const now = Date.now();
                const lastTriggered = this.skyShrineSunshineCooldowns.get(currentUserId) || 0;
                if (now - lastTriggered < 12000) return currentUserId;
                this.skyShrineSunshineCooldowns.set(currentUserId, now);
                const payload = {
                    type: 'sky_shrine_sunshine',
                    playerId: currentUserId,
                    durationMs: 45000,
                    startedAt: now
                };
                for (const peer of roomManager.players.values()) {
                    if (peer.worldId !== 'sky_shrine') continue;
                    this.sendToClient(peer.ws, payload);
                }
                return currentUserId;
            }

            case 'landmark_event': {
                if (!currentUserId) return currentUserId;
                const player = roomManager.getPlayer(currentUserId);
                if (!player) return currentUserId;
                const eventType = typeof packet.eventType === 'string' ? packet.eventType.slice(0, 32) : '';
                const now = Date.now();
                if (!roomManager.takeLandmarkCooldown(currentUserId, 'event', now)) {
                    this.sendToClient(ws, { type: 'landmark_event_rejected', eventType, reason: 'RATE_LIMITED' });
                    return currentUserId;
                }
                const built = roomManager.buildLandmarkEvent(currentUserId, eventType, packet.payload, now);
                if (!built.ok) {
                    this.sendToClient(ws, { type: 'landmark_event_rejected', eventType, reason: built.reason });
                    return currentUserId;
                }
                const message = JSON.stringify({
                    type: 'landmark_event',
                    userId: currentUserId,
                    eventType,
                    worldId: player.worldId,
                    payload: built.payload,
                    ts: now
                });
                // Same-world players inside the visibility radius (sender included so effects play locally).
                for (const peer of roomManager.players.values()) {
                    if (peer.worldId !== player.worldId) continue;
                    if (peer.id !== currentUserId && (peer.ws?.bufferedAmount > 128 * 1024 || !roomManager.inRange(player, peer))) continue;
                    this.sendEncoded(peer.ws, message);
                }
                return currentUserId;
            }

            case 'ema_list': {
                if (!currentUserId) return currentUserId;
                this.sendToClient(ws, { type: 'ema_list', wishes: roomManager.getEmaWishes() });
                return currentUserId;
            }

            case 'pilgrimage_sync': {
                if (!currentUserId) return currentUserId;
                this.sendToClient(ws, { type: 'pilgrimage_state', ...profileRepo.getPilgrimage(currentUserId), result: null });
                return currentUserId;
            }

            case 'pilgrimage_stamp': {
                if (!currentUserId) return currentUserId;
                const player = roomManager.getPlayer(currentUserId);
                if (!player) return currentUserId;
                const landmarkId = typeof packet.landmarkId === 'string' ? packet.landmarkId.slice(0, 32) : '';
                const activityId = typeof packet.activityId === 'string' ? packet.activityId.slice(0, 32) : 'arrive';
                const reject = reason => this.sendToClient(ws, {
                    type: 'pilgrimage_state', ...profileRepo.getPilgrimage(currentUserId),
                    result: { ok: false, landmarkId, activityId, reason }
                });
                if (!roomManager.takeLandmarkCooldown(currentUserId, 'stamp')) return reject('RATE_LIMITED');
                const landmark = getPilgrimageLandmark(landmarkId);
                if (!landmark || !landmark.activities.includes(activityId)) return reject('INVALID_ACTIVITY');
                if (!roomManager.isAtLandmark(player, landmarkId)) return reject('NOT_AT_LANDMARK');
                const body = packet.payload && typeof packet.payload === 'object' && !Array.isArray(packet.payload) ? packet.payload : {};
                const recipeId = activityId === 'herbal_brew' && typeof body.recipeId === 'string' ? body.recipeId.slice(0, 24) : null;
                const fishId = typeof body.fishId === 'string' ? body.fishId.slice(0, 48) : null;
                if (fishId && LANDMARK_FISH[fishId] !== landmarkId) {
                    return reject('INVALID_FISH');
                }
                let result;
                try {
                    result = profileRepo.transaction(() => {
                        const recorded = profileRepo.recordPilgrimage(currentUserId, { landmarkId, activityId, recipeId });
                        if (!recorded.ok) return recorded;
                        if (fishId) {
                            const fish = profileRepo.recordLandmarkFish(currentUserId, fishId);
                            if (fish.ok) recorded.pilgrimage = fish.pilgrimage;
                            recorded.newFish = fish.ok && fish.isNew ? fishId : null;
                        }
                        recorded.xpResult = recorded.xp > 0
                            ? xpService.awardDirectXp(currentUserId, recorded.xp, 'Goshuincho Pilgrimage')
                            : null;
                        return recorded;
                    });
                } catch (error) {
                    logger.error('[RealtimeGateway] Pilgrimage stamp failed:', error.message);
                    return reject('STORE_UNAVAILABLE');
                }
                if (!result.ok) return reject(String(result.reason || 'INVALID_ACTIVITY').toUpperCase());
                const { pilgrimage, xpResult, xp, ...summary } = result;
                this.sendToClient(ws, {
                    type: 'pilgrimage_state',
                    ...pilgrimage,
                    result: {
                        ...summary,
                        xpAwarded: xpResult?.awarded || 0,
                        totalXp: xpResult?.totalXp,
                        level: xpResult?.level,
                        currentLevelXp: xpResult?.currentLevelXp,
                        nextLevelReq: xpResult?.nextLevelReq,
                        leveledUp: Boolean(xpResult?.leveledUp)
                    }
                });
                return currentUserId;
            }

            default:
                return currentUserId;
        }
    }

    broadcastNearby(ownerId, data, excludeUserId = null) {
        const owner = roomManager.getPlayer(ownerId);
        if (!owner) return;
        this.broadcastToAll(data, excludeUserId, owner);
    }

    broadcastWorldSnapshots() {
        if (roomManager.players.size === 0) return;
        const timestamp = Date.now();
        const snapshots = roomManager.getAllPlayerSnapshots();
        // Compare one serialized state per player across all viewers. Each
        // viewer keeps its own baseline because visibility and backpressure differ.
        const states = new Map(snapshots.map(p => [p.id, JSON.stringify(p)]));
        // Assemble only from JSON.stringify output. Each avatar is encoded once
        // per tick, even when every viewer is within range of every other.
        const prefix = `{"type":"world_snapshot","timestamp":${timestamp},"players":[`;
        for (const [userId, player] of roomManager.players) {
            const ws = player.ws;
            if (!ws || ws.readyState !== WebSocket.OPEN) continue;
            if (ws.bufferedAmount > 128 * 1024) {
                ws.fullSnapshotAt = 0;
                continue;
            }
            const nearby = roomManager.getNearbyPlayers(userId, snapshots);
            if (!ws.deltaSnapshots) {
                const encoded = nearby.map(p => states.get(p.id));
                this.sendEncoded(ws, prefix + encoded.join(',') + ']}');
                continue;
            }
            const full = timestamp >= ws.fullSnapshotAt;
            const visible = new Map();
            const players = [];
            for (const p of nearby) {
                const state = states.get(p.id);
                visible.set(p.id, state);
                if (full || ws.visibleStates.get(p.id) !== state) players.push(state);
            }
            const removed = [];
            for (const id of ws.visibleStates.keys()) if (!visible.has(id)) removed.push(id);
            if (!full && !players.length && !removed.length) continue;
            this.sendEncoded(ws, prefix + players.join(',') + `],"full":${full},"removed":${JSON.stringify(removed)}}`);
            ws.visibleStates = visible;
            if (full) ws.fullSnapshotAt = timestamp + 1000;
        }
    }

    broadcastToAll(data, excludeUserId = null, nearbyOwner = null) {
        const payload = JSON.stringify(data);
        const actorId = data.playerId || data.senderId;
        const actor = actorId && roomManager.getPlayer(actorId);
        for (const [userId, player] of roomManager.players.entries()) {
            if (excludeUserId && userId === excludeUserId) continue;
            if (actor && actor.worldId !== player.worldId) continue;
            if (nearbyOwner && (player.ws.bufferedAmount > 128 * 1024 || !roomManager.inRange(player, nearbyOwner))) continue;
            if (player.ws.readyState === WebSocket.OPEN) {
                try {
                    this.telemetry.packetsOut += 1;
                    this.telemetry.bytesOut += payload.length;
                    player.ws.send(payload);
                } catch (e) {}
            }
        }
    }

    isNearPomodoro(player, tolerance = 0) {
        if (!player?.position || player.worldId !== 'valley') return false;
        const { center, radius } = this.pomodoroSession;
        return Math.hypot(player.position.x - center.x, player.position.z - center.z) <= radius + tolerance;
    }

    updatePomodoroSession() {
        if (!this.pomodoroSession || this.pomodoroSession.state === 'IDLE') return;

        const now = Date.now();
        if (this.pomodoroSession.state === 'FOCUS_ACTIVE') {
            // Check early departure: if a participant leaves the cylinder (r > 15m), remove them
            for (const userId of Array.from(this.pomodoroSession.participants)) {
                const player = roomManager.getPlayer(userId);
                if (!this.isNearPomodoro(player, 3)) {
                    this.pomodoroSession.participants.delete(userId);
                    this.broadcastPomodoroSync();
                }
            }

            if (now >= this.pomodoroSession.endsAt) {
                // FOCUS_ACTIVE COMPLETED! Transition to BREAK_ACTIVE
                this.pomodoroSession.state = 'BREAK_ACTIVE';
                this.pomodoroSession.startedAt = now;
                this.pomodoroSession.endsAt = now + this.pomodoroSession.breakDurationSec * 1000;

                // Grant +25% XP multiplier buff to all qualifying participants
                const buffExpiry = now + (30 * 60 * 1000); // 30 mins
                for (const userId of this.pomodoroSession.participants) {
                    const buff = {
                        buffId: 'zen_focus_25',
                        multiplier: 1.25,
                        name: 'Zen Mind Focus (+25% XP)',
                        expiresAt: buffExpiry
                    };
                    try {
                        xpService.addBuff(userId, buff);
                    } catch (error) {
                        logger.error('[RealtimeGateway] Cannot persist focus reward:', error.message);
                        continue;
                    }

                    const clientWs = roomManager.getWs(userId) || roomManager.getPlayer(userId)?.ws;
                    if (clientWs && clientWs.readyState === WebSocket.OPEN) {
                        this.sendToClient(clientWs, {
                            type: 'pomodoro_buff_awarded',
                            buff,
                            message: '🧘 Completed 25m Pomodoro Focus! Gained Zen Mind Buff (+25% XP for 30 mins)'
                        });
                    }
                }

                this.broadcastPomodoroSync();
            }
        } else if (this.pomodoroSession.state === 'BREAK_ACTIVE') {
            if (now >= this.pomodoroSession.endsAt) {
                // Break ended -> IDLE
                this.pomodoroSession.state = 'IDLE';
                this.pomodoroSession.participants.clear();
                this.broadcastPomodoroSync();
            }
        }
    }

    broadcastPomodoroSync() {
        const remainingSec = Math.max(0, Math.ceil((this.pomodoroSession.endsAt - Date.now()) / 1000));
        this.broadcastToAll({
            type: 'pomodoro_sync',
            state: this.pomodoroSession.state,
            endsAt: this.pomodoroSession.endsAt,
            startedAt: this.pomodoroSession.startedAt,
            durationSec: this.pomodoroSession.durationSec,
            remainingSec: this.pomodoroSession.state === 'IDLE' ? 0 : remainingSec,
            participants: Array.from(this.pomodoroSession.participants),
            center: this.pomodoroSession.center,
            radius: this.pomodoroSession.radius,
            serverTime: Date.now()
        });
    }

    removePlayer(userId) {
        this.activeCookings.delete(userId);
        this.activeFishing.delete(userId);
        this.playerEmoteCooldowns.delete(userId);
        this.skyShrineSunshineCooldowns.delete(userId);
        const leftPomodoro = this.pomodoroSession.participants.delete(userId);
        const player = roomManager.removePlayer(userId);
        if (leftPomodoro && this.pomodoroSession.state !== 'IDLE') {
            this.broadcastPomodoroSync();
        }
        if (player) {
            this.broadcastToAll({ type: 'player_leave', id: userId, username: player.username });
        }
        return player;
    }

    sendToClient(ws, data) {
        if (ws && ws.readyState === WebSocket.OPEN) {
            try {
                this.sendEncoded(ws, JSON.stringify(data));
            } catch (e) {}
        }
    }

    sendEncoded(ws, str) {
        if (ws && ws.readyState === WebSocket.OPEN) {
            try {
                this.telemetry.packetsOut += 1;
                this.telemetry.bytesOut += str.length;
                ws.send(str);
            } catch (e) {}
        }
    }

    getTelemetry() {
        const uptimeSec = Math.max(1, (Date.now() - this.telemetry.startedAt) / 1000);
        return {
            ...this.telemetry,
            activePlayers: roomManager.players.size,
            claimedSeats: roomManager.seatLocks.size,
            uptimeSec: Number(uptimeSec.toFixed(1)),
            avgPktInPerSec: Number((this.telemetry.packetsIn / uptimeSec).toFixed(2)),
            avgPktOutPerSec: Number((this.telemetry.packetsOut / uptimeSec).toFixed(2)),
            avgKBSentPerSec: Number((this.telemetry.bytesOut / 1024 / uptimeSec).toFixed(2))
        };
    }

    handleUpgrade(request, socket, head) {
        this.wss.handleUpgrade(request, socket, head, (ws) => {
            this.wss.emit('connection', ws, request);
        });
    }
}

const gateway = new RealtimeGateway();
gateway.SHOP_CATALOG = economy.SHOP_CATALOG;
gateway.FISH_SELL_PRICES = economy.FISH_SELL_PRICES;
module.exports = gateway;
