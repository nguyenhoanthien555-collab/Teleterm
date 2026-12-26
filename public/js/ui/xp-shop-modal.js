/**
 * TELETERM 3D — CYBERPUNK XP REWARD SHOP MODAL
 * Spend hard-earned XP from Quests & Vibe Harmony dances to unlock:
 * - Hidden Anime LUT Filters (Emerald Matrix, Sunset Synthwave)
 * - Custom Floor Aura Rings (Magenta Pulse, Solar Gold, Prism Rainbow)
 * - Exclusive Character Emotes (Electro Spin, Cyber Bow)
 *
 * Integrated with IndexedDB persistenceManager & Optimistic UI caching.
 * Keybind: [K]
 */

export class XpShopModal {
    constructor(persistenceManager) {
        this.persistenceManager = persistenceManager;
        this.isOpen = false;
        this.userXp = 0;
        this.unlockedItems = new Set();
        this.activeAura = null;
        this.activeLut = null;

        this.catalog = [
            {
                id: 'lut_emerald',
                type: 'lut',
                name: 'Emerald Matrix',
                nameVi: 'Xanh Ma Trận (Matrix Green)',
                cost: 400,
                desc: 'Bộ lọc Anime LUT tông xanh ngọc ma trận cyberpunk hoài niệm.',
                iconName: 'sparkles',
                iconColor: '#10b981'
            },
            {
                id: 'lut_synthwave',
                type: 'lut',
                name: 'Sunset Synthwave',
                nameVi: 'Hồng Tím Synthwave (80s Neon)',
                cost: 600,
                desc: 'Phối màu rực rỡ tím hồng phong cách Retrowave hoàng hôn.',
                iconName: 'sparkles',
                iconColor: '#d946ef'
            },
            {
                id: 'aura_magenta',
                type: 'aura',
                name: 'Magenta Pulse Aura',
                nameVi: 'Vòng Neon Hồng Tím (Magenta Pulse)',
                cost: 500,
                desc: 'Vòng hào quang neon phát sáng dưới chân khi đứng yên hoặc nhảy múa.',
                colorHex: '#d946ef',
                iconName: 'sun-moon',
                iconColor: '#d946ef'
            },
            {
                id: 'aura_gold',
                type: 'aura',
                name: 'Solar Gold Aura',
                nameVi: 'Hào Quang Vàng Kim (Solar Gold)',
                cost: 750,
                desc: 'Hào quang hoàng kim phát quang uy quyền của Developer kỳ cựu.',
                colorHex: '#eab308',
                iconName: 'sun',
                iconColor: '#eab308'
            },
            {
                id: 'aura_rainbow',
                type: 'aura',
                name: 'Prism Rainbow Aura',
                nameVi: 'Lục Sắc Biến Ảo (Prism Rainbow)',
                cost: 1200,
                desc: 'Vòng hào quang đa sắc xoay vòng liên tục theo chu kỳ thời gian.',
                colorHex: 'rainbow',
                iconName: 'flame',
                iconColor: '#38bdf8'
            },
            {
                id: 'emote_electro_spin',
                type: 'emote',
                name: 'Electro Spin',
                nameVi: 'Vũ Điệu Xoay Điện Tử (Electro Spin)',
                cost: 800,
                desc: 'Động tác nhảy xoay vòng 360 độ kết hợp nhịp điệu bass điện tử.',
                iconName: 'music',
                iconColor: '#00f0ff'
            },
            {
                id: 'emote_cyber_bow',
                type: 'emote',
                name: 'Cyber Bow',
                nameVi: 'Cúi Chào Công Nghệ (Cyber Bow)',
                cost: 450,
                desc: 'Động tác cúi chào trang trọng của cư dân Cyberpunk.',
                iconName: 'award',
                iconColor: '#a855f7'
            }
        ];

        this.initDOM();
        this.initKeybinds();
        this.loadProfile();
    }

    async loadProfile() {
        if (!this.persistenceManager) return;
        const profile = await this.persistenceManager.getUserProfile() || {};
        this.userXp = profile.xp || 650; // default initial test allowance if empty
        if (profile.unlockedShopItems) {
            this.unlockedItems = new Set(profile.unlockedShopItems);
        }
        this.activeAura = profile.activeAura || null;
        this.activeLut = profile.activeLut || null;
    }

