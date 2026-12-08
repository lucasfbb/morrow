// Opens the real app (built from this checkout) on a throwaway notes folder, walks the main screens
// and fails if anything is missing or the page throws. Run after `npm run build`:
//   node scripts/smoke.mjs            both languages
//   node scripts/smoke.mjs en         one language
// Screenshots go to smoke-shots/. Uses the app's own smoke mode (src/main/smoke.js), so nothing
// here reaches the network, the tray shortcut or your real data.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const electron = require('electron'); // path to the Electron binary
const APP = path.resolve(path.dirname(new URL(import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, '$1')), '..');
const SHOTS = path.join(APP, 'smoke-shots');
const langs = process.argv[2] ? [process.argv[2]] : ['pt-BR', 'en'];

function makeVault() {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'morrow-smoke-'));
  const vault = path.join(base, 'notas'), ud = path.join(base, 'userdata');
  const w = (p, c) => { fs.mkdirSync(path.dirname(path.join(vault, p)), { recursive: true }); fs.writeFileSync(path.join(vault, p), c); };
  w('Cliente Teste/Notas.md', '# Notas\n\n- [ ] Revisar o contrato\n- [ ] Ligar para o suporte (@2030-01-10 09:00)\n');
  w('Pessoal/Casa.md', '# Casa\n\n- [x] Pagar a conta\n');
  w('.morrow/areas.json', JSON.stringify({ areas: [
    { name: 'Cliente Teste', folder: 'Cliente Teste', color: '#5b5bd6' },
    { name: 'Pessoal', folder: 'Pessoal', color: '#d6409f' }] }));
  fs.mkdirSync(ud, { recursive: true });
  fs.writeFileSync(path.join(ud, 'config.json'), JSON.stringify({
    root: vault, theme: 'dark', bounds: { width: 1300, height: 860 }, trayHintShown: true, closeToTray: false, brief: { enabled: false }, mode: 'split',
  }));
  return { base, vault, ud };
}

// each step runs in the window; a step that returns { ok: false, … } fails the run
const check = (name, body) => ({ js: `(async () => { try { ${body} } catch (e) { return { check: ${JSON.stringify(name)}, ok: false, error: String(e && e.stack || e) }; } })()`, wait: 400 });
const steps = lang => [
  { wait: 1500 },
  check('janela e barra de áreas', `
    const areas = document.querySelectorAll('#rail .area-btn[data-i]').length;
    const tree = !!document.querySelector('#tree');
    return { check: 'janela e barra de áreas', ok: areas >= 2 && tree, areas, tree };`),
  { shot: path.join(SHOTS, `${lang}-1-inicio.png`) },
  check('abre uma nota no editor', `
    document.querySelector('#rail .area-btn[data-i="0"]').click();
    await new Promise(r => setTimeout(r, 600));
    const link = [...document.querySelectorAll('#tree [data-path]')].find(e => /Notas\\.md$/.test(e.dataset.path || ''));
    if (!link) return { check: 'abre uma nota no editor', ok: false, error: 'a nota não aparece na árvore' };
    link.click();
    await new Promise(r => setTimeout(r, 1200));
    const text = document.querySelector('.cm-content')?.innerText || '';
    return { check: 'abre uma nota no editor', ok: /Revisar o contrato/.test(text), chars: text.length };`),
  { shot: path.join(SHOTS, `${lang}-2-nota.png`) },
  check('escreve e salva', `
    const view = document.querySelector('.cm-content');
    view.focus();
    document.execCommand('insertText', false, '\\n- [ ] Tarefa do smoke');
    await new Promise(r => setTimeout(r, 1500));
    return { check: 'escreve no editor', ok: /Tarefa do smoke/.test(view.innerText) };`),
  check('idioma da interface', `
    const want = ${JSON.stringify(lang === 'en' ? 'en' : 'pt-BR')};
    return { check: 'idioma da interface', ok: document.documentElement.lang === want, lang: document.documentElement.lang };`),
];

async function run(lang) {
  const { base, vault, ud } = makeVault();
  const stepsFile = path.join(base, 'steps.json');
  fs.writeFileSync(stepsFile, JSON.stringify(steps(lang)));
  const env = { ...process.env, NOTAS_SMOKE: stepsFile, NOTAS_USERDATA: ud, MORROW_LANG: lang, ELECTRON_ENABLE_LOGGING: '1' };
  delete env.ELECTRON_RUN_AS_NODE;
  const child = spawn(electron, [APP], { env, stdio: ['ignore', 'pipe', 'pipe'] });
  let out = '';
  child.stdout.on('data', d => { out += d; });
  child.stderr.on('data', d => { out += d; });
  const code = await new Promise(resolve => {
    const timer = setTimeout(() => { out += '\n[smoke] timeout: o app não terminou em 90 s'; child.kill(); resolve(-1); }, 90000);
    child.on('exit', c => { clearTimeout(timer); resolve(c); });
  });
  const lines = out.split(/\r?\n/);
  const results = lines.filter(l => l.includes('[smoke] {')).map(l => JSON.parse(l.slice(l.indexOf('{'))));
  // uncaught errors in the page, and failed module loads
  const pageErrors = lines.filter(l => /\[renderer\].*(Uncaught|Unhandled|is not defined|Cannot read|Failed to load)/i.test(l));
  const smokeErrors = lines.filter(l => l.includes('[smoke] erro'));
  // what was typed reached the file on disk
  let saved = '';
  try { saved = fs.readFileSync(path.join(vault, 'Cliente Teste', 'Notas.md'), 'utf8'); } catch { /* sem arquivo */ }
  results.push({ check: 'salva a nota no disco', ok: /Tarefa do smoke/.test(saved) });
  const failed = results.filter(r => !r.ok);
  const expected = steps(lang).filter(s => s.js).length + 1;
  const ok = code === 0 && !failed.length && !pageErrors.length && !smokeErrors.length && results.length === expected;
  console.log(`\n## ${lang}: ${ok ? 'ok' : 'FALHOU'}`);
  for (const r of results) console.log(`${r.ok ? '✓' : '✗'} ${r.check}${r.ok ? '' : ' ' + JSON.stringify(r)}`);
  if (results.length !== expected) console.log(`✗ só ${results.length} de ${expected} verificações rodaram (saída ${code})`);
  for (const l of [...pageErrors, ...smokeErrors]) console.log('✗', l.trim());
  if (!ok) console.log('\n--- saída do app ---\n' + out.slice(-6000));
  fs.rmSync(base, { recursive: true, force: true });
  return ok;
}

fs.rmSync(SHOTS, { recursive: true, force: true });
fs.mkdirSync(SHOTS, { recursive: true });
let all = true;
for (const lang of langs) all = (await run(lang)) && all;
process.exit(all ? 0 : 1);
