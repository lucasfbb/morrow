// "What's new": the news are a checklist of things to try, the Morrow way. A card at the foot of the
// sidebar shows how many are left; it grows into a window in the middle of the screen and shrinks back
// into the card. Each item, once tried, is ticked off and the ring fills. The pictures are drawn with
// the person's own areas (names and colours), so they show their clients, not a stock screenshot.
// When a release has something worth announcing, change ITEMS and NEWS_ID: the card shows again.
import { locale, t, tn } from '../../core/i18n/index.js';
import motion from '../../core/spring.js';
import { claudeDialog } from '../connections/claude.js';
import { meetingsDialog } from '../connections/meetings.js';
import { sessionsDialog } from '../connections/sessions.js';
import { overlay } from '../dialogs/overlay.js';
import { $, api, esc } from '../lib/dom.js';
import { svg } from '../lib/icons.js';
import { S } from '../lib/state.js';
import { openArtifactsHome } from '../views/artifacts.js';
import { setView } from '../views/view.js';

const { morphFrames } = motion;
const NEWS_ID = '2026-12';
const CHANGELOG = 'https://github.com/lucasfbb/morrow/blob/main/CHANGELOG.md';
const CLOSE = svg('<path d="M6 6l12 12M18 6 6 18"/>', 12);
const MINUS = svg('<path d="M5 12h14"/>', 16);
const ARROW = svg('<path d="M5 12h14M13 6l6 6-6 6"/>', 14);
const LOCK = svg('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', 12);

const ITEMS = () => [
  { key: 'wall', where: t('Conexões › Claude'), title: t('Parede entre clientes'), text: t('Cada conversa do Claude só vê o cliente da pasta em que foi aberta.'), go: () => claudeDialog() },
  { key: 'artifacts', where: t('Artefatos'), title: t('Artefatos'), text: t('Páginas e diagramas do Claude, guardados por cliente.'), go: () => openArtifactsHome() },
  { key: 'meetings', where: t('Conexões › Reuniões'), title: t('Reuniões'), text: t('Só os seus próximos passos viram tarefa.'), go: () => meetingsDialog() },
  { key: 'office', where: t('Escritório'), title: t('Escritório'), text: t('Os seus agentes trabalhando, cada um na mesa do cliente.'), go: () => setView('office') },
  { key: 'skills', where: t('Fábrica de skills'), title: t('Fábrica de skills'), text: t('Skills novas para o Claude Code e o Codex, feitas com o seu ChatGPT.'), go: () => setView('skills') },
  { key: 'sessions', where: t('Sessões dos agentes'), title: t('Sessões dos agentes'), text: t('O que cada conversa está fazendo, e qual espera por você.'), go: () => sessionsDialog() },
];

// ---------- what was already tried (config.newsTried, per batch of news) ----------
const tried = () => { const n = S.config.newsTried; return new Set(n && n.id === NEWS_ID ? n.done : []); };
function markTried(key) {
  const done = tried();
  done.add(key);
  S.config.newsTried = { id: NEWS_ID, done: [...done] };
  api.setConfig('newsTried', S.config.newsTried);
}
const allTried = () => ITEMS().every(i => tried().has(i.key));
const monthName = () => {
  const [y, m] = NEWS_ID.split('-').map(Number);
  return new Date(y, m - 1, 1).toLocaleDateString(locale(), { month: 'long' });
};

// the same ring as the Assistant's, counting tried items
function ring(done, total, size) {
  const r = 15, c = 2 * Math.PI * r;
  return `<span class="news-ring" style="--s:${size}px"><svg class="ring" viewBox="0 0 36 36" width="${size}" height="${size}" aria-hidden="true">
    <circle class="ring-track" cx="18" cy="18" r="${r}"/>
    <circle class="ring-bar" cx="18" cy="18" r="${r}" stroke-dasharray="${c.toFixed(2)}" stroke-dashoffset="${(c * (1 - done / total)).toFixed(2)}" transform="rotate(-90 18 18)"/>
  </svg><b>${done}/${total}</b></span>`;
}

// ---------- the pictures, drawn with the person's areas ----------
function clients() {
  const own = S.areas.filter(a => a.color).slice(0, 3).map(a => ({ name: a.name, c: a.color }));
  const stock = [{ name: t('Cliente A'), c: 'var(--accent)' }, { name: t('Cliente B'), c: 'var(--warning-solid)' }, { name: t('Pessoal'), c: 'var(--success-solid)' }];
  return [...own, ...stock].slice(0, 3);
}
const slug = s => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'cliente';
const bar = w => `<i class="ns-l" style="width:${w}%"></i>`;
const st = (cls, text) => `<span class="ns-st ${cls}">${esc(text)}</span>`;

