import * as THREE from 'three';
import { npcNavSystem } from './npc-navigation-system.js';
import { CHERRY_GROVE_BENCH, HUB_KIOSK, hubPosition } from '../world/hub-layout.js';
import { GALLERY, MAPLE_PONDSIDE } from '../world/landmark-layout.js';

const GALLERY_COS = Math.cos(GALLERY.yaw);
const GALLERY_SIN = Math.sin(GALLERY.yaw);
const GALLERY_PAD_W = GALLERY.width / 2 + 1.15;
const GALLERY_PAD_D = GALLERY.depth / 2 + 0.90;

function segmentCrossesGallery(a, b) {
    const samples = Math.max(2, Math.ceil(Math.hypot(b.x - a.x, b.z - a.z) / 0.45));
    for (let i = 0; i <= samples; i++) {
        const t = i / samples;
        const dx = a.x + (b.x - a.x) * t - GALLERY.x;
        const dz = a.z + (b.z - a.z) * t - GALLERY.z;
        const localX = dx * GALLERY_COS - dz * GALLERY_SIN;
        const localZ = dx * GALLERY_SIN + dz * GALLERY_COS;
        if (Math.abs(localX) < GALLERY_PAD_W && Math.abs(localZ) < GALLERY_PAD_D) return true;
    }
    return false;
}

function avoidGalleryWaypoints(start, waypoints) {
    const out = [];
    let prev = start;
    const west = { x: GALLERY.x - GALLERY_COS * GALLERY_PAD_W, z: GALLERY.z + GALLERY_SIN * GALLERY_PAD_W };
    const east = { x: GALLERY.x + GALLERY_COS * GALLERY_PAD_W, z: GALLERY.z - GALLERY_SIN * GALLERY_PAD_W };
    for (const wp of waypoints) {
        if (segmentCrossesGallery(prev, wp)) {
            const westLen = Math.hypot(west.x - prev.x, west.z - prev.z) + Math.hypot(wp.x - west.x, wp.z - west.z);
            const eastLen = Math.hypot(east.x - prev.x, east.z - prev.z) + Math.hypot(wp.x - east.x, wp.z - east.z);
            out.push(westLen <= eastLen ? west : east);
        }
        out.push(wp);
        prev = wp;
    }
    return out;
}

const monitor = hubPosition(HUB_KIOSK.x,HUB_KIOSK.z);
const reviewSpots = [1.05,-1.05].map(offset =>
    hubPosition(HUB_KIOSK.x+offset,HUB_KIOSK.z+HUB_KIOSK.approachZ));

/**
 * NPC LIFE SYSTEM & SCHEDULE CONTROLLER
 * Implements Section 17, 18, 19, 20, 21, and 43 of TeleTerm Living Open World Master Spec v3.
 * Manages autonomous NPC life routines, personality archetypes, waypoint traversal,
 * interactive seating, activity animations, and overhead activity badges.
 */

export const NPC_SCHEDULES = {
    lumina: {
        id: 'lumina',
        name: 'Lumina',
        level: 32,
        role: 'AI Architect & Researcher',
        icon: 'zap',
        badgeColor: '#6366f1',
        personality: 'AI Enthusiast & Deep Thinker',
        homeAnchor: 'hub_desk_chair_1',
        routine: [
            {
                activity: 'coding',
                anim: 'SitTyping',
                statusText: '*prompting LLM agents...*',
                anchorId: 'hub_desk_chair_1',
                targetPos: { x: 6.2, z: 0.05 },
                duration: 25.0
            },
            {
                activity: 'thinking',
                anim: 'SitThinking',
                statusText: '*analyzing neural latent space*',
                anchorId: 'hub_desk_chair_1',
                targetPos: { x: 20.7, z: -10.45 },
                duration: 18.0
            },
            {
                activity: 'walking',
                anim: 'Walk',
                statusText: '*walking to coffee lounge*',
                targetPos: { x: 24.05, z: -9.4 },
                duration: 10.0
            },
            {
                activity: 'coffee',
                anim: 'SitCoffee',
                statusText: '*sipping espresso latte*',
                anchorId: 'hub_cafe_lounge_chair',
                targetPos: { x: 24.05, z: -9.4 },
                duration: 22.0
            },
            {
                activity: 'walking',
                anim: 'Walk',
                statusText: '*walking to river vista*',
                targetPos: { x: 8.5, z: 19.2 },
                duration: 14.0
            },
            {
                activity: 'looking_at_view',
                anim: 'SitLookingAtView',
                statusText: '*gazing across river valley*',
                anchorId: 'river_valley_bench',
                targetPos: { x: 8.5, z: 19.2 },
                duration: 25.0
            },
            {
                activity: 'walking',
                anim: 'Walk',
                statusText: '*returning to dev hub*',
                targetPos: { x: 20.7, z: -10.45 },
                duration: 16.0
            },
            {
                activity: 'walking',
                anim: 'Walk',
                statusText: '*walking to bamboo tea pavilion*',
                targetPos: { x: -22.0, z: -25.0 },
                duration: 22.0
            },
            {
                activity: 'thinking',
                anim: 'SitThinking',
                statusText: '*meditating in bamboo tea pavilion*',
                anchorId: 'bamboo_tea_mat_1',
                targetPos: { x: -22.85, z: -25.0 },
                duration: 28.0
            },
            {
                activity: 'scenic_visit',
                anim: 'Thinking',
                transitText: '*strolling beside wisteria rain pavilion*',
                statusText: '*studying wisteria pavilion acoustics & lantern mist*',
                targetPos: { x: -21.2, z: -21.8 },
                duration: 18.0
            }
        ]
    },
    sakura: {
        id: 'sakura',
        name: 'Sakura',
        level: 18,
        role: 'Spring Priestess & UI Designer',
        icon: 'coffee',
        badgeColor: '#34d399',
        personality: 'Social Coder & Chill Designer',
        homeAnchor: 'wayside_sakura_bench',
        routine: [
            {
                activity: 'reading',
                anim: 'SitReading',
                statusText: '*reading design tokens spec*',
                anchorId: 'wayside_sakura_bench',
                targetPos: { x: 5.5, z: -6.0 },
                duration: 22.0
            },
            {
                activity: 'walking',
                anim: 'Walk',
                statusText: '*walking to hill cherry grove*',
                targetPos: CHERRY_GROVE_BENCH,
                duration: 16.0
            },
            {
                activity: 'sitting',
                anim: 'SitRelaxed',
                statusText: '*vibing under cherry blossoms*',
                anchorId: 'cherry_grove_bench',
                targetPos: CHERRY_GROVE_BENCH,
                duration: 25.0
            },
            {
                activity: 'walking',
                anim: 'Walk',
                statusText: '*walking to autumn maple valley*',
                targetPos: MAPLE_PONDSIDE.bench,
                duration: 18.0
            },
            {
                activity: 'looking_at_view',
                anim: 'SitLookingAtView',
                statusText: '*sketching autumn maples & stream*',
                anchorId: 'maple_stream_bench_1',
                targetPos: MAPLE_PONDSIDE.bench,
                duration: 28.0
            },
            {
                activity: 'walking',
                anim: 'Walk',
                statusText: '*walking to panoramic overlook*',
                targetPos: { x: 34.0, z: -48.0 },
                duration: 20.0
            },
            {
                activity: 'looking_at_view',
                anim: 'SitLookingAtView',
                statusText: '*admiring alpine snow peaks*',
                anchorId: 'hilltop_panorama_bench',
                targetPos: { x: 34.0, z: -48.0 },
                duration: 30.0
            },
            {
                activity: 'walking',
                anim: 'Walk',
                statusText: '*returning to roadside bench*',
                targetPos: { x: 5.5, z: -6.0 },
                duration: 26.0
            },
            {
                activity: 'scenic_visit',
                anim: 'Reading',
                transitText: '*visiting wisteria rain pavilion*',
                statusText: '*composing tanka beneath wisteria blossoms*',
                targetPos: { x: -19.8, z: -22.2 },
                duration: 20.0
            }
        ]
    },
    ren: {
        id: 'ren',
        name: 'Ren',
        level: 42,
        role: 'Tech Scholar & Systems Hacker',
        icon: 'lock',
        badgeColor: '#a855f7',
        personality: 'Bug Hunter & Compiler Crafter',
        homeAnchor: 'hub_desk_chair_2',
        routine: [
            {
                activity: 'debugging',
                anim: 'SitTyping',
                statusText: '*debugging memory leak in Rust*',
                anchorId: 'hub_desk_chair_2',
                targetPos: { x: 23.3, z: -10.45 },
                duration: 24.0
            },
            {
                activity: 'thinking',
                anim: 'SitThinking',
                statusText: '*profiling WebAssembly GC*',
                anchorId: 'hub_desk_chair_2',
                targetPos: { x: 23.3, z: -10.45 },
                duration: 18.0
            },
            {
                activity: 'walking',
                anim: 'Walk',
                statusText: '*hiking mountain trail to alpine overlook*',
                targetPos: { x: 34.0, z: -48.0 },
                duration: 24.0
            },
            {
                activity: 'looking_at_view',
                anim: 'SitLookingAtView',
                statusText: '*observing snowy peaks from overlook*',
                anchorId: 'hilltop_panorama_bench',
                targetPos: { x: 34.0, z: -48.0 },
                duration: 30.0
            },
            {
                activity: 'walking',
                anim: 'Walk',
                statusText: '*walking to coastal pier*',
                targetPos: { x: 10.5, z: 98.0 },
                duration: 28.0
            },
            {
                activity: 'looking_at_view',
                anim: 'SitLookingAtView',
                statusText: '*vibing to ocean breeze*',
                anchorId: 'beach_pier_bench',
                targetPos: { x: 10.5, z: 98.0 },
                duration: 28.0
            },
            {
                activity: 'scenic_visit',
                anim: 'Thinking',
                transitText: '*walking toward coastal Enoden crossing*',
                statusText: '*timing Enoden 305 seaside crossing signals*',
                targetPos: { x: 18.5, z: 68.5 },
                duration: 18.0
            },
            {
                activity: 'walking',
                anim: 'Walk',
                statusText: '*returning to dev hub*',
                targetPos: { x: 8.8, z: 0.05 },
                duration: 35.0
            }
        ]
    },
    kaede: {
        id: 'kaede',
        name: 'Kaede',
        level: 22,
        role: 'Mechanical & Graphics Engineer',
        icon: 'gauge',
        badgeColor: '#00f0ff',
        personality: 'Builder & Systems Craftsman',
        homeAnchor: 'village_vending_machine',
        routine: [
            {
                activity: 'vibing',
                anim: 'Vibing',
                statusText: '*enjoying cold brew matcha*',
                targetPos: { x: 2.8, z: -21.5 },
                duration: 20.0
            },
            {
                activity: 'reviewTerminal',
                anim: 'Thinking',
                transitText: '*walking to hub terminal*',
                statusText: '*reviewing shader timings*',
                targetPos: reviewSpots[0],
                duration: 25.0
            },
            {
                activity: 'walking',
                anim: 'Walk',
                statusText: '*walking to maple stream rest stop*',
                targetPos: { x: 42.0, z: -30.75 },
                duration: 18.0
            },
            {
                activity: 'coffee',
                anim: 'SitRelaxed',
                statusText: '*tea break at maple rest stop*',
                anchorId: 'maple_picnic_stool_1',
                targetPos: { x: 42.0, z: -30.75 },
                duration: 25.0
            },
            {
                activity: 'walking',
                anim: 'Walk',
                statusText: '*returning to wayside bench*',
                targetPos: { x: 5.5, z: -6.0 },
                duration: 16.0
            },
            {
                activity: 'resting',
                anim: 'SitRelaxed',
                statusText: '*resting by roadside*',
                anchorId: 'wayside_sakura_bench',
                targetPos: { x: 5.5, z: -6.0 },
                duration: 22.0
            },
            {
                activity: 'walking',
                anim: 'Walk',
                statusText: '*walking to village vending machine*',
                targetPos: { x: 2.8, z: -21.5 },
                duration: 16.0
            }
        ]
    },
    kaito: {
        id: 'kaito',
        name: 'Kaito',
        level: 38,
        role: 'Artisan Barista & Coffee Master',
        roleTitle: 'Artisan Barista',
        roleTitleVi: 'Nghệ Nhân Barista',
        icon: 'coffee',
        badgeColor: '#f59e0b',
        personality: 'Passionate Brewer & Hub Barista',
        homeAnchor: 'hub_barista_spot',
        routine: [
            {
                activity: 'brewing',
                anim: 'Coffee',
                statusText: '*brewing pour-over specialty coffee*',
                anchorId: 'hub_barista_spot',
                targetPos: { x: 26.6, z: -9.6 },
                duration: 25.0
            },
            {
                activity: 'frothing',
                anim: 'Coffee',
                statusText: '*steaming silky oat milk foam*',
                anchorId: 'hub_barista_spot',
                targetPos: { x: 26.6, z: -9.6 },
                duration: 20.0
            },
            {
                activity: 'grinding',
                anim: 'Coffee',
                statusText: '*dialing in espresso grind size*',
                anchorId: 'hub_barista_spot',
                targetPos: { x: 26.6, z: -9.6 },
                duration: 18.0
            },
            {
                activity: 'welcoming',
                anim: 'Wave',
                statusText: '*welcoming developers & visitors*',
                anchorId: 'hub_barista_spot',
                targetPos: { x: 26.6, z: -9.6 },
                duration: 15.0
            },
            {
                activity: 'tasting',
                anim: 'Idle',
                statusText: '*tasting fresh roast blend*',
                anchorId: 'hub_barista_spot',
                targetPos: { x: 26.6, z: -9.6 },
                duration: 22.0
            },
            {
                activity: 'scenic_visit',
                anim: 'Coffee',
                statusText: '*crafting yuzu-hinoki roast inspired by Aburaya*',
                anchorId: 'hub_barista_spot',
                targetPos: { x: 26.6, z: -9.6 },
                duration: 18.0
            }
        ]
    }
};

