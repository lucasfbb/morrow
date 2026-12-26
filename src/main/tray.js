'use strict';
// Tray icon (next to the clock) and its menu; "start with Windows".
const fs = require('fs');
const path = require('path');
const { app, Menu, Tray, nativeImage } = require('electron');
const { ctx, ROOT, QUICK_KEY } = require('./context');
const { saveConfig } = require('./config');
const { showWindow, command } = require('./window');
const { isStore, openStartupSettings } = require('./store');
const { t } = require('../core/i18n');

const loginEnabled = () => app.isPackaged && !isStore && app.getLoginItemSettings({ args: ['--hidden'] }).openAtLogin;
function setLogin(v) {
  if (isStore) { openStartupSettings(); return; }
  if (!app.isPackaged) return;
  app.setLoginItemSettings({ openAtLogin: v, args: ['--hidden'] });
}

// drawn for these sizes (two lines instead of three), not the app icon scaled down
function trayImage() {
  const img = nativeImage.createEmpty();
  for (const [scale, size] of [[1, 16], [1.25, 20], [1.5, 24], [2, 32]]) {
    img.addRepresentation({ scaleFactor: scale, buffer: fs.readFileSync(path.join(ROOT, 'assets', 'brand', `tray-${size}.png`)) });
  }
  return img;
}

function updateTrayMenu() {
  if (!ctx.tray) return;
  const { getUpdateState, hasUpdater } = require('./updater');
  const update = getUpdateState();
  ctx.tray.setContextMenu(Menu.buildFromTemplate([
    { label: t('Abrir o Sunup'), click: showWindow },
    { label: t('Hoje'), click: () => command('today') },
    { label: t('Novo lembrete…  ({key})', { key: QUICK_KEY.replace('CommandOrControl', 'Ctrl') }), click: () => command('new-reminder') },
    { label: t('Calendário'), click: () => command('calendar') },
    { label: t('Botão na tela'), type: 'checkbox', checked: require('./quick').isOn(), click: mi => require('./quick').setOn(mi.checked) },
    { type: 'separator' },
    isStore ? { label: t('Abrir junto com o Windows…'), click: openStartupSettings }
      : { label: t('Abrir junto com o Windows'), type: 'checkbox', checked: loginEnabled(), enabled: app.isPackaged, click: mi => { setLogin(mi.checked); updateTrayMenu(); } },
    { label: t('Fechar a janela deixa na bandeja'), type: 'checkbox', checked: ctx.config.closeToTray !== false, click: mi => { ctx.config.closeToTray = mi.checked; saveConfig(); } },
    { label: t('Usar menos memória (sem aceleração de vídeo)'), type: 'checkbox', checked: !!ctx.config.lowMemory, click: mi => require('./settings').setLowMemory(mi.checked) },
    { type: 'separator' },
    ...(update.state === 'available'
      ? [{ label: t('Nova versão {version} disponível…', { version: update.version }), click: () => { showWindow(); command('update'); } }]
      : [{ label: t('Procurar atualizações'), enabled: (hasUpdater() || isStore) && update.state !== 'downloading', click: () => command('check-update') }]),
    { label: t('Sobre o Sunup'), click: () => { showWindow(); command('about'); } },
    { label: t('Sair'), click: () => { ctx.quitting = true; app.quit(); } },
  ]));
}

function createTray() {
  ctx.tray = new Tray(trayImage());
  ctx.tray.setToolTip('Sunup');
  ctx.tray.on('click', showWindow);
  updateTrayMenu();
}

module.exports = { createTray, updateTrayMenu, loginEnabled, setLogin };
