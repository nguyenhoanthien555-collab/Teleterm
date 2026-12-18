const test = require('node:test');
const assert = require('node:assert/strict');

test('dialogue clears movement, localizes the hint and accepts shortcuts only once choices appear', async t => {
    const { i18n } = await import('../public/js/i18n.js');
    const elements = new Map();
    function element(id) {
        if (elements.has(id)) return elements.get(id);
        const classes = new Set();
        const el = {
            classList: {
                add: key => classes.add(key), remove: key => classes.delete(key),
                contains: key => classes.has(key)
            },
            style: {}, querySelector: element, appendChild() {}, setAttribute() {},
            addEventListener(type, listener) { this[type] = listener; }
        };
        elements.set(id, el);
        return el;
    }
    let touch = true, clears = 0, choices = 0;
    global.window = {
        TeleTermI18n: i18n, openWorld3D: { clearPlayerInput() { clears++; } },
        matchMedia: () => ({ matches: touch }), dispatchEvent() {},
        addEventListener(type, listener) { this[type] = listener; }
    };
    global.document = { body: element('body'), getElementById: () => null, createElement: element };
    t.after(() => { delete global.window; delete global.document; });
    const { visualNovelDialogueModal: vn } = await import('../public/js/ui/visual-novel-dialogue-modal.js');
    t.after(() => clearInterval(vn.typewriterTimer));
    vn.open('lumina', ['Hello', 'Next'], [{ text: 'OK', action() { choices++; } }]);
    assert.equal(clears, 1);
    assert.ok(document.body.classList.contains('vn-active'));
    assert.match(vn.hintEl.textContent, /Tap/);
    vn.finishTypewriter();
    window.keydown({ key: '1' });
    assert.equal(choices, 0);
    window.keydown({ key: ' ', preventDefault() {} });
    assert.equal(vn.currentStepIdx, 1);
    vn.finishTypewriter();
    assert.equal(vn.hintEl.textContent, 'Choose a reply');
    window.keydown({ key: '1' });
    assert.equal(choices, 1);
    assert.ok(!document.body.classList.contains('vn-active'));

    touch = false;
    i18n.currentLang = 'vi';
    vn.open('sakura', ['Xin chào']);
    assert.equal(vn.emotionTag.textContent, 'Thân thiện');
    assert.match(vn.hintEl.textContent, /nhấn Space/);
    assert.match(vn.roleEl.textContent, /Trà Sư/);
    window.keydown({ key: 'Escape' });
    assert.ok(!vn.isOpen && !vn.isTyping);
    assert.ok(!document.body.classList.contains('vn-active'));
});
