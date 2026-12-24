'use strict';
// Sunup main process: startup. Each part lives in its own module and registers its own IPC:
//   context.js   shared state (window, notes folder, config, areas, integrations)
//   config.js    config.json          language.js  app language
//   vault.js     the notes folder     files.js     file IPC (read, write, rename, search…)
//   areas.js     areas per client     reminders.js reminder notifications and morning summary
//   claude.js    Claude (MCP): access per area, connecting Claude Code
//   skills.js    skill factory: Claude Code and Codex skills on this computer
//   integrations.js  Granola, issues/PRs/alerts, ChatGPT    updater.js  updates from GitHub
//   window.js    the window           tray.js / menu.js  tray icon and app menu
//   settings.js  settings, dialogs, context menus          smoke.js  local test script
const { app, globalShortcut, session } = require('electron');
const fs = require('fs');

// The app was called Morrow until 0.34. Its data stays in %APPDATA%\Morrow: settings, connections and the
// Claude configs already registered point there. Has to run before anything reads userData.
app.setPath('userData', !app.isPackaged && process.env.NOTAS_USERDATA
  ? process.env.NOTAS_USERDATA
  : require('path').join(app.getPath('appData'), 'Morrow'));

// "Usar menos memória": without the GPU process the app uses ~85 MB less; drawing goes to the processor.
// Only before the app is ready, so it is read straight from config.json and takes effect on the next start.
try {
  if (JSON.parse(fs.readFileSync(require('path').join(app.getPath('userData'), 'config.json'), 'utf8')).lowMemory) app.disableHardwareAcceleration();
} catch { /* no config yet */ }

const { ctx, SMOKE, QUICK_KEY } = require('./context');
const { loadConfig, saveConfigNow, migrateFromNotas } = require('./config');
const { setChromiumLocale, applyLang } = require('./language');
const vault = require('./vault');
const { setupUpdater } = require('./updater');
const { startReminders } = require('./reminders');
const { setupIntegrations } = require('./integrations');
const { createWindow, showWindow, command } = require('./window');
const { createTray } = require('./tray');
const { buildAppMenu } = require('./menu');
// modules that only register IPC handlers
require('./files');
require('./artifacts');
require('./artifact-thumbs');
require('./areas');
require('./claude');
require('./skills');
require('./content');
require('./board');
require('./youtube');
require('./settings');

setChromiumLocale();
// Instalado, o atalho do menu Iniciar usa este id e as notificações aparecem com o nome do app.
app.setAppUserModelId(app.isPackaged ? 'local.morrow.app' : process.execPath);

if (!app.requestSingleInstanceLock()) {
  app.quit();
} else {
  // a second start (double-click on a note, Start menu) brings this window back instead
  app.on('second-instance', (e, argv) => {
    if (argv.includes('--hidden')) return;
    showWindow();
    const f = vault.fileFromArgv(argv);
    if (f) vault.openOutside(f);
  });

  app.whenReady().then(() => {
    migrateFromNotas();
    loadConfig();
    applyLang();
    startReminders();
    setupIntegrations();
    setupUpdater();
    if (ctx.config.root && fs.existsSync(ctx.config.root)) vault.setRoot(ctx.config.root);
    createTray();
    if (!SMOKE) {
      try { globalShortcut.register(QUICK_KEY, () => command('new-reminder')); } catch { /* atalho ocupado */ }
    }
    try { session.defaultSession.setSpellCheckerLanguages(['pt-BR', 'en-US']); } catch { /* idioma indisponível */ }
    buildAppMenu();
    createWindow();
    // the MCP server for Claude Code, one for every session (src/main/mcp-http.js)
    require('./mcp-http').startMcpHttp().then(() => require('./claude').syncRegistration());
  });

  app.on('before-quit', () => { ctx.quitting = true; });
  app.on('will-quit', () => { globalShortcut.unregisterAll(); if (ctx.reminders) ctx.reminders.stop(); });

  app.on('window-all-closed', () => {
    vault.stopWatch();
    saveConfigNow();
    app.quit();
  });
}
