#!/usr/bin/env node
// bloodlang — universal CLI for the Blood SuperSkill knowledge bundle.
// Zero dependencies beyond Node >=20. Also launches the MCP stdio server.
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, resolve, isAbsolute } from 'node:path';
import { P, readJson } from './lib.mjs';
import { loadIndex, search, SCOPE_NAMES } from '../mcp/search.mjs';
import { buildIndex } from '../mcp/build-index.mjs';
import { runIngest } from './ingest.mjs';
import { routeTask, serve } from '../mcp/server.mjs';
import { createObservability, redactArgv, resolveObservabilityDir, sanitizeText } from './lib/observability.mjs';
import { validateBundle, checkIndex, evaluateBundle } from './observability/checks.mjs';
import { runMonitor, MONITOR_MAX_AGE_DAYS_DEFAULT } from './observability/monitor.mjs';
import { runBench, DEFAULT_BENCH_OPTIONS } from './observability/bench.mjs';
import { listTraceRuns, lastTraceRun, readTraceRun, isValidRunId } from './observability/trace.mjs';
import { runReport } from './observability/report.mjs';
import { runPipeline, DEFAULT_PIPELINE_STEPS, listSteps } from './observability/pipeline.mjs';

const args = process.argv.slice(2);
const cmd = args[0] ?? 'help';
const rest = args.slice(1);
const KNOWN_COMMANDS = new Set([
  'status', 'search', 'guide', 'read', 'route', 'index', 'sync', 'validate', 'eval',
  'monitor', 'bench', 'trace', 'report', 'pipeline', 'mcp', 'help', '--help', '-h',
]);
const traceCmd = KNOWN_COMMANDS.has(cmd) ? cmd : 'unknown';

// Best-effort command tracing: never writes to stdout/stderr and never throws.
const obs = createObservability({ service: 'bloodlang-cli' });
let cliRun = null;
let cliStartMs = 0;
try {
  cliRun = obs.startRun({ name: `cli.${traceCmd}` });
  cliStartMs = cliRun.startMs;
  const startSpan = cliRun.startSpan('command.start', { attrs: { command: traceCmd, args: redactArgv(rest) } });
  startSpan.end({ durationMs: 0, status: 'ok' });
} catch { cliRun = null; }
if (cliRun) {
  process.on('exit', (code) => {
    try {
      const exitCode = typeof code === 'number' ? code : (process.exitCode ?? 0);
      const endSpan = cliRun.startSpan('command.end', { attrs: { command: traceCmd } });
      endSpan.end({
        durationMs: Math.max(0, obs.now() - cliStartMs),
        status: exitCode === 0 ? 'ok' : 'error',
        counters: { exitCode },
      });
      cliRun.end({ status: exitCode === 0 ? 'ok' : 'error', counters: { exitCode } });
    } catch { /* never break CLI */ }
  });
}

function flag(name, fallback) {
  const i = rest.indexOf(`--${name}`);
  if (i < 0) return fallback;
  const v = rest[i + 1];
  return v && !v.startsWith('--') ? v : true;
}
function positional() {
  return rest.filter((a, i) => !a.startsWith('--') && (i === 0 || !rest[i - 1]?.startsWith('--')));
}

function parseOptions({ booleans = [], values = [] } = {}) {
  const boolSet = new Set(booleans);
  const valSet = new Set(values);
  const flags = {};
  const vals = {};
  const pos = [];
  for (let i = 0; i < rest.length; i++) {
    const tok = rest[i];
    if (!tok.startsWith('--')) { pos.push(tok); continue; }
    const eq = tok.indexOf('=');
    const name = eq >= 0 ? tok.slice(2, eq) : tok.slice(2);
    if (boolSet.has(name)) {
      if (eq >= 0) return { error: `flag --${name} does not take a value` };
      flags[name] = true;
    } else if (valSet.has(name)) {
      let val;
      if (eq >= 0) val = tok.slice(eq + 1);
      else {
        val = rest[i + 1];
        if (val === undefined || val.startsWith('--')) return { error: `flag --${name} requires a value` };
        i++;
      }
      if (val === '') return { error: `flag --${name} requires a value` };
      vals[name] = val;
    } else {
      return { error: `unknown flag: --${name}` };
    }
  }
  return { flags, vals, pos };
}

