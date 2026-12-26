// Microsoft Store package: the version it takes and the manifest it goes with.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { storeVersion, withVersion } from '../../scripts/dist-store.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const template = fs.readFileSync(path.join(ROOT, 'build', 'store-manifest.xml'), 'utf8');

test('the Store version never starts with 0 and leaves the fourth number alone', () => {
  assert.equal(storeVersion('0.37.0'), '1.37.0.0');
  assert.equal(storeVersion('0.37.12'), '1.37.12.0');
  assert.equal(storeVersion('1.0.0'), '2.0.0.0');
});

test('a newer app is always a newer package', () => {
  const list = ['0.9.9', '0.37.0', '0.37.1', '0.100.0', '1.0.0', '1.2.0', '2.0.0'].map(v => storeVersion(v).split('.').map(Number));
  for (let i = 1; i < list.length; i++) {
    const [a, b] = [list[i - 1], list[i]];
    const at = a.findIndex((n, k) => n !== b[k]);
    assert.ok(a[at] < b[at], `${a.join('.')} < ${b.join('.')}`);
  }
});

test('a version the Store would refuse is refused here', () => {
  assert.throws(() => storeVersion('0.38.0-beta.1'));
  assert.throws(() => storeVersion(''));
});

test('only the version of the package changes in the manifest', () => {
  const filled = template.replace('${version}', '0.37.0.0');
  const out = withVersion(filled, '0.37.0');
  assert.equal(out, filled.replace('Version="0.37.0.0"', 'Version="1.37.0.0"'));
  assert.throws(() => withVersion('<Package></Package>', '0.37.0'));
});

test('starting with Windows comes turned off and goes to the tray', () => {
  assert.match(template, /Category="windows\.startupTask"[^>]*uap10:Parameters="--hidden"/);
  assert.match(template, /<desktop:StartupTask [^>]*Enabled="false"/);
});
