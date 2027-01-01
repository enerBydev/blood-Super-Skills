import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { P } from '../tools/lib.mjs';
import { handleMessage, TOOLS, SERVER_INFO } from '../mcp/server.mjs';

const root = P.root;
const serverPath = join(root, 'mcp', 'server.mjs');

async function rpc(msg, opts = { trace: false }) {
  return handleMessage(msg, opts);
}

async function callTool(name, args) {
  return rpc({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } });
}

async function toolJson(name, args) {
  const res = await callTool(name, args);
  assert.ok(res.result, 'tool failed: ' + JSON.stringify(res.error));
  return JSON.parse(res.result.content[0].text);
}

async function expectToolError(name, args, pattern) {
  const res = await callTool(name, args);
  assert.ok(res.error, 'expected error for ' + name + ' ' + JSON.stringify(args));
  assert.equal(res.error.code, -32602);
  assert.equal(typeof res.error.message, 'string');
  if (pattern) assert.match(res.error.message, pattern);
  assert.equal(res.result, undefined);
  return res.error;
}

function runStdio(lines, extraEnv = {}) {
  const obsDir = mkdtempSync(join(tmpdir(), 'bloodlang-mcp-contract-'));
  const input = lines.map((l) => (typeof l === 'string' ? l : JSON.stringify(l))).join('\n') + '\n';
  try {
    return spawnSync(process.execPath, [serverPath], {
      cwd: root,
      env: { ...process.env, BLOODLANG_OBSERVABILITY_DIR: obsDir, ...extraEnv },
      input,
      encoding: 'utf8',
      timeout: 60000,
    });
  } finally {
    rmSync(obsDir, { recursive: true, force: true });
  }
}

