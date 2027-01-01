#!/usr/bin/env node
// Idempotently register the bloodlang MCP server with local agent harnesses.
// Usage: node tools/register-mcp.mjs [opencode] [codex] [claude] [cursor] [--dry-run]
// Default target: opencode. Backups use <config>.bak-bloodlang* and are only
// written when an existing config actually changes.
import { existsSync, readFileSync, writeFileSync, copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const SERVER = join(ROOT, 'mcp', 'server.mjs');

export const TARGETS = ['opencode', 'codex', 'claude', 'cursor'];
export const USAGE = `Usage: node tools/register-mcp.mjs [targets...] [--dry-run]

Targets: opencode (default), codex, claude, cursor
  opencode -> ~/.config/opencode/opencode.json (respects XDG_CONFIG_HOME)
  claude   -> ~/.claude.json
  codex    -> ~/.codex/config.toml (managed block)
  cursor   -> ~/.cursor/mcp.json

Options:
  --dry-run   Show planned changes without writing files or backups
  -h, --help  Show this help
Exit codes: 0 ok, 1 config error, 2 usage error.`;

export function configPaths(home = process.env.HOME || homedir(), env = process.env) {
  const xdg = env.XDG_CONFIG_HOME || join(home, '.config');
  return {
    opencode: join(xdg, 'opencode', 'opencode.json'),
    codex: join(home, '.codex', 'config.toml'),
    claude: join(home, '.claude.json'),
    cursor: join(home, '.cursor', 'mcp.json'),
  };
}

function isPlainObject(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }

export function stripJsonc(text) {
  let out = '';
  let inString = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (inString) {
      out += ch;
      if (ch === '\\' && i + 1 < text.length) { out += text[i + 1]; i++; }
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') { inString = true; out += ch; continue; }
    if (ch === '/' && text[i + 1] === '/') {
      i += 2;
      while (i < text.length && text[i] !== '\n') i++;
      if (i < text.length) out += '\n';
      continue;
    }
    if (ch === '/' && text[i + 1] === '*') {
      i += 2;
      while (i < text.length && !(text[i] === '*' && text[i + 1] === '/')) i++;
      i++;
      continue;
    }
    out += ch;
  }
  let res = '';
  inString = false;
  for (let i = 0; i < out.length; i++) {
    const ch = out[i];
    if (inString) {
      res += ch;
      if (ch === '\\' && i + 1 < out.length) { res += out[i + 1]; i++; }
      else if (ch === '"') inString = false;
      continue;
    }
    if (ch === '"') { inString = true; res += ch; continue; }
    if (ch === ',') {
      let k = i + 1;
      while (k < out.length && /\s/.test(out[k])) k++;
      if (out[k] === '}' || out[k] === ']') continue;
    }
    res += ch;
  }
  return res.replace(/^\uFEFF/, '');
}

export function parseJsonConfig(text, file) {
  const cleaned = stripJsonc(text);
  if (!cleaned.trim()) return {};
  let parsed;
  try { parsed = JSON.parse(cleaned); }
  catch (e) { throw new Error(`invalid JSON in ${file}: ${e.message}`); }
  if (!isPlainObject(parsed)) throw new Error(`invalid config in ${file}: expected a JSON object`);
  return parsed;
}

function nextBackupPath(file) {
  const base = `${file}.bak-bloodlang`;
  if (!existsSync(base)) return base;
  for (let i = 1; i < 10000; i++) {
    const candidate = `${file}.bak-bloodlang.${i}`;
    if (!existsSync(candidate)) return candidate;
  }
  throw new Error(`too many backups for ${file}`);
}

function writeUpdated(file, original, content, { dryRun, log }) {
  if (dryRun) {
    log(`would update ${file} (backup ${file}.bak-bloodlang*)`);
    return 'would-update';
  }
  const backup = nextBackupPath(file);
  copyFileSync(file, backup);
  writeFileSync(file, content, 'utf8');
  log(`updated ${file} (backup: ${backup})`);
  return 'updated';
}

function writeNew(file, content, { dryRun, log }) {
  if (dryRun) {
    log(`would create ${file}`);
    return 'would-create';
  }
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, content, 'utf8');
  log(`created ${file}`);
  return 'created';
}

function registerJsonTarget({ id, file, apply, dryRun, log }) {
  const exists = existsSync(file);
  const original = exists ? readFileSync(file, 'utf8') : null;
  const cfg = exists ? parseJsonConfig(original, file) : {};
  const before = JSON.stringify(cfg);
  apply(cfg, file);
  const changed = before !== JSON.stringify(cfg);
  if (exists && !changed) {
    log(`${id}: already registered in ${file}`);
    return 'already';
  }
  const content = `${JSON.stringify(cfg, null, 2)}\n`;
  if (!exists) return writeNew(file, content, { dryRun, log });
  return writeUpdated(file, original, content, { dryRun, log });
}

