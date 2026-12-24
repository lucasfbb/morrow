'use strict';
// Until 0.34 the app was called Morrow. This file is the only one that still knows that name: it finds
// what those versions left (settings, the folder inside the notes, the server in Claude Code) and
// brings it to the new name, so nobody loses anything. No Electron: used by src/main and src/mcp.
const path = require('path');
const fs = require('fs');

const OLD = { data: 'Morrow', vault: '.morrow', server: 'morrow', topic: 'morrow', appId: 'local.morrow.app', updater: 'morrow-updater' };
const DATA = 'Sunup';
const VAULT = '.sunup';

// ---------- the folder inside the notes (areas, connections, what Claude may see) ----------
// The name in use in this notes folder. While the old one could not be renamed, it keeps being used.
function vaultDirName(root) {
  return !fs.existsSync(path.join(root, VAULT)) && fs.existsSync(path.join(root, OLD.vault)) ? OLD.vault : VAULT;
}

// true when it was renamed now. A file open in there makes it fail: the next opening tries again.
function moveVaultFolder(root) {
  if (vaultDirName(root) !== OLD.vault) return false;
  try { fs.renameSync(path.join(root, OLD.vault), path.join(root, VAULT)); return true; } catch { return false; }
}

// ---------- the app's data folder ----------
const readConfig = dir => { try { return JSON.parse(fs.readFileSync(path.join(dir, 'config.json'), 'utf8')); } catch { return null; } };
// what Chromium makes again by itself, and the files that only count while the app is open
const SKIP = new Set(['Cache', 'Code Cache', 'GPUCache', 'DawnCache', 'DawnGraphiteCache', 'DawnWebGPUCache', 'GrShaderCache', 'ShaderCache', 'Crashpad', 'blob_storage', 'lockfile']);

// Returns { dir, moved }: the folder to use now. The sign-ins only open with the "Local State" file that
// was next to them, so the whole folder goes, before anything reads it.
function moveSettings(appData) {
  const from = path.join(appData, OLD.data);
  const to = path.join(appData, DATA);
  if (fs.existsSync(path.join(to, 'config.json'))) return { dir: to, moved: false };
  const old = readConfig(from);
  if (!old || !old.root) return { dir: to, moved: false }; // never used, or another app with that name
  try {
    if (fs.existsSync(to)) fs.rmdirSync(to); // only an empty one
    fs.renameSync(from, to);
    return { dir: to, moved: true };
  } catch { /* something in there is open: copy instead */ }
  try {
    fs.cpSync(from, to, { recursive: true, force: true, filter: src => !SKIP.has(path.basename(src)) && path.resolve(src) !== path.join(from, 'config.json') });
    fs.copyFileSync(path.join(from, 'config.json'), path.join(to, 'config.json')); // last: it says the copy is whole
    return { dir: to, moved: true };
  } catch { return { dir: from, moved: false }; } // the old folder still works; the next start tries again
}

// ---------- Claude Code ----------
// is this registration (under the old name) this app's, and not something of the person's own?
function isOldServer(reg) {
  if (!reg) return false;
  if (reg.type === 'http') return /^http:\/\/(127\.0\.0\.1|localhost):\d+\/mcp$/.test(String(reg.url || ''));
  return /(^|[\\/])morrow\.exe$/i.test(String(reg.command || '')) && /[\\/]dist[\\/]mcp\.js$/i.test(String((reg.args || [])[0] || ''));
}

module.exports = { OLD, DATA, VAULT, vaultDirName, moveVaultFolder, moveSettings, isOldServer };
