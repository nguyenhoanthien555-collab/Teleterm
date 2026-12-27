import * as THREE from 'three';
import { persistenceManager } from '../core/persistence-manager.js';

/**
 * TELETERM 3D — CINEMATIC REALISTIC PHOTO STUDIO & SMART CAMERA MODAL (Item 56)
 * Engineered according to Argon Architecture Spec:
 * 1. Synchronous Render & Offscreen Canvas 2D: Zero black-frame glitches, crisp buffer capture.
 * 2. Focal Length Selector (24mm / 35mm / 50mm / 85mm) mapping cleanly to vertical camera FOV.
 * 3. Optical Depth-of-Field toggle (soft peripheral bokeh/vignette overlay + optional bokeh hook).
 * 4. Rule-of-Thirds Composition Grid & Golden-Hour / Kataware-doki Light Lock toggle.
 * 5. Base Anime LUT/Filter Gradings + 3 Unlockable Goshuincho Film Filters
 *    (`shinkai_gold`, `ghibli_nostalgia`, `tokyo_night_800t`).
 * 6. Pose Quick-Selector (PhotoPose, VibeDance, Wave, Bow, Meditate) & Dual Persistence.
 * 7. 100% Node-safe: importing/constructing in Node skips DOM creation cleanly.
 */

export const STUDIO_FOCAL_LENGTHS = Object.freeze([
    { mm: 24, fov: 53, label: '24mm', nameEn: '24mm Wide', nameVi: '24mm Rộng' },
    { mm: 35, fov: 38, label: '35mm', nameEn: '35mm Classic', nameVi: '35mm Cổ điển' },
    { mm: 50, fov: 27, label: '50mm', nameEn: '50mm Natural', nameVi: '50mm Tự nhiên' },
    { mm: 85, fov: 16, label: '85mm', nameEn: '85mm Portrait', nameVi: '85mm Chân dung' }
]);

/** Full-frame 35mm sensor (24mm height) vertical FOV conversion for any focal length in mm. */
export function focalLengthToVerticalFov(focalMm = 35) {
    const mm = Math.max(12, Math.min(200, Number(focalMm) || 35));
    return Math.round((2 * Math.atan(12 / mm) * (180 / Math.PI)) * 10) / 10;
}

export const GOLDEN_HOUR_KATAWARE_TIME = 17.65;

export const STUDIO_FILTERS = [
    { id: 'original', name: 'Original', nameVi: 'Gốc', filterStr: 'none', unlockable: false },
    { id: 'shinkai', name: 'Sunlit Clear', nameVi: 'Nắng trong', filterStr: 'saturate(1.32) contrast(1.08) brightness(1.04)', unlockable: false },
    { id: 'cyberpunk', name: 'Evening Glow', nameVi: 'Hoàng hôn ấm', filterStr: 'saturate(1.25) hue-rotate(-8deg) contrast(1.12) brightness(1.02)', unlockable: false },
    { id: 'zen_film', name: 'Zen Film', nameVi: 'Phim trầm', filterStr: 'sepia(0.24) contrast(1.08) brightness(0.98)', unlockable: false },
    { id: 'anime_bloom', name: 'Soft Bloom', nameVi: 'Dịu sáng', filterStr: 'brightness(1.08) contrast(1.05) saturate(1.15)', unlockable: false },
    {
        id: 'shinkai_gold',
        name: 'Shinkai Gold',
        nameVi: 'Shinkai Vàng',
        filterStr: 'saturate(1.38) contrast(1.12) sepia(0.14) hue-rotate(-6deg) brightness(1.05)',
        unlockable: true,
        milestoneStamps: 5
    },
    {
        id: 'ghibli_nostalgia',
        name: 'Ghibli Nostalgia',
        nameVi: 'Hoài Niệm Ghibli',
        filterStr: 'saturate(1.18) sepia(0.22) contrast(1.04) brightness(1.06)',
        unlockable: true,
        milestoneStamps: 5
    },
    {
        id: 'tokyo_night_800t',
        name: 'Tokyo Night 800T',
        nameVi: 'Đêm Tokyo 800T',
        filterStr: 'contrast(1.18) saturate(1.24) hue-rotate(12deg) brightness(0.96)',
        unlockable: true,
        milestoneStamps: 5
    }
];

const STUDIO_POSES = [
    { id: 'PhotoPose', en: 'Peace', vi: 'V-Sign' },
    { id: 'VibeDance', en: 'Dance', vi: 'Nhảy' },
    { id: 'Wave', en: 'Wave', vi: 'Vẫy tay' },
    { id: 'Bow', en: 'Bow', vi: 'Cúi chào' },
    { id: 'Meditate', en: 'Zen', vi: 'Thiền' }
];

const LOCK_ICON_SVG = '<svg class="studio-lock-svg" width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="11" width="16" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/></svg>';

export class PhotoStudioModal {
    constructor(openWorld3D, options = {}) {
        this.world = openWorld3D;
        this.renderer = openWorld3D?.renderer;
        this.scene = openWorld3D?.scene;
        this.camera = openWorld3D?.camera;
        this.canvas = openWorld3D?.canvas;

        this.isOpen = false;
        this.activeFilter = 'original';
        this.activeFocalMm = 35;
        this.previousFov = null;
        this.dofEnabled = false;
        this.goldenHourLock = false;
        this.preGoldenHour = null;
        this.showRuleOfThirds = false;
        this.showWatermark = true;

        this.audioCtx = null;
        if (typeof document !== 'undefined' && options.headless !== true) {
            this._initDOM();
        }
    }

