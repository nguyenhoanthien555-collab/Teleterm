import { buildSuzumeValleyGate, SUZUME_GATE_POS } from './suzume-realm.js';
import { buildWeatheringValleyGate, WEATHERING_GATE_POS, SUNSHINE_DURATION_MS } from './weathering-realm.js';
import { ABURAYA_ENTRANCE } from './aburaya-layout.js';

const ABURAYA_BATH_SOAK_POS = Object.freeze({ x: -4.2, y: 0.16, z: -2.5 });
const ABURAYA_PRIVATE_BATH_SOAK_POS = Object.freeze({ x: 8.0, y: 0.16, z: -5.4 });
const ABURAYA_BATH_STEP_POS = Object.freeze({ x: -4.0, z: 2.2 });
const ABURAYA_PRIVATE_STEP_POS = Object.freeze({ x: 8.05, z: -1.4 });
const ABURAYA_BATH_EXIT_POS = Object.freeze({ x: 0, z: 13.5 });

const lang = (vi, en) => (typeof window !== 'undefined' && window.TeleTermI18n?.getLanguage?.() === 'vi') ? vi : en;
const wait = (ms) => new Promise(resolve => setTimeout(resolve, ms));

const REALM_META = Object.freeze({
    ever_after: {
        curtain: 'T O K O Y O',
        eyebrow: '常世   /   EVER-AFTER',
        chipVi: 'Tokoyo',
        chipEn: 'Ever-After',
        enterTitleVi: 'Cánh Cổng Trắng — Tokoyo',
        enterTitleEn: 'White Door — Ever-After',
        enterDescVi: 'Phía sau cánh cửa đứng giữa mặt nước là bầu trời sao tím đỏ vô tận nơi mọi thời gian giao nhau.',
        enterDescEn: 'Beyond this lone white doorframe lies the crimson-violet starry meadow where all time converges.',
        enterBtnVi: 'Bước qua cánh cổng',
        enterBtnEn: 'Step through door',
        returnDescVi: 'Bạn sẽ trở lại khu tàn tích nhà tắm cổ trên đồi phía Đông Bắc.',
        returnDescEn: 'You will return to the flooded bathhouse ruin courtyard on the northeast hill.',
        returnPos: { x: 84.0, z: -72.5 },
        places: [
            [{ x: 0, z: -18 }, 'Đá Thiền Ánh Sao', 'Starlight Meditate Stone'],
            [{ x: 0, z: 26 }, 'Cánh Cổng Trở Về', 'Return White Door']
        ]
    },
    sky_shrine: {
        curtain: 'S K Y   S H R I N E',
        eyebrow: '気象神社   /   SKY SHRINE',
        chipVi: 'Đền Tầng Mây',
        chipEn: 'Sky Shrine',
        enterTitleVi: 'Đền Tầng Mây — Yoyogi Kaikan',
        enterTitleEn: 'Rooftop Sky Shrine',
        enterDescVi: 'Bước lên bậc cầu thang chìm trong thủy triều để tới ngôi đền cổng Torii đỏ giữa biển mây lơ lửng.',
        enterDescEn: 'Ascend the tide-washed concrete stairs to an abandoned rooftop Torii floating above a sea of clouds.',
        enterBtnVi: 'Lên tầng mây',
        enterBtnEn: 'Ascend to shrine',
        returnDescVi: 'Bạn sẽ xuống lại bậc cầu thang bê tông bên bờ biển phía Đông.',
        returnDescEn: 'You will descend back to the submerged concrete stairs on the eastern shore.',
        returnPos: { x: 78.0, z: 62.5 },
        places: [
            [{ x: 0, z: -10 }, 'Cổng Torii Cầu Nắng', 'Sunshine Torii'],
            [{ x: 0, z: 17 }, 'Cửa Thang Trở Về', 'Return Stair Hatch']
        ]
    },
    aburaya_bath: {
        curtain: 'A B U R A Y A   B A T H H O U S E',
        eyebrow: '油屋   /   ABURAYA BATHHOUSE',
        chipVi: 'Nhà Tắm Aburaya',
        chipEn: 'Aburaya Bathhouse',
        enterTitleVi: 'Nhà Tắm Aburaya — Đại Sảnh Suối Khoáng',
        enterTitleEn: 'Aburaya Grand Bathhouse',
        enterDescVi: 'Bước qua rèm "湯" vào đại sảnh suối khoáng nhiều tầng nghi ngút hơi ấm, tủ thuốc thảo mộc Kamaji và gác lửng đèn lồng đỏ.',
        enterDescEn: 'Step past the "湯" noren curtain into the steaming multi-story herbal bathhouse, Kamaji’s apothecary hearth, and crimson lantern gallery.',
        enterBtnVi: 'Bước vào nhà tắm',
        enterBtnEn: 'Enter bathhouse',
        returnDescVi: 'Bạn sẽ bước qua cửa "湯" trở lại sân đá và Cầu Đỏ Aburaya.',
        returnDescEn: 'You will step back through the "湯" doors onto the terrace and Aburaya Red Bridge.',
        returnPos: { x: -90.5, z: -46.0 },
        places: [
            [{ x: -4.0, z: 2.2 }, 'Suối Khoáng Chính', 'Main Herbal Bath'],
            [{ x: 0, z: -12.0 }, 'Gác Lửng Tầng 2', '2F Overlook Gallery'],
            [{ x: -2.0, z: -9.5 }, 'Tủ Thuốc Kamaji', 'Kamaji Apothecary'],
            [{ x: 0, z: 13.5 }, 'Cổng Trở Về Cầu Đỏ', 'Return to Red Bridge']
        ]
    }
});

