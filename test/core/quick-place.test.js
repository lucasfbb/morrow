'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { BALL, ballBounds, placeOf, ballShape, panelBounds } = require('../../src/core/quick-place');

const screen = { x: 0, y: 0, width: 1920, height: 1040 };
const second = { x: -1280, y: 100, width: 1280, height: 720 };
const mid = b => [b.x + b.width / 2, b.y + b.height / 2];

test('docks 12 px from the edge, on any screen, and comes back to the same place', () => {
  for (const area of [screen, second]) {
    for (const side of ['left', 'right']) {
      for (const y of [0, 0.37, 1]) {
        const b = ballBounds(area, { side, y });
        const [cx, cy] = mid(b);
        assert.equal(side === 'left' ? cx - BALL / 2 - area.x : area.x + area.width - cx - BALL / 2, 12);
        assert.ok(cy - BALL / 2 >= area.y && cy + BALL / 2 <= area.y + area.height);
        const back = placeOf(area, b);
        assert.equal(back.side, side);
        assert.ok(Math.abs(back.y - y) < 0.002);
      }
    }
  }
});
test('dropped in the middle of nowhere it goes to the nearest side', () => {
  assert.equal(placeOf(screen, { x: 300, y: 400, width: 196, height: 76 }).side, 'left');
  assert.equal(placeOf(screen, { x: 1200, y: 400, width: 196, height: 76 }).side, 'right');
  assert.equal(placeOf(screen, { x: 1200, y: -500, width: 196, height: 76 }).y, 0);
});
test('the pill opens towards the inside of the screen, and the button itself does not move', () => {
  const [l, lr, r, rr] = [ballShape('left', false), ballShape('left', true), ballShape('right', false), ballShape('right', true)];
  assert.equal(l.x, lr.x);
  assert.equal(r.x + r.width, rr.x + rr.width);
  assert.equal(lr.width - l.width, 60);
  assert.ok(rr.x >= 0 && lr.x + lr.width <= 196);
});
test('the panel stays inside the screen and points at the button', () => {
  for (const area of [screen, second, { x: 0, y: 0, width: 1366, height: 500 }]) {
    for (const side of ['left', 'right']) {
      for (const y of [0, 0.5, 1]) {
        const ball = ballBounds(area, { side, y });
        const { bounds: p, anchor } = panelBounds(area, ball, side);
        assert.ok(p.x >= area.x && p.x + p.width <= area.x + area.width && p.y >= area.y && p.y + p.height <= area.y + area.height);
        assert.ok(Math.abs(p.y + anchor - mid(ball)[1]) <= 1);
        const [cx] = mid(ball);
        assert.ok(side === 'left' ? p.x + 10 >= cx + BALL / 2 : p.x + p.width - 10 <= cx - BALL / 2);
      }
    }
  }
});
