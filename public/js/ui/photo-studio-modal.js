import * as THREE from '/vendor/three/build/three.module.js';
import { persistenceManager } from '../core/persistence-manager.js';

/**
 * TELETERM 3D — PHOTO STUDIO & CINEMATIC SMART CAMERA MODAL
 * Engineered according to Argon Architecture Spec:
 * 1. Synchronous Render & Offscreen Canvas 2D: Zero black-frame glitches, crisp buffer capture.
 * 2. 4 Anime LUT/Filter Gradings + Canvas Watermark Stamp.
 * 3. Composition Rule-of-Thirds Grid Toggle.
 * 4. In-Studio Real-time Time-of-Day Slider (05:00 Dawn, 12:00 Midday, 18:30 Sunset, 22:00 Night).
 * 5. Pose Quick-Selector (PhotoPose, VibeDance, Wave, Bow, Meditate).
 * 6. Dual Persistence: Direct IndexedDB Blob storage in `photo_gallery` + instant PNG download.
 */

export const STUDIO_FILTERS = [
    { id: 'original', name: 'Original', nameVi: 'Gốc', filterStr: 'none' },
    { id: 'shinkai', name: 'Sunlit Clear', nameVi: 'Nắng trong', filterStr: 'saturate(1.32) contrast(1.08) brightness(1.04)' },
    { id: 'cyberpunk', name: 'Evening Glow', nameVi: 'Hoàng hôn ấm', filterStr: 'saturate(1.25) hue-rotate(-8deg) contrast(1.12) brightness(1.02)' },
    { id: 'zen_film', name: 'Zen Film', nameVi: 'Phim trầm', filterStr: 'sepia(0.24) contrast(1.08) brightness(0.98)' },
    { id: 'anime_bloom', name: 'Soft Bloom', nameVi: 'Dịu sáng', filterStr: 'brightness(1.08) contrast(1.05) saturate(1.15)' }
];

const STUDIO_POSES = [
    { id: 'PhotoPose', en: 'Peace', vi: 'V-Sign' },
    { id: 'VibeDance', en: 'Dance', vi: 'Nhảy' },
    { id: 'Wave', en: 'Wave', vi: 'Vẫy tay' },
    { id: 'Bow', en: 'Bow', vi: 'Cúi chào' },
    { id: 'Meditate', en: 'Zen', vi: 'Thiền' }
];

export class PhotoStudioModal {
    constructor(openWorld3D, options = {}) {
        this.world = openWorld3D;
        this.renderer = openWorld3D?.renderer;
        this.scene = openWorld3D?.scene;
        this.camera = openWorld3D?.camera;
        this.canvas = openWorld3D?.canvas;

        this.isOpen = false;
        this.activeFilter = 'original';
        this.showRuleOfThirds = false;
        this.showWatermark = true;

        this.audioCtx = null;
        this._initDOM();
    }

