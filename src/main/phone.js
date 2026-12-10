'use strict';
// Status notices on the phone (core/phone-notice.js): settings, the key of the own address
// (encrypted by Windows, never given back to the window) and the sending.
const { app, ipcMain, safeStorage } = require('electron');
const fs = require('fs');
const path = require('path');
const { randomBytes } = require('crypto');
const { ctx, SMOKE } = require('./context');
const { saveConfigNow } = require('./config');
const { t } = require('../core/i18n');
const phone = require('../core/phone-notice');

const keyPath = () => path.join(app.getPath('userData'), 'phone-key.bin');
const settings = () => ({ channel: 'off', topic: '', url: '', details: false, ...(ctx.config.phone || {}) });
let lastError = '';

function readKey() {
  try { return safeStorage.decryptString(fs.readFileSync(keyPath())); } catch { return ''; }
}
function writeKey(text) {
  if (!text) { fs.rmSync(keyPath(), { force: true }); return; }
  if (!safeStorage.isEncryptionAvailable()) throw new Error(t('Este computador não consegue guardar a chave com segurança.'));
  fs.writeFileSync(keyPath(), safeStorage.encryptString(text));
}

const phoneOn = () => settings().channel !== 'off';
const state = () => ({ ...settings(), hasKey: fs.existsSync(keyPath()), error: lastError });

// true when it left; never throws
async function send(msg) {
  const req = phone.request(settings(), readKey(), msg);
  if (!req) { lastError = settings().channel === 'url' ? t('Falta um endereço válido: https, ou http só na rede de casa ou na VPN.') : ''; return false; }
  try {
    // redirect: the key does not follow to another address
    const res = await fetch(req.url, { ...req.options, redirect: 'error', signal: AbortSignal.timeout(10000) });
    lastError = res.ok ? '' : t('O envio foi recusado (erro {status}).', { status: res.status });
  } catch {
    lastError = t('Não deu para alcançar o endereço.');
  }
  return !lastError;
}

function sendStatus({ service, area, changes }) {
  if (!phoneOn() || SMOKE || !changes.length) return;
  const list = phone.messages({ where: area || service, changes }, { details: settings().channel === 'url' || !!settings().details, many: n => t('{n} issues mudaram de status', { n }) });
  (async () => { for (const m of list) await send(m); })();
}

ipcMain.handle('phone:get', () => state());
// patch: { channel, url, details, key, newTopic }
ipcMain.handle('phone:set', (e, patch = {}) => {
  const next = settings();
  if (['off', 'ntfy', 'url'].includes(patch.channel)) next.channel = patch.channel;
  if (typeof patch.url === 'string') next.url = patch.url.trim().slice(0, 500);
  if (typeof patch.details === 'boolean') next.details = patch.details;
  if (patch.newTopic || (next.channel === 'ntfy' && !phone.validTopic(next.topic))) next.topic = phone.newTopic(randomBytes(24));
  lastError = '';
  if (typeof patch.key === 'string') {
    try { writeKey(patch.key.trim()); } catch (err) { lastError = String(err.message || err); }
  }
  ctx.config.phone = next;
  saveConfigNow();
  return state();
});
ipcMain.handle('phone:test', async () => {
  const ok = await send({ title: 'Morrow', body: t('Teste: o aviso chegou ao celular.'), url: '', tag: 'morrow-test' });
  return { ...state(), ok };
});

module.exports = { phoneOn, sendStatus };
