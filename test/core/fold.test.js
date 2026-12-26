'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const { fold } = require('../../src/core/fold');

test('fold drops accents and case but keeps the length', () => {
  assert.equal(fold('Reunião'), 'reuniao');
  assert.equal(fold('REUNIAO'), 'reuniao');
  assert.equal(fold('Café Ação'), 'cafe acao');
  assert.equal(fold('Reunião').length, 'Reunião'.length);
});

test('fold gives the same text for typed accents in decomposed form', () => {
  assert.equal(fold('reunia\u0303o'), 'reuniao');
});
