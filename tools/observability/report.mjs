// Deterministic health report aggregating monitor, eval, provenance and pillars.
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { P } from '../lib.mjs';
import { sanitizeText } from '../lib/observability.mjs';
import { evaluateBundle, indexPathFor } from './checks.mjs';
import { runMonitor, MONITOR_MAX_AGE_DAYS_DEFAULT } from './monitor.mjs';

function readJsonSoft(path) {
  try {
    if (!existsSync(path)) return { ok: false, value: null };
    const parsed = JSON.parse(readFileSync(path, 'utf8'));
    return { ok: true, value: parsed };
  } catch {
    return { ok: false, value: null };
  }
}

function mdCell(value) {
  return String(value ?? '').replace(/\|/g, '\\|').replace(/\r?\n/g, ' ').trim();
}

function renderHealthMarkdown(report) {
  const lines = [];
  lines.push('# Blood SuperSkill Health Report');
  lines.push('');
  lines.push(`- **Status:** ${report.status}`);
  lines.push(`- **Bundle:** ${report.bundle.name} ${report.bundle.version ?? ''}`.trimEnd());
  lines.push(`- **Blood latest:** ${report.bundle.bloodLatest ?? 'unknown'}`);
  lines.push(`- **Bundle generated:** ${report.bundle.generatedAt ?? 'unknown'}`);
  lines.push('');
  lines.push('## Monitor');
  lines.push('');
  lines.push('| Check | Status | Detail |');
  lines.push('| --- | --- | --- |');
  for (const check of report.monitor.checks) {
    lines.push(`| ${mdCell(check.id)} | ${mdCell(check.status)} | ${mdCell(check.detail)} |`);
  }
  lines.push('');
  lines.push(`**Summary:** ${report.monitor.summary.ok} ok, ${report.monitor.summary.warn} warn, ${report.monitor.summary.fail} fail (max age ${report.monitor.maxAgeDays} days)`);
  lines.push('');
  lines.push('## Eval');
  lines.push('');
  lines.push(`- Passed: ${report.eval.pass}/${report.eval.total}`);
  lines.push(`- Failed: ${report.eval.fail}`);
  lines.push(`- Routing: ${report.eval.routing.pass}/${report.eval.routing.total}`);
  lines.push(`- Golden QA: ${report.eval.golden.pass}/${report.eval.golden.total}`);
  if (report.eval.error) lines.push(`- Error: ${mdCell(report.eval.error)}`);
  if (report.eval.failures.length) {
    lines.push('');
    lines.push('### Failures');
    lines.push('');
    for (const failure of report.eval.failures) lines.push(`- ${mdCell(failure.message)}`);
  }
  lines.push('');
  lines.push('## Provenance');
  lines.push('');
  lines.push(`- Manifest sources: ${report.provenance.manifestSources}`);
  lines.push(`- Locked sources: ${report.provenance.lockedSources}`);
  lines.push(`- Files: ${report.provenance.counts.files}`);
  lines.push(`- Bytes: ${report.provenance.counts.bytes}`);
  lines.push(`- Releases: ${report.provenance.counts.releases}`);
  lines.push(`- Advisories: ${report.provenance.counts.advisories}`);
  lines.push(`- Provenance document: ${report.provenance.provenanceDocument ? 'present' : 'missing'}`);
  lines.push(`- Index: ${report.provenance.index.documents} documents, ${report.provenance.index.sections} sections, ${report.provenance.index.terms} terms, ${report.provenance.index.tokens} tokens`);
  lines.push('');
  lines.push('## Status summary');
  lines.push('');
  lines.push(`- Bundle version: ${report.statusSummary.bundleVersion ?? 'unknown'}`);
  lines.push(`- Blood latest: ${report.statusSummary.bloodLatest ?? 'unknown'}`);
  lines.push(`- Locked sources: ${report.statusSummary.lockedSources}`);
  lines.push(`- Index sections: ${report.statusSummary.indexSections}`);
  lines.push('');
  lines.push('## Pillar coverage');
  lines.push('');
  lines.push('| Pillar | Covered | Command | Evidence |');
  lines.push('| --- | --- | --- | --- |');
  for (const [pillar, info] of Object.entries(report.pillars)) {
    lines.push(`| ${mdCell(pillar)} | ${info.covered ? 'yes' : 'no'} | \`${mdCell(info.command)}\` | ${mdCell(info.evidence)} |`);
  }
  lines.push('');
  lines.push(`**Coverage:** ${report.coverage.covered}/${report.coverage.total} pillars`);
  lines.push('');
  return lines.join('\n');
}

