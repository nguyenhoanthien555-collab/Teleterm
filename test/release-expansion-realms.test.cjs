'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { test, after } = require('node:test');

const dataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'teleterm-expansion-realms-'));
process.env.TELETERM_USER_DATA_PATH = dataDir;
process.env.TELETERM_SERVER_MODE = 'game';

const gateway = require('../src/server/realtime/gateway');
const roomManager = require('../src/server/realtime/room-manager');
const { PORTAL_GATES, VALID_WORLDS, WORLD_BOUNDS } = require('../src/server/realtime/world-anchors');

after(() => {
    for (const timer of [gateway.tickTimer, gateway.heartbeatTimer, gateway.timeSyncTimer, gateway.pomodoroTimer]) {
        clearInterval(timer);
    }
    const resolvedTmp = path.resolve(os.tmpdir());
    if (path.dirname(path.resolve(dataDir)) === resolvedTmp && path.basename(dataDir).startsWith('teleterm-expansion-realms-')) {
        fs.rmSync(dataDir, { recursive: true, force: true });
    }
});

function createMockWs() {
    const sent = [];
    let closed = null;
    return {
        readyState: 1,
        sent,
        get closed() { return closed; },
        send(raw) { sent.push(JSON.parse(raw)); },
        close(code, reason) {
            this.readyState = 3;
            closed = { code, reason };
        }
    };
}

test('expansion-terrain preserves 0.000mm core Valley heights and sculpts all expansion zones', async () => {
    const {
        EXPANSION_BOUNDS,
        coreExpandMask,
        sampleExpansionHeight
    } = await import('../public/js/world/expansion-terrain.js');

    assert.deepEqual(EXPANSION_BOUNDS, { minX: -220, maxX: 220, minZ: -220, maxZ: 220 });

    // Strict 0.000mm drift inside core Valley [-62..62, -82..100]
    for (let x = -62; x <= 62; x += 6) {
        for (let z = -82; z <= 100; z += 7) {
            const coreH = Math.sin(x * 0.07) * 2.4 + Math.cos(z * 0.05) * 1.8;
            assert.equal(coreExpandMask(x, z), 0, `coreExpandMask non-zero at (${x}, ${z})`);
            assert.equal(sampleExpansionHeight(x, z, coreH), coreH, `height drift at (${x}, ${z})`);
        }
    }

    // Expansion landmarks & terrain zones
    assert.ok(Math.abs(sampleExpansionHeight(-90, -46, 0) - 6.5) < 0.05, 'Aburaya terrace ~6.50m');
    assert.ok(sampleExpansionHeight(-73, -46, 6) < 4.5, 'West gorge creek carved below terrace');
    assert.ok(sampleExpansionHeight(-155, -40, 2) > 14, 'Far west cliffs rise to frame Aburaya');

    assert.ok(Math.abs(sampleExpansionHeight(125, -130, 5) - 18.6) < 0.05, 'Goshinboku island ~18.60m');
    assert.ok(Math.abs(sampleExpansionHeight(125, -112, 5) - 14.2) < 0.15, 'Itomori inner crater floor ~14.2m');
    assert.ok(sampleExpansionHeight(125, -94, 5) >= 22.0, 'Itomori caldera rim >= 22.0m');
    assert.ok(Math.abs(sampleExpansionHeight(86, -86, 8) - 15.2) < 0.2, 'Suga stairs base ~15.2m');
    assert.ok(Math.abs(sampleExpansionHeight(103, -103, 8) - 22.4) < 0.2, 'Suga stairs top ~22.4m');

    assert.ok(Math.abs(sampleExpansionHeight(84, -76, 8) - 13.8) < 0.25, 'Suzume courtyard ~13.8m');
    assert.ok(Math.abs(sampleExpansionHeight(78, 68, 0.5) - (-0.2)) < 0.2, 'Weathering tide cove ~-0.20m');
    assert.ok(Math.abs(sampleExpansionHeight(34, 116.5, 0.4) - (-1.15)) < 0.05, 'Umihara sea shoal ~-1.15m');
});

