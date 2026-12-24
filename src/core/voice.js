'use strict';
// Speech to text on this computer (src/main/voice): the models one can choose, the hint that makes
// Whisper spell the person's areas right, and what to throw away from its answer.

// Whisper, by OpenAI (MIT), in the files published by the whisper.cpp project (MIT)
const SOURCE = 'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/';
const MODELS = {
  full: { id: 'full', file: 'ggml-large-v3-turbo-q5_0.bin', bytes: 574041195, sha256: '394221709cd5ad1f40c46e6031ca61bce88931e6e088c188294c6d5a55ffa7e2' },
  small: { id: 'small', file: 'ggml-small-q5_1.bin', bytes: 190085487, sha256: 'ae85e4a935d7a567bd102fe55afc16bb595bdb618e11b2fc7591bc08120411bb' },
};
const RATE = 16000; // samples per second, one channel
const MAX_SECONDS = 120;
const mb = bytes => Math.round(bytes / 1048576);

// Which file suits this computer. Measured on a 5-second sentence: a dedicated card takes 0.5 s with
// the small one and 2 s with the full one; the graphics inside an Intel processor, 6 s and over 50 s.
// devices: what app.getGPUInfo('basic') lists. Other makers don't say if the card is a dedicated one.
const NVIDIA = 0x10de;
const bestFor = devices => ((devices || []).some(d => d.vendorId === NVIDIA) ? 'full' : 'small');
// pace: { model, ms }, how long one run took here, measured after the download
const SLOW = 2500; // from here on, the shorter window is worth it
const TOO_SLOW = 8000; // from here on, the person is told
// Whisper always looks at 30 seconds (1500 steps). Looking only at what was said takes half the time
// with the same text; much shorter than this, it starts to repeat sentences. 0: the whole window
function audioWindow(seconds, pace) {
  if (!pace || pace.model !== 'small' || pace.ms < SLOW) return 0;
  const steps = Math.max(768, Math.ceil((seconds * 50 + 256) / 64) * 64);
  return steps >= 1500 ? 0 : steps;
}
// seconds a short sentence takes here, when it is long enough to tell the person; else 0
function tooSlow(pace) {
  if (!pace) return 0;
  const ms = pace.ms * ((audioWindow(5, pace) || 1500) / 1500);
  return ms > TOO_SLOW ? Math.round(ms / 1000) : 0;
}

// names are what it gets wrong the most: the prompt shows how they are written
function hint(areaNames, lang) {
  const names = [...new Set(areaNames.map(n => String(n).replace(/\s+/g, ' ').trim()).filter(Boolean))].slice(0, 40).join(', ');
  return lang === 'en'
    ? `Notes in Sunup. Areas: ${names}. Words: QA, deploy, PR, card, sprint, flag, daily.`
    : `Notas do Sunup. Áreas: ${names}. Palavras: QA, deploy, PR, card, sprint, flag, daily.`;
}

// what Whisper writes when there is no speech: it learned from subtitles
const CREDITS = /^(legendas? (pela|por|em)\b|subtitles by\b|inscreva-se)|amara\.org/i;
const FAREWELL = /^((e )?(muito )?obrigad[oa]( por assistir)?|tchau|(thanks|thank you)( for watching)?|bye|you)[.!…\s]*$/i;
// result: { segments: [{ text, noSpeechProb }], result }. '' when nothing was said
function cleanTranscript(result) {
  const segments = (result && result.segments) || [];
  const text = String((result && result.result) || segments.map(s => s.text).join(' '))
    .replace(/\[[^\]]*\]|\([^)]*\)|[♪♫]/g, ' ').replace(/\s+/g, ' ').trim();
  if (!/[\p{L}\p{N}]/u.test(text)) return '';
  const quiet = segments.length ? segments.reduce((n, s) => n + (s.noSpeechProb || 0), 0) / segments.length : 0;
  if (CREDITS.test(text) || FAREWELL.test(text) || quiet > 0.85) return '';
  return text;
}

// how loud a recording got: a muted microphone gives (almost) zeros
function loudness(samples) {
  let top = 0;
  const step = RATE / 50; // 20 ms
  for (let i = 0; i < samples.length; i += step) {
    let sum = 0;
    const end = Math.min(samples.length, i + step);
    for (let k = i; k < end; k++) sum += samples[k] * samples[k];
    top = Math.max(top, Math.sqrt(sum / Math.max(1, end - i)));
  }
  return top;
}
const SILENCE = 0.004;

module.exports = { bestFor, tooSlow, audioWindow, SOURCE, MODELS, RATE, MAX_SECONDS, SILENCE, mb, hint, cleanTranscript, loudness };
