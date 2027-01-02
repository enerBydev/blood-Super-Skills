import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { P, readJson } from '../tools/lib.mjs';
import { buildIndex } from '../mcp/build-index.mjs';
import {
  runPipeline,
  registerStep,
  unregisterStep,
  listSteps,
  DEFAULT_PIPELINE_STEPS,
} from '../tools/observability/pipeline.mjs';

const root = P.root;
const cli = join(root, 'tools', 'cli.mjs');

function runCli(args, env = {}) {
  return spawnSync(process.execPath, [cli, ...args], {
    cwd: root,
    env: { ...process.env, ...env },
    encoding: 'utf8',
    timeout: 90000,
  });
}

function readJsonl(path) {
  return readFileSync(path, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line));
}

function brokenFixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'bloodlang-broken-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'knowledge'), { recursive: true });
  writeFileSync(join(dir, 'knowledge', 'manifest.json'), '{ broken json', 'utf8');
  return dir;
}

function traceFiles(dir) {
  return readdirSync(join(dir, 'traces')).filter((f) => f.endsWith('.jsonl'));
}

function staleRealLikeFixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'bloodlang-stale-pipeline-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const oldDate = '2000-01-01T00:00:00.000Z';
  mkdirSync(join(dir, 'shared'), { recursive: true });
  mkdirSync(join(dir, 'knowledge', 'upstream', 'blood-core', 'docs'), { recursive: true });
  cpSync(join(root, 'skills'), join(dir, 'skills'), { recursive: true });
  cpSync(join(root, 'shared', 'routing.json'), join(dir, 'shared', 'routing.json'));
  cpSync(join(root, 'shared', 'guide-topics.json'), join(dir, 'shared', 'guide-topics.json'));
  cpSync(join(root, 'knowledge', 'upstream', 'blood-core', 'docs', 'guide'), join(dir, 'knowledge', 'upstream', 'blood-core', 'docs', 'guide'), { recursive: true });
  const manifest = readJson(join(root, 'knowledge', 'manifest.json'));
  manifest.generatedAt = oldDate;
  writeFileSync(join(dir, 'knowledge', 'manifest.json'), JSON.stringify(manifest, null, 2) + '\n', 'utf8');
  const lock = readJson(join(root, 'shared', 'source-lock.json'));
  lock.generatedAt = oldDate;
  writeFileSync(join(dir, 'shared', 'source-lock.json'), JSON.stringify(lock, null, 2) + '\n', 'utf8');
  buildIndex({ root: dir, out: join(dir, 'knowledge', 'search-index.json') });
  return dir;
}

