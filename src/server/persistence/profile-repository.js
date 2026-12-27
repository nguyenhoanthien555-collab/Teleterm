const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');
const { isDeepStrictEqual } = require('util');
const logger = require('../logger');
const {
    PILGRIMAGE_XP,
    PILGRIMAGE_LANDMARKS,
    PILGRIMAGE_MILESTONES,
    HERBAL_RECIPES,
    LANDMARK_FISH,
    getPilgrimageLandmark
} = require('../progression/quest-definitions');

const dataDir = process.env.TELETERM_USER_DATA_PATH || path.join(__dirname, '../../../');
const DB_PATH = path.join(dataDir, '.dev_metaverse_profiles.json');

function writeAtomically(file, contents) {
    const temp = `${file}.${process.pid}.${randomUUID()}.tmp`;
    let descriptor;
    try {
        descriptor = fs.openSync(temp, 'wx', 0o600);
        fs.writeFileSync(descriptor, contents, 'utf8');
        fs.fsyncSync(descriptor);
        fs.closeSync(descriptor);
        descriptor = undefined;
        fs.renameSync(temp, file);
    } finally {
        if (descriptor !== undefined) fs.closeSync(descriptor);
        try { fs.unlinkSync(temp); } catch (error) {
            if (error.code !== 'ENOENT') throw error;
        }
    }
}

function readFile(file) {
    try {
        return fs.readFileSync(file, 'utf8');
    } catch (error) {
        if (error.code === 'ENOENT') return null;
        throw error;
    }
}

function readProfiles(contents) {
    const data = JSON.parse(contents);
    if (!data || typeof data !== 'object' || Array.isArray(data) ||
        Object.entries(data).some(([id, profile]) => !profile || typeof profile !== 'object' || profile.id !== id)) {
        throw new Error('Invalid profile store format');
    }
    return new Map(Object.entries(data));
}

const PILGRIMAGE_VERSION = 1;
const PILGRIMAGE_MILESTONE_COUNTS = Object.freeze(Object.keys(PILGRIMAGE_MILESTONES).map(Number).sort((a, b) => a - b));
const PILGRIMAGE_ACTIVITY_KEYS = new Set(
    PILGRIMAGE_LANDMARKS.flatMap(landmark => landmark.activities.map(activity => `${landmark.id}:${activity}`))
);

function uniqueAllowed(value, allowed) {
    const list = Array.isArray(value) ? value : [];
    return [...new Set(list.filter(item => typeof item === 'string' && allowed.has(item)))];
}

function createEmptyPilgrimage() {
    return {
        version: PILGRIMAGE_VERSION,
        stamps: {},
        activities: [],
        herbalRecipes: [],
        landmarkFish: [],
        milestoneRewards: { claimed: [], items: [], filters: [], title: null, titleVi: null, aura: false }
    };
}

