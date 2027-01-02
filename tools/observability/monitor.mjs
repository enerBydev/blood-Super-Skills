// Health monitor — seven deterministic checks over a bundle root.
import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { P, walk, relPosix, parseFrontmatter } from '../lib.mjs';
import { sanitizeText } from '../lib/observability.mjs';
import { checkIndex } from './checks.mjs';

export const MONITOR_MAX_AGE_DAYS_DEFAULT = 30;
export const MONITOR_CHECK_IDS = ['manifest', 'lock', 'skills', 'routing', 'guides', 'index', 'freshness'];

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/;

function readJsonResult(path, rel) {
  try {
    if (!existsSync(path)) return { ok: false, error: `${rel}: missing` };
    const text = readFileSync(path, 'utf8');
    try {
      return { ok: true, value: JSON.parse(text) };
    } catch {
      return { ok: false, error: `${rel}: invalid JSON` };
    }
  } catch (e) {
    return { ok: false, error: `${rel}: ${e?.code ?? 'unreadable'}` };
  }
}

function makeCheck(id, problems, okDetail) {
  if (problems.length) {
    return { id, ok: false, status: 'fail', detail: sanitizeText(problems.join('; '), { maxLength: 400 }) };
  }
  return { id, ok: true, status: 'ok', detail: sanitizeText(okDetail, { maxLength: 400 }) };
}

function checkManifest(root) {
  const res = readJsonResult(join(root, 'knowledge', 'manifest.json'), 'knowledge/manifest.json');
  if (!res.ok) return { check: makeCheck('manifest', [res.error], ''), data: null };
  const m = res.value;
  const problems = [];
  if (!m || typeof m !== 'object' || Array.isArray(m)) {
    problems.push('manifest is not an object');
    return { check: makeCheck('manifest', problems, ''), data: null };
  }
  if (typeof m.bundle !== 'string' || !m.bundle.trim()) problems.push('missing bundle name');
  if (typeof m.bloodLatest !== 'string' || !/^v\d+\.\d+\.\d+$/.test(m.bloodLatest)) problems.push('invalid bloodLatest pin');
  if (!m.counts || typeof m.counts !== 'object' || Array.isArray(m.counts)) problems.push('missing counts');
  if (!Array.isArray(m.sources) || m.sources.length === 0) problems.push('missing sources');
  else {
    if (typeof m.counts?.sources === 'number' && m.counts.sources !== m.sources.length) {
      problems.push(`counts.sources=${m.counts.sources} != sources.length=${m.sources.length}`);
    }
    for (const s of m.sources) {
      if (!s || typeof s.id !== 'string' || !s.id) { problems.push('source entry missing id'); break; }
      if (typeof s.treeSha !== 'string' || !/^[0-9a-f]{40}$/.test(s.treeSha)) { problems.push(`source ${s.id}: invalid treeSha`); }
      if (!Number.isInteger(s.fileCount) || s.fileCount < 0) { problems.push(`source ${s.id}: invalid fileCount`); }
    }
  }
  if (m.counts && (typeof m.counts.files !== 'number' || !Number.isFinite(m.counts.files) || m.counts.files < 0)) {
    problems.push('counts.files is invalid');
  }
  const detail = `bundle=${m.bundle ?? '?'} bloodLatest=${m.bloodLatest ?? '?'} sources=${Array.isArray(m.sources) ? m.sources.length : 0}`;
  return { check: makeCheck('manifest', problems, detail), data: m };
}

