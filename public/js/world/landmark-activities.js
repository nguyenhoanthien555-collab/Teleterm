import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/**
 * LANDMARK ACTIVITY SYSTEM — unified interactive gameplay for the 7 famous landmarks
 * (Aburaya Bathhouse, Itomori Crater, Kamakura Enoden / 6th Station, Sky Shrine,
 * Suzume Ever-After, Wisteria Pavilion, Kumorin Shrine) plus everyday valley spots
 * (koi pond, waterwheel, rice harvest, lighthouse, pier boat, beach umbrella, Chōzuya,
 * Torii Suzu bell, campfire marshmallows, ramen/matcha stall).
 *
 * Contract (mirrors the other proximity systems — NEVER registers InteractionManager anchors):
 *   getNearbyPrompt(playerPos, worldId = 'valley', game) -> { id, key, label, text, pos, trigger(game) } | null
 *   actionAt(...)                 -> alias of getNearbyPrompt
 *   interact(action, game)        -> runs the activity (action may be a prompt object or an id string)
 *   update(delta, playerPos, worldId, game)
 *   setOnActivityComplete(cb)     -> cb(activityId, payload) for Goshuincho stamps / multiplayer / wishes / brews
 *
 * Draw-call budget: <= 8 meshes in `this.group` (see buildProps()).
 * 100% Node-safe: every DOM / Web Audio touch is guarded.
 */

const hasDom = () => typeof document !== 'undefined' && !!document.body;
const isVi = () => typeof window !== 'undefined' && window.TeleTermI18n?.getLanguage?.() === 'vi';
const lang = (vi, en) => (isVi() ? vi : en);
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const nowMs = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

export const EMA_MAX_LENGTH = 120;
export const EMA_STORAGE_KEY = 'teleterm.emaWishes.v1';
const EMA_MAX_STORED = 40;

// ---------------------------------------------------------------------------
// Data tables
// ---------------------------------------------------------------------------
export const ABURAYA_HERBAL_RECIPES = Object.freeze({
    yuzu: Object.freeze({
        id: 'yuzu', kanji: '柚子',
        nameVi: 'Yuzu Cam Chanh', nameEn: 'Yuzu Citrus',
        descVi: 'Vỏ yuzu vàng tươi — hơi ấm sảng khoái, nước ngả vàng chanh.',
        descEn: 'Sun-bright yuzu rinds — a zesty warmth, the water turns lemon gold.',
        deep: 0x7a8a1a, shallow: 0xd9c43c, steam: 0xfff2b8, float: 0xf2c230, floatKind: 'citrus',
        buff: Object.freeze({ id: 'yuzu_warmth', speedMul: 1.08, seconds: 60 })
    }),
    hinoki: Object.freeze({
        id: 'hinoki', kanji: '檜',
        nameVi: 'Hinoki Gỗ Bách', nameEn: 'Hinoki Cypress',
        descVi: 'Dầu gỗ hinoki ấm — hương rừng thanh tịnh, nước hổ phách.',
        descEn: 'Warm hinoki oil — calm forest scent, the water glows amber.',
        deep: 0x6d4a1c, shallow: 0xc98d3e, steam: 0xffe4bd, float: 0xc8955c, floatKind: 'chip',
        buff: Object.freeze({ id: 'hinoki_calm', speedMul: 1.06, seconds: 75 })
    }),
    sakura: Object.freeze({
        id: 'sakura', kanji: '桜',
        nameVi: 'Sakura Hoa Anh Đào', nameEn: 'Sakura Blossom',
        descVi: 'Cánh anh đào trôi lững lờ — nước hồng phấn, hơi nước mềm như mây.',
        descEn: 'Drifting cherry petals — blush-pink water and silken steam.',
        deep: 0xa8526a, shallow: 0xf0a7bd, steam: 0xffe1ec, float: 0xffc2d4, floatKind: 'petal',
        buff: Object.freeze({ id: 'sakura_lightness', speedMul: 1.10, seconds: 45 })
    }),
    matcha: Object.freeze({
        id: 'matcha', kanji: '抹茶',
        nameVi: 'Matcha Trà Xanh', nameEn: 'Matcha Green Tea',
        descVi: 'Bột trà xanh Uji — nước ngọc lục bảo đậm, thanh mát tinh thần.',
        descEn: 'Uji green tea powder — deep jade water, a clear and focused calm.',
        deep: 0x1f5a2b, shallow: 0x68b04a, steam: 0xdff5c8, float: 0x8fcf5a, floatKind: 'leaf',
        buff: Object.freeze({ id: 'matcha_focus', speedMul: 1.07, seconds: 90 })
    })
});
export const ABURAYA_DEFAULT_BATH = Object.freeze({ deep: 0x14504d, shallow: 0x2e8a7d, steam: 0xffe9cf });

export const ABURAYA_FUDA_TIERS = Object.freeze({
    regular: Object.freeze({
        id: 'regular', kanji: '並',
        nameVi: 'Thẻ Tắm Thường', nameEn: 'Regular Bath Token',
        descVi: 'Một lượt tắm suối khoáng tiêu chuẩn.', descEn: 'One standard soak in the grand herbal bath.',
        buff: null
    }),
    herbal: Object.freeze({
        id: 'herbal', kanji: '薬',
        nameVi: 'Thẻ Tắm Thảo Dược', nameEn: 'Herbal Bath Token',
        descVi: 'Kèm một túi thảo dược Kamaji — thư thái hơn.', descEn: 'Includes a Kamaji herb sachet — deeper relaxation.',
        buff: Object.freeze({ id: 'fuda_herbal', speedMul: 1.05, seconds: 45 })
    }),
    divine: Object.freeze({
        id: 'divine', kanji: '神',
        nameVi: 'Thẻ Thần VIP', nameEn: 'Divine VIP Token',
        descVi: 'Phòng tắm tư nhân dành cho thần linh — phúc lành vàng.', descEn: 'The private bath reserved for the gods — a golden blessing.',
        buff: Object.freeze({ id: 'fuda_divine', speedMul: 1.12, seconds: 90 })
    })
});

export const OMIKUJI_FORTUNES = Object.freeze([
    Object.freeze({
        id: 'dai_kichi', kanji: '大吉', vi: 'Đại Cát', en: 'Great Blessing', weight: 14, bad: false,
        adviceVi: 'Gió thuận buồm xuôi — điều bạn ấp ủ sắp nở hoa. Hãy bước tới.',
        adviceEn: 'A fair wind fills your sail — what you nurture is about to bloom. Step forward.',
        luckyVi: 'Vật may mắn: sợi chỉ đỏ', luckyEn: 'Lucky item: a red thread'
    }),
    Object.freeze({
        id: 'chu_kichi', kanji: '中吉', vi: 'Trung Cát', en: 'Middle Blessing', weight: 32, bad: false,
        adviceVi: 'Vận may đều đặn. Kiên nhẫn một chút, mọi việc sẽ vào guồng.',
        adviceEn: 'Steady fortune. A little patience and everything settles into rhythm.',
        luckyVi: 'Vật may mắn: chén trà ấm', luckyEn: 'Lucky item: a warm cup of tea'
    }),
    Object.freeze({
        id: 'sho_kichi', kanji: '小吉', vi: 'Tiểu Cát', en: 'Small Blessing', weight: 38, bad: false,
        adviceVi: 'Phúc nhỏ như sương sớm — hãy trân trọng những điều giản dị hôm nay.',
        adviceEn: 'A small blessing like morning dew — cherish the simple things today.',
        luckyVi: 'Vật may mắn: một cánh hoa', luckyEn: 'Lucky item: a single petal'
    }),
    Object.freeze({
        id: 'kyo', kanji: '凶', vi: 'Hung', en: 'Misfortune', weight: 16, bad: true,
        adviceVi: 'Mây đen thoáng qua. Hãy buộc tờ giấy này lên giá để gửi tai ương cho thần linh.',
        adviceEn: 'A passing storm cloud. Tie this slip to the rack and leave the ill luck with the kami.',
        luckyVi: 'Vật may mắn: nụ cười của bạn bè', luckyEn: 'Lucky item: a friend\u2019s smile'
    })
]);

export const TANKA_POEMS = Object.freeze([
    Object.freeze({
        id: 'naru_kami_1', author: 'Man\u2019y\u014dsh\u016b 2513',
        jp: '鳴る神の　少し響みて　さし曇り　雨も降らぬか　君を留めむ',
        vi: 'Sấm ngân khẽ, trời phủ mây — phải chi mưa rơi xuống, để em giữ anh ở lại.',
        en: 'A faint rumble of thunder, the sky clouding over — if only rain would fall, I could keep you here.'
    }),
    Object.freeze({
        id: 'naru_kami_2', author: 'Man\u2019y\u014dsh\u016b 2514',
        jp: '鳴る神の　少し響みて　降らずとも　我は留まらむ　妹し留めば',
        vi: 'Dẫu sấm khẽ vang mà mưa chẳng rơi, anh vẫn ở lại — nếu em giữ anh.',
        en: 'Though thunder rumbles faint and no rain falls, I will stay — if you ask me to.'
    }),
    Object.freeze({
        id: 'komachi', author: 'Ono no Komachi',
        jp: '花の色は　うつりにけりな　いたづらに　わが身世にふる　ながめせしまに',
        vi: 'Sắc hoa đã phai tàn, trong lúc ta mải ngắm màn mưa dài rơi.',
        en: 'The flowers\u2019 colour has faded, while I watched the long rains fall in vain.'
    }),
    Object.freeze({
        id: 'saigyo', author: 'Saigy\u014d',
        jp: '願はくは　花の下にて　春死なむ　そのきさらぎの　望月のころ',
        vi: 'Xin được ra đi dưới tán hoa xuân, vào buổi trăng rằm tháng hai.',
        en: 'May I die in spring beneath the blossoms, around the full moon of the second month.'
    }),
    Object.freeze({
        id: 'teika', author: 'Fujiwara no Teika',
        jp: '見渡せば　花も紅葉も　なかりけり　浦の苫屋の　秋の夕暮れ',
        vi: 'Phóng tầm mắt — chẳng hoa chẳng lá đỏ, chỉ một mái lều bên vịnh trong chiều thu.',
        en: 'Looking out — neither blossoms nor red leaves; a thatched hut by the bay in the autumn dusk.'
    })
]);

export const SUZUME_MEMORIES = Object.freeze({
    ferris_wheel: Object.freeze({
        id: 'ferris_wheel', x: 14.0, z: -4.0, yaw: Math.PI, emote: 'Thinking',
        vi: 'Vòng đu quay xa xa vẫn lặng lẽ xoay trong ráng chiều. Từng toa là một ngày hè đã ngủ yên.',
        en: 'The far-off Ferris wheel still turns quietly in the afterglow. Each gondola holds a summer day gone to sleep.'
    }),
    school_desk: Object.freeze({
        id: 'school_desk', x: -22.2, z: 12.4, yaw: 0.5, emote: 'Reading',
        vi: 'Chiếc bàn học cũ, nắp bàn còn khắc tên ai đó. Tiếng chuông trường vọng về từ rất xa.',
        en: 'An old school desk, its lid still scratched with someone\u2019s name. A school bell echoes from very far away.'
    }),
    leaning_lamp: Object.freeze({
        id: 'leaning_lamp', x: -9.4, z: 9.4, yaw: 0.4, emote: 'Thinking',
        vi: 'Cột đèn nghiêng vẫn thắp ánh hổ phách, như đang đợi một chuyến tàu không bao giờ tới.',
        en: 'The leaning lamp still burns amber, as if waiting for a train that will never arrive.'
    }),
    mossy_stairs: Object.freeze({
        id: 'mossy_stairs', x: -17.4, z: -4.6, yaw: 0.52, emote: 'Meditate',
        vi: 'Những bậc thang rêu dẫn lên khoảng không. Mỗi bậc là một lời tạm biệt chưa kịp nói.',
        en: 'Mossy stairs climb into emptiness. Every step is a goodbye that was never said.'
    }),
    star_hill: Object.freeze({
        id: 'star_hill', x: 24.0, z: -2.0, yaw: Math.PI, emote: 'Meditate',
        vi: 'Trên đồi sao, bạn nằm xuống và nghe hơi thở của bầu trời tím đỏ. Thời gian giao nhau ở đây.',
        en: 'On the starry hill you lie back and hear the crimson-violet sky breathe. All time converges here.'
    })
});