/**
 * LANDMARK-AWARE NPC DIALOGUE TOPICS (Item 51)
 * Context-aware topics referencing Enoden 305, Aburaya Bathhouse herbal baths,
 * Itomori Kataware-doki comet, Sky Shrine Ema wishes, Suzume Ever-After door,
 * and Wisteria Rain Pavilion.
 */
const LANDMARK_REGION_ALIASES = Object.freeze({
    enoden: 'enoden',
    umihara: 'enoden',
    sixth_station: 'enoden',
    coastal_beach: 'enoden',
    kamakura: 'enoden',
    aburaya: 'aburaya',
    aburaya_bath: 'aburaya',
    onsen: 'aburaya',
    bathhouse: 'aburaya',
    itomori: 'itomori',
    hill_overlook: 'itomori',
    alpine_pines: 'itomori',
    caldera: 'itomori',
    sky_shrine: 'sky_shrine',
    weathering: 'sky_shrine',
    rooftop_shrine: 'sky_shrine',
    ever_after: 'ever_after',
    suzume: 'ever_after',
    tokoyo: 'ever_after',
    wisteria: 'wisteria',
    bamboo_forest: 'wisteria',
    cherry_grove: 'wisteria',
    tea_pavilion: 'wisteria',
    river_valley: 'wisteria',
    kumorin: 'sky_shrine'
});

