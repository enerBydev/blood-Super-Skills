import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { hostname, tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { P, readJson } from '../tools/lib.mjs';
import { buildIndex } from '../mcp/build-index.mjs';
import {
  createObservability,
  resolveObservabilityDir,
  redactArgs,
  redactArgv,
  sanitizeText,
  sanitizeError,
  sanitizeAttrs,
  computeRunMetrics,
} from '../tools/lib/observability.mjs';
import { runMonitor, MONITOR_CHECK_IDS } from '../tools/observability/monitor.mjs';
import {
  runBench,
  summarizeSamples,
  percentile,
  buildBaseline,
  checkBaseline,
  mergeBestBenchmarks,
  BENCH_POLICY,
  BENCH_NAMES,
  BENCH_BASELINE_REL,
} from '../tools/observability/bench.mjs';
import { listTraceRuns, lastTraceRun, readTraceRun } from '../tools/observability/trace.mjs';
import { runReport } from '../tools/observability/report.mjs';
import { runPipeline } from '../tools/observability/pipeline.mjs';
import { handleMessage } from '../mcp/server.mjs';

const root = P.root;
const cli = join(root, 'tools', 'cli.mjs');
const FIXED_GENERATED_AT = '2026-12-31T00:00:00.000Z';
const FIXED_NOW_MS = Date.parse('2026-12-31T12:00:00.000Z');

function writeRel(base, rel, content) {
  const abs = join(base, rel);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, content);
}

function makeFixture(t, { generatedAt = FIXED_GENERATED_AT } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'bloodlang-fixture-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const treeSha = 'a'.repeat(40);
  writeRel(dir, 'package.json', JSON.stringify({ name: 'blood-super-skills', version: '0.1.0' }, null, 2) + '\n');
  writeRel(dir, 'knowledge/manifest.json', JSON.stringify({
    schema: 1,
    bundle: 'blood-super-skills',
    bundleVersion: '0.1.0',
    generatedAt,
    bloodLatest: 'v0.0.30',
    counts: { sources: 1, files: 1, bytes: 120, releases: 0, advisories: 0 },
    sources: [{ id: 'blood-core', repo: 'anomalyco/blood', branch: 'dev', treeSha, fileCount: 1, bytes: 120, community: false }],
  }, null, 2) + '\n');
  writeRel(dir, 'shared/source-lock.json', JSON.stringify({
    schema: 1,
    generatedAt,
    bloodLatest: 'v0.0.30',
    sources: {
      'blood-core': {
        id: 'blood-core',
        title: 'fixture source',
        repo: 'anomalyco/blood',
        branch: 'dev',
        treeSha,
        fileCount: 1,
        bytes: 120,
        files: [{ path: 'docs/guide/language.md', sha: 'b'.repeat(40), bytes: 120 }],
      },
    },
  }, null, 2) + '\n');
  const skills = ['bloodlang', 'bloodlang-language', 'bloodlang-cli', 'bloodlang-compiler', 'bloodlang-verify'];
  for (const name of skills) {
    writeRel(dir, `skills/${name}/SKILL.md`, `---\nname: ${name}\ndescription: Fixture ${name} skill with a deliberately long description covering Blood commands and workflows.\n---\n\n# ${name}\n\nFixture skill body for ${name}.\n`);
  }
  writeRel(dir, 'shared/routing.json', JSON.stringify({
    default: 'bloodlang',
    rules: [
      { skill: 'bloodlang-language', keywords: ['ownership', 'syntax'] },
      { skill: 'bloodlang-cli', keywords: ['cli'] },
    ],
  }, null, 2) + '\n');
  writeRel(dir, 'shared/guide-topics.json', JSON.stringify({
    topics: [['language', 'Language'], ['ownership', 'Ownership']],
  }, null, 2) + '\n');
  writeRel(dir, 'knowledge/upstream/blood-core/docs/guide/language.md', '# Language\n\nBlood language syntax notes for ownership, effects and bytes.\n');
  writeRel(dir, 'knowledge/upstream/blood-core/docs/guide/ownership.md', '# Ownership\n\nOwnership, borrows, views and to_owned clone semantics.\n');
  writeRel(dir, 'knowledge/PROVENANCE.md', '# Provenance\n\nFixture provenance document.\n');
  writeRel(dir, 'evals/routing.json', JSON.stringify({ cases: [{ task: 'make a film in bloodshot', expect: 'bloodlang-ecosystem' }] }, null, 2) + '\n');
  writeRel(dir, 'evals/golden-qa.json', JSON.stringify({ questions: [{ q: 'ownership borrows', scope: 'guide', mustInclude: ['ownership'] }] }, null, 2) + '\n');
  buildIndex({ root: dir, out: join(dir, 'knowledge', 'search-index.json') });
  return dir;
}

function runCli(args, env = {}) {
  return spawnSync(process.execPath, [cli, ...args], {
    cwd: root,
    env: { ...process.env, ...env },
    encoding: 'utf8',
    timeout: 60000,
  });
}

function readJsonl(path) {
  return readFileSync(path, 'utf8').split('\n').filter(Boolean).map((line) => JSON.parse(line));
}

function allTraceText(dir) {
  const out = [];
  for (const sub of ['traces', 'metrics']) {
    const subdir = join(dir, sub);
    if (!existsSync(subdir)) continue;
    for (const name of readdirSync(subdir)) out.push(readFileSync(join(subdir, name), 'utf8'));
  }
  return out.join('\n');
}

