'use strict';
// A window that grows out of a card and goes back into it, the way iOS and macOS do it
// (pure geometry, no DOM). Time is normalised: u goes from 0 to 1 over the whole animation.

// Step response of a damped spring: 0 at u = 0, settles on 1. zeta < 1 overshoots a little.
function spring(u, omega, zeta = 1) {
  if (u <= 0) return 0;
  if (u >= 1) return 1;
  if (zeta >= 1) return 1 - Math.exp(-omega * u) * (1 + omega * u);
  const damped = omega * Math.sqrt(1 - zeta * zeta);
  return 1 - Math.exp(-zeta * omega * u) * (Math.cos(damped * u) + (zeta * omega / damped) * Math.sin(damped * u));
}

// The transform that puts a box resting at `rest` over `from` when p = 0 on that axis, and leaves
// it alone when p = 1. Boxes are { x, y, w, h }; the transform origin is the top left corner.
function morph(from, rest, px, py = px) {
  const sx = from.w / rest.w;
  const sy = from.h / rest.h;
  return {
    x: (from.x - rest.x) * (1 - px),
    y: (from.y - rest.y) * (1 - py),
    sx: sx + (1 - sx) * px,
    sy: sy + (1 - sy) * py,
  };
}

// The two axes use different springs, so the window travels on a curve instead of a straight line.
const OPEN = { x: { omega: 7.8, zeta: 0.8 }, y: { omega: 6.6, zeta: 0.82 } };
const CLOSE = { x: { omega: 8, zeta: 1 }, y: { omega: 9.4, zeta: 1 } };

const clamp = v => Math.max(0, Math.min(1, v));
const round = n => Math.round(n * 1000) / 1000;

// Keyframes for element.animate(): opening goes from the card to the resting box, closing goes back.
// The corner radius is divided by the scale, so the corners look the same while the box is small.
function morphFrames(from, rest, { open = true, radius = 0, steps = 48 } = {}) {
  const springs = open ? OPEN : CLOSE;
  const frames = [];
  for (let i = 0; i <= steps; i++) {
    const u = i / steps;
    const ax = spring(u, springs.x.omega, springs.x.zeta);
    const ay = spring(u, springs.y.omega, springs.y.zeta);
    const m = morph(from, rest, open ? ax : 1 - ax, open ? ay : 1 - ay);
    frames.push({
      offset: u,
      transform: `translate(${round(m.x)}px, ${round(m.y)}px) scale(${round(m.sx)}, ${round(m.sy)})`,
      borderRadius: `${round(radius / m.sx)}px / ${round(radius / m.sy)}px`,
      // the box fades in as it leaves the card, and out as it lands on it
      opacity: round(open ? clamp(u / 0.18) : clamp((1 - ax) / 0.35)),
    });
  }
  return frames;
}

module.exports = { spring, morph, morphFrames };
