import * as THREE from '/vendor/three/build/three.module.js';
import { HUB_ENTRANCE_SIGN } from '../world/hub-layout.js';

/**
 * TELETERM OVERHEAD UI & IDENTITY BADGE SYSTEM
 * Implements Master Specification v4:
 * - Section 83: 13 official ranks (Novice -> Legendary Developer)
 * - Section 85 & 88: Exact identity hierarchy:
 *     Line 1: [RANK] (Vector SVG Motif + Localized Rank Title)
 *     Line 2: [NAME] (Character Name)
 *     Line 3: [LEVEL] (Localized Level)
 *     Line 4: [ACTIVITY] (Localized Activity Status)
 * - Section 86: TeleTerm-native custom vector SVG rank motifs (No browser emoji or platform icons)
 * - Section 88: Distance-based level-of-detail (LOD) compression
 * - Section 89: 100% strict localization (zero mixed language residue)
 */

export const CLIENT_RANK_TIERS = [
    { minLevel: 100, id: 'legendary_developer', key: 'rank_legendary_developer', name: 'Legendary Dev', motif: 'radiant_crown', badgeColor: '#fde68a' },
    { minLevel: 75,  id: 'distinguished_architect', key: 'rank_distinguished_architect', name: 'Grand Architect', motif: 'layered_prism', badgeColor: '#f9e0a6' },
    { minLevel: 60,  id: 'master_builder', key: 'rank_master_builder', name: 'Master Builder', motif: 'celestial_cube', badgeColor: '#f6deb0' },
    { minLevel: 50,  id: 'systems_architect', key: 'rank_systems_architect', name: 'Systems Architect', motif: 'multi_node', badgeColor: '#f5dfb8' },
    { minLevel: 40,  id: 'principal_engineer', key: 'rank_principal_engineer', name: 'Principal Eng.', motif: 'network_matrix', badgeColor: '#f2dab1' },
    { minLevel: 35,  id: 'senior_architect', key: 'rank_senior_architect', name: 'Senior Architect', motif: 'layered_geometry', badgeColor: '#f4ddb4' },
    { minLevel: 30,  id: 'architect', key: 'rank_architect', name: 'Architect', motif: 'structural_pyramid', badgeColor: '#f6deb0' },
    { minLevel: 25,  id: 'specialist', key: 'rank_specialist', name: 'Specialist', motif: 'focused_crystal', badgeColor: '#f7e1b5' },
    { minLevel: 20,  id: 'engineer', key: 'rank_engineer', name: 'Engineer', motif: 'circuit_glyph', badgeColor: '#f0e2c4' },
    { minLevel: 15,  id: 'developer', key: 'rank_developer', name: 'Developer', motif: 'structured_node', badgeColor: '#ede3cc' },
    { minLevel: 10,  id: 'coder', key: 'rank_coder', name: 'Coder', motif: 'terminal_prompt', badgeColor: '#f6deb0' },
    { minLevel: 5,   id: 'apprentice', key: 'rank_apprentice', name: 'Apprentice', motif: 'dual_chevron', badgeColor: '#ebe3d3' },
    { minLevel: 1,   id: 'novice', key: 'rank_novice', name: 'Novice', motif: 'seed_dot', badgeColor: '#e6e0d2' }
];

export function getRankTierForLevel(level) {
    const lvl = Number(level) || 1;
    for (const tier of CLIENT_RANK_TIERS) {
        if (lvl >= tier.minLevel) return tier;
    }
    return CLIENT_RANK_TIERS[CLIENT_RANK_TIERS.length - 1];
}

/**
 * Returns clean, lightweight, vector SVG motif markup for a rank
 * Conforms to Master Spec v4 Section 86: Zero emojis, zero OS icons.
 */
