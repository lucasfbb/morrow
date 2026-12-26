import test from 'node:test';
import assert from 'node:assert/strict';
import { items } from '../../src/renderer/editor/writing.js';

test('the "/" menu offers the current time right after the date, findable in both languages', () => {
  const list = items();
  const i = list.findIndex(x => x.label === 'Hora atual');
  assert.ok(i > 0, 'Hora atual is in the menu');
  assert.equal(list[i - 1].keys.includes('date'), true);
  assert.match(list[i].hint, /^\d{2}:\d{2}$/);
  for (const w of ['hora', 'agora', 'time', 'now']) assert.ok(list[i].keys.split(' ').includes(w));
});
