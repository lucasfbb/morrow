'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const ca = require('../../src/core/claude-access');

function tmp() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'morrow-access-'));
  const root = path.join(base, 'Notes');
  fs.mkdirSync(root);
  return { base, root, file: n => path.join(root, '.morrow', n) };
}
const jsonl = list => list.map(e => JSON.stringify(e)).join('\n') + '\n';
const readJsonl = f => fs.readFileSync(f, 'utf8').trim().split('\n').map(l => JSON.parse(l));

test('the areas are read from the notes folder, and only read/write count', () => {
  const s = tmp();
  assert.deepEqual(ca.readAccess(s.root), {});
  ca.setLevel(s.root, 'Acme', 'write');
  ca.setLevel(s.root, 'Beta', 'read');
  ca.setLevel(s.root, 'Gamma', 'admin');
  assert.deepEqual(ca.readAccess(s.root), { Acme: 'write', Beta: 'read' });
  ca.setLevel(s.root, 'Beta', null);
  assert.deepEqual(JSON.parse(fs.readFileSync(s.file('claude.json'), 'utf8')), { areas: { Acme: 'write' } });
  assert.ok(!fs.existsSync(s.file('claude.json.tmp')));
});

test('without claude.json the old config still counts; once it exists, config is ignored', () => {
  const s = tmp();
  // the old key was path.resolve(root).toLowerCase(): the case the folder is given in does not matter
  const config = { claudeAreas: { [path.resolve(s.root).toLowerCase()]: { Acme: 'write' } } };
  assert.deepEqual(ca.readAccess(s.root.toUpperCase(), config), { Acme: 'write' });
  ca.writeAccess(s.root, {});
  assert.deepEqual(ca.readAccess(s.root, config), {});
});

test('a broken claude.json shares nothing', () => {
  const s = tmp();
  fs.mkdirSync(path.dirname(s.file('claude.json')));
  fs.writeFileSync(s.file('claude.json'), '{"areas":');
  assert.deepEqual(ca.readAccess(s.root, { claudeAreas: { [path.resolve(s.root).toLowerCase()]: { Acme: 'write' } } }), {});
});

test('the log lives in the notes folder, newest first, and is trimmed when it grows', () => {
  const s = tmp();
  assert.deepEqual(ca.readLog(s.root), []);
  ca.appendLog(s.root, { tool: 'add_task', path: 'Acme/Lembretes.md', summary: 'one' });
  ca.appendLog(s.root, { tool: 'edit_note', path: 'Acme/API.md', summary: 'two' });
  assert.deepEqual(ca.readLog(s.root).map(e => e.summary), ['two', 'one']);
  const big = 'x'.repeat(8000);
  fs.writeFileSync(s.file('claude-log.jsonl'), jsonl(Array.from({ length: 400 }, (_, i) => ({ at: `2026-01-01T00:00:${i}`, summary: big }))));
  ca.appendLog(s.root, { tool: 'add_task', summary: 'last' });
  const kept = readJsonl(s.file('claude-log.jsonl'));
  assert.equal(kept.length, 301);
  assert.equal(kept[kept.length - 1].summary, 'last');
});

test('migrate: areas leave config.claudeAreas and old log entries of this folder come along, once', () => {
  const s = tmp();
  const other = path.join(s.base, 'Other');
  const key = path.resolve(s.root).toLowerCase();
  const config = { root: s.root, claudeAreas: { [key]: { Acme: 'write', Beta: 'read' }, [other.toLowerCase()]: { X: 'read' } } };
  const appLog = path.join(s.base, 'app-log.jsonl');
  const storeLog = path.join(s.base, 'store-log.jsonl');
  fs.writeFileSync(appLog, jsonl([
    { at: '2026-12-01T10:00:00Z', root: s.root, tool: 'add_task', path: 'Acme/Lembretes.md', summary: 'a' },
    { at: '2026-12-01T11:00:00Z', root: other, tool: 'add_task', path: 'X/y.md', summary: 'other folder' },
  ]) + 'not json\n');
  // the copy the Store build of Claude wrote: same entry again plus one the app never saw
  fs.writeFileSync(storeLog, jsonl([
    { at: '2026-12-01T10:00:00Z', root: s.root.toUpperCase(), tool: 'add_task', path: 'Acme/Lembretes.md', summary: 'a' },
    { at: '2026-12-02T09:00:00Z', root: s.root, tool: 'edit_note', path: 'Acme/API.md', summary: 'b', before: 'old' },
  ]));
  // the new server already wrote here before the app opened the folder
  fs.mkdirSync(path.join(s.root, '.morrow'));
  fs.writeFileSync(s.file('claude-log.jsonl'), jsonl([{ at: '2026-12-03T08:00:00Z', tool: 'add_task', path: 'Acme/Lembretes.md', summary: 'c' }]));

  assert.equal(ca.migrate(s.root, config, [appLog, storeLog, path.join(s.base, 'missing.jsonl')]), true);
  assert.deepEqual(ca.readAccess(s.root), { Acme: 'write', Beta: 'read' });
  assert.deepEqual(config.claudeAreas, { [other.toLowerCase()]: { X: 'read' } });
  const log = readJsonl(s.file('claude-log.jsonl'));
  assert.deepEqual(log.map(e => e.summary), ['a', 'b', 'c']);
  assert.ok(log.every(e => !('root' in e)));
  assert.equal(log[1].before, 'old');

  // second time: nothing to do, and the areas the person changes since are not overwritten
  ca.setLevel(s.root, 'Beta', null);
  config.claudeAreas[key] = { Beta: 'write' };
  assert.equal(ca.migrate(s.root, config, [appLog, storeLog]), false);
  assert.deepEqual(ca.readAccess(s.root), { Acme: 'write' });
  assert.equal(readJsonl(s.file('claude-log.jsonl')).length, 3);
});

