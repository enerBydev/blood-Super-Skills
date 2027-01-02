import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { P, readJson, walk, parseFrontmatter } from '../tools/lib.mjs';
import { buildIndex } from '../mcp/build-index.mjs';
import { loadIndex, search } from '../mcp/search.mjs';
import { handleMessage, routeTask } from '../mcp/server.mjs';

const root = P.root;

describe('knowledge bundle provenance', () => {
  const manifest = readJson(P.manifest);
  const lock = readJson(P.lock);

  test('manifest pins blood v0.0.x and has sources', () => {
    assert.match(manifest.bloodLatest, /^v\d+\.\d+\.\d+$/);
    assert.ok(manifest.counts.sources >= 14);
    assert.ok(manifest.counts.files >= 400);
  });

  test('every locked source snapshot exists with exact file count', () => {
    for (const [id, e] of Object.entries(lock.sources)) {
      const dir = join(P.upstream, id);
      assert.ok(existsSync(dir), `missing ${id}`);
      const files = walk(dir);
      assert.equal(files.length, e.fileCount, `${id} file count drift`);
    }
  });

  test('core canonical docs exist', () => {
    for (const rel of [
      'blood-core/docs/guide/README.md',
      'blood-core/docs/guide/ownership.md',
      'blood-core/skills/blood/SKILL.md',
      'blood-core/pkg/README.md',
      'blood-core/.github/SECURITY.md',
      'bloodshot/skills/bloodshot/SKILL.md',
      'switchblade/site/llms.txt',
    ]) assert.ok(existsSync(join(P.upstream, rel)), rel);
  });
});

describe('skills', () => {
  const skillFiles = walk(join(root, 'skills')).filter((f) => f.endsWith('SKILL.md'));
  test('six canonical skills + spanish router present', () => {
    const names = skillFiles.map((f) => f.split('/').slice(-2, -1)[0]).sort();
    for (const n of ['bloodlang', 'bloodlang-language', 'bloodlang-cli', 'bloodlang-compiler', 'bloodlang-verify', 'bloodlang-ecosystem']) {
      assert.ok(names.includes(n), `missing skill ${n}`);
    }
    assert.ok(existsSync(join(root, 'skills/bloodlang/SKILL.es.md')));
  });

  test('frontmatter name matches directory and description is useful', () => {
    for (const f of skillFiles) {
      const text = readFileSync(f, 'utf8');
      const meta = parseFrontmatter(text);
      const dir = f.split('/').slice(-2, -1)[0];
      assert.ok(meta.name, `frontmatter name ${f}`);
      assert.equal(meta.name, dir, `${f} name mismatch`);
      assert.ok((meta.description || '').replace(/[>\-\s]/g, '').length > 60, `${f} description too short`);
    }
  });

  test('routing targets all exist', () => {
    const routing = readJson(join(root, 'shared/routing.json'));
    const dirs = new Set(walk(join(root, 'skills')).filter((f) => f.endsWith('SKILL.md')).map((f) => f.split('/').slice(-2, -1)[0]));
    assert.ok(dirs.has(routing.default));
    for (const r of routing.rules) assert.ok(dirs.has(r.skill), r.skill);
  });
});

describe('search index', () => {
  test('committed index loads and has sections', () => {
    const idx = loadIndex();
    assert.ok(idx.sections.length > 2000);
    assert.ok(idx.totals.documents > 450);
  });

  test('index is deterministic (rebuild equals committed sections)', () => {
    const committed = loadIndex();
    const fresh = buildIndex({ out: null });
    assert.equal(JSON.stringify(fresh.sections), JSON.stringify(committed.sections));
  });

  test('BM25 finds canonical answers', () => {
    const cases = [
      { q: 'ownership view clone to_owned', part: 'ownership.md', scope: 'guide' },
      { q: 'typed effects needs fails provide', part: 'effects.md', scope: 'guide' },
      { q: 'concurrency race channels tasks', part: 'concurrency.md', scope: 'guide' },
      { q: 'ffi c abi export wasm', part: 'ffi.md', scope: 'guide' },
      { q: 'bloodshot first film', part: 'bloodshot', scope: 'ecosystem' },
      { q: 'thorn registry recipes', part: 'thorn-packages', scope: 'ecosystem' },
      { q: 'TLS audit onboarding', part: 'tls-audit-onboarding', scope: 'security' },
    ];
    for (const c of cases) {
      const hits = search(c.q, { limit: 8, scope: c.scope });
      assert.ok(hits.length, `no hits for ${c.q}`);
      assert.ok(hits.some((h) => h.path.includes(c.part)), `${c.q} -> ${hits[0]?.path} lacks ${c.part}`);
    }
  });

  test('scope filter restricts paths', () => {
    const hits = search('ownership', { scope: 'guide', limit: 10 });
    assert.ok(hits.every((h) => h.path.includes('/docs/guide/')));
  });
});

describe('router evals', () => {
  const cases = readJson(join(root, 'evals/routing.json')).cases;
  test(`all ${cases.length} routing cases pass`, () => {
    for (const c of cases) assert.equal(routeTask(c.task).skill, c.expect, c.task);
  });
});

describe('MCP JSON-RPC', () => {
  const send = (msg) => handleMessage({ jsonrpc: '2.0', id: 1, ...msg });

  test('initialize returns server info and tools', async () => {
    const init = await send({ method: 'initialize', params: {} });
    assert.equal(init.result.serverInfo.name, 'bloodlang');
    const list = await send({ method: 'tools/list' });
    assert.equal(list.result.tools.length, 5);
  });

  test('bloodlang_status works', async () => {
    const res = await send({ method: 'tools/call', params: { name: 'bloodlang_status', arguments: {} } });
    const data = JSON.parse(res.result.content[0].text);
    assert.match(data.bloodLatest, /v0\.0\.\d+/);
    assert.ok(data.index.sections > 2000);
  });

  test('bloodlang_search returns JSON results', async () => {
    const res = await send({ method: 'tools/call', params: { name: 'bloodlang_search', arguments: { query: 'race tasks', limit: 3 } } });
    const data = JSON.parse(res.result.content[0].text);
    assert.ok(data.results.length >= 1);
  });

  test('bloodlang_guide returns the ownership card', async () => {
    const res = await send({ method: 'tools/call', params: { name: 'bloodlang_guide', arguments: { topic: 'ownership' } } });
    const data = JSON.parse(res.result.content[0].text);
    assert.match(data.content, /ownership|borrow/i);
  });

  test('bloodlang_route routes bloodshot', async () => {
    const res = await send({ method: 'tools/call', params: { name: 'bloodlang_route', arguments: { task: 'make a film in bloodshot' } } });
    assert.equal(JSON.parse(res.result.content[0].text).skill, 'bloodlang-ecosystem');
  });

  test('bloodlang_read blocks path traversal', async () => {
    const res = await send({ method: 'tools/call', params: { name: 'bloodlang_read', arguments: { path: '../../../../etc/passwd' } } });
    assert.ok(res.error);
  });

  test('unknown tool errors', async () => {
    const res = await send({ method: 'tools/call', params: { name: 'nope', arguments: {} } });
    assert.equal(res.error.code, -32602);
  });
});