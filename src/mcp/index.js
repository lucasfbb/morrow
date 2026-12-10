// Morrow's MCP server over stdio: the client starts it with Morrow's own executable
// (ELECTRON_RUN_AS_NODE=1 Morrow.exe dist/mcp.js --root <notes folder> --data <app data folder>).
// It opens no port and uses no network. Registrations from before --root pass only --data.
// Claude Code now talks to the running app over HTTP instead (src/mcp/http.js); this stays for other
// clients (Claude Desktop, a copied config) and works with Morrow closed.
// stdout belongs to the protocol: never console.log here.
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { parseServerArgs } from '../core/claude-access.js';
import { createServer } from './server.js';

const { root, data: dataDir } = parseServerArgs(process.argv);
if (!root && !dataDir) {
  process.stderr.write('usage: mcp.js --root <notes folder> [--data <Morrow data folder>]\n');
  process.exit(1);
}

// Claude Code says the session's folder to the servers it starts: used by the wall between clients
const folders = process.env.CLAUDE_PROJECT_DIR ? [process.env.CLAUDE_PROJECT_DIR] : null;

createServer({ root, dataDir, folders }).connect(new StdioServerTransport()).catch(err => {
  process.stderr.write(`${err && err.stack}\n`);
  process.exit(1);
});