function element(tag, text = '') {
    const el = document.createElement(tag);
    el.textContent = text;
    return el;
}

function ensurePortalHubStyles() {
    if (typeof document === 'undefined' || document.getElementById('portal-hub-styles')) return;
    const style = document.createElement('style');
    style.id = 'portal-hub-styles';
    style.textContent = `
#portal-realm-guide, #portal-realm-dialog button {
    font: 600 14px/1.35 system-ui, sans-serif;
    border: 1px solid #d5c4e84a;
    color: #f3effa;
    background: #221933;
    cursor: pointer;
    min-height: 44px;
    border-radius: 10px;
    padding: 10px 15px;
}
#portal-realm-dialog {
    margin: auto;
    width: min(378px, 92vw);
    max-height: 88dvh;
    box-sizing: border-box;
    padding: 25px;
    border: 1px solid #c6b0e854;
    border-radius: 16px;
    background: linear-gradient(160deg, #271a3a, #100d1e 72%);
    color: #f5f1fa;
    box-shadow: 0 16px 54px #0008;
}
#portal-realm-dialog[data-theme="sky_shrine"] {
    border-color: #9ec8e858;
    background: linear-gradient(160deg, #1b2f44, #0d1926 72%);
}
#portal-realm-dialog[data-theme="sky_shrine"] button {
    border-color: #9ec8e846;
    background: #172b3e;
}
#portal-realm-dialog[data-theme="aburaya_bath"] {
    border-color: #e8b56b64;
    background: linear-gradient(160deg, #3b1716, #180b0b 74%);
}
#portal-realm-dialog[data-theme="aburaya_bath"] button {
    border-color: #e8b56b48;
    background: #361918;
}
#portal-realm-dialog[data-theme="aburaya_bath"] button:is(:hover, :focus-visible) {
    background: #522420;
}
#portal-realm-dialog::backdrop { background: #090612aa; backdrop-filter: blur(4px); }
#portal-realm-dialog h2 { font: 28px/1.15 'Newsreader', 'Noto Serif', Georgia, serif; margin: 18px 0 10px; }
#portal-realm-dialog p { font: 14px/1.55 system-ui; color: #cbc6db; margin: 0 0 16px; }
#portal-realm-dialog small { letter-spacing: 3px; color: #f0bf8a; }
#portal-realm-dialog button { display: flex; width: 100%; justify-content: space-between; margin-top: 6px; }
#portal-realm-dialog button:is(:hover, :focus-visible), #portal-realm-guide:hover { background: #362752; }
#portal-realm-dialog[data-theme="sky_shrine"] button:is(:hover, :focus-visible) { background: #24405c; }
#portal-realm-dialog button span { color: #f0bf8a; font-variant-numeric: tabular-nums; }
#portal-realm-dialog .p-close { position: absolute; right: 8px; top: 4px; width: auto; border: 0; background: transparent; font-size: 20px; }
#portal-realm-dialog #portal-realm-cross, #portal-realm-dialog #portal-realm-return {
    background: #f2cf9b; color: #191224; justify-content: center;
}
#portal-realm-fade {
    position: fixed; inset: 0; z-index: 200001; background: #100b1a; pointer-events: none;
    display: grid; place-items: center; color: #f0c994;
    font: 18px 'Newsreader', 'Noto Serif', Georgia, serif; letter-spacing: 4px;
    opacity: 0; transition: opacity .8s;
}
#portal-realm-fade.crossing { opacity: 1; pointer-events: auto; transition-duration: .45s; }
#portal-realm-guide {
    display: none; position: fixed; z-index: 490;
    top: calc(58px + env(safe-area-inset-top)); right: 14px; background: #120d22de;
}
body.in-portal-realm[data-portal-realm="sky_shrine"] #portal-realm-guide {
    background: #102030de; border-color: #9ec8e84a;
}
body.in-portal-realm[data-portal-realm="aburaya_bath"] #portal-realm-guide {
    background: #2b1211de; border-color: #e8b56b58;
}
body.in-portal-realm.mode-explore #portal-realm-guide { display: block; }
body.in-portal-realm :is(.genshin-quest-tracker, .tod-quest-toast, .world-overhead-container, #trail-bearing),
body.in-portal-realm:has(#modal-mobile-full-tools:not(.hidden)) #portal-realm-guide { display: none !important; }
@media (prefers-reduced-motion: reduce) { #portal-realm-fade { transition: none; } }
@media (min-width: 550px) and (max-height: 490px) {
    #portal-realm-dialog[open]:has(#portal-realm-return) {
        display: grid; grid-template-columns: 1fr 1fr; column-gap: 8px;
        padding: 14px; width: min(560px, 94vw); max-height: 96dvh;
    }
    #portal-realm-dialog:has(#portal-realm-return) :is(small, p) { display: none; }
    #portal-realm-dialog h2, #portal-realm-return { grid-column: 1 / -1; }
    #portal-realm-dialog h2 { margin: 0 0 8px; font-size: 22px; }
}
@media (orientation: portrait) and (max-width: 900px) {
    body.force-landscape #portal-realm-dialog {
        position: fixed; inset: auto; left: 50%; top: 50%; margin: 0;
        transform: translate(-50%, -50%) rotate(90deg);
        width: min(390px, 92dvh); max-width: 94dvh; max-height: 90dvw; overflow: auto;
    }
}
@media (orientation: portrait) and (max-width: 520px) {
    body.force-landscape #portal-realm-dialog[open]:has(#portal-realm-return) {
        display: grid; grid-template-columns: 1fr 1fr; column-gap: 8px;
        padding: 12px; width: min(520px, 94dvh); max-height: 92dvw;
    }
    body.force-landscape #portal-realm-dialog:has(#portal-realm-return) :is(small, p) { display: none; }
    body.force-landscape #portal-realm-dialog h2,
    body.force-landscape #portal-realm-return { grid-column: 1 / -1; }
    body.force-landscape #portal-realm-dialog h2 { margin: 0 0 6px; font-size: 20px; }
}`;
    document.head.appendChild(style);
}

