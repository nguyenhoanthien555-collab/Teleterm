const profileRepo = require('../persistence/profile-repository');
const { DRINKS } = require('../../../public/js/shop/drinks.js');
const { isDeepStrictEqual } = require('util');

const SHOP_CATALOG = {
    item_golden_rod: {
        id: 'item_golden_rod',
        name: 'Golden Master Fishing Rod',
        vi: 'Cần Câu Vàng Hoàng Gia',
        price: 250,
        type: 'tool',
        holdable: true,
        handPose: 'fishing_rod',
        gripProfile: 'fishing_rod',
        model: 'golden_rod',
        desc: 'Royal golden rod forged from sunstone alloys. Increases bite frequency and catches rare species.'
    },
    item_luminous_bait: {
        id: 'item_luminous_bait',
        name: 'Luminous Night Bait',
        vi: 'Mồi Câu Phát Quang',
        price: 40,
        type: 'consumable',
        holdable: false,
        desc: 'Bioluminescent deep-lake bait that attracts legendary nocturnal fish.'
    },
    item_onsen_herbal_tea: {
        id: 'item_onsen_herbal_tea',
        name: 'Onsen Herbal Tea',
        vi: 'Trà Thảo Mộc Suối Nước Nóng',
        price: 35,
        type: 'consumable',
        holdable: true,
        handPose: 'mug',
        gripProfile: 'mug',
        useAnimation: 'Coffee',
        useSound: 'drink_soft',
        model: 'onsen_tea',
        desc: 'Steaming hot herbal infusion brewed with alpine spring water. Restores 30 Energy.'
    },
    item_lofi_boombox: {
        id: 'item_lofi_boombox',
        name: 'Spatial Lo-Fi Boombox',
        vi: 'Đài Cassette Lo-Fi Cổ Điển',
        price: 280,
        type: 'holdable',
        holdable: true,
        handPose: 'phone',
        gripProfile: 'phone',
        model: 'lofi_boombox',
        desc: 'Vintage cyberpunk stereo deck that plays synchronized chillhop beats.'
    }
};

const FISH_SELL_PRICES = {
    nullpointer_koi: 30,
    async_salmon: 45,
    memory_leak_eel: 65,
    deadlock_crab: 60,
    stackoverflow_bass: 75,
    docker_whale_fry: 160,
    regex_pufferfish: 140,
    git_kraken_mini: 180,
    kernel_catfish: 350,
    zero_day_sturgeon: 500,
    quantum_qubit_trout: 600,
    argon_dragonfish: 1500,
    fish_koi: 50,
    fish_salmon: 45,
    fish_bass: 40,
    fish_ayu: 30,
    item_grilled_fish: 85,
    item_burnt_fish: 5
};

const INVENTORY_SIZE = 36;
const HOTBAR_SIZE = 9;
const RECEIPT_LIMIT = 128;
const STARTER_ROD = {
    id: 'item_bamboo_rod',
    name: 'Zen Bamboo Fishing Rod',
    vi: 'Cần Câu Trúc Zen',
    icon: 'fish',
    type: 'tool',
    holdable: true,
    handPose: 'fishing_rod',
    gripProfile: 'fishing_rod',
    model: 'bamboo_rod'
};

function inventorySnapshot(profile) {
    return {
        inventory: Array.from({ length: INVENTORY_SIZE }, (_, index) => profile.inventory?.[index] || null),
        inventoryRevision: profile.inventoryRevision ?? 0,
        equippedItem: profile.equippedItem ?? null,
        teleCoins: typeof profile.teleCoins === 'number' ? profile.teleCoins : 120,
        unlockedRewards: profile.unlockedRewards || []
    };
}

function emptySlot(profile) {
    return profile.inventory.findIndex(slot => slot === null);
}

function addItem(profile, definition) {
    const slotIndex = emptySlot(profile);
    if (slotIndex === -1) return null;
    const item = { ...definition, slotIndex };
    profile.inventory[slotIndex] = item;
    return item;
}

