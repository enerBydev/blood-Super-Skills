import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, sep } from 'node:path';
import { P, readJson } from '../tools/lib.mjs';

const root = P.root;
const script = join(root, 'scripts', 'run-coverage.mjs');
const baselineFile = join(root, 'shared', 'quality-baseline.json');
const nodeMajor = Number(process.versions.node.split('.')[0]);
const COVERAGE_SKIP = nodeMajor >= 22 ? false : 'coverage gate requires Node >=22 (found ' + process.versions.node + ')';

function runCoverage(args, env = {}) {
  return spawnSync(process.execPath, [script, ...args], {
    cwd: root,
    env: { ...process.env, ...env },
    encoding: 'utf8',
    timeout: 120000,
  });
}

function listFiles(dir) {
  const out = [];
  const stack = [dir];
  while (stack.length) {
    const cur = stack.pop();
    for (const name of readdirSync(cur)) {
      const abs = join(cur, name);
      const st = statSync(abs);
      if (st.isDirectory()) stack.push(abs);
      else if (st.isFile()) out.push(relative(root, abs).split(sep).join('/'));
    }
  }
  return out;
}

function makeFixtureBaseline(dir, name, overrides = {}, thresholds = { lines: 1, branches: 1, functions: 1 }) {
  const copy = JSON.parse(JSON.stringify(readJson(baselineFile)));
  copy.coverage.include = ['tests/fixtures/coverage-gate/src.mjs'];
  copy.coverage.exclude = [];
  copy.coverage.excludeReasons = {};
  copy.coverage.instrumented = ['tests/fixtures/coverage-gate/src.mjs'];
  copy.coverage.thresholds = thresholds;
  for (const [key, value] of Object.entries(overrides)) copy.coverage[key] = value;
  const file = join(dir, name);
  writeFileSync(file, JSON.stringify(copy, null, 2) + '\n', 'utf8');
  return file;
}

