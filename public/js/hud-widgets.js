/**
 * TELETERM HUD WIDGETS & CONTEXTUAL INTERACTION PROMPT BADGES (Item 58)
 * Hardware telemetry monitoring, session list management, system actions hub,
 * and crisp SVG/emoji-free contextual world interaction icons & prompt badges.
 */

const escapeHtml = (value) => String(value ?? '').replace(/[&<>"']/g, ch => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]
));

/**
 * Crisp geometric SVG paths matching TeleTerm's emerald/cream VI (emoji-free, 24x24 viewBox).
 */
const INTERACTION_ICON_PATHS = Object.freeze({
    sit: '<path d="M5 13h14M7 13v6M17 13v6M6 10h12v3H6z"/><path d="M8 10V7.5a1.5 1.5 0 0 1 1.5-1.5h5A1.5 1.5 0 0 1 16 7.5V10"/>',
    herbal_brew: '<path d="M6 11h12l-1.2 7.2A2 2 0 0 1 14.8 20H9.2a2 2 0 0 1-2-1.8L6 11Z"/><path d="M9 7c0-1.5 1-2.5 1-3.5M12 7c0-1.5 1-2.5 1-3.5M15 7c0-1.5 1-2.5 1-3.5"/><path d="M12 13.5c1.6 0 2.6 1 2.6 2.2-1.6 0-2.6-1-2.6-2.2Z"/>',
    pray: '<path d="M4 7h16M6 11h12M8 7v13M16 7v13M12 7v4"/><path d="M3 5.5C7 7 17 7 21 5.5"/>',
    train_ride: '<rect x="5" y="4" width="14" height="13" rx="2.5"/><path d="M5 11h14M9 17l-2 3M15 17l2 3"/><circle cx="9" cy="14" r="1"/><circle cx="15" cy="14" r="1"/>',
    photo_spot: '<path d="M4 8.5A2 2 0 0 1 6 6.5h2.2l1.3-2h5l1.3 2H18a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-9Z"/><circle cx="12" cy="13" r="3.4"/>',
    binoculars: '<circle cx="7.5" cy="14.5" r="3.5"/><circle cx="16.5" cy="14.5" r="3.5"/><path d="M11 13.5h2M7.5 11l1.4-4.5h2.2M16.5 11l-1.4-4.5h-2.2"/>',
    bell: '<path d="M12 4a5 5 0 0 0-5 5v4.2L5.5 16h13L17 13.2V9a5 5 0 0 0-5-5Z"/><path d="M10 18.5a2 2 0 0 0 4 0"/>',
    pet_cat: '<path d="M6.5 10.5 5 5.5l4.2 2.4a7.5 7.5 0 0 1 5.6 0L19 5.5l-1.5 5A6.2 6.2 0 0 1 12 19.5a6.2 6.2 0 0 1-5.5-9Z"/><circle cx="9.8" cy="12.2" r="0.8"/><circle cx="14.2" cy="12.2" r="0.8"/><path d="M11.2 14.5h1.6l-.8.9-.8-.9Z"/>',
    river_lantern: '<path d="M8 6.5h8l1 9H7l1-9Z"/><path d="M6 17.5h12M9.5 4h5M4.5 20c2.2-1 4.2 1 6.5 0s4.3 1 6.5 0 1.2-.4 2 0"/>',
    tea: '<path d="M5 10h11v4.5a4.5 4.5 0 0 1-4.5 4.5h-2A4.5 4.5 0 0 1 5 14.5V10Z"/><path d="M16 11h1.8a2.2 2.2 0 0 1 0 4.4H16"/><path d="M8.5 6.5c0-1 .8-1.6.8-2.5M12 6.5c0-1 .8-1.6.8-2.5"/>',
    koi_feed: '<path d="M19.5 12c-2.6-3.2-6.2-4.2-9.8-2.6L5 7.5l1.6 4.5L5 16.5l4.7-1.9c3.6 1.6 7.2.6 9.8-2.6Z"/><circle cx="15.2" cy="11.4" r="0.8"/>',
    marshmallow: '<path d="M4.5 19.5 14 10"/><rect x="13" y="5.5" width="5.2" height="4.2" rx="1.2" transform="rotate(-45 15.6 7.6)"/><path d="M14.5 19.5c0-2 1.8-3.2 1.8-5.2 1.4 1 2.2 2.2 2.2 3.6a2.4 2.4 0 0 1-4 1.6Z"/>',
    ramen: '<path d="M4.5 12.5h15a7.5 7.5 0 0 1-15 0Z"/><path d="M8.5 19.5h7M11 6l8-1.5M11 8.5l8-.8M8 9.5c.8-.9 1.6-.9 2.4 0"/>',
    bathhouse: '<path d="M4.5 13h15v2.2a3.8 3.8 0 0 1-3.8 3.8H8.3a3.8 3.8 0 0 1-3.8-3.8V13Z"/><path d="M8.5 9.5c0-1.6 1.2-2.2 1.2-3.8M12 9.5c0-1.6 1.2-2.2 1.2-3.8M15.5 9.5c0-1.6 1.2-2.2 1.2-3.8"/>',
    default: '<path d="M12 4.5 18.5 12 12 19.5 5.5 12 12 4.5Z"/><circle cx="12" cy="12" r="2"/>'
});

