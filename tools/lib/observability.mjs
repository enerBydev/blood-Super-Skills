// Blood SuperSkill — zero-dependency observability core (Node >=20).
// Run/span context, append-only JSONL traces, per-run metrics, redaction and
// injectable clock/id for deterministic tests. Never writes inside the
// installed package unless BLOODLANG_OBSERVABILITY_DIR overrides the default.
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { createHash, randomUUID } from 'node:crypto';
import { AsyncLocalStorage } from 'node:async_hooks';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';

export const TRACE_SCHEMA = 1;
export const DEFAULT_SERVICE = 'bloodlang';
export const OBSERVABILITY_DIR_ENV = 'BLOODLANG_OBSERVABILITY_DIR';
export const DEFAULT_OBSERVABILITY_DIRNAME = 'bloodlang-observability';
export const TRACES_DIRNAME = 'traces';
export const METRICS_DIRNAME = 'metrics';
export const MAX_REDACTION_DEPTH = 4;

export function defaultObservabilityDir() {
  return join(tmpdir(), DEFAULT_OBSERVABILITY_DIRNAME);
}

export function resolveObservabilityDir(env = process.env) {
  const raw = env?.[OBSERVABILITY_DIR_ENV];
  if (typeof raw === 'string' && raw.trim()) return resolve(raw.trim());
  return defaultObservabilityDir();
}

export function round3(n) {
  const v = Number(n);
  if (!Number.isFinite(v)) return 0;
  return Math.round(v * 1000) / 1000;
}

export function sha256Hex(value) {
  return createHash('sha256').update(String(value)).digest('hex');
}

export function shortHash(value, length = 12) {
  return sha256Hex(value).slice(0, length);
}

export function redactString(value) {
  const s = String(value);
  return `[redacted len=${s.length} sha256=${shortHash(s)}]`;
}

