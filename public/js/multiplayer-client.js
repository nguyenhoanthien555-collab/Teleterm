/**
 * REALTIME MULTIPLAYER CLIENT & REPLICATION ENGINE
 * TeleTerm Living Open World Master Architecture — Sprint 3 (Overnight Release)
 * 
 * Features:
 * - 12 Hz Bidirectional Outbound/Inbound Sync Loop
 * - NTP-Lite Server Clock Synchronization (Smooth Offset & Zero-Drift Server Time)
 * - Hermite Spline Snapshot Interpolation with Derived Velocity & Deadzone (<0.05 m/s)
 * - Complete Remote Avatar Biomechanics via AvatarRetargeter & AvatarFaceRig
 * - Hand Socket Dynamic Replication (Grip Profiles, Palm Alignment, Drinking State)
 * - Synchronized Zen Fishing Replication (Catenary line, floating bobber, bite splash, 3D celebration)
 * - Social Co-Presence: Synchronized Campfire/Onsen Seating, Lockstep Group Dance, Clink Drinks [F]
 * - Multi-tier Distance LOD Culling for physics & DOM nameplates
 */

function escapeHtml(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// Module scratchpads for zero-allocation per-frame kinematics & projection
let scratchpads;

function getScratchpads() {
    return scratchpads ??= {
        headPos: new window.THREE.Vector3(),
        screenCoords: new window.THREE.Vector3(),
        vecA: new window.THREE.Vector3()
    };
}

// Badge transforms use the bottom centre. Reuse bounds across frames so even a
// crowded plaza needs no DOM measurements or forced synchronous layout.
class PeerPlateLayout {
    static shortName(name) {
        const chars = Array.from(name || '');
        return chars.length > 5 ? chars.slice(0, 2).join('') + '…' + chars.slice(-2).join('') : name;
    }
    boxes = [];

    begin(localX, localY, badge) {
        this.count = 0;
        this.local = null;
        if (Number.isFinite(localX) && Number.isFinite(localY)) {
            this.local = this.includeBadge(localX, localY, badge);
        }
    }

    // Already-visible NPCs may overlap one another. Reserve both footprints
    // unconditionally so peers cannot cover the exposed edge of either badge.
    includeBadge(x, y, badge) {
        const scale = badge?.badgeScale;
        return scale && badge.badgeWidth && badge.badgeHeight
            ? this.append(x, y - badge.badgeHeight*(1-scale)/2,
                Math.ceil(badge.badgeWidth*scale/2), Math.ceil(badge.badgeHeight*scale))
            : this.append(x, y, 72, 62);
    }

    reserve(x, y, half, height) {
        for (let i = 0; i < this.count; i++) {
            const box = this.boxes[i];
            if (Math.abs(x - box.x) < half + box.half + 4 &&
                y > box.y - box.height - 4 && y - height < box.y + 4) return null;
        }
        return this.append(x, y, half, height);
    }

    append(x, y, half, height) {
        const box = this.boxes[this.count] ??= {};
        this.count++;
        box.x = x;
        box.y = y;
        box.half = half;
        box.height = height;
        return box;
    }

    place(x, y, width, chat, crowded = false, sharedSeat = false) {
        // Keep a stable order, first shortening a name, then stacking at most
        // three lines before hiding a label too far from its avatar.
        for (let attempt = crowded ? 1 : 0; attempt < (crowded ? 3 : 5); attempt++) {
            const nameOnly = attempt > 0;
            const bottom = y - Math.max(0, attempt - 1) * 28;
            const height = nameOnly ? 24 : 42;
            const half = nameOnly ? 32 : 92;
            if (bottom < 52 + height) continue;
            const left = chat && bottom - height < chat.bottom ? chat.right : 0;
            if (width - left < half * 2 || Math.min(x - left, width - x) < (nameOnly ? 18 : half)) continue;
            const center = Math.min(width - half, Math.max(left + half, x));
            let box = this.reserve(center, bottom, half, height);
            if (!box && sharedSeat && attempt === 1 && this.local) {
                const side = Math.sign(x-this.local.x);
                // Round away from the badge so a fractional projection cannot
                // turn the four-pixel clearance into a collision.
                const shifted = side*Math.ceil(side*this.local.x + this.local.half + half + 4);
                // The voice indicator or active chat badge can widen the local badge mid-frame.
                if (side && Math.abs(shifted-x) <= 68 && shifted >= left+half && shifted <= width-half) {
                    box = this.reserve(shifted,bottom,half,height);
                }
            }
            if (box) {
                box.nameOnly = nameOnly;
                return box;
            }
        }
        return null;
    }
}

// SkeletonUtils creates a separate palette per primitive even for one GLTF skin.
// Reuse it only inside this avatar, when both inverse binds and bone order match.
function shareRemoteSkinPalettes(avatar) {
    const skins = [];
    avatar.traverse(mesh => {
        if (!mesh.isSkinnedMesh) return;
        const skin = mesh.skeleton;
        const previous = skins.find(other => other.bones.length === skin.bones.length &&
            other.bones.every((bone,i) => bone === skin.bones[i]) &&
            (other.boneInverses === skin.boneInverses ||
             other.boneInverses.every((matrix,i) => matrix.equals(skin.boneInverses[i]))));
        if (previous) mesh.skeleton = previous;
        else skins.push(skin);
    });
}

// Remote clones share the master geometry. Only swap the per-mesh reference.
const reducedMeshes = new WeakMap();
let simplifier;
function requestCrowdMesh(source) {
    if (reducedMeshes.has(source)) return;
    reducedMeshes.set(source, source);
    simplifier ??= import('/vendor/three/examples/jsm/libs/meshopt_simplifier.module.js')
        .then(async ({ MeshoptSimplifier: api }) => {
            await api.ready;
            return api.supported ? api : null;
        }).catch(() => null);
    simplifier.then(api => {
        if (!api) return;
        const build = () => {
            try {
                const index = source.index;
                const [indices] = api.simplify(index.array, source.attributes.position.array, 3,
                    Math.floor(index.count / 12) * 3, .01);
                if (!indices.length || indices.length >= index.count) return;
                const low = new window.THREE.BufferGeometry();
                low.attributes = { ...source.attributes };
                low.setIndex(new window.THREE.BufferAttribute(indices, 1));
                low.boundingBox = source.boundingBox;
                low.boundingSphere = source.boundingSphere;
                reducedMeshes.set(source, low);
            } catch (error) {
                console.warn('Keeping full remote mesh', error);
            }
        };
        if (window.requestIdleCallback) window.requestIdleCallback(build, {timeout: 1500});
        else setTimeout(build, 0);
    });
}

function updateCrowdDetail(peer, crowded, distance) {
    const reduce = crowded && distance > (peer.reduced ? 6 : 7);
    if (!reduce && !peer.reduced) return;
    if (!peer.detailParts) {
        peer.detailParts = [];
        peer.avatarMesh.traverse(mesh => {
            const geo = mesh.geometry;
            if (!mesh.isSkinnedMesh || !(geo?.index?.count > 24000) ||
                geo.groups.length || geo.morphAttributes.position || geo.attributes.position.isInterleavedBufferAttribute) return;
            if (!/^Hair001/.test(mesh.name) && !mesh.material.name?.includes('Body_00_SKIN')) return;
            peer.detailParts.push({ mesh, geo });
            requestCrowdMesh(geo);
        });
    }
    peer.reduced = reduce;
    for (const {mesh, geo} of peer.detailParts) mesh.geometry = reduce ? reducedMeshes.get(geo) : geo;
}

class MultiplayerClient {
    plateLayout = new PeerPlateLayout();
    constructor() {
        this.ws = null;
        this.isConnected = false;
        this.worldId = 'valley';
        this.pendingWorldChange = null;
        this.myUserId = null;
        this.myProfile = null;
        this.pendingInventoryActions = new Map();
        this.inventoryOperationSequence = 0;

        // Goshuincho / landmark living-world hooks
        this.onLandmarkEvent = null;   // (detail) => void
        this.onPilgrimageState = null; // (state) => void
        this.onEmaList = null;         // (wishes) => void
        this.pilgrimage = null;
        this.emaWishes = [];
        this._lastLandmarkSendAt = 0;
        this._lastPilgrimageSendAt = 0;

        // Map<userId, RemotePlayerState>
        this.remotePlayers = new Map();
        this.roster = new Map();
        this.chatSeen = new Set();
        this.rttMs = null;
        this.interpolationDelay = 110;
        this.lastSnapshotAt = null;
        this.lastMove = null;

        // Clock synchronization (NTP-lite)
        this.serverTimeOffset = 0;
        this.lastTimeSync = 0;
        this.timeSyncInterval = null;

        // Network loops
        this.sendTickTimer = null;
        this.reconnectTimer = null;
        this.reconnectAttempts = 0;

        // Clink Drinks State
        this.clinkPromptEl = null;
        this.nearbyClinkPeerId = null;
        this._clinkSparks = new Set();

        this.init();
    }

    init() {
        this.setupClinkKeybind();
        this.setupVisibilityListener();
        this.connect();
    }

    setupVisibilityListener() {
        document.addEventListener('visibilitychange', () => {
            if (document.visibilityState === 'visible') {
                this.resetInterpolationBuffers('tab_visible_again');
            }
        });
    }

    resetInterpolationBuffers(reason = '') {
        // Refresh server time offset immediately on tab reactivation
        this.syncServerClock();

        for (const rp of this.remotePlayers.values()) {
            if (rp.snapshotBuffer && rp.snapshotBuffer.length > 0) {
                // Retain only latest authoritative snapshot, drop backlogged queue
                const latest = rp.snapshotBuffer[rp.snapshotBuffer.length - 1];
                rp.snapshotBuffer = [latest];

                // Direct snap to target position & yaw without hyper-speed blend
                if (!rp.seatAnchorId && rp.group) {
                    rp.group.position.copy(latest.position);
                    rp.group.rotation.y = latest.yaw;
                    rp.currentYaw = latest.yaw;
                }
            }
            rp.derivedSpeedNorm = 0.0;
            if (rp.retargeter) {
                rp.retargeter.setAnimation(rp.anim || 'Idle');
            }
        }
    }

    setupClinkKeybind() {
        window.addEventListener('keydown', e => {
            if (e.code !== 'KeyF' || e.defaultPrevented || e.repeat || e.ctrlKey || e.altKey || e.metaKey ||
                e.target?.closest?.('input, textarea, [contenteditable], .xterm, #mmo-chat-container')) return;
            if (this.requestClink()) e.preventDefault();
        });
    }

    nearestClinkPeer() {
        const world = window.openWorld3D;
        const drinks = window.TeleTermDrinks;
        if (!this.isConnected || !world?.player || !drinks ||
            !Object.hasOwn(drinks, world.equippedItemDef?.id) || world.isSitting || world.isDrinkingHolding ||
            world.clinkUntil > performance.now() || !world.canControlPlayer() || world.getGameplayOverlay()) return null;
        let nearest = null;
        let range = 2.8;
        for (const peer of this.remotePlayers.values()) {
            if (!Object.hasOwn(drinks, peer.equippedItem) || peer.isDrinking || peer.seatAnchorId) continue;
            const distance = world.player.position.distanceTo(peer.group.position);
            if (distance <= range) {
                nearest = peer;
                range = distance;
            }
        }
        return nearest;
    }

    requestClink() {
        const peer = this.nearestClinkPeer();
        if (!peer || peer.id !== this.nearbyClinkPeerId || this.nextClink > performance.now()) return false;
        this.nextClink = performance.now() + 1200;
        this.sendClinkDrinks(peer.id);
        return true;
    }

    connect() {
        if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
            return;
        }

        const protocol = location.protocol === 'https:' ? 'wss:' : 'ws:';
        const url = `${protocol}//${location.host}/ws/world`;

        try {
            this.ws = new WebSocket(url);
        } catch (e) {
            this.scheduleReconnect();
            return;
        }

        this.ws.onopen = () => {
            this.isConnected = true;
            this.reconnectAttempts = 0;
            console.log('[Multiplayer] Connected to TeleTerm World Gateway /ws/world!');

            const urlParams = new URLSearchParams(window.location.search);
            const customUser = urlParams.get('user');
            this.send({ type: 'join', customUser, deltaSnapshots: true });
            this.lastMove = null;
            this.lastSnapshotAt = null;
            this.rttMs = null;
            this.interpolationDelay = 110;

            // Clock synchronization
            this.syncServerClock();
            if (this.timeSyncInterval) clearInterval(this.timeSyncInterval);
            this.timeSyncInterval = setInterval(() => this.syncServerClock(), 5000);

            // 12 Hz Outbound sync tick loop
            if (this.sendTickTimer) clearInterval(this.sendTickTimer);
            this.sendTickTimer = setInterval(() => {
                this.sendMovementTick();
            }, 1000 / 12);
        };

        let reportedPacketError = false;
        this.ws.onmessage = (event) => {
            try {
                const packet = JSON.parse(event.data);
                this.handlePacket(packet);
            } catch (error) {
                if (!reportedPacketError) {
                    reportedPacketError = true;
                    // Packet bodies and exception messages may contain private chat.
                    console.warn('[Multiplayer] Failed to process world packet', error instanceof SyntaxError ? 'parse' : 'dispatch');
                }
            }
        };

        this.ws.onclose = async (event) => {
            this.isConnected = false;
            window.zenFishing?.handleDisconnect?.();
            if (this.sendTickTimer) clearInterval(this.sendTickTimer);
            if (this.timeSyncInterval) clearInterval(this.timeSyncInterval);
            this.roster.clear();
            this.clearClinkSparks();
            for (const id of this.remotePlayers.keys()) this.removeRemotePlayer(id);
            if (this.pendingWorldChange) {
                clearTimeout(this.pendingWorldChange.timer);
                this.pendingWorldChange.reject(new Error('Disconnected during world transfer'));
                this.pendingWorldChange = null;
            }
            if (this.worldId !== 'valley') {
                this.worldId = 'valley';
                window.openWorld3D?.kumorin?.recover();
                window.openWorld3D?.portalHub?.recover?.();
            }
            if (event.code === 4409) {
                window.openWorld3D?.onToast?.('This account is active in another tab.', 'info');
                return;
            }

            try {
                const session = await fetch('/api/auth/desktop/session', { credentials: 'same-origin' });
                if (session.status === 401) {
                    const pairingPending = new URLSearchParams(window.location.hash.slice(1)).has('pair');
                    if (!pairingPending) {
                        window.location.assign('/launcher.html?login=1');
                        return;
                    }
                }
            } catch (e) {}
            this.scheduleReconnect();
        };

        this.ws.onerror = () => {
            this.isConnected = false;
        };
    }

    scheduleReconnect() {
        if (this.reconnectTimer) return;
        const baseDelay = Math.min(1000 * (2 ** this.reconnectAttempts), 30000);
        const jitter = Math.round(baseDelay * (Math.random() * 0.2));
        const delay = baseDelay - Math.round(baseDelay * 0.1) + jitter;
        this.reconnectAttempts += 1;
        this.reconnectTimer = setTimeout(() => {
            this.reconnectTimer = null;
            this.connect();
        }, delay);
    }

    send(packet) {
        if (this.ws?.readyState !== WebSocket.OPEN) return false;
        this.ws.send(JSON.stringify(packet));
        return true;
    }

    // ---- Goshuincho (御朱印帳) / landmark living-world network helpers ----
    dispatchTeleTermEvent(name, detail) {
        try {
            if (typeof window.dispatchEvent === 'function' && typeof CustomEvent === 'function') {
                window.dispatchEvent(new CustomEvent(name, { detail }));
            }
        } catch (error) { /* never let a listener break the network loop */ }
    }

    /** Fire a landmark effect (herbal brew, kumihimo comet shower, ema wish, bells, lantern...). Client-throttled at 1200ms. */
    sendLandmarkEvent(eventType, payload = {}) {
        if (typeof eventType !== 'string' || !eventType) return false;
        const now = Date.now();
        if (now - this._lastLandmarkSendAt < 1200) return false;
        const sent = this.send({ type: 'landmark_event', eventType, payload: payload && typeof payload === 'object' ? payload : {} });
        if (sent) this._lastLandmarkSendAt = now;
        return sent;
    }

    /** Ask the server to record a stamp / activity (server verifies location, awards XP once). */
    recordPilgrimageActivity(landmarkId, activityId = 'arrive', payload = {}) {
        if (typeof landmarkId !== 'string' || !landmarkId) return false;
        const now = Date.now();
        if (now - this._lastPilgrimageSendAt < 1200) return false;
        const sent = this.send({
            type: 'pilgrimage_stamp', landmarkId, activityId,
            payload: payload && typeof payload === 'object' ? payload : {}
        });
        if (sent) this._lastPilgrimageSendAt = now;
        return sent;
    }

    requestEmaWishes() {
        return this.send({ type: 'ema_list' });
    }

    requestPilgrimageState() {
        return this.send({ type: 'pilgrimage_sync' });
    }

    handleLandmarkEvent(packet) {
        if (!packet || typeof packet.eventType !== 'string') return;
        const detail = {
            userId: packet.userId, eventType: packet.eventType, worldId: packet.worldId,
            payload: packet.payload || {}, ts: packet.ts,
            isSelf: Boolean(packet.userId && packet.userId === this.myUserId)
        };
        if (detail.eventType === 'ema_wish' && detail.payload.wish) {
            this.emaWishes = [...this.emaWishes, detail.payload.wish].slice(-30);
            window.goshuinchoModal?.setEmaWishes?.(this.emaWishes);
        }
        try { this.onLandmarkEvent?.(detail); } catch (error) { console.warn('[landmark] onLandmarkEvent failed', error); }
        window.openWorld3D?.landmarkActivities?.handleRemoteEvent?.(detail);
        this.dispatchTeleTermEvent('teleterm:landmark-event', detail);
    }

    handleLandmarkRejected(packet) {
        this.dispatchTeleTermEvent('teleterm:landmark-rejected', { eventType: packet.eventType, reason: packet.reason });
    }

    handleEmaList(wishes) {
        this.emaWishes = Array.isArray(wishes) ? wishes.slice(-30) : [];
        window.goshuinchoModal?.setEmaWishes?.(this.emaWishes);
        try { this.onEmaList?.(this.emaWishes); } catch (error) { console.warn('[landmark] onEmaList failed', error); }
        this.dispatchTeleTermEvent('teleterm:ema-list', { wishes: this.emaWishes });
    }

    handlePilgrimageState(state) {
        if (!state) return;
        const { result = null, type, ...snapshot } = state;
        this.pilgrimage = snapshot;
        window.goshuinchoModal?.setState?.(snapshot, result);
        if (result?.xpAwarded > 0 && this.myProfile) {
            Object.assign(this.myProfile, {
                totalXp: result.totalXp ?? this.myProfile.totalXp,
                level: result.level ?? this.myProfile.level,
                currentLevelXp: result.currentLevelXp ?? this.myProfile.currentLevelXp,
                nextLevelReq: result.nextLevelReq ?? this.myProfile.nextLevelReq
            });
            window.xpHud?.updateProgression?.(this.myProfile);
        }
        try { this.onPilgrimageState?.(snapshot, result); } catch (error) { console.warn('[landmark] onPilgrimageState failed', error); }
        this.dispatchTeleTermEvent('teleterm:pilgrimage-state', { state: snapshot, result });
    }

    createInventoryOperationId() {
        return globalThis.crypto?.randomUUID?.() ||
            `${Date.now()}-${++this.inventoryOperationSequence}-${Math.random().toString(36).slice(2)}`;
    }

    sendInventoryAction(packet) {
        const operationId = packet.operationId || this.createInventoryOperationId();
        const request = { ...packet, operationId };
        if (!this.myUserId || !this.send(request)) return null;
        this.pendingInventoryActions.set(operationId, { userId: this.myUserId, request, sentAt: Date.now() });
        return operationId;
    }

    confirmInventoryAction(packet) {
        this.pendingInventoryActions.delete(packet.operationId);
        window.playerInventory?.applyServerInventory(packet);
        if (packet.xp && this.myProfile) {
            Object.assign(this.myProfile, packet.xp);
            window.openWorld3D?.updatePlayerProfile?.(this.myProfile);
            window.xpHud?.updateProgression(this.myProfile);
        }
    }

    syncServerClock() {
        this.send({
            type: 'time_sync',
            clientSendTime: Date.now()
        });
    }

    getSyncedServerTime() {
        return Date.now() + this.serverTimeOffset;
    }

    requestWorldChange(worldId) {
        if (!this.myUserId || !this.isConnected || this.pendingWorldChange ||
            !['valley', 'kumorin', 'ever_after', 'sky_shrine', 'aburaya_bath'].includes(worldId) || worldId === this.worldId) {
            return Promise.reject(new Error('World transfer unavailable'));
        }
        // Flush the final approach before the server checks gate proximity.
        this.sendMovementTick();
        return new Promise((resolve, reject) => {
            if (!this.send({ type: 'world_change', worldId })) {
                reject(new Error('World not connected'));
                return;
            }
            const timer = setTimeout(() => {
                // An unacknowledged transfer may have committed on the server.
                // Rejoin in the Valley rather than guessing the active space.
                this.pendingWorldChange = null;
                this.ws.close(4000, 'World transfer timed out');
                reject(new Error('World transfer timed out'));
            }, 10000);
            this.pendingWorldChange = { worldId, timer, resolve, reject };
        });
    }

    sendMovementTick() {
        if (this.pendingWorldChange) return;
        if (!this.isConnected || !window.openWorld3D || !window.openWorld3D.player) return;

        const ow = window.openWorld3D;
        const player = ow.player;
        const stopped = ow.isSitting || ow.contextLost;
        const speedNorm = stopped ? 0 : (ow.retargeter?.speedNorm ?? 0);
        const isMoving = speedNorm > 0.04;
        const isSprinting = speedNorm > 0.70;

        const activeHolo = window.inworldHologramSystem?.currentTool || 'NONE';

        // Equipped item ID
        const equippedItemDef = ow.currentlyEquippedItemDef || ow.equippedItemDef;
        const equippedItem = equippedItemDef ? equippedItemDef.id : 'none';

        // Is drinking
        const isDrinking = Boolean(ow.isDrinkingHolding);

        // Seating state
        const seatAnchorId = ow.isSitting && ow.currentSeatAnchor ? ow.currentSeatAnchor.id : null;
        const seatSlot = ow.interactionManager?.entitySlotMap.get('player')?.slotIndex ?? 0;

        // Fishing state
        const isFishing = Boolean(ow.zenFishing && ow.zenFishing.state !== 'IDLE');
        const fishingState = ow.zenFishing?.state || 'idle';
        const bobberPos = ow.zenFishing?.bobberPos ? {
            x: Number(ow.zenFishing.bobberPos.x.toFixed(3)),
            y: Number(ow.zenFishing.bobberPos.y.toFixed(3)),
            z: Number(ow.zenFishing.bobberPos.z.toFixed(3))
        } : null;

        // Animation name resolution
        let anim = 'idle';
        if (ow.isSitting && ow.currentSeatAnchor) {
            anim = ow.currentSeatAnchor.defaultAnim || 'SitIdle';
        } else if (ow.contextLost) {
            anim = 'idle';
        } else if (ow.jumpState === 'ANTICIPATION' || ow.jumpState === 'AIRBORNE') {
            anim = 'jump';
        } else if (isMoving) {
            anim = isSprinting ? 'run' : 'walk';
        } else if (activeHolo !== 'NONE' && !equippedItemDef && !ow.playerEmote) {
            anim = 'typing';
        } else {
            anim = ow.retargeter?.currentAnim || 'idle';
        }

        const movement = {
            type: 'move',
            isCycling: Boolean(ow.isCycling),
            seatRevision: ow.seatRevision || 0,
            jumpState: ow.jumpState,
            verticalVelocity: ow.contextLost ? 0 : Number((ow.verticalVelocity || 0).toFixed(2)),
            moveSpeed: stopped ? 0 : Number((ow.locomotion?.speed || 0).toFixed(2)),
            position: {
                x: Number(player.position.x.toFixed(3)),
                y: Number(player.position.y.toFixed(3)),
                z: Number(player.position.z.toFixed(3))
            },
            yaw: Number(player.rotation.y.toFixed(3)),
            anim,
            holoTool: activeHolo,
            speedNorm: Number(speedNorm.toFixed(3)),
            equippedItem,
            isDrinking,
            seatAnchorId,
            seatSlot,
            isFishing,
            fishingState,
            bobberPos
        };
        const encoded = JSON.stringify(movement);
        const now = performance.now();
        // Preserve the last stop packet and one idle heartbeat per second.
        if (this.ws.readyState === WebSocket.OPEN && this.ws.bufferedAmount < 32768 &&
            (this.lastMove !== encoded || now - this.lastMoveAt > 1000)) {
            this.ws.send(encoded);
            this.lastMove = encoded;
            this.lastMoveAt = now;
        }

        if (window.voiceChatManager && typeof window.voiceChatManager.updateSpatialPositions === 'function') {
            window.voiceChatManager.updateSpatialPositions(player.position, player.rotation.y, this.remotePlayers);
        }
    }

    sendFishCast(bobberPos, operationId, rodId) {
        return this.send({
            type: 'fish_cast',
            operationId,
            rodId,
            bobberPos: {
                x: Number(bobberPos.x.toFixed(3)),
                y: Number(bobberPos.y.toFixed(3)),
                z: Number(bobberPos.z.toFixed(3))
            }
        });
    }

    sendFishBite(bobberPos) {
        this.send({
            type: 'fish_bite',
            bobberPos: {
                x: Number(bobberPos.x.toFixed(3)),
                y: Number(bobberPos.y.toFixed(3)),
                z: Number(bobberPos.z.toFixed(3))
            }
        });
    }

    sendFishCatch(operationId, activeReel) {
        return this.sendInventoryAction({ type: 'fish_catch', operationId, activeReel });
    }

    sendFishCancel(operationId) {
        this.send({ type: 'fish_cancel', operationId });
    }

    sendCookStart(slotIndex) {
        const operationId = this.createInventoryOperationId();
        return this.send({
            type: 'cook_start',
            slotIndex,
            operationId
        }) ? operationId : null;
    }

    sendCookFinish(operationId) {
        return this.sendInventoryAction({ type: 'cook_finish', operationId });
    }

    sendCookCancel(operationId) {
        this.send({ type: 'cook_cancel', operationId });
    }

    sendTradeBuy(itemId) {
        return this.sendInventoryAction({
            type: 'trade_buy',
            itemId: String(itemId)
        });
    }

    async sendTradeSell(slotIndex, allFish = false) {
        await window.playerInventory?.inventoryWriteQueue;
        return this.sendInventoryAction({
            type: 'trade_sell',
            slotIndex,
            allFish,
            inventoryRevision: window.playerInventory?.inventoryRevision
        });
    }

    sendEmote(emoteId) {
        this.send({
            type: 'emote_trigger',
            emoteId: String(emoteId),
            timestamp: Date.now()
        });
    }

    sendBoomboxInteract(action, extra = {}) {
        this.send({
            type: 'boombox_interact',
            action,
            ...extra
        });
    }

    sendBoomboxSyncReq() {
        this.send({ type: 'boombox_sync_req' });
    }

    sendClinkDrinks(targetUserId) {
        this.send({
            type: 'clink_drinks_req',
            targetUserId
        });
    }

    sendUmbrella(isOpen) {
        this.send({
            type: 'umbrella_sync',
            isOpen: Boolean(isOpen)
        });
    }

    sendSkyShrineSunshine() {
        return this.send({ type: 'sky_shrine_sunshine' });
    }

    sendChat(text) {
        this.send({ type: 'chat', text });
    }

    sendWhisper(recipientId, text, recipientName = null) {
        this.send({ type: 'whisper', recipientId, recipientName, text });
    }

    sendPresence(state) {
        this.send({ type: 'presence', state });
    }

    sendAvatarUpdate(avatarData) {
        this.send({ type: 'avatar_update', ...avatarData });
    }

    broadcastHoloState(tool, lines) {
        this.send({ type: 'holo_state', tool, lines });
    }

    sendTimeSyncReq() {
        this.send({ type: 'time_sync_req' });
    }

    receiveWorldTime(packet) {
        if (!Number.isFinite(packet?.gameTime)) return;
        // The socket may be ready several seconds before the 3D scene.
        if (!window.dayNightCycleSystem) {
            this.pendingWorldTime = {packet, received:performance.now()};
            return;
        }
        this.pendingWorldTime = null;
        window.dayNightCycleSystem.syncServerTime(packet);
    }

    attachWorldClock(clock) {
        const pending = this.pendingWorldTime;
        this.pendingWorldTime = null;
        if (pending) {
            const {packet,received} = pending;
            const hours = (performance.now()-received)*24/((packet.cycleMinutes || 24)*60000);
            clock.syncServerTime({...packet,gameTime:(packet.gameTime+hours)%24});
        }
        if (this.isConnected) this.sendTimeSyncReq();
    }

    sendTimeSetReq(gameTime) {
        this.send({ type: 'time_set_req', gameTime });
    }

    sendPomodoroStart(durationSec = 1500) {
        this.send({ type: 'pomodoro_start', durationSec });
    }

    sendPomodoroJoin() {
        this.send({ type: 'pomodoro_join' });
    }

    sendPomodoroLeave() {
        this.send({ type: 'pomodoro_leave' });
    }

    sendPomodoroSyncReq() {
        this.send({ type: 'pomodoro_sync_req' });
    }

    receiveChat(message, history = false) {
        if (!window.mmoChat || !message || (message.id && this.chatSeen.has(message.id))) return;
        if (message.id) {
            this.chatSeen.add(message.id);
            if (this.chatSeen.size > 512) this.chatSeen.delete(this.chatSeen.values().next().value);
        }
        window.mmoChat.onIncomingMessage(message, history);
    }

    handlePacket(packet) {
        switch (packet.type) {
            case 'world_changed': {
                const pending = this.pendingWorldChange;
                if (!pending) break;
                clearTimeout(pending.timer);
                this.pendingWorldChange = null;
                if (!packet.success || packet.worldId !== pending.worldId) {
                    pending.reject(new Error(packet.reason || 'World transfer rejected'));
                    break;
                }
                this.worldId = packet.worldId;
                this.lastMove = this.lastSnapshotAt = null;
                this.clearClinkSparks();
                for (const id of this.remotePlayers.keys()) this.removeRemotePlayer(id);
                pending.resolve({ worldId: packet.worldId, position: packet.position });
                break;
            }
            case 'time_sync_ack': {
                const now = Date.now();
                const rtt = now - packet.clientSendTime;
                const serverEstimatedTime = packet.serverReceiveTime + (rtt / 2);
                const measuredOffset = serverEstimatedTime - now;
                // Exponential moving average filter
                if (rtt < 0 || rtt > 2500) break;
                const first = this.rttMs === null;
                this.rttMs = Math.round(first ? rtt : this.rttMs * 0.75 + rtt * 0.25);
                this.serverTimeOffset = Math.round(first ? measuredOffset : this.serverTimeOffset * 0.8 + measuredOffset * 0.2);
                if (first) {
                    // Idle peers may send no further changes after the welcome packet.
                    for (const rp of this.remotePlayers.values()) {
                        const buffer = rp.snapshotBuffer;
                        if (buffer.length > 1) buffer.splice(0, buffer.length - 1);
                    }
                }
                break;
            }

            case 'welcome': {
                this.myProfile = packet.profile;
                this.myUserId = packet.profile?.id || null;
                window.openWorld3D?.updatePlayerProfile?.(this.myProfile);
                if (window.xpHud) window.xpHud.updateProgression(this.myProfile);
                if (packet.profile?.inventory) {
                    window.playerInventory?.applyServerInventory(packet.profile);
                } else if (typeof packet.profile?.teleCoins === 'number') {
                    window.playerInventory?.setTeleCoins(packet.profile.teleCoins);
                }
                for (const [operationId, pending] of this.pendingInventoryActions) {
                    if (pending.userId === this.myUserId && Date.now() - pending.sentAt < 60000) {
                        this.send(pending.request);
                    } else {
                        this.pendingInventoryActions.delete(operationId);
                    }
                }
                if (packet.boomboxState && window.spatialBoomboxManager) {
                    window.spatialBoomboxManager.syncState(packet.boomboxState);
                }

                this.receiveWorldTime(packet.timeSync);
                if (packet.pilgrimage) this.handlePilgrimageState(packet.pilgrimage);
                if (Array.isArray(packet.emaWishes)) this.handleEmaList(packet.emaWishes);

                if (packet.pomodoroSession && window.zenGardenPomodoro) {
                    window.zenGardenPomodoro.syncState(packet.pomodoroSession);
                }

                if (packet.chatHistory && window.mmoChat) {
                    packet.chatHistory.forEach(msg => this.receiveChat(msg, true));
                }

                this.roster.clear();
                for (const peer of packet.roster || packet.players || []) {
                    if (peer.id !== this.myUserId) this.roster.set(peer.id, peer.username);
                }
                if (packet.players) {
                    packet.players.forEach(p => {
                        if (p.id !== this.myUserId) this.updateRemotePlayer(p, packet.timeSync?.serverTime);
                    });
                }
                break;
            }

            case 'player_join': {
                if (packet.player && packet.player.id !== this.myUserId) {
                    this.roster.set(packet.player.id, packet.player.username);
                    // Wait for the first nearby pose instead of showing a player at spawn.
                    if (window.mmoChat) {
                        window.mmoChat.addSystemMessage(`Developer [${packet.player.username}] joined the world!`);
                    }
                }
                break;
            }

            case 'player_leave': {
                this.roster.delete(packet.id);
                this.removeRemotePlayer(packet.id);
                if (window.mmoChat && packet.username) {
                    window.mmoChat.addSystemMessage(`Developer [${packet.username}] left the world.`);
                }
                break;
            }

            case 'seat_rejected': {
                const ow = window.openWorld3D;
                const manager = ow?.interactionManager;
                const claim = manager?.entitySlotMap.get('player');
                if (!ow?.isSitting || ow.currentSeatAnchor?.id !== packet.seatAnchorId ||
                    claim?.anchorId !== packet.seatAnchorId || claim.slotIndex !== packet.seatSlot ||
                    packet.revision !== ow.seatRevision) break;
                const anchor = ow.currentSeatAnchor;
                // The rejection can arrive before the winner's first pose.
                if (packet.reason === 'SEAT_OCCUPIED' && packet.availableSlot !== packet.seatSlot &&
                    Number.isInteger(packet.availableSlot) && ow.seatRevision !== this.retriedSeatRevision &&
                    manager.reserveRemoteSeat(anchor.id, packet.availableSlot, 'player')) {
                    this.retriedSeatRevision = ++ow.seatRevision;
                    ow.alignToSeat(anchor);
                } else {
                    ow.standUp();
                    const isVi = window.TeleTermI18n?.getLanguage?.() === 'vi';
                    const fallback = packet.reason === 'SEAT_TOO_FAR'
                        ? (isVi ? 'Đứng quá xa ghế' : 'Standing too far from seat')
                        : (window.TeleTermI18n?.t('toast_seat_occupied') || 'Seat occupied');
                    ow.onToast?.(fallback, 'info');
                }
                const peer = [...this.remotePlayers.values()].find(p =>
                    p.seatAnchorId === anchor.id && p.seatSlot === packet.seatSlot);
                if (peer) manager.reserveRemoteSeat(anchor.id, packet.seatSlot, peer.id);
                this.sendMovementTick();
                break;
            }

            case 'world_snapshot': {
                if (!Array.isArray(packet.players)) break;
                const now = performance.now();
                const stamp = Number.isFinite(packet.timestamp) ? packet.timestamp : this.getSyncedServerTime();
                if (this.lastSnapshotAt !== null) {
                    const jitter = Math.abs((now - this.lastSnapshotAt) - (stamp - this.lastServerStamp));
                    const target = Math.min(205, 98 + this.rttMs * 0.5 + jitter * 1.5);
                    this.interpolationDelay += (target - this.interpolationDelay) * (target > this.interpolationDelay ? 0.25 : 0.04);
                }
                this.lastSnapshotAt = now;
                this.lastServerStamp = stamp;
                if (packet.full !== false) {
                    const visible = new Set(packet.players.map(p => p.id));
                    for (const id of this.remotePlayers.keys()) if (!visible.has(id)) this.removeRemotePlayer(id);
                }
                for (const id of packet.removed || []) this.removeRemotePlayer(id);
                for (const peer of packet.players) {
                    if (peer.id === this.myUserId) continue;
                    this.roster.set(peer.id, peer.username);
                    this.updateRemotePlayer(peer, stamp);
                }
                break;
            }

            case 'fish_cast_ack': {
                window.zenFishing?.handleServerCast(packet);
                break;
            }

            case 'fish_catch_ack': {
                this.confirmInventoryAction(packet);
                const fishing = window.openWorld3D?.fishingSystem || window.zenFishing;
                if (packet.success) fishing?.recordServerCatch?.(packet);
                window.zenFishing?.handleServerCatch?.(packet);
                break;
            }

            case 'fish_cast_update': {
                const rp = this.remotePlayers.get(packet.playerId);
                if (rp) {
                    rp.isFishing = true;
                    rp.fishingState = 'waiting';
                    if (packet.bobberPos) {
                        rp.bobberPos.set(packet.bobberPos.x, packet.bobberPos.y, packet.bobberPos.z);
                    }
                }
                break;
            }

            case 'fish_bite_update': {
                const rp = this.remotePlayers.get(packet.playerId);
                if (rp) {
                    rp.fishingState = 'bite';
                    if (packet.bobberPos) {
                        rp.bobberPos.set(packet.bobberPos.x, packet.bobberPos.y, packet.bobberPos.z);
                    }
                    this.triggerRemoteWaterSplash(rp.bobberPos.x, rp.bobberPos.y, rp.bobberPos.z);
                }
                break;
            }

            case 'fish_catch_update': {
                const rp = this.remotePlayers.get(packet.playerId);
                if (rp) {
                    rp.isFishing = false;
                    rp.fishingState = 'idle';
                    if (rp.fishingBobber) rp.fishingBobber.visible = false;
                    if (rp.fishingLine) rp.fishingLine.visible = false;
                    if (rp.fishingRipple) rp.fishingRipple.visible = false;
                    this.celebrateRemoteCatch(rp, packet.fish, packet.weight);
                }
                break;
            }

            case 'fish_cancel_update': {
                const rp = this.remotePlayers.get(packet.playerId);
                if (rp) {
                    rp.isFishing = false;
                    rp.fishingState = 'idle';
                    if (rp.fishingBobber) rp.fishingBobber.visible = false;
                    if (rp.fishingLine) rp.fishingLine.visible = false;
                    if (rp.fishingRipple) rp.fishingRipple.visible = false;
                }
                break;
            }

            case 'clink_drinks_event': {
                this.executeClinkAnimation(packet.player1Id, packet.player2Id, packet.executionTimestamp);
                break;
            }

            case 'clink_drinks_err': {
                if (window.openWorld3D?.onToast) {
                    const i18n = window.TeleTermI18n;
                    const isVi = i18n && i18n.getLanguage() === 'vi';
                    window.openWorld3D.onToast(
                        isVi ? 'Không thể cụng ly (quá xa hoặc chưa cầm đồ uống)!' : 'Cannot clink drinks (too far or not holding drinks)!',
                        'warning'
                    );
                }
                break;
            }

            case 'umbrella_update': {
                const rp = this.remotePlayers.get(packet.playerId);
                if (rp) {
                    rp.isUmbrellaOpen = packet.isOpen;
                }
                break;
            }

            case 'holo_update': {
                const rp = this.remotePlayers.get(packet.playerId);
                if (rp && window.inworldHologramSystem) {
                    window.inworldHologramSystem.updateRemotePlayer(packet.playerId, rp.group, packet.tool, packet.lines);
                }
                break;
            }

            case 'chat_message':
            case 'chat_whisper': {
                if (packet.message && window.mmoChat) {
                    this.receiveChat(packet.message);
                }
                break;
            }

            case 'chat_error': {
                if (window.mmoChat) {
                    const msg = packet.message || (packet.error === 'recipient_not_found' ? `Player "${packet.target || 'unknown'}" is not online.` : `Chat error: ${packet.error}`);
                    window.mmoChat.addSystemMessage(msg);
                }
                break;
            }

            case 'level_up_event': {
                if (packet.userId === this.myUserId) {
                    if (window.xpHud) window.xpHud.showLevelUpCelebration(packet.newLevel, packet.title);
                } else {
                    if (window.mmoChat) {
                        window.mmoChat.addSystemMessage(`🎉 Congratulations to ${packet.username} for reaching Lv.${packet.newLevel} — [${packet.title}]!`);
                    }
                }
                break;
            }

            case 'avatar_changed': {
                const rp = this.remotePlayers.get(packet.userId);
                if (rp) {
                    rp.customColors = packet.customColors;
                    rp.presetId = packet.presetId;
                    window.openWorld3D?.applyAvatarAppearance(rp.avatarMesh, rp.presetId);
                }
                break;
            }

            case 'voice_signal': {
                if (window.voiceChatManager && packet.senderId && packet.signal) {
                    window.voiceChatManager.handleIncomingSignal(packet.senderId, packet.signal);
                }
                break;
            }

            case 'voice_state_update': {
                if (window.voiceChatManager) {
                    window.voiceChatManager.handleVoiceStateUpdate(packet.playerId, packet.muted, packet.speaking);
                }
                break;
            }

            case 'cook_start_ack': {
                if (window.campfireCookingSystem) {
                    window.campfireCookingSystem.handleServerCookStart(packet);
                }
                break;
            }

            case 'cook_start_err': {
                if (window.campfireCookingSystem) {
                    window.campfireCookingSystem.handleServerCookError(packet);
                }
                break;
            }

            case 'cook_finish_ack': {
                this.confirmInventoryAction(packet);
                window.campfireCookingSystem?.handleServerCookFinish(packet);
                break;
            }

            case 'cook_finish_err': {
                this.confirmInventoryAction(packet);
                if (window.campfireCookingSystem) {
                    window.campfireCookingSystem.handleServerCookError(packet);
                }
                break;
            }

            case 'trade_buy_ack': {
                this.confirmInventoryAction(packet);
                window.cyberShopSystem?.handleBuyAck(packet);
                break;
            }

            case 'trade_sell_ack': {
                this.confirmInventoryAction(packet);
                window.cyberShopSystem?.handleSellAck(packet);
                break;
            }

            case 'campfire_sizzle_update': {
                if (window.openWorld3D && window.openWorld3D.campfireSocialSystem) {
                    window.openWorld3D.campfireSocialSystem.handleRemoteCooking(packet);
                }
                break;
            }

            case 'emote_broadcast': {
                const { playerId, emoteId } = packet;
                if (playerId === this.myUserId) break;
                this.remotePlayers.get(playerId)?.retargeter?.setAnimation(emoteId);
                break;
            }

            case 'emote_rejected': {
                if (window.openWorld3D?.onToast) {
                    window.openWorld3D.onToast('Emote is on cooldown! (1.5s)', 'warning');
                }
                break;
            }

            case 'boombox_state':
            case 'boombox_state_update': {
                if (window.spatialBoomboxManager) {
                    window.spatialBoomboxManager.syncState(packet);
                }
                break;
            }

            case 'time_sync': {
                this.receiveWorldTime(packet);
                break;
            }

            case 'pomodoro_sync': {
                if (window.zenGardenPomodoro) {
                    window.zenGardenPomodoro.syncState(packet);
                }
                break;
            }

            case 'pomodoro_buff_awarded': {
                if (window.zenGardenPomodoro) {
                    window.zenGardenPomodoro.onBuffAwarded(packet);
                }
                break;
            }

            case 'sky_shrine_sunshine': {
                window.openWorld3D?.portalHub?.onRemoteSunshine?.(packet);
                break;
            }

            case 'landmark_event': {
                this.handleLandmarkEvent(packet);
                break;
            }

            case 'landmark_event_rejected': {
                this.handleLandmarkRejected(packet);
                break;
            }

            case 'ema_list': {
                this.handleEmaList(packet.wishes);
                break;
            }

            case 'pilgrimage_state': {
                this.handlePilgrimageState(packet);
                break;
            }

        }
    }

    spawnRemotePlayer(playerData) {
        if (this.remotePlayers.has(playerData.id)) return;
        if (!window.openWorld3D || !window.openWorld3D.scene) return;

        const THREE = window.THREE;
        const group = new THREE.Group();
        group.name = `remote_player_${playerData.id}`;

        // 1. Avatar Model & Rig
        let avatarMesh;
        let isClonedMaster = false;
        const master = window.openWorld3D?.characterMeshMaster || (window.openWorld3D?.playerMesh?.userData?.isAvatar ? window.openWorld3D.playerMesh : null);
        if (master) {
            avatarMesh = window.openWorld3D.cloneAnimeModelSafely(master);
            shareRemoteSkinPalettes(avatarMesh);
            window.openWorld3D.applyAvatarAppearance(avatarMesh, playerData.presetId);
            isClonedMaster = true;
        } else {
            const bodyGeo = new THREE.CylinderGeometry(0.24, 0.28, 1.45, 16);
            const headGeo = new THREE.SphereGeometry(0.22, 16, 16);
            const mat = new THREE.MeshStandardMaterial({
                color: playerData.customColors?.outfit || 0x38bdf8,
                roughness: 0.4
            });
            avatarMesh = new THREE.Mesh(bodyGeo, mat);
            avatarMesh.position.y = 0.72;
            const head = new THREE.Mesh(headGeo, mat);
            head.position.y = 0.95;
            avatarMesh.add(head);
        }

        group.add(avatarMesh);

        // 2. AvatarRetargeter & FaceRig (Full Procedural Gait & Expressions)
        let retargeter = null;
        let faceRig = null;
        if (window.AvatarRetargeter && avatarMesh && isClonedMaster) {
            try {
                retargeter = new window.AvatarRetargeter(avatarMesh, { defaultAnim: 'Idle', remote:true });
                faceRig = retargeter.faceRig;
            } catch (err) {
                console.warn('[Multiplayer] Remote avatar retargeter setup error:', err);
            }
        }

        // 3. Presence Ring below avatar
        const ringGeo = new THREE.RingGeometry(0.45, 0.65, 32);
        ringGeo.rotateX(-Math.PI / 2);
        const ringMat = new THREE.MeshBasicMaterial({
            color: 0x00f0ff,
            forceSinglePass: true,
            side: THREE.DoubleSide,
            transparent: true,
            opacity: 0.6
        });
        const ring = new THREE.Mesh(ringGeo, ringMat);
        ring.position.y = 0.04;
        group.add(ring);

        // 4. Remote Fishing Kit (Catenary line, Float bobber, Water ripple)
        const fishingBobber = this.buildRemoteBobberMesh();
        fishingBobber.visible = false;
        window.openWorld3D.scene.add(fishingBobber);

        const fishingRipple = this.buildRemoteRippleMesh();
        fishingRipple.visible = false;
        window.openWorld3D.scene.add(fishingRipple);

        const linePointsCount = 14;
        const linePositions = new Float32Array(linePointsCount * 3);
        const lineGeo = new THREE.BufferGeometry();
        lineGeo.setAttribute('position', new THREE.BufferAttribute(linePositions, 3));
        lineGeo.attributes.position.setUsage(THREE.DynamicDrawUsage);
        const lineMat = new THREE.LineBasicMaterial({
            color: 0x38bdf8,
            transparent: true,
            opacity: 0.72
        });
        const fishingLine = new THREE.Line(lineGeo, lineMat);
        fishingLine.frustumCulled = false;
        fishingLine.visible = false;
        window.openWorld3D.scene.add(fishingLine);

        // 5. Initial Transforms
        const startX = playerData.position?.x || 0;
        const startY = playerData.position?.y || 0.05;
        const startZ = playerData.position?.z || 0;
        group.position.set(startX, startY, startZ);
        group.rotation.y = playerData.yaw || 0;

        window.openWorld3D.scene.add(group);

        // 6. Nameplate DOM element (Frameless Diegetic Anime Typography matching OverheadUiSystem)
        const playerLevel = Number(playerData.level) || 1;
        const motifSvg = window.openWorld3D?.overheadUi?.getRankMotifForLevel?.(playerLevel, 11)
            || `<svg width="11" height="11" viewBox="0 0 16 16" fill="none" style="flex-shrink:0;filter:drop-shadow(0 1px 2px rgba(8,14,12,0.92));"><circle cx="8" cy="8" r="3.5" fill="#f6deb0" fill-opacity="0.95"/><circle cx="8" cy="8" r="6" stroke="#f6deb0" stroke-width="1.2" stroke-opacity="0.65"/></svg>`;
        const rawTitle = String(playerData.title || 'Novice').trim();
        const shortTitle = rawTitle.length > 22 && rawTitle.includes(' & ')
            ? rawTitle.split(' & ')[0].trim()
            : (rawTitle.length > 24 ? rawTitle.slice(0, 23).trimEnd() + '…' : rawTitle);
        const nameplate = document.createElement('div');
        nameplate.className = 'remote-player-nameplate lod-near';
        nameplate.title = playerData.username;
        nameplate.style.display = 'none';
        nameplate.innerHTML = `
            <div class="nameplate-meta">
                <span class="nameplate-rank-icon" aria-hidden="true">${motifSvg}</span>
                <span class="nameplate-title">${escapeHtml(shortTitle)}</span>
                <span class="nameplate-sep" aria-hidden="true">·</span>
                <span class="nameplate-lvl">Lv.${playerLevel}</span>
            </div>
            <div class="nameplate-main">
                <span class="nameplate-mid-icon" aria-hidden="true">${motifSvg}</span>
                <span class="nameplate-name full-name">${escapeHtml(playerData.username)}</span>
                <span class="nameplate-name short-name">${escapeHtml(PeerPlateLayout.shortName(playerData.username))}</span>
            </div>
            <div class="nameplate-hairline" aria-hidden="true"></div>
        `;
        document.body.appendChild(nameplate);

        const rp = {
            id: playerData.id,
            group,
            avatarMesh,
            fallbackAvatar: !isClonedMaster,
            retargeter,
            faceRig,
            nameplate,
            username: playerData.username,
            level: playerData.level || 1,
            title: playerData.title || 'Script Novice',
            customColors: playerData.customColors,
            presetId: playerData.presetId,

            // Interpolation Buffer
            // updateRemotePlayer appends the first server-stamped pose.
            snapshotBuffer: [],
            targetPos: group.position.clone(),
            targetYaw: group.rotation.y,
            currentYaw: group.rotation.y,
            derivedSpeedNorm: 0,
            anim: playerData.anim || 'idle',

            // Handheld item state
            equippedItem: playerData.equippedItem || 'none',
            handheldItemMesh: null,
            isDrinking: Boolean(playerData.isDrinking),

            ring,
            seatAnchorId: null,
            seatSlot: 0,

            // Fishing state
            isFishing: Boolean(playerData.isFishing),
            fishingState: playerData.fishingState || 'idle',
            bobberPos: playerData.bobberPos ? new THREE.Vector3(playerData.bobberPos.x, playerData.bobberPos.y, playerData.bobberPos.z) : new THREE.Vector3(startX, 0.45, startZ),
            fishingBobber,
            fishingRipple,
            fishingLine,
            linePositions,
            lineGeometry: lineGeo,
            linePointsCount,

            // Clinking state
            isClinking: false,
            clinkTimer: 0
        };

        this.remotePlayers.set(playerData.id, rp);

        // Synchronize initial equipped item
        if (rp.equippedItem && rp.equippedItem !== 'none') {
            this.updateRemotePlayerItem(rp, rp.equippedItem);
        }
    }

    onMasterMeshLoaded(masterMesh) {
        if (!masterMesh || !window.THREE) return;
        for (const rp of this.remotePlayers.values()) {
            if (rp.fallbackAvatar && rp.group) {
                const newAvatarMesh = window.openWorld3D.cloneAnimeModelSafely(masterMesh);
                shareRemoteSkinPalettes(newAvatarMesh);
                window.openWorld3D.applyAvatarAppearance(newAvatarMesh, rp.presetId);
                this.disposeRemoteAvatar(rp);
                rp.group.add(newAvatarMesh);
                rp.avatarMesh = newAvatarMesh;
                rp.fallbackAvatar = false;

                if (window.AvatarRetargeter) {
                    try {
                        rp.retargeter = new window.AvatarRetargeter(newAvatarMesh, { defaultAnim: rp.anim || 'Idle', remote:true });
                        rp.faceRig = rp.retargeter.faceRig;
                        if (rp.seatAnchorId) rp.retargeter.setSeatConfig(window.openWorld3D.interactionManager.getAnchor(rp.seatAnchorId));
                    } catch (e) {
                        console.warn('[Multiplayer] Failed to attach AvatarRetargeter on loaded master mesh:', e);
                    }
                }

                if (rp.equippedItem && rp.equippedItem !== 'none') {
                    this.updateRemotePlayerItem(rp, rp.equippedItem);
                }
            }
        }
    }

    buildRemoteBobberMesh() {
        const THREE = window.THREE;
        const bGroup = new THREE.Group();
        bGroup.name = 'RemoteFishingBobber';

        const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 });
        const redMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.3 });

        const bottom = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), whiteMat);
        bGroup.add(bottom);

        const top = new THREE.Mesh(new THREE.SphereGeometry(0.065, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), redMat);
        bGroup.add(top);

        const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.008, 0.14, 8), redMat);
        antenna.position.y = 0.07;
        bGroup.add(antenna);

        return bGroup;
    }

    buildRemoteRippleMesh() {
        const THREE = window.THREE;
        const geo = new THREE.RingGeometry(0.08, 0.32, 24);
        geo.rotateX(-Math.PI / 2);
        const mat = new THREE.MeshBasicMaterial({
            color: 0xbae6fd,
            transparent: true,
            opacity: 0.65,
            side: THREE.DoubleSide,
            depthWrite: false
        });
        return new THREE.Mesh(geo, mat);
    }

    applyRemoteSeat(rp, id, index = 0) {
        const manager = window.openWorld3D?.interactionManager;
        if (!manager) return;
        const anchor = manager.getAnchor(id);
        if (rp.seatAnchorId && (rp.seatAnchorId !== id || rp.seatSlot !== index)) {
            manager.releaseAnchor(rp.seatAnchorId, rp.id);
            rp.seatAnchorId = null;
            rp.retargeter?.setSeatConfig(null);
        }
        if (anchor?.type !== 'seat') return;
        manager.reserveRemoteSeat(id, index, rp.id);
        rp.seatAnchorId = id;
        rp.seatSlot = index;
        const slot = manager.computeSlotPosition(anchor, index);
        rp.group.position.set(slot.x, slot.y, slot.z);
        rp.group.rotation.y = rp.currentYaw = slot.rotationY;
        rp.retargeter?.setSeatConfig(anchor);
    }

    updateRemotePlayer(playerData, stamp) {
        let rp = this.remotePlayers.get(playerData.id);
        if (!rp) {
            this.spawnRemotePlayer(playerData);
            rp = this.remotePlayers.get(playerData.id);
            if (!rp) return;
        }

        const THREE = window.THREE;
        const now = stamp ?? this.getSyncedServerTime();

        const newPos = playerData.position
            ? new THREE.Vector3(playerData.position.x, playerData.position.y, playerData.position.z)
            : rp.targetPos.clone();

        const newSnap = {
            time: now,
            moveSpeed: playerData.moveSpeed,
            isCycling: playerData.isCycling === true && !playerData.seatAnchorId,
            jumpState: playerData.jumpState || 'GROUNDED',
            verticalVelocity: playerData.verticalVelocity || 0,
            seatSlot: playerData.seatSlot ?? 0,
            position: newPos,
            yaw: typeof playerData.yaw === 'number' ? playerData.yaw : rp.targetYaw,
            speedNorm: typeof playerData.speedNorm === 'number' ? playerData.speedNorm : 0,
            anim: playerData.anim || 'idle',
            equippedItem: playerData.equippedItem || 'none',
            isDrinking: Boolean(playerData.isDrinking),
            seatAnchorId: playerData.seatAnchorId || null,
            isFishing: Boolean(playerData.isFishing),
            fishingState: playerData.fishingState || 'idle',
            bobberPos: playerData.bobberPos ? new THREE.Vector3(playerData.bobberPos.x, playerData.bobberPos.y, playerData.bobberPos.z) : null
        };

        const buffer = rp.snapshotBuffer;
        const previous = buffer[buffer.length - 1];
        const changedSeat = rp.seatAnchorId !== newSnap.seatAnchorId || rp.seatSlot !== newSnap.seatSlot;
        if (!previous || changedSeat || previous.isCycling !== newSnap.isCycling || now <= previous.time || newPos.distanceToSquared(previous.position) > 9) {
            // Never sweep across the landscape during a warp or seat transition.
            buffer.length = 0;
            rp.group.position.copy(newPos);
            rp.group.rotation.y = rp.currentYaw = newSnap.yaw;
        } else if (now - previous.time > 250) {
            // Resume after idle over one tick instead of the entire quiet period.
            buffer.length = 0;
            buffer.push({ ...previous, time: now - 1000 / 12 });
        }
        buffer.push(newSnap);
        if (buffer.length > 8) buffer.shift();
        rp.targetPos.copy(newSnap.position);
        rp.targetYaw = newSnap.yaw;
        rp.anim = newSnap.anim;
        rp.isCycling = newSnap.isCycling;
        if (changedSeat || newSnap.seatAnchorId) this.applyRemoteSeat(rp, newSnap.seatAnchorId, newSnap.seatSlot);
        if (!newSnap.seatAnchorId) rp.seatSlot = 0;

        // Update item equipment if changed
        if (newSnap.equippedItem !== rp.equippedItem) {
            rp.equippedItem = newSnap.equippedItem;
            this.updateRemotePlayerItem(rp, rp.equippedItem);
        }

        rp.isDrinking = newSnap.isDrinking;

        // Update fishing state
        rp.fishingState = newSnap.fishingState;
        // Only the render loop has both the animated rod tip and bobber coordinates.
        rp.isFishing = newSnap.isFishing;

        if (newSnap.bobberPos) {
            rp.bobberPos.copy(newSnap.bobberPos);
        }

        // Hologram update
        if (window.inworldHologramSystem && playerData.activeTool !== undefined) {
            window.inworldHologramSystem.updateRemotePlayer(
                playerData.id,
                rp.group,
                playerData.activeTool,
                playerData.snippetLines
            );
        }
    }

    updateRemotePlayerItem(rp, itemId) {
        const item = window.ITEM_REGISTRY?.[itemId];
        window.openWorld3D?.setHandheldItem(rp, item?.holdable ? item : null);
    }

    disposeRemoteAvatar(rp) {
        rp.crowdParts = null;
        rp.detailParts = null;
        rp.reduced = false;
        if (rp.retargeter) window.openWorld3D?.updateCycleRig?.(rp, rp.group, rp.retargeter, false, 0, 0);
        if (rp.handheldItemMesh) this.updateRemotePlayerItem(rp, null);
        rp.group.remove(rp.avatarMesh);
        rp.avatarMesh.traverse(child => {
            if (!child.isMesh) return;
            // Only the fallback owns geometry. Avatar clones share it with the master.
            if (rp.fallbackAvatar) child.geometry.dispose();
            child.skeleton?.dispose();
            if (Array.isArray(child.material)) child.material.forEach(material => material.dispose());
            else child.material?.dispose();
        });
    }

    removeRemotePlayer(userId) {
        const rp = this.remotePlayers.get(userId);
        if (rp) {
            if (window.openWorld3D && window.openWorld3D.scene) {
                if (rp.seatAnchorId) window.openWorld3D.interactionManager?.releaseAnchor(rp.seatAnchorId, userId);
                window.openWorld3D.scene.remove(rp.group);
                rp.ring.geometry.dispose();
                rp.ring.material.dispose();
                this.disposeRemoteAvatar(rp);
                if (rp.fishingBobber) {
                    window.openWorld3D.scene.remove(rp.fishingBobber);
                    rp.fishingBobber.traverse(c => {
                        if (c.geometry) c.geometry.dispose();
                        if (c.material) c.material.dispose();
                    });
                }
                if (rp.fishingRipple) {
                    window.openWorld3D.scene.remove(rp.fishingRipple);
                    if (rp.fishingRipple.geometry) rp.fishingRipple.geometry.dispose();
                    if (rp.fishingRipple.material) rp.fishingRipple.material.dispose();
                }
                if (rp.fishingLine) {
                    window.openWorld3D.scene.remove(rp.fishingLine);
                    if (rp.lineGeometry) rp.lineGeometry.dispose();
                    if (rp.fishingLine.material) rp.fishingLine.material.dispose();
                }
            }
            if (rp.nameplate) rp.nameplate.remove();
            if (window.inworldHologramSystem) {
                window.inworldHologramSystem.removeRemotePlayer(userId);
            }
            if (window.voiceChatManager) {
                window.voiceChatManager.disconnectPeer(userId);
            }
            this.remotePlayers.delete(userId);
        }
    }

    executeClinkAnimation(player1Id, player2Id, syncTimestamp) {
        const now = this.getSyncedServerTime();
        const delay = Math.max(0, syncTimestamp - now);
        const world = window.openWorld3D;
        const partnerId = player1Id === this.myUserId ? player2Id : player1Id;
        if (!world?.player || !this.remotePlayers.has(partnerId)) return;
        world.clinkPartnerId = partnerId;
        world.clinkUntil = performance.now() + delay + 750;

        setTimeout(() => {
            if (world.clinkPartnerId !== partnerId || !this.remotePlayers.has(partnerId)) return;

            const p1 = this.remotePlayers.get(player1Id);
            const p2 = this.remotePlayers.get(player2Id);

            if (p1) {
                p1.isClinking = true;
                p1.clinkTimer = 0.75;
            }
            if (p2) {
                p2.isClinking = true;
                p2.clinkTimer = 0.75;
            }

            // Local player celebration
            const isMeP1 = player1Id === this.myUserId;
            const isMeP2 = player2Id === this.myUserId;
            if (isMeP1 || isMeP2) {
                const partnerName = isMeP1 ? (p2?.username || 'Friend') : (p1?.username || 'Friend');
                const i18n = window.TeleTermI18n;
                const isVi = i18n && i18n.getLanguage() === 'vi';
                if (window.openWorld3D?.onToast) {
                    window.openWorld3D.onToast(
                        isVi ? `🍻 Cụng ly thành công cùng ${partnerName}!` : `🍻 Cheers with ${partnerName}!`,
                        'success'
                    );
                }
            }

            // Let both players turn and raise their cups before the impact.
        }, delay);
        setTimeout(() => {
            const partner = this.remotePlayers.get(partnerId);
            if (!partner || world.clinkPartnerId !== partnerId || !world.player) return;
            this.playClinkSound();
            const pos1 = world.player.position;
            const pos2 = partner.group.position;
            if (pos1 && pos2) {
                const midX = (pos1.x + pos2.x) * 0.5;
                const midY = ((pos1.y || 0) + (pos2.y || 0)) * 0.5 + 1.15;
                const midZ = (pos1.z + pos2.z) * 0.5;
                this.spawnClinkSparks(midX, midY, midZ);
            }
        }, delay + 375);
    }

    playClinkSound() {
        try {
            const ctx = window.getSharedAudioContext ? window.getSharedAudioContext() : (window.audioContextManager?.getContext() || (window.AudioContext ? new window.AudioContext() : null));
            if (!ctx) return;
            if (ctx.state === 'suspended') ctx.resume().catch(() => {});
            const now = ctx.currentTime;
            [2400, 3600, 4800].forEach((freq, idx) => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(freq, now);
                gain.gain.setValueAtTime(0.12 / (idx + 1), now);
                gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.65);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(now);
                osc.stop(now + 0.65);
            });
        } catch (e) {}
    }

    spawnClinkSparks(x, y, z) {
        if (!window.openWorld3D || !window.openWorld3D.scene || !window.THREE) return;
        const THREE = window.THREE;
        const pCount = 18;
        const geo = new THREE.BufferGeometry();
        const positions = new Float32Array(pCount * 3);
        const velocities = [];

        for (let i = 0; i < pCount; i++) {
            positions[i * 3 + 0] = x;
            positions[i * 3 + 1] = y;
            positions[i * 3 + 2] = z;
            const angle = Math.random() * Math.PI * 2;
            const speed = 0.6 + Math.random() * 1.4;
            velocities.push({
                x: Math.cos(angle) * speed,
                y: 0.8 + Math.random() * 1.2,
                z: Math.sin(angle) * speed,
                life: 0.65
            });
        }

        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        const mat = new THREE.PointsMaterial({
            color: 0xfef08a,
            size: 0.14,
            transparent: true,
            opacity: 0.9,
            depthWrite: false
        });

        const p = new THREE.Points(geo, mat);
        const scene = window.openWorld3D.scene;
        scene.add(p);

        const entry = { interval: null, points: p, geo, mat, scene };
        this._clinkSparks.add(entry);
        const cleanup = () => {
            if (!this._clinkSparks.delete(entry)) return;
            if (entry.interval) clearInterval(entry.interval);
            entry.scene?.remove(entry.points);
            entry.geo?.dispose();
            entry.mat?.dispose();
        };

        let elapsed = 0;
        entry.interval = setInterval(() => {
            elapsed += 0.033;
            const posAttr = p.geometry.attributes.position;
            let alive = false;
            for (let i = 0; i < pCount; i++) {
                if (velocities[i].life > 0) {
                    alive = true;
                    velocities[i].life -= 0.033;
                    velocities[i].y -= 4.5 * 0.033;
                    posAttr.setXYZ(
                        i,
                        posAttr.getX(i) + velocities[i].x * 0.033,
                        posAttr.getY(i) + velocities[i].y * 0.033,
                        posAttr.getZ(i) + velocities[i].z * 0.033
                    );
                }
            }
            posAttr.needsUpdate = true;
            if (!alive || elapsed > 0.65) cleanup();
        }, 33);
    }

    clearClinkSparks() {
        if (!this._clinkSparks?.size) return;
        for (const entry of Array.from(this._clinkSparks)) {
            if (entry.interval) clearInterval(entry.interval);
            entry.scene?.remove(entry.points);
            entry.geo?.dispose();
            entry.mat?.dispose();
            this._clinkSparks.delete(entry);
        }
    }

    triggerRemoteWaterSplash(x, y, z) {
        if (window.openWorld3D?.zenFishing && typeof window.openWorld3D.zenFishing.triggerSplash === 'function') {
            window.openWorld3D.zenFishing.triggerSplash(x, y, z);
        }
    }

    celebrateRemoteCatch(rp, fish, weight) {
        if (!window.openWorld3D?.scene || !fish) return;
        this.triggerRemoteWaterSplash(rp.bobberPos.x, rp.bobberPos.y, rp.bobberPos.z);

        const i18n = window.TeleTermI18n;
        const isVi = i18n && i18n.getLanguage() === 'vi';
        const fishName = isVi ? (fish.vi || fish.name) : fish.name;

        if (window.mmoChat) {
            window.mmoChat.addSystemMessage(
                `🎣 ${rp.username} just reeled in a [${fish.tier?.toUpperCase()}] ${fishName} (${weight} kg)!`
            );
        }
    }

    /**
     * Main Render Loop Update (Zero-Allocation & Strict Kinematic Order)
     */
    projectPeerPlates(camera) {
        if (!camera || !this.remotePlayers.size) return;
        const world = window.openWorld3D;
        const ui = world?.overheadUi;
        if (ui?.nametagMode === 'off' || ui?.container?.style.display === 'none' || document.body.classList.contains('photo-studio-open')) {
            for (const rp of this.remotePlayers.values()) {
                if (rp.nameplate && rp._plateDisplay !== 'none') {
                    rp.nameplate.style.display = 'none';
                    rp._plateDisplay = 'none';
                }
            }
            return;
        }

        // Use the current overhead pass without forcing layout for each player.
        const local = ui?.getEntry('player');
        const width = ui?.viewportWidth ?? window.innerWidth;
        const height = ui?.viewportHeight ?? window.innerHeight;
        this.plateLayout.begin(local?.badgeX, local?.badgeY, local);
        const inIsolatedRealm = Boolean(world?.kumorin?.active || world?.portalHub?.active);
        if (!inIsolatedRealm && ui?.signRects) {
            for (const r of ui.hudRects) this.plateLayout.append((r.left+r.right)/2,
                r.bottom, r.width/2, r.height);
            for (const sign of ui.signRects) this.plateLayout.append((sign.left+sign.right)/2,
                sign.bottom, (sign.right-sign.left)/2, sign.bottom-sign.top);
        }
        if (ui) for (const entry of ui.entries.values()) {
            if (entry !== local && Number.isFinite(entry.badgeX)) {
                this.plateLayout.includeBadge(entry.badgeX, entry.badgeY, entry);
            }
        }

        const { headPos, screenCoords, vecA } = getScratchpads();
        const crowded = this.remotePlayers.size >= 12;
        const maxFadeDist = ui?.nametagMode === 'always' ? 34 : 30;
        const maxFadeDistSq = maxFadeDist * maxFadeDist;
        for (const rp of this.remotePlayers.values()) {
            const plate = rp.nameplate;
            if (!plate) continue;
            const distanceSq = rp.group.position.distanceToSquared(camera.position);
            let box = null;
            if (distanceSq <= maxFadeDistSq && (!ui?.headVisible || inIsolatedRealm ||
                ui.headVisible(vecA.copy(rp.group.position).setY(rp.group.position.y +
                    (rp.seatAnchorId ? 1.10 : 1.70)), width, height))) {
                headPos.copy(rp.group.position);
                headPos.y += rp.seatAnchorId ? 1.45 : 2.05;
                screenCoords.copy(headPos).project(camera);
                if (Math.abs(screenCoords.z) <= 1 && Math.abs(screenCoords.y) <= 1 &&
                    Math.abs(screenCoords.x) <= 1 && !world?.collisionSystem?.labelOccluded?.(camera.position,headPos)) {
                    const x = (screenCoords.x * .5 + .5) * width;
                    const y = (.5 - screenCoords.y * .5) * height;
                    const sharedSeat = rp.seatAnchorId && rp.seatAnchorId === world?.currentSeatAnchor?.id;
                    box = this.plateLayout.place(x,y,width,ui ? ui.chatRect : window.mmoChat?.chatBounds,crowded,sharedSeat);
                }
            }
            if (!box) {
                if (rp._plateDisplay !== 'none') {
                    plate.style.display = 'none';
                    rp._plateDisplay = 'none';
                }
                continue;
            }
            // 3-Tier Smooth Distance LOD (0-8.5m full, 8.5-22m single line, >22m smooth fade -> 0)
            let nextOpacityNum = 1.0;
            if (distanceSq > 22 * 22) {
                const dist = Math.sqrt(distanceSq);
                const fadeSpan = maxFadeDist - 22;
                nextOpacityNum = Math.max(0, Math.min(1, 1 - (dist - 22) / fadeSpan));
                if (nextOpacityNum <= 0.02) {
                    if (rp._plateDisplay !== 'none') {
                        plate.style.display = 'none';
                        rp._plateDisplay = 'none';
                    }
                    continue;
                }
            }
            if (rp._plateDisplay !== 'flex') {
                plate.style.display = 'flex';
                rp._plateDisplay = 'flex';
            }
            const nextNameOnly = Boolean(box.nameOnly);
            if (rp._plateNameOnly !== nextNameOnly) {
                plate.classList.toggle('name-only', nextNameOnly);
                rp._plateNameOnly = nextNameOnly;
            }
            const nextLod = distanceSq <= 8.5 * 8.5 ? 'near' : (distanceSq <= 22 * 22 ? 'mid' : 'far');
            if (rp._plateLod !== nextLod) {
                plate.classList.toggle('lod-near', nextLod === 'near');
                plate.classList.toggle('lod-mid', nextLod === 'mid');
                plate.classList.toggle('lod-far', nextLod === 'far');
                rp._plateLod = nextLod;
            }
            const nextCompact = distanceSq > 22 * 22;
            if (rp._plateCompact !== nextCompact) {
                plate.classList.toggle('compact', nextCompact);
                rp._plateCompact = nextCompact;
            }
            const nextOpacity = nextOpacityNum.toFixed(2);
            if (rp._plateOpacity !== nextOpacity) {
                plate.style.opacity = nextOpacity;
                rp._plateOpacity = nextOpacity;
            }
            const nextLeft = Math.round(box.x * 2) / 2;
            const nextTop = Math.round(box.y * 2) / 2;
            if (rp._plateLeft !== nextLeft) {
                plate.style.left = nextLeft + 'px';
                rp._plateLeft = nextLeft;
            }
            if (rp._plateTop !== nextTop) {
                plate.style.top = nextTop + 'px';
                rp._plateTop = nextTop;
            }
        }
    }

    update(delta, camera) {
        // Tab throttle / frame spike guard: reset buffer if delta > 0.8s
        if (delta > 0.8) {
            this.resetInterpolationBuffers('frame_spike_recovery_' + delta.toFixed(2));
            return;
        }

        const renderTime = this.getSyncedServerTime() - this.interpolationDelay;
        const camPos = camera ? camera.position : null;
        for (const [id, rp] of this.remotePlayers.entries()) {
            // Recover if the master's load notification preceded client setup.
            if (rp.fallbackAvatar && window.openWorld3D?.characterMeshMaster) {
                this.onMasterMeshLoaded(window.openWorld3D.characterMeshMaster);
            }
            const distToCam = camPos ? rp.group.position.distanceTo(camPos) : 0;
            const crowded = this.remotePlayers.size >= 12;
            if (rp.crowdRing !== crowded) {
                rp.crowdRing = crowded;
                rp.ring.material.opacity = crowded ? .18 : .6;
                rp.ring.scale.setScalar(crowded ? .74 : 1);
            }
            if (!rp.fallbackAvatar) updateCrowdDetail(rp, crowded, distToCam);

            // Distance LOD determinations
            // LOD 0 (<22m): full retargeter & physics
            // LOD 1 (22m-45m): retargeter active, physics weight 0.3
            // LOD 2 (>45m): minimal simulation, physics weight 0
            const physicsWeight = distToCam < 22 ? 1.0 : (distToCam < 45 ? 0.3 : 0.0);

            // Linear interpolation avoids easing to a stop at every network tick.
            const buf = rp.snapshotBuffer;
            if (!buf.length) continue;
            while (buf.length > 2 && buf[1].time <= renderTime) buf.shift();
            const from = buf[0], to = buf[1] ?? from;
            const span = Math.max(1, to.time - from.time);
            const t = Math.max(0, Math.min(1, (renderTime - from.time) / span));
            const pose = t < 0.5 ? from : to;
            // A floor marker must not float up with a jump or onto a seat.
            rp.ring.visible = !rp.seatAnchorId && pose.jumpState !== 'AIRBORNE';
            const position = rp.group.position;
            const oldX = position.x, oldZ = position.z;
            if (!rp.seatAnchorId) {
                position.lerpVectors(from.position, to.position, t);
                const yawDelta = to.yaw - from.yaw;
                rp.currentYaw = from.yaw + Math.atan2(Math.sin(yawDelta), Math.cos(yawDelta)) * t;
                rp.group.rotation.y = rp.currentYaw;
            }
            // Keep network coordinates and the nameplate intact when two players coincide.
            const local = window.openWorld3D?.player?.position;
            if (local) {
                const radius = rp.overlapsLocal ? 0.45 : 0.35;
                rp.overlapsLocal = position.distanceToSquared(local) < radius * radius;
                rp.group.visible = !rp.overlapsLocal;
            }
            const distance = Math.hypot(position.x - oldX, position.z - oldZ);
            const stale = renderTime - to.time > 200;
            const speedNorm = rp.seatAnchorId || stale ? 0 : from.speedNorm + (to.speedNorm - from.speedNorm) * t;
            rp.derivedSpeedNorm = speedNorm;
            const holograms = window.inworldHologramSystem;
            const holo = holograms?.remoteHolos.get(id);
            if (holo) holo.retargeter = rp.retargeter;
            const rig = rp.retargeter;
            if (rig) {
                const isMoving = speedNorm > 0.025;
                const jump = rp.seatAnchorId ? 'GROUNDED' : pose.jumpState || 'GROUNDED';
                if (rig.jumpState === 'AIRBORNE' && (jump === 'LANDING' || jump === 'GROUNDED')) {
                    rig.triggerLanding(Math.abs(rig.jumpVerticalVelocity), speedNorm);
                }
                rig.setJumpState(jump, pose.verticalVelocity);
                const name = pose.anim || 'Idle';
                const action = /^(idle|walk|run|sprint|jump)$/i.test(name) ? 'Idle' : name;
                rig.setAnimation(rp.seatAnchorId ? rp.anim : (isMoving ? 'Idle' : action));
                const moveSpeed = stale || rp.seatAnchorId ? 0 : pose.moveSpeed;
                if (rp.isDrinking && rp.handheldItemMesh && !rig.drinkHoldState) rig.startDrinkingHold();
                if (!rp.isDrinking && rig.drinkHoldState) rig.stopDrinkingHold();
                // Throttle distant remote skeleton updates for 60-crowd FPS (especially Firefox)
                rp._rigDt = (rp._rigDt || 0) + delta;
                rp._rigFrame = (rp._rigFrame || 0) + 1;
                const shouldUpdateRig = distToCam <= 22
                    ? true
                    : distToCam <= 45
                        ? (rp._rigFrame % 2 === 0 || rp._rigDt >= 0.032)
                        : (rp._rigDt >= 0.25);
                if (shouldUpdateRig) {
                    const rigDelta = Math.min(0.3, rp._rigDt);
                    rp._rigDt = 0;
                    if (rp.isCycling) rig.update(rigDelta, false, false, { cycling: true, travelDistance: 0 });
                    else rig.update(rigDelta, isMoving, speedNorm > 0.7, {
                        clink: rp.isClinking ? Math.sin(rp.clinkTimer * Math.PI / 0.75) : 0,
                        fishingState: rp.isFishing ? rp.fishingState.toUpperCase() : 'IDLE',
                        physicsWeight, travelDistance: distance, moveSpeed,
                        reduced: rp.reduced,
                        groundHeight: distToCam < 22 ? window.openWorld3D?.samplePlayerGround : undefined,
                        groundClearance: jump === 'AIRBORNE' ? Math.max(0, position.y - window.openWorld3D.getTerrainHeight(position.x, position.z)) : 0,
                        hologramTyping: holograms?.enabled && holo?.visible
                    });
                    window.openWorld3D?.updateCycleRig?.(rp, rp.group, rig, rp.isCycling, distance, rigDelta);
                }
                if (rp.isClinking) {
                    rp.clinkTimer -= delta;
                    if (rp.clinkTimer <= 0) rp.isClinking = false;
                }
            }

            // A snapshot may arrive before the rig or its rod.
            const showLine = !!(!rp.overlapsLocal && rp.isFishing && rp.rodTipObject && rp.handheldItemMesh?.visible && distToCam <= 60);
            if (rp.fishingLine) rp.fishingLine.visible = showLine;
            if (rp.fishingBobber) rp.fishingBobber.visible = showLine;
            if (rp.fishingRipple) rp.fishingRipple.visible = showLine;
            if (showLine && rp.fishingLine && rp.fishingBobber) {
                // Bobber float oscillation
                const time = performance.now() / 1000;
                rp.fishingBobber.position.set(
                    rp.bobberPos.x,
                    rp.bobberPos.y + Math.sin(time * 3.0) * 0.02,
                    rp.bobberPos.z
                );

                if (rp.fishingRipple) {
                    rp.fishingRipple.position.set(rp.bobberPos.x, rp.bobberPos.y + 0.01, rp.bobberPos.z);
                    const rScale = 1.0 + (time % 1.5) * 0.8;
                    rp.fishingRipple.scale.set(rScale, rScale, rScale);
                    rp.fishingRipple.material.opacity = Math.max(0.0, 0.65 - (time % 1.5) * 0.4);
                }

                const rodTipWorldPos = rp.rodTipObject.getWorldPosition(getScratchpads().vecA);

                const n = rp.linePointsCount;
                const p = rp.linePositions;
                const startX = rodTipWorldPos.x;
                const startY = rodTipWorldPos.y;
                const startZ = rodTipWorldPos.z;
                const endX = rp.fishingBobber.position.x;
                const endY = rp.fishingBobber.position.y + 0.08;
                const endZ = rp.fishingBobber.position.z;

                for (let i = 0; i < n; i++) {
                    const t = i / (n - 1);
                    const x = startX + (endX - startX) * t;
                    const z = startZ + (endZ - startZ) * t;
                    const sag = Math.sin(t * Math.PI) * (rp.fishingState === 'BITE' || rp.fishingState === 'bite' ? 0.05 : 0.35);
                    const y = startY + (endY - startY) * t - sag;

                    const idx = i * 3;
                    p[idx] = x;
                    p[idx + 1] = y;
                    p[idx + 2] = z;
                }
                rp.lineGeometry.attributes.position.needsUpdate = true;
            }
        }

        const peer = this.nearestClinkPeer();
        this.nearbyClinkPeerId = peer?.id ?? null;
        if (peer) {
            if (!this.clinkPromptEl) {
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'hud-clink-prompt-badge';
                button.innerHTML = '<span class="clink-key">F</span><span class="clink-text"></span>';
                button.addEventListener('click', () => this.requestClink());
                this.clinkPromptEl = button;
                document.body.appendChild(button);
            }
            const vi = window.TeleTermI18n?.getLanguage?.() === 'vi';
            const label = (vi ? 'Cụng ly cùng ' : 'Cheers with ') + peer.username;
            const text = this.clinkPromptEl.lastElementChild;
            if (text.textContent !== label) text.textContent = label;
            this.clinkPromptEl.classList.remove('hidden');
        } else if (this.clinkPromptEl) {
            this.clinkPromptEl.classList.add('hidden');
        }
    }
}

window.multiplayerClient = new MultiplayerClient();
