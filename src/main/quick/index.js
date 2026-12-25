'use strict';
// The floating button (off until the person turns it on): a click writes, holding it talks. What was
// asked goes to the agent (integrations/agent.js), which acts in the notes with the person's ChatGPT
// plan, and the panel shows a receipt of each change, with undo. The pages only draw what they are
// told (renderer/quick); the texts, the paths and the changes stay here.
const { ipcMain, globalShortcut, shell } = require('electron');
const path = require('path');
const { ctx, ROOT, SMOKE, send } = require('../context');
const { saveConfigNow } = require('../config');
const core = require('../../core/quick-agent');
const { RATE, MAX_SECONDS } = require('../../core/voice');
const { t } = require('../../core/i18n');
const voice = require('../voice');
const win = require('./windows');

const KEY = 'CommandOrControl+Alt+S';
const GERAL = '__geral__';
const HIDE_DONE = 9000;
let agent = null;
const theAgent = () => {
  if (!agent) {
    const { createAgent } = require(path.join(ROOT, 'dist', 'integrations.js'));
    agent = createAgent({ ai: ctx.ai, getRoot: () => ctx.root, getAllowed: allowed, listIssues: async () => (ctx.issues ? ctx.issues.list() : []), trash: f => shell.trashItem(path.normalize(f)) });
  }
  return agent;
};
// the areas turned on in the Assistant that still exist
function allowed() {
  const list = (ctx.config.aiAreas || {})[String(ctx.root || '').toLowerCase()] || [];
  return list.filter(k => k === GERAL || ctx.areas.some(a => a.folder === k));
}

// ---------- what is on the screen ----------
let state = 'idle'; // the button: idle, rec, think, done, ask, err
let view = null; // the panel: { view: 'write' | 'think' | …, … }; null when it is closed
let focusNext = false;
let hideTimer = null;
let hideAfter = 0;
let hover = false;
let blurredAt = 0;

function setState(s) { state = s; win.toBall('quick:state', { state }); }
function countdown() {
  clearTimeout(hideTimer);
  if (hideAfter && !hover) hideTimer = setTimeout(dismiss, hideAfter);
}
function show(v, { focus = false, hide = 0 } = {}) {
  view = v;
  focusNext = focus;
  hideAfter = hide;
  win.movePanel(v.view === 'menu');
  win.toPanel('quick:view', { ...v, anchor: win.getAnchor(), focus });
  countdown();
}
// the window goes away once the page is empty ('cleared'), or the old card would flash next time
function dismiss() {
  if (!view) return;
  view = null;
  hideAfter = 0;
  hover = false;
  clearTimeout(hideTimer);
  win.toPanel('quick:view', null);
  if (state === 'done' || state === 'err') setState('idle');
}

// ---------- the request ----------
let job = null; // { said, changes, read, text, areas, undone, note }
const colorOf = key => { const a = ctx.areas.find(x => x.folder === key); return a ? a.color : null; };
const STEPS = {
  search_notes: 'notes', list_notes: 'notes', read_note: 'notes', list_areas: 'notes',
  list_tasks: 'tasks', area_overview: 'tasks', list_issues: 'issues',
};
function stepLabel(tool) {
  if (!tool) return t('Vendo onde isso entra');
  const s = STEPS[tool];
  return s === 'notes' ? t('Procurando nas suas notas') : s === 'tasks' ? t('Vendo as suas tarefas') : s === 'issues' ? t('Vendo as suas issues') : t('Fazendo a mudança');
}
const thinkView = (step = stepLabel()) => ({ view: 'think', said: job ? job.said : '', step });
const askView = () => ({ view: 'ask', said: job.said, areas: job.areas.map(a => ({ name: a.name, color: colorOf(a.key) })) });
function resultView() {
  return {
    view: 'done', said: job.said, text: job.text || '', note: job.note || '', undone: !!job.undone,
    receipts: job.changes.map(c => { const r = core.receipt(c); return { kind: r.kind, title: r.title, text: r.text, when: r.when, repeat: r.repeat, added: r.added, areaName: r.areaName, color: colorOf(r.area) }; }),
    read: job.read.slice(0, 3).map(core.noteTitle),
  };
}
// long answers get the time it takes to read them
const readingTime = text => Math.min(60000, HIDE_DONE + text.length * 60);
function showResult(focus = false) {
  setState('done');
  show(resultView(), { focus, hide: job.changes.length && !job.text ? HIDE_DONE : readingTime(job.text || '') });
}

