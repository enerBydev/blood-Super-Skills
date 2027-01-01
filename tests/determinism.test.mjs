import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { P, readJson } from '../tools/lib.mjs';
import { buildIndex, INDEX_VERSION, K1, B } from '../mcp/build-index.mjs';
import { loadIndex, search } from '../mcp/search.mjs';
import { validateBundle, checkIndex } from '../tools/observability/checks.mjs';
import { routeTask } from '../mcp/server.mjs';

const root = P.root;
const cli = join(root, 'tools', 'cli.mjs');

function runCli(args) {
  const obsDir = mkdtempSync(join(tmpdir(), 'bloodlang-det-obs-'));
  try {
    return spawnSync(process.execPath, [cli, ...args], {
      cwd: root,
      env: { ...process.env, BLOODLANG_OBSERVABILITY_DIR: obsDir },
      encoding: 'utf8',
      timeout: 60000,
    });
  } finally {
    rmSync(obsDir, { recursive: true, force: true });
  }
}

describe('determinism', () => {
  test('committed index rebuild is byte-identical and structurally valid', (t) => {
    const committedRaw = readFileSync(join(root, 'knowledge', 'search-index.json'), 'utf8');
    const committed = JSON.parse(committedRaw);
    const freshA = buildIndex({ out: null });
    const freshB = buildIndex({ out: null });
    assert.equal(JSON.stringify(freshA), JSON.stringify(freshB));
    assert.equal(JSON.stringify(freshA.sections), JSON.stringify(committed.sections));
    assert.equal(JSON.stringify(freshA.terms), JSON.stringify(committed.terms));
    assert.deepEqual(freshA.totals, committed.totals);
    assert.equal(freshA.avgLength, committed.avgLength);
    assert.equal(freshA.version, INDEX_VERSION);
    assert.equal(freshA.k1, K1);
    assert.equal(freshA.b, B);
    assert.equal(freshA.version, committed.version);

    const dir = mkdtempSync(join(tmpdir(), 'bloodlang-det-index-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const outA = join(dir, 'a.json');
    const outB = join(dir, 'b.json');
    buildIndex({ out: outA });
    buildIndex({ out: outB });
    const rawA = readFileSync(outA, 'utf8');
    const rawB = readFileSync(outB, 'utf8');
    assert.equal(rawA, rawB);
    assert.equal(rawA, committedRaw);
    assert.ok(rawA.endsWith('\n'));
    assert.deepEqual(Object.keys(committed), ['version', 'k1', 'b', 'builtFrom', 'totals', 'avgLength', 'sections', 'terms']);
    assert.ok(!/generatedAt|builtAt|timestamp/i.test(JSON.stringify({ totals: committed.totals, version: committed.version, builtFrom: committed.builtFrom })));
    assert.ok(!rawA.includes(root), 'index must not contain absolute repo paths');

    assert.equal(committed.totals.sections, committed.sections.length);
    assert.equal(committed.totals.terms, Object.keys(committed.terms).length);
    assert.equal(committed.totals.tokens, committed.sections.reduce((n, s) => n + s.length, 0));
    assert.equal(committed.avgLength, Number((committed.totals.tokens / committed.sections.length).toFixed(6)));
    const uniquePaths = new Set(committed.sections.map((s) => s.path));
    assert.equal(committed.totals.documents, uniquePaths.size);

    const sortedKeys = Object.keys(committed.terms).slice().sort();
    assert.deepEqual(Object.keys(committed.terms), sortedKeys);
    for (let i = 0; i < committed.sections.length; i++) {
      const s = committed.sections[i];
      assert.equal(s.id, i);
      assert.ok(!s.path.startsWith('/') && !s.path.includes('..'), s.path);
      assert.ok(s.path.endsWith('.md') || s.path.endsWith('.mdx'), s.path);
      assert.ok(s.length > 0 && Number.isInteger(s.length));
      assert.ok(!s.path.endsWith('.es.md'));
    }
    for (const [term, postings] of Object.entries(committed.terms)) {
      assert.ok(term.length > 0 && term === term.toLowerCase());
      assert.ok(Array.isArray(postings) && postings.length > 0);
      let prev = -1;
      for (const [id, tf] of postings) {
        assert.ok(Number.isInteger(id) && id > prev && id < committed.sections.length);
        assert.ok(Number.isInteger(tf) && tf > 0);
        prev = id;
      }
    }
  });

  test('manifest, lock, sources and version carriers are coherent', () => {
    const manifest = readJson(P.manifest);
    const lock = readJson(P.lock);
    const sources = readJson(P.sources);
    const pkg = readJson(join(root, 'package.json'));
    const plugin = readJson(join(root, '.claude-plugin', 'plugin.json'));
    const versionFile = readFileSync(join(root, 'VERSION'), 'utf8').trim();
    assert.equal(manifest.bundleVersion, pkg.version);
    assert.equal(manifest.bundleVersion, plugin.version);
    assert.equal(manifest.bundleVersion, versionFile);
    assert.equal(manifest.bloodLatest, lock.bloodLatest);
    assert.equal(manifest.generatedAt, lock.generatedAt);
    assert.ok(!Number.isNaN(Date.parse(manifest.generatedAt)));

    const manifestIds = manifest.sources.map((s) => s.id);
    const lockIds = Object.keys(lock.sources);
    assert.deepEqual([...manifestIds].sort(), [...lockIds].sort());
    const registered = new Set(sources.sources.map((s) => s.id));
    for (const id of lockIds) assert.ok(registered.has(id), 'unregistered source ' + id);

    assert.equal(manifest.counts.sources, manifest.sources.length);
    assert.equal(manifest.counts.files, manifest.sources.reduce((n, s) => n + s.fileCount, 0));
    assert.equal(manifest.counts.bytes, manifest.sources.reduce((n, s) => n + s.bytes, 0));

    for (const ms of manifest.sources) {
      const ls = lock.sources[ms.id];
      for (const key of ['id', 'repo', 'branch', 'treeSha', 'fileCount', 'bytes']) {
        assert.equal(ls[key], ms[key], ms.id + '.' + key);
      }
      assert.match(ls.treeSha, /^[0-9a-f]{40}$/);
      assert.equal(ls.files.length, ls.fileCount, ms.id + ' fileCount');
      assert.equal(ls.files.reduce((n, f) => n + f.bytes, 0), ls.bytes, ms.id + ' bytes');
      const seen = new Set();
      for (const f of ls.files) {
        assert.ok(typeof f.path === 'string' && f.path && !f.path.startsWith('/') && !f.path.includes('..'), f.path);
        assert.match(f.sha, /^[0-9a-f]{40}$/);
        assert.ok(Number.isInteger(f.bytes) && f.bytes >= 0);
        assert.ok(!seen.has(f.path), 'duplicate lock path ' + f.path);
        seen.add(f.path);
      }
    }
    const validation = validateBundle({ root });
    assert.equal(validation.ok, true, JSON.stringify(validation.errors));
    const freshness = checkIndex({ root });
    assert.equal(freshness.ok, true, freshness.error);
  });

  test('search, router and eval JSON outputs are stable across runs', () => {
    const queries = ['ownership view clone', 'typed effects needs fails provide', 'bloodshot first film', 'tls audit wycheproof'];
    for (const q of queries) {
      const a = search(q, { limit: 8 });
      const b = search(q, { limit: 8 });
      assert.deepEqual(a, b);
      assert.equal(JSON.stringify(a), JSON.stringify(b));
    }
    const other = search('ownership view clone', { limit: 8, scope: 'guide' });
    assert.deepEqual(search('ownership view clone', { limit: 8, scope: 'guide' }), other);

    const task = 'audit pkg/tls with wycheproof and constant time';
    assert.deepEqual(routeTask(task), routeTask(task));

    const first = runCli(['eval', '--json']);
    const second = runCli(['eval', '--json']);
    assert.equal(first.status, 0, first.stderr);
    assert.equal(second.status, 0, second.stderr);
    assert.equal(first.stderr, '');
    assert.equal(second.stderr, '');
    assert.equal(first.stdout, second.stdout);
    const report = JSON.parse(first.stdout);
    assert.equal(report.schema, 1);
    assert.equal(report.kind, 'bloodlang-eval-report');
    assert.equal(report.ok, true);
    assert.equal(report.passed, report.total);
    assert.ok(!/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(first.stdout), 'eval JSON must not contain timestamps');
    assert.ok(!first.stdout.includes(root), 'eval JSON must not contain absolute repo paths');
  });

  test('fixture index writes are deterministic', (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'bloodlang-det-fixture-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    mkdirSync(join(dir, 'knowledge', 'guide'), { recursive: true });
    mkdirSync(join(dir, 'skills', 'alpha'), { recursive: true });
    writeFileSync(join(dir, 'knowledge', 'guide', 'b.md'), '# Beta\n\nbeta intro\n\n## Second\n\nalpha beta beta\n\n## First\n\ngamma alpha\n', 'utf8');
    writeFileSync(join(dir, 'knowledge', 'guide', 'a.md'), '---\nname: a\n---\n# Alpha\n\nalpha beta gamma\n', 'utf8');
    writeFileSync(join(dir, 'skills', 'alpha', 'SKILL.md'), '# Skill\n\nAlpha skill content.\n', 'utf8');
    const outA = join(dir, 'idx-a.json');
    const outB = join(dir, 'idx-b.json');
    buildIndex({ root: dir, out: outA });
    buildIndex({ root: dir, out: outB });
    assert.equal(readFileSync(outA, 'utf8'), readFileSync(outB, 'utf8'));
    const idx = loadIndex(outA);
    assert.deepEqual(idx.sections.map((s) => s.path + '#' + s.section), [
      'knowledge/guide/a.md#Alpha',
      'knowledge/guide/b.md#Beta',
      'knowledge/guide/b.md#Second',
      'knowledge/guide/b.md#First',
      'skills/alpha/SKILL.md#Skill',
    ]);
  });
});