describe('MCP contract: protocol basics', () => {
  test('initialize, ping, tools/list and notifications', async () => {
    const init = await rpc({ jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } });
    assert.equal(init.jsonrpc, '2.0');
    assert.equal(init.id, 1);
    assert.equal(init.result.protocolVersion, '2025-06-18');
    assert.equal(init.result.serverInfo.name, 'bloodlang');
    assert.equal(init.result.serverInfo.version, SERVER_INFO.version);
    assert.equal(typeof init.result.capabilities.tools, 'object');

    const defaultInit = await rpc({ jsonrpc: '2.0', id: 'init-2', method: 'initialize' });
    assert.equal(defaultInit.result.protocolVersion, '2025-06-18');
    assert.equal(defaultInit.id, 'init-2');

    const ping = await rpc({ jsonrpc: '2.0', id: 7, method: 'ping' });
    assert.deepEqual(ping.result, {});
    assert.equal(ping.id, 7);
    const pingString = await rpc({ jsonrpc: '2.0', id: 'p', method: 'ping', params: {} });
    assert.deepEqual(pingString.result, {});
    assert.equal(pingString.id, 'p');
    const pingZero = await rpc({ jsonrpc: '2.0', id: 0, method: 'ping' });
    assert.equal(pingZero.id, 0);

    const list = await rpc({ jsonrpc: '2.0', id: 3, method: 'tools/list' });
    assert.deepEqual(list.result.tools.map((t) => t.name), [
      'bloodlang_search', 'bloodlang_read', 'bloodlang_guide', 'bloodlang_route', 'bloodlang_status',
    ]);
    assert.equal(list.result.tools.length, TOOLS.length);
    for (const tool of list.result.tools) {
      assert.equal(tool.inputSchema.type, 'object');
      assert.equal(tool.inputSchema.additionalProperties, false);
      assert.ok(tool.inputSchema.required === undefined || Array.isArray(tool.inputSchema.required));
      assert.equal(typeof tool.description, 'string');
    }
    const byName = new Map(list.result.tools.map((t) => [t.name, t.inputSchema]));
    assert.deepEqual(byName.get('bloodlang_read').required, ['path']);
    assert.deepEqual(byName.get('bloodlang_guide').required, ['topic']);
    assert.deepEqual(byName.get('bloodlang_route').required, ['task']);
    const searchSchema = byName.get('bloodlang_search');
    assert.deepEqual(searchSchema.required, ['query']);
    assert.equal(searchSchema.properties.limit.minimum, 1);
    assert.equal(searchSchema.properties.limit.maximum, 50);
    assert.equal(searchSchema.properties.query.maxLength, 2000);
    assert.ok(searchSchema.properties.scope.enum.includes('guide'));
    const readSchema = byName.get('bloodlang_read');
    assert.equal(readSchema.properties.maxChars.minimum, 500);
    assert.equal(readSchema.properties.maxChars.maximum, 60000);
    assert.match(readSchema.properties.maxChars.description, /appended/);
    assert.equal(byName.get('bloodlang_guide').properties.topic.maxLength, 64);
    assert.equal(byName.get('bloodlang_route').properties.task.maxLength, 2000);

    assert.equal(await rpc({ jsonrpc: '2.0', method: 'notifications/initialized' }), null);
    assert.equal(await rpc({ jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: 1 } }), null);
    assert.equal(await rpc({ jsonrpc: '2.0', method: 'ping' }), null);
    assert.equal(await rpc({ jsonrpc: '2.0', method: 'no/such/notification' }), null);
    assert.equal(await rpc({ jsonrpc: '2.0', id: null, method: 'ping' }), null);

    const initializedWithId = await rpc({ jsonrpc: '2.0', id: 'n-init', method: 'notifications/initialized' });
    assert.deepEqual(initializedWithId, { jsonrpc: '2.0', id: 'n-init', result: {} });
    const cancelledWithId = await rpc({ jsonrpc: '2.0', id: 21, method: 'notifications/cancelled', params: { requestId: 1 } });
    assert.deepEqual(cancelledWithId, { jsonrpc: '2.0', id: 21, result: {} });
  });

  test('invalid requests return -32600 with safe id handling', async () => {
    const invalidPayloads = [null, undefined, 42, 'str', [], [{}], {}, { jsonrpc: '1.0', id: 1, method: 'ping' },
      { jsonrpc: '2.0', id: 2 }, { jsonrpc: '2.0', id: 3, method: 42 }, { jsonrpc: '2.0', id: 4, method: '' },
      { jsonrpc: '2.0', id: {}, method: 'ping' }, { jsonrpc: '2.0', id: [], method: 'ping' }];
    for (const payload of invalidPayloads) {
      const res = await rpc(payload);
      assert.equal(res.jsonrpc, '2.0', JSON.stringify(payload));
      assert.equal(res.error.code, -32600, JSON.stringify(payload));
      assert.equal(typeof res.error.message, 'string');
    }
    assert.equal((await rpc({ jsonrpc: '1.0', id: 1, method: 'ping' })).id, 1);
    assert.equal((await rpc({ jsonrpc: '2.0', id: 2 })).id, 2);
    assert.equal((await rpc({ jsonrpc: '2.0', id: {}, method: 'ping' })).id, null);
    assert.equal((await rpc(null)).id, null);
  });

  test('unknown method returns -32601; invalid params/tool return -32602', async () => {
    const unknown = await rpc({ jsonrpc: '2.0', id: 8, method: 'tools/execute', params: {} });
    assert.equal(unknown.error.code, -32601);
    assert.match(unknown.error.message, /method not found: tools\/execute/);
    assert.equal(unknown.id, 8);

    const badParams = [
      { jsonrpc: '2.0', id: 1, method: 'initialize', params: 'x' },
      { jsonrpc: '2.0', id: 2, method: 'initialize', params: [] },
      { jsonrpc: '2.0', id: 3, method: 'ping', params: 42 },
      { jsonrpc: '2.0', id: 4, method: 'tools/list', params: [] },
      { jsonrpc: '2.0', id: 5, method: 'tools/call' },
      { jsonrpc: '2.0', id: 6, method: 'tools/call', params: null },
      { jsonrpc: '2.0', id: 7, method: 'tools/call', params: [] },
      { jsonrpc: '2.0', id: 8, method: 'tools/call', params: 'x' },
      { jsonrpc: '2.0', id: 9, method: 'tools/call', params: {} },
      { jsonrpc: '2.0', id: 10, method: 'tools/call', params: { name: '' } },
      { jsonrpc: '2.0', id: 11, method: 'tools/call', params: { name: 42 } },
      { jsonrpc: '2.0', id: 12, method: 'tools/call', params: { name: 'bloodlang_status', arguments: null } },
      { jsonrpc: '2.0', id: 13, method: 'tools/call', params: { name: 'bloodlang_status', arguments: [] } },
      { jsonrpc: '2.0', id: 14, method: 'tools/call', params: { name: 'bloodlang_status', arguments: 'x' } },
      { jsonrpc: '2.0', id: 15, method: 'tools/call', params: { name: 'nope', arguments: {} } },
    ];
    for (const msg of badParams) {
      const res = await rpc(msg);
      assert.equal(res.error?.code, -32602, JSON.stringify(msg) + ' -> ' + JSON.stringify(res));
    }
    const unknownTool = await rpc({ jsonrpc: '2.0', id: 15, method: 'tools/call', params: { name: 'nope', arguments: {} } });
    assert.equal(unknownTool.error.message, 'unknown tool');
  });

  test('status tool works without arguments and with empty object', async () => {
    const viaEmpty = await toolJson('bloodlang_status', {});
    assert.equal(viaEmpty.server.name, 'bloodlang');
    assert.match(viaEmpty.bloodLatest, /^v0\.0\.\d+$/);
    assert.ok(viaEmpty.index.sections > 2000);
    const noArgs = await rpc({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'bloodlang_status' } });
    assert.ok(JSON.parse(noArgs.result.content[0].text).server.name === 'bloodlang');
  });
});