    isFilterUnlocked(filterId) {
        const def = STUDIO_FILTERS.find(f => f.id === filterId);
        if (!def) return false;
        if (!def.unlockable) return true;
        if (typeof window === 'undefined') return false;
        const filters = window.goshuinchoModal?.getState?.()?.milestoneRewards?.filters;
        return Array.isArray(filters) && filters.includes(filterId);
    }

    setFocalLength(mm) {
        const entry = STUDIO_FOCAL_LENGTHS.find(f => f.mm === Number(mm)) || STUDIO_FOCAL_LENGTHS[1];
        this.activeFocalMm = entry.mm;
        const fov = focalLengthToVerticalFov(entry.mm);
        const cam = this.camera || (typeof window !== 'undefined' ? window.openWorld3D?.camera : null);
        if (cam && typeof cam.fov === 'number') {
            if (this.previousFov === null) this.previousFov = cam.fov;
            cam.fov = fov;
            cam.updateProjectionMatrix?.();
        }
        if (typeof document !== 'undefined') {
            document.querySelectorAll('#studio-focal-pills .dock-pill').forEach(btn => {
                btn.classList.toggle('active', Number(btn.dataset.focal) === entry.mm);
            });
        }
        return fov;
    }

    setDepthOfField(enabled) {
        this.dofEnabled = Boolean(enabled);
        if (typeof document !== 'undefined') {
            document.getElementById('btn-studio-dof')?.classList.toggle('active', this.dofEnabled);
            document.getElementById('studio-dof-overlay')?.classList.toggle('hidden', !this.dofEnabled);
        }
        try {
            const pp = this.world?.postProcessing || (typeof window !== 'undefined' ? window.openWorld3D?.postProcessing : null);
            pp?.setBokeh?.(this.dofEnabled);
        } catch (_) {}
        return this.dofEnabled;
    }

    setRuleOfThirds(enabled) {
        this.showRuleOfThirds = Boolean(enabled);
        if (typeof document !== 'undefined') {
            document.getElementById('btn-studio-grid')?.classList.toggle('active', this.showRuleOfThirds);
            document.getElementById('studio-grid-overlay')?.classList.toggle('hidden', !this.showRuleOfThirds);
        }
        return this.showRuleOfThirds;
    }

    setGoldenHourLock(enabled) {
        const next = Boolean(enabled);
        const clock = typeof window !== 'undefined' ? window.dayNightCycleSystem : null;
        if (next && !this.goldenHourLock) {
            this.preGoldenHour = clock ? clock.time : 12.0;
            this.goldenHourLock = true;
            if (clock?.lockTime) clock.lockTime(GOLDEN_HOUR_KATAWARE_TIME);
            this._syncTimeSlider(GOLDEN_HOUR_KATAWARE_TIME);
        } else if (!next && this.goldenHourLock) {
            this.goldenHourLock = false;
            const restore = this.preGoldenHour ?? 12.0;
            this.preGoldenHour = null;
            if (clock?.lockTime) clock.lockTime(restore);
            this._syncTimeSlider(restore);
        }
        if (typeof document !== 'undefined') {
            document.getElementById('btn-studio-golden')?.classList.toggle('active', this.goldenHourLock);
        }
        return this.goldenHourLock;
    }

