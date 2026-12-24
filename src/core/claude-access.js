'use strict';
// What Claude may see in a notes folder and what it changed there, kept inside the folder itself
// (<notes folder>/.sunup/claude.json and claude-log.jsonl). No Electron: used by the app (src/main/claude.js)
// and by the MCP server (src/mcp).
//
// Why inside the notes folder and not in the app's data folder (%APPDATA%\Sunup): the MCP server runs
// as a child of the Claude app, and on Windows the Store (MSIX) build of Claude sees its own copy of
// %APPDATA%. Its writes land in %LOCALAPPDATA%\Packages\<package>\LocalCache\Roaming, and its reads prefer
// that copy when it exists. So the server and the app would each read and write a different config.json
// and log. The notes folder is a normal folder: both see the same files.
const path = require('path');
const fs = require('fs');
const { routeSession, projectFolder } = require('./claude-sessions');
const { OLD, vaultDirName } = require('./old-name');

const ACCESS_FILE = 'claude.json';
const LOG_FILE = 'claude-log.jsonl';
const LOCK_FILE = 'claude.lock';
const FOLDERS_FILE = 'claude-sessions.json'; // { folders: { <working folder>: <area> } }, written by the app
const LEVELS = ['read', 'write'];
const LOG_MAX = 2 * 1024 * 1024;
const LOG_KEEP = 300;

const fileIn = (root, name) => path.join(root, vaultDirName(root), name);
// the key the old versions used in config.claudeAreas
const rootKey = root => path.resolve(String(root || '')).toLowerCase();

function cleanAreas(areas) {
  const out = {};
  for (const [k, v] of Object.entries(areas && typeof areas === 'object' ? areas : {})) if (LEVELS.includes(v)) out[k] = v;
  return out;
}

// areas shared with Claude: { <area folder or __geral__>: 'read' | 'write' }.
// Before the first open of this version the folder has no claude.json yet: then the old place
// (config.claudeAreas of the app) still counts. A claude.json that exists but can't be read shares nothing.
function readAccess(root, legacyConfig) {
  const file = fileIn(root, ACCESS_FILE);
  if (fs.existsSync(file)) {
    try { return cleanAreas(JSON.parse(fs.readFileSync(file, 'utf8')).areas); } catch { return {}; }
  }
  return cleanAreas(((legacyConfig && legacyConfig.claudeAreas) || {})[rootKey(root)]);
}

function writeFile(root, data) {
  const file = fileIn(root, ACCESS_FILE);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, JSON.stringify(data, null, 2));
  fs.renameSync(tmp, file); // the server never reads half a file
}

// the wall between clients: a session opened in a client's folder only sees that client. Off by default.
function readWall(root) {
  try { return JSON.parse(fs.readFileSync(fileIn(root, ACCESS_FILE), 'utf8')).wall === true; } catch { return false; }
}

function writeAccess(root, areas) {
  writeFile(root, { areas: cleanAreas(areas), ...(readWall(root) ? { wall: true } : {}) });
}

function setWall(root, on, legacyConfig) {
  writeFile(root, { areas: readAccess(root, legacyConfig), ...(on ? { wall: true } : {}) });
}

// the working folders the person gave to a client (Sunup: Connections > Agent sessions)
function readFolders(root) {
  try { return JSON.parse(fs.readFileSync(fileIn(root, FOLDERS_FILE), 'utf8')).folders || {}; } catch { return {}; }
}

const realFolder = folder => { try { return fs.realpathSync.native(folder); } catch { return path.resolve(folder); } };

// the repository a worktree outside it belongs to: its ".git" is a file "gitdir: <repo>/.git/worktrees/<name>"
function mainRepo(folder) {
  let dir = path.resolve(folder);
  for (;;) {
    const git = path.join(dir, '.git');
    let stat = null;
    try { stat = fs.statSync(git); } catch { /* look above */ }
    if (stat) {
      if (!stat.isFile()) return '';
      try {
        const m = /^gitdir:\s*(.+?)[\\/]\.git[\\/]worktrees[\\/][^\\/]+\s*$/m.exec(fs.readFileSync(git, 'utf8'));
        return m ? path.resolve(dir, m[1]) : '';
      } catch { return ''; }
    }
    const up = path.dirname(dir);
    if (up === dir) return '';
    dir = up;
  }
}

