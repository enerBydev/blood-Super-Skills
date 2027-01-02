import { readFileSync } from 'node:fs';
import { P, tokenize } from '../tools/lib.mjs';

export function indexPath() { return P.index; }

function invalidIndex(path, reason) { return new Error(`invalid index at ${path}: ${reason}`); }

export function loadIndex(path = indexPath()) {
  let index;
  try { index = JSON.parse(readFileSync(path, 'utf8')); }
  catch (e) {
    if (e.code === 'ENOENT') throw new Error(`search index missing at ${path}; run: node tools/cli.mjs index`);
    throw new Error(`cannot read index ${path}: ${e.message}`);
  }
  if (!index || typeof index !== 'object' || Array.isArray(index)) throw invalidIndex(path, 'not an object');
  if (!Array.isArray(index.sections) || !index.terms || typeof index.terms !== 'object' || Array.isArray(index.terms)) {
    throw invalidIndex(path, 'expected sections array and terms object');
  }
  const sections = index.sections;
  for (let i = 0; i < sections.length; i++) {
    const s = sections[i];
    if (!s || typeof s !== 'object' || Array.isArray(s)) throw invalidIndex(path, `section ${i} is not an object`);
    if (typeof s.path !== 'string' || !s.path) throw invalidIndex(path, `section ${i} path invalid`);
    if (typeof s.section !== 'string') throw invalidIndex(path, `section ${i} section invalid`);
    if (typeof s.content !== 'string') throw invalidIndex(path, `section ${i} content invalid`);
    if (!Number.isInteger(s.length) || s.length <= 0) throw invalidIndex(path, `section ${i} length invalid`);
    if (s.id !== undefined && s.id !== i) throw invalidIndex(path, `section ${i} id mismatch`);
  }
  const terms = index.terms;
  for (const term of Object.keys(terms)) {
    if (!term) throw invalidIndex(path, 'empty term');
    const postings = terms[term];
    if (!Array.isArray(postings) || postings.length === 0) throw invalidIndex(path, 'malformed postings for term');
    let prev = -1;
    for (let j = 0; j < postings.length; j++) {
      const posting = postings[j];
      if (!Array.isArray(posting) || posting.length !== 2) throw invalidIndex(path, 'malformed posting');
      const [id, tf] = posting;
      if (!Number.isInteger(id) || id < 0 || id >= sections.length) throw invalidIndex(path, 'posting id out of range');
      if (!Number.isInteger(tf) || tf <= 0) throw invalidIndex(path, 'posting tf invalid');
      if (id <= prev) throw invalidIndex(path, 'postings not strictly ordered');
      prev = id;
    }
  }
  if (index.avgLength !== undefined && (typeof index.avgLength !== 'number' || !Number.isFinite(index.avgLength) || index.avgLength < 0)) {
    throw invalidIndex(path, 'avgLength invalid');
  }
  if (index.k1 !== undefined && (typeof index.k1 !== 'number' || !Number.isFinite(index.k1))) throw invalidIndex(path, 'k1 invalid');
  if (index.b !== undefined && (typeof index.b !== 'number' || !Number.isFinite(index.b))) throw invalidIndex(path, 'b invalid');
  return index;
}

const SCOPES = {
  all: null,
  guide: (p) => p.includes('/docs/guide/'),
  skill: (p) => p.startsWith('skills/'),
  compiler: (p) => p.includes('/docs/') || p.includes('/compiler/') || p.includes('/tools/') || p.includes('/.github/') || p.endsWith('AGENTS.md') || p.includes('/releases/'),
  ecosystem: (p) => /\/(bloodshot|switchblade|bleed|blood-web|thorn|thorn-packages|bpack|casket|blood-benchmarks|blood-watch|blood-textmate|blood-discord-bot|awesome-blood|hol-awesome-blood|neiii-awesome-blood)\//.test(p) || p.startsWith('knowledge/community/'),
  community: (p) => p.startsWith('knowledge/community/') || /awesome/.test(p),
  pkg: (p) => p.includes('/pkg/') || p.includes('/std/'),
  security: (p) => /(security|tls|crypto|wycheproof|limbo|bogo|ctgrind|binsec|advisories|verify)/i.test(p),
};

export function scopeMatch(path, scope = 'all') {
  const fn = SCOPES[scope] ?? SCOPES.all;
  return fn ? fn(path) : true;
}
export const SCOPE_NAMES = Object.keys(SCOPES);

const WINDOW = 180;
function snippet(content, querySet) {
  const flat = String(content).replace(/\s+/g, ' ').trim();
  if (!flat) return '';
  let best = -1;
  for (const m of flat.matchAll(/[A-Za-z0-9_]+/g)) {
    if (querySet.has(tokenize(m[0])[0])) { best = m.index; break; }
  }
  if (best < 0) return flat.length <= WINDOW ? flat : `${flat.slice(0, WINDOW).trimEnd()}…`;
  const start = Math.max(0, best - Math.floor(WINDOW / 3));
  const end = Math.min(flat.length, start + WINDOW);
  return `${start > 0 ? '…' : ''}${flat.slice(start, end).trim()}${end < flat.length ? '…' : ''}`;
}

export function search(query, { limit = 8, scope = 'all', index } = {}) {
  if (typeof query !== 'string') throw new Error('query must be a string');
  const safeLimit = Number.isFinite(limit) ? Math.max(1, Math.min(50, Math.trunc(limit))) : 8;
  const source = index ?? loadIndex();
  if (!source || typeof source !== 'object' || Array.isArray(source) || !Array.isArray(source.sections) || !source.terms || typeof source.terms !== 'object' || Array.isArray(source.terms)) {
    throw new Error('invalid index');
  }
  const q = [...new Set(tokenize(query))];
  if (!q.length || !source.sections.length) return [];
  const { k1 = 1.2, b = 0.75, avgLength = 0, sections, terms } = source;
  const scores = new Map();
  for (const term of q) {
    const postings = terms[term];
    if (!Array.isArray(postings) || !postings.length) continue;
    const df = postings.length;
    const idf = Math.log(1 + (sections.length - df + 0.5) / (df + 0.5));
    for (const entry of postings) {
      if (!Array.isArray(entry) || entry.length < 2) continue;
      const [id, tf] = entry;
      if (!Number.isInteger(id) || id < 0 || id >= sections.length) continue;
      if (typeof tf !== 'number' || !Number.isFinite(tf) || tf <= 0) continue;
      const sec = sections[id];
      if (!sec || typeof sec !== 'object' || typeof sec.path !== 'string' || typeof sec.section !== 'string' || typeof sec.content !== 'string') continue;
      if (!scopeMatch(sec.path, scope)) continue;
      const length = typeof sec.length === 'number' && Number.isFinite(sec.length) && sec.length > 0 ? sec.length : 1;
      const norm = avgLength > 0 ? length / avgLength : 0;
      const s = idf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + b * norm)));
      scores.set(id, (scores.get(id) ?? 0) + s);
    }
  }
  const qset = new Set(q);
  return [...scores.entries()]
    .filter(([id]) => {
      const s = sections[id];
      return s && typeof s === 'object' && typeof s.path === 'string' && typeof s.section === 'string' && typeof s.content === 'string';
    })
    .map(([id, score]) => {
      const s = sections[id];
      return { path: s.path, section: s.section, scope, score: Number(score.toFixed(5)), snippet: snippet(s.content, qset) };
    })
    .filter((r) => r.score > 0)
    .sort((x, y) => y.score - x.score || (x.path < y.path ? -1 : x.path > y.path ? 1 : 0) || x.section.localeCompare(y.section))
    .slice(0, safeLimit);
}