import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { P } from '../tools/lib.mjs';
import { buildIndex } from '../mcp/build-index.mjs';
import {
  evaluateCases, buildBaseline, validateBaseline, writeBaseline, loadBaseline,
  compareBaseline, checkBaselines, baselinePathFor, BASELINE_FILES,
} from '../tools/evals.mjs';
import { evaluateBundle } from '../tools/observability/checks.mjs';

const root = P.root;
const cli = join(root, 'tools', 'cli.mjs');

function writeRel(base, rel, content) {
  const abs = join(base, rel);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, content, 'utf8');
}

function makeFixture(t, { routing, questions, holdout, extraDocs = [] } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'bloodlang-eval-fixture-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeRel(dir, 'knowledge/upstream/blood-core/docs/guide/ownership.md', '# Ownership\n\nOwnership borrows views to_owned clone semantics.\n');
  writeRel(dir, 'knowledge/upstream/blood-core/docs/guide/effects.md', '# Effects\n\nTyped effects needs fails provide work.\n');
  for (const [rel, text] of extraDocs) writeRel(dir, rel, text);
  writeRel(dir, 'evals/routing.json', JSON.stringify({
    note: 'fixture routing',
    cases: routing ?? [{ task: 'make a film in bloodshot', expect: 'bloodlang-ecosystem' }],
  }, null, 2) + '\n');
  writeRel(dir, 'evals/golden-qa.json', JSON.stringify({
    note: 'fixture golden',
    questions: questions ?? [{ q: 'ownership borrows views', scope: 'guide', mustInclude: ['ownership'] }],
  }, null, 2) + '\n');
  if (holdout !== undefined) {
    writeRel(dir, 'evals/holdout.json', typeof holdout === 'string' ? holdout : JSON.stringify(holdout, null, 2) + '\n');
  }
  buildIndex({ root: dir, out: join(dir, 'knowledge', 'search-index.json') });
  return dir;
}

function setJson(dir, rel, value) {
  writeRel(dir, rel, JSON.stringify(value, null, 2) + '\n');
}

function runEval(args) {
  const obsDir = mkdtempSync(join(tmpdir(), 'bloodlang-eval-obs-'));
  try {
    return spawnSync(process.execPath, [cli, 'eval', ...args], {
      cwd: root,
      env: { ...process.env, BLOODLANG_OBSERVABILITY_DIR: obsDir },
      encoding: 'utf8',
      timeout: 90000,
    });
  } finally {
    rmSync(obsDir, { recursive: true, force: true });
  }
}

