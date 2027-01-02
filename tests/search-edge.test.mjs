import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { tokenize, stem, walk } from '../tools/lib.mjs';
import { loadIndex, search, scopeMatch, SCOPE_NAMES } from '../mcp/search.mjs';
import { buildIndex } from '../mcp/build-index.mjs';

function makeTemp(t, prefix = 'bloodlang-search-edge-') {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

function tinyIndex() {
  const sections = [
    { id: 0, path: 'skills/b.md', section: 'B', length: 2, content: 'alpha beta' },
    { id: 1, path: 'skills/a.md', section: 'A', length: 2, content: 'alpha beta' },
    { id: 2, path: 'skills/a.md', section: 'Z', length: 2, content: 'alpha beta' },
    { id: 3, path: 'skills/c.md', section: 'C', length: 4, content: 'alpha beta gamma delta' },
  ];
  return {
    version: 1, k1: 1.2, b: 0.75, avgLength: 2.5, sections,
    terms: {
      alpha: [[0, 1], [1, 1], [2, 1], [3, 1]],
      beta: [[0, 1], [1, 1], [2, 1], [3, 1]],
      gamma: [[3, 1]],
      delta: [[3, 1]],
    },
  };
}

describe('tokenizer and stemmer', () => {
  test('lowercases, strips punctuation/stopwords and stems deterministically', () => {
    assert.deepEqual(tokenize('Ownership, BORROWS and views!'), ['ownership', 'borrow', 'view']);
    assert.deepEqual(tokenize('Running stopped boxes classes cities'), ['run', 'stop', 'box', 'class', 'city']);
    assert.deepEqual(tokenize('to_owned store_v2 v0 utf8 123 456'), ['to_owned', 'store_v2', 'v0', 'utf8']);
    assert.deepEqual(tokenize(''), []);
    assert.deepEqual(tokenize(12345), []);
    assert.deepEqual(tokenize('the and of de la el los las un una y o en que para por con sin'), []);
  });

  test('stem edge cases are pure and stable', () => {
    const cases = [
      ['run', 'run'], ['the', 'the'], ['types', 'typ'], ['views', 'view'], ['boxes', 'box'],
      ['classes', 'class'], ['running', 'run'], ['stopped', 'stop'], ['cities', 'city'], ['ties', 'tie'],
      ['ss', 'ss'], ['store_v2', 'store_v2'], ['v2', 'v2'], ['123', '123'],
      ['borrowing', 'borrow'], ['borrowed', 'borrow'],
    ];
    for (const [input, expected] of cases) {
      assert.equal(stem(input), expected, input);
      assert.equal(stem(input), stem(input), 'stem must be deterministic');
    }
  });

  test('unicode is ignored by ASCII tokenizer without throwing', () => {
    assert.deepEqual(tokenize('日本語 😀'), []);
    assert.deepEqual(tokenize('日本語 emoji 😀'), ['emoji']);
    assert.deepEqual(tokenize('ownership café'), ['ownership', 'caf']);
    assert.deepEqual(tokenize('ñ ññ'), []);
    assert.ok(Array.isArray(tokenize('más')));
  });
});

describe('search edges', () => {
  test('empty, stopwords-only, whitespace and non-string queries', () => {
    const idx = tinyIndex();
    assert.deepEqual(search('', { index: idx }), []);
    assert.deepEqual(search('   ', { index: idx }), []);
    assert.deepEqual(search('the and of de la', { index: idx }), []);
    assert.deepEqual(search('123 456', { index: idx }), []);
    assert.throws(() => search(123, { index: idx }), /query must be a string/);
    assert.throws(() => search(null, { index: idx }), /query must be a string/);
  });

  test('duplicate query terms do not double-score', () => {
    const idx = tinyIndex();
    assert.deepEqual(search('alpha alpha ALPHA', { index: idx }), search('alpha', { index: idx }));
  });

  test('limit is clamped to integer 1..50 with safe fallback', () => {
    const idx = tinyIndex();
    assert.equal(search('alpha', { index: idx, limit: 1 }).length, 1);
    assert.equal(search('alpha', { index: idx, limit: 2 }).length, 2);
    assert.equal(search('alpha', { index: idx, limit: 100 }).length, 4);
    assert.equal(search('alpha', { index: idx, limit: 0 }).length, 1);
    assert.equal(search('alpha', { index: idx, limit: -5 }).length, 1);
    assert.equal(search('alpha', { index: idx, limit: 2.9 }).length, 2);
    assert.equal(search('alpha', { index: idx, limit: Number.NaN }).length, 4);
    assert.equal(search('alpha', { index: idx, limit: Number.POSITIVE_INFINITY }).length, 4);
    assert.equal(search('alpha', { index: idx, limit: undefined }).length, 4);

    const many = {
      k1: 1.2, b: 0.75, avgLength: 1,
      sections: Array.from({ length: 60 }, (_, i) => ({ id: i, path: 'skills/doc-' + String(i).padStart(2, '0') + '.md', section: 'S', length: 1, content: 'alpha' })),
      terms: { alpha: Array.from({ length: 60 }, (_, i) => [i, 1]) },
    };
    assert.equal(search('alpha', { index: many, limit: 100 }).length, 50);
    assert.equal(search('alpha', { index: many, limit: 50 }).length, 50);
    assert.equal(search('alpha', { index: many, limit: 1 }).length, 1);
  });

  test('deterministic tie-break sorts by score desc, path asc, section locale', () => {
    const idx = tinyIndex();
    const results = search('alpha beta', { index: idx });
    assert.deepEqual(results.slice(0, 3).map((r) => r.path + ' § ' + r.section), [
      'skills/a.md § A', 'skills/a.md § Z', 'skills/b.md § B',
    ]);
    assert.equal(results[3].path, 'skills/c.md');
    assert.ok(results[0].score >= results[1].score);
    assert.deepEqual(search('alpha beta', { index: idx }), results);
    assert.equal(JSON.stringify(search('alpha beta', { index: idx })), JSON.stringify(results));
  });

  test('snippets are bounded and contain query context', () => {
    const idx = {
      k1: 1.2, b: 0.75, avgLength: 20,
      sections: [{ id: 0, path: 'skills/x.md', section: 'X', length: 20, content: ('filler '.repeat(80)) + 'needle ' + ('trailer '.repeat(80)) }],
      terms: { needle: [[0, 1]] },
    };
    const [hit] = search('needle', { index: idx });
    assert.ok(hit.snippet.length <= 200);
    assert.ok(hit.snippet.includes('needle'));
    assert.ok(hit.snippet.startsWith('…'));
    assert.ok(hit.snippet.endsWith('…'));
    const short = { k1: 1.2, b: 0.75, avgLength: 2, sections: [{ id: 0, path: 'skills/y.md', section: 'Y', length: 2, content: 'needle here' }], terms: { needle: [[0, 1]] } };
    assert.equal(search('needle', { index: short })[0].snippet, 'needle here');
  });

  test('special characters and regex metacharacters never throw or inject patterns', () => {
    const idx = tinyIndex();
    for (const q of ['[', '(', '.*', '.+', '^$', 'a|b', 'alpha.*', 'C++', 'a{2}', '\\', '?', '()']) {
      const out = search(q, { index: idx });
      assert.ok(Array.isArray(out), q);
      assert.deepEqual(search(q, { index: idx }), out);
    }
    assert.deepEqual(search('.*', { index: idx }), []);
    assert.deepEqual(search('alpha.*', { index: idx }), search('alpha', { index: idx }));
    assert.deepEqual(search('alpha|beta', { index: idx }), search('alpha beta', { index: idx }));
  });

  test('scope filters and names are consistent', () => {
    assert.deepEqual(SCOPE_NAMES, ['all', 'guide', 'skill', 'compiler', 'ecosystem', 'community', 'pkg', 'security']);
    for (const scope of SCOPE_NAMES) assert.equal(typeof scopeMatch('knowledge/upstream/blood-core/docs/guide/language.md', scope), 'boolean');
    assert.equal(scopeMatch('skills/bloodlang/SKILL.md', 'skill'), true);
    assert.equal(scopeMatch('knowledge/upstream/blood-core/docs/guide/language.md', 'guide'), true);
    assert.equal(scopeMatch('knowledge/upstream/thorn/docs/readme.md', 'ecosystem'), true);
    assert.equal(scopeMatch('knowledge/community/awesome.md', 'community'), true);
    assert.equal(scopeMatch('knowledge/upstream/blood-core/pkg/README.md', 'pkg'), true);
    assert.equal(scopeMatch('knowledge/upstream/blood-core/docs/security/tls-audit.md', 'security'), true);
    assert.equal(scopeMatch('skills/bloodlang/SKILL.md', 'bogus'), true, 'unknown internal scope falls back to all');

    const guide = search('ownership', { scope: 'guide', limit: 50 });
    assert.ok(guide.length > 0);
    assert.ok(guide.every((h) => h.path.includes('/docs/guide/')));
    const skill = search('ownership', { scope: 'skill', limit: 50 });
    assert.ok(skill.length > 0);
    assert.ok(skill.every((h) => h.path.startsWith('skills/')));
    const pkg = search('ownership', { scope: 'pkg', limit: 50 });
    assert.ok(pkg.every((h) => h.path.includes('/pkg/') || h.path.includes('/std/')));
    const eco = search('bloodshot', { scope: 'ecosystem', limit: 50 });
    assert.ok(eco.length > 0);
    assert.ok(eco.every((h) => /\/(bloodshot|switchblade|bleed|blood-web|thorn|thorn-packages|bpack|casket|blood-benchmarks|blood-watch|blood-textmate|blood-discord-bot|awesome-blood|hol-awesome-blood|neiii-awesome-blood)\//.test(h.path) || h.path.startsWith('knowledge/community/')));
  });

  test('real index searches are deterministic across calls', () => {
    const a = search('ownership view clone to_owned', { scope: 'guide', limit: 8 });
    const b = search('ownership view clone to_owned', { scope: 'guide', limit: 8 });
    assert.ok(a.length > 0);
    assert.deepEqual(a, b);
    assert.equal(JSON.stringify(a), JSON.stringify(b));
  });

  test('missing, malformed and invalid indexes fail clearly', (t) => {
    const dir = makeTemp(t);
    const missing = join(dir, 'missing-index.json');
    assert.throws(() => loadIndex(missing), /search index missing at/);
    assert.throws(() => loadIndex(missing), (e) => e.message.includes('run: node tools/cli.mjs index'));

    const badJson = join(dir, 'bad.json');
    writeFileSync(badJson, '{ not json', 'utf8');
    assert.throws(() => loadIndex(badJson), /cannot read index/);

    const badShape = join(dir, 'shape.json');
    const section = { id: 0, path: 'skills/x.md', section: 'X', content: 'alpha beta', length: 2 };
    for (const malformed of [
      { sections: 'nope', terms: {} },
      { sections: [], terms: null },
      { sections: [], terms: [] },
      { sections: null, terms: {} },
      { sections: [null], terms: {} },
      { sections: [{ ...section, path: '' }], terms: {} },
      { sections: [{ ...section, path: 42 }], terms: {} },
      { sections: [{ ...section, section: 42 }], terms: {} },
      { sections: [{ ...section, content: null }], terms: {} },
      { sections: [{ ...section, length: 0 }], terms: {} },
      { sections: [{ ...section, length: '2' }], terms: {} },
      { sections: [{ ...section, id: 1 }], terms: {} },
      { sections: [section], terms: { alpha: 'bad' } },
      { sections: [section], terms: { alpha: [] } },
      { sections: [section], terms: { alpha: [[0]] } },
      { sections: [section], terms: { alpha: [[99, 1]] } },
      { sections: [section], terms: { alpha: [[-1, 1]] } },
      { sections: [section], terms: { alpha: [[0.5, 1]] } },
      { sections: [section], terms: { alpha: [[0, 0]] } },
      { sections: [section], terms: { alpha: [[0, 1.5]] } },
      { sections: [section], terms: { alpha: [[0, 1], [0, 2]] } },
      { sections: [section], terms: { alpha: [[1, 1], [0, 1]] } },
      { sections: [section], terms: { alpha: [[0, 1], [2, 1]] } },
      { sections: [section], terms: { alpha: [[0, 1]] }, avgLength: -1 },
      { sections: [section], terms: { alpha: [[0, 1]] }, k1: 'x' },
      { sections: [section], terms: { alpha: [[0, 1]] }, b: null },
    ]) {
      writeFileSync(badShape, JSON.stringify(malformed), 'utf8');
      assert.throws(() => loadIndex(badShape), /invalid index at/, JSON.stringify(malformed));
    }

    const good = join(dir, 'good.json');
    writeFileSync(good, JSON.stringify({ sections: [], terms: {} }), 'utf8');
    assert.deepEqual(loadIndex(good).sections, []);
    assert.deepEqual(search('ownership', { index: loadIndex(good) }), []);

    const valid = join(dir, 'valid.json');
    writeFileSync(valid, JSON.stringify({ version: 1, k1: 1.2, b: 0.75, avgLength: 2, sections: [section], terms: { alpha: [[0, 1]] } }), 'utf8');
    const loaded = loadIndex(valid);
    assert.equal(loaded.sections.length, 1);
    assert.equal(search('alpha', { index: loaded })[0].path, 'skills/x.md');

    assert.throws(() => search('alpha', { index: { sections: null, terms: {} } }), /invalid index/);
    assert.throws(() => search('alpha', { index: { sections: [], terms: null } }), /invalid index/);
    assert.deepEqual(search('alpha', { index: { sections: [section], terms: { alpha: 'bad' } } }), []);
    assert.deepEqual(search('alpha', { index: { sections: [section], terms: { alpha: [[99, 1]] } } }), []);
    assert.deepEqual(search('alpha', { index: { sections: [null], terms: { alpha: [[0, 1]] } } }), []);
  });

  test('unicode content is indexed and searchable by ASCII terms', (t) => {
    const dir = makeTemp(t);
    mkdirSync(join(dir, 'knowledge', 'docs'), { recursive: true });
    writeFileSync(join(dir, 'knowledge', 'docs', 'unicode.md'), '# Guía\n\nOwnership y préstamos; 日本語 note.\n', 'utf8');
    const out = join(dir, 'index.json');
    buildIndex({ root: dir, out });
    const idx = loadIndex(out);
    const [hit] = search('ownership', { index: idx });
    assert.ok(hit);
    assert.equal(hit.path, 'knowledge/docs/unicode.md');
    assert.deepEqual(search('日本語', { index: idx }), []);
    assert.deepEqual(search('prestamos', { index: idx }), []);
  });

  test('fixture index excludes Spanish duplicate .es.md and indexes scoped paths', (t) => {
    const dir = makeTemp(t);
    mkdirSync(join(dir, 'knowledge', 'docs', 'guide'), { recursive: true });
    writeFileSync(join(dir, 'knowledge', 'docs', 'guide', 'language.md'), '# Language\n\nBlood syntax overview.\n', 'utf8');
    writeFileSync(join(dir, 'knowledge', 'docs', 'guide', 'language.es.md'), '# Lenguaje\n\nSintaxis de Blood.\n', 'utf8');
    const out = join(dir, 'index.json');
    buildIndex({ root: dir, out });
    const idx = loadIndex(out);
    const paths = [...new Set(idx.sections.map((s) => s.path))];
    assert.deepEqual(paths, ['knowledge/docs/guide/language.md']);
    assert.equal(idx.totals.documents, 1);
    assert.ok(walk(dir).length >= 3);
  });
});
