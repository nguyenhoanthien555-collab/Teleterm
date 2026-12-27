/**
 * TELETERM 3D — GOSHUINCHO (御朱印帳) · 7-LANDMARK STAMP BOOK
 * Warm washi-paper accordion modal: vermilion hanko stamp (0/7 -> 7/7), per-landmark activity
 * checklists, Ema wishes board, Aburaya herbal recipes, landmark fish, and milestone rewards.
 *
 * Node-safe: importing this module never touches `window`/`document` until a browser instance is
 * constructed. State comes from the server (`pilgrimage_state` snapshot), see multiplayer-client.js.
 *
 * Hotkey: `J` toggles the Stamp Book (ignored while typing in an input/textarea; `Esc` closes).
 * Pass `{ hotkey: { code: 'KeyJ', shift: true } }` or `{ hotkey: false }` to customize or let
 * `open-world-3d.js` route the hotkey explicitly via `modal.toggle()` / `modal.handleHotkey(event)`.
 */

const hasDom = () => typeof window !== 'undefined' && typeof document !== 'undefined';
const isVi = () => hasDom() && window.TeleTermI18n?.getLanguage?.() === 'vi';
const pick = pair => (pair && typeof pair === 'object' ? (isVi() ? pair.vi : pair.en) : String(pair ?? ''));
const esc = value => String(value ?? '').replace(/[&<>"'`]/g, ch => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;', '`': '&#96;' }[ch]
));
const EMA_MAX_CHARS = 120;

/** Activity vocabulary shared by every landmark (ids match server quest-definitions.js). */
const ACTIVITY_LABELS = Object.freeze({
    arrive: { en: 'Arrive & receive the goshuin stamp', vi: 'Đến nơi & nhận con dấu goshuin' },
    herbal_brew: { en: 'Brew a herbal bath (yuzu · hinoki · sakura · matcha)', vi: 'Pha thảo mộc tắm (yuzu · hinoki · sakura · matcha)' },
    bath_bell: { en: 'Ring the bathhouse bell', vi: 'Rung chuông nhà tắm' },
    kumihimo: { en: 'Braid a kumihimo cord at Kataware-doki (15s comet shower)', vi: 'Bện dây kumihimo lúc Kataware-doki (mưa sao băng 15s)' },
    ema_wish: { en: 'Hang an ema wish plaque', vi: 'Treo bảng ema ước nguyện' },
    station_bell: { en: 'Ring the platform station bell', vi: 'Rung chuông sân ga' },
    sea_fishing: { en: 'Catch a station-sea fish', vi: 'Câu một loài cá biển ga' },
    shrine_bell: { en: 'Ring the shrine bell', vi: 'Rung chuông đền' },
    sunshine_prayer: { en: 'Pray for sunshine', vi: 'Cầu nắng ấm' },
    suzume_tojimari: { en: 'Close the door (golden shockwave)', vi: 'Đóng cánh cửa (sóng vàng)' },
    river_lantern: { en: 'Release a floating lantern (Tōrō Nagashi)', vi: 'Thả đèn lồng trôi sông (Tōrō Nagashi)' },
    koi_feed: { en: 'Feed the koi', vi: 'Cho cá koi ăn' },
    tea_ceremony: { en: 'Sit for tea beneath the wisteria', vi: 'Ngồi uống trà dưới giàn tử đằng' }
});

export const GOSHUINCHO_LANDMARKS = Object.freeze([
    {
        id: 'aburaya', kanji: '油屋', accent: '#c8321e',
        name: { en: 'Aburaya Bathhouse', vi: 'Nhà Tắm Aburaya' },
        blurb: { en: 'A lantern-lit bathhouse above the creek, steaming with herbal baths.', vi: 'Nhà tắm đèn lồng bên suối, nghi ngút hơi nước và thảo mộc.' },
        x: -84.0, z: -46.0, worldId: 'valley', portalWorld: 'aburaya_bath',
        activities: ['arrive', 'herbal_brew', 'bath_bell']
    },
    {
        id: 'itomori', kanji: '糸守', accent: '#b3452d',
        name: { en: 'Itomori Crater & Goshinboku', vi: 'Hố Thiên Thạch Itomori & Goshinboku' },
        blurb: { en: 'A crater lake beneath a sacred tree, where the comet falls at dusk.', vi: 'Hồ miệng núi lửa bên cây thiêng, nơi sao chổi rơi lúc chạng vạng.' },
        x: 125.0, z: -130.0, worldId: 'valley',
        activities: ['arrive', 'kumihimo', 'ema_wish']
    },
    {
        id: 'umihara', kanji: '海原', accent: '#2f6f8f',
        name: { en: 'Kamakura Enoden & 6th Station', vi: 'Ga Enoden Kamakura & Ga số 6' },
        blurb: { en: 'A seaside platform where the little tram rolls by the waves.', vi: 'Sân ga ven biển, tàu điện nhỏ lăn bánh bên sóng.' },
        x: 34.0, z: 112.5, worldId: 'valley',
        activities: ['arrive', 'station_bell', 'sea_fishing']
    },
    {
        id: 'sky_shrine', kanji: '天気', accent: '#4a86b8',
        name: { en: 'Weathering Sky Shrine', vi: 'Đền Thiên Không' },
        blurb: { en: 'A rooftop shrine above the clouds where prayers bring the sun.', vi: 'Đền trên mây, nơi lời nguyện mang nắng trở lại.' },
        x: 78.0, z: 68.0, worldId: 'valley', portalWorld: 'sky_shrine',
        activities: ['arrive', 'shrine_bell', 'sunshine_prayer']
    },
    {
        id: 'ever_after', kanji: '常世', accent: '#c28a1e',
        name: { en: 'Suzume Ever-After (Tokoyo)', vi: 'Tokoyo — Cõi Vĩnh Hằng Suzume' },
        blurb: { en: 'A starlit afterglow plain beyond the gate, lit by a golden sky.', vi: 'Cánh đồng hậu quang đầy sao sau cánh cổng, dưới bầu trời vàng.' },
        x: 84.0, z: -76.0, worldId: 'valley', portalWorld: 'ever_after',
        activities: ['arrive', 'suzume_tojimari', 'river_lantern']
    },
    {
        id: 'wisteria', kanji: '藤', accent: '#7a5aa6',
        name: { en: 'Wisteria Rain Pavilion', vi: 'Đình Mưa Hoa Tử Đằng' },
        blurb: { en: 'A quiet pavilion draped in violet blossoms and soft rain.', vi: 'Đình yên tĩnh phủ hoa tím và mưa nhẹ.' },
        x: -22.0, z: -25.0, worldId: 'valley',
        activities: ['arrive', 'koi_feed', 'tea_ceremony']
    },
    {
        id: 'kumorin', kanji: '雲林', accent: '#3d7a5a',
        name: { en: 'Kumorin Shrine', vi: 'Đền Kumorin' },
        blurb: { en: 'A cloud-forest shrine of mossy granite and cedar.', vi: 'Đền rừng mây của đá granite rêu phong và tuyết tùng.' },
        x: -31.5, z: -24.0, worldId: 'valley', portalWorld: 'kumorin',
        activities: ['arrive', 'shrine_bell', 'river_lantern']
    }
].map(landmark => Object.freeze({ ...landmark, activities: Object.freeze(landmark.activities) })));