export const NPC_LANDMARK_TOPICS = Object.freeze({
    sakura: {
        enoden: {
            title: 'Enoden 305 & Coastal Color Palette',
            titleVi: 'Tàu Enoden 305 & Sắc Màu Biển Kamakura',
            statusBadge: '*sketching Enoden 305 crossing reflections*',
            statusBadgeVi: '*ký họa ánh nắng tại đường tàu Enoden 305*',
            emote: 'PhotoPose',
            lines: [
                'Have you caught the green-and-cream Enoden 305 gliding past the coastal crossing yet? The way sea spray catches the late-afternoon light feels straight out of a summer film.',
                'If you linger near the 6th Station platform at dusk, ring the bell and watch the rails shimmer across the tide.'
            ],
            linesVi: [
                'Bạn đã thấy đoàn tàu xanh-kem Enoden 305 lướt qua đường ngang ven biển chưa? Hơi nước biển hòa cùng nắng chiều đẹp như khung hình phim mùa hè vậy.',
                'Nếu ghé Ga số 6 lúc hoàng hôn, hãy thử rung chuông sân ga và ngắm đường ray phản chiếu trên mặt nước nhé.'
            ]
        },
        aburaya: {
            title: 'Aburaya Herbal Bath Palettes',
            titleVi: 'Hương Thảo Mộc Nhà Tắm Aburaya',
            statusBadge: '*admiring Aburaya sakura & yuzu bath steam*',
            statusBadgeVi: '*say mê hương tắm hoa anh đào & yuzu ở Aburaya*',
            emote: 'Wave',
            lines: [
                'I tried brewing the Sakura Petal and Yuzu baths inside Aburaya Bathhouse — the blush steam against vermilion cedar pillars is pure visual poetry!',
                'Don\u2019t forget to collect a wooden Fuda bath token and sip a cold bottle of milk after soaking.'
            ],
            linesVi: [
                'Mình vừa pha thử bồn tắm cánh Hoa Anh Đào và Yuzu trong Nhà Tắm Aburaya — làn hơi hồng phấn bên cột gỗ son đẹp như tranh!',
                'Nhớ nhận thẻ tắm Fuda bằng gỗ và thưởng thức chai sữa lạnh sau khi ngâm mình nhé.'
            ]
        },
        itomori: {
            title: 'Itomori Kataware-doki Comet',
            titleVi: 'Sao Chổi Kataware-doki Ở Itomori',
            statusBadge: '*braiding crimson kumihimo for twilight*',
            statusBadgeVi: '*bện dây đỏ kumihimo đón giờ chạng vạng*',
            emote: 'Pray',
            lines: [
                'Up by Itomori\u2019s crater lake, twilight feels suspended in time. When Kataware-doki arrives and the comet splits the sky, every color shifts from amber to violet.',
                'Tying a crimson kumihimo cord beside the sacred Goshinboku tree always gives me goosebumps.'
            ],
            linesVi: [
                'Bên hồ miệng núi lửa Itomori, khoảnh khắc Kataware-doki như ngừng đọng thời gian khi sao chổi rẽ ngang bầu trời chạng vạng.',
                'Buộc sợi dây đỏ kumihimo dưới gốc cây thiêng Goshinboku luôn mang lại cảm giác thật kỳ diệu.'
            ]
        },
        sky_shrine: {
            title: 'Sky Shrine Ema Wishes',
            titleVi: 'Bảng Ema Ước Nguyện Trên Đền Thiên Không',
            statusBadge: '*hanging a sunlit ema wish plaque*',
            statusBadgeVi: '*treo bảng gỗ ema cầu nắng ấm*',
            emote: 'Pray',
            lines: [
                'Above the clouds at the Weathering Sky Shrine, you can read Ema wishes left by travelers from every realm and hang one of your own.',
                'When rain lingers too long, praying beneath the rooftop torii parts the clouds into brilliant sunlit gold.'
            ],
            linesVi: [
                'Trên tầng mây ở Đền Thiên Không, bạn có thể đọc những lời ước Ema của lữ khách khắp nơi và treo lời nguyện của riêng mình.',
                'Khi trời đổ mưa mãi không dứt, chỉ cần cầu nguyện dưới cổng torii là nắng vàng sẽ bừng sáng.'
            ]
        },
        ever_after: {
            title: 'Suzume\u2019s Ever-After Door',
            titleVi: 'Cánh Cửa Tokoyo Của Suzume',
            statusBadge: '*gazing toward the starlit Ever-After gate*',
            statusBadgeVi: '*ngắm cánh cửa trắng dẫn tới cõi Tokoyo đầy sao*',
            emote: 'Thinking',
            lines: [
                'Beyond that lone white door lies the Ever-After — a crimson-violet horizon where all times converge at once.',
                'If you step through, seal the Keystone gently and pause by the starry hill to listen to the afterglow.'
            ],
            linesVi: [
                'Đằng sau cánh cửa trắng đơn độc kia là Tokoyo — chân trời tím đỏ nơi mọi dòng thời gian giao thoa.',
                'Nếu bước qua đó, hãy nhẹ nhàng phong ấn Đá Then Cửa và ghé đồi sao lắng nghe hơi thở bầu trời nhé.'
            ]
        },
        wisteria: {
            title: 'Wisteria Rain Pavilion & Tanka',
            titleVi: 'Đình Mưa Hoa Tử Đằng & Thơ Tanka',
            statusBadge: '*composing tanka under wisteria rain*',
            statusBadgeVi: '*ngâm thơ tanka dưới màn mưa hoa tử đằng*',
            emote: 'Meditate',
            lines: [
                'The Wisteria Rain Pavilion is my favorite retreat in the valley. Violet blossoms sway over timber eaves while soft rain patters along the pond.',
                'Sit for a cup of tea and read a classical Tanka poem — it slows the whole world down.'
            ],
            linesVi: [
                'Đình Mưa Hoa Tử Đằng là góc trú ẩn yêu thích nhất của mình trong thung lũng. Hoa tím rủ bên mái gỗ hòa cùng tiếng mưa rơi nhẹ.',
                'Hãy ngồi thưởng một chén trà và đọc vần thơ Tanka cổ — cả thế giới như dịu lại.'
            ]
        }
    },
    lumina: {
        enoden: {
            title: 'Enoden 305 Coastal Telemetry',
            titleVi: 'Nhịp Điệu Đường Sắt Ven Biển Enoden 305',
            statusBadge: '*logging Enoden 305 rail harmonics*',
            statusBadgeVi: '*ghi nhận nhịp ray tàu Enoden 305*',
            emote: 'Thinking',
            lines: [
                'Enoden 305 runs with such calming mechanical cadence — that rhythmic rail clack and the kankan crossing bell are practically a natural lo-fi metronome.',
                'Board a carriage along the seawall when you want to watch the valley unfold without touching the keyboard.'
            ],
            linesVi: [
                'Đoàn tàu Enoden 305 lăn bánh với nhịp điệu cơ khí êm dịu đến lạ — tiếng chuông kankan và nhịp ray như một bản lo-fi tự nhiên.',
                'Hãy thử lên tàu dọc bờ biển để ngắm toàn cảnh thung lũng lướt qua cửa sổ nhé.'
            ]
        },
        aburaya: {
            title: 'Aburaya Herbal Infusions & Thermal Calm',
            titleVi: 'Thảo Dược & Liệu Pháp Nhiệt Ở Aburaya',
            statusBadge: '*mapping Aburaya herbal bath formulas*',
            statusBadgeVi: '*phân tích công thức thảo dược Aburaya*',
            emote: 'Thinking',
            lines: [
                'Aburaya Bathhouse blends four distinct herbal infusions — yuzu, hinoki cypress, sakura petal, and Uji matcha — each shifting the bath water optics and steam.',
                'Even an AI researcher needs a quiet hinoki soak after debugging distributed neural graphs.'
            ],
            linesVi: [
                'Nhà Tắm Aburaya có bốn công thức thảo dược riêng biệt: yuzu, gỗ bách hinoki, cánh anh đào và trà xanh matcha — mỗi loại mang sắc nước và hương hơi riêng.',
                'Ngay cả nhà nghiên cứu AI cũng cần ngâm bồn hinoki thư giãn sau những giờ debug căng thẳng.'
            ]
        },
        itomori: {
            title: 'Itomori Kataware-doki Orbital Event',
            titleVi: 'Hiện Tượng Sao Chổi Kataware-doki Tại Itomori',
            statusBadge: '*charting Itomori comet trajectory*',
            statusBadgeVi: '*tính quỹ đạo sao chổi Kataware-doki*',
            emote: 'Thinking',
            lines: [
                'At Itomori Crater, the Kataware-doki twilight shower defies ordinary atmospheric models — a fifteen-second ribbon of comet light arcing right over the caldera.',
                'Braiding a kumihimo cord there records the moment in your Goshuincho stamp book.'
            ],
            linesVi: [
                'Tại hồ miệng núi lửa Itomori, khoảnh khắc sao chổi Kataware-doki kéo dài 15 giây vẽ nên dải sáng ngoạn mục ngang bầu trời hoàng hôn.',
                'Bện dây kumihimo ở đó sẽ lưu dấu ấn tuyệt đẹp vào cuốn sổ Goshuincho của bạn.'
            ]
        },
        sky_shrine: {
            title: 'Sky Shrine Atmospheric Resonance',
            titleVi: 'Cộng Hưởng Thời Tiết Tại Đền Thiên Không',
            statusBadge: '*reading Sky Shrine ema wishes*',
            statusBadgeVi: '*đọc những lời ước Ema trên Đền Thiên Không*',
            emote: 'Pray',
            lines: [
                'The Weathering Sky Shrine bridges meteorology and faith — ring the shrine bell, hang a Teru-Teru Bozu, or write an Ema wish for clear skies.',
                'Try the coin binoculars along the parapet too; the Shinjuku skyline looks crisp above the cloud deck.'
            ],
            linesVi: [
                'Đền Thiên Không kết nối giữa khí tượng và niềm tin — rung chuông đền, treo bùa Teru-Teru Bozu hoặc viết bảng Ema cầu trời quang mây tạnh.',
                'Đừng quên thử ống nhòm xu trên lan can để ngắm đường chân trời Shinjuku phía trên biển mây.'
            ]
        },
        ever_after: {
            title: 'Suzume Ever-After Temporal Threshold',
            titleVi: 'Ngưỡng Thời Gian Cõi Tokoyo Suzume',
            statusBadge: '*modeling Ever-After doorway geometry*',
            statusBadgeVi: '*quan sát cấu trúc cánh cửa Tokoyo*',
            emote: 'Thinking',
            lines: [
                'The freestanding white door to Suzume\u2019s Ever-After behaves like a non-Euclidean boundary between twilight and starlight.',
                'Every memory relic inside — the Ferris wheel, old school desk, leaning lamp — carries a quiet resonance.'
            ],
            linesVi: [
                'Cánh cửa trắng dẫn vào Tokoyo của Suzume như một ranh giới phi Euclid giữa ánh hoàng hôn và bầu trời đầy sao.',
                'Mỗi kỷ vật bên trong — vòng đu quay, bàn học cũ, cột đèn nghiêng — đều mang một tần số ký ức dịu êm.'
            ]
        },
        wisteria: {
            title: 'Wisteria Rain Pavilion Acoustics',
            titleVi: 'Âm Học Mưa Rơi Tại Đình Hoa Tử Đằng',
            statusBadge: '*listening to rain on wisteria timber eaves*',
            statusBadgeVi: '*lắng nghe tiếng mưa trên mái gỗ đình tử đằng*',
            emote: 'Meditate',
            lines: [
                'Rain pattering gently onto the Wisteria Pavilion\u2019s cedar eaves creates near-perfect pink-spectrum acoustic calm.',
                'Pair it with a floating T\u014dr\u014d Nagashi lantern down the valley river at nightfall for deep focus.'
            ],
            linesVi: [
                'Tiếng mưa rơi khe khẽ trên mái gỗ tuyết tùng của Đình Tử Đằng tạo nên không gian tĩnh lặng hoàn hảo cho sự tập trung.',
                'Buổi tối thả thêm một chiếc đèn hoa đăng T\u014dr\u014d Nagashi trôi dọc sông thung lũng sẽ vô cùng thư thái.'
            ]
        }
    },
    ren: {
        enoden: {
            title: 'Enoden 305 Vintage Traction',
            titleVi: 'Hệ Thống Truyền Động Cổ Điển Enoden 305',
            statusBadge: '*timing Enoden 305 seaside crossing*',
            statusBadgeVi: '*theo dõi tín hiệu đường ngang Enoden 305*',
            emote: 'Thinking',
            lines: [
                'That classic Enoden 305 bogie clack over coastal rail joints is peak analog engineering — zero bloated microservices, pure steel-on-steel reliability.',
                'Catch it from the Kamakura crossing down to the 6th Station and try deep-sea fishing off the platform.'
            ],
            linesVi: [
                'Tiếng ray tàu cổ điển của Enoden 305 đúng chuẩn kỹ nghệ cơ khí bền bỉ — mượt mà, chắc chắn và đầy hoài niệm.',
                'Thử đi tàu từ đường ngang Kamakura ra tận Ga số 6 và câu cá biển sâu ngay bên sân ga xem!'
            ]
        },
        aburaya: {
            title: 'Aburaya Boilerworks & Herbal Baths',
            titleVi: 'Lò Hơi & Bồn Tắm Thảo Dược Aburaya',
            statusBadge: '*inspecting Aburaya boiler chute & steam*',
            statusBadgeVi: '*khám phá hệ thống lò hơi nhà tắm Aburaya*',
            emote: 'Wave',
            lines: [
                'Have you seen the coal chute and herbal pipework inside Aburaya Bathhouse? Kamaji\u2019s boiler room keeps the entire cedar hall steaming without a single dropped frame.',
                'Brew a Matcha bath when you need sharp systems focus, then ring the bronze bell on the upper balcony.'
            ],
            linesVi: [
                'Bạn đã xem máng than và hệ thống ống dẫn thảo dược trong Nhà Tắm Aburaya chưa? Lò hơi vận hành cả đại sảnh hơi nước cực kỳ ấn tượng.',
                'Pha một bồn trà xanh Matcha để tỉnh táo đầu óc, rồi rung chuông đồng trên ban công tầng hai nhé.'
            ]
        },
        itomori: {
            title: 'Itomori Caldera & Comet Dusk',
            titleVi: 'Hồ Miệng Núi Lửa Itomori & Chạng Vạng Sao Chổi',
            statusBadge: '*watching Kataware-doki from Itomori rim*',
            statusBadgeVi: '*ngắm sao chổi Kataware-doki từ vành hồ Itomori*',
            emote: 'Thinking',
            lines: [
                'Hiking up to Itomori\u2019s caldera bench clears the mental stack better than any profiler. Watch for Kataware-doki — when the comet streaks across the lake, it\u2019s unforgettable.',
                'You can even draw an Omikuji fortune or fish for a rare Comet Carp along the crater shore.'
            ],
            linesVi: [
                'Leo lên băng ghế vành hồ Itomori giúp giải phóng tâm trí hơn mọi công cụ tối ưu hóa. Đừng bỏ lỡ sao chổi Kataware-doki lúc chạng vạng nhé.',
                'Bạn còn có thể rút quẻ Omikuji hoặc câu Cá Chép Sao Chổi quý hiếm bên bờ hồ nữa.'
            ]
        },
        sky_shrine: {
            title: 'Sky Shrine Overlook & Ema Rack',
            titleVi: 'Tầm Nhìn Đền Thiên Không & Giá Treo Ema',
            statusBadge: '*checking Sky Shrine wind & ema board*',
            statusBadgeVi: '*ngắm mây và bảng Ema trên Đền Thiên Không*',
            emote: 'Pray',
            lines: [
                'The Weathering Sky Shrine sits right above the cloud inversion layer. Write an Ema wish for zero production outages — or at least clear golden skies.',
                'Flip the weather from storm to sunshine at the rooftop torii and watch the light bounce off wet stone.'
            ],
            linesVi: [
                'Đền Thiên Không nằm vút trên biển mây. Hãy viết một bảng Ema ước không bao giờ gặp bug production — hoặc cầu một ngày nắng rực rỡ.',
                'Thử cầu nắng tại cổng torii mái nhà và ngắm ánh sáng phản chiếu trên đá ướt nhé.'
            ]
        },
        ever_after: {
            title: 'Suzume Ever-After Keystone Seal',
            titleVi: 'Phong Ấn Đá Then Cửa Ở Cõi Tokoyo',
            statusBadge: '*tracking Ever-After keystone harmonics*',
            statusBadgeVi: '*theo dõi cộng hưởng Đá Then Cửa Tokoyo*',
            emote: 'Pray',
            lines: [
                'Closing Suzume\u2019s Ever-After door with Tojimari triggers a golden shockwave across the starlit plain — clean state transition, zero leaks.',
                'Take a quiet minute on the starry hill before heading back through the gate.'
            ],
            linesVi: [
                'Thực hiện nghi thức Tojimari đóng cánh cửa Tokoyo tạo ra làn sóng ánh sáng vàng khắp cánh đồng sao — cực kỳ mãn nhãn.',
                'Hãy dừng lại một phút thiền trên đồi sao trước khi quay về thung lũng nhé.'
            ]
        },
        wisteria: {
            title: 'Wisteria Rain Pavilion Retreat',
            titleVi: 'Góc Trú Mưa Đình Hoa Tử Đằng',
            statusBadge: '*pausing under wisteria rain eaves*',
            statusBadgeVi: '*trú mưa yên bình dưới mái đình tử đằng*',
            emote: 'Meditate',
            lines: [
                'When an afternoon shower rolls through the valley, duck under the Wisteria Rain Pavilion. The timber eaves keep you dry while the koi pond ripples.',
                'Read a Tanka verse with hot tea — best compile-time break in the world.'
            ],
            linesVi: [
                'Mỗi khi cơn mưa chiều kéo ngang thung lũng, trú dưới Đình Hoa Tử Đằng là tuyệt nhất — mái gỗ che mưa êm ái bên hồ cá koi lăn tăn.',
                'Thưởng trà nóng đọc thơ Tanka trong lúc chờ build là trải nghiệm thư giãn số một.'
            ]
        }
    },
    kaito: {
        enoden: {
            title: 'Enoden 305 Coastal Brew Stop',
            titleVi: 'Hương Cà Phê Dọc Tuyến Tàu Enoden 305',
            statusBadge: '*dreaming of seaside espresso by Enoden 305*',
            statusBadgeVi: '*ấp ủ mẻ rang lấy cảm hứng từ tàu Enoden 305*',
            emote: 'Wave',
            lines: [
                'Nothing pairs with a seaside Enoden 305 ride like a bright iced pour-over. Hearing that kankan crossing bell makes me want to open a tiny espresso stand right by the seawall!',
                'Bring back a seaside snapshot from the Kamakura Film Spot and I\u2019ll pour you a fresh cup.'
            ],
            linesVi: [
                'Đi chuyến tàu ven biển Enoden 305 mà có ly pour-over lạnh thơm mát thì hết ý. Tiếng chuông kankan khiến mình muốn mở thêm quầy espresso nhỏ ngay bờ biển!',
                'Chụp vài tấm từ Góc Phim Kamakura về khoe, mình sẽ pha tặng bạn một tách thật đặc biệt.'
            ]
        },
        aburaya: {
            title: 'Aburaya Herbal Bath & Matcha Craft',
            titleVi: 'Thảo Dược Aburaya & Nghệ Thuật Trà Matcha',
            statusBadge: '*blending yuzu-hinoki notes from Aburaya*',
            statusBadgeVi: '*phối hương yuzu-hinoki lấy cảm hứng từ Aburaya*',
            emote: 'Coffee',
            lines: [
                'Aburaya Bathhouse\u2019s yuzu citrus and Uji matcha baths inspired my newest seasonal menu! The aroma of cedar steam and steeped herbs is unbeatable.',
                'Try soaking in the private hinoki tub, then grab a chilled bottle of bathhouse milk.'
            ],
            linesVi: [
                'Hương tắm yuzu và matcha của Nhà Tắm Aburaya đã truyền cảm hứng cho thực đơn mùa mới của mình! Mùi gỗ tuyết tùng và thảo mộc ấm áp thật khó quên.',
                'Hãy thử ngâm bồn gỗ hinoki riêng rồi thưởng thức chai sữa tắm lạnh nhé.'
            ]
        },
        itomori: {
            title: 'Itomori Kataware-doki Twilight Roast',
            titleVi: 'Mẻ Rang Hoàng Hôn Itomori Kataware-doki',
            statusBadge: '*roasting Kataware-doki twilight blend*',
            statusBadgeVi: '*rang mẻ cà phê hoàng hôn Kataware-doki*',
            emote: 'Coffee',
            lines: [
                'I named our twilight single-origin after Itomori\u2019s Kataware-doki comet — warm honeyed citrus up front with a deep starry finish.',
                'Take a warm cup up to the caldera bench right before dusk so you don\u2019t miss the comet shower.'
            ],
            linesVi: [
                'Mình đặt tên mẻ rang hoàng hôn theo sao chổi Kataware-doki ở Itomori — hương cam mật ấm áp mở đầu và hậu vị sâu lắng như bầu trời sao.',
                'Mang một tách nóng lên băng ghế vành hồ trước giờ chạng vạng để đón mưa sao băng nhé.'
            ]
        },
        sky_shrine: {
            title: 'Sky Shrine Ema & Sunny Morning Pour',
            titleVi: 'Bảng Ema Đền Thiên Không & Nắng Sớm',
            statusBadge: '*wishing for sunny harvest skies on an ema*',
            statusBadgeVi: '*gửi lời chúc nắng đẹp lên bảng Ema*',
            emote: 'Pray',
            lines: [
                'Every barista loves a bright morning after rain — if you climb up to the Sky Shrine, write an Ema wish for crisp sunny weather and golden beans!',
                'The Teru-Teru Bozu charm from five Goshuincho stamps looks great in Photo Studio too.'
            ],
            linesVi: [
                'Barista nào cũng yêu buổi sáng nắng trong sau cơn mưa — nếu lên Đền Thiên Không, nhớ viết bảng Ema cầu nắng đẹp nhé!',
                'Chiếc bùa Teru-Teru Bozu mở khóa ở mốc 5/7 Goshuincho chụp trong Photo Studio cũng siêu đẹp luôn.'
            ]
        },
        ever_after: {
            title: 'Suzume Ever-After Starlit Calm',
            titleVi: 'Bình Yên Đầy Sao Ở Cõi Tokoyo',
            statusBadge: '*brewing warm comfort for Ever-After travelers*',
            statusBadgeVi: '*pha tách cà phê ấm cho lữ khách từ Tokoyo*',
            emote: 'Wave',
            lines: [
                'Travelers coming back through Suzume\u2019s Ever-After door always look peacefully amazed by that crimson-violet sky.',
                'Whenever you return from sealing the door, the Hub bar always has a warm latte waiting.'
            ],
            linesVi: [
                'Những lữ khách vừa trở về từ cánh cửa Tokoyo của Suzume lúc nào cũng ánh lên vẻ bình yên trước bầu trời tím đỏ đầy sao.',
                'Mỗi khi bạn đóng cửa xong quay về, quầy bar Hub luôn có sẵn tách latte nóng hổi đợi bạn.'
            ]
        },
        wisteria: {
            title: 'Wisteria Rain Pavilion Tea Pairing',
            titleVi: 'Thưởng Trà Dưới Mưa Đình Hoa Tử Đằng',
            statusBadge: '*steeping floral tea for the wisteria pavilion*',
            statusBadgeVi: '*ủ trà hoa cho buổi mưa tại đình tử đằng*',
            emote: 'Coffee',
            lines: [
                'Even a devoted coffee master respects a quiet tea ceremony under the Wisteria Rain Pavilion.',
                'Listening to soft raindrops on the timber eaves while feeding the koi nearby is pure bliss.'
            ],
            linesVi: [
                'Dù là tín đồ cà phê nhưng mình vẫn vô cùng trân quý một buổi thưởng trà tĩnh lặng dưới Đình Mưa Hoa Tử Đằng.',
                'Nghe mưa rơi tí tách trên mái gỗ bên hồ cá koi thực sự là khoảnh khắc bình yên trọn vẹn.'
            ]
        }
    }
});

