// Deterministic eval harness: golden + optional holdout sets, metrics and versioned baselines.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { P } from './lib.mjs';
import { loadIndex, search, SCOPE_NAMES } from '../mcp/search.mjs';
import { routeTask } from '../mcp/server.mjs';

export const EVAL_SCHEMA = 1;
export const BASELINE_SCHEMA = 2;
export const DEFAULT_TOP_K = 6;
export const MAX_TOP_K = 50;
export const BASELINE_FILES = { golden: 'evals/baseline.json', holdout: 'evals/baseline-holdout.json' };

function fail(message) { throw new Error(message); }
function round6(n) { return Number(n.toFixed(6)); }
function ratio(passed, total) { return total > 0 ? round6(passed / total) : 0; }
function isPlainObject(v) { return v !== null && typeof v === 'object' && !Array.isArray(v); }

function indexForRoot(root) {
  return resolve(root) === resolve(P.root) ? P.index : join(root, 'knowledge', 'search-index.json');
}

function readJsonFile(path, label) {
  if (!existsSync(path)) fail(`${label} not found`);
  let text;
  try { text = readFileSync(path, 'utf8'); } catch (e) { fail(`cannot read ${label}: ${e.message}`); }
  try { return JSON.parse(text); } catch (e) { fail(`invalid JSON in ${label}: ${e.message}`); }
}

function normalizeRoutingTask(task) {
  return String(task).trim().replace(/\s+/g, ' ');
}

function normalizeQuestionText(text) {
  return String(text).trim().replace(/\s+/g, ' ');
}

function questionKey(q) {
  return `${q.scope}|${normalizeQuestionText(q.q)}`;
}

function validateRoutingCases(raw, label) {
  if (!Array.isArray(raw)) fail(`${label}: expected an array of routing cases`);
  const seen = new Set();
  return raw.map((c, i) => {
    if (!isPlainObject(c)) fail(`${label}: routing case ${i} must be an object`);
    if (typeof c.task !== 'string' || !c.task.trim()) fail(`${label}: routing case ${i} task must be a non-empty string`);
    if (typeof c.expect !== 'string' || !c.expect.trim()) fail(`${label}: routing case ${i} expect must be a non-empty string`);
    const key = normalizeRoutingTask(c.task);
    if (seen.has(key)) fail(`${label}: duplicate routing case task: ${c.task}`);
    seen.add(key);
    return { task: c.task, expect: c.expect };
  });
}

function validateQuestions(raw, label) {
  if (!Array.isArray(raw)) fail(`${label}: expected an array of QA questions`);
  const seen = new Set();
  return raw.map((q, i) => {
    if (!isPlainObject(q)) fail(`${label}: question ${i} must be an object`);
    if (typeof q.q !== 'string' || !q.q.trim()) fail(`${label}: question ${i} q must be a non-empty string`);
    const scope = q.scope ?? 'all';
    if (typeof scope !== 'string' || !SCOPE_NAMES.includes(scope)) fail(`${label}: question ${i} has invalid scope`);
    const topK = q.topK ?? DEFAULT_TOP_K;
    if (!Number.isInteger(topK) || topK < 1 || topK > MAX_TOP_K) fail(`${label}: question ${i} topK must be an integer between 1 and ${MAX_TOP_K}`);
    const mustInclude = q.mustInclude ?? [];
    if (!Array.isArray(mustInclude) || mustInclude.some((t) => typeof t !== 'string' || !t)) {
      fail(`${label}: question ${i} mustInclude must be an array of non-empty strings`);
    }
    const expectPath = q.expectPath ?? null;
    if (expectPath !== null && (typeof expectPath !== 'string' || !expectPath)) fail(`${label}: question ${i} expectPath must be a non-empty string`);
    const relevantPaths = q.relevantPaths ?? [];
    if (!Array.isArray(relevantPaths) || relevantPaths.some((p) => typeof p !== 'string' || !p)) {
      fail(`${label}: question ${i} relevantPaths must be an array of non-empty strings`);
    }
    const paths = [...new Set([...(expectPath ? [expectPath] : []), ...relevantPaths])];
    const key = `${scope}|${normalizeQuestionText(q.q)}`;
    if (seen.has(key)) fail(`${label}: duplicate question: ${q.q}`);
    seen.add(key);
    return { q: q.q, scope, topK, mustInclude: [...mustInclude], expectPath, relevantPaths: paths };
  });
}