export const INTERACTION_ICON_KEYS = Object.freeze(Object.keys(INTERACTION_ICON_PATHS));

/**
 * Resolve semantic interaction icon category from `(type, actionId)`.
 */
export function resolveInteractionIconKey(type = '', actionId = '') {
    const token = `${String(type || '')} ${String(actionId || '')}`.toLowerCase();
    if (/(cat|pet_cat|meow|kitten)/.test(token)) return 'pet_cat';
    if (/(lantern|toro|nagashi)/.test(token)) return 'river_lantern';
    if (/(marshmallow|campfire|roast|skewer)/.test(token)) return 'marshmallow';
    if (/(ramen|noodle|eat_ramen|food)/.test(token)) return 'ramen';
    if (/(herbal|brew|fuda|recipe|potion)/.test(token)) return 'herbal_brew';
    if (/(bath|onsen|soak|aburaya|splash|bucket|waterwheel|chozuya)/.test(token)) return 'bathhouse';
    if (/(koi|fish|fishing|pond)/.test(token)) return 'koi_feed';
    if (/(binocular|telescope|overlook|skyline)/.test(token)) return 'binoculars';
    if (/(bell|suzu|chime|gong)/.test(token)) return 'bell';
    if (/(train|enoden|rail|station|timetable|tram)/.test(token)) return 'train_ride';
    if (/(photo|camera|film|snapshot)/.test(token)) return 'photo_spot';
    if (/(tea|tanka|coffee|matcha|milk|cafe|barista)/.test(token)) return 'tea';
    if (/(pray|kumihimo|ema|shrine|tojimari|omikuji|teru|sunshine|torii|kumorin)/.test(token)) return 'pray';
    if (/(sit|seat|bench|stool|chair|mat|tatami|rest|umbrella|boat)/.test(token)) return 'sit';
    return 'default';
}

/**
 * Item 58: Return a crisp, emoji-free geometric inline SVG icon matching TeleTerm's emerald/cream VI.
 */
export function getInteractionIcon(type = '', actionId = '', options = {}) {
    const key = resolveInteractionIconKey(type, actionId);
    const paths = INTERACTION_ICON_PATHS[key] || INTERACTION_ICON_PATHS.default;
    const size = Math.max(12, Math.min(32, Number(options.size) || 16));
    const cls = options.className ? ` class="${escapeHtml(options.className)}"` : ' class="tt-ctx-icon"';
    return `<svg${cls} data-icon-key="${key}" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${paths}</svg>`;
}

/**
 * Item 58: Render a contextual world interaction prompt badge (Node-safe HTML string).
 * Includes keycap badge, crisp geometric SVG icon, localized label, and a subtle multi-prompt
 * indicator badge whenever more than 1 candidate interaction is nearby.
 */