/** Backward-compatible loader: tolerates missing / legacy / corrupted shapes and never throws. */
function normalizePilgrimage(raw) {
    const result = createEmptyPilgrimage();
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return result;
    const landmarkIds = new Set(PILGRIMAGE_LANDMARKS.map(landmark => landmark.id));
    if (Array.isArray(raw.stamps)) {
        for (const id of uniqueAllowed(raw.stamps, landmarkIds)) result.stamps[id] = { at: null };
    } else if (raw.stamps && typeof raw.stamps === 'object') {
        for (const id of Object.keys(raw.stamps)) {
            if (!landmarkIds.has(id) || !raw.stamps[id]) continue;
            const at = raw.stamps[id].at;
            result.stamps[id] = { at: typeof at === 'string' ? at.slice(0, 40) : null };
        }
    }
    result.activities = uniqueAllowed(raw.activities, PILGRIMAGE_ACTIVITY_KEYS);
    result.herbalRecipes = uniqueAllowed(raw.herbalRecipes, new Set(HERBAL_RECIPES));
    result.landmarkFish = uniqueAllowed(raw.landmarkFish, new Set(Object.keys(LANDMARK_FISH)));
    const rewards = raw.milestoneRewards && typeof raw.milestoneRewards === 'object' ? raw.milestoneRewards : {};
    const allItems = new Set(PILGRIMAGE_MILESTONE_COUNTS.flatMap(count => PILGRIMAGE_MILESTONES[count].items));
    const allFilters = new Set(PILGRIMAGE_MILESTONE_COUNTS.flatMap(count => PILGRIMAGE_MILESTONES[count].filters));
    result.milestoneRewards = {
        claimed: [...new Set((Array.isArray(rewards.claimed) ? rewards.claimed : [])
            .filter(count => PILGRIMAGE_MILESTONE_COUNTS.includes(count)))].sort((a, b) => a - b),
        items: uniqueAllowed(rewards.items, allItems),
        filters: uniqueAllowed(rewards.filters, allFilters),
        title: typeof rewards.title === 'string' ? rewards.title.slice(0, 48) : null,
        titleVi: typeof rewards.titleVi === 'string' ? rewards.titleVi.slice(0, 48) : null,
        aura: rewards.aura === true
    };
    return result;
}

/** Client-facing view (stamps become an id array for the 0/7 -> 7/7 hanko). */
function pilgrimageSnapshot(raw) {
    const state = normalizePilgrimage(raw);
    const stamps = Object.keys(state.stamps);
    return {
        stamps,
        stampCount: stamps.length,
        total: PILGRIMAGE_LANDMARKS.length,
        stampDates: Object.fromEntries(stamps.map(id => [id, state.stamps[id].at])),
        activities: state.activities,
        herbalRecipes: state.herbalRecipes,
        landmarkFish: state.landmarkFish,
        milestoneRewards: state.milestoneRewards
    };
}

class ProfileRepository {
    constructor(filePath = DB_PATH) {
        this.filePath = filePath;
        this.backupPath = `${filePath}.bak`;
        this.cache = new Map();
        this.pending = null;
        this.init();
    }

    init() {
        try {
            this.diskContents = readFile(this.filePath);
            if (this.diskContents !== null) {
                try {
                    this.cache = readProfiles(this.diskContents);
                    this.committedContents = this.diskContents;
                    this.available = true;
                    return;
                } catch (error) {
                    logger.warn('[ProfileRepository] Primary profile store needs recovery:', error.message);
                }
            }
            const backup = readFile(this.backupPath);
            if (backup !== null) {
                this.cache = readProfiles(backup);
                this.committedContents = backup;
                this.available = true;
                this.commit(this.cache);
                logger.warn('[ProfileRepository] Recovered profiles from the last committed backup.');
                return;
            }
            if (this.diskContents !== null) throw new Error('No valid profile backup is available');
            this.cache = new Map();
            this.committedContents = null;
            this.available = true;
        } catch (error) {
            this.available = false;
            logger.error('[ProfileRepository] Profile store unavailable:', error.message);
        }
    }

    storeError(cause) {
        const error = new Error('Profile store unavailable', { cause });
        error.code = 'profile_store_unavailable';
        return error;
    }

    isReady() {
        return this.available;
    }

    commit(profiles) {
        if (!this.available) throw this.storeError();
        try {
            const directory = path.dirname(this.filePath);
            fs.mkdirSync(directory, { recursive: true });
            if (readFile(this.filePath) !== this.diskContents) {
                throw new Error('Profile store changed outside the active process');
            }
            const contents = JSON.stringify(Object.fromEntries(profiles), null, 2);
            if (this.committedContents !== null) writeAtomically(this.backupPath, this.committedContents);
            writeAtomically(this.filePath, contents);
            if (process.platform !== 'win32') {
                const descriptor = fs.openSync(directory, 'r');
                try { fs.fsyncSync(descriptor); } finally { fs.closeSync(descriptor); }
            }
            this.diskContents = contents;
            this.committedContents = contents;
            this.cache = profiles;
        } catch (error) {
            logger.error('[ProfileRepository] Failed to commit profiles:', error.message);
            throw this.storeError(error);
        }
    }

