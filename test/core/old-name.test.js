'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const os = require('os');
const path = require('path');
const { OLD, vaultDirName, moveVaultFolder, moveSettings, isOldServer } = require('../../src/core/old-name');
const { readAreas } = require('../../src/core/vault-files');
const access = require('../../src/core/claude-access');
const phone = require('../../src/core/phone-notice');

const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'sunup-old-'));
const put = (base, files) => { for (const [f, text] of Object.entries(files)) { const p = path.join(base, f); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, text); } };
const read = (...p) => fs.readFileSync(path.join(...p), 'utf8');
const has = (...p) => fs.existsSync(path.join(...p));
const oldData = { 'Morrow/config.json': '{"root":"C:\\\\Notes","theme":"dark"}', 'Morrow/Local State': 'key', 'Morrow/connections/a.bin': 'login', 'Morrow/Cache/x': 'cache' };

test('the settings folder is renamed whole, once', () => {
  const base = tmp();
  put(base, oldData);
  assert.deepEqual(moveSettings(base), { dir: path.join(base, 'Sunup'), moved: true });
  assert.equal(read(base, 'Sunup', 'Local State'), 'key');
  assert.equal(read(base, 'Sunup', 'connections', 'a.bin'), 'login');
  assert.ok(!has(base, 'Morrow'));
  assert.deepEqual(moveSettings(base), { dir: path.join(base, 'Sunup'), moved: false });
});

test('a new install, and another app that also has a folder with the old name', () => {
  const base = tmp();
  assert.deepEqual(moveSettings(base), { dir: path.join(base, 'Sunup'), moved: false });
  put(base, { 'Morrow/config.json': '{"other":"app"}' });
  assert.deepEqual(moveSettings(base), { dir: path.join(base, 'Sunup'), moved: false });
  assert.ok(has(base, 'Morrow', 'config.json'));
  put(base, { 'Morrow/config.json': 'not json' });
  assert.equal(moveSettings(base).moved, false);
});

test('settings already in the new folder are never replaced', () => {
  const base = tmp();
  put(base, { ...oldData, 'Sunup/config.json': '{"root":"D:\\\\New"}' });
  assert.equal(moveSettings(base).moved, false);
  assert.match(read(base, 'Sunup', 'config.json'), /New/);
  assert.ok(has(base, 'Morrow', 'config.json'));
});

test('when the folder cannot be renamed it is copied, without the caches', () => {
  const base = tmp();
  put(base, { ...oldData, 'Sunup/Local State': 'half of a copy that stopped' }); // not empty: the rename fails
  assert.deepEqual(moveSettings(base), { dir: path.join(base, 'Sunup'), moved: true });
  assert.equal(read(base, 'Sunup', 'Local State'), 'key');
  assert.equal(read(base, 'Sunup', 'connections', 'a.bin'), 'login');
  assert.match(read(base, 'Sunup', 'config.json'), /dark/);
  assert.ok(!has(base, 'Sunup', 'Cache'));
});

test('when nothing can be written the old settings keep being used', () => {
  const base = tmp();
  put(base, { ...oldData, Sunup: 'a file with that name' });
  assert.deepEqual(moveSettings(base), { dir: path.join(base, 'Morrow'), moved: false });
  assert.ok(has(base, 'Morrow', 'config.json'));
});

test('the folder inside the notes: areas, images and what Claude may see go along', () => {
  const root = tmp();
  put(root, { 'Acme/a.md': '# a', '.morrow/areas.json': JSON.stringify({ areas: [{ name: 'Acme', folder: 'Acme', image: '.morrow/icons/acme.png' }] }), '.morrow/icons/acme.png': 'png', '.morrow/claude.json': '{"areas":{"Acme":"read"}}' });
  // before the move (a development build, or a file open in there) everything still works in the old folder
  assert.equal(vaultDirName(root), '.morrow');
  assert.equal(readAreas(root)[0].image, '.morrow/icons/acme.png');
  assert.deepEqual(access.readAccess(root), { Acme: 'read' });
  assert.equal(moveVaultFolder(root), true);
  assert.ok(!has(root, '.morrow'));
  assert.equal(vaultDirName(root), '.sunup');
  assert.equal(readAreas(root)[0].image, '.sunup/icons/acme.png');
  assert.ok(has(root, readAreas(root)[0].image));
  assert.deepEqual(access.readAccess(root), { Acme: 'read' });
  assert.equal(moveVaultFolder(root), false);
});

test('a notes folder that has both keeps the new one', () => {
  const root = tmp();
  put(root, { '.sunup/areas.json': '{"areas":[]}', '.morrow/areas.json': '{"areas":[]}' });
  assert.equal(moveVaultFolder(root), false);
  assert.equal(vaultDirName(root), '.sunup');
  assert.ok(has(root, '.morrow'));
  assert.equal(vaultDirName(tmp()), '.sunup');
});

test('only this app’s own registration in Claude Code is replaced', () => {
  assert.equal(isOldServer(undefined), false);
  assert.equal(isOldServer({ type: 'http', url: 'http://127.0.0.1:41999/mcp' }), true);
  assert.equal(isOldServer({ type: 'http', url: 'https://morrow.example.com/mcp' }), false);
  assert.equal(isOldServer({ command: 'C:\\Programs\\Morrow\\Morrow.exe', args: ['C:\\Programs\\Morrow\\resources\\app.asar\\dist\\mcp.js', '--data', 'D'] }), true);
  assert.equal(isOldServer({ command: 'node', args: ['C:\\mine\\morrow\\dist\\mcp.js'] }), false);
});

test('a phone topic with the old name keeps working', () => {
  assert.ok(phone.validTopic(`${OLD.topic}-abcdefghijklmnop1234`));
  assert.ok(phone.validTopic(phone.newTopic(Buffer.alloc(24, 7))));
  assert.ok(!phone.validTopic('other-abcdefghijklmnop1234'));
});
