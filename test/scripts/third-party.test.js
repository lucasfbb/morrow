// Third-party notices: which packages are listed and what the file says about them.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { packageDir, collect, noticesText } from '../../scripts/third-party.mjs';

test('packageDir finds the innermost package, scoped or not', () => {
  assert.equal(packageDir('node_modules/zod/v4/core.js'), 'node_modules/zod');
  assert.equal(packageDir('node_modules\\@codemirror\\view\\dist\\index.js'), 'node_modules/@codemirror/view');
  assert.equal(packageDir('node_modules/a/node_modules/@b/c/x.js'), 'node_modules/a/node_modules/@b/c');
  assert.equal(packageDir('src/core/github.js'), null);
});

test('collect lists what was bundled and the runtime dependencies, and nothing else', t => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'morrow-notices-'));
  t.after(() => fs.rmSync(root, { recursive: true, force: true }));
  const add = (dir, pkg, license) => {
    fs.mkdirSync(path.join(root, dir), { recursive: true });
    fs.writeFileSync(path.join(root, dir, 'package.json'), JSON.stringify(pkg));
    if (license) fs.writeFileSync(path.join(root, dir, 'LICENSE.md'), license);
  };
  add('', { name: 'app', dependencies: { run: '1' }, devDependencies: { tool: '1' } });
  add('node_modules/run', { name: 'run', version: '1.0.0', license: 'MIT', dependencies: { deep: '2' } }, 'run license');
  add('node_modules/run/node_modules/deep', { name: 'deep', version: '2.0.0', license: 'ISC', author: { name: 'Ana' } });
  add('node_modules/deep', { name: 'deep', version: '1.0.0', license: 'ISC' }, 'not this one');
  add('node_modules/bundled', { name: 'bundled', version: '3.0.0', license: 'MIT' }, 'bundled license');
  add('node_modules/shaken', { name: 'shaken', version: '1.0.0', license: 'MIT' }, 'x');
  add('node_modules/tool', { name: 'tool', version: '1.0.0', license: 'MIT' }, 'x');
  const meta = { outputs: { 'dist/a.js': { inputs: {
    'src/a.js': { bytesInOutput: 9 }, 'node_modules/bundled/i.js': { bytesInOutput: 5 }, 'node_modules/shaken/i.js': { bytesInOutput: 0 },
  } } } };
  const list = collect(root, [meta]);
  assert.deepEqual(list.map(p => `${p.name}@${p.version}`), ['bundled@3.0.0', 'deep@2.0.0', 'run@1.0.0']);
  const text = noticesText(list, [{ name: 'inter', text: 'OFL text' }]);
  assert.match(text, /bundled license/);
  assert.match(text, /no license file\. It declares the ISC license, by Ana\./);
  assert.match(text, /inter \(font\)[\s\S]*OFL text/);
});
