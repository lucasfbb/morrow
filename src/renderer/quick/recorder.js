// The microphone: opens only while the person talks, keeps the sound in memory and gives back what
// Whisper takes (one channel, 16 kHz).
import { RATE, MAX_SECONDS } from '../../core/voice.js';

const WHY = { NotAllowedError: 'denied', SecurityError: 'denied', NotFoundError: 'none', OverconstrainedError: 'none' };
const MIN_SECONDS = 0.35;
let current = null;

export const isRecording = () => !!current;

// onStart: the sound is coming in; onLevel(0 to 1, seconds); onEnd(ArrayBuffer | null when dropped, error code)
export async function record({ onStart, onLevel, onEnd }) {
  const me = current = { over: false, keep: true, recorder: null };
  let stream;
  const finish = (sound, why) => {
    if (stream) for (const tr of stream.getTracks()) tr.stop();
    if (current === me) current = null;
    onEnd(sound, why);
  };
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true, autoGainControl: true } });
  } catch (err) { finish(null, WHY[err.name] || 'busy'); return; }
  if (me.over) { finish(null, me.keep ? 'short' : null); return; }

  const parts = [];
  const rec = me.recorder = new window.MediaRecorder(stream, { mimeType: 'audio/webm;codecs=opus' });
  const audio = new window.AudioContext();
  const meter = audio.createAnalyser();
  meter.fftSize = 1024;
  audio.createMediaStreamSource(stream).connect(meter);
  const wave = new Float32Array(meter.fftSize);
  let level = 0, t0 = 0;
  const tick = () => {
    if (me.over) return;
    meter.getFloatTimeDomainData(wave);
    let sum = 0;
    for (const v of wave) sum += v * v;
    // speech sits around 0.02 to 0.2: a curve, so a low voice also moves it
    const now = Math.min(1, Math.sqrt(Math.sqrt(sum / wave.length) * 5));
    level += (now - level) * (now > level ? 0.5 : 0.18);
    const s = (performance.now() - t0) / 1000;
    onLevel(level, s);
    if (s >= MAX_SECONDS) stop(true); else requestAnimationFrame(tick);
  };
  rec.ondataavailable = e => { if (e.data.size) parts.push(e.data); };
  rec.onerror = () => { me.over = true; audio.close(); finish(null, 'busy'); };
  rec.onstop = async () => {
    audio.close();
    if (!me.keep) { finish(null, null); return; }
    try {
      const sound = await new window.OfflineAudioContext(1, 1, RATE).decodeAudioData(await new Blob(parts).arrayBuffer());
      if (sound.duration < MIN_SECONDS) { finish(null, 'short'); return; }
      finish(sound.getChannelData(0).slice().buffer);
    } catch { finish(null, 'busy'); }
  };
  rec.start();
  t0 = performance.now();
  onStart();
  requestAnimationFrame(tick);
}

// keep: send it; otherwise throw it away
export function stop(keep) {
  const me = current;
  if (!me || me.over) return;
  me.over = true;
  me.keep = keep;
  if (me.recorder && me.recorder.state !== 'inactive') me.recorder.stop();
}