test('Aburaya, Itomori, and Umihara layouts wire cleanly into WorldCollisionSystem and SurfaceDetector', async () => {
    const {
        ABURAYA_BRIDGE,
        ABURAYA_TERRACE,
        aburayaBridgeHeight,
        aburayaWalkableHeight,
        aburayaSurfaceAt,
        constrainAburayaBridge
    } = await import('../public/js/world/aburaya-layout.js');
    const {
        SUGA_STAIRS,
        ITOMORI_CRATER,
        sugaStairsHeight,
        sugaStairsLocal,
        sugaStairsWorld,
        itomoriCausewayHeight,
        itomoriWalkableHeight,
        itomoriSurfaceAt,
        constrainSugaStairs,
        constrainItomori
    } = await import('../public/js/world/itomori-layout.js');
    const {
        SEA_CAUSEWAY,
        STATION_STEPS,
        SIXTH_STATION,
        umiharaWalkableHeight,
        umiharaSurfaceAt,
        constrainUmihara,
        sampleTrainState
    } = await import('../public/js/world/umihara-layout.js');
    const { WorldCollisionSystem } = await import('../public/js/world/world-collision-system.js');
    const { SurfaceDetector } = await import('../public/js/world/surface-detector.js');

    const terrain = { getTerrainHeight: () => -1 };
    const collision = new WorldCollisionSystem(terrain);
    const detector = new SurfaceDetector({ terrain });

    assert.deepEqual(collision.bounds, { minX: -220, maxX: 220, minZ: -220, maxZ: 220 });

    // 1. Aburaya Red Bridge & Steaming Terrace
    assert.equal(aburayaBridgeHeight(-80, -46), 6.50);
    assert.equal(aburayaBridgeHeight(-54, -46), 6.27);
    assert.ok(Math.abs(aburayaBridgeHeight(-67, -46) - 8.235) < 0.02);
    assert.equal(collision.getWalkableHeight(-67, -46), aburayaWalkableHeight(-67, -46));
    assert.equal(collision.getWalkableHeight(-86, -46), ABURAYA_TERRACE.y);
    assert.equal(detector.detect(-67, -46), 'wood_bridge');
    assert.equal(detector.detect(-86, -46), 'stone_pavement');
    assert.equal(aburayaSurfaceAt(-67, -46), 'wood_bridge');

    const clampedBridge = collision.resolveCollision(-67, -46, -67, -48.05, 0.28);
    assert.ok(clampedBridge.z >= -47.82 + 0.28 - 1e-6);
    const terraceThroughBridge = constrainAburayaBridge(-80.05, -46.0, 0.28);
    assert.equal(terraceThroughBridge.x, -80.05, 'bridge threshold at x=-80 remains open');
    const terraceRail = constrainAburayaBridge(-80.05, -52.0, 0.28);
    assert.ok(terraceRail.x <= ABURAYA_TERRACE.maxX - ABURAYA_TERRACE.railInset - 0.28 + 1e-6);

    // 2. Itomori Crater, Suga Stairs & Goshinboku Island
    assert.equal(sugaStairsHeight(SUGA_STAIRS.base.x, SUGA_STAIRS.base.z), 15.20);
    assert.equal(sugaStairsHeight(SUGA_STAIRS.top.x, SUGA_STAIRS.top.z), 22.40);
    assert.equal(collision.getWalkableHeight(125, -130), ITOMORI_CRATER.islandY);
    assert.equal(collision.getWalkableHeight(125, -101), 22.40);
    assert.ok(Math.abs(itomoriCausewayHeight(-118) - 18.05) < 1e-6);
    assert.equal(itomoriCausewayHeight(-124), 18.60);
    assert.equal(collision.getWalkableHeight(125, -118), itomoriWalkableHeight(125, -118));
    assert.equal(detector.detect(SUGA_STAIRS.base.x + 1, SUGA_STAIRS.base.z - 1), 'stone_pavement');
    assert.equal(detector.detect(103, -103), 'stone_pavement');
    assert.equal(detector.detect(125, -130), 'stone_pavement');
    assert.equal(itomoriSurfaceAt(104.5, -104.5), 'wood_deck');
    assert.equal(detector.detect(104.5, -104.5), 'wood_deck');
    assert.equal(detector.detect(108, -130), 'water_deep');

    const offRail = sugaStairsWorld(0.5, 2.25);
    const clampedStair = constrainSugaStairs(offRail.x, offRail.z, 0.28);
    assert.ok(Math.abs(sugaStairsLocal(clampedStair.x, clampedStair.z).v) <= SUGA_STAIRS.railHalfWidth - 0.28 + 1e-6);
    const lakeBlocked = collision.resolveCollision(125, -130, 125 + 15, -130, 0.28);
    const lakeDist = Math.hypot(lakeBlocked.x - ITOMORI_CRATER.cx, lakeBlocked.z - ITOMORI_CRATER.cz);
    assert.ok(lakeDist <= ITOMORI_CRATER.islandRadius || lakeDist >= ITOMORI_CRATER.lakeRadius, 'constrainItomori prevents walking into deep lake');
    assert.ok(constrainItomori(125, -112, 0.28).x === 125, 'stepping-stone causeway remains walkable across lake');

    // 3. Umihara Sea Causeway, 6th Station & 90s Train Cycle
    assert.equal(collision.getWalkableHeight(34, 90), SEA_CAUSEWAY.y);
    assert.ok(Math.abs(collision.getWalkableHeight(34, (STATION_STEPS.startZ + STATION_STEPS.endZ) / 2) - 0.19) < 0.01);
    assert.equal(collision.getWalkableHeight(34, 112.5), SIXTH_STATION.y);
    assert.equal(umiharaWalkableHeight(34, 112.5), 0.52);
    // Must override generic z >= 86 ocean fallback!
    assert.equal(detector.detect(34, 95), 'stone_pavement');
    assert.equal(detector.detect(34, 112.5), 'stone_pavement');
    assert.equal(umiharaSurfaceAt(34, 112.5), 'stone_pavement');

    const fumikiriPushed = collision.resolveCollision(31.2, 53.5, 31.2, 54.4, 0.28);
    assert.ok(Math.hypot(fumikiriPushed.x - 31.2, fumikiriPushed.z - 54.4) >= 0.53);
    const causewayClamped = constrainUmihara(35.5, 95, 0.28);
    assert.ok(causewayClamped.x <= SEA_CAUSEWAY.maxX - 0.28 + 1e-6);
    const stepEntranceOpen = constrainUmihara(34.0, 110.3, 0.28);
    assert.deepEqual(stepEntranceOpen, { x: 34.0, z: 110.3 });

    // Train cycle phases: approaching (0..32), stopped (32..50), departing (50..82), hidden (82..90)
    const sApproach = sampleTrainState(15);
    assert.equal(sApproach.phase, 'approaching');
    assert.equal(sApproach.visible, true);
    assert.ok(sApproach.x > -140 && sApproach.x < 34);
    assert.ok(sApproach.speed > 0);
    assert.ok(sApproach.barrierAngle < 0, 'Fumikiri barrier lowers on approach');

    const sStop = sampleTrainState(40);
    assert.equal(sStop.phase, 'stopped');
    assert.equal(sStop.visible, true);
    assert.equal(sStop.x, 34);
    assert.equal(sStop.speed, 0);
    assert.ok(sStop.barrierAngle < -1.4, 'Fumikiri barrier stays down during stop');

    const sDepart = sampleTrainState(66);
    assert.equal(sDepart.phase, 'departing');
    assert.equal(sDepart.visible, true);
    assert.ok(sDepart.x > 34 && sDepart.x < 160);
    assert.ok(sDepart.speed > 0);
    assert.equal(sDepart.barrierAngle, 0, 'Fumikiri barrier lifts after departure');

    const sHidden = sampleTrainState(86);
    assert.equal(sHidden.phase, 'hidden');
    assert.equal(sHidden.visible, false);
    assert.equal(sHidden.speed, 0);
    assert.equal(sHidden.warningActive, false);
});

