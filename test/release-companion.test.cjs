const { test } = require('node:test');
const assert = require('node:assert/strict');
const { benchFootprints, avoidBenches, keepOnDeck } = require('../public/js/world/companion-path.js');
const { PIER } = require('../public/js/world/landmark-layout.js');

test('a pet warped to the pier stops in front of the bench on its owner’s side', () => {
    const center = { x: PIER.x, z: PIER.start + PIER.length - 2 };
    const owner = { x: center.x - 0.45, z: center.z + 1.4 };
    const point = { x: owner.x + 0.85, z: owner.z - 1.35 };
    const seats = benchFootprints([{category:'bench', position:center, rotationY:0}]);
    avoidBenches(point, seats, owner, {x:0,z:0});
    assert.ok(point.z > center.z + 0.7);
    const edge = {x:owner.x + 4, z:owner.z + 3};
    keepOnDeck(edge, owner);
    assert.ok(edge.x < PIER.x + PIER.headWidth / 2 && edge.z < PIER.start + PIER.length);
});

test('crossing a rotated seat routes the pet past the armrest', () => {
    const seats = benchFootprints([{category:'bench', position:{x:0,z:0}, rotationY:Math.PI/2}]);
    const point = {x:1,z:-0.15};
    avoidBenches(point, seats, point, {x:-1,z:-0.3});
    assert.ok(point.x < 0 && point.z < -1.3);
    const step = {x:0,z:0};
    avoidBenches(step, seats, {x:-1,z:0});
    assert.ok(step.x < -0.7);
});
