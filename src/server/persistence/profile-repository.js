const fs = require('fs');
const path = require('path');
const { randomUUID } = require('crypto');
const { isDeepStrictEqual } = require('util');
const logger = require('../logger');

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
            'achievements', 'stats', 'unlockedRewards'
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

    getAllTopPlayers(limit = 10) {
        const all = Array.from((this.pending?.profiles || this.cache).values());
        all.sort((a, b) => (b.totalXp || 0) - (a.totalXp || 0));
        return structuredClone(all.slice(0, limit));
    }
}

module.exports = new ProfileRepository();
module.exports.ProfileRepository = ProfileRepository;
