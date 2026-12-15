import * as THREE from 'three';

export const DEFAULT_AVATAR_PRESET = 'sakura_alice';

const playerPalettes = {
    sakura_alice: {
        hair: 0xf472b6, brow: 0xfb7185, eyes: 0xfb7185, dress: 0xedb8ba,
        ruffles: 0xf7e1cd, ribbon: 0x9e344e, shoes: 0x602d3a, shoesTrim: 0xd6aa8e
    },
    hacker_hoodie: {
        hair: 0x1e293b, brow: 0x0f172a, eyes: 0x00f0ff, dress: 0x0f172a,
        ruffles: 0x1e1b4b, ribbon: 0x00f0ff, shoes: 0x0f172a, shoesTrim: 0x38bdf8
    },
    kimono_ronin: {
        hair: 0x18181b, brow: 0x18181b, eyes: 0xd97706, dress: 0x1e1b4b,
        ruffles: 0x312e81, ribbon: 0xf8fafc, shoes: 0x3f3f46, shoesTrim: 0x71717a
    },
    kemono_coder: {
        hair: 0xd97706, brow: 0xb45309, eyes: 0x10b981, dress: 0xfef3c7,
        ruffles: 0xb45309, ribbon: 0xf59e0b, shoes: 0x78350f, shoesTrim: 0x92400e
    }
};

const fieldChannels = {
    FieldHair: { color: 'hair', weight: 1 },
    FieldHairAccent: { color: 'ribbon', weight: 0.62 },
    FieldJacket: { color: 'dress', weight: 0.46 },
    FieldTrousers: { color: 'ruffles', weight: 0.37 },
    FieldShoes: { color: 'shoesTrim', weight: 0.28 }
};

const legacyChannels = [
    ['hair', /HAIR/], ['brow', /FaceBrow/], ['eyes', /EyeIris/],
    ['dress', /Onepiece_00_CLOTH_01|Tops_01_CLOTH_01/],
    ['shoes', /Shoes_01_CLOTH_01/], ['shoesTrim', /Shoes_01_CLOTH_02/],
    ['ruffles', /CLOTH_02|CLOTH_03/], ['ribbon', /CLOTH_04/]
];

const tint = new THREE.Color();

export function applyAvatarPalette(model, palette) {
    model.traverse(mesh => {
        if (!mesh.isMesh || !mesh.material) return;
        const materials = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        for (const material of materials) {
            if (!material.color) continue;
            const field = fieldChannels[material.name];
            const channel = field?.color ?? legacyChannels.find(([, matcher]) => matcher.test(material.name))?.[0];
            if (!channel) continue;
            material.userData.baseAvatarColor ??= material.color.toArray();
            material.color.fromArray(material.userData.baseAvatarColor);
            const selected = palette?.[channel];
            if (selected === undefined) continue;
            material.color.lerp(tint.set(selected), field?.weight ?? 1);
        }
    });
}

export function normalizeAvatarPreset(presetId) {
    return Object.hasOwn(playerPalettes, presetId) ? presetId : DEFAULT_AVATAR_PRESET;
}

export function applyAvatarPreset(model, presetId) {
    applyAvatarPalette(model, playerPalettes[normalizeAvatarPreset(presetId)]);
}
