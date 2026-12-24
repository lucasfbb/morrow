// The floating button: click to write, hold to talk, drag to move, right click for the menu. Its
// symbol is the voice meter: the sun is up while it listens and the stripes follow the voice.
import { t } from '../../core/i18n/index.js';
import { quick } from './common.js';
import { isRecording, record, stop } from './recorder.js';

const HOLD_MS = 280;
const CLICK_MS = 600; // a slow click is still a click, if the microphone had not opened yet
const MOVE_PX = 6;
const BADGE = { done: '✓', ask: '?', err: '!' };
const NAMES = { idle: '', rec: () => t('ouvindo'), think: () => t('pensando'), done: () => t('pronto'), ask: () => t('esperando você escolher a área'), err: () => t('deu errado') };

document.body.innerHTML = `<div class="ball" data-s="idle" role="button">
  <svg class="sym" viewBox="2 6 60 56" aria-hidden="true"><path class="sun" d="M10 28a22 22 0 0 1 44 0z"/><g class="water"><rect x="2" y="33" width="60" height="7" rx="3.5"/><rect x="12" y="44" width="40" height="7" rx="3.5"/><rect x="22" y="55" width="20" height="7" rx="3.5"/></g></svg>
  <span class="time"></span><span class="badge" aria-hidden="true"></span></div>`;
const el = document.querySelector('.ball');
const stripes = [...el.querySelectorAll('rect')];
const time = el.querySelector('.time');
const still = window.matchMedia('(prefers-reduced-motion: reduce)');

function paint(s) {
  el.dataset.s = s;
  el.querySelector('.badge').textContent = BADGE[s] || '';
  el.title = s === 'rec' ? '' : t('Clique para escrever, segure para falar');
  el.setAttribute('aria-label', ['Sunup', NAMES[s] && NAMES[s]()].filter(Boolean).join(': '));
  if (s !== 'rec') for (const r of stripes) r.style.transform = '';
}
quick.on('state', ({ state }) => { if (!isRecording()) paint(state); });

function listen(click) {
  record({
    onStart() { time.textContent = '0:00'; paint('rec'); quick.send('recording', { on: true, click }); },
    onLevel(level, seconds) {
      time.textContent = `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, '0')}`;
      if (!still.matches) stripes.forEach((r, i) => { r.style.transform = `scaleX(${Math.min(1, 0.42 + level * (0.72 - i * 0.07)).toFixed(3)})`; });
    },
    onEnd(sound, why) {
      const started = el.dataset.s === 'rec';
      if (started) quick.send('recording', { on: false });
      if (sound) { paint('think'); quick.send('audio', sound); return; }
      if (started) paint('idle');
      if (why === 'short' && !started && clicked) { quick.send('toggle'); return; }
      if (why) quick.send('mic-error', why);
    },
  });
}
quick.on('record', how => { if (how === 'cancel') stop(false); else listen(true); });

let press = null;
let hold = 0;
let clicked = false; // the press that opened the microphone was over quickly
el.addEventListener('pointerdown', e => {
  if (e.button) return;
  el.setPointerCapture(e.pointerId);
  const me = press = { x: e.screenX, y: e.screenY, at: performance.now(), moved: false, held: false, stops: isRecording() };
  clicked = false;
  if (me.stops) return;
  hold = setTimeout(async () => {
    if (press !== me || me.moved) return;
    me.held = true;
    const ok = await quick.canRecord();
    if (ok && press === me) listen(false);
  }, HOLD_MS);
});
el.addEventListener('pointermove', e => {
  if (!press || press.held || press.moved || Math.hypot(e.screenX - press.x, e.screenY - press.y) < MOVE_PX) return;
  clearTimeout(hold);
  press.moved = true;
  el.classList.add('drag');
  quick.send('drag');
});
function release(cancelled) {
  clearTimeout(hold);
  const me = press;
  press = null;
  if (!me) return;
  if (me.moved) { el.classList.remove('drag'); quick.send('drop'); return; }
  if (me.held) { clicked = performance.now() - me.at < CLICK_MS; stop(!cancelled); return; }
  if (cancelled) return;
  if (me.stops) stop(true); else quick.send('toggle');
}
el.addEventListener('pointerup', () => release(false));
el.addEventListener('pointercancel', () => release(true));
el.addEventListener('contextmenu', e => { e.preventDefault(); if (!isRecording()) quick.send('menu'); });
paint('idle');
quick.send('ready', 'ball');