export function getRankMotifSvg(motif, color = '#f6deb0', size = 11) {
    const style = 'flex-shrink:0;filter:drop-shadow(0 1px 2px rgba(8,14,12,0.92));';
    switch (motif) {
        case 'seed_dot':
            return `<svg width="${size}" height="${size}" viewBox="0 0 16 16" fill="none" style="${style}"><circle cx="8" cy="8" r="3.5" fill="${color}" fill-opacity="0.95"/><circle cx="8" cy="8" r="6" stroke="${color}" stroke-width="1.2" stroke-opacity="0.65"/></svg>`;
        case 'dual_chevron':
            return `<svg width="${size}" height="${size}" viewBox="0 0 16 16" fill="none" style="${style}"><path d="M4 11.5L8 7.5L12 11.5" stroke="${color}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M4 7.5L8 3.5L12 7.5" stroke="${color}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
        case 'terminal_prompt':
            return `<svg width="${size}" height="${size}" viewBox="0 0 16 16" fill="none" style="${style}"><path d="M4 4L8 8L4 12" stroke="${color}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/><path d="M9 12H13" stroke="${color}" stroke-width="1.6" stroke-linecap="round"/></svg>`;
        case 'structured_node':
            return `<svg width="${size}" height="${size}" viewBox="0 0 16 16" fill="none" style="${style}"><circle cx="4.5" cy="8" r="2.2" fill="${color}"/><circle cx="11.5" cy="4.5" r="2" fill="${color}"/><circle cx="11.5" cy="11.5" r="2" fill="${color}"/><path d="M4.5 8H8.5L11.5 4.5M8.5 8L11.5 11.5" stroke="${color}" stroke-width="1.3"/></svg>`;
        case 'circuit_glyph':
            return `<svg width="${size}" height="${size}" viewBox="0 0 16 16" fill="none" style="${style}"><rect x="5" y="5" width="6" height="6" transform="rotate(45 8 8)" stroke="${color}" stroke-width="1.3" fill="${color}" fill-opacity="0.25"/><circle cx="8" cy="8" r="1.5" fill="${color}"/><path d="M8 2V4M8 12V14M2 8H4M12 8H14" stroke="${color}" stroke-width="1.3" stroke-linecap="round"/></svg>`;
        case 'focused_crystal':
            return `<svg width="${size}" height="${size}" viewBox="0 0 16 16" fill="none" style="${style}"><polygon points="8,1.5 13.5,8 8,14.5 2.5,8" stroke="${color}" stroke-width="1.3" fill="${color}" fill-opacity="0.25"/><line x1="8" y1="1.5" x2="8" y2="14.5" stroke="${color}" stroke-width="1.1"/><line x1="2.5" y1="8" x2="13.5" y2="8" stroke="${color}" stroke-width="1.1"/></svg>`;
        case 'structural_pyramid':
            return `<svg width="${size}" height="${size}" viewBox="0 0 16 16" fill="none" style="${style}"><polygon points="8,2 14.5,13.5 1.5,13.5" stroke="${color}" stroke-width="1.3" fill="${color}" fill-opacity="0.2"/><line x1="4.8" y1="8" x2="11.2" y2="8" stroke="${color}" stroke-width="1.2"/><circle cx="8" cy="5.5" r="1.4" fill="${color}"/></svg>`;
        case 'layered_geometry':
            return `<svg width="${size}" height="${size}" viewBox="0 0 16 16" fill="none" style="${style}"><rect x="3.5" y="3.5" width="9" height="9" stroke="${color}" stroke-width="1.2" fill="none"/><rect x="3.5" y="3.5" width="9" height="9" transform="rotate(45 8 8)" stroke="${color}" stroke-width="1.2" fill="${color}" fill-opacity="0.25"/></svg>`;
        case 'network_matrix':
            return `<svg width="${size}" height="${size}" viewBox="0 0 16 16" fill="none" style="${style}"><circle cx="8" cy="3" r="1.8" fill="${color}"/><circle cx="3" cy="11.5" r="1.8" fill="${color}"/><circle cx="13" cy="11.5" r="1.8" fill="${color}"/><circle cx="8" cy="9" r="1.8" fill="${color}"/><path d="M8 3L8 9M3 11.5L8 9M13 11.5L8 9" stroke="${color}" stroke-width="1.3"/></svg>`;
        case 'multi_node':
            return `<svg width="${size}" height="${size}" viewBox="0 0 16 16" fill="none" style="${style}"><rect x="2" y="2" width="4.5" height="4.5" rx="1" stroke="${color}" stroke-width="1.2" fill="${color}" fill-opacity="0.3"/><rect x="9.5" y="2" width="4.5" height="4.5" rx="1" stroke="${color}" stroke-width="1.2" fill="${color}" fill-opacity="0.3"/><rect x="2" y="9.5" width="4.5" height="4.5" rx="1" stroke="${color}" stroke-width="1.2" fill="${color}" fill-opacity="0.3"/><rect x="9.5" y="9.5" width="4.5" height="4.5" rx="1" stroke="${color}" stroke-width="1.2" fill="${color}" fill-opacity="0.8"/><path d="M6.5 4.25H9.5M4.25 6.5V9.5M9.5 11.75H6.5M11.75 6.5V9.5" stroke="${color}" stroke-width="1"/></svg>`;
        case 'celestial_cube':
            return `<svg width="${size}" height="${size}" viewBox="0 0 16 16" fill="none" style="${style}"><path d="M8 2L13.5 5.2V10.8L8 14L2.5 10.8V5.2L8 2Z" stroke="${color}" stroke-width="1.3" fill="${color}" fill-opacity="0.18"/><path d="M8 2V14M8 8L13.5 5.2M8 8L2.5 5.2" stroke="${color}" stroke-width="1.2"/></svg>`;
        case 'layered_prism':
            return `<svg width="${size}" height="${size}" viewBox="0 0 16 16" fill="none" style="${style}"><polygon points="8,1.5 14,6 8,14.5 2,6" stroke="${color}" stroke-width="1.3" fill="${color}" fill-opacity="0.25"/><polygon points="8,1.5 11,6 8,11 5,6" stroke="${color}" stroke-width="1" fill="${color}" fill-opacity="0.5"/><line x1="2" y1="6" x2="14" y2="6" stroke="${color}" stroke-width="1.2"/></svg>`;
        case 'radiant_crown':
            return `<svg width="${size}" height="${size}" viewBox="0 0 16 16" fill="none" style="${style}"><path d="M2.5 12.5H13.5L14 5.5L10.5 8L8 3L5.5 8L2 5.5L2.5 12.5Z" stroke="${color}" stroke-width="1.3" fill="${color}" fill-opacity="0.3"/><circle cx="8" cy="9.5" r="1.5" fill="${color}"/><circle cx="8" cy="3" r="1.2" fill="${color}"/></svg>`;
        default:
            return `<svg width="${size}" height="${size}" viewBox="0 0 16 16" fill="none" style="${style}"><circle cx="8" cy="8" r="4" fill="${color}"/></svg>`;
    }
}

const COMPACT_ROLE_MAP = {
    'AI Architect & Researcher': 'AI Architect',
    'Spring Priestess & UI Designer': 'Spring Priestess',
    'Tech Scholar & Systems Hacker': 'Systems Scholar',
    'Mechanical & Graphics Engineer': 'Graphics Engineer',
    'Artisan Barista & Coffee Master': 'Artisan Barista',
    'Distinguished Architect': 'Grand Architect',
    'Legendary Developer': 'Legendary Dev',
    'Principal Engineer': 'Principal Eng.'
};

