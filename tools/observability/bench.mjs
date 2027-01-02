// Benchmark harness: p50/p95 latencies + contention-tolerant anti-regression budgets.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { performance } from 'node:perf_hooks';
import { P } from '../lib.mjs';
import { loadIndex, search } from '../../mcp/search.mjs';
import { handleMessage, routeTask } from '../../mcp/server.mjs';
import { indexPathFor } from './checks.mjs';

export const BENCH_SCHEMA = 1;
export const BENCH_BASELINE_REL = 'shared/bench-baseline.json';
export const DEFAULT_BENCH_OPTIONS = { runs: 5, warmup: 2 };
export const DEFAULT_CHECK_ATTEMPTS = 3;
export const BENCH_NAMES = ['search', 'route', 'index_load', 'mcp_message'];
export const BENCH_POLICY = {
  search: { batch: 10, p50Factor: 8, p95Factor: 8, minP50Ms: 15, minP95Ms: 30 },
  route: { batch: 50, p50Factor: 8, p95Factor: 8, minP50Ms: 2, minP95Ms: 5 },
  index_load: { batch: 1, p50Factor: 8, p95Factor: 8, minP50Ms: 0, minP95Ms: 0 },
  mcp_message: { batch: 1, p50Factor: 8, p95Factor: 8, minP50Ms: 0, minP95Ms: 0 },
};

const round3 = (n) => Math.round(Number(n) * 1000) / 1000;
const round1Up = (n) => Math.ceil(Number(n) * 10) / 10;

export function percentile(samples, p) {
  const sorted = samples.filter((n) => Number.isFinite(n)).sort((a, b) => a - b);
  if (!sorted.length) return 0;
  const rank = Math.ceil((p / 100) * sorted.length);
  const idx = Math.min(sorted.length - 1, Math.max(0, rank - 1));
  return sorted[idx];
}

export function summarizeSamples(samples) {
  const clean = samples.filter((n) => Number.isFinite(n)).map((n) => Math.max(0, n));
  const n = clean.length;
  if (!n) return { samples: 0, p50Ms: 0, p95Ms: 0, minMs: 0, maxMs: 0, meanMs: 0 };
  const total = clean.reduce((a, b) => a + b, 0);
  return {
    samples: n,
    p50Ms: round3(percentile(clean, 50)),
    p95Ms: round3(percentile(clean, 95)),
    minMs: round3(Math.min(...clean)),
    maxMs: round3(Math.max(...clean)),
    meanMs: round3(total / n),
  };
}

function displayPath(path, root) {
  const rel = relative(resolve(root), resolve(path));
  if (rel && !rel.startsWith('..') && !rel.startsWith('/')) return rel.split('\\').join('/');
  return basename(path);
}

export function buildBaseline(benchmarks, workload = DEFAULT_BENCH_OPTIONS) {
  const entries = {};
  for (const name of BENCH_NAMES) {
    const stats = benchmarks[name];
    if (!stats) continue;
    const policy = BENCH_POLICY[name];
    const p50 = Number(stats.p50Ms) || 0;
    const p95 = Number(stats.p95Ms) || 0;
    entries[name] = {
      referenceP50Ms: round3(p50),
      referenceP95Ms: round3(p95),
      budgetP50Ms: round1Up(Math.max(p50 * policy.p50Factor, policy.minP50Ms)),
      budgetP95Ms: round1Up(Math.max(p95 * policy.p95Factor, policy.minP95Ms)),
    };
  }
  return {
    schema: BENCH_SCHEMA,
    policy: {
      checkAttempts: DEFAULT_CHECK_ATTEMPTS,
      benchmarks: BENCH_POLICY,
    },
    note: 'Per-benchmark anti-regression budgets: budget = max(reference * factor, noise floor). index_load and mcp_message use 8x reference; fast microbenchmarks use 8x with load-noise floors (search 15ms p50 / 30ms p95, route 2ms p50 / 5ms p95) and batched measurements (search x10, route x50) to average scheduler preemption. --check retries up to 3 attempts taking the best p95 per benchmark. Catches >8x regressions for index_load/mcp_message and 50x-class route / 20x-class search regressions above their floors; no timestamps or host data.',
    workload: { runs: workload.runs, warmup: workload.warmup },
    benchmarks: entries,
  };
}

