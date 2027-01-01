// Blood SuperSkill — zero-dependency shared library (Node >=20).
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, realpathSync, statSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const P = {
  root: ROOT,
  sources: join(ROOT, 'shared', 'sources.json'),
  lock: join(ROOT, 'shared', 'source-lock.json'),
  versions: join(ROOT, 'shared', 'versions.json'),
  skillsDir: join(ROOT, 'skills'),
  knowledge: join(ROOT, 'knowledge'),
  upstream: join(ROOT, 'knowledge', 'upstream'),
  community: join(ROOT, 'knowledge', 'community'),
  meta: join(ROOT, 'knowledge', '_meta'),
  manifest: join(ROOT, 'knowledge', 'manifest.json'),
  provenance: join(ROOT, 'knowledge', 'PROVENANCE.md'),
  index: process.env.BLOODLANG_INDEX ?? join(ROOT, 'knowledge', 'search-index.json'),
};

export function readJson(path) { return JSON.parse(readFileSync(path, 'utf8')); }

export class BundlePathError extends Error {
  constructor(kind, message) { super(message); this.name = 'BundlePathError'; this.kind = kind; }
}

function validatePathSyntax(relPath, maxChars) {
  if (typeof relPath !== 'string' || relPath.length === 0) throw new BundlePathError('invalid', 'path must be a non-empty string');
  if (relPath.length > maxChars) throw new BundlePathError('invalid', `path too long (max ${maxChars} chars)`);
  if (relPath.includes('\0')) throw new BundlePathError('invalid', 'path contains NUL byte');
  if (relPath.includes('\\')) throw new BundlePathError('invalid', 'path must use forward slashes');
  if (isAbsolute(relPath) || /^[A-Za-z]:/.test(relPath)) throw new BundlePathError('invalid', 'absolute paths are not allowed');
  if (relPath.split('/').some((part) => part === '..')) throw new BundlePathError('invalid', 'path traversal is not allowed');
}

/**
 * Resolve a root-relative bundle path with a lexical + realpath jail.
 * Rejects absolute paths, backslashes, NUL bytes, '..' segments, symlink escapes and non-files.
 */
export function resolveBundlePath(root, relPath) {
  validatePathSyntax(relPath, 512);
  const rootAbs = resolve(root);
  const abs = resolve(rootAbs, relPath);
  if (abs !== rootAbs && !abs.startsWith(rootAbs + sep)) throw new BundlePathError('escape', 'path escapes the knowledge root');
  let rootReal;
  try { rootReal = realpathSync(rootAbs); }
  catch { throw new BundlePathError('not-found', `root not found: ${rootAbs}`); }
  let real;
  try { real = realpathSync(abs); }
  catch (e) {
    if (e.code === 'ENOENT' || e.code === 'ENOTDIR') throw new BundlePathError('not-found', `not found: ${relPath}`);
    throw new BundlePathError('not-found', `cannot resolve: ${relPath}`);
  }
  if (real !== rootReal && !real.startsWith(rootReal + sep)) throw new BundlePathError('escape', 'path escapes the knowledge root');
  if (!statSync(real).isFile()) throw new BundlePathError('not-found', `not a file: ${relPath}`);
  return real;
}
export const READ_ALLOWED_PREFIXES = ['skills/', 'knowledge/upstream/', 'knowledge/community/'];
export const READ_ALLOWED_FILES = ['knowledge/PROVENANCE.md'];
export const READ_PATH_MAX = 512;

export function isAllowedReadPath(relPath) {
  if (typeof relPath !== 'string' || !relPath) return false;
  if (relPath.includes('\0') || relPath.includes('\\')) return false;
  const parts = relPath.split('/');
  if (parts.some((part) => part === '' || part === '.' || part === '..')) return false;
  if (READ_ALLOWED_FILES.includes(relPath)) return true;
  return READ_ALLOWED_PREFIXES.some((prefix) => relPath.startsWith(prefix) && relPath.length > prefix.length);
}

