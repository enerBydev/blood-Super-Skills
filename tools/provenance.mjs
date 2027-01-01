// Full provenance verification against shared/source-lock.json (zero dependencies, Node >=20).
import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { P, gitBlobSha } from './lib.mjs';

export const PROVENANCE_KIND = 'bloodlang-provenance-report';
const SHA40 = /^[0-9a-f]{40}$/;
const BLOOD_TAG = /^v\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/;

function isPlainObject(value) {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value);
}

function isValidRelPath(p) {
  if (typeof p !== 'string' || p.length === 0 || p.length > 512) return false;
  if (p.includes('\\') || p.includes('\0')) return false;
  if (p.startsWith('/') || /^[A-Za-z]:/.test(p)) return false;
  return !p.split('/').some((part) => part === '' || part === '.' || part === '..');
}

function readJsonFile(path, label, add) {
  if (!existsSync(path)) {
    add('missing-file', `${label}: missing`);
    return null;
  }
  let text;
  try { text = readFileSync(path, 'utf8'); }
  catch (e) {
    add('unreadable-file', `${label}: unreadable (${e.code ?? 'error'})`);
    return null;
  }
  try {
    const value = JSON.parse(text);
    if (!isPlainObject(value)) {
      add('invalid-json', `${label}: expected a JSON object`);
      return null;
    }
    return value;
  } catch {
    add('invalid-json', `${label}: invalid JSON`);
    return null;
  }
}

/** Walk a directory without following symlinks; returns { files, problems }. */
function walkSnapshotDir(dir) {
  const files = new Map();
  const problems = [];
  const visit = (abs, rel) => {
    const names = readdirSync(abs).sort();
    for (const name of names) {
      const childAbs = join(abs, name);
      const childRel = rel ? `${rel}/${name}` : name;
      const st = lstatSync(childAbs);
      if (st.isSymbolicLink()) {
        problems.push({ code: 'symlink', path: childRel, message: `symlink not allowed: ${childRel}` });
      } else if (st.isDirectory()) {
        visit(childAbs, childRel);
      } else if (st.isFile()) {
        files.set(childRel, childAbs);
      } else {
        problems.push({ code: 'special-file', path: childRel, message: `non-regular file: ${childRel}` });
      }
    }
  };
  visit(dir, '');
  return { files, problems };
}

function validateLockEntry(id, entry, add) {
  if (!isPlainObject(entry)) {
    add('lock-schema', `source-lock.json: source ${id} is not an object`, { source: id });
    return null;
  }
  const errorsBefore = add.count;
  if (entry.id !== id) add('lock-schema', `source-lock.json: source ${id} has id "${entry.id}"`, { source: id });
  if (typeof entry.repo !== 'string' || !entry.repo.trim()) add('lock-schema', `source-lock.json: source ${id} missing repo`, { source: id });
  if (typeof entry.branch !== 'string' || !entry.branch.trim()) add('lock-schema', `source-lock.json: source ${id} missing branch`, { source: id });
  if (typeof entry.treeSha !== 'string' || !SHA40.test(entry.treeSha)) {
    add('lock-schema', `source-lock.json: source ${id} has invalid treeSha`, { source: id });
  }
  if (!Number.isInteger(entry.fileCount) || entry.fileCount < 0) {
    add('lock-schema', `source-lock.json: source ${id} has invalid fileCount`, { source: id });
  }
  if (entry.bytes !== undefined && (!Number.isInteger(entry.bytes) || entry.bytes < 0)) {
    add('lock-schema', `source-lock.json: source ${id} has invalid bytes`, { source: id });
  }
  if (!Array.isArray(entry.files)) {
    add('lock-schema', `source-lock.json: source ${id} files must be an array`, { source: id });
    return { files: new Map(), valid: false };
  }
  if (Number.isInteger(entry.fileCount) && entry.files.length !== entry.fileCount) {
    add('lock-count-mismatch', `source-lock.json: source ${id} fileCount=${entry.fileCount} but files.length=${entry.files.length}`, { source: id });
  }
  const locked = new Map();
  let byteSum = 0;
  let bytesComplete = true;
  for (let i = 0; i < entry.files.length; i++) {
    const f = entry.files[i];
    if (!isPlainObject(f)) {
      add('lock-schema', `source-lock.json: source ${id} files[${i}] is not an object`, { source: id });
      bytesComplete = false;
      continue;
    }
    if (!isValidRelPath(f.path)) {
      add('lock-schema', `source-lock.json: source ${id} has invalid file path: ${String(f.path)}`, { source: id });
      continue;
    }
    if (typeof f.sha !== 'string' || !SHA40.test(f.sha)) {
      add('lock-schema', `source-lock.json: source ${id}/${f.path} has invalid sha`, { source: id, path: f.path });
    }
    if (f.bytes !== undefined && (!Number.isInteger(f.bytes) || f.bytes < 0)) {
      add('lock-schema', `source-lock.json: source ${id}/${f.path} has invalid bytes`, { source: id, path: f.path });
      bytesComplete = false;
    }
    if (Number.isInteger(f.bytes) && f.bytes >= 0) byteSum += f.bytes;
    else bytesComplete = false;
    if (locked.has(f.path)) {
      add('lock-duplicate', `source-lock.json: source ${id} has duplicate path ${f.path}`, { source: id, path: f.path });
      continue;
    }
    locked.set(f.path, f);
  }
  if (Number.isInteger(entry.bytes) && bytesComplete && byteSum !== entry.bytes) {
    add('lock-size-mismatch', `source-lock.json: source ${id} bytes=${entry.bytes} but file bytes sum=${byteSum}`, { source: id });
  }
  return { files: locked, valid: errorsBefore === add.count };
}