/** Merge measurement attempts, keeping the lowest-p95 (then lowest-p50) sample summary per benchmark. */
export function mergeBestBenchmarks(attempts) {
  const merged = {};
  for (const name of BENCH_NAMES) {
    let best = null;
    for (const attempt of attempts) {
      const stats = attempt?.[name];
      if (!stats) continue;
      if (!best || stats.p95Ms < best.p95Ms || (stats.p95Ms === best.p95Ms && stats.p50Ms < best.p50Ms)) best = stats;
    }
    if (best) merged[name] = best;
  }
  return merged;
}

export function checkBaseline(benchmarks, baseline, { root = P.root, baselinePath = join(root, BENCH_BASELINE_REL) } = {}) {
  const file = displayPath(baselinePath, root);
  if (!baseline || typeof baseline !== 'object' || Array.isArray(baseline)) {
    return { file, ok: false, error: 'baseline missing or unreadable', failures: [] };
  }
  if (!baseline.benchmarks || typeof baseline.benchmarks !== 'object' || Array.isArray(baseline.benchmarks)) {
    return { file, ok: false, error: 'baseline has no benchmarks object', failures: [] };
  }
  const failures = [];
  const checked = {};
  for (const name of BENCH_NAMES) {
    const stats = benchmarks[name];
    const entry = baseline.benchmarks[name];
    if (!stats) {
      failures.push(`${name}: missing measurement`);
      checked[name] = { ok: false, error: 'missing measurement' };
      continue;
    }
    if (!entry || typeof entry !== 'object') {
      failures.push(`${name}: missing from baseline`);
      checked[name] = { ok: false, error: 'missing from baseline' };
      continue;
    }
    const budgetP50 = Number(entry.budgetP50Ms);
    const budgetP95 = Number(entry.budgetP95Ms);
    if (!Number.isFinite(budgetP50) || budgetP50 < 0 || !Number.isFinite(budgetP95) || budgetP95 < 0) {
      failures.push(`${name}: invalid budget in baseline`);
      checked[name] = { ok: false, error: 'invalid budget in baseline' };
      continue;
    }
    const item = {
      p50Ms: stats.p50Ms,
      budgetP50Ms: budgetP50,
      p95Ms: stats.p95Ms,
      budgetP95Ms: budgetP95,
      ok: true,
    };
    if (stats.p50Ms > budgetP50) {
      item.ok = false;
      failures.push(`${name}: p50 ${stats.p50Ms}ms > budget ${budgetP50}ms`);
    }
    if (stats.p95Ms > budgetP95) {
      item.ok = false;
      failures.push(`${name}: p95 ${stats.p95Ms}ms > budget ${budgetP95}ms`);
    }
    checked[name] = item;
  }
  return { file, ok: failures.length === 0, failures, checked };
}

function readBaselineFile(path) {
  try {
    if (!existsSync(path)) return { ok: false, error: 'baseline missing' };
    return { ok: true, value: JSON.parse(readFileSync(path, 'utf8')) };
  } catch (e) {
    return { ok: false, error: e instanceof SyntaxError ? 'invalid baseline JSON' : `baseline unreadable: ${e?.code ?? 'error'}` };
  }
}

async function measureOnce(spec, names, runValue, warmupValue) {
  const benchmarks = {};
  for (const name of names) {
    const def = spec[name];
    const batch = Math.max(1, Number(def.batch) || 1);
    const runBatch = async () => {
      for (let j = 0; j < batch; j++) await def.fn();
    };
    for (let i = 0; i < warmupValue; i++) await runBatch();
    const samples = [];
    for (let i = 0; i < runValue; i++) {
      const start = performance.now();
      await runBatch();
      samples.push((performance.now() - start) / batch);
    }
    benchmarks[name] = summarizeSamples(samples);
  }
  return benchmarks;
}