describe('eval harness: metrics and schema', () => {
  test('evaluateCases computes deterministic structured metrics', (t) => {
    const dir = makeFixture(t);
    const a = evaluateCases({ root: dir });
    const b = evaluateCases({ root: dir });
    assert.deepEqual(a, b);
    assert.equal(a.schema, 1);
    assert.equal(a.kind, 'bloodlang-eval-report');
    assert.equal(a.ok, true);
    assert.equal(a.total, 2);
    assert.equal(a.passed, 2);
    assert.equal(a.failed, 0);
    assert.equal(a.pass, 2);
    assert.equal(a.fail, 0);
    assert.equal(a.passRate, 1);
    assert.equal(a.routing.total, 1);
    assert.equal(a.routing.passed, 1);
    assert.equal(a.routing.pass, 1);
    assert.equal(a.routing.fail, 0);
    assert.equal(a.routing.passRate, 1);
    assert.equal(a.golden.total, 1);
    assert.equal(a.golden.passed, 1);
    assert.equal(a.golden.passRate, 1);
    assert.equal(a.golden.recallAtK, 1);
    assert.equal(a.golden.mrr, 1);
    assert.equal(a.metrics.routing.passRate, 1);
    assert.equal(a.metrics.golden.recallAtK, 1);
    assert.equal(a.metrics.overall.total, 2);
    assert.equal(a.metrics.overall.recallAtK, 1);
    assert.ok(!/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(JSON.stringify(a)));
    assert.ok(!JSON.stringify(a).includes(dir));
    assert.deepEqual(a.failures, []);
    assert.equal(a.routing.cases[0].key, 'make a film in bloodshot');
    assert.equal(a.routing.cases[0].ok, true);
    assert.equal(a.golden.cases[0].key, 'guide|ownership borrows views');
    assert.equal(a.golden.cases[0].recallAtK, 1);
    assert.equal(a.golden.cases[0].reciprocalRank, 1);
  });

  test('question keys normalize surrounding and internal whitespace consistently with routing', (t) => {
    const dir = makeFixture(t, {
      questions: [{ q: '  ownership   borrows\tviews  ', scope: 'guide', mustInclude: ['ownership'] }],
    });
    const report = evaluateCases({ root: dir });
    assert.equal(report.golden.cases[0].key, 'guide|ownership borrows views');
    assert.equal(report.golden.cases[0].ok, true);
  });

  test('QA path expectations compute recall@k, MRR and missing paths', (t) => {
    const dir = makeFixture(t, {
      questions: [
        { q: 'ownership borrows views', scope: 'guide', expectPath: 'knowledge/upstream/blood-core/docs/guide/ownership.md', mustInclude: ['ownership'] },
        { q: 'effects needs fails', scope: 'guide', relevantPaths: ['effects.md', 'missing.md'], mustInclude: ['effects'] },
        { q: 'ownership', scope: 'guide', expectPath: 'no-such-doc.md', mustInclude: ['ownership'] },
      ],
    });
    const report = evaluateCases({ root: dir });
    assert.equal(report.golden.total, 3);
    assert.equal(report.golden.passed, 2);
    assert.equal(report.golden.failed, 1);
    assert.equal(report.golden.cases[0].recallAtK, 1);
    assert.equal(report.golden.cases[0].reciprocalRank, 1);
    assert.equal(report.golden.cases[0].ok, true);
    assert.equal(report.golden.cases[1].recallAtK, 0.5);
    assert.deepEqual(report.golden.cases[1].missingPaths, ['missing.md']);
    assert.equal(report.golden.cases[1].ok, true);
    assert.equal(report.golden.cases[2].ok, false);
    assert.equal(report.golden.cases[2].recallAtK, 0);
    assert.deepEqual(report.golden.cases[2].missingPaths, ['no-such-doc.md']);
    assert.equal(report.golden.recallAtK, 0.5);
    assert.equal(report.golden.passRate, 0.666667);
    assert.equal(report.ok, false);
    assert.equal(report.failures.length, 1);
    assert.match(report.failures[0].message, /QA FAIL: "ownership"/);
    assert.match(report.failures[0].message, /missing path/);
  });

  test('derived MRR uses rank of first relevant hit and respects topK', (t) => {
    const dir = makeFixture(t, {
      questions: [
        { q: 'needle', scope: 'guide', mustInclude: ['target'], topK: 2 },
        { q: 'needle!', scope: 'guide', relevantPaths: ['b.md'], topK: 2 },
        { q: 'needle?', scope: 'guide', mustInclude: ['absent-term'], topK: 1 },
      ],
    });
    const customIndex = {
      version: 1, k1: 1.2, b: 0.75, avgLength: 1,
      sections: [
        { id: 0, path: 'knowledge/upstream/blood-core/docs/guide/a.md', section: 'A', length: 1, content: 'needle only' },
        { id: 1, path: 'knowledge/upstream/blood-core/docs/guide/b.md', section: 'B', length: 1, content: 'needle target' },
      ],
      terms: { needle: [[0, 1], [1, 1]] },
    };
    const report = evaluateCases({ root: dir, index: customIndex });
    assert.equal(report.golden.cases[0].ok, true);
    assert.equal(report.golden.cases[0].recallAtK, 1);
    assert.equal(report.golden.cases[0].reciprocalRank, 0.5);
    assert.equal(report.golden.cases[1].ok, true);
    assert.equal(report.golden.cases[1].recallAtK, 1);
    assert.equal(report.golden.cases[1].reciprocalRank, 0.5);
    assert.equal(report.golden.cases[2].ok, false);
    assert.equal(report.golden.cases[2].hits.length, 1);
    assert.ok(report.golden.cases[2].missing.includes('absent-term'));
    assert.equal(report.golden.mrr, Number(((0.5 + 0.5 + 0) / 3).toFixed(6)));
    assert.equal(report.golden.recallAtK, Number(((1 + 1 + 0) / 3).toFixed(6)));
  });

  test('malformed eval datasets are rejected with clear errors', (t) => {
    const dir = makeFixture(t);
    assert.throws(() => evaluateCases({ root: join(dir, 'nope') }), /evals\/routing\.json not found/);

    const badRouting = makeFixture(t, { routing: 'nope' });
    assert.throws(() => evaluateCases({ root: badRouting }), /expected an array of routing cases/);

    writeRel(dir, 'evals/routing.json', '{ bad json');
    assert.throws(() => evaluateCases({ root: dir }), /invalid JSON in evals\/routing\.json/);
    setJson(dir, 'evals/routing.json', { cases: [{ task: '', expect: 'x' }] });
    assert.throws(() => evaluateCases({ root: dir }), /task must be a non-empty string/);
    setJson(dir, 'evals/routing.json', { cases: [{ task: 'x', expect: 42 }] });
    assert.throws(() => evaluateCases({ root: dir }), /expect must be a non-empty string/);
    setJson(dir, 'evals/routing.json', { cases: [{ task: 'same', expect: 'a' }, { task: 'same', expect: 'b' }] });
    assert.throws(() => evaluateCases({ root: dir }), /duplicate routing case task/);
    setJson(dir, 'evals/routing.json', { cases: [{ task: 'same task', expect: 'a' }, { task: '  same   task ', expect: 'b' }] });
    assert.throws(() => evaluateCases({ root: dir }), /duplicate routing case task/);
    setJson(dir, 'evals/routing.json', { cases: [{ task: 'make a film in bloodshot', expect: 'bloodlang-ecosystem' }] });
    setJson(dir, 'evals/golden-qa.json', {
      questions: [
        { q: 'same   question', scope: 'guide', mustInclude: ['x'] },
        { q: ' same\tquestion ', scope: 'guide', mustInclude: ['x'] },
      ],
    });
    assert.throws(() => evaluateCases({ root: dir }), /duplicate question/);

    for (const [question, pattern] of [
      [{ q: '', mustInclude: ['x'] }, /q must be a non-empty string/],
      [{ q: 'x', scope: 'bogus' }, /invalid scope/],
      [{ q: 'x', topK: 0 }, /topK must be an integer/],
      [{ q: 'x', topK: 51 }, /topK must be an integer/],
      [{ q: 'x', topK: 1.5 }, /topK must be an integer/],
      [{ q: 'x', mustInclude: 'ownership' }, /mustInclude must be an array/],
      [{ q: 'x', mustInclude: [''] }, /mustInclude must be an array/],
      [{ q: 'x', expectPath: '' }, /expectPath must be a non-empty string/],
      [{ q: 'x', relevantPaths: [42] }, /relevantPaths must be an array/],
    ]) {
      setJson(dir, 'evals/routing.json', { cases: [{ task: 'make a film in bloodshot', expect: 'bloodlang-ecosystem' }] });
      setJson(dir, 'evals/golden-qa.json', { questions: [question] });
      assert.throws(() => evaluateCases({ root: dir }), pattern, JSON.stringify(question));
    }

    const emptyRouting = makeFixture(t, { routing: [] });
    assert.throws(() => evaluateCases({ root: emptyRouting }), /at least one routing case required/);
    const emptyGolden = makeFixture(t, { questions: [] });
    assert.throws(() => evaluateCases({ root: emptyGolden }), /at least one question required/);

    const emptyHoldout = makeFixture(t, { holdout: { note: 'empty' } });
    assert.throws(() => evaluateCases({ root: emptyHoldout, holdout: true }), /no routing cases or questions found/);
    const badHoldout = makeFixture(t, { holdout: '{ bad json' });
    assert.throws(() => evaluateCases({ root: badHoldout, holdout: true }), /invalid JSON in evals\/holdout\.json/);

    for (const [payload, pattern] of [
      [{ routing: 'bad' }, /routing must be an array/],
      [{ routing: 'bad', questions: [{ q: 'effects needs fails', scope: 'guide', mustInclude: ['effects'] }] }, /routing must be an array/],
      [{ routing: { cases: 'bad' } }, /routing must be an array/],
      [{ questions: { q: 'x' } }, /questions must be an array/],
      [{ golden: 'bad' }, /golden must be an array/],
      [{ golden: { questions: 'bad' } }, /golden must be an array/],
      [{ qa: 'bad' }, /qa must be an array/],
      [{ cases: 'bad' }, /cases must be an array/],
      [{ cases: [{ foo: 1 }] }, /neither a routing case nor a question/],
      [{ cases: [{ task: 'x', q: 'y' }] }, /mixes routing and question fields/],
      [{ routing: [{ task: 'x' }] }, /expect must be a non-empty string/],
      [{ questions: [{ q: 'x', topK: 0 }] }, /topK must be an integer/],
    ]) {
      const bad = makeFixture(t, { holdout: payload });
      assert.throws(() => evaluateCases({ root: bad, holdout: true }), pattern, JSON.stringify(payload));
    }

    const dupRoutingHoldout = makeFixture(t, {
      holdout: { routing: [{ task: 'make a film in bloodshot', expect: 'bloodlang-ecosystem' }] },
    });
    assert.throws(() => evaluateCases({ root: dupRoutingHoldout, holdout: true }), /duplicate routing case\(s\) from golden/);
    const dupQuestionHoldout = makeFixture(t, {
      holdout: { questions: [{ q: 'ownership borrows views', scope: 'guide', mustInclude: ['ownership'] }] },
    });
    assert.throws(() => evaluateCases({ root: dupQuestionHoldout, holdout: true }), /duplicate question\(s\) from golden/);
    const distinctScopeHoldout = makeFixture(t, {
      holdout: { questions: [{ q: 'ownership borrows views', scope: 'all', mustInclude: ['ownership'] }] },
    });
    assert.equal(evaluateCases({ root: distinctScopeHoldout, holdout: true }).holdout.passed, 1);
    const dupRoutingWhitespaceHoldout = makeFixture(t, {
      holdout: { routing: [{ task: '  make   a\tfilm in bloodshot  ', expect: 'bloodlang-ecosystem' }] },
    });
    assert.throws(() => evaluateCases({ root: dupRoutingWhitespaceHoldout, holdout: true }), /duplicate routing case\(s\) from golden/);
    const dupQuestionWhitespaceHoldout = makeFixture(t, {
      holdout: { questions: [{ q: '  ownership   borrows\tviews  ', scope: 'guide', mustInclude: ['ownership'] }] },
    });
    assert.throws(() => evaluateCases({ root: dupQuestionWhitespaceHoldout, holdout: true }), /duplicate question\(s\) from golden/);
  });

  test('evaluateBundle keeps backward-compatible shape', (t) => {
    const dir = makeFixture(t);
    const bundle = evaluateBundle({ root: dir });
    assert.equal(bundle.ok, true);
    assert.equal(bundle.pass, 2);
    assert.equal(bundle.fail, 0);
    assert.equal(bundle.total, 2);
    assert.equal(bundle.routing.pass, 1);
    assert.equal(bundle.routing.fail, 0);
    assert.equal(bundle.routing.total, 1);
    assert.equal(bundle.golden.pass, 1);
    assert.equal(bundle.golden.fail, 0);
    assert.equal(bundle.golden.total, 1);
    assert.equal(typeof bundle.golden.recallAtK, 'number');
    assert.deepEqual(bundle.failures, []);
  });
});

