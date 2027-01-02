#!/usr/bin/env node
// Run the full node:test suite under Node's built-in coverage with thresholds from shared/quality-baseline.json.
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const MIN_NODE_MAJOR = 22;

const USAGE = 'Usage: node scripts/run-coverage.mjs [--baseline <file>] [--test <file>]...';

function fail(message, code = 2) {
  console.error('coverage: ' + message);
  process.exit(code);
}

let baselinePath = join(root, 'shared', 'quality-baseline.json');
const explicitTests = [];
const argv = process.argv.slice(2);
for (let i = 0; i < argv.length; i++) {
  const arg = argv[i];
  if (arg === '--help' || arg === '-h') { console.log(USAGE); process.exit(0); }
  if (arg === '--baseline') {
    const value = argv[++i];
    if (!value) fail('--baseline requires a file path');
    baselinePath = resolve(root, value);
    continue;
  }
  if (arg === '--test') {
    const value = argv[++i];
    if (!value) fail('--test requires a file path');
    explicitTests.push(value);
    continue;
  }
  fail('unknown argument: ' + arg);
}

const nodeMajor = Number(process.versions.node.split('.')[0]);
if (!Number.isInteger(nodeMajor) || nodeMajor < MIN_NODE_MAJOR) {
  fail('Node >=' + MIN_NODE_MAJOR + ' is required for built-in coverage thresholds (found ' + process.versions.node + '); runtime/tests require Node >=20, coverage requires Node >=22, CI runs Node 24', 1);
}

if (!existsSync(baselinePath)) fail('baseline not found: ' + baselinePath, 1);
let baseline;
try { baseline = JSON.parse(readFileSync(baselinePath, 'utf8')); }
catch (e) { fail('invalid baseline JSON: ' + e.message, 1); }
if (!baseline || typeof baseline !== 'object' || baseline.schema !== 1 || baseline.kind !== 'bloodlang-quality-baseline') {
  fail('invalid baseline: expected schema 1 and kind bloodlang-quality-baseline', 1);
}
const coverage = baseline.coverage;
if (!coverage || typeof coverage !== 'object') fail('invalid baseline: missing coverage section', 1);
const thresholds = coverage.thresholds;
const validPct = (n) => typeof n === 'number' && Number.isFinite(n) && n >= 0 && n <= 100;
if (!thresholds || typeof thresholds !== 'object' || !validPct(thresholds.lines) || !validPct(thresholds.branches) || !validPct(thresholds.functions)) {
  fail('invalid baseline: coverage.thresholds requires lines, branches and functions in 0..100', 1);
}
const includes = coverage.include;
if (!Array.isArray(includes) || includes.length === 0 || includes.some((g) => typeof g !== 'string' || !g)) {
  fail('invalid baseline: coverage.include must be a non-empty array of globs', 1);
}
const excludes = coverage.exclude === undefined ? [] : coverage.exclude;
if (!Array.isArray(excludes) || excludes.some((g) => typeof g !== 'string' || !g)) {
  fail('invalid baseline: coverage.exclude must be an array of paths/globs', 1);
}
if (excludes.length > 0) {
  const reasons = coverage.excludeReasons;
  if (!reasons || typeof reasons !== 'object' || Array.isArray(reasons)) {
    fail('invalid baseline: coverage.excludeReasons must document every excluded entry script', 1);
  }
  for (const excluded of excludes) {
    if (typeof reasons[excluded] !== 'string' || !reasons[excluded].trim()) {
      fail('invalid baseline: missing exclude reason for ' + excluded, 1);
    }
  }
}
let instrumented = null;
if (coverage.instrumented !== undefined) {
  if (!Array.isArray(coverage.instrumented) || coverage.instrumented.some((f) => typeof f !== 'string' || !f)) {
    fail('invalid baseline: coverage.instrumented must be an array of file paths', 1);
  }
  if (new Set(coverage.instrumented).size !== coverage.instrumented.length) {
    fail('invalid baseline: coverage.instrumented contains duplicates', 1);
  }
  instrumented = coverage.instrumented;
}

