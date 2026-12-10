// The issues of an area on the Today screen as a board: one column per phase, a story with its
// subtasks in one card, and what has not moved for two weeks in a closed drawer.
import core from '../../core/reminders/parse.js';
import phases from '../../core/board-phases.js';
import { t, tn, tv } from '../../core/i18n/index.js';
import { fmtDue, issueLogo, prsOfIssue } from '../connections/issues.js';
import { esc } from '../lib/dom.js';
import { icoNote } from '../lib/icons.js';
import { ago } from './today.js';

const LABEL = { todo: () => t('Na fila'), doing: () => t('Fazendo'), review: () => t('Revisão'), test: () => t('Teste'), release: () => t('Publicar') };
const SHOWN = 4;

const statusOf = i => (i.service === 'github' ? tv(i.status) : i.status) || '';
const keyLink = i => `<a class="iss-key" data-act="iss-open" title="${t('Abrir no {service}', { service: esc(i.serviceName) })}">${esc(i.key)}</a>`;

function subRow(i) {
  return `<div class="tb-sub" data-issue="${esc(i.conn)}|${esc(i.key)}">${keyLink(i)} <span>${esc(i.title)}</span> <span class="iss-st ${esc(i.stage)}">${esc(statusOf(i))}</span></div>`;
}

function card(c, { id, open }) {
  const g = c.group;
  const head = g.head;
  const parent = g.parent || {};
  const lead = c.lead;
  // the story is not yours: the card is still the story, and the link opens it
  const attrs = head ? `data-issue="${esc(head.conn)}|${esc(head.key)}"` : `data-iss-url="${esc(parent.url || '')}"`;
  const key = head ? keyLink(head) : `<a class="iss-key" data-act="iss-parent-open" title="${t('Abrir no {service}', { service: esc(lead.serviceName) })}">${esc(parent.key || g.key)}</a>`;
  const title = head ? head.title : parent.title || '';
  const today = core.ymd(new Date());
  const due = lead.due ? (lead.due < today ? t('venceu {date}', { date: fmtDue(lead.due) }) : lead.due === today ? t('vence hoje') : t('prazo {date}', { date: fmtDue(lead.due) })) : '';
  const late = lead.due && lead.due <= today;
  const prs = head ? prsOfIssue(head) : [];
  const meta = [
    `<span class="iss-st ${c.blocked ? 'blocked' : esc(lead.stage)}">${esc(statusOf(lead) || '—')}</span>`,
    due && `<span class="iss-due">${esc(due)}</span>`,
    prs.length && `<span>PR ${esc(prs.map(p => tv(p.status)).join(', '))}</span>`,
    c.updated && `<span>${esc(ago(c.updated))}</span>`,
  ].filter(Boolean).join('');
  const subKey = `${id}|sub|${g.key}`;
  const opened = open.has(subKey);
  const subs = g.children.length
    ? `<button class="tb-toggle" data-more="${esc(subKey)}" aria-expanded="${opened}">${tn(g.children.length, '{n} subtarefa sua', '{n} subtarefas suas')} ${opened ? '▴' : '▾'}${g.total ? ` <em>${g.done}/${g.total}</em>` : ''}</button>${opened ? g.children.map(subRow).join('') : ''}`
    : '';
  const note = head ? `<button class="icon-btn" data-act="iss-note" title="${head.note ? t('Abrir a nota “Onde parei”') : t('Criar a nota “Onde parei” desta issue')}">${icoNote}</button>` : '';
  return `<div class="tb-card${late ? ' late' : ''}${c.blocked ? ' blocked' : ''}" ${attrs}>
    <div class="tb-top"><img class="iss-logo" src="${issueLogo(lead.service)}" alt="" title="${esc(lead.serviceName)}">${key}${note}</div>
    <div class="tb-title" title="${esc(title)}">${esc(title)}</div>
    <div class="tb-meta">${meta}</div>${subs}
  </div>`;
}

// id: the area (key of what is open); open: the set of opened lists, shared with the Today screen
export function issueBoard(groups, { id, open }) {
  const cards = phases.boardCards(groups, core.ymd(new Date()), Date.now());
  const live = cards.filter(c => !c.parked);
  const parked = cards.filter(c => c.parked);
  const column = phase => {
    const list = live.filter(c => c.phase === phase);
    const key = `${id}|col|${phase}`;
    const all = open.has(key);
    const more = list.length > SHOWN ? `<p class="more-line"><a data-more="${esc(key)}">${all ? t('mostrar menos') : t('e mais {n}', { n: list.length - SHOWN })}</a></p>` : '';
    return `<section class="tb-col${list.length ? '' : ' none-here'}" aria-label="${LABEL[phase]()}"><h4><span>${LABEL[phase]()}</span><em>${list.length}</em></h4>${(all ? list : list.slice(0, SHOWN)).map(c => card(c, { id, open })).join('')}${more}</section>`;
  };
  const key = `${id}|parked`;
  const drawer = parked.length
    ? `<div class="tb-parked"><button class="tb-toggle" data-more="${esc(key)}" aria-expanded="${open.has(key)}">${open.has(key) ? '▾' : '▸'} ${tn(parked.length, '{n} parada há mais de 14 dias', '{n} paradas há mais de 14 dias')}</button>${open.has(key) ? `<div class="tb-grid">${parked.map(c => card(c, { id, open })).join('')}</div>` : ''}</div>`
    : '';
  return `<div class="tb">${phases.PHASES.map(column).join('')}</div>${drawer}`;
}