function usageError(message) {
  console.error(message);
  process.exit(2);
}

function rootFromOptions(vals) {
  if (!vals.root) return P.root;
  const root = resolve(vals.root);
  if (!existsSync(root) || !statSync(root).isDirectory()) usageError(`root not found: ${vals.root}`);
  return root;
}

function help() {
  console.log(`bloodlang — BloodLang SuperSkill knowledge CLI

Usage:
  bloodlang status                         Bundle version, Blood release, counts
  bloodlang search <query...> [--scope s] [--limit n]
  bloodlang guide [topic]                  Official blood guide card (or list)
  bloodlang read <root-relative-path>      Read a bundled document
  bloodlang route <task description...>    Deterministic skill router
  bloodlang index [--check]                Build BM25 index (or verify it is fresh)
  bloodlang sync                           Fetch + verify upstream, rebuild index (CI)
  bloodlang validate                       Check bundle, skills, routing and index freshness
  bloodlang eval                           Run routing + golden-QA evals
  bloodlang monitor [--json] [--fail-on-stale] [--max-age-days N]
                                           Health checks: bundle, lock, skills, routing, guides, index, freshness
  bloodlang bench [--json] [--runs N] [--warmup N] [--write-baseline] [--check]
                                           Measure p50/p95 latency and check anti-regression baseline
  bloodlang trace [runId|--last] [--list] [--json]
                                           Inspect JSONL traces from the observability directory
  bloodlang report [--json] [--out <dir>]  Deterministic health report (health.json + health.md; fail exits 1, warn exits 0)
  bloodlang pipeline [--steps a,b,c] [--json]
                                           Ordered fail-fast pipeline (default: monitor,validate,index-check,eval)
  bloodlang mcp                            Start MCP stdio server (JSON-RPC)

Scopes: ${SCOPE_NAMES.join(', ')}
Env: BLOODLANG_INDEX overrides the index path. BLOODLANG_OBSERVABILITY_DIR overrides the trace/metrics directory.
Test option: monitor, bench, report and pipeline accept --root <dir> to inspect a fixture bundle.`);
}

function cmdStatus() {
  const pkg = readJson(join(P.root, 'package.json'));
  const manifest = readJson(P.manifest);
  const lock = readJson(P.lock);
  let totals = null;
  try { totals = loadIndex().totals; } catch { /* no index */ }
  console.log(JSON.stringify({
    skill: pkg.name, version: pkg.version,
    bloodLatest: manifest.bloodLatest, generatedAt: manifest.generatedAt,
    knowledge: manifest.counts, index: totals,
    lockedSources: Object.keys(lock.sources ?? {}).length,
  }, null, 2));
}

function cmdSearch() {
  const query = positional().join(' ').trim();
  if (!query) { console.error('query required'); process.exit(2); }
  const scope = String(flag('scope', 'all'));
  const limit = Number(flag('limit', 8));
  if (!SCOPE_NAMES.includes(scope)) { console.error(`bad scope: ${scope}; valid: ${SCOPE_NAMES.join(', ')}`); process.exit(2); }
  const results = search(query, { scope, limit: Number.isFinite(limit) ? limit : 8 });
  if (flag('json', false)) { console.log(JSON.stringify(results, null, 2)); return; }
  if (!results.length) { console.log('No results. Try bloodlang guide list or bloodlang status.'); return; }
  for (const r of results) {
    console.log(`\n■ ${r.path}  § ${r.section}  (${r.score})`);
    console.log(`  ${r.snippet}`);
  }
}

