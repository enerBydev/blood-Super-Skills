#!/usr/bin/env node
// Real stdio smoke test: spawns mcp/server.mjs and performs a full JSON-RPC
// handshake: initialize -> notifications/initialized -> tools/list -> tools/call
// (search/guide/route/read/status) -> ping, asserting strict stdout purity
// (every line is valid JSON-RPC 2.0), empty stderr and a clean exit.
import { spawn } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join, resolve } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');

export const EXPECTED_TOOLS = [
  'bloodlang_search', 'bloodlang_read', 'bloodlang_guide', 'bloodlang_route', 'bloodlang_status',
];

function preview(text, max = 120) {
  const s = String(text);
  return s.length > max ? `${s.slice(0, max)}…` : s;
}

export function validateStdoutLine(line) {
  if (typeof line !== 'string' || line.length === 0) return { ok: false, error: 'empty stdout line' };
  let msg;
  try { msg = JSON.parse(line); }
  catch { return { ok: false, error: `non-JSON stdout line: ${preview(line)}` }; }
  if (msg === null || typeof msg !== 'object' || Array.isArray(msg)) return { ok: false, error: 'stdout JSON is not an object' };
  if (msg.jsonrpc !== '2.0') return { ok: false, error: 'stdout JSON is not JSON-RPC 2.0' };
  if (!Object.hasOwn(msg, 'result') && !Object.hasOwn(msg, 'error')) return { ok: false, error: 'stdout JSON-RPC response has neither result nor error' };
  if (!Object.hasOwn(msg, 'id')) return { ok: false, error: 'stdout JSON-RPC response missing id' };
  return { ok: true, message: msg };
}

export function validateStdoutLines(text) {
  const errors = [];
  const messages = [];
  const lines = String(text).split('\n');
  if (lines.length && lines[lines.length - 1] === '') lines.pop();
  for (const line of lines) {
    if (line === '') { errors.push('empty stdout line (protocol frames must be newline-delimited JSON)'); continue; }
    const parsed = validateStdoutLine(line);
    if (!parsed.ok) errors.push(parsed.error);
    else messages.push(parsed.message);
  }
  return { ok: errors.length === 0, errors, messages };
}

