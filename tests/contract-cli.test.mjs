import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { P, readJson } from '../tools/lib.mjs';

const root = P.root;
const cli = join(root, 'tools', 'cli.mjs');

function runCli(args, extraEnv = {}) {
  const obsDir = mkdtempSync(join(tmpdir(), 'bloodlang-cli-contract-'));
  try {
    return spawnSync(process.execPath, [cli, ...args], {
      cwd: root,
      env: { ...process.env, BLOODLANG_OBSERVABILITY_DIR: obsDir, ...extraEnv },
      encoding: 'utf8',
      timeout: 60000,
    });
  } finally {
    rmSync(obsDir, { recursive: true, force: true });
  }
}

describe('CLI contract: status/help/index/validate', () => {
  test('status exits 0 with structured JSON and rejects extra args', () => {
    const res = runCli(['status']);
    assert.equal(res.status, 0, res.stderr);
    assert.equal(res.stderr, '');
    const data = JSON.parse(res.stdout);
    assert.equal(data.skill, 'blood-super-skills');
    assert.equal(typeof data.version, 'string');
    assert.match(data.bloodLatest, /^v0\.0\.\d+$/);
    assert.equal(typeof data.knowledge.sources, 'number');
    assert.equal(typeof data.index.sections, 'number');
    assert.ok(data.index.sections > 2000);
    assert.equal(typeof data.lockedSources, 'number');
    assert.ok(data.lockedSources >= 14);

    const extra = runCli(['status', 'extra']);
    assert.equal(extra.status, 2);
    assert.match(extra.stderr, /unexpected argument: extra/);
    assert.equal(extra.stdout, '');
  });

  test('help variants exit 0 and document commands and eval flags', () => {
    for (const arg of ['help', '--help', '-h']) {
      const res = runCli([arg]);
      assert.equal(res.status, 0, res.stderr);
      assert.match(res.stdout, /Usage:/);
      assert.match(res.stdout, /bloodlang eval/);
      assert.match(res.stdout, /--holdout/);
      assert.match(res.stdout, /bloodlang search/);
      assert.match(res.stdout, /Scopes: all, guide/);
      assert.match(res.stdout, /--max-chars/);
      assert.match(res.stdout, /Option parsing: -- ends flag parsing/);
    }
  });

  test('unknown command exits 2 with message and help', () => {
    const res = runCli(['definitely-not-a-command']);
    assert.equal(res.status, 2);
    assert.match(res.stderr, /unknown command: definitely-not-a-command/);
    assert.match(res.stdout, /Usage:/);
    const other = runCli(['--nope']);
    assert.equal(other.status, 2);
    assert.match(other.stderr, /unknown command/);
  });

  test('index --check succeeds and rejects unknown flags/args', () => {
    const ok = runCli(['index', '--check']);
    assert.equal(ok.status, 0, ok.stderr);
    assert.equal(ok.stderr, '');
    assert.match(ok.stdout, /index fresh: \d+ sections/);
    const badFlag = runCli(['index', '--bogus']);
    assert.equal(badFlag.status, 2);
    assert.match(badFlag.stderr, /unknown flag: --bogus/);
    const extra = runCli(['index', '--check', 'extra']);
    assert.equal(extra.status, 2);
    assert.match(extra.stderr, /unexpected argument: extra/);
  });

  test('validate passes and rejects extra args', () => {
    const ok = runCli(['validate']);
    assert.equal(ok.status, 0, ok.stderr);
    assert.match(ok.stdout, /VALIDATION OK/);
    assert.match(ok.stdout, /validated \d+ skills, \d+ sources, \d+ files/);
    const extra = runCli(['validate', 'extra']);
    assert.equal(extra.status, 2);
    assert.match(extra.stderr, /unexpected argument: extra/);
  });
});