    _syncTimeSlider(val) {
        if (typeof document === 'undefined') return;
        const slider = document.getElementById('studio-time-slider');
        const label = document.getElementById('studio-time-label');
        const hrs = Math.floor(val);
        const mins = Math.floor((val - hrs) * 60);
        if (slider) slider.value = String(val);
        if (label) label.textContent = `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
    }

    _initDOM() {
        if (typeof document === 'undefined' || !document.body) return;
        if (document.getElementById('photo-studio-modal')) return;

        const modalHtml = `
            <div id="photo-studio-modal" class="photo-studio-modal hidden">
                <!-- Optical Depth-of-Field Soft Peripheral Bokeh Overlay -->
                <div id="studio-dof-overlay" class="studio-dof-overlay hidden" aria-hidden="true"></div>

                <!-- Rule of Thirds Grid Overlay -->
                <div id="studio-grid-overlay" class="studio-grid-overlay hidden">
                    <div class="grid-line h-1"></div>
                    <div class="grid-line h-2"></div>
                    <div class="grid-line v-1"></div>
                    <div class="grid-line v-2"></div>
                    <div class="grid-node n-1"></div>
                    <div class="grid-node n-2"></div>
                    <div class="grid-node n-3"></div>
                    <div class="grid-node n-4"></div>
                </div>

                <!-- Locked Film Filter Preview Badge -->
                <div id="studio-lock-badge" class="studio-lock-badge hidden" role="status" aria-live="polite"></div>

                <!-- Top Header & Controls -->
                <div class="studio-top-bar">
                    <div class="studio-title">
                        <span class="studio-icon tt-icon" data-icon="camera" data-size="16" style="color:#efbb72;"></span>
                        <span id="studio-title-label">Photo Studio</span>
                    </div>
                    <div class="studio-top-actions">
                        <button id="btn-studio-dof" class="studio-btn-toggle" type="button" title="Toggle Optical Depth of Field"><span class="tt-icon" data-icon="aperture" data-size="13"></span><span class="studio-btn-label" id="studio-dof-label">DoF</span></button>
                        <button id="btn-studio-golden" class="studio-btn-toggle" type="button" title="Lock Kataware-doki Golden Hour"><span class="tt-icon" data-icon="sun" data-size="13"></span><span class="studio-btn-label" id="studio-golden-label">Golden</span></button>
                        <button id="btn-studio-grid" class="studio-btn-toggle" type="button" title="Toggle Rule of Thirds Grid"><span class="tt-icon" data-icon="ruler" data-size="13"></span><span class="studio-btn-label" id="studio-grid-label">Grid</span></button>
                        <button id="btn-studio-watermark" class="studio-btn-toggle active" type="button" title="Toggle Watermark"><span class="tt-icon" data-icon="tag" data-size="13"></span><span class="studio-btn-label" id="studio-wm-label">Mark</span></button>
                        <button id="btn-studio-gallery" class="studio-btn-toggle" type="button" title="View Saved Photos"><span class="tt-icon" data-icon="image" data-size="13"></span><span class="studio-btn-label" id="studio-gallery-label">Gallery</span></button>
                        <button id="btn-studio-close" class="studio-btn-close" type="button" title="Close Photo Studio" aria-label="Close"><span class="tt-icon" data-icon="x" data-size="16"></span></button>
                    </div>
                </div>

                <!-- Bottom Floating Control Deck -->
                <div class="studio-dock">
                    <!-- Focal Length Selector -->
                    <div class="studio-dock-section">
                        <div class="dock-label" id="studio-lens-heading">LENS</div>
                        <div class="dock-pill-group" id="studio-focal-pills">
                            ${STUDIO_FOCAL_LENGTHS.map(f => `
                                <button type="button" class="dock-pill ${f.mm === 35 ? 'active' : ''}" data-focal="${f.mm}">${f.label}</button>
                            `).join('')}
                        </div>
                    </div>

                    <!-- Filters (Base + 3 Goshuincho Unlockable Film Filters) -->
                    <div class="studio-dock-section">
                        <div class="dock-label" id="studio-filters-heading">FILTERS</div>
                        <div class="dock-pill-group" id="studio-filter-pills">
                            ${STUDIO_FILTERS.map(f => `
                                <button type="button" class="dock-pill ${f.id === 'original' ? 'active' : ''}" data-filter="${f.id}">${f.name}</button>
                            `).join('')}
                        </div>
                    </div>

                    <!-- Poses -->
                    <div class="studio-dock-section">
                        <div class="dock-label" id="studio-poses-heading">AVATAR POSE</div>
                        <div class="dock-pill-group" id="studio-pose-pills">
                            ${STUDIO_POSES.map((p, idx) => `
                                <button type="button" class="dock-pill ${idx === 0 ? 'active' : ''}" data-pose="${p.id}">${p.en}</button>
                            `).join('')}
                        </div>
                    </div>

                    <!-- Time of Day Slider -->
                    <div class="studio-dock-section studio-time-section">
                        <div class="dock-label"><span id="studio-time-heading">TIME OF DAY</span>: <b id="studio-time-label">12:00</b></div>
                        <input type="range" id="studio-time-slider" min="0" max="24" step="0.25" value="12" class="studio-range">
                    </div>

                    <!-- Shutter Action Button -->
                    <div class="studio-dock-action">
                        <button type="button" id="btn-studio-shutter" class="studio-shutter-btn">
                            <span class="shutter-icon tt-icon" data-icon="camera" data-size="18"></span>
                            <span id="studio-shutter-label">Capture</span>
                        </button>
                    </div>
                </div>

                <!-- Photo Gallery Drawer -->
                <div id="studio-gallery-drawer" class="studio-gallery-drawer hidden">
                    <div class="gallery-header">
                        <span id="studio-gallery-title">Saved Photos</span>
                        <button type="button" id="btn-close-gallery" class="gallery-close-btn" aria-label="Close"><span class="tt-icon" data-icon="x" data-size="16"></span></button>
                    </div>
                    <div id="gallery-grid" class="gallery-grid">
                        <div class="gallery-empty">No saved photos yet. Tap Capture to save your first snapshot!</div>
                    </div>
                </div>

                <!-- Flash animation effect -->
                <div id="studio-flash" class="studio-flash"></div>
            </div>
        `;

        document.body.insertAdjacentHTML('beforeend', modalHtml);
        window.TeleTermIcons?.hydrate(document.getElementById('photo-studio-modal'));
        this._injectStyles();
        this._bindEvents();
        this._applyLocalization();
        window.addEventListener('teleterm-language-changed', () => this._applyLocalization());
        window.addEventListener('teleterm:goshuincho-close', () => this._refreshFilterLocks());
    }

    _isVi() {
        return typeof window !== 'undefined' && window.TeleTermI18n?.getLanguage?.() === 'vi';
    }

    _refreshFilterLocks() {
        if (typeof document === 'undefined') return;
        const vi = this._isVi();
        document.querySelectorAll('#studio-filter-pills .dock-pill').forEach(btn => {
            const def = STUDIO_FILTERS.find(f => f.id === btn.dataset.filter);
            if (!def) return;
            const unlocked = this.isFilterUnlocked(def.id);
            const label = vi ? def.nameVi : def.name;
            btn.classList.toggle('is-locked', !unlocked);
            btn.innerHTML = unlocked ? label : `${LOCK_ICON_SVG}<span>${label}</span>`;
            if (!unlocked) {
                btn.title = vi
                    ? `Xem trước · Mở khóa tại 5/7 con dấu Goshuincho`
                    : `Preview · Unlock at 5/7 Goshuincho stamps`;
            } else {
                btn.title = label;
            }
        });
        this._updateLockBadge();
    }

    _updateLockBadge() {
        if (typeof document === 'undefined') return;
        const badge = document.getElementById('studio-lock-badge');
        if (!badge) return;
        const unlocked = this.isFilterUnlocked(this.activeFilter);
        if (unlocked) {
            badge.classList.add('hidden');
            return;
        }
        const vi = this._isVi();
        const def = STUDIO_FILTERS.find(f => f.id === this.activeFilter);
        const filterName = def ? (vi ? def.nameVi : def.name) : this.activeFilter;
        badge.innerHTML = `${LOCK_ICON_SVG}<span>${vi ? `Xem trước ${filterName} · Cần 5/7 dấu Goshuincho để lưu` : `${filterName} Preview · Collect 5/7 Goshuincho stamps to unlock`}</span>`;
        badge.classList.remove('hidden');
    }

    _applyLocalization() {
        if (typeof document === 'undefined') return;
        const vi = this._isVi();
        const set = (id, text) => {
            const el = document.getElementById(id);
            if (el) el.textContent = text;
        };
        set('studio-title-label', vi ? 'Phòng chụp ảnh' : 'Photo Studio');
        set('studio-dof-label', vi ? 'Xóa phông' : 'DoF');
        set('studio-golden-label', vi ? 'Giờ vàng' : 'Golden');
        set('studio-grid-label', vi ? 'Lưới' : 'Grid');
        set('studio-wm-label', vi ? 'Dấu ảnh' : 'Mark');
        set('studio-gallery-label', vi ? 'Bộ sưu tập' : 'Gallery');
        set('studio-lens-heading', vi ? 'Tiêu cự' : 'Lens');
        set('studio-filters-heading', vi ? 'Bộ lọc màu' : 'Filters');
        set('studio-poses-heading', vi ? 'Tạo dáng' : 'Pose');
        set('studio-time-heading', vi ? 'Giờ trong ngày' : 'Time');
        set('studio-shutter-label', vi ? 'Chụp ảnh' : 'Capture');
        set('studio-gallery-title', vi ? 'Ảnh đã chụp' : 'Saved Photos');

        const closeBtn = document.getElementById('btn-studio-close');
        if (closeBtn) {
            const label = vi ? 'Đóng' : 'Close';
            closeBtn.title = label;
            closeBtn.setAttribute('aria-label', label);
        }
        const closeGal = document.getElementById('btn-close-gallery');
        if (closeGal) closeGal.setAttribute('aria-label', vi ? 'Đóng' : 'Close');

        this._refreshFilterLocks();
        document.querySelectorAll('#studio-pose-pills .dock-pill').forEach(btn => {
            const def = STUDIO_POSES.find(p => p.id === btn.dataset.pose);
            if (def) btn.textContent = vi ? def.vi : def.en;
        });
    }

    _injectStyles() {
        const style = document.createElement('style');
        style.textContent = `
            .photo-studio-modal {
                position: fixed; inset: 0; z-index: 100040;
                pointer-events: none;
                display: flex; flex-direction: column; justify-content: space-between;
                box-sizing: border-box;
                user-select: none;
            }
            .photo-studio-modal.hidden { display: none !important; }
            body.photo-studio-open :is(#mobile-rpg-actions, #virtual-joystick-zone, #world-interact-prompt,
                #player-inventory-hotbar, #hotbar-item-title-banner, #btn-floating-chat-open,
                .genshin-quest-tracker, .tod-quest-toast, #trail-bearing, #campfire-lofi-badge,
                #lofi-vibe-panel, .lofi-vibe-panel,
                .cyber-top-nav, #desktop-titlebar) {
                display: none !important;
            }

            /* Optical Depth-of-Field Soft Edge Bokeh & Vignette */
            .studio-dof-overlay {
                position: absolute; inset: 0; pointer-events: none;
                background: radial-gradient(circle at 50% 48%, rgba(10, 27, 25, 0) 44%, rgba(8, 22, 20, 0.24) 76%, rgba(6, 17, 15, 0.56) 100%);
                backdrop-filter: blur(2.4px); -webkit-backdrop-filter: blur(2.4px);
                mask-image: radial-gradient(circle at 50% 48%, transparent 38%, rgba(0, 0, 0, 0.45) 68%, #000 100%);
                -webkit-mask-image: radial-gradient(circle at 50% 48%, transparent 38%, rgba(0, 0, 0, 0.45) 68%, #000 100%);
            }
            .studio-dof-overlay.hidden { display: none; }

            /* Rule of Thirds */
            .studio-grid-overlay {
                position: absolute; inset: 0; pointer-events: none;
            }
            .studio-grid-overlay.hidden { display: none; }
            .grid-line {
                position: absolute; background: rgba(255, 248, 232, 0.28);
            }
            .grid-line.h-1 { top: 33.33%; left: 0; right: 0; height: 1px; }
            .grid-line.h-2 { top: 66.66%; left: 0; right: 0; height: 1px; }
            .grid-line.v-1 { left: 33.33%; top: 0; bottom: 0; width: 1px; }
            .grid-line.v-2 { left: 66.66%; top: 0; bottom: 0; width: 1px; }
            .grid-node {
                position: absolute; width: 8px; height: 8px; margin: -4px 0 0 -4px;
                border-radius: 50%; border: 1px solid rgba(239, 187, 114, 0.72);
                background: rgba(15, 39, 35, 0.35);
            }
            .grid-node.n-1 { left: 33.33%; top: 33.33%; }
            .grid-node.n-2 { left: 66.66%; top: 33.33%; }
            .grid-node.n-3 { left: 33.33%; top: 66.66%; }
            .grid-node.n-4 { left: 66.66%; top: 66.66%; }

            /* Locked Film Preview Badge */
            .studio-lock-badge {
                position: absolute; top: calc(58px + env(safe-area-inset-top)); left: 50%;
                transform: translateX(-50%);
                display: inline-flex; align-items: center; gap: 6px;
                padding: 6px 12px; border-radius: 999px;
                background: rgba(15, 39, 35, 0.92); border: 1px solid rgba(239, 187, 114, 0.55);
                color: #ffda91; font-size: 12px; font-weight: 600;
                box-shadow: 0 6px 18px rgba(6, 23, 18, 0.5);
                pointer-events: none;
            }
            .studio-lock-badge.hidden { display: none; }
            .studio-lock-svg { flex-shrink: 0; opacity: 0.9; }
            .dock-pill { display: inline-flex; align-items: center; gap: 4px; }
            .dock-pill.is-locked { border-style: dashed; color: #b8c9bc; }

            /* Top Bar */
            .studio-top-bar {
                pointer-events: auto;
                box-sizing: border-box;
                width: 100%;
                display: flex; flex-wrap: nowrap; justify-content: space-between; align-items: center; gap: 8px;
                padding: calc(10px + env(safe-area-inset-top)) max(12px, env(safe-area-inset-right)) 10px max(12px, env(safe-area-inset-left));
                background: linear-gradient(180deg, rgba(10, 27, 25, 0.94) 0%, rgba(10, 27, 25, 0.55) 75%, rgba(10, 27, 25, 0) 100%);
            }
            .studio-title {
                display: flex; align-items: center; gap: 6px; min-width: 0;
                font-family: var(--font-display, 'Newsreader', Georgia, serif);
                font-weight: 600; font-size: 16px; line-height: 1.1;
                color: #fff8e8; white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
            }
            .studio-top-actions {
                display: flex; align-items: center; gap: 6px; flex-shrink: 0;
            }
            .studio-btn-toggle {
                display: inline-flex; align-items: center; justify-content: center; gap: 4px;
                min-height: 36px; padding: 6px 10px;
                background: rgba(19, 45, 41, 0.88);
                border: 1px solid rgba(230, 203, 144, 0.28);
                color: #cedacf; font-size: 12px; font-weight: 600;
                border-radius: 9px; cursor: pointer; white-space: nowrap;
                transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
            }
            .studio-btn-toggle.active {
                background: rgba(239, 187, 114, 0.2);
                border-color: #efbb72;
                color: #ffda91;
            }
            .studio-btn-close {
                background: rgba(173, 68, 44, 0.25);
                border: 1px solid rgba(230, 109, 72, 0.55);
                color: #fff8e8; min-width: 40px; min-height: 40px; width: 40px; height: 40px;
                border-radius: 10px; flex-shrink: 0;
                display: flex; align-items: center; justify-content: center;
                cursor: pointer; transition: background-color 0.15s ease;
            }
            .studio-btn-close:hover { background: #ad442c; color: #fff; }

            /* Bottom Dock */
            .studio-dock {
                pointer-events: auto;
                box-sizing: border-box;
                margin: 0 auto calc(14px + env(safe-area-inset-bottom));
                max-width: calc(100% - 20px);
                background: rgba(15, 39, 35, 0.94);
                border: 1px solid rgba(230, 203, 144, 0.36);
                box-shadow: 0 12px 32px rgba(6, 23, 18, 0.55);
                border-radius: 16px;
                padding: 12px 16px;
                display: flex; align-items: center; gap: 16px; flex-wrap: wrap; justify-content: center;
                backdrop-filter: blur(12px); -webkit-backdrop-filter: blur(12px);
            }
            .studio-dock-section {
                display: flex; flex-direction: column; gap: 5px; min-width: 0; max-width: 100%;
            }
            .dock-label {
                font-size: 11px; font-weight: 700; color: #efbb72;
                letter-spacing: 0.04em; text-transform: uppercase;
            }
            .dock-pill-group {
                display: flex; gap: 5px; overflow-x: auto; max-width: 100%;
                scrollbar-width: none; -webkit-overflow-scrolling: touch;
            }
            .dock-pill-group::-webkit-scrollbar { display: none; }
            .dock-pill {
                flex-shrink: 0; white-space: nowrap;
                background: #1d3933; border: 1px solid rgba(230, 203, 144, 0.22);
                color: #cedacf; font-size: 12px; font-weight: 600;
                min-height: 34px; padding: 5px 10px;
                border-radius: 8px; cursor: pointer;
                transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
            }
            .dock-pill:hover { border-color: #efbb72; color: #fff8e8; }
            .dock-pill.active {
                background: rgba(239, 187, 114, 0.22); border-color: #efbb72; color: #ffda91;
            }
            .studio-range {
                width: 140px; accent-color: #efbb72; cursor: pointer; min-height: 28px;
            }
            .studio-shutter-btn {
                background: #ad442c; border: 1px solid #da704c; color: #fff9eb;
                font-weight: 700; font-size: 13px; min-height: 44px;
                padding: 10px 18px; border-radius: 12px; cursor: pointer;
                display: flex; align-items: center; justify-content: center; gap: 7px;
                white-space: nowrap; transition: background-color 0.15s ease, transform 0.12s ease;
            }
            .studio-shutter-btn:hover { background: #be4b2d; }
            .studio-shutter-btn:active { transform: scale(0.97); }

            /* Flash animation */
            .studio-flash {
                position: absolute; inset: 0; background: #fff8e8; opacity: 0;
                pointer-events: none; transition: opacity 0.35s ease-out;
            }
            .studio-flash.active { opacity: 0.72; transition: none; }

            /* Gallery Drawer */
            .studio-gallery-drawer {
                position: absolute; right: 12px; top: calc(64px + env(safe-area-inset-top));
                bottom: calc(92px + env(safe-area-inset-bottom)); width: min(320px, calc(100% - 24px));
                background: rgba(15, 39, 35, 0.96); border: 1px solid rgba(230, 203, 144, 0.38);
                border-radius: 14px; padding: 14px; display: flex; flex-direction: column; gap: 10px;
                pointer-events: auto; backdrop-filter: blur(14px);
                box-shadow: 0 14px 36px rgba(6, 23, 18, 0.65);
            }
            .studio-gallery-drawer.hidden { display: none; }
            .gallery-header {
                display: flex; justify-content: space-between; align-items: center;
                font-size: 13px; font-weight: 700; color: #efbb72;
                border-bottom: 1px solid rgba(230, 203, 144, 0.2); padding-bottom: 8px;
            }
            .gallery-close-btn {
                background: none; border: none; color: #cedacf; cursor: pointer;
                min-width: 40px; min-height: 40px; display: flex; align-items: center; justify-content: center;
            }
            .gallery-grid {
                flex: 1; overflow-y: auto; display: flex; flex-direction: column; gap: 10px;
            }
            .gallery-item {
                position: relative; border-radius: 8px; overflow: hidden;
                border: 1px solid rgba(230, 203, 144, 0.25);
            }
            .gallery-item img { width: 100%; display: block; border-radius: 6px; }
            .gallery-empty {
                font-size: 12px; color: #a5b9ac; text-align: center; margin-top: 32px; line-height: 1.5;
            }

            /* Mobile Portrait & Narrow Viewports */
            @media (max-width: 640px) {
                .studio-top-bar { padding: calc(8px + env(safe-area-inset-top)) 10px 8px; gap: 6px; }
                .studio-title { font-size: 14px; }
                .studio-btn-toggle { min-width: 40px; min-height: 40px; padding: 6px 8px; }
                .studio-btn-label { display: none; }
                .studio-btn-close { min-width: 44px; min-height: 44px; width: 44px; height: 44px; }
                .studio-dock {
                    width: calc(100% - 16px); max-width: none;
                    margin: 0 8px calc(10px + env(safe-area-inset-bottom));
                    padding: 10px 12px; gap: 8px;
                    display: grid; grid-template-columns: 1fr auto; align-items: center;
                }
                .studio-dock-section:nth-child(1),
                .studio-dock-section:nth-child(2) { grid-column: 1 / -1; }
                .studio-time-section { grid-column: 1; }
                .studio-range { width: 100%; }
                .studio-dock-action { grid-column: 2; }
                .dock-pill { min-height: 36px; padding: 5px 10px; font-size: 12px; }
            }
            @media (max-height: 480px) {
                .studio-top-bar { padding: 6px 10px; }
                .studio-dock {
                    padding: 8px 12px; gap: 8px 12px; margin-bottom: 8px;
                    display: flex; flex-wrap: nowrap; align-items: flex-end; justify-content: space-between;
                    overflow-x: auto; max-width: calc(100% - 16px);
                }
                .studio-dock-section { flex: 0 1 auto; }
                .studio-range { width: 110px; }
                .studio-shutter-btn { padding: 8px 14px; min-height: 40px; }
            }
        `;
        document.head.appendChild(style);
    }

    _bindEvents() {
        // Close
        document.getElementById('btn-studio-close')?.addEventListener('click', () => this.close());

        // Optical DoF toggle
        document.getElementById('btn-studio-dof')?.addEventListener('click', () => {
            this.setDepthOfField(!this.dofEnabled);
        });

        // Golden-hour / Kataware-doki light lock toggle
        document.getElementById('btn-studio-golden')?.addEventListener('click', () => {
            this.setGoldenHourLock(!this.goldenHourLock);
        });

        // Grid toggle
        document.getElementById('btn-studio-grid')?.addEventListener('click', () => {
            this.setRuleOfThirds(!this.showRuleOfThirds);
        });

        // Watermark toggle
        const wmBtn = document.getElementById('btn-studio-watermark');
        wmBtn?.addEventListener('click', () => {
            this.showWatermark = !this.showWatermark;
            wmBtn.classList.toggle('active', this.showWatermark);
        });

        // Gallery Drawer toggle
        const galBtn = document.getElementById('btn-studio-gallery');
        const galDrawer = document.getElementById('studio-gallery-drawer');
        const closeGalBtn = document.getElementById('btn-close-gallery');
        galBtn?.addEventListener('click', () => {
            const isHidden = galDrawer?.classList.toggle('hidden');
            if (!isHidden) this._loadGalleryPhotos();
        });
        closeGalBtn?.addEventListener('click', () => galDrawer?.classList.add('hidden'));

        // Focal length selector (24mm / 35mm / 50mm / 85mm)
        document.getElementById('studio-focal-pills')?.addEventListener('click', (e) => {
            const btn = e.target.closest('.dock-pill');
            if (!btn) return;
            this.setFocalLength(Number(btn.dataset.focal));
        });

        // Filter selection (with graceful preview lock badge for Goshuincho film filters)
        document.getElementById('studio-filter-pills')?.addEventListener('click', (e) => {
            const btn = e.target.closest('.dock-pill');
            if (!btn) return;
            document.querySelectorAll('#studio-filter-pills .dock-pill').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            this.activeFilter = btn.dataset.filter;
            this._applyCanvasFilter(this.activeFilter);
            this._updateLockBadge();
        });

        // Pose selection
        document.getElementById('studio-pose-pills')?.addEventListener('click', (e) => {
            const btn = e.target.closest('.dock-pill');
            if (!btn) return;
            document.querySelectorAll('#studio-pose-pills .dock-pill').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            const poseName = btn.dataset.pose;
            const ret = this.world?.retargeter || this.world?.playerRetargeter;
            if (ret?.setAnimation) {
                ret.setAnimation(poseName);
            }
        });

        // Time of Day Slider
        const timeSlider = document.getElementById('studio-time-slider');
        const timeLabel = document.getElementById('studio-time-label');
        timeSlider?.addEventListener('input', (e) => {
            const val = parseFloat(e.target.value);
            if (this.goldenHourLock && Math.abs(val - GOLDEN_HOUR_KATAWARE_TIME) > 0.3) {
                this.goldenHourLock = false;
                document.getElementById('btn-studio-golden')?.classList.remove('active');
            }
            const hrs = Math.floor(val);
            const mins = Math.floor((val - hrs) * 60);
            if (timeLabel) timeLabel.textContent = `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}`;
            if (window.dayNightCycleSystem) {
                window.dayNightCycleSystem.lockTime(val);
            }
        });

        // Shutter Button
        document.getElementById('btn-studio-shutter')?.addEventListener('click', () => this.takeSnapshot());
    }

    _applyCanvasFilter(filterId) {
        const found = STUDIO_FILTERS.find(f => f.id === filterId);
        if (this.canvas) {
            this.canvas.style.filter = found ? found.filterStr : 'none';
        }
    }

    open() {
        if (this.isOpen) return;
        const clock = typeof window !== 'undefined' ? window.dayNightCycleSystem : null;
        this.previousHour = clock?.isLocked ? clock.lockedHour : null;
        const cam = this.camera || (typeof window !== 'undefined' ? window.openWorld3D?.camera : null);
        if (cam && typeof cam.fov === 'number' && this.previousFov === null) {
            this.previousFov = cam.fov;
        }
        if (typeof document !== 'undefined') {
            document.getElementById('lofi-vibe-panel')?.classList.add('hidden');
            window.goshuinchoModal?.close?.();
            window.fishDexModal?.close?.();
            window.graphicsManager?.close?.();
            document.querySelectorAll('dialog[open]').forEach(d => { try { d.close(); } catch { /* ignore */ } });
            const slider = document.getElementById('studio-time-slider');
            const label = document.getElementById('studio-time-label');
            if (slider && clock) slider.value = clock.time;
            if (label && clock) label.textContent = clock.getTimeString();
            document.body.classList.add('photo-studio-open');
            this._applyLocalization();
            document.getElementById('photo-studio-modal')?.classList.remove('hidden');
        }
        this.isOpen = true;
        this.setFocalLength(this.activeFocalMm);
        const ret = this.world?.retargeter || this.world?.playerRetargeter;
        if (ret?.setAnimation) {
            ret.setAnimation('PhotoPose');
        }
    }

    close() {
        if (!this.isOpen) return;
        this.isOpen = false;
        this.goldenHourLock = false;
        this.preGoldenHour = null;
        this.setDepthOfField(false);
        const cam = this.camera || (typeof window !== 'undefined' ? window.openWorld3D?.camera : null);
        if (cam && this.previousFov !== null) {
            cam.fov = this.previousFov;
            cam.updateProjectionMatrix?.();
            this.previousFov = null;
        }
        if (typeof document !== 'undefined') {
            document.body.classList.remove('photo-studio-open');
            document.getElementById('photo-studio-modal')?.classList.add('hidden');
            document.getElementById('studio-gallery-drawer')?.classList.add('hidden');
            document.getElementById('btn-studio-golden')?.classList.remove('active');
        }
        if (this.canvas) {
            this.canvas.style.filter = 'none';
        }
        if (typeof window !== 'undefined' && window.dayNightCycleSystem) {
            if (this.previousHour == null) window.dayNightCycleSystem.unlock();
            else window.dayNightCycleSystem.lockTime(this.previousHour);
        }
    }

    takeSnapshot() {
        if (!this.renderer || !this.scene || !this.camera) {
            if (window.openWorld3D) {
                this.renderer = window.openWorld3D.renderer;
                this.scene = window.openWorld3D.scene;
                this.camera = window.openWorld3D.camera;
                this.canvas = window.openWorld3D.canvas;
            }
        }
        if (!this.renderer || !this.scene || !this.camera) return Promise.resolve(null);

        // 1. Trigger camera flash and sound
        this._playShutterSound();
        const flash = document.getElementById('studio-flash');
        if (flash) {
            flash.classList.add('active');
            requestAnimationFrame(() => {
                setTimeout(() => flash.classList.remove('active'), 80);
            });
        }

        // 2. Synchronous Render call (render through post-processing pipeline if enabled)
        const pp = this.world?.postProcessing || window.openWorld3D?.postProcessing;
        const composer = pp?.composer || this.world?.composer || window.openWorld3D?.composer;
        const ppEnabled = pp ? (pp.enabled !== false) : ((this.world?.postProcessingEnabled !== false) && (window.openWorld3D?.postProcessingEnabled !== false));
        if (composer && ppEnabled) {
            composer.render();
        } else {
            this.renderer.render(this.scene, this.camera);
        }

        // 3. Offscreen 2D Canvas compositing
        const w = this.renderer.domElement.width;
        const h = this.renderer.domElement.height;
        const offCanvas = document.createElement('canvas');
        offCanvas.width = w;
        offCanvas.height = h;
        const ctx = offCanvas.getContext('2d');

        // Apply active filter to 2D context (respect Goshuincho film unlock state)
        const exportFilterId = this.isFilterUnlocked(this.activeFilter) ? this.activeFilter : 'original';
        const filterDef = STUDIO_FILTERS.find(f => f.id === exportFilterId);
        ctx.filter = filterDef ? filterDef.filterStr : 'none';
        ctx.drawImage(this.renderer.domElement, 0, 0, w, h);
        ctx.filter = 'none'; // reset filter for DoF vignette & watermark

        if (this.dofEnabled) {
            const rad = ctx.createRadialGradient(w * 0.5, h * 0.48, Math.min(w, h) * 0.28, w * 0.5, h * 0.48, Math.max(w, h) * 0.72);
            rad.addColorStop(0, 'rgba(0,0,0,0)');
            rad.addColorStop(1, 'rgba(6,17,15,0.42)');
            ctx.fillStyle = rad;
            ctx.fillRect(0, 0, w, h);
        }

        // Draw Watermark if enabled
        if (this.showWatermark) {
            const pad = Math.round(w * 0.02);
            const fontSize = Math.round(Math.max(14, w * 0.016));
            ctx.font = `700 ${fontSize}px system-ui, sans-serif`;
            ctx.fillStyle = 'rgba(255, 248, 232, 0.92)';
            ctx.shadowColor = 'rgba(10, 27, 25, 0.85)';
            ctx.shadowBlur = 6;
            ctx.fillText(`TELETERM • SAKURA VALLEY · ${this.activeFocalMm}mm`, pad, h - pad);
        }

        // 4. Save to IndexedDB & download
        return new Promise((resolve) => {
            offCanvas.toBlob(async (blob) => {
                if (!blob) {
                    resolve(null);
                    return;
                }

                // Save to IndexedDB
                const photoId = await persistenceManager.savePhoto(blob, {
                    filter: this.activeFilter,
                    timeOfDay: window.dayNightCycleSystem ? window.dayNightCycleSystem.time : 12.0
                });

                // Broadcast compressed thumbnail for in-world billboard & multiplayer (<60KB)
                try {
                    const thumbCanvas = document.createElement('canvas');
                    thumbCanvas.width = 512;
                    thumbCanvas.height = 288;
                    const tCtx = thumbCanvas.getContext('2d');
                    tCtx.drawImage(offCanvas, 0, 0, 512, 288);
                    const thumbDataUrl = thumbCanvas.toDataURL('image/webp', 0.65);
                    window.dispatchEvent(new CustomEvent('teleterm:photo_shared', {
                        detail: { photoDataUrl: thumbDataUrl, caption: 'Snapshot từ Photo Studio' }
                    }));
                    if (window.multiplayerClient && typeof window.multiplayerClient.sendPacket === 'function') {
                        window.multiplayerClient.sendPacket({
                            type: 'photo_share',
                            photoDataUrl: thumbDataUrl,
                            caption: 'Snapshot từ Photo Studio'
                        });
                    }
                } catch (e) {}

                // Browser download
                try {
                    const url = URL.createObjectURL(blob);
                    const a = document.createElement('a');
                    a.href = url;
                    a.download = `teleterm-snapshot-${Date.now()}.png`;
                    document.body.appendChild(a);
                    a.click();
                    document.body.removeChild(a);
                } catch (_) {}

                // Toast feedback
                if (this.world?.onToast) {
                    const vi = this._isVi();
                    this.world.onToast(vi ? 'Đã lưu ảnh vào Bộ sưu tập & Tải về!' : 'Saved photo to Gallery & Downloads!', 'success');
                }

                resolve(photoId);
            }, 'image/png');
        });
    }

    async _loadGalleryPhotos() {
        const grid = document.getElementById('gallery-grid');
        if (!grid) return;

        const photos = await persistenceManager.getPhotos(12);
        if (photos.length === 0) {
            const vi = this._isVi();
            grid.innerHTML = `<div class="gallery-empty">${vi ? 'Chưa có ảnh nào được lưu. Hãy bấm "Chụp ảnh" để bắt đầu!' : 'No saved photos yet. Tap "Capture" to start!'}</div>`;
            return;
        }

        grid.innerHTML = '';
        photos.forEach(p => {
            const url = URL.createObjectURL(p.blob);
            const item = document.createElement('div');
            item.className = 'gallery-item';
            item.innerHTML = `<img src="${url}" alt="TeleTerm Photo" loading="lazy">`;
            grid.appendChild(item);
        });
    }

    _playShutterSound() {
        try {
            if (!this.audioCtx) {
                this.audioCtx = window.getSharedAudioContext ? window.getSharedAudioContext() : (window.audioContextManager?.getContext() || (window.AudioContext ? new window.AudioContext() : null));
            }
            if (this.audioCtx && this.audioCtx.state === 'suspended') {
                this.audioCtx.resume().catch(() => {});
            }
            if (!this.audioCtx) return;
            const osc = this.audioCtx.createOscillator();
            const gain = this.audioCtx.createGain();
            osc.type = 'triangle';
            osc.frequency.setValueAtTime(800, this.audioCtx.currentTime);
            osc.frequency.exponentialRampToValueAtTime(120, this.audioCtx.currentTime + 0.08);
            gain.gain.setValueAtTime(0.4, this.audioCtx.currentTime);
            gain.gain.exponentialRampToValueAtTime(0.01, this.audioCtx.currentTime + 0.08);
            osc.connect(gain);
            gain.connect(this.audioCtx.destination);
            osc.start();
            osc.stop(this.audioCtx.currentTime + 0.08);
        } catch (_) {}
    }
}

export const photoStudioModal = new PhotoStudioModal();
if (typeof window !== 'undefined') {
    window.photoStudioModal = photoStudioModal;
}
