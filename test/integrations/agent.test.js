'use strict';
// The floating button's agent against a model that follows a script: no network.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { createAgent } = require('../../src/integrations/agent.js');
const { setLang } = require('../../src/core/i18n');

setLang('pt-BR');
const call = (name, args = {}, extra = {}) => ({ type: 'function_call', id: 'fc_1', call_id: `call_${name}_${Math.random()}`, name, arguments: JSON.stringify(args), ...extra });
const say = text => ({ type: 'message', id: 'msg_1', role: 'assistant', content: [{ type: 'output_text', text }] });

// steps: one per request to the model; a function receives the request body
function setup(steps, { allowed = ['Acme', 'Beta'], issues = [] } = {}) {
  const root = fs.realpathSync.native(fs.mkdtempSync(path.join(os.tmpdir(), 'sunup-agent-')));
  const put = (rel, s) => { const p = path.join(root, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); };
  put('.sunup/areas.json', JSON.stringify({ areas: [{ name: 'Acme', folder: 'Acme' }, { name: 'Beta', folder: 'Beta' }, { name: 'Secret Corp', folder: 'Secret' }] }));
  put('Acme/Deploy.md', '# Deploy\n\nold\n');
  put('Beta/Notes.md', '# Notes\n');
  put('Secret/Plan.md', 'hidden plan\n');
  const sent = [];
  const trashed = [];
  const ai = {
    stream: async body => {
      sent.push(JSON.parse(JSON.stringify(body)));
      let items = steps.shift();
      if (typeof items === 'function') items = await items(body);
      return { items, text: items.filter(i => i.type === 'message').map(i => i.content[0].text).join('') };
    },
  };
  const agent = createAgent({ ai, getRoot: () => root, getAllowed: () => allowed, listIssues: async () => issues, trash: async p => { trashed.push(p); fs.unlinkSync(p); } });
  const read = rel => fs.readFileSync(path.join(root, rel), 'utf8');
  const lastOutputs = () => sent[sent.length - 1].input.filter(i => i.type === 'function_call_output').map(i => i.output);
  return { root, agent, sent, trashed, read, lastOutputs, put };
}

test('does what was asked and reports each change', async () => {
  const s = setup([
    [{ type: 'reasoning', id: 'rs_1', summary: [], encrypted_content: 'abc' }, { type: 'reasoning', id: 'rs_2', summary: [] }, call('add_reminder', { area: 'Acme', text: 'Cobrar o QA', date: '2030-01-10', time: '09:00' }, { namespace: 'sunup' })],
    [say('')],
  ]);
  const steps = [];
  const r = await s.agent.run('me lembra de cobrar o QA', { onStep: x => steps.push(x) });
  assert.equal(r.status, 'done');
  assert.deepEqual(steps, ['add_reminder']);
  assert.deepEqual(r.changes.map(c => [c.tool, c.areaName, c.before]), [['add_reminder', 'Acme', null]]);
  assert.match(s.read('Acme/Lembretes.md'), /- \[ \] Cobrar o QA \(@2030-01-10 09:00\)/);
  // nothing of the change goes to the log of what Claude did
  assert.equal(fs.existsSync(path.join(s.root, '.sunup/claude-log.jsonl')), false);
  // the history goes back without ids, with the reasoning that has content and the namespace
  const back = s.sent[1].input;
  assert.deepEqual(back.map(i => i.type || i.role), ['user', 'reasoning', 'function_call', 'function_call_output']);
  assert.ok(back.every(i => !i.id));
  assert.equal(back[2].namespace, 'sunup');
  assert.equal(back[3].call_id, back[2].call_id);
});

test('only the areas open to the assistant exist for it', async () => {
  const s = setup([
    [call('read_note', { path: 'Secret/Plan.md' }), call('add_task', { area: 'Secret Corp', text: 'x' }), call('search_notes', { query: 'hidden' })],
    [say('Essa área não está liberada.')],
  ]);
  const r = await s.agent.run('muda o plano da Secret Corp');
  assert.equal(r.status, 'answer');
  assert.equal(r.changes.length, 0);
  const [note, task, search] = s.lastOutputs();
  assert.match(note, /error/);
  assert.match(task, /error/);
  assert.match(search, /"total":0/);
  assert.equal(JSON.stringify(s.sent).includes('hidden plan'), false);
  assert.doesNotMatch(s.sent[0].instructions, /Secret Corp/);
});

test('asks for the client, then goes on with the answer', async () => {
  const s = setup([
    [call('ask_area')],
    [call('add_reminder', { area: 'Beta', text: 'Revisão', date: '2030-01-10', time: '15:00' })],
    [say('')],
  ]);
  const q = await s.agent.run('marca uma revisão dia 10');
  assert.equal(q.status, 'ask');
  assert.deepEqual(q.areas.map(a => a.name), ['Acme', 'Beta']);
  const r = await s.agent.answer('Beta');
  assert.equal(r.status, 'done');
  assert.equal(s.sent[1].input.at(-1).output, 'Beta');
  assert.match(s.read('Beta/Lembretes.md'), /Revisão/);
  await assert.rejects(s.agent.answer('Beta'), /expirou/);
});

