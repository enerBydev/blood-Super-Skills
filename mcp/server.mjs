#!/usr/bin/env node
// BloodLang SuperSkill MCP server — zero dependencies, newline JSON-RPC over stdio.
import { readFileSync, realpathSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { P, readJson, resolveReadPath, BundlePathError } from '../tools/lib.mjs';
import { loadIndex, search, SCOPE_NAMES } from './search.mjs';
import { createObservability, redactArgs, sanitizeErrorWithSecrets } from '../tools/lib/observability.mjs';

const PACKAGE = readJson(join(P.root, 'package.json'));
export const SERVER_INFO = { name: 'bloodlang', version: PACKAGE.version };

const ROUTING = readJson(join(P.root, 'shared', 'routing.json'));
const TOPICS = readJson(join(P.root, 'shared', 'guide-topics.json')).topics;

export const GUIDE_TOPIC_MAX = 64;
export const GUIDE_TOPIC_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const GUIDE_TOPIC_IDS = TOPICS.map(([id]) => id);
const GUIDE_TOPIC_CHOICES = [...GUIDE_TOPIC_IDS, 'list'].join('|');

export const TOOLS = [
  { name: 'bloodlang_search', description: 'BM25 search across the version-pinned Blood knowledge bundle: official guides, agent skill, pkg/app docs, compiler docs, ecosystem satellites and curated community indexes.',
    inputSchema: { type: 'object', properties: {
      query: { type: 'string', maxLength: 2000, description: 'Search terms, e.g. "ownership view clone" or "bloodshot first film" (1..2000 chars).' },
      scope: { type: 'string', enum: SCOPE_NAMES, description: 'Optional area filter (default all).' },
      limit: { type: 'integer', minimum: 1, maximum: 50, description: 'Max results (default 8).' },
    }, required: ['query'], additionalProperties: false } },
  { name: 'bloodlang_read', description: 'Read a knowledge/skill document by root-relative path (paths come from bloodlang_search results). Allowed roots: skills/, knowledge/upstream/, knowledge/community/, knowledge/PROVENANCE.md and the guide/<topic> alias.',
    inputSchema: { type: 'object', properties: {
      path: { type: 'string', maxLength: 512, description: 'e.g. knowledge/upstream/blood-core/docs/guide/ownership.md, skills/bloodlang/SKILL.md or guide/ownership' },
      maxChars: { type: 'integer', minimum: 500, maximum: 60000, description: 'Body excerpt budget in characters; the truncation notice is appended additively.' },
    }, required: ['path'], additionalProperties: false } },
  { name: 'bloodlang_guide', description: `Return one official \`blood guide\` card by topic, or the topic list. Topics: ${GUIDE_TOPIC_CHOICES} (lowercase slug, max ${GUIDE_TOPIC_MAX} chars).`,
    inputSchema: { type: 'object', properties: { topic: { type: 'string', maxLength: GUIDE_TOPIC_MAX, description: `${GUIDE_TOPIC_CHOICES} (lowercase slug, max ${GUIDE_TOPIC_MAX} chars)` } }, required: ['topic'], additionalProperties: false } },
  { name: 'bloodlang_route', description: 'Deterministically route a Blood-related task description to the correct interconnected skill.',
    inputSchema: { type: 'object', properties: { task: { type: 'string', maxLength: 2000 } }, required: ['task'], additionalProperties: false } },
  { name: 'bloodlang_status', description: 'Bundle version, pinned Blood release, source/provenance counts and index stats.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false } },
];

class RpcError extends Error { constructor(code, message) { super(message); this.code = code; } }
const PARSE_ERROR = -32700, INVALID_REQUEST = -32600, METHOD_NOT_FOUND = -32601, INVALID_PARAMS = -32602, INTERNAL_ERROR = -32603;

function escapeRe(s) { return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'); }
function keywordHit(text, keyword) {
  const k = keyword.toLowerCase();
  const body = escapeRe(k);
  const pre = /^[a-z0-9_]/.test(k) ? '(?<![a-z0-9_])' : '';
  const post = /[a-z0-9_]$/.test(k) ? '(?![a-z0-9_])' : '';
  return new RegExp(pre + body + post).test(text);
}
export function routeTask(task) {
  const text = ` ${String(task).toLowerCase().replace(/\s+/g, ' ').trim()} `;
  const gate = ROUTING.context_gate;
  if (gate && Array.isArray(gate.foreign_terms) && Array.isArray(gate.blood_markers)) {
    const hasMarker = gate.blood_markers.some((m) => text.includes(String(m).toLowerCase()));
    const hasForeign = !hasMarker && gate.foreign_terms.some((t) => keywordHit(text, t));
    if (hasForeign) return { skill: ROUTING.default, score: 0, matched: [] };
  }
  let best = { skill: ROUTING.default, score: 0, matched: [] };
  for (const rule of ROUTING.rules) {
    const matched = rule.keywords.filter((k) => keywordHit(text, k));
    const score = matched.reduce((n, k) => n + (k.includes(' ') ? 2 : 1), 0);
    if (score > best.score) best = { skill: rule.skill, score, matched };
  }
  return best;
}

const READ_MAX_CHARS_MIN = 500;
const READ_MAX_CHARS_MAX = 60000;
const SEARCH_QUERY_MAX = 2000;
const ROUTE_TASK_MAX = 2000;
const SEARCH_LIMIT_MIN = 1;
const SEARCH_LIMIT_MAX = 50;

function safeResolve(relPath) {
  if (typeof relPath !== 'string' || !relPath.trim()) throw new RpcError(INVALID_PARAMS, 'path must be a non-empty string');
  try {
    return resolveReadPath(P.root, relPath);
  } catch (e) {
    if (e instanceof BundlePathError) {
      if (e.kind === 'forbidden') throw new RpcError(INVALID_PARAMS, e.message);
      throw new RpcError(INVALID_PARAMS, e.kind === 'not-found' ? `cannot read ${relPath}: ENOENT` : e.message);
    }
    throw e;
  }
}

function readDoc(relPath, maxChars = 24000) {
  const abs = safeResolve(relPath);
  let text;
  try { text = readFileSync(abs, 'utf8'); } catch (e) { throw new RpcError(INVALID_PARAMS, `cannot read ${relPath}: ${e.code}`); }
  if (text.length > maxChars) text = `${text.slice(0, maxChars)}\n\n…[truncated at ${maxChars} chars; narrow with bloodlang_search or read with a larger maxChars]`;
  return { path: relPath, chars: text.length, content: text };
}

function guide(topic) {
  if (typeof topic !== 'string' || !topic.trim()) throw new RpcError(INVALID_PARAMS, 'topic must be a non-empty string');
  if (topic.length > GUIDE_TOPIC_MAX) throw new RpcError(INVALID_PARAMS, `topic too long (max ${GUIDE_TOPIC_MAX} chars)`);
  const t = topic.toLowerCase().trim();
  if (!GUIDE_TOPIC_RE.test(t)) throw new RpcError(INVALID_PARAMS, `invalid guide topic (lowercase letters, digits, hyphens; max ${GUIDE_TOPIC_MAX} chars)`);
  if (t === 'list') return { topics: TOPICS.map(([id, title]) => ({ id, title })) };
  const found = TOPICS.find(([id]) => id === t || id.replace(/-/g, '') === t.replace(/-/g, ''));
  if (found) return readDoc(`knowledge/upstream/blood-core/docs/guide/${found[0]}.md`, 30000);
  // Forward-compatible: upstream may add cards before guide-topics.json is refreshed.
  try {
    return readDoc(`knowledge/upstream/blood-core/docs/guide/${t}.md`, 30000);
  } catch {
    throw new RpcError(INVALID_PARAMS, `unknown guide topic: ${t}; use bloodlang_guide list`);
  }
}

function status() {
  const manifest = readJson(P.manifest);
  const lock = readJson(P.lock);
  let indexTotals = null;
  try { indexTotals = loadIndex().totals; } catch { /* index optional */ }
  return {
    server: SERVER_INFO,
    bloodLatest: manifest.bloodLatest,
    bundleGeneratedAt: manifest.generatedAt,
    counts: manifest.counts,
    index: indexTotals,
    lockedSources: Object.keys(lock.sources || {}).length,
    lockGeneratedAt: lock.generatedAt,
    guideTopics: TOPICS.map(([id]) => id),
  };
}

const KNOWN_TOOL_NAMES = new Set(TOOLS.map((t) => t.name));

function safeToolName(name) {
  return typeof name === 'string' && KNOWN_TOOL_NAMES.has(name) ? name : 'unknown';
}

function collectStringValues(value, out = [], depth = 0, seen = new WeakSet()) {
  if (typeof value === 'string') {
    if (value.length >= 2) out.push(value);
    return out;
  }
  if (!value || typeof value !== 'object' || depth > 5) return out;
  if (seen.has(value)) return out;
  seen.add(value);
  try {
    if (Array.isArray(value)) {
      for (const item of value) collectStringValues(item, out, depth + 1, seen);
    } else {
      for (const v of Object.values(value)) collectStringValues(v, out, depth + 1, seen);
    }
  } finally {
    seen.delete(value);
  }
  return out;
}

const TOOL_ARG_KEYS = {
  bloodlang_search: ['query', 'scope', 'limit'],
  bloodlang_read: ['path', 'maxChars'],
  bloodlang_guide: ['topic'],
  bloodlang_route: ['task'],
  bloodlang_status: [],
};

function assertAllowedArgs(name, a) {
  const allowed = TOOL_ARG_KEYS[name];
  if (!Array.isArray(allowed)) return; // unknown tools fall through to the default error
  const unknown = Object.keys(a).filter((key) => !allowed.includes(key));
  if (unknown.length) throw new RpcError(INVALID_PARAMS, `unknown argument(s) for ${name}`);
}

async function dispatchTool(name, a) {
  if (!a || typeof a !== 'object' || Array.isArray(a)) throw new RpcError(INVALID_PARAMS, 'arguments must be an object');
  assertAllowedArgs(name, a);
  switch (name) {
    case 'bloodlang_search': {
      if (typeof a.query !== 'string' || !a.query.trim()) throw new RpcError(INVALID_PARAMS, 'query must be a non-empty string');
      if (a.query.length > SEARCH_QUERY_MAX) throw new RpcError(INVALID_PARAMS, `query too long (max ${SEARCH_QUERY_MAX} chars)`);
      if (a.scope !== undefined && (typeof a.scope !== 'string' || !SCOPE_NAMES.includes(a.scope))) {
        throw new RpcError(INVALID_PARAMS, `invalid scope; valid: ${SCOPE_NAMES.join(', ')}`);
      }
      if (a.limit !== undefined && (!Number.isInteger(a.limit) || a.limit < SEARCH_LIMIT_MIN || a.limit > SEARCH_LIMIT_MAX)) {
        throw new RpcError(INVALID_PARAMS, `limit must be an integer between ${SEARCH_LIMIT_MIN} and ${SEARCH_LIMIT_MAX}`);
      }
      const scope = a.scope ?? 'all';
      const results = search(a.query, { limit: a.limit ?? 8, scope });
      return { content: [{ type: 'text', text: JSON.stringify({ query: a.query, scope, count: results.length, results }, null, 2) }] };
    }
    case 'bloodlang_read': {
      if (typeof a.path !== 'string' || !a.path.trim()) throw new RpcError(INVALID_PARAMS, 'path must be a non-empty string');
      if (a.maxChars !== undefined && (!Number.isInteger(a.maxChars) || a.maxChars < READ_MAX_CHARS_MIN || a.maxChars > READ_MAX_CHARS_MAX)) {
        throw new RpcError(INVALID_PARAMS, `maxChars must be an integer between ${READ_MAX_CHARS_MIN} and ${READ_MAX_CHARS_MAX}`);
      }
      return { content: [{ type: 'text', text: JSON.stringify(readDoc(a.path, a.maxChars ?? 24000), null, 2) }] };
    }
    case 'bloodlang_guide':
      return { content: [{ type: 'text', text: JSON.stringify(guide(a.topic), null, 2) }] };
    case 'bloodlang_route':
      if (typeof a.task !== 'string' || !a.task.trim()) throw new RpcError(INVALID_PARAMS, 'task must be a non-empty string');
      if (a.task.length > ROUTE_TASK_MAX) throw new RpcError(INVALID_PARAMS, `task too long (max ${ROUTE_TASK_MAX} chars)`);
      return { content: [{ type: 'text', text: JSON.stringify(routeTask(a.task), null, 2) }] };
    case 'bloodlang_status':
      return { content: [{ type: 'text', text: JSON.stringify(status(), null, 2) }] };
    default:
      throw new RpcError(INVALID_PARAMS, 'unknown tool');
  }
}

async function callTool(params, traceOptions = {}) {
  const safeParams = params && typeof params === 'object' ? params : {};
  const { name } = safeParams;
  const a = safeParams.arguments === undefined ? {} : safeParams.arguments;
  if (traceOptions.trace === false) return dispatchTool(name, a);

  const toolName = safeToolName(name);
  const allowedKeys = a && typeof a === 'object' && !Array.isArray(a) && Array.isArray(TOOL_ARG_KEYS[name])
    ? TOOL_ARG_KEYS[name]
    : [];
  let run = null;
  let span = null;
  try {
    // Resolve the observability directory per call so BLOODLANG_OBSERVABILITY_DIR is honored.
    const obs = createObservability({ service: 'bloodlang-mcp' });
    run = obs.startRun({
      name: `tool.${toolName}`,
      parentRunId: traceOptions.parentRunId ?? null,
      parentSpanId: traceOptions.parentSpanId ?? null,
    });
    span = run.startSpan(`tool.${toolName}`, {
      attrs: {
        tool: toolName,
        args: redactArgs(a, { enums: { scope: SCOPE_NAMES }, allowedKeys }),
      },
    });
  } catch {
    run = null;
    span = null;
  }

  try {
    const result = await dispatchTool(name, a);
    if (span) {
      try {
        const firstText = result?.content?.[0]?.text;
        const resultChars = typeof firstText === 'string' ? firstText.length : 0;
        span.end({ status: 'ok', counters: { resultChars } });
        run.end({ status: 'ok' });
      } catch { /* observability must never affect MCP responses */ }
    }
    return result;
  } catch (e) {
    if (span) {
      try {
        const secrets = collectStringValues(a);
        if (typeof name === 'string' && name.length >= 2) secrets.push(name);
        const safeError = sanitizeErrorWithSecrets(e, secrets);
        span.end({ status: 'error', error: safeError });
        run.end({ status: 'error' });
      } catch { /* observability must never affect MCP responses */ }
    }
    throw e;
  }
}

function invalidRequest(id = null) {
  return { jsonrpc: '2.0', id, error: { code: INVALID_REQUEST, message: 'invalid JSON-RPC request' } };
}
function isPlainObject(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }
function validateParamsObject(params) {
  if (params !== undefined && params !== null && !isPlainObject(params)) throw new RpcError(INVALID_PARAMS, 'params must be an object');
  return params ?? {};
}

export async function handleMessage(message, options = {}) {
  if (!isPlainObject(message)) return invalidRequest(null);
  const { id, method, params } = message;
  const validId = id === undefined || id === null || typeof id === 'string' || (typeof id === 'number' && Number.isFinite(id));
  if (message.jsonrpc !== '2.0' || typeof method !== 'string' || !method || !validId) {
    return invalidRequest(validId && typeof id !== 'undefined' ? id : null);
  }
  const isNotification = id === undefined || id === null;
  try {
    let result;
    switch (method) {
      case 'initialize': {
        const p = validateParamsObject(params);
        result = { protocolVersion: typeof p.protocolVersion === 'string' && p.protocolVersion ? p.protocolVersion : '2025-06-18', capabilities: { tools: {} }, serverInfo: SERVER_INFO };
        break;
      }
      case 'notifications/initialized':
      case 'notifications/cancelled':
        if (isNotification) return null;
        result = {};
        break;
      case 'ping':
        validateParamsObject(params);
        result = {};
        break;
      case 'tools/list':
        validateParamsObject(params);
        result = { tools: TOOLS };
        break;
      case 'tools/call': {
        const p = validateParamsObject(params);
        if (typeof p.name !== 'string' || !p.name) throw new RpcError(INVALID_PARAMS, 'tool name must be a non-empty string');
        if (p.arguments !== undefined && !isPlainObject(p.arguments)) throw new RpcError(INVALID_PARAMS, 'arguments must be an object');
        result = await callTool(p, options);
        break;
      }
      default: throw new RpcError(METHOD_NOT_FOUND, `method not found: ${method}`);
    }
    return isNotification ? null : { jsonrpc: '2.0', id, result };
  } catch (e) {
    if (isNotification) return null;
    const code = e instanceof RpcError ? e.code : INTERNAL_ERROR;
    return { jsonrpc: '2.0', id, error: { code, message: e.message } };
  }
}

export function serve(input = process.stdin, output = process.stdout) {
  const rl = createInterface({ input, crlfDelay: Infinity });
  let queue = Promise.resolve();
  rl.on('line', (line) => {
    if (!line.trim()) return;
    queue = queue.then(async () => {
      let msg;
      try { msg = JSON.parse(line); } catch { output.write(`${JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: PARSE_ERROR, message: 'parse error' } })}\n`); return; }
      const res = await handleMessage(msg);
      if (res) output.write(`${JSON.stringify(res)}\n`);
    });
  });
  return new Promise((resolve) => rl.on('close', () => queue.then(resolve)));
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
  serve().catch((e) => { console.error('[mcp] fatal', e); process.exitCode = 1; });
}