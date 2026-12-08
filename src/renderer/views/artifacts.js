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

export function renderArtifacts() {
  const el = $('#artifacts');
  if (!el) return;
  if (!S.root) { el.innerHTML = ''; return; }
  if (A.open) return renderViewer(el);
  if (!A.loaded) { loadArtifacts().then(() => { if (S.view === 'artifacts' && !A.open) renderArtifacts(); }); }
  const q = A.q.trim().toLowerCase();
  const list = A.list.filter(x => inArea(x.path) && (!q || `${x.name} ${x.title || ''} ${x.rel}`.toLowerCase().includes(q)));
  const where = S.area ? S.area.name : t('todas as áreas');
  el.innerHTML = `<div class="art-inner">
    <div class="art-head">
      <div><h2>${esc(t('Artefatos'))}</h2>
      <p>${esc(t('Páginas, diagramas e imagens que o Claude gerou, guardados junto das suas notas. Peça ao Claude para salvar um artefato no Morrow, ou adicione um arquivo.'))}</p></div>
      <button class="btn primary" id="art-add">${esc(t('Adicionar arquivo'))}</button>
    </div>
    <div class="art-tools"><input type="search" id="art-q" placeholder="${esc(t('Buscar artefato'))}" value="${esc(A.q)}"><span>${esc(t('{n} em {where}', { n: list.length, where }))}</span></div>
    <div class="art-grid" id="art-grid"></div>
  </div>`;
  const grid = el.querySelector('#art-grid');
  if (!list.length) {
    grid.outerHTML = `<div class="art-empty">${esc(A.loaded ? (q ? t('Nenhum artefato com esse nome.') : t('Nenhum artefato ainda. Quando o Claude gerar uma página ou diagrama, peça: "salva esse artefato no Morrow".')) : t('Carregando…'))}</div>`;
  } else {
    for (const x of list) {
      const card = document.createElement('button');
      card.className = 'art-card';
      card.dataset.path = x.path;
      const a = areaOf(x.path);
      if (a) card.style.setProperty('--c', a.color);
      const thumb = x.kind === 'image' || x.kind === 'svg'
        ? `<img loading="lazy" alt="" src="${esc(artifactUrl(x.path))}">`
        : `<span class="art-ico">${svg(KIND_ICO[x.kind], 30)}</span>`;
      card.innerHTML = `<span class="art-thumb k-${x.kind}">${thumb}</span>
        <span class="art-meta"><b></b><small>${esc(t(KIND_NAME[x.kind]))} · ${esc(when(x.mtime))}${a && !S.area ? ` · <i>${esc(a.name)}</i>` : ''}</small></span>`;
      card.querySelector('b').textContent = displayName(x);
      card.title = x.rel;
      grid.appendChild(card);
    }
  }
  el.querySelector('#art-q').oninput = e => { A.q = e.target.value; renderArtifacts(); const i = $('#art-q'); i.focus(); i.setSelectionRange(i.value.length, i.value.length); };
  el.querySelector('#art-add').onclick = addFiles;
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