describe('eval harness: baselines', () => {
  test('build, validate and write baseline deterministically', (t) => {
    const dir = makeFixture(t);
    const report = evaluateCases({ root: dir });
    const baseline = buildBaseline(report, { setName: 'golden', note: 'fixture baseline v1' });
    assert.equal(baseline.schema, 2);
    assert.equal(baseline.kind, 'bloodlang-eval-baseline');
    assert.equal(baseline.set, 'golden');
    assert.equal(baseline.note, 'fixture baseline v1');
    assert.deepEqual(validateBaseline(baseline), []);
    assert.deepEqual(baseline, buildBaseline(report, { setName: 'golden', note: 'fixture baseline v1' }));
    assert.equal(baseline.metrics.routing.total, 1);
    assert.equal(baseline.metrics.golden.total, 1);
    assert.equal(baseline.metrics.overall.total, 2);
    assert.equal(baseline.metrics.golden.recallAtK, 1);
    assert.equal(baseline.cases.routing.length, 1);
    assert.equal(baseline.cases.golden.length, 1);
    assert.deepEqual(baseline.cases.golden[0].expectation, {
      topK: 6, mustInclude: ['ownership'], expectPath: null, relevantPaths: [],
    });
    assert.equal(baseline.cases.golden[0].recallAtK, 1);
    assert.equal(baseline.cases.golden[0].reciprocalRank, 1);

    assert.throws(() => buildBaseline(report, { setName: 'golden' }), /note is required/);
    const emptyRoutingReport = { ...report, routing: { ...report.routing, total: 0, cases: [] }, metrics: { ...report.metrics } };
    assert.throws(() => buildBaseline(emptyRoutingReport, { setName: 'golden', note: 'x' }), /non-empty routing and golden/);
    const emptyHoldoutReport = { ...report, holdout: { present: true, skipped: false, routing: { total: 0, cases: [], metrics: {} }, golden: { total: 0, cases: [], metrics: {} }, metrics: { overall: { total: 0, passed: 0, failed: 0, passRate: 0 } } } };
    assert.throws(() => buildBaseline(emptyHoldoutReport, { setName: 'holdout', note: 'x' }), /at least one case/);
    assert.throws(() => buildBaseline(report, { setName: 'golden', note: '   ' }), /note is required/);
    assert.throws(() => buildBaseline(report, { setName: 'golden', note: 'x'.repeat(501) }), /note too long/);
    assert.throws(() => buildBaseline(report, { setName: 'holdout', note: 'x' }), /holdout set is not present/);

    const path = writeBaseline(dir, 'golden', baseline);
    assert.equal(path, baselinePathFor(dir, 'golden'));
    assert.equal(path, join(dir, BASELINE_FILES.golden));
    const raw = readFileSync(path, 'utf8');
    assert.ok(!/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(raw));
    assert.equal(raw, JSON.stringify(baseline, null, 2) + '\n');
    writeBaseline(dir, 'golden', baseline);
    assert.equal(readFileSync(path, 'utf8'), raw);
    const loaded = loadBaseline(dir, 'golden');
    assert.equal(loaded.exists, true);
    assert.equal(loaded.error, null);
    assert.deepEqual(loaded.value, baseline);

    const missing = loadBaseline(dir, 'holdout');
    assert.equal(missing.exists, false);
    assert.equal(missing.errorKind, 'baseline-missing');
    assert.match(missing.error, /baseline not found: evals\/baseline-holdout\.json/);
    writeFileSync(join(dir, BASELINE_FILES.holdout), '{ bad json', 'utf8');
    const corrupt = loadBaseline(dir, 'holdout');
    assert.equal(corrupt.exists, true);
    assert.equal(corrupt.value, null);
    assert.equal(corrupt.errorKind, 'baseline-invalid');
    assert.match(corrupt.error, /invalid baseline evals\/baseline-holdout\.json/);
  });

  test('checkBaselines distinguishes missing and corrupt baselines', (t) => {
    const dir = makeFixture(t);
    const report = evaluateCases({ root: dir });
    const missing = checkBaselines({ root: dir, report, holdout: true });
    assert.equal(missing.ok, false);
    assert.ok(missing.regressions.some((r) => r.set === 'golden' && r.kind === 'baseline-missing'));
    writeRel(dir, BASELINE_FILES.golden, '{ bad json');
    const corrupt = checkBaselines({ root: dir, report, holdout: true });
    assert.equal(corrupt.ok, false);
    assert.ok(corrupt.regressions.some((r) => r.set === 'golden' && r.kind === 'baseline-invalid'));
    assert.ok(!corrupt.regressions.some((r) => r.kind === 'baseline-missing'));
  });

  test('validateBaseline detects tampering and inconsistency', (t) => {
    const dir = makeFixture(t);
    const report = evaluateCases({ root: dir });
    const base = buildBaseline(report, { setName: 'golden', note: 'fixture baseline v1' });
    assert.deepEqual(validateBaseline(base), []);
    assert.ok(validateBaseline({ ...base, schema: 1 }).length > 0);
    assert.ok(validateBaseline({ ...base, kind: 'other' }).length > 0);
    assert.ok(validateBaseline({ ...base, set: 'other' }).length > 0);
    assert.ok(validateBaseline({ ...base, note: '  ' }).length > 0);
    assert.ok(validateBaseline({ ...base, metrics: null }).length > 0);
    assert.ok(validateBaseline({ ...base, cases: null }).length > 0);

    const lowered = JSON.parse(JSON.stringify(base));
    lowered.metrics.overall.passRate = 0.5;
    assert.ok(validateBaseline(lowered).some((e) => /passRate inconsistent/.test(e)));
    const loweredPassed = JSON.parse(JSON.stringify(base));
    loweredPassed.metrics.routing.passed = 0;
    assert.ok(validateBaseline(loweredPassed).some((e) => /metrics\.routing\.passed/.test(e)));
    const flipped = JSON.parse(JSON.stringify(base));
    flipped.cases.golden[0].ok = false;
    assert.ok(validateBaseline(flipped).length > 0);
    const dup = JSON.parse(JSON.stringify(base));
    dup.cases.routing.push({ ...dup.cases.routing[0] });
    dup.metrics.routing.total += 1;
    assert.ok(validateBaseline(dup).some((e) => /duplicate key/.test(e)));
    const badCase = JSON.parse(JSON.stringify(base));
    badCase.cases.routing[0] = { key: true, ok: 'yes' };
    assert.ok(validateBaseline(badCase).some((e) => /malformed/.test(e)));

    const recallTamper = JSON.parse(JSON.stringify(base));
    recallTamper.metrics.golden.recallAtK = 0;
    recallTamper.metrics.overall.recallAtK = 0;
    assert.ok(validateBaseline(recallTamper).some((e) => /recallAtK inconsistent with cases/.test(e)));
    const mrrTamper = JSON.parse(JSON.stringify(base));
    mrrTamper.metrics.golden.mrr = 0;
    mrrTamper.metrics.overall.mrr = 0;
    assert.ok(validateBaseline(mrrTamper).some((e) => /mrr inconsistent with cases/.test(e)));
    const caseRecallTamper = JSON.parse(JSON.stringify(base));
    caseRecallTamper.cases.golden[0].recallAtK = 0;
    assert.ok(validateBaseline(caseRecallTamper).some((e) => /inconsistent with cases/.test(e)));
    const badRecallCase = JSON.parse(JSON.stringify(base));
    badRecallCase.cases.golden[0].recallAtK = 'high';
    assert.ok(validateBaseline(badRecallCase).some((e) => /missing recallAtK\/reciprocalRank/.test(e)));
    const missingRecall = JSON.parse(JSON.stringify(base));
    delete missingRecall.cases.golden[0].reciprocalRank;
    assert.ok(validateBaseline(missingRecall).some((e) => /missing recallAtK\/reciprocalRank/.test(e)));

    const emptyBaseline = JSON.parse(JSON.stringify(base));
    emptyBaseline.cases.routing = [];
    emptyBaseline.metrics.routing = { total: 0, passed: 0, failed: 0, passRate: 0 };
    emptyBaseline.cases.golden = [];
    emptyBaseline.metrics.golden = { total: 0, passed: 0, failed: 0, passRate: 0, recallAtK: 0, mrr: 0 };
    emptyBaseline.metrics.overall = { total: 0, passed: 0, failed: 0, passRate: 0 };
    assert.ok(validateBaseline(emptyBaseline).some((e) => /non-empty routing/.test(e)));
    assert.ok(validateBaseline(emptyBaseline).some((e) => /non-empty golden/.test(e)));
  });

  test('compareBaseline accepts identical runs and rejects metric/case/expectation regressions', (t) => {
    const dir = makeFixture(t, {
      routing: [
        { task: 'make a film in bloodshot', expect: 'bloodlang-ecosystem' },
        { task: 'explain ownership borrows', expect: 'bloodlang-language' },
      ],
      questions: [
        { q: 'ownership borrows views', scope: 'guide', mustInclude: ['ownership'] },
        { q: 'effects needs fails', scope: 'guide', mustInclude: ['effects'] },
      ],
    });
    const report = evaluateCases({ root: dir });
    const base = buildBaseline(report, { setName: 'golden', note: 'fixture baseline v2' });
    const ok = compareBaseline(base, report, { setName: 'golden' });
    assert.equal(ok.ok, true);
    assert.deepEqual(ok.regressions, []);

    // metric + per-case regression: failing expectation on existing question
    setJson(dir, 'evals/golden-qa.json', {
      questions: [
        { q: 'ownership borrows views', scope: 'guide', mustInclude: ['ownership', 'zzznotfound'] },
        { q: 'effects needs fails', scope: 'guide', mustInclude: ['effects'] },
      ],
    });
    const failing = evaluateCases({ root: dir });
    const reg1 = compareBaseline(base, failing, { setName: 'golden' });
    assert.equal(reg1.ok, false);
    assert.ok(reg1.regressions.some((r) => r.kind === 'metric-regression' && /passRate/.test(r.message)));
    assert.ok(reg1.regressions.some((r) => r.kind === 'case-regressed' && /golden case regressed/.test(r.message)));
    assert.ok(reg1.regressions.some((r) => r.kind === 'case-changed'));

    // weakened expectation is detected even when the case still passes
    setJson(dir, 'evals/golden-qa.json', {
      questions: [
        { q: 'ownership borrows views', scope: 'guide' },
        { q: 'effects needs fails', scope: 'guide', mustInclude: ['effects'] },
      ],
    });
    const weakened = evaluateCases({ root: dir });
    assert.equal(weakened.ok, true);
    const regWeak = compareBaseline(base, weakened, { setName: 'golden' });
    assert.equal(regWeak.ok, false);
    assert.ok(regWeak.regressions.some((r) => r.kind === 'case-changed' && /expectation changed/.test(r.message)));

    // per-case recall/MRR regression is detected even when pass/fail is unchanged
    const lowerRecall = JSON.parse(JSON.stringify(report));
    lowerRecall.golden.cases[0].recallAtK = 0.5;
    lowerRecall.golden.cases[0].reciprocalRank = 0.5;
    const regRecall = compareBaseline(base, lowerRecall, { setName: 'golden' });
    assert.equal(regRecall.ok, false);
    assert.ok(regRecall.regressions.some((r) => r.kind === 'case-regressed' && /recallAtK regressed/.test(r.message)));
    assert.ok(regRecall.regressions.some((r) => r.kind === 'case-regressed' && /MRR regressed/.test(r.message)));

    // removing a case is a regression
    setJson(dir, 'evals/routing.json', { cases: [{ task: 'explain ownership borrows', expect: 'bloodlang-language' }] });
    setJson(dir, 'evals/golden-qa.json', {
      questions: [
        { q: 'ownership borrows views', scope: 'guide', mustInclude: ['ownership'] },
        { q: 'effects needs fails', scope: 'guide', mustInclude: ['effects'] },
      ],
    });
    const removed = evaluateCases({ root: dir });
    assert.equal(removed.ok, true);
    const regRemoved = compareBaseline(base, removed, { setName: 'golden' });
    assert.equal(regRemoved.ok, false);
    assert.ok(regRemoved.regressions.some((r) => r.kind === 'case-removed' && /routing case removed/.test(r.message)));
    assert.ok(regRemoved.regressions.some((r) => r.kind === 'metric-regression' && /total decreased/.test(r.message)));

    // changing routing expectation is detected
    const dir2 = makeFixture(t);
    const report2 = evaluateCases({ root: dir2 });
    const base2 = buildBaseline(report2, { setName: 'golden', note: 'fixture baseline v2' });
    setJson(dir2, 'evals/routing.json', { cases: [{ task: 'make a film in bloodshot', expect: 'bloodlang-language' }] });
    const changedExpect = evaluateCases({ root: dir2 });
    const regExpect = compareBaseline(base2, changedExpect, { setName: 'golden' });
    assert.ok(regExpect.regressions.some((r) => r.kind === 'case-changed' && /routing expectation changed/.test(r.message)));
    assert.ok(regExpect.regressions.some((r) => r.kind === 'case-regressed'));

    // invalid baseline rejected
    const regInvalid = compareBaseline({ ...base, note: '' }, report, { setName: 'golden' });
    assert.equal(regInvalid.ok, false);
    assert.ok(regInvalid.regressions.some((r) => r.kind === 'baseline-invalid'));
  });

  test('holdout sets, baselines and missing holdout checks', (t) => {
    const holdout = {
      note: 'fixture holdout',
      routing: [{ task: 'explain ownership borrows', expect: 'bloodlang-language' }],
      questions: [{ q: 'effects needs fails', scope: 'guide', mustInclude: ['effects'] }],
    };
    const dir = makeFixture(t, { holdout });
    const report = evaluateCases({ root: dir, holdout: true });
    assert.equal(report.holdout.requested, true);
    assert.equal(report.holdout.present, true);
    assert.equal(report.holdout.skipped, false);
    assert.equal(report.holdout.total, 2);
    assert.equal(report.holdout.routing.total, 1);
    assert.equal(report.holdout.golden.total, 1);
    assert.equal(report.holdout.passed, 2);
    assert.equal(report.total, 4);
    assert.equal(report.passed, 4);
    assert.equal(report.ok, true);
    assert.equal(report.metrics.overall.total, 2, 'golden overall metrics stay golden-only');

    const holdoutBase = buildBaseline(report, { setName: 'holdout', note: 'fixture holdout baseline' });
    assert.equal(holdoutBase.set, 'holdout');
    assert.equal(holdoutBase.metrics.overall.total, 2);
    assert.deepEqual(validateBaseline(holdoutBase), []);
    writeBaseline(dir, 'golden', buildBaseline(report, { setName: 'golden', note: 'fixture golden baseline' }));
    writeBaseline(dir, 'holdout', holdoutBase);
    const checked = checkBaselines({ root: dir, report, holdout: true });
    assert.equal(checked.ok, true, JSON.stringify(checked.regressions));
    assert.equal(checked.checks.length, 2);
    assert.deepEqual(checked.checks.map((c) => c.set), ['golden', 'holdout']);

    const failHoldout = makeFixture(t, {
      holdout: { questions: [{ q: 'effects', scope: 'guide', mustInclude: ['effects', 'zzznotfound'] }] },
    });
    const failReport = evaluateCases({ root: failHoldout, holdout: true });
    assert.equal(failReport.ok, false);
    assert.equal(failReport.holdout.failed, 1);
    const failBase = buildBaseline(evaluateCases({ root: failHoldout }), { setName: 'golden', note: 'x' });
    assert.equal(failBase.set, 'golden');
    writeBaseline(failHoldout, 'golden', buildBaseline(evaluateCases({ root: failHoldout }), { setName: 'golden', note: 'fixture golden baseline' }));
    const missingHoldoutBase = checkBaselines({ root: failHoldout, report: failReport, holdout: true });
    assert.equal(missingHoldoutBase.ok, false);
    assert.ok(missingHoldoutBase.regressions.some((r) => r.kind === 'baseline-missing' && r.set === 'holdout'));

    setJson(dir, 'evals/holdout.json', { questions: [{ q: 'effects needs fails', scope: 'guide', mustInclude: ['effects'] }] });
    const changed = evaluateCases({ root: dir, holdout: true });
    const cmp = compareBaseline(holdoutBase, changed, { setName: 'holdout' });
    assert.equal(cmp.ok, false);
    assert.ok(cmp.regressions.some((r) => r.kind === 'case-removed'));
    const wrongSet = compareBaseline(holdoutBase, report, { setName: 'golden' });
    assert.equal(wrongSet.ok, false);
    assert.ok(wrongSet.regressions.some((r) => r.kind === 'baseline-invalid'));

    const noHoldout = makeFixture(t);
    const skipped = evaluateCases({ root: noHoldout, holdout: true });
    assert.equal(skipped.ok, true);
    assert.equal(skipped.holdout.present, false);
    assert.equal(skipped.holdout.skipped, true);
    assert.match(skipped.holdout.reason, /holdout\.json not present/);
    assert.equal(skipped.total, 2);

    const missingCheck = checkBaselines({ root: noHoldout, report: skipped, holdout: true });
    assert.equal(missingCheck.ok, false);
    assert.ok(missingCheck.regressions.some((r) => r.kind === 'baseline-missing' && r.set === 'golden'));
    assert.ok(!missingCheck.regressions.some((r) => r.set === 'holdout'));
  });
});