test('server multi-realm contracts enforce GATE_TOO_FAR, isolation, reconnect reset, and sky_shrine_sunshine rate-limit', () => {
    assert.deepEqual(VALID_WORLDS, ['valley', 'kumorin', 'ever_after', 'sky_shrine', 'aburaya_bath']);
    assert.ok(WORLD_BOUNDS.ever_after && WORLD_BOUNDS.sky_shrine && WORLD_BOUNDS.aburaya_bath);
    assert.ok(PORTAL_GATES.ever_after && PORTAL_GATES.sky_shrine && PORTAL_GATES.kumorin && PORTAL_GATES.aburaya_bath);

    const wsA = createMockWs();
    const wsB = createMockWs();
    const wsC = createMockWs();

    const userA = gateway.handlePacket(wsA, null, { type: 'join', username: 'RealmAlpha', position: { x: 0, y: 0, z: 0 } });
    const userB = gateway.handlePacket(wsB, null, { type: 'join', username: 'RealmBeta', position: { x: 0, y: 0, z: 0 } });
    const userC = gateway.handlePacket(wsC, null, { type: 'join', username: 'RealmGamma', position: { x: 0, y: 0, z: 0 } });

    try {
        // 1. GATE_TOO_FAR from Valley spawn (0, 0)
        assert.deepEqual(roomManager.changeWorld(userA, 'ever_after'), { success: false, reason: 'GATE_TOO_FAR' });
        assert.deepEqual(roomManager.changeWorld(userB, 'sky_shrine'), { success: false, reason: 'GATE_TOO_FAR' });
        assert.deepEqual(roomManager.changeWorld(userC, 'aburaya_bath'), { success: false, reason: 'GATE_TOO_FAR' });

        // 2. Move A to Suzume Door (84, -76) -> enter ever_after
        roomManager.updatePlayerMovement(userA, { x: 84.0, y: 13.8, z: -76.0 }, 0, 'idle');
        const enterEver = roomManager.changeWorld(userA, 'ever_after');
        assert.equal(enterEver.success, true);
        assert.equal(enterEver.worldId, 'ever_after');
        assert.deepEqual(enterEver.position, { x: 0, y: 0, z: 22 });

        // Direct cross-realm hop ever_after -> sky_shrine must be rejected
        assert.deepEqual(roomManager.changeWorld(userA, 'sky_shrine'), { success: false, reason: 'INVALID_WORLD' });

        // 3. Move B & C to Weathering Stairs (78, 68) -> enter sky_shrine
        roomManager.updatePlayerMovement(userB, { x: 78.0, y: 0.2, z: 68.0 }, 0, 'idle');
        const enterSkyB = roomManager.changeWorld(userB, 'sky_shrine');
        assert.equal(enterSkyB.success, true);
        assert.equal(enterSkyB.worldId, 'sky_shrine');
        assert.deepEqual(enterSkyB.position, { x: 0, y: 0, z: 16 });

        roomManager.updatePlayerMovement(userC, { x: 78.0, y: 0.2, z: 68.0 }, 0, 'idle');
        const enterSkyC = roomManager.changeWorld(userC, 'sky_shrine');
        assert.equal(enterSkyC.success, true);
        assert.equal(enterSkyC.worldId, 'sky_shrine');

        // 4. Snapshot isolation: A (ever_after) cannot see B/C (sky_shrine), while B and C see each other
        assert.equal(roomManager.getNearbyPlayers(userA).length, 0);
        assert.deepEqual(roomManager.getNearbyPlayers(userB).map(p => p.id), [userC]);
        assert.deepEqual(roomManager.getNearbyPlayers(userC).map(p => p.id), [userB]);

        // 5. Whisper sharePin isolation across different worlds
        wsA.sent.length = 0;
        gateway.handlePacket(wsA, userA, { type: 'whisper', recipientId: userB, sharePin: true, text: 'pin' });
        assert.ok(wsA.sent.some(p => p.type === 'chat_error' && p.error === 'different_world'));

        // 6. sky_shrine_sunshine world scoping & 12s rate-limit
        wsA.sent.length = 0;
        wsB.sent.length = 0;
        wsC.sent.length = 0;
        // Ignored when sender is NOT in sky_shrine
        gateway.handlePacket(wsA, userA, { type: 'sky_shrine_sunshine' });
        assert.equal(wsA.sent.length, 0);
        assert.equal(wsB.sent.length, 0);
        assert.equal(wsC.sent.length, 0);

        // Broadcast ONLY to peers in sky_shrine (B & C), never A (ever_after)
        gateway.handlePacket(wsB, userB, { type: 'sky_shrine_sunshine' });
        assert.equal(wsA.sent.length, 0, 'ever_after peer must not receive sky_shrine_sunshine');
        assert.equal(wsB.sent.filter(p => p.type === 'sky_shrine_sunshine').length, 1);
        assert.equal(wsC.sent.filter(p => p.type === 'sky_shrine_sunshine').length, 1);
        assert.equal(wsB.sent[0].durationMs, 45000);
        assert.equal(wsB.sent[0].playerId, userB);

        // Rapid repeat within 12s cooldown must be rate-limited
        gateway.handlePacket(wsB, userB, { type: 'sky_shrine_sunshine' });
        assert.equal(wsB.sent.filter(p => p.type === 'sky_shrine_sunshine').length, 1, 'rate-limited within 12s');

        // 7. Return from ever_after to valley lands at returnPos (84, 13.8, -72.5)
        const backA = roomManager.changeWorld(userA, 'valley');
        assert.equal(backA.success, true);
        assert.equal(backA.worldId, 'valley');
        assert.deepEqual(backA.position, { x: 84.0, y: 13.8, z: -72.5 });

        // 7b. Move A to Aburaya Bathhouse "湯" entrance (-93.2, 6.5, -46.0) -> enter aburaya_bath
        roomManager.updatePlayerMovement(userA, { x: -93.2, y: 6.50, z: -46.0 }, 0, 'idle');
        const enterAburaya = roomManager.changeWorld(userA, 'aburaya_bath');
        assert.equal(enterAburaya.success, true);
        assert.equal(enterAburaya.worldId, 'aburaya_bath');
        assert.deepEqual(enterAburaya.position, { x: 0, y: 0, z: 11.2 });
        // Isolated from sky_shrine peers B & C and rejects direct cross-realm hop
        assert.equal(roomManager.getNearbyPlayers(userA).length, 0);
        assert.deepEqual(roomManager.changeWorld(userA, 'ever_after'), { success: false, reason: 'INVALID_WORLD' });
        // Return from aburaya_bath lands cleanly at (-90.5, 6.50, -46.0) on Cau Do terrace
        const exitAburaya = roomManager.changeWorld(userA, 'valley');
        assert.equal(exitAburaya.success, true);
        assert.equal(exitAburaya.worldId, 'valley');
        assert.deepEqual(exitAburaya.position, { x: -90.5, y: 6.50, z: -46.0 });

        // 8. Reconnect session replace resets non-valley player (userB in sky_shrine) back to valley
        const wsB2 = createMockWs();
        gateway.handlePacket(wsB2, null, { type: 'join', username: 'RealmBeta' });
        assert.equal(roomManager.getPlayer(userB).worldId, 'valley');
        assert.equal(wsB.closed?.code, 4409);
    } finally {
        roomManager.removePlayer(userA);
        roomManager.removePlayer(userB);
        roomManager.removePlayer(userC);
    }
});

