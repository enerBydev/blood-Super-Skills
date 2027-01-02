#!/usr/bin/env node
// Idempotently register the bloodlang MCP server with local agent harnesses.
// Usage: node tools/register-mcp.mjs [opencode] [codex] [claude] [cursor] [--dry-run]
// Default target: opencode. Backups use <config>.bak-bloodlang* and are only
// written when an existing config actually changes.
import { existsSync, readFileSync, writeFileSync, copyFileSync, mkdirSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { homedir } from 'node:os';
import { fileURLToPath } from 'node:url';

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

function parseTomlKeyPath(s, start, file, lineNo) {
  const parts = [];
  let i = start;
  const skipWs = () => { while (i < s.length && (s[i] === ' ' || s[i] === '\t')) i++; };
  const skipAllWs = () => { while (i < s.length && /\s/.test(s[i])) i++; };
  skipWs();
  while (i < s.length) {
    if (s[i] === '"') {
      i++;
      let val = '';
      let closed = false;
      while (i < s.length) {
        const ch = s[i++];
        if (ch === '\\') {
          if (i >= s.length) throw new Error(`invalid TOML in ${file}:${lineNo}: unterminated escape`);
          const esc = s[i++];
          const simple = { b: '\b', t: '\t', n: '\n', f: '\f', r: '\r', '"': '"', '\\': '\\' };
          if (Object.hasOwn(simple, esc)) val += simple[esc];
          else if (esc === 'u' || esc === 'U') {
            const len = esc === 'u' ? 4 : 8;
            const hex = s.slice(i, i + len);
            if (hex.length !== len || !/^[0-9a-fA-F]+$/.test(hex)) throw new Error(`invalid TOML in ${file}:${lineNo}: bad unicode escape`);
            val += String.fromCodePoint(parseInt(hex, 16));
            i += len;
          } else throw new Error(`invalid TOML in ${file}:${lineNo}: bad escape \\${esc}`);
        } else if (ch === '"') { closed = true; break; }
        else if (ch === '\n') throw new Error(`invalid TOML in ${file}:${lineNo}: newline in quoted key`);
        else val += ch;
      }
      if (!closed) throw new Error(`invalid TOML in ${file}:${lineNo}: unterminated quoted key`);
      parts.push(val);
    } else if (s[i] === "'") {
      i++;
      const begin = i;
      while (i < s.length && s[i] !== "'") i++;
      if (i >= s.length) throw new Error(`invalid TOML in ${file}:${lineNo}: unterminated literal key`);
      parts.push(s.slice(begin, i));
      i++;
    } else {
      const begin = i;
      while (i < s.length && /[A-Za-z0-9_-]/.test(s[i])) i++;
      if (i === begin) throw new Error(`invalid TOML in ${file}:${lineNo}: invalid key`);
      parts.push(s.slice(begin, i));
    }
    skipAllWs();
    if (s[i] === '.') {
      i++;
      skipAllWs();
      if (i >= s.length) throw new Error(`invalid TOML in ${file}:${lineNo}: missing key after dot`);
      continue;
    }
    break;
  }
  return { parts, index: i };
}

function findTomlEquals(line) {
  let quote = null;
  let triple = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote) {
      if (quote === '"' && ch === '\\' && !triple) { i++; continue; }
      if (triple) {
        if (ch === quote && line[i + 1] === quote && line[i + 2] === quote) { quote = null; triple = false; i += 2; }
      } else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") {
      if (line[i + 1] === ch && line[i + 2] === ch) { quote = ch; triple = true; i += 2; }
      else { quote = ch; triple = false; }
      continue;
    }
    if (ch === '=') return i;
  }
  return -1;
}

function scanTomlValue(line, state, file, lineNo) {
  const stack = state.stack;
  let i = 0;
  while (i < line.length) {
    const ch = line[i];
    if (state.quote) {
      if (state.triple) {
        if (ch === state.quote && line[i + 1] === state.quote && line[i + 2] === state.quote) {
          state.quote = null; state.triple = false; i += 3;
        } else i++;
      } else if (state.quote === '"' && ch === '\\') {
        i += 2;
      } else if (ch === state.quote) {
        state.quote = null; i++;
      } else if (ch === '\n') {
        throw new Error(`invalid TOML in ${file}:${lineNo}: newline in string`);
      } else i++;
      continue;
    }
    if (ch === '#') break;
    if (ch === '"' || ch === "'") {
      if (line[i + 1] === ch && line[i + 2] === ch) { state.quote = ch; state.triple = true; i += 3; }
      else { state.quote = ch; state.triple = false; i++; }
      continue;
    }
    if (ch === '[' || ch === '{') { stack.push(ch === '[' ? ']' : '}'); i++; continue; }
    if (ch === ']' || ch === '}') {
      const want = stack.pop();
      if (want !== ch) throw new Error(`invalid TOML in ${file}:${lineNo}: mismatched ${ch}`);
      i++; continue;
    }
    i++;
  }
  if (state.quote && !state.triple) throw new Error(`invalid TOML in ${file}:${lineNo}: unterminated string`);
}

