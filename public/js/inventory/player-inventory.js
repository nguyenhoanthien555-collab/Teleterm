import { DRINKS } from '../shop/drinks.js';
import { itemArt } from './item-art.js';
/**
 * PLAYER INVENTORY SYSTEM — FULL 36-SLOT INVENTORY & MINECRAFT-STYLE HOTBAR
 * Implements Feature Group A & Sections 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17
 * 
 * Architecture:
 * - 36 Real Slots Data Model: 9 Hotbar (0..8) + 27 Storage (9..35)
 * - Item-Specific Grip Profiles with Palm Contact & Finger Curl
 * - Minecraft-style Keyboard selection (1..9) with Selected Item Title Feedback
 * - Full Drag & Drop / Click Swap Inventory UI Modal [E / I]
 * - Single click or tap to drink
 * - Authoritative Server Persistence via /api/dev/inventory & LocalStorage fallback
 */

export const GRIP_PROFILES = {
    small_can: {
        id: 'small_can',
        gripSocket: 'RightHand',
        localPosition: [-0.072, -0.032, 0.000],
        localRotation: [1.22, -0.10, -0.15],
        localScale: [1, 1, 1],
        palmOffset: [-0.072, -0.032, 0.000],
        fingerCurl: {
            thumb: [
                { x: -0.25, y: 0.30, z: 0.35 },
                { x: 0.00, y: 0.20, z: 0.25 },
                { x: 0.00, y: 0.15, z: 0.20 }
            ],
            index: [
                { x: 0.00, y: -0.05, z: 0.55 },
                { x: 0.00, y: 0.00, z: 0.78 },
                { x: 0.00, y: 0.00, z: 0.42 }
            ],
            middle: [
                { x: 0.00, y: 0.00, z: 0.62 },
                { x: 0.00, y: 0.00, z: 0.85 },
                { x: 0.00, y: 0.00, z: 0.48 }
            ],
            ring: [
                { x: 0.00, y: 0.05, z: 0.68 },
                { x: 0.00, y: 0.00, z: 0.88 },
                { x: 0.00, y: 0.00, z: 0.52 }
            ],
            little: [
                { x: 0.00, y: 0.08, z: 0.72 },
                { x: 0.00, y: 0.00, z: 0.85 },
                { x: 0.00, y: 0.00, z: 0.50 }
            ]
        },
        useTransform: {
            position: [0.01, 0.04, -0.02],
            rotation: [Math.PI * 0.72, 0.35, -0.3]
        },
        useAnimation: 'DrinkCan',
        useSound: 'drink_soft'
    },
    mug: {
        id: 'mug',
        gripSocket: 'RightHand',
        localPosition: [-0.065, -0.028, 0.000],
        localRotation: [1.22, -0.10, -0.15],
        localScale: [1, 1, 1],
        palmOffset: [-0.065, -0.028, 0.000],
        fingerCurl: {
            thumb: [
                { x: -0.20, y: 0.25, z: 0.30 },
                { x: 0.00, y: 0.15, z: 0.20 },
                { x: 0.00, y: 0.10, z: 0.15 }
            ],
            index: [
                { x: 0.00, y: -0.05, z: 0.50 },
                { x: 0.00, y: 0.00, z: 0.70 },
                { x: 0.00, y: 0.00, z: 0.35 }
            ],
            middle: [
                { x: 0.00, y: 0.00, z: 0.55 },
                { x: 0.00, y: 0.00, z: 0.75 },
                { x: 0.00, y: 0.00, z: 0.40 }
            ],
            ring: [
                { x: 0.00, y: 0.05, z: 0.60 },
                { x: 0.00, y: 0.00, z: 0.75 },
                { x: 0.00, y: 0.00, z: 0.40 }
            ],
            little: [
                { x: 0.00, y: 0.08, z: 0.65 },
                { x: 0.00, y: 0.00, z: 0.70 },
                { x: 0.00, y: 0.00, z: 0.35 }
            ]
        },
        useTransform: {
            position: [0.01, 0.04, -0.02],
            rotation: [Math.PI * 0.72, 0.35, -0.3]
        },
        useAnimation: 'Coffee',
        useSound: 'drink_soft'
    },
    bottle: {
        id: 'bottle',
        gripSocket: 'RightHand',
        localPosition: [-0.070, -0.030, 0.000],
        localRotation: [1.22, -0.10, -0.15],
        localScale: [1, 1, 1],
        palmOffset: [-0.070, -0.030, 0.000],
        fingerCurl: {
            thumb: [
                { x: -0.25, y: 0.30, z: 0.35 },
                { x: 0.00, y: 0.20, z: 0.25 },
                { x: 0.00, y: 0.15, z: 0.20 }
            ],
            index: [
                { x: 0.00, y: -0.05, z: 0.55 },
                { x: 0.00, y: 0.00, z: 0.78 },
                { x: 0.00, y: 0.00, z: 0.42 }
            ],
            middle: [
                { x: 0.00, y: 0.00, z: 0.62 },
                { x: 0.00, y: 0.00, z: 0.85 },
                { x: 0.00, y: 0.00, z: 0.48 }
            ],
            ring: [
                { x: 0.00, y: 0.05, z: 0.68 },
                { x: 0.00, y: 0.00, z: 0.88 },
                { x: 0.00, y: 0.00, z: 0.52 }
            ],
            little: [
                { x: 0.00, y: 0.08, z: 0.72 },
                { x: 0.00, y: 0.00, z: 0.85 },
                { x: 0.00, y: 0.00, z: 0.50 }
            ]
        },
        useTransform: {
            position: [0.01, 0.045, -0.02],
            rotation: [Math.PI * 0.75, 0.35, -0.3]
        },
        useAnimation: 'DrinkCan',
        useSound: 'drink_soft'
    },
    phone: {
        id: 'phone',
        gripSocket: 'RightHand',
        localPosition: [-0.055, -0.020, 0.005],
        localRotation: [1.10, -0.05, -0.10],
        localScale: [1, 1, 1],
        palmOffset: [-0.055, -0.020, 0.005],
        fingerCurl: {
            thumb: [
                { x: -0.10, y: 0.15, z: 0.18 },
                { x: 0.00, y: 0.10, z: 0.12 },
                { x: 0.00, y: 0.05, z: 0.08 }
            ],
            index: [
                { x: 0.00, y: -0.04, z: 0.25 },
                { x: 0.00, y: 0.00, z: 0.35 },
                { x: 0.00, y: 0.00, z: 0.20 }
            ],
            middle: [
                { x: 0.00, y: 0.00, z: 0.30 },
                { x: 0.00, y: 0.00, z: 0.40 },
                { x: 0.00, y: 0.00, z: 0.22 }
            ],
            ring: [
                { x: 0.00, y: 0.04, z: 0.32 },
                { x: 0.00, y: 0.00, z: 0.42 },
                { x: 0.00, y: 0.00, z: 0.24 }
            ],
            little: [
                { x: 0.00, y: 0.06, z: 0.35 },
                { x: 0.00, y: 0.00, z: 0.45 },
                { x: 0.00, y: 0.00, z: 0.25 }
            ]
        }
    },
    book: {
        id: 'book',
        gripSocket: 'RightHand',
        localPosition: [-0.055, -0.022, 0.005],
        localRotation: [1.10, -0.05, -0.10],
        localScale: [1, 1, 1],
        palmOffset: [-0.055, -0.022, 0.005],
        fingerCurl: {
            thumb: [
                { x: -0.12, y: 0.18, z: 0.20 },
                { x: 0.00, y: 0.12, z: 0.15 },
                { x: 0.00, y: 0.08, z: 0.10 }
            ],
            index: [
                { x: 0.00, y: -0.04, z: 0.28 },
                { x: 0.00, y: 0.00, z: 0.38 },
                { x: 0.00, y: 0.00, z: 0.22 }
            ],
            middle: [
                { x: 0.00, y: 0.00, z: 0.32 },
                { x: 0.00, y: 0.00, z: 0.42 },
                { x: 0.00, y: 0.00, z: 0.24 }
            ],
            ring: [
                { x: 0.00, y: 0.04, z: 0.35 },
                { x: 0.00, y: 0.00, z: 0.45 },
                { x: 0.00, y: 0.00, z: 0.26 }
            ],
            little: [
                { x: 0.00, y: 0.06, z: 0.38 },
                { x: 0.00, y: 0.00, z: 0.48 },
                { x: 0.00, y: 0.00, z: 0.28 }
            ]
        }
    },
    tool: {
        id: 'tool',
        gripSocket: 'RightHand',
        localPosition: [-0.055, -0.022, 0.002],
        localRotation: [1.22, -0.10, -0.15],
        localScale: [1, 1, 1],
        palmOffset: [-0.055, -0.022, 0.002],
        fingerCurl: {
            thumb: [
                { x: 0.30, y: 0.35, z: 0.25 },
                { x: 0.15, y: 0.45, z: 0.40 },
                { x: 0.15, y: 0.35, z: 0.35 }
            ],
            index: [
                { x: 0, y: 0.08, z: 0.65 },
                { x: 0, y: 0.02, z: 0.85 },
                { x: 0, y: 0, z: 0.75 }
            ],
            middle: [
                { x: 0, y: 0.0, z: 0.70 },
                { x: 0, y: 0.0, z: 0.90 },
                { x: 0, y: 0, z: 0.80 }
            ],
            ring: [
                { x: 0, y: -0.05, z: 0.70 },
                { x: 0, y: -0.02, z: 0.90 },
                { x: 0, y: 0, z: 0.80 }
            ],
            little: [
                { x: 0, y: -0.12, z: 0.65 },
                { x: 0, y: -0.04, z: 0.85 },
                { x: 0, y: 0, z: 0.75 }
            ]
        }
    },
    fishing_rod: {
        id: 'fishing_rod',
        gripSocket: 'RightHand',
        localPosition: [-0.054, -0.021, 0.002],
        localRotation: [0, 0, 0],
        localScale: [1, 1, 1],
        palmOffset: [-0.054, -0.021, 0.002],
        fingerCurl: {
            thumb: [
                { x: 0.25, y: 0.30, z: 0.25 },
                { x: 0.15, y: 0.35, z: 0.30 },
                { x: 0.10, y: 0.25, z: 0.25 }
            ],
            index: [
                { x: 0, y: 0.06, z: 0.65 },
                { x: 0, y: 0.02, z: 0.80 },
                { x: 0, y: 0, z: 0.70 }
            ],
            middle: [
                { x: 0, y: 0.0, z: 0.70 },
                { x: 0, y: 0, z: 0.85 },
                { x: 0, y: 0, z: 0.75 }
            ],
            ring: [
                { x: 0, y: -0.04, z: 0.70 },
                { x: 0, y: 0, z: 0.85 },
                { x: 0, y: 0, z: 0.75 }
            ],
            little: [
                { x: 0, y: -0.08, z: 0.65 },
                { x: 0, y: 0, z: 0.80 },
                { x: 0, y: 0, z: 0.70 }
            ]
        }
    },
    empty_hand: {
        id: 'empty_hand',
        gripSocket: 'RightHand',
        fingerCurl: {
            thumb: [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }],
            index: [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }],
            middle: [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }],
            ring: [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }],
            little: [{ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 0 }]
        }
    }
};

