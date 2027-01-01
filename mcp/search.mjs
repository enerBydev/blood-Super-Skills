import { readFileSync } from 'node:fs';
import { P, tokenize } from '../tools/lib.mjs';

export function indexPath() { return P.index; }

export function loadIndex(path = indexPath()) {
  let index;
  try { index = JSON.parse(readFileSync(path, 'utf8')); }
  catch (e) {
    if (e.code === 'ENOENT') throw new Error(`search index missing at ${path}; run: node tools/cli.mjs index`);
    throw new Error(`cannot read index ${path}: ${e.message}`);
  }
  if (!index || typeof index !== 'object' || Array.isArray(index) || !Array.isArray(index.sections) || !index.terms || typeof index.terms !== 'object' || Array.isArray(index.terms)) {
    throw new Error(`invalid index at ${path}`);
  }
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
  const q = [...new Set(tokenize(query))];
  if (!q.length || !source.sections.length) return [];
  const { k1 = 1.2, b = 0.75, avgLength = 0, sections, terms } = source;
  const scores = new Map();
  for (const term of q) {
    const postings = terms[term];
    if (!postings) continue;
    const df = postings.length;
    const idf = Math.log(1 + (sections.length - df + 0.5) / (df + 0.5));
    for (const [id, tf] of postings) {
      const sec = sections[id];
      if (!scopeMatch(sec.path, scope)) continue;
      const norm = avgLength > 0 ? sec.length / avgLength : 0;
      const s = idf * ((tf * (k1 + 1)) / (tf + k1 * (1 - b + b * norm)));
      scores.set(id, (scores.get(id) ?? 0) + s);
    }
  }
  const qset = new Set(q);
  return [...scores.entries()]
    .map(([id, score]) => {
      const s = sections[id];
      return { path: s.path, section: s.section, scope, score: Number(score.toFixed(5)), snippet: snippet(s.content, qset) };
    })
    .filter((r) => r.score > 0)
    .sort((x, y) => y.score - x.score || (x.path < y.path ? -1 : x.path > y.path ? 1 : 0) || x.section.localeCompare(y.section))
    .slice(0, safeLimit);
}