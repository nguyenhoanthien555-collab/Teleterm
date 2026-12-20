const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');

// Evaluate the classic browser script without starting a network client.
const source = fs.readFileSync(require.resolve('../public/js/multiplayer-client.js'), 'utf8');
const Layout = vm.runInNewContext(source.replace('window.multiplayerClient = new MultiplayerClient();', 'PeerPlateLayout'));

test('crowded rows keep compact labels within one line of their owners', () => {
    const layout = new Layout();
    layout.begin(NaN,NaN);
    assert.equal(layout.place(500,300,1440,null,true).nameOnly,true);
    assert.equal(layout.place(500,300,1440,null,true).y,272);
    assert.equal(layout.place(500,300,1440,null,true),null);
});

test('compact names preserve distinguishing suffixes', () => {
    assert.equal(Layout.shortName('Crowd01'), 'Cr…01');
    assert.equal(Layout.shortName('Crowd02'), 'Cr…02');
    assert.equal(Layout.shortName('Ren'), 'Ren');
});

test('nameplates avoid both the local badge and previously placed peers', () => {
    const layout = new Layout();
    layout.begin(720, 370);
    assert.equal(layout.place(720, 370, 1440).nameOnly, true);
    assert.equal(layout.place(720, 370, 1440), null);
    assert.equal(layout.place(920, 370, 1440).nameOnly, false);
    assert.equal(layout.place(1000, 370, 1440).nameOnly, true);
    const boxes = layout.boxes;
    for (const [i, a] of boxes.entries()) {
        for (const b of boxes.slice(i + 1)) {
            assert.ok(Math.abs(a.x - b.x) >= a.half + b.half || a.y <= b.y - b.height || b.y <= a.y - a.height);
        }
    }
    layout.begin(NaN, NaN);
    assert.equal(layout.place(720, 370, 1440).nameOnly, false);
});

test('narrow viewport keeps peer labels clear of the header, chat and edges', () => {
    const layout = new Layout();
    layout.begin(NaN, NaN);
    const chat = { right: 300, bottom: 350 };
    assert.equal(layout.place(200, 250, 430, chat), null);
    assert.equal(layout.place(390, 68, 430, chat), null);
    assert.equal(layout.place(411, 220, 430, chat).x, 398);
    assert.equal(layout.place(200, 420, 430, chat).nameOnly, false);
});
