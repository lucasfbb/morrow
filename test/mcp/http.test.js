'use strict';
// the MCP server over HTTP (src/mcp/http.js, bundled to dist/mcp-http.js by npm run build)
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');

const bundle = path.join(__dirname, '..', '..', 'dist', 'mcp-http.js');
const TOKEN = 'a'.repeat(64);

function setup() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'morrow-http-'));
  const root = path.join(base, 'notes');
  fs.mkdirSync(path.join(root, '.morrow'), { recursive: true });
  fs.mkdirSync(path.join(root, 'Acme'));
  fs.writeFileSync(path.join(root, '.morrow', 'areas.json'), JSON.stringify({ areas: [{ name: 'Acme', folder: 'Acme' }] }));
  fs.writeFileSync(path.join(root, '.morrow', 'claude.json'), JSON.stringify({ areas: { Acme: 'write' } }));
  fs.writeFileSync(path.join(root, 'Acme', 'Notas.md'), '# Notas\n\n- [ ] Ligar para a Ana\n');
  return { root, data: path.join(base, 'data') };
}

const rpc = (port, body, headers = {}) => fetch(`http://127.0.0.1:${port}/mcp`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', Authorization: `Bearer ${TOKEN}`, ...headers },
  body: JSON.stringify(body),
});

test('HTTP server: token, origin and host are checked; the tools work', { skip: !fs.existsSync(bundle) && 'run npm run build first' }, async () => {
  const { startHttpServer } = require(bundle);
  const s = setup();
  let root = s.root;
  const srv = await startHttpServer({ root: () => root, dataDir: s.data, token: TOKEN, port: 0 });
  try {
    const init = { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', capabilities: {}, clientInfo: { name: 't', version: '1' } } };
    assert.equal((await rpc(srv.port, init, { Authorization: 'Bearer wrong' })).status, 401);
    assert.equal((await rpc(srv.port, init, { Authorization: '' })).status, 401);
    assert.equal((await rpc(srv.port, init, { Origin: 'https://evil.example' })).status, 403);
    // a page that renamed itself to 127.0.0.1 (DNS rebinding) sends its own host name
    const raw = await new Promise((resolve, reject) => {
      const req = require('node:http').request({ host: '127.0.0.1', port: srv.port, path: '/mcp', method: 'POST', headers: { Host: `evil.example:${srv.port}`, Authorization: `Bearer ${TOKEN}`, 'Content-Type': 'application/json' } }, res => resolve(res.statusCode));
      req.on('error', reject);
      req.end(JSON.stringify(init));
    });
    assert.equal(raw, 403);
    assert.equal((await fetch(`http://127.0.0.1:${srv.port}/other`, { headers: { Authorization: `Bearer ${TOKEN}` } })).status, 404);

    const r = await rpc(srv.port, init);
    assert.equal(r.status, 200);
    assert.equal((await r.json()).result.serverInfo.name, 'morrow');
    const callRaw = async (name, args) => (await (await rpc(srv.port, { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name, arguments: args } })).json()).result;
    const call = async (name, args) => JSON.parse((await callRaw(name, args)).content[0].text);
    assert.equal((await call('list_tasks', { area: 'Acme' })).tasks[0].title, 'Ligar para a Ana');
    // the notes folder is read on every call: switching folders in the app is seen at once
    root = path.join(s.root, 'nothing-here');
    const gone = await callRaw('list_areas', {});
    assert.equal(gone.isError, true);
    assert.match(gone.content[0].text, /notes/i);
  } finally { await srv.close(); }
});

test('HTTP server refuses a short token', { skip: !fs.existsSync(bundle) && 'run npm run build first' }, () => {
  const { startHttpServer } = require(bundle);
  assert.throws(() => startHttpServer({ root: () => '', token: 'short' }), /token/);
});

test('HTTP server: with the wall on, the folder is asked to the session before a tool runs', { skip: !fs.existsSync(bundle) && 'run npm run build first' }, async () => {
  const { startHttpServer } = require(bundle);
  const { Client } = require('@modelcontextprotocol/sdk/client/index.js');
  const { StreamableHTTPClientTransport } = require('@modelcontextprotocol/sdk/client/streamableHttp.js');
  const { ListRootsRequestSchema } = require('@modelcontextprotocol/sdk/types.js');
  const { pathToFileURL } = require('node:url');
  const s = setup();
  fs.mkdirSync(path.join(s.root, 'Beta'));
  fs.writeFileSync(path.join(s.root, '.morrow', 'areas.json'), JSON.stringify({ areas: [{ name: 'Acme', folder: 'Acme' }, { name: 'Beta', folder: 'Beta' }] }));
  const share = wall => fs.writeFileSync(path.join(s.root, '.morrow', 'claude.json'), JSON.stringify({ areas: { Acme: 'write', Beta: 'write' }, wall }));
  const work = path.join(path.dirname(s.root), 'My Project ção #1'); // a name that has to be encoded in a file URI
  fs.mkdirSync(work);
  fs.writeFileSync(path.join(s.root, '.morrow', 'claude-sessions.json'), JSON.stringify({ folders: { [work]: 'Beta' } }));
  share(true);
  const srv = await startHttpServer({ root: () => s.root, dataDir: s.data, token: TOKEN, port: 0, rootsTimeout: 700 });
  let answer = true;
  const connect = async capabilities => {
    const client = new Client({ name: 't', version: '1' }, { capabilities });
    if (capabilities.roots) client.setRequestHandler(ListRootsRequestSchema, () => (answer ? { roots: [{ uri: pathToFileURL(work).href }] } : new Promise(() => {})));
    await client.connect(new StreamableHTTPClientTransport(new URL(`http://127.0.0.1:${srv.port}/mcp`), { requestInit: { headers: { Authorization: `Bearer ${TOKEN}` } } }));
    return client;
  };
  const areas = async client => JSON.parse((await client.callTool({ name: 'list_areas', arguments: {} })).content[0].text).areas.map(a => a.area);
  const walled = await connect({ roots: {} });
  const plain = await connect({});
  try {
    assert.deepEqual(await areas(walled), ['Beta']);
    assert.deepEqual(await areas(plain), ['Acme', 'Beta'], 'a client with no folder to say works as before');
    assert.ok((await walled.listTools()).tools.length > 5);
    // no answer about the folder: nothing runs
    answer = false;
    const no = await walled.callTool({ name: 'list_areas', arguments: {} });
    assert.equal(no.isError, true);
    assert.match(no.content[0].text, /could not learn/);
    answer = true;
    share(false);
    assert.deepEqual(await areas(walled), ['Acme', 'Beta']);
  } finally {
    await walled.close(); await plain.close(); await srv.close();
  }
});
