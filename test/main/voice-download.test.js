'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const os = require('node:os');
const path = require('node:path');
const { createHash, randomBytes } = require('node:crypto');
const { download, remove, isInstalled, fileOf } = require('../../src/main/voice/download');

const body = randomBytes(300000);
const model = { id: 'x', file: 'model.bin', bytes: body.length, sha256: createHash('sha256').update(body).digest('hex') };

// handler(req, res, from): from is where the client asked to start
async function serve(t, handler) {
  const seen = [];
  const srv = http.createServer((req, res) => {
    const from = +((/bytes=(\d+)-/.exec(req.headers.range || '') || [])[1] || 0);
    seen.push(from);
    handler(req, res, from);
  });
  await new Promise(r => srv.listen(0, '127.0.0.1', r));
  t.after(() => { srv.closeAllConnections(); srv.close(); });
  return { source: `http://127.0.0.1:${srv.address().port}/`, seen, dir: fs.mkdtempSync(path.join(os.tmpdir(), 'sunup-voice-')) };
}
const whole = (req, res, from) => { res.writeHead(from ? 206 : 200); res.end(body.subarray(from)); };

test('downloads, checks and reports the progress', async t => {
  const s = await serve(t, whole);
  const seen = [];
  const file = await download({ ...s, model, onProgress: n => seen.push(n) });
  assert.ok(isInstalled(s.dir, model));
  assert.deepEqual(fs.readFileSync(file), body);
  assert.equal(seen.at(-1), body.length);
  await download({ ...s, model }); // it is there: no second request
  assert.equal(s.seen.length, 1);
  await remove(s.dir, model);
  assert.deepEqual(fs.readdirSync(s.dir), []);
});

test('a connection that drops goes on from where it stopped', async t => {
  let first = true;
  const s = await serve(t, (req, res, from) => {
    if (!first) return whole(req, res, from);
    first = false;
    res.writeHead(200, { 'Content-Length': body.length });
    res.write(body.subarray(0, 100000), () => setTimeout(() => res.destroy(), 50));
  });
  await assert.rejects(download({ ...s, model }), { code: 'network' });
  assert.equal(isInstalled(s.dir, model), false);
  await download({ ...s, model });
  assert.ok(s.seen[1] > 0);
  assert.deepEqual(fs.readFileSync(fileOf(s.dir, model)), body);
});

test('a file that is not the published one is thrown away', async t => {
  const s = await serve(t, (req, res) => res.end(randomBytes(body.length)));
  await assert.rejects(download({ ...s, model }), { code: 'corrupt' });
  assert.deepEqual(fs.readdirSync(s.dir), []);
});

test('cancelling leaves nothing behind', async t => {
  const s = await serve(t, (req, res) => { res.writeHead(200); res.write(body.subarray(0, 100000)); });
  const stop = new AbortController();
  const p = download({ ...s, model, signal: stop.signal, onProgress: n => { if (n) stop.abort(); } });
  await assert.rejects(p, { code: 'cancelled' });
  assert.deepEqual(fs.readdirSync(s.dir), []);
});

test('a server that stops answering is a network failure, and a missing file too', async t => {
  const s = await serve(t, (req, res) => { res.writeHead(200); res.write(body.subarray(0, 1000)); });
  await assert.rejects(download({ ...s, model, stallMs: 200 }), { code: 'network' });
  const none = await serve(t, (req, res) => { res.writeHead(404); res.end(); });
  await assert.rejects(download({ ...none, model }), { code: 'network' });
});
