// Deterministic benchmark harness: p50/p95 latencies + anti-regression budgets.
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
export const BENCH_NAMES = ['search', 'route', 'index_load', 'mcp_message'];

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
    const p50 = Number(stats.p50Ms) || 0;
    const p95 = Number(stats.p95Ms) || 0;
    entries[name] = {
      referenceP50Ms: round3(p50),
      referenceP95Ms: round3(p95),
      budgetP50Ms: round1Up(Math.max(p50 * 5, p50 + 30)),
      budgetP95Ms: round1Up(Math.max(p95 * 5, p95 + 50)),
    };
  }
  return {
    schema: BENCH_SCHEMA,
    note: 'Anti-regression budgets for `bloodlang bench --check` (5x reference with minimum slack: +30ms p50, +50ms p95). Timings are machine-dependent; no timestamps or host data.',
    workload: { runs: workload.runs, warmup: workload.warmup },
    benchmarks: entries,
  };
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

export async function runBench({
  root = P.root,
  runs = DEFAULT_BENCH_OPTIONS.runs,
  warmup = DEFAULT_BENCH_OPTIONS.warmup,
  writeBaseline = false,
  check = false,
  baselinePath = null,
} = {}) {
  const runValue = Number(runs);
  const warmupValue = Number(warmup);
  if (!Number.isInteger(runValue) || runValue < 1 || runValue > 10000) throw new RangeError('runs must be an integer between 1 and 10000');
  if (!Number.isInteger(warmupValue) || warmupValue < 0 || warmupValue > 10000) throw new RangeError('warmup must be an integer between 0 and 10000');

  const rootAbs = resolve(root);
  const idxPath = indexPathFor(rootAbs);
  const loadedIndex = loadIndex(idxPath);
  const mcpMessage = { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'bloodlang_status', arguments: {} } };

  const benchmarksSpec = {
    search: () => { search('ownership view clone to_owned', { scope: 'guide', limit: 8, index: loadedIndex }); },
    route: () => { routeTask('make a film in bloodshot'); },
    index_load: () => { loadIndex(idxPath); },
    mcp_message: async () => { await handleMessage(mcpMessage, { trace: false }); },
  };

  const benchmarks = {};
  for (const name of BENCH_NAMES) {
    const fn = benchmarksSpec[name];
    for (let i = 0; i < warmupValue; i++) await fn();
    const samples = [];
    for (let i = 0; i < runValue; i++) {
      const start = performance.now();
      await fn();
      samples.push(performance.now() - start);
    }
    benchmarks[name] = summarizeSamples(samples);
  }

  const resolvedBaselinePath = baselinePath ? resolve(baselinePath) : join(rootAbs, BENCH_BASELINE_REL);
  const workload = { runs: runValue, warmup: warmupValue };
  let written = null;
  let baselineResult = null;

  if (writeBaseline) {
    const baseline = buildBaseline(benchmarks, workload);
    mkdirSync(dirname(resolvedBaselinePath), { recursive: true });
    writeFileSync(resolvedBaselinePath, `${JSON.stringify(baseline, null, 2)}\n`, 'utf8');
    written = { file: displayPath(resolvedBaselinePath, rootAbs), benchmarks: Object.keys(baseline.benchmarks) };
    if (check) baselineResult = checkBaseline(benchmarks, baseline, { root: rootAbs, baselinePath: resolvedBaselinePath });
  } else if (check) {
    const read = readBaselineFile(resolvedBaselinePath);
    if (!read.ok) {
      baselineResult = { file: displayPath(resolvedBaselinePath, rootAbs), ok: false, error: read.error, failures: [] };
    } else {
      baselineResult = checkBaseline(benchmarks, read.value, { root: rootAbs, baselinePath: resolvedBaselinePath });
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