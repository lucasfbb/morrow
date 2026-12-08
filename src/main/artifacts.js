'use strict';
// Artifacts (src/core/artifacts.js): the list, adding files, and the morrow-art:// protocol that
// serves them to the viewer. An artifact page runs in a sandboxed frame: it can't reach Morrow,
// Node or the disk, and the protocol only hands out files that aren't notes, from inside the notes folder.
const { app, protocol, dialog, ipcMain } = require('electron');
const fs = require('fs');
const fsp = fs.promises;
const path = require('path');
const { ctx } = require('./context');
const { t } = require('../core/i18n');
const { ARTIFACTS_DIR, KINDS, MIME_KNOWN, mimeOf, listArtifacts, ARTIFACT_CSP } = require('../core/artifacts');
const { isHidden, isInside, isNotePath, uniquePath } = require('../core/vault-files');

const SCHEME = 'morrow-art';
// before the app is ready: a standard, secure scheme, so relative links inside a page work
protocol.registerSchemesAsPrivileged([{ scheme: SCHEME, privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true } }]);

const notFound = () => new Response('Not found', { status: 404, headers: { 'Content-Type': 'text/plain' } });

async function serve(request) {
  const root = ctx.root;
  if (!root) return notFound();
  let rel;
  try { rel = decodeURIComponent(new URL(request.url).pathname).replace(/^\/+/, ''); } catch { return notFound(); }
  const abs = path.resolve(root, rel);
  // only inside the notes folder, never hidden folders (.morrow…), never notes, only known file types
  if (!isInside(abs, root) || abs === path.resolve(root)) return notFound();
  if (path.relative(root, abs).split(path.sep).some(isHidden)) return notFound();
  if (isNotePath(abs) || !MIME_KNOWN(abs)) return notFound();
  let real;
  try { real = await fsp.realpath(abs); } catch { return notFound(); }
  let realRoot = root;
  try { realRoot = await fsp.realpath(root); } catch { /* keep */ }
  if (!isInside(real, realRoot)) return notFound(); // a link that points outside the folder
  let body;
  try { body = await fsp.readFile(real); } catch { return notFound(); }
  return new Response(body, {
    status: 200,
    headers: {
      'Content-Type': mimeOf(real),
      'Content-Security-Policy': ARTIFACT_CSP,
      'X-Content-Type-Options': 'nosniff',
      'Cache-Control': 'no-store',
    },
  });
}

app.whenReady().then(() => protocol.handle(SCHEME, serve));

ipcMain.handle('artifacts:list', () => listArtifacts(ctx.root, ctx.areas || []));

// "Add artifact": pick files and copy them into <dir> (an area's Artefatos folder by default)
ipcMain.handle('artifacts:add', async (e, dir) => {
  if (!ctx.root) return [];
  const target = path.resolve(dir || path.join(ctx.root, ARTIFACTS_DIR));
  if (!isInside(target, ctx.root)) throw new Error(t('Pasta fora das notas'));
  const exts = Object.keys(KINDS).map(x => x.slice(1));
  const r = await dialog.showOpenDialog(ctx.win, {
    title: t('Adicionar artefato'),
    properties: ['openFile', 'multiSelections'],
    filters: [{ name: t('Artefatos (páginas, SVG, imagens, PDF)'), extensions: exts }],
  });
  if (r.canceled || !r.filePaths.length) return [];
  await fsp.mkdir(target, { recursive: true });
  const out = [];
  for (const src of r.filePaths) {
    const ext = path.extname(src);
    if (!KINDS[ext.toLowerCase()]) continue;
    const dest = uniquePath(target, path.basename(src, ext), ext);
    await fsp.copyFile(src, dest);
    out.push(dest);
  }
  return out;
});

module.exports = { SCHEME };