    transaction(operation) {
        if (this.pending) return operation();
        const pending = { profiles: new Map(this.cache), dirty: false, callbacks: [] };
        this.pending = pending;
        let result;
        try {
            result = operation();
            if (result?.then) throw new TypeError('Profile transactions must complete synchronously');
            if (pending.dirty) this.commit(pending.profiles);
        } finally {
            this.pending = null;
        }
        for (const callback of pending.callbacks) {
            try { callback(); } catch (error) {
                logger.error('[ProfileRepository] Post-commit callback failed:', error.message);
            }
        }
        return result;
    }

    afterCommit(callback) {
        if (this.pending) this.pending.callbacks.push(callback);
        else callback();
    }

    get(userId) {
        const profile = (this.pending?.profiles || this.cache).get(userId);
        return profile ? structuredClone(profile) : null;
    }

    getOrCreate(userId, fallbackInfo = {}) {
        if (!userId) return null;
        let profile = this.get(userId);
        if (!profile) {
            profile = {
                id: userId,
                username: fallbackInfo.username || 'Coder_' + userId.slice(0, 5),
                displayName: fallbackInfo.displayName || fallbackInfo.username || 'Coder_' + userId.slice(0, 5),
                avatarUrl: fallbackInfo.avatarUrl || null,
                presetId: fallbackInfo.presetId || 'sakura_alice',
                customColors: fallbackInfo.customColors || {
                    hair: '#e2e8f0',
                    eyes: '#38bdf8',
                    outfit: '#38bdf8',
                    aura: '#00f0ff'
                },
                customModelUrl: null,
                level: 1,
                totalXp: 0,
                currentLevelXp: 0,
                title: 'Novice',
                teleCoins: typeof fallbackInfo.teleCoins === 'number' ? fallbackInfo.teleCoins : 120,
                inventory: fallbackInfo.inventory || [null, null, null, null, null, null, null, null, null],
                equippedItem: fallbackInfo.equippedItem || null,
                achievements: ['first_steps'],
                stats: {
                    commandsExecuted: 0,
                    buildsPassed: 0,
                    testsPassed: 0,
                    aiChats: 0,
                    focusMinutes: 0
                },
                pilgrimage: createEmptyPilgrimage(),
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString()
            };
            this.save(profile);
        }
        if (!profile.inventory) {
            profile.inventory = [null, null, null, null, null, null, null, null, null];
        }
        if (typeof profile.teleCoins !== 'number') {
            profile.teleCoins = 120;
        }
        if (profile.title === 'Script Novice') {
            profile.title = 'Novice';
        }
        // Older profiles predate the Goshuincho: default the sub-object safely on load.
        profile.pilgrimage = normalizePilgrimage(profile.pilgrimage);
        return profile;
    }

    save(profile) {
        if (!profile?.id) return;
        return this.transaction(() => {
            const previous = this.pending.profiles.get(profile.id);
            const revision = previous?.inventoryRevision ?? 0;
            const inventoryChanged = previous && (!isDeepStrictEqual(previous.inventory, profile.inventory) ||
                !isDeepStrictEqual(previous.equippedItem, profile.equippedItem));
            profile.inventoryRevision = revision + (inventoryChanged ? 1 : 0);
            profile.updatedAt = new Date().toISOString();
            this.pending.profiles.set(profile.id, structuredClone(profile));
            this.pending.dirty = true;
        });
    }

    delete(userId) {
        try {
            return this.transaction(() => {
                const removed = this.pending.profiles.delete(userId);
                if (removed) this.pending.dirty = true;
                return removed;
            });
        } catch (error) {
            if (error.code !== 'profile_store_unavailable') throw error;
            return false;
        }
    }