function cmdGuide() {
  const topic = positional()[0] ?? 'list';
  const topics = readJson(join(P.root, 'shared', 'guide-topics.json')).topics;
  if (topic === 'list') {
    for (const [id, title] of topics) console.log(`${id.padEnd(13)} ${title}`);
    return;
  }
  const found = topics.find(([id]) => id === topic);
  if (!found) { console.error(`unknown topic: ${topic}`); process.exit(2); }
  const file = join(P.upstream, 'blood-core', 'docs', 'guide', `${found[0]}.md`);
  process.stdout.write(readFileSync(file, 'utf8'));
}

function cmdRead() {
  const p = positional()[0];
  if (!p) { console.error('path required'); process.exit(2); }
  const abs = isAbsolute(p) ? p : resolve(P.root, p);
  const root = P.root;
  if (!abs.startsWith(root + '/') && abs !== root) { console.error('path escapes root'); process.exit(2); }
  if (!existsSync(abs) || !statSync(abs).isFile()) { console.error(`not found: ${p}`); process.exit(2); }
  let text = readFileSync(abs, 'utf8');
  const max = Number(flag('max-chars', 0));
  if (max > 0 && text.length > max) text = `${text.slice(0, max)}\n…[truncated]`;
  process.stdout.write(text);
}

function cmdRoute() {
  const task = positional().join(' ').trim();
  if (!task) { console.error('task required'); process.exit(2); }
  console.log(JSON.stringify(routeTask(task), null, 2));
}

function cmdIndex(checkOnly) {
  if (checkOnly) {
    const result = checkIndex({ root: P.root });
    if (!result.ok) { console.error(result.error); process.exit(1); }
    console.log(`index fresh: ${result.sections} sections`);
    return;
  }
  const idx = buildIndex();
  console.log(`index built: ${idx.totals.documents} docs, ${idx.totals.sections} sections, ${idx.totals.terms} terms`);
}

function validate() {
  const result = validateBundle({ root: P.root });
  console.log(`validated ${result.skillCount} skills, ${result.sourceCount} sources, ${result.fileCount} files`);
  if (result.errors.length) {
    console.error('\nVALIDATION FAILED:\n- ' + result.errors.join('\n- '));
    process.exit(1);
  }
  console.log('VALIDATION OK');
}

function runEval() {
  const summary = evaluateBundle({ root: P.root });
  for (const failure of summary.failures) console.log(failure.message);
  console.log(`eval: ${summary.pass} passed, ${summary.fail} failed`);
  process.exit(summary.fail ? 1 : 0);
}

function cmdMonitor() {
  const o = parseOptions({ booleans: ['json', 'fail-on-stale'], values: ['max-age-days', 'root'] });
  if (o.error) usageError(o.error);
  if (o.pos.length) usageError(`unexpected argument: ${o.pos[0]}`);
  let maxAgeDays = MONITOR_MAX_AGE_DAYS_DEFAULT;
  if (o.vals['max-age-days'] !== undefined) {
    const raw = o.vals['max-age-days'];
    if (!/^\d+(?:\.\d+)?$/.test(raw)) usageError(`invalid --max-age-days: ${raw}`);
    maxAgeDays = Number(raw);
  }
  const root = rootFromOptions(o.vals);
  let result;
  try {
    result = runMonitor({ root, maxAgeDays, failOnStale: Boolean(o.flags['fail-on-stale']) });
  } catch (e) {
    console.error(`bloodlang: ${e.message}`);
    process.exit(1);
  }
  if (o.flags.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    for (const check of result.checks) console.log(`[${check.status}] ${check.id}: ${check.detail}`);
    console.log(`monitor: ${result.summary.ok}/${result.summary.total} ok, ${result.summary.warn} warn, ${result.summary.fail} fail -> ${result.status}`);
  }
  process.exit(result.ok ? 0 : 1);
}

