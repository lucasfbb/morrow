// The panel beside the floating button: writing, waiting, the receipt, the question of which area,
// the errors, the voice download and the button's own menu. The main process says which one.
import { t, tn } from '../../core/i18n/index.js';
import { svg } from '../lib/icons.js';
import { quick } from './common.js';
import { downloadError, voiceSlow } from '../assistant/voice-text.js';
import { SIZE } from '../../core/quick-place.js';

const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
const ICON = {
  reminder: '<path d="M6 9a6 6 0 0 1 12 0c0 6 2 7 2 7H4s2-1 2-7M10 20a2 2 0 0 0 4 0"/>',
  note: '<path d="M6 3h8l4 4v14H6zM14 3v4h4M9 12h6M9 16h4"/>',
  task: '<rect x="4" y="4" width="16" height="16" rx="3"/>',
  done: '<path d="M5 12l5 5 9-10"/>',
  mic: '<path d="M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3zM5 11a7 7 0 0 0 14 0M12 18v3"/>',
  up: '<path d="M12 19V5M6 11l6-6 6 6"/>',
};
const ico = n => svg(ICON[n], 17);
const btn = (act, label, { main = false, value } = {}) => `<button class="q-btn${main ? ' main' : ''}" data-act="${act}"${value == null ? '' : ` data-value="${esc(value)}"`}>${label}</button>`;
const link = (act, label) => `<button class="q-link" data-act="${act}">${label}</button>`;
const said = v => (v.said ? `<div class="q-said">“${esc(v.said)}”</div>` : '');
const say = (title, text) => `<div class="q-text"><b>${title}</b>${text ? `<p>${text}</p>` : ''}</div>`;