test('with a single area open there is nothing to ask', async () => {
  const s = setup([[call('ask_area')], [call('add_task', { area: 'Acme', text: 'x' })], [say('')]], { allowed: ['Acme'] });
  assert.equal((await s.agent.run('anota x')).status, 'done');
});

test('the next request still knows the previous one', async () => {
  const s = setup([[call('add_task', { area: 'Acme', text: 'x' })], [say('')], [say('ok')]]);
  await s.agent.run('anota x');
  await s.agent.run('e aquilo?');
  assert.equal(s.sent[2].input.filter(i => i.role === 'user').length, 2);
  s.agent.forget();
});

test('a wrong argument comes back as an error the model can fix', async () => {
  const s = setup([[call('add_reminder', { area: 'Acme', text: 'x', date: 'amanhã' }), call('nope'), call('add_reminder', { area: 'Acme' })], [say('')]]);
  await s.agent.run('x');
  const [date, unknown, missing] = s.lastOutputs();
  assert.match(date, /YYYY-MM-DD/);
  assert.match(unknown, /no tool called/);
  assert.match(missing, /Invalid arguments/);
});

test('undo takes everything back, newest first', async () => {
  const s = setup([
    [call('append_to_note', { path: 'Acme/Deploy.md', text: 'one' }), call('append_to_note', { path: 'Acme/Deploy.md', text: 'two' }), call('create_note', { area: 'Beta', title: 'Nova', content: 'texto' })],
    [say('')],
  ]);
  const r = await s.agent.run('x');
  assert.equal(r.changes.length, 3);
  assert.match(s.read('Acme/Deploy.md'), /one\ntwo\n$/);
  assert.deepEqual(await s.agent.undo(r.changes), { undone: 3, kept: [] });
  assert.equal(s.read('Acme/Deploy.md'), '# Deploy\n\nold\n');
  assert.equal(s.trashed.length, 1);
});

test('undo leaves alone what was changed in the same place since', async () => {
  const s = setup([[call('edit_note', { path: 'Acme/Deploy.md', old_text: 'old', new_text: 'new' })], [say('')]]);
  const r = await s.agent.run('x');
  s.put('Acme/Deploy.md', '# Deploy\n\nnewer still\n');
  assert.deepEqual(await s.agent.undo(r.changes), { undone: 0, kept: ['Acme/Deploy.md'] });
  assert.match(s.read('Acme/Deploy.md'), /newer still/);
});

test('cancelling stops it, and says what was already done', async () => {
  const s = setup([
    [call('add_task', { area: 'Acme', text: 'x' })],
    () => { s.agent.cancel(); throw new DOMException('aborted', 'AbortError'); },
  ]);
  const err = await s.agent.run('x').then(() => null, e => e);
  assert.equal(err.code, 'cancelled');
  assert.equal(err.changes.length, 1);
  assert.equal(s.agent.busy(), false);
});

test('no area open: says so before calling the model', async () => {
  const s = setup([], { allowed: [] });
  await assert.rejects(s.agent.run('x'), { code: 'no_areas' });
  assert.equal(s.sent.length, 0);
});

test('issues of the open areas only', async () => {
  const s = setup([[call('list_issues')], [say('ok')]], { issues: [{ area: 'Acme', key: 'PAY-1', title: 'a', status: 'Doing', service: 'jira' }, { area: 'Secret', key: 'SEC-1', title: 'b', status: 'Doing', service: 'jira' }] });
  await s.agent.run('minhas issues');
  assert.match(s.lastOutputs()[0], /PAY-1/);
  assert.doesNotMatch(s.lastOutputs()[0], /SEC-1/);
});

test('a field the plan login refuses is left out, and the request goes again', async () => {
  const refuse = param => () => { throw Object.assign(new Error('bad'), { status: 400, param, raw: `Unsupported parameter: ${param}` }); };
  const s = setup([refuse('include'), refuse('reasoning.effort'), refuse('tools[0].type'), [say('ok')], () => { throw Object.assign(new Error('other'), { status: 400, raw: 'something else' }); }]);
  assert.equal((await s.agent.run('x')).text, 'ok');
  assert.equal(s.sent[0].tools[0].type, 'namespace');
  assert.ok(s.sent[0].include && s.sent[0].reasoning);
  const last = s.sent[3];
  assert.ok(!last.include && !last.reasoning);
  assert.equal(last.tools[0].type, 'function');
  await assert.rejects(s.agent.run('y'), /other/);
});