function condenseRoleTitle(rawTitle) {
    if (!rawTitle) return '';
    const trimmed = String(rawTitle).trim();
    if (COMPACT_ROLE_MAP[trimmed]) return COMPACT_ROLE_MAP[trimmed];
    if (trimmed.length > 22 && trimmed.includes(' & ')) {
        const primary = trimmed.split(' & ')[0].trim();
        if (primary.length >= 4) return primary;
    }
    return trimmed.length > 24 ? trimmed.slice(0, 23).trimEnd() + '…' : trimmed;
}

function formatActivityWhisper(rawText, lang) {
    if (!rawText) return '';
    let act = String(rawText).trim();
    if (!act) return '';

    const i18n = typeof window !== 'undefined' ? window.TeleTermI18n : null;
    if (i18n) {
        if (act.startsWith('act_')) {
            act = i18n.t(act);
        } else {
            const lowerCore = act.replace(/^\*+|\*+$/g, '').replace(/\.{2,}$/, '').trim().toLowerCase();
            if (lowerCore === 'vibing') act = i18n.t('act_vibing');
            else if (lowerCore === 'coding') act = i18n.t('act_coding');
            else if (lowerCore === 'thinking') act = i18n.t('act_thinking');
            else if (lowerCore === 'reading docs') act = i18n.t('act_reading');
            else if (lowerCore === 'debugging' || lowerCore === 'debugging bug') act = i18n.t('act_debugging');
            else if (lowerCore === 'walking') act = i18n.t('act_walking');
            else if (lowerCore === 'drinking green tea') act = i18n.t('act_drinking');
            else if (lowerCore === 'enjoying scenic vista') act = i18n.t('act_enjoying_view');
        }
    }

    // Strip decorative markdown asterisks & noisy ellipsis tails
    act = act.replace(/^\*+|\*+$/g, '').replace(/\s+/g, ' ').trim();
    if (!act) return '';

    if (lang === 'vi') {
        const lower = act.toLowerCase();
        if (lower.includes('prompting llm')) act = 'Đang trao đổi với AI';
        else if (lower.includes('analyzing neural')) act = 'Phân tích mô hình AI';
        else if (lower.includes('coffee lounge')) act = 'Đến quầy cà phê';
        else if (lower.includes('sipping espresso') || lower.includes('espresso')) act = 'Nhâm nhi espresso';
        else if (lower.includes('river vista') || lower.includes('river valley')) act = 'Ngắm thung lũng sông';
        else if (lower.includes('dev hub')) act = 'Quay về Dev Hub';
        else if (lower.includes('bamboo tea')) act = 'Thiền tại trà thất tre';
        else if (lower.includes('design tokens')) act = 'Xem hệ thống thiết kế';
        else if (lower.includes('cherry grove') || lower.includes('cherry blossoms')) act = 'Dạo dưới tán anh đào';
        else if (lower.includes('maple')) act = 'Dạo rừng phong đỏ';
        else if (lower.includes('coding')) act = 'Đang lập trình';
        else if (lower.includes('thinking')) act = 'Đang suy ngẫm';
        else if (lower.includes('walking')) act = 'Đang đi dạo';
        else if (lower.includes('reading')) act = 'Đang đọc tài liệu';
        else if (lower.includes('debugging')) act = 'Đang gỡ lỗi';
        else if (lower.includes('vibing')) act = 'Thư giãn';
    }

    // Clean sentence-case capitalization for raw lowercase ASCII strings
    if (/^[a-z]/.test(act)) {
        act = act.charAt(0).toUpperCase() + act.slice(1);
    }
    return act.replace(/\.{3}$/, '').trim();
}

// Undo the CSS quarter turn before comparing screen-space HUD and world labels.
function logicalRect(element, rotated, height) {
    const rect = element.getBoundingClientRect();
    if (!rotated) return rect;
    return {left:rect.top, right:rect.bottom, top:height-rect.right, bottom:height-rect.left,
        width:rect.height, height:rect.width};
}

export class OverheadUiSystem {
    constructor(scene, camera) {
        this.scene = scene;
        this.camera = camera;
        this.entries = new Map(); // id -> entry

        this.container = null;
        this.tempVec = new THREE.Vector3();
        this.camDir = new THREE.Vector3();
        this.toTarget = new THREE.Vector3();
        this.toDir = new THREE.Vector3();
        this.projected = new THREE.Vector3();
        this.panels = [];
        this.signRects = [];
        this.hudRects = [];
        this.hudElements = ['mobile-rpg-actions','world-interact-prompt','player-inventory-hotbar']
            .map(id => document.getElementById(id)).filter(Boolean);
        const sign = HUB_ENTRANCE_SIGN;
        this.registerPanel('entrance', {
            matrix: new THREE.Matrix4().makeRotationY(-Math.PI/2)
                .setPosition(sign.x-sign.depth/2-.0035, sign.y, sign.z),
            width: sign.width, height: sign.height
        });

        // Smart Nametag Mode: 'focus', 'always', 'off'
        this.nametagMode = 'focus';
        try {
            const saved = localStorage.getItem('teleterm_graphics_settings');
            if (saved) {
                const parsed = JSON.parse(saved);
                if (parsed.nametags) this.nametagMode = parsed.nametags;
            }
        } catch (e) {}

        this.initContainer();

        // Reactive re-localization when language changes
        if (typeof window !== 'undefined') {
            window.addEventListener('teleterm-language-changed', () => {
                for (const [, entry] of this.entries.entries()) {
                    this.renderBadgeContent(entry);
                }
            });
        }
    }

    getRankMotifForLevel(level, size = 11) {
        const tier = getRankTierForLevel(level);
        return getRankMotifSvg(tier.motif, tier.badgeColor, size);
    }

