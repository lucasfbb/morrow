'use strict';
// Where the floating button and its panel go. Pure: areas and windows are { x, y, width, height }.
// The button is always in the middle of its window, and the window has room for the largest one: a
// new size, the recording pill or a change of side never makes the button jump.
const SIZE = { min: 24, max: 72, normal: 52 };
const EDGE = 4; // the closest the button gets to the edge of the screen
const GROW = 60; // what the button gains, towards the inside of the screen, while it listens
const SHADOW = 10; // drawn around the button and the panel
const WIN = { width: SIZE.max + 2 * GROW + 2 * SHADOW, height: SIZE.max + 2 * SHADOW };
const TAB = { width: 14, height: 56 }; // minimized: the piece of the edge that takes the click
const PANEL = { width: 344, height: 600 };
const GAP = 12;
const clamp = (v, min, max) => Math.max(min, Math.min(Math.max(min, max), v));

// even numbers only, so the button has a middle
const sizeOf = v => (Number.isFinite(v) ? clamp(Math.round(v / 2) * 2, SIZE.min, SIZE.max) : SIZE.normal);
// what was saved -> { x, y, size, min, side }. x and y go from 0 to 1, from one edge of the screen to
// the other. Up to 0.36 the button only docked, and what was saved was the side
function placeFrom(saved) {
  const s = saved || {};
  const x = Number.isFinite(s.x) ? clamp(s.x, 0, 1) : s.side === 'left' ? 0 : 1;
  return { x, y: Number.isFinite(s.y) ? clamp(s.y, 0, 1) : 0.6, size: sizeOf(s.size), min: !!s.min, side: x < 0.5 ? 'left' : 'right' };
}

// the middle of the button; minimized, the point of the edge where the tab is
function middle(area, place) {
  const at = (from, length, v) => from + EDGE + place.size / 2 + clamp(v, 0, 1) * Math.max(0, length - place.size - 2 * EDGE);
  const y = at(area.y, area.height, place.y);
  if (!place.min) return { x: at(area.x, area.width, place.x), y };
  return { x: place.side === 'left' ? area.x : area.x + area.width, y: clamp(y, area.y + TAB.height / 2, area.y + area.height - TAB.height / 2) };
}
function ballBounds(area, place) {
  const c = middle(area, place);
  // the tab's window ends where the screen does, or the tab would show on the next monitor
  const x = !place.min ? c.x - WIN.width / 2 : place.side === 'left' ? c.x : c.x - WIN.width;
  return { x: Math.round(x), y: Math.round(c.y - WIN.height / 2), ...WIN };
}
// from the corner: on screens with a scale Windows gives the window back a pixel wider, and it would drift
const center = b => ({ x: b.x + WIN.width / 2, y: b.y + WIN.height / 2 });
// where it was dropped, brought inside the screen when it is not
function placeOf(area, bounds, size) {
  const c = center(bounds);
  const part = (v, from, length) => { const room = length - size - 2 * EDGE; return room > 0 ? clamp((v - from - EDGE - size / 2) / room, 0, 1) : 0; };
  return { x: part(c.x, area.x, area.width), y: part(c.y, area.y, area.height) };
}
// the piece of the button's window that is drawn and takes clicks; the rest is not there
function ballShape({ side, size, min }, recording) {
  if (min) return { x: side === 'left' ? 0 : WIN.width - TAB.width, y: (WIN.height - TAB.height) / 2, ...TAB };
  const w = size + (recording ? GROW : 0);
  const left = (WIN.width - size) / 2;
  const x = side === 'left' ? left : left + size - w;
  return { x: x - SHADOW, y: (WIN.height - size) / 2 - SHADOW, width: w + 2 * SHADOW, height: size + 2 * SHADOW };
}
// the panel opens beside the button, level with it. anchor: the button's height inside the panel's
// window. roomy: leaves room for the largest button, so the panel stays put while the size changes
function panelBounds(area, place, roomy) {
  const c = middle(area, place);
  const half = place.min ? TAB.width : (roomy ? SIZE.max : place.size) / 2;
  const width = PANEL.width + 2 * SHADOW;
  const height = Math.min(PANEL.height + 2 * SHADOW, area.height);
  const x = place.side === 'left' ? c.x + half + GAP - SHADOW : c.x - half - GAP + SHADOW - width;
  const y = clamp(c.y - height / 2, area.y, area.y + area.height - height);
  return { bounds: { x: Math.round(clamp(x, area.x, area.x + area.width - width)), y: Math.round(y), width, height }, anchor: Math.round(c.y - y) };
}

module.exports = { SIZE, SHADOW, TAB, sizeOf, placeFrom, ballBounds, center, placeOf, ballShape, panelBounds };
