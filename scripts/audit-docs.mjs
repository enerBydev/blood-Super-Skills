#!/usr/bin/env node
// audit-docs.mjs — deterministic audit of the docs/{public,internal} federation.
// Zero dependencies, Node >= 20 ESM. Exit codes: 0 ok, 1 audit failure, 2 usage.
import { existsSync, lstatSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const DEFAULT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

export const SUBMODULE_SPECS = [
  {
    path: 'docs/public',
    repo: 'docs/public',
    url: 'https://github.com/enerBydev/blood-Super-Skills-docs.git',
  },
  {
    path: 'docs/internal',
    repo: 'docs/internal',
    url: 'git@github.com:enerBydev/blood-Super-Skills-docs-internal.git',
  },
];

export const REQUIRED_FILES = {
  'docs/public': [
    'README.md',
    'architecture/ARCHITECTURE.md',
    'guides/OFFLINE-INSTALL.md',
    'guides/PUBLISHING.md',
    'reference/SKILL-VERSIONING.md',
    'adr/README.md',
  ],
  'docs/internal': [
    'README.md',
    'program/README.md',
    'quality/README.md',
    'operations/README.md',
    'evidence/README.md',
    'evaluation/README.md',
  ],
};

// Uppercase standalone marker tokens only: lowercase Spanish/English prose ("todo")
// and words that merely contain the letters (e.g. "TODOS", "mastodon") do not match.
export const PLACEHOLDER_RE = /(?<![A-Za-z0-9_])(?:TODO|TBD|FIXME)(?![A-Za-z0-9_])/;

const EXTERNAL_LINK_RE = /^(?:[A-Za-z][A-Za-z0-9+.-]*:|\/\/)/;
const FENCE_RE = /^(`{3,}|~{3,})/;

function addError(errors, repo, code, message) {
  errors.push({ repo, code, message });
}

/** Parse .gitmodules into [{ name, path, url }] (simple git-config subset). */
export function parseGitmodules(text) {
  const sections = [];
  let current = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || line.startsWith(';')) continue;
    const header = /^\[submodule\s+"([^"]+)"\]$/.exec(line);
    if (header) {
      current = { name: header[1], path: null, url: null };
      sections.push(current);
      continue;
    }
    if (line.startsWith('[')) { current = null; continue; }
    if (!current) continue;
    const kv = /^([A-Za-z][A-Za-z0-9-]*)\s*=\s*(.*)$/.exec(line);
    if (!kv) continue;
    const key = kv[1].toLowerCase();
    let value = kv[2].trim();
    if (value.length >= 2 && ((value.startsWith('"') && value.endsWith('"')) || (value.startsWith("'") && value.endsWith("'")))) {
      value = value.slice(1, -1);
    }
    if (key === 'path') current.path = value;
    else if (key === 'url') current.url = value;
  }
  return sections;
}

export function isInitializedRepo(dir) {
  if (!existsSync(dir)) return false;
  let st;
  try { st = statSync(dir); } catch { return false; }
  if (!st.isDirectory()) return false;
  return readdirSync(dir).some((name) => name !== '.git');
}

/** Sorted repo-relative paths of all regular files, skipping .git. */
export function listRepoFiles(dir) {
  const out = [];
  const walk = (abs, rel) => {
    for (const name of readdirSync(abs).sort()) {
      if (name === '.git') continue;
      const childAbs = join(abs, name);
      const childRel = rel ? `${rel}/${name}` : name;
      const st = lstatSync(childAbs);
      if (st.isDirectory()) walk(childAbs, childRel);
      else out.push(childRel);
    }
  };
  walk(dir, '');
  return out.sort();
}

function splitTableRow(line) {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|') && !s.endsWith('\\|')) s = s.slice(0, -1);
  return s.split(/(?<!\\)\|/).map((cell) => cell.replace(/\\\|/g, '|').trim());
}

function normalizeManifestEntry(cell) {
  let p = cell.trim();
  if (p.length >= 2 && p.startsWith('`') && p.endsWith('`')) p = p.slice(1, -1).trim();
  if (p.startsWith('./')) p = p.slice(2);
  return p;
}

/** Extract file paths from markdown tables in FILE-MANIFEST.md (first column after header). */
export function parseManifestPaths(text) {
  const entries = [];
  const lines = text.split(/\r?\n/);
  let i = 0;
  while (i < lines.length) {
    if (!/^\s*\|/.test(lines[i])) { i++; continue; }
    const rows = [];
    while (i < lines.length && /^\s*\|/.test(lines[i])) {
      rows.push(splitTableRow(lines[i]));
      i++;
    }
    const sepIndex = rows.findIndex((cells) => cells.length > 0 && cells.every((c) => /^:?-{1,}:?$/.test(c)));
    if (sepIndex < 0) continue;
    for (let r = sepIndex + 1; r < rows.length; r++) {
      const first = rows[r][0] ?? '';
      if (!first.trim()) continue;
      entries.push(normalizeManifestEntry(first));
    }
  }
  return entries;
}

function stripMarkdownForLinks(text) {
  const lines = text.split(/\r?\n/);
  const out = [];
  let fence = null;
  for (const line of lines) {
    const trimmed = line.trim();
    if (!fence) {
      const m = FENCE_RE.exec(trimmed);
      if (m) {
        fence = { char: m[1][0], len: m[1].length };
        out.push('');
        continue;
      }
      out.push(line);
    } else {
      const close = /^(`{3,}|~{3,})\s*$/.exec(trimmed);
      if (close && close[1][0] === fence.char && close[1].length >= fence.len) fence = null;
      out.push('');
    }
  }
  return out.join('\n')
    .replace(/<!--[\s\S]*?-->/g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(`+)([^`]*?)\1/g, (m) => ' '.repeat(m.length));
}