// what has to be ready before a request; null when everything is
function missing() {
  if (!ctx.root) return { view: 'setup', need: 'folder' };
  const s = ctx.ai ? ctx.ai.status() : {};
  if (!s.connected || !s.plan) return { view: 'setup', need: 'chatgpt' };
  if (!allowed().length) return { view: 'setup', need: 'areas' };
  return null;
}
const busy = () => state === 'think';

function write(text) {
  const no = missing();
  if (no) { show(no, { focus: true }); return; }
  job = null;
  setState('idle');
  show({ view: 'write', text }, { focus: true });
}
function request(text) {
  const said = String(text || '').trim().slice(0, 20000);
  if (!said || busy()) return;
  const no = missing();
  if (no) { show(no, { focus: true }); return; }
  job = { said, changes: [], read: [] };
  work(onStep => theAgent().run(said, { onStep }));
}
async function work(start) {
  const mine = job;
  const hadPanel = !!view;
  setState('think');
  show(thinkView(), { focus: hadPanel });
  try {
    const r = await start(tool => { if (job === mine && view && view.view === 'think') show(thinkView(stepLabel(tool)), { focus: hadPanel }); });
    if (job !== mine) return;
    mine.changes.push(...r.changes);
    if (r.status === 'ask') { mine.areas = r.areas; setState('ask'); show(askView()); return; }
    mine.text = r.text;
    mine.read = r.read;
    showResult();
  } catch (err) {
    if (job !== mine) return;
    mine.changes.push(...(err.changes || []));
    if (err.code === 'cancelled') {
      if (!mine.changes.length) { write(mine.said); return; }
      mine.note = t('Cancelado. Isto já tinha sido feito:');
      showResult();
      return;
    }
    fail(errorText(err), { said: mine.said });
  }
}
function errorText(err) {
  const s = String((err && err.message) || err);
  if (err.limit) return { title: t('Limite de uso atingido'), text: t('O seu plano do ChatGPT chegou ao limite por agora.'), action: 'assistant' };
  if (['not_connected', 'session_ended', 'subscription_sharing_invalid_user', 'unauthorized', 'plan_disabled'].includes(err.code)) return { title: t('O ChatGPT não está conectado'), text: s, action: 'assistant' };
  if (/fetch failed|ENOTFOUND|ECONN|network|timed? ?out/i.test(s)) return { title: t('Sem conexão com o ChatGPT'), text: t('Confira a internet e tente de novo.') };
  if (err.status >= 500) return { title: t('Não deu certo'), text: t('O ChatGPT respondeu com um erro. Tente de novo em instantes.') };
  if (!err.code) console.error('quick', err);
  return { title: t('Não deu certo'), text: s };
}
// the text stays there, to send again; what was already changed can be undone
function fail(e, { said = '' } = {}) {
  setState('err');
  const done = job && job.changes.length ? resultView().receipts : [];
  show({ view: 'error', ...e, said, receipts: done }, { hide: said ? 0 : 15000 });
}

async function undo() {
  if (!job || !job.changes.length || job.undone || busy()) return;
  const mine = job;
  const { undone, kept } = await theAgent().undo(mine.changes);
  if (job !== mine) return;
  mine.undone = undone > 0;
  mine.text = '';
  mine.note = kept.length ? t('Não desfiz em {notes}: a nota mudou no mesmo lugar depois.', { notes: [...new Set(kept)].map(core.noteTitle).join(', ') }) : '';
  mine.changes = mine.changes.filter(c => !kept.includes(c.path) || !undone);
  setState(kept.length ? 'err' : 'idle');
  show(resultView(), { hide: kept.length ? 15000 : 5000 });
}
// what: { receipt: n } or { read: n }. The page never sends a path
function openNote(what) {
  if (!job) return;
  const rel = what && Number.isInteger(what.read) ? job.read[what.read] : (job.changes[what && Number.isInteger(what.receipt) ? what.receipt : job.changes.length - 1] || {}).path;
  if (!rel) return;
  dismiss();
  require('../window').command('open-note', path.join(ctx.root, ...rel.split('/')));
}

