#!/usr/bin/env node
// Deterministic BM25 section index over knowledge/ and skills/.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { P, walk, relPosix, splitFrontmatter, splitSections, normalizeWhitespace, tokenize } from '../tools/lib.mjs';

export const INDEX_VERSION = 1;
export const K1 = 1.2;
export const B = 0.75;

export function documentSections(markdown) {
  const { body } = splitFrontmatter(markdown);
  const out = [];
  let current = { section: '(intro)', lines: [] };
  const flush = () => {
    const content = normalizeWhitespace(current.lines.join('\n'));
    if (content) out.push({ section: current.section, content });
  };
  for (const part of splitSections(body)) {
    if (part.level === 1 || part.level === 2) {
      flush();
      current = { section: part.heading, lines: [part.content] };
    } else {
      current.lines.push(part.content);
    }
  }
  flush();
  return out;
}

function collectFiles(root) {
  const files = [];
  for (const dir of [join(root, 'knowledge'), join(root, 'skills')]) {
    for (const abs of walk(dir, { exts: ['.md', '.mdx'] })) {
      if (abs.endsWith('.es.md')) continue; // avoid duplicate Spanish copies in BM25
      files.push(abs);
    }
  }
  return files.sort();
}

export function buildIndex({ root = P.root, out = P.index } = {}) {
  const files = collectFiles(root);
  const docs = files.map((abs) => ({ abs, path: relPosix(abs, root) }))
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));

  const sections = [];
  for (const doc of docs) {
    const raw = readFileSync(doc.abs, 'utf8');
    for (const part of documentSections(raw)) {
      const tokens = tokenize(`${part.section} ${part.content}`);
      if (!tokens.length) continue;
      sections.push({ path: doc.path, section: part.section, content: part.content, tokens });
    }
  }

  const postings = new Map();
  let totalLength = 0;
  sections.forEach((entry, id) => {
    totalLength += entry.tokens.length;
    const counts = new Map();
    for (const t of entry.tokens) counts.set(t, (counts.get(t) ?? 0) + 1);
    for (const [term, tf] of counts) {
      if (!postings.has(term)) postings.set(term, []);
      postings.get(term).push([id, tf]);
    }
  });

  const terms = Object.fromEntries([...postings.keys()].sort().map((t) => [t, postings.get(t)]));
  const index = {
    version: INDEX_VERSION,
    k1: K1, b: B,
    builtFrom: 'knowledge/**/*.md + skills/**/*.md (excluding *.es.md)',
    totals: { documents: docs.length, sections: sections.length, terms: postings.size, tokens: totalLength },
    avgLength: sections.length ? Number((totalLength / sections.length).toFixed(6)) : 0,
    sections: sections.map((e, id) => ({ id, path: e.path, section: e.section, length: e.tokens.length, content: e.content })),
    terms,
  };
  if (out) {
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, `${JSON.stringify(index)}\n`); // single line: stable hashes, fast parse
  }
  return index;
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const idx = buildIndex();
  console.log(`index: ${idx.totals.documents} docs, ${idx.totals.sections} sections, ${idx.totals.terms} terms -> ${relative(P.root, P.index)}`);
}