const LANDMARK_ORDER = ['enoden', 'aburaya', 'itomori', 'sky_shrine', 'ever_after', 'wisteria'];

/**
 * Resolve a landmark-aware dialogue topic for any NPC and region/world identifier.
 * Node-safe and deterministic when a specific landmark/region is supplied.
 */
export function getLandmarkTopicForNpc(npcId, regionIdOrWorldId = 'valley', options = {}) {
    const normalizedNpc = String(npcId || 'sakura').toLowerCase();
    const npcTopics = NPC_LANDMARK_TOPICS[normalizedNpc] || NPC_LANDMARK_TOPICS.sakura;
    const rawRegion = String(regionIdOrWorldId || '').toLowerCase().trim();

    let landmarkId = LANDMARK_REGION_ALIASES[rawRegion] || null;
    if (!landmarkId) {
        if (rawRegion.includes('enoden') || rawRegion.includes('umihara') || rawRegion.includes('beach') || rawRegion.includes('coast')) {
            landmarkId = 'enoden';
        } else if (rawRegion.includes('aburaya') || rawRegion.includes('bath') || rawRegion.includes('onsen')) {
            landmarkId = 'aburaya';
        } else if (rawRegion.includes('itomori') || rawRegion.includes('comet') || rawRegion.includes('alpine') || rawRegion.includes('overlook')) {
            landmarkId = 'itomori';
        } else if (rawRegion.includes('sky') || rawRegion.includes('shrine') || rawRegion.includes('weather') || rawRegion.includes('kumorin')) {
            landmarkId = 'sky_shrine';
        } else if (rawRegion.includes('ever') || rawRegion.includes('suzume') || rawRegion.includes('tokoyo')) {
            landmarkId = 'ever_after';
        } else if (rawRegion.includes('wisteria') || rawRegion.includes('bamboo') || rawRegion.includes('tea') || rawRegion.includes('river') || rawRegion.includes('cherry')) {
            landmarkId = 'wisteria';
        } else {
            const seed = Number.isFinite(options.seed)
                ? Math.abs(Math.floor(options.seed))
                : Math.floor((Date.now() / 60000) + normalizedNpc.length);
            landmarkId = LANDMARK_ORDER[seed % LANDMARK_ORDER.length];
        }
    }

    const topic = npcTopics[landmarkId] || npcTopics.wisteria;
    const isVi = options.lang
        ? options.lang === 'vi'
        : (typeof window !== 'undefined' && window.TeleTermI18n?.getLanguage?.() === 'vi');

    return {
        npcId: normalizedNpc,
        landmarkId,
        title: isVi ? topic.titleVi : topic.title,
        titleEn: topic.title,
        titleVi: topic.titleVi,
        lines: isVi ? topic.linesVi : topic.lines,
        linesEn: topic.lines,
        linesVi: topic.linesVi,
        statusBadge: isVi ? topic.statusBadgeVi : topic.statusBadge,
        statusBadgeEn: topic.statusBadge,
        statusBadgeVi: topic.statusBadgeVi,
        emote: topic.emote || 'Wave'
    };
}