function linkTargetFromRaw(raw) {
  const s = raw.trim();
  if (!s) return null;
  if (s.startsWith('<')) {
    const end = s.indexOf('>');
    if (end > 1) return s.slice(1, end).trim();
    return null;
  }
  const token = s.split(/\s+/)[0];
  return token || null;
}

function isExternalTarget(target) {
  return target.startsWith('#') || EXTERNAL_LINK_RE.test(target);
}

export function extractMarkdownLinkTargets(text) {
  const clean = stripMarkdownForLinks(text);
  const targets = [];
  const inlineRe = /!?\[[^\]]*\]\(([^)]*)\)/g;
  for (const m of clean.matchAll(inlineRe)) {
    const target = linkTargetFromRaw(m[1]);
    if (target) targets.push(target);
  }
  const defRe = /^ {0,3}\[[^\]]+\]:\s*(<[^>]+>|\S+)/gm;
  for (const m of clean.matchAll(defRe)) {
    const raw = m[1].startsWith('<') && m[1].endsWith('>') ? m[1].slice(1, -1) : m[1];
    if (raw) targets.push(raw);
  }
  return targets;
}

function auditGitmodules(root, errors) {
  const gmPath = join(root, '.gitmodules');
  if (!existsSync(gmPath) || !lstatSync(gmPath).isFile()) {
    addError(errors, 'project', 'gitmodules-missing', '.gitmodules is missing');
    return;
  }
  const sections = parseGitmodules(readFileSync(gmPath, 'utf8'));
  for (const spec of SUBMODULE_SPECS) {
    const byPath = sections.filter((s) => s.path === spec.path);
    if (byPath.length === 0) {
      addError(errors, 'project', 'gitmodules-mapping', `.gitmodules is missing the submodule path ${spec.path}`);
      continue;
    }
    if (byPath.length > 1) {
      addError(errors, 'project', 'gitmodules-mapping', `.gitmodules declares path ${spec.path} more than once`);
    }
    for (const entry of byPath) {
      if (entry.url !== spec.url) {
        addError(errors, 'project', 'gitmodules-mapping', `.gitmodules ${spec.path} url must be ${spec.url} (found ${entry.url ?? 'none'})`);
      }
    }
  }
}

