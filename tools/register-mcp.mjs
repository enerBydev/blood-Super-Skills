#!/usr/bin/env node
// Idempotently register the bloodlang MCP server with local agent harnesses.
// Usage: node tools/register-mcp.mjs [opencode] [codex] [claude]   (default: opencode)
import { existsSync, readFileSync, writeFileSync, copyFileSync, mkdirSync, appendFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SERVER = join(ROOT, 'mcp', 'server.mjs');
const HOME = homedir();
const targets = process.argv.slice(2).filter((a) => !a.startsWith('-'));
const list = targets.length ? targets : ['opencode'];

function backup(p) {
  if (existsSync(p)) copyFileSync(p, `${p}.bak-bloodlang`);
}
function hasCmd(cmd) {
  try { execFileSync('bash', ['-lc', `command -v ${cmd}`], { stdio: 'ignore' }); return true; } catch { return false; }
}

for (const t of list) {
  if (t === 'opencode') {
    const p = join(HOME, '.config', 'opencode', 'opencode.json');
    mkdirSync(dirname(p), { recursive: true });
    const cfg = existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : {};
    cfg.mcp ??= {}; cfg.mcp.servers ??= {};
    cfg.mcp.servers.bloodlang = { type: 'local', command: ['node', SERVER], enabled: true };
    backup(p);
    writeFileSync(p, `${JSON.stringify(cfg, null, 2)}\n`);
    console.log('opencode: registered mcp.servers.bloodlang in', p);
  } else if (t === 'codex') {
    const p = join(HOME, '.codex', 'config.toml');
    mkdirSync(dirname(p), { recursive: true });
    const block = `\n# >>> bloodlang mcp >>>\n[mcp_servers.bloodlang]\ncommand = "node"\nargs = ["${SERVER}"]\n# <<< bloodlang mcp <<<\n`;
    const cur = existsSync(p) ? readFileSync(p, 'utf8') : '';
    if (cur.includes('[mcp_servers.bloodlang]')) { console.log('codex: already registered in', p); }
    else { backup(p); appendFileSync(p, block); console.log('codex: appended mcp_servers.bloodlang to', p); }
  } else if (t === 'claude') {
    if (hasCmd('claude')) {
      try {
        execFileSync('claude', ['mcp', 'add', '--scope', 'user', 'bloodlang', 'node', SERVER], { stdio: 'inherit' });
        console.log('claude: registered via `claude mcp add` (user scope)');
      } catch (e) {
        console.log('claude: CLI add failed; add manually with: claude mcp add bloodlang node', SERVER);
      }
    } else {
      console.log('claude: `claude` CLI not found. Add to .mcp.json:');
      console.log(JSON.stringify({ mcpServers: { bloodlang: { command: 'node', args: [SERVER] } } }, null, 2));
    }
  } else {
    console.log(`unknown target: ${t} (opencode|codex|claude)`);
  }
}