// The two hair layers alone cost 23,604 triangles per NPC in the shadow pass.
// Keep their visible skinned materials and let one head-bound volume cast instead.
const hairShadowShape = new THREE.IcosahedronGeometry(1, 1);
const hairShadowMaterial = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false });
const _npcContactUp = new THREE.Vector3(0, 1, 0);
const _npcContactNormal = new THREE.Vector3();
const _npcContactQuat = new THREE.Quaternion();
const MAX_NPC_CONTACT_SLOPE = Math.tan(32 * Math.PI / 180);

export function attachHairShadow(group, head) {
    if (!head?.isBone) return;
    const layers = [];
    group.traverse(part => {
        if (part.isSkinnedMesh && part.castShadow && /^Hair001/.test(part.name)) layers.push(part);
    });
    if (!layers.length) return;
    const proxy = new THREE.Mesh(hairShadowShape, hairShadowMaterial);
    proxy.name = 'NpcHairShadow';
    proxy.castShadow = true;
    proxy.position.set(0, .067, -.037);
    proxy.scale.set(.147, .184, .152);
    head.add(proxy);
    for (const part of layers) part.castShadow = false;
}

export class NpcLifeAgent {
    constructor(npcGroup, retargeter, scheduleDef, terrainSystem, interactionManager, overheadUi = null) {
        this.group = npcGroup;
        attachHairShadow(npcGroup, retargeter?.mappedBones?.Head);
        this.shadowParts = [];
        npcGroup.traverse?.(part => {
            if (part.isMesh && part.castShadow) this.shadowParts.push(part);
        });
        this.nearShadow = true;
        this.contactShadow = npcGroup?.userData?.contactShadow || npcGroup?.getObjectByName?.('NpcContactShadow') || null;
        this.retargeter = retargeter;
        this.animationTravel = 0;
        this.sampleFloor = (x, z) => this.terrain.getTerrainHeight(x, z);
        this.def = scheduleDef;
        this.terrain = terrainSystem;
        this.interactionManager = interactionManager;
        this.overheadUi = overheadUi;

        this.routineIndex = 0;
        this.stepTimer = 0;
        this.state = 'working'; // 'walking', 'working', 'sitting'
        this.currentStatusText = this.def.routine[0]?.statusText || '*vibing*';

        this.moveSpeed = 1.6; // Natural relaxed walking pace
        this.targetPos = new THREE.Vector3();
        this.pathWaypoints = [];
        this.currentWaypointIdx = 0;

        this.claimedAnchorId = null;
        if (this.overheadUi) {
            this.overheadUi.registerBadge(this.def.id, {
                name: this.def.name,
                level: this.def.level || 1,
                roleTitle: this.def.roleTitle || this.def.role,
                roleTitleVi: this.def.roleTitleVi || null,
                borderColor: this.def.badgeColor || '#38bdf8',
                statusColor: this.def.badgeColor || '#38bdf8',
                glowColor: this.def.badgeColor || 'rgba(56, 189, 248, 0.4)',
                rootObj: this.group,
                headBone: this.retargeter?.mappedBones?.Head,
                statusText: this.currentStatusText
            });
        }
        this.animAccumulator = 0;
        this.currentLod = 0;
        this.applyCurrentRoutineStep();
        this.updateContactShadow(0);
    }

