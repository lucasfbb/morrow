'use strict';
// Downloads a speech model once, on request: straight to a .part file, checked against the size and
// the SHA-256 published for it, and only then given its real name. A broken download goes on from
// where it stopped. Plain Node, so it can be tested with a local server.
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const { createHash } = require('crypto');

const STALL_MS = 30000;
const SPARE = 200 * 1048576; // room left on the disk after it
const fail = (code, message = code) => Object.assign(new Error(message), { code });

const fileOf = (dir, model) => path.join(dir, model.file);
const isInstalled = (dir, model) => { try { return fs.statSync(fileOf(dir, model)).size === model.bytes; } catch { return false; } };

async function hashOf(file, hash) {
  for await (const chunk of fs.createReadStream(file)) hash.update(chunk);
}

// onProgress(bytes so far). Errors have a code: cancelled, network, no_space, corrupt
async function download({ dir, model, source, onProgress = () => {}, signal, stallMs = STALL_MS }) {
  if (isInstalled(dir, model)) return fileOf(dir, model);
  await fsp.mkdir(dir, { recursive: true });
  const part = `${fileOf(dir, model)}.part`;
  let have = 0;
  try { have = (await fsp.stat(part)).size; } catch { /* starts now */ }
  if (have >= model.bytes) { await fsp.rm(part, { force: true }); have = 0; }

  const disk = await fsp.statfs(dir).catch(() => null);
  if (disk && disk.bavail * disk.bsize < model.bytes - have + SPARE) throw fail('no_space');

  const stop = new AbortController();
  const cancel = () => stop.abort();
  if (signal) { if (signal.aborted) throw fail('cancelled'); signal.addEventListener('abort', cancel, { once: true }); }
  let timer = null;
  const alive = () => { clearTimeout(timer); timer = setTimeout(cancel, stallMs); };
  let out = null;
  try {
    alive();
    const res = await fetch(source + model.file, { headers: have ? { Range: `bytes=${have}-` } : {}, signal: stop.signal });
    if (!res.ok || !res.body) throw fail('network', `HTTP ${res.status}`);
    if (have && res.status !== 206) have = 0; // the server sent it whole
    const hash = createHash('sha256');
    if (have) await hashOf(part, hash);
    out = await fsp.open(part, have ? 'a' : 'w');
    onProgress(have);
    for await (const chunk of res.body) {
      alive();
      have += chunk.length;
      if (have > model.bytes) throw fail('corrupt');
      hash.update(chunk);
      await out.write(chunk);
      onProgress(have);
    }
    await out.close();
    out = null;
    if (have < model.bytes) throw fail('network', 'ended early');
    if (hash.digest('hex') !== model.sha256) throw fail('corrupt');
    await fsp.rename(part, fileOf(dir, model));
    return fileOf(dir, model);
  } catch (err) {
    if (out) await out.close().catch(() => {});
    const code = signal && signal.aborted ? 'cancelled' : ['corrupt', 'no_space'].includes(err.code) ? err.code : err.code === 'ENOSPC' ? 'no_space' : 'network';
    // cancelled or wrong: nothing stays behind. A network failure keeps the part, to go on later
    if (code !== 'network') await fsp.rm(part, { force: true }).catch(() => {});
    throw err.code === code ? err : fail(code, String(err.message || err));
  } finally {
    clearTimeout(timer);
    if (signal) signal.removeEventListener('abort', cancel);
  }
}

async function remove(dir, model) {
  await fsp.rm(fileOf(dir, model), { force: true });
  await fsp.rm(`${fileOf(dir, model)}.part`, { force: true });
}

module.exports = { download, remove, isInstalled, fileOf };