describe('eval harness: CLI flow', () => {
  test('eval --json, --check, --accept --note and baseline validation via CLI', (t) => {
    const dir = makeFixture(t);
    const json = runEval(['--root', dir, '--json']);
    assert.equal(json.status, 0, json.stderr);
    assert.equal(json.stderr, '');
    const report = JSON.parse(json.stdout);
    assert.equal(report.ok, true);
    assert.equal(report.passed, 2);

    const before = runEval(['--root', dir, '--check', '--json']);
    assert.equal(before.status, 1);
    const beforeJson = JSON.parse(before.stdout);
    assert.equal(beforeJson.check.ok, false);
    assert.equal(beforeJson.check.status, 'failed');
    assert.ok(beforeJson.check.regressions.some((r) => r.kind === 'baseline-missing' && /baseline not found/.test(r.message)));
    const beforeHuman = runEval(['--root', dir, '--check']);
    assert.equal(beforeHuman.status, 1);
    assert.match(beforeHuman.stderr, /baseline check: FAILED/);

    const overrideMissing = runEval(['--root', dir, '--check', '--override', '--reason', 'should not mask missing baseline', '--json']);
    assert.equal(overrideMissing.status, 1, 'override must not mask a missing baseline');
    const overrideMissingJson = JSON.parse(overrideMissing.stdout);
    assert.equal(overrideMissingJson.check.status, 'failed');
    assert.equal(overrideMissingJson.override.active, false);
    assert.equal(overrideMissingJson.override.rejected, true);
    assert.match(overrideMissingJson.override.error, /cannot mask/);
    assert.match(overrideMissingJson.override.error, /golden:baseline-missing/);
    assert.match(overrideMissingJson.check.overrideRejected, /cannot mask/);
    const overrideMissingHuman = runEval(['--root', dir, '--check', '--override', '--reason', 'should not mask missing baseline']);
    assert.equal(overrideMissingHuman.status, 1);
    assert.match(overrideMissingHuman.stderr, /override rejected/);

    for (const args of [
      ['--root', dir, '--accept'],
      ['--root', dir, '--accept', '--note', '   '],
      ['--root', dir, '--note', 'orphan'],
      ['--root', dir, '--accept', '--check', '--note', 'x'],
      ['--root', dir, '--override', '--reason', 'no check'],
      ['--root', dir, '--check', '--override'],
      ['--root', dir, '--check', '--override', '--reason', '   '],
      ['--root', dir, '--check', '--override', '--reason', 'abc'],
      ['--root', dir, '--reason', 'orphan'],
      ['--root', dir, '--bogus'],
      ['--root', dir, 'extra'],
    ]) {
      const bad = runEval(args);
      assert.equal(bad.status, 2, args.join(' ') + ' :: ' + bad.stderr);
      assert.notEqual(bad.stderr, '');
    }
    assert.equal(existsSync(join(dir, BASELINE_FILES.golden)), false);

    const accept = runEval(['--root', dir, '--accept', '--note', 'fixture accepted v1', '--json']);
    assert.equal(accept.status, 0, accept.stderr);
    const accepted = JSON.parse(accept.stdout);
    assert.equal(accepted.accept.ok, true);
    assert.equal(accepted.accept.note, 'fixture accepted v1');
    assert.deepEqual(accepted.accept.files, ['evals/baseline.json']);
    const baselinePath = join(dir, BASELINE_FILES.golden);
    assert.equal(existsSync(baselinePath), true);
    const raw = readFileSync(baselinePath, 'utf8');
    assert.ok(!/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(raw));
    assert.equal(JSON.parse(raw).note, 'fixture accepted v1');

    const acceptedHuman = runEval(['--root', dir, '--accept', '--note', 'fixture accepted v1']);
    assert.equal(acceptedHuman.status, 0, acceptedHuman.stderr);
    assert.match(acceptedHuman.stdout, /baseline accepted: evals\/baseline\.json \(note: fixture accepted v1\)/);
    assert.equal(readFileSync(baselinePath, 'utf8'), raw, 're-accept with same note is byte-identical');

    const check = runEval(['--root', dir, '--check', '--json']);
    assert.equal(check.status, 0, check.stderr);
    const checked = JSON.parse(check.stdout);
    assert.equal(checked.check.ok, true);
    assert.equal(checked.check.status, 'ok');
    assert.equal(runEval(['--root', dir, '--check', '--json']).stdout, check.stdout);
    const humanCheck = runEval(['--root', dir, '--check']);
    assert.equal(humanCheck.status, 0, humanCheck.stderr);
    assert.match(humanCheck.stdout, /baseline check: OK/);

    // baseline tampering via lowered metrics/blank note is rejected
    const base = JSON.parse(raw);
    writeFileSync(baselinePath, JSON.stringify({ ...base, note: '   ' }, null, 2) + '\n', 'utf8');
    const tamperedNote = runEval(['--root', dir, '--check', '--json']);
    assert.equal(tamperedNote.status, 1);
    assert.ok(JSON.parse(tamperedNote.stdout).check.regressions.some((r) => r.kind === 'baseline-invalid'));

    const lowered = JSON.parse(JSON.stringify(base));
    lowered.metrics.routing.passed = 0;
    lowered.metrics.routing.passRate = 0;
    lowered.metrics.routing.failed = 1;
    writeFileSync(baselinePath, JSON.stringify(lowered, null, 2) + '\n', 'utf8');
    const tamperedMetrics = runEval(['--root', dir, '--check', '--json']);
    assert.equal(tamperedMetrics.status, 1);
    assert.ok(JSON.parse(tamperedMetrics.stdout).check.regressions.some((r) => r.kind === 'baseline-invalid'));

    writeFileSync(baselinePath, raw, 'utf8');
    const recallTampered = JSON.parse(JSON.stringify(base));
    recallTampered.metrics.golden.recallAtK = 0;
    recallTampered.metrics.golden.mrr = 0;
    recallTampered.metrics.overall.recallAtK = 0;
    recallTampered.metrics.overall.mrr = 0;
    writeFileSync(baselinePath, JSON.stringify(recallTampered, null, 2) + '\n', 'utf8');
    const tamperedRecall = runEval(['--root', dir, '--check', '--json']);
    assert.equal(tamperedRecall.status, 1);
    assert.ok(JSON.parse(tamperedRecall.stdout).check.regressions.some((r) => r.kind === 'baseline-invalid' && /recallAtK|mrr/.test(r.message)));
    const overrideTampered = runEval(['--root', dir, '--check', '--override', '--reason', 'should not mask tampered baseline', '--json']);
    assert.equal(overrideTampered.status, 1);
    assert.equal(JSON.parse(overrideTampered.stdout).override.rejected, true);

    writeFileSync(baselinePath, raw, 'utf8');
    writeFileSync(baselinePath, '{ bad json', 'utf8');
    const corrupted = runEval(['--root', dir, '--check', '--json']);
    assert.equal(corrupted.status, 1);
    const corruptedJson = JSON.parse(corrupted.stdout);
    assert.ok(corruptedJson.check.regressions.some((r) => r.kind === 'baseline-invalid' && /invalid baseline/.test(r.message)));
    const overrideCorrupt = runEval(['--root', dir, '--check', '--override', '--reason', 'should not mask corrupt baseline', '--json']);
    assert.equal(overrideCorrupt.status, 1);
    const overrideCorruptJson = JSON.parse(overrideCorrupt.stdout);
    assert.equal(overrideCorruptJson.override.rejected, true);
    assert.match(overrideCorruptJson.override.error, /golden:baseline-invalid/);
  });

  test('empty golden/routing sets fail eval and are never accepted', (t) => {
    for (const [opts, pattern] of [
      [{ routing: [] }, /at least one routing case required/],
      [{ questions: [] }, /at least one question required/],
    ]) {
      const dir = makeFixture(t, opts);
      const res = runEval(['--root', dir, '--json']);
      assert.equal(res.status, 1);
      assert.match(res.stderr, pattern);
      const accept = runEval(['--root', dir, '--accept', '--note', 'empty set baseline']);
      assert.equal(accept.status, 1);
      assert.equal(existsSync(join(dir, BASELINE_FILES.golden)), false);
    }
  });

  test('accept refuses failing eval cases and does not write a baseline', (t) => {
    const dir = makeFixture(t, {
      questions: [{ q: 'ownership borrows views', scope: 'guide', mustInclude: ['ownership', 'zzznotfound'] }],
    });
    const res = runEval(['--root', dir, '--accept', '--note', 'should fail', '--json']);
    assert.equal(res.status, 1);
    const parsed = JSON.parse(res.stdout);
    assert.equal(parsed.accept.ok, false);
    assert.match(parsed.accept.error, /cannot accept baseline with failing eval cases/);
    assert.equal(existsSync(join(dir, BASELINE_FILES.golden)), false);

    const human = runEval(['--root', dir, '--accept', '--note', 'should fail']);
    assert.equal(human.status, 1);
    assert.match(human.stderr, /cannot accept baseline with failing eval cases/);
    assert.equal(existsSync(join(dir, BASELINE_FILES.golden)), false);
  });

  test('regressions fail --check, --override documents exceptions, override never hides case failures', (t) => {
    const dir = makeFixture(t, {
      routing: [
        { task: 'make a film in bloodshot', expect: 'bloodlang-ecosystem' },
        { task: 'explain ownership borrows', expect: 'bloodlang-language' },
      ],
    });
    const accept = runEval(['--root', dir, '--accept', '--note', 'fixture baseline']);
    assert.equal(accept.status, 0, accept.stderr);
    const baselinePath = join(dir, BASELINE_FILES.golden);
    const originalBaseline = readFileSync(baselinePath, 'utf8');

    // baseline regression without failing current cases: retire a routing case
    setJson(dir, 'evals/routing.json', { cases: [{ task: 'explain ownership borrows', expect: 'bloodlang-language' }] });
    const regressed = runEval(['--root', dir, '--check', '--json']);
    assert.equal(regressed.status, 1);
    const regJson = JSON.parse(regressed.stdout);
    assert.equal(regJson.ok, true, 'remaining cases still pass');
    assert.equal(regJson.check.ok, false);
    assert.equal(regJson.check.status, 'failed');
    assert.ok(regJson.check.regressions.some((r) => r.set === 'golden' && r.kind === 'case-removed'));
    const regHuman = runEval(['--root', dir, '--check']);
    assert.equal(regHuman.status, 1);
    assert.match(regHuman.stderr, /baseline check: FAILED/);

    const override = runEval(['--root', dir, '--check', '--override', '--reason', 'routing case retired per issue #9', '--json']);
    assert.equal(override.status, 0, override.stderr);
    const overrideJson = JSON.parse(override.stdout);
    assert.equal(overrideJson.check.ok, false);
    assert.equal(overrideJson.check.status, 'override');
    assert.equal(overrideJson.check.overrideReason, 'routing case retired per issue #9');
    assert.equal(overrideJson.override.active, true);
    assert.equal(overrideJson.override.reason, 'routing case retired per issue #9');
    assert.ok(overrideJson.override.regressions.length > 0);
    assert.ok(overrideJson.check.regressions.length > 0);

    const overrideHuman = runEval(['--root', dir, '--check', '--override', '--reason', 'routing case retired per issue #9']);
    assert.equal(overrideHuman.status, 0, overrideHuman.stderr);
    assert.match(overrideHuman.stderr, /baseline check: OVERRIDDEN \(routing case retired per issue #9\)/);
    assert.equal(readFileSync(baselinePath, 'utf8'), originalBaseline, 'override must not rewrite baseline');

    // override cannot mask actual eval case failures
    setJson(dir, 'evals/golden-qa.json', {
      questions: [{ q: 'ownership borrows views', scope: 'guide', mustInclude: ['zzznotfound'] }],
    });
    const failedCase = runEval(['--root', dir, '--check', '--override', '--reason', 'attempting to hide failure', '--json']);
    assert.equal(failedCase.status, 1);
    const failedJson = JSON.parse(failedCase.stdout);
    assert.equal(failedJson.ok, false);
    assert.ok(failedJson.failed > 0);
  });

  test('holdout CLI flows: accept, check, missing baseline, missing file, malformed', (t) => {
    const holdout = {
      note: 'fixture holdout',
      routing: [{ task: 'explain ownership borrows', expect: 'bloodlang-language' }],
      questions: [{ q: 'effects needs fails', scope: 'guide', mustInclude: ['effects'] }],
    };
    const dir = makeFixture(t, { holdout });
    const run = runEval(['--root', dir, '--holdout', '--json']);
    assert.equal(run.status, 0, run.stderr);
    const report = JSON.parse(run.stdout);
    assert.equal(report.holdout.requested, true);
    assert.equal(report.holdout.present, true);
    assert.equal(report.holdout.total, 2);
    assert.equal(report.total, 4);
    assert.equal(runEval(['--root', dir, '--holdout', '--json']).stdout, run.stdout);

    const checkWithoutBaseline = runEval(['--root', dir, '--holdout', '--check', '--json']);
    assert.equal(checkWithoutBaseline.status, 1);
    const noBaseJson = JSON.parse(checkWithoutBaseline.stdout);
    assert.deepEqual(noBaseJson.check.checks.map((c) => c.set), ['golden', 'holdout']);

    const accept = runEval(['--root', dir, '--holdout', '--accept', '--note', 'fixture holdout baseline v1', '--json']);
    assert.equal(accept.status, 0, accept.stderr);
    const accepted = JSON.parse(accept.stdout);
    assert.deepEqual(accepted.accept.files, ['evals/baseline.json', 'evals/baseline-holdout.json']);
    assert.equal(existsSync(join(dir, BASELINE_FILES.holdout)), true);
    const holdoutRaw = readFileSync(join(dir, BASELINE_FILES.holdout), 'utf8');
    assert.ok(!/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(holdoutRaw));
    const holdoutBaseline = JSON.parse(holdoutRaw);
    assert.equal(holdoutBaseline.set, 'holdout');
    assert.equal(holdoutBaseline.note, 'fixture holdout baseline v1');
    assert.deepEqual(validateBaseline(holdoutBaseline), []);

    const checked = runEval(['--root', dir, '--holdout', '--check', '--json']);
    assert.equal(checked.status, 0, checked.stderr);
    const checkedJson = JSON.parse(checked.stdout);
    assert.equal(checkedJson.check.ok, true);
    assert.deepEqual(checkedJson.check.checks.map((c) => c.set), ['golden', 'holdout']);

    // mutate holdout -> --holdout --check fails; plain --check ignores holdout
    const originalHoldout = readFileSync(join(dir, 'evals', 'holdout.json'), 'utf8');
    setJson(dir, 'evals/holdout.json', {
      questions: [{ q: 'effects needs fails', scope: 'guide', mustInclude: ['effects', 'zzznotfound'] }],
    });
    const regressed = runEval(['--root', dir, '--holdout', '--check', '--json']);
    assert.equal(regressed.status, 1);
    const regressedJson = JSON.parse(regressed.stdout);
    assert.equal(regressedJson.holdout.failed, 1);
    assert.ok(regressedJson.check.regressions.some((r) => r.set === 'holdout' && r.kind === 'case-regressed'));
    const plainCheck = runEval(['--root', dir, '--check', '--json']);
    assert.equal(plainCheck.status, 0, plainCheck.stderr);
    writeFileSync(join(dir, 'evals', 'holdout.json'), originalHoldout, 'utf8');

    // missing holdout baseline with holdout present
    rmSync(join(dir, BASELINE_FILES.holdout));
    const missingBase = runEval(['--root', dir, '--holdout', '--check', '--json']);
    assert.equal(missingBase.status, 1);
    const missingJson = JSON.parse(missingBase.stdout);
    assert.ok(missingJson.check.regressions.some((r) => r.set === 'holdout' && r.kind === 'baseline-missing'));
    const plainCheckOk = runEval(['--root', dir, '--check', '--json']);
    assert.equal(plainCheckOk.status, 0, plainCheckOk.stderr);

    // missing holdout file is skipped gracefully
    rmSync(join(dir, 'evals', 'holdout.json'));
    const missingHoldout = runEval(['--root', dir, '--holdout', '--json']);
    assert.equal(missingHoldout.status, 0, missingHoldout.stderr);
    const skipped = JSON.parse(missingHoldout.stdout);
    assert.equal(skipped.holdout.requested, true);
    assert.equal(skipped.holdout.present, false);
    assert.equal(skipped.holdout.skipped, true);
    const missingHoldoutHuman = runEval(['--root', dir, '--holdout']);
    assert.equal(missingHoldoutHuman.status, 0, missingHoldoutHuman.stderr);
    assert.match(missingHoldoutHuman.stdout, /holdout: skipped \(evals\/holdout\.json not present\)/);
    const skippedCheck = runEval(['--root', dir, '--holdout', '--check', '--json']);
    assert.equal(skippedCheck.status, 0, skippedCheck.stderr);
    assert.deepEqual(JSON.parse(skippedCheck.stdout).check.checks.map((c) => c.set), ['golden']);

    // malformed holdout fails clearly
    writeRel(dir, 'evals/holdout.json', '{ bad json');
    const malformed = runEval(['--root', dir, '--holdout', '--json']);
    assert.equal(malformed.status, 1);
    assert.match(malformed.stderr, /evals\/holdout\.json/);
  });
});
