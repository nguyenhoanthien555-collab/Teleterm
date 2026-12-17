const { test } = require('node:test');
const assert = require('node:assert/strict');
const { PlayerInventory, ITEM_REGISTRY } = require('../public/js/inventory/player-inventory.js');

class SlotElement extends EventTarget {
    children = [];
    classList = { add() {}, remove() {} };
    set innerHTML(value) { this.children.length = 0; }
    appendChild(child) { this.children.push(child); }
    setAttribute() {}
}

function setup(t) {
    const inventory = new PlayerInventory();
    inventory.slots[0] = ITEM_REGISTRY.item_bamboo_rod;
    inventory.titleBannerEl = new SlotElement();
    inventory.hotbarContainer = new SlotElement();
    const writes = [];
    inventory.saveInventory = () => writes.push(inventory.equippedSlot);
    const world = {
        canControlPlayer: () => true,
        getGameplayOverlay: () => null,
        equipHandheldItem(item) {
            this.equippedItemDef = item;
            this.handheldItemMesh = { visible: true };
        },
        unequipHandheldItem() {
            this.fishing = false;
            this.equippedItemDef = this.handheldItemMesh = null;
        }
    };
    global.window = Object.assign(new EventTarget(), { openWorld3D: world });
    global.document = { createElement: () => new SlotElement() };
    t.after(() => {
        clearTimeout(inventory.titleBannerTimer);
        delete global.window;
        delete global.document;
    });
    inventory.bindKeyboardShortcuts();
    inventory.renderHotbar();
    const press = (key, repeat = false) => window.dispatchEvent(Object.assign(new Event('keydown'), { key, repeat }));
    const tap = i => inventory.hotbarContainer.children[i].dispatchEvent(new Event('click'));
    return { inventory, world, writes, press, tap };
}

test('number key and tap both toggle gear, stow clears the title and releases the world item', t => {
    const { inventory, world, writes, press, tap } = setup(t);
    press('1');
    world.fishing = true;
    press('1', true);
    assert.equal(world.fishing, true);
    assert.equal(inventory.equippedSlot, 0);
    press('1');
    assert.equal(world.fishing, false);
    assert.equal(inventory.titleBannerTimer, null);
    assert.equal(inventory.titleBannerEl.textContent, '');
    tap(0);
    tap(0);
    tap(0);
    tap(1);
    assert.equal(inventory.selectedSlot, 1);
    assert.equal(inventory.equippedSlot, null);
    assert.deepEqual(writes, [0, null, 0, null, 0, null]);
});

test('temporary stowing updates both badges without saving or replacing unchanged slots', t => {
    const { inventory, world, writes, tap } = setup(t);
    tap(0);
    for (const visible of [true, false, true]) {
        world.handheldItemMesh.visible = visible;
        inventory.syncHeldVisibility();
        const slot = inventory.hotbarContainer.children[0];
        const modalSlot = inventory.createModalSlotElement(0, false);
        for (const el of [slot, modalSlot]) {
            assert.equal(el.children.some(child => child.textContent === 'HELD'), visible);
        }
        inventory.syncHeldVisibility();
        assert.equal(inventory.hotbarContainer.children[0], slot);
        assert.equal(inventory.equippedSlot, 0);
    }
    assert.deepEqual(writes, [0]);
});
