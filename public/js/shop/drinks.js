// Shared by the vending UI and server. Prices are always looked up server-side.
function drink(id, name, vi, price, pose, model) {
    return Object.freeze({
        id, name, vi, price, model, handPose: pose, gripProfile: pose,
        type: 'consumable', holdable: true, stackable: false,
        useAnimation: pose === 'mug' ? 'Coffee' : 'DrinkCan', useSound: 'drink_soft'
    });
}

const drinks = [
    drink('drink_water_bottle', 'Spring water', 'Nước khoáng', 5, 'bottle', 'water_bottle'),
    drink('drink_green_tea', 'Green tea', 'Trà xanh', 10, 'small_can', 'can_green_tea'),
    drink('drink_ramune', 'Ramune', 'Ramune', 15, 'bottle', 'ramune'),
    drink('drink_milk', 'Hokkaido milk', 'Sữa Hokkaido', 15, 'small_can', 'milk'),
    drink('drink_soda', 'Melon soda', 'Soda dưa lưới', 15, 'small_can', 'melon'),
    drink('drink_coffee', 'Iced coffee', 'Cà phê đá', 20, 'small_can', 'coffee_can'),
    drink('drink_juice', 'Mikan juice', 'Nước quýt', 20, 'small_can', 'mikan'),
    drink('drink_matcha', 'Matcha', 'Matcha', 25, 'mug', 'matcha'),
    drink('item_onsen_herbal_tea', 'Onsen tea', 'Trà thảo mộc', 35, 'mug', 'onsen_tea')
];

export const DRINKS = Object.freeze(Object.fromEntries(drinks.map(item => [item.id, item])));