function normalizeHoldout(doc) {
  const label = 'evals/holdout.json';
  const has = (key) => Object.prototype.hasOwnProperty.call(doc, key);
  const routingRaw = [];
  const goldenRaw = [];
  if (has('routing')) {
    if (Array.isArray(doc.routing)) routingRaw.push(...doc.routing);
    else if (isPlainObject(doc.routing) && Array.isArray(doc.routing.cases)) routingRaw.push(...doc.routing.cases);
    else fail(`${label}: routing must be an array or {cases: [...]}`);
  }
  if (has('questions')) {
    if (!Array.isArray(doc.questions)) fail(`${label}: questions must be an array`);
    goldenRaw.push(...doc.questions);
  }
  if (has('golden')) {
    if (Array.isArray(doc.golden)) goldenRaw.push(...doc.golden);
    else if (isPlainObject(doc.golden) && Array.isArray(doc.golden.questions)) goldenRaw.push(...doc.golden.questions);
    else fail(`${label}: golden must be an array or {questions: [...]}`);
  }
  if (has('qa')) {
    if (!Array.isArray(doc.qa)) fail(`${label}: qa must be an array`);
    goldenRaw.push(...doc.qa);
  }
  if (has('cases')) {
    if (!Array.isArray(doc.cases)) fail(`${label}: cases must be an array`);
    for (let i = 0; i < doc.cases.length; i++) {
      const c = doc.cases[i];
      if (!isPlainObject(c)) fail(`${label}: cases[${i}] must be an object`);
      const isRouting = 'task' in c || 'expect' in c;
      const isGolden = 'q' in c || 'mustInclude' in c || 'expectPath' in c || 'relevantPaths' in c || 'topK' in c || 'scope' in c;
      if (isRouting && isGolden) fail(`${label}: cases[${i}] mixes routing and question fields`);
      if (isRouting) routingRaw.push(c);
      else if (isGolden) goldenRaw.push(c);
      else fail(`${label}: cases[${i}] is neither a routing case nor a question`);
    }
  }
  if (!routingRaw.length && !goldenRaw.length) fail(`${label}: no routing cases or questions found`);
  return {
    routing: validateRoutingCases(routingRaw, label),
    golden: validateQuestions(goldenRaw, label),
  };
}

export function loadEvalSets({ root = P.root, holdout = false } = {}) {
  const evalsDir = join(root, 'evals');
  const routingDoc = readJsonFile(join(evalsDir, 'routing.json'), 'evals/routing.json');
  const goldenDoc = readJsonFile(join(evalsDir, 'golden-qa.json'), 'evals/golden-qa.json');
  if (!isPlainObject(routingDoc)) fail('evals/routing.json: expected an object');
  if (!isPlainObject(goldenDoc)) fail('evals/golden-qa.json: expected an object');
  const routing = validateRoutingCases(routingDoc.cases, 'evals/routing.json');
  const golden = validateQuestions(goldenDoc.questions, 'evals/golden-qa.json');
  if (!routing.length) fail('evals/routing.json: at least one routing case required');
  if (!golden.length) fail('evals/golden-qa.json: at least one question required');
  let holdoutSet = null;
  if (holdout) {
    const holdoutPath = join(evalsDir, 'holdout.json');
    if (existsSync(holdoutPath)) {
      const doc = readJsonFile(holdoutPath, 'evals/holdout.json');
      if (!isPlainObject(doc)) fail('evals/holdout.json: expected an object');
      const normalized = normalizeHoldout(doc);
      if (normalized.routing.length + normalized.golden.length === 0) fail('evals/holdout.json: at least one routing case or question required');
      const goldenTasks = new Set(routing.map((c) => normalizeRoutingTask(c.task)));
      const duplicateRouting = normalized.routing.filter((c) => goldenTasks.has(normalizeRoutingTask(c.task))).map((c) => c.task);
      if (duplicateRouting.length) fail(`evals/holdout.json: duplicate routing case(s) from golden: ${duplicateRouting.join(', ')}`);
      const goldenKeys = new Set(golden.map((q) => questionKey(q)));
      const duplicateQuestions = normalized.golden.filter((q) => goldenKeys.has(questionKey(q))).map((q) => q.q);
      if (duplicateQuestions.length) fail(`evals/holdout.json: duplicate question(s) from golden: ${duplicateQuestions.join(', ')}`);
      holdoutSet = { present: true, ...normalized };
    } else {
      holdoutSet = { present: false, skipped: true, reason: 'evals/holdout.json not present', routing: [], golden: [] };
    }
  }
  return { routing, golden, holdout: holdoutSet };
}