    async saveProfile() {
        if (!this.persistenceManager) return;
        const profile = await this.persistenceManager.getUserProfile() || {};
        profile.xp = this.userXp;
        profile.unlockedShopItems = Array.from(this.unlockedItems);
        profile.activeAura = this.activeAura;
        profile.activeLut = this.activeLut;
        await this.persistenceManager.saveUserProfile(profile);
    }

    initDOM() {
        this.modal = document.createElement('div');
        this.modal.id = 'xp-shop-modal';
        this.modal.className = 'xp-shop-container hidden';
        this.modal.innerHTML = `
            <div class="xp-shop-backdrop"></div>
            <div class="xp-shop-card">
                <div class="xp-shop-header">
                    <div class="xp-shop-title-group">
                        <span class="xp-shop-badge" id="xp-shop-badge-text">Progression Rewards</span>
                        <h2><span class="tt-icon" data-icon="shopping-bag" data-size="20" style="margin-right:8px;color:#efbb72;"></span><span id="xp-shop-title-text">XP Reward Shop</span></h2>
                    </div>
                    <div class="xp-shop-header-right">
                        <div class="xp-shop-balance">
                            <span id="xp-shop-balance-label">XP:</span>
                            <b id="xp-shop-balance-val">0 XP</b>
                        </div>
                        <button type="button" class="xp-shop-close-btn" id="xp-shop-close-btn" aria-label="Close"><span class="tt-icon" data-icon="x" data-size="18"></span></button>
                    </div>
                </div>

                <div class="xp-shop-tabs">
                    <button type="button" class="xp-tab-btn active" data-tab="all">All</button>
                    <button type="button" class="xp-tab-btn" data-tab="lut">Filters</button>
                    <button type="button" class="xp-tab-btn" data-tab="aura">Auras</button>
                    <button type="button" class="xp-tab-btn" data-tab="emote">Emotes</button>
                </div>

                <div class="xp-shop-grid" id="xp-shop-grid">
                    <!-- Items rendered dynamically -->
                </div>

                <div class="xp-shop-footer">
                    <span><span class="tt-icon" data-icon="lightbulb" data-size="14" style="margin-right:6px;color:#efbb72;"></span><span id="xp-shop-footer-text">Earn XP from quests or group dances (+50 XP).</span></span>
                </div>
            </div>
        `;

        this.injectStyles();
        document.body.appendChild(this.modal);

        // Bind events
        this.modal.querySelector('#xp-shop-close-btn').addEventListener('click', () => this.close());
        this.modal.querySelector('.xp-shop-backdrop').addEventListener('click', () => this.close());

        const tabBtns = this.modal.querySelectorAll('.xp-tab-btn');
        tabBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                tabBtns.forEach(b => b.classList.remove('active'));
                btn.classList.add('active');
                this.renderGrid(btn.dataset.tab);
            });
        });

        window.TeleTermIcons?.hydrate(this.modal);
        window.addEventListener('teleterm-language-changed', () => {
            if (this.isOpen) {
                this.localize();
                this.renderGrid(this.modal.querySelector('.xp-tab-btn.active')?.dataset.tab || 'all');
            }
        });
    }

    isVi() {
        return window.TeleTermI18n?.getLanguage?.() === 'vi';
    }

    localize() {
        const vi = this.isVi();
        const badge = this.modal.querySelector('#xp-shop-badge-text');
        const title = this.modal.querySelector('#xp-shop-title-text');
        const balLbl = this.modal.querySelector('#xp-shop-balance-label');
        const footer = this.modal.querySelector('#xp-shop-footer-text');
        const closeBtn = this.modal.querySelector('#xp-shop-close-btn');
        if (badge) badge.textContent = vi ? 'Phần thưởng tiến trình' : 'Progression Rewards';
        if (title) title.textContent = vi ? 'Cửa hàng đổi thưởng XP' : 'XP Reward Shop';
        if (balLbl) balLbl.textContent = vi ? 'Số dư:' : 'XP:';
        if (closeBtn) closeBtn.setAttribute('aria-label', vi ? 'Đóng' : 'Close');
        if (footer) {
            footer.innerHTML = vi
                ? 'Nhận thêm XP từ <b>nhiệm vụ theo giờ</b> hoặc nhảy cùng NPC để đạt <b>Hòa điệu (+50 XP)</b>.'
                : 'Earn more XP from <b>hourly quests</b> or dancing with NPCs for <b>Harmony (+50 XP)</b>.';
        }
        const labels = {
            all: vi ? 'Tất cả' : 'All',
            lut: vi ? 'Bộ lọc' : 'Filters',
            aura: vi ? 'Hào quang' : 'Auras',
            emote: vi ? 'Cử chỉ' : 'Emotes'
        };
        this.modal.querySelectorAll('.xp-tab-btn').forEach(btn => {
            btn.textContent = labels[btn.dataset.tab] || btn.textContent;
        });
    }

    injectStyles() {
        const style = document.createElement('style');
        style.textContent = `
            .xp-shop-container {
                position: fixed;
                inset: 0;
                display: flex; align-items: center; justify-content: center;
                padding: 12px; box-sizing: border-box;
                z-index: 99999;
                font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
            }
            .xp-shop-container.hidden { display: none !important; }
            .xp-shop-backdrop {
                position: absolute; inset: 0;
                background: rgba(10, 27, 25, 0.8);
                backdrop-filter: blur(10px);
            }
            .xp-shop-card {
                position: relative;
                width: min(900px, 100%);
                max-height: 88dvh;
                background: #132d29;
                border: 1px solid rgba(230, 203, 144, 0.36);
                border-radius: 16px;
                box-shadow: 0 20px 52px rgba(6, 23, 18, 0.65);
                display: flex; flex-direction: column;
                overflow: hidden;
            }
            .xp-shop-header {
                display: flex; align-items: center; justify-content: space-between;
                flex-wrap: wrap; gap: 10px 14px; flex-shrink: 0;
                padding: 16px 20px;
                border-bottom: 1px solid rgba(230, 203, 144, 0.18);
                background: linear-gradient(90deg, rgba(239, 187, 114, 0.1), transparent);
            }
            .xp-shop-title-group { min-width: 0; flex: 1 1 190px; }
            .xp-shop-header-right {
                display: flex; align-items: center; gap: 10px; flex-shrink: 0;
            }
            .xp-shop-badge {
                font-size: 10.5px; letter-spacing: 0.12em; color: #efbb72; font-weight: 700; text-transform: uppercase;
            }
            .xp-shop-header h2 {
                margin: 2px 0 0 0; font-size: 19px; color: #fff8e8; font-weight: 600;
                display: flex; align-items: center; letter-spacing: -0.01em;
            }
            .xp-shop-balance {
                display: inline-flex; align-items: center; gap: 6px; white-space: nowrap; flex-shrink: 0;
                background: rgba(239, 187, 114, 0.14);
                border: 1px solid rgba(239, 187, 114, 0.42);
                padding: 6px 12px; border-radius: 20px;
                color: #cedacf; font-size: 12px; font-weight: 600;
            }
            .xp-shop-balance b { color: #ffda91; font-size: 14px; font-family: 'JetBrains Mono', monospace; }
            .xp-shop-close-btn {
                display: inline-flex; align-items: center; justify-content: center;
                min-width: 44px; min-height: 44px; width: 44px; height: 44px; flex-shrink: 0;
                background: rgba(255, 255, 255, 0.06);
                border: 1px solid rgba(230, 203, 144, 0.25);
                border-radius: 10px; color: #fff8e8; font-size: 20px; cursor: pointer;
                transition: background-color 0.15s ease, border-color 0.15s ease;
            }
            .xp-shop-close-btn:hover { background: rgba(173, 68, 44, 0.35); border-color: #e66d48; }
            .xp-shop-tabs {
                display: flex; flex-shrink: 0; gap: 8px; padding: 10px 20px;
                overflow-x: auto; -webkit-overflow-scrolling: touch; scrollbar-width: none;
                background: rgba(10, 27, 25, 0.55);
                border-bottom: 1px solid rgba(230, 203, 144, 0.14);
            }
            .xp-shop-tabs::-webkit-scrollbar { display: none; }
            .xp-tab-btn {
                flex-shrink: 0; white-space: nowrap; min-height: 40px;
                background: #1d3933; border: 1px solid rgba(230, 203, 144, 0.18);
                color: #cedacf; padding: 6px 14px; border-radius: 8px; cursor: pointer; font-size: 13px; font-weight: 600;
                transition: background-color 0.15s ease, border-color 0.15s ease, color 0.15s ease;
            }
            .xp-tab-btn.active, .xp-tab-btn:hover {
                background: rgba(239, 187, 114, 0.18); border-color: #efbb72; color: #ffda91;
            }
            .xp-shop-grid {
                flex: 1; overflow-y: auto; min-height: 0;
                display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr));
                gap: 12px; padding: 16px 20px;
            }
            .xp-shop-item-card {
                background: #1d3933;
                border: 1px solid rgba(230, 203, 144, 0.18);
                border-radius: 12px; padding: 14px;
                display: flex; flex-direction: column; justify-content: space-between;
                transition: transform 0.15s ease, border-color 0.15s ease;
            }
            .xp-shop-item-card:hover {
                transform: translateY(-2px);
                border-color: rgba(239, 187, 114, 0.55);
            }
            .xp-item-top { display: flex; gap: 10px; margin-bottom: 8px; align-items: center; }
            .xp-item-icon { font-size: 24px; flex-shrink: 0; }
            .xp-item-name { font-size: 14px; font-weight: 600; color: #fff8e8; }
            .xp-item-desc { font-size: 12px; color: #cedacf; line-height: 1.45; margin-bottom: 12px; }
            .xp-item-action { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-top: auto; }
            .xp-item-price { font-size: 13px; font-weight: 700; color: #efbb72; white-space: nowrap; }
            .xp-buy-btn {
                background: #ad442c; border: 1px solid #da704c; color: #fff9eb;
                min-height: 38px; padding: 6px 14px; border-radius: 8px; font-weight: 600; cursor: pointer;
                white-space: nowrap; transition: background-color 0.15s ease;
            }
            .xp-buy-btn:hover { background: #be4b2d; }
            .xp-equip-btn {
                background: rgba(82, 163, 115, 0.2); border: 1px solid rgba(82, 163, 115, 0.55); color: #a7f3d0;
                min-height: 38px; padding: 6px 14px; border-radius: 8px; font-weight: 600; cursor: pointer;
                white-space: nowrap; transition: background-color 0.15s ease;
            }
            .xp-equip-btn:hover { background: rgba(82, 163, 115, 0.34); }
            .xp-equipped-badge {
                background: #246756; color: #fff8e8;
                padding: 5px 10px; border-radius: 8px; font-weight: 700; font-size: 11px;
                letter-spacing: 0.04em; white-space: nowrap;
            }
            .xp-shop-footer {
                flex-shrink: 0;
                padding: 10px 20px; background: rgba(10, 27, 25, 0.65);
                font-size: 12px; color: #a5b9ac; border-top: 1px solid rgba(230, 203, 144, 0.14);
            }
            @media (max-width: 520px) {
                .xp-shop-header { padding: 12px 14px; gap: 8px; }
                .xp-shop-header h2 { font-size: 16px; }
                .xp-shop-tabs { padding: 8px 14px; }
                .xp-shop-grid { padding: 12px 14px; grid-template-columns: 1fr; }
                .xp-shop-footer { padding: 8px 14px; font-size: 11.5px; }
            }
        `;
        document.head.appendChild(style);
    }

    initKeybinds() {
        window.addEventListener('keydown', (e) => {
            if (e.key === 'k' || e.key === 'K') {
                if (window.openWorld3D && window.openWorld3D.isTypingInDiegeticKiosk) return;
                // Don't open if chat or input focused
                const active = document.activeElement;
                if (active && (active.tagName === 'INPUT' || active.tagName === 'TEXTAREA')) return;

                this.toggle();
            } else if (e.key === 'Escape' && this.isOpen) {
                this.close();
            }
        });
    }

    toggle() {
        if (this.isOpen) this.close();
        else this.open();
    }

    async open() {
        await this.loadProfile();
        this.isOpen = true;
        this.localize();
        this.modal.classList.remove('hidden');
        document.getElementById('xp-shop-balance-val').innerText = `${this.userXp} XP`;
        this.renderGrid('all');
    }

    close() {
        this.isOpen = false;
        this.modal.classList.add('hidden');
    }

    renderGrid(filter = 'all') {
        const grid = document.getElementById('xp-shop-grid');
        grid.innerHTML = '';
        const vi = this.isVi();
        const typeLabel = { lut: vi ? 'Bộ lọc' : 'Filter', aura: vi ? 'Hào quang' : 'Aura', emote: vi ? 'Cử chỉ' : 'Emote' };

        const items = (filter === 'all') 
            ? this.catalog 
            : this.catalog.filter(i => i.type === filter);

        items.forEach(item => {
            const isUnlocked = this.unlockedItems.has(item.id);
            const isEquipped = (item.type === 'aura' && this.activeAura === item.id) ||
                               (item.type === 'lut' && this.activeLut === item.id);

            const iconSvg = window.TeleTermIcons
                ? window.TeleTermIcons.render(item.iconName || 'sparkles', { size: 22, color: item.iconColor || '#efbb72' })
                : '<span class="tt-icon" data-icon="sparkles" data-size="22"></span>';

            const card = document.createElement('div');
            card.className = 'xp-shop-item-card';
            card.innerHTML = `
                <div>
                    <div class="xp-item-top">
                        <span class="xp-item-icon" style="display:inline-flex;align-items:center;justify-content:center;width:40px;height:40px;border-radius:8px;background:rgba(255,255,255,0.04);border:1px solid rgba(255,255,255,0.08);">${iconSvg}</span>
                        <div>
                            <div class="xp-item-name">${vi ? item.nameVi : item.name}</div>
                            <span style="font-size: 11px; color: #a5b9ac; text-transform: uppercase; letter-spacing: 0.05em;">${typeLabel[item.type] || item.type}</span>
                        </div>
                    </div>
                    <div class="xp-item-desc">${item.desc}</div>
                </div>
                <div class="xp-item-action">
                    <span class="xp-item-price">${isUnlocked ? (vi ? 'ĐÃ SỞ HỮU' : 'OWNED') : `${item.cost} XP`}</span>
                    <div class="xp-item-btn-container"></div>
                </div>
            `;

            const btnContainer = card.querySelector('.xp-item-btn-container');

            if (!isUnlocked) {
                const buyBtn = document.createElement('button');
                buyBtn.className = 'xp-buy-btn';
                buyBtn.innerText = vi ? 'Mở khóa' : 'Unlock';
                buyBtn.onclick = () => this.buyItem(item);
                btnContainer.appendChild(buyBtn);
            } else if (isEquipped) {
                const eqBadge = document.createElement('span');
                eqBadge.className = 'xp-equipped-badge';
                eqBadge.innerText = vi ? 'ĐANG DÙNG' : 'ACTIVE';
                btnContainer.appendChild(eqBadge);
            } else {
                const equipBtn = document.createElement('button');
                equipBtn.className = 'xp-equip-btn';
                equipBtn.innerText = vi ? 'Sử dụng' : 'Use';
                equipBtn.onclick = () => this.equipItem(item);
                btnContainer.appendChild(equipBtn);
            }

            grid.appendChild(card);
        });
    }

    async buyItem(item) {
        if (this.userXp < item.cost) {
            console.warn(`[XpShopModal] Insufficient XP: need ${item.cost}, have ${this.userXp}`);
            const toast = document.createElement('div');
            toast.textContent = this.isVi()
                ? `Bạn không đủ XP! Cần ${item.cost} XP (Hiện có: ${this.userXp} XP).`
                : `Not enough XP! Need ${item.cost} XP (You have: ${this.userXp} XP).`;
            Object.assign(toast.style, {
                position: 'fixed', top: '24px', left: '50%', transform: 'translateX(-50%)',
                background: 'rgba(239, 68, 68, 0.95)', color: '#fff', padding: '10px 22px',
                borderRadius: '8px', zIndex: '999999', fontWeight: 'bold', boxShadow: '0 4px 16px rgba(0,0,0,0.5)'
            });
            document.body.appendChild(toast);
            setTimeout(() => toast.remove(), 3000);
            return;
        }

        this.userXp -= item.cost;
        this.unlockedItems.add(item.id);
        document.getElementById('xp-shop-balance-val').innerText = `${this.userXp} XP`;

        await this.saveProfile();
        this.renderGrid(document.querySelector('.xp-tab-btn.active')?.dataset.tab || 'all');
        this.equipItem(item);
    }

    async equipItem(item) {
        if (item.type === 'aura') {
            this.activeAura = item.id;
            if (window.openWorld3D && window.openWorld3D.groupEmoteSync) {
                window.openWorld3D.groupEmoteSync.setAuraColor(item.colorHex);
            }
        } else if (item.type === 'lut') {
            this.activeLut = item.id;
            if (window.photoStudioModal) {
                window.photoStudioModal._applyCanvasFilter(item.id.replace('lut_', ''));
            }
        } else if (item.type === 'emote') {
            if (window.openWorld3D && window.openWorld3D.retargeter) {
                window.openWorld3D.retargeter.setAnimation('VibeDance');
            }
        }

        await this.saveProfile();
        this.renderGrid(document.querySelector('.xp-tab-btn.active')?.dataset.tab || 'all');
    }
}