export const LANDMARK_FISH_SPECIES = Object.freeze({
    itomori_comet_carp: { landmarkId: 'itomori', name: { en: 'Comet Carp', vi: 'Cá Chép Sao Chổi' }, hue: '#e0603a' },
    itomori_twilight_ayu: { landmarkId: 'itomori', name: { en: 'Twilight Ayu', vi: 'Cá Ayu Hoàng Hôn' }, hue: '#e0a23a' },
    itomori_jade_eel: { landmarkId: 'itomori', name: { en: 'Jade Eel', vi: 'Lươn Ngọc Bích' }, hue: '#3aa57a' },
    sea_station_lantern_bream: { landmarkId: 'umihara', name: { en: 'Lantern Bream', vi: 'Cá Tráp Đèn Lồng' }, hue: '#d98a2b' },
    sea_station_ghost_koi: { landmarkId: 'umihara', name: { en: 'Ghost Koi', vi: 'Cá Koi U Linh' }, hue: '#b9c4d6' },
    sea_station_starlight_squid: { landmarkId: 'umihara', name: { en: 'Starlight Squid', vi: 'Mực Ánh Sao' }, hue: '#5a7bd6' }
});

export const HERBAL_RECIPES = Object.freeze({
    yuzu: { name: { en: 'Yuzu Citrus Bath', vi: 'Tắm Yuzu' }, hue: '#f0c53a', kanji: '柚' },
    hinoki: { name: { en: 'Hinoki Cypress Bath', vi: 'Tắm Hinoki' }, hue: '#b88a52', kanji: '檜' },
    sakura: { name: { en: 'Sakura Petal Bath', vi: 'Tắm Hoa Anh Đào' }, hue: '#e88aa6', kanji: '桜' },
    matcha: { name: { en: 'Matcha Green Bath', vi: 'Tắm Matcha' }, hue: '#7aa84a', kanji: '茶' }
});

export const GOSHUINCHO_REWARDS = Object.freeze({
    3: {
        id: 'kumihimo_bracelet', count: 3,
        name: { en: 'Kumihimo Bracelet', vi: 'Vòng Tay Kumihimo' },
        detail: { en: 'A glowing crimson braided cord.', vi: 'Dây bện đỏ thẫm phát sáng.' },
        items: ['kumihimo_bracelet'], filters: []
    },
    5: {
        id: 'teru_teru_charm', count: 5,
        name: { en: 'Teru-teru Charm + 3 Film Filters', vi: 'Bùa Teru-teru + 3 Bộ Lọc Phim' },
        detail: { en: 'A sunny-day charm and Photo Studio filters: Shinkai Gold, Ghibli Nostalgia, Tokyo Night 800T.', vi: 'Bùa cầu nắng và bộ lọc Photo Studio: Shinkai Gold, Ghibli Nostalgia, Tokyo Night 800T.' },
        items: ['teru_teru_charm'], filters: ['shinkai_gold', 'ghibli_nostalgia', 'tokyo_night_800t']
    },
    7: {
        id: 'seven_realm_pilgrim', count: 7,
        name: { en: 'Title: Seven-Realm Pilgrim + Golden Aura', vi: 'Danh hiệu: Lữ Khách 7 Cõi + Hào Quang Vàng' },
        detail: { en: 'All seven stamps collected. A golden pilgrim aura follows you.', vi: 'Đủ bảy con dấu. Hào quang hành hương vàng theo bạn.' },
        items: ['golden_pilgrim_aura'], filters: [], title: { en: 'Seven-Realm Pilgrim', vi: 'Lữ Khách 7 Cõi' }
    }
});

export const FILTER_LABELS = Object.freeze({
    shinkai_gold: { en: 'Shinkai Gold', vi: 'Shinkai Vàng' },
    ghibli_nostalgia: { en: 'Ghibli Nostalgia', vi: 'Hoài Niệm Ghibli' },
    tokyo_night_800t: { en: 'Tokyo Night 800T', vi: 'Đêm Tokyo 800T' }
});

