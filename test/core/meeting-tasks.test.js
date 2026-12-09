// Which next steps of a meeting are the user's: reading the note, the model's answer and its limits.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const m = require('../../src/core/meeting-tasks.js');

const NOTE = [
  '---', 'granola: not_1', 'participantes: "Lucas Firmino Batista, Pedro"', '---', '',
  '# Daily', '',
  '## Próximos passos', '',
  '- [ ] Abrir o PR (Lucas)',
  '  - com os prints',
  '- [x] Já feito (Pedro)',
  '- [ ] Enviar os links (Pedro)',
  '- [ ] Criar as flags no ConfigCat',
  '',
  '## Resumo', '', '### Escopo', '', 'checkout', '',
  '## Transcrição', '', '**10:00 · Microphone:** eu abro o PR', '',
  '## Minhas anotações', '', '- [ ] tarefa escrita à mão',
].join('\n');

test('only the open steps of "Next steps" are looked at', () => {
  assert.deepEqual(m.openTasks(NOTE).map(x => x.text), ['Abrir o PR (Lucas)', 'Enviar os links (Pedro)', 'Criar as flags no ConfigCat']);
  assert.equal(m.openTasks('# Nota\n\n- [ ] solta').length, 0);
  assert.equal(m.openTasks('## Next steps\n\n- [ ] one').length, 1);
});

test('the question carries the steps, the summary and the transcript, not the private notes', () => {
  const p = m.buildPrompt({ content: NOTE, me: 'Lucas Firmino Batista' });
  assert.match(p.instructions, /Lucas Firmino Batista/);
  assert.match(p.input, /2\. Enviar os links \(Pedro\)/);
  assert.match(p.input, /checkout/);
  assert.match(p.input, /eu abro o PR/);
  assert.doesNotMatch(p.input, /escrita à mão/);
});

test('the answer is applied; a step with your name stays yours; a bad answer changes nothing', () => {
  const others = m.readAnswer('```json\n{"outros": [1, 2, 9]}\n```', NOTE, 'Lucas Firmino Batista');
  assert.deepEqual(others, [1]); // 1 has your name, 9 doesn't exist
  const next = m.demote(NOTE, others);
  assert.match(next, /^- Enviar os links \(Pedro\)$/m);
  assert.match(next, /^- \[ \] Abrir o PR \(Lucas\)$/m);
  assert.match(next, /^- \[ \] Criar as flags no ConfigCat$/m);
  assert.match(next, /^- \[ \] tarefa escrita à mão$/m);
  assert.equal(m.readAnswer('não sei', NOTE, 'Lucas'), null);
  assert.equal(m.readAnswer('{"outros": "2"}', NOTE, 'Lucas'), null);
  assert.equal(m.demote(NOTE, []), NOTE);
  assert.match(m.demote(NOTE.replace(/\n/g, '\r\n'), [1]), /\r\n- Enviar os links \(Pedro\)\r\n/);
});

test('your name: at the start or in the parentheses', () => {
  assert.ok(m.hasMyName('Lucas vai abrir o PR', 'Lucas Firmino'));
  assert.ok(m.hasMyName('Abrir o PR (Lucas e Ana)', 'Lucas Firmino'));
  assert.ok(!m.hasMyName('Falar com Lucas sobre o PR (Pedro)', 'Lucas Firmino'));
  assert.ok(!m.hasMyName('Qualquer coisa', ''));
});

test('the cheapest model: nano, then mini, else the one in use', () => {
  assert.equal(m.cheapModel([{ slug: 'gpt-5' }, { slug: 'gpt-5-mini' }, { slug: 'gpt-5-nano' }, { slug: 'gpt-5.4-nano' }], 'gpt-5'), 'gpt-5.4-nano');
  assert.equal(m.cheapModel([{ slug: 'gpt-5' }, { slug: 'gpt-5.4-mini' }, { slug: 'gpt-5.1-codex-mini' }], 'gpt-5'), 'gpt-5.4-mini');
  assert.equal(m.cheapModel([{ slug: 'gpt-5' }], 'gpt-5'), 'gpt-5');
  assert.equal(m.cheapModel([], null), null);
});

test('your name is the participant in every meeting', () => {
  assert.equal(m.guessMyName([NOTE, '---\nparticipantes: "Lucas Firmino Batista"\n---\n']), 'Lucas Firmino Batista');
  assert.equal(m.guessMyName([]), '');
});

test("a person's name at the end of the step is enough, without asking the model", () => {
  const note = steps => '## Próximos passos\n\n' + steps.map(s => '- [ ] ' + s).join('\n') + '\n';
  const sure = steps => m.sureOthers(note(steps), 'Lucas Firmino Batista');
  assert.deepEqual(sure(['Receber o template de PR com Vitor (Borzaca)', 'Abrir o PR (Lucas)', 'Enviar os links (Ana e Pedro)', 'Alinhar (Lucas e Ana)', 'Ver o prazo (Éder)']), [0, 2, 4]);
  // not people: products, acronyms, ids, remarks
  assert.deepEqual(sure(['Criar monitor (Datadog)', 'Abrir o PR (PR)', 'Ver o card (KAN-841)', 'Taxa no order bump (PR de outubro)', 'Avaliar a migração (melhora visualização no Metabase)', 'Sem dono']), []);
  // the name has to be at the end
  assert.deepEqual(sure(['Falar com (Borzaca) sobre o bug']), []);
});