export const ITEM_REGISTRY = {
    ...DRINKS,
    reward_coffee_mug: {
        id: 'reward_coffee_mug',
        name: 'Developer Coffee Mug',
        vi: 'Ly Cà Phê Developer',
        icon: 'coffee',
        type: 'consumable',
        holdable: true,
        handPose: 'mug',
        gripProfile: 'mug',
        useAnimation: 'Coffee',
        useSound: 'drink_soft',
        model: 'coffee_mug'
    },
    item_cyber_phone: {
        id: 'item_cyber_phone',
        name: 'Cyber Communicator',
        vi: 'Thiết Bị Liên Lạc Cyber',
        icon: 'smartphone',
        type: 'holdable',
        holdable: true,
        handPose: 'phone',
        gripProfile: 'phone',
        model: 'cyber_phone'
    },
    item_dev_book: {
        id: 'item_dev_book',
        name: 'Systems Architecture Handbook',
        vi: 'Sổ Tay Kiến Trúc Hệ Thống',
        icon: 'book-open',
        type: 'holdable',
        holdable: true,
        handPose: 'book',
        gripProfile: 'book',
        model: 'dev_book'
    },
    hat_straw: {
        id: 'hat_straw',
        name: 'Country Straw Hat',
        vi: 'Nón Lá Đồng Quê',
        icon: 'shirt',
        type: 'wearable',
        holdable: false,
        model: 'straw_hat'
    },
    item_bamboo_rod: {
        id: 'item_bamboo_rod',
        name: 'Zen Bamboo Fishing Rod',
        vi: 'Cần Câu Trúc Zen',
        icon: 'fish',
        type: 'tool',
        holdable: true,
        handPose: 'fishing_rod',
        gripProfile: 'fishing_rod',
        model: 'bamboo_rod'
    },
    item_golden_rod: {
        id: 'item_golden_rod',
        name: 'Golden Master Fishing Rod',
        vi: 'Cần Câu Vàng Hoàng Gia',
        icon: 'fish',
        type: 'tool',
        holdable: true,
        handPose: 'fishing_rod',
        gripProfile: 'fishing_rod',
        model: 'golden_rod'
    },
    item_luminous_bait: {
        id: 'item_luminous_bait',
        name: 'Luminous Night Bait',
        vi: 'Mồi Câu Phát Quang',
        icon: 'sparkles',
        type: 'consumable',
        holdable: false,
        model: 'luminous_bait'
    },
    item_lofi_boombox: {
        id: 'item_lofi_boombox',
        name: 'Spatial Lo-Fi Boombox',
        vi: 'Đài Cassette Lo-Fi Cổ Điển',
        icon: 'music',
        type: 'holdable',
        holdable: true,
        handPose: 'phone',
        gripProfile: 'phone',
        model: 'lofi_boombox'
    },
    item_grilled_fish: {
        id: 'item_grilled_fish',
        name: 'Campfire Skewered Fish',
        vi: 'Cá Nướng Xiên Lửa Trại',
        icon: 'flame',
        type: 'consumable',
        holdable: true,
        handPose: 'tool',
        gripProfile: 'tool',
        useAnimation: 'DrinkCan',
        useSound: 'drink_soft',
        model: 'grilled_fish'
    },
    item_burnt_fish: {
        id: 'item_burnt_fish',
        name: 'Burnt Fish',
        vi: 'Cá Cháy Khét',
        icon: 'flame',
        type: 'consumable',
        holdable: true,
        handPose: 'tool',
        gripProfile: 'tool',
        useAnimation: 'DrinkCan',
        useSound: 'drink_soft',
        model: 'burnt_fish'
    },
    nullpointer_koi: {
        id: 'nullpointer_koi',
        name: 'NullPointer Koi',
        vi: 'Cá Koi NullPointer',
        icon: 'fish',
        type: 'raw_fish',
        holdable: true,
        handPose: 'tool',
        gripProfile: 'tool',
        value: 30
    },
    async_salmon: {
        id: 'async_salmon',
        name: 'Async Salmon',
        vi: 'Cá Hồi Bất Đồng Bộ',
        icon: 'fish',
        type: 'raw_fish',
        holdable: true,
        handPose: 'tool',
        gripProfile: 'tool',
        value: 45
    },
    memory_leak_eel: {
        id: 'memory_leak_eel',
        name: 'Memory Leak Eel',
        vi: 'Lươn Rò Rỉ Bộ Nhớ',
        icon: 'fish',
        type: 'raw_fish',
        holdable: true,
        handPose: 'tool',
        gripProfile: 'tool',
        value: 65
    },
    deadlock_crab: {
        id: 'deadlock_crab',
        name: 'Deadlock Crab',
        vi: 'Cua Khóa Chết',
        icon: 'fish',
        type: 'raw_fish',
        holdable: true,
        handPose: 'tool',
        gripProfile: 'tool',
        value: 60
    },
    stackoverflow_bass: {
        id: 'stackoverflow_bass',
        name: 'Stack Overflow Bass',
        vi: 'Cá Vược Tràn Ngăn Xếp',
        icon: 'fish',
        type: 'raw_fish',
        holdable: true,
        handPose: 'tool',
        gripProfile: 'tool',
        value: 75
    },
    docker_whale_fry: {
        id: 'docker_whale_fry',
        name: 'Docker Whale Fry',
        vi: 'Cá Voi Con Docker',
        icon: 'fish',
        type: 'raw_fish',
        holdable: true,
        handPose: 'tool',
        gripProfile: 'tool',
        value: 160
    },
    fish_koi: {
        id: 'fish_koi',
        name: 'Koi Carp',
        vi: 'Cá Chép Koi',
        icon: 'fish',
        type: 'raw_fish',
        holdable: true,
        handPose: 'tool',
        gripProfile: 'tool',
        value: 50
    },
    fish_salmon: {
        id: 'fish_salmon',
        name: 'River Salmon',
        vi: 'Cá Hồi Suối',
        icon: 'fish',
        type: 'raw_fish',
        holdable: true,
        handPose: 'tool',
        gripProfile: 'tool',
        value: 45
    },
    fish_bass: {
        id: 'fish_bass',
        name: 'Black Bass',
        vi: 'Cá Vược Đen',
        icon: 'fish',
        type: 'raw_fish',
        holdable: true,
        handPose: 'tool',
        gripProfile: 'tool',
        value: 40
    },
    fish_ayu: {
        id: 'fish_ayu',
        name: 'Sweetfish Ayu',
        vi: 'Cá Ayu Sông',
        icon: 'fish',
        type: 'raw_fish',
        holdable: true,
        handPose: 'tool',
        gripProfile: 'tool',
        value: 30
    }
};