/**
 * Resolve a root-relative readable document: lexical + realpath jail AND a strict
 * allowlist (skills/, knowledge/upstream/, knowledge/community/,
 * knowledge/PROVENANCE.md, plus the guide/<topic> alias). Both the lexical path
 * and its realpath must stay inside the allowlist, so symlinks cannot escape it.
 */
export function resolveReadPath(root, relPath) {
  validatePathSyntax(relPath, READ_PATH_MAX);
  let p = relPath;
  const alias = /^guide\/([A-Za-z0-9][A-Za-z0-9-]{0,63})(?:\.md)?$/.exec(relPath);
  if (alias) p = `knowledge/upstream/blood-core/docs/guide/${alias[1].toLowerCase()}.md`;
  const rootAbs = resolve(root);
  const lexicalRel = relative(rootAbs, resolve(rootAbs, p)).split(sep).join('/');
  // Reject disallowed roots before touching the filesystem: docs/**, shared/**,
  // tools/**, etc. always return the same allowlist error whether or not the
  // path (or a docs submodule) exists, so reads never leak existence.
  if (!isAllowedReadPath(lexicalRel)) {
    throw new BundlePathError('forbidden', `path is not in the read allowlist: ${relPath}`);
  }
  const real = resolveBundlePath(root, p);
  const rootReal = realpathSync(rootAbs);
  const realRel = relative(rootReal, real).split(sep).join('/');
  // Symlinks inside an allowed root must still resolve inside the allowlist.
  if (!isAllowedReadPath(realRel)) {
    throw new BundlePathError('forbidden', `path is not in the read allowlist: ${relPath}`);
  }
  return real;
}

export function writeJson(path, value) {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, `${JSON.stringify(value, null, 2)}\n`);
}

export function walk(dir, { exts = null, skip = new Set(['.git', 'node_modules', '.cache', 'dist']) } = {}) {
  if (!existsSync(dir)) return [];
  const out = [];
  const stack = [dir];
  while (stack.length) {
    const cur = stack.pop();
    for (const name of readdirSync(cur)) {
      if (skip.has(name)) continue;
      const abs = join(cur, name);
      const st = statSync(abs);
      if (st.isDirectory()) stack.push(abs);
      else if (!exts || exts.some((e) => name.toLowerCase().endsWith(e))) out.push(abs);
    }
  }
  return out.sort();
}

export function relPosix(abs, base = ROOT) {
  return relative(base, abs).split(sep).join('/');
}

