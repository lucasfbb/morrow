'use strict';
// IPC for app settings and small native pieces the window asks for: confirm dialogs and context menus.
const { app, ipcMain, dialog, Menu, BrowserWindow } = require('electron');
const { ctx, QUICK_KEY } = require('./context');
const { saveConfig, saveConfigNow } = require('./config');
const { applyLang } = require('./language');
const { isStore } = require('./store');
const { loginEnabled, setLogin, updateTrayMenu } = require('./tray');
const { t, getLang } = require('../core/i18n');

ipcMain.handle('settings:get', () => ({
  packaged: app.isPackaged,
  store: isStore,
  openAtLogin: loginEnabled(),
  closeToTray: ctx.config.closeToTray !== false,
  lowMemory: !!ctx.config.lowMemory,
  brief: (ctx.config.brief || {}).enabled !== false,
  briefTime: (ctx.config.brief || {}).time || '08:00',
  quickKey: QUICK_KEY.replace('CommandOrControl', 'Ctrl'),
  lang: getLang(),
  langPref: ctx.config.lang || 'auto',
}));

function setLowMemory(on) { ctx.config.lowMemory = !!on; saveConfigNow(); updateTrayMenu(); askRestart(); }

ipcMain.handle('settings:set', (e, key, value) => {
  const config = ctx.config;
  if (key === 'openAtLogin') setLogin(!!value);
  if (key === 'closeToTray') { config.closeToTray = !!value; saveConfig(); }
  if (key === 'lowMemory') { setLowMemory(value); return; }
  if (key === 'brief') { config.brief = { ...(config.brief || {}), enabled: !!value }; saveConfig(); }
  if (key === 'lang') {
    applyLang(value);
    saveConfigNow();
    // redraw the window in the new language (a reload from the page itself is blocked by will-navigate)
    setTimeout(() => { if (!e.sender.isDestroyed()) e.sender.reload(); }, 50);
  }
  updateTrayMenu();
});

// "Usar menos memória" only takes effect when the app starts again
async function askRestart() {
  const r = await dialog.showMessageBox(BrowserWindow.getFocusedWindow() || ctx.win, {
    type: 'question',
    buttons: [t('Reiniciar agora'), t('Depois')],
    defaultId: 0,
    cancelId: 1,
    message: t('O Sunup precisa reiniciar para aplicar'),
    detail: t('A mudança vale a partir da próxima vez que o Sunup abrir.'),
  });
  if (r.response !== 0) return;
  ctx.quitting = true;
  app.relaunch();
  app.quit();
}

// any other config key the window keeps (theme, sidebar width, last files…)
ipcMain.handle('config:set', (e, key, value) => {
  ctx.config[key] = value;
  saveConfig();
  if (key === 'theme') require('./quick').refreshLook();
});

ipcMain.handle('dialog:confirm', async (e, message, detail, okLabel) => {
  const r = await dialog.showMessageBox(ctx.win, {
    type: 'question', message, detail: detail || '', buttons: [okLabel || 'OK', t('Cancelar')], defaultId: 0, cancelId: 1, noLink: true,
  });
  return r.response === 0;
});

// native context menu built from [{ id, label, enabled }, '-'…]; resolves with the chosen id
ipcMain.handle('menu:context', (e, items) => new Promise(resolve => {
  let chosen = null;
  const template = items.map(it => (it === '-' ? { type: 'separator' } : { label: it.label, enabled: it.enabled !== false, click: () => { chosen = it.id; } }));
  Menu.buildFromTemplate(template).popup({
    window: BrowserWindow.fromWebContents(e.sender),
    callback: () => setTimeout(() => resolve(chosen), 0),
  });
}));

module.exports = { setLowMemory };
