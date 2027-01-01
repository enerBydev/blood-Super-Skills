// Ordered fail-fast pipeline with an extensible step registry and traced child runs.
import { resolve } from 'node:path';
import { P } from '../lib.mjs';
import { createObservability, sanitizeAttrs, sanitizeError, sanitizeCounters } from '../lib/observability.mjs';
import { validateBundle, checkIndex, evaluateBundle } from './checks.mjs';
import { runMonitor } from './monitor.mjs';

export const DEFAULT_PIPELINE_STEPS = ['monitor', 'validate', 'index-check', 'eval'];
export const STEP_NAME_RE = /^[a-z0-9][a-z0-9_-]{0,63}$/i;

const STEP_REGISTRY = new Map();

export function registerStep(name, handler) {
  if (typeof name !== 'string' || !STEP_NAME_RE.test(name)) throw new TypeError('invalid step name');
  if (typeof handler !== 'function') throw new TypeError('step handler must be a function');
  STEP_REGISTRY.set(name, handler);
  return handler;
}

export function unregisterStep(name) {
  return STEP_REGISTRY.delete(name);
}

export function listSteps() {
  return [...STEP_REGISTRY.keys()];
}

function normalizeStepResult(raw) {
  let ok;
  let summary = {};
  let errors = [];
  let counters = {};
  if (raw === false) ok = false;
  else if (raw === true || raw === undefined || raw === null) ok = true;
  else if (typeof raw === 'object') {
    ok = raw.ok === undefined ? true : Boolean(raw.ok);
    summary = raw.summary && typeof raw.summary === 'object' && !Array.isArray(raw.summary) ? raw.summary : {};
    counters = raw.counters && typeof raw.counters === 'object' && !Array.isArray(raw.counters) ? raw.counters : {};
    if (Array.isArray(raw.errors)) errors = raw.errors;
    else if (raw.error !== undefined && raw.error !== null) errors = [raw.error];
  } else ok = Boolean(raw);
  return { ok, summary, errors, counters };
}

registerStep('monitor', ({ root }) => {
  const result = runMonitor({ root });
  const errors = result.checks
    .filter((c) => c.status === 'fail' || (c.ok === false && c.status !== 'warn'))
    .map((c) => `${c.id}: ${c.detail}`);
  if (!result.ok && result.status === 'warn') {
    for (const c of result.checks) if (c.status === 'warn') errors.push(`${c.id}: ${c.detail}`);
  }
  return {
    ok: result.ok,
    summary: {
      status: result.status,
      checks: result.checks.length,
      ok: result.summary.ok,
      warn: result.summary.warn,
      fail: result.summary.fail,
    },
    errors,
    counters: { checks: result.checks.length, fail: result.summary.fail },
  };
});

registerStep('validate', ({ root }) => {
  const result = validateBundle({ root });
  return {
    ok: result.ok,
    summary: {
      skills: result.skillCount,
      sources: result.sourceCount,
      files: result.fileCount,
      errors: result.errors.length,
    },
    errors: result.errors,
    counters: { errors: result.errors.length },
  };
});

registerStep('index-check', ({ root }) => {
  const result = checkIndex({ root });
  return {
    ok: result.ok,
    summary: { sections: result.sections, freshSections: result.freshSections, fresh: result.ok },
    errors: result.error ? [result.error] : [],
    counters: { sections: result.sections },
  };
});

registerStep('eval', ({ root }) => {
  const result = evaluateBundle({ root });
  return {
    ok: result.ok,
    summary: {
      pass: result.pass,
      fail: result.fail,
      total: result.total,
      routing: {
        pass: result.routing.pass,
        fail: result.routing.fail,
        total: result.routing.total,
        passRate: result.routing.passRate,
      },
      golden: {
        pass: result.golden.pass,
        fail: result.golden.fail,
        total: result.golden.total,
        passRate: result.golden.passRate,
        recallAtK: result.golden.recallAtK,
        mrr: result.golden.mrr,
      },
    },
    errors: result.failures.map((f) => f.message),
    counters: { pass: result.pass, fail: result.fail },
  };
});

