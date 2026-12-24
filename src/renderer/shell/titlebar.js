// The top strip of the app is the window's title bar (the CSS makes it drag the window). Here the
// window tells Windows the color and the height of the three buttons it draws over that strip.
import { $, api } from '../lib/dom.js';

const NARROW = 480; // under this, the note's buttons and the window's don't fit in the same row
const paint = document.createElement('canvas').getContext('2d');
let sent = '';

export function syncTitleBar() {
  const main = $('#main');
  if (main.clientWidth) document.body.classList.toggle('bar-apart', main.clientWidth < NARROW);
  paint.fillStyle = getComputedStyle(document.body).color; // reads back as #rrggbb
  const strip = document.body.classList.contains('bar-apart') ? $('#drag-strip') : $('#toolbar');
  const next = [paint.fillStyle, strip.offsetHeight, window.devicePixelRatio].join();
  if (next === sent) return;
  sent = next;
  api.windowButtons(paint.fillStyle, strip.offsetHeight);
}

new ResizeObserver(syncTitleBar).observe($('#main'));
window.addEventListener('resize', syncTitleBar); // the zoom changes it too
api.onFullScreen(on => document.body.classList.toggle('full-screen', on));
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', syncTitleBar);