// ---------- voice ----------
const voiceView = () => ({ view: 'voice', ...voice.status() });
let wasDownloading = false;
voice.onChange(s => {
  send('quick:changed', status());
  const ended = wasDownloading && !s.downloading;
  wasDownloading = !!s.downloading;
  if (!win.isOpen()) return;
  if (view && view.view === 'voice') show(voiceView(), { hide: s.model && !s.downloading && !s.slow ? 12000 : 0 });
  else if (ended && (s.model || s.error) && !view && state === 'idle') show(voiceView(), { hide: 12000 });
});
function canRecord() {
  if (busy() || state === 'rec') return false;
  const no = missing();
  if (no) { show(no, { focus: true }); return false; }
  const { model, downloading } = voice.status();
  if (!model || (downloading && downloading.preparing)) { show(voiceView(), { focus: true }); return false; }
  voice.warm();
  return true;
}
async function hear(buffer) {
  const samples = new Float32Array(buffer);
  if (busy() || !samples.length || samples.length > RATE * (MAX_SECONDS + 5)) return;
  const mine = job = { said: '', changes: [], read: [] };
  setState('think');
  show(thinkView(t('Entendendo o que você disse')));
  let text;
  try {
    // only here on the computer, so the closed areas help with the spelling too
    text = await voice.transcribe(samples, ctx.areas.map(a => a.name));
  } catch (err) {
    console.error('voice', err);
    if (job === mine) fail({ title: t('Não consegui transcrever'), text: t('Tente de novo, ou escreva.'), action: 'write' });
    return;
  }
  if (job !== mine) return;
  if (!text) { micError('silence'); return; }
  setState('idle');
  request(text);
}
function micError(code) {
  const e = {
    denied: { title: t('O microfone está bloqueado'), text: t('Libere o microfone para apps da área de trabalho nas configurações do Windows.'), action: 'mic-settings' },
    none: { title: t('Nenhum microfone encontrado'), text: t('Ligue um microfone e segure de novo, ou escreva.'), action: 'write' },
    short: { title: t('Foi rápido demais'), text: t('Segure o botão enquanto fala e solte no fim.'), action: 'write' },
    silence: { title: t('Não ouvi nada'), text: t('O microfone está mudo? Confira e segure de novo, ou escreva.'), action: 'write' },
  }[code] || { title: t('O microfone não abriu'), text: t('Feche outros programas que usam o microfone e tente de novo, ou escreva.'), action: 'write' };
  job = null;
  fail(e);
}

// ---------- on and off ----------
let keyOk = false;
const status = () => ({ on: win.isOpen(), key: KEY.replace('CommandOrControl', 'Ctrl'), keyOk, voice: voice.status() });
function toggle() {
  if (view) { dismiss(); return; }
  if (Date.now() - blurredAt < 300) return; // this same click is what closed it
  if (busy()) show(thinkView());
  else if (state === 'ask' && job) show(askView());
  else write();
}
function start() {
  if (win.isOpen()) return;
  win.open();
  if (!SMOKE) { try { keyOk = globalShortcut.register(KEY, toggle); } catch { keyOk = false; } }
}
function stop() {
  if (!win.isOpen()) return;
  if (agent) { agent.cancel(); agent.forget(); }
  job = null;
  view = null;
  state = 'idle';
  clearTimeout(hideTimer);
  if (keyOk) globalShortcut.unregister(KEY);
  keyOk = false;
  win.close();
  voice.unload();
}
function setOn(on) {
  win.setSettings({ on: !!on, min: false }); // turned on, it always shows whole
  saveConfigNow();
  if (on) start(); else stop();
  require('../tray').updateTrayMenu();
  send('quick:changed', status());
  return status();
}
// when the app starts
function setup() { if ((ctx.config.quick || {}).on) start(); }

win.onPanelBlur(() => {
  if (!view || !['write', 'menu', 'voice', 'setup', 'hello'].includes(view.view)) return;
  blurredAt = Date.now();
  dismiss();
});