export async function runPipeline({
  steps = DEFAULT_PIPELINE_STEPS,
  root = P.root,
  env = process.env,
  now = () => Date.now(),
  id = undefined,
  obs = null,
  extraSteps = null,
} = {}) {
  const requested = (Array.isArray(steps) ? steps : String(steps ?? '').split(','))
    .map((s) => String(s).trim())
    .filter(Boolean);
  if (!requested.length) throw new RangeError('pipeline requires at least one step');

  const registry = new Map(STEP_REGISTRY);
  if (extraSteps && typeof extraSteps === 'object') {
    for (const [name, handler] of Object.entries(extraSteps)) {
      if (typeof handler !== 'function') throw new TypeError(`step handler for ${name} must be a function`);
      registry.set(name, handler);
    }
  }
  const unknown = requested.filter((name) => !registry.has(name));
  if (unknown.length) {
    throw new RangeError(`unknown step${unknown.length > 1 ? 's' : ''}: ${unknown.join(', ')}; available: ${[...registry.keys()].join(', ')}`);
  }

  const rootAbs = resolve(root);
  const observability = obs ?? createObservability({ env, now, ...(id ? { id } : {}), service: 'bloodlang-pipeline' });
  const pipelineRun = observability.startRun({ name: 'pipeline' });
  const pipelineSpan = pipelineRun.startSpan('pipeline', { attrs: { steps: requested.join(',') } });

  const stepResults = [];
  const skipped = [];
  let okSteps = 0;
  let failedSteps = 0;

  for (let i = 0; i < requested.length; i++) {
    const name = requested[i];
    const handler = registry.get(name);
    const stepSpan = pipelineRun.startSpan('pipeline.step', {
      parentId: pipelineSpan.spanId,
      attrs: { step: name },
    });
    const childRun = observability.startRun({
      name: `step.${name}`,
      parentRunId: pipelineRun.runId,
      parentSpanId: stepSpan.spanId,
    });
    const childSpan = childRun.startSpan(`step.${name}`, { attrs: { step: name } });

    let raw;
    let thrown = null;
    try {
      raw = await Promise.resolve(handler({
        root: rootAbs,
        run: childRun,
        span: childSpan,
        obs: observability,
      }));
    } catch (e) {
      thrown = e;
      raw = { ok: false, errors: [e] };
    }
    const normalized = normalizeStepResult(raw);
    const ok = !thrown && normalized.ok;
    const errors = normalized.errors.slice(0, 50).map((e) => sanitizeError(e));
    const summary = sanitizeAttrs(normalized.summary);
    const safeCounters = sanitizeCounters(normalized.counters);
    const errorForSpan = ok ? undefined : (errors[0] ?? 'step failed');

    const childRecord = childSpan.end({
      status: ok ? 'ok' : 'error',
      error: errorForSpan,
      counters: { ok: ok ? 1 : 0, ...safeCounters },
    });
    childRun.end({
      status: ok ? 'ok' : 'error',
      counters: { ok: ok ? 1 : 0, ...safeCounters },
    });
    const stepRecord = stepSpan.end({
      status: ok ? 'ok' : 'error',
      error: errorForSpan,
      durationMs: childRecord.durationMs,
      attrs: { step: name, childRunId: childRun.runId },
      counters: { ok: ok ? 1 : 0, ...safeCounters },
    });

    const entry = {
      name,
      status: ok ? 'ok' : 'error',
      ok,
      durationMs: stepRecord.durationMs,
      runId: childRun.runId,
      parentRunId: pipelineRun.runId,
      summary,
    };
    if (errors.length) entry.errors = errors;
    stepResults.push(entry);

    if (ok) {
      okSteps += 1;
    } else {
      failedSteps += 1;
      skipped.push(...requested.slice(i + 1));
      break;
    }
  }

  const pipelineOk = failedSteps === 0 && stepResults.length === requested.length;
  pipelineSpan.end({
    status: pipelineOk ? 'ok' : 'error',
    error: pipelineOk ? undefined : 'pipeline step failed',
    counters: {
      steps: requested.length,
      executed: stepResults.length,
      ok: okSteps,
      failed: failedSteps,
      skipped: skipped.length,
    },
  });
  const pipelineMetrics = pipelineRun.end({
    status: pipelineOk ? 'ok' : 'error',
    counters: {
      steps: requested.length,
      executed: stepResults.length,
      ok: okSteps,
      failed: failedSteps,
      skipped: skipped.length,
    },
  });

  return {
    schema: 1,
    ok: pipelineOk,
    status: pipelineOk ? 'ok' : 'error',
    runId: pipelineRun.runId,
    durationMs: pipelineMetrics.durationMs,
    stepsRequested: requested,
    steps: stepResults,
    skipped,
    summary: {
      total: requested.length,
      executed: stepResults.length,
      ok: okSteps,
      failed: failedSteps,
      skipped: skipped.length,
    },
  };
}