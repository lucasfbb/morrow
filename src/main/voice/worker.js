'use strict';
// Runs in a process of its own (utilityProcess): the speech model stays out of the app's memory, a
// crash in native code doesn't take the app with it, and closing the process gives everything back.
// In: { id, load: { file, gpu, threads } } or { id, pcm, language, prompt, audioCtx }. Out: { id, ok, … }.
const path = require('path');
const { platform, arch } = process;

// the build for graphics cards also runs without one, but it needs the driver's Vulkan library
function engine(gpu) {
  const base = `@fugood/node-whisper-${platform}-${arch}`;
  for (const name of gpu ? [`${base}-vulkan`, base] : [base]) {
    try { const m = require(name); return { WhisperContext: (m.WhisperContext ? m : m.default).WhisperContext, name, gpu: name.endsWith('-vulkan') }; } catch (err) { if (name === base) throw err; }
  }
  return null;
}

let ctx = null;
let threads = 4;
async function load({ file, gpu, threads: n }) {
  const e = engine(gpu);
  threads = n;
  // the graphics card build can't open a path with accents (a Windows user named José): go to the
  // folder and open the file by its own name
  const before = process.cwd();
  process.chdir(path.dirname(file));
  try { ctx = await new e.WhisperContext({ filePath: path.basename(file), useGpu: e.gpu, useFlashAttn: true }); } finally { process.chdir(before); }
  return { gpu: e.gpu };
}
async function transcribe({ pcm, language, prompt, audioCtx = 0 }) {
  if (!ctx) throw new Error('no model');
  const t0 = Date.now();
  const { promise } = ctx.transcribeData(new Float32Array(pcm), { language, prompt, maxThreads: threads, temperature: 0, audioCtx });
  const r = await promise;
  return { result: { result: r.result, segments: (r.segments || []).map(s => ({ text: s.text, noSpeechProb: s.noSpeechProb })) }, ms: Date.now() - t0 };
}

process.parentPort.on('message', async ({ data }) => {
  try {
    process.parentPort.postMessage({ id: data.id, ok: true, ...(data.load ? await load(data.load) : await transcribe(data)) });
  } catch (err) {
    process.parentPort.postMessage({ id: data.id, ok: false, error: String((err && err.message) || err) });
  }
});
