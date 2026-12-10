// "What's new": a card at the foot of the sidebar that grows into a window in the middle of the
// screen, and shrinks back into the card. When a release has something worth announcing, change the
// cards below and the id: the sidebar card shows again until the person closes it.
import { t } from '../../core/i18n/index.js';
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

// ---------- the pictures: small mock screens drawn with the theme's own colours ----------
const line = (w, extra = '') => `<i class="nl ${extra}" style="width:${w}%"></i>`;
const row = (w, box) => `<div class="nr">${box}${line(w)}</div>`;
const ART = {
  wall: () => `<div class="nm nm-wall">${['on', '', ''].map((on, i) => `<div class="nm-lane ${on} c${i}"><b></b>${line(80)}${line(60)}${line(70)}${line(45)}</div>`).join('')}</div>`,
  artifacts: () => `<div class="nm nm-grid">${[0, 1, 2, 3, 4, 5].map(i => `<div class="nm-tile c${i % 3}"><b></b>${line(70)}</div>`).join('')}</div>`,
  meetings: () => `<div class="nm">${[1, 1, 0, 0].map((done, i) => row([70, 55, 82, 62][i], `<b class="nm-check ${done ? 'on' : ''}"></b>`)).join('')}</div>`,
  office: () => `<div class="nm nm-grid nm-desks">${[0, 1, 2, 3, 4, 5].map(i => `<div class="nm-desk c${i % 3}"><b></b><i></i></div>`).join('')}</div>`,
  skills: () => `<div class="nm"><code>SKILL.md</code>${line(52, 'hi')}${line(86)}${line(74)}${line(40, 'ok')}${line(66)}</div>`,
  sessions: () => `<div class="nm">${[0, 1, 2].map(i => `<div class="nr"><b class="nm-dot c${i}"></b>${line([58, 70, 46][i])}<span class="nm-chip c${i}"></span></div>`).join('')}</div>`,
};

// wide: the card takes two columns
const cards = () => [
  { art: 'wall', wide: true, title: t('Parede entre clientes'), text: t('Cada conversa do Claude só vê o cliente da pasta em que foi aberta'), cta: t('Ligar a parede'), go: () => claudeDialog() },
  { art: 'artifacts', title: t('Artefatos'), text: t('Páginas e diagramas do Claude, guardados por cliente'), cta: t('Ver artefatos'), go: () => openArtifactsHome() },
  { art: 'meetings', title: t('Reuniões'), text: t('Só os seus próximos passos viram tarefa'), cta: t('Abrir reuniões'), go: () => meetingsDialog() },
  { art: 'office', title: t('Escritório'), text: t('Os seus agentes trabalhando, ao vivo'), cta: t('Abrir o Escritório'), go: () => setView('office') },
  { art: 'skills', title: t('Fábrica de skills'), text: t('Skills novas para o Claude Code e o Codex'), cta: t('Criar uma skill'), go: () => setView('skills') },
  { art: 'sessions', wide: true, title: t('Sessões dos agentes'), text: t('O que cada conversa está fazendo, e qual espera por você'), cta: t('Ver as sessões'), go: () => sessionsDialog() },
];

// ---------- the card in the sidebar ----------
export function renderNewsCard() {
  const el = $('#news-card');
  el.hidden = S.config.newsSeen === NEWS_ID;
  if (el.hidden || el.firstChild) return;
  el.innerHTML = `<button class="news-open" aria-haspopup="dialog">
      <span class="news-glyph" aria-hidden="true"><i></i><i></i><i></i><i></i></span>
      <b>${t('Novidades no Morrow')}</b><span>${t('Veja o que ele faz agora')}</span>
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
  const list = cards();
  const box = document.createElement('div');
  box.className = 'dialog news-dialog';
  box.setAttribute('role', 'dialog');
  box.tabIndex = -1; // takes the focus (so Esc works) without drawing a ring on a button
  box.setAttribute('aria-label', t('O que há de novo no Morrow'));
  box.innerHTML = `<header class="news-head">
      <div><h2>${t('O que há de novo no Morrow')}</h2>
      <p>${t('Das reuniões ao que o Claude fez, tudo separado por cliente.')} <a data-link="${CHANGELOG}">${t('Todas as mudanças')}</a></p></div>
      <button class="icon-btn news-min" title="${t('Minimizar')}" aria-label="${t('Minimizar')}">${MINUS}</button>
    </header>
    <div class="dialog-body news-grid">${list.map((c, i) => `
      <button class="news-item${c.wide ? ' wide' : ''}" data-i="${i}" style="--i:${i}">
        <span class="news-art" aria-hidden="true">${ART[c.art]()}</span>
        <span class="news-txt"><b>${esc(c.title)}</b><span>${esc(c.text)}</span><em>${esc(c.cta)}</em></span>
      </button>`).join('')}
    </div>`;

  let leaving = false;
  const close = overlay(box, () => {
    isOpen = false;
    card.getAnimations().forEach(a => a.cancel());
  }, { dismiss: () => minimize() });

  // back into the card, then do what was asked
  async function minimize(then) {
    if (leaving) return;
    leaving = true;
    const ov = $('#overlay');
    box.getAnimations().forEach(a => a.cancel());
    const fade = ov.animate([{ backgroundColor: getComputedStyle(ov).backgroundColor }, { backgroundColor: 'transparent' }], { duration: ms('--dur-spring-out'), fill: 'forwards' });
    await travel(box, card, false);
    if (box.isConnected) close(); // unless another dialog has already taken its place
    fade.cancel();
    if (then) then();
  }

  box.addEventListener('click', e => {
    const a = e.target.closest('[data-link]');
    if (a) { api.openLink(a.dataset.link); return; }
    if (e.target.closest('.news-min')) { minimize(); return; }
    const item = e.target.closest('.news-item');
    if (item) minimize(list[Number(item.dataset.i)].go);
  });
  travel(box, card, true);
  box.focus({ preventScroll: true });
}
