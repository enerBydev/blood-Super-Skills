#!/usr/bin/env node
// audit-files.mjs — validate FILE-MANIFEST.md against the git index.
// Every tracked root-repo file except knowledge/upstream/** must have a real
// row with a specific purpose and a runnable verification command.
import { existsSync, lstatSync, readFileSync, statSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { isValidSourceId } from '../tools/provenance.mjs';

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
export const VERIFICATION_PREFIXES = ['node', 'npm', 'git', 'bash', 'sh'];
const VERIFICATION_PREFIX_RE = /^(?:node|npm|git|bash|sh)\s/;
const TRIVIAL_VERIFY_RE = /^(?:node|npm)\s+(?:--version|-v|--help|-h)\b|^(?:true|echo|printf|:)\b/i;
const TRIVIAL_FLAG_RE = /(?:^|\s)(?:--version|-v|--help|-h)(?=\s|$)/;
const PATH_TOKEN_RE = /(?:^|[\s"'=`])((?:[A-Za-z0-9_.-]+\/)+[A-Za-z0-9_.-]+)/g;
const EXACT_ALLOWED_VERIFICATIONS = new Set(['npm test']);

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

export function extractPathTokens(command) {
  const tokens = [];
  const re = new RegExp(PATH_TOKEN_RE.source, 'g');
  let m;
  while ((m = re.exec(command))) tokens.push(m[1]);
  return tokens;
}

/** Validate the verification column: real command prefix + existing repo paths, no trivial probes. */
export function validateVerification(command, base, errors, targetPath) {
  const cmd = command.trim();
  if (!cmd) {
    errors.push(`missing or non-runnable verification for ${targetPath}`);
    return;
  }
  if (EXACT_ALLOWED_VERIFICATIONS.has(cmd)) return;
  if (!VERIFICATION_PREFIX_RE.test(cmd)) {
    errors.push(`missing or non-runnable verification for ${targetPath} (must start with ${VERIFICATION_PREFIXES.join('|')})`);
    return;
  }
  if (TRIVIAL_VERIFY_RE.test(cmd) || TRIVIAL_FLAG_RE.test(cmd)) {
    errors.push(`trivial or bogus verification command for ${targetPath}: ${cmd}`);
    return;
  }
  const tokens = extractPathTokens(cmd);
  if (tokens.length === 0) {
    errors.push(`verification must reference an existing repository path for ${targetPath}: ${cmd}`);
    return;
  }
  const baseAbs = resolve(base);
  for (const token of tokens) {
    if (token.includes('..') || token.startsWith('/') || token.split('/').some((part) => part === '' || part === '.' || part === '..')) {
      errors.push(`verification references invalid path ${token} for ${targetPath}`);
      continue;
    }
    const abs = resolve(baseAbs, token);
    if (abs !== baseAbs && !abs.startsWith(baseAbs + sep)) {
      errors.push(`verification path escapes repository: ${token} for ${targetPath}`);
      continue;
    }
    let exists = false;
    try { lstatSync(abs); exists = true; } catch { exists = false; }
    if (!exists) {
      errors.push(`verification references missing path: ${token} (for ${targetPath})`);
      continue;
    }
    if (/^node\s+--test\b/.test(cmd) && !token.endsWith('.test.mjs')) {
      errors.push(`node --test verification must reference .test.mjs files for ${targetPath}: ${token}`);
    }
  }
  if (/^node\s+--check\b/.test(cmd) && tokens.length !== 1) {
    errors.push(`node --check verification must reference exactly one file for ${targetPath}`);
  }
}

function validateUpstreamLock(root, trackedUpstream, errors) {
  const lockAbs = join(root, 'shared', 'source-lock.json');
  if (!existsSync(lockAbs)) {
    errors.push('shared/source-lock.json: missing (required to audit knowledge/upstream/**)');
    return null;
  }
  let lock;
  try { lock = JSON.parse(readFileSync(lockAbs, 'utf8')); }
  catch { errors.push('shared/source-lock.json: invalid JSON'); return null; }
  if (!lock || typeof lock !== 'object' || Array.isArray(lock) || !lock.sources || typeof lock.sources !== 'object' || Array.isArray(lock.sources)) {
    errors.push('shared/source-lock.json: missing sources object');
    return null;
  }
  const expected = new Set();
  for (const [id, entry] of Object.entries(lock.sources)) {
    if (!isValidSourceId(id)) {
      errors.push(`shared/source-lock.json: invalid source id ${JSON.stringify(id)}`);
      continue;
    }
    if (!entry || typeof entry !== 'object' || Array.isArray(entry) || !Array.isArray(entry.files)) {
      errors.push(`shared/source-lock.json: source ${id} files must be an array`);
      continue;
    }
    if (Number.isInteger(entry.fileCount) && entry.fileCount !== entry.files.length) {
      errors.push(`shared/source-lock.json: source ${id} fileCount=${entry.fileCount} != files.length=${entry.files.length}`);
    }
    for (const f of entry.files) {
      const p = f && typeof f === 'object' ? f.path : undefined;
      if (typeof p !== 'string' || !p || p.startsWith('/') || p.includes('\\') || p.includes('\0') || p.split('/').some((part) => part === '' || part === '.' || part === '..')) {
        errors.push(`shared/source-lock.json: source ${id} has invalid file path`);
        continue;
      }
      expected.add(`knowledge/upstream/${id}/${p}`);
    }
  }
  const trackedSet = new Set(trackedUpstream);
  for (const p of [...expected].sort()) {
    if (!trackedSet.has(p)) errors.push(`locked upstream file missing from git index: ${p}`);
  }
  for (const p of [...trackedSet].sort()) {
    if (!expected.has(p)) errors.push(`tracked upstream file not in source-lock.json: ${p}`);
  }
  if (trackedUpstream.length !== expected.size) {
    errors.push(`tracked upstream file count ${trackedUpstream.length} != source-lock file count ${expected.size}`);
  }
  return expected.size;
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
    lockedUpstream: null,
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
  result.lockedUpstream = validateUpstreamLock(base, excluded, errors);

  // Explicit documented exclusion (not silent, and not inferred from a table row path).
  const proseLines = text.split(/\r?\n/).filter((line) => !line.trim().startsWith('|'));
  if (!proseLines.some((line) => line.includes('knowledge/upstream/**'))) {
    errors.push('FILE-MANIFEST.md: must explicitly document the knowledge/upstream/** exclusion');
  }
  if (!proseLines.some((line) => line.includes('knowledge/upstream/**') && line.includes('shared/source-lock.json'))) {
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
    }
    const purpose = row.purpose.trim();
    if (purpose.length < MIN_PURPOSE_LENGTH || GENERIC_PURPOSES.has(purpose.toLowerCase())) {
      errors.push(`generic or empty purpose for ${p}`);
    }
    if (PLACEHOLDER_RE.test(purpose) || PLACEHOLDER_RE.test(row.verification)) {
      errors.push(`placeholder marker in manifest row for ${p}`);
    }
    validateVerification(row.verification, base, errors, p);
  }

  for (const p of expected) {
    if (!entryMap.has(p)) errors.push(`missing manifest entry: ${p}`);
  }

  // Every tracked non-upstream path must be a regular file on disk; gitlinks
  // (mode 160000) may be uninitialized directories but never symlinks/files.
  for (const p of expected) {
    const abs = join(base, p);
    const mode = modes.get(p);
    if (mode === '160000') {
      try {
        const st = lstatSync(abs);
        if (st.isSymbolicLink()) errors.push(`gitlink entry is a symlink: ${p}`);
        else if (!st.isDirectory()) errors.push(`gitlink entry is not a directory: ${p}`);
      } catch { /* uninitialized submodule directory is allowed */ }
      continue;
    }
    let st = null;
    try { st = lstatSync(abs); }
    catch (e) {
      if (entryMap.has(p)) errors.push(`manifest entry missing on disk: ${p}`);
      else errors.push(`tracked file missing on disk: ${p}`);
      continue;
    }
    if (st.isSymbolicLink()) {
      errors.push(`manifest entry is a symlink: ${p}`);
    } else if (!st.isFile()) {
      errors.push(`manifest entry is not a regular file (${st.isDirectory() ? 'directory' : 'special'}): ${p}`);
    }
  }
  result.ok = errors.length === 0;
  return result;
}

export const USAGE = `Usage: node scripts/audit-files.mjs [options]

Validates FILE-MANIFEST.md against git ls-files for the root repository:
  - every tracked file except knowledge/upstream/** has exactly one row
  - knowledge/upstream/** is explicitly documented and its tracked paths match
    shared/source-lock.json exactly (no stray or missing upstream files)
  - no ghost, duplicate, placeholder or generic-purpose rows
  - purpose is specific (>= 12 chars, not a generic label)
  - verification starts with node|npm|git|bash|sh (or exact "npm test"), is
    not a trivial version/help/true/echo probe, references at least one
    existing repository path, and node --test only references existing
    .test.mjs files; node --check references exactly one existing file
  - every tracked non-upstream path is a regular file on disk (gitlinks
    docs/public and docs/internal may be uninitialized directories; symlinks
    and directories replacing tracked files are rejected)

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