test('core Valley invariants remain intact with all Phase 1-5 expansion systems registered', async () => {
    const THREE = await import('three');
    const { WorldRegionSystem } = await import('../public/js/world/world-region-system.js');
    const { TORII_DESTINATIONS } = await import('../public/js/world/torii-warp-system.js');
    const { destinations } = await import('../public/js/ui/trail-guide.js');
    const { buildValleyRenewal } = await import('../public/js/world/valley-renewal.js');
    const { WorldCollisionSystem } = await import('../public/js/world/world-collision-system.js');
    const { InteractionManager } = await import('../public/js/interaction/interaction-manager.js');
    const { AburayaSystem } = await import('../public/js/world/aburaya-system.js');
    const { ItomoriSystem } = await import('../public/js/world/itomori-system.js');
    const { UmiharaRailwaySystem } = await import('../public/js/world/umihara-railway-system.js');
    const { buildSuzumeValleyGate } = await import('../public/js/world/suzume-realm.js');
    const { buildWeatheringValleyGate } = await import('../public/js/world/weathering-realm.js');

    assert.equal(new WorldRegionSystem().getAllRegions().length, 10);
    assert.equal(TORII_DESTINATIONS.length, 6);
    assert.equal(destinations.length, 15);

    const scene = new THREE.Scene();
    const terrain = { getTerrainHeight: () => 0 };
    const renewal = buildValleyRenewal(scene, terrain);
    assert.ok(renewal.children.length <= 10);

    const collision = new WorldCollisionSystem(terrain, { scene });
    assert.equal(collision.buildings.length, 8);

    const aburaya = new AburayaSystem(scene, collision);
    const itomori = new ItomoriSystem(scene, collision);
    const umihara = new UmiharaRailwaySystem(scene, collision);
    const suzumeGate = buildSuzumeValleyGate(scene, collision);
    const weatheringGate = buildWeatheringValleyGate(scene, collision);

    // Expansion systems MUST register into obstacles/rockColliders ONLY — never collision.buildings!
    assert.equal(collision.buildings.length, 8);

    // Verify draw-call budgets of expansion modules
    const countDraws = (root) => {
        let count = 0;
        root.traverse(o => { if (o.isMesh || o.isPoints || o.isLine) count++; });
        return count;
    };
    assert.ok(countDraws(aburaya.group) <= 9, 'Aburaya <= 9 DCs (includes animated waterfall)');
    assert.ok(countDraws(itomori.group) <= 12, 'Itomori <= 12 DCs (includes Torii lanterns)');
    assert.ok(countDraws(umihara.group) <= 12, 'Umihara <= 12 DCs (includes translucent train glass)');
    assert.equal(suzumeGate.drawCalls, 4);
    assert.equal(weatheringGate.drawCalls, 3);

    // Verify InteractionManager base anchors (36 base + 3 campfire + 2 notice boards + 1 pomodoro = 42, seats = 25)
    // and verify NONE of the expansion modules ever call registerAnchor()!
    const im = new InteractionManager();
    const baseSeats = [...im.anchors.values()].filter(a => a.type === 'seat').length;
    assert.equal(baseSeats, 22, '22 base seats + 3 campfire seats === 25');
    for (const file of [
        'public/js/world/aburaya-system.js',
        'public/js/world/aburaya-realm.js',
        'public/js/world/itomori-system.js',
        'public/js/world/umihara-railway-system.js',
        'public/js/world/wisteria-pavilion.js',
        'public/js/world/portal-hub.js',
        'public/js/world/suzume-realm.js',
        'public/js/world/weathering-realm.js'
    ]) {
        const src = fs.readFileSync(path.join(__dirname, '..', file), 'utf8');
        assert.ok(!/\.registerAnchor\s*\(/.test(src), `${file} must NEVER call registerAnchor()`);
    }

    // AburayaSystem defers entrance prompt cleanly to PortalHub (no conflicting static toast!)
    assert.equal(aburaya.getNearbyPrompt({ x: -93.2, y: 6.5, z: -46.0 }), null);
});

test('AburayaRealm isolated bathhouse interior supports walkable stairs, 2F balcony, baths, and collision invariants', async () => {
    const {
        AburayaRealm,
        ABURAYA_BATH_BOUNDS,
        ABURAYA_BATH_SPAWN,
        ABURAYA_BATH_SOAK_POS
    } = await import('../public/js/world/aburaya-realm.js');

    const realm = new AburayaRealm();
    assert.equal(realm.worldId, 'aburaya_bath');
    assert.equal(realm.isIsolatedRealm, true);
    assert.deepEqual(realm.bounds, ABURAYA_BATH_BOUNDS);
    assert.deepEqual(ABURAYA_BATH_SPAWN, { x: 0, z: 11.2 });
    assert.deepEqual(ABURAYA_BATH_SOAK_POS, { x: -4.2, y: 0.16, z: -2.5 });

    // Ground floor reception & bath soaking elevations
    assert.equal(realm.getWalkableHeight(0, 11.2), 0);
    assert.equal(realm.getTerrainHeight(0, 11.2), 0);
    assert.equal(realm.getWalkableHeight(ABURAYA_BATH_SOAK_POS.x, ABURAYA_BATH_SOAK_POS.z), 0.16);
    assert.equal(realm.getWalkableHeight(8.05, -5.4), 0.16);

    // Walkable Grand Red-Carpeted Staircase rises smoothly 0.0 -> 5.4m
    assert.equal(realm.getWalkableHeight(13.0, 5.5), 0);
    assert.ok(Math.abs(realm.getWalkableHeight(13.0, 1.0) - 2.7) < 1e-6, 'midpoint stair height === 2.7m');
    assert.ok(Math.abs(realm.getWalkableHeight(13.0, -3.5) - 5.4) < 1e-6, 'top stair landing === 5.4m');
    // 2nd-Floor Overlook Gallery Balcony (North & West wings)
    assert.equal(realm.getWalkableHeight(0, -12.0), 5.4);
    assert.equal(realm.getWalkableHeight(-14.8, 0), 5.4);

    // Footstep surface classification
    assert.equal(realm.surfaceAt(0, 11.2), 'wood');
    assert.equal(realm.surfaceAt(13.0, 1.0), 'wood');
    assert.equal(realm.surfaceAt(0, -12.0), 'wood');
    assert.equal(realm.surfaceAt(-4.0, 3.5), 'stone_pavement');

    // Open south steps into Main Grand Bath allow walking right into water; granite rim blocks clipping
    const stepIn = realm.resolveCollision(-4.0, 2.2, -4.0, 1.2, 0.28);
    assert.deepEqual(stepIn, { x: -4.0, z: 1.2 }, 'Main Grand Bath cedar entry steps remain open');
    const rimBlocked = realm.resolveCollision(-10.0, -2.5, -8.8, -2.5, 0.28);
    assert.ok(rimBlocked.x <= -9.05 - 0.28 + 1e-6, 'Main Grand Bath west granite rim blocks clipping');

    // Walkable staircase stays open while 2F north balustrade blocks falling over edge
    const stairWalk = realm.resolveCollision(13.0, 4.0, 13.0, 2.0, 0.28);
    assert.deepEqual(stairWalk, { x: 13.0, z: 2.0 }, 'Red-carpeted staircase path remains open');
    const balconyGuard = realm.resolveCollision(0, -12.0, 0, -10.3, 0.28);
    assert.ok(balconyGuard.z <= -10.55 - 0.28 + 1e-6, '2F north overlook balustrade prevents falling');

    // Update tick runs cleanly headless
    realm.update(0.016, null);
});
