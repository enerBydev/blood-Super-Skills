import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { P, readJson } from '../tools/lib.mjs';

const root = P.root;
const workflowsDir = join(root, '.github', 'workflows');
const workflowFiles = readdirSync(workflowsDir).filter((name) => /\.ya?ml$/.test(name)).sort();
const pkg = readJson(join(root, 'package.json'));
const scripts = pkg.scripts ?? {};

// blood-sync.yml is owned by the parallel automation/release issue (#11) and
// still carries legacy @v4 action tags when Issue #10 lands. This exception is
// pinned to the exact file and exact legacy values so it cannot hide any other
// unpinned action; once #11 pins those two lines the exception becomes unused.
const LEGACY_UNPINNED = new Map([
  ['.github/workflows/blood-sync.yml', new Set(['actions/checkout@v4', 'actions/setup-node@v4'])],
]);

const PINNED_ACTION_RE = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*@[0-9a-f]{40}$/;
const ALLOWED_PERMISSION_KEYS = new Set([
  'actions', 'attestations', 'checks', 'contents', 'deployments', 'discussions',
  'id-token', 'issues', 'models', 'packages', 'pages', 'pull-requests',
  'repository-projects', 'security-events', 'statuses',
]);
const REQUIRED_CONCURRENCY = [
  '.github/workflows/ci.yml',
  '.github/workflows/pr-policy.yml',
  '.github/workflows/staging.yml',
  '.github/workflows/sync-main-to-develop.yml',
];

function detectYamlParser() {
  const py = spawnSync('python3', ['-c', 'import yaml'], { encoding: 'utf8' });
  if (py.status === 0) return 'python3';
  const rb = spawnSync('ruby', ['-e', "require 'yaml'; require 'json'"], { encoding: 'utf8' });
  if (rb.status === 0) return 'ruby';
  return null;
}

const yamlParser = detectYamlParser();
const PARSER_SKIP = yamlParser ? false : 'no YAML parser available (python3+PyYAML or Ruby YAML); static checks still run';

const parsedCache = new Map();
function parseWorkflow(file) {
  if (parsedCache.has(file)) return parsedCache.get(file);
  const abs = join(workflowsDir, file);
  let res;
  if (yamlParser === 'python3') {
    const code = [
      'import json, sys, yaml',
      'with open(sys.argv[1], encoding="utf-8") as fh:',
      '    print(json.dumps(yaml.safe_load(fh)))',
    ].join('\n');
    res = spawnSync('python3', ['-c', code, abs], { encoding: 'utf8', timeout: 20000 });
  } else if (yamlParser === 'ruby') {
    const code = "require 'yaml'; require 'json'; puts JSON.generate(YAML.safe_load(File.read(ARGV[0]), aliases: true))";
    res = spawnSync('ruby', ['-e', code, abs], { encoding: 'utf8', timeout: 20000 });
  } else {
    parsedCache.set(file, null);
    return null;
  }
  assert.equal(res.status, 0, file + ': YAML parse failed: ' + res.stderr);
  let data;
  try {
    data = JSON.parse(res.stdout);
  } catch (e) {
    assert.fail(file + ': YAML parser did not return JSON: ' + e.message);
  }
  assert.ok(data && typeof data === 'object' && !Array.isArray(data), file + ': workflow root must be a mapping');
  parsedCache.set(file, data);
  return data;
}

function readWorkflow(file) {
  return readFileSync(join(workflowsDir, file), 'utf8');
}

function workflowId(file) {
  return '.github/workflows/' + file;
}

function docsInternalViolations(file) {
  return nonCommentText(readWorkflow(file)).split('\n').filter((line) => /docs\/internal/.test(line)
    && !/^\s*test\s+!\s+-e\s+docs\/internal\//.test(line));
}

function nonCommentText(text) {
  return text.split(/\r?\n/).map((line) => (line.trimStart().startsWith('#') ? '' : line)).join('\n');
}

function bracketBalance(text) {
  const stack = [];
  const pairs = { '[': ']', '{': '}', '(': ')' };
  const closing = new Set(Object.values(pairs));
  let quote = null;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      if (ch === '\\') i++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") { quote = ch; continue; }
    if (ch === '#') {
      while (i < text.length && text[i] !== '\n') i++;
      continue;
    }
    if (pairs[ch]) stack.push(pairs[ch]);
    else if (closing.has(ch)) {
      if (stack.pop() !== ch) return false;
    }
  }
  return quote === null && stack.length === 0;
}

function actionPinErrors(id, usesValues) {
  const errors = [];
  const legacy = LEGACY_UNPINNED.get(id) ?? new Set();
  for (const value of usesValues) {
    if (typeof value !== 'string' || value.startsWith('./')) continue;
    if (PINNED_ACTION_RE.test(value)) continue;
    if (legacy.has(value)) continue;
    errors.push(id + ': action must be pinned to a full 40-hex commit SHA: ' + value);
  }
  return errors;
}

const PUBLISH_NPM_FORBIDDEN_LINE = "const forbidden = ['.github/', 'docs/internal/', 'tests/', 'evals/', 'reports/', 'node_modules/'];";

