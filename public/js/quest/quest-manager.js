/**
 * TELETERM 3D — CLIENT QUEST & GAMIFICATION MANAGER
 * Synchronizes with server-authoritative quest service, tracks live world objectives,
 * evaluates proximity to targets, and dispatches unlock rewards.
 */

import { audioContextManager } from '../core/audio-context-manager.js?v=46';

export class QuestManager {
    constructor(options = {}) {
        this.apiBase = options.apiBase || '/api/quests';
        this.onToast = options.onToast || console.log;
        
        // Quest state cache
        this.activeQuest = null;
        this.quests = [];
        this.unlockedEmotes = ['wave'];
        this.unlockedLofiTracks = [];

        this.posCheckInterval = null;
        this.isInitialized = false;
        this.pendingEvents = Promise.resolve();

        this.init();
    }

    async init() {
        await this.fetchState();
        this.bindEvents();
        this.startPositionTracker();
        this.isInitialized = true;
        console.log('[QuestManager] Initialized with', this.quests.length, 'quests. Active:', this.activeQuest?.id);
    }

    /**
     * Fetch full quest state from server
     */
    fetchState() {
        const result = this.pendingEvents.then(() => this.fetchQuestState());
        this.pendingEvents = result;
        return result;
    }

    getWorldPhase() {
        return window.dayNightCycleSystem?.getCurrentPhase().id || '';
    }

    async fetchQuestState() {
        try {
            const phase = this.getWorldPhase();
            const res = await fetch(`${this.apiBase}/state?phase=${encodeURIComponent(phase)}`);
            if (!res.ok) throw new Error(`HTTP ${res.status}`);
            const data = await res.json();
            
            this.activeQuest = data.activeQuest;
            this.quests = data.quests || [];
            this.unlockedEmotes = data.unlockedEmotes || ['wave'];
            this.unlockedLofiTracks = data.unlockedLofiTracks || [];

            this.dispatchUpdate();
            return data;
        } catch (err) {
            console.warn('[QuestManager] Failed to fetch quest state:', err);
            return null;
        }
    }

    /**
     * Record an event on the server
     */
    recordEvent(type, data = {}) {
        const event = this.pendingEvents.then(() => this.sendEvent(type, data));
        this.pendingEvents = event;
        return event;
    }

