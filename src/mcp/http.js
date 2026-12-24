// Sunup's MCP server over HTTP, served by the running app (src/main/mcp-http.js): one server for every
// Claude session, instead of one process per session. Only on 127.0.0.1, only with the token Sunup
// gave Claude Code (Authorization: Bearer …), never from a web page (a request with an Origin header is
// refused, and the Host must be this machine: no DNS rebinding). Stateless: each request gets its own
// server and transport, and the notes are opened again on every call (src/mcp/server.js).
//
// The wall between clients (src/core/claude-access.js) needs the folder of the session. A client that
// offers "roots" says so when it starts; with the wall on, a tool call is answered as a stream: first
// Sunup asks roots/list there, the client posts the folders back, and only then the tool runs.
import http from 'node:http';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { InMemoryTransport } from '@modelcontextprotocol/sdk/inMemory.js';
import { StreamableHTTPServerTransport } from '@modelcontextprotocol/sdk/server/streamableHttp.js';
import { createServer } from './server.js';
import access from '../core/claude-access.js';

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

// the session id says what the client offered, so nothing has to be remembered between requests (and a
// restart of Sunup changes nothing for the sessions that are open)
const WITH_ROOTS = 'sunup-roots-';
const offersRoots = session => /^[a-z]+-roots-/.test(session); // any app name: ids outlive an update of Sunup
const folderOf = uri => { try { return fileURLToPath(uri); } catch { return ''; } };
const toolError = (id, message) => ({ jsonrpc: '2.0', id, result: { isError: true, content: [{ type: 'text', text: message }] } });
const NO_FOLDER = "Sunup has the wall between clients on and could not learn this session's folder, so nothing was read or written. Try again, or turn the wall off in Sunup: Connections > Claude.";

// one message through a fresh server, without HTTP in between
async function runOne(options, message) {
  const [client, side] = InMemoryTransport.createLinkedPair();
  const server = createServer(options);
  await server.connect(side);
  const answer = new Promise(resolve => { client.onmessage = m => { if (m.id === message.id) resolve(m); }; });
  await client.start();
  await client.send(message);
  try { return await answer; } finally { await server.close().catch(() => {}); }
}

// root: function returning the notes folder (it can change while the app runs)
export function startHttpServer({ root, dataDir, token, port = 0, host = '127.0.0.1', onError, rootsTimeout = 10000 }) {
  if (!token || String(token).length < 32) throw new Error('token too short');
  const asked = new Map(); // "<session id> <request id>" → what to do with the client's answer
  let seq = 0;

  const wallOn = () => { const dir = typeof root === 'function' ? root() : root; return !!dir && access.readWall(dir); };

  // asks the folders of the session on the response of the call itself, then runs the tool there
  async function behindWall(res, session, message) {
    res.writeHead(200, { 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache' });
    const event = m => res.write(`event: message\ndata: ${JSON.stringify(m)}\n\n`);
    const id = `sunup-folders-${++seq}`;
    const key = `${session} ${id}`;
    const folders = await new Promise(resolve => {
      const done = value => { clearTimeout(timer); asked.delete(key); resolve(value); };
      const timer = setTimeout(done, rootsTimeout, null);
      asked.set(key, result => done(result && Array.isArray(result.roots) ? result.roots.map(r => folderOf(r.uri)).filter(Boolean) : null));
      res.on('close', () => done(null));
      event({ jsonrpc: '2.0', id, method: 'roots/list' });
    });
    if (res.destroyed) return;
    // no answer: with the wall on, nothing runs (better than showing every client)
    event(folders ? await runOne({ root, dataDir, folders }, message) : toolError(message.id, NO_FOLDER));
    res.end();
  }

  const srv = http.createServer(async (req, res) => {
    const no = refuse(req, { token, port: srv.address().port });
    if (no) { send(res, no[0], no[1]); return; }
    try {
      const body = await readBody(req);
      const session = String(req.headers['mcp-session-id'] || '');
      // the client answering what Sunup asked
      if (body && !body.method && asked.has(`${session} ${body.id}`)) {
        asked.get(`${session} ${body.id}`)(body.result);
        res.writeHead(202);
        res.end();
        return;
      }
      if (body && body.method === 'initialize') {
        const offers = body.params && body.params.capabilities && body.params.capabilities.roots;
        res.setHeader('mcp-session-id', (offers ? WITH_ROOTS : 'sunup-') + crypto.randomBytes(16).toString('hex'));
      }
      if (offersRoots(session) && wallOn()) {
        if (Array.isArray(body)) { send(res, 400, 'One request at a time'); return; }
        if (body && body.method === 'tools/call' && body.id !== undefined) { await behindWall(res, session, body); return; }
      }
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