export function renderContextualPromptBadge(prompt) {
    if (!prompt || typeof prompt !== 'object') return '';
    const key = escapeHtml(String(prompt.key || 'E').toUpperCase());
    const type = prompt.type || prompt.kind || '';
    const actionId = prompt.actionId || prompt.id || '';
    const iconKey = resolveInteractionIconKey(type, actionId);
    const iconSvg = getInteractionIcon(type, actionId, { size: 16 });

    const rawLabel = String(prompt.label || prompt.text || 'Interact').replace(/^\s*\[[^\]]+\]\s*/, '').trim();
    const label = escapeHtml(rawLabel || 'Interact');

    const totalCandidates = Math.max(
        1,
        Number(prompt.candidateCount) || 0,
        Number(prompt.nearbyCount) || 0,
        Array.isArray(prompt.candidates) ? prompt.candidates.length : 0
    );
    const extraCount = totalCandidates > 1 ? totalCandidates - 1 : 0;
    const multiBadge = extraCount > 0
        ? `<span class="tt-ctx-multi" data-nearby-count="${totalCandidates}" style="display:inline-flex;align-items:center;padding:2px 6px;border-radius:999px;background:rgba(239,187,114,0.18);border:1px solid rgba(239,187,114,0.48);color:#ffda91;font-size:11px;font-weight:700;letter-spacing:0.02em;white-space:nowrap;">+${extraCount}</span>`
        : '';

    return [
        `<div class="tt-ctx-prompt-badge" data-icon-key="${iconKey}" data-action-id="${escapeHtml(actionId)}" style="display:inline-flex;align-items:center;gap:8px;padding:7px 12px;border-radius:12px;background:rgba(15,39,35,0.92);border:1px solid rgba(239,187,114,0.42);color:#fff8e8;box-shadow:0 8px 24px rgba(6,23,18,0.48);font-family:var(--font-sans,'Be Vietnam Pro',system-ui,sans-serif);font-size:13px;font-weight:600;line-height:1.2;">`,
        `<kbd class="tt-ctx-key" style="display:inline-flex;align-items:center;justify-content:center;min-width:22px;height:22px;padding:0 6px;border-radius:6px;background:rgba(239,187,114,0.2);border:1px solid #efbb72;color:#ffda91;font-family:var(--font-mono,'JetBrains Mono',monospace);font-size:11px;font-weight:700;">${key}</kbd>`,
        `<span class="tt-ctx-icon-wrap" style="display:inline-flex;align-items:center;justify-content:center;color:#efbb72;">${iconSvg}</span>`,
        `<span class="tt-ctx-label" style="color:#fff8e8;">${label}</span>`,
        multiBadge,
        `</div>`
    ].join('');
}

if (typeof window !== 'undefined') {
    window.TeleTermHudPrompts = {
        INTERACTION_ICON_KEYS,
        resolveInteractionIconKey,
        getInteractionIcon,
        renderContextualPromptBadge
    };
}

export class HudWidgets {
    constructor(terminalManager, cyberdeck3D) {
        this.terminalManager = terminalManager;
        this.cyberdeck3D = cyberdeck3D;

        this.pollTimer = null;
        this.sessions = [];
        this.activeSessionId = null;

        this.init();
    }

    init() {
        if (!this.terminalManager) return;
        this.bindModalEvents();
        this.startTelemetryPolling();
        this.refreshSessions();

        // Terminal Top Action Buttons
        const btnClear = document.getElementById('btn-term-clear');
        if (btnClear) {
            btnClear.addEventListener('click', () => {
                this.terminalManager.clear();
                this.showToast('Cleared terminal screen', 'info');
            });
        }

        const btnAddSession = document.getElementById('btn-add-session');
        if (btnAddSession) {
            btnAddSession.addEventListener('click', () => this.createNewSession());
        }

        const btnNavFocus = document.getElementById('btn-nav-focus');
        if (btnNavFocus) {
            btnNavFocus.addEventListener('click', () => {
                if (!this.cyberdeck3D) return; // Guard: cyberdeck3D may be null in Open World mode
                const current = this.cyberdeck3D.toggleMode();
                const isFocus = current === 'focus';
                btnNavFocus.classList.toggle('active', isFocus);
                const thumbOrbit = document.getElementById('thumb-orbit');
                if (thumbOrbit) {
                    const iconSvg = window.TeleTermIcons 
                        ? (isFocus ? window.TeleTermIcons.render('maximize', { size: 14 }) : window.TeleTermIcons.render('orbit', { size: 14 }))
                        : '';
                    thumbOrbit.innerHTML = `${iconSvg} <span>${isFocus ? 'Focus' : '3D'}</span>`;
                    thumbOrbit.classList.toggle('btn-highlight', !isFocus);
                }
            });
        }
    }