function removeItem(profile, slotIndex) {
    const item = profile.inventory[slotIndex];
    if (profile.equippedItem?.slotIndex === slotIndex ||
        (profile.equippedItem?.slotIndex == null && profile.equippedItem?.id === item.id)) {
        profile.equippedItem = null;
    }
    profile.inventory[slotIndex] = null;
    return item;
}

function getReadyProfile(userId) {
    const profile = profileRepo.getOrCreate(userId);
    const inventory = inventorySnapshot(profile).inventory;
    if (!profile.starterRodGranted) {
        const alreadyOwned = inventory.some(item => item?.id === STARTER_ROD.id);
        const availableSlot = inventory.findIndex(item => item === null);
        if (alreadyOwned || availableSlot !== -1) {
            profile.inventory = inventory;
            if (!alreadyOwned) addItem(profile, STARTER_ROD);
            profile.starterRodGranted = true;
            profileRepo.save(profile);
        }
    }
    return profile;
}

function updateInventory(userId, { inventory, equippedItem, inventoryRevision } = {}) {
    return profileRepo.transaction(() => {
        const profile = getReadyProfile(userId);
        const snapshot = inventorySnapshot(profile);
        if (inventoryRevision !== snapshot.inventoryRevision) {
            return { success: false, error: 'inventory_conflict', ...snapshot };
        }
        if (!Array.isArray(inventory) || inventory.length !== INVENTORY_SIZE) {
            return { success: false, error: 'invalid_inventory', ...snapshot };
        }

        const remaining = [...snapshot.inventory];
        const matchItem = requested => {
            if (!requested || typeof requested.id !== 'string') return -1;
            const { slotIndex, ...requestedData } = requested;
            return remaining.findIndex(existing => {
                if (existing?.id !== requested.id) return false;
                const { slotIndex: existingSlotIndex, ...storedData } = existing;
                return isDeepStrictEqual(requestedData, storedData);
            });
        };
        const next = [];
        for (let index = 0; index < INVENTORY_SIZE; index++) {
            const requested = inventory[index];
            if (requested === null) {
                next.push(null);
                continue;
            }
            const oldIndex = matchItem(requested);
            if (oldIndex === -1) return { success: false, error: 'invalid_inventory_item', ...snapshot };
            next.push({ ...remaining[oldIndex], slotIndex: index });
            remaining[oldIndex] = null;
        }
        if (remaining.some(item => item && item.type !== 'consumable')) {
            return { success: false, error: 'invalid_inventory_removal', ...snapshot };
        }
        const equippedSlot = equippedItem?.slotIndex;
        const nextEquipped = Number.isInteger(equippedSlot) && equippedSlot >= 0 && equippedSlot < HOTBAR_SIZE
            && next[equippedSlot]?.id === equippedItem.id ? next[equippedSlot] : null;
        if (equippedItem && !nextEquipped) return { success: false, error: 'invalid_equipped_item', ...snapshot };

        if (!isDeepStrictEqual(next, profile.inventory) || !isDeepStrictEqual(nextEquipped, profile.equippedItem)) {
            profile.inventory = next;
            profile.equippedItem = nextEquipped;
            profileRepo.save(profile);
        }
        return { success: true, ...inventorySnapshot(profile) };
    });
}

function isValidOperationId(operationId) {
    return typeof operationId === 'string' && /^[\w.-]{1,80}$/.test(operationId);
}

function inventoryAction(userId, operationId, fingerprint, change, { requireOperationId = false } = {}) {
    if (requireOperationId ? !isValidOperationId(operationId) : (operationId != null && !isValidOperationId(operationId))) {
        return { success: false, error: 'invalid_operation_id', operationId };
    }
    return profileRepo.transaction(() => {
        const profile = profileRepo.get(userId);
        if (!profile) return { success: false, error: 'profile_not_found' };
        Object.assign(profile, inventorySnapshot(profile));
        const receipts = Array.isArray(profile.inventoryReceipts) ? profile.inventoryReceipts : [];
        const receipt = operationId ? receipts.find(item => item.operationId === operationId) : null;
        if (receipt) {
            if (receipt.fingerprint !== fingerprint) return { success: false, error: 'operation_conflict' };
            return { ...receipt.result, ...inventorySnapshot(profile), operationId, replayed: true };
        }
        const result = change(profile);
        if (!result.success) return { ...result, ...inventorySnapshot(profile), operationId };
        if (operationId) profile.inventoryReceipts = [...receipts, { operationId, fingerprint, result }].slice(-RECEIPT_LIMIT);
        profileRepo.save(profile);
        return { ...result, ...inventorySnapshot(profile), operationId };
    });
}