test('migrate: a folder never shared gets an empty claude.json and config stays as it was', () => {
  const s = tmp();
  const config = { root: s.root };
  assert.equal(ca.migrate(s.root, config, []), false);
  assert.deepEqual(config, { root: s.root });
  assert.deepEqual(JSON.parse(fs.readFileSync(s.file('claude.json'), 'utf8')), { areas: {} });
  assert.ok(!fs.existsSync(s.file('claude-log.jsonl')));
  // the last folder in claudeAreas: the key goes away
  const t2 = tmp();
  const c2 = { claudeAreas: { [path.resolve(t2.root).toLowerCase()]: { Acme: 'read' } } };
  assert.equal(ca.migrate(t2.root, c2, []), true);
  assert.equal('claudeAreas' in c2, false);
});

test('legacyLogFiles finds the app log and the copies inside Store packages', () => {
  const s = tmp();
  const userData = path.join(s.base, 'Roaming', 'Morrow');
  const local = path.join(s.base, 'Local');
  const put = f => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, ''); };
  put(path.join(userData, 'claude-log.jsonl'));
  put(path.join(local, 'Packages', 'Claude_pzs8sxrjxfjjc', 'LocalCache', 'Roaming', 'Morrow', 'claude-log.jsonl'));
  fs.mkdirSync(path.join(local, 'Packages', 'Other_123', 'LocalCache', 'Roaming'), { recursive: true });
  put(path.join(local, 'Packages', 'Other_123', 'LocalCache', 'Roaming', 'Notas', 'claude-log.jsonl'));
  assert.deepEqual(ca.legacyLogFiles(userData, local), [
    path.join(userData, 'claude-log.jsonl'),
    path.join(local, 'Packages', 'Claude_pzs8sxrjxfjjc', 'LocalCache', 'Roaming', 'Morrow', 'claude-log.jsonl'),
  ]);
  assert.deepEqual(ca.legacyLogFiles(path.join(s.base, 'none'), path.join(s.base, 'nowhere')), []);
  assert.deepEqual(ca.legacyLogFiles(path.join(s.base, 'none'), ''), []);
});

test('server arguments: --root, --data, and the old form with --data only', () => {
  const node = ['Morrow.exe', 'dist/mcp.js'];
  assert.deepEqual(ca.parseServerArgs([...node, '--root', 'C:\\Notes', '--data', 'C:\\AppData\\Morrow']), { root: 'C:\\Notes', data: 'C:\\AppData\\Morrow' });
  assert.deepEqual(ca.parseServerArgs([...node, '--data', 'C:\\AppData\\Morrow']), { root: '', data: 'C:\\AppData\\Morrow' });
  assert.deepEqual(ca.parseServerArgs([...node, '--root', '--data', 'D']), { root: '', data: 'D' });
  assert.deepEqual(ca.parseServerArgs(node), { root: '', data: '' });
});

test('registration: same Morrow and folder is ok; same Morrow elsewhere is "folder"; another install is "old"', () => {
  const want = { command: 'C:\\Morrow\\Morrow.exe', args: ['C:\\Morrow\\dist\\mcp.js', '--root', 'C:\\Notes', '--data', 'D'] };
  assert.equal(ca.registrationState(undefined, want), false);
  assert.equal(ca.registrationState({ ...want, args: [...want.args] }, want), 'ok');
  assert.equal(ca.registrationState({ command: want.command, args: [want.args[0], '--data', 'D'] }, want), 'folder');
  assert.equal(ca.registrationState({ command: want.command, args: [want.args[0], '--root', 'C:\\Old', '--data', 'D'] }, want), 'folder');
  assert.equal(ca.registrationState({ command: 'C:\\dev\\electron.exe', args: want.args }, want), 'old');
  assert.equal(ca.registrationState({ command: want.command, args: ['C:\\other\\mcp.js'] }, want), 'old');
  assert.equal(ca.registrationState({ type: 'http', url: 'https://x' }, want), 'old');
});

