#!/usr/bin/env node
// audit-docs.mjs — deterministic audit of the docs/{public,internal} federation.
// Zero dependencies, Node >= 20 ESM. Exit codes: 0 ok, 1 audit failure, 2 usage.
import { existsSync, lstatSync, readdirSync, readFileSync, readlinkSync, realpathSync, statSync } from 'node:fs';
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

// Prose-only placeholder policy: uppercase tokens at token boundaries. ASCII
// letters/digits block a match; underscore, punctuation and whitespace are
// boundaries (so TODO_ITEM is flagged while todo, TODOS and mastodon are not).
// Non-prose content is stripped consistently before scanning: fenced and
// indented code (CommonMark-aware, including code nested in lists/blockquotes),
// inline code, HTML comments, URLs (scheme, mailto, www and bare domains),
// inline/image destinations and titles, and reference-definition targets and
// titles. Link text and image alt text remain prose.
export const PLACEHOLDER_RE = /(?<![A-Za-z0-9])(?:TODO|TBD|FIXME)(?![A-Za-z0-9])/;

const EXTERNAL_LINK_RE = /^(?:[A-Za-z][A-Za-z0-9+.-]*:|\/\/)/;
const FENCE_RE = /^(`{3,}|~{3,})/;
const URL_RE = /(?:\b[A-Za-z][A-Za-z0-9+.-]*:\/\/|\bmailto:|\bwww\.)\S+|(?<![A-Za-z0-9_\/@-])(?:[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?\.)+[A-Za-z]{2,}(?:\/[^\s<>()[\]]*)?/gi;
const REF_DEF_RE = /^( {0,3}\[[^\]]+\]:\s*)(.*)$/gm;
const MANIFEST_HEADER_RE = /^(?:file|files|file\s*name|path|paths|file\s*path|filepath|relative\s*path)$/i;

function addError(errors, repo, code, message) {
  errors.push({ repo, code, message });
}

function stripGitConfigComment(line) {
  let inQuotes = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === '\\' && inQuotes && i + 1 < line.length) { i++; continue; }
    if (ch === '"') { inQuotes = !inQuotes; continue; }
    if (!inQuotes && (ch === '#' || ch === ';')) return line.slice(0, i);
  }
  return line;
}

function parseGitConfigValue(raw) {
  const s = stripGitConfigComment(raw).trim();
  let out = '';
  let inQuotes = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inQuotes) {
      if (ch === '\\' && i + 1 < s.length) {
        const next = s[++i];
        if (next === 'n') out += '\n';
        else if (next === 't') out += '\t';
        else if (next === 'b') out += '\b';
        else out += next;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        out += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else {
      out += ch;
    }
  }
  return out.trim();
}

/** Parse .gitmodules into [{ name, path, url }] with git-config semantics. */
export function parseGitmodules(text) {
  const sections = [];
  let current = null;
  for (const raw of text.split(/\r?\n/)) {
    const line = stripGitConfigComment(raw).trim();
    if (!line) continue;
    const header = /^\[submodule\s+"([^"]+)"\]$/i.exec(line);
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
    if (key === 'path') current.path = parseGitConfigValue(kv[2]);
    else if (key === 'url') current.url = parseGitConfigValue(kv[2]);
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

/** Sorted repo-relative paths of all entries except directories and .git (symlinks included). */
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

function extractMarkdownTables(text) {
  const lines = text.split(/\r?\n/);
  const tables = [];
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
    const headerRows = rows.slice(0, sepIndex);
    tables.push({
      header: headerRows[headerRows.length - 1] ?? [],
      rows: rows.slice(sepIndex + 1),
    });
  }
  return tables;
}

/**
 * Extract file paths from the inventory table in FILE-MANIFEST.md.
 * The inventory is the first Markdown table whose first header cell is a
 * path-like name (File, Files, Path, Paths, File path, Filepath, Relative path;
 * case-insensitive). If no table has such a header, the first Markdown table is
 * used. Any other explanatory tables are ignored.
 */
export function parseManifestPaths(text) {
  const tables = extractMarkdownTables(text);
  if (!tables.length) return [];
  const inventory = tables.find((t) => MANIFEST_HEADER_RE.test((t.header[0] ?? '').replace(/`/g, '').trim()))
    ?? tables[0];
  return inventory.rows
    .map((row) => normalizeManifestEntry(row[0] ?? ''))
    .filter(Boolean);
}