// ---------- messages from the two pages ----------
const on = (what, fn) => ipcMain.on(`quick:${what}`, (e, data) => { if (win.isOurs(e.sender)) fn(data, e); });
on('ready', (page, e) => {
  e.sender.send('quick:look', win.look());
  if (page === 'ball') setState(state);
  else if (view) show(view);
  else if (!win.settings().seen) show({ view: 'hello', key: keyOk ? status().key : '' });
});
on('card', c => {
  if (!view || !c || !(c.height > 0)) return;
  win.setCard({ y: Number(c.y) || 0, height: Number(c.height) });
  win.showPanel({ focus: focusNext });
});
on('cleared', () => { if (!view) win.hidePanel(); });
on('hover', h => { hover = !!h; if (!hover && hideAfter) hideAfter = Math.min(hideAfter, 5000); countdown(); });
on('close', dismiss);
on('toggle', toggle);
on('menu', () => { if (state !== 'rec') show({ view: 'menu', size: win.settings().size, min: win.settings().min }, { focus: true }); });
// from the button's corner or from the menu; who is not dragging is told the size
on('size', (s, e) => {
  if (!s || !Number.isFinite(s.size)) return;
  if (view && view.view !== 'menu') dismiss();
  win.resize(s.size, !!s.done);
  if (s.done) win.refreshLook(); else if (!win.isBall(e.sender)) win.toBall('quick:look', win.look());
});
on('minimize', () => { dismiss(); win.minimize(true); });
on('restore', () => { if (view && view.view === 'menu') dismiss(); win.minimize(false); });
on('drag', () => { if (view) dismiss(); win.drag(); });
on('drop', () => { win.drop(); win.refreshLook(); });
on('recording', r => {
  const now = !!(r && r.on);
  win.setRecording(now);
  if (now) { state = 'rec'; if (r.click) show({ view: 'listen' }); else if (view) dismiss(); } else if (state === 'rec') { state = 'idle'; if (view && view.view === 'listen') dismiss(); }
});
on('audio', hear);
on('mic-error', micError);
on('send', request);
on('cancel', () => {
  if (state === 'rec') { win.toBall('quick:record', 'cancel'); return; }
  if (agent && agent.busy()) { agent.cancel(); return; }
  if (state === 'ask') { // no area picked: what was already changed still shows, to be undone
    theAgent().forget();
    if (job.changes.length) showResult(); else { job = null; setState('idle'); dismiss(); }
    return;
  }
  if (busy()) { job = null; setState('idle'); dismiss(); } // still turning the voice into text
});
on('area', name => {
  if (state !== 'ask' || !job || !job.areas.some(a => a.name === name)) return;
  work(onStep => theAgent().answer(name, { onStep }));
});
on('undo', () => { undo().catch(err => fail(errorText(err))); });
on('open', openNote);
on('mic', () => { if (canRecord()) win.toBall('quick:record', 'click'); });
on('retry', () => { if (job && job.said) { const said = job.said; setState('idle'); request(said); } });
on('edit', () => write(job ? job.said : ''));
on('write', () => write());
on('download', id => voice.download(id));
on('cancel-download', () => voice.cancelDownload());
on('hide', () => setOn(false));
on('assistant', () => { dismiss(); require('../window').command('assistant', 'button'); });
on('app', () => { dismiss(); require('../window').showWindow(); });
on('mic-settings', () => { dismiss(); if (!SMOKE) shell.openExternal('ms-settings:privacy-microphone'); });
on('seen', () => { win.setSettings({ seen: true }); dismiss(); });
ipcMain.handle('quick:can-record', e => win.isOurs(e.sender) && canRecord());

// ---------- the Assistant's settings, in the app's window ----------
ipcMain.handle('quick:get', () => status());
ipcMain.handle('quick:set', (e, onOff) => setOn(onOff));
ipcMain.handle('voice:download', (e, id) => { voice.download(String(id)); return status(); });
ipcMain.handle('voice:cancel', () => { voice.cancelDownload(); return status(); });
ipcMain.handle('voice:remove', async () => { await voice.removeModel(); return status(); });

module.exports = { setup, setOn, stop, isOn: win.isOpen, refreshLook: win.refreshLook, reload: win.reload };
