'use strict';
// Thumbnails of artifact pages for the gallery. A page is opened in a hidden, offscreen window
// (sandboxed like the viewer: no Node, no preload, no navigation, no popups), captured once it has
// drawn, and saved as a small JPEG in <userData>/artifact-thumbs. The cache key is the file's path,
// size and date, so a page rewritten by Claude gets a new thumbnail. One page at a time, and the
// window is closed when the queue empties, so the gallery costs no memory once it's done.
const { app, BrowserWindow, ipcMain } = require('electron');
const crypto = require('crypto');
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const { ctx } = require('./context');
const { kindOf } = require('../core/artifacts');
const { isInside, isHidden } = require('../core/vault-files');

const W = 1280;
const H = 800;
const OUT_W = 480;
const SETTLE_MS = 1200; // after load, for fonts, charts and animations to draw
const TIMEOUT_MS = 10000;

const dir = () => path.join(app.getPath('userData'), 'artifact-thumbs');
const keyOf = (rel, st) => crypto.createHash('sha1').update(`${rel}|${st.size}|${Math.round(st.mtimeMs)}`).digest('hex');
const sleep = ms => new Promise(r => setTimeout(r, ms));

let win = null;
let idle = null;
let chain = Promise.resolve();
const pending = new Map(); // key → promise, so the same page isn't rendered twice at once

function getWin() {
  clearTimeout(idle);
  if (win && !win.isDestroyed()) return win;
  win = new BrowserWindow({
    show: false, width: W, height: H, useContentSize: true, paintWhenInitiallyHidden: true,
    webPreferences: { offscreen: true, sandbox: true, contextIsolation: true, nodeIntegration: false, javascript: true, backgroundThrottling: false, spellcheck: false, disableDialogs: true },
  });
  win.webContents.setAudioMuted(true);
  win.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
  win.webContents.on('will-navigate', e => e.preventDefault());
  win.webContents.on('will-frame-navigate', e => { if (e.isMainFrame) e.preventDefault(); });
  win.webContents.on('will-prevent-unload', e => e.preventDefault());
  guard(win.webContents.session);
  return win;
}

// nobody is looking at this window, so a page there may not download files or ask for permissions
// (notifications, camera, clipboard…). Everything else in the session behaves as before.
const isThumb = wc => !!(win && !win.isDestroyed() && wc && wc === win.webContents);
let guarded = false;
function guard(session) {
  if (guarded) return;
  guarded = true;
  session.on('will-download', (e, item, wc) => { if (isThumb(wc)) e.preventDefault(); });
  session.setPermissionRequestHandler((wc, permission, done) => done(!isThumb(wc)));
}

function closeSoon() {
  clearTimeout(idle);
  idle = setTimeout(() => { if (win && !win.isDestroyed()) win.destroy(); win = null; }, 4000);
}

async function render(url, out) {
  const w = getWin();
  try {
    await Promise.race([w.loadURL(url), sleep(TIMEOUT_MS).then(() => { throw new Error('timeout'); })]);
  } catch (err) {
    // a page that never finishes loading (a stuck request) may still have drawn: capture it anyway
    if (!/timeout|ERR_ABORTED/.test(String(err && err.message))) throw err;
  }
  await sleep(SETTLE_MS);
  const img = await w.webContents.capturePage({ x: 0, y: 0, width: W, height: H });
  if (img.isEmpty()) throw new Error('empty');
  await fsp.mkdir(dir(), { recursive: true });
  await fsp.writeFile(out, img.resize({ width: OUT_W, quality: 'good' }).toJPEG(72));
  await w.loadURL('about:blank').catch(() => {});
}

// data URL of a page's thumbnail, rendered on the first call; null when it can't be made
async function thumb(file) {
  const root = ctx.root;
  if (!root || kindOf(file) !== 'html') return null;
  const abs = path.resolve(file);
  if (!isInside(abs, root) || path.relative(root, abs).split(path.sep).some(isHidden)) return null;
  let st;
  try { st = await fsp.stat(abs); } catch { return null; }
  const rel = path.relative(root, abs).split(path.sep).join('/');
  const key = keyOf(rel, st);
  const out = path.join(dir(), key + '.jpg');
  const read = async () => 'data:image/jpeg;base64,' + (await fsp.readFile(out)).toString('base64');
  try { return await read(); } catch { /* not made yet */ }
  if (pending.has(key)) return pending.get(key);
  const url = 'morrow-art://vault/' + rel.split('/').map(encodeURIComponent).join('/');
  const job = chain.then(() => render(url, out)).then(read, () => null).finally(() => { pending.delete(key); if (!pending.size) closeSoon(); });
  chain = job.catch(() => {});
  pending.set(key, job);
  return job;
}

ipcMain.handle('artifacts:thumb', (e, file) => thumb(String(file || '')));

module.exports = { thumb };
