#!/usr/bin/env node
// audit-files.mjs — validate FILE-MANIFEST.md against the git index.
// Every tracked root-repo file except knowledge/upstream/** must have a real
// row with a specific purpose and a runnable verification command.
import { existsSync, lstatSync, readFileSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const DEFAULT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const MANIFEST_FILE = 'FILE-MANIFEST.md';
export const AUDIT_KIND = 'bloodlang-file-manifest-audit';
export const EXCLUDED_PREFIXES = ['knowledge/upstream/'];
export const EXCLUSION_GLOBS = ['knowledge/upstream/**'];
export const MIN_PURPOSE_LENGTH = 12;
export const PLACEHOLDER_RE = /(?<![A-Za-z0-9])(?:TODO|TBD|FIXME|PLACEHOLDER|XXX)(?![A-Za-z0-9])/i;
const GENERIC_PURPOSES = new Set([
  'file', 'files', 'docs', 'documentation', 'doc', 'config', 'configuration',
  'test', 'tests', 'source', 'source file', 'source code', 'script', 'script file',
  'module', 'module file', 'data', 'data file', 'json file', 'markdown file',
  'helper', 'helper file', 'misc', 'other', 'various', 'tbd', 'todo', 'n/a',
]);
const VERIFICATION_RE = /^(?:node|npm|git|bash|sh)\s/;

function isExcluded(path) {
  return EXCLUDED_PREFIXES.some((prefix) => path.startsWith(prefix));
}

function unwrapCell(cell) {
  const t = cell.trim();
  if (t.length >= 2 && t.startsWith('`') && t.endsWith('`') && !t.slice(1, -1).includes('`')) {
    return t.slice(1, -1).trim();
  }
  return t;
}

function splitRow(line) {
  const trimmed = line.trim();
  if (!trimmed.startsWith('|') || !trimmed.endsWith('|')) return null;
  return trimmed.slice(1, -1).split('|').map((c) => c.trim());
}

function isSeparatorLine(line) {
  const cells = splitRow(line);
  return Boolean(cells && cells.length === 3 && cells.every((c) => /^:?-{3,}:?$/.test(c)));
}

export function parseManifest(text) {
  const errors = [];
  const rows = [];
  const lines = String(text).split(/\r?\n/);
  let headerIndex = -1;
  for (let i = 0; i < lines.length; i++) {
    const cells = splitRow(lines[i]);
    if (cells && cells.length === 3 && cells.map((c) => c.toLowerCase()).join('|') === 'path|purpose|verification') {
      headerIndex = i;
      break;
    }
  }
  if (headerIndex < 0) {
    return { rows, errors: ['FILE-MANIFEST.md: missing table header "| Path | Purpose | Verification |"'] };
  }
  if (headerIndex + 1 >= lines.length || !isSeparatorLine(lines[headerIndex + 1])) {
    errors.push('FILE-MANIFEST.md: table header must be followed by a 3-column separator row');
    return { rows, errors };
  }
  for (let i = headerIndex + 2; i < lines.length; i++) {
    const raw = lines[i];
    if (!raw.trim().startsWith('|')) break;
    const cells = splitRow(raw);
    if (!cells || cells.length !== 3) {
      errors.push(`FILE-MANIFEST.md:${i + 1}: malformed table row (expected 3 columns)`);
      continue;
    }
    rows.push({
      path: unwrapCell(cells[0]),
      purpose: unwrapCell(cells[1]),
      verification: unwrapCell(cells[2]),
      line: i + 1,
    });
  }
  if (rows.length === 0) errors.push('FILE-MANIFEST.md: table contains no rows');
  return { rows, errors };
}

export function lsTracked(root) {
  const res = spawnSync('git', ['-C', root, 'ls-files', '-s', '-z'], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  if (res.error) return { error: `git ls-files failed: ${res.error.message}`, files: [], modes: new Map() };
  if (res.status !== 0) {
    const detail = (res.stderr || '').trim() || `exit ${res.status}`;
    return { error: `git ls-files failed: ${detail}`, files: [], modes: new Map() };
  }
  const records = String(res.stdout).split('\0').filter(Boolean);
  const modes = new Map();
  const files = [];
  for (const record of records) {
    const tab = record.indexOf('\t');
    if (tab < 0) continue;
    const meta = record.slice(0, tab).split(' ');
    const path = record.slice(tab + 1);
    if (!path) continue;
    files.push(path);
    modes.set(path, meta[0]);
  }
  files.sort();
  return { files, modes };
}

export function auditFiles({ root = DEFAULT_ROOT } = {}) {
  const base = resolve(root);
  const errors = [];
  const result = {
    schema: 1,
    kind: AUDIT_KIND,
    ok: false,
    root: base,
    manifest: MANIFEST_FILE,
    tracked: 0,
    excluded: 0,
    expected: 0,
    entries: 0,
    errors,
  };
  const manifestPath = join(base, MANIFEST_FILE);
  if (!existsSync(manifestPath)) {
    errors.push(`${MANIFEST_FILE}: missing`);
    return result;
  }
  let text;
  try { text = readFileSync(manifestPath, 'utf8'); }
  catch (e) {
    errors.push(`${MANIFEST_FILE}: unreadable (${e.code ?? 'error'})`);
    return result;
  }
  const parsed = parseManifest(text);
  errors.push(...parsed.errors);
  result.entries = parsed.rows.length;

  const trackedRes = lsTracked(base);
  if (trackedRes.error) {
    errors.push(trackedRes.error);
    return result;
  }
  const tracked = trackedRes.files;
  const modes = trackedRes.modes;
  const excluded = tracked.filter(isExcluded);
  const expected = tracked.filter((p) => !isExcluded(p));
  result.tracked = tracked.length;
  result.excluded = excluded.length;
  result.expected = expected.length;

  // Explicit documented exclusion (not silent).
  if (!text.includes('knowledge/upstream/**')) {
    errors.push('FILE-MANIFEST.md: must explicitly document the knowledge/upstream/** exclusion');
  }
  if (!text.includes('shared/source-lock.json')) {
    errors.push('FILE-MANIFEST.md: must document that knowledge/upstream/** is inventoried by shared/source-lock.json');
  }

  const trackedSet = new Set(tracked);
  const entryMap = new Map();
  for (const row of parsed.rows) {
    const p = row.path;
    if (!p) {
      errors.push(`FILE-MANIFEST.md:${row.line}: empty path`);
      continue;
    }
    if (p.startsWith('/') || p.includes('\\') || p.split('/').some((part) => part === '..')) {
      errors.push(`FILE-MANIFEST.md:${row.line}: invalid path ${p}`);
      continue;
    }
    if (entryMap.has(p)) {
      errors.push(`duplicate manifest entry: ${p} (lines ${entryMap.get(p).line} and ${row.line})`);
      continue;
    }
    entryMap.set(p, row);
    if (isExcluded(p)) {
      errors.push(`manifest entry lists excluded upstream path: ${p}`);
    }
    if (!trackedSet.has(p)) {
      errors.push(`ghost manifest entry (not tracked): ${p}`);
    } else if (modes.get(p) !== '160000' && !existsSync(join(base, p))) {
      errors.push(`manifest entry missing on disk: ${p}`);
    }
    const purpose = row.purpose.trim();
    const verification = row.verification.trim();
    if (purpose.length < MIN_PURPOSE_LENGTH || GENERIC_PURPOSES.has(purpose.toLowerCase())) {
      errors.push(`generic or empty purpose for ${p}`);
    }
    if (PLACEHOLDER_RE.test(purpose) || PLACEHOLDER_RE.test(verification)) {
      errors.push(`placeholder marker in manifest row for ${p}`);
    }
    if (!verification || !VERIFICATION_RE.test(verification)) {
      errors.push(`missing or non-runnable verification for ${p}`);
    }
  }

  for (const p of expected) {
    if (!entryMap.has(p)) errors.push(`missing manifest entry: ${p}`);
  }
  // Tracked entries deleted from the working tree (even if still in the index).
  // Gitlinks (mode 160000) may legitimately have no initialized directory.
  for (const p of expected) {
    if (entryMap.has(p) && modes.get(p) !== '160000') {
      let ok = false;
      try { lstatSync(join(base, p)); ok = true; } catch { ok = false; }
      if (!ok && !errors.includes(`manifest entry missing on disk: ${p}`)) {
        errors.push(`manifest entry missing on disk: ${p}`);
      }
    }
  }
  result.ok = errors.length === 0;
  return result;
}

export const USAGE = `Usage: node scripts/audit-files.mjs [options]

Validates FILE-MANIFEST.md against git ls-files for the root repository:
  - every tracked file except knowledge/upstream/** has exactly one row
  - the knowledge/upstream/** exclusion is explicitly documented (inventoried by source-lock.json)
  - no ghost, duplicate or placeholder/generic rows; verification commands are real

Options:
  --json        Print the report as JSON
  --root <dir>  Repository root to audit (default: this repository)
  -h, --help    Show this help

Exit codes: 0 ok, 1 audit failure, 2 usage error.`;

export function parseArgs(argv) {
  const opts = { json: false, root: DEFAULT_ROOT, help: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--json') opts.json = true;
    else if (arg === '--help' || arg === '-h') opts.help = true;
    else if (arg === '--root') {
      const value = argv[++i];
      if (!value || value.startsWith('--')) return { error: '--root requires a directory path' };
      opts.root = resolve(value);
    } else if (arg.startsWith('--root=')) {
      const value = arg.slice('--root='.length);
      if (!value) return { error: '--root requires a directory path' };
      opts.root = resolve(value);
    } else {
      return { error: `unknown argument: ${arg}` };
    }
  }
  return opts;
}

function formatReport(report) {
  if (report.ok) {
    return `file manifest OK: ${report.entries} rows cover ${report.expected} tracked files (${report.excluded} excluded knowledge/upstream/** files inventoried by source-lock.json)`;
  }
  const lines = [`file manifest audit FAILED (${report.errors.length} error${report.errors.length === 1 ? '' : 's'})`];
  for (const e of report.errors) lines.push(`- ${e}`);
  return lines.join('\n');
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.error) {
    console.error(`audit-files: ${opts.error}`);
    console.error(USAGE);
    process.exit(2);
  }
  if (opts.help) { console.log(USAGE); process.exit(0); }
  if (!existsSync(opts.root) || !statSync(opts.root).isDirectory()) {
    console.error(`audit-files: root not found: ${opts.root}`);
    process.exit(2);
  }
  let report;
  try { report = auditFiles({ root: opts.root }); }
  catch (err) { console.error(`audit-files: ${err.message}`); process.exit(2); }
  if (opts.json) console.log(JSON.stringify(report, null, 2));
  else console.log(formatReport(report));
  process.exit(report.ok ? 0 : 1);
}

const isMain = process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url;
if (isMain) main();