test('httpRegistrationState: Claude Code talking to the running app', () => {
  const want = { type: 'http', url: 'http://127.0.0.1:47391/mcp', headers: { Authorization: 'Bearer abc' } };
  const stdio = { command: 'C:\M\Morrow.exe', args: ['C:\M\dist\mcp.js', '--root', 'R', '--data', 'D'] };
  assert.equal(ca.httpRegistrationState(undefined, want, stdio), false);
  assert.equal(ca.httpRegistrationState({ ...want }, want, stdio), 'ok');
  assert.equal(ca.httpRegistrationState({ type: 'http', url: 'http://127.0.0.1:50000/mcp', headers: { Authorization: 'Bearer abc' } }, want, stdio), 'stale');
  assert.equal(ca.httpRegistrationState({ ...want, headers: { Authorization: 'Bearer old' } }, want, stdio), 'stale');
  // the old way (a Morrow process per session), this same Morrow: moved to HTTP
  assert.equal(ca.httpRegistrationState({ ...stdio }, want, stdio), 'stdio');
  assert.equal(ca.httpRegistrationState({ command: stdio.command, args: [stdio.args[0], '--data', 'D'] }, want, stdio), 'stdio');
  // someone else's server under the same name: left alone
  assert.equal(ca.httpRegistrationState({ type: 'http', url: 'https://example.com/mcp' }, want, stdio), 'old');
  assert.equal(ca.httpRegistrationState({ command: 'node', args: ['other.js'] }, want, stdio), 'old');
});

test('the wall follows the client of the folder, worktrees included', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'morrow-wall-'));
  const root = path.join(base, 'notes');
  const dir = (...p) => { const d = path.join(base, ...p); fs.mkdirSync(d, { recursive: true }); return d; };
  const acme = dir('work', 'acme'), beta = dir('work', 'beta'), other = dir('work', 'other');
  const repo = dir('work', 'acme', 'api');
  const tree = dir('trees', 'api-fix', 'src');
  fs.writeFileSync(path.join(base, 'trees', 'api-fix', '.git'), `gitdir: ${repo.replace(/\\/g, '/')}/.git/worktrees/api-fix\n`);
  dir('notes', '.morrow');
  fs.writeFileSync(path.join(root, '.morrow', 'claude-sessions.json'), JSON.stringify({ folders: { [acme]: 'Acme', [beta]: 'Beta', [other]: 'Gone' } }));
  const wall = (...folders) => { const w = ca.wallAreas(root, folders, ['Acme', 'Beta']); return w && [...w].sort(); };

  assert.deepEqual(wall(repo), ['Acme']);
  assert.deepEqual(wall(repo.toUpperCase()), ['Acme']);
  assert.deepEqual(wall(path.join(repo, '.claude', 'worktrees', 'w1')), ['Acme']);
  assert.deepEqual(wall(tree), ['Acme'], 'a worktree beside the repository');
  assert.deepEqual(wall(repo, beta), ['Acme', 'Beta'], 'a second folder added to the session');
  assert.equal(wall(other), null, 'its area is gone');
  assert.equal(wall(path.join(base, 'work')), null);
  assert.equal(wall(path.join(base, 'work', 'acme-site')), null, 'only the folder and what is inside');
  assert.equal(wall(), null);
});

test('the wall sees through another way of writing the same folder (a junction, a link, a short name)', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'morrow-alias-'));
  const root = path.join(base, 'notes');
  fs.mkdirSync(path.join(root, '.morrow'), { recursive: true });
  fs.mkdirSync(path.join(root, 'Acme'));
  const real = path.join(base, 'work', 'acme');
  fs.mkdirSync(path.join(real, 'api'), { recursive: true });
  const link = path.join(base, 'shortcut');
  fs.symlinkSync(real, link, 'junction');
  const notesLink = path.join(base, 'notes-shortcut');
  fs.symlinkSync(root, notesLink, 'junction');
  const map = folder => fs.writeFileSync(path.join(root, '.morrow', 'claude-sessions.json'), JSON.stringify({ folders: { [folder]: 'Acme' } }));
  const wall = folder => { const w = ca.wallAreas(root, [folder], ['Acme']); return w && [...w]; };

  map(real);
  assert.deepEqual(wall(path.join(link, 'api')), ['Acme'], 'opened through the shortcut');
  map(link);
  assert.deepEqual(wall(path.join(real, 'api')), ['Acme'], 'linked through the shortcut');
  assert.deepEqual(wall(path.join(link, 'api')), ['Acme']);
  assert.deepEqual(wall(path.join(notesLink, 'Acme')), ['Acme'], 'inside the notes, through a shortcut');
});
