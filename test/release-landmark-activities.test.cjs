'use strict';

const { describe, test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const {
    QUEST_DEFINITIONS,
    PILGRIMAGE_LANDMARKS,
    PILGRIMAGE_MILESTONES,
    HERBAL_RECIPES: SERVER_HERBAL_RECIPES,
    LANDMARK_FISH: SERVER_LANDMARK_FISH
} = require('../src/server/progression/quest-definitions');
const { ProfileRepository } = require('../src/server/persistence/profile-repository');
const {
    RoomManager,
    LANDMARK_EVENT_RULES,
    LANDMARK_EVENT_TYPES,
    LANDMARK_EVENT_COOLDOWN_MS,
    EMA_WISH_MAX_CHARS,
    EMA_WISH_STORE_CAP,
    HERBAL_RECIPE_IDS,
    sanitizeWishText
} = require('../src/server/realtime/room-manager');

function makeTempProfileRepo(t) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'teleterm-pilgrimage-test-'));
    const dbPath = path.join(dir, 'profiles.json');
    t.after(() => {
        fs.rmSync(dir, { recursive: true, force: true, maxRetries: 6, retryDelay: 50 });
    });
    return { dir, dbPath, repo: new ProfileRepository(dbPath) };
}

function createMinimalHumanoidModel(THREE) {
    const root = new THREE.Group();
    root.name = 'TestHumanoidRoot';
    const boneDefs = [
        ['Hips', null, [0, 0.9, 0]],
        ['Spine', 'Hips', [0, 0.12, 0]],
        ['Chest', 'Spine', [0, 0.15, 0]],
        ['UpperChest', 'Chest', [0, 0.14, 0]],
        ['Neck', 'UpperChest', [0, 0.12, 0]],
        ['Head', 'Neck', [0, 0.10, 0]],
        ['LeftShoulder', 'UpperChest', [0.08, 0.10, 0]],
        ['LeftUpperArm', 'LeftShoulder', [0.12, 0, 0]],
        ['LeftLowerArm', 'LeftUpperArm', [0.24, 0, 0]],
        ['LeftHand', 'LeftLowerArm', [0.22, 0, 0]],
        ['RightShoulder', 'UpperChest', [-0.08, 0.10, 0]],
        ['RightUpperArm', 'RightShoulder', [-0.12, 0, 0]],
        ['RightLowerArm', 'RightUpperArm', [-0.24, 0, 0]],
        ['RightHand', 'RightLowerArm', [-0.22, 0, 0]],
        ['LeftUpperLeg', 'Hips', [0.09, -0.05, 0]],
        ['LeftLowerLeg', 'LeftUpperLeg', [0, -0.40, 0]],
        ['LeftFoot', 'LeftLowerLeg', [0, -0.40, 0]],
        ['RightUpperLeg', 'Hips', [-0.09, -0.05, 0]],
        ['RightLowerLeg', 'RightUpperLeg', [0, -0.40, 0]],
        ['RightFoot', 'RightLowerLeg', [0, -0.40, 0]]
    ];
    const map = {};
    for (const [name, parent, [x, y, z]] of boneDefs) {
        const bone = new THREE.Bone();
        bone.name = name;
        bone.position.set(x, y, z);
        if (parent) map[parent].add(bone);
        else root.add(bone);
        map[name] = bone;
    }
    root.updateMatrixWorld(true);
    return root;
}