function runRoutingCases(cases, suite = 'routing') {
  const results = cases.map((c, index) => {
    const routed = routeTask(c.task);
    const ok = routed.skill === c.expect;
    return { index, key: c.task, task: c.task, expect: c.expect, got: routed.skill, score: routed.score, matched: routed.matched, ok };
  });
  const passed = results.filter((r) => r.ok).length;
  const failures = results.filter((r) => !r.ok).map((r) => ({
    suite,
    case: r.index,
    task: r.task,
    expected: r.expect,
    got: r.got,
    message: `ROUTE FAIL: "${r.task}" -> ${r.got}, expected ${r.expect}`,
  }));
  return { name: 'routing', total: results.length, passed, failed: results.length - passed, pass: passed, fail: results.length - passed, passRate: ratio(passed, results.length), cases: results, failures };
}

function pathMatches(hitPath, pattern) { return hitPath === pattern || hitPath.includes(pattern); }
function goldenKey(q) { return questionKey(q); }

function evaluateQuestion(q, idx, sourceIndex) {
  const hits = search(q.q, { limit: q.topK, scope: q.scope, index: idx });
  const hay = hits.map((h) => `${h.path}\n${h.section}\n${h.snippet}`).join('\n').toLowerCase();
  const missing = q.mustInclude.filter((term) => !hay.includes(term.toLowerCase()));
  const missingPaths = q.relevantPaths.filter((p) => !hits.some((h) => pathMatches(h.path, p)));
  let recall = 0;
  let reciprocalRank = 0;
  if (q.relevantPaths.length) {
    recall = (q.relevantPaths.length - missingPaths.length) / q.relevantPaths.length;
    for (let rank = 0; rank < hits.length; rank++) {
      if (q.relevantPaths.some((p) => pathMatches(hits[rank].path, p))) { reciprocalRank = 1 / (rank + 1); break; }
    }
  } else if (q.mustInclude.length) {
    recall = (q.mustInclude.length - missing.length) / q.mustInclude.length;
    for (let rank = 0; rank < hits.length; rank++) {
      const htext = `${hits[rank].path}\n${hits[rank].section}\n${hits[rank].snippet}`.toLowerCase();
      if (q.mustInclude.some((term) => htext.includes(term.toLowerCase()))) { reciprocalRank = 1 / (rank + 1); break; }
    }
  } else if (hits.length) {
    recall = 1;
    reciprocalRank = 1;
  }
  const pathOk = q.relevantPaths.length === 0 || missingPaths.length < q.relevantPaths.length;
  const ok = hits.length > 0 && missing.length === 0 && pathOk;
  return {
    index: sourceIndex,
    key: goldenKey(q),
    q: q.q,
    scope: q.scope,
    topK: q.topK,
    mustInclude: q.mustInclude,
    expectPath: q.expectPath,
    relevantPaths: q.relevantPaths,
    hits: hits.map((h) => ({ path: h.path, section: h.section, score: h.score })),
    ok,
    missing,
    missingPaths,
    recallAtK: round6(recall),
    reciprocalRank: round6(reciprocalRank),
  };
}

