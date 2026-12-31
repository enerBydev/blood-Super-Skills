#!/usr/bin/env node
// bloodlang — universal CLI for the Blood SuperSkill knowledge bundle.
// Zero dependencies beyond Node >=20. Also launches the MCP stdio server.
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, resolve, isAbsolute } from 'node:path';
import { P, readJson, walk, relPosix, parseFrontmatter } from './lib.mjs';
import { loadIndex, search, SCOPE_NAMES } from '../mcp/search.mjs';
import { buildIndex } from '../mcp/build-index.mjs';
import { runIngest } from './ingest.mjs';
import { routeTask, serve } from '../mcp/server.mjs';

const args = process.argv.slice(2);
const cmd = args[0] ?? 'help';
const rest = args.slice(1);

function flag(name, fallback) {
  const i = rest.indexOf(`--${name}`);
  if (i < 0) return fallback;
  const v = rest[i + 1];
  return v && !v.startsWith('--') ? v : true;
}
function positional() {
  return rest.filter((a, i) => !a.startsWith('--') && (i === 0 || !rest[i - 1]?.startsWith('--')));
}

function help() {
  console.log(`bloodlang — BloodLang SuperSkill knowledge CLI

Usage:
  bloodlang status                         Bundle version, Blood release, counts
  bloodlang search <query...> [--scope s] [--limit n]
  bloodlang guide [topic]                  Official blood guide card (or list)
  bloodlang read <root-relative-path>      Read a bundled document
  bloodlang route <task description...>    Deterministic skill router
  bloodlang index [--check]                Build BM25 index (or verify it is fresh)
  bloodlang sync                           Fetch + verify upstream, rebuild index (CI)
  bloodlang validate                       Check bundle, skills, routing and index freshness
  bloodlang eval                           Run routing + golden-QA evals
  bloodlang mcp                            Start MCP stdio server (JSON-RPC)

Scopes: ${SCOPE_NAMES.join(', ')}
Env: BLOODLANG_INDEX overrides the index path.`);
}

function cmdStatus() {
  const pkg = readJson(join(P.root, 'package.json'));
  const manifest = readJson(P.manifest);
  const lock = readJson(P.lock);
  let totals = null;
  try { totals = loadIndex().totals; } catch { /* no index */ }
  console.log(JSON.stringify({
    skill: pkg.name, version: pkg.version,
    bloodLatest: manifest.bloodLatest, generatedAt: manifest.generatedAt,
    knowledge: manifest.counts, index: totals,
    lockedSources: Object.keys(lock.sources ?? {}).length,
  }, null, 2));
}

function cmdSearch() {
  const query = positional().join(' ').trim();
  if (!query) { console.error('query required'); process.exit(2); }
  const scope = String(flag('scope', 'all'));
  const limit = Number(flag('limit', 8));
  if (!SCOPE_NAMES.includes(scope)) { console.error(`bad scope: ${scope}; valid: ${SCOPE_NAMES.join(', ')}`); process.exit(2); }
  const results = search(query, { scope, limit: Number.isFinite(limit) ? limit : 8 });
  if (flag('json', false)) { console.log(JSON.stringify(results, null, 2)); return; }
  if (!results.length) { console.log('No results. Try bloodlang guide list or bloodlang status.'); return; }
  for (const r of results) {
    console.log(`\n■ ${r.path}  § ${r.section}  (${r.score})`);
    console.log(`  ${r.snippet}`);
  }
}

function cmdGuide() {
  const topic = positional()[0] ?? 'list';
  const topics = readJson(join(P.root, 'shared', 'guide-topics.json')).topics;
  if (topic === 'list') {
    for (const [id, title] of topics) console.log(`${id.padEnd(13)} ${title}`);
    return;
  }
  const found = topics.find(([id]) => id === topic);
  if (!found) { console.error(`unknown topic: ${topic}`); process.exit(2); }
  const file = join(P.upstream, 'blood-core', 'docs', 'guide', `${found[0]}.md`);
  process.stdout.write(readFileSync(file, 'utf8'));
}

function cmdRead() {
  const p = positional()[0];
  if (!p) { console.error('path required'); process.exit(2); }
  const abs = isAbsolute(p) ? p : resolve(P.root, p);
  const root = P.root;
  if (!abs.startsWith(root + '/') && abs !== root) { console.error('path escapes root'); process.exit(2); }
  if (!existsSync(abs) || !statSync(abs).isFile()) { console.error(`not found: ${p}`); process.exit(2); }
  let text = readFileSync(abs, 'utf8');
  const max = Number(flag('max-chars', 0));
  if (max > 0 && text.length > max) text = `${text.slice(0, max)}\n…[truncated]`;
  process.stdout.write(text);
}

function cmdRoute() {
  const task = positional().join(' ').trim();
  if (!task) { console.error('task required'); process.exit(2); }
  console.log(JSON.stringify(routeTask(task), null, 2));
}

