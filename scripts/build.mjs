import * as esbuild from 'esbuild';
import path from 'node:path';
import { writeNotices } from './third-party.mjs';

// always run from the repository root (npm run build, or node scripts/build.mjs from anywhere)
process.chdir(path.join(path.dirname(new URL(import.meta.url).pathname.replace(/^\/(\w:)/, '$1')), '..'));

const watch = process.argv.includes('--watch');

// interface (janela)
const renderer = await esbuild.context({
  entryPoints: ['src/renderer/index.js'],
  bundle: true,
  outfile: 'dist/renderer.js',
  format: 'iife',
  loader: { '.md': 'text' }, // "What's new" reads the changelog
  platform: 'browser',
  target: 'chrome120',
  minify: !watch,
  sourcemap: watch ? 'inline' : false,
  logLevel: 'info',
  legalComments: 'none', // the licenses go in THIRD-PARTY-NOTICES.txt (below)
  metafile: true,
});

// integrações (Granola, Jira, Linear) do processo principal, com o SDK do MCP embutido
const granola = await esbuild.context({
  entryPoints: ['src/integrations/index.js'],
  bundle: true,
  outfile: 'dist/integrations.js',
  format: 'cjs',
  platform: 'node',
  target: 'node22',
  external: ['electron'],
  minify: !watch,
  logLevel: 'info',
  legalComments: 'none',
  metafile: true,
});

// servidor MCP (o Claude lê e preenche as notas), aberto pelo próprio executável do Sunup em modo Node
const mcp = await esbuild.context({
  entryPoints: ['src/mcp/index.js'],
  bundle: true,
  outfile: 'dist/mcp.js',
  format: 'cjs',
  platform: 'node',
  target: 'node22',
  minify: !watch,
  logLevel: 'info',
  legalComments: 'none',
  metafile: true,
});

// o mesmo servidor MCP por HTTP, servido pelo app aberto (um só para todas as sessões do Claude Code)
const mcpHttp = await esbuild.context({
  entryPoints: ['src/mcp/http.js'],
  bundle: true,
  outfile: 'dist/mcp-http.js',
  format: 'cjs',
  platform: 'node',
  target: 'node22',
  minify: !watch,
  logLevel: 'info',
  legalComments: 'none',
  metafile: true,
});

// o botão flutuante e o painel dele (janelas próprias, sem o resto da interface)
const quick = await esbuild.context({
  entryPoints: ['src/renderer/quick/ball.js', 'src/renderer/quick/panel.js'],
  bundle: true,
  outdir: 'dist/quick',
  format: 'iife',
  platform: 'browser',
  target: 'chrome120',
  minify: !watch,
  logLevel: 'info',
  legalComments: 'none',
  metafile: true,
});

if (watch) {
  await renderer.watch();
  await granola.watch();
  await mcp.watch();
  await mcpHttp.watch();
  await quick.watch();
} else {
  const metafiles = [];
  for (const ctx of [renderer, granola, mcp, mcpHttp, quick]) { metafiles.push((await ctx.rebuild()).metafile); await ctx.dispose(); }
  const packages = writeNotices(process.cwd(), metafiles, 'dist/THIRD-PARTY-NOTICES.txt');
  console.log(`third-party notices: ${packages.length} packages`);
}