function checkLock(root, manifest) {
  const res = readJsonResult(join(root, 'shared', 'source-lock.json'), 'shared/source-lock.json');
  if (!res.ok) return { check: makeCheck('lock', [res.error], ''), data: null };
  const lock = res.value;
  const problems = [];
  if (!lock || typeof lock !== 'object' || Array.isArray(lock)) {
    problems.push('lock is not an object');
    return { check: makeCheck('lock', problems, ''), data: null };
  }
  const sources = lock.sources;
  if (!sources || typeof sources !== 'object' || Array.isArray(sources) || Object.keys(sources).length === 0) {
    problems.push('missing lock sources');
  }
  if (sources && typeof sources === 'object' && !Array.isArray(sources)) {
    const lockCount = Object.keys(sources).length;
    if (manifest && Array.isArray(manifest.sources)) {
      if (manifest.sources.length !== lockCount) {
        problems.push(`manifest sources=${manifest.sources.length} != lock sources=${lockCount}`);
      }
      for (const s of manifest.sources) {
        if (!s || typeof s.id !== 'string') continue;
        const entry = sources[s.id];
        if (!entry) { problems.push(`source missing from lock: ${s.id}`); continue; }
        if (s.treeSha && entry.treeSha !== s.treeSha) problems.push(`treeSha mismatch: ${s.id}`);
        if (Number.isInteger(s.fileCount) && entry.fileCount !== s.fileCount) problems.push(`fileCount mismatch: ${s.id}`);
      }
    }
    for (const [id, entry] of Object.entries(sources)) {
      if (!entry || typeof entry !== 'object') { problems.push(`invalid lock entry: ${id}`); continue; }
      if (typeof entry.treeSha !== 'string' || !/^[0-9a-f]{40}$/.test(entry.treeSha)) problems.push(`invalid treeSha: ${id}`);
      if (!Number.isInteger(entry.fileCount) || entry.fileCount < 0) problems.push(`invalid fileCount: ${id}`);
    }
    const detail = `sources=${manifest?.sources?.length ?? lockCount} locked=${lockCount}`;
    return { check: makeCheck('lock', problems, detail), data: lock };
  }
  return { check: makeCheck('lock', problems, ''), data: lock };
}

function collectSkillNames(root) {
  const files = walk(join(root, 'skills')).filter((f) => f.endsWith('SKILL.md'));
  const names = new Set();
  for (const f of files) {
    const dirName = f.split('/').slice(-2, -1)[0];
    names.add(dirName);
  }
  return { files, names };
}

function checkSkills(root) {
  const { files } = collectSkillNames(root);
  const problems = [];
  if (files.length < 5) problems.push(`expected >=5 SKILL.md, found ${files.length}`);
  for (const f of files) {
    let text;
    try { text = readFileSync(f, 'utf8'); } catch { problems.push(`${relPosix(f, root)}: unreadable`); continue; }
    const meta = parseFrontmatter(text);
    const dirName = f.split('/').slice(-2, -1)[0];
    const rel = relPosix(f, root);
    if (!meta.name) { problems.push(`${rel}: missing frontmatter name`); continue; }
    if (meta.name !== dirName) problems.push(`${rel}: name "${meta.name}" != dir "${dirName}"`);
    if (!meta.description || meta.description.replace(/[>\-\s]/g, '').length < 60) problems.push(`${rel}: description too short`);
  }
  return makeCheck('skills', problems, `${files.length} skills`);
}

function checkRouting(root, skillNames) {
  const res = readJsonResult(join(root, 'shared', 'routing.json'), 'shared/routing.json');
  if (!res.ok) return makeCheck('routing', [res.error], '');
  const routing = res.value;
  const problems = [];
  if (!routing || typeof routing !== 'object' || Array.isArray(routing)) {
    return makeCheck('routing', ['routing is not an object'], '');
  }
  if (typeof routing.default !== 'string' || !routing.default.trim()) problems.push('missing routing default');
  else if (!skillNames.has(routing.default)) problems.push(`routing default skill missing: ${routing.default}`);
  if (!Array.isArray(routing.rules) || routing.rules.length === 0) problems.push('routing rules missing');
  else {
    for (let i = 0; i < routing.rules.length; i++) {
      const r = routing.rules[i];
      if (!r || typeof r !== 'object' || Array.isArray(r)) { problems.push(`routing rule ${i}: not an object`); continue; }
      if (typeof r.skill !== 'string' || !r.skill.trim()) { problems.push(`routing rule ${i}: missing skill`); continue; }
      if (!skillNames.has(r.skill)) problems.push(`route target missing: ${r.skill}`);
      if (!Array.isArray(r.keywords) || r.keywords.length === 0) problems.push(`route rule ${r.skill}: keywords missing`);
      else if (!r.keywords.every((k) => typeof k === 'string' && k.trim().length > 0)) problems.push(`route rule ${r.skill}: keywords must be non-empty strings`);
    }
  }
  return makeCheck('routing', problems, `default=${typeof routing.default === 'string' && routing.default ? routing.default : '?'} rules=${Array.isArray(routing.rules) ? routing.rules.length : 0}`);
}