function runGoldenCases(questions, index, suite = 'golden') {
  const results = questions.map((q, i) => evaluateQuestion(q, index, i));
  const passed = results.filter((r) => r.ok).length;
  const recallAtK = results.length ? round6(results.reduce((n, r) => n + r.recallAtK, 0) / results.length) : 0;
  const mrr = results.length ? round6(results.reduce((n, r) => n + r.reciprocalRank, 0) / results.length) : 0;
  const failures = results.filter((r) => !r.ok).map((r) => {
    const reasons = [];
    if (!r.hits.length) reasons.push('no results');
    if (r.missing.length) reasons.push(`missing [${r.missing.join(', ')}] in top results`);
    if (r.missingPaths.length && r.relevantPaths.length) reasons.push(`missing path(s) [${r.missingPaths.join(', ')}] in top results`);
    if (!reasons.length) reasons.push('expectation not met');
    return { suite, case: r.index, q: r.q, missing: r.missing, missingPaths: r.missingPaths, message: `QA FAIL: "${r.q}" ${reasons.join('; ')}` };
  });
  return { name: 'golden', total: results.length, passed, failed: results.length - passed, pass: passed, fail: results.length - passed, passRate: ratio(passed, results.length), recallAtK, mrr, cases: results, failures };
}

export function metricSummary(set) {
  const out = { total: set.total, passed: set.passed, failed: set.failed, passRate: set.passRate };
  if (typeof set.recallAtK === 'number') out.recallAtK = set.recallAtK;
  if (typeof set.mrr === 'number') out.mrr = set.mrr;
  return out;
}

function overallMetrics(sets) {
  const total = sets.reduce((n, s) => n + s.total, 0);
  const passed = sets.reduce((n, s) => n + s.passed, 0);
  const out = { total, passed, failed: total - passed, passRate: ratio(passed, total) };
  const qaSets = sets.filter((s) => typeof s.recallAtK === 'number' && s.total > 0);
  if (qaSets.length) {
    const qaTotal = qaSets.reduce((n, s) => n + s.total, 0);
    out.recallAtK = round6(qaSets.reduce((n, s) => n + s.recallAtK * s.total, 0) / qaTotal);
    out.mrr = round6(qaSets.reduce((n, s) => n + s.mrr * s.total, 0) / qaTotal);
  }
  return out;
}

export function evaluateCases({ root = P.root, index, holdout = false } = {}) {
  const sets = loadEvalSets({ root, holdout });
  const idx = index ?? loadIndex(indexForRoot(root));
  const routing = runRoutingCases(sets.routing, 'routing');
  const golden = runGoldenCases(sets.golden, idx, 'golden');
  const failures = [...routing.failures, ...golden.failures];
  const base = {
    schema: EVAL_SCHEMA,
    kind: 'bloodlang-eval-report',
    ok: routing.failed === 0 && golden.failed === 0,
    total: routing.total + golden.total,
    passed: routing.passed + golden.passed,
    failed: routing.failed + golden.failed,
    pass: routing.passed + golden.passed,
    fail: routing.failed + golden.failed,
    passRate: ratio(routing.passed + golden.passed, routing.total + golden.total),
    routing,
    golden,
    metrics: {
      routing: metricSummary(routing),
      golden: metricSummary(golden),
      overall: overallMetrics([routing, golden]),
    },
    failures,
  };
  if (holdout) {
    if (!sets.holdout.present) {
      base.holdout = { requested: true, present: false, skipped: true, reason: sets.holdout.reason };
      return base;
    }
    const hRouting = runRoutingCases(sets.holdout.routing, 'holdout-routing');
    const hGolden = runGoldenCases(sets.holdout.golden, idx, 'holdout-golden');
    const hFailures = [...hRouting.failures, ...hGolden.failures];
    const hTotal = hRouting.total + hGolden.total;
    const hPassed = hRouting.passed + hGolden.passed;
    const hFailed = hRouting.failed + hGolden.failed;
    base.holdout = {
      requested: true,
      present: true,
      skipped: false,
      total: hTotal,
      passed: hPassed,
      failed: hFailed,
      pass: hPassed,
      fail: hFailed,
      passRate: ratio(hPassed, hTotal),
      routing: hRouting,
      golden: hGolden,
      metrics: {
        routing: metricSummary(hRouting),
        golden: metricSummary(hGolden),
        overall: overallMetrics([hRouting, hGolden]),
      },
      failures: hFailures,
    };
    base.failures = [...base.failures, ...hFailures];
    base.total += hTotal;
    base.passed += hPassed;
    base.failed += hFailed;
    base.pass = base.passed;
    base.fail = base.failed;
    base.passRate = ratio(base.passed, base.total);
    base.ok = base.failed === 0;
  }
  return base;
}