const PICTURES = {
  wall: cs => `<div class="ns-path"><code>~/${esc(slug(cs[0].name))}/api</code>${ARROW}</div>
    <div class="ns-wall">${cs.map((a, i) => `<div class="ns-lane${i ? ' off' : ''}" style="--c:${a.c}">
      <b><i class="ns-dot"></i><span>${esc(a.name)}</span>${i ? LOCK : ''}</b>${bar(84)}${bar(62)}${bar(74)}</div>`).join('')}</div>
    <p class="ns-cap">${t('Aberta na pasta de {area}, a conversa só vê {area}.', { area: esc(cs[0].name) })}</p>`,
  artifacts: cs => `<div class="ns-tiles">${[0, 1, 2, 3, 4, 5].map(i => { const a = cs[i % cs.length]; return `<div class="ns-tile" style="--c:${a.c}">
      <span class="ns-thumb">${i % 2 ? '<svg viewBox="0 0 40 24" aria-hidden="true"><rect x="2" y="8" width="10" height="8" rx="2"/><rect x="28" y="3" width="10" height="8" rx="2"/><rect x="28" y="14" width="10" height="8" rx="2"/><path d="M12 12h8M20 12V7h8M20 12v6h8"/></svg>' : bar(70) + bar(90) + bar(55)}</span>
      <b>${esc(a.name)}</b></div>`; }).join('')}</div>`,
  meetings: cs => `<div class="ns-doc"><b class="ns-doc-t">${t('Reunião com {area}', { area: esc(cs[0].name) })}</b>
      <span class="ns-sec">${t('Próximos passos')}</span>
      <div class="ns-row"><i class="ns-box on"></i><span>${t('Enviar a proposta revisada')}</span>${st('ok', t('vira tarefa'))}</div>
      <div class="ns-row"><i class="ns-box on"></i><span>${t('Subir a correção do relatório')}</span>${st('ok', t('vira tarefa'))}</div>
      <div class="ns-row off"><i class="ns-box"></i><span>${t('Revisar o contrato (Ana)')}</span>${st('', t('de outra pessoa'))}</div></div>`,
  office: cs => `<div class="ns-desks">${cs.map((a, i) => `<div class="ns-desk" style="--c:${a.c}">
      <span class="ns-av"></span><span class="ns-table"></span><b>${esc(a.name)}</b>
      ${st(i === 1 ? 'wait' : 'run', i === 1 ? t('espera você') : [t('escrevendo'), '', t('testando')][i])}</div>`).join('')}</div>`,
  skills: () => `<div class="ns-code"><span>---</span><span><em>name:</em> revisar-pr</span><span><em>description:</em> ${t('Revisa o PR antes de pedir revisão')}</span><span>---</span>${bar(80)}${bar(64)}${bar(72)}</div>
    <div class="ns-chips">${st('ok', t('instalada no Claude Code'))}${st('ok', t('instalada no Codex'))}</div>`,
  sessions: cs => `<div class="ns-list">${cs.map((a, i) => `<div class="ns-row" style="--c:${a.c}"><i class="ns-dot"></i><b>${esc(a.name)}</b>
      <span>${[t('corrigindo o teste do login'), t('quer saber qual banco usar'), t('terminou o resumo da semana')][i]}</span>
      ${st(['run', 'wait', ''][i], [t('trabalhando'), t('espera você'), t('parada')][i])}</div>`).join('')}</div>`,
};

// ---------- the card in the sidebar ----------
export function renderNewsCard() {
  const el = $('#news-card');
  el.hidden = S.config.newsSeen === NEWS_ID || allTried();
  if (el.hidden) return;
  const list = ITEMS(), done = tried();
  const left = list.filter(i => !done.has(i.key));
  el.innerHTML = `<button class="news-open" aria-haspopup="dialog">
      <span class="news-card-top">${ring(done.size, list.length, 30)}<span><span class="news-kicker">${t('Novidades de {month}', { month: monthName() })}</span>
      <b>${tn(left.length, '{n} coisa nova para experimentar', '{n} coisas novas para experimentar')}</b></span></span>
      <span class="news-next">${left.slice(0, 2).map(i => `<span><i class="ns-box"></i>${esc(i.title)}</span>`).join('')}</span>
    </button>
    <button class="news-x" title="${t('Dispensar')}" aria-label="${t('Dispensar')}">${CLOSE}</button>`;
  el.querySelector('.news-open').onclick = () => newsDialog();
  el.querySelector('.news-x').onclick = () => {
    S.config.newsSeen = NEWS_ID;
    api.setConfig('newsSeen', NEWS_ID);
    el.hidden = true;
  };
}

// ---------- the window ----------
const ms = name => parseFloat(getComputedStyle(document.documentElement).getPropertyValue(name)) || 0;
const sleep = n => new Promise(r => setTimeout(r, n));
const boxOf = el => {
  const r = el && !el.hidden ? el.getBoundingClientRect() : null;
  return r && r.width && r.height ? { x: r.x, y: r.y, w: r.width, h: r.height } : null;
};