function auditManifest(repoDir, repo, errors) {
  const manifestAbs = join(repoDir, 'FILE-MANIFEST.md');
  if (!existsSync(manifestAbs) || !lstatSync(manifestAbs).isFile()) {
    addError(errors, repo, 'manifest-missing', 'FILE-MANIFEST.md is missing');
    return { files: listRepoFiles(repoDir), manifestAudited: false };
  }
  const files = listRepoFiles(repoDir);
  const entries = parseManifestPaths(readFileSync(manifestAbs, 'utf8'));
  const seen = new Set();
  for (const entry of entries) {
    if (seen.has(entry)) {
      addError(errors, repo, 'manifest-duplicate', `FILE-MANIFEST.md lists a duplicate entry: ${entry}`);
    }
    seen.add(entry);
    if (entry.startsWith('/') || entry.split('/').includes('..')) {
      addError(errors, repo, 'manifest-entry-missing', `FILE-MANIFEST.md entry escapes the repository: ${entry}`);
      continue;
    }
    const abs = join(repoDir, entry);
    let isFile = false;
    if (existsSync(abs)) {
      const st = lstatSync(abs);
      isFile = st.isFile();
    }
    if (!isFile) {
      addError(errors, repo, 'manifest-entry-missing', `FILE-MANIFEST.md lists a missing file: ${entry}`);
    }
  }
  for (const file of files) {
    if (!seen.has(file)) {
      addError(errors, repo, 'manifest-coverage', `FILE-MANIFEST.md does not cover file: ${file}`);
    }
  }
  return { files, manifestAudited: true };
}

function auditRequiredFiles(repoDir, repo, errors) {
  for (const rel of REQUIRED_FILES[repo] ?? []) {
    const abs = join(repoDir, rel);
    if (!existsSync(abs) || !statSync(abs).isFile()) {
      addError(errors, repo, 'required-file-missing', `missing required file: ${rel}`);
    }
  }
}

function auditPlaceholders(repoDir, repo, files, errors) {
  for (const rel of files) {
    const abs = join(repoDir, rel);
    const buf = readFileSync(abs);
    if (buf.includes(0)) continue; // binary file
    const text = buf.toString('utf8');
    const matches = [...new Set(text.match(new RegExp(PLACEHOLDER_RE, 'g')) ?? [])].sort();
    if (matches.length) {
      addError(errors, repo, 'placeholder-marker', `${rel} contains placeholder marker(s): ${matches.join(', ')}`);
    }
  }
}

function auditLinks(repoDir, repo, files, errors) {
  const repoRoot = resolve(repoDir);
  for (const rel of files) {
    if (!rel.toLowerCase().endsWith('.md')) continue;
    const text = readFileSync(join(repoDir, rel), 'utf8');
    for (const rawTarget of extractMarkdownLinkTargets(text)) {
      if (isExternalTarget(rawTarget)) continue;
      let target = rawTarget;
      const hash = target.indexOf('#');
      if (hash >= 0) target = target.slice(0, hash);
      const query = target.indexOf('?');
      if (query >= 0) target = target.slice(0, query);
      if (!target) continue;
      try { target = decodeURIComponent(target); } catch { /* keep raw */ }
      const resolved = target.startsWith('/')
        ? resolve(repoRoot, `.${target}`)
        : resolve(dirname(join(repoDir, rel)), target);
      const inside = resolved === repoRoot || resolved.startsWith(repoRoot + sep);
      const exists = inside && existsSync(resolved);
      if (!exists) {
        addError(errors, repo, 'broken-link', `broken relative markdown link in ${rel}: ${rawTarget}`);
      }
    }
  }
}

function auditRepo(root, repo, errors) {
  const repoDir = join(root, repo);
  const manifest = auditManifest(repoDir, repo, errors);
  auditRequiredFiles(repoDir, repo, errors);
  auditPlaceholders(repoDir, repo, manifest.files, errors);
  auditLinks(repoDir, repo, manifest.files, errors);
}

function sortErrors(errors) {
  return [...errors].sort((a, b) =>
    a.repo.localeCompare(b.repo) || a.code.localeCompare(b.code) || a.message.localeCompare(b.message));
}