/**
 * Multi-Portal Orchestrator matching KumorinPortal pattern without touching Kumorin.
 * Manages Suzume Ever-After (ever_after) & Weathering With You Sky Shrine (sky_shrine).
 */
export class PortalHub {
    constructor(game) {
        this.game = game;
        this.valley = game.scene;
        this.ground = game.collisionSystem;
        this.benches = game.petCompanionSystem?.benches;
        this.active = false;
        this.activeWorldId = null;
        this.busy = false;
        this.destination = null;
        this.realms = {};
        this.nextSunshineAt = 0;
        this._isSoakingBath = false;
        this._soakBathKind = 'main';
        this._kumorinStamped = false;
        this.onActivityComplete = null;

        // Build both lightweight Valley gates on Valley boot (~6 draw calls total)
        this.suzumeGate = buildSuzumeValleyGate(game.scene, game.collisionSystem);
        this.weatheringGate = buildWeatheringValleyGate(game.scene, game.collisionSystem);

        if (typeof document !== 'undefined') {
            ensurePortalHubStyles();
            this.dialog = element('dialog');
            this.dialog.id = 'portal-realm-dialog';
            this.dialog.setAttribute('aria-labelledby', 'portal-realm-heading');
            this.dialog.onclose = () => game.canvas?.focus?.({ preventScroll: true });
            this.dialog.addEventListener('keydown', (e) => {
                if (e.code === 'Escape') {
                    e.preventDefault();
                    e.stopPropagation();
                    this.dialog.close();
                } else if ((e.code === 'Enter' || e.code === 'KeyE') && !e.repeat) {
                    const confirmBtn = this.dialog.querySelector('#portal-realm-cross');
                    if (confirmBtn && e.target === this.dialog) {
                        e.preventDefault();
                        confirmBtn.click();
                    }
                }
            });

            this.curtain = element('div');
            this.curtain.id = 'portal-realm-fade';

            this.chip = element('button', 'Realm');
            this.chip.id = 'portal-realm-guide';
            this.chip.onclick = () => this.guide();

            document.body.append(this.dialog, this.curtain, this.chip);
        } else {
            this.dialog = { open: false, close() {}, showModal() {} };
            this.curtain = { textContent: '', classList: { add() {}, remove() {} } };
            this.chip = { textContent: '' };
        }
    }

    _getLandmarkActivities() {
        return this.game?.landmarkActivities
            || (typeof window !== 'undefined' ? window.openWorld3D?.landmarkActivities : null)
            || null;
    }

