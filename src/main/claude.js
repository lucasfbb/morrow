'use strict';
// Claude (MCP): which areas Claude can read or change, the button that adds Sunup's MCP server to
// Claude Code, and the list of what Claude changed. The server itself is src/mcp: served by this app over
// HTTP for Claude Code (dist/mcp-http.js), or started per client over stdio (dist/mcp.js).
// The areas and the list live in the notes folder (.sunup/claude.json and claude-log.jsonl), not in
// config.json: why in src/core/claude-access.js.
const { app, ipcMain, clipboard } = require('electron');
const { execFile } = require('child_process');
const os = require('os');
const path = require('path');
const fs = require('fs');
const { ctx, ROOT, SMOKE } = require('./context');
const { saveConfigNow } = require('./config');
const { t } = require('../core/i18n');
const { isStore } = require('./store');
const claudeAccess = require('../core/claude-access');
const { OLD, isOldServer } = require('../core/old-name');
const { startMcpHttp, mcpHttp } = require('./mcp-http');

const NAME = 'sunup';

// how any MCP client starts the server: Sunup's own executable running as Node, told the notes folder
function serverConfig() {
  return {
    command: process.execPath,
    args: [path.join(ROOT, 'dist', 'mcp.js'), ...(ctx.root ? ['--root', ctx.root] : []), '--data', app.getPath('userData')],
    env: { ELECTRON_RUN_AS_NODE: '1' },
  };
}

// the same, for another program to start. The Microsoft Store version can't be started by its path (the
// folder changes on every update), so there only the HTTP server of the running app works.
function startableConfig() {
  if (isStore) throw new Error(t('A conexão com o Claude não abriu. Feche o Sunup, abra de novo e tente outra vez.'));
  return serverConfig();
}

// ---------- Claude Code ----------
function claudeExe() {
  const dirs = [path.join(os.homedir(), '.local', 'bin'), ...String(process.env.PATH || '').split(path.delimiter)];
  for (const d of dirs) {
    // only the .exe: a .cmd (old npm install) would need a shell, so there the person copies the command
    const p = d && path.join(d, process.platform === 'win32' ? 'claude.exe' : 'claude');
    if (p && fs.existsSync(p)) return p;
  }
  return null;
}
const claudeConfigFile = () => path.join(process.env.CLAUDE_CONFIG_DIR || os.homedir(), '.claude.json');

// Claude Code talks to this running app over HTTP (src/main/mcp-http.js): one server for every session
function httpConfig() {
  const s = mcpHttp();
  return s ? { type: 'http', url: `http://127.0.0.1:${s.port}/mcp`, headers: { Authorization: `Bearer ${s.token}` } } : null;
}

// what Claude Code has registered: false, 'ok', 'stale', 'stdio', 'old' or, with no HTTP server, the
// stdio states (src/core/claude-access.js)
const servers = () => { try { return JSON.parse(fs.readFileSync(claudeConfigFile(), 'utf8')).mcpServers || {}; } catch { return {}; } };
// this app, registered by a version that had the old name
const oldRegistered = () => isOldServer(servers()[OLD.server]);
function registered() {
  try {
    const reg = servers()[NAME];
    const h = httpConfig();
    return h ? claudeAccess.httpRegistrationState(reg, h, serverConfig()) : claudeAccess.registrationState(reg, serverConfig());
  } catch { return false; }
}
// for the window: false, 'ok' or 'old' (points to another Sunup, port or notes folder)
const codeState = () => { const r = registered(); return r && r !== 'ok' ? 'old' : r; };