// The areas a session working in `sessionFolders` is kept to, as a Set of area keys, or null for no wall
// (none of the folders belongs to a client). A folder belongs to a client when it is inside that client's
// folder of notes, or inside a working folder given to it (worktrees count as their repository).
function wallAreas(root, sessionFolders, areaKeys) {
  const known = new Set(areaKeys);
  const mapped = readFolders(root);
  // the same folder has more than one way of being written (a junction, a link, the short names of
  // Windows): both sides are compared by their real path first, then as written
  const realMapped = Object.fromEntries(Object.entries(mapped).map(([f, area]) => [realFolder(f), area]));
  const realRoot = realFolder(root);
  const out = new Set();
  for (const folder of sessionFolders || []) {
    if (!folder) continue;
    const real = realFolder(folder);
    const inside = path.relative(realRoot, real);
    const top = inside && !inside.startsWith('..') && !path.isAbsolute(inside) ? inside.split(/[\\/]/)[0].toLowerCase() : '';
    let area = areaKeys.find(k => k.toLowerCase() === top) || null;
    const route = f => routeSession(f, realMapped) || routeSession(f, mapped);
    for (const f of [real, folder]) area = area || route(f) || route(projectFolder(f));
    if (!area) { const repo = mainRepo(real); if (repo) area = route(realFolder(repo)); }
    if (area && known.has(area)) out.add(area);
  }
  return out.size ? out : null;
}

function setLevel(root, key, level, legacyConfig) {
  const cur = { ...readAccess(root, legacyConfig) };
  if (LEVELS.includes(level)) cur[key] = level; else delete cur[key];
  writeAccess(root, cur);
  return cur;
}

// ---------- what Claude changed ----------
const parseLines = s => String(s || '').split('\n').map(l => { try { return l.trim() ? JSON.parse(l) : null; } catch { return null; } }).filter(x => x && x.at);

function appendLog(root, entry) {
  const file = fileIn(root, LOG_FILE);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  if (fs.existsSync(file) && fs.statSync(file).size > LOG_MAX) {
    fs.writeFileSync(file, fs.readFileSync(file, 'utf8').trim().split('\n').slice(-LOG_KEEP).join('\n') + '\n');
  }
  fs.appendFileSync(file, JSON.stringify({ at: new Date().toISOString(), ...entry }) + '\n');
}

// newest first
function readLog(root, limit = 30) {
  try { return parseLines(fs.readFileSync(fileIn(root, LOG_FILE), 'utf8')).slice(-LOG_KEEP).reverse().slice(0, limit); } catch { return []; }
}

// ---------- moving from the app's data folder ----------
// logs the old versions wrote: the app's own and the copies the Store build of an MCP client made
// (%LOCALAPPDATA%\Packages\<package>\LocalCache\Roaming\<app folder>\claude-log.jsonl)
function legacyLogFiles(userData, localAppData = process.env.LOCALAPPDATA) {
  const out = [path.join(userData, LOG_FILE)];
  if (localAppData) {
    const pkgs = path.join(localAppData, 'Packages');
    let names = [];
    try { names = fs.readdirSync(pkgs); } catch { /* not Windows, or no packages */ }
    for (const n of names) for (const app of new Set([path.basename(userData), OLD.data])) out.push(path.join(pkgs, n, 'LocalCache', 'Roaming', app, LOG_FILE));
  }
  return out.filter(f => fs.existsSync(f));
}

