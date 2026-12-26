'use strict';
// The version installed from the Microsoft Store. Windows runs it from a read-only folder that changes
// on every update and keeps what it writes to the registry and to %APPDATA% in a private place, so there:
//   the Store updates the app (no electron-updater);
//   starting with Windows is a task declared in the package (scripts/dist-store.mjs), turned on in
//   Windows' own settings;
//   no other program can be told to start Sunup by its path (src/main/claude.js).
// SUNUP_STORE=1 shows that version's screens in a development build.
const { app, shell } = require('electron');

const isStore = process.windowsStore === true || (!app.isPackaged && process.env.SUNUP_STORE === '1');

const openStoreUpdates = () => shell.openExternal('ms-windows-store://downloadsandupdates');
const openStartupSettings = () => shell.openExternal('ms-settings:startupapps');

module.exports = { isStore, openStoreUpdates, openStartupSettings };