async function cmdBench() {
  const o = parseOptions({ booleans: ['json', 'write-baseline', 'check'], values: ['runs', 'warmup', 'baseline', 'root'] });
  if (o.error) usageError(o.error);
  if (o.pos.length) usageError(`unexpected argument: ${o.pos[0]}`);
  let runs = DEFAULT_BENCH_OPTIONS.runs;
  let warmup = DEFAULT_BENCH_OPTIONS.warmup;
  if (o.vals.runs !== undefined) {
    if (!/^\d+$/.test(o.vals.runs)) usageError(`invalid --runs: ${o.vals.runs}`);
    runs = Number(o.vals.runs);
    if (runs < 1 || runs > 10000) usageError(`invalid --runs: ${o.vals.runs}`);
  }
  if (o.vals.warmup !== undefined) {
    if (!/^\d+$/.test(o.vals.warmup)) usageError(`invalid --warmup: ${o.vals.warmup}`);
    warmup = Number(o.vals.warmup);
    if (warmup > 10000) usageError(`invalid --warmup: ${o.vals.warmup}`);
  }
  const root = rootFromOptions(o.vals);
  let result;
  try {
    result = await runBench({
      root,
      runs,
      warmup,
      writeBaseline: Boolean(o.flags['write-baseline']),
      check: Boolean(o.flags.check),
      baselinePath: o.vals.baseline ?? null,
    });
  } catch (e) {
    console.error(`bloodlang: ${e.message}`);
    process.exit(1);
  }
  if (o.flags.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    for (const name of Object.keys(result.benchmarks)) {
      const b = result.benchmarks[name];
      console.log(`${name.padEnd(12)} p50=${b.p50Ms}ms p95=${b.p95Ms}ms min=${b.minMs}ms max=${b.maxMs}ms (n=${b.samples})`);
    }
    if (result.written) console.log(`baseline written: ${result.written.file}`);
    if (result.baseline) {
      if (result.baseline.ok) console.log(`bench check OK against ${result.baseline.file}`);
      else {
        if (result.baseline.error) console.error(`bench check failed (${result.baseline.file}): ${result.baseline.error}`);
        for (const f of result.baseline.failures ?? []) console.error(`  - ${f}`);
        if (!result.baseline.error) console.error(`bench check FAILED against ${result.baseline.file}`);
      }
    } else {
      console.log('bench OK');
    }
  }
  process.exit(result.ok ? 0 : 1);
}

function cmdTrace() {
  const o = parseOptions({ booleans: ['json', 'list', 'last'], values: [] });
  if (o.error) usageError(o.error);
  if (o.pos.length > 1) usageError('trace accepts at most one runId');
  if (o.flags.list && (o.pos.length || o.flags.last)) usageError('--list cannot be combined with a runId or --last');
  if (o.flags.last && o.pos.length) usageError('--last cannot be combined with a runId');
  const dir = resolveObservabilityDir(process.env);
  const exclude = cliRun ? [cliRun.runId] : [];
  if (o.flags.list) {
    const runs = listTraceRuns({ dir, exclude });
    if (o.flags.json) { console.log(JSON.stringify(runs, null, 2)); return; }
    if (!runs.length) { console.log('no traces'); return; }
    for (const run of runs) {
      const malformed = run.malformedLines ? ` malformed=${run.malformedLines}` : '';
      console.log(`${run.runId}  ${run.status}  spans=${run.spanCount}  ${run.durationMs}ms  ${run.name}${malformed}`);
      if (run.malformedLines) console.error(`warning: ${run.malformedLines} malformed line(s) skipped in trace ${run.runId}`);
    }
    return;
  }
  let runId = o.pos[0] ?? null;
  if (runId && !isValidRunId(runId)) usageError(`invalid runId: ${runId}`);
  if (!runId) {
    const last = lastTraceRun({ dir, exclude });
    if (!last) { console.error('no traces found'); process.exit(1); }
    runId = last.runId;
  }
  const trace = readTraceRun(runId, { dir });
  if (!trace) { console.error(`trace not found: ${runId}`); process.exit(1); }
  if (o.flags.json) { console.log(JSON.stringify(trace, null, 2)); return; }
  console.log(`run ${trace.runId} (${trace.name}, ${trace.service ?? 'unknown'}) status=${trace.status} spans=${trace.spanCount} duration=${trace.durationMs}ms`);
  if (trace.parentRunId) console.log(`parentRunId: ${trace.parentRunId}`);
  for (const warning of trace.warnings ?? []) console.error(`warning: ${warning}`);
  for (const span of trace.spans) {
    const indent = span.parentId ? '  ' : '';
    const parent = span.parentId ? ` parent=${span.parentId}` : '';
    console.log(`${indent}- ${span.name} [${span.status}] ${span.durationMs}ms span=${span.spanId}${parent}`);
  }
}