export function auditDocs(root, options = {}) {
  const rootAbs = resolve(root);
  const requireInternal = Boolean(options.requireInternal);
  const publicOnly = Boolean(options.publicOnly);
  if (requireInternal && publicOnly) throw new Error('requireInternal and publicOnly are mutually exclusive');
  const errors = [];
  const audited = [];
  const skipped = [];

  if (!existsSync(rootAbs) || !statSync(rootAbs).isDirectory()) {
    throw new Error(`root directory not found: ${rootAbs}`);
  }

  const docsReadme = join(rootAbs, 'docs', 'README.md');
  if (!existsSync(docsReadme) || !statSync(docsReadme).isFile()) {
    addError(errors, 'docs', 'federation-readme-missing', 'docs/README.md is missing');
  }

  auditGitmodules(rootAbs, errors);

  const publicDir = join(rootAbs, 'docs', 'public');
  if (!isInitializedRepo(publicDir)) {
    addError(errors, 'docs/public', 'repo-missing', 'docs/public is not initialized (run: git submodule update --init docs/public)');
  } else {
    auditRepo(rootAbs, 'docs/public', errors);
    audited.push('docs/public');
  }

  const internalDir = join(rootAbs, 'docs', 'internal');
  const internalPresent = isInitializedRepo(internalDir);
  if (publicOnly) {
    skipped.push('docs/internal');
  } else if (internalPresent) {
    auditRepo(rootAbs, 'docs/internal', errors);
    audited.push('docs/internal');
  } else if (requireInternal) {
    addError(errors, 'docs/internal', 'repo-missing', 'docs/internal is required but not initialized (run: git submodule update --init docs/internal)');
  } else {
    skipped.push('docs/internal');
  }

  const mode = requireInternal ? 'require-internal' : publicOnly ? 'public-only' : 'default';
  const sorted = sortErrors(errors);
  return {
    ok: sorted.length === 0,
    root: rootAbs,
    mode,
    audited,
    skipped,
    errors: sorted,
  };
}

export function formatReport(report) {
  if (report.ok) {
    const parts = report.audited.length ? report.audited.join(', ') : 'none';
    const skip = report.skipped.length ? `; skipped: ${report.skipped.join(', ')}` : '';
    return `docs audit OK (mode: ${report.mode}; audited: ${parts}${skip})`;
  }
  const lines = [`docs audit FAILED (${report.errors.length} error${report.errors.length === 1 ? '' : 's'}, mode: ${report.mode})`];
  for (const e of report.errors) lines.push(`- [${e.repo}] ${e.code}: ${e.message}`);
  return lines.join('\n');
}

export function parseArgs(argv) {
  const opts = {
    json: false,
    requireInternal: false,
    publicOnly: false,
    root: DEFAULT_ROOT,
    help: false,
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--json') opts.json = true;
    else if (arg === '--require-internal') opts.requireInternal = true;
    else if (arg === '--public-only') opts.publicOnly = true;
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
  if (opts.requireInternal && opts.publicOnly) return { error: '--require-internal and --public-only are mutually exclusive' };
  return opts;
}

export const USAGE = `Usage: node scripts/audit-docs.mjs [options]

Audits the federated documentation layout of this repository:
  - .gitmodules maps docs/public (HTTPS) and docs/internal (SSH) exactly
  - docs/README.md exists
  - each audited docs repo has README.md, FILE-MANIFEST.md and required files
  - FILE-MANIFEST.md covers every file, lists no duplicates and no missing paths
  - relative Markdown links resolve inside the docs repo
  - no TODO/TBD/FIXME placeholder markers in docs repos

Options:
  --json              Print the report as JSON
  --require-internal  Fail if docs/internal is not initialized
  --public-only       Audit docs/public only (skip docs/internal)
  --root <dir>        Repository root to audit (default: this repository)
  -h, --help          Show this help

Exit codes: 0 ok, 1 audit failure, 2 usage error.`;

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.error) {
    console.error(`audit-docs: ${opts.error}`);
    console.error(USAGE);
    process.exit(2);
  }
  if (opts.help) {
    console.log(USAGE);
    process.exit(0);
  }
  let report;
  try {
    report = auditDocs(opts.root, opts);
  } catch (err) {
    console.error(`audit-docs: ${err.message}`);
    process.exit(2);
  }
  if (opts.json) console.log(JSON.stringify(report, null, 2));
  else console.log(formatReport(report));
  process.exit(report.ok ? 0 : 1);
}

const isMain = process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url;
if (isMain) main();
