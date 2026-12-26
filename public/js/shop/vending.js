import { DRINKS } from './drinks.js';
import { itemArt } from '../inventory/item-art.js';

const css = `
#valley-vending {box-sizing:border-box;margin:auto;width:min(438px,96vw);padding:16px;
 max-height:95dvh;overflow:auto;background:#fff6e6;color:#342d28;border:1px solid #eac99b;
 border-radius:18px;box-shadow:0 18px 60px #17110980;font:500 14px/1.3 system-ui,sans-serif}
#valley-vending::backdrop {background:#191a19a8}
#valley-vending header,#valley-vending footer {display:flex;align-items:center;gap:10px}
#valley-vending strong {font-size:20px;letter-spacing:-.5px}
#valley-vending small {display:block;color:#a54830;font-size:11px;letter-spacing:.16em}
#valley-vending .balance {margin-left:auto;padding:6px 9px;border-radius:20px;background:#fee4ae;font-weight:700;white-space:nowrap}
#valley-vending button {font:inherit;color:inherit;border:0;cursor:pointer;border-radius:10px;background:none;touch-action:manipulation}
#valley-vending .dismiss {font-size:23px;min-width:34px;min-height:38px}
#valley-vending section {display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin:14px 0}
#valley-vending section button {display:grid;justify-items:center;align-content:center;gap:2px;border:1px solid #dfd3c0;background:#fffcf6;padding:7px 2px;font-size:13px}
#valley-vending section b {color:#a54830;font-size:12px}
#valley-vending section button[aria-pressed=true] {background:#f7e4ce;box-shadow:inset 0 0 0 2px #ad472d;border-color:#ad472d}
#valley-vending button:focus-visible {outline:3px solid #246756}
#valley-vending footer {position:sticky;bottom:-16px;background:#fff6e6;padding:8px 0}
#valley-vending output {flex:1;font-size:13px}
#valley-vending .buy {color:white;background:#246756;min-height:44px;font-weight:bold;padding:8px 14px}
#valley-vending button:disabled {opacity:.55;cursor:default}
@media (max-height:520px) {
 #valley-vending {width:min(650px,96vw);padding:9px}
 #valley-vending section {grid-template-columns:repeat(5,1fr);margin:6px 0}
 #valley-vending section button {font-size:12px;padding:3px}
 #valley-vending footer {bottom:-9px}
}
/* Modal dialogs are in the browser top layer, outside the rotated game. */
@media (orientation:portrait) and (max-width:900px) {
 body.force-landscape #valley-vending {
    position:fixed;inset:auto;left:50%;top:50%;margin:0;
    transform:translate(-50%,-50%) rotate(90deg);
    max-width:96dvh;max-height:95dvw;
 }
}
@media (orientation:portrait) and (max-width:520px) {
 body.force-landscape #valley-vending {width:min(650px,96dvh);padding:9px}
 body.force-landscape #valley-vending section {grid-template-columns:repeat(5,1fr);margin:6px 0}
 body.force-landscape #valley-vending section button {font-size:12px;padding:3px}
 body.force-landscape #valley-vending footer {bottom:-9px}
}
`;

// A lost response is ambiguous. Reuse its receipt when retrying that drink.
const pending = new Map();
async function purchase(inventory, drink) {
    await inventory.inventoryWriteQueue;
    if (inventory.inventoryRevision == null && !document.body.classList.contains('game-only')) {
        if (inventory.getTeleCoins() < drink.price) return {error:'insufficient_coins'};
        const slotIndex = inventory.slots.findIndex(item => !item);
        if (!inventory.addItem(drink)) return {error:'inventory_full'};
        inventory.setTeleCoins(inventory.getTeleCoins() - drink.price);
        return {slotIndex};
    }
    const operationId = pending.get(drink.id) || window.multiplayerClient?.createInventoryOperationId?.()
        || Array.from(crypto.getRandomValues(new Uint32Array(4)), n => n.toString(16)).join('-');
    pending.set(drink.id, operationId);
    const response = await fetch('/api/dev/vending/vend', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ operationId, itemId: drink.id }), signal: AbortSignal.timeout(8000)
    });
    const data = await response.json();
    if (response.status < 500) pending.delete(drink.id);
    inventory.applyServerInventory(data);
    return response.ok && data.success ? {slotIndex:data.slotIndex} : {error:data.error || 'unavailable'};
}