function cmdReport() {
  const o = parseOptions({ booleans: ['json'], values: ['out', 'root'] });
  if (o.error) usageError(o.error);
  if (o.pos.length) usageError(`unexpected argument: ${o.pos[0]}`);
  const root = rootFromOptions(o.vals);
  const outDir = o.vals.out ? resolve(o.vals.out) : join(root, 'reports');
  let report;
  try {
    report = runReport({ root, outDir });
  } catch (e) {
    console.error(`bloodlang: ${e.message}`);
    process.exit(1);
  }
  if (o.flags.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(`report: ${report.status}`);
    console.log(`wrote health.json + health.md -> ${outDir}`);
  }
  process.exit(report.status === 'fail' ? 1 : 0);
}

async function cmdPipeline() {
  const o = parseOptions({ booleans: ['json'], values: ['steps', 'root'] });
  if (o.error) usageError(o.error);
  if (o.pos.length) usageError(`unexpected argument: ${o.pos[0]}`);
  let steps = DEFAULT_PIPELINE_STEPS;
  if (o.vals.steps !== undefined) {
    steps = o.vals.steps.split(',').map((s) => s.trim()).filter(Boolean);
    if (!steps.length) usageError('--steps requires at least one step');
  }
  const available = listSteps();
  const unknown = steps.filter((s) => !available.includes(s));
  if (unknown.length) {
    usageError(`unknown step${unknown.length > 1 ? 's' : ''}: ${unknown.join(', ')}; available: ${available.join(', ')}`);
  }
  const root = rootFromOptions(o.vals);
  let result;
  try {
    result = await runPipeline({ steps, root, env: process.env });
  } catch (e) {
    console.error(`bloodlang: ${e.message}`);
    process.exit(1);
  }
  if (o.flags.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    for (const step of result.steps) console.log(`[${step.status}] ${step.name} (${step.durationMs}ms) run=${step.runId}`);
    for (const name of result.skipped) console.log(`[skipped] ${name}`);
    console.log(`pipeline: ${result.status} (${result.summary.ok}/${result.summary.total} ok, ${result.summary.skipped} skipped)`);
    for (const step of result.steps) {
      if (step.errors) console.error(`\n${step.name} errors:\n- ${step.errors.join('\n- ')}`);
    }
  }
  process.exit(result.ok ? 0 : 1);
}

async function main() {
  switch (cmd) {
    case 'status': cmdStatus(); break;
    case 'search': cmdSearch(); break;
    case 'guide': cmdGuide(); break;
    case 'read': cmdRead(); break;
    case 'route': cmdRoute(); break;
    case 'index': cmdIndex(rest.includes('--check')); break;
    case 'sync': await runIngest(); buildIndex(); break;
    case 'validate': validate(); break;
    case 'eval': runEval(); break;
    case 'monitor': cmdMonitor(); break;
    case 'bench': await cmdBench(); break;
    case 'trace': cmdTrace(); break;
    case 'report': cmdReport(); break;
    case 'pipeline': await cmdPipeline(); break;
    case 'mcp': await serve(); break;
    case 'help': case '--help': case '-h': help(); break;
    default: console.error(`unknown command: ${sanitizeText(cmd, { maxLength: 120 })}\n`); help(); process.exit(2);
  }
}
main().catch((e) => { console.error('bloodlang:', e.message); process.exit(1); });