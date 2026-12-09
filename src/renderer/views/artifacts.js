// Artifacts: pages, diagrams and images that Claude made, kept in the notes folder (usually
// <area>/Artefatos/). The gallery lists them for the current area; the viewer shows one inside Morrow.
// Pages run in a sandboxed frame served by morrow-art:// (src/main/artifacts.js): no access to Morrow or the disk.
import { t } from '../../core/i18n/index.js';
import { areaOf, areaPath, inArea } from '../areas/areas.js';
import { $, api, errMsg, esc, toast } from '../lib/dom.js';
import { svg } from '../lib/icons.js';
import { basename, dirname, relPath, samePath } from '../lib/paths.js';
import { S } from '../lib/state.js';

export const ICO_ARTIFACT = '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 8h18M7 6h.01M10 6h.01"/><path d="m9 13-2 2 2 2M15 13l2 2-2 2"/>';
const KIND_ICO = {
  html: ICO_ARTIFACT,
  svg: '<path d="M4 19 10 5l4 9 2-4 4 9z"/>',
  image: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="m21 17-5-5-9 8"/>',
  pdf: '<path d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8z"/><path d="M14 3v5h5M9 13h6M9 17h4"/>',
};
const KIND_NAME = { html: 'Página', svg: 'SVG', image: 'Imagem', pdf: 'PDF' };

// what the page remembers while the app is open
const A = { list: [], loaded: false, open: null, q: '', stamp: 0 };
// how the gallery is shown (order and grouping) is kept in the config; the filters only last while
// the app is open, so a forgotten filter never hides artifacts the next day
const NO_FILTER = { kind: '', folder: '', period: '', area: '' };
const F = { ...NO_FILTER };
const V = () => ({ sort: 'recent', group: false, ...(S.config.artView || {}), ...F });
function setV(patch) {
  const { sort, group } = V();
  const view = { sort, group };
  for (const [k, v] of Object.entries(patch)) { if (k in F) F[k] = v; else view[k] = v; }
  if (view.sort !== sort || view.group !== group) { S.config.artView = view; api.setConfig('artView', view); }
  renderArtifacts();
}
const SORTS = [
  ['recent', 'Mais recentes'], ['old', 'Mais antigos'], ['az', 'Título (A–Z)'], ['za', 'Título (Z–A)'],
  ['big', 'Maiores'], ['small', 'Menores'], ['folder', 'Pasta'], ['kind', 'Tipo'],
];
const PERIODS = [['', 'Qualquer data'], ['1', 'Hoje'], ['7', 'Últimos 7 dias'], ['30', 'Últimos 30 dias'], ['90', 'Últimos 90 dias']];
const NO_FOLDER = ':none'; // the value of "no folder" in the folder filter (':' can't be in a folder name)
const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' });
// thumbnails of pages, made by the main process (src/main/artifact-thumbs.js): path|mtime → data URL
const THUMBS = new Map();

// morrow-art://vault/<path inside the notes folder>
export function artifactUrl(p) {
  return 'morrow-art://vault/' + relPath(p).split(/[\\/]/).map(encodeURIComponent).join('/');
}
const kindOf = p => {
  const ext = (/\.[^.\\/]+$/.exec(p) || [''])[0].toLowerCase();
  return { '.html': 'html', '.htm': 'html', '.svg': 'svg', '.pdf': 'pdf', '.png': 'image', '.jpg': 'image', '.jpeg': 'image', '.gif': 'image', '.webp': 'image' }[ext] || null;
};
export const isArtifact = p => !!kindOf(p);
// a Markdown link from the notes folder: clicking it in a note opens the viewer
export const artifactLink = p => `[${basename(p).replace(/\.[^.]+$/, '')}](</${relPath(p).replace(/\\/g, '/')}>)`;

export async function loadArtifacts() {
  try { A.list = await api.artifacts(); } catch { A.list = []; }
  A.loaded = true;
}

export async function openArtifactsHome() {
  const { setView } = await import('./view.js');
  A.open = null;
  await loadArtifacts();
  if (S.view !== 'artifacts') setView('artifacts'); else renderArtifacts();
}

export async function openArtifact(p) {
  const { setView } = await import('./view.js');
  A.open = p;
  A.stamp = Date.now();
  if (S.view !== 'artifacts') setView('artifacts'); else renderArtifacts();
}

const when = ms => new Date(ms).toLocaleDateString(undefined, { day: '2-digit', month: 'short', year: 'numeric' });
const displayName = x => x.title || x.name;
const size = n => (n < 1024 ? n + ' B' : n < 1048576 ? Math.round(n / 1024) + ' KB' : (n / 1048576).toFixed(1).replace('.0', '') + ' MB');
const opt = (v, label, cur) => `<option value="${esc(v)}"${v === cur ? ' selected' : ''}>${esc(label)}</option>`;

