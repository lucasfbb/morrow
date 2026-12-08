// Morrow's MCP server over HTTP, served by the running app (src/main/mcp-http.js): one server for every
// Claude session, instead of one process per session. Only on 127.0.0.1, only with the token Morrow
// gave Claude Code (Authorization: Bearer …), never from a web page (a request with an Origin header is
// refused, and the Host must be this machine: no DNS rebinding). Stateless: each request gets its own
// server and transport, and the notes are opened again on every call (src/mcp/server.js).
import http from 'node:http';
import crypto from 'node:crypto';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { createServer } from './server.js';

const MAX_BODY = 8 * 1024 * 1024; // save_artifact takes a whole page

const sameToken = (a, b) => {
  const x = Buffer.from(String(a || '')), y = Buffer.from(String(b || ''));
  return x.length === y.length && crypto.timingSafeEqual(x, y);
};

function send(res, status, message) {
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(JSON.stringify({ jsonrpc: '2.0', error: { code: -32000, message }, id: null }));
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', c => {
      size += c.length;
      if (size > MAX_BODY) { reject(Object.assign(new Error('Request too large'), { status: 413 })); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => {
      try { resolve(JSON.parse(Buffer.concat(chunks).toString('utf8') || 'null')); } catch { reject(Object.assign(new Error('Invalid JSON'), { status: 400 })); }
    });
    req.on('error', reject);
  });
}

// checks a request before the MCP part sees it; returns null when it may go on, or [status, message]
export function refuse(req, { token, port }) {
  const url = new URL(req.url || '/', 'http://127.0.0.1');
  if (url.pathname !== '/mcp') return [404, 'Not found'];
  const host = String(req.headers.host || '').toLowerCase();
  if (host !== `127.0.0.1:${port}` && host !== `localhost:${port}`) return [403, 'Forbidden host'];
  if (req.headers.origin) return [403, 'Forbidden origin'];
  const auth = /^Bearer\s+(.+)$/i.exec(String(req.headers.authorization || ''));
  if (!auth || !sameToken(auth[1].trim(), token)) return [401, 'Unauthorized'];
  if (req.method !== 'POST') return [405, 'Method not allowed'];
  return null;
}

// root: function returning the notes folder (it can change while the app runs)
export function startHttpServer({ root, dataDir, token, port = 0, host = '127.0.0.1', onError }) {
  if (!token || String(token).length < 32) throw new Error('token too short');
  const srv = http.createServer(async (req, res) => {
    const no = refuse(req, { token, port: srv.address().port });
    if (no) { send(res, no[0], no[1]); return; }
    try {
      const body = await readBody(req);
      const server = createServer({ root, dataDir });
      const transport = new StreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
      res.on('close', () => { transport.close().catch(() => {}); server.close().catch(() => {}); });
      await server.connect(transport);
      await transport.handleRequest(req, res, body);
    } catch (err) {
      if (onError) onError(err);
      if (!res.headersSent) send(res, err.status || 500, err.status ? err.message : 'Internal error');
    }
  });
  srv.keepAliveTimeout = 5000;
  return new Promise((resolve, reject) => {
    srv.once('error', reject);
    srv.listen(port, host, () => {
      srv.off('error', reject);
      resolve({ port: srv.address().port, close: () => new Promise(r => srv.close(() => r())) });
    });
  });
}
