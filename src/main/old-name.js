'use strict';
// The app's data folder, and what the versions with the old name (src/core/old-name.js) left on this
// computer: settings, starting with Windows and the updater's cache.
const { app } = require('electron');
const { execFile } = require('child_process');
const path = require('path');
const fs = require('fs');
const { OLD, DATA, moveSettings } = require('../core/old-name');
const { isStore } = require('./store');

let moved = false;

// Has to run before anything reads userData. Outside the installer the app never touches the installed
// one's data: it has its own folder, or the one in NOTAS_USERDATA. SUNUP_APPDATA stands for %APPDATA% in tests.
function useDataFolder() {
  const test = !app.isPackaged && process.env.SUNUP_APPDATA;
  if (!app.isPackaged && !test) {
    app.setPath('userData', process.env.NOTAS_USERDATA || path.join(app.getPath('appData'), `${DATA}-dev`));
    return;
  }
  const r = moveSettings(test || app.getPath('appData'));
  moved = r.moved;
  app.setPath('userData', r.dir);
}

// a notes folder opened by the installed app gets the new folder name; a development build leaves it
// alone, because the installed app may still be the old one
const mayMoveVault = () => app.isPackaged || !!process.env.SUNUP_APPDATA;

const reg = args => new Promise(resolve => execFile('reg', args, { windowsHide: true }, (err, out) => resolve(err ? '' : String(out))));
const RUN = 'HKCU\\Software\\Microsoft\\Windows\\CurrentVersion';

// "start with Windows" was on for the old executable, which no longer exists: turn it on for this one
async function moveLogin() {
  if (!await reg(['query', `${RUN}\\Run`, '/v', OLD.appId])) return;
  const off = /REG_BINARY\s+0[13579]/i.test(await reg(['query', `${RUN}\\Explorer\\StartupApproved\\Run`, '/v', OLD.appId])); // turned off in Task Manager
  const { setLogin, updateTrayMenu } = require('./tray');
  if (!off) setLogin(true);
  app.setLoginItemSettings({ openAtLogin: false, name: OLD.appId });
  updateTrayMenu();
}

// once, on the first start after the update
function finishMove() {
  if (!moved || !app.isPackaged || isStore || process.platform !== 'win32') return;
  moveLogin().catch(e => console.error('login', e));
  // the installer that is ending now may still run from there
  if (process.env.LOCALAPPDATA) setTimeout(() => fs.rm(path.join(process.env.LOCALAPPDATA, OLD.updater), { recursive: true, force: true }, () => {}), 120000).unref();
}

module.exports = { useDataFolder, finishMove, mayMoveVault };
