export const FISH_SPECIES = [
    {
        id: 'nullpointer_koi',
        name: 'NullPointer Koi',
        vi: 'Cá Koi NullPointer',
        tier: 'common',
        tierVi: 'Thường',
        minWeight: 0.8,
        maxWeight: 2.6,
        value: 15,
        icon: 'fish',
        color: '#94a3b8',
        preferredBiome: 'zen_pond',
        desc: 'Appears unexpectedly the exact moment you forget to check for null.',
        descVi: 'Xuất hiện bất thình lình vào đúng khoảnh khắc bạn quên kiểm tra giá trị null.'
    },
    {
        id: 'async_salmon',
        name: 'Async Salmon',
        vi: 'Cá Hồi Bất Đồng Bộ',
        tier: 'common',
        tierVi: 'Thường',
        minWeight: 1.2,
        maxWeight: 3.8,
        value: 20,
        icon: 'fish',
        color: '#38bdf8',
        preferredBiome: 'onsen',
        desc: 'Always swims upstream against the current and resolves with a Promise.',
        descVi: 'Luôn bơi ngược dòng chảy và đảm bảo trả về một Promise thành công.'
    },
    {
        id: 'memory_leak_eel',
        name: 'Memory Leak Eel',
        vi: 'Lươn Rò Rỉ Bộ Nhớ',
        tier: 'rare',
        tierVi: 'Hiếm',
        minWeight: 1.5,
        maxWeight: 4.8,
        value: 45,
        icon: 'fish',
        color: '#a855f7',
        preferredBiome: 'onsen',
        desc: 'Extremely slippery. The longer you hold it, the more your RAM usage rises.',
        descVi: 'Cực kỳ trơn tuột. Bạn càng giữ nó trên tay lâu thì lượng RAM tiêu thụ càng tăng cao.'
    },
    {
        id: 'deadlock_crab',
        name: 'Deadlock Crab',
        vi: 'Cua Khóa Chết',
        tier: 'rare',
        tierVi: 'Hiếm',
        minWeight: 0.6,
        maxWeight: 1.9,
        value: 40,
        icon: 'fish',
        color: '#f97316',
        preferredBiome: 'river',
        desc: 'Clutches two mutex resources in its claws and stubbornly refuses to release either.',
        descVi: 'Hai càng kẹp chặt hai tài nguyên mutex và kiên quyết không chịu nhả tài nguyên nào ra.'
    },
    {
        id: 'stackoverflow_bass',
        name: 'Stack Overflow Bass',
        vi: 'Cá Vược Tràn Ngăn Xếp',
        tier: 'rare',
        tierVi: 'Hiếm',
        minWeight: 2.0,
        maxWeight: 5.6,
        value: 50,
        icon: 'fish',
        color: '#eab308',
        preferredBiome: 'zen_pond',
        desc: 'Voracious eater with infinite recursive appetite that exceeds maximum call stack size.',
        descVi: 'Tham ăn vô độ với các đợt đệ quy vô tận vượt quá kích thước call stack tối đa.'
    },
    {
        id: 'docker_whale_fry',
        name: 'Docker Whale Fry',
        vi: 'Cá Voi Con Docker',
        tier: 'epic',
        tierVi: 'Sử Thi',
        minWeight: 4.2,
        maxWeight: 12.5,
        value: 120,
        icon: 'fish',
        color: '#06b6d4',
        preferredBiome: 'south_pier',
        desc: 'A gentle juvenile whale calmly carrying isolated container cargo on its dorsal fin.',
        descVi: 'Một chú cá voi con hiền hòa mang theo các container ứng dụng biệt lập trên vây lưng.'
    },
    {
        id: 'regex_pufferfish',
        name: 'Regex Pufferfish',
        vi: 'Cá Nóc Biểu Thức Chính Quy',
        tier: 'epic',
        tierVi: 'Sử Thi',
        minWeight: 1.0,
        maxWeight: 3.4,
        value: 110,
        icon: 'fish',
        color: '#ec4899',
        preferredBiome: 'river',
        desc: 'Puffs into razor-sharp spines whenever someone attempts to parse HTML using Regex.',
        descVi: 'Phồng to đầy gai nhọn hoắt mỗi khi có ai đó cả gan dùng Regex để parse HTML.'
    },
    {
        id: 'git_kraken_mini',
        name: 'Git Kraken Mini',
        vi: 'Bạch Tuộc Nhánh Git',
        tier: 'epic',
        tierVi: 'Sử Thi',
        minWeight: 3.5,
        maxWeight: 9.8,
        value: 140,
        icon: 'fish',
        color: '#8b5cf6',
        preferredBiome: 'south_pier',
        desc: '8 tentacles tangled in perpetual merge conflicts and detached HEAD states.',
        descVi: '8 xúc tua rối rắm đại diện cho 8 nhánh git merge conflict và trạng thái detached HEAD.'
    },
    {
        id: 'kernel_catfish',
        name: 'Kernel Catfish',
        vi: 'Cá Trê Nhân Hệ Điều Hành',
        tier: 'legendary',
        tierVi: 'Huyền Thoại',
        minWeight: 8.5,
        maxWeight: 25.0,
        value: 300,
        icon: 'fish',
        color: '#ef4444',
        preferredBiome: 'river',
        desc: 'Lurks exclusively at Ring-0 privilege level in the deep midnight abyss.',
        descVi: 'Chỉ bơi lặn ở tầng đặc quyền Ring-0 sâu thẳm lúc nửa đêm tĩnh mịch.'
    },
    {
        id: 'zero_day_sturgeon',
        name: 'Zero-Day Sturgeon',
        vi: 'Cá Tầm Lỗ Hổng Zero-Day',
        tier: 'legendary',
        tierVi: 'Huyền Thoại',
        minWeight: 12.0,
        maxWeight: 36.0,
        value: 450,
        icon: 'fish',
        color: '#10b981',
        preferredBiome: 'south_pier',
        desc: 'Ancient unpatched specimen that slips undetected through all security firewalls.',
        descVi: 'Loài cá cổ xưa chưa có bản vá, bơi lọt qua mọi tường lửa an ninh bảo mật.'
    },
    {
        id: 'quantum_qubit_trout',
        name: 'Quantum Qubit Trout',
        vi: 'Cá Hồi Lượng Tử Qubit',
        tier: 'legendary',
        tierVi: 'Huyền Thoại',
        minWeight: 2.2,
        maxWeight: 7.5,
        value: 500,
        icon: 'fish',
        color: '#6366f1',
        preferredBiome: 'zen_pond',
        desc: 'Exists in a superposition of both biting and not biting until observed by the angler.',
        descVi: 'Tồn tại ở trạng thái chồng chập vừa cắn câu vừa không cắn câu cho đến khi có người quan sát.'
    },
    {
        id: 'argon_dragonfish',
        name: 'Argon Dragonfish',
        vi: 'Thần Long Ngư Argon',
        tier: 'mythical',
        tierVi: 'Thần Thoại',
        minWeight: 28.0,
        maxWeight: 72.0,
        value: 1200,
        icon: 'sparkles',
        color: '#00f0ff',
        preferredBiome: 'south_pier',
        desc: 'Radiant mythical dragon of glowing terracotta flame representing Gemini 4 Argon reasoning.',
        descVi: 'Thần long rực rỡ với ánh lửa terracotta đại diện cho trí tuệ suy luận siêu việt của Gemini 4 Argon.'
    }
];

