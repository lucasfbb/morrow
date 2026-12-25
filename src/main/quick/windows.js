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
const settings = () => ({ display: null, ...(ctx.config.quick || {}), ...place.placeFrom(ctx.config.quick) });
function setSettings(patch) { ctx.config.quick = { ...settings(), ...patch, side: undefined }; saveConfig(); } // the side comes from x
// where it is now: while it listens, a minimized button shows whole
const spot = () => { const s = settings(); return { ...s, min: s.min && !recording }; };

const OFF = SMOKE ? 8000 : 0; // tests: real windows, off the screen
const workArea = d => ({ ...d.workArea, x: d.workArea.x - OFF });
const area = () => workArea(screen.getAllDisplays().find(x => x.id === settings().display) || screen.getPrimaryDisplay());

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
  recording = false;
  ball = make('ball', { ...place.ballBounds(area(), spot()), focusable: false });
  panel = make('panel', { ...place.panelBounds(area(), spot()).bounds });
  leaving = false;
  panel.on('close', e => { if (!ctx.quitting && !leaving) { e.preventDefault(); hidePanel(); } });
  panel.on('blur', () => { if (onBlur) onBlur(); });
  dock(); // a window without a frame is born a few pixels larger
  ball.once('ready-to-show', () => { if (alive(ball)) ball.showInactive(); });
  screen.on('display-metrics-changed', dock);
  screen.on('display-removed', dock);
  screen.on('display-added', dock);
}
function close() {
  screen.removeListener('display-metrics-changed', dock);
  screen.removeListener('display-removed', dock);
  screen.removeListener('display-added', dock);
  clearTimeout(shrinking);
  still();
  dragging = false;
  leaving = true;
  for (const w of [ball, panel]) if (alive(w)) w.destroy();
  ball = panel = null;
}
function reload() { for (const w of [ball, panel]) if (alive(w)) w.webContents.reload(); }

// what the two pages need to draw themselves
function look() {
  const { side, y, size, min } = spot();
  return { theme: ctx.config.theme || 'system', side, half: y < 0.5 ? 'top' : 'bottom', size, min };
}
function refreshLook() { send(ball, 'quick:look', look()); send(panel, 'quick:look', look()); }

function shape() { if (alive(ball)) ball.setShape([place.ballShape(spot(), recording)]); }
// closing, the pill gets its 220 ms to shrink before the window does
let shrinking = null;
function setRecording(on) {
  clearTimeout(shrinking);
  if (on) { recording = true; settle(); } else shrinking = setTimeout(() => { recording = false; settle(); }, 260);
}
// the button and its window agree again: place, size and what takes clicks
function settle() {
  if (dragging) shape(); else dock();
  refreshLook();
}
function minimize(min) { setSettings({ min }); settle(); }

// ---------- dragging ----------
let moving = null; // following the cursor, or sliding into place
let dragging = false;
function still() { clearInterval(moving); moving = null; }
function move(b) { if (alive(ball)) ball.setBounds({ x: Math.round(b.x), y: Math.round(b.y), width: b.width, height: b.height }); }
function dock() {
  if (!alive(ball) || dragging) return;
  still();
  move(place.ballBounds(area(), spot()));
  shape();
  movePanel();
}
// follows the cursor until drop(); the size is said again every time, or Windows grows it on screens with another scale
function drag() {
  if (!alive(ball)) return;
  still();
  dragging = true;
  const at = screen.getCursorScreenPoint();
  const b = ball.getBounds();
  const grip = { x: at.x - b.x, y: at.y - b.y };
  const { width, height } = place.ballBounds(area(), spot());
  moving = setInterval(() => {
    const c = screen.getCursorScreenPoint();
    move({ x: c.x - grip.x, y: c.y - grip.y, width, height });
  }, 12);
}
// stays where it was dropped; out of the screen, or over the taskbar, it slides back in
function drop() {
  still();
  dragging = false;
  if (!alive(ball)) return;
  const b = ball.getBounds();
  const c = place.center(b);
  const d = screen.getDisplayNearestPoint({ x: c.x + OFF, y: c.y });
  setSettings({ ...place.placeOf(workArea(d), b, settings().size), display: d.id });
  shape();
  slide(b, place.ballBounds(area(), spot()));
}
// the button grows and shrinks around its middle: its window stays put until the size is chosen
function resize(size, done) {
  if (!alive(ball) || dragging || spot().min) return;
  if (moving) dock();
  const b = ball.getBounds();
  const next = place.sizeOf(size);
  setSettings({ ...place.placeOf(area(), b, next), size: next });
  shape();
  if (done) slide(b, place.ballBounds(area(), spot()));
}
function slide(from, to) {
  if (from.x === to.x && from.y === to.y) { move(to); return; }
  let calm = false;
  try { calm = systemPreferences.getAnimationSettings().prefersReducedMotion; } catch { /* not on this system */ }
  if (calm) { move(to); return; }
  const t0 = Date.now();
  moving = setInterval(() => {
    const p = Math.min(1, (Date.now() - t0) / 180);
    const e = 1 - (1 - p) ** 3;
    move({ ...to, x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e });
    if (p === 1) still();
  }, 15);
}

// ---------- the panel ----------
let roomy = false;
function movePanel(room = roomy) {
  if (!alive(panel) || !alive(ball)) return;
  roomy = room;
  const p = place.panelBounds(area(), spot(), roomy);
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
  open, close, reload, drag, drop, resize, minimize, movePanel, setCard, showPanel, hidePanel, setRecording, settings, setSettings, look, refreshLook,
  onPanelBlur: fn => { onBlur = fn; },
  isOpen: () => alive(ball),
  panelOpen: () => alive(panel) && panel.isVisible(),
  getAnchor: () => anchor,
  toBall: (channel, data) => send(ball, channel, data),
  toPanel: (channel, data) => send(panel, channel, data),
  isOurs: wc => [ball, panel].some(w => alive(w) && w.webContents === wc),
  isBall: wc => alive(ball) && ball.webContents === wc,
};
