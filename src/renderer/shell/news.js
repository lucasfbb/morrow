// "What's new": the news are a checklist of things to try, the Sunup way. A card at the foot of the
// sidebar shows how many are left; it grows into a window in the middle of the screen and shrinks back
// into the card. Each item, once tried, is ticked off and the ring fills. The pictures are drawn with
// the person's own areas (names and colours), so they show their clients, not a stock screenshot.
// The items come from CHANGELOG.md (core/news.js), so a release announces itself: a new item brings
// the card back. Where each one lives, and its picture, are chosen by the tag in the changelog.
import changelog from '../../../CHANGELOG.md';
import news from '../../core/news.js';
import { getLang, locale, t, tn } from '../../core/i18n/index.js';
import motion from '../../core/spring.js';
import { aiDialog } from '../assistant/dialog.js';
import { claudeDialog } from '../connections/claude.js';
import { issuesDialog } from '../connections/issues.js';
import { meetingsDialog } from '../connections/meetings.js';
import { sessionsDialog } from '../connections/sessions.js';
import { overlay } from '../dialogs/overlay.js';
import { $, api, esc } from '../lib/dom.js';
import { svg } from '../lib/icons.js';
import { S } from '../lib/state.js';
import { openArtifactsHome } from '../views/artifacts.js';
import { setView } from '../views/view.js';

const { morphFrames } = motion;
const CHANGELOG = 'https://github.com/lucasfbb/sunup/blob/main/CHANGELOG.md';
const CLOSE = svg('<path d="M6 6l12 12M18 6 6 18"/>', 12);
const MINUS = svg('<path d="M5 12h14"/>', 16);
const ARROW = svg('<path d="M5 12h14M13 6l6 6-6 6"/>', 14);
const LOCK = svg('<rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>', 12);

// where "Try it" goes, by the tag of the changelog item
const PLACES = {
  issues: { where: () => t('Conexões › Issues e PRs'), go: () => issuesDialog() },
  today: { where: () => t('Hoje'), go: () => setView('today') },
  claude: { where: () => t('Conexões › Claude'), go: () => claudeDialog() },
  meetings: { where: () => t('Conexões › Reuniões'), go: () => meetingsDialog() },
  artifacts: { where: () => t('Artefatos'), go: () => openArtifactsHome() },
  office: { where: () => t('Escritório'), go: () => setView('office') },
  skills: { where: () => t('Fábrica de skills'), go: () => setView('skills') },
  sessions: { where: () => t('Sessões dos agentes'), go: () => sessionsDialog() },
  button: { where: () => t('Assistente › Botão na tela'), go: () => aiDialog({ at: 'button' }) },
};
const items = () => news.newsFrom(changelog, getLang()).map(n => ({ ...n, key: n.id, place: n.go, ...(PLACES[n.go] || { where: () => n.version, go: null }) }));