function sorter(sort) {
  const byTitle = (a, b) => collator.compare(displayName(a), displayName(b));
  return {
    recent: (a, b) => b.mtime - a.mtime,
    old: (a, b) => a.mtime - b.mtime,
    az: byTitle,
    za: (a, b) => byTitle(b, a),
    big: (a, b) => b.size - a.size,
    small: (a, b) => a.size - b.size,
    // empty folder last, then by folder name, newest first inside it
    folder: (a, b) => (!a.folder - !b.folder) || collator.compare(a.folder || '', b.folder || '') || b.mtime - a.mtime,
    kind: (a, b) => collator.compare(a.kind, b.kind) || b.mtime - a.mtime,
  }[sort] || ((a, b) => b.mtime - a.mtime);
}

// the artifacts of the current area that pass the filters, in the chosen order
function filtered() {
  const v = V();
  const q = A.q.trim().toLowerCase();
  // "today" is the calendar day, not the last 24 hours
  const since = !v.period ? 0 : v.period === '1' ? new Date().setHours(0, 0, 0, 0) : Date.now() - Number(v.period) * 86400000;
  const inScope = A.list.filter(x => inArea(x.path) && (S.area || !v.area || x.area === v.area));
  // a folder chosen in another area doesn't apply here
  const folder = inScope.some(x => (v.folder === NO_FOLDER ? !x.folder : x.folder === v.folder)) ? v.folder : '';
  const list = inScope.filter(x =>
    (!v.kind || x.kind === v.kind)
    && (!folder || (folder === NO_FOLDER ? !x.folder : x.folder === folder))
    && (!since || x.mtime >= since)
    && (!q || `${x.name} ${x.title || ''} ${x.rel}`.toLowerCase().includes(q)));
  return { inScope, folder, list: list.sort(sorter(v.sort)) };
}