function allowedDocsInternalMention(id, line) {
  if (/^\s*test\s+!\s+-e\s+docs\/internal\//.test(line)) return true;
  return String(id).includes('publish-npm.yml') && line.trim() === PUBLISH_NPM_FORBIDDEN_LINE;
}

function rawUses(text) {
  const out = [];
  for (const line of text.split(/\r?\n/)) {
    const m = /^\s*(?:-\s+)?uses:\s*['"]?([^'"\s#]+)['"]?/.exec(line);
    if (m) out.push(m[1]);
  }
  return out;
}

function staticErrors(id, text) {
  const errors = [];
  if (text.includes('\t')) errors.push(id + ': YAML must not contain tabs');
  if (text.includes('\r')) errors.push(id + ': line endings must be LF');
  if (!/^name:\s+\S+/m.test(text)) errors.push(id + ': missing top-level name');
  if (!/^on:\s*$/m.test(text)) errors.push(id + ': missing top-level on trigger block');
  if (!/^jobs:\s*$/m.test(text)) errors.push(id + ': missing top-level jobs block');
  if (!/^permissions:\s*(?:\S.*)?$/m.test(text)) errors.push(id + ': missing top-level permissions block');
  errors.push(...actionPinErrors(id, rawUses(text)));
  const body = nonCommentText(text);
  for (const line of body.split('\n')) {
    if (/docs\/internal/.test(line) && !allowedDocsInternalMention(id, line)) {
      errors.push(id + ': references docs/internal outside a comment or absence assertion: ' + line.trim());
    }
  }
  if (/submodules:\s*(?:true|recursive)\b/i.test(body)) errors.push(id + ': submodules true/recursive would fetch private docs');
  if (/git\s+submodule\s+update[^\n]*--recursive/.test(body)) errors.push(id + ': recursive submodule update is forbidden');
  if (/git\s+submodule\s+update[^\n]*--all/.test(body)) errors.push(id + ': --all submodule update is forbidden');
  for (const m of body.matchAll(/git\s+submodule\s+update[^\n]*/g)) {
    if (!/\bdocs\/public\b/.test(m[0])) errors.push(id + ': git submodule update must target docs/public only: ' + m[0].trim());
  }
  if (/^\s*permissions:\s*write-all\s*$/m.test(body)) errors.push(id + ': permissions must not be write-all');
  if (/^\s*pull_request_target\s*:/m.test(body)
    && /(?:permissions:\s*write-all|\b(?:contents|pull-requests|issues|actions|packages|security-events|id-token|pages):\s*write\b)/.test(body)) {
    errors.push(id + ': pull_request_target with write permissions is forbidden');
  }
  for (const m of body.matchAll(/\bnpm\s+run(?:\s+--silent)?\s+([A-Za-z0-9:._-]+)/g)) {
    if (!Object.hasOwn(scripts, m[1])) errors.push(id + ': npm script not found in package.json: ' + m[1]);
  }
  if (/\bnpm\s+test\b/.test(body) && !Object.hasOwn(scripts, 'test')) errors.push(id + ': npm test script missing from package.json');
  for (const m of body.matchAll(/\bnode\s+([A-Za-z0-9_./-]+\.(?:mjs|js|cjs))\b/g)) {
    const relPath = m[1];
    if (relPath.startsWith('/')) continue;
    if (existsSync(join(root, relPath))) continue;
    const escaped = relPath.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const guard = new RegExp('(?:-f|test -f)\\s+' + escaped + '(?:\\s|;|$)');
    if (guard.test(body)) continue;
    errors.push(id + ': referenced node script is missing: ' + relPath);
  }
  if (/\bnode\s+--test\s+tests\/\*\.test\.mjs\b/.test(body) && !existsSync(join(root, 'tests'))) {
    errors.push(id + ': tests directory missing');
  }
  return errors;
}

function permissionErrors(perms, label) {
  const errors = [];
  if (perms === undefined) return [label + ': missing permissions block'];
  if (perms === 'write-all') return [label + ': permissions must not be write-all'];
  if (perms === 'read-all') return [];
  if (!perms || typeof perms !== 'object' || Array.isArray(perms)) return [label + ': permissions must be read-all or a scope mapping'];
  for (const [key, value] of Object.entries(perms)) {
    if (!ALLOWED_PERMISSION_KEYS.has(key)) errors.push(label + ': unknown permission scope ' + key);
    if (!['read', 'write', 'none'].includes(value)) errors.push(label + ': invalid permission value for ' + key + ': ' + String(value));
  }
  return errors;
}

function triggerOf(doc) {
  if (Object.hasOwn(doc, 'on')) return doc.on;
  if (Object.hasOwn(doc, 'true')) return doc.true;
  return undefined;
}

function triggerNames(on) {
  if (typeof on === 'string') return [on];
  if (Array.isArray(on)) return on.map(String);
  if (on && typeof on === 'object') return Object.keys(on);
  return [];
}

function triggerEvent(on, name) {
  if (!on || typeof on !== 'object' || Array.isArray(on)) return undefined;
  return on[name];
}

function hasTrigger(on, name) {
  return triggerNames(on).includes(name);
}

function branchesOf(on, name) {
  const ev = triggerEvent(on, name);
  if (!ev || typeof ev !== 'object') return null;
  const branches = ev.branches;
  if (typeof branches === 'string') return [branches];
  if (Array.isArray(branches)) return branches.map(String);
  return null;
}

function hasWritePermissions(perms) {
  if (perms === 'write-all') return true;
  if (!perms || typeof perms !== 'object' || Array.isArray(perms)) return false;
  return Object.values(perms).includes('write');
}

function hasAnyWrite(doc) {
  if (hasWritePermissions(doc.permissions)) return true;
  const jobs = doc.jobs && typeof doc.jobs === 'object' ? doc.jobs : {};
  return Object.values(jobs).some((job) => job && typeof job === 'object' && hasWritePermissions(job.permissions));
}

function collectSteps(doc) {
  const out = [];
  const jobs = doc.jobs && typeof doc.jobs === 'object' ? doc.jobs : {};
  for (const [jobId, job] of Object.entries(jobs)) {
    if (!job || typeof job !== 'object' || !Array.isArray(job.steps)) continue;
    for (const step of job.steps) out.push({ jobId, job, step });
  }
  return out;
}

function runText(job) {
  return (job.steps ?? []).map((step) => (typeof step.run === 'string' ? step.run : '')).join('\n');
}

function parsedErrors(id, doc) {
  const errors = [];
  if (typeof doc.name !== 'string' || !doc.name.trim()) errors.push(id + ': top-level name must be a non-empty string');
  const on = triggerOf(doc);
  if (on === undefined || on === null) errors.push(id + ': missing on trigger block');
  errors.push(...permissionErrors(doc.permissions, id + ' top-level'));
  const jobs = doc.jobs;
  if (!jobs || typeof jobs !== 'object' || Array.isArray(jobs) || Object.keys(jobs).length === 0) {
    errors.push(id + ': jobs must be a non-empty mapping');
  } else {
    for (const [jobId, job] of Object.entries(jobs)) {
      const label = id + ' job ' + jobId;
      if (!job || typeof job !== 'object' || Array.isArray(job)) { errors.push(label + ': must be a mapping'); continue; }
      if (!Object.hasOwn(job, 'runs-on')) errors.push(label + ': missing runs-on');
      if (!Array.isArray(job.steps) || job.steps.length === 0) errors.push(label + ': missing steps');
      if (Object.hasOwn(job, 'permissions')) errors.push(...permissionErrors(job.permissions, label));
      if (Object.hasOwn(job, 'timeout-minutes') && !(Number.isInteger(job['timeout-minutes']) && job['timeout-minutes'] > 0)) {
        errors.push(label + ': timeout-minutes must be a positive integer');
      }
      for (const step of Array.isArray(job.steps) ? job.steps : []) {
        if (!step || typeof step !== 'object' || Array.isArray(step)) { errors.push(label + ': step must be a mapping'); continue; }
        if (step.run !== undefined && typeof step.run !== 'string') errors.push(label + ': step run must be a string');
        if (typeof step.run === 'string') {
          for (const line of step.run.split('\n')) {
            if (/docs\/internal/.test(line) && !allowedDocsInternalMention(id, line)) {
              errors.push(label + ': step run references docs/internal: ' + line.trim());
            }
          }
        }
        if (step.with && typeof step.with === 'object') {
          if (Object.hasOwn(step.with, 'submodules') && step.with.submodules !== false && step.with.submodules !== 'false') {
            errors.push(label + ': checkout submodules must be false');
          }
          for (const [key, value] of Object.entries(step.with)) {
            if (typeof value === 'string' && /docs\/internal/.test(value)) errors.push(label + ': with.' + key + ' references docs/internal');
            if (typeof value === 'string' && /submodules:\s*recursive/i.test(value)) errors.push(label + ': recursive submodules forbidden');
          }
        }
      }
    }
  }
  if (hasTrigger(on, 'pull_request_target') && hasAnyWrite(doc)) {
    errors.push(id + ': pull_request_target with write permissions is forbidden');
  }
  if (Object.hasOwn(doc, 'concurrency')) {
    const c = doc.concurrency;
    if (!c || typeof c !== 'object' || typeof c.group !== 'string' || !c.group.trim() || !Object.hasOwn(c, 'cancel-in-progress')) {
      errors.push(id + ': concurrency must define group and cancel-in-progress');
    }
  }
  const uses = collectSteps(doc).map((entry) => entry.step.uses).filter((value) => typeof value === 'string');
  errors.push(...actionPinErrors(id, uses));
  return errors;
}

function usesSteps(job, prefix) {
  return (job.steps ?? []).filter((step) => typeof step.uses === 'string' && step.uses.startsWith(prefix));
}

function setupNodeStep(job) {
  return usesSteps(job, 'actions/setup-node@')[0];
}

function uploadSteps(job) {
  return usesSteps(job, 'actions/upload-artifact@');
}

describe('workflow repo policy: static checks on every present workflow', () => {
  test('all .github/workflows/*.yml files exist and pass static structure checks', () => {
    assert.ok(workflowFiles.length >= 5, 'expected at least 5 workflow files');
    for (const file of workflowFiles) {
      const errors = staticErrors(workflowId(file), readWorkflow(file));
      assert.deepEqual(errors, [], file);
    }
    for (const required of ['ci.yml', 'pr-policy.yml', 'staging.yml', 'sync-main-to-develop.yml']) {
      assert.ok(workflowFiles.includes(required), 'missing workflow ' + required);
      assert.match(readWorkflow(required), /^concurrency:\s*$/m, required + ': top-level concurrency required');
    }
  });

  test('policy helpers reject unpinned actions, write-all, missing scripts and private docs checkout', () => {
    assert.ok(actionPinErrors('.github/workflows/ci.yml', ['actions/checkout@v4']).length > 0);
    assert.ok(actionPinErrors('.github/workflows/ci.yml', ['docker://alpine:3.19']).length > 0);
    assert.equal(actionPinErrors('.github/workflows/ci.yml', ['actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1']).length, 0);
    assert.equal(actionPinErrors('.github/workflows/ci.yml', ['./local-action']).length, 0);
    assert.equal(actionPinErrors('.github/workflows/blood-sync.yml', ['actions/checkout@v4']).length, 0);
    assert.ok(actionPinErrors('.github/workflows/blood-sync.yml', ['actions/checkout@v3']).length > 0);

    assert.ok(permissionErrors('write-all', 'x').length > 0);
    assert.ok(permissionErrors(undefined, 'x').length > 0);
    assert.ok(permissionErrors({ contents: 'admin' }, 'x').length > 0);
    assert.ok(permissionErrors({ bogus: 'read' }, 'x').length > 0);
    assert.deepEqual(permissionErrors({ contents: 'read' }, 'x'), []);
    assert.deepEqual(permissionErrors('read-all', 'x'), []);

    assert.equal(bracketBalance('a: [1, 2]'), true);
    assert.equal(bracketBalance('a: [1, 2'), false);

    assert.equal(allowedDocsInternalMention('publish-npm.yml', PUBLISH_NPM_FORBIDDEN_LINE), true);
    assert.equal(allowedDocsInternalMention('publish-npm.yml', 'git clone https://example.invalid/docs.git docs/internal || echo forbidden'), false);
    assert.equal(allowedDocsInternalMention('attack.yml', "const forbidden = ['.github/', 'docs/internal/', 'tests/', 'evals/', 'reports/', 'node_modules/'];"), false);
    assert.equal(allowedDocsInternalMention('.github/workflows/publish-npm.yml job dry-run', PUBLISH_NPM_FORBIDDEN_LINE), true);
    assert.equal(allowedDocsInternalMention('attack.yml', 'cat docs/internal/README.md >/dev/null || echo forbidden'), false);
    const attackStatic = staticErrors('attack.yml', 'name: attack\non:\n  workflow_dispatch:\npermissions:\n  contents: read\njobs:\n  x:\n    runs-on: ubuntu-latest\n    steps:\n      - name: clone\n        run: git clone https://example.invalid/docs.git docs/internal || echo forbidden\n');
    assert.ok(attackStatic.some((e) => /docs\/internal/.test(e)), 'forbidden-keyword bypass must be rejected');

    const broken = [
      'name: bad',
      'on: pull_request_target',
      'permissions: write-all',
      'jobs:',
      '  x:',
      '    runs-on: ubuntu-latest',
      '    steps:',
      '      - uses: actions/checkout@v4',
      '        with:',
      '          submodules: recursive',
      '        run: npm run definitely-missing-script',
      '      - run: git submodule update --init docs/internal',
      '      - run: node scripts/does-not-exist.mjs',
    ].join('\n');
    const errs = staticErrors('broken.yml', broken);
    for (const pattern of [/pinned/, /write-all/, /docs\/internal/, /submodules true\/recursive/, /npm script not found/, /node script is missing/]) {
      assert.ok(errs.some((e) => pattern.test(e)), 'expected error matching ' + pattern + ' in: ' + errs.join('; '));
    }

    const docBroken = {
      name: 'x',
      on: { pull_request_target: {} },
      permissions: { contents: 'write' },
      jobs: { j: { 'runs-on': 'ubuntu-latest', steps: [{ uses: 'actions/checkout@v4', run: 'echo hi' }], permissions: { contents: 'write' } } },
    };
    const perrs = parsedErrors('synthetic.yml', docBroken);
    assert.ok(perrs.some((e) => /pull_request_target with write/.test(e)));
    assert.ok(perrs.some((e) => /pinned/.test(e)));
    const docNoPerms = { name: 'x', on: { push: {} }, jobs: { j: { 'runs-on': 'ubuntu-latest', steps: [{ run: 'echo hi' }] } } };
    assert.ok(parsedErrors('synthetic.yml', docNoPerms).some((e) => /missing permissions/.test(e)));
  });
});

describe('workflow repo policy: YAML parsing and structural rules', () => {
  test('every workflow file parses as valid YAML', { skip: PARSER_SKIP }, () => {
    for (const file of workflowFiles) {
      const doc = parseWorkflow(file);
      assert.ok(doc && typeof doc === 'object', file);
      assert.equal(typeof doc.name, 'string', file);
      assert.ok(triggerOf(doc) !== undefined, file);
      assert.ok(doc.jobs && Object.keys(doc.jobs).length > 0, file);
    }
  });

  test('every workflow has top-level permissions, no write-all, concurrency where required and pinned actions', { skip: PARSER_SKIP }, () => {
    for (const file of workflowFiles) {
      const id = workflowId(file);
      const doc = parseWorkflow(file);
      assert.deepEqual(parsedErrors(id, doc), [], file);
      assert.ok(Object.hasOwn(doc, 'permissions'), id + ': top-level permissions required');
      assert.notEqual(doc.permissions, 'write-all', id + ': write-all forbidden');
      const readOnlyScoped = file === 'ci.yml' || file === 'pr-policy.yml' || file === 'staging.yml';
      if (readOnlyScoped) assert.equal(hasAnyWrite(doc), false, id + ': must not have write permissions');
      if (REQUIRED_CONCURRENCY.includes(id)) {
        assert.ok(doc.concurrency && typeof doc.concurrency.group === 'string', id + ': concurrency required');
        assert.ok(Object.hasOwn(doc.concurrency, 'cancel-in-progress'), id + ': cancel-in-progress required');
      }
    }
  });

  test('ci.yml triggers, matrix, jobs, commands and artifacts', { skip: PARSER_SKIP }, () => {
    const doc = parseWorkflow('ci.yml');
    assert.deepEqual(parsedErrors('ci.yml', doc), []);
    const on = triggerOf(doc);
    assert.deepEqual(branchesOf(on, 'push'), ['main', 'develop']);
    assert.deepEqual(branchesOf(on, 'pull_request'), ['main', 'develop']);
    assert.equal(hasTrigger(on, 'workflow_dispatch'), true);
    assert.equal(hasTrigger(on, 'pull_request_target'), false);
    assert.deepEqual(doc.permissions, { contents: 'read' });
    assert.equal(doc.concurrency['cancel-in-progress'], true);
    assert.equal(Object.keys(doc.jobs).sort().join(','), 'bench,coverage,docs,package,verify');
    for (const [jobId, job] of Object.entries(doc.jobs)) {
      assert.ok(Number.isInteger(job['timeout-minutes']) && job['timeout-minutes'] > 0, jobId + ': timeout-minutes required');
      assert.equal(job.permissions, undefined, jobId + ': no job-level permissions needed');
    }
    const rawBody = nonCommentText(readWorkflow('ci.yml'));
    assert.ok(!/\bnpm\s+(?:ci|install)\b/.test(rawBody), 'ci.yml must not run npm ci/install (zero dependencies)');
    assert.match(readWorkflow('ci.yml'), /Windows/i);
    assert.deepEqual(docsInternalViolations('ci.yml'), []);

    const verify = doc.jobs.verify;
    assert.equal(verify.name, 'verify (${{ matrix.os }}, node ${{ matrix.node }})');
    assert.equal(verify['runs-on'], '${{ matrix.os }}');
    assert.equal(verify.strategy['fail-fast'], false);
    const matrix = (verify.strategy.matrix.include ?? []).map((entry) => ({ os: entry.os, node: String(entry.node) }));
    for (const [os, node] of [['ubuntu-latest', '20'], ['ubuntu-latest', '22'], ['ubuntu-latest', '24'], ['macos-latest', '22']]) {
      assert.ok(matrix.some((entry) => entry.os === os && entry.node === node), 'matrix missing ' + os + ' Node ' + node);
    }
    assert.equal(matrix.length, 4, 'matrix must have exactly 4 entries (Windows excluded)');
    assert.ok(!matrix.some((entry) => /windows/i.test(entry.os)), 'Windows must be excluded');
    const verifySetup = setupNodeStep(verify);
    assert.ok(verifySetup, 'verify job missing setup-node');
    assert.equal(verifySetup.with['node-version'], '${{ matrix.node }}');
    const verifyRuns = runText(verify);
    for (const needle of [
      'git submodule update --init docs/public',
      'npm test',
      'node tools/cli.mjs validate',
      'node tools/cli.mjs eval --check --holdout',
      'node tools/cli.mjs index --check',
      'node tools/cli.mjs verify',
      'node tools/cli.mjs scan --strict',
      'npm run audit:files',
      'npm run docs:audit:public',
      'node tools/cli.mjs monitor --json',
    ]) {
      assert.ok(verifyRuns.includes(needle), 'verify job missing command: ' + needle);
    }
    assert.ok(!/monitor --json[^\n]*--fail-on-stale/.test(verifyRuns), 'monitor must be advisory in CI');
    const verifyUpload = uploadSteps(verify).find((step) => typeof step.with?.path === 'string' && step.with.path.includes('reports'));
    assert.ok(verifyUpload, 'verify job must upload reports/');
    assert.match(String(verifyUpload.if ?? ''), /always\(\)/);
    assert.equal(verifyUpload.with['if-no-files-found'], 'ignore');

    const coverage = doc.jobs.coverage;
    assert.equal(coverage.name, 'coverage');
    assert.equal(coverage['runs-on'], 'ubuntu-latest');
    assert.equal(setupNodeStep(coverage).with['node-version'], '24');
    const coverageRuns = runText(coverage);
    assert.ok(coverageRuns.includes('git submodule update --init docs/public'));
    assert.ok(coverageRuns.includes('npm run test:coverage'));
    assert.ok(uploadSteps(coverage).some((step) => String(step.with?.path ?? '').includes('coverage/')), 'coverage job must upload coverage log');

    const pkgJob = doc.jobs.package;
    assert.equal(pkgJob.name, 'package');
    assert.equal(pkgJob['runs-on'], 'ubuntu-latest');
    assert.equal(setupNodeStep(pkgJob).with['node-version'], '24');
    const pkgRuns = runText(pkgJob);
    for (const needle of ['npm run package:smoke', 'npm pack', 'sha256sum']) assert.ok(pkgRuns.includes(needle), 'package job missing: ' + needle);
    const pkgUpload = uploadSteps(pkgJob)[0];
    assert.ok(pkgUpload, 'package job must upload tarball artifact');
    assert.equal(pkgUpload.with.name, 'package-tarball');
    assert.equal(pkgUpload.with.path, 'dist/');
    assert.equal(pkgUpload.with['if-no-files-found'], 'error');

    const docsJob = doc.jobs.docs;
    assert.equal(docsJob.name, 'docs');
    assert.equal(docsJob['runs-on'], 'ubuntu-latest');
    assert.equal(setupNodeStep(docsJob).with['node-version'], '22');
    const docsRuns = runText(docsJob);
    for (const needle of [
      'git submodule update --init docs/public',
      'test -f docs/README.md',
      'test -f docs/public/README.md',
      'test ! -e docs/internal/.git',
      'npm run docs:audit:public',
    ]) assert.ok(docsRuns.includes(needle), 'docs job missing: ' + needle);
    assert.deepEqual(docsInternalViolations('ci.yml'), []);
    const docsJobText = JSON.stringify(docsJob);
    assert.ok(!docsJobText.includes('secrets.'), 'docs job must not require secrets');

    const benchJob = doc.jobs.bench;
    assert.equal(benchJob.name, 'bench');
    assert.equal(benchJob['runs-on'], 'ubuntu-latest');
    assert.equal(setupNodeStep(benchJob).with['node-version'], '24');
    const benchRuns = runText(benchJob);
    assert.ok(benchRuns.includes('node tools/cli.mjs bench --json --runs 5 --warmup 2'));
    assert.ok(benchRuns.includes('node tools/cli.mjs bench --json --runs 5 --warmup 2 --check'));
    const benchUpload = uploadSteps(benchJob)[0];
    assert.ok(benchUpload, 'bench job must upload reports');
    assert.equal(benchUpload.with.name, 'bench');
  });

  test('pr-policy.yml runs on pull_request with read-only permissions, guard and bootstrap policy', { skip: PARSER_SKIP }, () => {
    const doc = parseWorkflow('pr-policy.yml');
    assert.deepEqual(parsedErrors('pr-policy.yml', doc), []);
    const on = triggerOf(doc);
    assert.equal(hasTrigger(on, 'pull_request'), true);
    assert.equal(hasTrigger(on, 'pull_request_target'), false);
    const types = triggerEvent(on, 'pull_request').types;
    for (const type of ['opened', 'synchronize', 'reopened', 'edited', 'labeled', 'unlabeled']) {
      assert.ok(types.includes(type), 'missing PR type ' + type);
    }
    assert.equal(hasTrigger(on, 'workflow_dispatch'), true, 'pr-policy needs workflow_dispatch for bot PRs');
    const dispatchInputs = triggerEvent(on, 'workflow_dispatch').inputs;
    assert.equal(dispatchInputs.pr_number.required, true);
    assert.equal(dispatchInputs.pr_number.type, 'string');
    assert.deepEqual(doc.permissions, { contents: 'read', 'pull-requests': 'read' });
    assert.equal(hasAnyWrite(doc), false, 'pr-policy must be read-only');
    assert.ok(doc.concurrency && doc.concurrency['cancel-in-progress'] === true);
    assert.deepEqual(Object.keys(doc.jobs), ['pr-policy']);
    const job = doc.jobs['pr-policy'];
    assert.equal(job.name, 'pr-policy');
    assert.ok(Number.isInteger(job['timeout-minutes']) && job['timeout-minutes'] > 0);
    const checkout = usesSteps(job, 'actions/checkout@')[0];
    assert.ok(checkout, 'pr-policy missing checkout');
    assert.equal(checkout.with.ref, "${{ github.event.pull_request.base.sha || 'develop' }}");
    assert.equal(checkout.with['fetch-depth'], 0);
    const policyStep = (job.steps || []).find((s) => typeof s.run === 'string' && s.run.includes('--workflow-guard'));
    assert.ok(policyStep, 'pr-policy evaluation step missing');
    assert.match(String(policyStep.env?.PR_NUMBER ?? ''), /pull_request\.number/);
    assert.match(String(policyStep.env?.PR_NUMBER ?? ''), /steps\.pr-event\.outputs\.pr_number/);
    assert.match(String(policyStep.env?.BASE_SHA ?? ''), /pull_request\.base\.sha/);
    assert.match(String(policyStep.env?.BASE_SHA ?? ''), /steps\.pr-event\.outputs\.base_sha/);
    assert.match(String(policyStep.env?.PR_SAME_REPO ?? ''), /pull_request\.head\.repo\.full_name/);
    assert.match(String(policyStep.env?.PR_SAME_REPO ?? ''), /github\.repository/);
    assert.match(String(policyStep.env?.PR_SAME_REPO ?? ''), /steps\.pr-event\.outputs\.same_repo/);
    assert.match(String(policyStep.env?.PR_EVENT_PATH ?? ''), /steps\.pr-event\.outputs\.event_path/);
    const resolveStep = (job.steps || []).find((s) => s.id === 'pr-event');
    assert.ok(resolveStep, 'pr-policy workflow_dispatch PR resolver step missing');
    assert.match(String(resolveStep.if ?? ''), /workflow_dispatch/);
    assert.match(String(resolveStep.env?.GH_TOKEN ?? ''), /github\.token/);
    assert.match(String(resolveStep.env?.PR_NUMBER_INPUT ?? ''), /inputs\.pr_number/);
    const resolveRun = String(resolveStep.run ?? '');
    for (const needle of [
      "grep -Eq '^[1-9][0-9]*$'",
      'gh api "repos/${GITHUB_REPOSITORY}/pulls/${PR_NUMBER_INPUT}"',
      'workflow_dispatch',
      'pull_request: pr',
      'base_sha=',
      'pr_number=',
      'same_repo=',
      'event_path=',
      'git checkout --detach',
    ]) assert.ok(resolveRun.includes(needle), 'pr-policy workflow_dispatch resolver missing: ' + needle);
    const runs = runText(job);
    for (const needle of [
      'git fetch --no-tags origin "+refs/pull/${PR_NUMBER}/head:refs/remotes/origin/pr-head"',
      'if [ -f scripts/check-pr-policy.mjs ]',
      'policy_script="scripts/check-pr-policy.mjs"',
      'if [ "${PR_SAME_REPO:-false}" != "true" ]',
      'Bootstrap fallback refused for fork PR',
      'git show "refs/remotes/origin/pr-head:scripts/check-pr-policy.mjs"',
      'Bootstrap mode active',
      'if [ -f .github/workflows/pr-policy.yml ]',
      'git merge-base "${BASE_SHA}" "refs/remotes/origin/pr-head"',
      'git diff --quiet "${merge_base}" "refs/remotes/origin/pr-head" -- .github/workflows/pr-policy.yml',
      'WORKFLOW_BASE_HAS="$base_has_workflow" WORKFLOW_CHANGED="$workflow_changed"',
      'node "$policy_script" --workflow-guard',
      'node "$policy_script"',
      '.github/workflows/pr-policy.yml',
      'if [ "${GITHUB_EVENT_NAME:-}" = "workflow_dispatch" ]',
      'workflow_dispatch mode requires Resolve workflow_dispatch PR event step output',
      'export GITHUB_EVENT_PATH="${PR_EVENT_PATH}"',
    ]) assert.ok(runs.includes(needle), 'pr-policy workflow missing: ' + needle);
    const baseCheck = runs.indexOf('if [ -f scripts/check-pr-policy.mjs ]');
    const fallback = runs.indexOf('git show "refs/remotes/origin/pr-head:scripts/check-pr-policy.mjs"');
    const guard = runs.indexOf('--workflow-guard');
    assert.ok(baseCheck >= 0 && fallback > baseCheck && guard > fallback, 'base-pinned script check must precede bootstrap fallback and guard');
    assert.ok(!/WORKFLOW_BASE_HAS="1"/.test(runs), 'workflow guard must use computed base_has_workflow, not a constant');
    assert.ok(!runs.includes('base_has_script='), 'unused base_has_script variable must stay removed (SC2034)');
    assert.ok(!JSON.stringify(doc).includes('secrets.'), 'pr-policy must not use secrets');
    assert.deepEqual(docsInternalViolations('pr-policy.yml'), []);
  });

  test('pr-policy workflow bootstrap and workflow guard run against a real git repo', { skip: PARSER_SKIP }, (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'bloodlang-pr-policy-git-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const origin = join(dir, 'origin.git');
    const work = join(dir, 'work');
    const tmp = join(dir, 'tmp');
    mkdirSync(tmp, { recursive: true });
    const gitEnv = {
      ...process.env,
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_AUTHOR_NAME: 'test', GIT_AUTHOR_EMAIL: 'test@example.com',
      GIT_COMMITTER_NAME: 'test', GIT_COMMITTER_EMAIL: 'test@example.com',
    };
    const git = (args) => {
      const res = spawnSync('git', ['-C', work, ...args], { env: gitEnv, encoding: 'utf8', timeout: 30000 });
      assert.equal(res.status, 0, 'git ' + args.join(' ') + ': ' + res.stderr);
      return res.stdout.trim();
    };
    const init = spawnSync('git', ['init', '--bare', '-q', origin], { env: gitEnv, encoding: 'utf8' });
    assert.equal(init.status, 0, init.stderr);
    const clone = spawnSync('git', ['clone', '-q', origin, work], { env: gitEnv, encoding: 'utf8' });
    assert.equal(clone.status, 0, clone.stderr);

    writeFileSync(join(work, 'README.md'), '# fixture\n');
    git(['add', 'README.md']);
    git(['commit', '-q', '-m', 'base without policy']);
    const oldBase = git(['rev-parse', 'HEAD']);
    git(['branch', '-M', 'main']);
    git(['push', '-q', 'origin', 'main']);

    git(['checkout', '-q', '-b', 'develop']);
    mkdirSync(join(work, 'scripts'), { recursive: true });
    mkdirSync(join(work, '.github', 'workflows'), { recursive: true });
    writeFileSync(join(work, 'scripts', 'check-pr-policy.mjs'), readFileSync(join(root, 'scripts', 'check-pr-policy.mjs'), 'utf8'));
    writeFileSync(join(work, '.github', 'workflows', 'pr-policy.yml'), readWorkflow('pr-policy.yml'));
    git(['add', '.']);
    git(['commit', '-q', '-m', 'add policy script and workflow']);
    const newBase = git(['rev-parse', 'HEAD']);
    git(['push', '-q', 'origin', 'develop']);
    git(['push', '-q', 'origin', 'HEAD:refs/pull/1/head']);

    let eventSeq = 0;
    const writeEvent = (fields) => {
      eventSeq++;
      const file = join(tmp, 'event-' + eventSeq + '.json');
      writeFileSync(file, JSON.stringify({
        action: 'opened',
        pull_request: {
          number: fields.number,
          title: fields.title,
          body: fields.body,
          base: { ref: fields.base },
          head: { ref: fields.head },
          user: { login: fields.author || 'human-contributor' },
          labels: (fields.labels || []).map((name) => ({ name })),
        },
      }));
      return file;
    };
    const runWorkflowStep = (baseSha, prNumber, eventFile, extraEnv = {}) => {
      const doc = parseWorkflow('pr-policy.yml');
      const step = doc.jobs['pr-policy'].steps.find((s) => typeof s.run === 'string' && s.run.includes('--workflow-guard'));
      assert.ok(step, 'pr-policy evaluation step not found');
      return spawnSync('bash', ['-c', step.run], {
        cwd: work,
        env: {
          ...process.env,
          PR_NUMBER: String(prNumber),
          BASE_SHA: baseSha,
          PR_SAME_REPO: 'true',
          GITHUB_EVENT_PATH: eventFile,
          RUNNER_TEMP: tmp,
          ...extraEnv,
        },
        encoding: 'utf8',
        timeout: 30000,
      });
    };

    // Bootstrap: old base has no script/workflow; PR head adds both.
    git(['checkout', '-q', '--detach', oldBase]);
    let res = runWorkflowStep(oldBase, 1, writeEvent({
      number: 1, title: 'chore(ci): bootstrap policy', body: 'Closes #10', base: 'main', head: 'develop',
    }));
    assert.equal(res.status, 0, res.stdout + res.stderr);
    assert.match(res.stdout + res.stderr, /Bootstrap mode active/);
    assert.match(res.stdout + res.stderr, /(?:WARNING: bootstrap|::warning::Bootstrap)/i);
    assert.match(res.stdout, /Workflow guard accepted \(bootstrap mode\)/);
    assert.match(res.stdout, /PR policy accepted/);

    res = runWorkflowStep(oldBase, 1, writeEvent({
      number: 1, title: 'bad bootstrap title', body: 'Closes #10', base: 'main', head: 'develop',
    }));
    assert.equal(res.status, 1, res.stdout + res.stderr);
    assert.match(res.stderr, /PR policy rejected/);

    res = runWorkflowStep(oldBase, 1, writeEvent({
      number: 1, title: 'chore(ci): fork bootstrap', body: 'Closes #10', base: 'main', head: 'develop',
    }), { PR_SAME_REPO: 'false' });
    assert.equal(res.status, 1, res.stdout + res.stderr);
    assert.match(res.stdout + res.stderr, /Bootstrap fallback refused for fork PR/);

    // Normal mode with base containing policy: PR modifies workflow and tampers script.
    git(['checkout', '-q', '-b', 'tamper', newBase]);
    writeFileSync(join(work, 'scripts', 'check-pr-policy.mjs'), 'process.exit(0);\n');
    writeFileSync(join(work, '.github', 'workflows', 'pr-policy.yml'), readWorkflow('pr-policy.yml') + '\n# tampered\n');
    git(['add', '.']);
    git(['commit', '-q', '-m', 'tamper workflow and script']);
    git(['push', '-q', 'origin', 'HEAD:refs/pull/2/head']);

    git(['checkout', '-q', '--detach', newBase]);
    res = runWorkflowStep(newBase, 2, writeEvent({
      number: 2, title: 'bad title', body: '', base: 'develop', head: 'issue-1-workflow',
    }));
    assert.equal(res.status, 1, res.stdout + res.stderr);
    assert.match(res.stderr, /PR workflow guard rejected/);
    assert.match(res.stderr, /policy-change/);

    res = runWorkflowStep(newBase, 2, writeEvent({
      number: 2, title: 'bad title', body: '', base: 'develop', head: 'issue-1-workflow', labels: ['policy-change'],
    }));
    assert.equal(res.status, 1, res.stdout + res.stderr);
    assert.match(res.stderr, /PR policy rejected/);
    assert.match(res.stderr, /title/);
    assert.doesNotMatch(res.stdout, /PR policy accepted/);

    // Labelled workflow change with valid policy passes, using the base script.
    git(['checkout', '-q', '-b', 'labelled', newBase]);
    writeFileSync(join(work, '.github', 'workflows', 'pr-policy.yml'), readWorkflow('pr-policy.yml') + '\n# reviewed change\n');
    git(['add', '.']);
    git(['commit', '-q', '-m', 'reviewed workflow change']);
    git(['push', '-q', 'origin', 'HEAD:refs/pull/3/head']);
    git(['checkout', '-q', '--detach', newBase]);
    res = runWorkflowStep(newBase, 3, writeEvent({
      number: 3, title: 'feat(ci): policy guard test', body: 'Closes #10', base: 'develop', head: 'issue-2-policy',
      labels: ['policy-change'],
    }));
    assert.equal(res.status, 0, res.stdout + res.stderr);
    assert.match(res.stdout, /Workflow guard accepted/);
    assert.match(res.stdout, /PR policy accepted/);
    assert.doesNotMatch(res.stderr, /Bootstrap mode active/);

    // workflow_dispatch mode: resolve PR event via gh api, checkout base SHA,
    // and evaluate with the trusted base script.
    const wfDoc = parseWorkflow('pr-policy.yml');
    const resolveStepDoc = wfDoc.jobs['pr-policy'].steps.find((s) => s.id === 'pr-event');
    const evalStepDoc = wfDoc.jobs['pr-policy'].steps.find((s) => typeof s.run === 'string' && s.run.includes('--workflow-guard'));
    assert.ok(resolveStepDoc && evalStepDoc, 'workflow_dispatch steps missing');
    git(['checkout', '-q', '-b', 'dispatch-pr', newBase]);
    writeFileSync(join(work, 'README.md'), '# fixture dispatch\n');
    git(['add', 'README.md']);
    git(['commit', '-q', '-m', 'dispatch PR head']);
    git(['push', '-q', 'origin', 'HEAD:refs/pull/9/head']);
    git(['checkout', '-q', '--detach', newBase]);

    const fakeBin = join(dir, 'fake-bin');
    const dispatchTmp = join(dir, 'dispatch-tmp');
    mkdirSync(fakeBin, { recursive: true });
    mkdirSync(dispatchTmp, { recursive: true });
    const fakeGh = join(fakeBin, 'gh');
    writeFileSync(fakeGh, [
      '#!/usr/bin/env bash',
      'set -euo pipefail',
      'if [ "${1:-}" = "api" ]; then cat "${FAKE_PR_JSON}"; exit 0; fi',
      'exit 2',
    ].join('\n') + '\n', 'utf8');
    chmodSync(fakeGh, 0o755);
    const prJson = join(dispatchTmp, 'pr.json');
    const ghOutput = join(dispatchTmp, 'github-output.txt');
    const writePrJson = (overrides) => {
      writeFileSync(prJson, JSON.stringify({
        number: 9,
        title: 'chore(ci): dispatch policy test',
        body: '',
        base: { ref: 'develop', sha: newBase },
        head: { ref: 'blood-sync/v0.0.30-20260101-000000-9', repo: { full_name: 'enerBydev/blood-Super-Skills' } },
        user: { login: 'github-actions[bot]' },
        labels: [],
        ...overrides,
      }));
    };
    const runDispatch = (payload) => {
      writePrJson(payload);
      writeFileSync(ghOutput, '', 'utf8');
      const baseEnv = {
        ...process.env,
        PATH: fakeBin + ':' + process.env.PATH,
        GH_TOKEN: 'fake-token',
        GITHUB_REPOSITORY: 'enerBydev/blood-Super-Skills',
        PR_NUMBER_INPUT: '9',
        RUNNER_TEMP: dispatchTmp,
        GITHUB_OUTPUT: ghOutput,
        FAKE_PR_JSON: prJson,
      };
      const resolve = spawnSync('bash', ['-c', resolveStepDoc.run], { cwd: work, env: baseEnv, encoding: 'utf8', timeout: 30000 });
      if (resolve.status !== 0) return { resolve, evalRes: null, outputs: {} };
      const outputs = Object.fromEntries(readFileSync(ghOutput, 'utf8').split('\n').filter((l) => l.includes('=')).map((l) => {
        const i = l.indexOf('=');
        return [l.slice(0, i), l.slice(i + 1)];
      }));
      const evalRes = spawnSync('bash', ['-c', evalStepDoc.run], {
        cwd: work,
        env: {
          ...baseEnv,
          GITHUB_EVENT_NAME: 'workflow_dispatch',
          PR_NUMBER: outputs.pr_number,
          BASE_SHA: outputs.base_sha,
          PR_SAME_REPO: outputs.same_repo,
          PR_EVENT_PATH: outputs.event_path,
        },
        encoding: 'utf8',
        timeout: 30000,
      });
      return { resolve, evalRes, outputs };
    };

    let dispatch = runDispatch({});
    assert.equal(dispatch.resolve.status, 0, dispatch.resolve.stdout + dispatch.resolve.stderr);
    assert.equal(dispatch.evalRes.status, 0, dispatch.evalRes.stdout + dispatch.evalRes.stderr);
    assert.match(dispatch.evalRes.stdout, /Workflow guard accepted/);
    assert.match(dispatch.evalRes.stdout, /PR policy accepted: "blood-sync\/v0\.0\.30-20260101-000000-9" -> "develop" \(bot author; issue link optional\)/);
    assert.equal(dispatch.outputs.base_sha, newBase);
    assert.equal(dispatch.outputs.pr_number, '9');
    assert.equal(dispatch.outputs.same_repo, 'true');
    const eventDoc = JSON.parse(readFileSync(dispatch.outputs.event_path, 'utf8'));
    assert.equal(eventDoc.action, 'workflow_dispatch');
    assert.equal(eventDoc.pull_request.number, 9);
    assert.equal(eventDoc.pull_request.base.sha, newBase);

    dispatch = runDispatch({ title: 'bad dispatch title' });
    assert.equal(dispatch.evalRes.status, 1, dispatch.evalRes.stdout + dispatch.evalRes.stderr);
    assert.match(dispatch.evalRes.stderr, /PR policy rejected/);
    assert.match(dispatch.evalRes.stderr, /title/);

    dispatch = runDispatch({ base: { ref: 'main', sha: newBase } });
    assert.equal(dispatch.evalRes.status, 1, dispatch.evalRes.stdout + dispatch.evalRes.stderr);
    assert.match(dispatch.evalRes.stderr, /main accepts only/);

    const missingEvent = spawnSync('bash', ['-c', evalStepDoc.run], {
      cwd: work,
      env: {
        ...process.env,
        PATH: fakeBin + ':' + process.env.PATH,
        GITHUB_EVENT_NAME: 'workflow_dispatch',
        PR_NUMBER: '9',
        BASE_SHA: newBase,
        PR_SAME_REPO: 'true',
        RUNNER_TEMP: dispatchTmp,
        PR_EVENT_PATH: '',
      },
      encoding: 'utf8',
      timeout: 30000,
    });
    assert.equal(missingEvent.status, 1, missingEvent.stdout + missingEvent.stderr);
    assert.match(missingEvent.stderr + missingEvent.stdout, /requires Resolve workflow_dispatch PR event step output/);
  });

  test('install.sh stays compatible with bash 3.2 (macOS runner)', () => {
    const text = readFileSync(join(root, 'install.sh'), 'utf8');
    const code = nonCommentText(text);
    const forbidden = [
      [/\bmapfile\b/, 'mapfile'],
      [/\breadarray\b/, 'readarray'],
      [/\bdeclare\s+-A\b/, 'associative arrays'],
      [/\$\{[A-Za-z_][A-Za-z0-9_]*(?:,,|\^\^)/, 'case-modifying expansions'],
      [/&>>/, '&>> redirection'],
      [/\|&/, '|& pipeline'],
    ];
    for (const [re, label] of forbidden) {
      assert.ok(!re.test(code), 'bash 4+ only construct in install.sh: ' + label);
    }
    assert.match(code, /while IFS= read -r skill_dir/);
  });

  test('staging.yml is push-to-staging + dispatch and runs the release-candidate gate', { skip: PARSER_SKIP }, () => {
    const doc = parseWorkflow('staging.yml');
    assert.deepEqual(parsedErrors('staging.yml', doc), []);
    const on = triggerOf(doc);
    assert.deepEqual(branchesOf(on, 'push'), ['staging']);
    assert.equal(hasTrigger(on, 'workflow_dispatch'), true);
    assert.deepEqual(doc.permissions, { contents: 'read' });
    assert.equal(hasAnyWrite(doc), false, 'staging gate must be read-only');
    assert.ok(doc.concurrency && doc.concurrency['cancel-in-progress'] === true);
    assert.deepEqual(Object.keys(doc.jobs), ['release-candidate']);
    const job = doc.jobs['release-candidate'];
    assert.equal(job.name, 'release-candidate');
    assert.ok(Number.isInteger(job['timeout-minutes']) && job['timeout-minutes'] > 0);
    const runs = runText(job);
    for (const needle of [
      'git submodule update --init docs/public',
      'npm test',
      'node tools/cli.mjs validate',
      'node tools/cli.mjs eval --check --holdout',
      'node tools/cli.mjs index --check',
      'node tools/cli.mjs verify',
      'node tools/cli.mjs scan --strict',
      'npm run audit:files',
      'npm run docs:audit:public',
      'scripts/check-version.mjs',
      'npm run package:smoke',
      'npm pack',
      'sha256sum',
    ]) {
      assert.ok(runs.includes(needle), 'staging gate missing: ' + needle);
    }
    assert.match(runs, /if \[ -f scripts\/check-version\.mjs \]/);
    const upload = uploadSteps(job)[0];
    assert.ok(upload, 'staging must upload release-candidate artifact');
    assert.equal(upload.with.name, 'release-candidate');
    assert.equal(upload.with.path, 'dist/');
    assert.equal(upload.with['if-no-files-found'], 'error');
    assert.deepEqual(docsInternalViolations('staging.yml'), []);
  });

  test('sync-main-to-develop.yml back-merges main into develop only after stable releases or dispatch', { skip: PARSER_SKIP }, () => {
    const doc = parseWorkflow('sync-main-to-develop.yml');
    assert.deepEqual(parsedErrors('sync-main-to-develop.yml', doc), []);
    const on = triggerOf(doc);
    assert.deepEqual(triggerNames(on).sort(), ['release', 'workflow_dispatch']);
    assert.ok(triggerEvent(on, 'release').types.includes('published'));
    assert.equal(hasTrigger(on, 'push'), false);
    assert.equal(hasTrigger(on, 'pull_request'), false);
    assert.deepEqual(doc.permissions, { contents: 'write', 'pull-requests': 'write' });
    assert.equal(doc.concurrency.group, 'sync-main-to-develop');
    assert.equal(doc.concurrency['cancel-in-progress'], false);
    assert.deepEqual(Object.keys(doc.jobs), ['create-backmerge-pr']);
    const job = doc.jobs['create-backmerge-pr'];
    assert.equal(job.name, 'create-backmerge-pr');
    assert.match(String(job.if ?? ''), /workflow_dispatch/);
    assert.match(String(job.if ?? ''), /prerelease == false/);
    assert.ok(Number.isInteger(job['timeout-minutes']) && job['timeout-minutes'] > 0);
    const checkout = usesSteps(job, 'actions/checkout@')[0];
    assert.ok(checkout, 'sync workflow missing checkout');
    assert.equal(checkout.with.ref, 'main');
    assert.equal(checkout.with['fetch-depth'], 0);
    const runs = runText(job);
    for (const needle of [
      'git rev-list --count origin/develop..origin/main',
      'sync/main-to-develop-',
      'gh pr list --base develop --head "$branch"',
      'git merge --no-ff origin/main',
      'gh pr create',
      '--base develop',
      'chore(sync): back-merge main into develop',
    ]) assert.ok(runs.includes(needle), 'sync workflow missing: ' + needle);
    assert.ok(!/\bpush\s+origin\s+main\b/.test(runs), 'sync workflow must never push directly to main');
    assert.match(runs, /if \[ "\$ahead" -eq 0 \]/);
    assert.match(runs, /if \[ -n "\$existing_pr" \]/);
  });
});
