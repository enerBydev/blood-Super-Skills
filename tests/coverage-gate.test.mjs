import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { P, readJson } from '../tools/lib.mjs';

const root = P.root;
const script = join(root, 'scripts', 'run-coverage.mjs');
const baselineFile = join(root, 'shared', 'quality-baseline.json');

function runCoverage(args) {
  return spawnSync(process.execPath, [script, ...args], {
    cwd: root,
    env: process.env,
    encoding: 'utf8',
    timeout: 120000,
  });
}

describe('coverage gate', () => {
  test('shared/quality-baseline.json records real measured counts and non-trivial thresholds', () => {
    const baseline = readJson(baselineFile);
    assert.equal(baseline.schema, 1);
    assert.equal(baseline.kind, 'bloodlang-quality-baseline');
    assert.ok(/\d/.test(readFileSync(baselineFile, 'utf8')));
    assert.ok(!/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(readFileSync(baselineFile, 'utf8')), 'baseline must not contain timestamps');
    const cov = baseline.coverage;
    assert.equal(cov.nodeMinMajor, 22);
    assert.deepEqual(cov.include, ['tools/**', 'mcp/**', 'scripts/audit-docs.mjs']);
    assert.deepEqual(cov.exclude, []);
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
      assert.ok(margin >= 0 && margin <= 5, metric + ' threshold margin must be honest (0..5 points), got ' + margin);
    }
    const pkg = readJson(join(root, 'package.json'));
    assert.equal(pkg.scripts['test:coverage'], 'node scripts/run-coverage.mjs');
    assert.equal(pkg.scripts.eval, 'node tools/cli.mjs eval');
    assert.equal(pkg.scripts['eval:check'], 'node tools/cli.mjs eval --check');
    assert.ok(!pkg.dependencies && !pkg.devDependencies, 'zero npm dependencies');
  });

  test('script fails when coverage is below thresholds and passes when thresholds are met', (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'bloodlang-cov-gate-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const base = readJson(baselineFile);
    const makeBaseline = (name, thresholds) => {
      const copy = JSON.parse(JSON.stringify(base));
      copy.coverage.include = ['tests/fixtures/coverage-gate/src.mjs'];
      copy.coverage.thresholds = thresholds;
      const file = join(dir, name);
      writeFileSync(file, JSON.stringify(copy, null, 2) + '\n', 'utf8');
      return file;
    };
    const args = (file) => ['--baseline', file, '--test', 'tests/fixtures/coverage-gate/sample.test.mjs'];

    const high = runCoverage(args(makeBaseline('high.json', { lines: 100, branches: 100, functions: 100 })));
    assert.equal(high.status, 1, high.stdout + high.stderr);
    assert.match(high.stdout + high.stderr, /line coverage does not meet threshold of 100%/);
    assert.match(high.stdout + high.stderr, /function coverage does not meet threshold of 100%/);

    const linesOnly = runCoverage(args(makeBaseline('lines.json', { lines: 100, branches: 0, functions: 0 })));
    assert.equal(linesOnly.status, 1);
    assert.match(linesOnly.stdout + linesOnly.stderr, /line coverage does not meet threshold of 100%/);

    const branchesOnly = runCoverage(args(makeBaseline('branches.json', { lines: 0, branches: 100, functions: 0 })));
    assert.equal(branchesOnly.status, 1);
    assert.match(branchesOnly.stdout + branchesOnly.stderr, /branch coverage does not meet threshold of 100%/);

    const functionsOnly = runCoverage(args(makeBaseline('functions.json', { lines: 0, branches: 0, functions: 100 })));
    assert.equal(functionsOnly.status, 1);
    assert.match(functionsOnly.stdout + functionsOnly.stderr, /function coverage does not meet threshold of 100%/);

    const low = runCoverage(args(makeBaseline('low.json', { lines: 1, branches: 1, functions: 1 })));
    assert.equal(low.status, 0, low.stdout + low.stderr);
    assert.match(low.stdout, /✔ add adds/);
    assert.match(low.stdout, /start of coverage report/);
    assert.match(low.stdout, /src\.mjs/);
  });

  test('script validates baseline, args and usage', (t) => {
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