export function renderArtifacts() {
  const el = $('#artifacts');
  if (!el) return;
  if (!S.root) { el.innerHTML = ''; return; }
  if (A.open) return renderViewer(el);
  if (!A.loaded) { loadArtifacts().then(() => { if (S.view === 'artifacts' && !A.open) renderArtifacts(); }); }
  const v = V();
  const { inScope, folder, list } = filtered();
  const where = S.area ? S.area.name : t('todas as áreas');
  const folders = [...new Set(inScope.map(x => x.folder).filter(Boolean))].sort(collator.compare);
  const kinds = [...new Set(inScope.map(x => x.kind))];
  const hasNoFolder = inScope.some(x => !x.folder);
  const busy = v.kind || folder || v.period || (!S.area && v.area) || A.q.trim();
  el.innerHTML = `<div class="art-inner">
    <div class="art-head">
      <div><h2>${esc(t('Artefatos'))}</h2>
      <p>${esc(t('Páginas, diagramas e imagens que o Claude gerou, guardados junto das suas notas. Peça ao Claude para salvar um artefato no Morrow, ou adicione um arquivo.'))}</p></div>
      <button class="btn primary" id="art-add">${esc(t('Adicionar arquivo'))}</button>
    </div>
    <div class="art-tools">
      <input type="search" id="art-q" placeholder="${esc(t('Buscar artefato'))}" value="${esc(A.q)}">
      ${S.area ? '' : `<select id="art-area" title="${esc(t('Área'))}">${opt('', t('Todas as áreas'), v.area)}${S.areas.map(a => opt(a.folder, a.name, v.area)).join('')}</select>`}
      <select id="art-folder" title="${esc(t('Pasta ou task'))}">${opt('', t('Todas as pastas'), folder)}${folders.map(f => opt(f, f, folder)).join('')}${hasNoFolder && folders.length ? opt(NO_FOLDER, t('Sem pasta'), folder) : ''}</select>
      <select id="art-kind" title="${esc(t('Tipo'))}">${opt('', t('Todos os tipos'), v.kind)}${['html', 'svg', 'image', 'pdf'].filter(k => kinds.includes(k) || k === v.kind).map(k => opt(k, t(KIND_NAME[k]), v.kind)).join('')}</select>
      <select id="art-period" title="${esc(t('Data'))}">${PERIODS.map(([k, l]) => opt(k, t(l), v.period)).join('')}</select>
      ${busy ? `<button class="btn ghost" id="art-clear">${esc(t('Limpar filtros'))}</button>` : ''}
    </div>
    <div class="art-sub">
      <span class="art-count">${esc(t('{n} em {where}', { n: list.length, where }))}</span>
      <span class="art-gap"></span>
      <label class="art-group"><input type="checkbox" id="art-groupby"${v.group ? ' checked' : ''}> ${esc(t('Agrupar por pasta'))}</label>
      <select id="art-sort" title="${esc(t('Ordenar'))}">${SORTS.map(([k, l]) => opt(k, t(l), v.sort)).join('')}</select>
    </div>
    <div id="art-body"></div>
  </div>`;
  const body = el.querySelector('#art-body');
  seen.disconnect(); // the cards of the last draw are gone
  if (!list.length) {
    body.innerHTML = `<div class="art-empty">${esc(A.loaded ? (busy ? t('Nenhum artefato com esses filtros.') : t('Nenhum artefato ainda. Quando o Claude gerar uma página ou diagrama, peça: "salva esse artefato no Morrow".')) : t('Carregando…'))}</div>`;
  } else if (v.group) {
    // one section per folder: sorted by date they follow the list, otherwise by name; "no folder" last
    const groups = new Map();
    for (const x of list) { const k = x.folder || ''; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(x); }
    const byDate = v.sort === 'recent' || v.sort === 'old';
    const keys = [...groups.keys()].sort((a, b) => (!a - !b) || (byDate ? 0 : v.sort === 'za' ? collator.compare(b, a) : collator.compare(a, b)));
    for (const k of keys) {
      const items = groups.get(k);
      const sec = document.createElement('section');
      sec.className = 'art-sec';
      sec.innerHTML = `<h3><span></span><small>${items.length}</small></h3><div class="art-grid"></div>`;
      sec.querySelector('h3 span').textContent = k || t('Sem pasta');
      fillGrid(sec.querySelector('.art-grid'), items);
      body.appendChild(sec);
    }
  } else {
    const grid = document.createElement('div');
    grid.className = 'art-grid';
    fillGrid(grid, list);
    body.appendChild(grid);
  }
  el.querySelector('#art-q').oninput = e => { A.q = e.target.value; renderArtifacts(); const i = $('#art-q'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); };
  const on = (id, fn) => { const x = el.querySelector(id); if (x) x.onchange = fn; };
  on('#art-area', e => setV({ area: e.target.value, folder: '' }));
  on('#art-folder', e => setV({ folder: e.target.value }));
  on('#art-kind', e => setV({ kind: e.target.value }));
  on('#art-period', e => setV({ period: e.target.value }));
  on('#art-sort', e => setV({ sort: e.target.value }));
  on('#art-groupby', e => setV({ group: e.target.checked }));
  const clear = el.querySelector('#art-clear');
  if (clear) clear.onclick = () => { A.q = ''; setV(NO_FILTER); };
  el.querySelector('#art-add').onclick = addFiles;
}

function fillGrid(grid, items) {
  for (const x of items) {
    const card = document.createElement('button');
    card.className = 'art-card';
    card.dataset.path = x.path;
    const a = areaOf(x.path);
    if (a) card.style.setProperty('--c', a.color);
    const thumb = x.kind === 'image' || x.kind === 'svg'
      ? `<img loading="lazy" alt="" src="${esc(artifactUrl(x.path))}">`
      : `<span class="art-ico">${svg(KIND_ICO[x.kind], 30)}</span>`;
    const bits = [t(KIND_NAME[x.kind]), x.folder, when(x.mtime), size(x.size)].filter(Boolean);
    card.innerHTML = `<span class="art-thumb k-${x.kind}">${thumb}</span>
      <span class="art-meta"><b></b><small>${bits.map(esc).join(' · ')}${a && !S.area ? ` · <i>${esc(a.name)}</i>` : ''}</small></span>`;
    card.querySelector('b').textContent = displayName(x);
    card.title = x.rel;
    grid.appendChild(card);
    if (x.kind === 'html') wantThumb(card, x);
  }
}

// a page's picture: from the cache at once, or asked for when its card scrolls into view
const thumbKey = x => `${x.path}|${x.mtime}`;
function showThumb(card, url) {
  const box = card.querySelector('.art-thumb');
  if (!box || !url) return;
  box.classList.add('has-pic');
  box.innerHTML = `<img alt="" src="${url}">`;
}
const seen = new IntersectionObserver(entries => {
  for (const e of entries) {
    if (!e.isIntersecting) continue;
    seen.unobserve(e.target);
    const x = A.list.find(y => y.path === e.target.dataset.path);
    if (!x) continue;
    const k = thumbKey(x);
    e.target.querySelector('.art-thumb')?.classList.add('loading');
    api.artifactThumb(x.path).then(url => {
      THUMBS.set(k, url || '');
      // the card may have been redrawn meanwhile: find the one on screen now
      const now = document.querySelector(`#artifacts .art-card[data-path="${CSS.escape(x.path)}"]`);
      if (now) { now.querySelector('.art-thumb')?.classList.remove('loading'); showThumb(now, url); }
    }).catch(() => THUMBS.set(k, ''));
  }
}, { rootMargin: '200px' });
function wantThumb(card, x) {
  const k = thumbKey(x);
  if (THUMBS.has(k)) showThumb(card, THUMBS.get(k));
  else seen.observe(card);
}

