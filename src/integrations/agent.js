// The floating button's agent: takes one request, lets the person's ChatGPT plan pick among the same
// tools Claude has through MCP (src/mcp/tools.js), runs them here in the notes folder and gives back
// what changed. It only reaches the areas turned on for the Assistant (config.aiAreas).
import fs from 'node:fs';
import path from 'node:path';
import { z } from 'zod';
import { TOOLS } from '../mcp/tools.js';
import { Vault } from '../mcp/vault.js';
import core from '../core/quick-agent.js';
import { t } from '../core/i18n/index.js';

const MAX_ROUNDS = 12;
const MAX_CHANGES = 25;
const KEEP_MS = 5 * 60 * 1000; // "change it to 3 pm" still knows what "it" is
const MAX_HISTORY = 160000; // characters
const NAMESPACE = 'sunup';

const fail = (code, message) => Object.assign(new Error(message), { code });

function schema(input) {
  const { $schema: _, ...s } = z.toJSONSchema(z.object(input), { io: 'input' });
  return s;
}
const ASK = {
  type: 'function', name: 'ask_area',
  description: 'Shows the person the list of areas so they pick the one this request belongs to. Use it when you cannot tell. The answer is the area name.',
  parameters: { type: 'object', properties: {}, additionalProperties: false },
};
const LIST_ISSUES = {
  type: 'function', name: 'list_issues',
  description: "The person's open issues, pull requests and production alerts (Jira, Linear, GitHub, Sentry, Datadog), of one area or of all. Read only.",
  parameters: { type: 'object', properties: { area: { type: 'string', description: 'Area name' } }, additionalProperties: false },
};
const NOTE_TOOLS = TOOLS.filter(x => x.only !== 'mcp');
const FUNCTIONS = [...NOTE_TOOLS.map(x => ({ type: 'function', name: x.name, description: x.description, parameters: schema(x.input) })), LIST_ISSUES, ASK];

// The plan login documents functions inside a namespace. What else it takes is not written down, so a
// field it refuses by name is left out and the request goes again (kept for the rest of the session).
const optional = { namespace: true, reasoning: true, include: true };
function extras() {
  return {
    tools: optional.namespace ? [{ type: 'namespace', name: NAMESPACE, description: "The person's notes, tasks and reminders in Sunup.", tools: FUNCTIONS }] : FUNCTIONS,
    ...(optional.reasoning ? { reasoning: { effort: 'low' } } : {}),
    ...(optional.include ? { include: ['reasoning.encrypted_content'] } : {}),
  };
}
function dropRefused(err) {
  if (err.status !== 400) return false;
  const said = `${err.param || ''} ${err.raw || ''}`;
  const hit = [['include', /\binclude\b|encrypted/i], ['reasoning', /\breasoning\b/i], ['namespace', /namespace|\btools?\b/i]].find(([k, re]) => optional[k] && re.test(said));
  if (!hit) return false;
  optional[hit[0]] = false;
  return true;
}

// Nothing is stored on OpenAI's side, so the history goes back whole: without the ids, which only
// mean something to a stored answer, and without reasoning that did not come with its content.
function toInput(item) {
  if (item.type === 'reasoning') return item.encrypted_content ? { type: 'reasoning', summary: item.summary || [], encrypted_content: item.encrypted_content } : null;
  if (item.type === 'function_call') return { type: 'function_call', call_id: item.call_id, name: item.name, arguments: item.arguments, ...(item.namespace ? { namespace: item.namespace } : {}) };
  if (item.type === 'message') return { type: 'message', role: item.role || 'assistant', content: item.content };
  return null;
}
const toolName = name => String(name || '').replace(new RegExp(`^${NAMESPACE}(\\.|__|/)`), '');
const output = (call, value) => ({ type: 'function_call_output', call_id: call.call_id, output: typeof value === 'string' ? value : JSON.stringify(value) });