// the assistant answers in plain text, with "- " lists
function prose(text) {
  let html = '', open = false;
  for (const line of String(text || '').split('\n').map(l => l.trim())) {
    const item = /^[-*•]\s+(.*)$/.exec(line);
    if (open && !item) { html += '</ul>'; open = false; }
    if (!line) continue;
    if (item && !open) { html += '<ul>'; open = true; }
    const body = esc((item ? item[1] : line).replace(/\*\*(.+?)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1'));
    html += item ? `<li>${body}</li>` : `<p>${body}</p>`;
  }
  return html + (open ? '</ul>' : '');
}
const dot = (name, color) => `<span class="q-dot"${color ? ` style="--c:${esc(color)}"` : ''}>${esc(name)}</span>`;
const receipt = (r, i, undone) => `<div class="q-act${undone ? ' undone' : ''}">${ico(r.kind)}<div>
  <b>${undone ? t('Desfeito') : esc(r.title)}</b>${undone ? `<span>${esc(r.text)}</span>` : `<button class="q-open" data-act="open" data-receipt="${i}" title="${t('Abrir no Sunup')}">${esc(r.text)}</button>`}
  <div class="q-meta">${dot(r.areaName, r.color)}${r.when ? `<span>${esc(r.when)}</span>` : ''}${r.repeat ? `<span>${esc(r.repeat)}</span>` : ''}</div>
  ${!undone && r.added && r.added.lines.length ? `<div class="q-add">${r.added.lines.map(l => `<span>+ ${esc(l)}</span>`).join('')}${r.added.more ? `<em>${tn(r.added.more, 'e mais {n} linha', 'e mais {n} linhas')}</em>` : ''}</div>` : ''}
</div></div>`;

let draft = ''; // survives closing the panel
const VIEWS = {
  write: v => {
    if (v.text != null) draft = v.text;
    return `<div class="q-in"><textarea rows="3" aria-label="${t('Seu pedido')}" placeholder="${t('O que você precisa?')}" spellcheck="true">${esc(draft)}</textarea>
      <button class="q-ib" data-act="mic" title="${t('Falar')}" aria-label="${t('Falar')}">${ico('mic')}</button><button class="q-ib go" data-act="send" title="${t('Enviar')}" aria-label="${t('Enviar')}">${ico('up')}</button></div>
      <div class="q-foot"><span>${t('Enter envia')}</span><span>${t('Segure o botão para falar')}</span></div>`;
  },
  listen: () => `<div class="q-foot only"><span>${t('Ouvindo. Clique no botão quando terminar.')}</span>${link('cancel', t('Cancelar'))}</div>`,
  think: v => `${said(v)}<div class="q-foot${v.said ? '' : ' only'}"><span>${esc(v.step)}</span>${link('cancel', t('Cancelar'))}</div>`,
  done: v => `${said(v)}${v.note ? `<div class="q-text">${prose(v.note)}</div>` : ''}${v.receipts.length ? `<div class="q-list">${v.receipts.map((r, i) => receipt(r, i, v.undone)).join('')}</div>` : ''}
    ${v.text ? `<div class="q-text">${prose(v.text)}</div>` : ''}
    ${v.read.length && !v.receipts.length ? `<div class="q-foot"><span class="q-read">${t('Tirado de:')} ${v.read.map((n, i) => `<button class="q-link" data-act="open" data-read="${i}">${esc(n)}</button>`).join(' ')}</span></div>` : ''}
    ${v.receipts.length && !v.undone ? `<div class="q-row">${btn('undo', t('Desfazer'))}${btn('open', t('Abrir no Sunup'))}</div>` : ''}`,
  ask: v => `${said(v)}${say(t('Isso é de qual cliente?'))}<div class="q-row">${v.areas.map(a => `<button class="q-btn" data-act="area" data-value="${esc(a.name)}">${dot(a.name, a.color)}</button>`).join('')}</div>
    <div class="q-foot"><span></span>${link('cancel', t('Deixa para lá'))}</div>`,
  error: v => {
    const more = { assistant: btn('assistant', t('Abrir o Assistente')), 'mic-settings': btn('mic-settings', t('Abrir as configurações')), write: btn('write', t('Escrever')) }[v.action] || '';
    return `${said(v)}<div class="q-text err"><b>${esc(v.title)}</b><p>${esc(v.text)}</p></div>
      ${v.receipts.length ? `<div class="q-text"><p>${t('Antes disso, isto já tinha sido feito:')}</p></div><div class="q-list">${v.receipts.map((r, i) => receipt(r, i)).join('')}</div>` : ''}
      <div class="q-row">${v.said ? btn('retry', t('Tentar de novo'), { main: true }) + btn('edit', t('Mudar o texto')) : ''}${v.receipts.length ? btn('undo', t('Desfazer')) : ''}${more}</div>`;
  },
  setup: v => {
    const [title, text, act, label] = {
      folder: [t('Escolha a pasta das suas notas'), t('O Sunup ainda não tem uma pasta aberta.'), 'app', t('Abrir o Sunup')],
      chatgpt: [t('Falta conectar o seu ChatGPT'), t('Quem entende os pedidos é o ChatGPT, com o seu plano. Conecte uma vez e pronto.'), 'assistant', t('Conectar')],
      areas: [t('Falta liberar uma área'), t('Escolha as áreas em que o botão pode ler e escrever. As outras ficam fechadas para ele.'), 'assistant', t('Escolher as áreas')],
    }[v.need];
    return `${say(title, text)}<div class="q-row">${btn(act, label, { main: true })}${btn('close', t('Agora não'))}</div>`;
  },
  voice: v => {
    if (v.downloading) {
      const d = v.downloading;
      if (d.preparing) return say(t('Preparando a voz neste computador'), t('Falta pouco, e só acontece desta vez.'));
      return `${say(t('Baixando a voz'), t('Pode continuar o que estava fazendo: eu aviso aqui.'))}<div class="q-bar" role="progressbar" aria-valuenow="${d.pct}" aria-valuemin="0" aria-valuemax="100" aria-label="${t('Baixando a voz')}"><i style="width:${d.pct}%"></i></div>
        <div class="q-foot"><span>${t('{done} de {total} MB', d)}</span>${link('cancel-download', t('Cancelar'))}</div>`;
    }
    if (v.model && v.slow) {
      return `${say(t('Pronto, já entendo a sua voz'), voiceSlow(v))}<div class="q-row">${v.model === 'full' ? btn('download', t('Trocar pelo menor, {mb} MB', { mb: v.sizes.small }), { main: true, value: 'small' }) : ''}${btn('close', t('Entendi'))}</div>`;
    }
    if (v.model) return say(t('Pronto, já entendo a sua voz'), t('Segure o botão, fale e solte.'));
    const small = v.best === 'small';
    const files = [btn('download', t('Baixar {mb} MB', { mb: v.sizes[v.best] }), { main: true, value: v.best }), small ? btn('download', t('Versão completa, {mb} MB', { mb: v.sizes.full }), { value: 'full' }) : btn('download', t('Versão menor, {mb} MB', { mb: v.sizes.small }), { value: 'small' })];
    return `${v.error ? `<div class="q-text err"><p>${esc(downloadError(v.error))}</p></div>` : ''}
      ${say(t('Para entender sua voz, preciso baixar um arquivo de {mb} MB, uma vez só.', { mb: v.sizes[v.best] }), t('Depois disso a sua fala vira texto aqui no computador, sem internet, e o áudio não sai dele.'))}
      <div class="q-row">${files.join('')}</div>
      <div class="q-foot"><span>${small ? t('Este é o tamanho certo para este computador. A completa acerta mais, mas é lenta sem uma placa de vídeo dedicada.') : t('A menor é para computadores mais simples e erra um pouco mais.')} ${t('É o Whisper, da OpenAI (licença MIT), baixado do Hugging Face.')}</span></div>`;
  },
  menu: v => `${v.min ? '' : `<label class="q-size"><span>${t('Tamanho')}</span><input type="range" min="${SIZE.min}" max="${SIZE.max}" step="2" value="${v.size}"></label>`}
    <div class="q-menu">${v.min ? `<button data-act="restore">${t('Trazer o botão de volta')}</button>` : `<button data-act="minimize">${t('Minimizar')}<small>${t('Vira um risquinho na borda da tela. Clique nele para voltar.')}</small></button>`}
      <button data-act="hide">${t('Desligar o botão')}<small>${t('Some de vez. Para voltar: ícone do Sunup perto do relógio, “Botão na tela”.')}</small></button>
      <button data-act="app">${t('Abrir o Sunup')}</button><button data-act="assistant">${t('Configurar o botão')}</button></div>`,
  hello: v => `${say(t('Este é o botão do Sunup'), t('Clique para escrever. Segure para falar e solte para enviar.'))}
    <div class="q-text"><p>${t('Arraste para qualquer lugar e puxe o cantinho para mudar o tamanho. O botão direito do mouse minimiza.')}</p></div>
    ${v.key ? `<div class="q-text"><p>${t('De qualquer programa, {key} abre a caixa de texto.', { key: `<kbd>${esc(v.key)}</kbd>` })}</p></div>` : ''}
    <div class="q-row">${btn('seen', t('Entendi'), { main: true })}</div>`,
};

const card = document.createElement('main');
card.className = 'q-card';
card.hidden = true;
card.tabIndex = -1;
document.body.append(card);
let view = null;
let anchor = 0;
function place() {
  if (!view) return;
  const pad = parseFloat(window.getComputedStyle(document.body).paddingTop);
  const h = card.offsetHeight;
  const y = Math.max(pad, Math.min(window.innerHeight - h - pad, anchor - h / 2));
  card.style.top = `${Math.round(y)}px`;
  quick.send('card', { y: Math.round(y), height: h });
}
new ResizeObserver(place).observe(card);

const nextFrames = fn => requestAnimationFrame(() => requestAnimationFrame(fn));
quick.on('view', v => {
  const box = card.querySelector('textarea');
  if (box) draft = box.value;
  const entering = !view;
  view = v;
  card.hidden = !v;
  if (!v) { card.innerHTML = ''; nextFrames(() => quick.send('cleared')); return; }
  anchor = v.anchor;
  card.className = `q-card v-${v.view}${entering ? ' enter' : ''}`;
  card.setAttribute('aria-live', 'polite');
  card.innerHTML = VIEWS[v.view](v);
  place();
  if (v.focus) focusFirst();
});
function focusFirst() {
  const el = card.querySelector('textarea') || card; // the card takes Esc and Tab goes on from it
  el.focus({ preventScroll: true });
  if (el.tagName === 'TEXTAREA') el.setSelectionRange(el.value.length, el.value.length);
}
window.addEventListener('focus', () => { if (view && view.focus && !card.contains(document.activeElement)) focusFirst(); });

function submit() {
  const text = card.querySelector('textarea').value.trim();
  if (!text) return;
  draft = '';
  card.querySelector('textarea').value = '';
  quick.send('send', text);
}
card.addEventListener('click', e => {
  const b = e.target.closest('[data-act]');
  if (!b) return;
  const { act, value, receipt: r, read } = b.dataset;
  if (act === 'send') submit();
  else if (act === 'open') quick.send('open', read != null ? { read: +read } : r != null ? { receipt: +r } : {});
  else quick.send(act, value);
});
document.addEventListener('keydown', e => {
  if (e.key === 'Escape') { e.preventDefault(); quick.send(view && ['think', 'listen'].includes(view.view) ? 'cancel' : 'close'); return; }
  if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.target.tagName === 'TEXTAREA') { e.preventDefault(); submit(); }
});
card.addEventListener('input', e => { if (e.target.type === 'range') quick.send('size', { size: +e.target.value }); });
card.addEventListener('change', e => { if (e.target.type === 'range') quick.send('size', { size: +e.target.value, done: true }); });
card.addEventListener('pointerenter', () => quick.send('hover', true));
card.addEventListener('pointerleave', () => quick.send('hover', false));
quick.send('ready', 'panel');