export function splitFrontmatter(text) {
  if (!text.startsWith('---\n')) return { data: {}, body: text };
  const end = text.indexOf('\n---', 4);
  if (end < 0) return { data: {}, body: text };
  const fm = text.slice(4, end);
  const body = text.slice(end + 4).replace(/^\r?\n/, '');
  const data = {};
  for (const line of fm.split('\n')) {
    const m = /^([A-Za-z0-9_-]+):\s*(.*)$/.exec(line);
    if (m) data[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
  return { data, body };
}


export function parseFrontmatter(text) {
  const fm = /^---\r?\n([\s\S]*?)\r?\n---/.exec(text)?.[1] ?? '';
  const data = {};
  const lines = fm.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const m = /^([A-Za-z0-9_-]+):(?:\s*(.*))?$/.exec(lines[i]);
    if (!m) continue;
    const key = m[1];
    let val = (m[2] ?? '').trim();
    if (val === '>' || val === '>-' || val === '>+' || val === '|' || val === '|-' || val === '|+') {
      const block = [];
      i++;
      while (i < lines.length && /^\s+\S?/.test(lines[i]) && lines[i].trim() !== '') { block.push(lines[i].trim()); i++; }
      i--;
      data[key] = block.join(' ').replace(/\s+/g, ' ').trim();
    } else {
      data[key] = val.replace(/^["']|["']$/g, '');
    }
  }
  return data;
}

export function splitSections(markdown) {
  const lines = markdown.split(/\r?\n/);
  const sections = [];
  let heading = '(intro)';
  let level = 0;
  let buf = [];
  const flush = () => {
    const content = normalizeWhitespace(buf.join('\n'));
    if (content) sections.push({ level, heading, content });
    buf = [];
  };
  for (const line of lines) {
    const h = /^(#{1,3})\s+(.+?)\s*#*\s*$/.exec(line);
    if (h) {
      flush();
      level = h[1].length;
      heading = h[2].trim();
    } else buf.push(line);
  }
  flush();
  return sections;
}

export function normalizeWhitespace(s) {
  return String(s).replace(/```[\s\S]*?```/g, (m) => m).replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}

const STOPWORDS = new Set(
  `a about after again all also am an and any are as at be because been before being between both but by can
   could did do does doing down during each few for from further had has have having he her here hers him his
   how i if in into is it its itself just me more most my no nor not now of off on once only or other our out
   over own same she should so some such than that the their them then there these they this those through to
   too under until up very was we were what when where which while who whom why will with would you your
   de del la el los las un una unos unas y o en que para por con sin sobre entre como más pero sus su al lo`.split(/\s+/).filter(Boolean),
);

export function tokenize(text) {
  const out = [];
  for (const raw of String(text).toLowerCase().match(/[a-z0-9_]+/g) ?? []) {
    if (STOPWORDS.has(raw) || /^\d+$/.test(raw)) continue;
    out.push(stem(raw));
  }
  return out;
}

export function stem(word) {
  if (word.length <= 3 || /\d/.test(word) || word.includes('_')) return word;
  if (word.endsWith('ies') && word.length > 4) return `${word.slice(0, -3)}y`;
  if (word.endsWith('sses')) return word.slice(0, -2);
  if (word.endsWith('ing') && word.length > 5) return undouble(word.slice(0, -3));
  if (word.endsWith('ed') && word.length > 4) return undouble(word.slice(0, -2));
  if (word.endsWith('es') && word.length > 4) return word.slice(0, -2);
  if (word.endsWith('s') && !word.endsWith('ss') && word.length > 3) return word.slice(0, -1);
  return word;
}
function undouble(w) {
  return /([b-df-hj-km-np-rt-v-z])\1$/.test(w) ? w.slice(0, -1) : w;
}

/** Git blob object id (sha1 over "blob <len>\\0<bytes>"), what GitHub tree entries expose. */
export function gitBlobSha(buf) {
  const header = Buffer.from(`blob ${buf.length}\0`);
  return createHash('sha1').update(Buffer.concat([header, buf])).digest('hex');
}

export async function fetchText(url, { accept = 'text/plain', retries = 3 } = {}) {
  let last;
  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      const headers = { 'User-Agent': 'blood-super-skill-ci', Accept: accept };
      if (process.env.GITHUB_TOKEN && url.startsWith('https://api.github.com/')) {
        headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
      }
      const res = await fetch(url, { headers });
      if (res.status === 403 && res.headers.get('x-ratelimit-remaining') === '0') {
        const reset = res.headers.get('x-ratelimit-reset');
        throw new Error(`GitHub API rate limit exhausted; resets at ${reset ? new Date(+reset * 1000).toISOString() : 'unknown'}`);
      }
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      return await res.text();
    } catch (e) {
      last = e;
      if (attempt < retries - 1) await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
    }
  }
  throw last;
}

export async function fetchJson(url) {
  return JSON.parse(await fetchText(url, { accept: 'application/vnd.github+json' }));
}

export async function fetchBuffer(url, { retries = 3 } = {}) {
  let last;
  for (let attempt = 0; attempt < retries; attempt++) {
    try {
      const res = await fetch(url, { headers: { 'User-Agent': 'blood-super-skill-ci' } });
      if (!res.ok) throw new Error(`HTTP ${res.status} for ${url}`);
      return Buffer.from(await res.arrayBuffer());
    } catch (e) {
      last = e;
      if (attempt < retries - 1) await new Promise((r) => setTimeout(r, 400 * (attempt + 1)));
    }
  }
  throw last;
}

export async function pool(items, concurrency, worker) {
  let i = 0;
  const runners = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (i < items.length) {
      const item = items[i++];
      await worker(item);
    }
  });
  await Promise.all(runners);
}

export function clamp(n, min, max) { return Math.max(min, Math.min(max, n)); }