function indentColumns(line) {
  let cols = 0;
  let idx = 0;
  while (idx < line.length) {
    const ch = line[idx];
    if (ch === ' ') { cols++; idx++; }
    else if (ch === '\t') { cols += 4 - (cols % 4); idx++; }
    else break;
  }
  return { cols, idx };
}

function stripBlockquotes(line) {
  let rest = line;
  let depth = 0;
  for (;;) {
    const m = /^ {0,3}> ?/.exec(rest);
    if (!m) break;
    depth++;
    rest = rest.slice(m[0].length);
  }
  return { depth, rest };
}

// CommonMark-aware non-prose stripping. Indented code (4 spaces or a tab at
// top level, or 4 columns beyond a list item's content indentation) and
// indented code inside blockquotes are blanked, while nested list items and
// list continuations remain prose so links/placeholders there are audited.
// Indented code cannot interrupt a paragraph, so 4-space/tab continuation
// lines immediately following paragraph prose stay prose; an unindented ATX
// heading terminates any open list.
export function stripMarkdownNonProse(text) {
  const lines = text.split(/\r?\n/);
  const out = [];
  const states = new Map(); // blockquote depth -> { lists, fence, prevBlank, paragraph }
  const stateFor = (depth) => {
    if (!states.has(depth)) states.set(depth, { lists: [], fence: null, prevBlank: false, paragraph: false });
    return states.get(depth);
  };
  for (const rawLine of lines) {
    const { depth, rest } = stripBlockquotes(rawLine);
    const state = stateFor(depth);
    const trimmed = rest.trim();
    if (state.fence) {
      const close = /^(`{3,}|~{3,})\s*$/.exec(trimmed);
      if (close && close[1][0] === state.fence.char && close[1].length >= state.fence.len) state.fence = null;
      out.push('');
      state.prevBlank = false;
      state.paragraph = false;
      continue;
    }
    if (trimmed === '') {
      out.push('');
      state.prevBlank = true;
      state.paragraph = false;
      continue;
    }
    const { cols, idx } = indentColumns(rest);
    const content = rest.slice(idx);
    const isAtxHeading = cols <= 3 && /^#{1,6}(?:[ \t]|$)/.test(content);
    if (state.lists.length) {
      const top = state.lists[state.lists.length - 1];
      // A blank line followed by a less-indented block, or an unindented ATX
      // heading even without a blank line, terminates the list.
      if ((state.prevBlank || isAtxHeading) && cols < top.contentIndent) state.lists = [];
    }
    const inParagraph = state.paragraph && !state.prevBlank;
    let isCode = false;
    if (!inParagraph) {
      if (state.lists.length) {
        const top = state.lists[state.lists.length - 1];
        if (cols >= top.contentIndent + 4) isCode = true;
      } else if (cols >= 4) {
        isCode = true;
      }
    }
    const fenceIndent = state.lists.length ? cols - state.lists[state.lists.length - 1].contentIndent : cols;
    if (!isCode && (!inParagraph || fenceIndent <= 3)) {
      const open = FENCE_RE.exec(trimmed);
      if (open) {
        state.fence = { char: open[1][0], len: open[1].length };
        out.push('');
        state.prevBlank = false;
        state.paragraph = false;
        continue;
      }
    }
    if (isCode) {
      out.push('');
      state.prevBlank = false;
      state.paragraph = false;
      continue;
    }
    const marker = /^([-+*]|\d{1,9}[.)])(?:[ \t]+|$)/.exec(content);
    if (marker) {
      let valid = false;
      while (state.lists.length) {
        const top = state.lists[state.lists.length - 1];
        if (cols >= top.contentIndent && cols <= top.contentIndent + 3) { valid = true; break; }
        state.lists.pop();
      }
      if (!valid && state.lists.length === 0) valid = cols <= 3;
      if (valid) {
        const after = content.slice(marker[1].length);
        const spaces = Math.max(1, indentColumns(after).cols);
        state.lists.push({ markerIndent: cols, contentIndent: cols + marker[1].length + spaces });
        out.push(rawLine);
        state.prevBlank = false;
        state.paragraph = !isAtxHeading;
        continue;
      }
    }
    out.push(rawLine);
    state.prevBlank = false;
    state.paragraph = !isAtxHeading;
  }
  return out.join('\n')
    .replace(/<!--[\s\S]*?(?:-->|$)/g, (m) => m.replace(/[^\n]/g, ' '))
    .replace(/(`+)([^`]*?)\1/g, (m) => ' '.repeat(m.length));
}

export function stripUrls(text) {
  return text.replace(URL_RE, (m) => ' '.repeat(m.length));
}

function findClosingBracket(text, openIndex) {
  let depth = 0;
  for (let i = openIndex; i < text.length; i++) {
    const ch = text[i];
    if (ch === '\\') { i++; continue; }
    if (ch === '[') depth++;
    else if (ch === ']') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

function findClosingParen(text, openIndex) {
  let depth = 0;
  let angle = false;
  let quote = null;
  let seenSpace = false;
  for (let i = openIndex; i < text.length; i++) {
    const ch = text[i];
    if (ch === '\\') { i++; continue; }
    if (angle) {
      if (ch === '>') angle = false;
      continue;
    }
    if (quote) {
      if (ch === quote) quote = null;
      continue;
    }
    if (depth === 1) {
      if (ch === '<') { angle = true; continue; }
      if ((ch === '"' || ch === "'") && seenSpace) { quote = ch; continue; }
      if (ch === ' ' || ch === '\t') { seenSpace = true; continue; }
    }
    if (ch === '(') depth++;
    else if (ch === ')') {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/** Balanced inline link/image scanner (recurses into link text): returns [{ start, end, openParen, text, rawTarget }]. */
export function findInlineMarkdownLinks(text) {
  const links = [];
  const scan = (str, baseOffset) => {
    let i = 0;
    while (i < str.length) {
      const ch = str[i];
      if (ch === '\\') { i += 2; continue; }
      if (ch !== '[') { i++; continue; }
      const closeBracket = findClosingBracket(str, i);
      if (closeBracket < 0) { i++; continue; }
      if (str[closeBracket + 1] !== '(') { i++; continue; }
      const openParen = closeBracket + 1;
      const closeParen = findClosingParen(str, openParen);
      if (closeParen < 0) { i++; continue; }
      const innerText = str.slice(i + 1, closeBracket);
      links.push({
        start: baseOffset + (i > 0 && str[i - 1] === '!' ? i - 1 : i),
        end: baseOffset + closeParen + 1,
        openParen: baseOffset + openParen,
        text: innerText,
        rawTarget: str.slice(openParen + 1, closeParen),
      });
      if (innerText.includes('[')) scan(innerText, baseOffset + i + 1);
      i = closeParen + 1;
    }
  };
  scan(text, 0);
  links.sort((a, b) => a.start - b.start || a.end - b.end);
  return links;
}

function parseLinkDestination(raw) {
  const s = raw.trim();
  if (!s) return null;
  if (s.startsWith('<')) {
    for (let i = 1; i < s.length; i++) {
      if (s[i] === '\\') { i++; continue; }
      if (s[i] === '>') {
        const dest = s.slice(1, i).trim();
        return dest || null;
      }
    }
    return null;
  }
  const token = s.split(/\s+/)[0];
  return token || null;
}

function isExternalTarget(target) {
  return target.startsWith('#') || EXTERNAL_LINK_RE.test(target);
}

function stripLinkDestinations(text) {
  let out = text;
  const links = findInlineMarkdownLinks(text).sort((a, b) => b.openParen - a.openParen);
  for (const link of links) {
    out = out.slice(0, link.openParen)
      + out.slice(link.openParen, link.end).replace(/[^\n]/g, ' ')
      + out.slice(link.end);
  }
  const lines = out.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const m = /^( {0,3}\[[^\]]+\]:\s*)(.*)$/.exec(lines[i]);
    if (!m) continue;
    lines[i] = m[1] + ' '.repeat(lines[i].length - m[1].length);
    if (i + 1 < lines.length && /^[ \t]+(?:"[^"\n]*"|'[^'\n]*'|\([^)\n]*\))[ \t]*$/.test(lines[i + 1])) {
      lines[i + 1] = ' '.repeat(lines[i + 1].length);
    }
  }
  return lines.join('\n');
}

export function extractMarkdownLinkTargets(text) {
  const clean = stripMarkdownNonProse(text);
  const targets = [];
  for (const link of findInlineMarkdownLinks(clean)) {
    const target = parseLinkDestination(link.rawTarget);
    if (target) targets.push(target);
  }
  for (const m of clean.matchAll(REF_DEF_RE)) {
    const target = parseLinkDestination(m[2]);
    if (target) targets.push(target);
  }
  return targets;
}

function auditGitmodules(root, errors) {
  const gmPath = join(root, '.gitmodules');
  if (!existsSync(gmPath) || !lstatSync(gmPath).isFile()) {
    addError(errors, 'project', 'gitmodules-missing', '.gitmodules is missing');
    return;
  }
  const gmText = readFileSync(gmPath, 'utf8');
  for (const raw of gmText.split(/\r?\n/)) {
    const line = stripGitConfigComment(raw).trim();
    if (/^\[submodule\s*\.\s*[^\]]+\]$/i.test(line)) {
      addError(errors, 'project', 'gitmodules-mapping', `.gitmodules uses legacy dotted submodule section ${line}; use [submodule "name"]`);
    }
  }
  const sections = parseGitmodules(gmText);
  const nameCounts = new Map();
  for (const section of sections) {
    const count = (nameCounts.get(section.name) ?? 0) + 1;
    nameCounts.set(section.name, count);
    if (count === 2) {
      addError(errors, 'project', 'gitmodules-mapping', `.gitmodules declares submodule section "${section.name}" more than once`);
    }
  }
  const allowedPaths = new Set(SUBMODULE_SPECS.map((s) => s.path));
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
  for (const section of sections) {
    if (!allowedPaths.has(section.path)) {
      addError(errors, 'project', 'gitmodules-mapping', `.gitmodules has unexpected submodule section "${section.name}" (path: ${section.path ?? 'none'}); only docs/public and docs/internal are allowed`);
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
    let ok = false;
    if (existsSync(abs)) {
      const st = lstatSync(abs);
      ok = st.isFile() || st.isSymbolicLink();
    }
    if (!ok) {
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

function auditSymlinks(repoDir, repo, errors) {
  const repoRoot = resolve(repoDir);
  let repoRootReal = repoRoot;
  try { repoRootReal = realpathSync(repoRoot); } catch { /* keep lexical root */ }
  const inside = (p) => p === repoRoot || p.startsWith(repoRoot + sep);
  const insideReal = (p) => p === repoRootReal || p.startsWith(repoRootReal + sep);
  const walk = (abs, rel) => {
    for (const name of readdirSync(abs).sort()) {
      if (name === '.git') continue;
      const childAbs = join(abs, name);
      const childRel = rel ? `${rel}/${name}` : name;
      const st = lstatSync(childAbs);
      if (st.isSymbolicLink()) {
        let target = '';
        try { target = readlinkSync(childAbs); } catch { target = '(unreadable)'; }
        const lexical = resolve(dirname(childAbs), target);
        let reason = null;
        if (!inside(lexical)) {
          reason = 'target escapes the repository';
        } else {
          try {
            const real = realpathSync(childAbs);
            if (!insideReal(real)) reason = 'resolves outside the repository';
          } catch {
            reason = 'broken target';
          }
        }
        if (reason) {
          addError(errors, repo, 'symlink-invalid', `symlink rejected (${reason}): ${childRel} -> ${target}`);
        }
      } else if (st.isDirectory()) {
        walk(childAbs, childRel);
      }
    }
  };
  walk(repoDir, '');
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
    let buf;
    try { buf = readFileSync(abs); } catch { continue; }
    if (buf.includes(0)) continue; // binary file
    const text = buf.toString('utf8');
    const prose = stripUrls(stripLinkDestinations(stripMarkdownNonProse(text)));
    const matches = [...new Set(prose.match(new RegExp(PLACEHOLDER_RE.source, 'g')) ?? [])].sort();
    if (matches.length) {
      addError(errors, repo, 'placeholder-marker', `${rel} contains placeholder marker(s): ${matches.join(', ')}`);
    }
  }
}

function stripInlineHeadingFormatting(text) {
  let t = String(text);
  t = t.replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1');
  t = t.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1');
  t = t.replace(/\[([^\]]*)\]\[[^\]]*\]/g, '$1');
  t = t.replace(/(`+)([^`]*?)\1/g, '$2');
  t = t.replace(/<[^>]+>/g, '');
  t = t.replace(/&(?:[A-Za-z][A-Za-z0-9]+|#\d+|#x[0-9A-Fa-f]+);/g, '');
  // Intraword underscores are literal text (snake_case_name), never emphasis
  // delimiters under CommonMark; keep them out of the emphasis stripping below.
  const sentinel = '\uE000';
  t = t.replace(/(?<=[\p{L}\p{N}])(_+)(?=[\p{L}\p{N}])/gu, (m) => sentinel.repeat(m.length));
  t = t.replace(/(\*\*|__)(.+?)\1/g, '$2');
  t = t.replace(/(\*|_)(.+?)\1/g, '$2');
  return t.replaceAll(sentinel, '_');
}

/** GitHub-style heading slug: lowercase, punctuation removed, whitespace -> '-'. */
export function githubHeadingSlug(text) {
  return stripInlineHeadingFormatting(text)
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\p{M}\s_-]/gu, '')
    .replace(/\s/g, '-');
}

/** Extract GitHub-style anchors (ATX/setext headings, duplicate suffixes, explicit <a id>). */
export function extractMarkdownAnchors(text) {
  const anchors = new Set();
  const counts = new Map();
  const add = (raw) => {
    const base = githubHeadingSlug(raw);
    if (!base) return;
    let candidate = base;
    let n = counts.get(base) ?? 0;
    while (anchors.has(candidate)) {
      n++;
      candidate = `${base}-${n}`;
    }
    counts.set(base, n);
    anchors.add(candidate);
  };
  const source = String(text);
  const proseLines = stripMarkdownNonProse(source).split(/\r?\n/);
  const lines = source.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    if (raw.trim() === '') continue;
    if (proseLines[i]?.trim() === '') continue; // code fence, indented code, comment
    const { rest } = stripBlockquotes(raw);
    const trimmedStart = rest.replace(/^ {0,3}/, '');
    for (const m of rest.matchAll(/<a\s+[^>]*(?:id|name)\s*=\s*["']([^"']+)["'][^>]*>/gi)) anchors.add(m[1]);
    const atx = /^(#{1,6})[ \t]+(.*?)[ \t]*$/.exec(trimmedStart);
    if (atx) {
      const title = atx[2].replace(/[ \t]+#+[ \t]*$/, '').trim();
      if (title) add(title);
      continue;
    }
    if (i + 1 < lines.length && /^ {0,3}(?:=+|-+)[ \t]*$/.test(lines[i + 1])
      && proseLines[i + 1]?.trim() !== ''
      && !/^ {0,3}(?:[-+*]|\d{1,9}[.)])(?:[ \t]|$)/.test(trimmedStart)
      && !/^ {0,3}#/.test(trimmedStart)) {
      add(trimmedStart.trim());
      i++;
    }
  }
  return anchors;
}

function auditLinks(repoDir, repo, files, errors) {
  const repoRoot = resolve(repoDir);
  for (const rel of files) {
    if (!rel.toLowerCase().endsWith('.md')) continue;
    let text;
    try { text = readFileSync(join(repoDir, rel), 'utf8'); } catch { continue; }
    for (const rawTarget of extractMarkdownLinkTargets(text)) {
      if (isExternalTarget(rawTarget)) continue;
      let target = rawTarget;
      let fragment = null;
      const hash = target.indexOf('#');
      if (hash >= 0) {
        fragment = target.slice(hash + 1);
        target = target.slice(0, hash);
      }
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
        continue;
      }
      if (!fragment || !/\.(?:md|markdown)$/i.test(resolved)) continue;
      let st;
      try { st = statSync(resolved); } catch { continue; }
      if (!st.isFile()) continue;
      let frag = fragment;
      try { frag = decodeURIComponent(fragment); } catch { /* keep raw */ }
      if (!frag) continue;
      let targetText = '';
      try { targetText = readFileSync(resolved, 'utf8'); } catch { continue; }
      if (!extractMarkdownAnchors(targetText).has(frag)) {
        addError(errors, repo, 'broken-link', `broken markdown anchor in ${rel}: ${rawTarget} (missing #${frag})`);
      }
    }
  }
}

function auditRepo(root, repo, errors) {
  const repoDir = join(root, repo);
  const manifest = auditManifest(repoDir, repo, errors);
  auditSymlinks(repoDir, repo, errors);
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
  } else {
    auditLinks(rootAbs, 'docs', ['docs/README.md'], errors);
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
    addError(errors, 'docs/internal', 'repo-missing', 'docs/internal is required but not initialized (run: git -c submodule.docs/internal.update=checkout submodule update --init docs/internal)');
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
  - .gitmodules maps exactly docs/public (HTTPS) and docs/internal (SSH)
    using quoted sections (legacy dotted sections and duplicate section names fail)
  - docs/README.md exists and its relative Markdown links resolve in this repo
  - each audited docs repo has README.md, FILE-MANIFEST.md and required files
  - FILE-MANIFEST.md inventory table covers every file, no duplicates/missing paths
  - relative Markdown links resolve inside the docs repo; local .md anchors are checked
  - no prose placeholder markers (TODO/TBD/FIXME) remain (URLs, link titles and
    image/link destinations are non-prose and stripped before scanning)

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
