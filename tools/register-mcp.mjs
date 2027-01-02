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

function tomlError(file, lineNo, message) {
  return new Error(`invalid TOML in ${file}:${lineNo}: ${message}`);
}

function isValidTomlDate(year, month, day) {
  if (month < 1 || month > 12 || day < 1) return false;
  const leap = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
  const days = [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
  return day <= days[month - 1];
}

function isValidTomlTime(hour, minute, second) {
  return hour >= 0 && hour <= 23 && minute >= 0 && minute <= 59 && second >= 0 && second <= 60;
}

function isValidTomlDateToken(token) {
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(token);
  if (m) return isValidTomlDate(Number(m[1]), Number(m[2]), Number(m[3]));
  m = /^(\d{2}):(\d{2}):(\d{2})(?:\.\d+)?$/.exec(token);
  if (m) return isValidTomlTime(Number(m[1]), Number(m[2]), Number(m[3]));
  m = /^(\d{4})-(\d{2})-(\d{2})[Tt ](\d{2}):(\d{2}):(\d{2})(?:\.\d+)?(?:[Zz]|([+-])(\d{2}):(\d{2}))?$/.exec(token);
  if (m) {
    if (!isValidTomlDate(Number(m[1]), Number(m[2]), Number(m[3]))) return false;
    if (!isValidTomlTime(Number(m[4]), Number(m[5]), Number(m[6]))) return false;
    if (m[9] !== undefined) {
      if (Number(m[9]) > 23 || Number(m[10]) > 59) return false;
    }
    return true;
  }
  return false;
}

function isValidTomlScalar(token) {
  if (token === 'true' || token === 'false') return true;
  if (/^[+-]?(?:0|[1-9](?:_?\d)*)$/.test(token)) return true;
  if (/^0x[0-9A-Fa-f](?:_?[0-9A-Fa-f])*$/.test(token)) return true;
  if (/^0o[0-7](?:_?[0-7])*$/.test(token)) return true;
  if (/^0b[01](?:_?[01])*$/.test(token)) return true;
  if (/^[+-]?(?:inf|nan)$/.test(token)) return true;
  if (/^[+-]?(?:0|[1-9](?:_?\d)*)(?:(?:\.\d(?:_?\d)*)(?:[eE][+-]?\d(?:_?\d)*)?|(?:[eE][+-]?\d(?:_?\d)*))$/.test(token)) return true;
  if (/^\d{4}-\d{2}-\d{2}/.test(token) || /^\d{2}:\d{2}:\d{2}/.test(token)) return isValidTomlDateToken(token);
  return false;
}

function makeTomlTable(explicit = false) {
  return { kind: 'table', explicit, children: new Map() };
}

function makeTomlArrayTable() {
  return { kind: 'array-table', instances: [] };
}

class TomlParser {
  constructor(text, file) {
    this.file = file;
    this.src = String(text).replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
    this.i = 0;
    this.line = 1;
    this.hasBloodlangDefinition = false;
  }

  error(message, lineNo = this.line) {
    throw tomlError(this.file, lineNo, message);
  }

  eof() { return this.i >= this.src.length; }
  peek(offset = 0) { return this.src[this.i + offset]; }

  advance(count = 1) {
    for (let k = 0; k < count; k++) {
      if (this.src[this.i] === '\n') this.line += 1;
      this.i += 1;
    }
  }

  skipSpaces() {
    while (this.peek() === ' ' || this.peek() === '\t') this.advance();
  }

  skipComment() {
    if (this.peek() !== '#') return;
    while (!this.eof() && this.peek() !== '\n') {
      const ch = this.peek();
      const cp = ch.codePointAt(0);
      if ((cp < 0x20 && ch !== '\t') || cp === 0x7f) {
        this.error(`illegal control character U+${cp.toString(16).padStart(4, '0')} in comment`);
      }
      this.advance();
    }
  }

  skipLineEndOrEof() {
    this.skipSpaces();
    this.skipComment();
    if (this.eof()) return;
    if (this.peek() === '\n') { this.advance(); return; }
    this.error('expected newline after statement');
  }

  skipArrayWs() {
    while (!this.eof()) {
      const ch = this.peek();
      if (ch === ' ' || ch === '\t' || ch === '\n') { this.advance(); continue; }
      if (ch === '#') { this.skipComment(); continue; }
      break;
    }
  }

  markTarget(parts) {
    if (parts.length >= 2 && parts[0] === 'mcp_servers' && parts[1] === 'bloodlang') {
      this.hasBloodlangDefinition = true;
    }
  }

  parseEscape(multiline) {
    const lineNo = this.line;
    this.advance();
    if (this.eof()) this.error('unterminated escape', lineNo);
    const esc = this.peek();
    const simple = { b: '\b', t: '\t', n: '\n', f: '\f', r: '\r', '"': '"', '\\': '\\' };
    if (Object.hasOwn(simple, esc)) {
      this.advance();
      return simple[esc];
    }
    if (esc === 'u' || esc === 'U') {
      const len = esc === 'u' ? 4 : 8;
      this.advance();
      let hex = '';
      for (let k = 0; k < len; k++) {
        const c = this.peek();
        if (!c || !/[0-9a-fA-F]/.test(c)) this.error('bad unicode escape', lineNo);
        hex += c;
        this.advance();
      }
      const cp = parseInt(hex, 16);
      if (!Number.isFinite(cp) || cp > 0x10ffff || (cp >= 0xd800 && cp <= 0xdfff)) {
        this.error('invalid unicode scalar', lineNo);
      }
      return String.fromCodePoint(cp);
    }
    if (multiline && (esc === '\n' || esc === ' ' || esc === '\t')) {
      while (this.peek() === ' ' || this.peek() === '\t') this.advance();
      if (this.peek() !== '\n') this.error('bad escape', lineNo);
      while (this.peek() === ' ' || this.peek() === '\t' || this.peek() === '\n') this.advance();
      return '';
    }
    this.error(`bad escape \\${esc}`, lineNo);
  }

  parseMultilineString(quote) {
    this.advance(3);
    if (this.peek() === '\n') this.advance();
    let value = '';
    while (!this.eof()) {
      const ch = this.peek();
      if (quote === '"' && ch === '\\') {
        value += this.parseEscape(true);
        continue;
      }
      if (ch === quote) {
        let count = 0;
        while (this.peek(count) === quote) count += 1;
        if (count >= 3) {
          if (count > 5) this.error('too many quotes in multiline string');
          value += quote.repeat(count - 3);
          this.advance(count);
          return value;
        }
        value += quote.repeat(count);
        this.advance(count);
        continue;
      }
      if (ch !== '\n') {
        const cp = ch.codePointAt(0);
        if ((cp < 0x20 && ch !== '\t') || cp === 0x7f) {
          this.error(`illegal control character U+${cp.toString(16).padStart(4, '0')} in string`);
        }
      }
      value += ch;
      this.advance();
    }
    this.error('unterminated multiline string');
  }

  parseBasicString() {
    if (this.peek(1) === '"' && this.peek(2) === '"') return this.parseMultilineString('"');
    this.advance();
    let value = '';
    while (!this.eof()) {
      const ch = this.peek();
      if (ch === '"') { this.advance(); return value; }
      if (ch === '\n') this.error('newline in string');
      if (ch === '\\') { value += this.parseEscape(false); continue; }
      const cp = ch.codePointAt(0);
      if ((cp < 0x20 && ch !== '\t') || cp === 0x7f) {
        this.error(`illegal control character U+${cp.toString(16).padStart(4, '0')} in string`);
      }
      value += ch;
      this.advance();
    }
    this.error('unterminated string');
  }

  parseLiteralString() {
    if (this.peek(1) === "'" && this.peek(2) === "'") return this.parseMultilineString("'");
    this.advance();
    let value = '';
    while (!this.eof()) {
      const ch = this.peek();
      if (ch === "'") { this.advance(); return value; }
      if (ch === '\n') this.error('newline in string');
      const cp = ch.codePointAt(0);
      if ((cp < 0x20 && ch !== '\t') || cp === 0x7f) {
        this.error(`illegal control character U+${cp.toString(16).padStart(4, '0')} in string`);
      }
      value += ch;
      this.advance();
    }
    this.error('unterminated string');
  }

  parseKeyPath() {
    const parts = [];
    const startLine = this.line;
    while (true) {
      this.skipSpaces();
      const ch = this.peek();
      if (ch === '"') {
        if (this.peek(1) === '"' && this.peek(2) === '"') this.error('multiline string is not valid as a key', startLine);
        parts.push(this.parseBasicString());
      } else if (ch === "'") {
        if (this.peek(1) === "'" && this.peek(2) === "'") this.error('multiline string is not valid as a key', startLine);
        parts.push(this.parseLiteralString());
      } else {
        const begin = this.i;
        while (/[A-Za-z0-9_-]/.test(this.peek() ?? '')) this.advance();
        if (this.i === begin) this.error('invalid key', startLine);
        parts.push(this.src.slice(begin, this.i));
      }
      this.skipSpaces();
      if (this.peek() === '.') {
        this.advance();
        continue;
      }
      break;
    }
    if (!parts.length) this.error('empty key', startLine);
    return parts;
  }

  parseArray(basePath) {
    this.advance();
    this.skipArrayWs();
    if (this.peek() === ']') { this.advance(); return; }
    while (true) {
      this.skipArrayWs();
      if (this.eof()) this.error('unclosed [');
      this.parseValue(basePath);
      this.skipArrayWs();
      const ch = this.peek();
      if (ch === ',') {
        this.advance();
        this.skipArrayWs();
        if (this.peek() === ']') { this.advance(); return; }
        continue;
      }
      if (ch === ']') { this.advance(); return; }
      this.error('expected , or ] in array');
    }
  }

  parseInlineTable(basePath) {
    this.advance();
    const local = makeTomlTable(true);
    this.skipSpaces();
    if (this.peek() === '}') { this.advance(); return; }
    while (true) {
      this.skipSpaces();
      if (this.peek() === '\n' || this.peek() === '#' || this.eof()) {
        this.error('newline or comment in inline table');
      }
      const keyLine = this.line;
      const keys = this.parseKeyPath();
      this.skipSpaces();
      if (this.peek() !== '=') this.error("expected '=' after key", keyLine);
      this.advance();
      this.skipSpaces();
      const fullPath = [...basePath, ...keys];
      for (let k = 1; k <= fullPath.length; k++) this.markTarget(fullPath.slice(0, k));
      const value = this.parseValue(fullPath);
      this.assignKey(local, basePath, keys, value, keyLine);
      this.skipSpaces();
      const ch = this.peek();
      if (ch === ',') {
        this.advance();
        this.skipSpaces();
        if (this.peek() === '}') this.error('trailing comma in inline table');
        continue;
      }
      if (ch === '}') { this.advance(); return; }
      this.error("expected ',' or '}' in inline table");
    }
  }

  parseValue(basePath) {
    this.skipSpaces();
    const ch = this.peek();
    if (ch === undefined || ch === '\n' || ch === '#') this.error('missing value');
    if (ch === '"') { this.parseBasicString(); return { kind: 'value' }; }
    if (ch === "'") { this.parseLiteralString(); return { kind: 'value' }; }
    if (ch === '[') { this.parseArray(basePath); return { kind: 'value' }; }
    if (ch === '{') { this.parseInlineTable(basePath); return { kind: 'value' }; }
    const start = this.i;
    while (!this.eof() && !/[\s,\]#}]/.test(this.peek())) this.advance();
    let token = this.src.slice(start, this.i);
    if (token === '') this.error('missing value');
    if (/^\d{4}-\d{2}-\d{2}$/.test(token) && this.peek() === ' ') {
      let j = this.i;
      while (this.src[j] === ' ' || this.src[j] === '\t') j += 1;
      const m = /^\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:[Zz]|[+-]\d{2}:\d{2})?/.exec(this.src.slice(j));
      if (m) {
        token = `${token} ${m[0]}`;
        this.advance((j - this.i) + m[0].length);
      }
    }
    if (!isValidTomlScalar(token)) this.error(`invalid value ${JSON.stringify(token.slice(0, 40))}`);
    return { kind: 'value' };
  }

  assignKey(table, basePath, keys, valueNode, lineNo) {
    let node = table;
    const pathSoFar = [...basePath];
    for (let idx = 0; idx < keys.length - 1; idx++) {
      const part = keys[idx];
      pathSoFar.push(part);
      this.markTarget(pathSoFar);
      let child = node.children.get(part);
      if (!child) {
        child = makeTomlTable(false);
        child.dotted = true;
        node.children.set(part, child);
      } else if (child.kind !== 'table') {
        this.error(`cannot redefine ${JSON.stringify(pathSoFar.join('.'))} as table`, lineNo);
      }
      node = child;
    }
    const last = keys[keys.length - 1];
    pathSoFar.push(last);
    this.markTarget(pathSoFar);
    if (node.children.has(last)) {
      const existing = node.children.get(last);
      if (existing.kind === 'table' || existing.kind === 'array-table') {
        this.error(`cannot redefine table ${JSON.stringify(pathSoFar.join('.'))} as key`, lineNo);
      }
      this.error(`duplicate key ${JSON.stringify(pathSoFar.join('.'))}`, lineNo);
    }
    node.children.set(last, valueNode);
  }

  parseTableHeader() {
    const lineNo = this.line;
    this.advance();
    let isArray = false;
    if (this.peek() === '[') { isArray = true; this.advance(); }
    this.skipSpaces();
    if (this.peek() === ']') this.error('empty table header', lineNo);
    const parts = this.parseKeyPath();
    this.skipSpaces();
    if (isArray) {
      if (this.peek() !== ']' || this.peek(1) !== ']') this.error('malformed array table header', lineNo);
      this.advance(2);
    } else {
      if (this.peek() !== ']') this.error('malformed table header', lineNo);
      this.advance();
    }
    this.skipLineEndOrEof();
    return { parts, isArray, lineNo };
  }

  resolveTableHeader(root, parts, isArray, lineNo) {
    let node = root;
    const pathSoFar = [];
    for (let idx = 0; idx < parts.length; idx++) {
      const part = parts[idx];
      const last = idx === parts.length - 1;
      pathSoFar.push(part);
      this.markTarget(pathSoFar);
      if (!last) {
        let child = node.children.get(part);
        if (!child) {
          child = makeTomlTable(false);
          node.children.set(part, child);
        } else if (child.kind === 'array-table') {
          if (!child.instances.length) this.error('empty array table', lineNo);
          child = child.instances[child.instances.length - 1];
        } else if (child.kind !== 'table') {
          this.error(`cannot redefine key ${parts.slice(0, idx + 1).join('.')} as table`, lineNo);
        }
        node = child;
        continue;
      }
      if (isArray) {
        let child = node.children.get(part);
        if (!child) {
          child = makeTomlArrayTable();
          node.children.set(part, child);
        } else if (child.kind !== 'array-table') {
          this.error(`cannot redefine ${parts.join('.')} as array of tables`, lineNo);
        }
        const instance = makeTomlTable(true);
        child.instances.push(instance);
        node = instance;
      } else {
        const child = node.children.get(part);
        if (!child) {
          node.children.set(part, makeTomlTable(true));
          node = node.children.get(part);
        } else if (child.kind === 'array-table') {
          this.error(`cannot redefine ${parts.join('.')} as table`, lineNo);
        } else if (child.kind !== 'table') {
          this.error(`cannot redefine key ${parts.join('.')} as table`, lineNo);
        } else if (child.dotted) {
          this.error(`cannot declare dotted-key table [${parts.join('.')}] again`, lineNo);
        } else if (child.explicit) {
          this.error(`duplicate table [${parts.join('.')}]`, lineNo);
        } else {
          child.explicit = true;
          node = child;
        }
      }
    }
    return { node, path: parts };
  }

  parse() {
    const root = makeTomlTable(true);
    let currentTable = root;
    let currentPath = [];
    while (!this.eof()) {
      while (!this.eof()) {
        const ch = this.peek();
        if (ch === ' ' || ch === '\t' || ch === '\n') { this.advance(); continue; }
        if (ch === '#') { this.skipComment(); continue; }
        break;
      }
      if (this.eof()) break;
      if (this.peek() === '[') {
        const { parts, isArray, lineNo } = this.parseTableHeader();
        const resolved = this.resolveTableHeader(root, parts, isArray, lineNo);
        currentTable = resolved.node;
        currentPath = resolved.path;
        continue;
      }
      const lineNo = this.line;
      const keys = this.parseKeyPath();
      this.skipSpaces();
      if (this.peek() !== '=') this.error("expected '=' after key", lineNo);
      this.advance();
      this.skipSpaces();
      const value = this.parseValue([...currentPath, ...keys]);
      this.assignKey(currentTable, currentPath, keys, value, lineNo);
      this.skipLineEndOrEof();
    }
    return this.hasBloodlangDefinition;
  }
}

/** Conservative in-process TOML parser/validator + detection of any mcp_servers.bloodlang definition. */
export function analyzeToml(text, file = '<toml>') {
  const parser = new TomlParser(text, file);
  return { hasBloodlangDefinition: parser.parse() };
}

const CODEX_START = '# >>> bloodlang mcp >>>';
const CODEX_END = '# <<< bloodlang mcp <<<';

/** Locate managed markers only on full lines outside multiline strings and inline comments. */
export function findManagedMarkers(text, startMarker = CODEX_START, endMarker = CODEX_END) {
  const src = String(text);
  const starts = [];
  const ends = [];
  let quote = null;
  let triple = false;
  let offset = 0;
  const lines = src.split('\n');
  for (let idx = 0; idx < lines.length; idx++) {
    const rawLine = lines[idx];
    const line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine;
    const lineStart = offset;
    const lineEnd = lineStart + line.length;
    offset = lineStart + rawLine.length + 1;
    if (!triple) {
      const trimmed = line.trim();
      if (trimmed === startMarker) starts.push({ offset: lineStart, end: lineEnd, line: idx + 1 });
      else if (trimmed === endMarker) ends.push({ offset: lineStart, end: lineEnd, line: idx + 1 });
    }
    let i = 0;
    while (i < line.length) {
      const ch = line[i];
      if (triple) {
        if (quote === '"' && ch === '\\') { i += 2; continue; }
        if (ch === quote && line[i + 1] === quote && line[i + 2] === quote) {
          quote = null;
          triple = false;
          let count = 3;
          while (line[i + count] === ch) count += 1;
          i += count;
          continue;
        }
        i += 1;
        continue;
      }
      if (ch === '#') break;
      if (ch === '"' || ch === "'") {
        if (line[i + 1] === ch && line[i + 2] === ch) {
          quote = ch;
          triple = true;
          i += 3;
          continue;
        }
        const single = ch;
        i += 1;
        while (i < line.length) {
          if (single === '"' && line[i] === '\\') { i += 2; continue; }
          if (line[i] === single) { i += 1; break; }
          i += 1;
        }
        continue;
      }
      i += 1;
    }
  }
  return { starts, ends };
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
  const markers = findManagedMarkers(original);
  const hasMarkers = markers.starts.length > 0 || markers.ends.length > 0;
  let next;
  if (hasMarkers) {
    if (markers.starts.length !== 1 || markers.ends.length !== 1 || markers.ends[0].offset < markers.starts[0].offset) {
      throw new Error(`malformed managed bloodlang block markers in ${file}`);
    }
    const start = markers.starts[0].offset;
    const end = markers.ends[0].end;
    const without = original.slice(0, start) + original.slice(end);
    const outside = analyzeToml(without, file);
    if (outside.hasBloodlangDefinition) {
      throw new Error(`invalid TOML in ${file}: mcp_servers.bloodlang is already defined outside the managed block`);
    }
    next = original.slice(0, start) + block + original.slice(end);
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
