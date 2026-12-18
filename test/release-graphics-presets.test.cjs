const { test } = require('node:test');
const assert = require('node:assert/strict');

test('graphics presets update labels and send only one renderer configuration', async t => {
    const { GraphicsSettingsManager, GRAPHICS_PRESETS } = await import('../public/js/ui/graphics-settings-manager.js');
    const calls = [];
    const apply = settings => calls.push(settings);
    const savedWindow = global.window;
    t.after(() => { global.window = savedWindow; });
    global.window = { openWorld3D: { applyGraphicsSettings: apply }, dispatchEvent() {} };
    const manager = Object.assign(Object.create(GraphicsSettingsManager.prototype), {
        settings: { ...GRAPHICS_PRESETS.pc.high, displayMode: 'window' },
        saveSettings() {}, renderUIState() {}, onToast() {}, onApply: apply
    });
    for (const platform of ['pc', 'mobile']) {
        manager.settings.platform = platform;
        for (const [key, expected] of Object.entries(GRAPHICS_PRESETS[platform])) {
            manager.applyPreset(key);
            assert.equal(calls.length, 1);
            assert.deepEqual(calls.pop(), { ...expected, preset: key, displayMode: 'window' });
        }
    }
    manager.onApply = null;
    manager.applyPreset('low');
    assert.equal(calls.length, 1);
    assert.equal(calls[0].fpsCap, 30);
});