export function verifyProvenance({ root = P.root, source = null } = {}) {
  const base = resolve(root);
  const errors = [];
  const issues = [];
  const add = (code, message, data = {}) => {
    errors.push(message);
    issues.push({ code, ...data, message });
  };
  add.count = 0;
  const track = (code, message, data = {}) => { add.count++; add(code, message, data); };

  const lock = readJsonFile(join(base, 'shared', 'source-lock.json'), 'shared/source-lock.json', track);
  const sourcesCfg = readJsonFile(join(base, 'shared', 'sources.json'), 'shared/sources.json', track);
  const manifest = readJsonFile(join(base, 'knowledge', 'manifest.json'), 'knowledge/manifest.json', track);

  const sourceReports = [];
  const summary = {
    sources: 0, sourcesOk: 0, filesLocked: 0, filesVerified: 0,
    missing: 0, modified: 0, extra: 0, bytesVerified: 0, issues: 0,
  };
  const finish = (extra = {}) => {
    summary.issues = issues.length;
    return {
      schema: 1,
      kind: PROVENANCE_KIND,
      ok: errors.length === 0,
      ...(source !== null ? { source } : {}),
      errors,
      issues,
      summary,
      sources: sourceReports,
      ...extra,
    };
  };

  if (!lock) return finish();
  if (lock.schema !== 1) track('lock-schema', `source-lock.json: unsupported schema ${JSON.stringify(lock.schema)} (expected 1)`);
  if (typeof lock.bloodLatest !== 'string' || !BLOOD_TAG.test(lock.bloodLatest)) {
    track('lock-schema', `source-lock.json: invalid bloodLatest ${JSON.stringify(lock.bloodLatest)}`);
  }
  if (!isPlainObject(lock.sources) || Object.keys(lock.sources).length === 0) {
    track('lock-schema', 'source-lock.json: sources must be a non-empty object');
    return finish();
  }

  // shared/sources.json registry
  const registry = new Map();
  if (sourcesCfg) {
    if (!Array.isArray(sourcesCfg.sources)) {
      track('sources-schema', 'shared/sources.json: sources must be an array');
    } else {
      for (let i = 0; i < sourcesCfg.sources.length; i++) {
        const s = sourcesCfg.sources[i];
        if (!isPlainObject(s) || typeof s.id !== 'string' || !s.id) {
          track('sources-schema', `shared/sources.json: sources[${i}] missing id`);
          continue;
        }
        if (registry.has(s.id)) track('sources-schema', `shared/sources.json: duplicate source id ${s.id}`);
        else registry.set(s.id, s);
      }
    }
  }

  const lockIds = Object.keys(lock.sources).sort();
  for (const id of lockIds) {
    const reg = registry.get(id);
    if (!reg) {
      track('source-unregistered', `lock source not registered in shared/sources.json: ${id}`, { source: id });
      continue;
    }
    const entry = lock.sources[id];
    if (isPlainObject(entry)) {
      if (typeof reg.repo === 'string' && reg.repo && entry.repo !== reg.repo) {
        track('source-coherence', `source ${id}: lock repo "${entry.repo}" != sources.json repo "${reg.repo}"`, { source: id });
      }
      if (typeof reg.branch === 'string' && reg.branch && entry.branch !== reg.branch) {
        track('source-coherence', `source ${id}: lock branch "${entry.branch}" != sources.json branch "${reg.branch}"`, { source: id });
      }
    }
    if (reg.ingest !== true) {
      track('source-coherence', `source ${id}: sources.json ingest is not true`, { source: id });
    }
  }
  for (const [id, reg] of registry) {
    if (reg.ingest === true && typeof reg.repo === 'string' && reg.repo && !Object.hasOwn(lock.sources, id)) {
      track('source-missing-lock', `registered ingest source missing from source-lock.json: ${id}`, { source: id });
    }
  }

  // Coherence with knowledge/manifest.json
  if (manifest) {
    if (typeof manifest.bloodLatest !== 'string' || manifest.bloodLatest !== lock.bloodLatest) {
      track('manifest-coherence', `manifest bloodLatest ${JSON.stringify(manifest.bloodLatest)} != lock bloodLatest ${JSON.stringify(lock.bloodLatest)}`);
    }
    if (typeof manifest.generatedAt !== 'string' || manifest.generatedAt !== lock.generatedAt) {
      track('manifest-coherence', `manifest generatedAt ${JSON.stringify(manifest.generatedAt)} != lock generatedAt ${JSON.stringify(lock.generatedAt)}`);
    }
    const manifestSources = Array.isArray(manifest.sources) ? manifest.sources : null;
    if (!manifestSources) {
      track('manifest-schema', 'knowledge/manifest.json: sources must be an array');
    } else {
      const seen = new Set();
      for (const ms of manifestSources) {
        if (!isPlainObject(ms) || typeof ms.id !== 'string' || !ms.id) {
          track('manifest-schema', 'knowledge/manifest.json: source entry missing id');
          continue;
        }
        if (seen.has(ms.id)) track('manifest-schema', `knowledge/manifest.json: duplicate source ${ms.id}`, { source: ms.id });
        seen.add(ms.id);
        const entry = lock.sources[ms.id];
        if (!entry) {
          track('manifest-coherence', `manifest source missing from lock: ${ms.id}`, { source: ms.id });
          continue;
        }
        for (const key of ['repo', 'branch', 'treeSha', 'fileCount', 'bytes']) {
          if (ms[key] !== entry[key]) {
            track('manifest-coherence', `manifest source ${ms.id} ${key} mismatch: ${JSON.stringify(ms[key])} != ${JSON.stringify(entry[key])}`, { source: ms.id });
          }
        }
        const reg = registry.get(ms.id);
        if (reg && ms.community !== Boolean(reg.community)) {
          track('manifest-coherence', `manifest source ${ms.id} community flag mismatch`, { source: ms.id });
        }
      }
      for (const id of lockIds) {
        if (!seen.has(id)) track('manifest-coherence', `lock source missing from manifest sources: ${id}`, { source: id });
      }
      if (manifestSources.length !== lockIds.length) {
        track('manifest-coherence', `manifest sources=${manifestSources.length} != lock sources=${lockIds.length}`);
      }
    }
    const counts = manifest.counts;
    if (!isPlainObject(counts)) {
      track('manifest-schema', 'knowledge/manifest.json: counts must be an object');
    } else {
      let lockFiles = 0;
      let lockBytes = 0;
      for (const id of lockIds) {
        const e = lock.sources[id];
        if (!isPlainObject(e)) continue;
        if (Number.isInteger(e.fileCount)) lockFiles += e.fileCount;
        if (Number.isInteger(e.bytes)) lockBytes += e.bytes;
      }
      if (counts.sources !== lockIds.length) track('manifest-coherence', `manifest counts.sources=${counts.sources} != lock sources=${lockIds.length}`);
      if (counts.files !== lockFiles) track('manifest-coherence', `manifest counts.files=${counts.files} != lock files=${lockFiles}`);
      if (counts.bytes !== lockBytes) track('manifest-coherence', `manifest counts.bytes=${counts.bytes} != lock bytes=${lockBytes}`);
      const readMeta = (name, label) => {
        const p = join(base, 'knowledge', '_meta', name);
        if (!existsSync(p)) return null;
        try { const v = JSON.parse(readFileSync(p, 'utf8')); return Array.isArray(v) ? v : null; }
        catch { track('meta-invalid', `${label}: invalid JSON`); return null; }
      };
      const releases = readMeta('releases.json', 'knowledge/_meta/releases.json');
      if (releases) {
        if (counts.releases !== undefined && counts.releases !== releases.length) {
          track('manifest-coherence', `manifest counts.releases=${counts.releases} != releases.json length=${releases.length}`);
        }
        const latest = releases[0]?.tag_name;
        if (typeof latest === 'string' && latest !== lock.bloodLatest) {
          track('manifest-coherence', `releases.json latest tag ${latest} != lock bloodLatest ${lock.bloodLatest}`);
        }
      }
      const advisories = readMeta('advisories.json', 'knowledge/_meta/advisories.json');
      if (advisories && counts.advisories !== undefined && counts.advisories !== advisories.length) {
        track('manifest-coherence', `manifest counts.advisories=${counts.advisories} != advisories.json length=${advisories.length}`);
      }
    }
  }

  // Reject symlinked knowledge directories before walking snapshots.
  for (const rel of ['knowledge', 'knowledge/upstream']) {
    try {
      if (lstatSync(join(base, rel)).isSymbolicLink()) {
        track('symlink', `${rel} is a symlink`, { path: rel });
      }
    } catch { /* missing dirs are reported per source */ }
  }

  // Per-source lock schema + disk verification
  let idsToVerify = lockIds;
  if (source !== null) {
    if (typeof source !== 'string' || !source.trim()) {
      track('unknown-source', 'unknown source: empty source filter');
      idsToVerify = [];
    } else if (!Object.hasOwn(lock.sources, source)) {
      track('unknown-source', `unknown source: ${source}`, { source });
      idsToVerify = [];
    } else {
      idsToVerify = [source];
    }
  }

  for (const id of idsToVerify) {
    const errorsBeforeSource = errors.length;
    const entry = lock.sources[id];
    const parsed = validateLockEntry(id, entry, track);
    const lockedFiles = parsed?.files ?? new Map();
    let filesVerified = 0;
    let missing = 0;
    let modified = 0;
    let extra = 0;
    let bytesVerified = 0;

    const dir = join(base, 'knowledge', 'upstream', id);
    let dirStat = null;
    try { dirStat = lstatSync(dir); } catch { /* missing */ }
    if (!dirStat) {
      missing = lockedFiles.size;
      track('missing-dir', `missing snapshot dir: ${id}`, { source: id });
    } else if (dirStat.isSymbolicLink()) {
      missing = lockedFiles.size;
      track('symlink-dir', `snapshot dir is a symlink: ${id}`, { source: id });
    } else if (!dirStat.isDirectory()) {
      missing = lockedFiles.size;
      track('invalid-dir', `snapshot path is not a directory: ${id}`, { source: id });
    } else {
      const { files: actualFiles, problems } = walkSnapshotDir(dir);
      for (const problem of problems) {
        track(problem.code, `${id}: ${problem.message}`, { source: id, path: problem.path });
      }
      for (const [relPath, locked] of [...lockedFiles.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
        const abs = actualFiles.get(relPath);
        if (!abs) {
          missing++;
          track('missing-file', `${id}: missing file: ${relPath}`, { source: id, path: relPath });
          continue;
        }
        const buf = readFileSync(abs);
        const actualSha = gitBlobSha(buf);
        if (actualSha !== locked.sha) {
          modified++;
          track('modified-file', `${id}/${relPath}: sha mismatch expected=${locked.sha} actual=${actualSha}`, { source: id, path: relPath, expected: locked.sha, actual: actualSha });
        } else {
          filesVerified++;
          bytesVerified += buf.length;
        }
        if (Number.isInteger(locked.bytes) && buf.length !== locked.bytes) {
          track('size-mismatch', `${id}/${relPath}: size mismatch expected=${locked.bytes} actual=${buf.length}`, { source: id, path: relPath, expected: locked.bytes, actual: buf.length });
        }
      }
      for (const relPath of [...actualFiles.keys()].sort()) {
        if (!lockedFiles.has(relPath)) {
          extra++;
          track('extra-file', `${id}: extra file: ${relPath}`, { source: id, path: relPath });
        }
      }
    }

    const report = {
      id,
      repo: isPlainObject(entry) ? entry.repo : undefined,
      branch: isPlainObject(entry) ? entry.branch : undefined,
      treeSha: isPlainObject(entry) ? entry.treeSha : undefined,
      fileCount: isPlainObject(entry) ? entry.fileCount : undefined,
      bytes: isPlainObject(entry) ? entry.bytes : undefined,
      filesVerified,
      missing,
      modified,
      extra,
      ok: errors.length === errorsBeforeSource,
    };
    sourceReports.push(report);
    summary.sources++;
    if (report.ok) summary.sourcesOk++;
    summary.filesLocked += Number.isInteger(report.fileCount) ? report.fileCount : lockedFiles.size;
    summary.filesVerified += filesVerified;
    summary.missing += missing;
    summary.modified += modified;
    summary.extra += extra;
    summary.bytesVerified += bytesVerified;
  }

  return finish();
}