    setNametagMode(mode) {
        this.nametagMode = mode || 'focus';
        if (this.nametagMode === 'off') {
            for (const [, entry] of this.entries.entries()) {
                if (entry.badgeEl) {
                    entry.badgeEl.style.display = 'none';
                    entry._display = 'none';
                }
            }
        }
    }

    initContainer() {
        let el = document.getElementById('world-overhead-badges-container');
        if (!el) {
            el = document.createElement('div');
            el.id = 'world-overhead-badges-container';
            el.className = 'world-overhead-container';
            el.style.cssText = `
                position: fixed;
                inset: 0;
                pointer-events: none;
                z-index: 45;
                overflow: hidden;
            `;
            document.body.appendChild(el);
        }
        this.container = el;
    }

    registerBadge(id, config = {}) {
        if (this.entries.has(id)) {
            this.unregisterBadge(id);
        }

        const level = Number(config.level) || 1;
        const tier = config.rankTier || getRankTierForLevel(level);

        const badgeEl = document.createElement('div');
        badgeEl.id = `overhead-badge-${id}`;
        badgeEl.className = 'anime-overhead-badge lod-near';
        badgeEl.style.display = 'none';

        // Overhead Quest Marker: '!' (available) or '?' (claimable)
        const questMarkerEl = document.createElement('div');
        questMarkerEl.className = 'overhead-quest-marker';
        questMarkerEl.style.cssText = `
            display: none;
            align-items: center;
            justify-content: center;
            width: 16px;
            height: 16px;
            margin-bottom: 3px;
            border-radius: 4px;
            transform: rotate(45deg);
            box-shadow: 0 0 10px rgba(251, 191, 36, 0.7);
            font-weight: 700;
            font-size: 10px;
            transition: all 0.25s ease;
        `;
        const questMarkerSymbol = document.createElement('span');
        questMarkerSymbol.style.cssText = `
            transform: rotate(-45deg);
            display: inline-block;
            font-family: var(--font-sans);
            line-height: 1;
        `;
        questMarkerEl.appendChild(questMarkerSymbol);

        // Line 1: Subtle Diegetic Meta Row — [11px SVG] Rank Title · Lv.XX
        const rankEl = document.createElement('div');
        rankEl.className = 'badge-rank-row';

        const rankIconEl = document.createElement('span');
        rankIconEl.className = 'badge-rank-icon';

        const rankTitleEl = document.createElement('span');
        rankTitleEl.className = 'badge-rank-title';

        const metaSepEl = document.createElement('span');
        metaSepEl.className = 'badge-meta-sep';
        metaSepEl.textContent = '·';
        metaSepEl.setAttribute('aria-hidden', 'true');

        // Level inline within top meta row (preserves .badge-level-row selector for QA)
        const levelEl = document.createElement('span');
        levelEl.className = 'badge-level-row';

        rankEl.appendChild(rankIconEl);
        rankEl.appendChild(rankTitleEl);
        rankEl.appendChild(metaSepEl);
        rankEl.appendChild(levelEl);

        // Line 2: Primary Floating Name Row — ([11px SVG] in mid LOD) + Voice Indicator + Name
        const nameEl = document.createElement('div');
        nameEl.className = 'badge-name-row';

        const midIconEl = document.createElement('span');
        midIconEl.className = 'badge-mid-icon';
        midIconEl.style.display = 'none';

        const voiceIndicatorEl = document.createElement('span');
        voiceIndicatorEl.className = 'overhead-voice-indicator';
        voiceIndicatorEl.style.display = 'none';
        voiceIndicatorEl.innerHTML = `<svg class="voice-wave-svg" width="11" height="11" viewBox="0 0 16 16" fill="none"><path d="M3 6V10M8 3V13M13 6V10" stroke="#34d399" stroke-width="2.2" stroke-linecap="round"/></svg>`;

        const nameTextEl = document.createElement('span');
        nameTextEl.className = 'badge-name-text';

        nameEl.appendChild(midIconEl);
        nameEl.appendChild(voiceIndicatorEl);
        nameEl.appendChild(nameTextEl);

        // Subtle Focus Hairline (visible only when near/focused < 8.5m)
        const hairlineEl = document.createElement('div');
        hairlineEl.className = 'badge-focus-hairline';
        hairlineEl.setAttribute('aria-hidden', 'true');

        // Airy Activity Whisper Pill (visible only < 7.5m and non-empty)
        const activityEl = document.createElement('div');
        activityEl.className = 'badge-activity-row';

        badgeEl.appendChild(questMarkerEl);
        badgeEl.appendChild(rankEl);
        badgeEl.appendChild(nameEl);
        badgeEl.appendChild(hairlineEl);
        badgeEl.appendChild(activityEl);
        this.container.appendChild(badgeEl);

        const entry = {
            id,
            name: config.name || id,
            level: level,
            tier: tier,
            roleTitle: config.roleTitle || null,
            roleTitleVi: config.roleTitleVi || null,
            statusText: config.statusText || '',
            statusColor: config.statusColor || '#f6deb0',
            borderColor: config.borderColor || tier.badgeColor,
            glowColor: config.glowColor || 'rgba(246, 222, 176, 0.25)',
            rootObj: config.rootObj || null,
            headBone: config.headBone || null,
            heightOffset: config.heightOffset !== undefined ? config.heightOffset : 1.95,
            badgeEl,
            questMarkerEl,
            questMarkerSymbol,
            rankEl,
            rankIconEl,
            rankTitleEl,
            levelEl,
            nameEl,
            midIconEl,
            voiceIndicatorEl,
            nameTextEl,
            hairlineEl,
            activityEl,
            titleEl: nameEl,      // Backwards compatibility for external callers
            statusEl: activityEl, // Backwards compatibility for external callers
            hasActivity: false,
            minDist: config.minDist || 1.5,
            maxDist: config.maxDist || 45.0,
            isVisible: true,
            _display: 'none',
            _lodTier: null,
            _showActivity: null,
            _left: null,
            _top: null,
            _transform: null,
            _opacity: null,
            _zIndex: null
        };

        if (typeof ResizeObserver !== 'undefined') {
            entry.badgeObserver = new ResizeObserver(([record]) => {
                const box = record?.borderBoxSize?.[0];
                if (box?.inlineSize && box.blockSize) {
                    entry.badgeWidth = box.inlineSize;
                    entry.badgeHeight = box.blockSize;
                }
            });
            entry.badgeObserver.observe(badgeEl);
        }
        this.entries.set(id, entry);
        this.renderBadgeContent(entry);
    }

