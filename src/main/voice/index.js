'use strict';
// The person's voice becomes text here, on this computer (Whisper, in worker.js). The sound is never
// written to disk nor sent anywhere. The model is not in the installer: it comes once, when the
// person asks (download.js), to <userData>/voice, and can be deleted in the Assistant's settings.
const { app, utilityProcess } = require('electron');
const os = require('os');
const path = require('path');
const { ctx } = require('../context');
const { saveConfigNow } = require('../config');
const { getLang } = require('../../core/i18n');
const voice = require('../../core/voice');
const files = require('./download');

const IDLE_MS = 3 * 60 * 1000; // the model leaves the memory after this
const dir = () => path.join(app.getPath('userData'), 'voice');
// local tests: a fake server and small files
const test = !app.isPackaged && process.env.SUNUP_VOICE_TEST ? JSON.parse(process.env.SUNUP_VOICE_TEST) : null;
const MODELS = (test && test.models) || voice.MODELS;
const SOURCE = (test && test.source) || voice.SOURCE;

const installed = () => {
  const have = Object.values(MODELS).filter(m => files.isInstalled(dir(), m));
  return have.find(m => m.id === ctx.config.voiceModel) || have[0] || null;
};
let job = null; // { model, done, abort, preparing }
let lastError = null;
let best = 'small';
app.whenReady().then(() => app.getGPUInfo('basic')).then(i => { if (!(test && test.best)) best = voice.bestFor(i.gpuDevice); listener(status()); }).catch(() => {});
const pace = () => { const p = ctx.config.voicePace, m = installed(); return p && m && p.model === m.id ? p : null; };
if (test && test.best) best = test.best;
let listener = () => {};
const status = () => {
  const m = installed();
  return {
    model: m ? m.id : null,
    sizes: Object.fromEntries(Object.values(MODELS).map(x => [x.id, voice.mb(x.bytes)])),
    downloading: job ? { model: job.model.id, done: voice.mb(job.done), total: voice.mb(job.model.bytes), pct: Math.floor((job.done / job.model.bytes) * 100), preparing: !!job.preparing } : null,
    best, // the file that suits this computer
    slow: voice.tooSlow(pace()), // seconds a sentence takes here, when that is a lot
    error: lastError,
  };
};
const onChange = fn => { listener = fn; };

// one model at a time: when the new one is here, the other one leaves
async function download(id) {
  const model = MODELS[id];
  if (!model || job) return status();
  const abort = new AbortController();
  job = { model, done: 0, abort };
  lastError = null;
  listener(status());
  let shown = 0;
  try {
    await files.download({
      dir: dir(), model, source: SOURCE, signal: abort.signal,
      onProgress: n => { job.done = n; if (Date.now() - shown > 250) { shown = Date.now(); listener(status()); } },
    });
    ctx.config.voiceModel = id;
    saveConfigNow();
    unload();
    for (const other of Object.values(MODELS)) if (other !== model) await files.remove(dir(), other).catch(() => {});
    job.preparing = true;
    listener(status());
    await prepare();
  } catch (err) {
    if (err.code !== 'cancelled') { lastError = err.code; console.error('voice model', err.code, err.message); }
  }
  job = null;
  listener(status());
  return status();
}
function cancelDownload() { if (job) job.abort.abort(); }
async function removeModel() {
  cancelDownload();
  unload();
  for (const m of Object.values(MODELS)) {
    // Windows holds the file a moment longer than the process that was reading it
    for (let i = 0; i < 10; i++) { try { await files.remove(dir(), m); break; } catch { await new Promise(r => setTimeout(r, 200)); } }
  }
  lastError = null;
  listener(status());
  return status();
}