// moves the window between the card and where it rests; resolves when it gets there
function travel(box, card, open) {
  const duration = ms(open ? '--dur-spring' : '--dur-spring-out');
  const rest = boxOf(box);
  if (!duration || !rest) return Promise.resolve(); // reduced motion
  // with no card on screen (opened from About) it grows from a little smaller, in the middle
  const from = boxOf(card) || { x: rest.x + rest.w * 0.04, y: rest.y + rest.h * 0.04, w: rest.w * 0.92, h: rest.h * 0.92 };
  const radius = parseFloat(getComputedStyle(box).borderTopLeftRadius) || 0;
  card.animate(open ? [{ opacity: 1 }, { opacity: 0, offset: 0.25 }, { opacity: 0 }] : [{ opacity: 0 }, { opacity: 0, offset: 0.55 }, { opacity: 1 }], { duration, fill: 'forwards' });
  box.style.transformOrigin = '0 0';
  return box.animate(morphFrames(from, rest, { open, radius }), { duration, fill: 'both' }).finished.catch(() => {});
}

let isOpen = false;
export function newsDialog() {
  if (isOpen) return;
  isOpen = true;
  const card = $('#news-card');
  const list = ITEMS();
  const cs = clients();
  const done = tried();
  const first = list.find(i => !done.has(i.key)) || list[0];
  const box = document.createElement('div');
  box.className = 'dialog news-dialog';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-labelledby', 'news-title');
  box.tabIndex = -1; // takes the focus (so Esc works) without drawing a ring on a button
  box.innerHTML = `<section class="news-side">
      <span class="news-kicker">${t('Novidades de {month}', { month: monthName() })}</span>
      <h2 id="news-title">${t('O que o Morrow faz agora')}</h2>
      <p class="news-lead">${t('Seis coisas para experimentar. Marque cada uma indo até ela.')}</p>
      <div class="news-stage" aria-hidden="true"></div>
      <div class="news-progress"></div>
    </section>
    <section class="news-list">
      <header><button class="icon-btn news-min" title="${t('Minimizar')}" aria-label="${t('Minimizar')}">${MINUS}</button></header>
      <ul>${list.map((it, i) => `<li><button class="news-item" data-key="${it.key}" style="--i:${i}">
        <i class="ns-box"></i><span class="news-txt"><b>${esc(it.title)}</b><span>${esc(it.text)}</span></span>
        <span class="news-go">${t('Experimentar')}${ARROW}</span></button></li>`).join('')}</ul>
      <footer><a data-link="${CHANGELOG}">${t('Todas as mudanças')}</a></footer>
    </section>`;

  const stage = box.querySelector('.news-stage');
  let shown = '';
  const show = key => {
    if (key === shown) return;
    shown = key;
    box.querySelectorAll('.news-item').forEach(b => b.classList.toggle('on', b.dataset.key === key));
    const it = list.find(i => i.key === key);
    stage.innerHTML = `<div class="ns ns-${key}"><span class="ns-where">${t('Onde fica')} <b>${esc(it.where)}</b></span><div class="ns-body">${PICTURES[key](cs)}</div></div>`;
  };
  const paint = () => {
    const now = tried();
    box.querySelectorAll('.news-item').forEach(b => b.classList.toggle('done', now.has(b.dataset.key)));
    box.querySelector('.news-progress').innerHTML = `${ring(now.size, list.length, 34)}<span>${now.size === list.length ? t('Tudo experimentado. Até as próximas novidades.') : tn(list.length - now.size, 'Falta {n}.', 'Faltam {n}.')}</span>`;
  };
  show(first.key);
  paint();

  let leaving = false;
  const close = overlay(box, () => {
    isOpen = false;
    card.getAnimations().forEach(a => a.cancel());
    renderNewsCard();
  }, { dismiss: () => minimize() });

  // back into the card, then do what was asked
  async function minimize(then) {
    if (leaving) return;
    leaving = true;
    const ov = $('#overlay');
    box.getAnimations().forEach(a => a.cancel());
    if (!allTried()) renderNewsCard(); // the card it lands on already shows the new count
    const fade = ov.animate([{ backgroundColor: getComputedStyle(ov).backgroundColor }, { backgroundColor: 'transparent' }], { duration: ms('--dur-spring-out'), fill: 'forwards' });
    await travel(box, card, false);
    if (box.isConnected) close(); // unless another dialog has already taken its place
    fade.cancel();
    if (then) then();
  }

  box.addEventListener('pointerover', e => { const b = e.target.closest('.news-item'); if (b) show(b.dataset.key); });
  box.addEventListener('focusin', e => { const b = e.target.closest('.news-item'); if (b) show(b.dataset.key); });
  box.addEventListener('click', async e => {
    const a = e.target.closest('[data-link]');
    if (a) { api.openLink(a.dataset.link); return; }
    if (e.target.closest('.news-min')) { minimize(); return; }
    const item = e.target.closest('.news-item');
    if (!item || leaving) return;
    const it = list.find(i => i.key === item.dataset.key);
    if (!tried().has(it.key)) {
      markTried(it.key);
      paint();
      await sleep(ms('--dur-4')); // let the tick and the ring be seen before leaving
    }
    minimize(it.go);
  });
  travel(box, card, true);
  box.focus({ preventScroll: true });
}