// entries of this folder from the old logs, merged with what is already in the folder's log
function mergeLogs(root, current, legacy) {
  const key = rootKey(root);
  const seen = new Set();
  const out = [];
  for (const e of [...current, ...legacy.filter(x => x.root && rootKey(x.root) === key)]) {
    const { root: _drop, ...rest } = e;
    const id = `${rest.at}|${rest.tool}|${rest.path}|${rest.summary}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push(rest);
  }
  return out.sort((a, b) => String(a.at).localeCompare(String(b.at))).slice(-LOG_KEEP);
}

// Once per notes folder, on opening it: brings its shared areas out of config.claudeAreas and its
// entries out of the old logs. Returns true when config changed (the caller saves it).
function migrate(root, config, legacyLogs = []) {
  if (!root || fs.existsSync(fileIn(root, ACCESS_FILE))) return false;
  const key = rootKey(root);
  const areas = ((config && config.claudeAreas) || {})[key];
  const legacy = [];
  for (const f of legacyLogs) { try { legacy.push(...parseLines(fs.readFileSync(f, 'utf8'))); } catch { /* unreadable: skip */ } }
  const logFile = fileIn(root, LOG_FILE);
  let current = [];
  try { current = parseLines(fs.readFileSync(logFile, 'utf8')); } catch { /* none yet */ }
  const merged = mergeLogs(root, current, legacy);
  if (merged.length > current.length) {
    fs.mkdirSync(path.dirname(logFile), { recursive: true });
    fs.writeFileSync(logFile, merged.map(e => JSON.stringify(e)).join('\n') + '\n');
  }
  writeAccess(root, areas); // also marks the folder as moved
  if (!areas) return false;
  const rest = { ...config.claudeAreas };
  delete rest[key];
  if (Object.keys(rest).length) config.claudeAreas = rest; else delete config.claudeAreas;
  return true;
}

// ---------- how the MCP server is started ----------
// mcp.js --root <notes folder> [--data <app data folder>]. Old registrations pass only --data.
function parseServerArgs(argv) {
  const get = name => { const i = argv.indexOf(name); return i >= 0 && argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[i + 1] : ''; };
  return { root: get('--root'), data: get('--data') };
}

// how a registered server ({ command, args }) compares with the one this Sunup would register:
// false (none), 'ok', 'folder' (this same Sunup, but another notes folder or the old form without --root:
// the app may fix it by itself) or 'old' (another installation of Sunup: left alone)
function registrationState(registered, wanted) {
  if (!registered) return false;
  const args = registered.args || [];
  if (registered.command !== wanted.command || args[0] !== wanted.args[0]) return 'old';
  return JSON.stringify(args) === JSON.stringify(wanted.args) ? 'ok' : 'folder';
}

// Claude Code talking to the running app over HTTP (src/mcp/http.js). How a registration compares with
// { url, headers } of this Sunup: false (none), 'ok', 'stale' (HTTP to Sunup on this machine, other port or
// token), 'stdio' (the old way, this same Sunup: worth moving to HTTP) or 'old' (anything else: left alone)
function httpRegistrationState(registered, wanted, stdioWanted) {
  if (!registered) return false;
  if (registered.type === 'http') {
    const auth = (registered.headers || {}).Authorization || (registered.headers || {}).authorization;
    if (registered.url === wanted.url && auth === wanted.headers.Authorization) return 'ok';
    return /^http:\/\/(127\.0\.0\.1|localhost):\d+\/mcp$/.test(String(registered.url || '')) ? 'stale' : 'old';
  }
  if (stdioWanted) { const s = registrationState(registered, stdioWanted); if (s === 'ok' || s === 'folder') return 'stdio'; }
  return 'old';
}

module.exports = {
  httpRegistrationState,
  ACCESS_FILE, LOG_FILE, LOCK_FILE, LEVELS, fileIn, rootKey,
  readAccess, writeAccess, setLevel, readWall, setWall, readFolders, wallAreas, appendLog, readLog, legacyLogFiles, mergeLogs, migrate, parseServerArgs, registrationState,
};