    _notifyActivity(activityId, payload = {}) {
        const activities = this._getLandmarkActivities();
        if (activities && typeof activities._complete === 'function') {
            activities._complete(activityId, payload);
            return;
        }
        if (typeof this.onActivityComplete === 'function') {
            try { this.onActivityComplete(activityId, payload); } catch { /* ignore */ }
        }
        try {
            if (typeof window !== 'undefined') {
                const landmarkId = payload.landmarkId || null;
                if (landmarkId) {
                    window.multiplayerClient?.recordPilgrimageActivity?.(landmarkId, activityId, payload);
                }
                window.goshuinchoModal?.recordActivity?.(activityId, payload);
            }
        } catch { /* ignore */ }
    }

    actionAt(pos) {
        if (!pos) return null;
        if (!this.active) {
            if (Math.hypot(pos.x - SUZUME_GATE_POS.x, pos.z - SUZUME_GATE_POS.z) <= 3.8) {
                return {
                    id: 'enter_ever_after',
                    worldId: 'ever_after',
                    label: lang('Bước qua Cánh Cổng Trắng', 'Step through White Door')
                };
            }
            if (Math.hypot(pos.x - WEATHERING_GATE_POS.x, pos.z - WEATHERING_GATE_POS.z) <= 4.3) {
                return {
                    id: 'enter_sky_shrine',
                    worldId: 'sky_shrine',
                    label: lang('Lên Đền Tầng Mây', 'Ascend to Sky Shrine')
                };
            }
            if (Math.hypot(pos.x - ABURAYA_ENTRANCE.x, pos.z - ABURAYA_ENTRANCE.z) <= 4.5) {
                return {
                    id: 'enter_aburaya_bath',
                    worldId: 'aburaya_bath',
                    label: lang('Bước vào Nhà Tắm Aburaya', 'Enter Aburaya Bathhouse')
                };
            }
            return null;
        }

        // 1. Always preserve clean exit portals first in every isolated realm
        if (this.activeWorldId === 'ever_after' && Math.hypot(pos.x, pos.z - 26.0) < 3.4) {
            return { id: 'exit', worldId: 'valley', label: lang('Trở về Thung Lũng', 'Return to Valley') };
        }
        if (this.activeWorldId === 'sky_shrine' && Math.hypot(pos.x, pos.z - 17.0) < 3.4) {
            return { id: 'exit', worldId: 'valley', label: lang('Trở về Thung Lũng', 'Return to Valley') };
        }
        if (
            this.activeWorldId === 'aburaya_bath' &&
            Math.hypot(pos.x - ABURAYA_BATH_EXIT_POS.x, pos.z - ABURAYA_BATH_EXIT_POS.z) < 3.6 &&
            (pos.y ?? 0) < 2.2
        ) {
            return { id: 'exit', worldId: 'valley', label: lang('Trở về Cầu Đỏ Aburaya', 'Return to Aburaya Bridge') };
        }

        // 2. Item 41: Cleanly delegate interior landmark prompts to LandmarkActivitySystem when attached
        const activities = this._getLandmarkActivities();
        if (activities && typeof activities.getNearbyPrompt === 'function') {
            const delegated = activities.getNearbyPrompt(pos, this.activeWorldId, this.game);
            if (delegated) return delegated;
        }

        // 3. Preserve built-in realm actions & fallbacks (meditate, sunshine, Main & Upper Private bath soak)
        if (this.activeWorldId === 'ever_after') {
            if (Math.hypot(pos.x, pos.z + 18.0) < 4.0) {
                return { id: 'meditate', label: lang('Thiền dưới bầu trời Tokoyo', 'Meditate beneath Ever-After') };
            }
            return null;
        }

        if (this.activeWorldId === 'sky_shrine') {
            if (Math.hypot(pos.x, pos.z + 10.0) < 4.2) {
                return { id: 'sunshine', label: lang('Cầu Nắng', 'Pray for Sunshine') };
            }
            return null;
        }

        if (this.activeWorldId === 'aburaya_bath') {
            const nearMainSteps = Math.hypot(pos.x - ABURAYA_BATH_STEP_POS.x, pos.z - ABURAYA_BATH_STEP_POS.z) < 3.8;
            const insideMainBath = pos.x >= -9.0 && pos.x <= 1.0 && pos.z >= -6.5 && pos.z <= 2.4;
            if ((nearMainSteps || insideMainBath) && (pos.y ?? 0) < 2.2) {
                const soaking = this._isSoakingBath && this._soakBathKind === 'main' && this.game.playerEmote === 'Meditate';
                return {
                    id: 'soak_bath',
                    bath: 'main',
                    label: soaking
                        ? lang('Bước lên khỏi suối khoáng', 'Step out of herbal bath')
                        : lang('Ngâm mình suối khoáng thảo mộc', 'Soak in herbal hot spring')
                };
            }
            const nearPrivateSteps = Math.hypot(pos.x - ABURAYA_PRIVATE_STEP_POS.x, pos.z - ABURAYA_PRIVATE_STEP_POS.z) < 2.6;
            const insidePrivateBath = pos.x >= 5.5 && pos.x <= 10.6 && pos.z >= -8.8 && pos.z <= -2.0;
            if ((nearPrivateSteps || insidePrivateBath) && (pos.y ?? 0) < 2.2) {
                const soaking = this._isSoakingBath && this._soakBathKind === 'upper_private' && this.game.playerEmote === 'Meditate';
                return {
                    id: 'soak_bath',
                    bath: 'upper_private',
                    label: soaking
                        ? lang('Bước lên khỏi bồn gỗ riêng', 'Step out of private cedar bath')
                        : lang('Ngâm mình Bồn Gỗ Tuyết Tùng Riêng', 'Soak in Private Cedar Bath')
                };
            }
            return null;
        }
        return null;
    }