describe('MCP contract: tool validation', () => {
  test('search enforces query, scope and limit bounds', async () => {
    const ok = await toolJson('bloodlang_search', { query: 'ownership view clone', scope: 'guide', limit: 2 });
    assert.equal(ok.query, 'ownership view clone');
    assert.equal(ok.scope, 'guide');
    assert.equal(ok.count, 2);
    assert.equal(ok.results.length, 2);
    assert.ok(ok.results.every((r) => r.path.includes('/docs/guide/')));

    const defaultLimit = await toolJson('bloodlang_search', { query: 'ownership' });
    assert.equal(defaultLimit.scope, 'all');
    assert.ok(defaultLimit.results.length <= 8);
    for (const scope of ['all', 'guide', 'skill', 'compiler', 'ecosystem', 'community', 'pkg', 'security']) {
      const res = await toolJson('bloodlang_search', { query: 'ownership', scope, limit: 1 });
      assert.equal(res.scope, scope);
    }
    assert.equal((await toolJson('bloodlang_search', { query: 'a'.repeat(2000) })).count, 0);
    assert.equal((await toolJson('bloodlang_search', { query: 'ownership', limit: 1 })).results.length, 1);
    assert.equal((await toolJson('bloodlang_search', { query: 'ownership', limit: 50 })).results.length, 50);
    assert.equal((await toolJson('bloodlang_search', { query: '   ownership   ', limit: 1 })).count, 1);

    for (const args of [
      {}, { query: '' }, { query: '   ' }, { query: 123 }, { query: null }, { query: [] }, { query: 'a'.repeat(2001) },
      { query: 'ownership', scope: 'bogus' }, { query: 'ownership', scope: '' }, { query: 'ownership', scope: null }, { query: 'ownership', scope: 42 },
      { query: 'ownership', limit: 0 }, { query: 'ownership', limit: 51 }, { query: 'ownership', limit: -1 },
      { query: 'ownership', limit: 1.5 }, { query: 'ownership', limit: '3' }, { query: 'ownership', limit: null }, { query: 'ownership', limit: true },
    ]) {
      await expectToolError('bloodlang_search', args);
    }
    await expectToolError('bloodlang_search', { query: 'ownership', scope: 'bogus' }, /invalid scope/);
    await expectToolError('bloodlang_search', { query: 'ownership', limit: 51 }, /limit must be an integer/);
    await expectToolError('bloodlang_search', { query: 'a'.repeat(2001) }, /query too long/);
  });

  test('read enforces path, maxChars and jail', async (t) => {
    const rel = 'skills/bloodlang/SKILL.md';
    const original = readFileSync(join(root, rel), 'utf8');
    const full = await toolJson('bloodlang_read', { path: rel });
    assert.equal(full.path, rel);
    assert.equal(full.content, original);
    assert.equal(full.chars, original.length);

    const truncated = await toolJson('bloodlang_read', { path: rel, maxChars: 500 });
    assert.ok(truncated.content.startsWith(original.slice(0, 500)));
    assert.match(truncated.content, /truncated at 500 chars/);
    assert.equal(truncated.chars, truncated.content.length);
    assert.ok(truncated.content.length > 500, 'truncation notice is appended additively beyond maxChars');
    const max = await toolJson('bloodlang_read', { path: rel, maxChars: 60000 });
    assert.equal(max.content, original);
    const lowerBoundary = await toolJson('bloodlang_read', { path: rel, maxChars: 500 });
    assert.ok(lowerBoundary.chars >= 500);

    const alias = await toolJson('bloodlang_read', { path: 'guide/ownership' });
    assert.match(alias.content, /ownership|borrow/i);
    const aliasMd = await toolJson('bloodlang_read', { path: 'guide/ownership.md' });
    assert.equal(aliasMd.content, alias.content);

    for (const args of [
      {}, { path: '' }, { path: '   ' }, { path: 123 }, { path: null }, { path: [] },
      { path: rel, maxChars: 499 }, { path: rel, maxChars: 60001 }, { path: rel, maxChars: 500.5 },
      { path: rel, maxChars: '1000' }, { path: rel, maxChars: null }, { path: rel, maxChars: true },
      { path: rel, maxChars: 0 }, { path: rel, maxChars: -10 },
    ]) {
      await expectToolError('bloodlang_read', args);
    }
    await expectToolError('bloodlang_read', { path: rel, maxChars: 499 }, /maxChars must be an integer/);

    for (const p of [
      '../../etc/passwd', 'knowledge/../../README.md', '/etc/passwd', join(root, 'README.md'),
      'knowledge\\..\\README.md', 'knowledge/\u0000README.md', 'guide/../package.json', 'guide/../../etc/passwd',
      './../README.md',
    ]) {
      await expectToolError('bloodlang_read', { path: p });
    }
    await expectToolError('bloodlang_read', { path: '../../etc/passwd' }, /traversal/);
    await expectToolError('bloodlang_read', { path: '/etc/passwd' }, /absolute paths/);
    await expectToolError('bloodlang_read', { path: 'knowledge/upstream/blood-core/docs/guide/missing-card.md' }, /cannot read/);
    await expectToolError('bloodlang_read', { path: 'knowledge' }, /read allowlist/);
    await expectToolError('bloodlang_read', { path: 'skills/bloodlang' }, /not a file|cannot read/);

    const outside = mkdtempSync(join(tmpdir(), 'bloodlang-mcp-outside-'));
    t.after(() => rmSync(outside, { recursive: true, force: true }));
    const secret = join(outside, 'secret.txt');
    writeFileSync(secret, 'MCP_SYMLINK_SECRET_TOKEN\n', 'utf8');
    const linkName = '.tmp-mcp-symlink-' + process.pid + '-' + Date.now();
    const linkPath = join(root, 'skills', linkName);
    symlinkSync(secret, linkPath);
    t.after(() => rmSync(linkPath, { force: true }));
    const err = await expectToolError('bloodlang_read', { path: 'skills/' + linkName }, /escapes the knowledge root/);
    assert.ok(!JSON.stringify(err).includes('MCP_SYMLINK_SECRET_TOKEN'));

    const rootLinkName = '.tmp-mcp-root-symlink-' + process.pid + '-' + Date.now();
    const rootLinkPath = join(root, rootLinkName);
    symlinkSync(secret, rootLinkPath);
    t.after(() => rmSync(rootLinkPath, { force: true }));
    const denied = await expectToolError('bloodlang_read', { path: rootLinkName }, /read allowlist/);
    assert.ok(!JSON.stringify(denied).includes('MCP_SYMLINK_SECRET_TOKEN'));
  });

  test('route validates task type, emptiness and length', async () => {
    const es = await toolJson('bloodlang_route', { task: 'escribe una escena con Bloodshot' });
    assert.equal(es.skill, 'bloodlang-ecosystem');
    assert.ok(es.matched.includes('bloodshot'));
    const en = await toolJson('bloodlang_route', { task: 'explain ownership borrows' });
    assert.equal(en.skill, 'bloodlang-language');
    const fallback = await toolJson('bloodlang_route', { task: 'unrelated gardening question' });
    assert.equal(fallback.skill, 'bloodlang');
    assert.equal(fallback.score, 0);
    const boundary = await toolJson('bloodlang_route', { task: 'a'.repeat(2000) });
    assert.equal(boundary.skill, 'bloodlang');

    for (const args of [
      {}, { task: '' }, { task: '   ' }, { task: 42 }, { task: null }, { task: [] }, { task: 'x'.repeat(2001) },
    ]) {
      await expectToolError('bloodlang_route', args);
    }
    await expectToolError('bloodlang_route', { task: 'x'.repeat(2001) }, /task too long/);
  });

  test('guide validates topic and returns list/card', async () => {
    const list = await toolJson('bloodlang_guide', { topic: 'list' });
    assert.ok(list.topics.length >= 14);
    for (const t of list.topics) {
      assert.equal(typeof t.id, 'string');
      assert.equal(typeof t.title, 'string');
    }
    const card = await toolJson('bloodlang_guide', { topic: 'ownership' });
    assert.match(card.content, /ownership|borrow/i);
    const upper = await toolJson('bloodlang_guide', { topic: 'OWNERSHIP' });
    assert.equal(upper.content, card.content);
    // Real hyphen normalization: compacted slugs that match a canonical topic id resolve to that card.
    const hyphenated = await toolJson('bloodlang_guide', { topic: 'owner-ship' });
    assert.equal(hyphenated.content, card.content);
    const hyphenatedUpper = await toolJson('bloodlang_guide', { topic: 'OWNER-SHIP' });
    assert.equal(hyphenatedUpper.content, card.content);

    const sixtyFour = await expectToolError('bloodlang_guide', { topic: 'a'.repeat(64) });
    assert.match(sixtyFour.message, /unknown guide topic/);
    await expectToolError('bloodlang_guide', { topic: 'a'.repeat(65) }, /topic too long \(max 64 chars\)/);
    await expectToolError('bloodlang_guide', { topic: 'Bad Topic!' }, /invalid guide topic/);

    for (const args of [
      {}, { topic: '' }, { topic: '   ' }, { topic: 42 }, { topic: null }, { topic: [] },
      { topic: 'x'.repeat(65) }, { topic: 'Bad Topic!' }, { topic: '../etc/passwd' }, { topic: 'a/b' }, { topic: '-leading' },
      { topic: 'definitely-not-a-topic' },
    ]) {
      await expectToolError('bloodlang_guide', args);
    }
    await expectToolError('bloodlang_guide', { topic: 'definitely-not-a-topic' }, /unknown guide topic/);
  });

  test('unknown arguments are rejected for every tool', async () => {
    for (const [name, args] of [
      ['bloodlang_search', { query: 'ownership', extra: 1 }],
      ['bloodlang_read', { path: 'skills/bloodlang/SKILL.md', extra: 1 }],
      ['bloodlang_guide', { topic: 'list', extra: 1 }],
      ['bloodlang_route', { task: 'make a film in bloodshot', extra: 1 }],
      ['bloodlang_status', { extra: 1 }],
      ['bloodlang_status', { query: 'ownership' }],
    ]) {
      await expectToolError(name, args, /unknown argument\(s\)/);
    }
    const valid = await toolJson('bloodlang_status', {});
    assert.equal(valid.server.name, 'bloodlang');
  });
});