let tests;
if (explicitTests.length) {
  tests = explicitTests.map((t) => resolve(root, t));
  for (const t of tests) if (!existsSync(t)) fail('test file not found: ' + t);
} else {
  const testsDir = join(root, 'tests');
  if (!existsSync(testsDir)) fail('tests directory not found', 1);
  tests = readdirSync(testsDir).filter((name) => name.endsWith('.test.mjs')).sort().map((name) => join(testsDir, name));
  if (!tests.length) fail('no test files found in tests/', 1);
}

const tempDir = mkdtempSync(join(tmpdir(), 'bloodlang-coverage-'));
const reporterPath = join(tempDir, 'reporter.mjs');
const summaryPath = join(tempDir, 'summary.json');
const reporterSource = [
  "import { writeFileSync } from 'node:fs';",
  'export default async function* reporter(source) {',
  '  for await (const event of source) {',
  "    if (event.type === 'test:coverage') {",
  '      const out = process.env.BLOODLANG_COV_SUMMARY_FILE;',
  '      if (out) writeFileSync(out, JSON.stringify(event.data.summary));',
  '    }',
  '  }',
  '}',
  '',
].join('\n');
writeFileSync(reporterPath, reporterSource, 'utf8');

const args = [
  '--experimental-test-coverage',
  '--test-reporter=spec',
  '--test-reporter-destination=stdout',
  '--test-reporter=' + reporterPath,
  '--test-reporter-destination=stderr',
  '--test-coverage-lines=' + thresholds.lines,
  '--test-coverage-branches=' + thresholds.branches,
  '--test-coverage-functions=' + thresholds.functions,
  ...includes.map((glob) => '--test-coverage-include=' + glob),
  ...excludes.map((glob) => '--test-coverage-exclude=' + glob),
  '--test',
  ...tests,
];
const childEnv = { ...process.env };
for (const key of ['NODE_OPTIONS', 'NODE_V8_COVERAGE', 'NODE_TEST_CONTEXT', 'NODE_TEST_REPORTER', 'NODE_TEST_REPORTER_DESTINATION']) {
  delete childEnv[key];
}
childEnv.BLOODLANG_COV_SUMMARY_FILE = summaryPath;

const result = spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit', env: childEnv });
let summary = null;
try {
  if (existsSync(summaryPath)) summary = JSON.parse(readFileSync(summaryPath, 'utf8'));
} catch { summary = null; }
rmSync(tempDir, { recursive: true, force: true });
if (result.error) fail('failed to spawn node: ' + result.error.message, 1);
if (!summary || !Array.isArray(summary.files) || !summary.totals) {
  if (result.status && result.status !== 0) process.exit(result.status);
  fail('coverage summary missing or malformed; refusing to pass without measured files', 1);
}
const actualFiles = summary.files
  .filter((f) => f && typeof f.path === 'string')
  .map((f) => relative(root, f.path).split(sep).join('/'))
  .sort();
const totals = summary.totals;
if (actualFiles.length === 0 || !(Number(totals.totalLineCount) > 0)) {
  fail('no runtime source files were measured for coverage include patterns; refusing to pass', 1);
}
const excluded = new Set(excludes);
const leaked = actualFiles.filter((f) => excluded.has(f));
if (leaked.length) fail('excluded file(s) were still measured: ' + leaked.join(', '), 1);
if (instrumented) {
  const expected = [...instrumented].sort();
  const missing = expected.filter((f) => !actualFiles.includes(f));
  const unexpected = actualFiles.filter((f) => !expected.includes(f));
  if (missing.length || unexpected.length) {
    const parts = [];
    if (missing.length) parts.push('expected instrumented file(s) missing from report: ' + missing.join(', '));
    if (unexpected.length) parts.push('unexpected measured file(s) not declared instrumented: ' + unexpected.join(', '));
    fail('coverage instrumentation baseline mismatch: ' + parts.join('; '), 1);
  }
}
if (result.status && result.status !== 0) process.exit(result.status);
process.exit(0);
