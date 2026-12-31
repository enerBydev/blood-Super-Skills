#!/usr/bin/env node
// BloodLang SuperSkill MCP server — zero dependencies, newline JSON-RPC over stdio.
import { readFileSync, realpathSync } from 'node:fs';
import { join, resolve, relative, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import { P, readJson } from '../tools/lib.mjs';
import { loadIndex, search, SCOPE_NAMES } from './search.mjs';
import { createObservability, redactArgs, sanitizeErrorWithSecrets, hasSecretPattern } from '../tools/lib/observability.mjs';

const PACKAGE = readJson(join(P.root, 'package.json'));
export const SERVER_INFO = { name: 'bloodlang', version: PACKAGE.version };

const ROUTING = readJson(join(P.root, 'shared', 'routing.json'));
const TOPICS = readJson(join(P.root, 'shared', 'guide-topics.json')).topics;

export const TOOLS = [
  { name: 'bloodlang_search', description: 'BM25 search across the version-pinned Blood knowledge bundle: official guides, agent skill, pkg/app docs, compiler docs, ecosystem satellites and curated community indexes.',
    inputSchema: { type: 'object', properties: {
      query: { type: 'string', description: 'Search terms, e.g. "ownership view clone" or "bloodshot first film".' },
      scope: { type: 'string', enum: SCOPE_NAMES, description: 'Optional area filter (default all).' },
      limit: { type: 'integer', minimum: 1, maximum: 50, description: 'Max results (default 8).' },
    }, required: ['query'], additionalProperties: false } },
  { name: 'bloodlang_read', description: 'Read a knowledge/skill document by root-relative path (paths come from bloodlang_search results).',
    inputSchema: { type: 'object', properties: {
      path: { type: 'string', description: 'e.g. knowledge/upstream/blood-core/docs/guide/ownership.md' },
      maxChars: { type: 'integer', minimum: 500, maximum: 60000 },
    }, required: ['path'], additionalProperties: false } },
  { name: 'bloodlang_guide', description: 'Return one official `blood guide` card by topic, or the topic list.',
    inputSchema: { type: 'object', properties: { topic: { type: 'string', description: 'language|ownership|effects|bytes|packages|concurrency|testing|ui|perf|ffi|style|naming|traps|upgrading|list' } }, required: ['topic'], additionalProperties: false } },
  { name: 'bloodlang_route', description: 'Deterministically route a Blood-related task description to the correct interconnected skill.',
    inputSchema: { type: 'object', properties: { task: { type: 'string' } }, required: ['task'], additionalProperties: false } },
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
  const text = ` ${String(task).toLowerCase()} `;
  let best = { skill: ROUTING.default, score: 0, matched: [] };
  for (const rule of ROUTING.rules) {
    const matched = rule.keywords.filter((k) => keywordHit(text, k));
    const score = matched.reduce((n, k) => n + (k.includes(' ') ? 2 : 1), 0);
    if (score > best.score) best = { skill: rule.skill, score, matched };
  }
  return best;
}

function safeResolve(relPath) {
  if (typeof relPath !== 'string' || !relPath) throw new RpcError(INVALID_PARAMS, 'path required');
  let p = relPath;
  if (p.startsWith('guide/')) p = `knowledge/upstream/blood-core/docs/guide/${p.slice(6).replace(/\.md$/, '')}.md`;
  if (isAbsolute(p)) throw new RpcError(INVALID_PARAMS, 'absolute paths are not allowed');
  const abs = resolve(P.root, p);
  const rootReal = realpathSync(P.root);
  let absReal;
  try { absReal = realpathSync(abs); } catch { absReal = abs; }
  if (absReal !== rootReal && !absReal.startsWith(rootReal + '/')) throw new RpcError(INVALID_PARAMS, 'path escapes the knowledge root');
  return abs;
}

function readDoc(relPath, maxChars = 24000) {
  const abs = safeResolve(relPath);
  let text;
  try { text = readFileSync(abs, 'utf8'); } catch (e) { throw new RpcError(INVALID_PARAMS, `cannot read ${relPath}: ${e.code}`); }
  if (text.length > maxChars) text = `${text.slice(0, maxChars)}\n\n…[truncated at ${maxChars} chars; narrow with bloodlang_search or read with a larger maxChars]`;
  return { path: relPath, chars: text.length, content: text };
}

function guide(topic) {
  const t = String(topic || 'list').toLowerCase().trim();
  if (t === 'list' || t === '') return { topics: TOPICS.map(([id, title]) => ({ id, title })) };
  const found = TOPICS.find(([id]) => id === t || id.replace(/-/g, '') === t.replace(/-/g, ''));
  if (found) return readDoc(`knowledge/upstream/blood-core/docs/guide/${found[0]}.md`, 30000);
  // Forward-compatible: upstream may add cards before guide-topics.json is refreshed.
  try {
    return readDoc(`knowledge/upstream/blood-core/docs/guide/${t}.md`, 30000);
  } catch {
    throw new RpcError(INVALID_PARAMS, `unknown guide topic: ${topic}; use bloodlang_guide list`);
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

function safeToolName(name) {
  if (typeof name !== 'string' || !/^[A-Za-z0-9_.-]{1,64}$/.test(name)) return 'unknown';
  if (hasSecretPattern(name)) return 'unknown';
  return name;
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

async function dispatchTool(name, a) {
  switch (name) {
    case 'bloodlang_search': {
      if (typeof a.query !== 'string' || !a.query.trim()) throw new RpcError(INVALID_PARAMS, 'query must be a non-empty string');
      if (a.scope !== undefined && (typeof a.scope !== 'string' || !SCOPE_NAMES.includes(a.scope))) {
        throw new RpcError(INVALID_PARAMS, `invalid scope; valid: ${SCOPE_NAMES.join(', ')}`);
      }
      const scope = a.scope ?? 'all';
      const results = search(a.query, { limit: a.limit ?? 8, scope });
      return { content: [{ type: 'text', text: JSON.stringify({ query: a.query, scope, count: results.length, results }, null, 2) }] };
    }
    case 'bloodlang_read':
      return { content: [{ type: 'text', text: JSON.stringify(readDoc(a.path, a.maxChars), null, 2) }] };
    case 'bloodlang_guide':
      return { content: [{ type: 'text', text: JSON.stringify(guide(a.topic), null, 2) }] };
    case 'bloodlang_route':
      if (typeof a.task !== 'string') throw new RpcError(INVALID_PARAMS, 'task must be a string');
      return { content: [{ type: 'text', text: JSON.stringify(routeTask(a.task), null, 2) }] };
    case 'bloodlang_status':
      return { content: [{ type: 'text', text: JSON.stringify(status(), null, 2) }] };
    default:
      throw new RpcError(INVALID_PARAMS, `unknown tool: ${name}`);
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

export async function handleMessage(message, options = {}) {
  if (!message || typeof message !== 'object' || message.jsonrpc !== '2.0') {
    return { jsonrpc: '2.0', id: message?.id ?? null, error: { code: INVALID_REQUEST, message: 'invalid JSON-RPC request' } };
  }
  const { id, method, params } = message;
  const isNotification = id === undefined || id === null;
  try {
    let result;
    switch (method) {
      case 'initialize':
        result = { protocolVersion: params?.protocolVersion ?? '2025-06-18', capabilities: { tools: {} }, serverInfo: SERVER_INFO };
        break;
      case 'notifications/initialized':
      case 'notifications/cancelled':
        return null;
      case 'ping': result = {}; break;
      case 'tools/list': result = { tools: TOOLS }; break;
      case 'tools/call': result = await callTool(params ?? {}, options); break;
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
import { createInterface } from 'node:readline';

if (process.argv[1] && process.argv[1] === fileURLToPath(import.meta.url)) {
  serve().catch((e) => { console.error('[mcp] fatal', e); process.exitCode = 1; });
}