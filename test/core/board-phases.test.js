'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { phaseOf, boardCards } = require('../../src/core/board-phases.js');
const { groupIssues } = require('../../src/core/issue-groups.js');

const it = (status, stage = 'doing', more = {}) => ({ key: 'A-1', conn: 'c', status, stage, updated: '2026-12-09T10:00:00Z', ...more });

test('the status name gives the phase of what is under way', () => {
  const of = (s, stage) => phaseOf(it(s, stage)).phase;
  assert.equal(of('In Progress'), 'doing');
  assert.equal(of('Em desenvolvimento'), 'doing');
  assert.equal(of('Code Review'), 'review');
  assert.equal(of('Em revisão'), 'review');
  assert.equal(of('Ready for Test'), 'test');
  assert.equal(of('Validação QA'), 'test');
  assert.equal(of('Ready for Deploy'), 'release');
  assert.equal(of('Intake', 'todo'), 'todo');
  assert.equal(of('Done', 'done'), 'done');
  assert.deepEqual(phaseOf(it('Blocked')), { phase: 'doing', blocked: true });
});

test('a card follows the story, or the subtask furthest behind', () => {
  const now = Date.parse('2026-12-10T12:00:00Z');
  const sub = (key, status, parent) => it(status, 'doing', { key, subtask: true, parent: { key: parent } });
  const cards = boardCards(groupIssues([
    it('Code Review', 'doing', { key: 'S-1' }), sub('S-2', 'In Progress', 'S-1'),
    sub('T-2', 'Ready for Test', 'T-1'), sub('T-3', 'Code Review', 'T-1'),
  ]), '2026-12-10', now);
  assert.deepEqual(cards.map(c => [c.group.key, c.phase]), [['S-1', 'review'], ['T-1', 'review']]);
});

test('parked: no change for 14 days, unless a deadline is due', () => {
  const now = Date.parse('2026-12-10T12:00:00Z');
  const old = { updated: '2026-11-04T00:00:00Z' };
  const cards = boardCards(groupIssues([
    it('In Progress', 'doing', { key: 'A-1', ...old }),
    it('In Progress', 'doing', { key: 'A-2', ...old, due: '2026-12-01' }),
    it('In Progress', 'doing', { key: 'A-3' }),
  ]), '2026-12-10', now);
  assert.deepEqual(cards.map(c => c.parked), [true, false, false]);
});