    interact(action) {
        if (!action) return;
        if (action.kind === 'landmark_activity' || typeof action.trigger === 'function') {
            return action.trigger ? action.trigger(this.game) : this._getLandmarkActivities()?.interact?.(action, this.game);
        }
        if (action.id === 'meditate') {
            if (this.game.playerEmote) this.game.cancelPlayerAction();
            else this.game.playPlayerEmote?.('Meditate');
            return;
        }
        if (action.id === 'sunshine') {
            const now = Date.now();
            if (now < this.nextSunshineAt) {
                const waitSec = Math.ceil((this.nextSunshineAt - now) / 1000);
                this.game.onToast?.(
                    lang(`Hãy đợi ${waitSec} giây trước khi cầu nắng lại.`, `Please wait ${waitSec}s before praying for sunshine again.`),
                    'info'
                );
                return;
            }
            this.nextSunshineAt = now + 12000;
            this.game.playPlayerEmote?.('Pray');
            this.game.spatialAudioZoneManager?.ringShrineBell?.();
            this.realms.sky_shrine?.triggerSunshine(SUNSHINE_DURATION_MS, now, this.game);
            this.game.postProcessing?.setGradingMood?.('sky_shrine_sun');
            this._lastGradingMood = 'sky_shrine_sun';
            globalThis.window?.multiplayerClient?.sendSkyShrineSunshine?.();
            this._notifyActivity('sky_sunshine', { landmarkId: 'sky_shrine', stamp: 'sky_shrine_sunshine', durationMs: SUNSHINE_DURATION_MS });
            this.game.onToast?.(
                lang('☀ 100% Nắng Rực Rỡ! Mây giông đang tan ra và cầu vồng đôi hiện lên trên Đền Tầng Mây.', '☀ 100% Sunshine Maiden! Storm clouds part and a double rainbow blooms above the Sky Shrine.'),
                'info'
            );
            return;
        }
        if (action.id === 'soak_bath') {
            const bathKind = action.bath === 'upper_private' ? 'upper_private' : 'main';
            const soakPos = bathKind === 'upper_private' ? ABURAYA_PRIVATE_BATH_SOAK_POS : ABURAYA_BATH_SOAK_POS;
            const stepPos = bathKind === 'upper_private' ? ABURAYA_PRIVATE_STEP_POS : ABURAYA_BATH_STEP_POS;
            const currentlySoaking = this._isSoakingBath && this.game.playerEmote === 'Meditate';
            if (currentlySoaking) {
                this._isSoakingBath = false;
                this.game.cancelPlayerAction?.();
                this.game.teleportPlayer?.(stepPos.x, stepPos.z + 0.15);
                if (this.game.player) this.game.player.rotation.y = 0;
                this.game.onToast?.(
                    lang('Bạn bước lên khỏi bồn suối khoáng ấm áp, tinh thần thật sảng khoái.', 'You step out of the steaming herbal bath feeling refreshed.'),
                    'info'
                );
            } else {
                this._isSoakingBath = true;
                this._soakBathKind = bathKind;
                this.game.teleportPlayer?.(soakPos.x, soakPos.z);
                if (this.game.player) {
                    this.game.player.position.y = soakPos.y;
                    this.game.player.rotation.y = 0;
                }
                this.game.playPlayerEmote?.('Meditate');
                this._notifyActivity('aburaya_soak', { landmarkId: 'aburaya', bath: bathKind });
                this.game.onToast?.(
                    bathKind === 'upper_private'
                        ? lang('♨ Bồn gỗ tuyết tùng riêng thơm hương hinoki ấm áp xua tan mọi mệt mỏi.', '♨ The private hinoki cedar bath soothes away all weariness.')
                        : lang('♨ Làn nước suối khoáng thảo mộc ấm áp của Nhà Tắm Aburaya xua tan mọi mệt mỏi.', '♨ Steaming herbal waters of the Aburaya Grand Bathhouse soothe away all weariness.'),
                    'info'
                );
            }
            return;
        }
        if (action.id === 'enter_ever_after') return this.confirm('ever_after');
        if (action.id === 'enter_sky_shrine') return this.confirm('sky_shrine');
        if (action.id === 'enter_aburaya_bath') return this.confirm('aburaya_bath');
        if (action.id === 'exit') return this.confirm('valley');
    }