function renderViewer(el) {
  const p = A.open;
  const kind = kindOf(p);
  const x = A.list.find(y => samePath(y.path, p));
  const name = x ? displayName(x) : basename(p).replace(/\.[^.]+$/, '');
  const url = `${artifactUrl(p)}?v=${A.stamp}`;
  // pages and PDFs in a frame; a page gets a sandbox (scripts yes, Morrow and the disk no)
  const body = kind === 'html'
    ? `<iframe class="art-frame" sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads" referrerpolicy="no-referrer" src="${esc(url)}"></iframe>`
    : kind === 'pdf'
      ? `<iframe class="art-frame" src="${esc(url)}"></iframe>`
      : `<div class="art-pic"><img alt="" src="${esc(url)}"></div>`;
  el.innerHTML = `<div class="art-view">
    <div class="art-bar">
      <button class="btn" id="art-back">← ${esc(t('Artefatos'))}</button>
      <b class="art-title"></b><small class="art-path"></small>
      <span class="art-acts">
        <button class="btn" id="art-reload" title="${esc(t('Recarregar'))}">${esc(t('Recarregar'))}</button>
        <button class="btn" id="art-out">${esc(t('Abrir no navegador'))}</button>
        <button class="btn" id="art-reveal">${esc(t('Mostrar no Explorer'))}</button>
      </span>
    </div>
    ${body}
  </div>`;
  el.querySelector('.art-title').textContent = name;
  el.querySelector('.art-path').textContent = relPath(dirname(p));
  el.querySelector('#art-back').onclick = () => { A.open = null; renderArtifacts(); };
  el.querySelector('#art-reload').onclick = () => { A.stamp = Date.now(); renderArtifacts(); };
  el.querySelector('#art-out').onclick = () => api.openPath(p).catch(err => toast(errMsg(err)));
  el.querySelector('#art-reveal').onclick = () => api.reveal(p);
}

async function addFiles() {
  // into the current area's Artefatos folder, or Artefatos at the top when no area is chosen
  const dir = (S.area ? areaPath(S.area) : S.root.replace(/[\\/]+$/, '')) + '\\Artefatos';
  try {
    const added = await api.addArtifacts(dir);
    if (!added.length) return;
    await loadArtifacts();
    toast(added.length === 1 ? t('Artefato adicionado') : t('{n} artefatos adicionados', { n: added.length }));
    if (added.length === 1) openArtifact(added[0]); else renderArtifacts();
  } catch (err) { toast(errMsg(err)); }
}

$('#artifacts').addEventListener('click', e => {
  const card = e.target.closest('.art-card');
  if (card) openArtifact(card.dataset.path);
});
$('#artifacts').addEventListener('contextmenu', async e => {
  const card = e.target.closest('.art-card');
  if (!card) return;
  e.preventDefault();
  const p = card.dataset.path;
  const a = await api.contextMenu([
    { id: 'open', label: t('Abrir') },
    { id: 'out', label: t('Abrir no navegador') },
    { id: 'link', label: t('Copiar link para nota') },
    '-',
    { id: 'reveal', label: t('Mostrar no Explorer') },
  ]);
  if (a === 'open') openArtifact(p);
  if (a === 'out') api.openPath(p).catch(err => toast(errMsg(err)));
  if (a === 'reveal') api.reveal(p);
  if (a === 'link') {
    navigator.clipboard.writeText(artifactLink(p));
    toast(t('Link copiado'));
  }
});

// files changed on disk (Claude saved or rewrote an artifact): refresh the list and the open page
api.onFsChanged(async (files, structural) => {
  const touched = files.some(isArtifact);
  if (!touched && !structural) return;
  await loadArtifacts();
  if (S.view !== 'artifacts') return;
  if (A.open && !A.list.some(x => samePath(x.path, A.open))) { A.open = null; renderArtifacts(); return; }
  if (A.open && files.some(f => samePath(f, A.open))) { A.stamp = Date.now(); renderArtifacts(); return; }
  if (!A.open) renderArtifacts();
});