// ---------- the engine ----------
let child = null; // { proc, ready, waiting: Map(id → { resolve, reject }), gpu }
let idle = null;
let seq = 0;
let cardFailed = false; // until the app closes: the next time may work (a new driver, a game closed)
const useCard = () => !cardFailed && !ctx.config.voiceNoGpu;
function unload() {
  clearTimeout(idle);
  if (child) { const c = child; child = null; c.closed = true; c.proc.kill(); }
}
function rest() { clearTimeout(idle); idle = setTimeout(unload, IDLE_MS); if (idle.unref) idle.unref(); }
function ask(c, msg) {
  return new Promise((resolve, reject) => {
    const id = ++seq;
    c.waiting.set(id, { resolve, reject });
    c.proc.postMessage({ id, ...msg });
  });
}
function open(model, gpu) {
  const proc = utilityProcess.fork(path.join(__dirname, 'worker.js'), [], { serviceName: 'Sunup voice', stdio: 'ignore' });
  const c = { proc, waiting: new Map(), gpu, model };
  proc.on('message', m => {
    const w = c.waiting.get(m.id);
    if (!w) return;
    c.waiting.delete(m.id);
    if (m.ok) w.resolve(m); else w.reject(Object.assign(new Error(m.error), { code: 'engine' }));
  });
  proc.on('exit', code => {
    if (child === c) child = null;
    for (const w of c.waiting.values()) w.reject(Object.assign(new Error(`voice process ended (${code})`), { code: 'crash' }));
    c.waiting.clear();
  });
  // leaves the machine usable while it works
  const threads = Math.max(2, Math.min(8, Math.ceil(os.cpus().length / 2)));
  c.ready = ask(c, { load: { file: files.fileOf(dir(), model), gpu, threads } }).then(r => { c.gpu = r.gpu; });
  c.ready.catch(() => {});
  return c;
}
// starts loading while the person is still speaking
function warm() {
  const model = installed();
  if (!model) return null;
  if (child && child.model !== model) unload();
  if (!child) child = open(model, useCard());
  rest();
  return child;
}

// The very first run makes the graphics card get ready for this model, which takes some 10 seconds
// and is kept by the driver. It happens right after the download, not in the person's first request.
// Then one more run tells how fast this computer is.
const PREPARE_MS = 90 * 1000;
async function prepare() {
  const c = warm();
  if (!c) return;
  clearTimeout(idle);
  const run = () => ask(c, { pcm: new Float32Array(voice.RATE), language: 'pt', prompt: '' }).then(r => r.ms);
  let limit = null;
  const late = new Promise(resolve => { limit = setTimeout(resolve, PREPARE_MS, PREPARE_MS); });
  try {
    const ms = await Promise.race([late, c.ready.then(run).then(first => (first > 20000 ? first : run()))]);
    ctx.config.voicePace = { model: c.model.id, ms };
    saveConfigNow();
    if (ms === PREPARE_MS) unload(); else rest();
  } catch (err) {
    clearTimeout(limit);
    if (c.closed) return; // the person deleted the file
    console.error('voice, getting ready', err.message);
    unload();
    if (c.gpu && useCard()) { cardFailed = true; return prepare(); }
  }
  clearTimeout(limit);
}

// samples: Float32Array, one channel, 16 kHz. Returns the text, '' when nothing was said
async function transcribe(samples, areaNames) {
  if (samples.length < voice.RATE / 4 || voice.loudness(samples) < voice.SILENCE) return '';
  const msg = { pcm: samples, language: getLang() === 'en' ? 'en' : 'pt', prompt: voice.hint(areaNames, getLang()), audioCtx: voice.audioWindow(samples.length / voice.RATE, pace()) };
  for (;;) {
    const c = warm();
    if (!c) throw Object.assign(new Error('no model'), { code: 'no_model' });
    clearTimeout(idle);
    try {
      await c.ready;
      const r = await ask(c, msg);
      rest();
      return voice.cleanTranscript(r.result);
    } catch (err) {
      unload();
      // some graphics drivers can't take it: the processor does the work
      if (!c.gpu || !useCard()) throw err;
      console.error('voice on the graphics card', err.message);
      cardFailed = true;
    }
  }
}

module.exports = { status, onChange, download, cancelDownload, removeModel, warm, unload, transcribe };