const STYLE_ID = 'goshuincho-modal-style';
const STYLE = `
.gsc-overlay{position:fixed;inset:0;z-index:9400;display:flex;align-items:center;justify-content:center;padding:16px;
  background:radial-gradient(ellipse at 50% 40%,rgba(40,18,10,.55),rgba(12,6,4,.82));backdrop-filter:blur(3px);
  opacity:0;pointer-events:none;transition:opacity .22s ease}
.gsc-overlay.gsc-open{opacity:1;pointer-events:auto}
.gsc-overlay[hidden]{display:none}
.gsc-card{position:relative;width:min(760px,100%);max-height:min(88vh,860px);display:flex;flex-direction:column;
  color:#2b1d14;font-family:"Hiragino Mincho ProN","Yu Mincho","Noto Serif JP","Noto Serif",Georgia,serif;
  background:
    radial-gradient(circle at 12% 8%,rgba(255,255,255,.55),transparent 38%),
    repeating-linear-gradient(97deg,rgba(150,112,60,.035) 0 2px,transparent 2px 7px),
    repeating-linear-gradient(7deg,rgba(150,112,60,.03) 0 1px,transparent 1px 9px),
    #f5ead0;
  border:2px solid #b8923a;border-radius:6px;
  box-shadow:0 0 0 5px #f5ead0,0 0 0 7px #c9a24a,0 0 0 8px #8a6a22,0 26px 70px rgba(0,0,0,.6),inset 0 0 60px rgba(160,120,60,.22);
  transform:translateY(14px) scale(.985);transition:transform .26s cubic-bezier(.2,.8,.2,1)}
.gsc-open .gsc-card{transform:none}
.gsc-head{display:flex;align-items:center;gap:16px;padding:18px 22px 12px;border-bottom:1px solid rgba(138,106,34,.45);
  background:linear-gradient(180deg,rgba(201,162,74,.18),transparent)}
.gsc-hanko{position:relative;flex:0 0 auto;width:76px;height:76px;border-radius:50%;display:grid;place-items:center;
  color:#c3281a;border:3px solid #c3281a;box-shadow:inset 0 0 0 3px #f5ead0,inset 0 0 0 4.5px #c3281a;
  background:radial-gradient(circle at 35% 30%,rgba(195,40,26,.12),rgba(195,40,26,.04));
  transform:rotate(-8deg);mix-blend-mode:multiply;text-align:center;line-height:1}
.gsc-hanko .gsc-hanko-kanji{display:block;font-size:19px;font-weight:700;letter-spacing:.06em}
.gsc-hanko .gsc-hanko-count{display:block;margin-top:3px;font-size:17px;font-weight:700;font-variant-numeric:tabular-nums;
  font-family:"Hiragino Sans","Yu Gothic","Noto Sans JP",system-ui,sans-serif}
.gsc-hanko.gsc-slam{animation:gsc-slam .62s cubic-bezier(.2,1.4,.3,1)}
.gsc-hanko.gsc-complete{color:#a8120a;border-color:#a8120a;box-shadow:inset 0 0 0 3px #f5ead0,inset 0 0 0 4.5px #a8120a,0 0 16px rgba(212,160,40,.8)}
@keyframes gsc-slam{0%{transform:rotate(-24deg) scale(2.1);opacity:0}55%{transform:rotate(-6deg) scale(.92);opacity:1}
  75%{transform:rotate(-9deg) scale(1.05)}100%{transform:rotate(-8deg) scale(1)}}
.gsc-titles{flex:1 1 auto;min-width:0}
.gsc-title{margin:0;font-size:25px;letter-spacing:.14em;font-weight:700;color:#2b1d14}
.gsc-title small{font-size:13px;letter-spacing:.08em;font-weight:600;color:#6d4f26;margin-left:8px}
.gsc-sub{margin:3px 0 8px;font-size:13px;color:#5b4326}
.gsc-pips{display:flex;gap:6px}
.gsc-pip{flex:1;height:7px;border-radius:4px;background:rgba(90,67,38,.22);box-shadow:inset 0 0 0 1px rgba(138,106,34,.35);transition:background .4s,box-shadow .4s}
.gsc-pip.gsc-on{background:linear-gradient(90deg,#c3281a,#e0523a);box-shadow:0 0 6px rgba(195,40,26,.45)}
.gsc-close{flex:0 0 auto;align-self:flex-start;width:36px;height:36px;border-radius:50%;border:1.5px solid #8a6a22;cursor:pointer;
  background:#f9f1dc;color:#4a331a;font-size:20px;line-height:1;display:grid;place-items:center}
.gsc-close:hover{background:#c3281a;color:#fff;border-color:#c3281a}
.gsc-body{flex:1 1 auto;overflow:auto;padding:14px 22px 6px;scrollbar-color:#b8923a #f0e2c0;scrollbar-width:thin}
.gsc-section-title{margin:16px 0 8px;font-size:13px;letter-spacing:.16em;text-transform:uppercase;color:#7b5a24;
  display:flex;align-items:center;gap:10px}
.gsc-section-title::after{content:"";flex:1;height:1px;background:linear-gradient(90deg,#b8923a,transparent)}
.gsc-landmark{margin:0 0 9px;border:1px solid rgba(138,106,34,.55);border-radius:5px;background:rgba(255,251,240,.62);overflow:hidden}
.gsc-landmark.gsc-done{border-color:#c3281a;box-shadow:inset 3px 0 0 var(--gsc-accent,#c3281a)}
.gsc-lm-head{all:unset;box-sizing:border-box;width:100%;display:flex;align-items:center;gap:12px;padding:10px 12px;cursor:pointer}
.gsc-lm-head:hover{background:rgba(201,162,74,.16)}
.gsc-lm-head:focus-visible,.gsc-btn:focus-visible,.gsc-close:focus-visible,.gsc-ema-input:focus-visible{outline:3px solid #1f5fbf;outline-offset:2px}
.gsc-seal{flex:0 0 auto;width:42px;height:42px;border-radius:50%;display:grid;place-items:center;font-size:15px;font-weight:700;
  border:2px dashed rgba(90,67,38,.45);color:rgba(90,67,38,.55);transform:rotate(-6deg)}
.gsc-done .gsc-seal{border:2px solid var(--gsc-accent,#c3281a);border-style:solid;color:var(--gsc-accent,#c3281a);background:rgba(255,255,255,.35);
  box-shadow:inset 0 0 0 2px #f9f1dc,inset 0 0 0 3px var(--gsc-accent,#c3281a)}
.gsc-lm-main{flex:1;min-width:0}
.gsc-lm-name{display:block;font-size:16px;font-weight:700;color:#2b1d14}
.gsc-lm-meta{display:block;font-size:12.5px;color:#6d5330;margin-top:2px}
.gsc-chev{flex:0 0 auto;width:10px;height:10px;border-right:2px solid #7b5a24;border-bottom:2px solid #7b5a24;transform:rotate(45deg);transition:transform .2s}
.gsc-landmark.gsc-expanded .gsc-chev{transform:rotate(225deg)}
.gsc-lm-body{display:none;padding:2px 14px 14px 66px}
.gsc-landmark.gsc-expanded .gsc-lm-body{display:block}
.gsc-blurb{margin:0 0 8px;font-size:13.5px;color:#4a3820;line-height:1.5}
.gsc-acts{list-style:none;margin:0 0 10px;padding:0;display:grid;gap:5px}
.gsc-act{display:flex;gap:9px;align-items:flex-start;font-size:13.5px;line-height:1.4;color:#33240f}
.gsc-act-mark{flex:0 0 18px;height:18px;margin-top:1px;border-radius:4px;border:1.5px solid #8a6a22;display:grid;place-items:center;
  font-size:12px;font-weight:800;color:transparent;background:#fffaf0}
.gsc-act.gsc-on .gsc-act-mark{background:#c3281a;border-color:#c3281a;color:#fff}
.gsc-act.gsc-on{color:#2b1d14}
.gsc-chips{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 10px}
.gsc-chip{font-size:12px;padding:3px 9px;border-radius:999px;border:1px solid rgba(138,106,34,.6);background:#fffaf0;color:#5b4326}
.gsc-chip.gsc-on{color:#2b1d14;font-weight:700;border-color:var(--chip,#c3281a);background:#fff;box-shadow:inset 0 -3px 0 var(--chip,#c3281a)}
.gsc-chip.gsc-off{opacity:.62}
.gsc-btn{font:inherit;font-size:13px;font-weight:700;letter-spacing:.04em;padding:8px 14px;min-height:36px;border-radius:4px;cursor:pointer;
  border:1.5px solid #8a6a22;background:#f9f1dc;color:#3a2810}
.gsc-btn:hover{background:#f1dfae}
.gsc-btn.gsc-primary{background:#b8281a;border-color:#8f1a10;color:#fff;box-shadow:0 1px 0 rgba(255,255,255,.35) inset}
.gsc-btn.gsc-primary:hover{background:#cf3322}
.gsc-btn[disabled]{opacity:.5;cursor:not-allowed}
.gsc-ema-board{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:9px;margin-bottom:9px}
.gsc-ema{position:relative;padding:14px 10px 9px;min-height:74px;font-size:12.5px;line-height:1.4;color:#33240f;word-break:break-word;
  background:linear-gradient(180deg,#e7c98c,#d9b46d);border:1px solid #8a6a22;
  clip-path:polygon(50% 0,100% 18%,100% 100%,0 100%,0 18%);box-shadow:0 2px 3px rgba(0,0,0,.25)}
.gsc-ema::before{content:"";position:absolute;left:50%;top:5px;width:7px;height:7px;margin-left:-3.5px;border-radius:50%;background:#7a1a10}
.gsc-ema b{display:block;margin-top:5px;font-size:11px;color:#6d4f26;font-weight:600}
.gsc-empty{font-size:13px;color:#7b6340;font-style:italic;padding:6px 0}
.gsc-ema-form{display:flex;gap:8px;align-items:center}
.gsc-ema-input{flex:1;min-width:0;font:inherit;font-size:14px;padding:8px 10px;border-radius:4px;border:1.5px solid #8a6a22;background:#fffaf0;color:#2b1d14}
.gsc-count{font-size:11.5px;color:#7b6340;min-width:44px;text-align:right;font-variant-numeric:tabular-nums}
.gsc-rewards{display:grid;gap:8px}
.gsc-reward{display:flex;gap:12px;align-items:center;padding:9px 12px;border-radius:5px;border:1px dashed rgba(138,106,34,.7);background:rgba(255,251,240,.5);opacity:.78}
.gsc-reward.gsc-on{opacity:1;border-style:solid;border-color:#b8923a;
  background:linear-gradient(100deg,rgba(212,170,70,.32),rgba(255,251,240,.75));box-shadow:0 0 0 1px rgba(255,255,255,.6) inset}
.gsc-reward-n{flex:0 0 auto;width:44px;text-align:center;font-weight:800;font-size:15px;color:#a8281a;font-variant-numeric:tabular-nums}
.gsc-reward-t{font-size:14px;font-weight:700;color:#2b1d14;display:block}
.gsc-reward-d{font-size:12.5px;color:#5b4326;display:block;margin-top:1px}
.gsc-lock{font-size:11.5px;color:#7b6340;margin-left:auto;white-space:nowrap}
.gsc-foot{padding:10px 22px 14px;border-top:1px solid rgba(138,106,34,.45);display:flex;align-items:center;justify-content:space-between;gap:12px;font-size:12.5px;color:#6d5330}
.gsc-toast{position:absolute;left:50%;bottom:62px;transform:translate(-50%,10px);padding:8px 16px;border-radius:4px;background:#2b1d14;color:#f5ead0;
  border:1px solid #c9a24a;font-size:13px;opacity:0;pointer-events:none;transition:opacity .25s,transform .25s;max-width:90%;text-align:center}
.gsc-toast.gsc-show{opacity:1;transform:translate(-50%,0)}
@media (max-width:560px){.gsc-head{gap:10px;padding:14px 14px 10px}.gsc-body{padding:10px 14px 4px}.gsc-lm-body{padding-left:14px}
  .gsc-title{font-size:20px}.gsc-hanko{width:62px;height:62px}.gsc-foot{padding:8px 14px 12px}}
@media (prefers-reduced-motion:reduce){.gsc-overlay,.gsc-card,.gsc-chev,.gsc-pip,.gsc-toast{transition:none}.gsc-hanko.gsc-slam{animation:none}}
`;