describe('CLI contract: search', () => {
  test('search returns JSON with scope/limit and is deterministic', () => {
    const res = runCli(['search', 'ownership', '--scope', 'guide', '--limit', '2', '--json']);
    assert.equal(res.status, 0, res.stderr);
    assert.equal(res.stderr, '');
    const hits = JSON.parse(res.stdout);
    assert.ok(Array.isArray(hits));
    assert.equal(hits.length, 2);
    for (const h of hits) {
      assert.equal(typeof h.path, 'string');
      assert.equal(typeof h.section, 'string');
      assert.equal(typeof h.score, 'number');
      assert.equal(typeof h.snippet, 'string');
      assert.equal(h.scope, 'guide');
      assert.ok(h.path.includes('/docs/guide/'));
    }
    const again = runCli(['search', 'ownership', '--scope', 'guide', '--limit', '2', '--json']);
    assert.equal(again.stdout, res.stdout);
  });

  test('flags before query and --flag=value syntax work', () => {
    const before = runCli(['search', '--json', 'ownership', '--scope=guide', '--limit=1']);
    assert.equal(before.status, 0, before.stderr);
    const hits = JSON.parse(before.stdout);
    assert.equal(hits.length, 1);
    assert.ok(hits[0].path.includes('/docs/guide/'));
  });

  test('human output and empty result paths', () => {
    const human = runCli(['search', 'ownership', '--scope', 'guide', '--limit', '1']);
    assert.equal(human.status, 0, human.stderr);
    assert.match(human.stdout, /■ .* § .* \(/);
    const none = runCli(['search', 'zzzznotarealterm']);
    assert.equal(none.status, 0, none.stderr);
    assert.match(none.stdout, /No results/);
    const noneJson = runCli(['search', 'zzzznotarealterm', '--json']);
    assert.equal(noneJson.status, 0, noneJson.stderr);
    assert.deepEqual(JSON.parse(noneJson.stdout), []);
  });

  test('invalid query, scope, limit, flags and bounds exit 2', () => {
    for (const args of [
      ['search'], ['search', '   '], ['search', '--scope', 'guide'],
      ['search', 'ownership', '--scope', 'bogus'],
      ['search', 'ownership', '--limit', '0'],
      ['search', 'ownership', '--limit', '51'],
      ['search', 'ownership', '--limit', 'abc'],
      ['search', 'ownership', '--limit', '1.5'],
      ['search', 'ownership', '--limit', '-1'],
      ['search', 'ownership', '--limit'],
      ['search', 'ownership', '--bogus'],
      ['search', 'ownership', '-x'],
      ['search', 'a'.repeat(2001)],
    ]) {
      const res = runCli(args);
      assert.equal(res.status, 2, args.join(' ') + ' -> ' + res.status + ' ' + res.stderr);
      assert.notEqual(res.stderr, '', args.join(' '));
    }
    assert.match(runCli(['search', 'ownership', '-x']).stderr, /unknown flag: -x/);
    assert.match(runCli(['search', 'ownership', '--scope', 'bogus']).stderr, /bad scope: bogus/);
    assert.match(runCli(['search', 'ownership', '--limit', '0']).stderr, /invalid --limit/);
    assert.match(runCli(['search', 'a'.repeat(2001)]).stderr, /query too long/);
  });
});

describe('CLI contract: guide/read/route', () => {
  test('guide lists topics, reads a known card and rejects unknown topic', () => {
    const listed = runCli(['guide']);
    assert.equal(listed.status, 0, listed.stderr);
    assert.match(listed.stdout, /ownership\s+Ownership and Memory/);
    const listed2 = runCli(['guide', 'list']);
    assert.equal(listed2.stdout, listed.stdout);
    const topics = readJson(join(root, 'shared', 'guide-topics.json')).topics;
    for (const [id] of topics) assert.ok(listed.stdout.includes(id), 'missing topic ' + id);

    const card = runCli(['guide', 'ownership']);
    assert.equal(card.status, 0, card.stderr);
    assert.match(card.stdout, /ownership|borrow/i);
    const expected = readFileSync(join(root, 'knowledge', 'upstream', 'blood-core', 'docs', 'guide', 'ownership.md'), 'utf8');
    assert.equal(card.stdout, expected);
    const upper = runCli(['guide', 'OWNERSHIP']);
    assert.equal(upper.status, 0, upper.stderr);
    assert.equal(upper.stdout, expected);

    const unknown = runCli(['guide', 'no-such-topic']);
    assert.equal(unknown.status, 2);
    assert.match(unknown.stderr, /unknown topic: no-such-topic/);
    const tooLong = runCli(['guide', 'a'.repeat(65)]);
    assert.equal(tooLong.status, 2);
    assert.match(tooLong.stderr, /too long \(max 64 chars\)/);
    const badSlug = runCli(['guide', 'Bad Topic!']);
    assert.equal(badSlug.status, 2);
    assert.match(badSlug.stderr, /invalid topic/);
    const traversal = runCli(['guide', '../etc/passwd']);
    assert.equal(traversal.status, 2);
    const extra = runCli(['guide', 'ownership', 'extra']);
    assert.equal(extra.status, 2);
    assert.match(extra.stderr, /at most one topic/);
    const flag = runCli(['guide', '--json']);
    assert.equal(flag.status, 2);
    assert.match(flag.stderr, /unknown flag/);
    const dash = runCli(['guide', '-x']);
    assert.equal(dash.status, 2);
    assert.match(dash.stderr, /unknown flag: -x/);
  });

  test('read returns file content, truncates, and rejects bad args', () => {
    const rel = 'skills/bloodlang/SKILL.md';
    const res = runCli(['read', rel]);
    assert.equal(res.status, 0, res.stderr);
    assert.equal(res.stdout, readFileSync(join(root, rel), 'utf8'));
    assert.equal(res.stderr, '');

    const original = readFileSync(join(root, rel), 'utf8');
    const truncated = runCli(['read', rel, '--max-chars', '20']);
    assert.equal(truncated.status, 0, truncated.stderr);
    assert.ok(truncated.stdout.startsWith(original.slice(0, 20)));
    assert.ok(truncated.stdout.includes('…[truncated]'));
    assert.ok(truncated.stdout.length > 20, 'truncation notice is additive beyond --max-chars');
    assert.ok(truncated.stdout.length < 60);
    const oneChar = runCli(['read', rel, '--max-chars', '1']);
    assert.equal(oneChar.status, 0, oneChar.stderr);
    assert.ok(oneChar.stdout.startsWith('-'));
    assert.ok(oneChar.stdout.includes('…[truncated]'));
    const full = runCli(['read', rel, '--max-chars', '60000']);
    assert.equal(full.status, 0, full.stderr);
    assert.equal(full.stdout, original);

    for (const args of [
      ['read', '-x'],
      ['read'],
      ['read', rel, 'extra'],
      ['read', rel, '--bogus'],
      ['read', rel, '--max-chars'],
      ['read', rel, '--max-chars', '0'],
      ['read', rel, '--max-chars', '60001'],
      ['read', rel, '--max-chars', 'abc'],
    ]) {
      const bad = runCli(args);
      assert.equal(bad.status, 2, args.join(' '));
      assert.notEqual(bad.stderr, '');
    }
  });

  test('read rejects missing allowed files, directories, disallowed paths, traversal, absolute paths and symlink escapes', (t) => {
    const missing = runCli(['read', 'skills/no-such-file.md']);
    assert.equal(missing.status, 2);
    assert.match(missing.stderr, /not found: skills\/no-such-file\.md/);
    assert.equal(missing.stdout, '');

    for (const disallowed of ['no-such-file.md', 'tests']) {
      const res = runCli(['read', disallowed]);
      assert.equal(res.status, 2, disallowed);
      assert.equal(res.stdout, '', disallowed);
      assert.match(res.stderr, /read allowlist/, disallowed);
    }

    const dir = runCli(['read', 'skills/bloodlang']);
    assert.equal(dir.status, 2);
    assert.match(dir.stderr, /not found: skills\/bloodlang/);

    for (const p of [
      '../../etc/passwd',
      'knowledge/../../README.md',
      '../outside.md',
      '/etc/passwd',
      join(root, 'README.md'),
      'knowledge\\..\\README.md',
    ]) {
      const res = runCli(['read', p]);
      assert.equal(res.status, 2, p);
      assert.equal(res.stdout, '', p);
      assert.notEqual(res.stderr, '', p);
    }
    assert.match(runCli(['read', '../../etc/passwd']).stderr, /traversal/);
    assert.match(runCli(['read', '/etc/passwd']).stderr, /absolute paths/);
    assert.match(runCli(['read', 'knowledge\\..\\README.md']).stderr, /forward slashes/);

    const outsideDir = mkdtempSync(join(tmpdir(), 'bloodlang-cli-outside-'));
    t.after(() => rmSync(outsideDir, { recursive: true, force: true }));
    const secret = join(outsideDir, 'secret.txt');
    writeFileSync(secret, 'CLI_SYMLINK_SECRET_TOKEN\n', 'utf8');
    const linkName = '.tmp-cli-symlink-' + process.pid + '-' + Date.now();
    const linkPath = join(root, 'skills', linkName);
    symlinkSync(secret, linkPath);
    t.after(() => rmSync(linkPath, { force: true }));
    const escaped = runCli(['read', 'skills/' + linkName]);
    assert.equal(escaped.status, 2);
    assert.match(escaped.stderr, /escapes the knowledge root/);
    assert.ok(!escaped.stdout.includes('CLI_SYMLINK_SECRET_TOKEN'));

    const rootLinkName = '.tmp-cli-root-symlink-' + process.pid + '-' + Date.now();
    const rootLinkPath = join(root, rootLinkName);
    symlinkSync(secret, rootLinkPath);
    t.after(() => rmSync(rootLinkPath, { force: true }));
    const deniedLink = runCli(['read', rootLinkName]);
    assert.equal(deniedLink.status, 2);
    assert.match(deniedLink.stderr, /read allowlist/);
    assert.ok(!deniedLink.stdout.includes('CLI_SYMLINK_SECRET_TOKEN'));
  });

  test('route returns JSON and validates task bounds', () => {
    const es = runCli(['route', 'escribe una escena con Bloodshot']);
    assert.equal(es.status, 0, es.stderr);
    const data = JSON.parse(es.stdout);
    assert.equal(data.skill, 'bloodlang-ecosystem');
    assert.ok(data.matched.includes('bloodshot'));

    const en = runCli(['route', 'explain ownership borrows and views in Blood']);
    assert.equal(en.status, 0, en.stderr);
    assert.equal(JSON.parse(en.stdout).skill, 'bloodlang-language');

    const multiple = runCli(['route', 'make', 'a', 'film', 'in', 'bloodshot']);
    assert.equal(JSON.parse(multiple.stdout).skill, 'bloodlang-ecosystem');

    const literalDash = runCli(['route', '--', '-x']);
    assert.equal(literalDash.status, 0, literalDash.stderr);
    assert.equal(JSON.parse(literalDash.stdout).skill, 'bloodlang');

    for (const args of [['route'], ['route', '   '], ['route', 'x'.repeat(2001)], ['route', '--bogus', 'x'], ['route', '-x', 'film']]) {
      const bad = runCli(args);
      assert.equal(bad.status, 2, args.join(' ').slice(0, 60));
      assert.notEqual(bad.stderr, '');
    }
  });
});

describe('CLI contract: eval flags (light)', () => {
  test('eval --json exposes schema and metrics and is deterministic', () => {
    const routingCount = readJson(join(root, 'evals/routing.json')).cases.length;
    const goldenCount = readJson(join(root, 'evals/golden-qa.json')).questions.length;
    const evalTotal = routingCount + goldenCount;
    const res = runCli(['eval', '--json']);
    assert.equal(res.status, 0, res.stderr);
    assert.equal(res.stderr, '');
    const report = JSON.parse(res.stdout);
    assert.equal(report.schema, 1);
    assert.equal(report.kind, 'bloodlang-eval-report');
    assert.equal(report.ok, true);
    assert.equal(report.passed, evalTotal);
    assert.equal(report.failed, 0);
    assert.equal(report.total, evalTotal);
    assert.equal(report.passRate, 1);
    assert.equal(report.routing.total, routingCount);
    assert.equal(report.golden.total, goldenCount);
    assert.equal(report.metrics.routing.passRate, 1);
    assert.equal(typeof report.metrics.golden.recallAtK, 'number');
    assert.equal(typeof report.metrics.golden.mrr, 'number');
    assert.deepEqual(report.failures, []);

    const again = runCli(['eval', '--json']);
    assert.equal(again.stdout, res.stdout);
  });

  test('eval --check passes against the committed baseline and rejects bad flags', () => {
    const res = runCli(['eval', '--check', '--json']);
    assert.equal(res.status, 0, res.stderr);
    const parsed = JSON.parse(res.stdout);
    assert.equal(parsed.check.ok, true);
    assert.equal(parsed.check.status, 'ok');
    assert.deepEqual(parsed.check.regressions, []);
    assert.ok(parsed.check.checks.some((c) => c.set === 'golden' && c.ok));

    const holdout = runCli(['eval', '--holdout', '--json']);
    assert.equal(holdout.status, 0, holdout.stderr);
    const h = JSON.parse(holdout.stdout);
    assert.equal(h.holdout.requested, true);
    if (h.holdout.present) assert.equal(h.holdout.skipped, false);
    else {
      assert.equal(h.holdout.skipped, true);
      assert.match(h.holdout.reason, /holdout\.json not present/);
    }

    for (const args of [
      ['eval', '--bogus'],
      ['eval', 'extra'],
      ['eval', '--accept'],
      ['eval', '--note', 'missing accept'],
      ['eval', '--accept', '--note', '   '],
      ['eval', '--accept', '--check', '--note', 'x'],
      ['eval', '--override', '--reason', 'no check'],
      ['eval', '--check', '--override'],
      ['eval', '--check', '--override', '--reason', '   '],
      ['eval', '--check', '--override', '--reason', 'ok'],
      ['eval', '--reason', 'orphan'],
    ]) {
      const bad = runCli(args);
      assert.equal(bad.status, 2, args.join(' ') + ' -> ' + bad.status + ' ' + bad.stderr);
      assert.notEqual(bad.stderr, '');
    }
  });
});