describe('MCP contract: stdio transport', () => {
  test('spawned stdio server keeps stdout pure JSON-RPC and handles malformed frames', () => {
    const child = runStdio([
      '{ this is not json',
      null,
      [],
      { jsonrpc: '1.0', id: 2, method: 'ping' },
      { jsonrpc: '2.0', id: 3 },
      { jsonrpc: '2.0', id: 4, method: 'unknown/method' },
      '',
      { jsonrpc: '2.0', id: 5, method: 'ping' },
      { jsonrpc: '2.0', method: 'notifications/initialized' },
      { jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'bloodlang_route', arguments: { task: 'make a film in bloodshot' } } },
      { jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'nope', arguments: {} } },
      { jsonrpc: '2.0', id: 8, method: 'tools/list' },
    ]);
    assert.equal(child.status, 0, child.stderr);
    assert.equal(child.stderr, '');
    const lines = child.stdout.split('\n').filter((l) => l.length > 0);
    assert.equal(lines.length, 10, 'one response per request/error, none for notifications/blanks');
    for (const line of lines) {
      assert.ok(line.startsWith('{') && line.endsWith('}'), 'stdout frame must be a single JSON object');
      const parsed = JSON.parse(line);
      assert.equal(parsed.jsonrpc, '2.0');
    }
    const responses = lines.map((l) => JSON.parse(l));
    assert.equal(responses[0].error.code, -32700);
    assert.equal(responses[0].id, null);
    assert.equal(responses[1].error.code, -32600);
    assert.equal(responses[2].error.code, -32600);
    assert.equal(responses[3].error.code, -32600);
    assert.equal(responses[3].id, 2);
    assert.equal(responses[4].error.code, -32600);
    assert.equal(responses[4].id, 3);
    assert.equal(responses[5].error.code, -32601);
    assert.equal(responses[5].id, 4);
    assert.deepEqual(responses[6].result, {});
    assert.equal(responses[6].id, 5);
    assert.equal(responses[7].id, 6);
    assert.equal(JSON.parse(responses[7].result.content[0].text).skill, 'bloodlang-ecosystem');
    assert.equal(responses[8].error.code, -32602);
    assert.equal(responses[8].id, 7);
    assert.equal(responses[9].id, 8);
    assert.equal(responses[9].result.tools.length, 5);
    assert.ok(child.stdout.endsWith('\n'));
  });

  test('serialized concurrent-ish batch preserves request order and purity', () => {
    const messages = [
      { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } },
      { jsonrpc: '2.0', method: 'notifications/initialized' },
      { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'bloodlang_status', arguments: {} } },
      { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'bloodlang_search', arguments: { query: 'ownership view clone', scope: 'guide', limit: 3 } } },
      { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'bloodlang_guide', arguments: { topic: 'ownership' } } },
      { jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'bloodlang_route', arguments: { task: 'build a website with blood-web islands' } } },
      { jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'bloodlang_read', arguments: { path: 'skills/bloodlang/SKILL.md', maxChars: 500 } } },
      { jsonrpc: '2.0', id: 7, method: 'ping' },
      { jsonrpc: '2.0', id: 8, method: 'tools/call', params: { name: 'bloodlang_search', arguments: { query: 'ownership', scope: 'bad' } } },
    ];
    const child = runStdio(messages);
    assert.equal(child.status, 0, child.stderr);
    assert.equal(child.stderr, '');
    const lines = child.stdout.split('\n').filter(Boolean);
    assert.equal(lines.length, 8);
    const responses = lines.map((l) => JSON.parse(l));
    assert.deepEqual(responses.map((r) => r.id), [1, 2, 3, 4, 5, 6, 7, 8]);
    assert.equal(JSON.parse(responses[1].result.content[0].text).server.name, 'bloodlang');
    assert.equal(JSON.parse(responses[2].result.content[0].text).results.length, 3);
    assert.ok(JSON.parse(responses[3].result.content[0].text).content.includes('ownership'));
    assert.equal(JSON.parse(responses[4].result.content[0].text).skill, 'bloodlang-ecosystem');
    assert.ok(JSON.parse(responses[5].result.content[0].text).content.includes('truncated at 500 chars'));
    assert.deepEqual(responses[6].result, {});
    assert.equal(responses[7].error.code, -32602);
  });

  test('invalid JSON-RPC frames never leak non-protocol output and server survives them', () => {
    const child = runStdio([
      'not json at all',
      '{"jsonrpc":"2.0","id":1,"method":"ping"}',
      '{"jsonrpc":"2.0","id":2,"method":"tools/call","params":{"name":"bloodlang_search","arguments":{"query":""}}}',
      '{"jsonrpc":"2.0","id":3,"method":"ping"}',
      '{"jsonrpc":"2.0","id":4,"method":"notifications/initialized"}',
    ]);
    assert.equal(child.status, 0, child.stderr);
    assert.equal(child.stderr, '');
    const lines = child.stdout.split('\n').filter(Boolean);
    assert.equal(lines.length, 5);
    const parsed = lines.map((l) => JSON.parse(l));
    assert.equal(parsed[0].error.code, -32700);
    assert.deepEqual(parsed[1].result, {});
    assert.equal(parsed[2].error.code, -32602);
    assert.deepEqual(parsed[3].result, {});
    assert.equal(parsed[3].id, 3);
    assert.deepEqual(parsed[4], { jsonrpc: '2.0', id: 4, result: {} });
  });
});