    _initDOM() {
        if (document.getElementById('photo-studio-modal')) return;

        const modalHtml = `
            <div id="photo-studio-modal" class="photo-studio-modal hidden">
                <!-- Rule of Thirds Grid Overlay -->
                <div id="studio-grid-overlay" class="studio-grid-overlay hidden">
                    <div class="grid-line h-1"></div>
                    <div class="grid-line h-2"></div>
                    <div class="grid-line v-1"></div>
                    <div class="grid-line v-2"></div>
                </div>

                <!-- Top Header & Controls -->
                <div class="studio-top-bar">
                    <div class="studio-title">
                        <span class="studio-icon tt-icon" data-icon="camera" data-size="16" style="color:#efbb72;"></span>
                        <span id="studio-title-label">Photo Studio</span>
                    </div>
                    <div class="studio-top-actions">
                        <button id="btn-studio-grid" class="studio-btn-toggle" type="button" title="Toggle Rule of Thirds Grid"><span class="tt-icon" data-icon="ruler" data-size="13"></span><span class="studio-btn-label" id="studio-grid-label">Grid</span></button>
                        <button id="btn-studio-watermark" class="studio-btn-toggle active" type="button" title="Toggle Watermark"><span class="tt-icon" data-icon="tag" data-size="13"></span><span class="studio-btn-label" id="studio-wm-label">Mark</span></button>
                        <button id="btn-studio-gallery" class="studio-btn-toggle" type="button" title="View Saved Photos"><span class="tt-icon" data-icon="image" data-size="13"></span><span class="studio-btn-label" id="studio-gallery-label">Gallery</span></button>
                        <button id="btn-studio-close" class="studio-btn-close" type="button" title="Close Photo Studio" aria-label="Close"><span class="tt-icon" data-icon="x" data-size="16"></span></button>
                    </div>
                </div>

                <!-- Bottom Floating Control Deck -->
                <div class="studio-dock">
                    <!-- Filters -->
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
    }

    _isVi() {
        return window.TeleTermI18n?.getLanguage?.() === 'vi';
    }

    _applyLocalization() {
        const vi = this._isVi();
        const set = (id, text) => {
            const el = document.getElementById(id);
            if (el) el.textContent = text;
        };
        set('studio-title-label', vi ? 'Phòng chụp ảnh' : 'Photo Studio');
        set('studio-grid-label', vi ? 'Lưới' : 'Grid');
        set('studio-wm-label', vi ? 'Dấu ảnh' : 'Mark');
        set('studio-gallery-label', vi ? 'Bộ sưu tập' : 'Gallery');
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

        document.querySelectorAll('#studio-filter-pills .dock-pill').forEach(btn => {
            const def = STUDIO_FILTERS.find(f => f.id === btn.dataset.filter);
            if (def) btn.textContent = vi ? def.nameVi : def.name;
        });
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
                .cyber-top-nav, #desktop-titlebar) {
                display: none !important;
            }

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

        // Grid toggle
        const gridBtn = document.getElementById('btn-studio-grid');
        const gridOverlay = document.getElementById('studio-grid-overlay');
        gridBtn?.addEventListener('click', () => {
            this.showRuleOfThirds = !this.showRuleOfThirds;
            gridBtn.classList.toggle('active', this.showRuleOfThirds);
            gridOverlay?.classList.toggle('hidden', !this.showRuleOfThirds);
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

        // Filter selection
        document.getElementById('studio-filter-pills')?.addEventListener('click', (e) => {
            const btn = e.target.closest('.dock-pill');
            if (!btn) return;
            document.querySelectorAll('#studio-filter-pills .dock-pill').forEach(b => b.classList.remove('active'));
            btn.classList.add('active');
            this.activeFilter = btn.dataset.filter;
            this._applyCanvasFilter(this.activeFilter);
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
        const clock = window.dayNightCycleSystem;
        this.previousHour = clock?.isLocked ? clock.lockedHour : null;
        const slider = document.getElementById('studio-time-slider');
        const label = document.getElementById('studio-time-label');
        if (slider && clock) slider.value = clock.time;
        if (label && clock) label.textContent = clock.getTimeString();
        this.isOpen = true;
        document.body.classList.add('photo-studio-open');
        this._applyLocalization();
        document.getElementById('photo-studio-modal')?.classList.remove('hidden');
        const ret = this.world?.retargeter || this.world?.playerRetargeter;
        if (ret?.setAnimation) {
            ret.setAnimation('PhotoPose');
        }
    }

    close() {
        if (!this.isOpen) return;
        this.isOpen = false;
        document.body.classList.remove('photo-studio-open');
        document.getElementById('photo-studio-modal')?.classList.add('hidden');
        document.getElementById('studio-gallery-drawer')?.classList.add('hidden');
        if (this.canvas) {
            this.canvas.style.filter = 'none';
        }
        if (window.dayNightCycleSystem) {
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

        // Apply active filter to 2D context
        const filterDef = STUDIO_FILTERS.find(f => f.id === this.activeFilter);
        ctx.filter = filterDef ? filterDef.filterStr : 'none';
        ctx.drawImage(this.renderer.domElement, 0, 0, w, h);
        ctx.filter = 'none'; // reset filter for watermark

        // Draw Watermark if enabled
        if (this.showWatermark) {
            const pad = Math.round(w * 0.02);
            const fontSize = Math.round(Math.max(14, w * 0.016));
            ctx.font = `700 ${fontSize}px system-ui, sans-serif`;
            ctx.fillStyle = 'rgba(255, 248, 232, 0.92)';
            ctx.shadowColor = 'rgba(10, 27, 25, 0.85)';
            ctx.shadowBlur = 6;
            ctx.fillText('TELETERM • SAKURA VALLEY', pad, h - pad);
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