describe('Item 59a: LandmarkActivitySystem catalog & pure helpers', () => {
    test('exports >= 35 activities, 4 herbal recipes, omikuji, tanka, suzume memories, and pure helpers', async () => {
        const mod = await import('../public/js/world/landmark-activities.js');
        const {
            LandmarkActivitySystem,
            LANDMARK_ACTIVITIES,
            ABURAYA_HERBAL_RECIPES,
            OMIKUJI_FORTUNES,
            TANKA_POEMS,
            SUZUME_MEMORIES,
            sanitizeEmaText,
            drawOmikuji,
            evaluateRoast,
            EMA_MAX_LENGTH
        } = mod;

        assert.ok(Array.isArray(LANDMARK_ACTIVITIES), 'LANDMARK_ACTIVITIES must be an array');
        assert.ok(LANDMARK_ACTIVITIES.length >= 35, `Expected >= 35 activities, got ${LANDMARK_ACTIVITIES.length}`);
        const ids = new Set();
        for (const act of LANDMARK_ACTIVITIES) {
            assert.equal(typeof act.id, 'string');
            assert.ok(!ids.has(act.id), `Duplicate activity id: ${act.id}`);
            ids.add(act.id);
            assert.equal(typeof act.worldId, 'string');
            assert.equal(typeof act.vi, 'string');
            assert.equal(typeof act.en, 'string');
            assert.ok(Number.isFinite(act.radius) && act.radius > 0);
        }

        const recipeKeys = Object.keys(ABURAYA_HERBAL_RECIPES);
        assert.deepEqual(recipeKeys.sort(), ['hinoki', 'matcha', 'sakura', 'yuzu']);
        for (const key of recipeKeys) {
            const r = ABURAYA_HERBAL_RECIPES[key];
            assert.equal(r.id, key);
            assert.equal(typeof r.kanji, 'string');
            assert.equal(typeof r.deep, 'number');
            assert.equal(typeof r.shallow, 'number');
            assert.equal(typeof r.steam, 'number');
            assert.equal(typeof r.float, 'number');
            assert.ok(r.buff && typeof r.buff.speedMul === 'number');
        }

        assert.ok(Array.isArray(OMIKUJI_FORTUNES) && OMIKUJI_FORTUNES.length >= 4);
        for (const f of OMIKUJI_FORTUNES) {
            assert.ok(f.weight > 0);
            assert.equal(typeof f.kanji, 'string');
            assert.equal(typeof f.vi, 'string');
            assert.equal(typeof f.en, 'string');
        }

        assert.ok(Array.isArray(TANKA_POEMS) && TANKA_POEMS.length >= 4);
        for (const poem of TANKA_POEMS) {
            assert.equal(typeof poem.jp, 'string');
            assert.equal(typeof poem.vi, 'string');
            assert.equal(typeof poem.en, 'string');
        }

        assert.deepEqual(
            Object.keys(SUZUME_MEMORIES).sort(),
            ['ferris_wheel', 'leaning_lamp', 'mossy_stairs', 'school_desk', 'star_hill']
        );

        // sanitizeEmaText
        assert.equal(sanitizeEmaText('  <script>May peace   return`</script>\n\t '), 'scriptMay peace return/script');
        assert.ok(sanitizeEmaText('A'.repeat(200)).length <= EMA_MAX_LENGTH);
        assert.equal(sanitizeEmaText(null), '');
        assert.equal(sanitizeEmaText(undefined), '');

        // drawOmikuji deterministic edges
        assert.equal(drawOmikuji(() => 0).id, OMIKUJI_FORTUNES[0].id);
        assert.equal(drawOmikuji(() => 0.99999).id, OMIKUJI_FORTUNES[OMIKUJI_FORTUNES.length - 1].id);
        assert.ok(drawOmikuji(() => -5).id);
        assert.ok(drawOmikuji(() => 5).id);

        // evaluateRoast buckets
        assert.equal(evaluateRoast(0.1), 'raw');
        assert.equal(evaluateRoast(0.45), 'toasty');
        assert.equal(evaluateRoast(0.72), 'golden');
        assert.equal(evaluateRoast(0.95), 'toasty');
        assert.equal(evaluateRoast(1.25), 'burnt');

        // Node-safe instantiation
        const sys = new LandmarkActivitySystem({});
        assert.equal(typeof sys.getNearbyPrompt, 'function');
        assert.equal(typeof sys.interact, 'function');
        assert.equal(typeof sys.update, 'function');
    });
});