export function openVending(world) {
    const inventory = window.playerInventory;
    if (!inventory || document.getElementById('valley-vending')) return;
    const vi = window.TeleTermI18n?.getLanguage() === 'vi';
    const name = drink => vi ? drink.vi : drink.name;
    const dialog = document.createElement('dialog');
    dialog.id = 'valley-vending';
    dialog.setAttribute('aria-labelledby', 'valley-drink-title');
    dialog.innerHTML = `<style>${css}</style>
      <header><div><small>谷の茶屋</small><strong id="valley-drink-title">${vi ? 'Quầy nước' : 'Valley drinks'}</strong></div>
      <span class="balance" title="TeleCoins">◉ <span class="telecoins-amount">${inventory.getTeleCoins()}</span> TC</span>
      <button class="dismiss" aria-label="${vi ? 'Đóng' : 'Close'}">×</button></header>
      <section>${Object.values(DRINKS).map(drink =>
        `<button data-drink="${drink.id}">${itemArt(drink, 38)}${name(drink)}<b>${drink.price} TC</b></button>`
      ).join('')}</section>
      <footer><output aria-live="polite"></output><button class="buy"></button></footer>`;
    const choices = dialog.querySelectorAll('[data-drink]');
    const buy = dialog.querySelector('.buy');
    const status = dialog.querySelector('output');
    const close = dialog.querySelector('.dismiss');
    let selected;
    function select(drink) {
        selected = drink;
        for (const button of choices) button.setAttribute('aria-pressed', String(button.dataset.drink === drink.id));
        status.textContent = name(drink);
        buy.textContent = `${vi ? 'Mua' : 'Buy'} · ${drink.price} TC`;
    }
    for (const button of choices) button.onclick = () => select(DRINKS[button.dataset.drink]);
    select(DRINKS.drink_green_tea);
    close.onclick = () => dialog.close();
    dialog.oncancel = event => { if (buy.disabled) event.preventDefault(); };
    dialog.onclose = () => dialog.remove();
    dialog.onkeydown = event => event.stopPropagation();
    buy.onclick = async () => {
        if (buy.disabled) return;
        const drink = selected;
        for (const button of dialog.querySelectorAll('button')) button.disabled = true;
        status.textContent = vi ? 'Đang mua…' : 'Purchasing…';
        const {error, slotIndex} = await purchase(inventory, drink).catch(() => ({error:'unavailable'}));
        if (error) {
            status.textContent = ({
                inventory_full: vi ? 'Túi đồ đã đầy.' : 'Inventory full.',
                insufficient_coins: vi ? 'Không đủ TeleCoins.' : 'Not enough TeleCoins.'
            })[error] || (vi ? 'Vui lòng thử lại.' : 'Please retry.');
            for (const button of dialog.querySelectorAll('button')) button.disabled = false;
            buy.focus();
            return;
        }
        dialog.close();
        world.playVendingSound();
        const inBar = Number.isInteger(slotIndex) && slotIndex >= 0 && slotIndex < 9 &&
            inventory.slots[slotIndex]?.id === drink.id;
        let hint = vi ? 'Trong túi' : 'In bag';
        if (inBar && inventory.equippedSlot == null) {
            inventory.equipSlot(slotIndex);
            hint = world.isMobileDevice ? (vi ? 'Chạm Uống' : 'Tap Drink') : (vi ? 'Nhấp chuột phải' : 'Right-click to drink');
        } else if (inBar) {
            hint = (vi ? 'Ô ' : 'Slot ') + (slotIndex + 1);
        }
        inventory.showItemTitleBanner({name: name(drink) + ' · ' + hint});
        void world.questManager?.recordEvent('hold_item', { itemId: drink.id });
    };
    document.body.appendChild(dialog);
    dialog.showModal();
    dialog.querySelector('[aria-pressed=true]').focus();
}