function ensureObject(parent, key, file, label) {
  if (parent[key] === undefined) parent[key] = {};
  if (!isPlainObject(parent[key])) throw new Error(`invalid config in ${file}: "${label}" must be an object`);
  return parent[key];
}

// opencode writes mcp.servers.bloodlang (OpenCode local MCP schema).
export function registerOpenCode(file, { dryRun = false, log = () => {}, server = SERVER } = {}) {
  return registerJsonTarget({
    id: 'opencode', file, dryRun, log,
    apply: (cfg) => {
      const mcp = ensureObject(cfg, 'mcp', file, 'mcp');
      const servers = ensureObject(mcp, 'servers', file, 'mcp.servers');
      servers.bloodlang = { type: 'local', command: ['node', server], enabled: true };
    },
  });
}

export function registerClaude(file, { dryRun = false, log = () => {}, server = SERVER } = {}) {
  return registerJsonTarget({
    id: 'claude', file, dryRun, log,
    apply: (cfg) => {
      const servers = ensureObject(cfg, 'mcpServers', file, 'mcpServers');
      servers.bloodlang = { type: 'stdio', command: 'node', args: [server] };
    },
  });
}

export function registerCursor(file, { dryRun = false, log = () => {}, server = SERVER } = {}) {
  return registerJsonTarget({
    id: 'cursor', file, dryRun, log,
    apply: (cfg) => {
      const servers = ensureObject(cfg, 'mcpServers', file, 'mcpServers');
      servers.bloodlang = { command: 'node', args: [server] };
    },
  });
}

const CODEX_START = '# >>> bloodlang mcp >>>';
const CODEX_END = '# <<< bloodlang mcp <<<';

export function codexBlock(server = SERVER) {
  return [
    CODEX_START,
    '[mcp_servers.bloodlang]',
    'command = "node"',
    `args = [${JSON.stringify(server)}]`,
    CODEX_END,
  ].join('\n');
}

export function registerCodex(file, { dryRun = false, log = () => {}, server = SERVER } = {}) {
  const exists = existsSync(file);
  const original = exists ? readFileSync(file, 'utf8') : '';
  const block = codexBlock(server);
  const start = original.indexOf(CODEX_START);
  const end = original.indexOf(CODEX_END);
  let next;
  if (start >= 0 || end >= 0) {
    if (start < 0 || end < 0 || end < start) {
      throw new Error(`malformed managed bloodlang block markers in ${file}`);
    }
    next = original.slice(0, start) + block + original.slice(end + CODEX_END.length);
    if (next === original) {
      log(`codex: already registered in ${file}`);
      return 'already';
    }
  } else if (/^\s*\[mcp_servers\.bloodlang\]\s*$/m.test(original)) {
    log(`codex: [mcp_servers.bloodlang] already present in ${file}; leaving untouched`);
    return 'already';
  } else {
    const prefix = original.length === 0 ? '' : (original.endsWith('\n') ? `${original}\n` : `${original}\n\n`);
    next = `${prefix}${block}\n`;
  }
  return exists
    ? writeUpdated(file, original, next, { dryRun, log })
    : writeNew(file, next, { dryRun, log });
}

export function parseArgs(argv) {
  const targets = [];
  let dryRun = false;
  let help = false;
  for (const arg of argv) {
    if (arg === '--dry-run') dryRun = true;
    else if (arg === '--help' || arg === '-h') help = true;
    else if (arg.startsWith('-')) return { error: `unknown flag: ${arg}` };
    else if (TARGETS.includes(arg)) { if (!targets.includes(arg)) targets.push(arg); }
    else return { error: `unknown target: ${arg} (expected: ${TARGETS.join(', ')})` };
  }
  if (!targets.length) targets.push('opencode');
  return { targets, dryRun, help };
}

export function main(argv = process.argv.slice(2), env = process.env) {
  const opts = parseArgs(argv);
  if (opts.error) {
    console.error(`register-mcp: ${opts.error}`);
    console.error(USAGE);
    return 2;
  }
  if (opts.help) { console.log(USAGE); return 0; }
  const home = env.HOME || homedir();
  const paths = configPaths(home, env);
  const log = (msg) => console.log(msg);
  let failed = false;
  for (const target of opts.targets) {
    const common = { dryRun: opts.dryRun, log };
    try {
      if (target === 'opencode') registerOpenCode(paths.opencode, common);
      else if (target === 'codex') registerCodex(paths.codex, common);
      else if (target === 'claude') registerClaude(paths.claude, common);
      else if (target === 'cursor') registerCursor(paths.cursor, common);
      if (opts.dryRun) log(`${target}: dry-run complete (no files written)`);
    } catch (e) {
      failed = true;
      console.error(`register-mcp: ${target}: ${e.message}`);
    }
  }
  return failed ? 1 : 0;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  process.exitCode = main();
}