export class PlayerInventory {
    constructor() {
        // 36 Slots Total: 0..8 Hotbar, 9..35 Storage
        this.slots = Array(36).fill(null);
        this.selectedSlot = null; // 0..8 (Hotbar index)
        this.equippedSlot = null; // 0..8 (Equipped slot index)
        this.renderedHeldSlot = null;
        this.isBusyUsing = false;
        this.isInventoryOpen = false;

        this.hotbarContainer = null;
        this.titleBannerEl = null;
        this.modalEl = null;
        this.storageContainer = null;
        this.modalHotbarContainer = null;

        this.draggedSlotIndex = null;
        this.selectedSwapSlot = null; // Click-to-swap source slot index
        this.teleCoins = 120;
        this.inventoryRevision = null;
        this.inventoryEpoch = 0;
        this.inventoryWriteQueue = Promise.resolve();

        this.titleBannerTimer = null;
        this.init();
    }

    setTeleCoins(val) {
        this.teleCoins = typeof val === 'number' ? val : 120;
        const elements = document.querySelectorAll('.telecoins-amount, #shop-telecoins-display, #hud-telecoins-val');
        elements.forEach(el => {
            el.textContent = this.teleCoins;
        });
    }

    getTeleCoins() {
        return this.teleCoins;
    }