    renderBadgeContent(entry) {
        if (!entry) return;
        const i18n = typeof window !== 'undefined' ? window.TeleTermI18n : null;
        const lang = i18n?.currentLang || 'en';
        const tier = getRankTierForLevel(entry.level);
        entry.tier = tier;

        // Line 1: Subtle Meta Row — [11px SVG] Concise Rank/Role Title · Lv.XX
        const rankTitle = (i18n ? i18n.t(tier.key) : null) || tier.name;
        const roleKey = entry.id ? `role_${entry.id}` : null;
        const localizedNpcRole = (roleKey && i18n && i18n.t(roleKey) !== roleKey) ? i18n.t(roleKey) : null;

        let roleDisplay = localizedNpcRole
            || ((lang === 'vi' && entry.roleTitleVi) ? entry.roleTitleVi : (entry.roleTitle || rankTitle));
        roleDisplay = condenseRoleTitle(roleDisplay);

        const iconSvg = getRankMotifSvg(tier.motif, tier.badgeColor, 11);
        entry.rankIconEl.innerHTML = iconSvg;
        entry.midIconEl.innerHTML = iconSvg;
        entry.rankTitleEl.textContent = roleDisplay;
        entry.rankEl.style.color = tier.badgeColor;

        // Inline Level (e.g. Lv.32 / Cấp 32)
        const levelPrefix = lang === 'vi' ? 'Cấp ' : 'Lv.';
        entry.levelEl.textContent = `${levelPrefix}${entry.level}`;

        // Line 2: Primary Name
        entry.voiceIndicatorEl.style.display = entry.isSpeaking ? 'inline-flex' : 'none';
        entry.nameTextEl.textContent = String(entry.name ?? '');

        // Optional Close-Up Whisper: Airy Activity Pill (no asterisks, no monospace, no dark purple)
        const formattedActivity = formatActivityWhisper(entry.statusText, lang);
        entry.hasActivity = formattedActivity.length > 0;
        entry.activityEl.textContent = formattedActivity;
        if (!entry.hasActivity) {
            entry.activityEl.style.display = 'none';
            entry._showActivity = false;
        }
    }

    updateBadgeContent(id, text, options = {}) {
        const entry = this.entries.get(id);
        if (!entry) return;

        if (text !== undefined) {
            entry.statusText = text;
        }
        if (options.name) {
            entry.name = options.name;
        }
        if (options.level !== undefined) {
            entry.level = Number(options.level) || 1;
        }
        if (options.statusColor) {
            // Preserve field for callers without overriding the clean frosted whisper legibility
            entry.statusColor = options.statusColor;
        }
        if (options.borderColor) {
            entry.borderColor = options.borderColor;
        }

        this.renderBadgeContent(entry);
    }

    updateBadgeLevel(id, level) {
        const entry = this.entries.get(id);
        if (!entry) return;
        entry.level = Number(level) || 1;
        this.renderBadgeContent(entry);
    }

    /**
     * Set overhead Quest Marker: 'available' (!), 'claimable' (?), or null (none)
     */
    setQuestMarker(id, markerType = null) {
        const entry = this.entries.get(id);
        if (!entry || !entry.questMarkerEl || !entry.questMarkerSymbol) return;

        if (markerType === 'available') {
            entry.questMarkerEl.style.display = 'flex';
            entry.questMarkerEl.style.background = 'linear-gradient(135deg, #f59e0b, #d97706)';
            entry.questMarkerEl.style.border = '2px solid #fef08a';
            entry.questMarkerEl.style.boxShadow = '0 0 14px rgba(245, 158, 11, 0.9)';
            entry.questMarkerSymbol.textContent = '!';
            entry.questMarkerSymbol.style.color = '#ffffff';
        } else if (markerType === 'claimable') {
            entry.questMarkerEl.style.display = 'flex';
            entry.questMarkerEl.style.background = 'linear-gradient(135deg, #10b981, #059669)';
            entry.questMarkerEl.style.border = '2px solid #a7f3d0';
            entry.questMarkerEl.style.boxShadow = '0 0 14px rgba(16, 185, 129, 0.9)';
            entry.questMarkerSymbol.textContent = '?';
            entry.questMarkerSymbol.style.color = '#ffffff';
        } else {
            entry.questMarkerEl.style.display = 'none';
        }
    }

    /**
     * Set overhead Voice Wave Speaking Indicator (green animated audio wave)
     */
    setSpeaking(id, isSpeaking) {
        const entry = this.entries.get(id);
        if (!entry) return;
        const speaking = Boolean(isSpeaking);
        if (entry.isSpeaking !== speaking) {
            entry.isSpeaking = speaking;
            const ind = entry.nameEl?.querySelector('.overhead-voice-indicator');
            if (ind) {
                ind.style.display = speaking ? 'inline-flex' : 'none';
            }
        }
    }

    setHeadBone(id, headBone) {
        const entry = this.entries.get(id);
        if (entry) {
            entry.headBone = headBone;
        }
    }

