'use strict';
const test = require('node:test');
const assert = require('node:assert');
const fs = require('node:fs');
const path = require('node:path');
const { PLACES, releaseItems, newsFrom } = require('../../src/core/news.js');

const log = `# Changelog
## 0.40.0 · January 2, 2027
### New
- **A board.** On **Today**. <!-- news: today -->
- **Small thing.** Nothing to see. <!-- news: skip -->
- **No place.** Just news.
### Fixes
- **A bug.** Gone.
### Novidades
- **Um quadro.** No **Hoje**.
- **Coisa pequena.** Nada.
- **Sem lugar.** Só aviso.
## 0.10.0 · May 1, 2026
### New
- **Old.** Not announced.
`;

test('news come from the New items, in both languages, skipping what is marked', () => {
  assert.deepEqual(newsFrom(log, 'en').map(n => [n.id, n.title, n.go]), [['0.40.0#0', 'A board', 'today'], ['0.40.0#2', 'No place', null]]);
  assert.deepEqual(newsFrom(log, 'pt-BR')[0], { id: '0.40.0#0', version: '0.40.0', date: 'January 2, 2027', go: 'today', title: 'Um quadro', text: 'No Hoje.' });
});

// the guard: a release cannot go out with a feature nobody decided about
test('every New item of the real changelog says where it lives, in both languages', () => {
  const items = releaseItems(fs.readFileSync(path.join(__dirname, '..', '..', 'CHANGELOG.md'), 'utf8'));
  assert.ok(items.length > 0);
  for (const it of items) {
    assert.ok(it.tag === 'skip' || PLACES.includes(it.tag), `${it.version} "${it.en.title}": add <!-- news: ${PLACES.join('|')}|skip -->`);
    assert.ok(it.pt, `${it.version} "${it.en.title}" has no Portuguese item`);
  }
});
