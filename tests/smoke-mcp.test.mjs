import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { P, readJson } from '../tools/lib.mjs';
import {
  EXPECTED_TOOLS, validateStdoutLine, validateStdoutLines, runSmoke,
} from '../tools/smoke-mcp.mjs';

const root = P.root;
const serverPath = join(root, 'mcp', 'server.mjs');
const smokeScript = join(root, 'tools', 'smoke-mcp.mjs');
const okLine = JSON.stringify({ jsonrpc: '2.0', id: 1, result: {} });
const errorLine = JSON.stringify({ jsonrpc: '2.0', id: null, error: { code: -32700, message: 'parse error' } });

function fixtureScript(t, body) {
  const dir = mkdtempSync(join(tmpdir(), 'bloodlang-smoke-fixture-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, 'fixture-server.mjs');
  const importUrl = pathToFileURL(serverPath).href;
  writeFileSync(file, `import { serve } from ${JSON.stringify(importUrl)};\n${body}\n`, 'utf8');
  return file;
}

describe('smoke-mcp: stdout purity parser', () => {
  test('validateStdoutLine accepts JSON-RPC responses and rejects malformed/non-JSON lines', () => {
    const ok = validateStdoutLine(okLine);
    assert.equal(ok.ok, true);
    assert.equal(ok.message.id, 1);
    assert.equal(validateStdoutLine(errorLine).ok, true);
    assert.equal(validateStdoutLine('console.log("stray")').ok, false);
    assert.match(validateStdoutLine('console.log("stray")').error, /non-JSON stdout line/);
    assert.match(validateStdoutLine('{').error, /non-JSON stdout line/);
    assert.match(validateStdoutLine('[]').error, /not an object/);
    assert.match(validateStdoutLine('42').error, /not an object/);
    assert.match(validateStdoutLine('{"jsonrpc":"1.0","id":1,"result":{}}').error, /not JSON-RPC 2\.0/);
    assert.match(validateStdoutLine('{"jsonrpc":"2.0","id":1}').error, /neither result nor error/);
    assert.match(validateStdoutLine('{"jsonrpc":"2.0","result":{}}').error, /missing id/);
    assert.match(validateStdoutLine('').error, /empty stdout line/);
  });

  test('validateStdoutLines enforces newline-delimited purity and catches blank lines', () => {
    const good = validateStdoutLines(`${okLine}\n${errorLine}\n`);
    assert.equal(good.ok, true);
    assert.equal(good.messages.length, 2);
    assert.equal(good.messages[0].id, 1);
    assert.equal(validateStdoutLines(okLine).ok, true, 'final newline is optional');
    const stray = validateStdoutLines(`${okLine}\nSTRAY\n${errorLine}\n`);
    assert.equal(stray.ok, false);
    assert.equal(stray.errors.length, 1);
    assert.match(stray.errors[0], /non-JSON stdout line: STRAY/);
    const blank = validateStdoutLines(`${okLine}\n\n${errorLine}\n`);
    assert.equal(blank.ok, false);
    assert.match(blank.errors[0], /empty stdout line/);
    assert.equal(validateStdoutLines('\n').ok, false);
  });
});

describe('smoke-mcp: full handshake and failure detection', () => {
  test('runSmoke completes initialize/initialized/tools/list/tools-call/ping and returns summary', async () => {
    assert.deepEqual(EXPECTED_TOOLS, ['bloodlang_search', 'bloodlang_read', 'bloodlang_guide', 'bloodlang_route', 'bloodlang_status']);
    const summary = await runSmoke();
    assert.equal(summary.server.name, 'bloodlang');
    assert.deepEqual(summary.tools, EXPECTED_TOOLS);
    assert.match(summary.bloodLatest, /^v0\.0\.\d+$/);
    assert.ok(summary.sections > 2000);
    assert.ok(summary.sources >= 14);
    assert.ok(summary.topHit.path.includes('bloodshot'));
    assert.ok(summary.guideTopics >= 14);
    assert.equal(summary.readPath, 'skills/bloodlang/SKILL.md');
    assert.equal(summary.routeSkill, 'bloodlang-ecosystem');
  });

  test('CLI smoke exits 0 with clean stdout/stderr', () => {
    const obs = mkdtempSync(join(tmpdir(), 'bloodlang-smoke-obs-'));
    try {
      const res = spawnSync(process.execPath, [smokeScript], {
        cwd: root,
        env: { ...process.env, BLOODLANG_OBSERVABILITY_DIR: obs },
        encoding: 'utf8',
        timeout: 30000,
      });
      assert.equal(res.status, 0, res.stderr || res.stdout);
      assert.equal(res.stderr, '');
      assert.match(res.stdout, /^MCP STDIO SMOKE OK$/m);
      assert.match(res.stdout, /tools: bloodlang_search, bloodlang_read, bloodlang_guide, bloodlang_route, bloodlang_status/);
      const guideTopicCount = readJson(join(root, 'shared', 'guide-topics.json')).topics.length;
      assert.ok(res.stdout.includes('guide topics: ' + guideTopicCount + ' |'), res.stdout);
    } finally {
      rmSync(obs, { recursive: true, force: true });
    }
  });

  test('smoke exits non-zero when the server writes a stray stdout line', (t) => {
    const fixture = fixtureScript(t, `process.stdout.write('STRAY console.log LINE\\n');\nawait serve();`);
    const obs = mkdtempSync(join(tmpdir(), 'bloodlang-smoke-stray-obs-'));
    try {
      const res = spawnSync(process.execPath, [smokeScript], {
        cwd: root,
        env: { ...process.env, BLOODLANG_SMOKE_SERVER: fixture, BLOODLANG_OBSERVABILITY_DIR: obs },
        encoding: 'utf8',
        timeout: 30000,
      });
      assert.equal(res.status, 1, res.stdout + res.stderr);
      assert.equal(res.stdout, '');
      assert.match(res.stderr, /SMOKE FAIL: stdout purity violation/);
      assert.match(res.stderr, /non-JSON stdout line: STRAY console\.log LINE/);
      assert.ok(!res.stderr.includes('MCP STDIO SMOKE OK'));
    } finally {
      rmSync(obs, { recursive: true, force: true });
    }
  });

  test('smoke fails when the server writes to stderr', async (t) => {
    const fixture = fixtureScript(t, `process.stderr.write('diagnostic noise\\n');\nawait serve();`);
    await assert.rejects(() => runSmoke({ server: fixture }), /server wrote to stderr: diagnostic noise/);
  });

  test('smoke fails on timeout with a hanging server', async (t) => {
    const fixture = fixtureScript(t, `setInterval(() => {}, 1000);`);
    await assert.rejects(() => runSmoke({ server: fixture, timeoutMs: 150 }), /timed out after 150ms/);
  });

  test('smoke, MCP server and cli mcp work through a symlinked repository directory', (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'bloodlang-symlink-entry-'));
    const obs = join(dir, 'obs');
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const link = join(dir, 'repo-link');
    symlinkSync(root, link, 'dir');
    const env = { ...process.env, BLOODLANG_OBSERVABILITY_DIR: obs };

    const smoke = spawnSync(process.execPath, [join(link, 'tools', 'smoke-mcp.mjs')], {
      cwd: link, env, encoding: 'utf8', timeout: 30000,
    });
    assert.equal(smoke.status, 0, smoke.stderr || smoke.stdout);
    assert.equal(smoke.stderr, '');
    assert.match(smoke.stdout, /^MCP STDIO SMOKE OK$/m);

    const ping = JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'ping', params: {} }) + '\n';
    const server = spawnSync(process.execPath, [join(link, 'mcp', 'server.mjs')], {
      cwd: link, env, input: ping, encoding: 'utf8', timeout: 30000,
    });
    assert.equal(server.status, 0, server.stderr || server.stdout);
    assert.equal(server.stderr, '');
    const serverLines = server.stdout.split('\n').filter(Boolean);
    assert.equal(serverLines.length, 1);
    assert.deepEqual(JSON.parse(serverLines[0]), { jsonrpc: '2.0', id: 1, result: {} });

    const cliMcp = spawnSync(process.execPath, [join(link, 'tools', 'cli.mjs'), 'mcp'], {
      cwd: link, env, input: ping, encoding: 'utf8', timeout: 30000,
    });
    assert.equal(cliMcp.status, 0, cliMcp.stderr || cliMcp.stdout);
    assert.equal(cliMcp.stderr, '');
    const cliLines = cliMcp.stdout.split('\n').filter(Boolean);
    assert.equal(cliLines.length, 1);
    assert.deepEqual(JSON.parse(cliLines[0]), { jsonrpc: '2.0', id: 1, result: {} });
  });
});
