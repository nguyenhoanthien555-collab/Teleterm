// Only static paths and colors are interpolated here. Saved inventories may
// predate the art, so choose it by id without touching signed-off slot data.
const art = {
    drink_water_bottle: '<path fill="#9fe2ff" d="M13 5h6v4l4 5v13q0 2-2 2H11q-2 0-2-2V14l4-5Z"/><path fill="#4381ca" d="M12 3h8v4h-8zM9 16h14v8H9z"/><path fill="white" stroke="none" d="M16 17q-5 6 0 6t0-6"/>',
    drink_ramune: '<path fill="#51c7d9" d="M12 5h8l-1 4q5 4 1 8l2 3v9H10v-9l2-3q-4-4 1-8Z"/><path fill="#234c97" d="M11 2h10v5H11zM10 20h12v6H10z"/><circle cx="16" cy="13" r="2.8" fill="#fff"/>',
    drink_milk: '<path fill="#fff9dc" d="M8 10l5-6h8l3 6v18H8z"/><path fill="#7bacd9" d="M8 10h16v4H8zM8 23h16v5H8zM13 4h8V2h-8z"/><path fill="#5f88af" stroke="none" d="M16 15q-6 7 0 7t0-7"/>',
    drink_juice: '<path fill="none" stroke="#f9bc41" stroke-width="3" d="M19 12V5l7-3"/><path fill="#f3a030" d="M8 9h16v20H8z"/><circle fill="#ffda6c" cx="16" cy="20" r="5"/><path fill="#4b9652" d="M16 16q-1-6 6-4q-1 4-6 4"/>',
    reward_coffee_mug: '<path stroke="#fff5df" stroke-width="3" fill="none" d="M21 13q14-2 4 8h-4M10 8l2-4m4 4 2-4"/><path fill="#93bbca" d="M4 11h18q1 18-9 17T4 11Z"/><ellipse cx="13" cy="12" rx="9" ry="3" fill="#6b412a"/>',
    item_luminous_bait: '<path d="M9 4l15 16c5 9-8 12-10 5l-1-5 5 2" stroke="#e8ece5" stroke-width="2" fill="none"/><ellipse cx="14" cy="12" rx="6" ry="10" transform="rotate(-40 14 12)" fill="#56dabd"/><circle cx="11" cy="8" r="2"/>'
};
for (const [id, color, symbol] of [
    ['drink_green_tea', '#208355', 'M11 21q-2-9 11-10q-1 12-11 10'],
    ['drink_coffee', '#693e24', 'M12 20q-5-5 4-9q7-2 4 7q-4 6-8 2'],
    ['drink_soda', '#96ca4d', 'M12 12h4v4h-4zM17 17h4v4h-4zm-6 3h3v3h-3z']
]) {
    art[id] = `<rect x="8" y="4" width="16" height="24" fill="${color}" rx="3"/><path fill="#ffe7aa" stroke="none" d="${symbol}"/><path stroke="#eee6cf" stroke-width="2" d="M9 5h14M9 27h14"/>`;
}
for (const [id, color] of [['item_onsen_herbal_tea', '#cb7543'], ['drink_matcha', '#f3e8c6']]) {
    art[id] = `<path fill="${color}" d="M3 13h26q-1 15-13 14T3 13"/><ellipse cx="16" cy="13" rx="13" ry="4" fill="#91ad46"/><path stroke="#f6e9cc" stroke-width="2" fill="none" d="M13 7l2-4m4 4 2-4M11 28h10"/>`;
}
for (const id of ['item_golden_rod', 'item_bamboo_rod']) {
    art[id] = `<path fill="none" stroke="#dedac7" d="M25 6v17"/><path stroke="${id === 'item_golden_rod' ? '#ffcd43' : '#d49655'}" stroke-width="3" fill="none" d="M4 28Q18 2 25 6"/><circle fill="#fff3d7" cx="12" cy="23" r="4"/><rect x="22" y="17" width="6" height="9" rx="3" fill="#ee694c"/>`;
}
for (const id of ['item_burnt_fish', 'item_grilled_fish', 'fresh']) {
    const color = id === 'item_burnt_fish' ? '#66534a' : id === 'fresh' ? '#64bbcd' : '#f4a851';
    art[id] = `<path fill="${color}" stroke="#fff1d7" d="M2 16q7-14 20-3l7-5v16l-7-5Q9 30 2 16Z"/><circle cx="8" cy="15" r="1.4"/><path d="M12 12l3 7m1-7 3 7"/>`;
}

export function itemArt(item, size) {
    const shape = Object.hasOwn(art, item.id) ? art[item.id] : item.type === 'raw_fish' ? art.fresh : null;
    return shape ? `<svg width="${size}" height="${size}" viewBox="0 0 32 32" stroke="#47382e" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">${shape}</svg>` : '';
}
