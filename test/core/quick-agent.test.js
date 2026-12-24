'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { setLang } = require('../../src/core/i18n');
const { instructions, receipt, whenLabel, addedLines, undoChange } = require('../../src/core/quick-agent');

setLang('pt-BR');
const now = new Date(2026, 11, 24, 15, 30); // a Thursday
const change = (tool, before, after, extra = {}) => ({ tool, area: 'Acme', areaName: 'Acme', path: 'Acme/Lembretes.md', summary: '', before, after, ...extra });

test('the instructions carry the date, the areas and nothing about the closed ones but how many', () => {
  const s = instructions({ areas: [{ name: 'Acme' }, { name: 'Pessoal' }], closed: 2, now });
  assert.match(s, /2026-12-24 15:30/);
  assert.match(s, /2026-12-25 \(Friday\)/);
  assert.match(s, /Acme; Pessoal/);
  assert.match(s, /2 other area/);
  assert.match(s, /Brazilian Portuguese/);
  assert.doesNotMatch(instructions({ areas: [{ name: 'Acme' }], now }), /closed to you/);
});

test('a reminder reads as when, not as Markdown', () => {
  const at = (d, time) => ({ at: new Date(`${d}T${time || '09:00'}:00`).getTime(), time });
  assert.equal(whenLabel(at('2026-12-24', '18:00'), now), 'hoje, 18:00');
  assert.equal(whenLabel(at('2026-12-25', '09:00'), now), 'amanhã, 09:00');
  assert.equal(whenLabel(at('2026-12-28', null), now), 'segunda-feira');
  assert.match(whenLabel(at('2027-01-10', '10:00'), now), /10 de jan.* 2027, 10:00/);
  const line = '- [ ] Emitir a nota (@2026-12-25 09:00) 🔁 todo mês\n';
  const r = receipt(change('add_reminder', '# Lembretes\n\n', `# Lembretes\n\n${line}`, { summary: line.slice(6).trim() }), now);
  assert.deepEqual([r.kind, r.text, r.when, r.repeat], ['reminder', 'Emitir a nota', 'amanhã, 09:00', 'todo mês']);
});

test('receipts of tasks and notes', () => {
  assert.equal(receipt(change('add_task', '', '- [ ] Ligar\n', { summary: 'Ligar' }), now).text, 'Ligar');
  assert.equal(receipt(change('complete_task', '- [ ] Enviar relatório\n', '- [x] Enviar relatório\n', { summary: '- [ ] Enviar relatório' }), now).text, 'Enviar relatório');
  const note = receipt(change('append_to_note', '# Deploy\r\n', '# Deploy\r\nA flag liga depois\r\n', { path: 'Acme/Deploy.md' }), now);
  assert.deepEqual([note.text, note.added], ['Deploy', { lines: ['A flag liga depois'], more: 0 }]);
  assert.deepEqual(addedLines(null, 'a\nb\nc\nd\ne'), { lines: ['a', 'b', 'c'], more: 2 });
});

test('undo: the note goes back, and a new note goes to the recycle bin', () => {
  assert.deepEqual(undoChange(change('add_task', 'a\n', 'a\n- [ ] x\n'), 'a\n- [ ] x\n'), { text: 'a\n' });
  assert.deepEqual(undoChange(change('create_note', null, '# N\n'), '# N\n'), { trash: true });
  assert.equal(undoChange(change('create_note', null, '# N\n'), '# N\nwritten later\n'), null);
  assert.equal(undoChange(change('add_task', 'a\n', 'a\nx\n'), null), null);
});

test('undo keeps what was written elsewhere in the note meanwhile, and the line endings', () => {
  const c = change('add_task', 'title\r\n\r\nend\r\n', 'title\r\n\r\nend\r\n- [ ] x\r\n');
  assert.deepEqual(undoChange(c, 'title changed\r\n\r\nend\r\n- [ ] x\r\n'), { text: 'title changed\r\n\r\nend\r\n' });
  const e = change('edit_note', 'price 10\n', 'price 20\n');
  assert.equal(undoChange(e, 'price 25\n'), null); // changed in the same place: left alone
  // written before and after our line
  const f = change('add_task', 'a\nz\n', 'a\n- [ ] x\nz\n');
  assert.deepEqual(undoChange(f, 'A\n- [ ] x\nz\nmore\n'), { text: 'A\nz\nmore\n' });
  assert.equal(undoChange(f, 'A\n- [x] x\nz\nmore\n'), null); // it was ticked since
});