    panel(themeKey, eyebrow, title, description) {
        this.game.clearPlayerInput?.();
        if (typeof document !== 'undefined') {
            window.goshuinchoModal?.close?.();
            window.fishDexModal?.close?.();
            window.photoStudioModal?.close?.();
            window.graphicsManager?.close?.();
            document.getElementById('lofi-vibe-panel')?.classList.add('hidden');
        }
        if (this.dialog.dataset) this.dialog.dataset.theme = themeKey || 'ever_after';
        const heading = element('h2', title);
        heading.id = 'portal-realm-heading';
        const close = element('button', '×');
        close.setAttribute('aria-label', lang('Đóng', 'Close'));
        close.className = 'p-close';
        close.onclick = () => this.dialog.close();
        this.dialog.replaceChildren(close, element('small', eyebrow), heading, element('p', description));
        if (!this.dialog.open) this.dialog.showModal();
    }

    confirm(targetWorldId) {
        if (this.busy) return;
        const returning = targetWorldId === 'valley';
        const metaKey = returning ? (this.activeWorldId || 'ever_after') : targetWorldId;
        const meta = REALM_META[metaKey];
        if (!meta) return;

        this.panel(
            metaKey,
            meta.eyebrow,
            returning ? lang('Trở về Thung Lũng?', 'Return to Sakura Valley?') : lang(meta.enterTitleVi, meta.enterTitleEn),
            returning ? lang(meta.returnDescVi, meta.returnDescEn) : lang(meta.enterDescVi, meta.enterDescEn)
        );
        const go = element('button', returning ? lang('Trở về', 'Return') : lang(meta.enterBtnVi, meta.enterBtnEn));
        go.id = 'portal-realm-cross';
        go.onclick = () => {
            this.dialog.close();
            this.travel(targetWorldId);
        };
        this.dialog.append(go);
    }

    guide() {
        if (!this.active || this.busy || !this.activeWorldId) return;
        const meta = REALM_META[this.activeWorldId];
        if (!meta) return;
        this.panel(
            this.activeWorldId,
            meta.eyebrow,
            lang(meta.chipVi, meta.chipEn),
            lang('Chọn một mốc để xem hướng đi hoặc trở về Thung Lũng.', 'Choose a landmark to track or return to the valley.')
        );
        const p = this.game.player.position;
        for (const point of meta.places) {
            const item = element('button', lang(point[1], point[2]));
            item.append(element('span', Math.round(Math.hypot(point[0].x - p.x, point[0].z - p.z)) + ' m'));
            item.onclick = () => {
                this.destination = point;
                this.dialog.close();
            };
            this.dialog.append(item);
        }
        const back = element('button', lang('Trở về Thung Lũng ngay', 'Return to Valley now'));
        back.id = 'portal-realm-return';
        back.onclick = () => this.confirm('valley');
        this.dialog.append(back);
    }

    async prepare(worldId) {
        if (worldId === 'valley' || this.realms[worldId]) return;
        if (worldId === 'ever_after') {
            const { SuzumeRealm } = await import('./suzume-realm.js');
            this.realms.ever_after = new SuzumeRealm();
        } else if (worldId === 'sky_shrine') {
            const { WeatheringRealm } = await import('./weathering-realm.js');
            this.realms.sky_shrine = new WeatheringRealm();
        } else if (worldId === 'aburaya_bath') {
            const { AburayaRealm } = await import('./aburaya-realm.js');
            this.realms.aburaya_bath = new AburayaRealm();
        }
        const realm = this.realms[worldId];
        if (realm) {
            this._getLandmarkActivities()?.bindRealm?.(worldId, realm);
        }
    }

    async travel(targetWorldId) {
        if (this.busy) return;
        const entering = targetWorldId !== 'valley';
        if (entering && this.activeWorldId === targetWorldId) return;
        if (!entering && !this.active) return;
        if (this.dialog?.open) this.dialog.close();

        this.busy = true;
        const client = globalThis.window?.multiplayerClient;
        this.game.cancelPlayerAction?.();
        this.game.clearPlayerInput?.();
        this.curtain.textContent = entering
            ? (REALM_META[targetWorldId]?.curtain || 'R E A L M')
            : 'S A K U R A   V A L L E Y';
        this.curtain.classList.add('crossing');

        try {
            await wait(450);
            if (entering) await this.prepare(targetWorldId);
            client?.sendMovementTick?.();
            const result = await client.requestWorldChange(targetWorldId);
            this.switchScene(targetWorldId, result.position);
            await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        } catch (error) {
            console.warn('[PortalHub] World transition failed:', error);
            this.game.onToast?.(
                lang('Không thể chuyển cõi. Hãy kiểm tra kết nối và đứng gần cổng.', 'Unable to travel. Check your connection and stand near the gate.'),
                'warning'
            );
        } finally {
            this.curtain.classList.remove('crossing');
            this.busy = false;
        }
    }

