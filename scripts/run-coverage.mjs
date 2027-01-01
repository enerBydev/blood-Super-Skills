#!/usr/bin/env node
// Run the full node:test suite under Node's built-in coverage with thresholds from shared/quality-baseline.json.
import { spawnSync } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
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
  fail('Node >=' + MIN_NODE_MAJOR + ' is required for built-in coverage thresholds (found ' + process.versions.node + '); CI runs Node 24', 1);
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

const args = [
  '--experimental-test-coverage',
  '--test-coverage-lines=' + thresholds.lines,
  '--test-coverage-branches=' + thresholds.branches,
  '--test-coverage-functions=' + thresholds.functions,
  ...includes.map((glob) => '--test-coverage-include=' + glob),
  '--test',
  ...tests,
];
const childEnv = { ...process.env };
// Avoid Node's recursive test-runner guard when invoked from inside another node:test process.
delete childEnv.NODE_TEST_CONTEXT;
const result = spawnSync(process.execPath, args, { cwd: root, stdio: 'inherit', env: childEnv });
if (result.error) fail('failed to spawn node: ' + result.error.message, 1);
process.exit(result.status ?? 1);
