'use strict';
// Sunup main process: startup. Each part lives in its own module and registers its own IPC:
//   context.js   shared state (window, notes folder, config, areas, integrations)
//   config.js    config.json          language.js  app language
//   vault.js     the notes folder     files.js     file IPC (read, write, rename, search…)
//   areas.js     areas per client     reminders.js reminder notifications and morning summary
//   claude.js    Claude (MCP): access per area, connecting Claude Code
//   skills.js    skill factory: Claude Code and Codex skills on this computer
//   integrations.js  Granola, issues/PRs/alerts, ChatGPT    updater.js  updates from GitHub
//   quick/       the floating button and its panel        voice/     speech to text on this computer
//   window.js    the window           tray.js / menu.js  tray icon and app menu
//   store.js     what changes in the Microsoft Store version
//   settings.js  settings, dialogs, context menus          smoke.js  local test script
//   old-name.js  the data folder, and what versions with the old name left
const { app, globalShortcut, session } = require('electron');
const fs = require('fs');

// Has to run before anything reads userData.
require('./old-name').useDataFolder();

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
const quick = require('./quick');

setChromiumLocale();
// Instalado, o atalho do menu Iniciar usa este id e as notificações aparecem com o nome do app.
// In the Microsoft Store version the package has its own id, and Windows takes no other.
if (!process.windowsStore) app.setAppUserModelId(app.isPackaged ? 'local.sunup.app' : process.execPath);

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
    require('./old-name').finishMove();
    if (!SMOKE) {
      try { globalShortcut.register(QUICK_KEY, () => command('new-reminder')); } catch { /* atalho ocupado */ }
    }
    try { session.defaultSession.setSpellCheckerLanguages(['pt-BR', 'en-US']); } catch { /* idioma indisponível */ }
    buildAppMenu();
    createWindow();
    quick.setup();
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