    recover() {
        if (!this.active) return;
        const prev = this.activeWorldId;
        this.dialog.close();
        const pos = REALM_META[prev]?.returnPos || { x: 84.0, z: -72.5 };
        this.switchScene('valley', pos);
    }

    switchScene(targetWorldId, position) {
        if (this.dialog?.open) this.dialog.close();
        const w = this.game;
        const entering = targetWorldId !== 'valley';
        const prevWorldId = this.activeWorldId;
        const realm = entering ? this.realms[targetWorldId] : null;
        if (entering && !realm) return;

        this.active = entering;
        this.activeWorldId = entering ? targetWorldId : null;
        this.destination = null;
        this._isSoakingBath = false;

        w.scene = entering ? realm.scene : this.valley;
        w.postProcessing?.setScene?.(w.scene);
        w.collisionSystem = entering ? realm : this.ground;
        if (w.photoStudio) w.photoStudio.scene = w.scene;

        if (typeof document !== 'undefined') {
            document.body.classList.toggle('in-portal-realm', entering);
            if (entering) document.body.dataset.portalRealm = targetWorldId;
            else delete document.body.dataset.portalRealm;
        }

        if (entering) {
            this.oldCamera = {
                pitch: w.targetCameraRotation.pitch,
                distance: w.targetCameraDistance
            };
            if (w.rodTipObject) {
                if (typeof globalThis.window?.playerInventory?.unequip === 'function') globalThis.window.playerInventory.unequip();
                else w.unequipHandheldItem?.();
            }
        }

        const returningFromAburaya = !entering && prevWorldId === 'aburaya_bath';
        const exitYaw = returningFromAburaya ? -Math.PI * 0.5 : 0;
        const exitPlayerRotY = returningFromAburaya ? Math.PI * 0.5 : 0;
        w.cameraRotation.yaw = w.targetCameraRotation.yaw = entering ? 0 : exitYaw;
        w.cameraRotation.pitch = w.targetCameraRotation.pitch = entering
            ? (targetWorldId === 'aburaya_bath' ? 0.08 : (targetWorldId === 'ever_after' ? 0.10 : 0.05))
            : (this.oldCamera?.pitch ?? 0.22);
        w.cameraDistance = w.targetCameraDistance = entering
            ? (targetWorldId === 'aburaya_bath' ? 5.8 : (targetWorldId === 'ever_after' ? 5.2 : 6.2))
            : (this.oldCamera?.distance ?? 6.0);
        w.player.rotation.y = entering ? Math.PI : exitPlayerRotY;
        w.clearPlayerInput?.();
        const spawnX = position.x;
        const spawnZ = (entering && targetWorldId === 'ever_after') ? Math.min(position.z, 17.2) : position.z;
        w.teleportPlayer(spawnX, spawnZ);

        const pets = w.petCompanionSystem;
        if (pets) {
            pets.scene = w.scene;
            pets.terrain = w.collisionSystem;
            pets.benches = entering ? [] : this.benches;
            if (pets.localPet) {
                pets.localPet.position.copy(w.player.position);
                pets.localPet.position.x -= 1;
                pets.localPet.velocity.set(0, 0, 0);
            }
        }

        for (const obj of [w.player, w.playerContactShadow, pets?.localPet?.group, w.zenFishing?.group]) {
            if (obj) {
                if (obj === w.playerContactShadow) {
                    obj.removeFromParent();
                    obj.matrixAutoUpdate = true;
                }
                w.scene.add(obj);
            }
        }

        w.updatePlayerContactShadow?.(0);
        if (entering) {
            const mood = targetWorldId === 'ever_after'
                ? 'ever_after'
                : targetWorldId === 'aburaya_bath'
                    ? 'kataware'
                    : (realm.isSunshineActive ? 'sky_shrine_sun' : 'sky_shrine_storm');
            w.dayNightCycle?.setEnvironmentMoodOverride?.(mood);
            w.postProcessing?.setGradingMood?.(mood);
            this._lastGradingMood = mood;
            realm.syncShadow?.(w);
            const arrivalLandmarkMap = {
                aburaya_bath: 'aburaya',
                sky_shrine: 'sky_shrine',
                ever_after: 'ever_after'
            };
            const arrivalLandmarkId = arrivalLandmarkMap[targetWorldId];
            if (arrivalLandmarkId) {
                if (typeof window !== 'undefined') {
                    const alreadyStamped = window.goshuinchoModal?.state?.stamps?.includes?.(arrivalLandmarkId);
                    window.goshuinchoModal?.setCurrentLandmark?.(arrivalLandmarkId);
                    window.goshuinchoModal?.recordActivity?.('arrive', { landmarkId: arrivalLandmarkId, worldId: targetWorldId });
                    if (!alreadyStamped && window.goshuinchoModal) {
                        const meta = REALM_META[targetWorldId];
                        w.onToast?.(
                            lang(`✦ Đã đóng dấu Goshuincho: ${meta?.chipVi || arrivalLandmarkId}! (Nhấn [J] để mở sổ)`, `✦ Goshuincho stamped: ${meta?.chipEn || arrivalLandmarkId}! (Press [J] to view)`),
                            'success'
                        );
                    }
                }
            }
        } else {
            w.dayNightCycle?.setEnvironmentMoodOverride?.(null);
            this._lastGradingMood = null;
            w.worldComposition?.weather?.syncSunLight?.(w.player?.position, w.dayNightCycle?.sunDirection);
        }
        if (w.renderer?.shadowMap) w.renderer.shadowMap.needsUpdate = true;
    }