describe('observability library', () => {
  test('resolveObservabilityDir defaults to os.tmpdir and honors override', () => {
    assert.equal(resolveObservabilityDir({}), join(tmpdir(), 'bloodlang-observability'));
    assert.equal(resolveObservabilityDir({ BLOODLANG_OBSERVABILITY_DIR: '' }), join(tmpdir(), 'bloodlang-observability'));
    assert.equal(resolveObservabilityDir({ BLOODLANG_OBSERVABILITY_DIR: '   ' }), join(tmpdir(), 'bloodlang-observability'));
    assert.equal(resolveObservabilityDir({ BLOODLANG_OBSERVABILITY_DIR: '/tmp/custom-obs-dir' }), '/tmp/custom-obs-dir');
    assert.ok(!resolveObservabilityDir({}).startsWith(root));
  });

  test('injectable clock/id: parent/child spans, JSONL, metrics and redaction', async (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'bloodlang-obs-lib-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    let tick = 1000;
    let n = 0;
    const obs = createObservability({ dir, now: () => tick, id: () => `id-${++n}`, service: 'test-svc' });
    const run = obs.startRun({ name: 'test.run' });
    assert.equal(run.runId, 'id-1');
    assert.equal(run.startTs, new Date(1000).toISOString());

    tick = 1010;
    const parent = run.startSpan('parent', { attrs: { command: 'monitor' } });
    tick = 1020;
    parent.end({ status: 'ok', counters: { checks: 3 } });

    tick = 1025;
    const child = run.startSpan('child', { parentId: parent.spanId, attrs: { step: 'validate' } });
    tick = 1040;
    const childRecord = child.end();
    assert.equal(childRecord.parentId, parent.spanId);
    assert.equal(childRecord.durationMs, 15);
    assert.equal(childRecord.status, 'ok');

    tick = 1045;
    let innerParentId = null;
    await run.withSpan('outer', { step: 'outer' }, async (outerSpan) => {
      tick = 1050;
      const inner = run.startSpan('inner', { attrs: { step: 'inner' } });
      innerParentId = inner.parentId;
      tick = 1060;
      inner.end();
      assert.equal(inner.record.durationMs, 10);
    });
    assert.equal(innerParentId, 'id-4', 'inner span should inherit ambient parent from withSpan');

    tick = 1070;
    const failing = run.startSpan('failing', {
      attrs: { path: '/home/secret/file.txt', query: 'raw secret query', token: 'sk-1234567890abcdef' },
    });
    tick = 1080;
    const failingRecord = failing.end({
      status: 'error',
      error: new Error('cannot read /home/secret/file.txt with Bearer abc.def and token=hunter2'),
    });
    assert.equal(failingRecord.status, 'error');
    assert.ok(!JSON.stringify(failingRecord.attrs).includes('/home/secret'));
    assert.ok(!JSON.stringify(failingRecord.attrs).includes('raw secret query'));
    assert.ok(!String(failingRecord.error).includes('/home/secret'));
    assert.ok(!String(failingRecord.error).includes('abc.def'));
    assert.ok(!String(failingRecord.error).includes('hunter2'));

    tick = 1090;
    const metrics = run.end({ counters: { exitCode: 0 } });
    assert.equal(metrics.runId, run.runId);
    assert.equal(metrics.status, 'error');
    assert.equal(metrics.spanCount, 5);
    assert.equal(metrics.errorCount, 1);
    assert.equal(metrics.durationMs, 90);
    assert.equal(metrics.counters.exitCode, 0);
    assert.equal(metrics.spans.parent.count, 1);
    assert.equal(metrics.spans.parent.maxMs, 10);
    assert.equal(metrics.spans.failing.errors, 1);

    const metricsPath = join(dir, 'metrics', `${run.runId}.json`);
    assert.ok(existsSync(metricsPath));
    const storedMetrics = readJson(metricsPath);
    assert.deepEqual(storedMetrics, metrics);

    const tracePath = join(dir, 'traces', `${run.runId}.jsonl`);
    const rawText = readFileSync(tracePath, 'utf8');
    const spans = readJsonl(tracePath);
    assert.equal(spans.length, 5);
    for (const span of spans) {
      assert.equal(span.schema, 1);
      assert.equal(span.type, 'span');
      assert.equal(span.runId, run.runId);
      assert.equal(typeof span.spanId, 'string');
      assert.equal(typeof span.durationMs, 'number');
      assert.ok(['ok', 'error'].includes(span.status));
      assert.equal(typeof span.startTs, 'string');
      assert.equal(typeof span.endTs, 'string');
    }
    assert.ok(!rawText.includes('raw secret query'));
    assert.ok(!rawText.includes('/home/secret/file.txt'));
    assert.ok(!rawText.includes('sk-1234567890abcdef'));
    assert.ok(!rawText.includes('abc.def'));
    assert.ok(!rawText.includes('hunter2'));

    const read = readTraceRun(run.runId, { dir });
    assert.ok(read);
    assert.equal(read.runId, run.runId);
    assert.equal(read.spans.length, 5);
    assert.equal(read.status, 'error');
    assert.equal(read.parentRunId, null);
    assert.equal(read.metrics.status, 'error');
  });

  test('redaction helpers remove queries, paths and secrets while keeping only validated enums/numbers', () => {
    const enums = { scope: ['all', 'guide', 'ecosystem'] };
    const args = redactArgs({
      query: 'ownership view clone',
      task: 'make a film in bloodshot',
      path: '/etc/passwd',
      content: 'raw document content',
      topic: 'ownership',
      scope: 'guide',
      limit: 5,
      steps: ['monitor', 'validate'],
      nested: { task: 'secret task text', token: 'ghp_abcdefghijklmnop' },
      weird: 'sk-1234567890abcdef',
      apiKey: 'plain-api-key-value',
    }, { enums });
    assert.match(args.topic, /^\[redacted /);
    assert.equal(args.scope, 'guide');
    assert.equal(args.limit, 5);
    assert.ok(Array.isArray(args.steps));
    assert.ok(args.steps.every((s) => /^\[redacted /.test(s)));
    for (const field of ['query', 'task', 'path', 'content', 'topic', 'weird', 'apiKey']) {
      assert.match(args[field], /^\[redacted /, field);
    }
    assert.match(args.nested.task, /^\[redacted /);
    assert.match(args.nested.token, /^\[redacted /);
    const serialized = JSON.stringify(args);
    for (const raw of ['ownership view clone', 'make a film', '/etc/passwd', 'raw document', 'secret task text', 'ghp_abcdefghijklmnop', 'sk-1234567890abcdef', 'plain-api-key-value']) {
      assert.ok(!serialized.includes(raw), `leaked: ${raw}`);
    }

    const badScope = redactArgs({ scope: 'not-a-scope', limit: 'five', flag: true }, { enums });
    assert.match(badScope.scope, /^\[redacted /);
    assert.match(badScope.limit, /^\[redacted /);
    assert.equal(badScope.flag, true);

    const limited = redactArgs(
      { query: 'raw', scope: 'guide', limit: 2, name: 'raw-name', command: 'raw-command', nested: { secret: 'raw-nested' } },
      { enums, allowedKeys: ['query', 'scope', 'limit'] },
    );
    assert.match(limited.query, /^\[redacted /);
    assert.equal(limited.scope, 'guide');
    assert.equal(limited.limit, 2);
    assert.equal(limited.name, undefined);
    assert.equal(limited.command, undefined);
    assert.equal(limited.nested, undefined);
    assert.equal(limited.__redactedKeys, 3);
    assert.ok(!JSON.stringify(limited).includes('raw-name'));
    assert.ok(!JSON.stringify(limited).includes('raw-command'));
    assert.ok(!JSON.stringify(limited).includes('raw-nested'));

    const unknownTool = redactArgs({ query: 'hidden', name: 'n', command: 'c' }, { enums, allowedKeys: [] });
    assert.deepEqual(unknownTool, { __redactedKeys: 3 });

    const cyclic = { query: 'raw query', child: null };
    cyclic.child = cyclic;
    const redactedCyclic = redactArgs(cyclic);
    assert.match(redactedCyclic.query, /^\[redacted /);
    assert.ok(JSON.stringify(redactedCyclic).length > 0);

    const argv = redactArgv(['--json', '--max-age-days', 'abc', '--token=ghp_abcdefghijklmnop', 'secret value']);
    assert.equal(argv[0], '--json');
    assert.equal(argv[1], '--max-age-days');
    assert.match(argv[2], /^\[redacted /);
    assert.equal(argv[3], '--token=[redacted]');
    assert.match(argv[4], /^\[redacted /);
    assert.ok(!JSON.stringify(argv).includes('ghp_abcdefghijklmnop'));
    assert.ok(!JSON.stringify(argv).includes('secret value'));

    const clean = sanitizeText('error at /home/u/proj/file.md with Bearer abc.def token=xyz ../../etc/passwd sk-1234567890 ghp_abcdefghijklmnop');
    assert.ok(!clean.includes('/home/u'));
    assert.ok(!clean.includes('/etc/passwd'));
    assert.ok(!clean.includes('abc.def'));
    assert.ok(!clean.includes('token=xyz'));
    assert.ok(!clean.includes('sk-1234567890'));
    assert.ok(!clean.includes('ghp_abcdefghijklmnop'));
    assert.match(clean, /<path>/);
    assert.match(clean, /\[redacted\]/);

    for (const [input, expected] of [
      ['cannot read /home/alice/My Secret File.pdf and /etc', 'cannot read <path> and <path>'],
      ['open /etc failed', 'open <path> failed'],
      ['read /tmp/a/b.md: ENOENT', 'read <path>: ENOENT'],
      ['failed /tmp/public folder/file name with spaces.md now', 'failed <path> now'],
      ['failed /etc with permission', 'failed <path> with permission'],
      ['failed ../../My File.txt', 'failed <path>'],
      ['cannot open C:\\Users\\Alice\\My Secret File.pdf and /etc', 'cannot open <path> and <path>'],
      ['unknown command: "/home/alice/My Secret File.pdf"', 'unknown command: "<path>"'],
    ]) {
      assert.equal(sanitizeText(input), expected, input);
    }
    const spacedError = sanitizeError(new Error('cannot read /home/alice/My Secret File.pdf and /etc'));
    assert.equal(spacedError, 'cannot read <path> and <path>');

    const uncPath = String.raw`\\server\share\My Secret File.pdf`;
    for (const [input, expected] of [
      ['failed /home/alice/My Secret Folder', 'failed <path>'],
      ['failed /tmp/my folder name', 'failed <path>'],
      ['failed /opt/My Data Folder/2026 Reports', 'failed <path>'],
      ['failed /home/alice/My Secret Folder and /tmp/other', 'failed <path> and <path>'],
      ['failed /home/alice/My Secret Folder, then error', 'failed <path>, then error'],
      ['failed /home/alice/My Secret Folder with permission', 'failed <path> with permission'],
      ['failed /home/alice/My Secret Folder while reading config.json', 'failed <path> while reading config.json'],
      ['failed /home/alice/My Secret Folder reading config.json', 'failed <path> reading config.json'],
      ['failed /etc reading config.json', 'failed <path> reading config.json'],
      ['open /etc reading config.json', 'open <path> reading config.json'],
      ['failed /secret reading config.json', 'failed <path> reading config.json'],
      ['read /tmp/foo (copy).md', 'read <path>'],
      ['failed /tmp/foo (copy)/bar (final).md, next', 'failed <path>, next'],
      ['read /tmp/a,b/file.md; next', 'read <path>; next'],
      ['open /tmp/a, /tmp/b', 'open <path>, <path>'],
      ['failed /home/alice/file.md, next', 'failed <path>, next'],
      ['error at (/home/alice/My Secret File.pdf)', 'error at (<path>)'],
      ['see /tmp/my folder/v1.2 report final', 'see <path>'],
      [`cannot open ${uncPath} and /etc`, 'cannot open <path> and <path>'],
      [`unknown command: "${uncPath}"`, 'unknown command: "<path>"'],
      [`error at (${uncPath})`, 'error at (<path>)'],
    ]) {
      assert.equal(sanitizeText(input), expected, input);
    }
    assert.ok(sanitizeText('failed /etc reading config.json').includes('reading config.json'));
    assert.equal(
      sanitizeError(new Error(`cannot open ${uncPath} or /tmp/my folder/v1.2 report final`)),
      'cannot open <path> or <path>',
    );
    assert.equal(
      sanitizeError(new Error('cannot open /home/alice/My Secret Folder with permission')),
      'cannot open <path> with permission',
    );

    const attrs = sanitizeAttrs({
      query: 'raw attr query',
      path: '/tmp/private/file.txt',
      note: 'failed on /home/user/secret.md with token=supersecret',
      count: 3,
      ok: true,
      nested: { secret: 'hidden-value' },
    });
    assert.match(attrs.query, /^\[redacted /);
    assert.match(attrs.path, /^\[redacted /);
    assert.equal(attrs.count, 3);
    assert.equal(attrs.ok, true);
    assert.match(attrs.nested.secret, /^\[redacted /);
    assert.ok(!JSON.stringify(attrs).includes('/home/user/secret.md'));
    assert.ok(!JSON.stringify(attrs).includes('supersecret'));
    assert.ok(!JSON.stringify(attrs).includes('raw attr query'));
    assert.ok(!JSON.stringify(attrs).includes('hidden-value'));
  });

  test('pipeline errors and CLI stderr sanitize punctuation, UNC and version-like paths', async (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'bloodlang-obs-paths-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const uncPath = String.raw`\\server\share\My Secret File.pdf`;
    let tick = 1000;
    let id = 0;
    const obs = createObservability({ dir, now: () => tick, id: () => `p-${++id}` });
    const result = await runPipeline({
      steps: ['boom'],
      root,
      obs,
      extraSteps: {
        boom: () => {
          throw new Error(`failed /tmp/foo (copy).md and ${uncPath} and /etc reading config.json`);
        },
      },
    });
    assert.equal(result.ok, false);
    assert.equal(result.steps[0].errors[0], 'failed <path> and <path> and <path> reading config.json');
    const rendered = JSON.stringify(result);
    for (const leaked of ['/tmp/foo', 'copy).md', 'server', 'My Secret', 'File.pdf', '/etc']) {
      assert.ok(!rendered.includes(leaked), `pipeline result leaked ${leaked}: ${rendered}`);
    }
    const traceRaw = allTraceText(dir);
    for (const leaked of ['/tmp/foo', 'server', 'My Secret', 'File.pdf', '/etc']) {
      assert.ok(!traceRaw.includes(leaked), `pipeline traces leaked ${leaked}`);
    }

    const obsEnv = mkdtempSync(join(tmpdir(), 'bloodlang-obs-cli-paths-'));
    t.after(() => rmSync(obsEnv, { recursive: true, force: true }));
    const env = { BLOODLANG_OBSERVABILITY_DIR: obsEnv };
    const uncRun = runCli([`failed ${uncPath}`], env);
    assert.equal(uncRun.status, 2);
    for (const leaked of ['server', 'share', 'My Secret', 'File.pdf']) {
      assert.ok(!uncRun.stderr.includes(leaked), `UNC stderr leaked ${leaked}: ${uncRun.stderr}`);
    }
    assert.match(uncRun.stderr, /unknown command: failed <path>/);
    const versionRun = runCli(['/tmp/my folder/v1.2 report final'], env);
    assert.equal(versionRun.status, 2);
    for (const leaked of ['/tmp/my', 'v1.2', 'report final']) {
      assert.ok(!versionRun.stderr.includes(leaked), `version path stderr leaked ${leaked}: ${versionRun.stderr}`);
    }
    assert.match(versionRun.stderr, /unknown command: <path>/);
    const bareRun = runCli(['failed /etc reading config.json'], env);
    assert.equal(bareRun.status, 2);
    assert.match(bareRun.stderr, /unknown command: failed <path> reading config\.json/);
    assert.ok(!bareRun.stderr.includes('/etc'));
    const parenRun = runCli(['read /tmp/foo (copy)/bar.md, next'], env);
    assert.equal(parenRun.status, 2);
    assert.ok(!parenRun.stderr.includes('copy'));
    assert.match(parenRun.stderr, /unknown command: read <path>, next/);
    const folderRun = runCli(['failed /home/alice/My Secret Folder'], env);
    assert.equal(folderRun.status, 2);
    for (const leaked of ['/home/alice', 'Secret Folder']) {
      assert.ok(!folderRun.stderr.includes(leaked), `folder path stderr leaked ${leaked}: ${folderRun.stderr}`);
    }
    assert.match(folderRun.stderr, /unknown command: failed <path>/);
    const folderConnectorRun = runCli(['failed /home/alice/My Secret Folder while reading config.json'], env);
    assert.equal(folderConnectorRun.status, 2);
    assert.ok(!folderConnectorRun.stderr.includes('Secret Folder'));
    assert.match(folderConnectorRun.stderr, /unknown command: failed <path> while reading config\.json/);
  });

  test('writes are best-effort when the observability directory is unwritable', (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'bloodlang-obs-bad-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const blocker = join(dir, 'not-a-directory');
    writeFileSync(blocker, 'file', 'utf8');
    const obs = createObservability({ dir: join(blocker, 'nested') });
    const run = obs.startRun({ name: 'bad.dir' });
    const span = run.startSpan('work');
    assert.doesNotThrow(() => span.end({ status: 'ok' }));
    assert.doesNotThrow(() => run.end());
    assert.ok(obs.writeErrors > 0);
    const metrics = computeRunMetrics({ runId: run.runId, status: 'ok', spans: run.spans });
    assert.equal(metrics.spanCount, 1);
  });
});

describe('monitor', () => {
  test('real repo is healthy with all seven checks', () => {
    const manifest = readJson(P.manifest);
    const freshNow = () => Date.parse(manifest.generatedAt) + 60 * 60 * 1000;
    const result = runMonitor({ root, now: freshNow });
    assert.equal(result.ok, true);
    assert.equal(result.status, 'ok');
    assert.equal(result.summary.total, 7);
    assert.equal(result.summary.fail, 0);
    assert.deepEqual(result.checks.map((c) => c.id), MONITOR_CHECK_IDS);
    for (const check of result.checks) {
      assert.equal(check.status, 'ok', `${check.id}: ${check.detail}`);
      assert.equal(check.ok, true);
    }
  });

  test('out-of-tree fixture is healthy and contains no absolute paths', (t) => {
    const fixture = makeFixture(t);
    const result = runMonitor({ root: fixture, now: () => FIXED_NOW_MS });
    assert.equal(result.ok, true, JSON.stringify(result, null, 2));
    assert.equal(result.status, 'ok');
    assert.deepEqual(result.checks.map((c) => c.id), MONITOR_CHECK_IDS);
    const serialized = JSON.stringify(result);
    assert.ok(!serialized.includes(fixture), 'monitor output must not leak absolute fixture path');
    assert.ok(!serialized.includes(tmpdir()), 'monitor output must not leak tmpdir');
  });

  test('each broken fixture fails the matching health check', (t) => {
    const cases = [
      {
        id: 'manifest',
        mutate: (dir) => writeFileSync(join(dir, 'knowledge', 'manifest.json'), '{ broken json', 'utf8'),
      },
      {
        id: 'lock',
        mutate: (dir) => {
          const file = join(dir, 'shared', 'source-lock.json');
          const lock = readJson(file);
          lock.sources['blood-core'].treeSha = 'c'.repeat(40);
          writeFileSync(file, JSON.stringify(lock, null, 2), 'utf8');
        },
      },
      {
        id: 'skills',
        mutate: (dir) => writeFileSync(join(dir, 'skills', 'bloodlang-cli', 'SKILL.md'), '---\nname: wrong\ndescription: short\n---\n# x\n', 'utf8'),
      },
      {
        id: 'routing',
        mutate: (dir) => {
          const file = join(dir, 'shared', 'routing.json');
          const routing = readJson(file);
          routing.rules.push({ skill: 'missing-skill', keywords: ['x'] });
          writeFileSync(file, JSON.stringify(routing, null, 2), 'utf8');
        },
      },
      {
        id: 'routing',
        mutate: (dir) => {
          const file = join(dir, 'shared', 'routing.json');
          const routing = readJson(file);
          routing.rules[0].keywords = [123];
          writeFileSync(file, JSON.stringify(routing, null, 2), 'utf8');
        },
      },
      {
        id: 'guides',
        mutate: (dir) => rmSync(join(dir, 'knowledge', 'upstream', 'blood-core', 'docs', 'guide', 'ownership.md')),
      },
      {
        id: 'guides',
        mutate: (dir) => {
          const file = join(dir, 'shared', 'guide-topics.json');
          const topics = readJson(file);
          topics.topics[0][1] = 123;
          writeFileSync(file, JSON.stringify(topics, null, 2), 'utf8');
        },
      },
      {
        id: 'index',
        mutate: (dir) => {
          const file = join(dir, 'knowledge', 'upstream', 'blood-core', 'docs', 'guide', 'language.md');
          writeFileSync(file, readFileSync(file, 'utf8') + '\n# New heading\n\nContent changed after index build.\n', 'utf8');
        },
      },
    ];
    for (const c of cases) {
      const fixture = makeFixture(t);
      c.mutate(fixture);
      const result = runMonitor({ root: fixture, now: () => FIXED_NOW_MS });
      assert.equal(result.ok, false, c.id);
      const failed = result.checks.find((check) => check.id === c.id);
      assert.equal(failed.status, 'fail', `${c.id} should fail: ${JSON.stringify(result.checks)}`);
      assert.equal(failed.ok, false);
      assert.ok(result.summary.fail >= 1);
      assert.ok(!JSON.stringify(result).includes(fixture));
    }
  });

  test('freshness warns by default and fails with failOnStale', (t) => {
    const fixture = makeFixture(t);
    const later = FIXED_NOW_MS + 40 * 24 * 60 * 60 * 1000;
    const warned = runMonitor({ root: fixture, now: () => later, maxAgeDays: 30 });
    assert.equal(warned.ok, true);
    assert.equal(warned.status, 'warn');
    const freshness = warned.checks.find((c) => c.id === 'freshness');
    assert.equal(freshness.status, 'warn');
    assert.equal(freshness.ok, false);
    const failed = runMonitor({ root: fixture, now: () => later, maxAgeDays: 30, failOnStale: true });
    assert.equal(failed.ok, false);
    assert.equal(failed.status, 'warn');
  });

  test('CLI monitor --json works for healthy, broken and invalid invocations', (t) => {
    const obsDir = mkdtempSync(join(tmpdir(), 'bloodlang-obs-mon-'));
    t.after(() => rmSync(obsDir, { recursive: true, force: true }));
    const env = { BLOODLANG_OBSERVABILITY_DIR: obsDir };

    const fixture = makeFixture(t);
    const healthy = runCli(['monitor', '--json', '--root', fixture], env);
    assert.equal(healthy.status, 0, healthy.stderr);
    const parsed = JSON.parse(healthy.stdout);
    assert.equal(parsed.ok, true);
    assert.deepEqual(parsed.checks.map((c) => c.id), MONITOR_CHECK_IDS);

    const broken = makeFixture(t);
    writeFileSync(join(broken, 'knowledge', 'manifest.json'), 'not json', 'utf8');
    const failed = runCli(['monitor', '--json', '--root', broken], env);
    assert.equal(failed.status, 1);
    const parsedBroken = JSON.parse(failed.stdout);
    assert.equal(parsedBroken.ok, false);
    assert.equal(parsedBroken.checks.find((c) => c.id === 'manifest').status, 'fail');

    const real = runCli(['monitor', '--json'], env);
    assert.equal(real.status, 0, real.stderr);
    assert.equal(JSON.parse(real.stdout).ok, true);

    const staleOld = makeFixture(t, { generatedAt: '2025-01-01T00:00:00.000Z' });
    const staleFail = runCli(['monitor', '--json', '--fail-on-stale', '--max-age-days', '30', '--root', staleOld], env);
    assert.equal(staleFail.status, 1);
    const staleParsed = JSON.parse(staleFail.stdout);
    assert.equal(staleParsed.status, 'warn');
    assert.equal(staleParsed.ok, false);
    const staleWarn = runCli(['monitor', '--json', '--max-age-days', '30', '--root', staleOld], env);
    assert.equal(staleWarn.status, 0);
    assert.equal(JSON.parse(staleWarn.stdout).status, 'warn');

    const badAge = runCli(['monitor', '--json', '--max-age-days', 'abc'], env);
    assert.equal(badAge.status, 2);
    assert.match(badAge.stderr, /max-age-days/);
    const badFlag = runCli(['monitor', '--nope'], env);
    assert.equal(badFlag.status, 2);
    const missingRoot = runCli(['monitor', '--json', '--root', join(tmpdir(), 'does-not-exist-xyz-123')], env);
    assert.equal(missingRoot.status, 2);
  });
});

describe('bench', () => {
  test('percentile and summarizeSamples are deterministic', () => {
    assert.equal(percentile([10, 2, 8, 4, 6], 50), 6);
    assert.equal(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 50), 5);
    assert.equal(percentile([1, 2, 3, 4, 5, 6, 7, 8, 9, 10], 95), 10);
    assert.equal(percentile([], 95), 0);
    const summary = summarizeSamples([10, 1, 5, 2, 9]);
    assert.equal(summary.samples, 5);
    assert.equal(summary.p50Ms, 5);
    assert.equal(summary.p95Ms, 10);
    assert.equal(summary.minMs, 1);
    assert.equal(summary.maxMs, 10);
    assert.equal(summary.meanMs, 5.4);
    assert.deepEqual(summarizeSamples([]), { samples: 0, p50Ms: 0, p95Ms: 0, minMs: 0, maxMs: 0, meanMs: 0 });
  });

  test('bench returns p50/p95 shape for all benchmarks', async () => {
    const result = await runBench({ root, runs: 3, warmup: 1 });
    assert.equal(result.ok, true);
    assert.deepEqual(result.workload, { runs: 3, warmup: 1 });
    assert.deepEqual(Object.keys(result.benchmarks), BENCH_NAMES);
    for (const name of BENCH_NAMES) {
      const b = result.benchmarks[name];
      assert.equal(b.samples, 3);
      for (const key of ['p50Ms', 'p95Ms', 'minMs', 'maxMs', 'meanMs']) {
        assert.equal(typeof b[key], 'number', `${name}.${key}`);
        assert.ok(Number.isFinite(b[key]) && b[key] >= 0, `${name}.${key}`);
      }
      assert.ok(b.p50Ms <= b.p95Ms);
    }
  });

  test('committed baseline has no volatile fields and meaningful budgets', () => {
    const baselinePath = join(root, BENCH_BASELINE_REL);
    assert.ok(existsSync(baselinePath));
    const raw = readFileSync(baselinePath, 'utf8');
    assert.ok(!/\d{4}-\d{2}-\d{2}T/.test(raw), 'baseline must not contain timestamps');
    assert.ok(!raw.includes(hostname()), 'baseline must not contain hostname');
    const baseline = JSON.parse(raw);
    assert.equal(baseline.schema, 1);
    assert.equal(baseline.policy.checkAttempts, 3);
    assert.deepEqual(baseline.policy.benchmarks, BENCH_POLICY);
    assert.match(baseline.note, /budget = max\(reference \* factor, noise floor\)/);
    assert.match(baseline.note, /8x reference/);
    assert.deepEqual(Object.keys(baseline.benchmarks), BENCH_NAMES);
    for (const name of BENCH_NAMES) {
      const entry = baseline.benchmarks[name];
      const policy = BENCH_POLICY[name];
      const expectedP50 = Math.max(entry.referenceP50Ms * policy.p50Factor, policy.minP50Ms);
      const expectedP95 = Math.max(entry.referenceP95Ms * policy.p95Factor, policy.minP95Ms);
      assert.ok(Math.abs(entry.budgetP50Ms - Math.ceil(expectedP50 * 10) / 10) <= 0.11, `${name} p50 budget mismatch`);
      assert.ok(Math.abs(entry.budgetP95Ms - Math.ceil(expectedP95 * 10) / 10) <= 0.11, `${name} p95 budget mismatch`);
    }
    assert.equal(baseline.benchmarks.route.budgetP50Ms, 2);
    assert.equal(baseline.benchmarks.route.budgetP95Ms, 5);
    assert.ok(baseline.benchmarks.search.budgetP50Ms <= 40, 'search p50 budget should be tighter than old 100ms floor');
    assert.ok(baseline.benchmarks.search.budgetP95Ms <= 80, 'search p95 budget should be tighter than old 200ms floor');
  });

  test('checkBaseline and mergeBestBenchmarks are deterministic on synthetic samples', () => {
    const synthetic = {
      search: { samples: 3, p50Ms: 2, p95Ms: 4, minMs: 1, maxMs: 4, meanMs: 2.5 },
      route: { samples: 3, p50Ms: 0.5, p95Ms: 1, minMs: 0.4, maxMs: 1, meanMs: 0.6 },
      index_load: { samples: 3, p50Ms: 20, p95Ms: 30, minMs: 18, maxMs: 30, meanMs: 22 },
      mcp_message: { samples: 3, p50Ms: 15, p95Ms: 25, minMs: 14, maxMs: 25, meanMs: 18 },
    };
    const baseline = buildBaseline(synthetic, { runs: 3, warmup: 1 });
    assert.equal(baseline.schema, 1);
    assert.deepEqual(baseline.policy.benchmarks, BENCH_POLICY);

    const tiny = {
      search: { samples: 3, p50Ms: 2, p95Ms: 4 },
      route: { samples: 3, p50Ms: 0.05, p95Ms: 0.06 },
      index_load: { samples: 3, p50Ms: 20, p95Ms: 30 },
      mcp_message: { samples: 3, p50Ms: 15, p95Ms: 25 },
    };
    const tinyBaseline = buildBaseline(tiny, { runs: 3, warmup: 1 });
    assert.equal(tinyBaseline.benchmarks.search.budgetP50Ms, 16);
    assert.equal(tinyBaseline.benchmarks.search.budgetP95Ms, 32);
    assert.equal(tinyBaseline.benchmarks.route.budgetP50Ms, 2);
    assert.equal(tinyBaseline.benchmarks.route.budgetP95Ms, 5);
    assert.equal(tinyBaseline.benchmarks.index_load.budgetP50Ms, 160);
    assert.equal(tinyBaseline.benchmarks.index_load.budgetP95Ms, 240);
    assert.equal(tinyBaseline.benchmarks.mcp_message.budgetP50Ms, 120);
    assert.equal(tinyBaseline.benchmarks.mcp_message.budgetP95Ms, 200);
    const boundary = structuredClone(tiny);
    boundary.index_load.p50Ms = tinyBaseline.benchmarks.index_load.budgetP50Ms;
    boundary.search.p95Ms = tinyBaseline.benchmarks.search.budgetP95Ms;
    boundary.route.p50Ms = tinyBaseline.benchmarks.route.budgetP50Ms;
    boundary.mcp_message.p95Ms = tinyBaseline.benchmarks.mcp_message.budgetP95Ms;
    assert.equal(checkBaseline(boundary, tinyBaseline).ok, true, 'exact budgets are allowed');
    const regressions = structuredClone(tiny);
    regressions.search.p50Ms = tiny.search.p50Ms * 20;
    regressions.route.p50Ms = tiny.route.p50Ms * 50;
    const regressionCheck = checkBaseline(regressions, tinyBaseline);
    assert.equal(regressionCheck.ok, false);
    assert.ok(regressionCheck.failures.some((f) => f.startsWith('search:')));
    assert.ok(regressionCheck.failures.some((f) => f.startsWith('route:')));
    const indexBoundary = structuredClone(tiny);
    indexBoundary.index_load.p50Ms = tiny.index_load.p50Ms * 8;
    assert.equal(checkBaseline(indexBoundary, tinyBaseline).ok, true);
    indexBoundary.index_load.p50Ms = tinyBaseline.benchmarks.index_load.budgetP50Ms + 0.1;
    assert.equal(checkBaseline(indexBoundary, tinyBaseline).ok, false);

    const ok = checkBaseline(synthetic, baseline, { root, baselinePath: join(root, BENCH_BASELINE_REL) });
    assert.equal(ok.ok, true, JSON.stringify(ok));
    assert.deepEqual(ok.failures, []);
    assert.deepEqual(Object.keys(ok.checked), BENCH_NAMES);

    const slow = structuredClone(synthetic);
    slow.index_load.p50Ms = baseline.benchmarks.index_load.budgetP50Ms + 1;
    const failed = checkBaseline(slow, baseline, { root, baselinePath: join(root, BENCH_BASELINE_REL) });
    assert.equal(failed.ok, false);
    assert.ok(failed.failures.some((f) => f.includes('index_load')));
    assert.equal(failed.checked.index_load.ok, false);

    const missing = structuredClone(synthetic);
    delete missing.route;
    assert.equal(checkBaseline(missing, baseline).ok, false);
    assert.equal(checkBaseline(synthetic, { schema: 1, benchmarks: {} }).ok, false);
    assert.equal(checkBaseline(synthetic, null).ok, false);
    const zero = buildBaseline(synthetic);
    for (const name of BENCH_NAMES) { zero.benchmarks[name].budgetP50Ms = 0; zero.benchmarks[name].budgetP95Ms = 0; }
    assert.equal(checkBaseline(synthetic, zero).ok, false);

    const merged = mergeBestBenchmarks([
      synthetic,
      { ...synthetic, search: { ...synthetic.search, p50Ms: 1, p95Ms: 2 }, route: { ...synthetic.route, p50Ms: 0.7, p95Ms: 2 } },
    ]);
    assert.equal(merged.search.p95Ms, 2);
    assert.equal(merged.route.p95Ms, 1);
    assert.equal(merged.index_load.p95Ms, 30);
  });

  test('live --check tolerates machine timing with batched floors and retries', async () => {
    const result = await runBench({ root, runs: 3, warmup: 1, check: true });
    assert.equal(result.ok, true, JSON.stringify(result.baseline));
    assert.equal(result.baseline.ok, true);
    assert.equal(result.baseline.file, BENCH_BASELINE_REL);
    assert.ok(result.baseline.attempts >= 1 && result.baseline.attempts <= 3);
    assert.deepEqual(Object.keys(result.baseline.checked), BENCH_NAMES);
    assert.equal(result.baseline.failures.length, 0);
  });

  test('--check fails against a tampered/missing baseline and CLI exits 1', async (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'bloodlang-bench-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const obsDir = join(dir, 'obs');
    const tampered = join(dir, 'tampered-baseline.json');
    const baseline = readJson(join(root, BENCH_BASELINE_REL));
    for (const name of BENCH_NAMES) {
      baseline.benchmarks[name].budgetP50Ms = 0;
      baseline.benchmarks[name].budgetP95Ms = 0;
    }
    writeFileSync(tampered, JSON.stringify(baseline, null, 2), 'utf8');
    const env = { BLOODLANG_OBSERVABILITY_DIR: obsDir };

    const tamperedResult = await runBench({ root, runs: 2, warmup: 0, check: true, baselinePath: tampered, checkAttempts: 1 });
    assert.equal(tamperedResult.ok, false);
    assert.equal(tamperedResult.baseline.ok, false);
    assert.ok(tamperedResult.baseline.failures.length > 0);
    const cliTampered = runCli(['bench', '--check', '--json', '--runs', '1', '--warmup', '0', '--baseline', tampered], env);
    assert.equal(cliTampered.status, 1);
    const parsedTampered = JSON.parse(cliTampered.stdout);
    assert.equal(parsedTampered.ok, false);
    assert.equal(parsedTampered.baseline.ok, false);

    const missingPath = join(dir, 'missing-baseline.json');
    const cliMissing = runCli(['bench', '--check', '--json', '--runs', '1', '--warmup', '0', '--baseline', missingPath], env);
    assert.equal(cliMissing.status, 1);
    const parsedMissing = JSON.parse(cliMissing.stdout);
    assert.equal(parsedMissing.ok, false);
    assert.match(parsedMissing.baseline.error, /baseline missing/);

    for (const args of [
      ['bench', '--runs', 'abc'],
      ['bench', '--runs', '0'],
      ['bench', '--warmup', '-1'],
      ['bench', '--bogus'],
      ['bench', '--runs'],
    ]) {
      const res = runCli(args, env);
      assert.equal(res.status, 2, `${args.join(' ')} should exit 2`);
    }
  });

  test('--write-baseline writes a reproducible baseline without timestamps', async (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'bloodlang-bench-write-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const out = join(dir, 'baseline.json');
    const result = await runBench({ root, runs: 2, warmup: 0, baselinePath: out, writeBaseline: true });
    assert.equal(result.ok, true);
    assert.equal(result.written.file, basename(out));
    assert.ok(existsSync(out));
    const raw = readFileSync(out, 'utf8');
    assert.ok(!/\d{4}-\d{2}-\d{2}T/.test(raw));
    const parsed = JSON.parse(raw);
    assert.equal(parsed.schema, 1);
    assert.deepEqual(Object.keys(parsed.benchmarks), BENCH_NAMES);
    for (const name of BENCH_NAMES) {
      assert.ok(parsed.benchmarks[name].budgetP50Ms >= parsed.benchmarks[name].referenceP50Ms);
      assert.ok(parsed.benchmarks[name].budgetP95Ms >= parsed.benchmarks[name].referenceP95Ms);
    }
    const checked = await runBench({ root, runs: 2, warmup: 0, baselinePath: out, check: true, checkAttempts: 1 });
    assert.equal(checked.ok, true, JSON.stringify(checked.baseline));
  });
});

describe('trace CLI', () => {
  test('lists, reads, follows --last and handles missing/invalid runs', (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'bloodlang-obs-trace-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const env = { BLOODLANG_OBSERVABILITY_DIR: dir };

    const emptyDir = mkdtempSync(join(tmpdir(), 'bloodlang-obs-trace-empty-'));
    t.after(() => rmSync(emptyDir, { recursive: true, force: true }));
    const emptyEnv = { BLOODLANG_OBSERVABILITY_DIR: emptyDir };
    const emptyList = runCli(['trace', '--list', '--json'], emptyEnv);
    assert.equal(emptyList.status, 0, emptyList.stderr);
    assert.deepEqual(JSON.parse(emptyList.stdout), []);
    const emptyDir2 = mkdtempSync(join(tmpdir(), 'bloodlang-obs-trace-empty2-'));
    t.after(() => rmSync(emptyDir2, { recursive: true, force: true }));
    const noLast = runCli(['trace', '--last', '--json'], { BLOODLANG_OBSERVABILITY_DIR: emptyDir2 });
    assert.equal(noLast.status, 1);
    assert.match(noLast.stderr, /no traces/);

    const status = runCli(['status'], env);
    assert.equal(status.status, 0, status.stderr);
    const route = runCli(['route', 'make a film in bloodshot'], env);
    assert.equal(route.status, 0, route.stderr);

    const last = runCli(['trace', '--last', '--json'], env);
    assert.equal(last.status, 0, last.stderr);
    const lastRun = JSON.parse(last.stdout);
    assert.equal(lastRun.name, 'cli.route');
    assert.equal(lastRun.status, 'ok');
    assert.ok(lastRun.spans.some((s) => s.name === 'command.start'));
    assert.ok(lastRun.spans.some((s) => s.name === 'command.end'));
    const endSpan = lastRun.spans.find((s) => s.name === 'command.end');
    assert.equal(typeof endSpan.durationMs, 'number');
    assert.equal(endSpan.counters.exitCode, 0);
    const startSpan = lastRun.spans.find((s) => s.name === 'command.start');
    assert.ok(Array.isArray(startSpan.attrs.args));
    assert.ok(startSpan.attrs.args.every((a) => typeof a === 'string'));

    const list = runCli(['trace', '--list', '--json'], env);
    assert.equal(list.status, 0, list.stderr);
    const runs = JSON.parse(list.stdout);
    assert.ok(runs.length >= 2);
    assert.ok(runs.some((r) => r.name === 'cli.route'));
    assert.ok(runs.some((r) => r.name === 'cli.status'));
    for (const run of runs) {
      assert.equal(typeof run.runId, 'string');
      assert.ok(run.spanCount >= 2);
      assert.ok(['ok', 'error'].includes(run.status));
    }

    const routeRun = runs.find((r) => r.name === 'cli.route');
    const explicit = runCli(['trace', routeRun.runId, '--json'], env);
    assert.equal(explicit.status, 0, explicit.stderr);
    const trace = JSON.parse(explicit.stdout);
    assert.equal(trace.runId, routeRun.runId);
    assert.equal(trace.name, 'cli.route');
    assert.equal(trace.spans.length, 2);

    const missing = runCli(['trace', 'no-such-run-id', '--json'], env);
    assert.equal(missing.status, 1);
    assert.match(missing.stderr, /trace not found/);
    const invalid = runCli(['trace', '../escape', '--json'], env);
    assert.equal(invalid.status, 2);
    const conflict = runCli(['trace', '--list', '--last'], env);
    assert.equal(conflict.status, 2);
  });

  test('CLI traces command.start/end, redacts args, and records failures', (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'bloodlang-obs-cli-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const env = { BLOODLANG_OBSERVABILITY_DIR: dir };

    const route = runCli(['route', 'confidential task about bloodshot'], env);
    assert.equal(route.status, 0, route.stderr);
    assert.equal(JSON.parse(route.stdout).skill, 'bloodlang-ecosystem');

    const fail = runCli(['read', 'no-such-file.md'], env);
    assert.equal(fail.status, 2);

    const traceDir = join(dir, 'traces');
    const files = readdirSync(traceDir).filter((f) => f.endsWith('.jsonl'));
    assert.ok(files.length >= 2);
    const spans = files.flatMap((f) => readJsonl(join(traceDir, f)));
    const starts = spans.filter((s) => s.name === 'command.start');
    const ends = spans.filter((s) => s.name === 'command.end');
    assert.ok(starts.length >= 2);
    assert.ok(ends.length >= 2);
    for (const span of [...starts, ...ends]) {
      assert.equal(span.service, 'bloodlang-cli');
      assert.equal(typeof span.durationMs, 'number');
      assert.ok(['ok', 'error'].includes(span.status));
    }
    const failedEnd = ends.find((s) => s.counters.exitCode === 2);
    assert.ok(failedEnd);
    assert.equal(failedEnd.status, 'error');
    const routeStart = starts.find((s) => s.attrs.command === 'route');
    assert.ok(routeStart);
    assert.ok(Array.isArray(routeStart.attrs.args));
    const rawTrace = allTraceText(dir);
    assert.ok(!rawTrace.includes('confidential task about bloodshot'));
    assert.ok(!rawTrace.includes(root), 'trace must not contain the absolute package path');
  });

  test('unknown CLI command maps to a safe label and never leaks raw argv[0] into traces', (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'bloodlang-obs-unknown-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const env = { BLOODLANG_OBSERVABILITY_DIR: dir };
    const secretArg = 'ghp_abcdefghijklmnopqrstuvwxyz123456';
    const pathArg = '/home/alice/private/file.txt';

    const first = runCli([secretArg], env);
    assert.equal(first.status, 2);
    assert.ok(!first.stderr.includes(secretArg), 'unknown-command stderr must not echo a secret');
    const second = runCli([pathArg], env);
    assert.equal(second.status, 2);
    assert.ok(!second.stderr.includes(pathArg), 'unknown-command stderr must not echo a raw path');
    const spacedPath = '/home/alice/My Secret File.pdf';
    const third = runCli([spacedPath], env);
    assert.equal(third.status, 2);
    for (const leaked of ['/home/alice', 'My Secret', 'File.pdf']) assert.ok(!third.stderr.includes(leaked), `spaced path stderr leaked ${leaked}: ${third.stderr}`);
    assert.match(third.stderr, /<path>/);
    const quoted = runCli([`"${spacedPath}"`], env);
    assert.equal(quoted.status, 2);
    for (const leaked of ['/home/alice', 'My Secret', 'File.pdf']) assert.ok(!quoted.stderr.includes(leaked), `quoted path stderr leaked ${leaked}: ${quoted.stderr}`);
    assert.match(quoted.stderr, /<path>/);

    const raw = allTraceText(dir);
    assert.ok(!raw.includes(spacedPath));
    assert.ok(!raw.includes('My Secret'));
    assert.ok(!raw.includes('File.pdf'));
    assert.ok(!raw.includes(secretArg));
    assert.ok(!raw.includes(pathArg));
    assert.ok(!raw.includes('/home/alice'));
    const traceFiles = readdirSync(join(dir, 'traces')).filter((n) => n.endsWith('.jsonl'));
    assert.ok(traceFiles.length >= 2);
    for (const name of traceFiles) assert.ok(!name.includes(secretArg) && !name.includes('alice'));
    const spans = traceFiles.flatMap((n) => readJsonl(join(dir, 'traces', n)));
    assert.ok(spans.length >= 4);
    for (const span of spans) {
      assert.equal(span.name === 'command.start' || span.name === 'command.end', true);
      assert.equal(span.attrs.command, 'unknown');
    }
    const metricFiles = readdirSync(join(dir, 'metrics')).filter((n) => n.endsWith('.json'));
    assert.ok(metricFiles.length >= 2);
    for (const name of metricFiles) assert.ok(!name.includes(secretArg) && !name.includes('alice'));
    for (const name of metricFiles) {
      const metrics = readJson(join(dir, 'metrics', name));
      assert.equal(metrics.name, 'cli.unknown');
    }

    const list = runCli(['trace', '--list', '--json'], env);
    assert.equal(list.status, 0, list.stderr);
    assert.ok(!list.stdout.includes(secretArg));
    assert.ok(!list.stdout.includes(pathArg));
    assert.ok(!list.stdout.includes(spacedPath));
    assert.ok(!list.stdout.includes('My Secret'));
    assert.ok(!list.stdout.includes('File.pdf'));
    const runs = JSON.parse(list.stdout);
    assert.ok(runs.length >= 2);
    for (const run of runs) assert.equal(run.name, 'cli.unknown');
  });

  test('trace validates span records, skips symlinks, and reports malformed lines', (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'bloodlang-obs-corrupt-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const tracesDir = join(dir, 'traces');
    mkdirSync(tracesDir, { recursive: true });
    const validSpan = {
      schema: 1, type: 'span', runId: 'valid-run', spanId: 's-1', parentId: null, parentRunId: null,
      name: 'command.start', service: 'unit-test', startTs: '2026-01-01T00:00:00.000Z',
      endTs: '2026-01-01T00:00:00.010Z', durationMs: 10, status: 'ok', attrs: { command: 'status' }, counters: {},
    };
    writeFileSync(join(tracesDir, 'valid-run.jsonl'), [
      JSON.stringify(validSpan),
      'not valid json',
      JSON.stringify({ foo: 'bar' }),
      JSON.stringify({ ...validSpan, spanId: 's-2', durationMs: 'ten' }),
    ].join('\n') + '\n', 'utf8');
    writeFileSync(join(tracesDir, 'garbage-run.jsonl'), [
      JSON.stringify({ hello: 'world' }),
      '{ bad json',
    ].join('\n') + '\n', 'utf8');
    writeFileSync(join(tracesDir, 'real-run.jsonl'), JSON.stringify({ ...validSpan, runId: 'real-run', spanId: 'real-1' }) + '\n', 'utf8');
    symlinkSync('valid-run.jsonl', join(tracesDir, 'link-run.jsonl'));

    const listed = listTraceRuns({ dir });
    const byId = new Map(listed.map((r) => [r.runId, r]));
    assert.ok(!byId.has('link-run'), 'symlinked trace files must not be listed');
    assert.ok(byId.has('real-run'));
    assert.equal(byId.get('valid-run').spanCount, 1);
    assert.equal(byId.get('valid-run').malformedLines, 3);
    assert.equal(byId.get('valid-run').warnings.length, 1);
    assert.match(byId.get('valid-run').warnings[0], /3 malformed/);
    assert.equal(byId.get('garbage-run').spanCount, 0);
    assert.equal(byId.get('garbage-run').malformedLines, 2);

    const readValid = readTraceRun('valid-run', { dir });
    assert.equal(readValid.spans.length, 1);
    assert.equal(readValid.malformedLines, 3);
    assert.ok(readValid.warnings.some((w) => w.includes('3 malformed')));
    const readGarbage = readTraceRun('garbage-run', { dir });
    assert.equal(readGarbage.spans.length, 0);
    assert.equal(readGarbage.malformedLines, 2);
    assert.ok(readGarbage.warnings.length >= 1);
    assert.equal(readTraceRun('link-run', { dir }), null, 'symlinked trace files must not be read');

    const env = { BLOODLANG_OBSERVABILITY_DIR: dir };
    const listJson = runCli(['trace', '--list', '--json'], env);
    assert.equal(listJson.status, 0, listJson.stderr);
    const runs = JSON.parse(listJson.stdout);
    assert.ok(!runs.some((r) => r.runId === 'link-run'));
    const validRun = runs.find((r) => r.runId === 'valid-run');
    assert.equal(validRun.malformedLines, 3);
    assert.equal(validRun.warnings.length, 1);
    const garbageRun = runs.find((r) => r.runId === 'garbage-run');
    assert.equal(garbageRun.spanCount, 0);
    assert.equal(garbageRun.malformedLines, 2);

    const readJsonCli = runCli(['trace', 'valid-run', '--json'], env);
    assert.equal(readJsonCli.status, 0, readJsonCli.stderr);
    const parsedRead = JSON.parse(readJsonCli.stdout);
    assert.equal(parsedRead.spans.length, 1);
    assert.equal(parsedRead.malformedLines, 3);
    assert.ok(parsedRead.warnings.length >= 1);

    const linkCli = runCli(['trace', 'link-run', '--json'], env);
    assert.equal(linkCli.status, 1);
    assert.match(linkCli.stderr, /trace not found/);

    const humanRead = runCli(['trace', 'valid-run'], env);
    assert.equal(humanRead.status, 0, humanRead.stderr);
    assert.match(humanRead.stderr, /warning:.*malformed/);
    const humanList = runCli(['trace', '--list'], env);
    assert.equal(humanList.status, 0, humanList.stderr);
    assert.match(humanList.stderr, /warning:.*malformed/);
    assert.match(humanList.stdout, /malformed=3/);
  });
});

describe('report', () => {
  test('report is deterministic byte-for-byte and aggregates all pillars', (t) => {
    const dirA = mkdtempSync(join(tmpdir(), 'bloodlang-report-a-'));
    const dirB = mkdtempSync(join(tmpdir(), 'bloodlang-report-b-'));
    t.after(() => rmSync(dirA, { recursive: true, force: true }));
    t.after(() => rmSync(dirB, { recursive: true, force: true }));
    const manifest = readJson(P.manifest);
    const fixedNow = () => Date.parse(manifest.generatedAt) + 1000;

    const reportA = runReport({ root, outDir: dirA, now: fixedNow });
    const reportB = runReport({ root, outDir: dirB, now: fixedNow });
    assert.deepEqual(reportA, reportB);
    const jsonA = readFileSync(join(dirA, 'health.json'), 'utf8');
    const jsonB = readFileSync(join(dirB, 'health.json'), 'utf8');
    const mdA = readFileSync(join(dirA, 'health.md'), 'utf8');
    const mdB = readFileSync(join(dirB, 'health.md'), 'utf8');
    assert.equal(jsonA, jsonB);
    assert.equal(mdA, mdB);
    assert.equal(jsonA, `${JSON.stringify(reportA, null, 2)}\n`);
    assert.ok(!jsonA.includes(dirA) && !jsonA.includes(dirB));
    assert.ok(!mdA.includes(dirA) && !mdA.includes(dirB));
    assert.ok(!jsonA.includes(hostname()));
    assert.ok(!mdA.includes(hostname()));
    assert.ok(!jsonA.includes(root), 'report must not include absolute repo path');

    const routingCount = readJson(join(root, 'evals/routing.json')).cases.length;
    const goldenCount = readJson(join(root, 'evals/golden-qa.json')).questions.length;
    const parsed = JSON.parse(jsonA);
    assert.equal(parsed.schema, 1);
    assert.equal(parsed.kind, 'bloodlang-health-report');
    assert.ok(['ok', 'warn', 'fail'].includes(parsed.status));
    assert.deepEqual(parsed.monitor.checks.map((c) => c.id), MONITOR_CHECK_IDS);
    assert.equal(parsed.monitor.maxAgeDays, 30);
    assert.equal(parsed.eval.total, routingCount + goldenCount);
    assert.equal(parsed.eval.fail, 0);
    assert.equal(parsed.eval.routing.total, routingCount);
    assert.equal(parsed.eval.golden.total, goldenCount);
    const currentManifest = readJson(P.manifest);
    assert.equal(parsed.provenance.lockedSources, Object.keys(readJson(P.lock).sources).length);
    assert.equal(parsed.provenance.manifestSources, currentManifest.sources.length);
    assert.equal(parsed.provenance.counts.files, currentManifest.counts.files);
    assert.equal(parsed.provenance.provenanceDocument, true);
    assert.ok(parsed.provenance.index.sections > 2000);
    assert.deepEqual(Object.keys(parsed.pillars), ['monitor', 'measure', 'trace', 'observe', 'test']);
    for (const info of Object.values(parsed.pillars)) {
      assert.equal(info.covered, true);
      assert.equal(typeof info.command, 'string');
      assert.equal(typeof info.evidence, 'string');
    }
    assert.deepEqual(parsed.coverage, { covered: 5, total: 5 });
    assert.match(mdA, /# Blood SuperSkill Health Report/);
    assert.match(mdA, /## Pillar coverage/);
    assert.match(mdA, /\| monitor \| yes \|/);
  });

  test('CLI report --json writes health.json and health.md with matching stdout', (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'bloodlang-report-cli-'));
    const obsDir = mkdtempSync(join(tmpdir(), 'bloodlang-obs-report-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    t.after(() => rmSync(obsDir, { recursive: true, force: true }));
    const res = runCli(['report', '--json', '--out', dir], { BLOODLANG_OBSERVABILITY_DIR: obsDir });
    assert.equal(res.status, 0, res.stderr);
    const parsed = JSON.parse(res.stdout);
    const fileJson = readFileSync(join(dir, 'health.json'), 'utf8');
    assert.deepEqual(JSON.parse(fileJson), parsed);
    assert.equal(res.stdout.trim(), fileJson.trim());
    const md = readFileSync(join(dir, 'health.md'), 'utf8');
    assert.match(md, /# Blood SuperSkill Health Report/);
    assert.ok(!fileJson.includes(dir));
  });

  test('report exits 1 on fail and exits 0 with status warn on stale fixture', (t) => {
    const obsDir = mkdtempSync(join(tmpdir(), 'bloodlang-obs-report-status-'));
    const warnOut = mkdtempSync(join(tmpdir(), 'bloodlang-report-warn-'));
    const failOut = mkdtempSync(join(tmpdir(), 'bloodlang-report-fail-'));
    const libOut = mkdtempSync(join(tmpdir(), 'bloodlang-report-libwarn-'));
    t.after(() => rmSync(obsDir, { recursive: true, force: true }));
    t.after(() => rmSync(warnOut, { recursive: true, force: true }));
    t.after(() => rmSync(failOut, { recursive: true, force: true }));
    t.after(() => rmSync(libOut, { recursive: true, force: true }));
    const env = { BLOODLANG_OBSERVABILITY_DIR: obsDir };

    const stale = makeFixture(t, { generatedAt: '2025-01-01T00:00:00.000Z' });
    const warnRes = runCli(['report', '--json', '--out', warnOut, '--root', stale], env);
    assert.equal(warnRes.status, 0, warnRes.stderr);
    const warnReport = JSON.parse(warnRes.stdout);
    assert.equal(warnReport.status, 'warn');
    assert.equal(warnReport.monitor.status, 'warn');
    assert.equal(warnReport.monitor.ok, true);
    assert.equal(warnReport.monitor.checks.find((c) => c.id === 'freshness').status, 'warn');
    assert.equal(warnReport.eval.ok, true);
    assert.ok(existsSync(join(warnOut, 'health.json')));
    assert.ok(existsSync(join(warnOut, 'health.md')));

    const fresh = makeFixture(t);
    const later = FIXED_NOW_MS + 40 * 24 * 60 * 60 * 1000;
    const libWarn = runReport({ root: fresh, outDir: libOut, now: () => later });
    assert.equal(libWarn.status, 'warn');
    assert.equal(libWarn.monitor.status, 'warn');
    assert.equal(libWarn.monitor.ok, true);
    assert.equal(libWarn.monitor.checks.find((c) => c.id === 'freshness').status, 'warn');

    const broken = makeFixture(t);
    writeFileSync(join(broken, 'knowledge', 'manifest.json'), '{ broken json', 'utf8');
    const failRes = runCli(['report', '--json', '--out', failOut, '--root', broken], env);
    assert.equal(failRes.status, 1);
    const failReport = JSON.parse(failRes.stdout);
    assert.equal(failReport.status, 'fail');
    assert.equal(failReport.monitor.ok, false);
    assert.ok(failReport.monitor.checks.find((c) => c.id === 'manifest').status === 'fail');
    assert.ok(existsSync(join(failOut, 'health.json')));
    assert.ok(existsSync(join(failOut, 'health.md')));
  });
});

describe('MCP instrumentation', () => {
  test('stdio server stays pure JSON-RPC and traces redacted tool spans', (t) => {
    const obsDir = mkdtempSync(join(tmpdir(), 'bloodlang-obs-mcp-'));
    t.after(() => rmSync(obsDir, { recursive: true, force: true }));
    const env = { ...process.env, BLOODLANG_OBSERVABILITY_DIR: obsDir };
    const messages = [
      { jsonrpc: '2.0', id: 1, method: 'initialize', params: { protocolVersion: '2025-06-18' } },
      { jsonrpc: '2.0', id: 2, method: 'tools/list', params: {} },
      { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'bloodlang_route', arguments: { task: 'confidential task about bloodshot' } } },
      { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'bloodlang_search', arguments: { query: 'secret query bloodshot', scope: 'ecosystem', limit: 2 } } },
      { jsonrpc: '2.0', id: 5, method: 'tools/call', params: { name: 'bloodlang_guide', arguments: { topic: 'ownership' } } },
      { jsonrpc: '2.0', id: 6, method: 'tools/call', params: { name: 'bloodlang_read', arguments: { path: 'knowledge/upstream/blood-core/docs/guide/missing-card.md' } } },
      { jsonrpc: '2.0', id: 7, method: 'tools/call', params: { name: 'bloodlang_read', arguments: { path: '../../etc/passwd' } } },
      { jsonrpc: '2.0', id: 8, method: 'tools/call', params: { name: 'nope', arguments: { query: 'hidden' } } },
    ];
    const input = messages.map((m) => JSON.stringify(m)).join('\n') + '\n';
    const child = spawnSync(process.execPath, [join(root, 'mcp', 'server.mjs')], {
      cwd: root,
      env,
      input,
      encoding: 'utf8',
      timeout: 60000,
    });
    assert.equal(child.status, 0, child.stderr);
    assert.equal(child.stderr, '', 'MCP server must not print logs to stderr');
    const lines = child.stdout.split('\n').filter(Boolean);
    assert.equal(lines.length, 8, 'stdout must contain exactly one JSON-RPC response per request');
    const responses = lines.map((line) => {
      const parsed = JSON.parse(line);
      assert.equal(parsed.jsonrpc, '2.0');
      return parsed;
    });
    assert.deepEqual(responses.map((r) => r.id), [1, 2, 3, 4, 5, 6, 7, 8]);
    assert.ok(responses[7].error, 'unknown tool must still be a JSON-RPC error response');
    assert.equal(JSON.parse(responses[2].result.content[0].text).skill, 'bloodlang-ecosystem');

    const traceDir = join(obsDir, 'traces');
    assert.ok(existsSync(traceDir));
    const files = readdirSync(traceDir).filter((f) => f.endsWith('.jsonl'));
    assert.equal(files.length, 6, 'one run per traced tool call (including failing calls)');
    const spans = files.flatMap((f) => readJsonl(join(traceDir, f)));
    const byName = new Map(spans.map((s) => [s.name, s]));
    assert.ok(byName.has('tool.bloodlang_route'));
    assert.ok(byName.has('tool.bloodlang_search'));
    assert.ok(byName.has('tool.bloodlang_guide'));
    assert.ok(byName.has('tool.bloodlang_read'));
    assert.ok(byName.has('tool.unknown'));
    const routeSpan = byName.get('tool.bloodlang_route');
    assert.equal(routeSpan.status, 'ok');
    assert.equal(typeof routeSpan.durationMs, 'number');
    assert.match(routeSpan.attrs.args.task, /^\[redacted /);
    const searchSpan = byName.get('tool.bloodlang_search');
    assert.equal(searchSpan.status, 'ok');
    assert.match(searchSpan.attrs.args.query, /^\[redacted /);
    assert.equal(searchSpan.attrs.args.scope, 'ecosystem');
    assert.equal(searchSpan.attrs.args.limit, 2);
    const readSpans = spans.filter((s) => s.name === 'tool.bloodlang_read');
    assert.equal(readSpans.length, 2);
    for (const s of readSpans) {
      assert.equal(s.status, 'error');
      assert.equal(typeof s.error, 'string');
      assert.match(s.attrs.args.path, /^\[redacted /);
    }
    const unknownSpan = byName.get('tool.unknown');
    assert.equal(unknownSpan.status, 'error');
    assert.equal(unknownSpan.attrs.tool, 'unknown');
    assert.equal(unknownSpan.attrs.args.query, undefined);
    assert.equal(unknownSpan.attrs.args.__redactedKeys, 1);
    assert.ok(!JSON.stringify(unknownSpan.attrs.args).includes('hidden'));

    const raw = allTraceText(obsDir);
    for (const secret of ['confidential task about bloodshot', 'secret query bloodshot', 'missing-card.md', '../../etc/passwd', 'hidden']) {
      assert.ok(!raw.includes(secret), `trace leaked: ${secret}`);
    }
    for (const file of files) {
      const runId = file.slice(0, -'.jsonl'.length);
      assert.ok(existsSync(join(obsDir, 'metrics', `${runId}.json`)), `missing metrics for ${runId}`);
    }
  });

  test('handleMessage traces by default and skips tracing with trace:false', async (t) => {
    const obsDir = mkdtempSync(join(tmpdir(), 'bloodlang-obs-direct-'));
    const quietDir = mkdtempSync(join(tmpdir(), 'bloodlang-obs-quiet-'));
    t.after(() => rmSync(obsDir, { recursive: true, force: true }));
    t.after(() => rmSync(quietDir, { recursive: true, force: true }));
    const previous = process.env.BLOODLANG_OBSERVABILITY_DIR;
    try {
      process.env.BLOODLANG_OBSERVABILITY_DIR = obsDir;
      const res = await handleMessage({
        jsonrpc: '2.0',
        id: 1,
        method: 'tools/call',
        params: { name: 'bloodlang_route', arguments: { task: 'secret bloodshot film task' } },
      });
      assert.equal(JSON.parse(res.result.content[0].text).skill, 'bloodlang-ecosystem');
      const runs = listTraceRuns({ dir: obsDir });
      assert.equal(runs.length, 1);
      assert.equal(runs[0].name, 'tool.bloodlang_route');
      const trace = readTraceRun(runs[0].runId, { dir: obsDir });
      assert.equal(trace.spans.length, 1);
      assert.equal(trace.spans[0].name, 'tool.bloodlang_route');
      assert.equal(trace.spans[0].status, 'ok');
      assert.ok(!allTraceText(obsDir).includes('secret bloodshot film task'));

      process.env.BLOODLANG_OBSERVABILITY_DIR = quietDir;
      await handleMessage({
        jsonrpc: '2.0', id: 2, method: 'tools/call',
        params: { name: 'bloodlang_status', arguments: {} },
      }, { trace: false });
      assert.equal(existsSync(join(quietDir, 'traces')), false);
    } finally {
      if (previous === undefined) delete process.env.BLOODLANG_OBSERVABILITY_DIR;
      else process.env.BLOODLANG_OBSERVABILITY_DIR = previous;
    }
  });

  test('MCP validates scope and redacts non-enum, extra and unknown-tool args', (t) => {
    const obsDir = mkdtempSync(join(tmpdir(), 'bloodlang-obs-mcp-scope-'));
    t.after(() => rmSync(obsDir, { recursive: true, force: true }));
    const env = { ...process.env, BLOODLANG_OBSERVABILITY_DIR: obsDir };
    const messages = [
      { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'bloodlang_search', arguments: { query: 'ownership', scope: 'not-a-scope' } } },
      { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'bloodlang_search', arguments: { query: 'ownership view clone', scope: 'guide', limit: 2, name: 'raw-name-value', command: 'raw-command-value', token: 'ghp_abcdefghijklmnop', extra: { nested: 'raw-nested-value' } } } },
      { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'nope', arguments: { query: 'raw-query-value', scope: 'guide', name: 'raw-name-two', command: 'raw-command-two', nested: { secret: 'raw-nested-two' } } } },
      { jsonrpc: '2.0', id: 4, method: 'tools/call', params: { name: 'bloodlang_search', arguments: { query: 'ownership' } } },
    ];
    const input = messages.map((m) => JSON.stringify(m)).join('\n') + '\n';
    const child = spawnSync(process.execPath, [join(root, 'mcp', 'server.mjs')], {
      cwd: root, env, input, encoding: 'utf8', timeout: 60000,
    });
    assert.equal(child.status, 0, child.stderr);
    assert.equal(child.stderr, '');
    const lines = child.stdout.split('\n').filter(Boolean);
    assert.equal(lines.length, 4);
    const responses = lines.map((l) => JSON.parse(l));
    assert.deepEqual(responses.map((r) => r.id), [1, 2, 3, 4]);
    assert.equal(responses[0].error.code, -32602);
    assert.ok(!responses[0].error.message.includes('not-a-scope'));
    assert.equal(responses[1].error.code, -32602);
    assert.match(responses[1].error.message, /unknown argument/);
    assert.equal(responses[1].result, undefined);
    assert.equal(responses[2].error.code, -32602);
    assert.equal(JSON.parse(responses[3].result.content[0].text).scope, 'all', 'search without scope keeps default all');

    const traceDir = join(obsDir, 'traces');
    const files = readdirSync(traceDir).filter((n) => n.endsWith('.jsonl'));
    assert.equal(files.length, 4);
    const spans = files.flatMap((n) => readJsonl(join(traceDir, n)));
    const searchSpans = spans.filter((s) => s.name === 'tool.bloodlang_search');
    assert.equal(searchSpans.length, 3);
    const invalidSpan = searchSpans.find((s) => s.status === 'error' && typeof s.attrs.args.scope === 'string' && s.attrs.args.scope.startsWith('[redacted'));
    assert.ok(invalidSpan);
    assert.match(invalidSpan.attrs.args.query, /^\[redacted /);
    assert.match(invalidSpan.attrs.args.scope, /^\[redacted /);
    assert.ok(!JSON.stringify(invalidSpan.attrs.args).includes('not-a-scope'));
    const extraSpan = searchSpans.find((s) => s.attrs.args.limit === 2);
    assert.ok(extraSpan);
    assert.equal(extraSpan.status, 'error');
    assert.equal(extraSpan.error.includes('unknown argument'), true);
    assert.equal(extraSpan.attrs.args.scope, 'guide');
    assert.match(extraSpan.attrs.args.query, /^\[redacted /);
    assert.equal(extraSpan.attrs.args.name, undefined);
    assert.equal(extraSpan.attrs.args.command, undefined);
    assert.equal(extraSpan.attrs.args.token, undefined);
    assert.equal(extraSpan.attrs.args.extra, undefined);
    assert.equal(extraSpan.attrs.args.__redactedKeys, 4);
    const defaultScopeSpan = searchSpans.find((s) => s.status === 'ok' && s.attrs.args.limit === undefined);
    assert.ok(defaultScopeSpan);
    assert.equal(defaultScopeSpan.attrs.args.scope, undefined);
    const unknownSpan = spans.find((s) => s.name === 'tool.unknown');
    assert.ok(unknownSpan);
    assert.equal(unknownSpan.status, 'error');
    assert.equal(unknownSpan.attrs.tool, 'unknown');
    assert.deepEqual(unknownSpan.attrs.args, { __redactedKeys: 5 });

    const raw = allTraceText(obsDir);
    for (const secret of ['not-a-scope', 'raw-name-value', 'raw-command-value', 'ghp_abcdefghijklmnop', 'raw-nested-value', 'raw-query-value', 'raw-name-two', 'raw-command-two', 'raw-nested-two']) {
      assert.ok(!raw.includes(secret), `trace leaked: ${secret}`);
    }
  });

  test('unknown nonstandard MCP tool names map to fixed tool.unknown with no raw leak', (t) => {
    const obsDir = mkdtempSync(join(tmpdir(), 'bloodlang-obs-mcp-unknown-'));
    t.after(() => rmSync(obsDir, { recursive: true, force: true }));
    const env = { ...process.env, BLOODLANG_OBSERVABILITY_DIR: obsDir };
    const names = ['ghp_toolname_abcdefghijklmnop', 'tool-with-mysecret'];
    const messages = [
      { jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: names[0], arguments: { query: 'arg-secret-one' } } },
      { jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: names[1], arguments: { task: 'arg-secret-two', name: 'arg-secret-three' } } },
      { jsonrpc: '2.0', id: 3, method: 'tools/call', params: { name: 'bloodlang_status', arguments: {} } },
    ];
    const input = messages.map((m) => JSON.stringify(m)).join('\n') + '\n';
    const child = spawnSync(process.execPath, [join(root, 'mcp', 'server.mjs')], {
      cwd: root, env, input, encoding: 'utf8', timeout: 60000,
    });
    assert.equal(child.status, 0, child.stderr);
    assert.equal(child.stderr, '');
    const lines = child.stdout.split('\n').filter(Boolean);
    assert.equal(lines.length, 3);
    const responses = lines.map((l) => JSON.parse(l));
    assert.deepEqual(responses.map((r) => r.id), [1, 2, 3]);
    assert.equal(responses[0].error.code, -32602);
    assert.equal(responses[1].error.code, -32602);
    assert.equal(responses[0].error.message, 'unknown tool');
    assert.equal(responses[1].error.message, 'unknown tool');
    assert.ok(responses[2].result);

    const traceDir = join(obsDir, 'traces');
    const files = readdirSync(traceDir).filter((n) => n.endsWith('.jsonl'));
    assert.equal(files.length, 3);
    const spans = files.flatMap((n) => readJsonl(join(traceDir, n)));
    const unknownSpans = spans.filter((s) => s.name === 'tool.unknown');
    assert.equal(unknownSpans.length, 2);
    for (const span of unknownSpans) {
      assert.equal(span.status, 'error');
      assert.equal(span.attrs.tool, 'unknown');
      assert.ok(Object.prototype.hasOwnProperty.call(span.attrs.args, '__redactedKeys'));
    }
    assert.ok(spans.some((s) => s.name === 'tool.bloodlang_status' && s.status === 'ok'));
    const metricFiles = readdirSync(join(obsDir, 'metrics')).filter((n) => n.endsWith('.json'));
    assert.equal(metricFiles.length, 3);
    const metricNames = metricFiles.map((n) => readJson(join(obsDir, 'metrics', n)).name).sort();
    assert.deepEqual(metricNames, ['tool.bloodlang_status', 'tool.unknown', 'tool.unknown']);

    const raw = `${child.stdout}\n${child.stderr}\n${allTraceText(obsDir)}`;
    for (const leaked of [...names, 'arg-secret-one', 'arg-secret-two', 'arg-secret-three']) {
      assert.ok(!raw.includes(leaked), `leaked unknown tool data: ${leaked}`);
    }
  });
});