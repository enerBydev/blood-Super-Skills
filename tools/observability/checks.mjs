// Shared bundle checks used by CLI commands, pipeline steps and health reports.
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { P, readJson, walk, relPosix, parseFrontmatter } from '../lib.mjs';
import { loadIndex } from '../../mcp/search.mjs';
import { buildIndex } from '../../mcp/build-index.mjs';
import { evaluateCases } from '../evals.mjs';

export function indexPathFor(root = P.root) {
  return resolve(root) === resolve(P.root)
    ? P.index
    : join(root, 'knowledge', 'search-index.json');
}

export function validateBundle({ root = P.root } = {}) {
  const errors = [];
  const manifest = readJson(join(root, 'knowledge', 'manifest.json'));
  const lock = readJson(join(root, 'shared', 'source-lock.json'));
  const upstream = join(root, 'knowledge', 'upstream');

  // 1) every locked source snapshot exists with the recorded file count
  for (const [id, e] of Object.entries(lock.sources ?? {})) {
    const dir = join(upstream, id);
    if (!existsSync(dir)) { errors.push(`missing snapshot dir: ${id}`); continue; }
    const mdOrAll = walk(dir).filter((f) => !f.includes('/.git/'));
    if (mdOrAll.length !== e.fileCount) errors.push(`${id}: lock says ${e.fileCount} files, disk has ${mdOrAll.length}`);
  }

  // 2) skills frontmatter
  const skillDirs = walk(join(root, 'skills')).filter((f) => f.endsWith('SKILL.md'));
  if (skillDirs.length < 5) errors.push(`expected >=5 SKILL.md, found ${skillDirs.length}`);
  const names = new Set();
  for (const f of skillDirs) {
    const text = readFileSync(f, 'utf8');
    const meta = parseFrontmatter(text);
    const dirName = f.split('/').slice(-2, -1)[0];
    const rel = relPosix(f, root);
    if (!meta.name) { errors.push(`${rel}: missing frontmatter name`); continue; }
    if (meta.name !== dirName) errors.push(`${rel}: name "${meta.name}" != dir "${dirName}"`);
    if (!meta.description || meta.description.replace(/[>\-\s]/g, '').length < 60) errors.push(`${rel}: description too short`);
    names.add(meta.name);
  }

  // 3) routing targets exist
  const routing = readJson(join(root, 'shared', 'routing.json'));
  if (!names.has(routing.default)) errors.push(`routing default skill missing: ${routing.default}`);
  for (const r of routing.rules) if (!names.has(r.skill)) errors.push(`route target missing: ${r.skill}`);

  // 4) guide files exist
  for (const [id] of readJson(join(root, 'shared', 'guide-topics.json')).topics) {
    if (!existsSync(join(upstream, 'blood-core', 'docs', 'guide', `${id}.md`))) errors.push(`guide card missing: ${id}`);
  }

  // 5) index freshness
  try {
    const committed = loadIndex(indexPathFor(root));
    const fresh = buildIndex({ root, out: null });
    if (JSON.stringify(committed.sections) !== JSON.stringify(fresh.sections)) errors.push('search index stale (sections differ)');
  } catch (e) {
    errors.push(`index error: ${e.message}`);
  }

  return {
    ok: errors.length === 0,
    errors,
    skillCount: skillDirs.length,
    sourceCount: Object.keys(lock.sources ?? {}).length,
    fileCount: manifest.counts?.files ?? 0,
  };
}

export function checkIndex({ root = P.root, indexPath } = {}) {
  const idxPath = indexPath ?? indexPathFor(root);
  const committed = loadIndex(idxPath);
  const fresh = buildIndex({ root, out: null });
  const a = JSON.stringify({ s: committed.sections, t: committed.terms, tot: committed.totals });
  const b = JSON.stringify({ s: fresh.sections, t: fresh.terms, tot: fresh.totals });
  const sections = committed.totals?.sections ?? committed.sections.length;
  const freshSections = fresh.totals?.sections ?? fresh.sections.length;
  if (a !== b) {
    return {
      ok: false,
      sections,
      freshSections,
      error: 'STALE INDEX: run `node tools/cli.mjs index` and commit knowledge/search-index.json',
    };
  }
  return { ok: true, sections, freshSections, error: null };
}

export function evaluateBundle({ root = P.root, index } = {}) {
  const report = evaluateCases({ root, index, holdout: false });
  return {
    schema: report.schema,
    ok: report.ok,
    pass: report.passed,
    fail: report.failed,
    total: report.total,
    routing: report.routing,
    golden: report.golden,
    metrics: report.metrics,
    failures: report.failures,
  };
}