// ---------- what was already tried (config.newsTried) ----------
const tried = () => new Set((S.config.newsTried && S.config.newsTried.done) || []);
function markTried(key) {
  const done = tried();
  done.add(key);
  S.config.newsTried = { done: [...done].slice(-40) };
  api.setConfig('newsTried', S.config.newsTried);
}
const allTried = list => list.every(i => tried().has(i.key));
// the month of the newest release announced
const monthName = list => new Date(list[0].date).toLocaleDateString(locale(), { month: 'long' });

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
  issues: cs => `<div class="ns-toast" style="--c:${cs[0].c}"><b><i class="ns-dot"></i>${esc(cs[0].name)} · ABC-12: Ready for Test</b>
      <span>${t('Estorno parcial no checkout')}</span><em>${t('Antes: {status}', { status: 'Code Review' })}</em></div>`,
  today: cs => `<div class="ns-board">${[t('Fazendo'), t('Revisão'), t('Teste')].map((name, i) => `<div><span class="ns-sec">${name}</span>${cs.slice(0, [1, 2, 1][i]).map(a => `<span class="ns-card" style="--c:${a.c}">${bar(85)}${bar(55)}</span>`).join('')}</div>`).join('')}</div>`,
  claude: cs => `<div class="ns-path"><code>~/${esc(slug(cs[0].name))}/api</code>${ARROW}</div>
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
  button: cs => `<div class="ns-quick"><div class="ns-toast" style="--c:${cs[0].c}"><em>“${t('Me lembra amanhã às nove de cobrar os testes')}”</em>
      <b>${t('Lembrete criado')}</b><span>${t('Cobrar os testes')}</span><em class="ns-row"><i class="ns-dot"></i>${esc(cs[0].name)}</em></div>
    <span class="ns-ball"><svg viewBox="2 6 60 56" aria-hidden="true"><path class="sun" d="M10 28a22 22 0 0 1 44 0z"/><rect x="2" y="33" width="60" height="7" rx="3.5"/><rect x="12" y="44" width="40" height="7" rx="3.5"/><rect x="22" y="55" width="20" height="7" rx="3.5"/></svg></span></div>`,
};

// ---------- the card in the sidebar ----------
export function renderNewsCard() {
  const el = $('#news-card');
  const list = items();
  el.hidden = !list.length || S.config.newsSeen === list[0].key || allTried(list);
  if (el.hidden) return;
  const done = tried();
  const left = list.filter(i => !done.has(i.key));
  el.innerHTML = `<button class="news-open" aria-haspopup="dialog">
      <span class="news-card-top">${ring(list.length - left.length, list.length, 30)}<span><span class="news-kicker">${t('Novidades de {month}', { month: monthName(list) })}</span>
      <b>${tn(left.length, '{n} coisa nova para experimentar', '{n} coisas novas para experimentar')}</b></span></span>
      <span class="news-next">${left.slice(0, 2).map(i => `<span><i class="ns-box"></i>${esc(i.title)}</span>`).join('')}</span>
    </button>
    <button class="news-x" title="${t('Dispensar')}" aria-label="${t('Dispensar')}">${CLOSE}</button>`;
  el.querySelector('.news-open').onclick = () => newsDialog();
  el.querySelector('.news-x').onclick = () => {
    S.config.newsSeen = list[0].key;
    api.setConfig('newsSeen', list[0].key);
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
  const list = items();
  if (isOpen || !list.length) return;
  isOpen = true;
  const card = $('#news-card');
  const counted = () => list.filter(i => tried().has(i.key)).length;
  const cs = clients();
  const done = tried();
  const first = list.find(i => !done.has(i.key)) || list[0];
  const box = document.createElement('div');
  box.className = 'dialog news-dialog';
  box.setAttribute('role', 'dialog');
  box.setAttribute('aria-labelledby', 'news-title');
  box.tabIndex = -1; // takes the focus (so Esc works) without drawing a ring on a button
  box.innerHTML = `<section class="news-side">
      <span class="news-kicker">${t('Novidades de {month}', { month: monthName(list) })}</span>
      <h2 id="news-title">${t('O que o Sunup faz agora')}</h2>
      <p class="news-lead">${t('O que chegou nas últimas versões. Marque cada uma indo até ela.')}</p>
      <div class="news-stage" aria-hidden="true"></div>
      <div class="news-progress"></div>
    </section>
    <section class="news-list">
      <header><button class="icon-btn news-min" title="${t('Minimizar')}" aria-label="${t('Minimizar')}">${MINUS}</button></header>
      <ul>${list.map((it, i) => `<li><button class="news-item" data-key="${it.key}" style="--i:${i}">
        <i class="ns-box"></i><span class="news-txt"><b>${esc(it.title)}</b><span>${esc(it.text)}</span></span>
        <span class="news-go">${it.go ? t('Experimentar') : t('Marcar como vista')}${ARROW}</span></button></li>`).join('')}</ul>
      <footer><a data-link="${CHANGELOG}">${t('Todas as mudanças')}</a></footer>
    </section>`;

  const stage = box.querySelector('.news-stage');
  let shown = '';
  const show = key => {
    if (key === shown) return;
    shown = key;
    box.querySelectorAll('.news-item').forEach(b => b.classList.toggle('on', b.dataset.key === key));
    const it = list.find(i => i.key === key);
    const picture = PICTURES[it.place] ? PICTURES[it.place](cs) : '';
    stage.innerHTML = `<div class="ns"><span class="ns-where">${it.place ? t('Onde fica') : t('Versão')} <b>${esc(it.where())}</b></span><div class="ns-body">${picture}<p class="ns-about">${esc(it.text)}</p></div></div>`;
  };
  const paint = () => {
    const now = tried();
    box.querySelectorAll('.news-item').forEach(b => b.classList.toggle('done', now.has(b.dataset.key)));
    const n = counted();
    box.querySelector('.news-progress').innerHTML = `${ring(n, list.length, 34)}<span>${n === list.length ? t('Tudo experimentado. Até as próximas novidades.') : tn(list.length - n, 'Falta {n}.', 'Faltam {n}.')}</span>`;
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
    if (!allTried(list)) renderNewsCard(); // the card it lands on already shows the new count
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
      if (it.go) await sleep(ms('--dur-4')); // let the tick and the ring be seen before leaving
    }
    if (it.go) minimize(it.go);
  });
  travel(box, card, true);
  box.focus({ preventScroll: true });
}