    updateContactShadow(delta = 0) {
        const contact = this.contactShadow;
        if (!contact || !contact.material) return;

        const ow = typeof window !== 'undefined' ? window.openWorld3D : null;
        const realShadowsOn = !!(ow?.renderer?.shadowMap?.enabled && ow?.graphicsSettings?.shadowQuality !== 'off');
        const hasRealShadow = realShadowsOn && this.nearShadow;
        const isSeated = !!this.retargeter?.isSeated;

        let targetOpacity;
        let targetScale;
        if (hasRealShadow) {
            targetOpacity = isSeated ? 0.0 : 0.18;
            targetScale = 0.58;
        } else {
            targetOpacity = isSeated ? 0.30 : 0.55;
            targetScale = isSeated ? 0.80 : 0.96;
        }

        const blend = delta > 0 ? Math.min(1.0, delta * 10.0) : 1.0;
        contact.material.opacity += (targetOpacity - contact.material.opacity) * blend;
        const curScale = contact.scale.x || targetScale;
        contact.scale.setScalar(curScale + (targetScale - curScale) * blend);
        contact.visible = contact.material.opacity > 0.004;

        if (contact.visible && this.terrain?.getTerrainHeight && (this.currentLod === 0 || delta === 0)) {
            const x = this.group.position.x;
            const z = this.group.position.z;
            const eps = 0.18;
            const hL = this.terrain.getTerrainHeight(x - eps, z);
            const hR = this.terrain.getTerrainHeight(x + eps, z);
            const hB = this.terrain.getTerrainHeight(x, z - eps);
            const hF = this.terrain.getTerrainHeight(x, z + eps);
            let dhdx = (hR - hL) / (2 * eps);
            let dhdz = (hF - hB) / (2 * eps);
            const horizLen = Math.hypot(dhdx, dhdz);
            if (horizLen > MAX_NPC_CONTACT_SLOPE) {
                const s = MAX_NPC_CONTACT_SLOPE / horizLen;
                dhdx *= s;
                dhdz *= s;
            }
            const invLen = 1 / Math.hypot(dhdx, 1, dhdz);
            const nx = -dhdx * invLen;
            const ny = invLen;
            const nz = -dhdz * invLen;
            // Transform world terrain normal into NPC local frame (undo group.rotation.y)
            const yaw = this.group.rotation.y || 0;
            const c = Math.cos(yaw);
            const s = Math.sin(yaw);
            _npcContactNormal.set(nx * c - nz * s, ny, nx * s + nz * c).normalize();
            _npcContactQuat.setFromUnitVectors(_npcContactUp, _npcContactNormal);
            if (delta > 0) contact.quaternion.slerp(_npcContactQuat, Math.min(1.0, delta * 12.0));
            else contact.quaternion.copy(_npcContactQuat);
            contact.position.y = 0.024 + Math.min(0.02, horizLen * 0.032);
        }
    }

    updateBadge(statusText) {
        this.currentStatusText = statusText;
        if (this.overheadUi) {
            this.overheadUi.updateBadgeContent(this.def.id, statusText);
        }
    }

    applyCurrentRoutineStep() {
        const step = this.def.routine[this.routineIndex];
        this.stepTimer = 0;

        // Release any previously held anchor if switching to a different anchor
        if (this.claimedAnchorId && this.claimedAnchorId !== step.anchorId && this.interactionManager) {
            this.interactionManager.releaseAnchor(this.claimedAnchorId, this.def.id);
            this.claimedAnchorId = null;
            if (this.retargeter?.setSeatConfig) {
                this.retargeter.setSeatConfig(null);
            }
        }

        const curX = this.group.position.x;
        const curZ = this.group.position.z;
        const reviewing = step.activity === 'reviewTerminal';
        const target = reviewing ? reviewSpots[this.reviewSide ?? 0] :
            this.interactionManager?.getAnchor(step.anchorId)?.position || step.targetPos;
        const targetX = target.x;
        const targetZ = target.z;
        const dist = Math.hypot(targetX - curX, targetZ - curZ);

        if (dist > (reviewing ? .07 : .4)) {
            this.state = 'walking';
            if (this.retargeter) {
                this.retargeter.isSeated = false;
                if (this.retargeter.setSeatConfig) this.retargeter.setSeatConfig(null);
                this.retargeter.setAnimation('Walk');
                this.retargeter.speedNorm = 0.45; // Start locomotion immediately so NPC doesn't drift in sitting pose
            }
            const nav = (typeof window !== 'undefined' ? window.npcNavSystem : null) || npcNavSystem;
            if (nav) {
                const rawWaypoints = nav.planPath(
                    { x: curX, z: curZ },
                    { x: targetX, z: targetZ }
                );
                this.pathWaypoints = avoidGalleryWaypoints({ x: curX, z: curZ }, rawWaypoints);
            } else {
                this.pathWaypoints = avoidGalleryWaypoints({ x: curX, z: curZ }, [{ x: targetX, z: targetZ }]);
            }
            this.currentWaypointIdx = 0;
            const firstWp = this.pathWaypoints[0];
            this.targetPos.set(firstWp.x, 0, firstWp.z);
            this.updateBadge(step.transitText || step.statusText || `*walking to ${step.activity}*`);
        } else {
            // Already at destination: begin activity
            this.state = 'working';
            if (reviewing) this.group.rotation.y = Math.atan2(monitor.x-curX,monitor.z-curZ);
            let animToPlay = step.anim || 'Idle';

            // SEAT ANCHOR RESOLUTION & ZERO AIR-SITTING ENFORCEMENT
            let hasValidSeat = false;
            if (step.anchorId && this.interactionManager) {
                const anchor = this.interactionManager.getAnchor(step.anchorId);
                const alreadyOwnedByMe = this.interactionManager.entitySlotMap?.get(this.def.id)?.anchorId === step.anchorId;
                const successfullyClaimed = alreadyOwnedByMe || this.interactionManager.claimAnchor(step.anchorId, this.def.id, this.group.position);

                if (anchor && successfullyClaimed) {
                    this.claimedAnchorId = step.anchorId;
                    const seatPos = this.interactionManager.getSeatSlotPosition(step.anchorId, this.def.id) || anchor.position;
                    this.group.position.x = seatPos.x;
                    this.group.position.z = seatPos.z;
                    const groundY = seatPos.y !== undefined ? seatPos.y : this.terrain.getTerrainHeight(seatPos.x, seatPos.z);
                    this.group.position.y = groundY;
                    this.group.rotation.y = anchor.rotationY || 0;
                    if (anchor.type === 'seat') {
                        hasValidSeat = true;
                        if (this.retargeter.setSeatConfig) {
                            this.retargeter.setSeatConfig(anchor);
                        }
                    }
                } else {
                    // Seat is occupied by someone else or anchor unavailable
                    if (animToPlay.startsWith('Sit')) {
                        animToPlay = 'Thinking';
                    }
                    if (this.retargeter.setSeatConfig) {
                        this.retargeter.setSeatConfig(null);
                    }
                    this.updateBadge('*waiting for seat...*');
                }
            } else if (this.retargeter.setSeatConfig) {
                this.retargeter.setSeatConfig(null);
            }

            // ABSOLUTE RULE: If no valid physical seat is claimed, NPC CANNOT play any Sit animation!
            if (animToPlay.startsWith('Sit') && !hasValidSeat) {
                animToPlay = 'Idle';
                if (this.retargeter.setSeatConfig) {
                    this.retargeter.setSeatConfig(null);
                }
            }

            this.retargeter.setAnimation(animToPlay);
            if (!this.currentStatusText.includes('waiting')) {
                this.updateBadge(step.statusText);
            }
        }
    }

