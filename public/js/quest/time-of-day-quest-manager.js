/**
 * Presents phase quests from the same account state as the notice board.
 */
const PHASE_LABELS = {
    dawn: { en: 'Dawn', vi: 'Bình minh', icon: 'sun' },
    midday: { en: 'Midday', vi: 'Giữa trưa', icon: 'sun' },
    twilight: { en: 'Twilight', vi: 'Hoàng hôn', icon: 'sun-moon' },
    night: { en: 'Night', vi: 'Ban đêm', icon: 'moon' }
};

export class TimeOfDayQuestManager {
    constructor(dayNightCycle) {
        this.dayNightCycle = dayNightCycle;
        this.currentPhaseId = null;
    }

    update() {
        const manager = window.questManager;
        const phase = this.dayNightCycle?.getCurrentPhase()?.id;
        if (!manager?.isInitialized || !phase || phase === this.currentPhaseId) return;

        // Immediately clear stale toast from previous time phase
        if (this.toast) {
            this.toast.remove();
            this.toast = null;
        }
        this.currentPhaseId = phase;
        void manager.fetchState().then(state => {
            if (this.currentPhaseId !== phase) return;
            const quest = state?.quests.find(item => item.phase === phase && item.isActive);
            if (quest) this.showPhaseQuestToast(phase, quest, manager.getLang());
        });
    }

    onPlayerEmote(animation, world) {
        if (animation !== 'VibeDance' || this.dayNightCycle?.getCurrentPhase().id !== 'night') return;
        const quest = world.questManager?.quests.find(item => item.phase === 'night');
        if (!quest || quest.isCompleted) return;

        const target = quest.currentStep?.target.toLowerCase();
        const npc = world.npcs.find(actor => actor.userData.id === target);
        if (npc && npc.position.distanceTo(world.player.position) <= 3.5) {
            void world.questManager.recordEvent('dance_near_npc', { target });
        }
    }

    showPhaseQuestToast(phase, quest, lang) {
        this.toast?.remove();
        const label = PHASE_LABELS[phase];
        const toast = document.createElement('div');
        toast.className = 'tod-quest-toast animate-slide-in';
        toast.setAttribute('role', 'status');

        const heading = document.createElement('div');
        heading.className = 'tod-quest-phase';
        const icon = window.TeleTermIcons?.render(label.icon, { size: 14 });
        if (icon) heading.insertAdjacentHTML('beforeend', icon);
        const phaseName = document.createTextNode('');
        heading.append(phaseName);
        const title = document.createElement('strong');
        const details = document.createElement('p');
        const translate = event => {
            const language = event?.detail?.lang || lang;
            phaseName.textContent = label[language] || label.en;
            title.textContent = quest.title[language] || quest.title.en;
            details.textContent = `${quest.description[language] || quest.description.en} · +${quest.rewards.xp} XP`;
        };
        translate();
        window.addEventListener('teleterm-language-changed', translate);
        toast.append(heading, title, details);
        document.body.append(toast);
        this.toast = toast;
        setTimeout(() => {
            window.removeEventListener('teleterm-language-changed', translate);
            toast.remove();
        }, 5000);
    }
}
