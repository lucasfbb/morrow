// The Microsoft Store version: what the main process leaves to Windows and to the Store. Electron is a stand-in.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const Module = require('node:module');

function load({ store }) {
  const opened = [], login = [], handlers = {}, loaded = [];
  const app = {
    isPackaged: true, on() {}, getVersion: () => '0.37.0', getPath: () => 'C:\\none', getLocale: () => 'pt-BR',
    whenReady: () => new Promise(() => {}),
    getLoginItemSettings: () => ({ openAtLogin: true }), setLoginItemSettings: s => login.push(s),
  };
  const known = {
    app, shell: { openExternal: async url => { opened.push(url); } },
    ipcMain: { handle: (name, fn) => { handlers[name] = fn; }, on() {} },
    clipboard: { writeText: () => {} },
  };
  const electron = new Proxy(known, { get: (o, k) => (k in o ? o[k] : class {}) });
  const updater = { autoUpdater: { on() {}, checkForUpdates: async () => ({ updateInfo: { version: '0.37.0' } }) } };
  const real = Module._load;
  Module._load = function (id, ...rest) {
    if (id === 'electron') return electron;
    if (id === 'electron-updater') { loaded.push(id); return updater; }
    return real.call(this, id, ...rest);
  };
  for (const k of Object.keys(require.cache)) if (/[\\/]src[\\/](main|core)[\\/]/.test(k)) delete require.cache[k];
  const before = process.windowsStore;
  process.windowsStore = store;
  const { setTimeout: later, setInterval: every } = globalThis;
  globalThis.setTimeout = globalThis.setInterval = () => ({ unref() {} }); // the check 15 s after starting
  try {
    const u = require('../../src/main/updater.js');
    u.setupUpdater();
    return { opened, login, handlers, loaded, hasUpdater: u.hasUpdater, tray: require('../../src/main/tray.js'), claude: require('../../src/main/claude.js') };
  } finally {
    Object.assign(globalThis, { setTimeout: later, setInterval: every });
    Module._load = real;
    process.windowsStore = before;
  }
}

test('Store version: the Store updates it, electron-updater is never loaded', async () => {
  const m = load({ store: true });
  assert.deepEqual(m.loaded, []);
  assert.equal(m.hasUpdater(), false);
  assert.deepEqual(await m.handlers['update:check'](), { ok: true, store: true });
  assert.deepEqual(m.opened, ['ms-windows-store://downloadsandupdates']);
});

test('Store version: starting with Windows is set in Windows, not in the registry', () => {
  const m = load({ store: true });
  assert.equal(m.tray.loginEnabled(), false);
  m.tray.setLogin(true);
  assert.deepEqual(m.login, []);
  assert.deepEqual(m.opened, ['ms-settings:startupapps']);
});

test('Store version: Claude is never told to start Sunup by its path', () => {
  const m = load({ store: true });
  assert.throws(() => m.handlers['claude:copyConfig'](), /conexão com o Claude|connection to Claude/);
});

test('installer version: everything as before', async () => {
  const m = load({ store: undefined });
  assert.deepEqual(m.loaded, ['electron-updater']);
  assert.equal(m.hasUpdater(), true);
  assert.equal((await m.handlers['update:check']()).ok, true);
  assert.equal(m.tray.loginEnabled(), true);
  m.tray.setLogin(false);
  assert.deepEqual(m.login, [{ openAtLogin: false, args: ['--hidden'] }]);
  assert.deepEqual(m.opened, []);
  m.handlers['claude:copyConfig']();
});
