'use strict';
// Where the floating button and its panel go. Pure: areas and windows are { x, y, width, height }.
// The button is always in the middle of its window, so changing sides never makes it jump: only the
// recording pill and the panel open to the other side.
const BALL = 52;
const EDGE = 12; // from the button to the edge of the screen
const BALL_WIN = { width: 196, height: 76 }; // room for the pill (112 px) to either side
const PILL = 112;
const SHADOW = 10; // drawn around the button and the panel
const PANEL = { width: 344, height: 600 };
const GAP = 12;
const clamp = (v, min, max) => Math.max(min, Math.min(Math.max(min, max), v));

// place: { side: 'left' | 'right', y: 0 (top) to 1 (bottom) }
function ballBounds(area, place) {
  const cx = place.side === 'left' ? area.x + EDGE + BALL / 2 : area.x + area.width - EDGE - BALL / 2;
  const room = area.height - BALL - 2 * EDGE;
  const cy = area.y + EDGE + BALL / 2 + clamp(place.y, 0, 1) * Math.max(0, room);
  return { x: Math.round(cx - BALL_WIN.width / 2), y: Math.round(cy - BALL_WIN.height / 2), ...BALL_WIN };
}
const center = b => ({ x: b.x + b.width / 2, y: b.y + b.height / 2 });
// where it was dropped: the nearest side, at that height
function placeOf(area, bounds) {
  const c = center(bounds);
  const room = area.height - BALL - 2 * EDGE;
  return { side: c.x < area.x + area.width / 2 ? 'left' : 'right', y: room > 0 ? clamp((c.y - area.y - EDGE - BALL / 2) / room, 0, 1) : 0 };
}
// the piece of the button's window that is drawn and takes clicks; the rest is not there
function ballShape(side, recording) {
  const w = recording ? PILL : BALL;
  const left = (BALL_WIN.width - BALL) / 2;
  const x = side === 'left' ? left : left + BALL - w;
  return { x: x - SHADOW, y: (BALL_WIN.height - BALL) / 2 - SHADOW, width: w + 2 * SHADOW, height: BALL + 2 * SHADOW };
}
// the panel opens beside the button, level with it. anchor: the button's height inside the panel's window
function panelBounds(area, ball, side) {
  const c = center(ball);
  const width = PANEL.width + 2 * SHADOW;
  const height = Math.min(PANEL.height + 2 * SHADOW, area.height);
  const x = side === 'left' ? c.x + BALL / 2 + GAP - SHADOW : c.x - BALL / 2 - GAP + SHADOW - width;
  const y = clamp(c.y - height / 2, area.y, area.y + area.height - height);
  return { bounds: { x: Math.round(clamp(x, area.x, area.x + area.width - width)), y: Math.round(y), width, height }, anchor: Math.round(c.y - y) };
}

module.exports = { BALL, SHADOW, ballBounds, placeOf, ballShape, panelBounds };