function isRedactionMarker(value) {
  return typeof value === 'string' && /^\[redacted\b/.test(value);
}

const SECRET_VALUE_PATTERNS = [
  [/\b(Bearer|Basic)\s+[A-Za-z0-9._~+/=-]+/gi, '$1 [redacted]'],
  [/\b(?:sk|pk|rk)-[A-Za-z0-9_-]{6,}\b/g, '[redacted]'],
  [/\bgh[pousr]_[A-Za-z0-9]{10,}\b/g, '[redacted]'],
  [/\bgithub_pat_[A-Za-z0-9_]{10,}\b/g, '[redacted]'],
  [/\bAKIA[0-9A-Z]{16}\b/g, '[redacted]'],
  [/\bxox[baprs]-[A-Za-z0-9-]{6,}\b/g, '[redacted]'],
  [/\b((?:api[_-]?key|access[_-]?token|auth[_-]?token|refresh[_-]?token|token|secret|password|passwd|authorization|cookie)\b\s*[:=]\s*)[^\s,;]+/gi, '$1[redacted]'],
];

const SECRET_TEST_RE = /(?:\b(?:Bearer|Basic)\s+\S+|\b(?:sk|pk|rk)-[A-Za-z0-9_-]{6,}|\bgh[pousr]_[A-Za-z0-9]{10,}|\bgithub_pat_[A-Za-z0-9_]{10,}|\bAKIA[0-9A-Z]{16}|\bxox[baprs]-[A-Za-z0-9-]{6,}|\b(?:api[_-]?key|token|secret|password|passwd|authorization|cookie)\s*[:=]\s*\S+)/i;

export function hasSecretPattern(value) {
  SECRET_TEST_RE.lastIndex = 0;
  return SECRET_TEST_RE.test(String(value));
}

const PATH_START_RE = /(?<![\w.-])(?:\\\\[^\\\s/]+\\[^\s:,;)"']*|\b[A-Za-z]:\\[^\s:,;)"']*|\/(?:[\w.@+-]+\/)*[\w.@+-]+|(?:\.{1,2}\/)+(?:[\w.@+-]+\/)*[\w.@+-]+|(?:[\w.@+-]+\/)+[\w.@+-]+)/g;
const PATH_EXT_RE = /[A-Za-z0-9_@+(),-]+\.[A-Za-z][A-Za-z0-9]{0,9}$/;
const PATH_TOKEN_CHAR_RE = /[A-Za-z0-9_.@+~\/\\(),-]/;
const PATH_TOKEN_START_RE = /[A-Za-z0-9_@+~.(\\-]/;
const BARE_ROOT_PATH_RE = /^\/[^/\\]+$/;
const BARE_REL_PATH_RE = /^\.{1,2}\/[^/\\]+$/;
const PATH_STOP_WORDS = new Set([
  'and', 'or', 'but', 'nor', 'with', 'without', 'while', 'whilst', 'when', 'where',
  'which', 'that', 'then', 'than', 'so', 'yet', 'for', 'from', 'into', 'onto',
  'to', 'of', 'in', 'on', 'at', 'by', 'as', 'via', 'per', 'after', 'before',
  'during', 'since', 'until', 'because', 'although', 'though', 'if', 'unless',
  'whether', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'am', 'do',
  'does', 'did', 'done', 'has', 'have', 'had', 'having', 'can', 'could',
  'should', 'would', 'will', 'shall', 'may', 'might', 'must', 'not', 'no',
  'cannot', 'failed', 'failure', 'failures', 'error', 'errors', 'errno',
  'reading', 'writing', 'opening', 'closing', 'missing', 'found', 'denied',
  'permission', 'invalid', 'unexpected', 'now', 'here', 'there', 'please',
  'however', 'already', 'still', 'exists', 'exist',
]);

function trimPathEnd(s, start, end) {
  let e = end;
  while (e > start) {
    const ch = s[e - 1];
    if (ch === ',' || ch === ';' || ch === '.') { e -= 1; continue; }
    if (ch === ')' || ch === '(') {
      const sub = s.slice(start, e);
      let opens = 0;
      let closes = 0;
      for (const c of sub) {
        if (c === '(') opens += 1;
        else if (c === ')') closes += 1;
      }
      if ((ch === ')' && closes > opens) || (ch === '(' && opens > closes)) { e -= 1; continue; }
    }
    break;
  }
  return e;
}

function trimTokenWord(word) {
  let w = word.replace(/[,;.]+$/, '');
  while (w.endsWith(')')) {
    let opens = 0;
    let closes = 0;
    for (const c of w) {
      if (c === '(') opens += 1;
      else if (c === ')') closes += 1;
    }
    if (closes <= opens) break;
    w = w.slice(0, -1);
  }
  return w;
}

function hasUnmatchedCloseParen(word) {
  let opens = 0;
  let closes = 0;
  for (const c of word) {
    if (c === '(') opens += 1;
    else if (c === ')') closes += 1;
  }
  return closes > opens;
}

function extendPathTokens(s, start, baseEnd) {
  let end = baseEnd;
  while (end < s.length && PATH_TOKEN_CHAR_RE.test(s[end])) end += 1;
  if (BARE_ROOT_PATH_RE.test(s.slice(start, baseEnd)) || BARE_REL_PATH_RE.test(s.slice(start, baseEnd))) {
    return trimPathEnd(s, start, end);
  }
  // Trailing sentence punctuation right after the path is not part of it.
  const trimmedContiguous = trimPathEnd(s, start, end);
  if (trimmedContiguous < end) return trimmedContiguous;
  const tokens = [];
  let pos = end;
  while (s[pos] === ' ') {
    const tokenStart = pos + 1;
    if (!PATH_TOKEN_START_RE.test(s[tokenStart] ?? '')) break;
    let tokenEnd = tokenStart;
    while (tokenEnd < s.length && PATH_TOKEN_CHAR_RE.test(s[tokenEnd])) tokenEnd += 1;
    if (tokenEnd === tokenStart) break;
    const rawWord = s.slice(tokenStart, tokenEnd);
    const word = trimTokenWord(rawWord);
    const endsSentence = /[,;.!?]$/.test(rawWord) || (rawWord.endsWith(')') && hasUnmatchedCloseParen(rawWord));
    tokens.push({
      start: tokenStart,
      end: tokenEnd,
      word,
      hasExt: PATH_EXT_RE.test(word),
      hasSlash: word.includes('/') || word.includes('\\'),
      endsSentence,
    });
    if (tokens.length >= 12 || endsSentence) { pos = tokenEnd; break; }
    pos = tokenEnd;
    if (s[pos] !== ' ') break;
  }
  if (!tokens.length) return trimPathEnd(s, start, end);
  // Consume through the first extension-bearing token so multi-word filenames
  // (/home/alice/My Secret File.pdf, /tmp/public folder/file name with spaces.md)
  // are fully scrubbed while trailing prose ("and", "failed") is preserved.
  // A stop word before the extension stops prose ("while reading config.json")
  // unless the filename already continued through a slash token ("folder/file
  // name with spaces.md") and no second stop word separates it from the ext.
  const extIdx = tokens.findIndex((t) => t.hasExt);
  if (extIdx >= 0) {
    const firstStopIdx = tokens.findIndex((t, i) => i < extIdx && PATH_STOP_WORDS.has(t.word.toLowerCase()));
    let useExt = true;
    if (firstStopIdx >= 0) {
      const slashBefore = tokens.slice(0, firstStopIdx).some((t) => t.hasSlash);
      const secondStop = tokens.slice(firstStopIdx + 1, extIdx).some((t) => PATH_STOP_WORDS.has(t.word.toLowerCase()));
      if (!slashBefore || secondStop) useExt = false;
    }
    if (useExt) return trimPathEnd(s, start, tokens[extIdx].end);
  }
  // Multi-segment paths with spaces and no extension (e.g. /home/alice/My Secret
  // Folder, /tmp/my folder/v1.2 report final) extend until a connector/stop word
  // or sentence punctuation; bare /etc was already guarded above.
  let consumeEnd = end;
  for (const token of tokens) {
    if (PATH_STOP_WORDS.has(token.word.toLowerCase())) break;
    consumeEnd = token.end;
    if (token.endsSentence) break;
  }
  return trimPathEnd(s, start, consumeEnd);
}

function scrubPaths(s) {
  PATH_START_RE.lastIndex = 0;
  let out = '';
  let last = 0;
  let match;
  while ((match = PATH_START_RE.exec(s)) !== null) {
    const start = match.index;
    const baseEnd = start + match[0].length;
    const extendedEnd = extendPathTokens(s, start, baseEnd);
    out += s.slice(last, start) + '<path>';
    last = extendedEnd;
    PATH_START_RE.lastIndex = Math.max(extendedEnd, start + 1);
    if (extendedEnd <= start) break;
  }
  if (last === 0) return s;
  return out + s.slice(last);
}

/** Remove secrets and path-like strings from free-form text (errors, details). */
export function sanitizeText(value, { maxLength = 300 } = {}) {
  let s = value instanceof Error ? (value.message || value.name || 'Error') : String(value ?? '');
  s = s.replace(/\s+/g, ' ').trim();
  for (const [re, replacement] of SECRET_VALUE_PATTERNS) s = s.replace(re, replacement);
  s = scrubPaths(s);
  if (s.length > maxLength) s = `${s.slice(0, Math.max(0, maxLength - 1))}…`;
  return s;
}

export function sanitizeError(error) {
  const raw = error instanceof Error
    ? `${error.name && error.name !== 'Error' ? `${error.name}: ` : ''}${error.message || 'Error'}`
    : typeof error === 'string' ? error : safeJson(error);
  return sanitizeText(raw, { maxLength: 240 });
}

/** Like sanitizeError, but also scrubs known raw argument strings before sanitizing. */
export function sanitizeErrorWithSecrets(error, secrets = []) {
  const raw = error instanceof Error
    ? `${error.name && error.name !== 'Error' ? `${error.name}: ` : ''}${error.message || 'Error'}`
    : typeof error === 'string' ? error : safeJson(error);
  let text = raw;
  const values = [...new Set((Array.isArray(secrets) ? secrets : []).filter((s) => typeof s === 'string' && s.length > 0))]
    .sort((a, b) => b.length - a.length);
  for (const secret of values) text = text.split(secret).join('[redacted]');
  return sanitizeText(text, { maxLength: 240 });
}

function safeJson(value) {
  try {
    const s = JSON.stringify(value);
    return s === undefined ? String(value) : s;
  } catch {
    return String(value);
  }
}

const SENSITIVE_KEYS = new Set([
  'query', 'q', 'task', 'taskdescription', 'content', 'text', 'body', 'path', 'file',
  'filepath', 'filename', 'secret', 'token', 'password', 'passwd', 'authorization',
  'apikey', 'api_key', 'credential', 'credentials', 'cookie', 'prompt', 'diff', 'patch',
  'input', 'output',
]);

function isSensitiveKey(key) {
  const k = String(key ?? '').toLowerCase();
  if (!k) return false;
  if (SENSITIVE_KEYS.has(k)) return true;
  if (k.endsWith('query') || k.endsWith('path') || k.endsWith('secret') || k.endsWith('token') || k.endsWith('password') || k.endsWith('passwd')) return true;
  if (k.includes('authorization') || k.includes('credential')) return true;
  if (/^api[_-]?key/.test(k)) return true;
  return false;
}

const SAFE_KEY_RE = /^[A-Za-z0-9_.-]{1,64}$/;
const MAX_ARG_KEYS = 32;

function normalizeEnums(enums) {
  const map = new Map();
  if (!enums || typeof enums !== 'object') return map;
  for (const [key, values] of Object.entries(enums)) {
    if (typeof key !== 'string' || !key) continue;
    if (Array.isArray(values) || values instanceof Set) {
      map.set(key, new Set([...values].filter((v) => typeof v === 'string')));
    }
  }
  return map;
}

function isAllowedEnum(enums, key, value) {
  const allowed = enums.get(String(key));
  return Boolean(allowed && typeof value === 'string' && allowed.has(value) && !hasSecretPattern(value));
}

function redactAllowedValue(key, value, enums) {
  if (value === null || value === undefined) return value ?? null;
  const t = typeof value;
  if (t === 'string') {
    if (!isSensitiveKey(key) && isAllowedEnum(enums, key, value)) return value;
    if (isRedactionMarker(value)) return value;
    return redactString(value);
  }
  if (t === 'number') {
    if (isSensitiveKey(key)) return redactString(safeJson(value));
    return Number.isFinite(value) ? value : redactString(String(value));
  }
  if (t === 'boolean') {
    if (isSensitiveKey(key)) return redactString(safeJson(value));
    return value;
  }
  if (t === 'bigint') return redactString(String(value));
  if (t === 'function' || t === 'symbol') return '[redacted]';
  return redactString(safeJson(value));
}

/**
 * Deep redact an argument bag (e.g. MCP tool arguments).
 * Strings are kept only when the key is in the enum allowlist and the value is
 * an exact validated enum member; numbers/booleans stay safe; everything else
 * becomes a non-reversible redaction marker. With allowedKeys, unknown keys are
 * omitted and counted in __redactedKeys.
 */
export function redactArgs(args, { enums = {}, allowedKeys = null } = {}) {
  if (args === undefined || args === null) return {};
  const enumMap = normalizeEnums(enums);
  if (allowedKeys !== null && allowedKeys !== undefined) {
    const allowed = allowedKeys instanceof Set ? allowedKeys : new Set(Array.isArray(allowedKeys) ? allowedKeys : []);
    if (typeof args !== 'object' || Array.isArray(args)) return {};
    const out = {};
    let omitted = 0;
    let included = 0;
    for (const rawKey of Object.keys(args)) {
      if (!allowed.has(rawKey) || !SAFE_KEY_RE.test(rawKey) || hasSecretPattern(rawKey) || included >= MAX_ARG_KEYS) {
        omitted += 1;
        continue;
      }
      out[rawKey] = redactAllowedValue(rawKey, args[rawKey], enumMap);
      included += 1;
    }
    if (omitted > 0) out.__redactedKeys = omitted;
    return out;
  }
  return redactGenericWalk(args, '', 0, new WeakSet(), enumMap);
}

function redactGenericWalk(value, key, depth, seen, enums) {
  if (value === null || value === undefined) return value ?? null;
  const t = typeof value;
  if (t === 'number') return isSensitiveKey(key) ? redactString(String(value)) : (Number.isFinite(value) ? value : String(value));
  if (t === 'boolean') return isSensitiveKey(key) ? redactString(String(value)) : value;
  if (t === 'bigint') return redactString(String(value));
  if (t === 'string') {
    if (isRedactionMarker(value)) return value;
    if (key && !isSensitiveKey(key) && isAllowedEnum(enums, key, value)) return value;
    return redactString(value);
  }
  if (t === 'function' || t === 'symbol') return '[redacted]';
  if (depth >= MAX_REDACTION_DEPTH) return redactString(safeJson(value));
  if (seen.has(value)) return '[redacted cycle]';
  if (Array.isArray(value)) {
    if (isSensitiveKey(key)) return redactString(safeJson(value));
    seen.add(value);
    try {
      return value.map((item) => redactGenericWalk(item, key, depth + 1, seen, enums));
    } finally {
      seen.delete(value);
    }
  }
  if (isSensitiveKey(key)) return redactString(safeJson(value));
  seen.add(value);
  try {
    const out = {};
    let count = 0;
    for (const rawKey of Object.keys(value)) {
      if (count >= MAX_ARG_KEYS) break;
      const keyOk = SAFE_KEY_RE.test(rawKey) && !hasSecretPattern(rawKey);
      const safeKey = keyOk ? rawKey : '[redacted-key]';
      out[safeKey] = redactGenericWalk(value[rawKey], safeKey === '[redacted-key]' ? 'secret' : rawKey, depth + 1, seen, enums);
      count += 1;
    }
    return out;
  } finally {
    seen.delete(value);
  }
}

/** Redact CLI argv: flag names stay, everything else is redacted. */
export function redactArgv(argv = []) {
  if (!Array.isArray(argv)) return redactArgs(argv);
  return argv.map((item) => {
    const s = String(item);
    if (/^--[a-z0-9][a-z0-9-]*$/.test(s)) return s;
    const m = /^(--[a-z0-9][a-z0-9-]*)=/.exec(s);
    if (m) return `${m[1]}=[redacted]`;
    return redactString(s);
  });
}

/** Sanitize arbitrary attrs before a span is persisted. */
export function sanitizeAttrs(attrs) {
  if (attrs === null || attrs === undefined) return {};
  if (typeof attrs !== 'object' || Array.isArray(attrs)) {
    return { value: sanitizeAttrValue('value', attrs, 0, new WeakSet()) };
  }
  return sanitizeAttrObject(attrs, 0, new WeakSet());
}

function sanitizeAttrObject(obj, depth, seen) {
  if (seen.has(obj)) return { value: '[redacted cycle]' };
  seen.add(obj);
  try {
    const out = {};
    for (const rawKey of Object.keys(obj)) {
      const key = SAFE_KEY_RE.test(rawKey) && !hasSecretPattern(rawKey) ? rawKey : '[redacted-key]';
      out[key] = sanitizeAttrValue(key === '[redacted-key]' ? 'secret' : rawKey, obj[rawKey], depth, seen);
    }
    return out;
  } finally {
    seen.delete(obj);
  }
}

function sanitizeAttrValue(key, value, depth, seen) {
  if (value === null || value === undefined) return value ?? null;
  const t = typeof value;
  if (isSensitiveKey(key)) {
    if (isRedactionMarker(value)) return value;
    return redactString(safeJson(value));
  }
  if (t === 'number') return Number.isFinite(value) ? value : String(value);
  if (t === 'boolean') return value;
  if (t === 'string') {
    if (isRedactionMarker(value)) return value;
    return sanitizeText(value, { maxLength: 300 });
  }
  if (t === 'function' || t === 'symbol') return '[redacted]';
  if (depth >= MAX_REDACTION_DEPTH) return redactString(safeJson(value));
  if (seen.has(value)) return '[redacted cycle]';
  if (Array.isArray(value)) {
    seen.add(value);
    try {
      return value.map((item) => sanitizeAttrValue(key, item, depth + 1, seen));
    } finally {
      seen.delete(value);
    }
  }
  return sanitizeAttrObject(value, depth + 1, seen);
}

export function sanitizeCounters(counters) {
  const out = {};
  if (!counters || typeof counters !== 'object' || Array.isArray(counters)) return out;
  for (const [k, v] of Object.entries(counters)) {
    if (!SAFE_KEY_RE.test(k)) continue;
    if (typeof v === 'number' && Number.isFinite(v)) out[k] = round3(v);
    else if (typeof v === 'boolean') out[k] = v ? 1 : 0;
  }
  return out;
}

export function safeSpanName(name) {
  const s = String(name ?? 'span').replace(/[^A-Za-z0-9_.:/-]/g, '_').slice(0, 120);
  return s || 'span';
}

export function createObservability(options = {}) {
  return new Observability(options);
}

export class Observability {
  constructor({
    dir,
    env = process.env,
    now = () => Date.now(),
    id = () => randomUUID(),
    service = DEFAULT_SERVICE,
    enabled = true,
    onWriteError = null,
  } = {}) {
    this.dir = dir ? resolve(String(dir)) : resolveObservabilityDir(env);
    this.now = typeof now === 'function' ? now : () => Number(now);
    this.newId = typeof id === 'function' ? id : () => id;
    this.service = service;
    this.enabled = enabled !== false;
    this.onWriteError = onWriteError;
    this.writeErrors = 0;
  }

  startRun({ name = 'run', service, attrs = {}, runId, parentRunId = null, parentSpanId = null } = {}) {
    const id = runId !== undefined && runId !== null ? String(runId) : String(this.newId());
    return new Run(this, { runId: id, name, service, attrs, parentRunId, parentSpanId });
  }

  _noteWriteError(error) {
    this.writeErrors += 1;
    if (typeof this.onWriteError === 'function') {
      try { this.onWriteError(error); } catch { /* never propagate */ }
    }
  }

  _appendTrace(tracePath, record) {
    if (!this.enabled) return false;
    try {
      mkdirSync(dirname(tracePath), { recursive: true });
      appendFileSync(tracePath, `${JSON.stringify(record)}\n`, 'utf8');
      return true;
    } catch (e) {
      this._noteWriteError(e);
      return false;
    }
  }

  _writeMetrics(metricsPath, metrics) {
    if (!this.enabled) return false;
    try {
      mkdirSync(dirname(metricsPath), { recursive: true });
      writeFileSync(metricsPath, `${JSON.stringify(metrics, null, 2)}\n`, 'utf8');
      return true;
    } catch (e) {
      this._noteWriteError(e);
      return false;
    }
  }
}

export class Run {
  constructor(observability, { runId, name = 'run', service, attrs = {}, parentRunId = null, parentSpanId = null }) {
    this.observability = observability;
    this.runId = String(runId);
    if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/.test(this.runId)) throw new Error('invalid runId');
    this.name = safeSpanName(name);
    this.service = service ?? observability.service;
    this.parentRunId = parentRunId === undefined || parentRunId === null ? null : String(parentRunId);
    this.parentSpanId = parentSpanId === undefined || parentSpanId === null ? null : String(parentSpanId);
    this.attrs = sanitizeAttrs(attrs);
    this.startMs = observability.now();
    this.startTs = new Date(this.startMs).toISOString();
    this.tracePath = join(observability.dir, TRACES_DIRNAME, `${this.runId}.jsonl`);
    this.metricsPath = join(observability.dir, METRICS_DIRNAME, `${this.runId}.json`);
    this.spans = [];
    this._als = new AsyncLocalStorage();
    this._ended = false;
    this._counters = {};
    this.metrics = null;
  }

  startSpan(name, options = {}) {
    const spanId = String(this.observability.newId());
    const parentId = options.parentId !== undefined
      ? options.parentId
      : (this._als.getStore() ?? this.parentSpanId ?? null);
    const startMs = options.startMs !== undefined ? Number(options.startMs) : this.observability.now();
    return new Span(this, {
      spanId,
      name,
      parentId: parentId === undefined ? null : parentId,
      parentRunId: options.parentRunId !== undefined ? options.parentRunId : (this.parentRunId ?? null),
      attrs: options.attrs ?? {},
      startMs: Number.isFinite(startMs) ? startMs : this.observability.now(),
    });
  }

  _recordSpan(record) {
    this.spans.push(record);
    this.observability._appendTrace(this.tracePath, record);
  }

  /** Run fn with a span as the ambient parent (AsyncLocalStorage, concurrency-safe). */
  async withSpan(name, attrs, fn) {
    if (typeof attrs === 'function') { fn = attrs; attrs = {}; }
    const span = this.startSpan(name, { attrs: attrs ?? {} });
    try {
      const result = await this._als.run(span.spanId, () => fn(span));
      if (!span.ended) span.end({ status: 'ok' });
      return result;
    } catch (e) {
      if (!span.ended) span.end({ status: 'error', error: e });
      throw e;
    }
  }

  addCounter(name, increment = 1) {
    if (!SAFE_KEY_RE.test(String(name))) return this;
    const n = Number(increment);
    if (!Number.isFinite(n)) return this;
    this._counters[String(name)] = round3((this._counters[String(name)] ?? 0) + n);
    return this;
  }

  end(options = {}) {
    if (this._ended) return this.metrics;
    this._ended = true;
    const obs = this.observability;
    this.endMs = obs.now();
    this.endTs = new Date(this.endMs).toISOString();
    this.durationMs = Math.max(0, this.endMs - this.startMs);
    if (options.counters) {
      const cleaned = sanitizeCounters(options.counters);
      for (const [k, v] of Object.entries(cleaned)) this._counters[k] = v;
    }
    let status = options.status;
    if (status !== 'ok' && status !== 'error') {
      status = this.spans.some((s) => s.status === 'error') ? 'error' : 'ok';
    }
    const counters = {};
    for (const k of Object.keys(this._counters).sort()) counters[k] = this._counters[k];
    const metrics = computeRunMetrics({
      runId: this.runId,
      name: this.name,
      service: this.service,
      parentRunId: this.parentRunId,
      status,
      startedAt: this.startTs,
      endedAt: this.endTs,
      durationMs: this.durationMs,
      spans: this.spans,
      counters,
    });
    this.status = metrics.status;
    this.metrics = metrics;
    obs._writeMetrics(this.metricsPath, metrics);
    return metrics;
  }
}

export class Span {
  constructor(run, { spanId, name, parentId = null, parentRunId = null, attrs = {}, startMs }) {
    this.run = run;
    this.runId = run.runId;
    this.spanId = String(spanId);
    this.parentId = parentId === undefined || parentId === null ? null : String(parentId);
    this.parentRunId = parentRunId === undefined || parentRunId === null ? null : String(parentRunId);
    this.name = safeSpanName(name);
    this.service = run.service;
    this.startMs = startMs;
    this.startTs = new Date(startMs).toISOString();
    this.attrs = sanitizeAttrs(attrs);
    this.counters = {};
    this.ended = false;
    this.record = null;
  }

  setAttr(key, value) {
    const safeKey = SAFE_KEY_RE.test(String(key)) ? String(key) : 'value';
    const cleaned = sanitizeAttrs({ [safeKey]: value });
    this.attrs[safeKey] = cleaned[safeKey];
    return this;
  }

  setAttrs(attrs) {
    if (!attrs) return this;
    const cleaned = sanitizeAttrs(attrs);
    for (const [k, v] of Object.entries(cleaned)) this.attrs[k] = v;
    return this;
  }

  addCounter(name, increment = 1) {
    if (!SAFE_KEY_RE.test(String(name))) return this;
    const n = Number(increment);
    if (!Number.isFinite(n)) return this;
    this.counters[String(name)] = round3((this.counters[String(name)] ?? 0) + n);
    return this;
  }

  end(options = {}) {
    if (this.ended) return this.record;
    const obs = this.run.observability;
    let endMs;
    let durationMs;
    if (options.durationMs !== undefined && options.durationMs !== null && Number.isFinite(Number(options.durationMs))) {
      durationMs = Math.max(0, Number(options.durationMs));
      endMs = this.startMs + durationMs;
    } else {
      endMs = obs.now();
      durationMs = Math.max(0, endMs - this.startMs);
    }
    if (options.attrs) this.setAttrs(options.attrs);
    if (options.counters) {
      const cleaned = sanitizeCounters(options.counters);
      for (const [k, v] of Object.entries(cleaned)) this.counters[k] = v;
    }
    let status = options.status;
    if (status !== 'ok' && status !== 'error') status = options.error ? 'error' : 'ok';
    let errorText;
    if (options.error !== undefined && options.error !== null) errorText = sanitizeError(options.error);
    const record = {
      schema: TRACE_SCHEMA,
      type: 'span',
      runId: this.runId,
      spanId: this.spanId,
      parentId: this.parentId,
      parentRunId: this.parentRunId,
      name: this.name,
      service: this.service,
      startTs: this.startTs,
      endTs: new Date(endMs).toISOString(),
      durationMs: round3(durationMs),
      status,
      attrs: this.attrs,
      counters: this.counters,
    };
    if (errorText !== undefined) record.error = errorText;
    this.endMs = endMs;
    this.durationMs = record.durationMs;
    this.status = status;
    this.ended = true;
    this.record = record;
    this.run._recordSpan(record);
    return record;
  }

  fail(error, extra = {}) {
    return this.end({ ...extra, status: 'error', error });
  }
}

export function computeRunMetrics({
  runId,
  name = 'run',
  service = DEFAULT_SERVICE,
  parentRunId = null,
  status = 'ok',
  startedAt = null,
  endedAt = null,
  durationMs = 0,
  spans = [],
  counters = {},
} = {}) {
  const spanStats = {};
  let errorCount = 0;
  for (const span of spans) {
    if (!span || typeof span !== 'object') continue;
    const key = safeSpanName(span.name ?? 'span');
    if (!spanStats[key]) spanStats[key] = { count: 0, errors: 0, totalMs: 0, minMs: Infinity, maxMs: 0 };
    const st = spanStats[key];
    const ms = Number.isFinite(Number(span.durationMs)) ? Math.max(0, Number(span.durationMs)) : 0;
    st.count += 1;
    st.totalMs += ms;
    st.minMs = Math.min(st.minMs, ms);
    st.maxMs = Math.max(st.maxMs, ms);
    if (span.status === 'error') {
      st.errors += 1;
      errorCount += 1;
    }
  }
  const spanMetrics = {};
  for (const key of Object.keys(spanStats).sort()) {
    const st = spanStats[key];
    spanMetrics[key] = {
      count: st.count,
      errors: st.errors,
      totalMs: round3(st.totalMs),
      avgMs: round3(st.totalMs / st.count),
      minMs: round3(st.minMs),
      maxMs: round3(st.maxMs),
    };
  }
  const cleanedCounters = sanitizeCounters(counters);
  const sortedCounters = {};
  for (const key of Object.keys(cleanedCounters).sort()) sortedCounters[key] = cleanedCounters[key];
  const finalStatus = status === 'error' || errorCount > 0 ? 'error' : 'ok';
  return {
    schema: TRACE_SCHEMA,
    runId,
    name: safeSpanName(name),
    service,
    parentRunId,
    status: finalStatus,
    startedAt,
    endedAt,
    durationMs: round3(durationMs),
    spanCount: spans.length,
    errorCount,
    spans: spanMetrics,
    counters: sortedCounters,
  };
}