describe('Item 59a: GoshuinchoModal exports & Node-safe state', () => {
    test('exports 7 landmarks, 3/5/7 rewards, 6 fish species, 4 herbal recipes, and records activities cleanly in Node', async () => {
        const {
            GoshuinchoModal,
            GOSHUINCHO_LANDMARKS,
            GOSHUINCHO_REWARDS,
            LANDMARK_FISH_SPECIES,
            HERBAL_RECIPES
        } = await import('../public/js/ui/goshuincho-modal.js');

        assert.equal(GOSHUINCHO_LANDMARKS.length, 7);
        assert.deepEqual(
            GOSHUINCHO_LANDMARKS.map(l => l.id),
            ['aburaya', 'itomori', 'umihara', 'sky_shrine', 'ever_after', 'wisteria', 'kumorin']
        );
        assert.deepEqual(Object.keys(GOSHUINCHO_REWARDS).map(Number).sort((a, b) => a - b), [3, 5, 7]);
        assert.equal(Object.keys(LANDMARK_FISH_SPECIES).length, 6);
        assert.equal(Object.keys(HERBAL_RECIPES).length, 4);

        const recorded = [];
        const modal = new GoshuinchoModal({
            headless: true,
            hotkey: false,
            onRecordActivity: (landmarkId, activityId, payload) => recorded.push({ landmarkId, activityId, payload })
        });

        assert.equal(modal.getStampCount(), 0);
        const r1 = modal.recordActivity('herbal_brew', { recipeId: 'yuzu' });
        assert.deepEqual(r1, { landmarkId: 'aburaya', activityId: 'herbal_brew' });
        assert.equal(modal.getStampCount(), 1);
        assert.ok(modal.getState().herbalRecipes.includes('yuzu'));
        assert.equal(recorded.length, 1);

        // Idempotent stamp count for same landmark
        modal.recordActivity('bath_bell', { landmarkId: 'aburaya' });
        assert.equal(modal.getStampCount(), 1);

        // Second landmark increments stamp count
        modal.recordActivity('itomori:kumihimo');
        assert.equal(modal.getStampCount(), 2);

        // Invalid activity rejected
        assert.equal(modal.recordActivity('nonexistent_activity'), false);
        assert.equal(modal.getStampCount(), 2);
    });
});

describe('Item 59a: Quest definitions (existing + pilgrimage + daily)', () => {
    test('preserves Q101, Q105, Q106 and adds Q201-Q207 pilgrimage + Q301-Q302 daily quests', () => {
        const byId = new Map(QUEST_DEFINITIONS.map(q => [q.id, q]));

        for (const preserved of ['Q101', 'Q105', 'Q106']) {
            assert.ok(byId.has(preserved), `Existing quest ${preserved} must be preserved`);
            assert.equal(byId.get(preserved).category, 'story');
        }

        assert.equal(PILGRIMAGE_LANDMARKS.length, 7);
        for (let i = 0; i < 7; i++) {
            const id = `Q${201 + i}`;
            const q = byId.get(id);
            assert.ok(q, `Pilgrimage quest ${id} must exist`);
            assert.equal(q.category, 'pilgrimage');
            assert.equal(q.landmarkId, PILGRIMAGE_LANDMARKS[i].id);
            assert.ok(q.steps.length >= 1);
        }

        for (const dailyId of ['Q301', 'Q302']) {
            const q = byId.get(dailyId);
            assert.ok(q, `Daily quest ${dailyId} must exist`);
            assert.equal(q.category, 'daily');
            assert.equal(q.repeat, 'daily');
            assert.ok(q.steps.length >= 1);
        }

        assert.deepEqual(Object.keys(PILGRIMAGE_MILESTONES).map(Number).sort((a, b) => a - b), [3, 5, 7]);
        assert.equal(SERVER_HERBAL_RECIPES.length, 4);
        assert.equal(Object.keys(SERVER_LANDMARK_FISH).length, 6);
    });
});

