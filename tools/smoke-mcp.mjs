#!/usr/bin/env node
// Real stdio smoke test: spawns mcp/server.mjs and performs a JSON-RPC handshake.
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const child = spawn(process.execPath, [join(root, 'mcp', 'server.mjs')], { stdio: ['pipe', 'pipe', 'inherit'] });
let buf = '';
const responses = new Map();
child.stdout.on('data', (d) => {
  buf += d.toString();
  let idx;
  while ((idx = buf.indexOf('\n')) >= 0) {
    const line = buf.slice(0, idx).trim(); buf = buf.slice(idx + 1);
    if (!line) continue;
    try { const msg = JSON.parse(line); if (msg.id != null) responses.set(msg.id, msg); } catch { /* ignore */ }
  }
});
const send = (id, method, params) => child.stdin.write(JSON.stringify({ jsonrpc: '2.0', id, method, params }) + '\n');
send(1, 'initialize', { protocolVersion: '2025-06-18' });
send(2, 'tools/list', {});
send(3, 'tools/call', { name: 'bloodlang_status', arguments: {} });
send(4, 'tools/call', { name: 'bloodlang_search', arguments: { query: 'bloodshot first film', scope: 'ecosystem', limit: 3 } });
send(5, 'tools/call', { name: 'bloodlang_guide', arguments: { topic: 'list' } });
child.stdin.end();
setTimeout(() => { child.kill(); finish(); }, 8000);
child.on('exit', finish);
let done = false;
function finish() {
  if (done) return; done = true;
  const fail = (m) => { console.error('SMOKE FAIL:', m); process.exit(1); };
  if (responses.size < 5) fail(`expected 5 responses, got ${responses.size}`);
  const init = responses.get(1);
  if (init?.result?.serverInfo?.name !== 'bloodlang') fail('initialize serverInfo');
  const tools = responses.get(2)?.result?.tools ?? [];
  if (tools.length !== 5) fail(`tools/list count ${tools.length}`);
  const status = JSON.parse(responses.get(3).result.content[0].text);
  if (!/v0\.0\.\d+/.test(status.bloodLatest)) fail('status bloodLatest');
  const search = JSON.parse(responses.get(4).result.content[0].text);
  if (!search.results?.length || !search.results[0].path.includes('bloodshot')) fail('search relevance: ' + search.results?.[0]?.path);
  const guide = JSON.parse(responses.get(5).result.content[0].text);
  if (!guide.topics || guide.topics.length < 14) fail(`guide topics ${guide.topics?.length}`);
  console.log('MCP STDIO SMOKE OK');
  console.log('  server:', init.result.serverInfo.name, init.result.serverInfo.version);
  console.log('  tools:', tools.map((t) => t.name).join(', '));
  console.log('  blood:', status.bloodLatest, '| sections:', status.index.sections, '| sources:', status.lockedSources);
  console.log('  top hit:', search.results[0].path, '§', search.results[0].section);
  console.log('  guide topics:', guide.topics.length);
  process.exit(0);
}