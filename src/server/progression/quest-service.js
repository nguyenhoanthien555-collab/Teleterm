/**
 * TELETERM 3D — Quest progression and rewards.
 */

const { QUEST_DEFINITIONS } = require('./quest-definitions');
const xpService = require('./xp-service');
const profileRepo = require('../persistence/profile-repository');
const {
    RADII,
    getSeatAnchor,
    getObjectAnchor,
    getNpcSpots,
    isWithinRadius,
    isWithinAnySpot
} = require('../realtime/world-anchors');

const questsById = new Map(QUEST_DEFINITIONS.map(quest => [quest.id, quest]));
const trackingOrder = ['Q101', 'Q102', 'Q104', 'Q103', 'B202'];
const hostEvents = new Set([
    'terminal_command', 'command_counter', 'cli_command', 'tool_active',
    'use_tool', 'ai_prompt', 'verification_run'
]);
const toolAliases = {
    terminal: ['term', 'cli', 'powershell', 'bash', 'cmd'],
    codex: ['openai', 'chatgpt'],
    antigravity: ['agy', 'gemini'],
    ade: ['test', 'verification'],
    universal: ['ide', 'editor', 'code']
};

function normalizedText(value) {
    return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function normalizeTool(value) {
    const name = normalizedText(value);
    return Object.keys(toolAliases).find(tool => toolAliases[tool].includes(name)) || name;
}

function hasPrerequisites(def, state) {
    return !def.requires || def.requires.every(id => state.quests[id]?.status === 'COMPLETED');
}

function getStatus(def, state, options) {
    const { status } = state.quests[def.id];
    if (status === 'COMPLETED') return status;
    if (def.requiresHostTools && !options.canUseHostTools) return 'HOST_REQUIRED';
    if (!hasPrerequisites(def, state)) return 'LOCKED';
    if (def.phase && status !== 'READY_TO_CLAIM') {
        return def.phase === options.phase ? 'ACTIVE' : 'PHASE_LOCKED';
    }
    if (status !== 'LOCKED') return status;
    return def.autoAccept ? 'ACTIVE' : 'AVAILABLE';
}

function canTrack(status) {
    return status === 'ACTIVE' || status === 'READY_TO_CLAIM';
}

function withinRegion(position, target, radius) {
    return position && Number.isFinite(position.x) && Number.isFinite(position.z) &&
        Math.hypot(position.x - target.x, position.z - target.z) <= radius;
}

function matchesStep(step, eventType, data, options, profile = null) {
    const checkProximity = options.enforceProximity === true || options.position !== undefined;
    const inValley = !options.worldId || options.worldId === 'valley';
    const kioskRadius = options.enforceProximity === true ? RADII.kiosk : 2.5;
    if (step.type === 'inspect_hub_kiosk') {
        return (eventType === step.type && inValley && withinRegion(options.position, step.targetPos, kioskRadius)) ||
            (options.canUseHostTools && eventType === 'terminal_command');
    }
    if (step.type === 'run_world_diagnostics') {
        return (eventType === step.type && inValley && withinRegion(options.position, step.targetPos, kioskRadius)) ||
            (options.canUseHostTools && (eventType === 'verification_run' ||
                (eventType === 'terminal_command' && data.isTest === true)));
    }
    if (step.type === 'command_counter') {
        return ['terminal_command', 'command_counter', 'cli_command'].includes(eventType);
    }
    if (step.type === 'tool_active' || step.type === 'use_tool' || step.type === 'ai_prompt') {
        const matchingEvent = step.type === 'ai_prompt' ? eventType === 'ai_prompt' :
            ['use_tool', 'tool_active', 'ai_prompt'].includes(eventType);
        if (!matchingEvent) return false;
        const tools = [].concat(step.tool || step.target || []).map(normalizeTool);
        const tool = normalizeTool(data.tool);
        return Boolean(tool) && (tools.length === 0 || tools.includes(tool));
    }
    if (eventType !== step.type) return false;

    switch (eventType) {
        case 'talk_npc':
        case 'dance_near_npc': {
            const targetName = normalizedText(data.target || data.npcName || data.npcId);
            if (targetName !== normalizedText(step.target)) return false;
            if (!checkProximity) return true;
            if (!inValley) return false;
            const spots = getNpcSpots(step.target) || (step.targetPos ? [step.targetPos] : null);
            return spots ? isWithinAnySpot(options.position, spots, RADII.npc) : false;
        }
        case 'terminal_command':
            return true;
        case 'hold_item': {
            if ((data.itemId || data.id) !== step.itemId) return false;
            if (!checkProximity) return true;
            if (!inValley) return false;
            const ownsItem = Boolean(profile?.inventory?.some(item => item?.id === step.itemId));
            const anchor = getObjectAnchor(step.targetAnchorId) || step.targetPos;
            return ownsItem || (anchor ? isWithinRadius(options.position, anchor, RADII.vending) : false);
        }
        case 'drink_item': {
            if ((data.itemId || data.id) !== step.itemId) return false;
            if (!checkProximity) return true;
            if (!inValley) return false;
            if (step.itemId === 'drink_green_tea') {
                const mats = [getSeatAnchor('bamboo_tea_mat_1'), getSeatAnchor('bamboo_tea_mat_2')].filter(Boolean);
                return isWithinAnySpot(options.position, mats, RADII.seat);
            }
            return true;
        }
        case 'sit_anchor': {
            const anchorId = data.anchorId || data.id;
            const matched = Boolean((step.anchorId && anchorId === step.anchorId) ||
                (step.category && data.category === step.category));
            if (!matched) return false;
            if (!checkProximity) return true;
            if (!inValley) return false;
            if (step.anchorId) {
                const target = getSeatAnchor(step.anchorId) || step.targetPos;
                return target ? isWithinRadius(options.position, target, RADII.seat) : false;
            }
            if (step.category === 'tatami') {
                const mats = [getSeatAnchor('bamboo_tea_mat_1'), getSeatAnchor('bamboo_tea_mat_2')].filter(Boolean);
                return isWithinAnySpot(options.position, mats, RADII.seat);
            }
            const target = getSeatAnchor(anchorId) || step.targetPos;
            return target ? isWithinRadius(options.position, target, RADII.seat) : false;
        }
        case 'interact_object': {
            const target = data.target || data.objectId;
            if (target !== step.target) return false;
            if (!checkProximity) return true;
            if (!inValley) return false;
            const anchor = getObjectAnchor(target) || getObjectAnchor(step.targetAnchorId) || step.targetPos;
            return anchor ? isWithinRadius(options.position, anchor, RADII.object) : false;
        }
        case 'reach_region':
            return inValley && withinRegion(options.position, step.targetPos, step.radius);
        default:
            return false;
    }
}

class QuestService {
    getUserState(userId = 'default_user') {
        const saved = profileRepo.get(userId)?.questState;
        const state = saved || { activeQuestId: 'Q101' };
        state.quests ||= {};
        if (!Array.isArray(state.unlockedEmotes)) state.unlockedEmotes = ['wave'];
        if (!Array.isArray(state.unlockedLofiTracks)) state.unlockedLofiTracks = [];
        if (!Array.isArray(state.unlockedTitles)) state.unlockedTitles = [];

        for (const def of QUEST_DEFINITIONS) {
            state.quests[def.id] ||= { id: def.id, status: 'LOCKED', currentStepIndex: 0, stepProgress: {} };
            if (state.quests[def.id].status === 'COMPLETED' && def.rewards?.title &&
                !state.unlockedTitles.includes(def.rewards.title)) {
                state.unlockedTitles.push(def.rewards.title);
            }
        }
        return state;
    }

    persistState(userId, state) {
        const profile = profileRepo.getOrCreate(userId);
        profile.questState = state;
        profileRepo.save(profile);
    }

    buildClientState(state, options) {
        const quests = QUEST_DEFINITIONS.map(def => {
            const progress = state.quests[def.id];
            const status = getStatus(def, state, options);
            return {
                ...def,
                status,
                currentStepIndex: progress.currentStepIndex || 0,
                currentStep: def.steps[progress.currentStepIndex || 0] || null,
                stepProgress: progress.stepProgress || {},
                isCompleted: status === 'COMPLETED',
                isReadyToClaim: status === 'READY_TO_CLAIM',
                isActive: status === 'ACTIVE'
            };
        });
        const tracked = quests.find(q => q.id === state.activeQuestId && canTrack(q.status));
        const nextStory = trackingOrder.map(id => quests.find(q => q.id === id)).find(q => q && canTrack(q.status));
        return {
            activeQuest: tracked || nextStory || quests.find(q => canTrack(q.status)) || null,
            quests,
            unlockedEmotes: state.unlockedEmotes,
            unlockedLofiTracks: state.unlockedLofiTracks,
            unlockedTitles: state.unlockedTitles
        };
    }

    getClientQuestState(userId = 'default_user', options = {}) {
        return this.buildClientState(this.getUserState(userId), options);
    }

    acceptQuest(userId, questId, options = {}) {
        return this.trackQuest(userId, questId, options, true);
    }

    setActiveQuest(userId, questId, options = {}) {
        return this.trackQuest(userId, questId, options, false);
    }

    trackQuest(userId, questId, options, accept) {
        const def = questsById.get(questId);
        if (!def) return { success: false, error: 'quest_not_found' };
        return profileRepo.transaction(() => {
            const state = this.getUserState(userId);
            const status = getStatus(def, state, options);
            if (accept && status === 'AVAILABLE') {
                state.quests[questId].status = 'ACTIVE';
                state.quests[questId].acceptedAt = Date.now();
            } else if (!canTrack(status)) {
                return { success: false, error: status.toLowerCase() };
            }
            state.activeQuestId = questId;
            this.persistState(userId, state);
            const clientState = this.buildClientState(state, options);
            return { success: true, quest: clientState.activeQuest, activeQuest: clientState.activeQuest, state: clientState, clientState };
        });
    }

    grantRewards(userId, def, state) {
        const progress = state.quests[def.id];
        progress.status = 'COMPLETED';
        progress.completedAt = Date.now();
        if (state.activeQuestId === def.id) state.activeQuestId = null;

        const rewards = def.rewards || {};
        if (rewards.title && !state.unlockedTitles.includes(rewards.title)) {
            state.unlockedTitles.push(rewards.title);
        }
        if (rewards.unlockEmote && !state.unlockedEmotes.includes(rewards.unlockEmote)) {
            state.unlockedEmotes.push(rewards.unlockEmote);
        }
        if (rewards.unlockLofiTrack && !state.unlockedLofiTracks.some(track => track.id === rewards.unlockLofiTrack.id)) {
            state.unlockedLofiTracks.push(rewards.unlockLofiTrack);
        }
        const xpResult = rewards.xp ? xpService.awardDirectXp(userId, rewards.xp, `Quest Completed: ${def.id}`) : null;
        return { rewards, xpResult };
    }

    claimQuest(userId, questId, options = {}) {
        const def = questsById.get(questId);
        if (!def) return { success: false, error: 'quest_not_found' };
        return profileRepo.transaction(() => {
            const state = this.getUserState(userId);
            if (getStatus(def, state, options) !== 'READY_TO_CLAIM') {
                return { success: false, error: 'not_ready_to_claim' };
            }
            const award = this.grantRewards(userId, def, state);
            this.persistState(userId, state);
            const clientState = this.buildClientState(state, options);
            const quest = clientState.quests.find(item => item.id === questId);
            return { success: true, quest, claimedQuestId: questId, ...award, state: clientState, clientState };
        });
    }

    recordEvent(userId, eventType, data = {}, options = {}) {
        if (hostEvents.has(eventType) && !options.canUseHostTools) {
            return { success: false, error: 'host_required' };
        }
        return profileRepo.transaction(() => {
            const state = this.getUserState(userId);
            const updatedQuests = [];
            const completedSteps = [];
            const autoCompletedQuests = [];
            // Snapshot eligibility before processing the event. One action cannot complete steps in a quest it just unlocked.
            const active = QUEST_DEFINITIONS.filter(def => getStatus(def, state, options) === 'ACTIVE');

            const profile = profileRepo.get(userId);
            for (const def of active) {
                const progress = state.quests[def.id];
                const step = def.steps[progress.currentStepIndex || 0];
                if (!step || !matchesStep(step, eventType, data, options, profile)) continue;

                updatedQuests.push(def.id);
                if (step.type === 'command_counter') {
                    progress.stepProgress ||= {};
                    progress.stepProgress.count = (progress.stepProgress.count || 0) + 1;
                    if (progress.stepProgress.count < step.targetCount) continue;
                }
                progress.status = 'ACTIVE';
                progress.currentStepIndex = (progress.currentStepIndex || 0) + 1;
                progress.stepProgress = {};
                completedSteps.push({ questId: def.id, stepId: step.id });

                if (progress.currentStepIndex >= def.steps.length) {
                    const award = this.grantRewards(userId, def, state);
                    autoCompletedQuests.push({ id: def.id, title: def.title, ...award });
                }
            }

            if (updatedQuests.length) this.persistState(userId, state);
            const clientState = this.buildClientState(state, options);
            return {
                success: true,
                anyProgress: updatedQuests.length > 0,
                updatedQuests,
                completedSteps,
                autoCompletedQuests,
                state: clientState,
                clientState
            };
        });
    }

    deleteUserState(userId) {
        const profile = profileRepo.get(userId);
        if (!profile?.questState) return false;
        delete profile.questState;
        profileRepo.save(profile);
        return true;
    }
}

module.exports = new QuestService();