    update(delta, playerPos = null) {
        if (this.claimedAnchorId && this.interactionManager?.entitySlotMap.get(this.def.id)?.anchorId !== this.claimedAnchorId) {
            // A networked player took this slot while the NPC was resting.
            this.claimedAnchorId = null;
            this.retargeter?.setSeatConfig(null);
            this.routineIndex = (this.routineIndex + 1) % this.def.routine.length;
            this.applyCurrentRoutineStep();
        }
        this.stepTimer += delta;
        const step = this.def.routine[this.routineIndex];

        // 1. Calculate Distance to Player for Animation Distance LOD with Hysteresis & Smooth Blending
        const pPos = playerPos || (typeof window !== 'undefined' ? window.openWorld3D?.player?.position : null);
        // Keep the keyboard and its approach open. If the player takes the
        // observation spot, walk around via the aisle and stay on the new side.
        if (step.activity === 'reviewTerminal' && pPos) {
            const side = this.reviewSide ?? 0;
            const spot = reviewSpots[side];
            if (Math.hypot(pPos.x-spot.x,pPos.z-spot.z) < .82 && Math.abs(pPos.y-spot.y)<1) {
                this.reviewSide = 1-side;
                this.applyCurrentRoutineStep();
            }
        }
        let dist = 0;
        if (pPos) {
            dist = Math.hypot(this.group.position.x - pPos.x, this.group.position.z - pPos.z);
        }

        const nearShadow = dist < (this.nearShadow ? 9 : 7);
        if (nearShadow !== this.nearShadow) {
            for (const part of this.shadowParts) part.castShadow = nearShadow;
            this.nearShadow = nearShadow;
        }
        this.updateContactShadow(delta);
        // Keep the schedule and seat reservations live beyond nameplate range.
        // Use the camera so the telescope and free photo camera retain distant subjects.
        const camera = typeof window !== 'undefined' ? window.openWorld3D?.camera : null;
        if (camera?.position && this.group.position.distanceToSquared) {
            const radius = (this.group.visible ? 49 : 44) * Math.max(1, 60 / (camera.fov || 60));
            this.group.visible = this.group.position.distanceToSquared(camera.position) < radius * radius;
        }
        if (this.currentLod === undefined) this.currentLod = 0;

        // Dual-threshold Hysteresis state machine to prevent boundary chatter/thrashing
        if (this.currentLod === 0) {
            if (dist > 22.0) this.currentLod = 1;
        } else if (this.currentLod === 1) {
            if (dist < 18.0) {
                this.currentLod = 0;
            } else if (dist > 52.0) {
                this.currentLod = 2;
            }
        } else if (this.currentLod === 2) {
            if (dist < 48.0) this.currentLod = 1;
        }

        // Target update interval according to state
        let targetInterval = 0;
        if (this.currentLod === 2) {
            targetInterval = 0.066; // 15 FPS update interval for far avatars (>50m)
        } else if (this.currentLod === 1) {
            targetInterval = 0.033; // 30 FPS update interval for mid avatars (20m - 50m)
        } else {
            targetInterval = 0;     // 60-120 FPS full fidelity for near avatars (<20m)
        }

        // Continuous S-Curve smooth blend for secondary motion physics (18m - 22m window)
        let physicsWeight = 1.0;
        if (dist <= 18.0) {
            physicsWeight = 1.0;
        } else if (dist >= 22.0) {
            physicsWeight = 0.0;
        } else {
            // Hermite cubic smoothstep: 18m -> 1.0 down to 22m -> 0.0
            const t = (dist - 18.0) / 4.0;
            physicsWeight = 1.0 - t * t * (3.0 - 2.0 * t);
        }

        let lodOptions = {
            physicsWeight: physicsWeight,
            skipHairSprings: physicsWeight <= 0.001,
            skipSecondaryMotion: physicsWeight <= 0.001,
            skipFaceRig: this.currentLod === 2,
            skipFingerCurl: this.currentLod === 2
        };

        this.animAccumulator += delta;
        const shouldUpdateAnim = (targetInterval === 0) || (this.animAccumulator >= targetInterval);
        const animStepDelta = shouldUpdateAnim ? this.animAccumulator : delta;

        if (this.state === 'walking') {
            const curX = this.group.position.x;
            const curZ = this.group.position.z;
            const dx = this.targetPos.x - curX;
            const dz = this.targetPos.z - curZ;
            const dist = Math.hypot(dx, dz);

            const terminalApproach = step.activity === 'reviewTerminal' &&
                this.currentWaypointIdx === this.pathWaypoints.length-1;
            if (dist > (terminalApproach ? .07 : .4)) {
                // Move towards current waypoint
                const stepDist = Math.min(dist, this.moveSpeed * delta);
                const dirX = dx / dist;
                const dirZ = dz / dist;

                let nextX = curX + dirX * stepDist;
                let nextZ = curZ + dirZ * stepDist;

                // Resolve world collisions (handrails, bridge decks, furniture)
                if (this.terrain && typeof this.terrain.resolveCollision === 'function') {
                    const resolved = this.terrain.resolveCollision(curX, curZ, nextX, nextZ);
                    nextX = resolved.x;
                    nextZ = resolved.z;
                }

                // Never step into water
                const nav = (typeof window !== 'undefined' ? window.npcNavSystem : null) || npcNavSystem;
                if (nav && nav.isWater(nextX, nextZ)) {
                    if (curZ >= nav.bridgeNorthZ - 1.0 && curZ <= nav.bridgeSouthZ + 1.0) {
                        nextX = nav.bridgeCenter.x;
                    } else {
                        nextX = curX;
                        nextZ = curZ;
                    }
                }

                this.group.position.x = nextX;
                this.group.position.z = nextZ;
                this.animationTravel += Math.hypot(nextX - curX, nextZ - curZ);

                // Turn character smoothly towards walking direction with shortest-arc slerp
                const targetRotY = Math.atan2(dirX, dirZ);
                let diffRotY = targetRotY - this.group.rotation.y;
                while (diffRotY > Math.PI) diffRotY -= Math.PI * 2;
                while (diffRotY < -Math.PI) diffRotY += Math.PI * 2;
                this.group.rotation.y += diffRotY * Math.min(1.0, delta * 8.0);

                // Update height on terrain or bridge
                this.group.position.y = this.terrain?.getTerrainHeight(nextX, nextZ) ?? 0;

                // Update retargeter with walk locomotion according to LOD rate
                if (shouldUpdateAnim) {
                    const travelDistance = this.animationTravel;
                    const moveSpeed = travelDistance / Math.max(animStepDelta, 0.001);
                    this.retargeter.update(animStepDelta, moveSpeed > 0.05, false, {
                        ...lodOptions, moveSpeed, travelDistance,
                        groundHeight: physicsWeight > 0.45 ? this.sampleFloor : undefined
                    });
                    this.animationTravel = 0;
                    this.animAccumulator = 0;
                }
            } else {
                this.animationTravel = 0;
                // Check if more waypoints exist in path
                this.currentWaypointIdx++;
                if (this.pathWaypoints && this.currentWaypointIdx < this.pathWaypoints.length) {
                    const nextWp = this.pathWaypoints[this.currentWaypointIdx];
                    this.targetPos.set(nextWp.x, 0, nextWp.z);
                    if (shouldUpdateAnim) {
                        this.retargeter.update(animStepDelta, true, false, lodOptions);
                        this.animAccumulator = 0;
                    }
                    return;
                }

                // Arrived at final destination!
                this.state = 'working';
                if (terminalApproach) this.group.rotation.y = Math.atan2(monitor.x-curX,monitor.z-curZ);
                this.stepTimer = 0;
                let animToPlay = step.anim || 'Idle';

                // SEAT ANCHOR RESOLUTION & ZERO AIR-SITTING ENFORCEMENT
                let hasValidSeat = false;
                if (step.anchorId && this.interactionManager) {
                    const anchor = this.interactionManager.getAnchor(step.anchorId);
                    const alreadyOwnedByMe = this.interactionManager.entitySlotMap?.get(this.def.id)?.anchorId === step.anchorId;
                    const successfullyClaimed = alreadyOwnedByMe || this.interactionManager.claimAnchor(step.anchorId, this.def.id, this.group.position);

                    if (anchor && successfullyClaimed) {
                        this.claimedAnchorId = step.anchorId;
                        const seatPos = this.interactionManager.getSeatSlotPosition(step.anchorId, this.def.id) || anchor.position;
                        this.group.position.x = seatPos.x;
                        this.group.position.z = seatPos.z;
                        const groundY = seatPos.y !== undefined ? seatPos.y : this.terrain.getTerrainHeight(seatPos.x, seatPos.z);
                        this.group.position.y = groundY;
                        this.group.rotation.y = anchor.rotationY || 0;
                        if (anchor.type === 'seat') {
                            hasValidSeat = true;
                            if (this.retargeter.setSeatConfig) {
                                this.retargeter.setSeatConfig(anchor);
                            }
                        }
                    } else {
                        // Seat is occupied by someone else or anchor unavailable
                        if (animToPlay.startsWith('Sit')) {
                            animToPlay = 'Thinking';
                        }
                        if (this.retargeter.setSeatConfig) {
                            this.retargeter.setSeatConfig(null);
                        }
                        this.updateBadge('*waiting for seat...*');
                    }
                } else if (this.retargeter.setSeatConfig) {
                    this.retargeter.setSeatConfig(null);
                }

                // ABSOLUTE RULE: If no valid physical seat is claimed, NPC CANNOT play any Sit animation!
                if (animToPlay.startsWith('Sit') && !hasValidSeat) {
                    animToPlay = 'Idle';
                    if (this.retargeter.setSeatConfig) {
                        this.retargeter.setSeatConfig(null);
                    }
                }

                this.retargeter.setAnimation(animToPlay);
                if (!this.currentStatusText.includes('waiting')) {
                    this.updateBadge(step.statusText);
                }
                this.retargeter.update(animStepDelta, false, false, lodOptions);
                this.animAccumulator = 0;
            }
        } else {
            // Working / relaxing at activity zone
            if (shouldUpdateAnim) {
                this.retargeter.update(animStepDelta, false, false, lodOptions);
                this.animAccumulator = 0;
            }

            if (this.stepTimer >= (step.duration || 20.0)) {
                // Release anchor before transitioning to next step
                if (this.claimedAnchorId && this.interactionManager) {
                    this.interactionManager.releaseAnchor(this.claimedAnchorId, this.def.id);
                    this.claimedAnchorId = null;
                }
                if (this.retargeter?.setSeatConfig) {
                    this.retargeter.setSeatConfig(null);
                }
                this.routineIndex = (this.routineIndex + 1) % this.def.routine.length;
                this.applyCurrentRoutineStep();
            }
        }

        // Conversational Look-At Head Tracking towards player with reversible offsets & Schmitt-trigger hysteresis
        if (this.retargeter?.mappedBones?.Head) {
            const headBone = this.retargeter.mappedBones.Head;
            const neckBone = this.retargeter.mappedBones.Neck;

            // Revert previously applied look-at rotation offset to preserve base pose
            if (this.lastAppliedHeadYaw) {
                headBone.rotation.y -= this.lastAppliedHeadYaw;
                this.lastAppliedHeadYaw = 0;
            }
            if (this.lastAppliedHeadPitch) {
                headBone.rotation.x -= this.lastAppliedHeadPitch;
                this.lastAppliedHeadPitch = 0;
            }
            if (neckBone && this.lastAppliedNeckYaw) {
                neckBone.rotation.y -= this.lastAppliedNeckYaw;
                this.lastAppliedNeckYaw = 0;
            }

            // Schmitt-trigger hysteresis tracking band per Argon spec
            let shouldTrack = false;
            let targetHeadYaw = 0;
            let targetHeadPitch = 0;

            if (pPos && this.group) {
                const dx = pPos.x - this.group.position.x;
                const dz = pPos.z - this.group.position.z;
                const dy = (pPos.y + 1.45) - (this.group.position.y + 1.35);
                const d = Math.hypot(dx, dz);
                const angleToPlayer = Math.atan2(dx, dz);
                let localAngle = angleToPlayer - this.group.rotation.y;
                while (localAngle > Math.PI) localAngle -= Math.PI * 2;
                while (localAngle < -Math.PI) localAngle += Math.PI * 2;
                const absAngle = Math.abs(localAngle);

                // Hysteresis: Engage at < 1.45 rad & < 4.2m; Disengage at > 1.65 rad or > 4.8m
                if (this.isHeadTrackingEngaged) {
                    if (absAngle < 1.65 && d < 4.8) {
                        shouldTrack = true;
                    } else {
                        this.isHeadTrackingEngaged = false;
                    }
                } else {
                    if (absAngle < 1.45 && d < 4.2) {
                        shouldTrack = true;
                        this.isHeadTrackingEngaged = true;
                    }
                }

                if (shouldTrack) {
                    targetHeadYaw = THREE.MathUtils.clamp(localAngle * 0.65, -0.75, 0.75);
                    targetHeadPitch = THREE.MathUtils.clamp(-dy * 0.22, -0.32, 0.32);
                }
            } else {
                this.isHeadTrackingEngaged = false;
            }

            // Frame-rate invariant exponential decay damping per Argon: alpha = 1 - exp(-lambda * delta)
            const decayAlpha = 1.0 - Math.exp(-9.0 * delta);
            this.headTrackYaw = (this.headTrackYaw || 0) + (targetHeadYaw - (this.headTrackYaw || 0)) * decayAlpha;
            this.headTrackPitch = (this.headTrackPitch || 0) + (targetHeadPitch - (this.headTrackPitch || 0)) * decayAlpha;

            // Apply distributed offset (70% Head, 30% Neck) if non-zero
            if (Math.abs(this.headTrackYaw) > 0.001 || Math.abs(this.headTrackPitch) > 0.001) {
                const appliedHeadYaw = this.headTrackYaw * 0.70;
                const appliedHeadPitch = this.headTrackPitch;
                const appliedNeckYaw = this.headTrackYaw * 0.30;

                headBone.rotation.y += appliedHeadYaw;
                headBone.rotation.x += appliedHeadPitch;
                this.lastAppliedHeadYaw = appliedHeadYaw;
                this.lastAppliedHeadPitch = appliedHeadPitch;

                if (neckBone) {
                    neckBone.rotation.y += appliedNeckYaw;
                    this.lastAppliedNeckYaw = appliedNeckYaw;
                }
            } else {
                this.headTrackYaw = 0;
                this.headTrackPitch = 0;
            }
        }
    }

