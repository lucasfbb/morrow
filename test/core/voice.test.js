'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const voice = require('../../src/core/voice');
const { MODELS, mb, hint, cleanTranscript, loudness, SILENCE } = voice;

test('the sizes the app announces', () => {
  assert.deepEqual([mb(MODELS.full.bytes), mb(MODELS.small.bytes)], [547, 181]);
});
test('the hint has the names of the areas, once each', () => {
  assert.equal(hint(['Acme', ' Acme ', '', 'Atlas  Pagamentos'], 'pt-BR'), 'Notas do Sunup. Áreas: Acme, Atlas Pagamentos. Palavras: QA, deploy, PR, card, sprint, flag, daily.');
  assert.match(hint(['Acme'], 'en'), /^Notes in Sunup/);
});
test('a transcript comes clean, and what Whisper invents in silence is dropped', () => {
  const r = (text, noSpeechProb = 0.01) => ({ result: text, segments: [{ text, noSpeechProb }] });
  assert.equal(cleanTranscript(r(' Me lembra  amanhã. [Música]')), 'Me lembra amanhã.');
  assert.equal(cleanTranscript(r('Legendas pela comunidade Amara.org')), '');
  assert.equal(cleanTranscript(r('Obrigado.')), '');
  assert.equal(cleanTranscript(r('...')), '');
  assert.equal(cleanTranscript(r('Anota que o cliente disse obrigado')), 'Anota que o cliente disse obrigado');
  assert.equal(cleanTranscript(r('qualquer coisa', 0.95)), '');
  assert.equal(cleanTranscript(null), '');
});
test('loudness tells a muted microphone from a voice', () => {
  assert.ok(loudness(new Float32Array(16000)) < SILENCE);
  assert.ok(loudness(Float32Array.from({ length: 16000 }, (_, i) => 0.05 * Math.sin(i / 8))) > SILENCE);
});

test('each computer gets the file that suits it', () => {
  assert.equal(voice.bestFor([{ vendorId: 0x8086 }, { vendorId: 0x10de }]), 'full');
  assert.equal(voice.bestFor([{ vendorId: 0x8086 }]), 'small');
  assert.equal(voice.bestFor(undefined), 'small');
});

test('a slow computer looks at less sound, and only a very slow one is worth a warning', () => {
  const fast = { model: 'small', ms: 500 }, laptop = { model: 'small', ms: 5800 }, old = { model: 'small', ms: 48000 }, full = { model: 'full', ms: 55000 };
  assert.equal(voice.audioWindow(5, fast), 0);
  assert.equal(voice.audioWindow(5, null), 0);
  assert.equal(voice.audioWindow(5, laptop), 768); // never shorter: Whisper starts to repeat itself
  assert.equal(voice.audioWindow(12.2, laptop), 896);
  assert.equal(voice.audioWindow(60, laptop), 0);
  assert.equal(voice.audioWindow(5, full), 0);
  assert.equal(voice.tooSlow(null), 0);
  assert.equal(voice.tooSlow(fast), 0);
  assert.equal(voice.tooSlow(laptop), 0);
  assert.equal(voice.tooSlow(old), 25);
  assert.equal(voice.tooSlow(full), 55);
});
