import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { P } from '../tools/lib.mjs';
import { buildIndex } from '../mcp/build-index.mjs';
import { BASELINE_FILES } from '../tools/evals.mjs';

const root = P.root;
const cli = join(root, 'tools', 'cli.mjs');
const PIPE_TRUNCATION_THRESHOLD = 64 * 1024;

function writeRel(base, rel, content) {
  const abs = join(base, rel);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, content, 'utf8');
}

function makeLargeFixture(t, { count = 200, failIndex = -1 } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'bloodlang-eval-pipe-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeRel(dir, 'knowledge/upstream/blood-core/docs/guide/ownership.md', '# Ownership\n\nOwnership borrows views to_owned clone semantics.\n');
  writeRel(dir, 'knowledge/upstream/blood-core/docs/guide/effects.md', '# Effects\n\nTyped effects needs fails provide work.\n');
  writeRel(dir, 'evals/routing.json', JSON.stringify({
    note: 'large pipe fixture routing',
    cases: [{ task: 'make a film in bloodshot', expect: 'bloodlang-ecosystem' }],
  }, null, 2) + '\n');
  const questions = [];
  for (let i = 0; i < count; i++) {
    const mustInclude = i === failIndex ? ['ownership', 'zzznotfound'] : ['ownership'];
    questions.push({ q: `ownership borrows views case ${i}`, scope: 'guide', mustInclude });
  }
  writeRel(dir, 'evals/golden-qa.json', JSON.stringify({ note: 'large pipe fixture golden', questions }, null, 2) + '\n');
  buildIndex({ root: dir, out: join(dir, 'knowledge', 'search-index.json') });
  return dir;
}

function runEval(args) {
  const obsDir = mkdtempSync(join(tmpdir(), 'bloodlang-eval-pipe-obs-'));
  try {
    return spawnSync(process.execPath, [cli, 'eval', ...args], {
      cwd: root,
      env: { ...process.env, BLOODLANG_OBSERVABILITY_DIR: obsDir },
      encoding: 'utf8',
      timeout: 120000,
      maxBuffer: 32 * 1024 * 1024,
    });
  } finally {
    rmSync(obsDir, { recursive: true, force: true });
  }
}

describe('eval --json piped output flushing (large payloads)', () => {
  test('failing --accept --json writes complete >64KiB JSON before exiting 1', (t) => {
    const dir = makeLargeFixture(t, { count: 200, failIndex: 7 });
    const res = runEval(['--root', dir, '--accept', '--note', 'cannot accept', '--json']);
    assert.equal(res.status, 1, res.stderr);
    assert.equal(res.stderr, '');
    assert.ok(res.stdout.length > PIPE_TRUNCATION_THRESHOLD, 'fixture JSON must exceed pipe buffer: ' + res.stdout.length);
    let parsed;
    assert.doesNotThrow(() => { parsed = JSON.parse(res.stdout); }, 'stdout JSON must not be truncated: ' + res.stdout.slice(-200));
    assert.equal(parsed.kind, 'bloodlang-eval-report');
    assert.equal(parsed.ok, false);
    assert.equal(parsed.failed, 1);
    assert.equal(parsed.golden.total, 200);
    assert.equal(parsed.accept.ok, false);
    assert.match(parsed.accept.error, /cannot accept baseline with failing eval cases/);
    assert.equal(existsSync(join(dir, BASELINE_FILES.golden)), false);
  });

  test('large success --accept and --check/--override --json paths stay complete', (t) => {
    const dir = makeLargeFixture(t, { count: 200 });
    const accept = runEval(['--root', dir, '--accept', '--note', 'large fixture accepted', '--json']);
    assert.equal(accept.status, 0, accept.stderr);
    assert.equal(accept.stderr, '');
    assert.ok(accept.stdout.length > PIPE_TRUNCATION_THRESHOLD, 'accept JSON too small: ' + accept.stdout.length);
    const accepted = JSON.parse(accept.stdout);
    assert.equal(accepted.accept.ok, true);
    assert.equal(accepted.golden.total, 200);
    const baselinePath = join(dir, BASELINE_FILES.golden);
    assert.ok(existsSync(baselinePath));

    // Retiring one case is a regression that --check reports as failing; --override may document it.
    const goldenPath = join(dir, 'evals', 'golden-qa.json');
    const golden = JSON.parse(readFileSync(goldenPath, 'utf8'));
    golden.questions = golden.questions.slice(1);
    writeFileSync(goldenPath, JSON.stringify(golden, null, 2) + '\n', 'utf8');

    const checkFail = runEval(['--root', dir, '--check', '--json']);
    assert.equal(checkFail.status, 1, checkFail.stderr);
    assert.equal(checkFail.stderr, '');
    assert.ok(checkFail.stdout.length > PIPE_TRUNCATION_THRESHOLD);
    const failJson = JSON.parse(checkFail.stdout);
    assert.equal(failJson.check.ok, false);
    assert.equal(failJson.check.status, 'failed');
    assert.ok(failJson.check.regressions.some((r) => r.kind === 'case-removed'));

    const override = runEval(['--root', dir, '--check', '--override', '--reason', 'large fixture case retired', '--json']);
    assert.equal(override.status, 0, override.stderr);
    assert.equal(override.stderr, '');
    assert.ok(override.stdout.length > PIPE_TRUNCATION_THRESHOLD);
    const overrideJson = JSON.parse(override.stdout);
    assert.equal(overrideJson.check.status, 'override');
    assert.equal(overrideJson.check.overrideReason, 'large fixture case retired');
    assert.equal(overrideJson.override.active, true);
    assert.ok(overrideJson.check.regressions.some((r) => r.kind === 'case-removed'));
  });
});