export async function runSmoke({
  server = process.env.BLOODLANG_SMOKE_SERVER || join(ROOT, 'mcp', 'server.mjs'),
  timeoutMs = 15000,
} = {}) {
  const child = spawn(process.execPath, [server], { stdio: ['pipe', 'pipe', 'pipe'] });
  let stdout = '';
  let stderr = '';
  child.stdout.setEncoding('utf8');
  child.stderr.setEncoding('utf8');
  child.stdout.on('data', (d) => { stdout += d; });
  child.stderr.on('data', (d) => { stderr += d; });
  child.stdin.on('error', () => { /* reported via exit/purity checks */ });

  const requests = [
    { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18', clientInfo: { name: 'bloodlang-smoke', version: '1' } } },
    { jsonrpc: '2.0', method: 'notifications/initialized' },
    { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} },
    { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'bloodlang_search', arguments: { query: 'bloodshot first film', scope: 'ecosystem', limit: 3 } } },
    { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'bloodlang_guide', arguments: { topic: 'list' } } },
    { jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'bloodlang_route', arguments: { task: 'make a film in bloodshot' } } },
    { jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'bloodlang_read', arguments: { path: 'skills/bloodlang/SKILL.md', maxChars: 500 } } },
    { jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'bloodlang_status', arguments: {} } },
    { jsonrpc: '2.0', id: 8, method: 'ping', params: {} },
  ];
  for (const req of requests) child.stdin.write(`${JSON.stringify(req)}\n`);
  child.stdin.end();

  const exit = await new Promise((resolveExit, rejectExit) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill('SIGKILL');
      rejectExit(new Error(`timed out after ${timeoutMs}ms waiting for server close`));
    }, timeoutMs);
    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      rejectExit(new Error(`failed to spawn server: ${err.message}`));
    });
    child.on('close', (code, signal) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolveExit({ code, signal });
    });
  });

  const purity = validateStdoutLines(stdout);
  if (!purity.ok) throw new Error(`stdout purity violation: ${purity.errors.join('; ')}`);
  if (stderr !== '') throw new Error(`server wrote to stderr: ${preview(stderr.trim())}`);
  if (exit.signal !== null) throw new Error(`server terminated by signal ${exit.signal}`);
  if (exit.code !== 0) throw new Error(`server exited with code ${exit.code}`);

  const responses = new Map();
  for (const msg of purity.messages) {
    if (msg.id === undefined || msg.id === null) throw new Error('unexpected server notification/response without id');
    if (responses.has(msg.id)) throw new Error(`duplicate response id ${msg.id}`);
    responses.set(msg.id, msg);
  }
  const expectedIds = requests.filter((r) => r.id !== undefined).map((r) => r.id);
  const extra = [...responses.keys()].filter((id) => !expectedIds.includes(id));
  const missing = expectedIds.filter((id) => !responses.has(id));
  if (missing.length) throw new Error(`missing response id(s): ${missing.join(', ')}`);
  if (extra.length) throw new Error(`unexpected response id(s): ${extra.join(', ')}`);

  const resultOf = (id) => {
    const msg = responses.get(id);
    if (msg.error) throw new Error(`request ${id} failed: ${JSON.stringify(msg.error)}`);
    return msg.result;
  };
  const toolJson = (id) => {
    const result = resultOf(id);
    const text = result?.content?.[0]?.text;
    if (typeof text !== 'string') throw new Error(`request ${id}: missing content text`);
    return JSON.parse(text);
  };

  const init = resultOf(1);
  if (init?.serverInfo?.name !== 'bloodlang') throw new Error('initialize serverInfo.name mismatch');
  if (typeof init?.serverInfo?.version !== 'string') throw new Error('initialize serverInfo.version missing');

  const tools = resultOf(2)?.tools ?? [];
  const toolNames = tools.map((tool) => tool.name);
  if (tools.length !== 5) throw new Error(`tools/list count ${tools.length} (expected 5)`);
  for (const name of EXPECTED_TOOLS) if (!toolNames.includes(name)) throw new Error(`tools/list missing ${name}`);
  for (const tool of tools) {
    if (!tool.inputSchema || tool.inputSchema.type !== 'object' || tool.inputSchema.additionalProperties !== false) {
      throw new Error(`tools/list invalid schema for ${tool.name}`);
    }
  }

  const search = toolJson(3);
  if (!search.results?.length || !search.results[0].path.includes('bloodshot')) {
    throw new Error(`search relevance failed: ${search.results?.[0]?.path}`);
  }
  const guide = toolJson(4);
  if (!Array.isArray(guide.topics) || guide.topics.length < 14) throw new Error(`guide topics ${guide.topics?.length}`);
  if (!guide.topics.some((topic) => topic.id === 'ownership')) throw new Error('guide list missing ownership');
  const route = toolJson(5);
  if (route?.skill !== 'bloodlang-ecosystem') throw new Error(`route skill mismatch: ${route?.skill}`);
  const read = toolJson(6);
  if (read?.path !== 'skills/bloodlang/SKILL.md' || typeof read?.content !== 'string' || !read.content.length) {
    throw new Error('read result shape mismatch');
  }
  if (!read.content.includes('truncated at 500 chars')) throw new Error('read maxChars truncation notice missing');
  const status = toolJson(7);
  if (!/^v0\.0\.\d+$/.test(status?.bloodLatest ?? '')) throw new Error(`status bloodLatest: ${status?.bloodLatest}`);
  if (!status.index || !(status.index.sections > 0)) throw new Error('status index sections missing');
  const ping = resultOf(8);
  if (!ping || typeof ping !== 'object' || Array.isArray(ping) || Object.keys(ping).length !== 0) throw new Error('ping result must be {}');

  return {
    server: init.serverInfo,
    tools: toolNames,
    bloodLatest: status.bloodLatest,
    sections: status.index.sections,
    sources: status.lockedSources,
    topHit: search.results[0],
    guideTopics: guide.topics.length,
    readPath: read.path,
    routeSkill: route.skill,
  };
}

async function main() {
  try {
    const summary = await runSmoke();
    console.log('MCP STDIO SMOKE OK');
    console.log('  server:', summary.server.name, summary.server.version);
    console.log('  tools:', summary.tools.join(', '));
    console.log('  blood:', summary.bloodLatest, '| sections:', summary.sections, '| sources:', summary.sources);
    console.log('  top hit:', summary.topHit.path, '§', summary.topHit.section);
    console.log('  guide topics:', summary.guideTopics, '| read:', summary.readPath, '| route:', summary.routeSkill);
  } catch (e) {
    console.error('SMOKE FAIL:', e.message);
    process.exitCode = 1;
  }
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
  await main();
}