function checkGuides(root) {
  const res = readJsonResult(join(root, 'shared', 'guide-topics.json'), 'shared/guide-topics.json');
  if (!res.ok) return makeCheck('guides', [res.error], '');
  const topics = res.value?.topics;
  const problems = [];
  if (!Array.isArray(topics) || topics.length === 0) {
    return makeCheck('guides', ['guide topics missing'], '');
  }
  for (const entry of topics) {
    if (!Array.isArray(entry) || entry.length < 2) { problems.push('guide topic entry must be [id, title]'); continue; }
    const [id, title] = entry;
    if (typeof id !== 'string' || !id.trim()) { problems.push('guide topic missing id'); continue; }
    if (typeof title !== 'string' || !title.trim()) problems.push(`guide topic ${id}: missing title`);
    const file = join(root, 'knowledge', 'upstream', 'blood-core', 'docs', 'guide', `${id}.md`);
    if (!existsSync(file)) problems.push(`guide card missing: ${id}`);
  }
  return makeCheck('guides', problems, `${topics.length} topics`);
}

function checkIndexHealth(root) {
  try {
    const result = checkIndex({ root });
    if (!result.ok) {
      return makeCheck('index', [`index stale: committed sections=${result.sections} fresh sections=${result.freshSections}`], '');
    }
    return makeCheck('index', [], `sections=${result.sections} fresh=true`);
  } catch (e) {
    return makeCheck('index', [sanitizeText(e?.message ?? e, { maxLength: 240 })], '');
  }
}

function checkFreshness(manifest, lock, maxAgeDays, nowMs) {
  const problems = [];
  const manifestAt = manifest?.generatedAt;
  const lockAt = lock?.generatedAt;
  const manifestValid = typeof manifestAt === 'string' && ISO_DATE_RE.test(manifestAt) && Number.isFinite(Date.parse(manifestAt));
  const lockValid = typeof lockAt === 'string' && ISO_DATE_RE.test(lockAt) && Number.isFinite(Date.parse(lockAt));
  if (!manifestValid) problems.push(`manifest generatedAt invalid: ${typeof manifestAt === 'string' ? manifestAt : 'missing'}`);
  if (!lockValid) problems.push(`lock generatedAt invalid: ${typeof lockAt === 'string' ? lockAt : 'missing'}`);
  if (problems.length) {
    return makeCheck('freshness', problems, '');
  }
  const oldestMs = Math.min(Date.parse(manifestAt), Date.parse(lockAt));
  const ageMs = Math.max(0, nowMs - oldestMs);
  const maxAgeMs = maxAgeDays * 24 * 60 * 60 * 1000;
  const detail = `generatedAt=${new Date(oldestMs).toISOString()} maxAgeDays=${maxAgeDays}`;
  if (ageMs > maxAgeMs) {
    return { id: 'freshness', ok: false, status: 'warn', detail: sanitizeText(`stale: ${detail}`, { maxLength: 400 }) };
  }
  return { id: 'freshness', ok: true, status: 'ok', detail: sanitizeText(detail, { maxLength: 400 }) };
}

export function runMonitor({
  root = P.root,
  now = () => Date.now(),
  maxAgeDays = MONITOR_MAX_AGE_DAYS_DEFAULT,
  failOnStale = false,
} = {}) {
  const rootAbs = resolve(root);
  const ageDays = Number(maxAgeDays);
  if (!Number.isFinite(ageDays) || ageDays < 0) throw new RangeError('maxAgeDays must be a non-negative number');
  const nowMs = typeof now === 'function' ? Number(now()) : Number(now);
  if (!Number.isFinite(nowMs)) throw new RangeError('now must resolve to a finite timestamp');

  const manifestResult = checkManifest(rootAbs);
  const lockResult = checkLock(rootAbs, manifestResult.data);
  const skillNames = collectSkillNames(rootAbs).names;
  const checks = [
    manifestResult.check,
    lockResult.check,
    checkSkills(rootAbs),
    checkRouting(rootAbs, skillNames),
    checkGuides(rootAbs),
    checkIndexHealth(rootAbs),
    checkFreshness(manifestResult.data, lockResult.data, ageDays, nowMs),
  ];

  let okCount = 0;
  let warnCount = 0;
  let failCount = 0;
  for (const c of checks) {
    if (c.status === 'ok') okCount += 1;
    else if (c.status === 'warn') warnCount += 1;
    else failCount += 1;
  }
  const ok = failCount === 0 && !(failOnStale && warnCount > 0);
  const status = failCount > 0 ? 'fail' : warnCount > 0 ? 'warn' : 'ok';
  return {
    schema: 1,
    ok,
    healthy: ok,
    status,
    maxAgeDays: ageDays,
    failOnStale: Boolean(failOnStale),
    summary: { ok: okCount, warn: warnCount, fail: failCount, total: checks.length },
    checks,
  };
}