describe('coverage gate', () => {
  test('shared/quality-baseline.json records real measured counts, exclusions and consistency', () => {
    const baseline = readJson(baselineFile);
    assert.equal(baseline.schema, 1);
    assert.equal(baseline.kind, 'bloodlang-quality-baseline');
    const rawBaseline = readFileSync(baselineFile, 'utf8');
    assert.ok(/\d/.test(rawBaseline));
    assert.ok(!/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(rawBaseline), 'baseline must not contain timestamps');
    const cov = baseline.coverage;
    assert.equal(cov.nodeMinMajor, 22);
    assert.deepEqual(cov.include, ['tools/**', 'mcp/**', 'scripts/**']);
    const excluded = ['scripts/run-coverage.mjs', 'tools/register-mcp.mjs', 'tools/smoke-mcp.mjs'];
    assert.deepEqual([...cov.exclude].sort(), excluded);
    for (const item of excluded) {
      assert.equal(typeof cov.excludeReasons[item], 'string', 'missing reason for ' + item);
      assert.ok(cov.excludeReasons[item].trim().length > 10, 'reason too short for ' + item);
    }
    assert.ok(Array.isArray(cov.instrumented) && cov.instrumented.length > 0);
    assert.equal(new Set(cov.instrumented).size, cov.instrumented.length, 'instrumented entries must be unique');
    assert.deepEqual(cov.instrumented, [...cov.instrumented].sort(), 'instrumented list must be sorted');

    // Static consistency: every source file under include globs is either instrumented or a declared exclusion.
    const matched = new Set();
    for (const pattern of cov.include) {
      if (pattern.endsWith('/**')) {
        const baseDir = join(root, pattern.slice(0, -3));
        assert.ok(existsSync(baseDir), 'include base missing: ' + pattern);
        for (const file of listFiles(baseDir)) if (/\.(mjs|js|cjs)$/.test(file)) matched.add(file);
      } else if (existsSync(join(root, pattern))) {
        matched.add(pattern);
      } else {
        assert.fail('include pattern matches no file: ' + pattern);
      }
    }
    const expectedInstrumented = [...matched].filter((f) => !excluded.includes(f)).sort();
    assert.deepEqual(cov.instrumented, expectedInstrumented, 'files under include globs missing from report must be declared exclusions');
    for (const item of cov.exclude) assert.ok(matched.has(item), 'excluded path must match include globs: ' + item);
    for (const item of cov.instrumented) assert.ok(existsSync(join(root, item)), 'instrumented file missing: ' + item);

    for (const metric of ['lines', 'branches', 'functions']) {
      const m = cov.measured[metric];
      assert.ok(Number.isInteger(m.covered) && Number.isInteger(m.total) && m.total > 0, metric);
      assert.ok(m.covered <= m.total, metric);
      assert.ok(m.percent > 0 && m.percent <= 100, metric);
      const computed = Number(((m.covered / m.total) * 100).toFixed(2));
      assert.ok(Math.abs(m.percent - computed) <= 0.01, metric + ' percent matches counts: ' + m.percent + ' vs ' + computed);
      const threshold = cov.thresholds[metric];
      assert.ok(typeof threshold === 'number' && threshold >= 50, metric + ' threshold must be non-trivial');
      assert.ok(threshold <= m.percent, metric + ' threshold must not exceed measured baseline');
      const margin = m.percent - threshold;
      assert.ok(margin >= 0 && margin <= 6, metric + ' threshold margin must be honest (0..6 points), got ' + margin);
    }
    const pkg = readJson(join(root, 'package.json'));
    assert.equal(pkg.scripts['test:coverage'], 'node scripts/run-coverage.mjs');
    assert.equal(pkg.scripts.eval, 'node tools/cli.mjs eval');
    assert.equal(pkg.scripts['eval:check'], 'node tools/cli.mjs eval --check');
    assert.ok(!pkg.dependencies && !pkg.devDependencies, 'zero npm dependencies');
  });

  test('script fails when coverage is below thresholds and passes when thresholds are met', { skip: COVERAGE_SKIP }, (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'bloodlang-cov-gate-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const args = (file) => ['--baseline', file, '--test', 'tests/fixtures/coverage-gate/sample.test.mjs'];

    const high = runCoverage(args(makeFixtureBaseline(dir, 'high.json', {}, { lines: 100, branches: 100, functions: 100 })));
    assert.equal(high.status, 1, high.stdout + high.stderr);
    assert.match(high.stdout + high.stderr, /line coverage does not meet threshold of 100%/);
    assert.match(high.stdout + high.stderr, /function coverage does not meet threshold of 100%/);

    const linesOnly = runCoverage(args(makeFixtureBaseline(dir, 'lines.json', {}, { lines: 100, branches: 0, functions: 0 })));
    assert.equal(linesOnly.status, 1);
    assert.match(linesOnly.stdout + linesOnly.stderr, /line coverage does not meet threshold of 100%/);

    const branchesOnly = runCoverage(args(makeFixtureBaseline(dir, 'branches.json', {}, { lines: 0, branches: 100, functions: 0 })));
    assert.equal(branchesOnly.status, 1);
    assert.match(branchesOnly.stdout + branchesOnly.stderr, /branch coverage does not meet threshold of 100%/);

    const functionsOnly = runCoverage(args(makeFixtureBaseline(dir, 'functions.json', {}, { lines: 0, branches: 0, functions: 100 })));
    assert.equal(functionsOnly.status, 1);
    assert.match(functionsOnly.stdout + functionsOnly.stderr, /function coverage does not meet threshold of 100%/);

    const low = runCoverage(args(makeFixtureBaseline(dir, 'low.json')));
    assert.equal(low.status, 0, low.stdout + low.stderr);
    const lowOutput = low.stdout + low.stderr;
    assert.match(lowOutput, /add adds/);
    assert.match(lowOutput, /classify positive/);
    assert.match(lowOutput, /start of coverage report/);
    assert.match(lowOutput, /src\.mjs/);
  });

  test('script fails closed on empty matches, env injection and instrumentation drift', { skip: COVERAGE_SKIP }, (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'bloodlang-cov-failclosed-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const args = (file) => ['--baseline', file, '--test', 'tests/fixtures/coverage-gate/sample.test.mjs'];

    const emptyMatches = runCoverage(args(makeFixtureBaseline(dir, 'empty.json', {
      include: ['tools/does-not-exist-*.mjs'], instrumented: [],
    }, { lines: 99, branches: 99, functions: 99 })));
    assert.equal(emptyMatches.status, 1, 'empty include matches must never pass at 100%');
    assert.match(emptyMatches.stdout + emptyMatches.stderr, /no runtime source files were measured/);

    const allExcluded = runCoverage(args(makeFixtureBaseline(dir, 'excluded.json', {
      exclude: ['tests/fixtures/coverage-gate/src.mjs'],
      excludeReasons: { 'tests/fixtures/coverage-gate/src.mjs': 'fixture exclusion test' },
      instrumented: [],
    }, { lines: 99, branches: 99, functions: 99 })));
    assert.equal(allExcluded.status, 1);

    const drift = runCoverage(args(makeFixtureBaseline(dir, 'drift.json', {
      instrumented: ['tests/fixtures/coverage-gate/other.mjs'],
    })));
    assert.equal(drift.status, 1);
    assert.match(drift.stdout + drift.stderr, /instrumentation baseline mismatch/);

    const undeclared = runCoverage(args(makeFixtureBaseline(dir, 'undeclared.json', {
      instrumented: [],
    })));
    assert.equal(undeclared.status, 1);
    assert.match(undeclared.stdout + undeclared.stderr, /not declared instrumented/);

    const v8Dir = join(dir, 'v8');
    const sanitized = runCoverage(args(makeFixtureBaseline(dir, 'sanitized.json')), {
      NODE_OPTIONS: '--test-coverage-exclude=**',
      NODE_V8_COVERAGE: v8Dir,
    });
    assert.equal(sanitized.status, 0, sanitized.stdout + sanitized.stderr);
    const sanitizedOutput = sanitized.stdout + sanitized.stderr;
    assert.match(sanitizedOutput, /add adds/);
    assert.match(sanitizedOutput, /src\.mjs/);
  });

  test('script validates baseline, exclusions, args and usage', { skip: COVERAGE_SKIP }, (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'bloodlang-cov-config-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const base = readJson(baselineFile);
    const write = (name, value) => {
      const file = join(dir, name);
      writeFileSync(file, typeof value === 'string' ? value : JSON.stringify(value, null, 2) + '\n', 'utf8');
      return file;
    };
    const badJson = runCoverage(['--baseline', write('bad.json', '{ nope')]);
    assert.equal(badJson.status, 1);
    assert.match(badJson.stderr, /invalid baseline JSON/);

    const missing = runCoverage(['--baseline', join(dir, 'missing.json')]);
    assert.equal(missing.status, 1);
    assert.match(missing.stderr, /baseline not found/);

    const badKind = JSON.parse(JSON.stringify(base));
    badKind.kind = 'other';
    const kindRes = runCoverage(['--baseline', write('kind.json', badKind)]);
    assert.equal(kindRes.status, 1);
    assert.match(kindRes.stderr, /invalid baseline/);

    const badThresholds = JSON.parse(JSON.stringify(base));
    delete badThresholds.coverage.thresholds;
    const thrRes = runCoverage(['--baseline', write('thresholds.json', badThresholds)]);
    assert.equal(thrRes.status, 1);
    assert.match(thrRes.stderr, /coverage\.thresholds/);

    const badRange = JSON.parse(JSON.stringify(base));
    badRange.coverage.thresholds.lines = 150;
    assert.equal(runCoverage(['--baseline', write('range.json', badRange)]).status, 1);

    const badInclude = JSON.parse(JSON.stringify(base));
    badInclude.coverage.include = [];
    assert.equal(runCoverage(['--baseline', write('include.json', badInclude)]).status, 1);

    const badExcludeType = JSON.parse(JSON.stringify(base));
    badExcludeType.coverage.exclude = 'tools/register-mcp.mjs';
    const excludeTypeRes = runCoverage(['--baseline', write('exclude-type.json', badExcludeType)]);
    assert.equal(excludeTypeRes.status, 1);
    assert.match(excludeTypeRes.stderr, /coverage\.exclude/);

    const missingReason = JSON.parse(JSON.stringify(base));
    delete missingReason.coverage.excludeReasons['tools/smoke-mcp.mjs'];
    const reasonRes = runCoverage(['--baseline', write('reason.json', missingReason)]);
    assert.equal(reasonRes.status, 1);
    assert.match(reasonRes.stderr, /missing exclude reason/);

    const badInstrumented = JSON.parse(JSON.stringify(base));
    badInstrumented.coverage.instrumented = ['tools/cli.mjs', 'tools/cli.mjs'];
    const instRes = runCoverage(['--baseline', write('instrumented.json', badInstrumented)]);
    assert.equal(instRes.status, 1);
    assert.match(instRes.stderr, /duplicates/);

    assert.equal(runCoverage(['--bogus']).status, 2);
    assert.match(runCoverage(['--bogus']).stderr, /unknown argument/);
    assert.equal(runCoverage(['--baseline']).status, 2);
    assert.equal(runCoverage(['--test']).status, 2);
    assert.equal(runCoverage(['--test', 'tests/no-such.test.mjs']).status, 2);
    const help = runCoverage(['--help']);
    assert.equal(help.status, 0);
    assert.match(help.stdout, /Usage: node scripts\/run-coverage\.mjs/);
  });
});