describe('Item 59a: ProfileRepository pilgrimage persistence, milestones & fish', () => {
    test('backward-compatible schema, idempotent recordPilgrimage, 3/5/7 milestone unlocks & recordLandmarkFish', t => {
        const { dbPath, repo } = makeTempProfileRepo(t);
        const userId = 'pilgrim_tester_01';

        // Seed a legacy profile without any `pilgrimage` field on disk to test backward compatibility
        const legacyProfile = {
            id: userId,
            username: 'LegacyDev',
            displayName: 'LegacyDev',
            level: 3,
            totalXp: 250,
            currentLevelXp: 50,
            title: 'Code Pilgrim',
            teleCoins: 150,
            inventory: [null, null, null, null, null, null, null, null, null],
            equippedItem: null,
            achievements: ['first_steps'],
            stats: { commandsExecuted: 0, buildsPassed: 0, testsPassed: 0, aiChats: 0, focusMinutes: 0 }
        };
        fs.writeFileSync(dbPath, JSON.stringify({ [userId]: legacyProfile }, null, 2), 'utf8');

        const reloadedRepo = new ProfileRepository(dbPath);
        assert.equal(reloadedRepo.isReady(), true);
        const loaded = reloadedRepo.getOrCreate(userId);
        assert.ok(loaded.pilgrimage && typeof loaded.pilgrimage === 'object');
        assert.equal(Object.keys(loaded.pilgrimage.stamps).length, 0);

        // Invalid activity / recipe rejection
        assert.equal(reloadedRepo.recordPilgrimage(userId, { landmarkId: 'unknown', activityId: 'arrive' }).ok, false);
        assert.equal(reloadedRepo.recordPilgrimage(userId, { landmarkId: 'aburaya', activityId: 'herbal_brew', recipeId: 'poison' }).ok, false);

        // Stamp 1 (Aburaya + herbal brew) & idempotency check
        const first = reloadedRepo.recordPilgrimage(userId, { landmarkId: 'aburaya', activityId: 'herbal_brew', recipeId: 'yuzu' });
        assert.equal(first.ok, true);
        assert.equal(first.newStamp, true);
        assert.equal(first.newActivity, true);
        assert.equal(first.newRecipe, 'yuzu');
        assert.ok(first.xp > 0);
        assert.equal(first.pilgrimage.stampCount, 1);

        const repeat = reloadedRepo.recordPilgrimage(userId, { landmarkId: 'aburaya', activityId: 'herbal_brew', recipeId: 'yuzu' });
        assert.equal(repeat.ok, true);
        assert.equal(repeat.newStamp, false);
        assert.equal(repeat.newActivity, false);
        assert.equal(repeat.newRecipe, null);
        assert.equal(repeat.xp, 0);
        assert.equal(repeat.pilgrimage.stampCount, 1);

        // Stamp 2 & 3 -> Milestone 3 unlock (kumihimo_bracelet)
        reloadedRepo.recordPilgrimage(userId, { landmarkId: 'itomori', activityId: 'arrive' });
        const m3 = reloadedRepo.recordPilgrimage(userId, { landmarkId: 'umihara', activityId: 'arrive' });
        assert.deepEqual(m3.milestonesUnlocked, [3]);
        assert.ok(m3.pilgrimage.milestoneRewards.items.includes('kumihimo_bracelet'));

        // Stamp 4 & 5 -> Milestone 5 unlock (teru_teru_charm + 3 film filters)
        reloadedRepo.recordPilgrimage(userId, { landmarkId: 'sky_shrine', activityId: 'arrive' });
        const m5 = reloadedRepo.recordPilgrimage(userId, { landmarkId: 'ever_after', activityId: 'arrive' });
        assert.deepEqual(m5.milestonesUnlocked, [5]);
        assert.ok(m5.pilgrimage.milestoneRewards.items.includes('teru_teru_charm'));
        assert.deepEqual(
            m5.pilgrimage.milestoneRewards.filters.slice().sort(),
            ['ghibli_nostalgia', 'shinkai_gold', 'tokyo_night_800t']
        );

        // Stamp 6 & 7 -> Milestone 7 unlock (golden_pilgrim_aura + Seven-Realm Pilgrim title)
        reloadedRepo.recordPilgrimage(userId, { landmarkId: 'wisteria', activityId: 'arrive' });
        const m7 = reloadedRepo.recordPilgrimage(userId, { landmarkId: 'kumorin', activityId: 'arrive' });
        assert.deepEqual(m7.milestonesUnlocked, [7]);
        assert.equal(m7.pilgrimage.stampCount, 7);
        assert.equal(m7.pilgrimage.milestoneRewards.aura, true);
        assert.equal(m7.pilgrimage.milestoneRewards.title, 'Seven-Realm Pilgrim');
        assert.ok(m7.pilgrimage.milestoneRewards.items.includes('golden_pilgrim_aura'));

        // recordLandmarkFish
        assert.equal(reloadedRepo.recordLandmarkFish(userId, 'not_a_real_fish').ok, false);
        const f1 = reloadedRepo.recordLandmarkFish(userId, 'itomori_comet_carp');
        assert.equal(f1.ok, true);
        assert.equal(f1.isNew, true);
        assert.ok(f1.pilgrimage.landmarkFish.includes('itomori_comet_carp'));

        const f1Again = reloadedRepo.recordLandmarkFish(userId, 'itomori_comet_carp');
        assert.equal(f1Again.ok, true);
        assert.equal(f1Again.isNew, false);
        assert.equal(f1Again.pilgrimage.landmarkFish.length, 1);

        // Confirm persistence survives fresh reload from disk
        const thirdRepo = new ProfileRepository(dbPath);
        const snap = thirdRepo.getPilgrimage(userId);
        assert.equal(snap.stampCount, 7);
        assert.deepEqual(snap.milestoneRewards.claimed, [3, 5, 7]);
        assert.deepEqual(snap.landmarkFish, ['itomori_comet_carp']);
        assert.ok(repo.isReady());
    });
});

