const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { join } = require('node:path');
const vm = require('node:vm');

const read = name => readFileSync(join(__dirname, '..', 'public', name), 'utf8');

function fixture(lang) {
    let now = 0;
    const context = vm.createContext({
        performance: { now: () => now },
        THREE: { Group: class {} }, HUB_DESKS: [],
        window: { addEventListener() {} }
    });
    vm.runInContext(read('js/i18n.js').replace(/^export /gm, ''), context);
    context.window.TeleTermI18n.currentLang = lang;
    const Desk = vm.runInContext(read('js/world/modular-desk-decor-system.js')
        .replace(/^import .*$/gm, '').replace('export class', 'class') + '\nModularDeskDecorSystem', context);
    const messages = [], rewards = [];
    const desk = new Desk(null, { onToast: msg => messages.push(msg), onReward: r => rewards.push(r) });
    desk.playZenChime = () => {};
    return { desk, messages, rewards, tick(ms) { now += ms; desk.update(ms / 1000); } };
}

test('desk trial retains remaining time while paused and awards only once', () => {
    const { desk, messages, rewards, tick } = fixture('vi');
    desk.startPomodoro('demo_1');
    tick(12500);
    desk.pausePomodoro();
    tick(61000);
    assert.equal(desk.pomodoro.remainingSec, 47.5);
    desk.resumePomodoro();
    tick(47499);
    assert.equal(rewards.length, 0);
    tick(1);
    tick(3000);
    assert.equal(rewards.length, 1);
    assert.equal(desk.preferences.focusCoins, 50);
    assert.match(messages.at(-1), /50 xu/);
    desk.startPomodoro('break_5');
    desk.resetPomodoro();
    tick(310000);
    assert.equal(desk.pomodoro.remainingSec, 300);
    assert.equal(rewards.length, 1);
});

test('changing decor switches all stations and localizes saved style', () => {
    for (const [lang, label] of [['en', 'Cozy café'], ['vi', 'Quán nhỏ']]) {
        const { desk, messages } = fixture(lang);
        for (let i = 0; i < 4; i++) desk.stationDecorPacks.set(i, { zen_nature: {}, cozy_cafe: {} });
        desk.applyPreset('cozy_cafe');
        for (const packs of desk.stationDecorPacks.values()) {
            assert.equal(packs.zen_nature.visible, false);
            assert.equal(packs.cozy_cafe.visible, true);
        }
        assert.ok(messages.at(-1).endsWith(label));
    }
});