const defaultTrack = waypoint => {
    if (!hasDom()) return false;
    const guide = window.openWorld3D?.trailGuide;
    if (guide?.chip) {
        guide.target = [waypoint.nameEn, waypoint.nameVi, waypoint.x, waypoint.z];
        guide.chip.hidden = false;
    }
    window.dispatchEvent(new CustomEvent('teleterm:track-waypoint', { detail: waypoint }));
    return Boolean(guide);
};

function emptyState() {
    return {
        stamps: [], stampCount: 0, total: GOSHUINCHO_LANDMARKS.length, stampDates: {},
        activities: [], herbalRecipes: [], landmarkFish: [],
        milestoneRewards: { claimed: [], items: [], filters: [], title: null, titleVi: null, aura: false }
    };
}

function normalizeState(data) {
    const base = emptyState();
    if (!data || typeof data !== 'object') return base;
    const ids = new Set(GOSHUINCHO_LANDMARKS.map(l => l.id));
    const stampsRaw = Array.isArray(data.stamps) ? data.stamps : (data.stamps && typeof data.stamps === 'object' ? Object.keys(data.stamps) : []);
    base.stamps = [...new Set(stampsRaw.filter(id => ids.has(id)))];
    base.stampCount = base.stamps.length;
    base.stampDates = data.stampDates && typeof data.stampDates === 'object' ? { ...data.stampDates } : {};
    base.activities = Array.isArray(data.activities) ? [...new Set(data.activities.filter(a => typeof a === 'string'))] : [];
    base.herbalRecipes = Array.isArray(data.herbalRecipes) ? data.herbalRecipes.filter(r => Object.hasOwn(HERBAL_RECIPES, r)) : [];
    base.landmarkFish = Array.isArray(data.landmarkFish) ? data.landmarkFish.filter(f => Object.hasOwn(LANDMARK_FISH_SPECIES, f)) : [];
    const rewards = data.milestoneRewards && typeof data.milestoneRewards === 'object' ? data.milestoneRewards : {};
    base.milestoneRewards = {
        claimed: Array.isArray(rewards.claimed) ? rewards.claimed.filter(n => Object.hasOwn(GOSHUINCHO_REWARDS, n)) : [],
        items: Array.isArray(rewards.items) ? rewards.items.filter(i => typeof i === 'string') : [],
        filters: Array.isArray(rewards.filters) ? rewards.filters.filter(i => typeof i === 'string') : [],
        title: typeof rewards.title === 'string' ? rewards.title : null,
        titleVi: typeof rewards.titleVi === 'string' ? rewards.titleVi : null,
        aura: rewards.aura === true
    };
    return base;
}