// ai: createAI(); getRoot: the notes folder; getAllowed: keys of the areas open to the assistant;
// listIssues: items as the window sees them; trash: sends a file to the recycle bin
export function createAgent({ ai, getRoot, getAllowed, listIssues = async () => [], trash }) {
  let talk = null; // { root, input, waiting: calls to answer, at }
  let running = null;

  function vault(changes) {
    const access = Object.fromEntries(getAllowed().map(k => [k, 'write']));
    return new Vault({ root: getRoot(), access, onChange: c => changes.push(c) }).load();
  }
  const areasOf = v => v.shared().map(g => ({ key: g.key, name: g.name, kind: g.kind || null }));

  async function issues(v, area) {
    const g = area ? v.group(area) : null;
    const known = new Set(v.areas.map(a => a.folder));
    const open = new Map(v.shared().map(x => [x.key, x.name]));
    const rows = (await listIssues()).map(i => ({ i, key: known.has(i.area) ? i.area : '__geral__' })).filter(x => open.has(x.key) && (!g || x.key === g.key));
    return { total: rows.length, issues: rows.slice(0, 60).map(({ i, key }) => ({ area: open.get(key), service: i.serviceName || i.service, key: i.key, title: i.title, status: i.status, ...(i.due ? { due: i.due } : {}), ...(i.kind ? { kind: i.kind } : {}) })) };
  }

  async function call(item, changes) {
    const name = toolName(item.name);
    const tool = NOTE_TOOLS.find(x => x.name === name);
    try {
      const args = item.arguments ? JSON.parse(item.arguments) : {};
      const v = vault(changes);
      if (name === LIST_ISSUES.name) return await issues(v, args.area);
      if (!tool) return { error: `There is no tool called ${name}` };
      if (tool.kind !== 'read' && changes.length >= MAX_CHANGES) return { error: 'Too many changes in one request. Stop and tell the person.' };
      return await tool.run(v, z.object(tool.input).parse(args));
    } catch (err) {
      if (err instanceof z.ZodError) return { error: `Invalid arguments: ${err.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('; ')}` };
      return { error: String((err && err.message) || err) };
    }
  }

  async function request(input, inst, signal, onDelta) {
    for (;;) {
      try { return await ai.stream({ instructions: inst, input, ...extras() }, { signal, onDelta }); } catch (err) { if (!dropRefused(err)) throw err; }
    }
  }

  // runs until there is nothing else to do. Returns
  //   { status: 'done' | 'answer', text, changes, read } or { status: 'ask', areas, changes }
  async function loop(ctl, onStep) {
    const { signal } = ctl;
    const changes = [];
    const read = new Set();
    try {
      const v = vault(changes);
      const areas = areasOf(v);
      if (!areas.length) throw fail('no_areas', t('Nenhuma área está liberada para a IA.'));
      const inst = core.instructions({ areas, closed: v.groups().length - areas.length });
      for (let round = 0; round < MAX_ROUNDS; round++) {
        const r = await request(talk.input, inst, signal);
        talk.input.push(...r.items.map(toInput).filter(Boolean));
        const calls = r.items.filter(i => i.type === 'function_call');
        if (!calls.length) {
          talk.at = Date.now();
          return { status: changes.length ? 'done' : 'answer', text: r.text.trim(), changes, read: [...read] };
        }
        const asks = calls.filter(c => toolName(c.name) === ASK.name);
        for (const c of calls) {
          if (signal.aborted) throw fail('cancelled', t('Cancelado'));
          if (asks.includes(c)) continue;
          onStep(toolName(c.name));
          const out = await call(c, changes);
          if (toolName(c.name) === 'read_note' && out.path) read.add(out.path);
          talk.input.push(output(c, out));
        }
        if (asks.length) {
          // one area to choose from is no question
          if (areas.length === 1) { talk.input.push(...asks.map(c => output(c, areas[0].name))); continue; }
          talk.waiting = asks;
          talk.at = Date.now();
          return { status: 'ask', areas, changes };
        }
      }
      throw fail('too_long', t('O pedido ficou longo demais. Tente dividir em partes.'));
    } catch (err) {
      talk = null; // a broken exchange can't be continued
      const e = signal.aborted ? fail('cancelled', t('Cancelado')) : err;
      e.changes = changes; // what was already done stays done, and can be undone
      throw e;
    }
  }

  async function start(prepare, onStep) {
    if (running) throw fail('busy', t('Ainda estou no pedido anterior.'));
    const ctl = new AbortController();
    running = ctl;
    try { prepare(); return await loop(ctl, onStep || (() => {})); } finally { if (running === ctl) running = null; }
  }

  // a new request, or the next one of the same conversation while it is fresh
  function run(text, { onStep } = {}) {
    return start(() => {
      const fresh = talk && talk.root === getRoot() && Date.now() - talk.at < KEEP_MS && JSON.stringify(talk.input).length < MAX_HISTORY;
      if (!fresh) talk = { root: getRoot(), input: [], waiting: null, at: Date.now() };
      if (talk.waiting) { talk.input.push(...talk.waiting.map(c => output(c, 'The person did not pick an area and wrote something else.'))); talk.waiting = null; }
      talk.input.push({ role: 'user', content: String(text).slice(0, 20000) });
    }, onStep);
  }
  // the area picked after { status: 'ask' }
  function answer(areaName, { onStep } = {}) {
    return start(() => {
      if (!talk || !talk.waiting) throw fail('expired', t('Esse pedido expirou. Faça de novo.'));
      talk.input.push(...talk.waiting.map(c => output(c, areaName)));
      talk.waiting = null;
    }, onStep);
  }
  function cancel() { if (running) running.abort(); }
  function forget() { talk = null; }

  // newest first. Returns { undone, kept }: kept are the notes changed in the same place since.
  async function undo(changes) {
    const root = getRoot();
    const kept = [];
    let undone = 0;
    const access = Object.fromEntries(getAllowed().map(k => [k, 'write']));
    const v = new Vault({ root, access }).load();
    for (const c of [...changes].reverse()) {
      const abs = path.join(v.root, ...c.path.split('/'));
      const ok = await v.locked(async () => {
        let cur = null;
        try { cur = fs.readFileSync(abs, 'utf8'); } catch { /* gone */ }
        const r = core.undoChange(c, cur);
        if (!r) return false;
        if (r.trash) await trash(abs); else fs.writeFileSync(abs, r.text, 'utf8');
        return true;
      });
      if (ok) undone++; else kept.push(c.path);
    }
    forget(); // what the model remembers is no longer true
    return { undone, kept };
  }

  return { run, answer, cancel, forget, undo, busy: () => !!running };
}