    getEntry(id) {
        return this.entries.get(id) || null;
    }

    getAnchorWorldPosition(id, outVec = new THREE.Vector3()) {
        const entry = this.entries.get(id);
        if (!entry) return null;
        if (entry.headBone) {
            entry.headBone.getWorldPosition(outVec);
            outVec.y += 0.38;
            return outVec;
        } else if (entry.rootObj) {
            entry.rootObj.getWorldPosition(outVec);
            outVec.y += (entry.heightOffset !== undefined ? entry.heightOffset : 1.95);
            return outVec;
        }
        return null;
    }

    unregisterBadge(id) {
        const entry = this.entries.get(id);
        if (entry) {
            entry.badgeObserver?.disconnect();
            if (entry.badgeEl && entry.badgeEl.parentNode) {
                entry.badgeEl.parentNode.removeChild(entry.badgeEl);
            }
            this.entries.delete(id);
        }
    }

    setRoleTitle(id, roleTitle, roleTitleVi = null) {
        const entry = this.entries.get(id);
        if (entry) {
            entry.roleTitle = roleTitle;
            entry.roleTitleVi = roleTitleVi;
            this.renderBadgeContent(entry);
        }
    }

    registerPanel(id, {matrix, width, height}) {
        const corners = [];
        for (let i = 0; i < 4; i++) {
            corners.push(new THREE.Vector3((i & 1 ? .5 : -.5)*width,
                (i & 2 ? .5 : -.5)*height, 0).applyMatrix4(matrix));
        }
        this.panels.push({ center: new THREE.Vector3().setFromMatrixPosition(matrix),
            normal: new THREE.Vector3(0,0,1).transformDirection(matrix), corners, rect: {id} });
    }

    // Project each front-facing panel once in CSS pixels for both label passes.
    projectPanel({center, normal, corners, rect}, w, h) {
        const camera = this.camera;
        if (camera.position.distanceToSquared(center) > 24*24 ||
            this.tempVec.subVectors(camera.position, center).dot(normal) <= 0) return;
        let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
        for (const point of corners) {
            const p = this.projected.copy(point).project(camera);
            if (p.z < -1 || p.z > 1) return;
            const px = (1+p.x)*w/2, py = (1-p.y)*h/2;
            left = Math.min(left, px);
            right = Math.max(right, px);
            top = Math.min(top, py);
            bottom = Math.max(bottom, py);
        }
        if (right <= 0 || bottom <= 0 || left >= w || top >= h || right-left < 8) return;
        rect.left = left;
        rect.right = right;
        rect.top = top;
        rect.bottom = bottom;
        this.signRects.push(rect);
    }