export function buildBaseline(report, { setName = 'golden', note } = {}) {
  if (typeof note !== 'string' || !note.trim()) throw new Error('baseline note is required');
  const normNote = note.trim();
  if (normNote.length > 500) throw new Error('baseline note too long (max 500 chars)');
  let source;
  if (setName === 'golden') source = report;
  else if (setName === 'holdout') {
    if (!report.holdout || !report.holdout.present || report.holdout.skipped) throw new Error('holdout set is not present');
    source = report.holdout;
  } else throw new Error(`unknown baseline set: ${setName}`);
  const routing = source.routing;
  const golden = source.golden;
  if (!routing || !golden) throw new Error('source report is missing routing/golden sets');
  if (setName === 'golden' && (routing.total === 0 || golden.total === 0)) {
    throw new Error('golden baseline requires non-empty routing and golden sets');
  }
  if (setName === 'holdout' && routing.total + golden.total === 0) throw new Error('holdout baseline requires at least one case');
  const overall = source.metrics?.overall ?? overallMetrics([routing, golden]);
  return {
    schema: BASELINE_SCHEMA,
    kind: 'bloodlang-eval-baseline',
    set: setName,
    note: normNote,
    metrics: {
      routing: metricSummary(routing),
      golden: metricSummary(golden),
      overall: {
        total: overall.total,
        passed: overall.passed,
        failed: overall.failed,
        passRate: overall.passRate,
        ...(typeof overall.recallAtK === 'number' ? { recallAtK: overall.recallAtK } : {}),
        ...(typeof overall.mrr === 'number' ? { mrr: overall.mrr } : {}),
      },
    },
    cases: {
      routing: routing.cases.map((c) => ({ key: c.task, expect: c.expect, ok: c.ok })),
      golden: golden.cases.map((c) => ({
        key: c.key,
        expectation: { topK: c.topK, mustInclude: c.mustInclude, expectPath: c.expectPath, relevantPaths: c.relevantPaths },
        ok: c.ok,
        recallAtK: c.recallAtK,
        reciprocalRank: c.reciprocalRank,
      })),
    },
  };
}

export function baselinePathFor(root, setName) {
  if (!Object.prototype.hasOwnProperty.call(BASELINE_FILES, setName)) throw new Error(`unknown baseline set: ${setName}`);
  return join(root, BASELINE_FILES[setName]);
}

