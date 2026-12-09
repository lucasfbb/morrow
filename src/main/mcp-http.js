'use strict';
// The MCP server for Claude Code, served by this running app over HTTP (dist/mcp-http.js, from
// src/mcp/http.js): one server for every Claude session instead of one Morrow process per session.
// Listens on 127.0.0.1 only, with a random token that only Claude Code's registration knows.
// The port and token stay in <userData>/mcp-http.json so the registration keeps working across restarts.
const { app } = require('electron');
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { ctx, ROOT } = require('./context');

const PREFERRED_PORT = 47391;
const file = () => path.join(app.getPath('userData'), 'mcp-http.json');

function readState() {
  try {
    const s = JSON.parse(fs.readFileSync(file(), 'utf8'));
    if (s && /^[a-f0-9]{64}$/.test(s.token) && Number.isInteger(s.port)) return s;
  } catch { /* first start */ }
  return { port: PREFERRED_PORT, token: crypto.randomBytes(32).toString('hex') };
}
function writeState(s) {
  try { fs.writeFileSync(file(), JSON.stringify({ port: s.port, token: s.token }, null, 2), { mode: 0o600 }); } catch (e) { console.error('mcp-http state', e); }
}

let current = null; // { port, token, close }
let starting = null;

// starts once; resolves to { port, token } or null when the server could not start
function startMcpHttp() {
  if (starting) return starting;
  starting = (async () => {
    const { startHttpServer } = require(path.join(ROOT, 'dist', 'mcp-http.js'));
    const s = readState();
    const opts = { root: () => ctx.root, dataDir: app.getPath('userData'), token: s.token, onError: e => console.error('mcp-http', e) };
    let srv;
    try { srv = await startHttpServer({ ...opts, port: s.port }); } catch (e) {
      // the saved port is taken (or blocked by Windows): another one, and Claude Code gets registered again
      if (!['EADDRINUSE', 'EACCES'].includes(e.code)) throw e;
      srv = await startHttpServer({ ...opts, port: 0 });
    }
    current = { port: srv.port, token: s.token, close: srv.close };
    if (srv.port !== s.port || !fs.existsSync(file())) writeState(current);
    return { port: current.port, token: current.token };
  })().catch(e => { console.error('mcp-http start', e); return null; });
  return starting;
}

const mcpHttp = () => (current ? { port: current.port, token: current.token } : null);

app.on('will-quit', () => { if (current) current.close(); });

module.exports = { startMcpHttp, mcpHttp };