describe('Item 59a: RoomManager landmark_event allowlists, cooldown, ema_wish & proximity', () => {
    test('enforces allowlists, >=1200ms cooldown, ema_wish sanitization & 30-item cap, and proximity checks', () => {
        const rm = new RoomManager();
        const uid = 'player_rm_01';
        rm.addPlayer(uid, null, { username: 'RenDev', displayName: 'Ren<script>' }, { x: 0, y: 0, z: 0 });

        assert.equal(LANDMARK_EVENT_COOLDOWN_MS, 1200);
        assert.equal(EMA_WISH_MAX_CHARS, 120);
        assert.equal(EMA_WISH_STORE_CAP, 30);
        assert.ok(LANDMARK_EVENT_TYPES.includes('aburaya_herbal_brew'));
        assert.ok(LANDMARK_EVENT_TYPES.includes('ema_wish'));
        assert.ok(Object.hasOwn(LANDMARK_EVENT_RULES, 'suzume_tojimari'));
        assert.deepEqual([...HERBAL_RECIPE_IDS].sort(), ['hinoki', 'matcha', 'sakura', 'yuzu']);

        // Unknown event rejected
        assert.deepEqual(rm.buildLandmarkEvent(uid, 'hack_world', {}), { ok: false, reason: 'INVALID_EVENT' });

        // Proximity check: player at valley (0,0) is too far from Itomori (125, -130) and Aburaya (-84, -46)
        assert.deepEqual(rm.buildLandmarkEvent(uid, 'itomori_kumihimo', {}), { ok: false, reason: 'NOT_AT_LANDMARK' });
        assert.deepEqual(rm.buildLandmarkEvent(uid, 'aburaya_herbal_brew', { recipeId: 'yuzu' }), { ok: false, reason: 'NOT_AT_LANDMARK' });

        // Move player to Aburaya zone -> invalid recipe still rejected, valid recipe passes
        rm.updatePlayerMovement(uid, { x: -84, y: 6.5, z: -46 }, 0, 'idle');
        assert.deepEqual(rm.buildLandmarkEvent(uid, 'aburaya_herbal_brew', { recipeId: 'lava' }), { ok: false, reason: 'INVALID_RECIPE' });
        const brewOk = rm.buildLandmarkEvent(uid, 'aburaya_herbal_brew', { recipeId: 'sakura' });
        assert.equal(brewOk.ok, true);
        assert.deepEqual(brewOk.payload, { recipeId: 'sakura' });

        // Cooldown >= 1200ms
        assert.equal(rm.takeLandmarkCooldown(uid, 'event', 10_000), true);
        assert.equal(rm.takeLandmarkCooldown(uid, 'event', 10_500), false);
        assert.equal(rm.takeLandmarkCooldown(uid, 'event', 11_199), false);
        assert.equal(rm.takeLandmarkCooldown(uid, 'event', 11_200), true);
        // Separate channel ('stamp') is independent
        assert.equal(rm.takeLandmarkCooldown(uid, 'stamp', 11_250), true);

        // ema_wish sanitization (<=120 chars, strips HTML/tags/control chars)
        const sanitized = sanitizeWishText('  <b>Hello</b> <script>alert("x")</script> ' + '★'.repeat(150));
        assert.ok(sanitized.length <= 120);
        assert.equal(/[<>`"'\\]/.test(sanitized), false);

        const emptyWish = rm.buildLandmarkEvent(uid, 'ema_wish', { text: '   <<<>>>   ' });
        assert.equal(emptyWish.ok, false);
        assert.equal(emptyWish.reason, 'INVALID_WISH');

        // 30-item rolling cap
        for (let i = 1; i <= 35; i++) {
            const res = rm.buildLandmarkEvent(uid, 'ema_wish', { text: `<b>Wish #${i}</b>` }, 20_000 + i);
            assert.equal(res.ok, true);
            assert.equal(res.payload.wish.text, `bWish #${i}/b`);
            assert.equal(res.payload.wish.author.includes('<'), false);
        }
        const stored = rm.getEmaWishes();
        assert.equal(stored.length, 30);
        assert.equal(stored[0].text, 'bWish #6/b');
        assert.equal(stored[29].text, 'bWish #35/b');
    });
});

describe('Item 59a: Wave 3A Living World modules', () => {
    test('npc-life-system.js getLandmarkTopicForNpc returns valid landmark-aware dialogue', async () => {
        const { getLandmarkTopicForNpc } = await import('../public/js/npc/npc-life-system.js');
        const t1 = getLandmarkTopicForNpc('lumina', 'aburaya_bath', { lang: 'en' });
        assert.equal(t1.npcId, 'lumina');
        assert.equal(t1.landmarkId, 'aburaya');
        assert.equal(typeof t1.title, 'string');
        assert.ok(Array.isArray(t1.lines) && t1.lines.length >= 1);
        assert.equal(typeof t1.emote, 'string');

        const t2 = getLandmarkTopicForNpc('sakura', 'itomori', { lang: 'vi' });
        assert.equal(t2.landmarkId, 'itomori');
        assert.equal(t2.title, t2.titleVi);
        assert.ok(t2.linesVi.length >= 1);

        const t3 = getLandmarkTopicForNpc('ren', 'valley', { seed: 2, lang: 'en' });
        assert.ok(typeof t3.landmarkId === 'string' && t3.landmarkId.length > 0);
    });

    test('wildlife-system.js getPetPrompt, petCat & birdInstancedMesh.castShadow === false', async () => {
        const THREE = await import('three');
        const { WildlifeSystem } = await import('../public/js/world/wildlife-system.js');
        const scene = new THREE.Scene();
        const terrain = { getTerrainHeight: () => 0.0 };
        const wildlife = new WildlifeSystem(scene, terrain, null);
        wildlife.build();

        assert.ok(wildlife.birdInstancedMesh, 'birdInstancedMesh must be created');
        assert.equal(wildlife.birdInstancedMesh.castShadow, false, 'birdInstancedMesh.castShadow must be false');
        assert.ok(wildlife.cats.length >= 1, 'Expected at least 1 pettable shrine cat');

        const cat = wildlife.cats[0];
        assert.equal(wildlife.getPetPrompt({ x: 999, y: 0, z: 999 }), null);

        const prompt = wildlife.getPetPrompt({ x: cat.position.x + 0.5, y: cat.position.y, z: cat.position.z });
        assert.ok(prompt, 'Expected pet prompt near shrine cat');
        assert.equal(prompt.catId, cat.id);
        assert.equal(prompt.type, 'pet_cat');

        const anims = [];
        const petRes = wildlife.petCat(cat.id, { retargeter: { setAnimation: a => anims.push(a) } });
        assert.equal(petRes.ok, true);
        assert.equal(petRes.petCount, 1);
        assert.deepEqual(anims, ['PetCat']);

        // Immediate repeat hits cooldown
        const repeatRes = wildlife.petCat(cat.id);
        assert.equal(repeatRes.ok, false);
        assert.equal(repeatRes.reason, 'cooldown');
    });

    test('firefly-swarm-system.js releaseRiverLantern max 16 cap & getLanternReleasePrompt', async () => {
        const THREE = await import('three');
        const { FireflySwarmSystem, RIVER_LANTERN_COLORS } = await import('../public/js/world/firefly-swarm-system.js');
        const { RIVER_HALF_WIDTH, riverCenterZ } = await import('../public/js/world/landmark-layout.js');
        const scene = new THREE.Scene();
        const swarm = new FireflySwarmSystem(scene);

        assert.deepEqual(Object.keys(RIVER_LANTERN_COLORS).sort(), ['gold', 'indigo', 'vermilion', 'white']);
        assert.equal(swarm.maxLanterns, 16);

        const colors = ['vermilion', 'gold', 'white', 'indigo'];
        for (let i = 0; i < 20; i++) {
            const res = swarm.releaseRiverLantern(colors[i % colors.length], { x: -10 + i * 1.2, z: 26 });
            assert.equal(res.color, colors[i % colors.length]);
            assert.ok(res.activeCount <= 16, `Active lanterns must never exceed 16, got ${res.activeCount}`);
        }
        assert.equal(swarm.getActiveLanternCount(), 16);

        // Prompt near riverbank vs far away
        const x = 6.0;
        const bankZ = riverCenterZ(x) + RIVER_HALF_WIDTH + 1.0;
        const prompt = swarm.getLanternReleasePrompt({ x, y: 0, z: bankZ });
        assert.ok(prompt, 'Expected riverbank lantern release prompt');
        assert.equal(prompt.actionId, 'river_lantern');
        assert.equal(swarm.getLanternReleasePrompt({ x: 150, y: 0, z: -150 }), null);
    });

    test('weather-system.js setRainWetness & getRainWetness', async () => {
        const THREE = await import('three');
        const { WeatherSystem } = await import('../public/js/world/weather-system.js');
        const scene = new THREE.Scene();
        const roadMat = new THREE.MeshStandardMaterial({ name: 'village_road_stone', roughness: 0.85, envMapIntensity: 0.9 });
        const roadMesh = new THREE.Mesh(new THREE.PlaneGeometry(4, 4), roadMat);
        roadMesh.name = 'village_road';
        scene.add(roadMesh);

        const weather = new WeatherSystem(scene);
        weather.registerWettableMaterial(roadMat);
        assert.equal(weather.getRainWetness(), 0);

        const wet = weather.setRainWetness(0.8);
        assert.equal(wet, 0.8);
        assert.equal(weather.getRainWetness(), 0.8);
        assert.equal(weather.uRainWetness.value, 0.8);
        assert.ok(roadMat.roughness < 0.85, 'Wetness should lower outdoor stone/road roughness');

        // Clamping & auto reset
        assert.equal(weather.setRainWetness(5.0), 1.0);
        assert.equal(weather.setRainWetness(-2.0), 0.0);
        weather.setRainWetness('auto');
        assert.equal(weather.rainWetnessOverride, null);
    });

    test('hud-widgets.js resolveInteractionIconKey, getInteractionIcon & renderContextualPromptBadge', async () => {
        const {
            resolveInteractionIconKey,
            getInteractionIcon,
            renderContextualPromptBadge
        } = await import('../public/js/hud-widgets.js');

        assert.equal(resolveInteractionIconKey('pet_cat', 'pet_cat_mikan'), 'pet_cat');
        assert.equal(resolveInteractionIconKey('', 'river_lantern'), 'river_lantern');
        assert.equal(resolveInteractionIconKey('', 'aburaya_herbal'), 'herbal_brew');
        assert.equal(resolveInteractionIconKey('', 'enoden_ride'), 'train_ride');
        assert.equal(resolveInteractionIconKey('', 'sky_binoculars'), 'binoculars');
        assert.equal(resolveInteractionIconKey('', 'unknown_xyz'), 'default');

        const svg = getInteractionIcon('pet_cat', 'pet_cat');
        assert.ok(svg.startsWith('<svg') && svg.includes('data-icon-key="pet_cat"'));
        // Verify emoji-free crisp SVG output
        assert.equal(/[\u{1F300}-\u{1FAFF}]/u.test(svg), false);

        const badge = renderContextualPromptBadge({
            key: 'e',
            type: 'herbal_brew',
            actionId: 'aburaya_herbal',
            label: '[E] Brew Herbal Bath',
            candidateCount: 3
        });
        assert.ok(badge.includes('tt-ctx-prompt-badge'));
        assert.ok(badge.includes('>E</kbd>'));
        assert.ok(badge.includes('Brew Herbal Bath'));
        assert.ok(badge.includes('data-icon-key="herbal_brew"'));
        assert.ok(badge.includes('+2'), 'Multi-prompt badge should indicate +2 additional nearby prompts');
        assert.equal(renderContextualPromptBadge(null), '');
    });

    test('photo-studio-modal.js STUDIO_FOCAL_LENGTHS, focalLengthToVerticalFov & 3 unlockable film filters', async () => {
        const THREE = await import('three');
        const {
            STUDIO_FOCAL_LENGTHS,
            STUDIO_FILTERS,
            focalLengthToVerticalFov,
            PhotoStudioModal
        } = await import('../public/js/ui/photo-studio-modal.js');

        assert.deepEqual(STUDIO_FOCAL_LENGTHS.map(f => f.mm), [24, 35, 50, 85]);
        const fovs = STUDIO_FOCAL_LENGTHS.map(f => focalLengthToVerticalFov(f.mm));
        for (let i = 1; i < fovs.length; i++) {
            assert.ok(fovs[i] < fovs[i - 1], 'Longer focal length must narrow vertical FOV');
        }
        assert.ok(fovs[0] > 50 && fovs[0] < 56);
        assert.ok(fovs[2] > 25 && fovs[2] < 29);

        const unlockables = STUDIO_FILTERS.filter(f => f.unlockable);
        assert.deepEqual(
            unlockables.map(f => f.id).sort(),
            ['ghibli_nostalgia', 'shinkai_gold', 'tokyo_night_800t']
        );

        const fakeCam = new THREE.PerspectiveCamera(60, 16 / 9, 0.1, 100);
        const studio = new PhotoStudioModal({ camera: fakeCam }, { headless: true });
        const appliedFov = studio.setFocalLength(50);
        assert.equal(fakeCam.fov, appliedFov);
        assert.equal(studio.setRuleOfThirds(true), true);
        assert.equal(studio.setDepthOfField(true), true);
        assert.equal(studio.isFilterUnlocked('original'), true);
        assert.equal(studio.isFilterUnlocked('shinkai_gold'), false);
    });

    test('animation-library.js & avatar-retargeter.js support all 7 new activity animations without throwing', async () => {
        const THREE = await import('three');
        const { AnimationLibrary } = await import('../public/js/animation/animation-library.js');
        const { AvatarRetargeter } = await import('../public/js/animation/avatar-retargeter.js');

        const activities = [
            { name: 'TieKumihimo', solver: 'solveTieKumihimo' },
            { name: 'PetCat', solver: 'solvePetCat' },
            { name: 'PourBucket', solver: 'solvePourBucket' },
            { name: 'RoastMarshmallow', solver: 'solveRoastMarshmallow' },
            { name: 'Binoculars', solver: 'solveBinoculars' },
            { name: 'ReleaseLantern', solver: 'solveReleaseLantern' },
            { name: 'EatRamen', solver: 'solveEatRamen' }
        ];

        for (const { name, solver } of activities) {
            assert.equal(typeof AnimationLibrary[solver], 'function', `AnimationLibrary.${solver} must exist`);
            const targets = {};
            AnimationLibrary[solver](1.25, targets, 0.78);
            const boneKeys = Object.keys(targets);
            assert.ok(boneKeys.length >= 4, `${name} should pose at least 4 bones`);
            for (const key of boneKeys) {
                const v = targets[key];
                if (typeof v === 'number') {
                    assert.ok(Number.isFinite(v), `${name}.${key} must be finite`);
                } else if (Array.isArray(v)) {
                    for (const n of v) assert.ok(Number.isFinite(n), `${name}.${key} component must be finite`);
                } else if (v && typeof v === 'object') {
                    for (const axis of ['x', 'y', 'z']) {
                        if (v[axis] !== undefined) assert.ok(Number.isFinite(v[axis]), `${name}.${key}.${axis} must be finite`);
                    }
                }
            }
        }

        const model = createMinimalHumanoidModel(THREE);
        const retargeter = new AvatarRetargeter(model);
        for (const { name } of activities) {
            assert.doesNotThrow(() => {
                retargeter.setAnimation(name);
                assert.equal(retargeter.currentAnim, name);
                retargeter.update(0.033, false, false, { windIntensity: 0.3 });
                retargeter.update(0.033, false, false, { windIntensity: 0.3 });
            }, `AvatarRetargeter should update ${name} cleanly`);
        }
    });
});