export class GoshuinchoModal {
    constructor(options = {}) {
        this.options = options;
        this.onTrackWaypoint = options.onTrackWaypoint || defaultTrack;
        this.onRecordActivity = options.onRecordActivity || ((landmarkId, activityId, payload) =>
            hasDom() ? window.multiplayerClient?.recordPilgrimageActivity?.(landmarkId, activityId, payload) : false);
        this.onSendWish = options.onSendWish || (text =>
            hasDom() ? window.multiplayerClient?.sendLandmarkEvent?.('ema_wish', { text }) : false);
        this.onToast = options.onToast || ((message, kind) => (hasDom() ? window.openWorld3D?.onToast?.(message, kind) : undefined));
        this.hotkey = options.hotkey === false ? null : { code: 'KeyJ', shift: false, ...(options.hotkey || {}) };
        this.state = emptyState();
        this.emaWishes = [];
        this.expanded = new Set();
        this.currentLandmarkId = null;
        this.isOpen = false;
        this.displayedCount = 0;
        this.overlay = null;
        this.card = null;
        this._countRaf = 0;
        this._toastTimer = 0;
        this._returnFocus = null;
        this._onKeyDown = event => this.handleHotkey(event);
        this._onLang = () => this.render();
        if (options.headless !== true && hasDom()) this.attach();
    }

    // ---- lifecycle -------------------------------------------------------
    attach() {
        if (!hasDom() || this.overlay) return this;
        if (!document.getElementById(STYLE_ID)) {
            const style = document.createElement('style');
            style.id = STYLE_ID;
            style.textContent = STYLE;
            document.head.appendChild(style);
        }
        const existing = document.getElementById('modal-goshuincho');
        existing?.remove();
        const overlay = document.createElement('div');
        overlay.id = 'modal-goshuincho';
        overlay.className = 'gsc-overlay';
        overlay.hidden = true;
        overlay.innerHTML = `
            <div class="gsc-card" role="dialog" aria-modal="true" aria-labelledby="gsc-title" tabindex="-1">
              <div class="gsc-head">
                <div class="gsc-hanko" id="gsc-hanko" aria-live="polite"><span><span class="gsc-hanko-kanji">朱印</span><span class="gsc-hanko-count" id="gsc-hanko-count">0/7</span></span></div>
                <div class="gsc-titles">
                  <h2 class="gsc-title" id="gsc-title">御朱印帳<small id="gsc-title-sub"></small></h2>
                  <p class="gsc-sub" id="gsc-sub"></p>
                  <div class="gsc-pips" id="gsc-pips" aria-hidden="true"></div>
                </div>
                <button type="button" class="gsc-close" id="gsc-close" aria-label="Close">×</button>
              </div>
              <div class="gsc-body" id="gsc-body"></div>
              <div class="gsc-foot"><span id="gsc-hint"></span><button type="button" class="gsc-btn" id="gsc-done"></button></div>
              <div class="gsc-toast" id="gsc-toast" role="status" aria-live="polite"></div>
            </div>`;
        document.body.appendChild(overlay);
        this.overlay = overlay;
        this.card = overlay.querySelector('.gsc-card');
        overlay.addEventListener('click', event => {
            if (event.target === overlay) return this.close();
            const el = event.target.closest?.('[data-action]');
            if (el) this.handleAction(el);
        });
        overlay.addEventListener('submit', event => event.preventDefault());
        overlay.addEventListener('input', event => {
            if (event.target?.id === 'gsc-ema-input') this.updateWishCounter();
        });
        overlay.addEventListener('keydown', event => {
            if (event.key === 'Enter' && event.target?.id === 'gsc-ema-input') {
                event.preventDefault();
                this.submitWish();
            }
        });
        window.addEventListener('keydown', this._onKeyDown, true);
        window.addEventListener('teleterm-language-changed', this._onLang);
        this.render();
        return this;
    }

    destroy() {
        if (!hasDom()) return;
        window.removeEventListener('keydown', this._onKeyDown, true);
        window.removeEventListener('teleterm-language-changed', this._onLang);
        cancelAnimationFrame?.(this._countRaf);
        clearTimeout(this._toastTimer);
        this.overlay?.remove();
        this.overlay = null;
        this.card = null;
        this.isOpen = false;
    }