    bindModalEvents() {
        const modal = document.getElementById('cyber-hub-modal');
        const closeBtn = document.getElementById('btn-close-hub');
        if (closeBtn) {
            closeBtn.addEventListener('click', () => this.closeHubModal());
        }
        if (modal) {
            modal.addEventListener('click', (e) => {
                if (e.target === modal) this.closeHubModal();
            });
        }

        // Action Tiles
        const bindTile = (id, handler) => {
            const el = document.getElementById(id);
            if (el) el.addEventListener('click', handler);
        };

        // Quick Claude
        bindTile('tile-claude', async () => {
            this.closeHubModal();
            this.showToast('Launching Claude Code...', 'info');
            try {
                const res = await fetch('/api/sessions/quick-claude', { method: 'POST' });
                const data = await res.json();
                if (data.success && data.session) {
                    this.showToast('Launched Claude Code session!', 'success');
                    this.refreshSessions();
                    this.terminalManager.switchSession(data.session.id);
                }
            } catch (err) {
                this.showToast('Cannot launch Claude: ' + err.message, 'error');
            }
        });

        // Screenshot (Desktop Peek)
        bindTile('tile-screenshot', () => {
            this.closeHubModal();
            if (window.__teleTermApp && window.__teleTermApp.toolsDrawer) {
                window.__teleTermApp.toolsDrawer.openDesktopPeek();
            }
        });

        // Turn screen off
        bindTile('tile-screen-off', async () => {
            if (!confirm('Are you sure you want to turn off the PC display?')) return;
            try {
                const res = await fetch('/api/system/screen-off', { method: 'POST' });
                const data = await res.json();
                this.showToast(data.message || 'PC display turned off', 'success');
            } catch (err) {
                this.showToast('Error turning off display: ' + err.message, 'error');
            }
        });

        // Lock Windows
        bindTile('tile-lock-pc', async () => {
            if (!confirm('Lock computer screen (Win+L)?')) return;
            try {
                const res = await fetch('/api/system/lock-windows', { method: 'POST' });
                const data = await res.json();
                this.showToast(data.message || 'Computer locked', 'success');
            } catch (err) {
                this.showToast('Error locking computer: ' + err.message, 'error');
            }
        });

        // Reload App
        bindTile('tile-reload', () => {
            window.location.reload();
        });
    }

    openHubModal() {
        const modal = document.getElementById('cyber-hub-modal');
        if (modal) modal.classList.remove('hidden');
    }

    closeHubModal() {
        const modal = document.getElementById('cyber-hub-modal');
        if (modal) modal.classList.add('hidden');
    }

    startTelemetryPolling() {
        const fetchStatus = async () => {
            try {
                const res = await fetch('/api/system-status');
                if (!res.ok) return;
                const data = await res.json();
                if (data) this.updateTelemetryUI(data);
            } catch (e) {
                // If API failed, keep stable previous or show neutral state rather than fabricating data
                try {
                    const fallback = await fetch('/api/version');
                    const d = await fallback.json();
                    if (!d.online) {
                        // Keep previous value to avoid visual jitter
                    }
                } catch (err) {}
            }
        };

        fetchStatus();
        this.pollTimer = setInterval(fetchStatus, 3000);
    }

