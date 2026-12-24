'use strict';
// The floating button's two windows: the button, always on top and never taking the focus from the
// program in use, and the panel that opens beside it. Both are transparent and stay out of screen
// sharing and recordings. They run in a session of their own, with no network and no permission but
// the microphone (only the button's window, only while recording).
const { BrowserWindow, screen, session, systemPreferences } = require('electron');
const path = require('path');
const { ctx, ROOT, SMOKE } = require('../context');
const { saveConfig } = require('../config');
const place = require('../../core/quick-place');

let ball = null;
let panel = null;
let anchor = 0;
let recording = false;
let leaving = false; // our own close(), not Alt+F4 on the panel
let onBlur = null;
const alive = w => !!w && !w.isDestroyed();
const settings = () => ({ side: 'right', y: 0.6, display: null, ...(ctx.config.quick || {}) });
function setSettings(patch) { ctx.config.quick = { ...settings(), ...patch }; saveConfig(); }

function area() {
  const d = screen.getAllDisplays().find(x => x.id === settings().display) || screen.getPrimaryDisplay();
  return SMOKE ? { ...d.workArea, x: d.workArea.x - 8000 } : d.workArea; // tests: real windows, off the screen
}

let ses = null;
function quickSession() {
  if (ses) return ses;
  ses = session.fromPartition('sunup-quick'); // in memory
  const mic = (wc, permission, details) => permission === 'media' && alive(ball) && wc === ball.webContents && !(details && (details.mediaTypes || [details.mediaType]).includes('video'));
  ses.setPermissionRequestHandler((wc, permission, done, details) => done(mic(wc, permission, details)));
  ses.setPermissionCheckHandler((wc, permission, origin, details) => mic(wc, permission, details));
  ses.webRequest.onBeforeRequest((d, done) => done({ cancel: !/^(file|devtools|data|blob):/i.test(d.url) }));
  return ses;
}

function make(page, options) {
  const win = new BrowserWindow({
    show: false, frame: false, transparent: true, resizable: false, minimizable: false, maximizable: false, fullscreenable: false,
    skipTaskbar: true, hasShadow: false, alwaysOnTop: true, title: 'Sunup', backgroundColor: '#00000000', thickFrame: false, roundedCorners: false,
    ...options,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'), session: quickSession(), contextIsolation: true, sandbox: true, nodeIntegration: false,
      spellcheck: page === 'panel', backgroundThrottling: false, autoplayPolicy: 'no-user-gesture-required',
    },
  });
  win.setAlwaysOnTop(true, 'screen-saver');
  win.setVisibleOnAllWorkspaces(true, { visibleOnFullScreen: true });
  win.setContentProtection(true);
  win.setMenu(null);
  const wc = win.webContents;
  wc.on('will-navigate', e => e.preventDefault());
  wc.setWindowOpenHandler(() => ({ action: 'deny' }));
  if (SMOKE) wc.on('console-message', e => console.log('[renderer] [quick]', e.message));
  win.loadFile(path.join(ROOT, 'src', 'renderer', 'quick', `${page}.html`));
  return win;
}

function open() {
  if (alive(ball)) return;
  ball = make('ball', { ...place.ballBounds(area(), settings()), focusable: false });
  panel = make('panel', { ...place.panelBounds(area(), ball.getBounds(), settings().side).bounds });
  leaving = false;
  panel.on('close', e => { if (!ctx.quitting && !leaving) { e.preventDefault(); hidePanel(); } });
  panel.on('blur', () => { if (onBlur) onBlur(); });
  shape();
  ball.once('ready-to-show', () => { if (alive(ball)) ball.showInactive(); });
  screen.on('display-metrics-changed', dock);
  screen.on('display-removed', dock);
  screen.on('display-added', dock);
}
function close() {
  screen.removeListener('display-metrics-changed', dock);
  screen.removeListener('display-removed', dock);
  screen.removeListener('display-added', dock);
  clearInterval(moving);
  leaving = true;
  for (const w of [ball, panel]) if (alive(w)) w.destroy();
  ball = panel = null;
}
function reload() { for (const w of [ball, panel]) if (alive(w)) w.webContents.reload(); }