function runClaude(args) {
  const exe = claudeExe();
  if (!exe) return Promise.reject(new Error(t('Não achei o Claude Code neste computador. Copie a configuração e adicione à mão.')));
  const env = { ...process.env };
  delete env.ELECTRON_RUN_AS_NODE;
  return new Promise((resolve, reject) => {
    execFile(exe, args, { timeout: 30000, windowsHide: true, env, cwd: os.homedir() }, (err, stdout, stderr) => {
      if (err) reject(new Error(String(stderr || stdout || err.message).trim().slice(0, 300))); else resolve(stdout);
    });
  });
}
async function connectCode() {
  await register();
  // after the new one, so a failure in between never leaves Claude Code without it
  if (oldRegistered()) await runClaude(['mcp', 'remove', OLD.server, '-s', 'user']);
}
async function register() {
  await startMcpHttp();
  const h = httpConfig();
  const c = h ? null : startableConfig(); // before removing the registration that is there
  if (registered()) await runClaude(['mcp', 'remove', NAME, '-s', 'user']);
  if (h) {
    await runClaude(['mcp', 'add', '--transport', 'http', '-s', 'user', NAME, h.url, '--header', `Authorization: ${h.headers.Authorization}`]);
    return;
  }
  // the HTTP server could not start: the old way, one Sunup process per Claude session
  await runClaude(['mcp', 'add', NAME, '-s', 'user', '-e', 'ELECTRON_RUN_AS_NODE=1', '--', c.command, ...c.args]);
}

// ---------- access per area ----------
const access = () => (ctx.root ? claudeAccess.readAccess(ctx.root, ctx.config) : {});
function setAccess(key, level) {
  if (!ctx.root) throw new Error(t('Nenhuma pasta aberta'));
  claudeAccess.setLevel(ctx.root, key, level, ctx.config); // the server reads it on its next call
}

// ---------- what Claude changed ----------
const history = () => (ctx.root ? claudeAccess.readLog(ctx.root, 30) : [])
  .map(x => ({ at: x.at, tool: x.tool, summary: x.summary, before: x.before || '', file: path.join(ctx.root, x.path) }));

// ---------- on opening a notes folder ----------
// brings the areas and the list from the old place (once per folder) and, when Claude Code has this
// Sunup registered for another folder (or in the old form, without --root), points it to this one
let following = null;
function followRoot() {
  if (!ctx.root) return;
  try {
    const legacy = claudeAccess.legacyLogFiles(app.getPath('userData'));
    if (claudeAccess.migrate(ctx.root, ctx.config, legacy)) saveConfigNow();
  } catch (e) { console.error('claude migrate', e); }
  syncRegistration();
}

// Claude Code registered with this Sunup the old way (a process per session) or with a port/token that
// changed: moved to the HTTP server of this app. Only the installed app does it (a dev build has its own
// data folder and token, and must not take Claude Code from the installed one).
async function syncRegistration() {
  if (SMOKE || following || !app.isPackaged) return;
  await startMcpHttp();
  const r = registered();
  const renamed = oldRegistered() && r !== 'old';
  if (!renamed && r !== 'stdio' && r !== 'stale' && r !== 'folder') return;
  following = connectCode().catch(e => console.error('claude registration', e)).finally(() => { following = null; });
}

// ---------- the wall between clients ----------
const wall = () => (ctx.root ? claudeAccess.readWall(ctx.root) : false);
// how many working folders belong to a client (what the wall goes by)
const wallFolders = () => (ctx.root ? Object.keys(claudeAccess.readFolders(ctx.root)).length : 0);
function setWall(on) {
  if (!ctx.root) throw new Error(t('Nenhuma pasta aberta'));
  claudeAccess.setWall(ctx.root, !!on, ctx.config); // the server reads it on its next call
}

const status = () => ({ code: codeState(), installed: !!claudeExe(), access: access(), history: history(), wall: wall(), wallFolders: wallFolders() });

ipcMain.handle('claude:status', () => status());
ipcMain.handle('claude:setAccess', (e, key, level) => { setAccess(String(key), level); return status(); });
ipcMain.handle('claude:setWall', (e, on) => { setWall(on === true); return status(); });
ipcMain.handle('claude:connect', async () => {
  try { await connectCode(); return { ok: true, ...status() }; } catch (err) { return { ok: false, error: String(err.message || err) }; }
});
ipcMain.handle('claude:disconnect', async () => {
  try { await runClaude(['mcp', 'remove', NAME, '-s', 'user']); return { ok: true, ...status() }; } catch (err) { return { ok: false, error: String(err.message || err) }; }
});
ipcMain.handle('claude:copyConfig', () => { clipboard.writeText(JSON.stringify({ mcpServers: { [NAME]: httpConfig() || startableConfig() } }, null, 2)); });

module.exports = { followRoot, syncRegistration };