    async sendEvent(type, data) {
        try {
            const res = await fetch(`${this.apiBase}/event`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ eventType: type, data, phase: this.getWorldPhase() })
            });
            const resData = await res.json();
            if (!res.ok || !resData.success) return resData;

            if (resData.completedSteps?.length > 0) {
                // Play subtle objective complete sound if available
                this.playQuestStepSound();
            }

            if (resData.autoCompletedQuests?.length > 0) {
                // Fanfare & celebratory toast for auto-completed quests
                resData.autoCompletedQuests.forEach(ac => {
                    this.applyXpReward(ac.xpResult);
                    this.playQuestClaimFanfare();
                    const lang = this.getLang();
                    const titleStr = ac.title ? (ac.title[lang] || ac.title.en) : ac.id;
                    const rewards = ac.rewards || {};
                    let rewardText = `+${rewards.xp || 0} EXP`;
                    if (rewards.title) {
                        const titleStr = lang === 'vi' ? (rewards.titleVi || rewards.title) : rewards.title;
                        rewardText += ` • [Title] ${titleStr}`;
                    }
                    if (rewards.unlockEmoteName) {
                        rewardText += ` • [Emote] ${rewards.unlockEmoteName}`;
                    }
                    const toastMsg = lang === 'vi' 
                        ? `Hoàn thành: ${titleStr}!\n${rewardText}`
                        : `Completed: ${titleStr}!\n${rewardText}`;
                    if (this.onToast) this.onToast(toastMsg, 'success');

                    window.dispatchEvent(new CustomEvent('teleterm:quest-claimed', {
                        detail: { quest: ac, rewards }
                    }));

                    if (rewards.unlockLofiTrack && window.lofiEngine) {
                        try {
                            if (typeof window.lofiEngine.unlockTrack === 'function') {
                                window.lofiEngine.unlockTrack(rewards.unlockLofiTrack);
                            }
                        } catch (e) {}
                    }
                });
            }

            // If quest state changed, update local cache
            const state = resData.state || resData.clientState;
            if (state && (resData.anyProgress || this.quests.length === 0)) {
                this.activeQuest = state.activeQuest;
                this.quests = state.quests || [];
                this.unlockedEmotes = state.unlockedEmotes || this.unlockedEmotes;
                this.unlockedLofiTracks = state.unlockedLofiTracks || this.unlockedLofiTracks;
                this.dispatchUpdate();
            }

            return resData;
        } catch (err) {
            console.warn('[QuestManager] Error recording event:', err);
            return null;
        }
    }

    /**
     * Accept a quest
     */
    async acceptQuest(questId) {
        try {
            const res = await fetch(`${this.apiBase}/accept`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ questId, phase: this.getWorldPhase() })
            });
            const data = await res.json();
            const state = data.state || data.clientState;
            if (data.success && state) {
                this.activeQuest = state.activeQuest;
                this.quests = state.quests;
                this.dispatchUpdate();
                
                const lang = this.getLang();
                const q = this.quests.find(item => item.id === questId);
                const title = q ? (q.title[lang] || q.title.en) : questId;
                const msg = lang === 'vi' ? `Đã nhận nhiệm vụ: ${title}` : `Accepted Quest: ${title}`;
                if (this.onToast) this.onToast(msg, 'info');
            }
            return data;
        } catch (err) {
            console.error('[QuestManager] acceptQuest failed:', err);
            return null;
        }
    }

    /**
     * Set a quest as currently tracked active quest
     */
    async setActiveQuest(questId) {
        try {
            const res = await fetch(`${this.apiBase}/set-active`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ questId, phase: this.getWorldPhase() })
            });
            const data = await res.json();
            const state = data.state || data.clientState;
            if (data.success && state) {
                this.activeQuest = state.activeQuest;
                this.dispatchUpdate();
            }
            return data;
        } catch (err) {
            console.error('[QuestManager] setActiveQuest failed:', err);
            return null;
        }
    }

    /**
     * Claim completed quest rewards
     */
    async claimQuest(questId) {
        try {
            const res = await fetch(`${this.apiBase}/claim`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ questId, phase: this.getWorldPhase() })
            });
            const data = await res.json();
            if (data.success) {
                this.applyXpReward(data.xpResult);
                // Update local state
                const state = data.state || data.clientState;
                if (state) {
                    this.activeQuest = state.activeQuest;
                    this.quests = state.quests;
                    this.unlockedEmotes = state.unlockedEmotes;
                    this.unlockedLofiTracks = state.unlockedLofiTracks;
                }

                // Celebrate claim with audio & visual effects
                this.playQuestClaimFanfare();

                const lang = this.getLang();
                const q = data.quest;
                const title = q ? (q.title[lang] || q.title.en) : questId;
                const rewards = data.rewards || {};
                
                // Construct celebration toast
                let rewardText = `+${rewards.xp || 0} EXP`;
                if (rewards.title) {
                    const titleStr = lang === 'vi' ? (rewards.titleVi || rewards.title) : rewards.title;
                    rewardText += ` • [Title] ${titleStr}`;
                }
                if (rewards.unlockEmoteName) {
                    rewardText += ` • [Emote] ${rewards.unlockEmoteName}`;
                }

                const toastMsg = lang === 'vi' 
                    ? `Hoàn thành: ${title}!\n${rewardText}`
                    : `Completed: ${title}!\n${rewardText}`;

                if (this.onToast) this.onToast(toastMsg, 'success');

                // Trigger celebration event
                window.dispatchEvent(new CustomEvent('teleterm:quest-claimed', {
                    detail: { quest: q, rewards }
                }));

                // Unlock LoFi track if provided
                if (rewards.unlockLofiTrack && window.lofiEngine) {
                    try {
                        if (typeof window.lofiEngine.unlockTrack === 'function') {
                            window.lofiEngine.unlockTrack(rewards.unlockLofiTrack);
                        }
                    } catch (e) {}
                }

                this.dispatchUpdate();
            }
            return data;
        } catch (err) {
            console.error('[QuestManager] claimQuest failed:', err);
            return null;
        }
    }

    /**
     * Calculate live distance to active quest objective target
     */
    getDistanceToActiveTarget(playerPos) {
        if (!playerPos) return null;
        const targetPos = this.getActiveTargetPosition();
        if (!targetPos) return null;

        const dx = playerPos.x - targetPos.x;
        const dz = playerPos.z - targetPos.z;
        return Math.hypot(dx, dz);
    }

    getActiveTargetPosition() {
        const step = this.activeQuest?.currentStep;
        const world = window.openWorld3D;
        if (!step) return null;
        if (step.type === 'talk_npc' || step.type === 'dance_near_npc') {
            const npc = world?.npcs.find(candidate => candidate.userData.id === step.target.toLowerCase());
            if (npc) return npc.position;
        }
        return world?.interactionManager?.getAnchor(step.targetAnchorId)?.position || step.targetPos || null;
    }

    applyXpReward(result) {
        if (!result || result.totalXp < (window.xpHud?.totalXp || 0)) return;
        const profile = window.multiplayerClient?.myProfile;
        if (profile) {
            const { level, title, totalXp, currentLevelXp, nextLevelReq } = result;
            Object.assign(profile, { level, title, totalXp, currentLevelXp, nextLevelReq });
        }
        window.xpHud?.updateProgression(result);
    }

    /**
     * Bind system-wide developer and exploration events
     */
    bindEvents() {
        // 1. Terminal commands (e.g. version checks, git, build)
        window.addEventListener('teleterm:command-executed', (e) => {
            const cmd = e.detail?.command || '';
            if (cmd) {
                this.recordEvent('terminal_command', {
                    isTest: /npm\s+(?:run\s+)?test|jest|mocha|vitest|pytest/i.test(cmd)
                });
            }
        });

        // 2. ADE Verification Run
        window.addEventListener('teleterm:verification-status', (e) => {
            this.recordEvent('verification_run', { status: e.detail?.status || 'passed' });
        });

        // 3. Sitting at anchors (Tatami, Benches, Desks)
        window.addEventListener('teleterm:sit-down', (e) => {
            this.recordEvent('sit_anchor', {
                category: e.detail?.category || null,
                anchorId: e.detail?.anchorId || null
            });
        });

        // 4. Consuming items (Tea, Coffee)
        window.addEventListener('teleterm:drink-item', (e) => {
            this.recordEvent('drink_item', { itemId: e.detail?.itemId || null });
        });

        // 5. Holding items (Hotbar selection)
        window.addEventListener('teleterm:hotbar-select', (e) => {
            const item = e.detail?.item;
            if (item) {
                this.recordEvent('hold_item', { itemId: item.id });
            }
        });

        // 6. NPC Interaction
        window.addEventListener('teleterm:npc-talk', (e) => {
            this.recordEvent('talk_npc', { target: e.detail?.npcId || e.detail?.npcName });
        });

        // 7. Object interaction (Bicycle, Vending)
        window.addEventListener('teleterm:interact-object', (e) => {
            this.recordEvent('interact_object', { target: e.detail?.target });
        });

        // 8. Tool / Workspace Active (Terminal, Codex, Antigravity, ADE, Universal)
        window.addEventListener('teleterm:tool-active', (e) => {
            const tool = e.detail?.tool;
            if (tool) {
                this.recordEvent('tool_active', { tool });
            }
        });

        // 9. AI Copilot Prompt sent (Codex, Antigravity)
        window.addEventListener('teleterm:ai-prompt', (e) => {
            const tool = e.detail?.tool;
            if (tool) {
                this.recordEvent('ai_prompt', { tool });
            }
        });

        // 10. Language changes
        window.addEventListener('teleterm-language-changed', () => {
            this.dispatchUpdate();
        });
    }

    /**
     * Start periodic position checker for geographic objectives
     */
    startPositionTracker() {
        if (this.posCheckInterval) clearInterval(this.posCheckInterval);
        this.posCheckInterval = setInterval(() => {
            const pos = window.openWorld3D?.player?.position;
            if (!pos || this.checkingRegion) return;
            const nearby = this.quests.some(quest => {
                const step = quest.currentStep;
                return quest.isActive && step?.type === 'reach_region' &&
                    Math.hypot(pos.x - step.targetPos.x, pos.z - step.targetPos.z) <= step.radius;
            });
            if (!nearby) return;

            this.checkingRegion = true;
            this.recordEvent('reach_region').finally(() => { this.checkingRegion = false; });
        }, 1200);
    }

    /**
     * Notify listeners that quest state changed
     */
    dispatchUpdate() {
        window.dispatchEvent(new CustomEvent('teleterm:quest-updated', {
            detail: {
                activeQuest: this.activeQuest,
                quests: this.quests,
                unlockedEmotes: this.unlockedEmotes,
                unlockedLofiTracks: this.unlockedLofiTracks
            }
        }));
    }

    /**
     * Current language helper
     */
    getLang() {
        return (window.TeleTermI18n && window.TeleTermI18n.currentLang) || 'en';
    }

    /**
     * Procedural Web Audio: Step Completion Chime
     */
    playQuestStepSound() {
        try {
            const ctx = audioContextManager.getContext();
            if (!ctx) return;
            const t = ctx.currentTime;
            [
                { freq: 880, time: 0.0, dur: 0.15 },
                { freq: 1174.66, time: 0.12, dur: 0.25 }
            ].forEach(note => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'sine';
                osc.frequency.setValueAtTime(note.freq, t + note.time);
                gain.gain.setValueAtTime(0.18, t + note.time);
                gain.gain.exponentialRampToValueAtTime(0.001, t + note.time + note.dur);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(t + note.time);
                osc.stop(t + note.time + note.dur);
            });
        } catch (e) {}
    }

    /**
     * Procedural Web Audio: Fanfare for Quest Claim
     */
    playQuestClaimFanfare() {
        try {
            const ctx = audioContextManager.getContext();
            if (!ctx) return;
            const t = ctx.currentTime;
            // Radiant major chord fanfare (Genshin impact aesthetic)
            [
                { freq: 523.25, time: 0.00, dur: 0.22 }, // C5
                { freq: 659.25, time: 0.14, dur: 0.22 }, // E5
                { freq: 783.99, time: 0.28, dur: 0.35 }, // G5
                { freq: 1046.50, time: 0.44, dur: 0.70 } // C6
            ].forEach(note => {
                const osc = ctx.createOscillator();
                const gain = ctx.createGain();
                osc.type = 'triangle';
                osc.frequency.setValueAtTime(note.freq, t + note.time);
                gain.gain.setValueAtTime(0.22, t + note.time);
                gain.gain.exponentialRampToValueAtTime(0.0001, t + note.time + note.dur);
                osc.connect(gain);
                gain.connect(ctx.destination);
                osc.start(t + note.time);
                osc.stop(t + note.time + note.dur);
            });
        } catch (e) {}
    }
}