    async init() {
        if (typeof document === 'undefined') return;

        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', () => this.setupDOM());
        } else {
            this.setupDOM();
        }

        window.addEventListener('teleterm-language-changed', () => {
            this.renderHotbar();
            if (this.isInventoryOpen) this.renderInventoryModal();
        });

        this.bindKeyboardShortcuts();
        await this.loadInventory();
    }

    setupDOM() {
        this.hotbarContainer = document.getElementById('hotbar-slots-container');
        this.titleBannerEl = document.getElementById('hotbar-item-title-banner');
        this.modalEl = document.getElementById('modal-player-inventory');
        this.storageContainer = document.getElementById('inventory-storage-grid');
        this.modalHotbarContainer = document.getElementById('inventory-hotbar-grid');

        const btnClose = document.getElementById('btn-close-inventory');
        if (btnClose) {
            const wallet = document.createElement('span');
            wallet.className = 'inventory-wallet';
            wallet.style.cssText = 'color:#d59d4f;font:bold 12px monospace;margin-inline:auto 10px';
            wallet.innerHTML = '◉ <span class="telecoins-amount"></span> TC';
            wallet.title = 'TeleCoins';
            btnClose.before(wallet);
            this.setTeleCoins(this.teleCoins);
            btnClose.addEventListener('click', () => this.closeInventory());
        }

        if (this.modalEl) {
            this.modalEl.addEventListener('click', (e) => {
                if (e.target === this.modalEl) this.closeInventory();
            });
        }

        this.renderHotbar();
    }

    bindKeyboardShortcuts() {
        window.addEventListener('keydown', (e) => {
            if (e.defaultPrevented || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
            if (e.code === 'Escape' && this.isInventoryOpen) {
                e.preventDefault();
                this.closeInventory();
                return;
            }

            const world = window.openWorld3D;
            if (window.desktopLauncher?.isLauncherVisible || (world && !world.canControlPlayer())) return;
            const overlay = world?.getGameplayOverlay();
            if (overlay && overlay.id !== 'modal-player-inventory') return;

            const active = document.activeElement;
            if (active?.isContentEditable || active?.closest('input, textarea, select, .xterm, #mmo-chat-container')) {
                return;
            }

            if (e.code === 'KeyI') {
                e.preventDefault();
                this.toggleInventory();
            } else if (!this.isInventoryOpen && /^[1-9]$/.test(e.key)) {
                e.preventDefault();
                this.toggleSlot(Number(e.key) - 1);
            }
        });
    }

    async loadInventory() {
        try {
            const res = await fetch('/api/dev/inventory');
            if (res.ok) {
                const data = await res.json();
                if (data.success && Array.isArray(data.inventory)) {
                    this.applyServerInventory(data);
                    return;
                }
            }
        } catch (e) {
            // Network fallback
        }

        if (this.inventoryRevision !== null) return;
        try {
            const saved = localStorage.getItem('teleterm_player_inventory');
            if (saved) {
                const parsed = JSON.parse(saved);
                if (Array.isArray(parsed)) {
                    this.slots = parsed.slice(0, 36);
                    while (this.slots.length < 36) this.slots.push(null);
                }
            }
        } catch (e) {}

        if (!this.slots.some(s => s && s.id === 'item_bamboo_rod')) {
            const emptyIdx = this.slots.findIndex((s, idx) => idx < 9 && !s);
            if (emptyIdx !== -1) {
                this.slots[emptyIdx] = { ...ITEM_REGISTRY.item_bamboo_rod };
            } else if (!this.slots[4]) {
                this.slots[4] = { ...ITEM_REGISTRY.item_bamboo_rod };
            }
        }

        this.renderHotbar();
    }

    applyServerInventory(snapshot) {
        if (!Array.isArray(snapshot?.inventory)) return;
        const revision = snapshot.inventoryRevision;
        if (Number.isInteger(revision) && this.inventoryRevision !== null && revision < this.inventoryRevision) return;
        if (Number.isInteger(revision)) this.inventoryRevision = revision;
        this.inventoryEpoch++;
        const oldItem = this.slots[this.equippedSlot];
        this.slots = Array.from({ length: 36 }, (_, index) => snapshot.inventory[index] || null);
        const equippedItem = snapshot.equippedItem;
        const savedIndex = equippedItem?.slotIndex;
        const equippedSlot = savedIndex >= 0 && savedIndex < 9 && this.slots[savedIndex]?.id === equippedItem.id
            ? savedIndex : this.slots.slice(0, 9).findIndex(item => item && item.id === equippedItem?.id);
        this.equippedSlot = equippedSlot === -1 ? null : equippedSlot;
        if (this.equippedSlot !== null) this.selectedSlot = this.equippedSlot;
        const heldItem = this.slots[this.equippedSlot];
        if (heldItem && heldItem.id !== oldItem?.id) window.openWorld3D?.equipHandheldItem(heldItem);
        if (!heldItem && oldItem) window.openWorld3D?.unequipHandheldItem();
        if (typeof snapshot.teleCoins === "number") this.setTeleCoins(snapshot.teleCoins);
        this.renderHotbar();
        if (this.isInventoryOpen) this.renderInventoryModal();
    }

    saveInventory() {
        const equipped = this.slots[this.equippedSlot];
        if (this.inventoryRevision === null) {
            try { localStorage.setItem('teleterm_player_inventory', JSON.stringify(this.slots)); } catch (error) {}
            return this.inventoryWriteQueue;
        }
        const inventory = this.slots.slice();
        const equippedItem = equipped ? { id: equipped.id, slotIndex: this.equippedSlot } : null;
        const epoch = this.inventoryEpoch;
        this.inventoryWriteQueue = this.inventoryWriteQueue.then(async () => {
            if (epoch !== this.inventoryEpoch) return;
            try {
                const response = await fetch('/api/dev/inventory', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ inventory, equippedItem, inventoryRevision: this.inventoryRevision })
                });
                const snapshot = await response.json();
                if (epoch !== this.inventoryEpoch) return;
                if (snapshot.success) this.inventoryRevision = snapshot.inventoryRevision;
                else if (snapshot.inventory) this.applyServerInventory(snapshot);
            } catch (error) {
                if (epoch === this.inventoryEpoch) await this.loadInventory();
            }
        });
        return this.inventoryWriteQueue;
    }

    selectSlot(slotIndex) {
        if (slotIndex < 0 || slotIndex >= 9) return;
        this.selectedSlot = slotIndex;
        const item = this.slots[slotIndex];

        if (item) {
            this.equip(slotIndex);
            this.showItemTitleBanner(item);
        } else if (this.equippedSlot !== null) {
            this.unequip();
        } else {
            this.showItemTitleBanner(null);
            this.renderHotbar();
        }
        if (this.isInventoryOpen) this.renderInventoryModal();
    }

    showItemTitleBanner(item) {
        if (!this.titleBannerEl) {
            this.titleBannerEl = document.getElementById('hotbar-item-title-banner');
            if (!this.titleBannerEl) return;
        }

        if (this.titleBannerTimer) {
            clearTimeout(this.titleBannerTimer);
            this.titleBannerTimer = null;
        }

        if (!item) {
            this.titleBannerEl.classList.add('hidden');
            this.titleBannerEl.classList.remove('fading');
            this.titleBannerEl.textContent = '';
            return;
        }

        const i18n = window.TeleTermI18n;
        const isVi = i18n && i18n.getLanguage() === 'vi';
        const itemName = isVi ? (item.vi || item.name) : item.name;

        this.titleBannerEl.textContent = itemName;
        this.titleBannerEl.classList.remove('hidden');
        this.titleBannerEl.classList.remove('fading');

        // Short fade-in, brief visibility (1.5s), fade-out (Section 7)
        this.titleBannerTimer = setTimeout(() => {
            this.titleBannerEl.classList.add('fading');
            this.titleBannerTimer = setTimeout(() => {
                this.titleBannerEl.classList.add('hidden');
                this.titleBannerEl.classList.remove('fading');
                this.titleBannerTimer = null;
            }, 400);
        }, 1500);
    }

    equip(slotIndex) {
        if (slotIndex < 0 || slotIndex >= 9) return;
        const item = this.slots[slotIndex];
        if (!item) return;

        this.equippedSlot = slotIndex;
        this.selectedSlot = slotIndex;

        if (window.openWorld3D) {
            window.openWorld3D.equipHandheldItem(item);
        }
        this.renderHotbar();
        window.dispatchEvent(new CustomEvent('teleterm:hotbar-select', { detail: { item } }));

        this.saveInventory();
    }

    unequip() {
        if (this.equippedSlot === null) return;
        this.equippedSlot = null;
        this.showItemTitleBanner(null);
        this.renderHotbar();

        if (window.openWorld3D) {
            window.openWorld3D.unequipHandheldItem();
        }

        this.saveInventory();
    }

    toggleSlot(slotIndex) {
        if (slotIndex < 0 || slotIndex >= 9) return;
        if (this.equippedSlot === slotIndex) {
            this.unequip();
        } else {
            this.selectSlot(slotIndex);
        }
    }

    equipSlot(slotIndex) {
        return this.equip(slotIndex);
    }

    useEquippedItem() {
        return window.openWorld3D?.useEquippedDrink() ?? false;
    }

    addItem(itemDef) {
        const fullDef = ITEM_REGISTRY[itemDef.id] || itemDef;
        // Check hotbar first (0..8), then storage (9..35)
        let emptyIdx = this.slots.slice(0, 9).findIndex(s => s === null);
        if (emptyIdx === -1) {
            emptyIdx = this.slots.findIndex(s => s === null);
        }

        const i18n = window.TeleTermI18n;
        if (emptyIdx === -1) {
            const fullMsg = i18n ? i18n.t('toast_vending_full') : 'Inventory full (36/36 slots)!';
            if (window.openWorld3D?.onToast) window.openWorld3D.onToast(fullMsg, 'warning');
            return false;
        }

        this.slots[emptyIdx] = { ...fullDef, slotIndex: emptyIdx };
        this.renderHotbar();
        if (this.isInventoryOpen) this.renderInventoryModal();
        this.saveInventory();
        return true;
    }

    removeItem(slotIndex) {
        if (slotIndex < 0 || slotIndex >= 36) return;
        if (this.equippedSlot === slotIndex) {
            this.equippedSlot = null;
            window.openWorld3D?.unequipHandheldItem();
        }
        this.slots[slotIndex] = null;
        this.renderHotbar();
        if (this.isInventoryOpen) this.renderInventoryModal();
        this.saveInventory();
    }

    swapSlots(fromIndex, toIndex) {
        if (fromIndex < 0 || fromIndex >= 36 || toIndex < 0 || toIndex >= 36) return;
        if (fromIndex === toIndex) return;

        const temp = this.slots[fromIndex];
        this.slots[fromIndex] = this.slots[toIndex];
        this.slots[toIndex] = temp;

        // Synchronize equipped slot if affected
        if (this.equippedSlot === fromIndex) {
            this.equippedSlot = toIndex < 9 ? toIndex : null;
            if (this.equippedSlot === null && window.openWorld3D) {
                window.openWorld3D.unequipHandheldItem();
            }
        } else if (this.equippedSlot === toIndex) {
            this.equippedSlot = fromIndex < 9 ? fromIndex : null;
            if (this.equippedSlot === null && window.openWorld3D) {
                window.openWorld3D.unequipHandheldItem();
            }
        }

        if (this.selectedSlot === fromIndex) {
            this.selectedSlot = toIndex < 9 ? toIndex : null;
        } else if (this.selectedSlot === toIndex) {
            this.selectedSlot = fromIndex < 9 ? fromIndex : null;
        }

        this.renderHotbar();
        if (this.isInventoryOpen) this.renderInventoryModal();
        this.saveInventory();
    }

    toggleInventory() {
        if (this.isInventoryOpen) this.closeInventory();
        else this.openInventory();
    }

    openInventory() {
        if (!this.modalEl) {
            this.modalEl = document.getElementById('modal-player-inventory');
        }
        if (!this.modalEl) return;

        this.isInventoryOpen = true;
        this.selectedSwapSlot = null;
        this.modalEl.classList.remove('hidden');
        this.modalEl.style.display = 'flex';
        this.renderInventoryModal();
    }

    closeInventory() {
        if (this.modalEl) {
            this.modalEl.classList.add('hidden');
            this.modalEl.style.display = 'none';
        }
        this.isInventoryOpen = false;
        this.selectedSwapSlot = null;
    }

    // A seated, jumping or dancing avatar keeps the item equipped, but stows its mesh.
    visibleHeldSlot() {
        const world = window.openWorld3D;
        if (this.equippedSlot === null || !world?.handheldItemMesh?.visible) return null;
        return world.equippedItemDef?.id === this.getEquippedItem()?.id ? this.equippedSlot : null;
    }

    syncHeldVisibility() {
        if (this.visibleHeldSlot() === this.renderedHeldSlot) return;
        this.renderHotbar();
        if (this.isInventoryOpen) this.renderInventoryModal();
    }

    renderHotbar() {
        if (!this.hotbarContainer) {
            this.hotbarContainer = document.getElementById('hotbar-slots-container');
            if (!this.hotbarContainer) return;
        }

        const i18n = window.TeleTermI18n;
        const isVi = i18n && i18n.getLanguage() === 'vi';
        this.hotbarContainer.innerHTML = '';
        this.renderedHeldSlot = this.visibleHeldSlot();

        for (let i = 0; i < 9; i++) {
            const slotEl = document.createElement('div');
            const isSelected = (this.selectedSlot === i);
            const isEquipped = (this.renderedHeldSlot === i);

            slotEl.className = 'inventory-slot' + (isSelected ? ' selected' : '') + (isEquipped ? ' active' : '');
            slotEl.setAttribute('data-slot-index', i);

            const keyEl = document.createElement('span');
            keyEl.className = 'slot-key';
            keyEl.textContent = `${i + 1}`;
            slotEl.appendChild(keyEl);

            const item = this.slots[i];
            if (item) {
                const iconEl = document.createElement('span');
                iconEl.className = 'slot-icon';
                iconEl.innerHTML = itemArt(item, 25) || window.TeleTermIcons?.render(item.icon || ITEM_REGISTRY[item.id]?.icon || 'package', { size: 20 }) || '';
                slotEl.appendChild(iconEl);

                const itemName = isVi ? (item.vi || item.name) : item.name;
                const isDrink = Object.hasOwn(DRINKS, item.id) || item.id === 'reward_coffee_mug';
                const hint = isDrink ? (isVi ? 'Chọn rồi nhấn một lần để uống' : 'Equip, then click once to drink')
                    : (isVi ? 'Cầm hoặc cất' : 'Equip or stow');
                const slotTitle = `${itemName} [${i + 1}] — ${hint}`;
                slotEl.setAttribute('title', slotTitle);

                if (isEquipped) {
                    const badge = document.createElement('span');
                    badge.className = 'slot-equipped-badge';
                    badge.textContent = isVi ? 'CẦM' : 'HELD';
                    slotEl.appendChild(badge);
                }
            } else {
                slotEl.setAttribute('title', isVi ? `Ô trống [${i + 1}]` : `Empty slot [${i + 1}]`);
            }

            slotEl.addEventListener('click', (e) => {
                e.stopPropagation();
                this.toggleSlot(i);
            });

            this.hotbarContainer.appendChild(slotEl);
        }
    }

    renderInventoryModal() {
        if (!this.storageContainer) this.storageContainer = document.getElementById('inventory-storage-grid');
        if (!this.modalHotbarContainer) this.modalHotbarContainer = document.getElementById('inventory-hotbar-grid');
        if (!this.storageContainer || !this.modalHotbarContainer) return;

        const i18n = window.TeleTermI18n;
        const isVi = i18n && i18n.getLanguage() === 'vi';

        // Render 27 Storage Slots (9..35)
        this.storageContainer.innerHTML = '';
        for (let i = 9; i < 36; i++) {
            const slotEl = this.createModalSlotElement(i, isVi);
            this.storageContainer.appendChild(slotEl);
        }

        // Render 9 Hotbar Slots (0..8)
        this.modalHotbarContainer.innerHTML = '';
        for (let i = 0; i < 9; i++) {
            const slotEl = this.createModalSlotElement(i, isVi);
            this.modalHotbarContainer.appendChild(slotEl);
        }

        // Subtle mobile horizontal-scroll hint when 9 columns scroll horizontally
        let hint = this.storageContainer.parentElement?.querySelector('.inv-scroll-hint');
        if (!hint && this.storageContainer.parentElement) {
            hint = document.createElement('div');
            hint.className = 'inv-scroll-hint';
            this.storageContainer.after(hint);
        }
        if (hint) {
            hint.textContent = isVi ? '← Vuốt ngang để xem đủ 9 ô →' : '← Swipe sideways to see all 9 columns →';
        }
    }

    createModalSlotElement(index, isVi) {
        const item = this.slots[index];
        const isHotbar = index < 9;
        const isEquipped = (this.visibleHeldSlot() === index);
        const isSwapSource = (this.selectedSwapSlot === index);

        const slotEl = document.createElement('div');
        slotEl.className = 'modal-inv-slot' +
            (isHotbar ? ' is-hotbar-slot' : '') +
            (isEquipped ? ' is-equipped' : '') +
            (isSwapSource ? ' is-swap-selected' : '');
        slotEl.setAttribute('data-slot-index', index);
        slotEl.draggable = item !== null;

        if (isHotbar) {
            const keyTag = document.createElement('span');
            keyTag.className = 'modal-slot-key-tag';
            keyTag.textContent = `${index + 1}`;
            slotEl.appendChild(keyTag);
        }

        if (item) {
            const iconEl = document.createElement('span');
            iconEl.className = 'modal-slot-icon';
            iconEl.innerHTML = itemArt(item, 27) || window.TeleTermIcons?.render(item.icon || ITEM_REGISTRY[item.id]?.icon || 'package', { size: 22 }) || '';
            slotEl.appendChild(iconEl);

            const itemName = isVi ? (item.vi || item.name) : item.name;
            slotEl.setAttribute('title', itemName);

            if (isEquipped) {
                const badge = document.createElement('span');
                badge.className = 'modal-slot-badge';
                badge.textContent = isVi ? 'CẦM' : 'HELD';
                slotEl.appendChild(badge);
            }
        } else {
            slotEl.setAttribute('title', isVi ? 'Ô trống' : 'Empty');
        }

        // HTML5 Drag and Drop Handlers
        slotEl.addEventListener('dragstart', (e) => {
            if (!this.slots[index]) {
                e.preventDefault();
                return;
            }
            this.draggedSlotIndex = index;
            slotEl.classList.add('is-dragging');
            e.dataTransfer.setData('text/plain', String(index));
            e.dataTransfer.effectAllowed = 'move';
        });

        slotEl.addEventListener('dragend', () => {
            slotEl.classList.remove('is-dragging');
            this.draggedSlotIndex = null;
        });

        slotEl.addEventListener('dragover', (e) => {
            e.preventDefault();
            e.dataTransfer.dropEffect = 'move';
            slotEl.classList.add('drag-over');
        });

        slotEl.addEventListener('dragleave', () => {
            slotEl.classList.remove('drag-over');
        });

        slotEl.addEventListener('drop', (e) => {
            e.preventDefault();
            slotEl.classList.remove('drag-over');
            const from = this.draggedSlotIndex !== null ? this.draggedSlotIndex : parseInt(e.dataTransfer.getData('text/plain'), 10);
            if (!isNaN(from) && from !== index) {
                this.swapSlots(from, index);
            }
        });

        // Click-to-swap fallback (mobile touch and accessibility)
        slotEl.addEventListener('click', (e) => {
            e.stopPropagation();
            if (this.selectedSwapSlot === null) {
                if (this.slots[index]) {
                    this.selectedSwapSlot = index;
                    this.renderInventoryModal();
                }
            } else {
                const from = this.selectedSwapSlot;
                this.selectedSwapSlot = null;
                this.swapSlots(from, index);
            }
        });

        return slotEl;
    }

    getEquippedItem() {
        if (this.equippedSlot === null) return null;
        return this.slots[this.equippedSlot] || null;
    }
}

// Global singleton instance
export const playerInventory = new PlayerInventory();
if (typeof window !== 'undefined') {
    window.playerInventory = playerInventory;
    window.TeleTermDrinks = DRINKS;
    window.GRIP_PROFILES = GRIP_PROFILES;
    window.ITEM_REGISTRY = ITEM_REGISTRY;
}