describe('pipeline', () => {
  test('default step registry exposes monitor, validate, index-check, eval', () => {
    assert.deepEqual(DEFAULT_PIPELINE_STEPS, ['monitor', 'validate', 'index-check', 'eval']);
    const steps = listSteps();
    for (const name of DEFAULT_PIPELINE_STEPS) assert.ok(steps.includes(name), `missing step ${name}`);
  });

  test('CLI pipeline --json runs default steps in order with parent/child trace linkage', (t) => {
    const evalTotal = readJson(join(root, 'evals/routing.json')).cases.length + readJson(join(root, 'evals/golden-qa.json')).questions.length;
    const obsDir = mkdtempSync(join(tmpdir(), 'bloodlang-obs-pipe-'));
    t.after(() => rmSync(obsDir, { recursive: true, force: true }));
    const res = runCli(['pipeline', '--json'], { BLOODLANG_OBSERVABILITY_DIR: obsDir });
    assert.equal(res.status, 0, res.stderr);
    assert.equal(res.stderr, '');
    const result = JSON.parse(res.stdout);
    assert.equal(result.schema, 1);
    assert.equal(result.ok, true);
    assert.equal(result.status, 'ok');
    assert.deepEqual(result.stepsRequested, DEFAULT_PIPELINE_STEPS);
    assert.deepEqual(result.steps.map((s) => s.name), DEFAULT_PIPELINE_STEPS);
    assert.deepEqual(result.skipped, []);
    assert.deepEqual(result.summary, { total: 4, executed: 4, ok: 4, failed: 0, skipped: 0 });
    for (const step of result.steps) {
      assert.equal(step.status, 'ok', JSON.stringify(step));
      assert.equal(step.ok, true);
      assert.equal(step.parentRunId, result.runId);
      assert.equal(typeof step.runId, 'string');
      assert.equal(typeof step.durationMs, 'number');
    }
    const byName = new Map(result.steps.map((s) => [s.name, s]));
    const monitorSummary = byName.get('monitor').summary;
    assert.equal(monitorSummary.checks, 7);
    assert.equal(monitorSummary.fail, 0);
    assert.ok(monitorSummary.ok >= 6);
    assert.equal(monitorSummary.ok + monitorSummary.warn, 7);
    assert.ok(['ok', 'warn'].includes(monitorSummary.status));
    assert.equal(byName.get('validate').summary.skills, 6);
    assert.equal(byName.get('validate').summary.files, readJson(P.manifest).counts.files);
    assert.equal(byName.get('validate').summary.errors, 0);
    assert.equal(byName.get('index-check').summary.fresh, true);
    assert.ok(byName.get('index-check').summary.sections > 2000);
    assert.equal(byName.get('eval').summary.pass, evalTotal);
    assert.equal(byName.get('eval').summary.fail, 0);
    assert.equal(byName.get('eval').summary.total, evalTotal);

    const pipelineTrace = readJsonl(join(obsDir, 'traces', `${result.runId}.jsonl`));
    const pipelineSpan = pipelineTrace.find((s) => s.name === 'pipeline');
    assert.ok(pipelineSpan, 'pipeline root span missing');
    assert.equal(pipelineSpan.parentId, null);
    assert.equal(pipelineSpan.status, 'ok');
    assert.equal(pipelineSpan.counters.steps, 4);
    assert.equal(pipelineSpan.counters.executed, 4);
    assert.equal(pipelineSpan.counters.ok, 4);
    assert.equal(pipelineSpan.counters.failed, 0);
    assert.equal(pipelineSpan.counters.skipped, 0);
    const stepSpans = pipelineTrace.filter((s) => s.name === 'pipeline.step');
    assert.equal(stepSpans.length, 4);
    assert.deepEqual(stepSpans.map((s) => s.attrs.step), DEFAULT_PIPELINE_STEPS);
    for (const stepSpan of stepSpans) {
      const step = byName.get(stepSpan.attrs.step);
      assert.equal(stepSpan.parentId, pipelineSpan.spanId);
      assert.equal(stepSpan.status, 'ok');
      assert.equal(stepSpan.counters.ok, 1);
      assert.equal(stepSpan.attrs.childRunId, step.runId);
      assert.equal(typeof stepSpan.durationMs, 'number');

      const childTrace = readJsonl(join(obsDir, 'traces', `${step.runId}.jsonl`));
      const childSpan = childTrace.find((s) => s.name === `step.${step.name}`);
      assert.ok(childSpan, `child span missing for ${step.name}`);
      assert.equal(childSpan.parentId, stepSpan.spanId, `parentId linkage for ${step.name}`);
      assert.equal(childSpan.parentRunId, result.runId);
      assert.equal(childSpan.status, 'ok');
      assert.equal(childSpan.counters.ok, 1);
      const childMetrics = readJson(join(obsDir, 'metrics', `${step.runId}.json`));
      assert.equal(childMetrics.parentRunId, result.runId);
      assert.equal(childMetrics.status, 'ok');
    }
    const pipelineMetrics = readJson(join(obsDir, 'metrics', `${result.runId}.json`));
    assert.equal(pipelineMetrics.name, 'pipeline');
    assert.equal(pipelineMetrics.parentRunId, null);
    assert.equal(pipelineMetrics.counters.skipped, 0);
  });

  test('pipeline fails fast and stops later steps (library + CLI)', async (t) => {
    const fixture = brokenFixture(t);
    const obsDir = mkdtempSync(join(tmpdir(), 'bloodlang-obs-fail-'));
    t.after(() => rmSync(obsDir, { recursive: true, force: true }));

    const result = await runPipeline({
      root: fixture,
      env: { ...process.env, BLOODLANG_OBSERVABILITY_DIR: obsDir },
    });
    assert.equal(result.ok, false);
    assert.equal(result.status, 'error');
    assert.deepEqual(result.steps.map((s) => s.name), ['monitor']);
    assert.equal(result.steps.length, 1);
    assert.equal(result.steps[0].status, 'error');
    assert.equal(result.steps[0].ok, false);
    assert.ok(Array.isArray(result.steps[0].errors));
    assert.ok(result.steps[0].errors.some((e) => e.includes('manifest')));
    assert.deepEqual(result.skipped, ['validate', 'index-check', 'eval']);
    assert.deepEqual(result.summary, { total: 4, executed: 1, ok: 0, failed: 1, skipped: 3 });

    const files = traceFiles(obsDir);
    assert.equal(files.length, 2, 'only pipeline + failing step runs should be traced');
    const pipelineTrace = readJsonl(join(obsDir, 'traces', `${result.runId}.jsonl`));
    const pipelineSpan = pipelineTrace.find((s) => s.name === 'pipeline');
    assert.equal(pipelineSpan.status, 'error');
    assert.equal(pipelineSpan.counters.executed, 1);
    assert.equal(pipelineSpan.counters.failed, 1);
    assert.equal(pipelineSpan.counters.skipped, 3);
    const stepSpans = pipelineTrace.filter((s) => s.name === 'pipeline.step');
    assert.equal(stepSpans.length, 1);
    assert.equal(stepSpans[0].status, 'error');
    assert.equal(stepSpans[0].attrs.step, 'monitor');
    const childTrace = readJsonl(join(obsDir, 'traces', `${result.steps[0].runId}.jsonl`));
    const childSpan = childTrace.find((s) => s.name === 'step.monitor');
    assert.equal(childSpan.parentId, stepSpans[0].spanId);
    assert.equal(childSpan.parentRunId, result.runId);
    assert.equal(childSpan.status, 'error');

    const cliObs = mkdtempSync(join(tmpdir(), 'bloodlang-obs-fail-cli-'));
    t.after(() => rmSync(cliObs, { recursive: true, force: true }));
    const cliRes = runCli(['pipeline', '--steps', 'monitor,validate', '--root', fixture, '--json'], {
      BLOODLANG_OBSERVABILITY_DIR: cliObs,
    });
    assert.equal(cliRes.status, 1);
    assert.equal(cliRes.stderr, '');
    const cliResult = JSON.parse(cliRes.stdout);
    assert.equal(cliResult.ok, false);
    assert.deepEqual(cliResult.steps.map((s) => s.name), ['monitor']);
    assert.deepEqual(cliResult.skipped, ['validate']);
    assert.equal(traceFiles(cliObs).length >= 2, true);

    await assert.rejects(() => runPipeline({ steps: ['nope'], env: { BLOODLANG_OBSERVABILITY_DIR: obsDir } }), /unknown step/);
    await assert.rejects(() => runPipeline({ steps: [], env: { BLOODLANG_OBSERVABILITY_DIR: obsDir } }), /at least one step/);
    const badStep = runCli(['pipeline', '--steps', 'nope', '--json'], { BLOODLANG_OBSERVABILITY_DIR: cliObs });
    assert.equal(badStep.status, 2);
    assert.match(badStep.stderr, /unknown step/);
    const emptySteps = runCli(['pipeline', '--steps', ',,', '--json'], { BLOODLANG_OBSERVABILITY_DIR: cliObs });
    assert.equal(emptySteps.status, 2);
    const badFlag = runCli(['pipeline', '--bogus'], { BLOODLANG_OBSERVABILITY_DIR: cliObs });
    assert.equal(badFlag.status, 2);
  });

  test('registered custom steps run in order, fail fast and sanitize errors', async (t) => {
    const obsDir = mkdtempSync(join(tmpdir(), 'bloodlang-obs-custom-'));
    t.after(() => rmSync(obsDir, { recursive: true, force: true }));
    const order = [];
    let neverRan = false;
    registerStep('test-pass', () => {
      order.push('pass');
      return { ok: true, summary: { value: 42 }, counters: { ran: 1 } };
    });
    registerStep('test-fail', () => {
      order.push('fail');
      return { ok: false, errors: ['boom at /etc and /secret and /home/a/My File.pdf and /tmp/public folder/file name with spaces.md with token=abc123'] };
    });
    registerStep('test-never', () => {
      neverRan = true;
      order.push('never');
      return true;
    });
    try {
      assert.ok(listSteps().includes('test-pass'));
      const result = await runPipeline({
        steps: ['test-pass', 'test-fail', 'test-never'],
        env: { ...process.env, BLOODLANG_OBSERVABILITY_DIR: obsDir },
      });
      assert.deepEqual(order, ['pass', 'fail']);
      assert.equal(neverRan, false, 'step after failure must not execute');
      assert.equal(result.ok, false);
      assert.deepEqual(result.steps.map((s) => s.name), ['test-pass', 'test-fail']);
      assert.deepEqual(result.skipped, ['test-never']);
      assert.deepEqual(result.steps[0].summary, { value: 42 });
      assert.equal(result.steps[1].status, 'error');
      assert.ok(result.steps[1].errors.length >= 1);
      const errorText = result.steps[1].errors.join('\n');
      assert.match(errorText, /^boom at <path>/);
      assert.ok(errorText.includes('with token=[redacted]'), errorText);
      const leakedRaw = ['/etc', '/secret', 'My File.pdf', '/tmp', 'public folder', 'folder/file', 'spaces.md', 'token=abc123'];
      for (const raw of leakedRaw) assert.ok(!errorText.includes(raw), `${raw} leaked in ${errorText}`);
      const allTraceText = traceFiles(obsDir)
        .map((f) => readFileSync(join(obsDir, 'traces', f), 'utf8'))
        .join('\n');
      for (const raw of leakedRaw) assert.ok(!allTraceText.includes(raw), `trace leaked ${raw}`);
      assert.equal(traceFiles(obsDir).length, 3, 'pipeline + pass + fail runs');
      assert.equal(existsSync(join(obsDir, 'traces', `${result.steps[0].runId}.jsonl`)), true);
      assert.equal(existsSync(join(obsDir, 'traces', `${result.steps[1].runId}.jsonl`)), true);
    } finally {
      unregisterStep('test-pass');
      unregisterStep('test-fail');
      unregisterStep('test-never');
    }
    assert.ok(!listSteps().includes('test-pass'));
    assert.throws(() => registerStep('bad name!', () => true), /invalid step name/);
    assert.throws(() => registerStep('valid-name', 'not-a-function'), /must be a function/);
  });

  test('pipeline monitor step reports stale freshness as warn without failing', async (t) => {
    const fixture = staleRealLikeFixture(t);
    const obsDir = mkdtempSync(join(tmpdir(), 'bloodlang-obs-stale-pipe-'));
    t.after(() => rmSync(obsDir, { recursive: true, force: true }));
    const result = await runPipeline({
      steps: ['monitor'],
      root: fixture,
      env: { ...process.env, BLOODLANG_OBSERVABILITY_DIR: obsDir },
    });
    assert.equal(result.ok, true);
    assert.equal(result.status, 'ok');
    assert.equal(result.steps.length, 1);
    const step = result.steps[0];
    assert.equal(step.name, 'monitor');
    assert.equal(step.status, 'ok');
    assert.equal(step.summary.status, 'warn');
    assert.equal(step.summary.checks, 7);
    assert.equal(step.summary.ok, 6);
    assert.equal(step.summary.warn, 1);
    assert.equal(step.summary.fail, 0);
    const childSpans = readJsonl(join(obsDir, 'traces', `${step.runId}.jsonl`));
    assert.ok(childSpans.some((s) => s.name === 'step.monitor' && s.status === 'ok'));
    assert.equal(readJson(join(obsDir, 'metrics', `${step.runId}.json`)).status, 'ok');
  });

  test('extraSteps option allows isolated extensibility without global registration', async (t) => {
    const obsDir = mkdtempSync(join(tmpdir(), 'bloodlang-obs-extra-'));
    t.after(() => rmSync(obsDir, { recursive: true, force: true }));
    const result = await runPipeline({
      steps: ['ephemeral'],
      env: { ...process.env, BLOODLANG_OBSERVABILITY_DIR: obsDir },
      extraSteps: { ephemeral: () => ({ ok: true, summary: { ok: 1 } }) },
    });
    assert.equal(result.ok, true);
    assert.deepEqual(result.steps.map((s) => s.name), ['ephemeral']);
    assert.ok(!listSteps().includes('ephemeral'));
  });
});