/** Conservative TOML sanity validation + detection of any mcp_servers.bloodlang definition. */
export function analyzeToml(text, file = '<toml>') {
  const lines = String(text).replace(/^\uFEFF/, '').split(/\r?\n/);
  const state = { stack: [], quote: null, triple: false };
  let currentTable = [];
  let hasBloodlangDefinition = false;
  const seenTables = new Set();
  const isTargetPath = (parts) => parts.length >= 2 && parts[0] === 'mcp_servers' && parts[1] === 'bloodlang';
  for (let idx = 0; idx < lines.length; idx++) {
    const lineNo = idx + 1;
    const line = lines[idx];
    if (state.stack.length === 0 && !state.quote) {
      const trimmed = line.trim();
      if (trimmed === '' || trimmed.startsWith('#')) continue;
      if (trimmed.startsWith('[')) {
        let i = line.indexOf('[') + 1;
        let isArray = false;
        if (line[i] === '[') { isArray = true; i++; }
        const parsed = parseTomlKeyPath(line, i, file, lineNo);
        if (!parsed.parts.length) throw new Error(`invalid TOML in ${file}:${lineNo}: empty table header`);
        i = parsed.index;
        while (i < line.length && (line[i] === ' ' || line[i] === '\t')) i++;
        const close = isArray ? ']]' : ']';
        if (line.slice(i, i + close.length) !== close) throw new Error(`invalid TOML in ${file}:${lineNo}: malformed table header`);
        i += close.length;
        const rest = line.slice(i).trim();
        if (rest !== '' && !rest.startsWith('#')) throw new Error(`invalid TOML in ${file}:${lineNo}: trailing text after table header`);
        const key = JSON.stringify(parsed.parts);
        if (!isArray) {
          if (seenTables.has(key)) throw new Error(`invalid TOML in ${file}:${lineNo}: duplicate table [${parsed.parts.join('.')}]`);
          seenTables.add(key);
        }
        currentTable = parsed.parts;
        if (isTargetPath(currentTable)) hasBloodlangDefinition = true;
        continue;
      }
      const eq = findTomlEquals(trimmed);
      if (eq < 0) throw new Error(`invalid TOML in ${file}:${lineNo}: expected key = value or [table]`);
      const keyText = trimmed.slice(0, eq).trim();
      if (!keyText) throw new Error(`invalid TOML in ${file}:${lineNo}: missing key`);
      const parsedKey = parseTomlKeyPath(keyText, 0, file, lineNo);
      if (keyText.slice(parsedKey.index).trim() !== '' || !parsedKey.parts.length) {
        throw new Error(`invalid TOML in ${file}:${lineNo}: malformed key`);
      }
      const fullPath = [...currentTable, ...parsedKey.parts];
      if (isTargetPath(fullPath)) hasBloodlangDefinition = true;
      const value = trimmed.slice(eq + 1).trim();
      if (value === '' || value.startsWith('#')) throw new Error(`invalid TOML in ${file}:${lineNo}: missing value`);
      scanTomlValue(value, state, file, lineNo);
    } else {
      scanTomlValue(line, state, file, lineNo);
    }
    if (state.quote && !state.triple) throw new Error(`invalid TOML in ${file}:${lineNo}: unterminated string`);
  }
  if (state.stack.length > 0) throw new Error(`invalid TOML in ${file}: unclosed ${state.stack[state.stack.length - 1] === ']' ? '[' : '{'}`);
  if (state.quote) throw new Error(`invalid TOML in ${file}: unterminated multiline string`);
  return { hasBloodlangDefinition };
}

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
  if (exists) analyzeToml(original, file);
  const block = codexBlock(server);
  const start = original.indexOf(CODEX_START);
  const end = original.indexOf(CODEX_END);
  let next;
  if (start >= 0 || end >= 0) {
    if (start < 0 || end < 0 || end < start) {
      throw new Error(`malformed managed bloodlang block markers in ${file}`);
    }
    const without = original.slice(0, start) + original.slice(end + CODEX_END.length);
    const outside = analyzeToml(without, file);
    if (outside.hasBloodlangDefinition) {
      throw new Error(`invalid TOML in ${file}: mcp_servers.bloodlang is already defined outside the managed block`);
    }
    next = original.slice(0, start) + block + original.slice(end + CODEX_END.length);
    if (next === original) {
      log(`codex: already registered in ${file}`);
      return 'already';
    }
  } else {
    const analysis = analyzeToml(original, file);
    if (analysis.hasBloodlangDefinition) {
      log(`codex: mcp_servers.bloodlang already defined in ${file}; leaving untouched`);
      return 'already';
    }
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

function isMainModule() {
  if (!process.argv[1]) return false;
  try {
    return realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url));
  } catch {
    return false;
  }
}
if (isMainModule()) {
  process.exitCode = main();
}