export function writeBaseline(root, setName, baseline) {
  const path = baselinePathFor(root, setName);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(baseline, null, 2)}\n`, 'utf8');
  return path;
}

export function loadBaseline(root, setName) {
  const rel = BASELINE_FILES[setName];
  const path = baselinePathFor(root, setName);
  if (!existsSync(path)) {
    return {
      exists: false,
      rel,
      path,
      value: null,
      error: `baseline not found: ${rel} (run: bloodlang eval --accept --note "..."${setName === 'holdout' ? ' --holdout' : ''})`,
      errorKind: 'baseline-missing',
    };
  }
  try {
    const value = JSON.parse(readFileSync(path, 'utf8'));
    return { exists: true, rel, path, value, error: null, errorKind: null };
  } catch (e) {
    return { exists: true, rel, path, value: null, error: `invalid baseline ${rel}: ${e.message}`, errorKind: 'baseline-invalid' };
  }
}

const isFiniteUnit = (n) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 1;
const close = (a, b) => Math.abs(a - b) <= 1e-6;

export function validateBaseline(baseline) {
  const errors = [];
  if (!isPlainObject(baseline)) return ['baseline must be an object'];
  if (baseline.schema !== BASELINE_SCHEMA) errors.push(`unsupported baseline schema: ${baseline.schema}`);
  if (baseline.kind !== 'bloodlang-eval-baseline') errors.push('invalid baseline kind');
  if (baseline.set !== 'golden' && baseline.set !== 'holdout') errors.push('invalid baseline set');
  if (typeof baseline.note !== 'string' || !baseline.note.trim()) errors.push('baseline note missing');
  if (!isPlainObject(baseline.metrics)) errors.push('baseline metrics missing');
  if (!isPlainObject(baseline.cases)) errors.push('baseline cases missing');
  if (errors.length) return errors;
  for (const setName of ['routing', 'golden']) {
    const metric = baseline.metrics[setName];
    const cases = baseline.cases[setName];
    if (!isPlainObject(metric)) { errors.push(`baseline metrics.${setName} missing`); continue; }
    if (!Array.isArray(cases)) { errors.push(`baseline cases.${setName} missing`); continue; }
    const keys = new Set();
    for (let i = 0; i < cases.length; i++) {
      const c = cases[i];
      if (!isPlainObject(c) || typeof c.key !== 'string' || !c.key || typeof c.ok !== 'boolean') {
        errors.push(`baseline cases.${setName}[${i}] is malformed`);
        continue;
      }
      if (keys.has(c.key)) errors.push(`baseline cases.${setName} has duplicate key: ${c.key}`);
      keys.add(c.key);
      if (setName === 'routing' && typeof c.expect !== 'string') errors.push(`baseline routing case missing expect: ${c.key}`);
      if (setName === 'golden') {
        if (!isPlainObject(c.expectation) || !Array.isArray(c.expectation.mustInclude) || !Array.isArray(c.expectation.relevantPaths)) {
          errors.push(`baseline golden case missing expectation: ${c.key}`);
        }
        if (!isFiniteUnit(c.recallAtK) || !isFiniteUnit(c.reciprocalRank)) {
          errors.push(`baseline golden case missing recallAtK/reciprocalRank: ${c.key}`);
        }
      }
    }
    const passed = cases.filter((c) => c && c.ok === true).length;
    const total = cases.length;
    const expectedRate = ratio(passed, total);
    if (metric.total !== total) errors.push(`baseline metrics.${setName}.total (${metric.total}) != cases (${total})`);
    if (metric.passed !== passed) errors.push(`baseline metrics.${setName}.passed (${metric.passed}) != cases (${passed})`);
    if (metric.failed !== total - passed) errors.push(`baseline metrics.${setName}.failed (${metric.failed}) != cases (${total - passed})`);
    if (typeof metric.passRate !== 'number' || !close(metric.passRate, expectedRate)) errors.push(`baseline metrics.${setName}.passRate inconsistent with cases`);
    if (typeof metric.recallAtK === 'number' && !isFiniteUnit(metric.recallAtK)) errors.push(`baseline metrics.${setName}.recallAtK out of range`);
    if (typeof metric.mrr === 'number' && !isFiniteUnit(metric.mrr)) errors.push(`baseline metrics.${setName}.mrr out of range`);
  }
  const routingCases = Array.isArray(baseline.cases.routing) ? baseline.cases.routing : [];
  const goldenCases = Array.isArray(baseline.cases.golden) ? baseline.cases.golden : [];
  if (baseline.set === 'golden') {
    if (routingCases.length === 0) errors.push('golden baseline requires non-empty routing cases');
    if (goldenCases.length === 0) errors.push('golden baseline requires non-empty golden questions');
  }
  const overall = baseline.metrics.overall;
  if (!isPlainObject(overall)) errors.push('baseline metrics.overall missing');
  else {
    const rt = routingCases.length;
    const gt = goldenCases.length;
    const rp = routingCases.filter((c) => c && c.ok === true).length;
    const gp = goldenCases.filter((c) => c && c.ok === true).length;
    const total = rt + gt;
    const passed = rp + gp;
    if (overall.total !== total) errors.push(`baseline metrics.overall.total (${overall.total}) != cases (${total})`);
    if (overall.passed !== passed) errors.push(`baseline metrics.overall.passed (${overall.passed}) != cases (${passed})`);
    if (overall.failed !== total - passed) errors.push(`baseline metrics.overall.failed (${overall.failed}) != cases (${total - passed})`);
    if (typeof overall.passRate !== 'number' || !close(overall.passRate, ratio(passed, total))) errors.push('baseline metrics.overall.passRate inconsistent with cases');
    if (typeof overall.recallAtK === 'number' && !isFiniteUnit(overall.recallAtK)) errors.push('baseline metrics.overall.recallAtK out of range');
    if (typeof overall.mrr === 'number' && !isFiniteUnit(overall.mrr)) errors.push('baseline metrics.overall.mrr out of range');
    if (baseline.set === 'holdout' && total === 0) errors.push('holdout baseline requires at least one case');
  }
  if (goldenCases.length > 0 && goldenCases.every((c) => isFiniteUnit(c.recallAtK) && isFiniteUnit(c.reciprocalRank))) {
    const expectedRecall = round6(goldenCases.reduce((n, c) => n + c.recallAtK, 0) / goldenCases.length);
    const expectedMrr = round6(goldenCases.reduce((n, c) => n + c.reciprocalRank, 0) / goldenCases.length);
    const goldenMetric = baseline.metrics.golden;
    if (!isPlainObject(goldenMetric) || typeof goldenMetric.recallAtK !== 'number' || !close(goldenMetric.recallAtK, expectedRecall)) {
      errors.push('baseline metrics.golden.recallAtK inconsistent with cases');
    }
    if (!isPlainObject(goldenMetric) || typeof goldenMetric.mrr !== 'number' || !close(goldenMetric.mrr, expectedMrr)) {
      errors.push('baseline metrics.golden.mrr inconsistent with cases');
    }
    if (isPlainObject(overall)) {
      if (typeof overall.recallAtK !== 'number' || !close(overall.recallAtK, expectedRecall)) errors.push('baseline metrics.overall.recallAtK inconsistent with cases');
      if (typeof overall.mrr !== 'number' || !close(overall.mrr, expectedMrr)) errors.push('baseline metrics.overall.mrr inconsistent with cases');
    }
  }
  return errors;
}

function groupByKey(cases) {
  const map = new Map();
  for (const c of cases) {
    if (!map.has(c.key)) map.set(c.key, []);
    map.get(c.key).push(c);
  }
  return map;
}

function metricFor(source, key) {
  if (key === 'routing') return source.metrics.routing;
  if (key === 'golden') return source.metrics.golden;
  return source.metrics.overall;
}

export function compareBaseline(baseline, report, { setName = 'golden' } = {}) {
  const regressions = [];
  const push = (kind, message) => regressions.push({ kind, message });
  const invalid = validateBaseline(baseline);
  if (invalid.length) {
    for (const message of invalid) push('baseline-invalid', message);
    return { ok: false, setName, regressions };
  }
  if (baseline.set !== setName) {
    push('baseline-invalid', `baseline set "${baseline.set}" does not match requested set "${setName}"`);
    return { ok: false, setName, regressions };
  }
  let source;
  if (setName === 'golden') source = report;
  else {
    if (!report.holdout || !report.holdout.present || report.holdout.skipped) {
      push('missing-set', 'holdout set is not present');
      return { ok: false, setName, regressions };
    }
    source = report.holdout;
  }
  for (const key of ['routing', 'golden', 'overall']) {
    const b = baseline.metrics[key];
    const c = metricFor(source, key);
    if (!c) { push('metric-missing', `${setName}.${key} metrics missing in current run`); continue; }
    if (c.total < b.total) push('metric-regression', `${setName}.${key}.total decreased from ${b.total} to ${c.total}`);
    if (c.passed < b.passed) push('metric-regression', `${setName}.${key}.passed decreased from ${b.passed} to ${c.passed}`);
    if (c.failed > b.failed) push('metric-regression', `${setName}.${key}.failed increased from ${b.failed} to ${c.failed}`);
    if (typeof b.passRate === 'number' && (typeof c.passRate !== 'number' || c.passRate < b.passRate - 1e-6)) {
      push('metric-regression', `${setName}.${key}.passRate decreased from ${b.passRate} to ${c.passRate}`);
    }
    for (const metric of ['recallAtK', 'mrr']) {
      if (typeof b[metric] !== 'number') continue;
      if (typeof c[metric] !== 'number') push('metric-missing', `${setName}.${key}.${metric} missing (baseline ${b[metric]})`);
      else if (c[metric] < b[metric] - 1e-6) push('metric-regression', `${setName}.${key}.${metric} decreased from ${b[metric]} to ${c[metric]}`);
    }
  }
  const curRouting = groupByKey(source.routing.cases);
  const baseRouting = baseline.cases.routing;
  for (const b of baseRouting) {
    const list = curRouting.get(b.key) ?? [];
    const c = list.shift();
    if (!c) { push('case-removed', `routing case removed: "${b.key}"`); curRouting.set(b.key, list); continue; }
    curRouting.set(b.key, list);
    if (c.expect !== b.expect) push('case-changed', `routing expectation changed for "${b.key}" (baseline: ${b.expect}, current: ${c.expect})`);
    if (b.ok === true && c.ok !== true) push('case-regressed', `routing case regressed: "${b.key}" -> ${c.got}, expected ${c.expect}`);
  }
  const curGolden = groupByKey(source.golden.cases);
  for (const b of baseline.cases.golden) {
    const list = curGolden.get(b.key) ?? [];
    const c = list.shift();
    if (!c) { push('case-removed', `golden case removed: "${b.key}"`); curGolden.set(b.key, list); continue; }
    curGolden.set(b.key, list);
    const currentExpectation = { topK: c.topK, mustInclude: c.mustInclude, expectPath: c.expectPath, relevantPaths: c.relevantPaths };
    if (JSON.stringify(currentExpectation) !== JSON.stringify(b.expectation)) {
      push('case-changed', `golden expectation changed for "${b.key}"`);
    }
    if (b.ok === true && c.ok !== true) push('case-regressed', `golden case regressed: "${b.key}"`);
    if (typeof c.recallAtK !== 'number' || c.recallAtK < b.recallAtK - 1e-6) {
      push('case-regressed', `golden case recallAtK regressed: "${b.key}" (${b.recallAtK} -> ${c.recallAtK})`);
    }
    if (typeof c.reciprocalRank !== 'number' || c.reciprocalRank < b.reciprocalRank - 1e-6) {
      push('case-regressed', `golden case MRR regressed: "${b.key}" (${b.reciprocalRank} -> ${c.reciprocalRank})`);
    }
  }
  return { ok: regressions.length === 0, setName, regressions };
}

export function checkBaselines({ root = P.root, report, holdout = false } = {}) {
  const checks = [];
  const goldenBase = loadBaseline(root, 'golden');
  if (goldenBase.error) checks.push({ set: 'golden', file: goldenBase.rel, ok: false, regressions: [{ kind: goldenBase.errorKind ?? 'baseline-missing', message: goldenBase.error }] });
  else {
    const res = compareBaseline(goldenBase.value, report, { setName: 'golden' });
    checks.push({ set: 'golden', file: goldenBase.rel, ok: res.ok, regressions: res.regressions });
  }
  if (holdout && report.holdout && report.holdout.present && !report.holdout.skipped) {
    const holdoutBase = loadBaseline(root, 'holdout');
    if (holdoutBase.error) checks.push({ set: 'holdout', file: holdoutBase.rel, ok: false, regressions: [{ kind: holdoutBase.errorKind ?? 'baseline-missing', message: holdoutBase.error }] });
    else {
      const res = compareBaseline(holdoutBase.value, report, { setName: 'holdout' });
      checks.push({ set: 'holdout', file: holdoutBase.rel, ok: res.ok, regressions: res.regressions });
    }
  }
  const regressions = checks.flatMap((c) => c.regressions.map((r) => ({ set: c.set, ...r })));
  return { ok: checks.every((c) => c.ok), checks, regressions };
}