// ---------------------------------------------------------------------------
// Pure helpers (exported for tests)
// ---------------------------------------------------------------------------
export function sanitizeEmaText(raw, max = EMA_MAX_LENGTH) {
    let text = String(raw ?? '');
    // strip control chars, markup-significant characters and collapse whitespace
    text = text.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/[<>`]/g, '').replace(/\s+/g, ' ').trim();
    return Array.from(text).slice(0, max).join('').trim();
}

export function drawOmikuji(rand = Math.random) {
    const total = OMIKUJI_FORTUNES.reduce((s, f) => s + f.weight, 0);
    let roll = clamp(rand(), 0, 0.999999) * total;
    for (const f of OMIKUJI_FORTUNES) {
        roll -= f.weight;
        if (roll < 0) return f;
    }
    return OMIKUJI_FORTUNES[OMIKUJI_FORTUNES.length - 1];
}

/** Marshmallow timing: progress 0..~1.6 -> 'raw' | 'toasty' | 'golden' | 'burnt' */
export function evaluateRoast(progress) {
    if (progress < 0.34) return 'raw';
    if (progress < 0.56) return 'toasty';
    if (progress <= 0.86) return 'golden';
    if (progress <= 1.02) return 'toasty';
    return 'burnt';
}

// ---------------------------------------------------------------------------
// Activity catalog (positions are overridable via options.positions)
//   owner 'manager' -> prompts come from LandmarkActivitySystem.getNearbyPrompt
//   owner 'itomori' | 'umihara' | 'weathering' | 'suzume' | 'wisteria' | 'zen' | 'portal'
//        -> prompt lives in that system/file; runActivity(id) still dispatches to it.
// ---------------------------------------------------------------------------
export const LANDMARK_ACTIVITIES = Object.freeze([
    // --- Aburaya Bathhouse (items 25-28) --------------------------------
    { id: 'aburaya_fuda', worldId: 'aburaya_bath', owner: 'manager', x: 6.2, y: 0, z: 8.8, radius: 2.7, dy: 2.6,
        vi: 'Nhận thẻ tắm Fuda', en: 'Collect Bath Token (Fuda)' },
    { id: 'aburaya_herbal', worldId: 'aburaya_bath', owner: 'manager', x: -2.0, y: 0, z: -9.3, radius: 2.5, dy: 2.6,
        vi: 'Pha Thảo Dược Tắm', en: 'Brew Herbal Bath' },
    { id: 'aburaya_soak_upper', worldId: 'aburaya_bath', owner: 'manager', x: 8.0, y: 0.16, z: -5.4, radius: 3.1, dy: 2.2,
        vi: 'Ngâm mình Bồn Gỗ Tuyết Tùng Riêng', en: 'Soak in Private Cedar Bath' },
    { id: 'aburaya_splash', worldId: 'aburaya_bath', owner: 'manager', x: -11.5, y: 0, z: -1.0, radius: 3.4, dy: 2.2,
        vi: 'Dội gáo nước', en: 'Pour a Ladle of Water' },
    { id: 'aburaya_milk', worldId: 'aburaya_bath', owner: 'manager', x: -3.5, y: 0, z: 10.3, radius: 1.9, dy: 2.2,
        vi: 'Uống sữa lạnh', en: 'Drink Cold Bath Milk' },
    { id: 'aburaya_overlook_rest', worldId: 'aburaya_bath', owner: 'manager', x: -6.0, y: 5.4, z: -12.4, radius: 2.5, dy: 2.0,
        vi: 'Nghỉ chân trên chiếu tatami tầng 2', en: 'Rest on the 2F Tatami Mat' },
    { id: 'aburaya_bronze_bell', worldId: 'aburaya_bath', owner: 'manager', x: 15.6, y: 5.4, z: -11.8, radius: 2.4, dy: 2.0,
        vi: 'Rung chuông đồng', en: 'Ring the Bronze Bell' },
    { id: 'aburaya_coal_chute', worldId: 'aburaya_bath', owner: 'manager', x: -6.3, y: 0, z: -9.0, radius: 1.7, dy: 2.2,
        vi: 'Xem máng than lò hơi', en: 'Inspect the Boiler Coal Chute' },
    // --- Itomori (items 29-32) ------------------------------------------
    { id: 'itomori_overlook_bench', worldId: 'valley', owner: 'itomori', x: 105.5, y: 22.54, z: -104.0, radius: 2.0,
        vi: 'Ngồi ngắm hồ miệng núi lửa', en: 'Sit and Watch the Caldera Lake' },
    { id: 'itomori_kumihimo', worldId: 'valley', owner: 'itomori', x: 125.0, y: 18.6, z: -127.3, radius: 2.4,
        vi: 'Dâng Kuchikamizake & Buộc Dây Đỏ Kumihimo', en: 'Offer Kuchikamizake & Tie the Red Kumihimo' },
    { id: 'itomori_omikuji', worldId: 'valley', owner: 'manager', x: 99.0, y: 22.4, z: -100.0, radius: 2.8,
        vi: 'Rút quẻ Omikuji', en: 'Draw an Omikuji Fortune' },
    { id: 'itomori_fishing', worldId: 'valley', owner: 'itomori', x: 125.0, y: 18.6, z: -121.0, radius: 3.0,
        vi: 'Câu cá hồ miệng núi lửa', en: 'Fish the Caldera Lake' },
    // --- Kamakura Enoden & 6th Station (items 33-34) ---------------------
    { id: 'enoden_ride', worldId: 'valley', owner: 'umihara', x: 34.0, y: 0, z: 56.0, radius: 14.0,
        vi: 'Lên tàu Enoden 305', en: 'Board Enoden 305' },
    { id: 'sixth_station_bench', worldId: 'valley', owner: 'umihara', x: 30.3, y: 0.52, z: 111.55, radius: 2.2,
        vi: 'Ngồi cạnh hành khách ma', en: 'Sit Beside the Ghost Passengers' },
    { id: 'sixth_station_timetable', worldId: 'valley', owner: 'umihara', x: 37.5, y: 0.52, z: 111.2, radius: 1.8,
        vi: 'Đọc bảng giờ tàu', en: 'Read the Timetable' },
    { id: 'sixth_station_bell', worldId: 'valley', owner: 'umihara', x: 36.0, y: 0.52, z: 113.4, radius: 1.7,
        vi: 'Rung chuông ga gọi tàu hoàng hôn', en: 'Ring the Station Bell for the Twilight Train' },
    { id: 'sixth_station_fishing', worldId: 'valley', owner: 'umihara', x: 33.0, y: 0.52, z: 114.3, radius: 2.4,
        vi: 'Câu cá biển sâu', en: 'Deep-Sea Fishing' },
    { id: 'fumikiri_film', worldId: 'valley', owner: 'umihara', x: 36.4, y: 0, z: 59.2, radius: 2.6,
        vi: 'Góc Phim Kamakura', en: 'Kamakura Film Spot' },
    // --- Sky Shrine (items 35-37) ----------------------------------------
    { id: 'sky_sunshine', worldId: 'sky_shrine', owner: 'portal', x: 0, y: 0.48, z: -10.0, radius: 4.2,
        vi: 'Cầu Nắng', en: 'Pray for Sunshine' },
    { id: 'sky_ema', worldId: 'sky_shrine', owner: 'manager', x: -4.9, y: 0, z: -7.4, radius: 2.5, dy: 3,
        vi: 'Viết Ema Cầu Nguyện', en: 'Write an Ema Wish' },
    { id: 'sky_teru_bozu', worldId: 'sky_shrine', owner: 'manager', x: 4.9, y: 0, z: -7.4, radius: 2.3, dy: 3,
        vi: 'Treo/Gỡ Teru-Teru Bozu', en: 'Hang / Take Down Teru-Teru Bozu' },
    { id: 'sky_binoculars', worldId: 'sky_shrine', owner: 'manager', x: 6.0, y: 0, z: -14.5, radius: 2.2, dy: 3,
        vi: 'Ống nhòm xu — ngắm Shinjuku', en: 'Coin Binoculars — Shinjuku Skyline' },
    // --- Suzume Ever-After (items 38-39) ---------------------------------
    { id: 'ever_tojimari', worldId: 'ever_after', owner: 'manager', x: 8.0, y: 0, z: -9.0, radius: 3.0, dy: 6,
        vi: 'Tojimari — Phong Ấn Đá Then Cửa', en: 'Tojimari — Seal the Keystone' },
    { id: 'ever_mem_ferris_wheel', worldId: 'ever_after', owner: 'manager', memory: 'ferris_wheel', radius: 2.8, dy: 6,
        vi: 'Ký ức: Vòng đu quay', en: 'Memory: The Ferris Wheel' },
    { id: 'ever_mem_school_desk', worldId: 'ever_after', owner: 'manager', memory: 'school_desk', radius: 2.8, dy: 6,
        vi: 'Ký ức: Bàn học cũ', en: 'Memory: The Old School Desk' },
    { id: 'ever_mem_leaning_lamp', worldId: 'ever_after', owner: 'manager', memory: 'leaning_lamp', radius: 2.8, dy: 6,
        vi: 'Ký ức: Cột đèn nghiêng', en: 'Memory: The Leaning Lamp' },
    { id: 'ever_mem_mossy_stairs', worldId: 'ever_after', owner: 'manager', memory: 'mossy_stairs', radius: 2.8, dy: 6,
        vi: 'Ký ức: Cầu thang rêu', en: 'Memory: The Mossy Stairs' },
    { id: 'ever_star_hill', worldId: 'ever_after', owner: 'manager', memory: 'star_hill', radius: 3.4, dy: 8,
        vi: 'Thiền trên đồi sao', en: 'Meditate on the Starry Hill' },
    // --- Wisteria / Kumorin / everyday valley (items 40-44) ---------------
    { id: 'wisteria_tea', worldId: 'valley', owner: 'manager', x: -22.0, y: 0.24, z: -24.0, radius: 2.6,
        vi: 'Thưởng Trà & Đọc Thơ Tanka', en: 'Sip Tea & Read Tanka' },
    { id: 'kumorin_shrine', worldId: 'valley', owner: 'portal', x: 0, y: 0, z: 410, radius: 6,
        vi: 'Đền Kumorin', en: 'Kumorin Shrine' },
    { id: 'koi_feed', worldId: 'valley', owner: 'manager', x: 32.2, z: -26.0, radius: 2.8,
        vi: 'Cho cá Koi ăn', en: 'Feed the Koi' },
    { id: 'waterwheel_boost', worldId: 'valley', owner: 'manager', x: -10.6, z: 11.0, radius: 2.2,
        vi: 'Quay guồng nước tưới ruộng', en: 'Crank the Irrigation Waterwheel' },
    { id: 'rice_harvest', worldId: 'valley', owner: 'manager', x: -16.2, z: 9.2, radius: 3.2,
        vi: 'Gặt lúa', en: 'Harvest Rice' },
    { id: 'lighthouse_beacon', worldId: 'valley', owner: 'manager', x: -79.0, z: 130.0, radius: 4.6,
        vi: 'Bật/tắt đèn hải đăng', en: 'Toggle the Lighthouse Beacon' },
    { id: 'pier_boat_seat', worldId: 'valley', owner: 'manager', x: 12.4, y: 0.2, z: 91.0, radius: 2.5,
        vi: 'Ngồi cạnh thuyền cá neo bến', en: 'Sit by the Moored Fishing Boat' },
    { id: 'beach_umbrella', worldId: 'valley', owner: 'manager', x: -4.0, z: 63.0, radius: 2.6,
        vi: 'Nằm nghỉ dưới dù bãi biển', en: 'Rest Under the Beach Umbrella' },
    { id: 'chozuya_purify', worldId: 'valley', owner: 'manager', x: -6.8, z: -19.6, radius: 1.9,
        vi: 'Rửa tay thanh tịnh Chōzuya', en: 'Purify at the Ch\u014dzuya' },
    { id: 'suzu_bell', worldId: 'valley', owner: 'manager', x: -4.6, z: -19.2, radius: 1.8,
        vi: 'Rung chuông Suzu cổng Torii', en: 'Ring the Torii Suzu Bell' },
    { id: 'campfire_marshmallow', worldId: 'valley', owner: 'manager', x: 12.5, z: 17.3, radius: 1.7,
        vi: 'Nướng kẹo marshmallow', en: 'Roast a Marshmallow' },
    { id: 'ramen_stall', worldId: 'valley', owner: 'manager', x: 7.8, z: -18.2, radius: 2.1,
        vi: 'Ăn tô ramen / matcha nóng', en: 'Enjoy Hot Ramen / Matcha' }
]);

const ACTIVITY_BY_ID = new Map(LANDMARK_ACTIVITIES.map(a => [a.id, a]));
const STAMP_FOR_ACTIVITY = Object.freeze({
    aburaya_fuda: 'aburaya_fuda',
    aburaya_herbal: 'aburaya_fuda',
    itomori_kumihimo: 'itomori_kumihimo',
    sky_sunshine: 'sky_shrine_sunshine',
    ever_tojimari: 'suzume_tojimari',
    wisteria_tea: 'wisteria_tea',
    kumorin_shrine: 'kumorin_shrine'
});

const LANDMARK_FOR_ACTIVITY = Object.freeze({
    aburaya_fuda: 'aburaya',
    aburaya_herbal: 'aburaya',
    aburaya_soak: 'aburaya',
    aburaya_soak_upper: 'aburaya',
    aburaya_splash: 'aburaya',
    aburaya_milk: 'aburaya',
    aburaya_overlook_rest: 'aburaya',
    aburaya_bronze_bell: 'aburaya',
    aburaya_coal_chute: 'aburaya',
    itomori_overlook_bench: 'itomori',
    itomori_kumihimo: 'itomori',
    itomori_omikuji: 'itomori',
    itomori_fishing: 'itomori',
    enoden_ride: 'umihara',
    sixth_station_bench: 'umihara',
    sixth_station_timetable: 'umihara',
    sixth_station_bell: 'umihara',
    sixth_station_fishing: 'umihara',
    fumikiri_film: 'umihara',
    sky_sunshine: 'sky_shrine',
    sky_ema: 'sky_shrine',
    sky_teru_bozu: 'sky_shrine',
    sky_binoculars: 'sky_shrine',
    ever_tojimari: 'ever_after',
    ever_mem_ferris_wheel: 'ever_after',
    ever_mem_school_desk: 'ever_after',
    ever_mem_leaning_lamp: 'ever_after',
    ever_mem_mossy_stairs: 'ever_after',
    ever_star_hill: 'ever_after',
    wisteria_tea: 'wisteria',
    kumorin_shrine: 'kumorin'
});

const SERVER_EVENT_FOR_ACTIVITY = Object.freeze({
    aburaya_herbal: (p) => ({ eventType: 'aburaya_herbal_brew', payload: { recipeId: p?.recipe || p?.recipeId || 'yuzu' } }),
    itomori_kumihimo: (p) => ({ eventType: 'itomori_kumihimo', payload: { durationMs: (p?.durationSec || 15) * 1000 } }),
    sky_ema: (p) => (p?.wish?.text ? { eventType: 'ema_wish', payload: { text: p.wish.text } } : null),
    ever_tojimari: () => ({ eventType: 'suzume_tojimari', payload: {} }),
    aburaya_bronze_bell: () => ({ eventType: 'bath_bell', payload: { strikes: 1 } }),
    suzu_bell: () => ({ eventType: 'shrine_bell', payload: { strikes: 2 } }),
    sixth_station_bell: () => ({ eventType: 'station_bell', payload: { strikes: 1 } }),
    koi_feed: () => ({ eventType: 'koi_feed', payload: {} })
});

// ---------------------------------------------------------------------------
// Tiny DOM helpers (browser only)
// ---------------------------------------------------------------------------
function h(tag, attrs = null, ...children) {
    const el = document.createElement(tag);
    if (attrs) {
        for (const [k, v] of Object.entries(attrs)) {
            if (v == null || v === false) continue;
            if (k === 'class') el.className = v;
            else if (k === 'text') el.textContent = v;
            else if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2), v);
            else el.setAttribute(k, v === true ? '' : String(v));
        }
    }
    for (const c of children.flat()) {
        if (c == null || c === false) continue;
        el.append(c.nodeType ? c : document.createTextNode(String(c)));
    }
    return el;
}

const OVERLAY_CSS = `
#landmark-activity-overlay, #landmark-optic-overlay, #landmark-roast-overlay {
    position: fixed !important; inset: 0 !important; z-index: 200000 !important; display: flex !important;
    align-items: center !important; justify-content: center !important; box-sizing: border-box;
    font-family: 'Newsreader', 'Noto Serif', Georgia, serif; color: #f3ead3;
}
#landmark-activity-overlay { background: radial-gradient(circle at 50% 40%, #0b241d99, #030e0bd9) !important; backdrop-filter: blur(5px); }
#landmark-activity-overlay[hidden], #landmark-optic-overlay[hidden], #landmark-roast-overlay[hidden] { display: none !important; }
.lma-card {
    width: min(460px, 92vw); max-height: 88dvh; overflow: auto; box-sizing: border-box; padding: 24px 24px 20px;
    border: 1px solid #d9b45a66; border-radius: 16px; background: linear-gradient(165deg, #123629, #0a1f18 72%);
    box-shadow: 0 18px 60px #000a, inset 0 0 0 1px #f3ead30d;
}
.lma-card.lma-wide { width: min(560px, 94vw); }
.lma-eyebrow { display: block; letter-spacing: 3px; font-size: 12px; color: #d9b45a; text-transform: uppercase; }
.lma-title { font: 600 26px/1.2 'Newsreader', 'Noto Serif', Georgia, serif; margin: 8px 0 10px; color: #f7efd9; }
.lma-body { font: 15px/1.6 system-ui, sans-serif; color: #e5dcc2; margin: 0 0 14px; }
.lma-kanji { font: 700 46px/1 'Yu Mincho', 'Noto Serif JP', serif; color: #e8c872; text-align: center; margin: 4px 0 8px; }
.lma-jp { font: 18px/1.7 'Yu Mincho', 'Noto Serif JP', serif; color: #f3ead3; text-align: center; margin: 6px 0; }
.lma-list { display: grid; gap: 8px; margin: 0 0 12px; padding: 0; list-style: none; }
.lma-btn {
    display: flex; width: 100%; min-height: 46px; align-items: center; justify-content: space-between; gap: 10px; box-sizing: border-box;
    font: 600 15px/1.3 system-ui, sans-serif; padding: 10px 14px; border-radius: 10px; cursor: pointer;
    color: #f3ead3; background: #17402f; border: 1px solid #d9b45a55; text-align: left;
}
.lma-btn:hover, .lma-btn:focus-visible { background: #1f5740; border-color: #e8c872; outline: 2px solid #e8c87299; outline-offset: 2px; }
.lma-btn.lma-primary { background: #d9b45a; color: #1a2a12; border-color: #f3d98a; justify-content: center; }
.lma-btn.lma-primary:hover, .lma-btn.lma-primary:focus-visible { background: #efca70; }
.lma-btn small { font-weight: 400; color: #c9bf9f; display: block; }
.lma-swatch { width: 22px; height: 22px; border-radius: 50%; flex: none; border: 1px solid #fff4; }
.lma-wishes { max-height: 150px; overflow: auto; margin: 0 0 12px; padding: 0; list-style: none; display: grid; gap: 6px; }
.lma-wishes li { font: 14px/1.45 system-ui, sans-serif; padding: 8px 10px; border-radius: 8px; background: #0b261d; border: 1px solid #d9b45a2e; }
.lma-wishes li b { color: #e8c872; font-weight: 600; }
.lma-text { width: 100%; box-sizing: border-box; min-height: 74px; resize: vertical; padding: 10px; border-radius: 10px;
    border: 1px solid #d9b45a66; background: #0a1f18; color: #f7efd9; font: 15px/1.5 system-ui, sans-serif; margin-bottom: 4px; }
.lma-count { font: 12px system-ui, sans-serif; color: #c9bf9f; text-align: right; margin-bottom: 10px; }
.lma-steam { height: 26px; text-align: center; font-size: 22px; opacity: .8; animation: lma-steam 2.6s ease-in-out infinite; }
@keyframes lma-steam { 0%,100% { transform: translateY(3px); opacity: .35; } 50% { transform: translateY(-4px); opacity: .9; } }
#landmark-optic-overlay { pointer-events: auto; background: radial-gradient(circle at 50% 50%, transparent 0, transparent 27%, #000d 58%) !important; cursor: grab; touch-action: none; }
#landmark-optic-overlay[data-kind="film"] { background: linear-gradient(#000 0, #000 9%, transparent 9%, transparent 91%, #000 91%) !important; cursor: default; }
.lma-optic-ui { position: absolute; left: 0; right: 0; bottom: max(18px, env(safe-area-inset-bottom)); display: flex; flex-direction: column; align-items: center; gap: 8px; pointer-events: none; }
.lma-optic-ui > * { pointer-events: auto; }
.lma-optic-ui label { font: 13px system-ui, sans-serif; display: flex; gap: 10px; align-items: center; background: #0a1f18d0; padding: 8px 14px; border-radius: 999px; border: 1px solid #d9b45a55; }
.lma-optic-label { position: absolute; top: max(16px, env(safe-area-inset-top)); left: 50%; transform: translateX(-50%); font: 600 14px/1.3 system-ui, sans-serif; letter-spacing: 1px; background: #0a1f18d0; padding: 7px 16px; border-radius: 999px; border: 1px solid #d9b45a55; pointer-events: none; }
#landmark-roast-overlay { pointer-events: none; align-items: flex-end !important; padding-bottom: max(88px, env(safe-area-inset-bottom)); }
.lma-roast { pointer-events: auto; width: min(380px, 90vw); padding: 14px 16px; border-radius: 14px; background: #0f2a22ee; border: 1px solid #d9b45a77; box-shadow: 0 10px 40px #0009; }
.lma-bar { position: relative; height: 18px; border-radius: 9px; background: linear-gradient(90deg, #f3ead3 0, #f3ead3 30%, #e8c872 45%, #d99a2b 62%, #8a4a1c 84%, #23160d 100%); border: 1px solid #fff3; margin: 10px 0; overflow: hidden; }
.lma-bar .lma-zone { position: absolute; top: 0; bottom: 0; border-left: 2px solid #fff9; border-right: 2px solid #fff9; background: #ffffff1f; }
.lma-bar .lma-marker { position: absolute; top: -3px; bottom: -3px; width: 4px; background: #fff; box-shadow: 0 0 8px #fff; border-radius: 2px; }
@media (prefers-reduced-motion: reduce) { .lma-steam { animation: none; } }
`;

function ensureStyles() {
    if (!hasDom() || document.getElementById('landmark-activity-styles')) return;
    const style = document.createElement('style');
    style.id = 'landmark-activity-styles';
    style.textContent = OVERLAY_CSS;
    document.head.appendChild(style);
}

// ---------------------------------------------------------------------------
// Static prop geometry builder (vertex-colour batching)
// ---------------------------------------------------------------------------
class PropBatch {
    constructor() { this.geos = []; }
    add(rawGeo, hex, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
        const geo = rawGeo.index ? rawGeo.toNonIndexed() : rawGeo;
        if (rawGeo.index) rawGeo.dispose();
        if (!geo.attributes.normal) geo.computeVertexNormals();
        if (!geo.attributes.uv) {
            geo.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
        }
        const col = new THREE.Color(hex);
        const n = geo.attributes.position.count;
        const arr = new Float32Array(n * 3);
        for (let i = 0; i < n; i++) { arr[i * 3] = col.r; arr[i * 3 + 1] = col.g; arr[i * 3 + 2] = col.b; }
        geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
        if (rx) geo.rotateX(rx);
        if (ry) geo.rotateY(ry);
        if (rz) geo.rotateZ(rz);
        geo.translate(x, y, z);
        this.geos.push(geo);
        return this;
    }
    box(w, hh, d, hex, x, y, z, ry = 0, rx = 0, rz = 0) { return this.add(new THREE.BoxGeometry(w, hh, d), hex, x, y, z, rx, ry, rz); }
    cyl(rt, rb, hh, hex, x, y, z, seg = 10, rx = 0, rz = 0, ry = 0) { return this.add(new THREE.CylinderGeometry(rt, rb, hh, seg), hex, x, y, z, rx, ry, rz); }
    sphere(r, hex, x, y, z) { return this.add(new THREE.SphereGeometry(r, 10, 8), hex, x, y, z); }
    finish(name, material, { castShadow = false } = {}) {
        if (!this.geos.length) return null;
        const merged = mergeGeometries(this.geos, false);
        for (const g of this.geos) g.dispose();
        this.geos.length = 0;
        if (!merged) return null;
        const mesh = new THREE.Mesh(merged, material);
        mesh.name = name;
        mesh.castShadow = castShadow;
        mesh.receiveShadow = true;
        mesh.matrixAutoUpdate = false;
        mesh.updateMatrix();
        return mesh;
    }
}

function createWebAudioCtx() {
    try {
        if (typeof window === 'undefined') return null;
        if (window.soundSettingsManager?.muted) return null;
        const shared = window.audioContextManager?.getContext?.()
            || (typeof window.getSharedAudioContext === 'function' ? window.getSharedAudioContext() : null);
        if (shared) return { ctx: shared, owned: false };
        const Ctx = window.AudioContext || window.webkitAudioContext;
        if (!Ctx) return null;
        return { ctx: new Ctx(), owned: true };
    } catch {
        return null;
    }
}

/** Soft bronze / bell chime via Web Audio (guarded for Node & autoplay policies). */
export function playBronzeChime(partials = [[196, 0.09, 3.4], [392, 0.06, 2.8], [588, 0.035, 2.1], [1174, 0.016, 1.4]]) {
    const handle = createWebAudioCtx();
    if (!handle) return false;
    try {
        const { ctx, owned } = handle;
        if (ctx.state === 'suspended') ctx.resume?.().catch?.(() => {});
        const t0 = ctx.currentTime;
        const vol = typeof window.soundSettingsManager?.masterVolume === 'number' ? clamp(window.soundSettingsManager.masterVolume, 0, 1) : 1;
        let longest = 0;
        for (const [freq, gain, dur] of partials) {
            const osc = ctx.createOscillator();
            const g = ctx.createGain();
            osc.type = 'sine';
            osc.frequency.setValueAtTime(freq, t0);
            g.gain.setValueAtTime(0.0001, t0);
            g.gain.exponentialRampToValueAtTime(Math.max(0.0002, gain * vol), t0 + 0.02);
            g.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
            osc.connect(g).connect(ctx.destination);
            osc.start(t0);
            osc.stop(t0 + dur + 0.05);
            longest = Math.max(longest, dur);
        }
        if (owned) setTimeout(() => ctx.close?.().catch?.(() => {}), (longest + 0.4) * 1000);
        return true;
    } catch {
        return false;
    }
}

function playSplash() {
    const handle = createWebAudioCtx();
    if (!handle) return false;
    try {
        const { ctx, owned } = handle;
        const t0 = ctx.currentTime;
        const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.5), ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / data.length, 2.2);
        const src = ctx.createBufferSource();
        src.buffer = buffer;
        const filter = ctx.createBiquadFilter();
        filter.type = 'bandpass';
        filter.frequency.value = 1400;
        const g = ctx.createGain();
        g.gain.value = 0.12;
        src.connect(filter).connect(g).connect(ctx.destination);
        src.start(t0);
        if (owned) setTimeout(() => ctx.close?.().catch?.(() => {}), 900);
        return true;
    } catch {
        return false;
    }
}

// ---------------------------------------------------------------------------
// LandmarkActivitySystem
// ---------------------------------------------------------------------------
export class LandmarkActivitySystem {
    /**
     * @param {object} [options]
     * @param {THREE.Scene} [options.scene]          valley scene (props are added to this.group, <= 8 draw calls)
     * @param {object}      [options.game]           OpenWorld3D (can also be passed via attach())
     * @param {(x:number,z:number)=>number} [options.getGroundY]
     * @param {Function}    [options.onToast]
     * @param {object}      [options.positions]      per-activity {x,y,z} overrides
     * @param {object}      [options.storage]        storage shim (defaults to localStorage when present)
     */
    constructor(options = {}) {
        this.scene = options.scene || null;
        this.game = options.game || null;
        this.onToast = options.onToast || null;
        this.getGroundY = options.getGroundY || null;
        this.storage = options.storage || (typeof localStorage !== 'undefined' ? localStorage : null);
        this.positions = options.positions || {};
        this.onActivityComplete = null;

        this.group = new THREE.Group();
        this.group.name = 'LandmarkActivityProps';
        this.realms = {};
        this.elapsed = 0;
        this.worldId = 'valley';

        this.state = {
            beaconOn: false,
            wheelBoost: 0,
            wheelSpin: 0,
            soakingUpper: false,
            soakStartedAt: 0,
            sittingId: null,
            bellRingAt: -99,
            rainOverride: false,
            teruBozuHung: false,
            lastRiceHarvestAt: 0,
            riceHarvested: 0,
            tiedFortunes: 0,
            lastFortune: null,
            lastHerbal: null,
            lastFuda: null,
            lastFilm: false,
            tokyoBinocularsUses: 0
        };
        this.buff = null; // { id, speedMul, until }
        this._cooldowns = new Map();
        this._optic = null;
        this._roast = null;
        this._overlayEls = {};
        this._keyHandlers = [];
        this.emaWishes = this._loadEmaWishes();

        this._handlers = this._createHandlers();
        this.meshes = {};
        if (this.scene) this.attachScene(this.scene);
    }

    // -- wiring -----------------------------------------------------------
    setOnActivityComplete(cb) {
        this.onActivityComplete = typeof cb === 'function' ? cb : null;
        return this;
    }

    attach(game) {
        if (game) this.game = game;
        const g = this.game;
        if (g && !this.onToast) this.onToast = (m, t) => g.onToast?.(m, t);
        const comp = g?.worldComposition;
        for (const sys of [comp?.itomori, comp?.umihara, comp?.zenPond]) {
            if (sys) sys.onActivityComplete = (id, payload) => this._complete(id, payload);
        }
        if (comp?.wisteria) comp.wisteria.onActivityComplete = (id, payload) => this._complete(id, payload);
        for (const [id, realm] of Object.entries(g?.portalHub?.realms || {})) this.bindRealm(id, realm);
        return this;
    }

    attachScene(scene) {
        this.scene = scene;
        if (!this.meshes.solidNE && !this._propsBuilt) this.buildProps();
        if (this.group.parent !== scene) scene.add(this.group);
        return this;
    }

    bindRealm(worldId, realm) {
        if (!realm) return;
        this.realms[worldId] = realm;
        realm.onActivityComplete = (id, payload) => this._complete(id, payload);
        if (typeof realm.setOnEmaWish === 'function') realm.setOnEmaWish((wish) => this._complete('sky_ema', { wish }));
        if (worldId === 'sky_shrine' && typeof realm.setEmaWishes === 'function') realm.setEmaWishes(this.emaWishes);
    }

    _realm(worldId) {
        return this.realms[worldId] || this.game?.portalHub?.realms?.[worldId] || null;
    }

    _toast(msg, type = 'info') {
        const fn = this.onToast || this.game?.onToast;
        if (typeof fn === 'function') fn(msg, type);
    }

    _spot(id) {
        const base = ACTIVITY_BY_ID.get(id);
        if (!base) return null;
        const ov = this.positions[id];
        return ov ? { ...base, ...ov } : base;
    }

    _groundAt(x, z, fallback = 0) {
        try {
            const y = this.getGroundY?.(x, z);
            if (Number.isFinite(y)) return y;
        } catch { /* ignore */ }
        try {
            const y = this.game?.getTerrainHeight?.(x, z);
            if (Number.isFinite(y)) return y;
        } catch { /* ignore */ }
        return fallback;
    }

    _complete(activityId, payload = {}) {
        const stamp = STAMP_FOR_ACTIVITY[activityId] || null;
        const landmarkId = payload.landmarkId || LANDMARK_FOR_ACTIVITY[activityId] || null;
        const data = { ...payload, ...(landmarkId ? { landmarkId } : null), ...(stamp ? { stamp } : null), worldId: this.worldId, at: Date.now() };
        try {
            if (typeof window !== 'undefined') {
                window.dispatchEvent?.(new CustomEvent('teleterm:landmark-activity', { detail: { activityId, payload: data } }));
                if (!payload.remote) {
                    const client = window.multiplayerClient;
                    if (landmarkId && typeof client?.recordPilgrimageActivity === 'function') {
                        client.recordPilgrimageActivity(landmarkId, activityId, {
                            ...(payload.recipe ? { recipeId: payload.recipe } : null),
                            ...(payload.fishId ? { fishId: payload.fishId } : null)
                        });
                    }
                    const evBuilder = SERVER_EVENT_FOR_ACTIVITY[activityId];
                    if (evBuilder && typeof client?.sendLandmarkEvent === 'function') {
                        const ev = evBuilder(payload);
                        if (ev) client.sendLandmarkEvent(ev.eventType, ev.payload);
                    }
                    client?.sendLandmarkActivity?.(activityId, data);
                    window.goshuinchoModal?.recordActivity?.(activityId, data);
                }
            }
        } catch { /* ignore */ }
        if (typeof this.onActivityComplete === 'function') {
            try { this.onActivityComplete(activityId, data); } catch (err) { console.warn('[LandmarkActivities] callback failed:', err); }
        }
        return data;
    }

    /**
     * Handles live multiplayer `landmark_event` broadcasts forwarded by `multiplayer-client.js`.
     */
    handleRemoteEvent(detail) {
        if (!detail || !detail.eventType) return false;
        const myId = typeof window !== 'undefined' ? window.multiplayerClient?.myUserId : null;
        const isSelf = !!(myId && detail.userId && detail.userId === myId);
        const payload = detail.payload || {};

        switch (detail.eventType) {
            case 'aburaya_herbal_brew': {
                if (isSelf) return false;
                const recipeId = payload.recipeId || payload.recipe;
                const recipe = recipeId ? ABURAYA_HERBAL_RECIPES[recipeId] : null;
                this._realm('aburaya_bath')?.setHerbalBath?.(recipe ? recipe.id : null);
                if (recipe) {
                    this.state.lastHerbal = recipe.id;
                    this._toast(lang(`♨ Có khách vừa pha thảo dược ${recipe.nameVi} vào bồn tắm Aburaya!`, `♨ Someone just brewed ${recipe.nameEn} into the Aburaya baths!`), 'info');
                }
                return true;
            }
            case 'itomori_kumihimo': {
                if (isSelf) return false;
                const durationSec = Math.max(3, Math.min(30, (Number(payload.durationMs) || 15000) / 1000));
                this.game?.worldComposition?.itomori?.triggerKatawareShower?.(this.game, durationSec, { remote: true });
                return true;
            }
            case 'ema_wish': {
                const text = sanitizeEmaText(payload.text || '');
                if (!text) return false;
                const author = sanitizeEmaText(payload.author || detail.username || 'Traveler', 24) || 'Traveler';
                const dup = this.emaWishes.some(w => w.text === text && w.author === author && Math.abs((w.at || 0) - (detail.ts || Date.now())) < 10000);
                if (!dup) {
                    this.emaWishes.push({ text, author, at: detail.ts || Date.now() });
                    if (this.emaWishes.length > EMA_MAX_STORED) this.emaWishes.splice(0, this.emaWishes.length - EMA_MAX_STORED);
                    this._realm('sky_shrine')?.addEmaWish?.(text, author);
                }
                return true;
            }
            case 'suzume_tojimari': {
                if (isSelf) return false;
                this._realm('ever_after')?.triggerTojimari?.(this.game, { remote: true });
                return true;
            }
            case 'bath_bell': {
                if (isSelf) return false;
                this._realm('aburaya_bath')?.ringBathhouseBell?.();
                playBronzeChime();
                return true;
            }
            case 'shrine_bell': {
                if (isSelf) return false;
                playBronzeChime([[1046.5, 0.05, 2.2], [1568, 0.03, 1.6], [784, 0.03, 2.4]]);
                return true;
            }
            case 'station_bell': {
                if (isSelf) return false;
                this.game?.worldComposition?.umihara?.summonTwilightTrain?.(this.game, { remote: true });
                return true;
            }
            case 'koi_feed': {
                if (isSelf) return false;
                this.game?.worldComposition?.zenPond?.feedKoi?.(this.game, { remote: true });
                return true;
            }
            default:
                return false;
        }
    }

    _cooldown(id, ms) {
        const t = nowMs();
        if (t < (this._cooldowns.get(id) || 0)) return false;
        this._cooldowns.set(id, t + ms);
        return true;
    }

    // -- buffs ------------------------------------------------------------
    applyBuff(buff, game = this.game) {
        if (!buff) return null;
        this.buff = { id: buff.id, speedMul: buff.speedMul, until: nowMs() + buff.seconds * 1000 };
        try { game?.applyActivityBuff?.({ ...buff }); } catch { /* optional hook */ }
        return this.buff;
    }

    /** Active movement-speed multiplier (1.0 when no buff) — optional hook for the locomotion controller. */
    getSpeedMultiplier() {
        if (!this.buff) return 1;
        if (nowMs() > this.buff.until) { this.buff = null; return 1; }
        return this.buff.speedMul;
    }

    // -- ema wishes -------------------------------------------------------
    _loadEmaWishes() {
        try {
            const raw = this.storage?.getItem?.(EMA_STORAGE_KEY);
            const list = raw ? JSON.parse(raw) : [];
            return Array.isArray(list)
                ? list.filter(w => w && typeof w.text === 'string').slice(-EMA_MAX_STORED)
                    .map(w => ({ text: sanitizeEmaText(w.text), author: sanitizeEmaText(w.author || '', 24) || 'Traveler', at: Number(w.at) || 0 }))
                : [];
        } catch {
            return [];
        }
    }

    setEmaWishes(list) {
        if (!Array.isArray(list)) return;
        this.emaWishes = list.slice(-EMA_MAX_STORED)
            .map(w => ({ text: sanitizeEmaText(w?.text), author: sanitizeEmaText(w?.author || '', 24) || 'Traveler', at: Number(w?.at) || 0 }))
            .filter(w => w.text);
        this._realm('sky_shrine')?.setEmaWishes?.(this.emaWishes);
    }

    submitEmaWish(rawText, game = this.game) {
        const text = sanitizeEmaText(rawText);
        if (!text) return null;
        const author = sanitizeEmaText(
            game?.playerName || (typeof window !== 'undefined' ? (window.multiplayerClient?.username || window.multiplayerClient?.myUsername) : '') || 'Traveler', 24
        ) || 'Traveler';
        const wish = { text, author, at: Date.now() };
        this.emaWishes.push(wish);
        if (this.emaWishes.length > EMA_MAX_STORED) this.emaWishes.splice(0, this.emaWishes.length - EMA_MAX_STORED);
        try { this.storage?.setItem?.(EMA_STORAGE_KEY, JSON.stringify(this.emaWishes)); } catch { /* quota */ }
        this._realm('sky_shrine')?.addEmaWish?.(text, author);
        try { (typeof window !== 'undefined') && window.multiplayerClient?.sendEmaWish?.(wish); } catch { /* optional */ }
        this._complete('sky_ema', { wish });
        return wish;
    }

    // -- prompts ----------------------------------------------------------
    getNearbyPrompt(playerPos, worldId = 'valley', game = this.game) {
        if (!playerPos || this.isBusy()) return null;
        this.worldId = worldId || 'valley';
        let best = null;
        let bestScore = Infinity;
        for (const def of LANDMARK_ACTIVITIES) {
            if (def.owner !== 'manager' || def.worldId !== this.worldId) continue;
            const spot = this._resolveSpot(def);
            if (!spot) continue;
            const dist = Math.hypot(playerPos.x - spot.x, playerPos.z - spot.z);
            if (dist > spot.radius) continue;
            if (Number.isFinite(spot.y) && Number.isFinite(playerPos.y) && spot.dy && Math.abs(playerPos.y - spot.y) > spot.dy) continue;
            const score = dist / spot.radius;
            if (score < bestScore) { bestScore = score; best = spot; }
        }
        return best ? this._makePrompt(best, game) : null;
    }

    actionAt(playerPos, worldId = 'valley', game = this.game) {
        return this.getNearbyPrompt(playerPos, worldId, game);
    }

    _resolveSpot(def) {
        const spot = this._spot(def.id);
        if (!def.memory) return spot;
        const mem = SUZUME_MEMORIES[def.memory];
        return { ...spot, x: mem.x, z: mem.z, ...(this.positions[def.id] || null) };
    }

    _labelFor(spot) {
        const s = this.state;
        switch (spot.id) {
            case 'lighthouse_beacon':
                return s.beaconOn ? lang('Tắt đèn hải đăng', 'Switch Off the Lighthouse Beacon') : lang('Bật đèn hải đăng', 'Light the Lighthouse Beacon');
            case 'aburaya_soak_upper':
                return s.soakingUpper ? lang('Bước lên khỏi bồn gỗ riêng', 'Step out of the private bath') : lang(spot.vi, spot.en);
            case 'sky_teru_bozu':
                return s.teruBozuHung ? lang('Gỡ Teru-Teru Bozu', 'Take down Teru-Teru Bozu') : lang('Treo Teru-Teru Bozu cầu nắng', 'Hang a Teru-Teru Bozu for sunshine');
            case 'fumikiri_film':
                return this._optic?.kind === 'film' ? lang('Rời Góc Phim', 'Leave the Film Spot') : lang(spot.vi, spot.en);
            case 'sky_binoculars':
                return lang('Ống nhòm xu — ngắm Shinjuku', 'Coin Binoculars — Shinjuku Skyline');
            default:
                return lang(spot.vi, spot.en);
        }
    }

    _makePrompt(spot, game) {
        const label = this._labelFor(spot);
        return {
            id: spot.id,
            activityId: spot.id,
            kind: 'landmark_activity',
            key: 'E',
            label,
            text: `[E] ${label}`,
            pos: { x: spot.x, y: Number.isFinite(spot.y) ? spot.y + 1.2 : this._groundAt(spot.x, spot.z) + 1.4, z: spot.z },
            trigger: (g) => this.runActivity(spot.id, g || game || this.game)
        };
    }

    interact(action, game = this.game) {
        const id = typeof action === 'string' ? action : (action?.activityId || action?.id);
        if (!id) return false;
        return this.runActivity(id, game || this.game);
    }

    isBusy() {
        return !!(this._overlayEls.modal && !this._overlayEls.modal.hidden) || !!this._optic || !!this._roast;
    }

    runActivity(id, game = this.game) {
        const handler = this._handlers[id];
        if (!handler) return false;
        this.game = game || this.game;
        if (this._optic && id !== this._optic.activityId && id !== 'fumikiri_film') return false;
        return handler(this.game) !== false;
    }

    // -- activity handlers ------------------------------------------------
    _createHandlers() {
        const sys = (game, key) => {
            const comp = game?.worldComposition;
            return comp?.[key] || null;
        };
        const delegate = (key, method, ...args) => (game) => {
            const target = sys(game, key);
            if (target?.[method]) return target[method](game, ...args);
            this._toast(lang('Hoạt động này chưa sẵn sàng.', 'This activity is not available yet.'), 'warning');
            return false;
        };
        return {
            // Aburaya
            aburaya_fuda: (g) => this._openFuda(g),
            aburaya_herbal: (g) => this._openHerbal(g),
            aburaya_soak_upper: (g) => this._toggleUpperSoak(g),
            aburaya_splash: (g) => this._splashWater(g),
            aburaya_milk: (g) => this._drinkMilk(g),
            aburaya_overlook_rest: (g) => this._sit(g, { id: 'aburaya_overlook_rest', ...this._spot('aburaya_overlook_rest'), yaw: Math.PI, emote: 'Meditate' },
                lang('Chiếu tatami êm — cả đại sảnh hơi nước trải dưới chân bạn.', 'The tatami is soft — the whole steaming hall lies below you.')),
            aburaya_bronze_bell: (g) => this._ringBronzeBell(g),
            aburaya_coal_chute: (g) => this._inspectCoalChute(g),
            // Itomori
            itomori_overlook_bench: delegate('itomori', 'sitAtOverlookBench'),
            itomori_kumihimo: delegate('itomori', 'offerKumihimo'),
            itomori_omikuji: (g) => this._openOmikuji(g),
            itomori_fishing: delegate('itomori', 'castCalderaLine'),
            // Umihara
            enoden_ride: delegate('umihara', 'boardEnoden'),
            sixth_station_bench: delegate('umihara', 'sitOnStationBench'),
            sixth_station_timetable: delegate('umihara', 'readTimetable'),
            sixth_station_bell: delegate('umihara', 'ringStationBell'),
            sixth_station_fishing: delegate('umihara', 'castSeaStationLine'),
            fumikiri_film: (g) => this.toggleFilmCamera(g),
            // Sky shrine
            sky_sunshine: (g) => g?.portalHub?.interact?.({ id: 'sunshine' }),
            sky_ema: (g) => this._openEma(g),
            sky_teru_bozu: (g) => this._toggleTeruBozu(g),
            sky_binoculars: (g) => this.startTokyoBinoculars(g),
            // Suzume
            ever_tojimari: (g) => this._tojimari(g),
            ever_mem_ferris_wheel: (g) => this._memory(g, 'ferris_wheel'),
            ever_mem_school_desk: (g) => this._memory(g, 'school_desk'),
            ever_mem_leaning_lamp: (g) => this._memory(g, 'leaning_lamp'),
            ever_mem_mossy_stairs: (g) => this._memory(g, 'mossy_stairs'),
            ever_star_hill: (g) => this._memory(g, 'star_hill'),
            // Valley
            wisteria_tea: (g) => this._openTanka(g),
            kumorin_shrine: () => this._complete('kumorin_shrine', { event: 'manual' }),
            koi_feed: (g) => this._feedKoi(g),
            waterwheel_boost: (g) => this._boostWaterwheel(g),
            rice_harvest: (g) => this._harvestRice(g),
            lighthouse_beacon: (g) => this.toggleBeacon(g),
            pier_boat_seat: (g) => this._sit(g, { id: 'pier_boat_seat', ...this._spot('pier_boat_seat'), yaw: Math.PI * 0.5, emote: 'Thinking' },
                lang('Con thuyền nhỏ khẽ đung đưa theo sóng, dây neo kẽo kẹt.', 'The little boat rocks on the swell, its mooring rope creaking.')),
            beach_umbrella: (g) => this._sit(g, { id: 'beach_umbrella', ...this._spot('beach_umbrella'), yaw: Math.PI, emote: 'Meditate' },
                lang('Bóng dù sọc râm mát, tiếng sóng ru bạn thư giãn.', 'Cool striped shade and the hush of waves lull you to rest.')),
            chozuya_purify: (g) => this._purify(g),
            suzu_bell: (g) => this._ringSuzu(g),
            campfire_marshmallow: (g) => this._startRoast(g),
            ramen_stall: (g) => this._openStall(g)
        };
    }

    // ---- shared "sit" helper ----
    _sit(game, spec, toastMsg) {
        const g = game || this.game;
        if (!g?.teleportPlayer) { this._toast(toastMsg, 'info'); return false; }
        if (this.state.sittingId === spec.id && g.playerEmote) {
            g.cancelPlayerAction?.();
            this.state.sittingId = null;
            return true;
        }
        g.teleportPlayer(spec.x, spec.z);
        if (g.player) {
            if (Number.isFinite(spec.y)) g.player.position.y = spec.y;
            g.player.rotation.y = spec.yaw ?? 0;
        }
        const ok = g.playPlayerEmote?.(spec.emote || 'Meditate');
        this.state.sittingId = ok === false ? null : spec.id;
        this._toast(toastMsg, 'info');
        this._complete(spec.id, { seated: ok !== false });
        return true;
    }

    // ---- Aburaya ----
    _openFuda(game) {
        const tiers = Object.values(ABURAYA_FUDA_TIERS);
        const pick = (tier) => {
            this.state.lastFuda = tier.id;
            if (tier.buff) this.applyBuff(tier.buff, game);
            this._complete('aburaya_fuda', { tier: tier.id });
            this._toast(lang(`Bạn nhận ${tier.nameVi} — con dấu Aburaya đã được đóng vào Goshuincho!`, `You receive the ${tier.nameEn} — an Aburaya stamp lands in your Goshuincho!`), 'success');
            playBronzeChime([[880, 0.04, 0.9], [1320, 0.025, 0.7]]);
        };
        const opened = this.showModal({
            id: 'aburaya_fuda', theme: 'aburaya', eyebrow: '油屋 · ABURAYA',
            title: lang('Quầy Tiếp Tân — Chọn Thẻ Tắm', 'Reception — Choose a Bath Token'),
            body: lang('Bà quản lý đẩy ba chiếc thẻ gỗ fuda về phía bạn.', 'The attendant slides three wooden fuda tokens across the counter.'),
            options: tiers.map(t => ({
                label: lang(t.nameVi, t.nameEn), sub: lang(t.descVi, t.descEn), glyph: t.kanji,
                onPick: () => pick(t)
            }))
        });
        if (!opened) pick(ABURAYA_FUDA_TIERS.regular); // Node / headless fallback
        return true;
    }

    _openHerbal(game) {
        const recipes = Object.values(ABURAYA_HERBAL_RECIPES);
        const brew = (r) => this.brewHerbalBath(r.id, game);
        const opened = this.showModal({
            id: 'aburaya_herbal', theme: 'aburaya', eyebrow: '釜爺 · KAMAJI',
            title: lang('Tủ Thuốc Kamaji — Pha Thảo Dược', 'Kamaji\u2019s Apothecary — Brew Herbs'),
            body: lang('Sáu cánh tay dài của Kamaji lướt qua các ngăn kéo. Chọn một công thức cho cả hai bồn tắm.', 'Kamaji\u2019s six arms sweep across the drawers. Pick one recipe for both baths.'),
            options: recipes.map(r => ({
                label: lang(r.nameVi, r.nameEn), sub: lang(r.descVi, r.descEn), glyph: r.kanji,
                swatch: '#' + r.shallow.toString(16).padStart(6, '0'), onPick: () => brew(r)
            })),
            footer: [{ label: lang('Nước suối thường', 'Plain spring water'), onPick: () => this.brewHerbalBath(null, game) }]
        });
        if (!opened) brew(ABURAYA_HERBAL_RECIPES.yuzu);
        return true;
    }

    brewHerbalBath(recipeId, game = this.game) {
        const recipe = recipeId ? ABURAYA_HERBAL_RECIPES[recipeId] : null;
        if (recipeId && !recipe) return null;
        const realm = this._realm('aburaya_bath');
        realm?.setHerbalBath?.(recipe ? recipe.id : null);
        this.state.lastHerbal = recipe ? recipe.id : null;
        if (recipe) {
            this.applyBuff(recipe.buff, game);
            this._toast(lang(`♨ Pha ${recipe.nameVi}: tốc độ aura +${Math.round((recipe.buff.speedMul - 1) * 100)}% trong ${recipe.buff.seconds}s`,
                `♨ ${recipe.nameEn} brewed: aura speed +${Math.round((recipe.buff.speedMul - 1) * 100)}% for ${recipe.buff.seconds}s`), 'success');
            this._complete('aburaya_herbal', { recipe: recipe.id, buff: recipe.buff.id });
        } else {
            this._toast(lang('Nước suối trong trở lại.', 'The spring water runs clear again.'), 'info');
        }
        return recipe;
    }

    _toggleUpperSoak(game) {
        const spot = this._spot('aburaya_soak_upper');
        if (this.state.soakingUpper && game?.playerEmote === 'Meditate') {
            this._endUpperSoak(game, true);
            return true;
        }
        this.state.soakingUpper = true;
        this.state.soakStartedAt = nowMs();
        game?.teleportPlayer?.(spot.x, spot.z);
        if (game?.player) { game.player.position.y = spot.y; game.player.rotation.y = 0; }
        game?.playPlayerEmote?.('Meditate');
        this._toast(lang('♨ Bồn gỗ tuyết tùng riêng thơm hương hinoki — thật yên tĩnh.', '♨ The private cedar bath smells of hinoki — wonderfully quiet.'), 'info');
        return true;
    }

    _endUpperSoak(game, announce) {
        const seconds = Math.round((nowMs() - this.state.soakStartedAt) / 1000);
        this.state.soakingUpper = false;
        if (announce) {
            game?.cancelPlayerAction?.();
            game?.teleportPlayer?.(8.05, -1.4);
            if (game?.player) game.player.rotation.y = Math.PI;
            this._toast(lang('Bạn bước lên khỏi bồn, da hồng hào và nhẹ nhõm.', 'You step out, pink-skinned and light.'), 'info');
        }
        this._complete('aburaya_soak', { bath: 'upper_private', seconds, recipe: this.state.lastHerbal });
    }

    _splashWater(game) {
        if (!this._cooldown('aburaya_splash', 900)) return false;
        const spot = this._spot('aburaya_splash');
        game?.playPlayerEmote?.('Stretch');
        this._realm('aburaya_bath')?.splashWater?.(spot.x, spot.z);
        playSplash();
        this._toast(lang('Xối! Nước nóng chảy dọc vai — sạch sẽ trước khi vào bồn.', 'Splash! Hot water runs down your shoulders — clean before the soak.'), 'info');
        this._complete('aburaya_splash', {});
        return true;
    }

    _drinkMilk(game) {
        if (!this._cooldown('aburaya_milk', 1800)) return false;
        game?.playPlayerEmote?.('DrinkCan');
        this._toast(lang('Sữa lạnh trong chai thủy tinh — ngọt dịu, mát đến tận tim. Sau tắm là phải thế này!', 'Ice-cold milk in a glass bottle — sweet and cool to the core. The only proper end to a bath!'), 'success');
        this._complete('aburaya_milk', {});
        return true;
    }

    _ringBronzeBell(game) {
        if (!this._cooldown('aburaya_bronze_bell', 2200)) return false;
        game?.playPlayerEmote?.('Pray');
        this.state.bellRingAt = this.elapsed;
        this._realm('aburaya_bath')?.ringBathhouseBell?.();
        if (!playBronzeChime()) game?.spatialAudioZoneManager?.ringShrineBell?.();
        this._toast(lang('GONG… Tiếng chuông đồng ngân vang khắp nhà tắm, những chiếc đèn lồng khẽ rung.', 'GONG… the bronze bell rolls through the bathhouse; the lanterns tremble.'), 'info');
        this._complete('aburaya_bronze_bell', {});
        return true;
    }

    _inspectCoalChute(game) {
        game?.playPlayerEmote?.('Bow');
        const msgs = [
            lang('Máng than đen nhánh, những bồ hóng nhỏ xíu khẽ chạy trốn khỏi ánh mắt bạn.', 'The coal chute is pitch-black; tiny soot sprites scurry out of your sight.'),
            lang('Một viên kẹo konpeito rơi xuống máng — bồ hóng lập tức vây quanh nó.', 'A konpeito candy tumbles down the chute — the soot sprites swarm it at once.')
        ];
        this._toast(msgs[Math.floor(Math.random() * msgs.length)], 'info');
        this._complete('aburaya_coal_chute', {});
        return true;
    }

    // ---- Omikuji ----
    _openOmikuji(game) {
        const fortune = drawOmikuji();
        this.state.lastFortune = fortune.id;
        const finish = (tied) => {
            if (tied) this.state.tiedFortunes++;
            this._complete('itomori_omikuji', { fortune: fortune.id, tied: !!tied });
            const rack = this.meshes.omikujiRackSlips;
            if (rack && tied) rack.visible = true;
            this._toast(tied
                ? lang('Bạn buộc tờ giấy vào giá — tai ương ở lại với thần linh.', 'You knot the slip onto the rack — the ill luck stays with the kami.')
                : lang('Bạn gấp tờ quẻ cất vào ví may mắn.', 'You fold the fortune into your lucky pouch.'), 'info');
        };
        const lines = [lang(fortune.adviceVi, fortune.adviceEn), lang(fortune.luckyVi, fortune.luckyEn)];
        const opened = this.showModal({
            id: 'itomori_omikuji', theme: 'itomori', eyebrow: '御神籤 · OMIKUJI',
            title: `${fortune.kanji} — ${lang(fortune.vi, fortune.en)}`,
            kanji: fortune.kanji,
            body: lines.join('\n'),
            options: fortune.bad
                ? [{ label: lang('Buộc vào giá (Musubi)', 'Tie it to the rack (Musubi)'), sub: lang('Để thần linh gánh vận rủi', 'Leave the bad luck with the kami'), glyph: '結', onPick: () => finish(true) },
                    { label: lang('Mang theo', 'Keep it'), glyph: '袋', onPick: () => finish(false) }]
                : [{ label: lang('Cất vào ví may mắn', 'Keep in lucky pouch'), glyph: '袋', onPick: () => finish(false) },
                    { label: lang('Buộc lên giá để lan tỏa phúc', 'Tie it up to share the blessing'), glyph: '結', onPick: () => finish(true) }]
        });
        if (!opened) finish(fortune.bad);
        game?.playPlayerEmote?.('Bow');
        return true;
    }

    // ---- Sky shrine ----
    _openEma(game) {
        const render = () => this.emaWishes.slice(-8).reverse();
        const submit = (text) => {
            const wish = this.submitEmaWish(text, game);
            if (!wish) {
                this._toast(lang('Hãy viết điều ước của bạn lên tấm ema.', 'Write your wish on the ema plaque first.'), 'warning');
                return false;
            }
            this._toast(lang('Tấm ema đã được treo lên giá — mong điều ước thành sự thật.', 'Your ema now hangs on the rack — may your wish come true.'), 'success');
            return true;
        };
        const opened = this.showModal({
            id: 'sky_ema', theme: 'sky', wide: true, eyebrow: '絵馬 · EMA',
            title: lang('Giá Ema Đền Tầng Mây', 'Sky Shrine Ema Rack'),
            body: lang(`Viết điều ước (tối đa ${EMA_MAX_LENGTH} ký tự). Những tấm ema khác đang treo bên dưới.`, `Write a wish (up to ${EMA_MAX_LENGTH} characters). Other plaques hang below.`),
            wishes: render(),
            textInput: { max: EMA_MAX_LENGTH, placeholder: lang('Điều ước của bạn…', 'Your wish…') },
            submitLabel: lang('Treo Ema', 'Hang Ema'),
            onSubmit: submit
        });
        if (!opened) {
            // Node/headless: nothing to type; still expose rack state
            return true;
        }
        game?.playPlayerEmote?.('Pray');
        return true;
    }

    _toggleTeruBozu(game) {
        const realm = this._realm('sky_shrine');
        const hung = !this.state.teruBozuHung;
        this.state.teruBozuHung = hung;
        realm?.setTeruBozu?.(hung);
        this._toast(hung
            ? lang('Bạn treo ba chú Teru-Teru Bozu dưới mái đền — cầu cho trời hửng nắng.', 'You hang three Teru-Teru Bozu charms under the shrine eaves — wishing for clear skies.')
            : lang('Bạn nhẹ nhàng gỡ các chú Teru-Teru Bozu xuống.', 'You gently take the Teru-Teru Bozu charms down.'), 'info');
        this._complete('sky_teru_bozu', { hung });
        return true;
    }

    startTokyoBinoculars(game = this.game) {
        if (this._optic?.kind === 'binoculars') { this.closeOptic(); return true; }
        this.state.tokyoBinocularsUses++;
        const spot = this._spot('sky_binoculars');
        const y = (this._realm('sky_shrine')?.getWalkableHeight?.(spot.x, spot.z) ?? 0) + 1.6;
        const tower = { x: -36, y: 62, z: -126 }; // NTT Docomo Yoyogi clock tower (matches weathering-realm skyline)
        const dx = tower.x - spot.x, dz = tower.z - spot.z;
        this._startOptic(game, {
            kind: 'binoculars', activityId: 'sky_binoculars',
            eye: { x: spot.x, y, z: spot.z },
            yaw: Math.atan2(dx, -dz), pitch: Math.atan2(tower.y - y, Math.hypot(dx, dz)) * 0.8,
            fov: 32, fovMin: 6, fovMax: 52, yawRange: 0.9, pitchRange: [-0.18, 0.55],
            label: lang('Ống nhòm — Tháp đồng hồ NTT Docomo · Shinjuku', 'Binoculars — NTT Docomo Clock Tower · Shinjuku')
        });
        this._complete('sky_binoculars', { uses: this.state.tokyoBinocularsUses });
        return true;
    }

    // ---- Suzume ----
    _tojimari(game) {
        const realm = this._realm('ever_after');
        if (!this._cooldown('ever_tojimari', 4000)) return false;
        if (realm?.triggerTojimari) return realm.triggerTojimari(game);
        this._complete('ever_tojimari', {});
        return true;
    }

    _memory(game, key) {
        const mem = SUZUME_MEMORIES[key];
        if (!mem) return false;
        this._sit(game, { id: `ever_mem_${key}`, x: mem.x, y: undefined, z: mem.z, yaw: mem.yaw, emote: mem.emote }, lang(mem.vi, mem.en));
        this._realm('ever_after')?.whisperMemory?.(key);
        this._complete(key === 'star_hill' ? 'ever_star_hill' : `ever_mem_${key}`, { memory: key });
        return true;
    }

    // ---- Wisteria ----
    _openTanka(game) {
        let index = Math.floor(Math.random() * TANKA_POEMS.length);
        const wist = game?.worldComposition?.wisteria || null;
        const poemNode = () => TANKA_POEMS[index];
        const finish = () => {
            this._complete('wisteria_tea', { poem: poemNode().id, rain: !!wist?.isRaining });
            this._toast(lang('Trà nóng ấm bàn tay, mưa rơi khẽ trên mái hiên — một khoảnh khắc Kotonoha.', 'Hot tea warms your hands, rain whispers on the eaves — a Kotonoha moment.'), 'success');
        };
        const opened = this.showModal({
            id: 'wisteria_tea', theme: 'wisteria', wide: true, eyebrow: '言の葉 · GARDEN OF WORDS',
            title: lang('Trà Nóng & Thơ Tanka', 'Hot Tea & Tanka'),
            steam: true,
            poem: poemNode(),
            options: [
                { label: lang('Bài thơ khác', 'Another poem'), glyph: '歌', keepOpen: true, onPick: (refresh) => { index = (index + 1) % TANKA_POEMS.length; refresh({ poem: poemNode() }); } },
                { label: lang('Bật/tắt mưa phùn dưới mái hiên', 'Toggle drizzle at the pavilion'), glyph: '雨', keepOpen: true,
                    onPick: () => { this.togglePavilionRain(game); } },
                { label: lang('Nhấp ngụm trà & kết thúc', 'Sip the tea & finish'), glyph: '茶', onPick: finish }
            ]
        });
        if (!opened) finish();
        game?.playPlayerEmote?.('Coffee');
        return true;
    }

    togglePavilionRain(game = this.game) {
        const wist = game?.worldComposition?.wisteria;
        let on;
        if (wist?.togglePavilionRain) on = wist.togglePavilionRain();
        else { this.state.rainOverride = !this.state.rainOverride; on = this.state.rainOverride; }
        this.state.rainOverride = !!on;
        this._toast(on ? lang('Mưa phùn nhẹ bắt đầu rơi quanh chòi trà.', 'A gentle drizzle begins around the tea pavilion.')
            : lang('Mưa tạnh, mái hiên nhỏ giọt cuối cùng.', 'The rain fades, the eaves drip their last.'), 'info');
        return on;
    }

    // ---- Everyday valley ----
    _feedKoi(game) {
        const zen = game?.worldComposition?.zenPond;
        if (!this._cooldown('koi_feed', 2200)) return false;
        game?.playPlayerEmote?.('Stretch');
        if (zen?.feedKoi) zen.feedKoi(game);
        this._toast(lang('Những viên thức ăn chìm xuống — đàn koi bơi tới quẫy nước!', 'Food pellets sink — the koi swarm in with a swirl of water!'), 'success');
        this._complete('koi_feed', {});
        return true;
    }

    _boostWaterwheel(game) {
        if (!this._cooldown('waterwheel_boost', 1500)) return false;
        this.state.wheelBoost = Math.min(1, this.state.wheelBoost + 0.6);
        game?.playPlayerEmote?.('Stretch');
        this._toast(lang('Guồng nước quay nhanh hơn — mương dẫn nước chảy xiết về ruộng bậc thang.', 'The waterwheel spins faster — irrigation rushes toward the terraced paddies.'), 'info');
        this._complete('waterwheel_boost', { boost: this.state.wheelBoost });
        return true;
    }

    _harvestRice(game) {
        const t = nowMs();
        if (t - this.state.lastRiceHarvestAt < 20000) {
            this._toast(lang('Lúa còn xanh — hãy quay lại sau ít phút.', 'The rice is still green — come back in a little while.'), 'info');
            return false;
        }
        this.state.lastRiceHarvestAt = t;
        const bonus = this.state.wheelBoost > 0.2 ? 2 : 1; // irrigated paddies give a better yield
        this.state.riceHarvested += 3 * bonus;
        game?.playPlayerEmote?.('Stretch');
        this._toast(lang(`Gặt xong! +${3 * bonus} bó lúa vàng${bonus > 1 ? ' (ruộng được tưới đầy đủ!)' : ''}.`, `Harvested! +${3 * bonus} golden rice bundles${bonus > 1 ? ' (well-irrigated paddies!)' : ''}.`), 'success');
        this._complete('rice_harvest', { bundles: 3 * bonus, total: this.state.riceHarvested });
        return true;
    }

    toggleBeacon(game = this.game) {
        this.state.beaconOn = !this.state.beaconOn;
        game?.playPlayerEmote?.('Stretch');
        this._toast(this.state.beaconOn
            ? lang('Ngọn đèn hải đăng bừng sáng — chùm sáng quét qua mặt biển.', 'The lighthouse beacon blazes — its beam sweeps the sea.')
            : lang('Đèn hải đăng đã tắt.', 'The lighthouse beacon goes dark.'), 'info');
        this._complete('lighthouse_beacon', { on: this.state.beaconOn });
        return true;
    }

    _purify(game) {
        if (!this._cooldown('chozuya_purify', 2200)) return false;
        game?.playPlayerEmote?.('Bow');
        playSplash();
        this._toast(lang('Múc nước bằng gáo hishaku: tay trái, tay phải, súc miệng — tâm trí trong sạch.', 'Ladle in hand: left, right, rinse the mouth — mind and body purified.'), 'info');
        this._complete('chozuya_purify', {});
        return true;
    }

    _ringSuzu(game) {
        if (!this._cooldown('suzu_bell', 1800)) return false;
        game?.playPlayerEmote?.('Pray');
        if (!playBronzeChime([[1046.5, 0.05, 2.2], [1568, 0.03, 1.6], [2093, 0.018, 1.1], [784, 0.03, 2.6]])) game?.spatialAudioZoneManager?.ringShrineBell?.();
        this._toast(lang('Leng keng — chuông Suzu đánh thức thần linh, hãy cúi chào hai lần, vỗ tay hai lần.', 'Ring-a-ling — the Suzu wakes the kami. Bow twice, clap twice.'), 'info');
        this._complete('suzu_bell', {});
        return true;
    }

    _openStall(game) {
        const dishes = [
            { id: 'ramen', glyph: '麺', vi: 'Tô Ramen Shoyu nóng', en: 'Hot Shoyu Ramen', subVi: 'Nước dùng đậm đà, trứng ajitama, hành lá.', subEn: 'Rich broth, ajitama egg, spring onion.' },
            { id: 'matcha', glyph: '茶', vi: 'Matcha nóng & Wagashi', en: 'Hot Matcha & Wagashi', subVi: 'Trà xanh đánh bọt kèm bánh ngọt theo mùa.', subEn: 'Whisked green tea with a seasonal sweet.' }
        ];
        const serve = (d) => {
            game?.playPlayerEmote?.('Coffee');
            this._toast(lang(`Itadakimasu! ${d.vi} thật ấm bụng.`, `Itadakimasu! The ${d.en} warms you through.`), 'success');
            this._complete('ramen_stall', { dish: d.id });
        };
        const opened = this.showModal({
            id: 'ramen_stall', theme: 'valley', eyebrow: '屋台 · YATAI',
            title: lang('Quầy Ramen & Matcha', 'Ramen & Matcha Stall'),
            body: lang('Ông chủ quầy cười: "Hôm nay gió lạnh, ăn gì cho ấm nào?"', 'The stallkeeper grins: "Chilly wind today — what will warm you up?"'),
            options: dishes.map(d => ({ label: lang(d.vi, d.en), sub: lang(d.subVi, d.subEn), glyph: d.glyph, onPick: () => serve(d) }))
        });
        if (!opened) serve(dishes[0]);
        return true;
    }

    // ---- Marshmallow roasting timing mini-game ----
    _startRoast(game) {
        if (this._roast) return false;
        this._roast = { progress: 0, speed: 0.34 + Math.random() * 0.08, game, done: false };
        game?.playPlayerEmote?.('Chatting');
        this._showRoastUi();
        this._toast(lang('Giữ que kẹo gần lửa… rút ra khi vàng ươm!', 'Hold the stick near the flames… pull it out when golden!'), 'info');
        return true;
    }

    stopRoast(takeOut = true) {
        const r = this._roast;
        if (!r) return null;
        this._roast = null;
        this._hideRoastUi();
        if (!takeOut) return null;
        const result = evaluateRoast(r.progress);
        const msg = {
            raw: lang('Kẹo vẫn còn trắng và lạnh — hãy kiên nhẫn hơn.', 'Still pale and cold — be more patient.'),
            toasty: lang('Hơi nâu một chút, khá ngon!', 'Lightly toasted — pretty tasty!'),
            golden: lang('Vàng ươm hoàn hảo! Ngọt, giòn bên ngoài, tan chảy bên trong.', 'Perfectly golden! Crisp outside, molten inside.'),
            burnt: lang('Cháy đen như than! Bồ hóng cũng chê…', 'Charred to coal! Even soot sprites would refuse it…')
        }[result];
        this._toast(msg, result === 'golden' ? 'success' : 'info');
        this._complete('campfire_marshmallow', { result, progress: Math.round(r.progress * 100) / 100 });
        return result;
    }

    // ---- Optics / cinematic camera ----
    toggleFilmCamera(game = this.game) {
        if (this._optic?.kind === 'film') { this.closeOptic(); return true; }
        const spot = this._spot('fumikiri_film');
        const gy = this._groundAt(spot.x, spot.z, 0.2);
        this._startOptic(game, {
            kind: 'film', activityId: 'fumikiri_film',
            eye: { x: spot.x, y: gy + 0.42, z: spot.z + 2.2 },
            lookAt: { x: 34.0, y: gy + 1.7, z: 55.2 },
            fov: 31, label: lang('Góc Phim Kamakura — Đường ray Enoden', 'Kamakura Film Spot — Enoden Fumikiri')
        });
        this.state.lastFilm = true;
        this._complete('fumikiri_film', { on: true });
        return true;
    }

    _startOptic(game, cfg) {
        const camera = game?.camera;
        if (this._optic) this.closeOptic();
        this._optic = {
            ...cfg, game, yawOffset: 0, pitchOffset: 0,
            baseFov: camera?.fov ?? 60, baseNear: camera?.near ?? 0.1,
            curFov: cfg.fov, t: 0
        };
        if (camera) {
            camera.near = 0.05;
            camera.fov = cfg.fov;
            camera.updateProjectionMatrix?.();
        }
        if (game) game.isCinematicCamera = true;
        game?.clearPlayerInput?.();
        this._showOpticUi();
        this._applyOpticCamera(0);
    }

    closeOptic() {
        const o = this._optic;
        if (!o) return;
        this._optic = null;
        const camera = o.game?.camera;
        if (camera) {
            camera.fov = o.baseFov;
            camera.near = o.baseNear;
            camera.updateProjectionMatrix?.();
        }
        if (o.game) {
            o.game.isCinematicCamera = false;
            o.game.updateCamera?.(0);
        }
        this._hideOpticUi();
        if (o.kind === 'film') this.state.lastFilm = false;
    }

    _applyOpticCamera(dt) {
        const o = this._optic;
        const camera = o?.game?.camera;
        if (!o || !camera) return;
        o.t += dt;
        const e = o.eye;
        if (o.kind === 'film') {
            // very slow handheld dolly + breathing sway
            const sway = Math.sin(o.t * 0.7) * 0.05;
            camera.position.set(e.x + o.t * 0.04 + sway, e.y + Math.sin(o.t * 1.3) * 0.012, e.z);
            camera.lookAt(o.lookAt.x, o.lookAt.y, o.lookAt.z);
        } else {
            const yaw = o.yaw + o.yawOffset;
            const pitch = o.pitch + o.pitchOffset;
            camera.position.set(e.x, e.y, e.z);
            camera.lookAt(
                e.x + Math.sin(yaw) * Math.cos(pitch) * 100,
                e.y + Math.sin(pitch) * 100,
                e.z - Math.cos(yaw) * Math.cos(pitch) * 100
            );
        }
        if (camera.fov !== o.curFov) {
            camera.fov = o.curFov;
            camera.updateProjectionMatrix?.();
        }
    }

    // -- overlays (browser only) -------------------------------------------
    /**
     * Opens the polished emerald/cream/gold modal. Returns false in Node/headless so callers can run
     * their deterministic fallback.
     */
    showModal(cfg) {
        if (!hasDom()) return false;
        ensureStyles();
        this.closeModal();
        this.game?.clearPlayerInput?.();
        const previousFocus = document.activeElement;
        const root = h('div', { id: 'landmark-activity-overlay', class: 'cyber-modal-overlay landmark-activity-overlay', role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': 'lma-title' });
        const card = h('div', { class: 'lma-card' + (cfg.wide ? ' lma-wide' : '') });
        root.dataset.theme = cfg.theme || 'valley';
        root.append(card);

        const body = { current: cfg };
        const render = (patch = null) => {
            if (patch) body.current = { ...body.current, ...patch };
            const c = body.current;
            card.replaceChildren();
            card.append(h('span', { class: 'lma-eyebrow', text: c.eyebrow || '' }));
            if (c.kanji) card.append(h('div', { class: 'lma-kanji', 'aria-hidden': 'true', text: c.kanji }));
            card.append(h('h2', { id: 'lma-title', class: 'lma-title', text: c.title || '' }));
            if (c.steam) card.append(h('div', { class: 'lma-steam', 'aria-hidden': 'true', text: '♨' }));
            if (c.poem) {
                card.append(
                    h('p', { class: 'lma-jp', lang: 'ja', text: c.poem.jp }),
                    h('p', { class: 'lma-body', text: lang(c.poem.vi, c.poem.en) }),
                    h('p', { class: 'lma-eyebrow', text: `— ${c.poem.author}` })
                );
            }
            if (c.body) card.append(...String(c.body).split('\n').map(line => h('p', { class: 'lma-body', text: line })));
            if (c.wishes) {
                const ul = h('ul', { class: 'lma-wishes', 'aria-label': lang('Danh sách ema', 'Ema plaques') });
                if (!c.wishes.length) ul.append(h('li', { text: lang('Chưa có điều ước nào — hãy là người đầu tiên.', 'No wishes yet — be the first.') }));
                for (const w of c.wishes) ul.append(h('li', null, h('b', { text: `${w.author}: ` }), w.text));
                card.append(ul);
            }
            let textarea = null;
            if (c.textInput) {
                textarea = h('textarea', { class: 'lma-text', maxlength: c.textInput.max, placeholder: c.textInput.placeholder, 'aria-label': c.textInput.placeholder });
                const counter = h('div', { class: 'lma-count', text: `0 / ${c.textInput.max}` });
                textarea.addEventListener('input', () => {
                    if (textarea.value.length > c.textInput.max) textarea.value = Array.from(textarea.value).slice(0, c.textInput.max).join('');
                    counter.textContent = `${textarea.value.length} / ${c.textInput.max}`;
                });
                card.append(textarea, counter);
            }
            if (c.options?.length) {
                const ul = h('ul', { class: 'lma-list' });
                for (const opt of c.options) {
                    const btn = h('button', { type: 'button', class: 'lma-btn' },
                        opt.swatch ? h('span', { class: 'lma-swatch', style: `background:${opt.swatch}`, 'aria-hidden': 'true' }) : null,
                        h('span', { style: 'flex:1' }, opt.label, opt.sub ? h('small', { text: opt.sub }) : null),
                        opt.glyph ? h('span', { 'aria-hidden': 'true', style: 'font-size:22px;color:#e8c872', text: opt.glyph }) : null);
                    btn.addEventListener('click', () => {
                        opt.onPick?.(render);
                        if (!opt.keepOpen) this.closeModal();
                    });
                    ul.append(h('li', null, btn));
                }
                card.append(ul);
            }
            if (c.onSubmit) {
                const send = h('button', { type: 'button', class: 'lma-btn lma-primary', text: c.submitLabel || 'OK' });
                send.addEventListener('click', () => {
                    if (c.onSubmit(textarea ? textarea.value : '')) this.closeModal();
                });
                card.append(send);
            }
            for (const f of c.footer || []) {
                const fb = h('button', { type: 'button', class: 'lma-btn', text: f.label });
                fb.addEventListener('click', () => { f.onPick?.(); this.closeModal(); });
                card.append(fb);
            }
            const close = h('button', { type: 'button', class: 'lma-btn', style: 'margin-top:8px;justify-content:center', text: lang('Đóng (Esc)', 'Close (Esc)') });
            close.addEventListener('click', () => this.closeModal());
            card.append(close);
        };
        render();

        const onKey = (e) => {
            if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.closeModal(); return; }
            if (e.key === 'Tab') {
                const f = [...card.querySelectorAll('button,textarea')];
                if (!f.length) return;
                const first = f[0], last = f[f.length - 1];
                if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
                else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
            }
            e.stopPropagation();
        };
        root.addEventListener('keydown', onKey);
        root.addEventListener('click', (e) => { if (e.target === root) this.closeModal(); });
        document.body.append(root);
        this._overlayEls.modal = root;
        this._overlayEls.previousFocus = previousFocus;
        (card.querySelector('textarea') || card.querySelector('.lma-btn'))?.focus?.({ preventScroll: true });
        return true;
    }

    closeModal() {
        const root = this._overlayEls.modal;
        if (!root) return;
        root.remove();
        this._overlayEls.modal = null;
        const prev = this._overlayEls.previousFocus;
        this._overlayEls.previousFocus = null;
        (this.game?.canvas || prev)?.focus?.({ preventScroll: true });
    }

    _showOpticUi() {
        if (!hasDom() || !this._optic) return;
        ensureStyles();
        this._hideOpticUi();
        const o = this._optic;
        const root = h('div', { id: 'landmark-optic-overlay', class: 'cyber-modal-overlay landmark-optic-overlay', role: 'dialog', 'aria-label': o.label });
        root.dataset.kind = o.kind;
        const ui = h('div', { class: 'lma-optic-ui' });
        if (o.kind !== 'film') {
            const slider = h('input', { type: 'range', min: o.fovMin, max: o.fovMax, step: 0.5, value: o.curFov, 'aria-label': lang('Độ phóng đại', 'Zoom') });
            slider.addEventListener('input', () => { o.curFov = clamp(Number(slider.value), o.fovMin, o.fovMax); });
            ui.append(h('label', null, lang('Phóng', 'Zoom'), slider));
            let drag = null;
            root.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; root.setPointerCapture?.(e.pointerId); });
            root.addEventListener('pointermove', (e) => {
                if (!drag) return;
                const k = (o.curFov / 60) * 0.0042;
                o.yawOffset = clamp(o.yawOffset + (e.clientX - drag.x) * k, -o.yawRange, o.yawRange);
                o.pitchOffset = clamp(o.pitchOffset - (e.clientY - drag.y) * k, o.pitchRange[0] - o.pitch, o.pitchRange[1] - o.pitch);
                drag = { x: e.clientX, y: e.clientY };
            });
            root.addEventListener('pointerup', () => { drag = null; });
            root.addEventListener('wheel', (e) => {
                e.preventDefault();
                o.curFov = clamp(o.curFov + Math.sign(e.deltaY) * 2, o.fovMin, o.fovMax);
                slider.value = o.curFov;
            }, { passive: false });
        }
        const exit = h('button', { type: 'button', class: 'lma-btn lma-primary', style: 'width:auto;padding:10px 22px', text: lang('Thoát (Esc)', 'Leave (Esc)') });
        exit.addEventListener('click', () => this.closeOptic());
        ui.append(exit);
        root.append(h('div', { class: 'lma-optic-label', text: o.label }), ui);
        document.body.append(root);
        this._overlayEls.optic = root;
        this._bindKey('optic', (e) => {
            if (e.key === 'Escape' || e.key.toLowerCase() === 'e') { e.preventDefault(); e.stopPropagation(); this.closeOptic(); return; }
            if (o.kind === 'film') return;
            const step = (o.curFov / 60) * 0.05;
            if (e.key === 'ArrowLeft') o.yawOffset = clamp(o.yawOffset - step, -o.yawRange, o.yawRange);
            else if (e.key === 'ArrowRight') o.yawOffset = clamp(o.yawOffset + step, -o.yawRange, o.yawRange);
            else if (e.key === 'ArrowUp') o.pitchOffset = clamp(o.pitchOffset + step, o.pitchRange[0] - o.pitch, o.pitchRange[1] - o.pitch);
            else if (e.key === 'ArrowDown') o.pitchOffset = clamp(o.pitchOffset - step, o.pitchRange[0] - o.pitch, o.pitchRange[1] - o.pitch);
            else if (e.key === '+' || e.key === '=') o.curFov = clamp(o.curFov - 2, o.fovMin, o.fovMax);
            else if (e.key === '-') o.curFov = clamp(o.curFov + 2, o.fovMin, o.fovMax);
        });
        exit.focus?.({ preventScroll: true });
    }

    _hideOpticUi() {
        this._overlayEls.optic?.remove();
        this._overlayEls.optic = null;
        this._unbindKey('optic');
    }

    _showRoastUi() {
        if (!hasDom() || !this._roast) return;
        ensureStyles();
        this._hideRoastUi();
        const marker = h('div', { class: 'lma-marker' });
        const zone = h('div', { class: 'lma-zone', style: `left:${(0.56 / 1.25) * 100}%;width:${((0.86 - 0.56) / 1.25) * 100}%` });
        const bar = h('div', { class: 'lma-bar', role: 'progressbar', 'aria-label': lang('Độ chín của kẹo', 'Marshmallow doneness') }, zone, marker);
        const take = h('button', { type: 'button', class: 'lma-btn lma-primary', text: lang('Rút ra (E / Space)', 'Pull out (E / Space)') });
        take.addEventListener('click', () => this.stopRoast(true));
        const cancel = h('button', { type: 'button', class: 'lma-btn', style: 'margin-top:8px;justify-content:center', text: lang('Bỏ qua (Esc)', 'Cancel (Esc)') });
        cancel.addEventListener('click', () => this.stopRoast(false));
        const root = h('div', { id: 'landmark-roast-overlay', class: 'cyber-modal-overlay landmark-roast-overlay', role: 'group', 'aria-label': lang('Nướng kẹo marshmallow', 'Marshmallow roasting') },
            h('div', { class: 'lma-roast' },
                h('span', { class: 'lma-eyebrow', text: lang('Vàng ươm = hoàn hảo', 'Golden = perfect') }),
                bar, take, cancel));
        document.body.append(root);
        this._overlayEls.roast = root;
        this._overlayEls.roastMarker = marker;
        this._bindKey('roast', (e) => {
            const k = e.key.toLowerCase();
            if (k === 'e' || k === ' ' || k === 'enter') { e.preventDefault(); e.stopPropagation(); this.stopRoast(true); }
            else if (k === 'escape') { e.preventDefault(); e.stopPropagation(); this.stopRoast(false); }
        });
        take.focus?.({ preventScroll: true });
    }

    _hideRoastUi() {
        this._overlayEls.roast?.remove();
        this._overlayEls.roast = null;
        this._overlayEls.roastMarker = null;
        this._unbindKey('roast');
    }

    _bindKey(name, fn) {
        this._unbindKey(name);
        if (typeof window === 'undefined' || !window.addEventListener) return;
        window.addEventListener('keydown', fn, true);
        this._keyHandlers.push({ name, fn });
    }

    _unbindKey(name) {
        if (typeof window === 'undefined' || !window.removeEventListener) return;
        this._keyHandlers = this._keyHandlers.filter(entry => {
            if (entry.name !== name) return true;
            window.removeEventListener('keydown', entry.fn, true);
            return false;
        });
    }

    // -- visual props ------------------------------------------------------
    /**
     * Builds <= 8 draw calls (actual: 7):
     *  1 LandmarkProps_NorthEast (Omikuji rack + box)         static
     *  2 LandmarkProps_Village   (Chōzuya, Suzu bell, ramen stall, marshmallow stick, waterwheel frame) static
     *  3 LandmarkProps_Coast     (lighthouse tower, beach umbrella + lounger, mooring posts) static
     *  4 LandmarkBoat            (anchored fishing boat, bobbing)
     *  5 LandmarkWaterwheel      (rotating paddle wheel)
     *  6 LandmarkBeaconBeam      (additive rotating lighthouse beam)
     *  7 LandmarkTiedFortunes    (paper slips tied on the rack, appear after tying)
     */
    buildProps() {
        if (this._propsBuilt) return this.group;
        this._propsBuilt = true;
        const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0.04 });
        this._materials = [mat];
        const gy = (x, z, fb = 0) => this._groundAt(x, z, fb);

        // 1. Omikuji rack + fortune box near the Itomori rim
        const om = this._spot('itomori_omikuji');
        const ne = new PropBatch();
        const ox = om.x, oy = om.y, oz = om.z;
        for (const side of [-1.1, 1.1]) ne.box(0.12, 1.9, 0.12, 0x5a3a22, ox + side, oy + 0.95, oz);
        ne.box(2.5, 0.1, 0.16, 0x6b4428, ox, oy + 1.9, oz);
        for (const ry of [1.05, 1.4, 1.7]) ne.box(2.2, 0.035, 0.05, 0x7a5232, ox, oy + ry, oz);
        ne.box(2.7, 0.06, 0.4, 0x3a2615, ox, oy + 2.0, oz); // little roof
        // permanent sample slips already tied by earlier visitors
        for (let i = 0; i < 9; i++) {
            const rx = ox - 0.95 + (i % 5) * 0.46;
            const ry = [1.05, 1.4, 1.7][i % 3];
            ne.box(0.06, 0.26, 0.012, 0xf3ead3, rx, oy + ry - 0.14, oz + 0.04 + (i % 2) * 0.01);
        }
        // omikuji box (hexagonal wooden box) on a stand
        ne.box(0.9, 0.08, 0.7, 0x4a2d1a, ox + 2.1, oy + 0.78, oz - 0.5);
        for (const sx of [-0.35, 0.35]) for (const sz of [-0.25, 0.25]) ne.box(0.07, 0.75, 0.07, 0x4a2d1a, ox + 2.1 + sx, oy + 0.38, oz - 0.5 + sz);
        ne.cyl(0.2, 0.22, 0.46, 0xb8341f, ox + 2.1, oy + 1.05, oz - 0.5, 6);
        ne.cyl(0.215, 0.215, 0.05, 0xe0b34a, ox + 2.1, oy + 1.3, oz - 0.5, 6);
        this.meshes.solidNE = ne.finish('LandmarkProps_NorthEast', mat, { castShadow: true });

        // 2. Village cluster
        const v = new PropBatch();
        const ch = this._spot('chozuya_purify');
        const cgy = gy(ch.x, ch.z);
        v.cyl(0.52, 0.58, 0.18, 0x6f726d, ch.x, cgy + 0.09, ch.z, 12);
        v.cyl(0.42, 0.46, 0.34, 0x858a84, ch.x, cgy + 0.35, ch.z, 12);
        v.cyl(0.34, 0.34, 0.03, 0x4d8f93, ch.x, cgy + 0.53, ch.z, 12); // water
        for (const [px, pz] of [[-0.55, -0.55], [0.55, -0.55], [-0.55, 0.55], [0.55, 0.55]]) v.box(0.08, 1.7, 0.08, 0x6b4428, ch.x + px, cgy + 0.85, ch.z + pz);
        v.box(1.5, 0.08, 1.5, 0x3a2a20, ch.x, cgy + 1.74, ch.z);
        v.box(1.3, 0.07, 1.3, 0x4b3524, ch.x, cgy + 1.86, ch.z, Math.PI / 4);
        v.cyl(0.025, 0.025, 0.5, 0xc79a52, ch.x - 0.5, cgy + 0.62, ch.z + 0.1, 6, 0, Math.PI / 2); // bamboo spout
        v.cyl(0.04, 0.04, 0.62, 0x8e6542, ch.x + 0.12, cgy + 0.60, ch.z + 0.38, 6, Math.PI / 2, 0, 0.3); // hishaku
        v.cyl(0.075, 0.075, 0.08, 0x8e6542, ch.x + 0.12, cgy + 0.60, ch.z + 0.68, 8);

        const sz = this._spot('suzu_bell');
        const sgy = gy(sz.x, sz.z);
        for (const sx of [-0.85, 0.85]) v.cyl(0.09, 0.11, 2.8, 0xb8341f, sz.x + sx, sgy + 1.4, sz.z, 8);
        v.box(2.3, 0.14, 0.2, 0xb8341f, sz.x, sgy + 2.7, sz.z);
        v.box(2.5, 0.08, 0.26, 0x1f1b18, sz.x, sgy + 2.84, sz.z);
        v.sphere(0.15, 0xd9b45a, sz.x, sgy + 2.05, sz.z + 0.02);
        v.cyl(0.03, 0.03, 0.62, 0xf3ead3, sz.x, sgy + 2.34, sz.z, 6); // rope upper
        v.cyl(0.03, 0.03, 1.3, 0xb8341f, sz.x, sgy + 1.35, sz.z + 0.1, 6); // red-white twisted cord
        v.cyl(0.026, 0.026, 1.3, 0xf3ead3, sz.x + 0.05, sgy + 1.35, sz.z + 0.1, 6);

        const rs = this._spot('ramen_stall');
        const rgy = gy(rs.x, rs.z);
        v.box(2.0, 0.9, 0.8, 0x6b4428, rs.x, rgy + 0.45, rs.z);
        v.box(2.1, 0.06, 0.9, 0xc79a52, rs.x, rgy + 0.93, rs.z);
        for (const sx of [-0.95, 0.95]) v.box(0.07, 2.1, 0.07, 0x4a2d1a, rs.x + sx, rgy + 1.05, rs.z - 0.3);
        v.box(2.3, 0.07, 1.2, 0x2c4a3a, rs.x, rgy + 2.1, rs.z - 0.1, 0, -0.18); // awning
        v.box(1.6, 0.5, 0.03, 0xb8341f, rs.x, rgy + 1.8, rs.z + 0.38); // noren
        v.box(0.5, 0.5, 0.03, 0xf3ead3, rs.x, rgy + 1.8, rs.z + 0.4);
        v.cyl(0.14, 0.1, 0.1, 0xf3ead3, rs.x - 0.45, rgy + 1.02, rs.z + 0.1, 10);
        v.cyl(0.12, 0.12, 0.02, 0xd98a2b, rs.x - 0.45, rgy + 1.07, rs.z + 0.1, 10);
        v.cyl(0.14, 0.1, 0.1, 0x3b5a46, rs.x + 0.35, rgy + 1.02, rs.z + 0.1, 10);
        v.cyl(0.115, 0.115, 0.02, 0x8fcf5a, rs.x + 0.35, rgy + 1.07, rs.z + 0.1, 10);
        v.sphere(0.17, 0xd7392b, rs.x + 0.8, rgy + 1.55, rs.z + 0.25); // chochin lantern

        const mm = this._spot('campfire_marshmallow');
        const mgy = gy(mm.x, mm.z);
        v.cyl(0.012, 0.012, 1.25, 0x7a5232, mm.x + 0.55, mgy + 0.52, mm.z + 0.25, 5, 0.9, 0.35);
        v.cyl(0.05, 0.05, 0.09, 0xfaf6ee, mm.x + 0.97, mgy + 0.82, mm.z + 0.43, 8, 0.9, 0.35);
        v.cyl(0.18, 0.2, 0.34, 0x6b4428, mm.x - 0.4, mgy + 0.17, mm.z - 0.6, 8); // stump seat

        const ww = this._spot('waterwheel_boost');
        const wgy = gy(ww.x - 1.2, ww.z, 0);
        for (const sx of [-0.55, 0.55]) {
            v.box(0.12, 1.5, 0.12, 0x6b4428, ww.x - 1.2 + sx, wgy + 0.75, ww.z - 0.38, 0, 0, sx > 0 ? -0.18 : 0.18);
            v.box(0.12, 1.5, 0.12, 0x6b4428, ww.x - 1.2 + sx, wgy + 0.75, ww.z + 0.38, 0, 0, sx > 0 ? -0.18 : 0.18);
        }
        v.cyl(0.05, 0.05, 1.4, 0x3a2a20, ww.x - 1.2, wgy + 1.2, ww.z, 8, 0, Math.PI / 2);
        v.box(0.5, 0.45, 0.4, 0x6b4428, ww.x - 0.6, wgy + 0.25, ww.z + 1.0); // crank box
        this.meshes.solidVillage = v.finish('LandmarkProps_Village', mat, { castShadow: true });
        this._waterwheelPivot = new THREE.Vector3(ww.x - 1.2, wgy + 1.2, ww.z);

        // 3. Coastal cluster
        const co = new PropBatch();
        const lh = this._spot('lighthouse_beacon');
        const lgy = gy(lh.x, lh.z, 3);
        co.cyl(2.3, 2.6, 0.9, 0x6f726d, lh.x, lgy + 0.45, lh.z, 14);
        const bands = [0xf3ead3, 0xc43a2a, 0xf3ead3, 0xc43a2a, 0xf3ead3];
        bands.forEach((c, i) => co.cyl(1.35 - i * 0.09, 1.45 - i * 0.09, 1.95, c, lh.x, lgy + 1.8 + i * 1.95, lh.z, 14));
        co.cyl(1.55, 1.2, 0.2, 0x2c2e30, lh.x, lgy + 11.6, lh.z, 14);
        co.cyl(0.88, 0.88, 1.2, 0xbfe6f0, lh.x, lgy + 12.3, lh.z, 12);
        co.cyl(1.05, 1.05, 0.12, 0x2c2e30, lh.x, lgy + 13.0, lh.z, 12);
        co.add(new THREE.ConeGeometry(1.15, 0.9, 12), 0xc43a2a, lh.x, lgy + 13.5, lh.z);
        this._beaconLampPos = new THREE.Vector3(lh.x, lgy + 12.3, lh.z);

        const um = this._spot('beach_umbrella');
        const ugy = gy(um.x, um.z, 0.12);
        co.cyl(0.035, 0.04, 2.3, 0xe9e2d0, um.x, ugy + 1.15, um.z, 6);
        for (let i = 0; i < 8; i++) {
            const wedge = new THREE.ConeGeometry(1.35, 0.42, 1, 1, true, (i / 8) * Math.PI * 2, (Math.PI * 2) / 8);
            wedge.translate(0, 0.21, 0);
            co.add(wedge, i % 2 ? 0xf3ead3 : 0xd7392b, um.x, ugy + 2.18, um.z);
        }
        co.sphere(0.05, 0xe8c872, um.x, ugy + 2.62, um.z);
        co.box(0.8, 0.07, 1.9, 0x3a8a96, um.x + 0.55, ugy + 0.22, um.z + 0.2, 0.3);
        co.box(0.78, 0.05, 0.7, 0xf3ead3, um.x + 0.55, ugy + 0.45, um.z - 0.75, 0.3, -0.5);
        co.box(0.8, 0.06, 1.0, 0xe8c872, um.x + 0.55, ugy + 0.27, um.z + 0.45, 0.3);
        const boat = this._spot('pier_boat_seat');
        for (const bz of [-1.3, 1.3]) co.cyl(0.07, 0.07, 1.0, 0x4a2d1a, boat.x + 2.5, -0.05, boat.z + bz, 6);
        this.meshes.solidCoast = co.finish('LandmarkProps_Coast', mat, { castShadow: true });

        // 4. Boat (animated — weathered timber hull, oak gunwale rails, cross-thwart benches & bow bollard)
        const bt = new PropBatch();
        bt.box(1.24, 0.11, 2.72, 0x3b6772, 0, 0.055, 0);
        for (const s of [-1, 1]) {
            bt.box(0.09, 0.48, 2.64, 0xe2dac6, s * 0.63, 0.29, 0, 0, 0, s * 0.14);
            bt.box(0.11, 0.06, 2.72, 0x5d3d24, s * 0.66, 0.54, 0, 0, 0, s * 0.05);
            bt.box(0.05, 0.05, 2.66, 0xc24833, s * 0.68, 0.43, 0, 0, 0, s * 0.10);
        }
        bt.add(new THREE.ConeGeometry(0.65, 1.05, 4), 0xe2dac6, 0, 0.30, -1.78, Math.PI / 2, Math.PI / 4);
        bt.box(1.24, 0.44, 0.10, 0x6f4b2c, 0, 0.30, 1.32);
        bt.box(1.28, 0.07, 0.12, 0x52341c, 0, 0.53, 1.32);
        bt.box(1.12, 0.06, 0.38, 0x8a613d, 0, 0.40, -0.58);
        bt.box(1.18, 0.06, 0.42, 0x8a613d, 0, 0.41, 0.22);
        bt.box(1.14, 0.06, 0.34, 0x7b5432, 0, 0.40, 0.96);
        bt.box(0.055, 0.055, 1.75, 0x633f24, 0.50, 0.48, 0.35, 0.28);
        bt.cyl(0.055, 0.065, 0.24, 0x4b2e19, 0, 0.54, -1.26, 8);
        bt.sphere(0.075, 0xffd27a, 0, 0.70, -1.26);
        this.meshes.boat = bt.finish('LandmarkBoat', mat, { castShadow: true });
        if (this.meshes.boat) {
            this.meshes.boat.matrixAutoUpdate = true;
            this._boatBase = { x: boat.x + 3.0, z: boat.z, y: -0.14, yaw: 0.2 };
            this.meshes.boat.position.set(this._boatBase.x, this._boatBase.y, this._boatBase.z);
            this.meshes.boat.rotation.y = this._boatBase.yaw;
        }

        // 5. Waterwheel paddle wheel (rotates about +X axis)
        const wb = new PropBatch();
        wb.add(new THREE.TorusGeometry(0.85, 0.045, 6, 20), 0x6b4428, 0, 0, 0, 0, Math.PI / 2);
        for (let i = 0; i < 8; i++) {
            const a = (i / 8) * Math.PI * 2;
            wb.box(0.55, 0.24, 0.05, 0x8e6542, 0, Math.sin(a) * 0.85, Math.cos(a) * 0.85, 0, -a, 0);
            if (i < 4) wb.box(0.06, 0.06, 1.66, 0x6b4428, 0, 0, 0, 0, a, 0);
        }
        this.meshes.wheel = wb.finish('LandmarkWaterwheel', mat, { castShadow: true });
        if (this.meshes.wheel && this._waterwheelPivot) {
            this.meshes.wheel.matrixAutoUpdate = true;
            this.meshes.wheel.position.copy(this._waterwheelPivot);
        }

        // 6. Lighthouse beam (additive, rotating)
        const beamGeo = new THREE.ConeGeometry(2.4, 46, 16, 1, true);
        beamGeo.translate(0, -23, 0);
        beamGeo.rotateZ(Math.PI / 2);
        this._beamMat = new THREE.MeshBasicMaterial({ color: 0xfff1b8, transparent: true, opacity: 0.0, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
        this.meshes.beam = new THREE.Mesh(beamGeo, this._beamMat);
        this.meshes.beam.name = 'LandmarkBeaconBeam';
        this.meshes.beam.visible = false;
        this.meshes.beam.frustumCulled = false;
        if (this._beaconLampPos) this.meshes.beam.position.copy(this._beaconLampPos);

        // 7. Tied fortune slips (extra paper after the player ties one)
        const slips = new PropBatch();
        for (let i = 0; i < 6; i++) slips.box(0.06, 0.28, 0.012, i % 2 ? 0xf3ead3 : 0xe8c872, ox - 0.9 + i * 0.36, oy + 1.2, oz - 0.05);
        this.meshes.omikujiRackSlips = slips.finish('LandmarkTiedFortunes', mat);
        if (this.meshes.omikujiRackSlips) this.meshes.omikujiRackSlips.visible = false;

        this._materials.push(this._beamMat);
        for (const m of Object.values(this.meshes)) if (m && m.isObject3D) this.group.add(m);
        return this.group;
    }

    get drawCallCount() {
        let n = 0;
        this.group.traverse(o => { if (o.isMesh) n++; });
        return n;
    }

    // -- per-frame -------------------------------------------------------
    update(delta, playerPos = null, worldId = 'valley', game = this.game) {
        const dt = clamp(delta || 0, 0, 0.1);
        this.elapsed += dt;
        this.worldId = worldId || 'valley';
        if (game && !this.game) this.game = game;
        const s = this.state;

        if (this._optic) this._applyOpticCamera(dt);

        if (this._roast) {
            const r = this._roast;
            r.progress += dt * r.speed;
            if (this._overlayEls.roastMarker) {
                this._overlayEls.roastMarker.style.left = `${clamp(r.progress / 1.25, 0, 1) * 100}%`;
            }
            if (r.progress > 1.25 && !r.done) { r.done = true; this.stopRoast(true); }
            if (playerPos && Math.hypot(playerPos.x - this._spot('campfire_marshmallow').x, playerPos.z - this._spot('campfire_marshmallow').z) > 6) this.stopRoast(false);
        }

        if (this.buff && nowMs() > this.buff.until) {
            this._toast(lang('Hiệu ứng thảo dược đã tan.', 'The herbal glow fades.'), 'info');
            this.buff = null;
        }

        if (s.soakingUpper && game && game.playerEmote !== 'Meditate') {
            this._endUpperSoak(game, false);
        }
        if (s.sittingId && game && !game.playerEmote && !game.isSitting) s.sittingId = null;

        if (this.worldId !== 'valley' || !this._propsBuilt) return;

        // waterwheel
        s.wheelBoost = Math.max(0, s.wheelBoost - dt * 0.05);
        s.wheelSpin += dt * (0.5 + s.wheelBoost * 3.0);
        if (this.meshes.wheel) this.meshes.wheel.rotation.x = s.wheelSpin;

        // boat bob
        if (this.meshes.boat && this._boatBase) {
            const b = this._boatBase;
            this.meshes.boat.position.y = b.y + Math.sin(this.elapsed * 1.3) * 0.05;
            this.meshes.boat.rotation.z = Math.sin(this.elapsed * 0.9) * 0.035;
            this.meshes.boat.rotation.x = Math.cos(this.elapsed * 1.1) * 0.02;
            this.meshes.boat.rotation.y = b.yaw + Math.sin(this.elapsed * 0.35) * 0.05;
        }

        // lighthouse beam
        if (this.meshes.beam) {
            const target = s.beaconOn ? 0.14 : 0;
            this._beamMat.opacity += (target - this._beamMat.opacity) * Math.min(1, dt * 2.5);
            this.meshes.beam.visible = this._beamMat.opacity > 0.004;
            this.meshes.beam.rotation.y = this.elapsed * 0.9;
        }

        // tied-fortune slips on the rack follow `tiedFortunes`
        if (this.meshes.omikujiRackSlips) this.meshes.omikujiRackSlips.visible = s.tiedFortunes > 0;
    }

    dispose() {
        this.closeModal();
        this.closeOptic();
        this.stopRoast(false);
        this.group.removeFromParent?.();
        this.group.traverse(o => {
            if (o.isMesh) {
                o.geometry?.dispose?.();
            }
        });
        for (const m of this._materials || []) m.dispose?.();
    }
}

export default LandmarkActivitySystem;
