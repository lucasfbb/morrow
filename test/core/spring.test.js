'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { spring, morph, morphFrames } = require('../../src/core/spring.js');

const card = { x: 8, y: 600, w: 240, h: 120 };
const rest = { x: 200, y: 100, w: 960, h: 600 };

test('the spring starts at 0, ends at 1 and only overshoots when under-damped', () => {
  assert.equal(spring(0, 8, 0.8), 0);
  assert.equal(spring(1, 8, 0.8), 1);
  const bouncy = Array.from({ length: 100 }, (_, i) => spring(i / 100, 8.6, 0.8));
  assert.ok(Math.max(...bouncy) > 1 && Math.max(...bouncy) < 1.05, 'a small bounce');
  const firm = Array.from({ length: 101 }, (_, i) => spring(i / 100, 8, 1));
  assert.ok(firm.every((v, i) => v <= 1 && (!i || v >= firm[i - 1])), 'never goes back');
  assert.ok(spring(0.999, 8, 1) > 0.995, 'no visible jump on the last frame');
});

test('morph puts the box over the card at 0 and leaves it at rest at 1', () => {
  assert.deepEqual(morph(card, rest, 0), { x: -192, y: 500, sx: 0.25, sy: 0.2 });
  assert.deepEqual(morph(card, rest, 1), { x: 0, y: 0, sx: 1, sy: 1 });
});

test('opening goes from the card to the middle, closing comes back, corners stay round', () => {
  const open = morphFrames(card, rest, { radius: 12 });
  assert.equal(open[0].transform, 'translate(-192px, 500px) scale(0.25, 0.2)');
  assert.equal(open[0].borderRadius, '48px / 60px');
  assert.equal(open[0].opacity, 0);
  assert.equal(open.at(-1).transform, 'translate(0px, 0px) scale(1, 1)');
  assert.equal(open.at(-1).opacity, 1);
  const close = morphFrames(card, rest, { radius: 12, open: false });
  assert.equal(close[0].transform, open.at(-1).transform);
  assert.equal(close.at(-1).transform, open[0].transform);
  assert.equal(close.at(-1).opacity, 0);
});