    handleHotkey(event) {
        if (!event || !this.hotkey) return false;
        if (this.isOpen && event.key === 'Escape') {
            event.preventDefault?.();
            event.stopPropagation?.();
            this.close();
            return true;
        }
        const target = event.target;
        const typing = target && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName || ''));
        if (event.code !== this.hotkey.code || event.ctrlKey || event.metaKey || event.altKey || event.repeat) return false;
        if (Boolean(event.shiftKey) !== Boolean(this.hotkey.shift)) return false;
        if (typing) return false;
        event.preventDefault?.();
        event.stopPropagation?.();
        this.toggle();
        return true;
    }

    open() {
        if (this.isOpen) return;
        if (hasDom()) {
            document.querySelectorAll('dialog[open]').forEach(d => { try { d.close(); } catch { /* ignore */ } });
            document.getElementById('lofi-vibe-panel')?.classList.add('hidden');
            window.fishDexModal?.close?.();
            window.photoStudioModal?.close?.();
            window.graphicsManager?.close?.();
        }
        this.isOpen = true;
        if (!this.overlay) { this.renderCount(); return; }
        this._returnFocus = document.activeElement;
        this.overlay.hidden = false;
        if (!this.expanded.size) {
            const firstOpen = GOSHUINCHO_LANDMARKS.find(l => !this.state.stamps.includes(l.id)) || GOSHUINCHO_LANDMARKS[0];
            this.expanded.add(this.currentLandmarkId || firstOpen.id);
        }
        this.render();
        // Replay the 0 -> n/7 stamp animation each time the book is opened.
        this.displayedCount = 0;
        this.animateCount(this.state.stampCount, true);
        void this.overlay.offsetWidth;
        this.overlay.classList.add('gsc-open');
        window.dispatchEvent(new CustomEvent('teleterm:goshuincho-open'));
        this.overlay.querySelector('#gsc-close')?.focus({ preventScroll: true });
        window.multiplayerClient?.requestEmaWishes?.();
        window.multiplayerClient?.requestPilgrimageState?.();
    }

    close() {
        if (!this.isOpen) return;
        this.isOpen = false;
        if (!this.overlay) return;
        this.overlay.classList.remove('gsc-open');
        const hide = () => { if (!this.isOpen && this.overlay) this.overlay.hidden = true; };
        setTimeout(hide, 230);
        window.dispatchEvent(new CustomEvent('teleterm:goshuincho-close'));
        const back = this._returnFocus;
        this._returnFocus = null;
        if (back && typeof back.focus === 'function' && document.contains(back)) back.focus({ preventScroll: true });
        else window.openWorld3D?.canvas?.focus?.();
    }

    toggle() {
        if (this.isOpen) this.close(); else this.open();
    }

    // ---- state -----------------------------------------------------------
    getState() {
        return normalizeState(this.state);
    }

    getStampCount() {
        return this.state.stampCount;
    }

    /** Apply an authoritative server snapshot (`pilgrimage_state`). `result` carries the last action outcome. */
    setState(data, result = null) {
        const before = this.state.stampCount;
        this.state = normalizeState(data);
        if (this.overlay) {
            this.render();
            if (this.isOpen) this.animateCount(this.state.stampCount, this.state.stampCount > before);
            else this.displayedCount = this.state.stampCount;
        }
        if (result) this.handleResult(result);
        return this.state;
    }

    setEmaWishes(wishes) {
        this.emaWishes = Array.isArray(wishes) ? wishes.slice(-30) : [];
        if (this.overlay) this.renderEma();
    }

    setCurrentLandmark(landmarkId) {
        this.currentLandmarkId = GOSHUINCHO_LANDMARKS.some(l => l.id === landmarkId) ? landmarkId : null;
    }

    resolveLandmark(activityId, payload = {}) {
        if (payload?.landmarkId && GOSHUINCHO_LANDMARKS.some(l => l.id === payload.landmarkId)) return payload.landmarkId;
        if (typeof activityId === 'string' && activityId.includes(':')) return activityId.split(':')[0];
        const candidates = GOSHUINCHO_LANDMARKS.filter(l => l.activities.includes(activityId));
        if (candidates.length === 1) return candidates[0].id;
        if (this.currentLandmarkId && candidates.some(l => l.id === this.currentLandmarkId)) return this.currentLandmarkId;
        const pos = hasDom() ? window.openWorld3D?.player?.position : null;
        if (pos && candidates.length) {
            return candidates.reduce((best, l) => (Math.hypot(l.x - pos.x, l.z - pos.z) < Math.hypot(best.x - pos.x, best.z - pos.z) ? l : best)).id;
        }
        return null;
    }

    /**
     * Record that the player performed `activityId` (e.g. 'herbal_brew'). Marks it locally right away and asks
     * the server (authoritative: location check, XP once). The next `setState` replaces the optimistic copy.
     */
    recordActivity(activityId, payload = {}) {
        const rawId = typeof activityId === 'string' && activityId.includes(':') ? activityId.split(':')[1] : activityId;
        const landmarkId = this.resolveLandmark(activityId, payload || {});
        const landmark = GOSHUINCHO_LANDMARKS.find(l => l.id === landmarkId);
        if (!landmark || !landmark.activities.includes(rawId)) return false;
        const key = `${landmarkId}:${rawId}`;
        if (!this.state.activities.includes(key)) this.state.activities.push(key);
        if (!this.state.stamps.includes(landmarkId)) {
            this.state.stamps.push(landmarkId);
            this.state.stampCount = this.state.stamps.length;
        }
        if (rawId === 'herbal_brew' && payload?.recipeId && Object.hasOwn(HERBAL_RECIPES, payload.recipeId) &&
            !this.state.herbalRecipes.includes(payload.recipeId)) {
            this.state.herbalRecipes.push(payload.recipeId);
        }
        if (this.overlay) {
            this.render();
            if (this.isOpen) this.animateCount(this.state.stampCount, true);
        }
        try { this.onRecordActivity(landmarkId, rawId, payload || {}); } catch (error) { console.warn('[goshuincho] record failed', error); }
        return { landmarkId, activityId: rawId };
    }

    handleResult(result) {
        if (!result) return;
        if (result.ok === false) {
            const map = {
                NOT_AT_LANDMARK: { en: 'Visit the landmark in person to stamp it.', vi: 'Hãy đến tận nơi để đóng dấu.' },
                RATE_LIMITED: { en: 'Easy — the ink is still wet.', vi: 'Từ từ — mực còn ướt.' }
            };
            if (map[result.reason]) this.toast(pick(map[result.reason]), 'info');
            return;
        }
        if (result.newStamp) {
            const lm = GOSHUINCHO_LANDMARKS.find(l => l.id === result.landmarkId);
            this.toast(`${isVi() ? 'Đã nhận con dấu' : 'Stamp collected'}: ${pick(lm?.name)} (+${result.xpAwarded || 0} XP)`, 'success');
        }
        for (const count of result.milestonesUnlocked || []) {
            const reward = GOSHUINCHO_REWARDS[count];
            if (reward) this.toast(`${count}/7 — ${pick(reward.name)}`, 'success');
        }
        if (result.newRecipe) this.toast(`${isVi() ? 'Công thức mới' : 'New recipe'}: ${pick(HERBAL_RECIPES[result.newRecipe]?.name)}`, 'success');
        if (result.newFish) this.toast(`${isVi() ? 'Cá mới' : 'New fish'}: ${pick(LANDMARK_FISH_SPECIES[result.newFish]?.name)}`, 'success');
    }

    toast(message, kind = 'info') {
        try { this.onToast?.(message, kind); } catch { /* host toast optional */ }
        const el = this.overlay?.querySelector('#gsc-toast');
        if (!el) return;
        el.textContent = message;
        el.classList.add('gsc-show');
        clearTimeout(this._toastTimer);
        this._toastTimer = setTimeout(() => el.classList.remove('gsc-show'), 2600);
    }

    // ---- actions -----------------------------------------------------------
    handleAction(el) {
        const action = el.dataset.action;
        if (action === 'close') return this.close();
        if (action === 'toggle-landmark') return this.toggleLandmark(el.dataset.landmark);
        if (action === 'track') return this.track(el.dataset.landmark);
        if (action === 'warp') return this.warpTo(el.dataset.landmark);
        if (action === 'send-wish') return this.submitWish();
        return undefined;
    }

    toggleLandmark(id) {
        if (this.expanded.has(id)) this.expanded.delete(id); else this.expanded.add(id);
        const section = this.overlay?.querySelector(`.gsc-landmark[data-landmark="${id}"]`);
        if (!section) return;
        const open = this.expanded.has(id);
        section.classList.toggle('gsc-expanded', open);
        section.querySelector('.gsc-lm-head')?.setAttribute('aria-expanded', String(open));
    }

    warpTo(id) {
        const landmark = GOSHUINCHO_LANDMARKS.find(l => l.id === id);
        const w = hasDom() ? window.openWorld3D : null;
        if (!landmark || !w) return false;
        this.close();
        if (w.portalHub?.active && landmark.portalWorld !== w.portalHub.activeWorldId) {
            w.portalHub.confirm?.('valley');
            this.toast(isVi() ? 'Hãy quay về Thung Lũng trước khi dịch chuyển tới cõi khác.' : 'Return to the Valley before warping to another realm.', 'info');
            return false;
        }
        const safeOffsets = {
            aburaya: { x: -86.0, z: -46.0 },
            itomori: { x: 105.5, z: -104.0 },
            umihara: { x: 33.5, z: 54.0 },
            sky_shrine: { x: 78.0, z: 62.5 },
            ever_after: { x: 84.0, z: -72.5 },
            wisteria: { x: -22.0, z: -21.5 },
            kumorin: { x: -31.5, z: -21.5 }
        };
        const dest = safeOffsets[id] || { x: landmark.x, z: landmark.z };
        if (typeof w.teleportPlayer === 'function') {
            w.teleportPlayer(dest.x, dest.z);
            this.toast(`${isVi() ? 'Đã dịch chuyển tới' : 'Warped to'} ${pick(landmark.name)}`, 'success');
            return true;
        }
        return this.track(id);
    }

    /** Item 46 — 1-click compass waypoint: hands { id, name, x, z, worldId } to the host trail guide. */
    track(id) {
        const landmark = GOSHUINCHO_LANDMARKS.find(l => l.id === id);
        if (!landmark) return false;
        const waypoint = {
            id: landmark.id, name: pick(landmark.name), nameEn: landmark.name.en, nameVi: landmark.name.vi,
            x: landmark.x, z: landmark.z, worldId: landmark.worldId, portalWorld: landmark.portalWorld || null
        };
        let handled = false;
        try { handled = this.onTrackWaypoint(waypoint) !== false; } catch (error) { console.warn('[goshuincho] waypoint failed', error); }
        this.toast(`${isVi() ? 'Dẫn đường tới' : 'Guiding you to'} ${waypoint.name}`, 'info');
        return handled;
    }

    submitWish() {
        const input = this.overlay?.querySelector('#gsc-ema-input');
        if (!input) return false;
        const text = input.value.replace(/\s+/g, ' ').trim().slice(0, EMA_MAX_CHARS);
        if (!text) return false;
        const sent = this.onSendWish(text);
        if (sent === false) {
            this.toast(isVi() ? 'Chưa kết nối máy chủ hoặc đang chờ — thử lại sau giây lát.' : 'Not connected or still cooling down — try again in a moment.', 'info');
            return false;
        }
        input.value = '';
        this.updateWishCounter();
        return true;
    }

    updateWishCounter() {
        const input = this.overlay?.querySelector('#gsc-ema-input');
        const counter = this.overlay?.querySelector('#gsc-ema-count');
        if (input && counter) counter.textContent = `${input.value.length}/${EMA_MAX_CHARS}`;
    }

    // ---- rendering -----------------------------------------------------------
    animateCount(target, slam = false) {
        if (!this.overlay) return;
        cancelAnimationFrame(this._countRaf);
        const from = this.displayedCount;
        const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
        const hanko = this.overlay.querySelector('#gsc-hanko');
        if (slam && hanko && !reduce) {
            hanko.classList.remove('gsc-slam');
            void hanko.offsetWidth;
            hanko.classList.add('gsc-slam');
        }
        if (reduce || from === target) { this.displayedCount = target; this.renderCount(); return; }
        const started = performance.now();
        const duration = 260 + Math.abs(target - from) * 110;
        const step = now => {
            const t = Math.min(1, (now - started) / duration);
            this.displayedCount = Math.round(from + (target - from) * (1 - (1 - t) ** 3));
            this.renderCount();
            if (t < 1) this._countRaf = requestAnimationFrame(step);
        };
        this._countRaf = requestAnimationFrame(step);
    }

    renderCount() {
        if (!this.overlay) return;
        const total = GOSHUINCHO_LANDMARKS.length;
        const count = this.overlay.querySelector('#gsc-hanko-count');
        if (count) count.textContent = `${this.displayedCount}/${total}`;
        this.overlay.querySelector('#gsc-hanko')?.classList.toggle('gsc-complete', this.displayedCount >= total);
        this.overlay.querySelectorAll('.gsc-pip').forEach((pip, i) => pip.classList.toggle('gsc-on', i < this.displayedCount));
    }

    render() {
        if (!this.overlay) return;
        const vi = isVi();
        const state = this.state;
        const q = sel => this.overlay.querySelector(sel);
        q('#gsc-title-sub').textContent = vi ? 'Sổ Chu Ấn 7 Cõi' : '7-Landmark Stamp Book';
        q('#gsc-sub').textContent = vi
            ? `Đã thu thập ${state.stampCount}/7 con dấu · ${state.activities.filter(a => !a.endsWith(':arrive')).length} hoạt động`
            : `${state.stampCount}/7 stamps collected · ${state.activities.filter(a => !a.endsWith(':arrive')).length} activities done`;
        q('#gsc-close').setAttribute('aria-label', vi ? 'Đóng' : 'Close');
        q('#gsc-done').textContent = vi ? 'Đóng' : 'Close';
        q('#gsc-done').dataset.action = 'close';
        const keyLabel = this.hotkey ? (this.hotkey.shift ? 'Shift+J' : 'J') : 'J';
        q('#gsc-hint').textContent = vi ? `${keyLabel} mở/đóng · Esc đóng` : `${keyLabel} toggles · Esc closes`;
        q('#gsc-close').dataset.action = 'close';
        const pips = q('#gsc-pips');
        if (pips.childElementCount !== GOSHUINCHO_LANDMARKS.length) {
            pips.innerHTML = GOSHUINCHO_LANDMARKS.map(() => '<span class="gsc-pip"></span>').join('');
        }
        q('#gsc-body').innerHTML = this.landmarksHtml() + this.emaHtml() + this.herbalHtml() + this.rewardsHtml();
        this.updateWishCounter();
        this.renderCount();
    }

    landmarksHtml() {
        const vi = isVi();
        const state = this.state;
        const rows = GOSHUINCHO_LANDMARKS.map((lm, index) => {
            const stamped = state.stamps.includes(lm.id);
            const open = this.expanded.has(lm.id);
            const doneCount = lm.activities.filter(a => state.activities.includes(`${lm.id}:${a}`) || (a === 'arrive' && stamped)).length;
            const acts = lm.activities.map(a => {
                const on = state.activities.includes(`${lm.id}:${a}`) || (a === 'arrive' && stamped);
                return `<li class="gsc-act${on ? ' gsc-on' : ''}"><span class="gsc-act-mark" aria-hidden="true">✓</span><span>${esc(pick(ACTIVITY_LABELS[a]))}<span class="sr-only" style="position:absolute;left:-9999px"> — ${on ? (vi ? 'đã xong' : 'done') : (vi ? 'chưa xong' : 'not done')}</span></span></li>`;
            }).join('');
            const fish = Object.entries(LANDMARK_FISH_SPECIES).filter(([, f]) => f.landmarkId === lm.id);
            const fishHtml = fish.length ? `<div class="gsc-chips" aria-label="${vi ? 'Cá đặc trưng' : 'Landmark fish'}">${fish.map(([id, f]) => {
                const on = state.landmarkFish.includes(id);
                return `<span class="gsc-chip ${on ? 'gsc-on' : 'gsc-off'}" style="--chip:${f.hue}">${on ? esc(pick(f.name)) : '？ ' + (vi ? 'Chưa phát hiện' : 'Undiscovered')}</span>`;
            }).join('')}</div>` : '';
            return `
            <section class="gsc-landmark${stamped ? ' gsc-done' : ''}${open ? ' gsc-expanded' : ''}" data-landmark="${lm.id}" style="--gsc-accent:${lm.accent}">
              <button type="button" class="gsc-lm-head" data-action="toggle-landmark" data-landmark="${lm.id}" aria-expanded="${open}" aria-controls="gsc-lm-${lm.id}">
                <span class="gsc-seal" aria-hidden="true">${stamped ? lm.kanji.slice(0, 1) : index + 1}</span>
                <span class="gsc-lm-main"><span class="gsc-lm-name">${esc(pick(lm.name))}</span>
                  <span class="gsc-lm-meta">${stamped ? (vi ? 'Đã đóng dấu' : 'Stamped') : (vi ? 'Chưa đóng dấu' : 'Not yet stamped')} · ${doneCount}/${lm.activities.length}</span></span>
                <span class="gsc-chev" aria-hidden="true"></span>
              </button>
              <div class="gsc-lm-body" id="gsc-lm-${lm.id}" role="region" aria-label="${esc(pick(lm.name))}">
                <p class="gsc-blurb">${esc(pick(lm.blurb))}</p>
                <ul class="gsc-acts">${acts}</ul>
                ${fishHtml}
                <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center;">
                  <button type="button" class="gsc-btn gsc-primary" data-action="track" data-landmark="${lm.id}">${vi ? 'Dẫn đường' : 'Lead'}</button>
                  <button type="button" class="gsc-btn" data-action="warp" data-landmark="${lm.id}">${vi ? 'Dịch chuyển' : 'Warp'}</button>
                </div>
              </div>
            </section>`;
        }).join('');
        return `<div class="gsc-section-title">${vi ? 'Bảy cõi hành hương' : 'Seven landmarks'}</div>${rows}`;
    }

    emaHtml() {
        const vi = isVi();
        const wishes = this.emaWishes.slice(-6).reverse();
        const board = wishes.length
            ? `<div class="gsc-ema-board" id="gsc-ema-board">${wishes.map(w => `<div class="gsc-ema">${esc(w.text)}<b>— ${esc(w.author || '')}</b></div>`).join('')}</div>`
            : `<p class="gsc-empty" id="gsc-ema-board">${vi ? 'Chưa có lời ước nào — hãy treo bảng ema đầu tiên.' : 'No wishes yet — hang the first ema plaque.'}</p>`;
        return `<div class="gsc-section-title">${vi ? 'Bảng Ema ước nguyện' : 'Ema wishes board'}</div>${board}
          <form class="gsc-ema-form" autocomplete="off">
            <input class="gsc-ema-input" id="gsc-ema-input" type="text" maxlength="${EMA_MAX_CHARS}" aria-label="${vi ? 'Lời ước (tối đa 120 ký tự)' : 'Your wish (max 120 characters)'}" placeholder="${vi ? 'Viết lời ước của bạn…' : 'Write your wish…'}">
            <span class="gsc-count" id="gsc-ema-count">0/${EMA_MAX_CHARS}</span>
            <button type="button" class="gsc-btn gsc-primary" data-action="send-wish">${vi ? 'Treo ema' : 'Hang ema'}</button>
          </form>`;
    }

    renderEma() {
        // Refresh only the board so a half-typed wish is never lost.
        const board = this.overlay?.querySelector('#gsc-ema-board');
        if (!board) return;
        const vi = isVi();
        const wishes = this.emaWishes.slice(-6).reverse();
        const holder = document.createElement('div');
        holder.innerHTML = wishes.length
            ? `<div class="gsc-ema-board" id="gsc-ema-board">${wishes.map(w => `<div class="gsc-ema">${esc(w.text)}<b>— ${esc(w.author || '')}</b></div>`).join('')}</div>`
            : `<p class="gsc-empty" id="gsc-ema-board">${vi ? 'Chưa có lời ước nào — hãy treo bảng ema đầu tiên.' : 'No wishes yet — hang the first ema plaque.'}</p>`;
        board.replaceWith(holder.firstElementChild);
    }

    herbalHtml() {
        const vi = isVi();
        const chips = Object.entries(HERBAL_RECIPES).map(([id, r]) => {
            const on = this.state.herbalRecipes.includes(id);
            return `<span class="gsc-chip ${on ? 'gsc-on' : 'gsc-off'}" style="--chip:${r.hue}">${on ? `${r.kanji} ${esc(pick(r.name))}` : '？ ' + (vi ? 'Chưa mở khóa' : 'Locked')}</span>`;
        }).join('');
        return `<div class="gsc-section-title">${vi ? 'Công thức thảo mộc Aburaya' : 'Aburaya herbal recipes'} · ${this.state.herbalRecipes.length}/4</div><div class="gsc-chips">${chips}</div>`;
    }

    rewardsHtml() {
        const vi = isVi();
        const claimed = this.state.milestoneRewards.claimed;
        const rows = Object.values(GOSHUINCHO_REWARDS).map(reward => {
            const on = claimed.includes(reward.count) || this.state.stampCount >= reward.count;
            const filters = reward.filters.length ? ` ${reward.filters.map(f => `[${esc(pick(FILTER_LABELS[f]))}]`).join(' ')}` : '';
            return `<div class="gsc-reward${on ? ' gsc-on' : ''}"><span class="gsc-reward-n">${reward.count}/7</span>
              <span><span class="gsc-reward-t">${esc(pick(reward.name))}</span><span class="gsc-reward-d">${esc(pick(reward.detail))}${filters}</span></span>
              <span class="gsc-lock">${on ? (vi ? 'Đã mở khóa' : 'Unlocked') : (vi ? `Cần ${reward.count} con dấu` : `Needs ${reward.count} stamps`)}</span></div>`;
        }).join('');
        return `<div class="gsc-section-title">${vi ? 'Phần thưởng mốc' : 'Milestone rewards'}</div><div class="gsc-rewards">${rows}</div>`;
    }
}

/** Singleton helper: `window.goshuinchoModal` (also receives multiplayer-client `pilgrimage_state` pushes). */
export function ensureGoshuinchoModal(options = {}) {
    if (!hasDom()) return null;
    if (!window.goshuinchoModal) window.goshuinchoModal = new GoshuinchoModal(options);
    return window.goshuinchoModal;
}

if (hasDom() && window.__TELETERM_GOSHUINCHO_AUTOINIT !== false) {
    const boot = () => { try { ensureGoshuinchoModal(); } catch (error) { console.warn('[goshuincho] init failed', error); } };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
    else boot();
}