    claimLegacyProfile(legacyId, accountId, provider) {
        if (!legacyId || !accountId || legacyId === accountId) return { success: false, error: 'invalid_profile_claim' };
        const legacy = this.cache.get(legacyId);
        const account = this.cache.get(accountId);
        if (!legacy || legacy.verifiedAccount || !account?.verifiedAccount) return { success: false, error: 'profile_claim_not_available' };
        const accountHasProgress = (account.totalXp || 0) > 0 || (account.level || 1) > 1 ||
            (Array.isArray(account.achievements) && account.achievements.some(item => item !== 'first_steps')) ||
            (Array.isArray(account.inventory) && account.inventory.some(item => item && item.id !== 'item_bamboo_rod'));
        if (accountHasProgress) return { success: false, error: 'target_profile_has_progress' };
        const transferableFields = [
            'username', 'displayName', 'avatarUrl', 'presetId', 'customColors', 'customModelUrl',
            'level', 'totalXp', 'currentLevelXp', 'title', 'inventory', 'equippedItem',
            'achievements', 'stats', 'unlockedRewards', 'pilgrimage'
        ];
        const claimed = { ...account };
        for (const field of transferableFields) if (legacy[field] !== undefined) claimed[field] = legacy[field];
        claimed.starterRodGranted = Boolean(claimed.inventory?.some(item => item?.id === 'item_bamboo_rod'));
        const safeName = value => typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f]/g, '').trim().slice(0, 30) : '';
        claimed.displayName = safeName(claimed.displayName) || account.displayName;
        claimed.username = safeName(claimed.username) || claimed.displayName;
        if (typeof claimed.presetId !== 'string' || !/^[a-z0-9_-]{1,64}$/i.test(claimed.presetId)) claimed.presetId = 'sakura_alice';
        const sourceColors = claimed.customColors && typeof claimed.customColors === 'object' && !Array.isArray(claimed.customColors) ? claimed.customColors : {};
        claimed.customColors = Object.fromEntries(['hair', 'eyes', 'outfit', 'aura']
            .filter(key => typeof sourceColors[key] === 'string' && /^#[0-9a-f]{6}$/i.test(sourceColors[key]))
            .map(key => [key, sourceColors[key]]));
        if (claimed.customModelUrl && !/^\/models\/custom\/[a-z0-9_.-]+\.(glb|vrm)$/i.test(claimed.customModelUrl)) claimed.customModelUrl = null;
        if (claimed.avatarUrl && !(typeof claimed.avatarUrl === 'string' && /^https:\/\//i.test(claimed.avatarUrl))) claimed.avatarUrl = null;
        claimed.id = accountId;
        claimed.verifiedAccount = true;
        claimed.authProvider = provider;
        claimed.updatedAt = new Date().toISOString();
        try {
            this.transaction(() => {
                this.save(claimed);
                this.pending.profiles.delete(legacyId);
            });
        } catch (error) {
            if (error.code !== 'profile_store_unavailable') throw error;
            return { success: false, error: 'profile_store_unavailable' };
        }
        return { success: true, profile: claimed };
    }

    getPilgrimage(userId) {
        const profile = this.get(userId);
        return pilgrimageSnapshot(profile?.pilgrimage);
    }

    /**
     * Record a landmark stamp / activity. Idempotent: XP is reported only for NEW progress.
     * The caller (gateway) validates physical presence and awards `xp` inside the same transaction.
     */
    recordPilgrimage(userId, { landmarkId, activityId = 'arrive', recipeId = null } = {}) {
        const landmark = getPilgrimageLandmark(landmarkId);
        if (!userId || !landmark || !landmark.activities.includes(activityId)) {
            return { ok: false, reason: 'invalid_activity' };
        }
        if (activityId === 'herbal_brew' && recipeId !== null && !HERBAL_RECIPES.includes(recipeId)) {
            return { ok: false, reason: 'invalid_recipe' };
        }
        return this.transaction(() => {
            const profile = this.getOrCreate(userId);
            if (!profile) return { ok: false, reason: 'profile_not_found' };
            const state = profile.pilgrimage;
            const result = {
                ok: true, landmarkId, activityId, newStamp: false, newActivity: false,
                newRecipe: null, milestonesUnlocked: [], xp: 0
            };
            if (!state.stamps[landmark.id]) {
                state.stamps[landmark.id] = { at: new Date().toISOString() };
                result.newStamp = true;
                result.xp += PILGRIMAGE_XP.stamp;
            }
            const key = `${landmark.id}:${activityId}`;
            if (!state.activities.includes(key)) {
                state.activities.push(key);
                result.newActivity = true;
                if (activityId !== 'arrive') result.xp += PILGRIMAGE_XP.activity;
            }
            if (activityId === 'herbal_brew' && recipeId && !state.herbalRecipes.includes(recipeId)) {
                state.herbalRecipes.push(recipeId);
                result.newRecipe = recipeId;
            }
            const count = Object.keys(state.stamps).length;
            const rewards = state.milestoneRewards;
            for (const threshold of PILGRIMAGE_MILESTONE_COUNTS) {
                if (count < threshold || rewards.claimed.includes(threshold)) continue;
                const milestone = PILGRIMAGE_MILESTONES[threshold];
                rewards.claimed.push(threshold);
                for (const item of milestone.items) if (!rewards.items.includes(item)) rewards.items.push(item);
                for (const filter of milestone.filters) if (!rewards.filters.includes(filter)) rewards.filters.push(filter);
                if (milestone.items.includes('golden_pilgrim_aura')) rewards.aura = true;
                if (milestone.title) {
                    rewards.title = milestone.title;
                    rewards.titleVi = milestone.titleVi || null;
                    const questState = profile.questState && typeof profile.questState === 'object'
                        ? profile.questState
                        : (profile.questState = { activeQuestId: 'Q101', quests: {} });
                    if (!Array.isArray(questState.unlockedTitles)) questState.unlockedTitles = [];
                    if (!questState.unlockedTitles.includes(milestone.title)) questState.unlockedTitles.push(milestone.title);
                }
                result.milestonesUnlocked.push(threshold);
                result.xp += PILGRIMAGE_XP.milestone[threshold] || 0;
            }
            rewards.claimed.sort((a, b) => a - b);
            if (result.newStamp || result.newActivity || result.newRecipe || result.milestonesUnlocked.length) {
                this.save(profile);
            }
            result.pilgrimage = pilgrimageSnapshot(profile.pilgrimage);
            return result;
        });
    }

    /** Persist discovery of one of the 6 landmark-exclusive fish species. */
    recordLandmarkFish(userId, fishId) {
        if (!userId || typeof fishId !== 'string' || !Object.hasOwn(LANDMARK_FISH, fishId)) {
            return { ok: false, reason: 'invalid_fish' };
        }
        return this.transaction(() => {
            const profile = this.getOrCreate(userId);
            if (!profile) return { ok: false, reason: 'profile_not_found' };
            const isNew = !profile.pilgrimage.landmarkFish.includes(fishId);
            if (isNew) {
                profile.pilgrimage.landmarkFish.push(fishId);
                this.save(profile);
            }
            return { ok: true, fishId, isNew, pilgrimage: pilgrimageSnapshot(profile.pilgrimage) };
        });
    }

    getAllTopPlayers(limit = 10) {
        const all = Array.from((this.pending?.profiles || this.cache).values());
        all.sort((a, b) => (b.totalXp || 0) - (a.totalXp || 0));
        return structuredClone(all.slice(0, limit));
    }
}

module.exports = new ProfileRepository();
module.exports.ProfileRepository = ProfileRepository;