    updateTelemetryUI(stats) {
        if (!stats) return;
        const cpu = (stats.cpu !== undefined) ? Math.round(stats.cpu) : (stats.cpuPercent !== undefined ? Math.round(stats.cpuPercent) : null);
        const ram = (stats.ram !== undefined) ? Math.round(stats.ram) : (stats.memory?.usedPercent !== undefined ? Math.round(stats.memory.usedPercent) : null);
        const disk = (stats.disk !== undefined) ? Math.round(stats.disk) : (stats.disks && stats.disks[0] ? Math.round(100 - stats.disks[0].freePercent) : null);

        // Update 3D Cyber engine
        if (this.cyberdeck3D && cpu !== null && ram !== null) {
            this.cyberdeck3D.updateTelemetry({ cpu, ram });
        }

        // Top nav chips with truthful, non-jittery reading
        const topCpu = document.getElementById('top-cpu-chip');
        if (topCpu && cpu !== null) topCpu.textContent = `${cpu}%`;
        const topRam = document.getElementById('top-ram-chip');
        if (topRam && ram !== null) topRam.textContent = `${ram}%`;

        // Left HUD meters
        const mCpu = document.getElementById('meter-cpu');
        const vCpu = document.getElementById('val-cpu');
        if (mCpu && cpu !== null) mCpu.style.width = `${cpu}%`;
        if (vCpu && cpu !== null) vCpu.textContent = `${cpu}%`;

        const mRam = document.getElementById('meter-ram');
        const vRam = document.getElementById('val-ram');
        if (mRam && ram !== null) mRam.style.width = `${ram}%`;
        if (vRam && ram !== null) vRam.textContent = `${ram}%`;

        const mDisk = document.getElementById('meter-disk');
        const vDisk = document.getElementById('val-disk');
        if (mDisk && disk !== null) mDisk.style.width = `${disk}%`;
        if (vDisk && disk !== null) vDisk.textContent = `${disk}%`;
    }

    async refreshSessions() {
        try {
            const res = await fetch('/api/sessions');
            if (!res.ok) return;
            const data = await res.json();
            if (data.sessions) {
                this.sessions = data.sessions;
                this.renderSessionsList();
            }
        } catch (e) {
            console.warn('[Sessions Refresh]', e);
        }
    }

    renderSessionsList() {
        const container = document.getElementById('session-list-container');
        if (!container) return;
        container.innerHTML = '';

        if (this.sessions.length === 0) {
            container.innerHTML = '<div style="color:var(--text-dim);font-size:11px;padding:8px;">No sessions yet</div>';
            return;
        }

        this.sessions.forEach(s => {
            const card = document.createElement('div');
            card.className = `session-item-card ${s.id === this.activeSessionId ? 'active' : ''}`;
            const sessionIcon = window.TeleTermIcons ? window.TeleTermIcons.render('terminal', { size: 13 }) : '';
            card.innerHTML = `
                <span class="session-name" style="display:inline-flex;align-items:center;gap:6px;">${sessionIcon} ${s.name || s.shellName || 'Terminal'}</span>
                <span class="session-badge">${s.shellId || 'pty'}</span>
            `;
            card.addEventListener('click', () => {
                this.activeSessionId = s.id;
                this.terminalManager.switchSession(s.id);
                this.renderSessionsList();
            });
            container.appendChild(card);
        });
    }

    async createNewSession() {
        try {
            const res = await fetch('/api/sessions', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: 'PowerShell' })
            });
            const data = await res.json();
            if (data.session) {
                this.showToast(`Created session ${data.session.name}`, 'success');
                await this.refreshSessions();
                this.terminalManager.switchSession(data.session.id);
            }
        } catch (err) {
            this.showToast('Error creating session: ' + err.message, 'error');
        }
    }

    showToast(message, type = 'info') {
        // User directive: Only display toasts if it is an error; suppress routine info spam
        if (type !== 'error') return;

        const container = document.getElementById('toast-container');
        if (!container) return;
        const toast = document.createElement('div');
        toast.className = 'toast-item';
        toast.style.borderColor = 'var(--cyber-rose)';
        toast.textContent = message;
        container.appendChild(toast);
        setTimeout(() => {
            toast.style.opacity = '0';
            toast.style.transform = 'translateY(-10px)';
            toast.style.transition = 'all 0.2s';
            setTimeout(() => toast.remove(), 250);
        }, 2800);
    }
}