export function rollFishCatch(biome, isActive) {
    // Filter species by preferred biome
    const habitat = biome === 'kumorin' ? 'river' : biome;
    const biomePool = FISH_SPECIES.filter(f => f.preferredBiome === habitat);
    const generalPool = FISH_SPECIES;

    const roll = Math.random();
    let targetTier = 'common';

    // Probabilities based on Active vs AFK (Argon formula)
    if (isActive) {
        // Active click: +30% boost to rare, epic, and legendary
        if (roll < 0.02) targetTier = 'mythical';
        else if (roll < 0.12) targetTier = 'legendary';
        else if (roll < 0.32) targetTier = 'epic';
        else if (roll < 0.65) targetTier = 'rare';
        else targetTier = 'common';
    } else {
        // AFK auto-reel: standard common/rare
        if (roll < 0.03) targetTier = 'epic';
        else if (roll < 0.35) targetTier = 'rare';
        else targetTier = 'common';
    }

    // Pick matching fish
    let candidates = biomePool.filter(f => f.tier === targetTier);
    if (candidates.length === 0) {
        candidates = generalPool.filter(f => f.tier === targetTier);
    }
    if (candidates.length === 0) {
        candidates = generalPool.filter(f => f.tier === 'common');
    }

    return candidates[Math.floor(Math.random() * candidates.length)];
}

export function detectWaterTarget(x, z, worldId = 'valley') {
    if (worldId === 'kumorin') {
        return ((x + 294) / 83) ** 2 + ((z + 30) / 65) ** 2 <= 1
            ? { waterY: 18, biome: 'kumorin' } : null;
    }
    if (((x + 36) / 4.8) ** 2 + ((z + 38) / 3.6) ** 2 <= 1) return { waterY: 0.5, biome: 'onsen' };
    if (((x - 38) / 5.2) ** 2 + ((z + 26) / 4) ** 2 <= 1) return { waterY: 0.52, biome: 'zen_pond' };
    if (z >= 70 && z <= 110 && Math.abs(x) <= 70) return { waterY: -0.28, biome: 'south_pier' };
    const riverCenterZ = 27 + Math.sin(x * 0.05) * 3.2 + Math.sin(x * 0.12) * 0.6;
    if (Math.abs(x) <= 60 && Math.abs(z - riverCenterZ) <= 4.9) return { waterY: -0.28, biome: 'river' };
    return null;
}
