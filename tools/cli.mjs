#!/usr/bin/env node
// bloodlang — universal CLI for the Blood SuperSkill knowledge bundle.
// Zero dependencies beyond Node >=20. Also launches the MCP stdio server.
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { homedir } from 'node:os';
import { P, readJson, resolveReadPath, BundlePathError, walk, parseFrontmatter } from './lib.mjs';
import { loadIndex, search, SCOPE_NAMES } from '../mcp/search.mjs';
import { buildIndex } from '../mcp/build-index.mjs';
import { runIngest } from './ingest.mjs';
import { routeTask, serve, TOOLS, GUIDE_TOPIC_RE, GUIDE_TOPIC_MAX } from '../mcp/server.mjs';
import { createObservability, redactArgv, resolveObservabilityDir, sanitizeText } from './lib/observability.mjs';
import { validateBundle, checkIndex } from './observability/checks.mjs';
import { evaluateCases, buildBaseline, writeBaseline, checkBaselines, BASELINE_FILES } from './evals.mjs';
import { runMonitor, MONITOR_MAX_AGE_DAYS_DEFAULT } from './observability/monitor.mjs';
import { runBench, DEFAULT_BENCH_OPTIONS } from './observability/bench.mjs';
import { listTraceRuns, lastTraceRun, readTraceRun, isValidRunId } from './observability/trace.mjs';
import { runReport } from './observability/report.mjs';
import { runPipeline, DEFAULT_PIPELINE_STEPS, listSteps } from './observability/pipeline.mjs';
import { verifyProvenance } from './provenance.mjs';
import { scanBundle } from './scan.mjs';
import { healScanAllowlist } from './sync-heal.mjs';
import { stripJsonc } from './register-mcp.mjs';

