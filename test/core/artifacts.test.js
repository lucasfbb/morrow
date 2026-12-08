'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { titleOf, kindOf, isArtifactPath, MIME_KNOWN, listArtifacts } = require('../../src/core/artifacts');

test('kinds and file types', () => {
  assert.equal(kindOf('a/B.HTML'), 'html');
  assert.equal(kindOf('x.svg'), 'svg');
  assert.equal(kindOf('x.webp'), 'image');
  assert.equal(kindOf('x.pdf'), 'pdf');
  assert.equal(kindOf('x.md'), null);
  assert.equal(isArtifactPath('notes.txt'), false);
  // files a page may load next to it are served, but they are not artifacts of their own
  assert.equal(MIME_KNOWN('app.js'), true);
  assert.equal(isArtifactPath('app.js'), false);
  assert.equal(MIME_KNOWN('evil.exe'), false);
});

test('titleOf reads the page title', () => {
  assert.equal(titleOf('<html><head><title> Plano &amp; metas\n da semana </title>'), 'Plano & metas da semana');
  assert.equal(titleOf('<svg><title>Fluxo</title></svg>'), 'Fluxo');
  assert.equal(titleOf('<h1>sem</h1>'), null);
  assert.equal(titleOf('<title>  </title>'), null);
});

test('listArtifacts finds pages, SVG and images, newest first, with their area; skips notes and hidden folders', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'morrow-art-'));
  const put = (rel, s, ms) => { const p = path.join(root, rel); fs.mkdirSync(path.dirname(p), { recursive: true }); fs.writeFileSync(p, s); if (ms) fs.utimesSync(p, ms / 1000, ms / 1000); };
  put('Acme/Artefatos/old.html', '<title>Velho</title>', 1e12);
  put('Acme/Artefatos/new.svg', '<svg><title>Novo</title></svg>', 2e12);
  put('Acme/Notas.md', '# nota');
  put('foto.png', 'x', 1.5e12);
  put('.morrow/hidden.html', '<title>no</title>');
  put('Acme/Artefatos/lib.js', 'x');
  const list = await listArtifacts(root, [{ name: 'Acme Corp', folder: 'Acme' }]);
  assert.deepEqual(list.map(x => [x.rel, x.kind, x.area, x.title]), [
    ['Acme/Artefatos/new.svg', 'svg', 'Acme', 'Novo'],
    ['foto.png', 'image', null, null],
    ['Acme/Artefatos/old.html', 'html', 'Acme', 'Velho'],
  ]);
});