function buy(userId, { itemId, operationId } = {}) {
    if (!Object.hasOwn(SHOP_CATALOG, itemId)) return { success: false, error: 'item_not_found', operationId };
    const catalogItem = SHOP_CATALOG[itemId];
    return inventoryAction(userId, operationId, `buy:${itemId}`, profile => {
        if (profile.teleCoins < catalogItem.price) return { success: false, error: 'insufficient_coins' };
        const item = addItem(profile, catalogItem);
        if (!item) return { success: false, error: 'inventory_full' };
        profile.teleCoins -= catalogItem.price;
        return { success: true, item, slotIndex: item.slotIndex };
    });
}

function sell(userId, { slotIndex, operationId, inventoryRevision } = {}) {
    if (!Number.isInteger(slotIndex) || slotIndex < 0 || slotIndex >= INVENTORY_SIZE) {
        return { success: false, error: 'invalid_slot', operationId };
    }
    return inventoryAction(userId, operationId, `sell:${slotIndex}:${inventoryRevision ?? ''}`, profile => {
        if (inventoryRevision != null && inventoryRevision !== profile.inventoryRevision) {
            return { success: false, error: 'inventory_conflict' };
        }
        const target = profile.inventory[slotIndex];
        if (!target) return { success: false, error: 'slot_empty' };
        const earnedCoins = Object.hasOwn(FISH_SELL_PRICES, target.id)
            ? FISH_SELL_PRICES[target.id]
            : Object.hasOwn(SHOP_CATALOG, target.id) ? 25 : 0;
        if (!earnedCoins) return { success: false, error: 'item_not_for_sale' };
        const soldItem = removeItem(profile, slotIndex);
        profile.teleCoins += earnedCoins;
        return { success: true, soldItem, slotIndex, earnedCoins };
    });
}

function sellAllFish(userId, { operationId, inventoryRevision } = {}) {
    return inventoryAction(userId, operationId, `sell_fish:${inventoryRevision ?? ''}`, profile => {
        if (inventoryRevision != null && inventoryRevision !== profile.inventoryRevision) {
            return { success: false, error: 'inventory_conflict' };
        }
        let earnedCoins = 0;
        let soldCount = 0;
        for (let slotIndex = 0; slotIndex < profile.inventory.length; slotIndex++) {
            const target = profile.inventory[slotIndex];
            if (!target || !Object.hasOwn(FISH_SELL_PRICES, target.id)) continue;
            earnedCoins += FISH_SELL_PRICES[target.id];
            soldCount++;
            removeItem(profile, slotIndex);
        }
        if (!soldCount) return { success: false, error: 'no_fish' };
        profile.teleCoins += earnedCoins;
        return { success: true, soldCount, earnedCoins };
    });
}

function vend(userId, { itemId = 'drink_green_tea', operationId } = {}) {
    if (typeof itemId !== 'string' || !Object.hasOwn(DRINKS, itemId)) {
        return { success: false, error: 'item_not_found', operationId };
    }
    const drink = DRINKS[itemId];
    const receipt = itemId === 'drink_green_tea' ? 'vend:green_tea' : `vend:${itemId}`;
    return inventoryAction(userId, operationId, receipt, profile => {
        if (profile.teleCoins < drink.price) return { success: false, error: 'insufficient_coins' };
        const item = addItem(profile, drink);
        if (!item) return { success: false, error: 'inventory_full' };
        profile.teleCoins -= drink.price;
        return { success: true, item, slotIndex: item.slotIndex };
    });
}

module.exports = {
    SHOP_CATALOG, FISH_SELL_PRICES, isValidOperationId, inventorySnapshot, getReadyProfile, updateInventory,
    inventoryAction, addItem, removeItem, buy, sell, sellAllFish, vend
};