function cmdIndex(checkOnly) {
  if (checkOnly) {
    const committed = loadIndex();
    const fresh = buildIndex({ out: null });
    const a = JSON.stringify({ s: committed.sections, t: committed.terms, tot: committed.totals });
    const b = JSON.stringify({ s: fresh.sections, t: fresh.terms, tot: fresh.totals });
    if (a !== b) { console.error('STALE INDEX: run `node tools/cli.mjs index` and commit knowledge/search-index.json'); process.exit(1); }
    console.log(`index fresh: ${committed.totals.sections} sections`);
    return;
  }
  const idx = buildIndex();
  console.log(`index built: ${idx.totals.documents} docs, ${idx.totals.sections} sections, ${idx.totals.terms} terms`);
}

function validate() {
  const errors = [];
  const manifest = readJson(P.manifest);
  const lock = readJson(P.lock);
  // 1) every locked source snapshot exists with the recorded file count
  for (const [id, e] of Object.entries(lock.sources ?? {})) {
    const dir = join(P.upstream, id);
    if (!existsSync(dir)) { errors.push(`missing snapshot dir: ${id}`); continue; }
    const mdOrAll = walk(dir).filter((f) => !f.includes('/.git/'));
    if (mdOrAll.length !== e.fileCount) errors.push(`${id}: lock says ${e.fileCount} files, disk has ${mdOrAll.length}`);
  }
  // 2) skills frontmatter
  const skillDirs = walk(P.skillsDir).filter((f) => f.endsWith('SKILL.md'));
  if (skillDirs.length < 5) errors.push(`expected >=5 SKILL.md, found ${skillDirs.length}`);
  const names = new Set();
  for (const f of skillDirs) {
    const text = readFileSync(f, 'utf8');
    const meta = parseFrontmatter(text);
    const dirName = f.split('/').slice(-2, -1)[0];
    if (!meta.name) { errors.push(`${relPosix(f)}: missing frontmatter name`); continue; }
    if (meta.name !== dirName) errors.push(`${relPosix(f)}: name "${meta.name}" != dir "${dirName}"`);
    if (!meta.description || meta.description.replace(/[>\-\s]/g, '').length < 60) errors.push(`${relPosix(f)}: description too short`);
    names.add(meta.name);
  }
  // 3) routing targets exist
  const routing = readJson(join(P.root, 'shared', 'routing.json'));
  if (!names.has(routing.default)) errors.push(`routing default skill missing: ${routing.default}`);
  for (const r of routing.rules) if (!names.has(r.skill)) errors.push(`route target missing: ${r.skill}`);
  // 4) guide files exist
  for (const [id] of readJson(join(P.root, 'shared', 'guide-topics.json')).topics) {
    if (!existsSync(join(P.upstream, 'blood-core', 'docs', 'guide', `${id}.md`))) errors.push(`guide card missing: ${id}`);
  }
  // 5) index freshness
  try {
    const committed = loadIndex();
    const fresh = buildIndex({ out: null });
    if (JSON.stringify(committed.sections) !== JSON.stringify(fresh.sections)) errors.push('search index stale (sections differ)');
  } catch (e) { errors.push(`index error: ${e.message}`); }

  console.log(`validated ${skillDirs.length} skills, ${Object.keys(lock.sources ?? {}).length} sources, ${manifest.counts.files} files`);
  if (errors.length) { console.error('\nVALIDATION FAILED:\n- ' + errors.join('\n- ')); process.exit(1); }
  console.log('VALIDATION OK');
}

function runEval() {
  let pass = 0, fail = 0;
  const routingCases = readJson(join(P.root, 'evals', 'routing.json'));
  for (const c of routingCases.cases) {
    const got = routeTask(c.task).skill;
    if (got === c.expect) { pass++; }
    else { fail++; console.log(`ROUTE FAIL: "${c.task}" -> ${got}, expected ${c.expect}`); }
  }
  const golden = readJson(join(P.root, 'evals', 'golden-qa.json'));
  const index = loadIndex();
  for (const q of golden.questions) {
    const hits = search(q.q, { limit: q.topK ?? 6, scope: q.scope ?? 'all', index });
    const hay = hits.map((h) => `${h.path}\n${h.section}\n${h.snippet}`).join('\n').toLowerCase();
    const missing = (q.mustInclude ?? []).filter((term) => !hay.includes(term.toLowerCase()));
    if (!missing.length && hits.length) { pass++; }
    else { fail++; console.log(`QA FAIL: "${q.q}" missing [${missing.join(', ')}] in top results`); }
  }
  console.log(`eval: ${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
}

async function main() {
  switch (cmd) {
    case 'status': cmdStatus(); break;
    case 'search': cmdSearch(); break;
    case 'guide': cmdGuide(); break;
    case 'read': cmdRead(); break;
    case 'route': cmdRoute(); break;
    case 'index': cmdIndex(rest.includes('--check')); break;
    case 'sync': await runIngest(); buildIndex(); break;
    case 'validate': validate(); break;
    case 'eval': runEval(); break;
    case 'mcp': await serve(); break;
    case 'help': case '--help': case '-h': help(); break;
    default: console.error(`unknown command: ${cmd}\n`); help(); process.exit(2);
  }
}
main().catch((e) => { console.error('bloodlang:', e.message); process.exit(1); });