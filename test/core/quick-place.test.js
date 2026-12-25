'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { SIZE, TAB, sizeOf, placeFrom, ballBounds, placeOf, ballShape, panelBounds } = require('../../src/core/quick-place');

const screen = { x: 0, y: 0, width: 1920, height: 1040 };
const second = { x: -1280, y: 100, width: 1280, height: 720 };
const narrow = { x: 0, y: 0, width: 1080, height: 1880 };
const mid = b => [b.x + b.width / 2, b.y + b.height / 2];
const sizes = [SIZE.min, SIZE.normal, SIZE.max];
const at = (x, y, size = SIZE.normal, min = false) => placeFrom({ x, y, size, min });
const around = ([x, y]) => ({ x: x - 106, y: y - 46, width: 212, height: 92 });

test('stays exactly where it is dropped, on any screen and at any size', () => {
  for (const [area, spots] of [[screen, [[300, 400], [960, 520], [1500, 77]]], [second, [[-1200, 300], [-640, 460], [-99, 700]]]]) {
    for (const size of sizes) {
      for (const spot of spots) {
        const back = ballBounds(area, placeFrom({ ...placeOf(area, around(spot), size), size }));
        assert.deepEqual(mid(back), spot);
      }
    }
  }
});
test('dropped out of the screen it comes back inside, whole', () => {
  for (const area of [screen, second]) {
    for (const size of sizes) {
      for (const spot of [[-9000, -9000], [9000, 9000], [area.x, area.y + 200]]) {
        const [cx, cy] = mid(ballBounds(area, placeFrom({ ...placeOf(area, around(spot), size), size })));
        assert.ok(cx - size / 2 >= area.x && cx + size / 2 <= area.x + area.width);
        assert.ok(cy - size / 2 >= area.y && cy + size / 2 <= area.y + area.height);
      }
    }
  }
});
test('a place saved up to 0.36, when it only docked, is still understood', () => {
  assert.deepEqual(placeFrom({ on: true, side: 'left', y: 0.2 }), { x: 0, y: 0.2, size: 52, min: false, side: 'left' });
  assert.deepEqual(placeFrom({ side: 'right', y: 0.9 }), { x: 1, y: 0.9, size: 52, min: false, side: 'right' });
  assert.deepEqual(placeFrom(undefined), { x: 1, y: 0.6, size: 52, min: false, side: 'right' });
  assert.equal(placeFrom({ side: 'right', x: 0.1 }).side, 'left');
  assert.deepEqual(placeFrom({ x: 'a', y: 7, size: null }), { x: 1, y: 1, size: 52, min: false, side: 'right' });
});
test('the size has limits and is always even, so the button has a middle', () => {
  assert.deepEqual([1, 24, 37, 52, 500, NaN, '60'].map(sizeOf), [24, 24, 38, 52, 72, 52, 52]);
});
test('changing the size does not move the middle of the button', () => {
  const spot = [700, 500];
  let place = at(0, 0);
  for (const size of [52, 24, 72, 30]) {
    place = placeFrom({ ...placeOf(screen, around(spot), size), size });
    assert.deepEqual(mid(ballBounds(screen, place)), spot);
  }
});
test('the pill opens towards the inside of the screen, and the button itself does not move', () => {
  for (const size of sizes) {
    const [l, lr, r, rr] = [[0, false], [0, true], [1, false], [1, true]].map(([x, rec]) => ballShape(at(x, 0.5, size), rec));
    assert.equal(l.x, lr.x);
    assert.equal(r.x + r.width, rr.x + rr.width);
    assert.equal(lr.width - l.width, 60);
    assert.ok(rr.x >= 0 && lr.x + lr.width <= 212 && l.y >= 0 && l.y + l.height <= 92);
  }
});
test('minimized, it is a tab on the nearest edge, at the same height and never on the next monitor', () => {
  for (const area of [screen, second]) {
    for (const x of [0, 0.3, 0.7, 1]) {
      for (const y of [0, 0.5, 1]) {
        const place = at(x, y, SIZE.min, true);
        const b = ballBounds(area, place);
        const tab = ballShape(place, false);
        const [left, top] = [b.x + tab.x, b.y + tab.y];
        assert.equal(x < 0.5 ? left : left + TAB.width, x < 0.5 ? area.x : area.x + area.width);
        assert.ok(b.x >= area.x && b.x + b.width <= area.x + area.width);
        assert.ok(top >= area.y && top + TAB.height <= area.y + area.height);
      }
    }
  }
});
test('the panel stays inside the screen, beside the button and level with it', () => {
  for (const area of [screen, second, narrow, { x: 0, y: 0, width: 1366, height: 500 }]) {
    for (const size of sizes) {
      for (const x of [0, 0.25, 0.49, 0.5, 0.8, 1]) {
        for (const y of [0, 0.5, 1]) {
          for (const min of [false, true]) {
            for (const roomy of [false, true]) {
              const place = at(x, y, size, min);
              const { bounds: p, anchor } = panelBounds(area, place, roomy);
              assert.ok(p.x >= area.x && p.x + p.width <= area.x + area.width && p.y >= area.y && p.y + p.height <= area.y + area.height);
              const b = ballBounds(area, place);
              const shape = ballShape(place, false);
              assert.ok(Math.abs(p.y + anchor - mid(b)[1]) <= 1);
              const pad = min ? 0 : 10; // the shape counts the shadow
              if (place.side === 'left') assert.ok(p.x + 10 >= b.x + shape.x + shape.width - pad);
              else assert.ok(p.x + p.width - 10 <= b.x + shape.x + pad);
            }
          }
        }
      }
    }
  }
});
test('the panel does not move while the size changes from the menu', () => {
  const [a, b] = [SIZE.min, SIZE.max].map(size => panelBounds(screen, placeFrom({ ...placeOf(screen, around([900, 500]), size), size }), true));
  assert.deepEqual(a, b);
});