    onRemoteSunshine(packet) {
        const shrine = this.realms.sky_shrine;
        if (this.activeWorldId !== 'sky_shrine' || !shrine) return;
        const durationMs = Number.isFinite(packet?.durationMs) ? packet.durationMs : SUNSHINE_DURATION_MS;
        const startedAt = Number.isFinite(packet?.startedAt) ? packet.startedAt : Date.now();
        shrine.triggerSunshine(durationMs, startedAt);
        if (packet?.playerId && packet.playerId !== globalThis.window?.multiplayerClient?.myUserId) {
            this.game.spatialAudioZoneManager?.ringShrineBell?.();
            this.game.onToast?.(
                lang('☀ Có người vừa cầu nắng — bầu trời đang bừng sáng!', '☀ Someone prayed for sunshine — the sky is clearing!'),
                'info'
            );
        }
    }

    update(delta, game = this.game) {
        // Item 41: Kumorin Shrine stamp hook (strictly without touching any kumorin-*.js file!)
        if (game?.kumorin?.active && !this._kumorinStamped && game.player?.position) {
            const p = game.player.position;
            if (Math.hypot(p.x, p.z - 410) <= 10.5) {
                this._kumorinStamped = true;
                this._notifyActivity('kumorin_shrine', {
                    landmarkId: 'kumorin',
                    stamp: 'kumorin_shrine',
                    event: 'shrine_visit'
                });
            }
        }

        if (!this.active) {
            this.suzumeGate?.update(delta);
            this.weatheringGate?.update(delta);
            return;
        }

        const realm = this.realms[this.activeWorldId];
        if (!realm) return;
        realm.update(delta, game);
        this._getLandmarkActivities()?.update?.(delta, game?.player?.position || null, this.activeWorldId, game);
        if (this._isSoakingBath && game.playerEmote !== 'Meditate') {
            this._isSoakingBath = false;
        }
        if (this.activeWorldId === 'sky_shrine') {
            const desiredMood = realm.isSunshineActive ? 'sky_shrine_sun' : 'sky_shrine_storm';
            if (this._lastGradingMood !== desiredMood) {
                this._lastGradingMood = desiredMood;
                game.dayNightCycle?.setEnvironmentMoodOverride?.(desiredMood);
                game.postProcessing?.setGradingMood?.(desiredMood);
            }
        }

        const meta = REALM_META[this.activeWorldId];
        if (!meta || !this.chip) return;
        const p = game.player.position;
        let label = lang(meta.chipVi, meta.chipEn);

        if (this.activeWorldId === 'sky_shrine' && realm.isSunshineActive) {
            label += `  ·  ☀ ${realm.sunshineRemainingSec}s`;
        } else if (this.destination) {
            const [at, vi, en] = this.destination;
            const dx = at.x - p.x;
            const dz = at.z - p.z;
            const angle = Math.atan2(dx, -dz) + game.cameraRotation.yaw;
            const arrow = '↑↗→↘↓↙←↖'[(Math.round((angle * 4) / Math.PI) % 8 + 8) % 8];
            const distance = Math.round(Math.hypot(dx, dz));
            label = (distance < 4 ? '✓' : arrow) + '  ' + lang(vi, en) + ' · ' + distance + ' m';
        } else {
            label += '  ·  ' + lang('Menu · Lối về', 'Menu · Return');
        }
        if (this.chip.textContent !== label) this.chip.textContent = label;
    }
}
