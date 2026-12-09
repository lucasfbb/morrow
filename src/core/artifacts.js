'use strict';
// Artifacts: pages, diagrams and images that Claude (or anyone) made, kept in the notes folder next
// to the notes, by default in <area>/Artefatos/. Morrow shows them in its own viewer.
// No Electron: used by the main process (src/main) and by the MCP server (src/mcp).
const path = require('path');
const fs = require('fs');
const fsp = fs.promises;
const { collectFiles, areaOfFile } = require('./vault-files');

// folder name is a data path inside the notes folder: the same in every language
const ARTIFACTS_DIR = 'Artefatos';

const KINDS = {
  '.html': 'html', '.htm': 'html',
  '.svg': 'svg',
  '.png': 'image', '.jpg': 'image', '.jpeg': 'image', '.gif': 'image', '.webp': 'image',
  '.pdf': 'pdf',
};
const MIME = {
  '.html': 'text/html; charset=utf-8', '.htm': 'text/html; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.gif': 'image/gif', '.webp': 'image/webp', '.pdf': 'application/pdf',
  '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.json': 'application/json',
  '.woff': 'font/woff', '.woff2': 'font/woff2', '.ttf': 'font/ttf', '.otf': 'font/otf', '.ico': 'image/x-icon',
  '.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.txt': 'text/plain; charset=utf-8', '.csv': 'text/csv; charset=utf-8',
};
const kindOf = p => KINDS[path.extname(String(p)).toLowerCase()] || null;
const isArtifactPath = p => !!kindOf(p);
const mimeOf = p => MIME[path.extname(String(p)).toLowerCase()] || 'application/octet-stream';
// a file type the artifact protocol may hand out (pages and what they load next to them)
const MIME_KNOWN = p => Object.prototype.hasOwnProperty.call(MIME, path.extname(String(p)).toLowerCase());

// the <title> of a page, or the <title> of an SVG; null when there is none
function titleOf(text) {
  const m = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(String(text || '').slice(0, 20000));
  if (!m) return null;
  const s = m[1].replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim();
  return s || null;
}

// the folder an artifact is grouped in, inside its area: Artefatos/TSF-123/x.html → 'TSF-123',
// Artefatos/x.html → '' (none), Issues/diagram.svg → 'Issues'
function folderOf(dirInArea) {
  const parts = String(dirInArea || '').split(/[\\/]+/).filter(s => s && s !== '.');
  if (parts[0] === ARTIFACTS_DIR) parts.shift();
  return parts.join('/');
}

// every artifact in the notes folder, newest first: { path, rel, name, ext, kind, area, folder, size, mtime, title }
async function listArtifacts(root, areas = []) {
  if (!root) return [];
  const files = (await collectFiles(root, [], false)).filter(isArtifactPath);
  const out = [];
  for (const file of files) {
    let st;
    try { st = await fsp.stat(file); } catch { continue; }
    const ext = path.extname(file).toLowerCase();
    const kind = KINDS[ext];
    let title = null;
    if (kind === 'html' || kind === 'svg') {
      try {
        const fh = await fsp.open(file, 'r');
        try { const buf = Buffer.alloc(20000); const { bytesRead } = await fh.read(buf, 0, buf.length, 0); title = titleOf(buf.toString('utf8', 0, bytesRead)); } finally { await fh.close(); }
      } catch { /* unreadable: no title */ }
    }
    const area = areaOfFile(root, areas, file);
    out.push({
      path: file,
      rel: path.relative(root, file).split(path.sep).join('/'),
      name: path.basename(file, path.extname(file)),
      ext, kind, size: st.size, mtime: st.mtimeMs,
      area: area ? area.folder : null,
      folder: folderOf(path.relative(area ? path.join(root, area.folder) : root, path.dirname(file))),
      title,
    });
  }
  return out.sort((a, b) => b.mtime - a.mtime);
}

// Content-Security-Policy for an artifact shown in Morrow. The page runs in a sandboxed frame with no
// access to Morrow or to the disk (only files next to it, through the artifact protocol); it may load
// libraries and fonts from the web, as it would in the browser.
const ARTIFACT_CSP = [
  "default-src 'self' morrow-art: data: blob: https:",
  "script-src 'self' morrow-art: 'unsafe-inline' 'unsafe-eval' data: blob: https:",
  "style-src 'self' morrow-art: 'unsafe-inline' data: https:",
  "img-src 'self' morrow-art: data: blob: https: http:",
  "font-src 'self' morrow-art: data: https:",
  "media-src 'self' morrow-art: data: blob: https:",
  "connect-src 'self' https: data: blob:",
  "frame-src 'self' morrow-art: https: data: blob:",
  "form-action 'none'",
  "base-uri 'self'",
].join('; ');
// added to pages: the same sandbox the viewer's frame has, so a page opened on its own (the
// thumbnail window) gets an opaque origin too. Not for PDFs: Chromium's PDF viewer won't run in one.
const PAGE_SANDBOX = 'sandbox allow-scripts allow-popups allow-popups-to-escape-sandbox allow-modals allow-downloads';
const cspFor = p => (['html', 'svg'].includes(kindOf(p)) ? `${ARTIFACT_CSP}; ${PAGE_SANDBOX}` : ARTIFACT_CSP);

module.exports = { cspFor, ARTIFACTS_DIR, KINDS, kindOf, isArtifactPath, mimeOf, MIME_KNOWN, titleOf, folderOf, listArtifacts, ARTIFACT_CSP };