    getLandmarkTopic(regionIdOrWorldId = 'valley', options = {}) {
        return getLandmarkTopicForNpc(this.def.id, regionIdOrWorldId, options);
    }

    jumpToRoutine(stepIndex) {
        if (stepIndex < 0 || stepIndex >= this.def.routine.length) return;
        if (this.claimedAnchorId && this.interactionManager) {
            this.interactionManager.releaseAnchor(this.claimedAnchorId, this.def.id);
            this.claimedAnchorId = null;
        }
        if (this.retargeter?.setSeatConfig) {
            this.retargeter.setSeatConfig(null);
        }
        this.routineIndex = stepIndex;
        const step = this.def.routine[stepIndex];
        this.pathWaypoints = [];
        this.currentWaypointIdx = 0;
        this.group.position.x = step.targetPos.x;
        this.group.position.z = step.targetPos.z;
        this.group.position.y = this.terrain ? this.terrain.getTerrainHeight(step.targetPos.x, step.targetPos.z) : 0;
        this.applyCurrentRoutineStep();
    }
}

export class NpcLifeSystem {
    constructor(terrainSystem, interactionManager, overheadUi = null) {
        this.terrain = terrainSystem;
        this.interactionManager = interactionManager;
        this.overheadUi = overheadUi;
        this.agents = [];
        this.schedules = NPC_SCHEDULES;
    }

    getAgent(npcId) {
        return this.agents.find(a => a.def.id === npcId) || null;
    }

    getNpc(npcId) {
        return this.getAgent(npcId);
    }

    getLandmarkTopicForNpc(npcId, regionIdOrWorldId = 'valley', options = {}) {
        return getLandmarkTopicForNpc(npcId, regionIdOrWorldId, options);
    }

    setOverheadUi(overheadUi) {
        this.overheadUi = overheadUi;
        for (const agent of this.agents) {
            agent.overheadUi = overheadUi;
            if (overheadUi) {
                overheadUi.registerBadge(agent.def.id, {
                    name: agent.def.name,
                    level: agent.def.level || 1,
                    roleTitle: agent.def.roleTitle || agent.def.role,
                    roleTitleVi: agent.def.roleTitleVi || null,
                    borderColor: agent.def.badgeColor || '#38bdf8',
                    statusColor: agent.def.badgeColor || '#38bdf8',
                    glowColor: agent.def.badgeColor || 'rgba(56, 189, 248, 0.4)',
                    rootObj: agent.group,
                    headBone: agent.retargeter?.mappedBones?.Head,
                    statusText: agent.currentStatusText || '*vibing*'
                });
            }
        }
    }

    registerNpc(npcGroup, retargeter, npcId) {
        const schedule = NPC_SCHEDULES[npcId];
        if (!schedule) return;

        const agent = new NpcLifeAgent(
            npcGroup,
            retargeter,
            schedule,
            this.terrain,
            this.interactionManager,
            this.overheadUi
        );
        this.agents.push(agent);
    }

    update(delta, playerPos = null) {
        for (let i = 0; i < this.agents.length; i++) {
            this.agents[i].update(delta, playerPos);
        }
    }
}
