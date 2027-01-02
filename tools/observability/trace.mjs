// Trace inspection: read append-only JSONL traces + per-run metrics.
import { existsSync, lstatSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { resolveObservabilityDir, TRACES_DIRNAME, METRICS_DIRNAME, round3 } from '../lib/observability.mjs';

export const RUN_ID_RE = /^[A-Za-z0-9][A-Za-z0-9._-]{0,127}$/;

export function isValidRunId(runId) {
  return typeof runId === 'string' && RUN_ID_RE.test(runId);
}

export function isValidSpanRecord(record) {
  if (!record || typeof record !== 'object' || Array.isArray(record)) return false;
  if (record.schema !== 1 || record.type !== 'span') return false;
  if (typeof record.runId !== 'string' || !record.runId) return false;
  if (typeof record.spanId !== 'string' || !record.spanId) return false;
  if (typeof record.name !== 'string' || !record.name) return false;
  if (record.status !== 'ok' && record.status !== 'error') return false;
  if (typeof record.durationMs !== 'number' || !Number.isFinite(record.durationMs) || record.durationMs < 0) return false;
  if (typeof record.startTs !== 'string' || !record.startTs) return false;
  if (typeof record.endTs !== 'string' || !record.endTs) return false;
  if (record.parentId !== null && record.parentId !== undefined && typeof record.parentId !== 'string') return false;
  if (record.attrs !== undefined && (!record.attrs || typeof record.attrs !== 'object' || Array.isArray(record.attrs))) return false;
  if (record.counters !== undefined && (!record.counters || typeof record.counters !== 'object' || Array.isArray(record.counters))) return false;
  return true;
}

function safeLstat(path) {
  try { return lstatSync(path); } catch { return null; }
}

function parseTraceFile(path) {
  let text;
  try { text = readFileSync(path, 'utf8'); } catch { return { spans: [], malformed: 0, missing: true }; }
  const spans = [];
  let malformed = 0;
  for (const rawLine of text.split('\n')) {
    const line = rawLine.trim();
    if (!line) continue;
    try {
      const parsed = JSON.parse(line);
      if (isValidSpanRecord(parsed)) spans.push(parsed);
      else malformed += 1;
    } catch {
      malformed += 1;
    }
  }
  const indexed = spans.map((span, index) => ({ span, index }));
  indexed.sort((a, b) => {
    const ta = String(a.span.startTs ?? '');
    const tb = String(b.span.startTs ?? '');
    if (ta < tb) return -1;
    if (ta > tb) return 1;
    const pa = a.span.parentId ? 1 : 0;
    const pb = b.span.parentId ? 1 : 0;
    if (pa !== pb) return pa - pb;
    return a.index - b.index;
  });
  return { spans: indexed.map((x) => x.span), malformed, missing: false };
}

function readMetricsFile(dir, runId) {
  const path = join(dir, METRICS_DIRNAME, `${runId}.json`);
  try {
    const stats = safeLstat(path);
    if (!stats || stats.isSymbolicLink() || !stats.isFile()) return null;
    const parsed = JSON.parse(readFileSync(path, 'utf8'));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function warningsFor(malformed) {
  return malformed > 0 ? [`skipped ${malformed} malformed line(s)`] : [];
}

function deriveSummary(runId, spans, metrics) {
  const errorCount = spans.filter((s) => s && s.status === 'error').length;
  let startTs = spans.reduce((min, s) => {
    const v = typeof s?.startTs === 'string' ? s.startTs : null;
    if (!v) return min;
    return min === null || v < min ? v : min;
  }, null);
  let endTs = spans.reduce((max, s) => {
    const v = typeof s?.endTs === 'string' ? s.endTs : null;
    if (!v) return max;
    return max === null || v > max ? v : max;
  }, null);
  let durationMs = 0;
  if (startTs && endTs) {
    const delta = Date.parse(endTs) - Date.parse(startTs);
    durationMs = Number.isFinite(delta) ? round3(Math.max(0, delta)) : 0;
  }
  if (metrics) {
    return {
      runId,
      name: typeof metrics.name === 'string' ? metrics.name : 'run',
      service: typeof metrics.service === 'string' ? metrics.service : (spans[0]?.service ?? null),
      parentRunId: metrics.parentRunId ?? spans.find((s) => s.parentRunId)?.parentRunId ?? null,
      status: metrics.status === 'error' || errorCount > 0 ? 'error' : 'ok',
      spanCount: spans.length,
      errorCount,
      startTs: typeof metrics.startedAt === 'string' ? metrics.startedAt : startTs,
      endTs: typeof metrics.endedAt === 'string' ? metrics.endedAt : endTs,
      durationMs: Number.isFinite(Number(metrics.durationMs)) ? round3(Number(metrics.durationMs)) : durationMs,
    };
  }
  return {
    runId,
    name: 'run',
    service: spans[0]?.service ?? null,
    parentRunId: spans.find((s) => s.parentRunId)?.parentRunId ?? null,
    status: errorCount > 0 ? 'error' : 'ok',
    spanCount: spans.length,
    errorCount,
    startTs,
    endTs,
    durationMs,
  };
}

function collectRuns(dir, exclude = []) {
  const excludeSet = new Set(exclude);
  const tracesDir = join(dir, TRACES_DIRNAME);
  if (!existsSync(tracesDir)) return [];
  let names;
  try { names = readdirSync(tracesDir); } catch { return []; }
  const collected = [];
  for (const name of names) {
    if (!name.endsWith('.jsonl') || name.startsWith('.')) continue;
    const runId = name.slice(0, -'.jsonl'.length);
    if (!isValidRunId(runId) || excludeSet.has(runId)) continue;
    const path = join(tracesDir, name);
    const stats = safeLstat(path);
    if (!stats || stats.isSymbolicLink() || !stats.isFile()) continue;
    const parsed = parseTraceFile(path);
    if (parsed.missing) continue;
    if (!parsed.spans.length && parsed.malformed === 0) continue;
    const metrics = readMetricsFile(dir, runId);
    collected.push({
      ...deriveSummary(runId, parsed.spans, metrics),
      malformedLines: parsed.malformed,
      mtimeMs: stats.mtimeMs,
    });
  }
  collected.sort((a, b) => {
    const sa = String(a.startTs ?? '');
    const sb = String(b.startTs ?? '');
    if (sa < sb) return -1;
    if (sa > sb) return 1;
    if (a.mtimeMs !== b.mtimeMs) return a.mtimeMs - b.mtimeMs;
    return a.runId < b.runId ? -1 : a.runId > b.runId ? 1 : 0;
  });
  return collected;
}

function publicRunSummary(entry) {
  return {
    runId: entry.runId,
    name: entry.name,
    service: entry.service,
    parentRunId: entry.parentRunId,
    status: entry.status,
    spanCount: entry.spanCount,
    errorCount: entry.errorCount,
    malformedLines: entry.malformedLines || 0,
    warnings: warningsFor(entry.malformedLines || 0),
    startTs: entry.startTs,
    endTs: entry.endTs,
    durationMs: entry.durationMs,
  };
}

export function listTraceRuns({ dir = resolveObservabilityDir(), exclude = [] } = {}) {
  return collectRuns(dir, exclude).map(publicRunSummary);
}

export function lastTraceRun({ dir = resolveObservabilityDir(), exclude = [] } = {}) {
  const entries = collectRuns(dir, exclude);
  if (!entries.length) return null;
  let best = entries[0];
  const key = (e) => [String(e.endTs ?? e.startTs ?? ''), e.mtimeMs, e.runId];
  for (const entry of entries.slice(1)) {
    const a = key(entry);
    const b = key(best);
    let cmp = 0;
    for (let i = 0; i < a.length; i++) {
      if (a[i] < b[i]) { cmp = -1; break; }
      if (a[i] > b[i]) { cmp = 1; break; }
    }
    if (cmp > 0) best = entry;
  }
  return publicRunSummary(best);
}

export function readTraceRun(runId, { dir = resolveObservabilityDir() } = {}) {
  if (!isValidRunId(runId)) return null;
  const path = join(dir, TRACES_DIRNAME, `${runId}.jsonl`);
  const stats = safeLstat(path);
  if (!stats || stats.isSymbolicLink() || !stats.isFile()) return null;
  const parsed = parseTraceFile(path);
  if (parsed.missing) return null;
  if (!parsed.spans.length && parsed.malformed === 0) return null;
  const metrics = readMetricsFile(dir, runId);
  const summary = deriveSummary(runId, parsed.spans, metrics);
  const out = {
    ...summary,
    malformedLines: parsed.malformed,
    warnings: warningsFor(parsed.malformed),
    spans: parsed.spans,
  };
  if (metrics) out.metrics = metrics;
  return out;
}