export async function runBench({
  root = P.root,
  runs = DEFAULT_BENCH_OPTIONS.runs,
  warmup = DEFAULT_BENCH_OPTIONS.warmup,
  writeBaseline = false,
  check = false,
  baselinePath = null,
  checkAttempts = DEFAULT_CHECK_ATTEMPTS,
} = {}) {
  const runValue = Number(runs);
  const warmupValue = Number(warmup);
  const attemptsValue = Number(checkAttempts);
  if (!Number.isInteger(runValue) || runValue < 1 || runValue > 10000) throw new RangeError('runs must be an integer between 1 and 10000');
  if (!Number.isInteger(warmupValue) || warmupValue < 0 || warmupValue > 10000) throw new RangeError('warmup must be an integer between 0 and 10000');
  if (!Number.isInteger(attemptsValue) || attemptsValue < 1 || attemptsValue > 10) throw new RangeError('checkAttempts must be an integer between 1 and 10');

  const rootAbs = resolve(root);
  const idxPath = indexPathFor(rootAbs);
  const loadedIndex = loadIndex(idxPath);
  const mcpMessage = { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'bloodlang_status', arguments: {} } };

  const benchmarksSpec = {
    search: { batch: BENCH_POLICY.search.batch, fn: () => { search('ownership view clone to_owned', { scope: 'guide', limit: 8, index: loadedIndex }); } },
    route: { batch: BENCH_POLICY.route.batch, fn: () => { routeTask('make a film in bloodshot'); } },
    index_load: { batch: 1, fn: () => { loadIndex(idxPath); } },
    mcp_message: { batch: 1, fn: async () => { await handleMessage(mcpMessage, { trace: false }); } },
  };

  let benchmarks = await measureOnce(benchmarksSpec, BENCH_NAMES, runValue, warmupValue);
  const resolvedBaselinePath = baselinePath ? resolve(baselinePath) : join(rootAbs, BENCH_BASELINE_REL);
  const workload = { runs: runValue, warmup: warmupValue };
  let written = null;
  let baselineResult = null;
  let attemptsUsed = 1;

  if (writeBaseline) {
    const baseline = buildBaseline(benchmarks, workload);
    mkdirSync(dirname(resolvedBaselinePath), { recursive: true });
    writeFileSync(resolvedBaselinePath, `${JSON.stringify(baseline, null, 2)}\n`, 'utf8');
    written = { file: displayPath(resolvedBaselinePath, rootAbs), benchmarks: Object.keys(baseline.benchmarks) };
    if (check) baselineResult = { ...checkBaseline(benchmarks, baseline, { root: rootAbs, baselinePath: resolvedBaselinePath }), attempts: 1 };
  } else if (check) {
    const read = readBaselineFile(resolvedBaselinePath);
    if (!read.ok) {
      baselineResult = { file: displayPath(resolvedBaselinePath, rootAbs), ok: false, error: read.error, failures: [] };
    } else {
      let checked = checkBaseline(benchmarks, read.value, { root: rootAbs, baselinePath: resolvedBaselinePath });
      while (!checked.ok && attemptsUsed < attemptsValue) {
        const next = await measureOnce(benchmarksSpec, BENCH_NAMES, runValue, warmupValue);
        benchmarks = mergeBestBenchmarks([benchmarks, next]);
        attemptsUsed += 1;
        checked = checkBaseline(benchmarks, read.value, { root: rootAbs, baselinePath: resolvedBaselinePath });
      }
      baselineResult = { ...checked, attempts: attemptsUsed };
    }
  }

  const ok = baselineResult ? baselineResult.ok : true;
  const result = {
    schema: BENCH_SCHEMA,
    ok,
    workload,
    benchmarks,
  };
  if (written) result.written = written;
  if (baselineResult) result.baseline = baselineResult;
  return result;
}