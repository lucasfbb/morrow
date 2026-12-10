'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { compare, goneChanges } = require('../../src/core/issue-changes.js');

const it = (key, status, more = {}) => ({ key, status, title: 'T ' + key, url: 'u/' + key, ...more });

test('a new status of an issue that is still listed', () => {
  const r = compare([it('A-1', 'In Progress'), it('A-2', 'To Do')], [it('A-1', 'Code Review'), it('A-2', 'to do'), it('A-3', 'To Do')]);
  assert.deepEqual(r.changed, [{ key: 'A-1', title: 'T A-1', from: 'In Progress', to: 'Code Review', url: 'u/A-1' }]);
  assert.deepEqual(r.gone, []);
});

test('an issue that left the list only counts when its status changed', () => {
  const { gone } = compare([it('A-1', 'Code Review'), it('A-2', 'To Do'), it('A-3', 'To Do')], []);
  assert.equal(gone.length, 3);
  assert.deepEqual(goneChanges(gone, [it('A-1', 'Done', { title: '', url: '' }), it('A-2', 'To Do')]),
    [{ key: 'A-1', title: 'T A-1', from: 'Code Review', to: 'Done', url: 'u/A-1' }]);
});