function shape() { if (alive(ball)) ball.setShape([place.ballShape(settings().side, recording)]); }
// closing, the pill gets its 220 ms to shrink before the window does
let shrinking = null;
function setRecording(on) {
  clearTimeout(shrinking);
  recording = on;
  if (on) shape(); else shrinking = setTimeout(shape, 260);
}

// ---------- dragging ----------
let moving = null;
function move(b) { if (alive(ball)) ball.setBounds({ x: Math.round(b.x), y: Math.round(b.y), width: b.width, height: b.height }); }
function dock() { if (alive(ball)) { move(place.ballBounds(area(), settings())); shape(); movePanel(); } }
// follows the cursor until drop(); the size is said again every time, or Windows grows it on screens with another scale
function drag() {
  if (!alive(ball)) return;
  clearInterval(moving);
  const at = screen.getCursorScreenPoint();
  const b = ball.getBounds();
  const grip = { x: at.x - b.x, y: at.y - b.y };
  const { width, height } = place.ballBounds(area(), settings());
  moving = setInterval(() => {
    const c = screen.getCursorScreenPoint();
    move({ x: c.x - grip.x, y: c.y - grip.y, width, height });
  }, 12);
}
// returns the side it went to
function drop() {
  clearInterval(moving);
  if (!alive(ball)) return settings().side;
  const b = ball.getBounds();
  const d = screen.getDisplayMatching(b);
  const to = SMOKE ? place.placeOf(area(), b) : place.placeOf(d.workArea, b);
  setSettings({ ...to, display: SMOKE ? null : d.id });
  shape();
  slide(b, place.ballBounds(area(), settings()));
  return to.side;
}
function slide(from, to) {
  let still = false;
  try { still = systemPreferences.getAnimationSettings().prefersReducedMotion; } catch { /* not on this system */ }
  if (still) { move(to); return; }
  const t0 = Date.now();
  moving = setInterval(() => {
    const p = Math.min(1, (Date.now() - t0) / 180);
    const e = 1 - (1 - p) ** 3;
    move({ ...to, x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e });
    if (p === 1) clearInterval(moving);
  }, 15);
}

// ---------- the panel ----------
function movePanel() {
  if (!alive(panel) || !alive(ball)) return;
  const p = place.panelBounds(area(), place.ballBounds(area(), settings()), settings().side);
  anchor = p.anchor;
  panel.setBounds(p.bounds);
}
// the page says where its card is: only that piece of the window exists for the mouse
function setCard({ y, height }) {
  if (!alive(panel)) return;
  const b = panel.getBounds();
  panel.setShape([{ x: 0, y: Math.max(0, Math.round(y) - place.SHADOW), width: b.width, height: Math.min(b.height, Math.round(height) + 2 * place.SHADOW) }]);
}
function showPanel({ focus = false } = {}) {
  if (!alive(panel)) return;
  if (focus) { panel.show(); panel.focus(); } else if (!panel.isVisible()) panel.showInactive();
}
function hidePanel() { if (alive(panel) && panel.isVisible()) panel.hide(); }

const send = (win, channel, data) => { if (alive(win)) win.webContents.send(channel, data); };
module.exports = {
  open, close, reload, dock, drag, drop, movePanel, setCard, showPanel, hidePanel, setRecording, settings, setSettings,
  onPanelBlur: fn => { onBlur = fn; },
  isOpen: () => alive(ball),
  panelOpen: () => alive(panel) && panel.isVisible(),
  getAnchor: () => anchor,
  toBall: (channel, data) => send(ball, channel, data),
  toPanel: (channel, data) => send(panel, channel, data),
  isOurs: wc => [ball, panel].some(w => alive(w) && w.webContents === wc),
  windows: () => ({ ball, panel }),
};