    update() {
        this.signRects.length = 0;
        this.hudRects.length = 0;
        if (!this.camera) return;

        this.camera.getWorldDirection(this.camDir);
        const rotated = window.innerWidth < window.innerHeight && window.innerWidth <= 900 &&
            document.body.classList.contains('force-landscape');
        const w = this.viewportWidth = rotated ? window.innerHeight : window.innerWidth;
        const h = this.viewportHeight = rotated ? window.innerWidth : window.innerHeight;
        this.chatRect = null;

        const minX = 75;
        const maxX = w - 75;
        const minY = 56;
        const maxY = h - 65;

        const isModalActive = document.body.classList.contains('mode-focus') ||
            !document.body.classList.contains('mode-explore') ||
            document.body.classList.contains('photo-studio-open') ||
            (document.getElementById('deck-terminal-screen') && getComputedStyle(document.getElementById('deck-terminal-screen')).visibility === 'visible' && getComputedStyle(document.getElementById('deck-terminal-screen')).opacity !== '0' && !document.body.classList.contains('terminal-hidden')) ||
            document.querySelector('.anime-dialogue-overlay:not(.hidden)') ||
            document.querySelector('#modal-customizer:not(.hidden)');

        if (isModalActive) {
            this.container.style.display = 'none';
            return;
        } else {
            this.container.style.display = 'block';
        }

        if (this.nametagMode === 'off') {
            for (const [, entry] of this.entries.entries()) {
                if (entry.badgeEl && entry._display !== 'none') {
                    entry.badgeEl.style.display = 'none';
                    entry._display = 'none';
                }
            }
            return;
        }

        const hideEntry = (entry) => {
            if (entry._display !== 'none') {
                entry.badgeEl.style.display = 'none';
                entry._display = 'none';
            }
        };

        const mmoChatEl = document.getElementById('mmo-chat-container');
        const isMmoChatOpen = mmoChatEl && !mmoChatEl.classList.contains('chat-closed') && getComputedStyle(mmoChatEl).display !== 'none';
        const chatRect = this.chatRect = isMmoChatOpen ? logicalRect(mmoChatEl, rotated, h) : null;

        const candidates = [];
        // Sample once before writing badge styles. Controls resize with input mode and language.
        for (const element of this.hudElements) {
            if (element.classList.contains('hidden')) continue;
            const bounds = logicalRect(element, rotated, h);
            if (bounds.width && bounds.height) this.hudRects.push(bounds);
        }

        for (const [id, entry] of this.entries.entries()) {
            entry.badgeX = NaN;
            if (!entry.rootObj || !entry.badgeEl) continue;

            (entry.headBone || entry.rootObj).getWorldPosition(this.tempVec);
            if (!entry.headBone) this.tempVec.y += entry.heightOffset - .35;
            // An elevated label can remain on screen after its owner has left the frame.
            if (id !== 'player' && !this.headVisible(this.tempVec, w, h)) {
                hideEntry(entry);
                continue;
            }
            this.tempVec.y += .35;

            const dist = this.camera.position.distanceTo(this.tempVec);

            if (dist > entry.maxDist) {
                hideEntry(entry);
                continue;
            }

            this.toTarget.copy(this.tempVec).sub(this.camera.position);
            this.toDir.copy(this.toTarget).normalize();
            const dot = this.camDir.dot(this.toDir);

            if (dot <= 0.05) {
                hideEntry(entry);
                continue;
            }

            this.projected.copy(this.tempVec).project(this.camera);

            if (this.projected.z > 1.0 || this.projected.z < -1.0 || Math.abs(this.projected.x) > 1.05 || Math.abs(this.projected.y) > 1.1) {
                hideEntry(entry);
                continue;
            }

            if (id !== 'player' && window.openWorld3D?.collisionSystem?.labelOccluded?.(this.camera.position, this.tempVec)) {
                hideEntry(entry);
                continue;
            }
            let focusAlpha = 1.0;
            if (this.nametagMode === 'focus') {
                const isPlayerSelf = (id === 'player');
                const isCloseProximity = dist < 6.5;
                const isFacingTarget = dot > 0.65;

                if (!isFacingTarget && !isCloseProximity && !isPlayerSelf) {
                    hideEntry(entry);
                    continue;
                }

                const coneFactor = isFacingTarget ? THREE.MathUtils.clamp((dot - 0.65) / 0.18, 0.0, 1.0) : 0.0;
                const proxFactor = isCloseProximity ? THREE.MathUtils.clamp((6.5 - dist) / 2.5, 0.0, 1.0) : 0.0;
                focusAlpha = Math.max(coneFactor, proxFactor);
                if (isPlayerSelf) focusAlpha = Math.max(focusAlpha, 0.92);

                if (focusAlpha <= 0.03) {
                    hideEntry(entry);
                    continue;
                }
            }

            const rawScreenX = (this.projected.x * 0.5 + 0.5) * w;
            const rawScreenY = (-(this.projected.y * 0.5) + 0.5) * h;

            let screenX = Math.max(minX, Math.min(maxX, rawScreenX));
            let screenY = Math.max(minY, Math.min(maxY, rawScreenY));

            if (chatRect && screenX >= chatRect.left - 10 && screenX <= chatRect.right + 25 && screenY >= chatRect.top - 10 && screenY <= chatRect.bottom + 25) {
                hideEntry(entry);
                continue;
            }

            // 3-Tier Smooth Distance LOD:
            // Tier 1 (0 - 8.5m): Full 2 lines (Rank · Lv + Name) + hairline + optional activity whisper (< 7.5m)
            // Tier 2 (8.5 - 22m): Single ultra-clean line ([11px SVG] Name)
            // Tier 3 (> 22m): Smooth opacity fade -> 0 while respecting nametagMode
            let opacity = focusAlpha;
            if (dist > 22.0) {
                const fadeSpan = this.nametagMode === 'always' ? 12.0 : 8.0;
                opacity *= THREE.MathUtils.clamp(1.0 - (dist - 22.0) / fadeSpan, 0.0, 1.0);
            }
            if (opacity <= 0.02) {
                hideEntry(entry);
                continue;
            }

            const nextLod = dist <= 8.5 ? 'near' : (dist <= 22.0 ? 'mid' : 'far');
            if (entry._lodTier !== nextLod) {
                entry._lodTier = nextLod;
                const isNear = nextLod === 'near';
                entry.badgeEl.classList.toggle('lod-near', isNear);
                entry.badgeEl.classList.toggle('lod-mid', nextLod === 'mid');
                entry.badgeEl.classList.toggle('lod-far', nextLod === 'far');
                entry.rankEl.style.display = isNear ? 'flex' : 'none';
                entry.hairlineEl.style.display = isNear ? 'block' : 'none';
                entry.midIconEl.style.display = isNear ? 'none' : 'inline-flex';
                entry.nameEl.style.display = 'flex';
            }

            const showActivity = dist < 7.5 && entry.hasActivity;
            if (entry._showActivity !== showActivity) {
                entry._showActivity = showActivity;
                entry.activityEl.style.display = showActivity ? 'inline-flex' : 'none';
            }

            // Gentle perspective scale keeping typography crisp (1.0 at close range -> 0.76 at 22m+)
            const scale = THREE.MathUtils.clamp(1.0 - Math.max(0, dist - 5.0) * 0.014, 0.76, 1.0);
            if (id !== 'player') {
                const inset = (entry.badgeWidth || 120)*scale/2 + 4;
                screenX = Math.max(inset, Math.min(w-inset, rawScreenX));
                if (Math.abs(screenX-rawScreenX)>24 || rawScreenY < 0 || rawScreenY > h) {
                    hideEntry(entry);
                    continue;
                }
            }

            candidates.push({ entry, screenX, screenY, rawScreenY: screenY, scale, opacity, dist });
        }

        const playerEntry = this.entries.get('player');
        for (const panel of this.panels) this.projectPanel(panel, w, h);
        candidates.sort((a, b) => {
            if (this.signRects.length && a.entry !== b.entry) {
                if (a.entry === playerEntry) return -1;
                if (b.entry === playerEntry) return 1;
            }
            return a.dist - b.dist;
        });

        for (let pass = 0; pass < 3; pass++) {
            let changed = false;
            for (let i = 0; i < candidates.length; i++) {
                if (candidates[i].hidden) continue;
                for (let j = 0; j < i; j++) {
                    const ci = candidates[i];
                    const cj = candidates[j];
                    if (cj.hidden) continue;
                    const wi = (ci.entry.badgeWidth || (ci.dist > 8.5 ? 96 : 168)) * ci.scale;
                    const wj = (cj.entry.badgeWidth || (cj.dist > 8.5 ? 96 : 168)) * cj.scale;
                    const minSepX = Math.max(88, (wi + wj) * 0.5 + 8);
                    const hj = (cj.entry.badgeHeight || (cj.dist > 8.5 ? 20 : 62)) * cj.scale;
                    const minSepY = Math.max(30, hj + 8);
                    const dx = Math.abs(ci.screenX - cj.screenX);
                    const dy = cj.screenY - ci.screenY;
                    if (dx < minSepX && dy > -minSepY && dy < minSepY) {
                        ci.screenY = cj.screenY - minSepY;
                        changed = true;
                    }
                }
                for (const sign of this.signRects) {
                    const c = candidates[i];
                    const half = (c.entry.badgeWidth || 180)*c.scale/2;
                    const height = c.entry.badgeHeight || 80;
                    const bottom = c.screenY - height*(1-c.scale)/2;
                    const drop = sign.bottom+5 - (bottom-height*c.scale);
                    const lift = bottom-sign.top+5;
                    if (c.screenX+half > sign.left-4 && c.screenX-half < sign.right+4 &&
                        lift > .5 && drop > .5) {
                        if (c.entry === playerEntry && drop <= 14 && c.screenY === c.rawScreenY) c.screenY += drop;
                        else if (c.entry === playerEntry && c.rawScreenY-c.screenY+lift <= 120 &&
                            sign.top-5-height*c.scale >= minY) c.screenY -= lift;
                        else {
                            c.hidden = true;
                            break;
                        }
                        changed = true;
                    }
                }
            }
            if (!changed) break;
        }

        // Detect if camera is in close-up portrait proximity to the player avatar (< 3.2m)
        const playerCandidate = playerEntry ? candidates.find(c => c.entry === playerEntry) : null;

        let distToPlayer = Infinity;
        if (playerEntry && playerEntry.rootObj) {
            distToPlayer = this.camera.position.distanceTo(playerEntry.rootObj.position);
        } else if (window.openWorld3D && window.openWorld3D.player) {
            distToPlayer = this.camera.position.distanceTo(window.openWorld3D.player.position);
        } else if (playerCandidate) {
            distToPlayer = playerCandidate.dist;
        }

        const isCloseUpPlayer = distToPlayer < 3.2;

        for (const c of candidates) {
            // Close-up occlusion: if camera is in portrait shot of player,
            // occlude distant background NPC badges whose 2D ray falls over the player
            if (isCloseUpPlayer && c.entry !== playerEntry) {
                if (c.dist > 4.5) {
                    const refX = playerCandidate ? playerCandidate.screenX : (w * 0.5);
                    const dx = Math.abs(c.screenX - refX);
                    if (dx < 320) {
                        hideEntry(c.entry);
                        continue;
                    }
                }
            }

            if (!c.hidden && c.entry !== playerEntry) {
                const half = (c.entry.badgeWidth || 120)*c.scale/2;
                const height = c.entry.badgeHeight || 60;
                const bottom = c.screenY-height*(1-c.scale)/2;
                const top = bottom-height*c.scale;
                c.hidden = top < 48 || this.hudOverlap(c.screenX-half, top, c.screenX+half, bottom);
            }
            if (c.hidden) {
                hideEntry(c.entry);
                continue;
            }
            if (c.entry._display !== 'flex') {
                c.entry.badgeEl.style.display = 'flex';
                c.entry._display = 'flex';
            }
            c.entry.badgeX = c.screenX;
            c.entry.badgeY = c.screenY;
            c.entry.badgeScale = c.scale;
            const nextLeft = Math.round(c.screenX * 2) / 2;
            const nextTop = Math.round(c.screenY * 2) / 2;
            const nextTransform = `translate(-50%, -100%) scale(${c.scale.toFixed(3)})`;
            const nextOpacity = c.opacity.toFixed(2);
            const nextZIndex = String(Math.max(1, Math.round(1000 - c.dist * 10)));
            if (c.entry._left !== nextLeft) {
                c.entry.badgeEl.style.left = `${nextLeft}px`;
                c.entry._left = nextLeft;
            }
            if (c.entry._top !== nextTop) {
                c.entry.badgeEl.style.top = `${nextTop}px`;
                c.entry._top = nextTop;
            }
            if (c.entry._transform !== nextTransform) {
                c.entry.badgeEl.style.transform = nextTransform;
                c.entry._transform = nextTransform;
            }
            if (c.entry._opacity !== nextOpacity) {
                c.entry.badgeEl.style.opacity = nextOpacity;
                c.entry._opacity = nextOpacity;
            }
            if (c.entry._zIndex !== nextZIndex) {
                // Dynamic depth sorting: closer entities strictly render in front
                c.entry.badgeEl.style.zIndex = nextZIndex;
                c.entry._zIndex = nextZIndex;
            }
        }
    }

    hudOverlap(left, top, right, bottom) {
        for (const r of this.hudRects) {
            if (right > r.left && left < r.right && bottom > r.top && top < r.bottom) return true;
        }
        return false;
    }

    headVisible(point, w, h) {
        const p = this.projected.copy(point).project(this.camera);
        if (Math.abs(p.x) > 1 || Math.abs(p.y) > 1 || Math.abs(p.z) > 1) return false;
        const x = (1+p.x)*w/2, y = (1-p.y)*h/2;
        const radius = this.camera.position.distanceToSquared(point)<2.2*2.2 ? 18 : 4;
        return !this.hudOverlap(x-radius,y-radius,x+radius,y+radius);
    }

    destroy() {
        for (const [id] of this.entries.entries()) {
            this.unregisterBadge(id);
        }
        if (this.container && this.container.parentNode) {
            this.container.parentNode.removeChild(this.container);
        }
    }
}