const args = process.argv.slice(2);
const cmd = args[0] ?? 'help';
const rest = args.slice(1);
const KNOWN_COMMANDS = new Set([
  'status', 'search', 'guide', 'read', 'route', 'index', 'sync', 'validate', 'verify', 'scan', 'eval',
  'monitor', 'bench', 'trace', 'report', 'pipeline', 'doctor', 'mcp', 'help', '--help', '-h',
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

function parseOptions({ booleans = [], values = [] } = {}) {
  const boolSet = new Set(booleans);
  const valSet = new Set(values);
  const flags = {};
  const vals = {};
  const pos = [];
  for (let i = 0; i < rest.length; i++) {
    const tok = rest[i];
    if (tok === '--') { pos.push(...rest.slice(i + 1)); break; }
    if (!tok.startsWith('--')) {
      if (tok.startsWith('-') && tok !== '-') return { error: `unknown flag: ${tok}` };
      pos.push(tok);
      continue;
    }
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
  bloodlang search <query...> [--scope s] [--limit n] [--json]
                                           BM25 search (query 1..2000 chars, limit 1..50)
  bloodlang guide [topic]                  Official blood guide card (or list; slug <=64 chars)
  bloodlang read <root-relative-path> [--max-chars n]
                                           Read an allowlisted bundled document: skills/, knowledge/upstream/,
                                           knowledge/community/, knowledge/PROVENANCE.md or guide/<topic>
                                           (CLI max-chars 1..60000; MCP 500..60000; truncation notice is additive)
  bloodlang route <task description...>    Deterministic skill router (task <=2000 chars)
  bloodlang index [--check]                Build BM25 index (or verify it is fresh)
  bloodlang sync                           Fetch + verify upstream, self-heal scan allowlist, rebuild index (CI; accepts no flags)
  bloodlang validate                       Check bundle, skills, routing, provenance and index freshness
  bloodlang verify [--json] [--source id]  Verify every locked upstream file SHA-1 and lock coherence
  bloodlang scan [--json] [--strict]       Scan untrusted knowledge for injection/secrets/exec (strict fails unresolved/stale allowlist)
  bloodlang eval [--json] [--check] [--accept --note "..."] [--override --reason "..."] [--holdout]
                                           Run routing + golden-QA evals; --check fails on baseline regression
  bloodlang monitor [--json] [--fail-on-stale] [--max-age-days N]
                                           Health checks: bundle, lock, skills, routing, guides, index, freshness
  bloodlang bench [--json] [--runs N] [--warmup N] [--write-baseline] [--check]
                                           Measure p50/p95 latency and check anti-regression baseline
  bloodlang trace [runId|--last] [--list] [--json]
                                           Inspect JSONL traces from the observability directory
  bloodlang report [--json] [--out <dir>]  Deterministic health report (health.json + health.md; fail exits 1, warn exits 0)
  bloodlang pipeline [--steps a,b,c] [--json]
                                           Ordered fail-fast pipeline (default: monitor,validate,index-check,eval)
  bloodlang doctor [--json] [--root <dir>] Diagnose Node >=20, bundle, index, provenance, docs submodules,
                                           HOME harness MCP configs and MCP tool surface (deterministic JSON)
  bloodlang mcp                            Start MCP stdio server (JSON-RPC; accepts no flags)

Scopes: ${SCOPE_NAMES.join(', ')}
Env: BLOODLANG_INDEX overrides the index path. BLOODLANG_OBSERVABILITY_DIR overrides the trace/metrics directory.
Eval flags: --json, --check (compare against evals/baseline*.json), --accept --note "..." (write
evals/baseline.json; refuses failing cases; add --holdout to also write evals/baseline-holdout.json),
--override --reason "..." (documented exception for --check), --holdout (include evals/holdout.json
when present; skipped with a note when absent).
Option parsing: -- ends flag parsing (remaining tokens are positional); unknown -x/--x flags exit 2.
help/--help/-h accept no arguments or flags; sync and mcp accept no flags or positional arguments.
Test option: monitor, bench, report, pipeline, eval, verify, scan and doctor accept --root <dir> to inspect a fixture bundle.`);
}

function cmdStatus() {
  const o = parseOptions({ booleans: [], values: [] });
  if (o.error) usageError(o.error);
  if (o.pos.length) usageError(`unexpected argument: ${o.pos[0]}`);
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
  const o = parseOptions({ booleans: ['json'], values: ['scope', 'limit'] });
  if (o.error) usageError(o.error);
  const query = o.pos.join(' ').trim();
  if (!query) { console.error('query required'); process.exit(2); }
  if (query.length > 2000) usageError('query too long (max 2000 chars)');
  const scope = o.vals.scope ?? 'all';
  if (!SCOPE_NAMES.includes(scope)) usageError(`bad scope: ${scope}; valid: ${SCOPE_NAMES.join(', ')}`);
  let limit = 8;
  if (o.vals.limit !== undefined) {
    if (!/^\d+$/.test(o.vals.limit)) usageError(`invalid --limit: ${o.vals.limit}`);
    limit = Number(o.vals.limit);
    if (limit < 1 || limit > 50) usageError(`invalid --limit: ${o.vals.limit} (must be 1..50)`);
  }
  const results = search(query, { scope, limit });
  if (o.flags.json) { console.log(JSON.stringify(results, null, 2)); return; }
  if (!results.length) { console.log('No results. Try bloodlang guide list or bloodlang status.'); return; }
  for (const r of results) {
    console.log(`\n■ ${r.path}  § ${r.section}  (${r.score})`);
    console.log(`  ${r.snippet}`);
  }
}

function cmdGuide() {
  const o = parseOptions({ booleans: [], values: [] });
  if (o.error) usageError(o.error);
  if (o.pos.length > 1) usageError('guide accepts at most one topic');
  const rawTopic = o.pos[0] ?? 'list';
  if (rawTopic.length > GUIDE_TOPIC_MAX) usageError(`invalid topic: too long (max ${GUIDE_TOPIC_MAX} chars)`);
  const topic = rawTopic.trim().toLowerCase();
  if (!GUIDE_TOPIC_RE.test(topic)) usageError(`invalid topic: use lowercase letters, digits and hyphens (max ${GUIDE_TOPIC_MAX} chars)`);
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
  const o = parseOptions({ booleans: [], values: ['max-chars'] });
  if (o.error) usageError(o.error);
  if (o.pos.length === 0) { console.error('path required'); process.exit(2); }
  if (o.pos.length > 1) usageError(`unexpected argument: ${o.pos[1]}`);
  const p = o.pos[0];
  let max = 0;
  if (o.vals['max-chars'] !== undefined) {
    if (!/^\d+$/.test(o.vals['max-chars'])) usageError(`invalid --max-chars: ${o.vals['max-chars']}`);
    max = Number(o.vals['max-chars']);
    if (max < 1 || max > 60000) usageError(`invalid --max-chars: ${o.vals['max-chars']} (must be 1..60000)`);
  }
  let abs;
  try { abs = resolveReadPath(P.root, p); }
  catch (e) {
    if (e instanceof BundlePathError) {
      console.error(e.kind === 'not-found' ? `not found: ${p}` : e.message);
      process.exit(2);
    }
    throw e;
  }
  let text = readFileSync(abs, 'utf8');
  if (max > 0 && text.length > max) text = `${text.slice(0, max)}\n…[truncated]`;
  process.stdout.write(text);
}

function cmdRoute() {
  const o = parseOptions({ booleans: [], values: [] });
  if (o.error) usageError(o.error);
  const task = o.pos.join(' ').trim();
  if (!task) { console.error('task required'); process.exit(2); }
  if (task.length > 2000) usageError('task too long (max 2000 chars)');
  console.log(JSON.stringify(routeTask(task), null, 2));
}

function cmdIndex() {
  const o = parseOptions({ booleans: ['check'], values: [] });
  if (o.error) usageError(o.error);
  if (o.pos.length) usageError(`unexpected argument: ${o.pos[0]}`);
  if (o.flags.check) {
    const result = checkIndex({ root: P.root });
    if (!result.ok) { console.error(result.error); process.exit(1); }
    console.log(`index fresh: ${result.sections} sections`);
    return;
  }
  const idx = buildIndex();
  console.log(`index built: ${idx.totals.documents} docs, ${idx.totals.sections} sections, ${idx.totals.terms} terms`);
}

function validate() {
  const o = parseOptions({ booleans: [], values: [] });
  if (o.error) usageError(o.error);
  if (o.pos.length) usageError(`unexpected argument: ${o.pos[0]}`);
  const result = validateBundle({ root: P.root });
  console.log(`validated ${result.skillCount} skills, ${result.sourceCount} sources, ${result.fileCount} files`);
  if (result.errors.length) {
    console.error('\nVALIDATION FAILED:\n- ' + result.errors.join('\n- '));
    process.exit(1);
  }
  console.log('VALIDATION OK');
}

function cmdVerify() {
  const o = parseOptions({ booleans: ['json'], values: ['source', 'root'] });
  if (o.error) usageError(o.error);
  if (o.pos.length) usageError(`unexpected argument: ${o.pos[0]}`);
  const root = rootFromOptions(o.vals);
  const report = verifyProvenance({ root, source: o.vals.source ?? null });
  if (o.flags.json) {
    console.log(JSON.stringify(report, null, 2));
  } else if (report.ok) {
    console.log(`verified ${report.summary.sources} sources, ${report.summary.filesVerified}/${report.summary.filesLocked} files, ${report.summary.bytesVerified} bytes`);
  } else {
    console.error(`verify failed (${report.errors.length} error${report.errors.length === 1 ? '' : 's'}):`);
    for (const error of report.errors) console.error(`- ${error}`);
  }
  process.exit(report.ok ? 0 : 1);
}

function cmdScan() {
  const o = parseOptions({ booleans: ['json', 'strict'], values: ['root'] });
  if (o.error) usageError(o.error);
  if (o.pos.length) usageError(`unexpected argument: ${o.pos[0]}`);
  const root = rootFromOptions(o.vals);
  const report = scanBundle({ root, strict: Boolean(o.flags.strict) });
  if (o.flags.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    for (const finding of report.findings) {
      const state = finding.allowed ? 'allowed' : 'unresolved';
      console.log(`[${state}] ${finding.path}:${finding.line} ${finding.rule} — ${finding.excerpt}`);
    }
    for (const stale of report.allowlist.stale) {
      console.log(`[stale-allowlist] ${stale.path} ${stale.rule} (${stale.staleReason})`);
    }
    for (const error of report.errors) console.error(`scan error: ${error}`);
    const s = report.summary;
    console.log(`scan: ${s.files} files, ${s.findings} findings (${s.allowed} allowed, ${s.unresolved} unresolved), ${s.staleAllowlist} stale allowlist, ${s.invalidAllowlist} invalid -> ${report.ok ? 'OK' : 'FAILED'}`);
  }
  process.exit(report.ok ? 0 : 1);
}

function printEvalHuman(out, report) {
  for (const failure of report.failures) console.log(failure.message);
  console.log(`eval: ${report.passed} passed, ${report.failed} failed`);
  console.log(`routing: ${report.routing.passed}/${report.routing.total} passRate=${report.routing.passRate}`);
  console.log(`golden: ${report.golden.passed}/${report.golden.total} passRate=${report.golden.passRate} recall@k=${report.golden.recallAtK} mrr=${report.golden.mrr}`);
  if (report.holdout) {
    if (!report.holdout.present) console.log(`holdout: skipped (${report.holdout.reason})`);
    else console.log(`holdout: ${report.holdout.passed}/${report.holdout.total} passed, ${report.holdout.failed} failed`);
  }
  if (out.accept) console.log(`baseline accepted: ${out.accept.files.join(', ')} (note: ${out.accept.note})`);
  if (out.check) {
    if (out.check.ok) console.log('baseline check: OK');
    else if (out.check.status === 'override') console.error(`baseline check: OVERRIDDEN (${out.check.overrideReason})`);
    else {
      console.error('baseline check: FAILED');
      if (out.override?.rejected) console.error(`baseline check: override rejected: ${out.override.error}`);
      for (const r of out.check.regressions) console.error(`  - [${r.set}/${r.kind}] ${r.message}`);
    }
  }
}

function exitWithJson(value, exitCode = 0) {
  // Flush JSON before exiting: process.exit() can truncate stdout when piped (>64 KiB).
  process.stdout.write(`${JSON.stringify(value, null, 2)}\n`, () => process.exit(exitCode));
}

function cmdEval() {
  const o = parseOptions({
    booleans: ['json', 'check', 'accept', 'override', 'holdout'],
    values: ['note', 'reason', 'root'],
  });
  if (o.error) usageError(o.error);
  if (o.pos.length) usageError(`unexpected argument: ${o.pos[0]}`);
  if (o.flags.accept && o.flags.check) usageError('--accept cannot be combined with --check');
  if (o.flags.accept && o.flags.override) usageError('--accept cannot be combined with --override');
  if (o.vals.note !== undefined && !o.flags.accept) usageError('--note requires --accept');
  if (o.flags.accept && o.vals.note === undefined) usageError('--accept requires --note "..."');
  if (o.flags.override && !o.flags.check) usageError('--override requires --check');
  if (o.flags.override && o.vals.reason === undefined) usageError('--override requires --reason "..."');
  if (o.vals.reason !== undefined && !o.flags.override) usageError('--reason requires --override');
  if (o.flags.accept) {
    const note = String(o.vals.note).trim();
    if (!note) usageError('--accept requires a non-empty --note');
    if (note.length > 500) usageError('--note too long (max 500 chars)');
  }
  if (o.flags.override) {
    const reason = String(o.vals.reason).trim();
    if (reason.length < 4) usageError('--override requires a meaningful --reason (min 4 chars)');
    if (reason.length > 500) usageError('--reason too long (max 500 chars)');
  }
  const root = rootFromOptions(o.vals);
  let report;
  try { report = evaluateCases({ root, holdout: Boolean(o.flags.holdout) }); }
  catch (e) { console.error(`bloodlang: ${e.message}`); process.exit(1); }
  const out = { ...report };
  let exitCode = report.ok ? 0 : 1;
  let acceptBlocked = false;
  if (o.flags.accept) {
    if (!report.ok) {
      acceptBlocked = true;
      out.accept = { ok: false, error: 'cannot accept baseline with failing eval cases' };
      exitCode = 1;
      if (!o.flags.json) {
        for (const failure of report.failures) console.log(failure.message);
        console.error('cannot accept baseline with failing eval cases');
      }
    } else {
      const note = String(o.vals.note).trim();
      const files = [];
      try {
        writeBaseline(root, 'golden', buildBaseline(report, { setName: 'golden', note }));
        files.push(BASELINE_FILES.golden);
        if (o.flags.holdout && report.holdout?.present && !report.holdout.skipped) {
          writeBaseline(root, 'holdout', buildBaseline(report, { setName: 'holdout', note }));
          files.push(BASELINE_FILES.holdout);
        }
      } catch (e) { console.error(`bloodlang: ${e.message}`); process.exit(2); }
      out.accept = { ok: true, note, files };
      exitCode = 0;
    }
  } else if (o.flags.check) {
    const check = checkBaselines({ root, report, holdout: Boolean(o.flags.holdout) });
    const reason = o.flags.override ? String(o.vals.reason).trim() : null;
    const OVERRIDABLE_KINDS = new Set(['metric-regression', 'case-removed', 'case-changed', 'case-regressed', 'metric-missing']);
    let override = null;
    let overrideRejected = null;
    if (!check.ok && o.flags.override) {
      const blocked = check.regressions.filter((r) => !OVERRIDABLE_KINDS.has(r.kind));
      if (blocked.length) {
        const kinds = [...new Set(blocked.map((r) => `${r.set ?? 'baseline'}:${r.kind}`))];
        overrideRejected = `--override cannot mask ${kinds.join(', ')}; fix or regenerate the baseline first`;
      } else {
        override = { active: true, reason, regressions: check.regressions };
      }
    }
    if (override) out.override = override;
    if (overrideRejected) {
      out.override = { active: false, rejected: true, reason, error: overrideRejected, regressions: check.regressions };
    }
    if (!report.ok) exitCode = 1;
    else if (!check.ok && !override) exitCode = 1;
    else exitCode = 0;
    out.check = {
      ok: check.ok,
      status: check.ok ? 'ok' : (override ? 'override' : 'failed'),
      checks: check.checks,
      regressions: check.regressions,
      ...(override ? { overrideReason: override.reason } : {}),
      ...(overrideRejected ? { overrideRejected } : {}),
    };
  }
  if (o.flags.json) {
    exitWithJson(out, exitCode);
    return;
  }
  if (acceptBlocked) process.exit(exitCode);
  printEvalHuman(out, report);
  process.exit(exitCode);
}

function detectJsonHarness(file, getRegistered) {
  if (!existsSync(file)) return { present: false, registered: false };
  try {
    const cleaned = stripJsonc(readFileSync(file, 'utf8'));
    const cfg = JSON.parse(cleaned.trim() ? cleaned : '{}');
    return { present: true, registered: Boolean(getRegistered(cfg)) };
  } catch {
    return { present: true, registered: false };
  }
}

function detectTextHarness(file, getRegistered) {
  if (!existsSync(file)) return { present: false, registered: false };
  try {
    const text = readFileSync(file, 'utf8');
    return { present: true, registered: Boolean(getRegistered(text)) };
  } catch {
    return { present: true, registered: false };
  }
}

function submoduleInfo(root, name) {
  const dir = join(root, 'docs', name);
  return {
    present: existsSync(dir),
    initialized: existsSync(join(dir, '.git')) && existsSync(join(dir, 'README.md')),
  };
}

export function runDoctor({ root = P.root, env = process.env } = {}) {
  const nodeMajor = Number(process.versions.node.split('.')[0]);
  const node = { ok: Number.isInteger(nodeMajor) && nodeMajor >= 20, version: process.versions.node, required: '>=20', major: nodeMajor };

  let bundle;
  try {
    const manifest = readJson(join(root, 'knowledge', 'manifest.json'));
    const pkg = readJson(join(root, 'package.json'));
    const lock = readJson(join(root, 'shared', 'source-lock.json'));
    const skillsDir = join(root, 'skills');
    const problems = [];
    const skillFiles = existsSync(skillsDir) ? walk(skillsDir).filter((f) => f.endsWith('SKILL.md')) : [];
    if (skillFiles.length < 6) problems.push(`expected >=6 SKILL.md, found ${skillFiles.length}`);
    for (const f of skillFiles) {
      const dirName = f.split('/').slice(-2, -1)[0];
      const rel = f.startsWith(`${root}/`) ? f.slice(root.length + 1) : f.split('/').slice(-2).join('/');
      let text;
      try { text = readFileSync(f, 'utf8'); } catch { problems.push(`${rel}: unreadable`); continue; }
      const meta = parseFrontmatter(text);
      if (!meta.name) { problems.push(`${rel}: missing frontmatter name`); continue; }
      if (meta.name !== dirName) problems.push(`${rel}: name "${meta.name}" != dir "${dirName}"`);
      if (!meta.description || meta.description.replace(/[>\-\s]/g, '').length < 60) problems.push(`${rel}: description too short`);
    }
    const lockSources = lock && typeof lock.sources === 'object' && lock.sources !== null ? Object.keys(lock.sources).length : 0;
    if (typeof manifest.bloodLatest !== 'string') problems.push('manifest bloodLatest missing');
    if (lockSources <= 0) problems.push('locked sources missing');
    const ok = problems.length === 0;
    bundle = {
      ok,
      version: typeof pkg.version === 'string' ? pkg.version : null,
      bloodLatest: typeof manifest.bloodLatest === 'string' ? manifest.bloodLatest : null,
      skills: skillFiles.length,
      sources: lockSources,
      counts: manifest.counts ?? null,
      error: ok ? null : problems.join('; '),
    };
  } catch (e) {
    bundle = { ok: false, version: null, bloodLatest: null, skills: 0, sources: 0, counts: null, error: e.message };
  }

  let provenance;
  try {
    const report = verifyProvenance({ root });
    provenance = {
      ok: report.ok,
      sources: report.summary.sources,
      sourcesOk: report.summary.sourcesOk,
      filesVerified: report.summary.filesVerified,
      filesLocked: report.summary.filesLocked,
      bytesVerified: report.summary.bytesVerified,
      errorCount: report.errors.length,
      error: report.ok ? null : `${report.errors.length} provenance error(s)`,
    };
  } catch (e) {
    provenance = { ok: false, sources: 0, sourcesOk: 0, filesVerified: 0, filesLocked: 0, bytesVerified: 0, errorCount: 1, error: e.message };
  }

  let index;
  try {
    const result = checkIndex({ root });
    index = {
      ok: result.ok,
      sections: result.sections ?? null,
      freshSections: result.freshSections ?? result.sections ?? null,
      error: result.error ?? null,
    };
  } catch (e) {
    index = { ok: false, sections: null, freshSections: null, error: e.message };
  }

  const home = env.HOME || homedir();
  const xdgConfig = env.XDG_CONFIG_HOME || join(home, '.config');
  const opencode = detectJsonHarness(join(xdgConfig, 'opencode', 'opencode.json'), (cfg) => cfg?.mcp?.servers?.bloodlang);
  const claude = detectJsonHarness(join(home, '.claude.json'), (cfg) => cfg?.mcpServers?.bloodlang);
  const codex = detectTextHarness(join(home, '.codex', 'config.toml'), (text) => /^\s*\[mcp_servers\.bloodlang\]\s*$/m.test(text));
  const cursor = detectJsonHarness(join(home, '.cursor', 'mcp.json'), (cfg) => cfg?.mcpServers?.bloodlang);
  const harnesses = {
    opencode: { config: '~/.config/opencode/opencode.json', ...opencode },
    claude: { config: '~/.claude.json', ...claude },
    codex: { config: '~/.codex/config.toml', ...codex },
    cursor: { config: '~/.cursor/mcp.json', ...cursor },
  };
  const docs = { public: submoduleInfo(root, 'public'), internal: submoduleInfo(root, 'internal') };
  const toolNames = TOOLS.map((tool) => tool.name);
  const mcp = { ok: toolNames.length === 5, toolCount: toolNames.length, tools: toolNames };
  const ok = node.ok && bundle.ok && provenance.ok && index.ok && mcp.ok;
  return {
    schema: 1,
    kind: 'bloodlang-doctor-report',
    ok,
    node,
    bundle,
    index,
    provenance,
    docs,
    harnesses,
    mcp,
  };
}

function cmdDoctor() {
  const o = parseOptions({ booleans: ['json'], values: ['root'] });
  if (o.error) usageError(o.error);
  if (o.pos.length) usageError(`unexpected argument: ${o.pos[0]}`);
  const root = rootFromOptions(o.vals);
  const report = runDoctor({ root });
  if (o.flags.json) {
    exitWithJson(report, report.ok ? 0 : 1);
    return;
  }
  console.log(`node: ${report.node.ok ? 'ok' : 'FAIL'} ${report.node.version} (requires ${report.node.required})`);
  console.log(`bundle: ${report.bundle.ok ? 'ok' : 'FAIL'} version=${report.bundle.version ?? '?'} blood=${report.bundle.bloodLatest ?? '?'} skills=${report.bundle.skills} sources=${report.bundle.sources}${report.bundle.error ? ` (${report.bundle.error})` : ''}`);
  console.log(`index: ${report.index.ok ? 'ok' : 'FAIL'} sections=${report.index.sections ?? '?'}${report.index.error ? ` (${report.index.error})` : ''}`);
  console.log(`provenance: ${report.provenance.ok ? 'ok' : 'FAIL'} sources=${report.provenance.sources} files=${report.provenance.filesVerified}/${report.provenance.filesLocked} bytes=${report.provenance.bytesVerified}${report.provenance.error ? ` (${report.provenance.error})` : ''}`);
  console.log(`docs: public=${report.docs.public.initialized ? 'initialized' : (report.docs.public.present ? 'present' : 'missing')} internal=${report.docs.internal.initialized ? 'initialized' : (report.docs.internal.present ? 'present' : 'missing')}`);
  for (const [id, info] of Object.entries(report.harnesses)) {
    console.log(`harness ${id}: ${info.config} present=${info.present ? 'yes' : 'no'} registered=${info.registered ? 'yes' : 'no'}`);
  }
  console.log(`mcp: ${report.mcp.ok ? 'ok' : 'FAIL'} tools=${report.mcp.toolCount} (${report.mcp.tools.join(', ')})`);
  console.log(`doctor: ${report.ok ? 'OK' : 'FAILED'}`);
  process.exit(report.ok ? 0 : 1);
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

function rejectFlagsAndArgs() {
  const o = parseOptions({ booleans: [], values: [] });
  if (o.error) usageError(o.error);
  if (o.pos.length) usageError(`unexpected argument: ${o.pos[0]}`);
  return o;
}

async function main() {
  switch (cmd) {
    case 'status': cmdStatus(); break;
    case 'search': cmdSearch(); break;
    case 'guide': cmdGuide(); break;
    case 'read': cmdRead(); break;
    case 'route': cmdRoute(); break;
    case 'index': cmdIndex(); break;
    case 'sync': {
      rejectFlagsAndArgs();
      await runIngest();
      const heal = healScanAllowlist();
      if (heal.repinned.length || heal.removed.length || heal.unresolved.length) {
        console.log(`[sync-heal] ${heal.repinned.length} repinned, ${heal.removed.length} removed, ${heal.unresolved.length} unresolved`);
      }
      buildIndex();
      if (heal.unresolved.length) {
        throw new Error(`sync-heal left ${heal.unresolved.length} unresolved scan finding(s) without allowlist coverage; review with 'bloodlang scan --strict' before committing`);
      }
      break;
    }
    case 'validate': validate(); break;
    case 'verify': cmdVerify(); break;
    case 'scan': cmdScan(); break;
    case 'eval': cmdEval(); break;
    case 'monitor': cmdMonitor(); break;
    case 'bench': await cmdBench(); break;
    case 'trace': cmdTrace(); break;
    case 'report': cmdReport(); break;
    case 'pipeline': await cmdPipeline(); break;
    case 'doctor': cmdDoctor(); break;
    case 'mcp': rejectFlagsAndArgs(); await serve(); break;
    case 'help': case '--help': case '-h': rejectFlagsAndArgs(); help(); break;
    default: console.error(`unknown command: ${sanitizeText(cmd, { maxLength: 120 })}\n`); help(); process.exit(2);
  }
}
main().catch((e) => { console.error('bloodlang:', e.message); process.exit(1); });