export function runReport({
  root = P.root,
  outDir = null,
  maxAgeDays = MONITOR_MAX_AGE_DAYS_DEFAULT,
  now = () => Date.now(),
} = {}) {
  const rootAbs = resolve(root);
  const manifest = readJsonSoft(join(rootAbs, 'knowledge', 'manifest.json'));
  const lock = readJsonSoft(join(rootAbs, 'shared', 'source-lock.json'));
  const pkg = readJsonSoft(join(rootAbs, 'package.json'));
  const proxyFile = join(rootAbs, 'knowledge', 'PROVENANCE.md');
  let provenanceDocument = false;
  try { provenanceDocument = existsSync(proxyFile) && statSync(proxyFile).isFile() && statSync(proxyFile).size > 0; } catch { provenanceDocument = false; }

  // Staleness is a monitor warning (consistent with `bloodlang monitor`); report status becomes
  // `warn` (exit 0). Hard monitor failures or eval failures produce status `fail` (exit 1).
  const monitor = runMonitor({ root: rootAbs, maxAgeDays, now });

  let evalResult;
  try {
    const evaluated = evaluateBundle({ root: rootAbs });
    evalResult = {
      ok: evaluated.ok,
      pass: evaluated.pass,
      fail: evaluated.fail,
      total: evaluated.total,
      routing: {
        pass: evaluated.routing.pass,
        fail: evaluated.routing.fail,
        total: evaluated.routing.total,
        passRate: evaluated.routing.passRate,
      },
      golden: {
        pass: evaluated.golden.pass,
        fail: evaluated.golden.fail,
        total: evaluated.golden.total,
        passRate: evaluated.golden.passRate,
        recallAtK: evaluated.golden.recallAtK,
        mrr: evaluated.golden.mrr,
      },
      failures: evaluated.failures,
    };
  } catch (e) {
    evalResult = {
      ok: false,
      pass: 0,
      fail: 0,
      total: 0,
      routing: { pass: 0, fail: 0, total: 0 },
      golden: { pass: 0, fail: 0, total: 0 },
      failures: [],
      error: sanitizeText(e?.message ?? e, { maxLength: 240 }),
    };
  }

  const indexFile = indexPathFor(rootAbs);
  const indexValue = readJsonSoft(indexFile);
  const totals = indexValue.value?.totals && typeof indexValue.value.totals === 'object' ? indexValue.value.totals : {};
  const index = {
    documents: Number(totals.documents) || 0,
    sections: Number(totals.sections) || 0,
    terms: Number(totals.terms) || 0,
    tokens: Number(totals.tokens) || 0,
  };
  const counts = manifest.value?.counts && typeof manifest.value.counts === 'object' ? manifest.value.counts : {};
  const lockedSources = lock.value?.sources && typeof lock.value.sources === 'object' && !Array.isArray(lock.value.sources)
    ? Object.keys(lock.value.sources).length
    : 0;
  const manifestSources = Array.isArray(manifest.value?.sources) ? manifest.value.sources.length : 0;
  const bundle = {
    name: pkg.value?.name ?? manifest.value?.bundle ?? 'blood-super-skills',
    version: pkg.value?.version ?? manifest.value?.bundleVersion ?? null,
    bloodLatest: manifest.value?.bloodLatest ?? null,
    generatedAt: manifest.value?.generatedAt ?? null,
  };

  const pillars = {
    monitor: {
      command: 'bloodlang monitor',
      covered: true,
      evidence: `${monitor.summary.total} checks (${monitor.summary.ok} ok, ${monitor.summary.warn} warn, ${monitor.summary.fail} fail)`,
    },
    measure: {
      command: 'bloodlang bench',
      covered: true,
      evidence: 'p50/p95 benchmarks: search, route, index_load, mcp_message with baseline --check',
    },
    trace: {
      command: 'bloodlang trace',
      covered: true,
      evidence: 'append-only JSONL spans + per-run metrics in BLOODLANG_OBSERVABILITY_DIR',
    },
    observe: {
      command: 'bloodlang report',
      covered: true,
      evidence: 'deterministic health.json + health.md aggregation',
    },
    test: {
      command: 'bloodlang eval',
      covered: true,
      evidence: `${evalResult.pass}/${evalResult.total} eval cases pass; pipeline runs monitor,validate,index-check,eval`,
    },
  };
  const covered = Object.values(pillars).filter((p) => p.covered).length;

  let status = 'ok';
  if (!monitor.ok || !evalResult.ok) status = 'fail';
  else if (monitor.status === 'warn') status = 'warn';

  const report = {
    schema: 1,
    kind: 'bloodlang-health-report',
    status,
    bundle,
    monitor,
    eval: evalResult,
    provenance: {
      lockedSources,
      manifestSources,
      provenanceDocument,
      counts: {
        sources: Number(counts.sources) || 0,
        files: Number(counts.files) || 0,
        bytes: Number(counts.bytes) || 0,
        releases: Number(counts.releases) || 0,
        advisories: Number(counts.advisories) || 0,
      },
      index,
    },
    statusSummary: {
      bundleVersion: bundle.version,
      bloodLatest: bundle.bloodLatest,
      lockedSources,
      indexSections: index.sections,
    },
    pillars,
    coverage: { covered, total: Object.keys(pillars).length },
  };

  const targetDir = outDir ? resolve(outDir) : join(rootAbs, 'reports');
  mkdirSync(targetDir, { recursive: true });
  const jsonText = `${JSON.stringify(report, null, 2)}\n`;
  const markdownText = renderHealthMarkdown(report);
  writeFileSync(join(targetDir, 'health.json'), jsonText, 'utf8');
  writeFileSync(join(targetDir, 'health.md'), markdownText, 'utf8');
  return report;
}

export { renderHealthMarkdown };