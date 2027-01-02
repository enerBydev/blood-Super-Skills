// Full provenance verification against shared/source-lock.json (zero dependencies, Node >=20).
import { existsSync, lstatSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { P, gitBlobSha } from './lib.mjs';

export const PROVENANCE_KIND = 'bloodlang-provenance-report';
export const SOURCE_ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
export const MAX_SOURCE_ID_LENGTH = 64;
const SHA40 = /^[0-9a-f]{40}$/;
const BLOOD_TAG = /^v\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$/;

export function isValidSourceId(id) {
  return typeof id === 'string' && id.length <= MAX_SOURCE_ID_LENGTH && SOURCE_ID_RE.test(id);
}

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

function readJsonArrayFile(path, label, add) {
  if (!existsSync(path)) {
    add('meta-missing', `${label}: missing`);
    return null;
  }
  let text;
  try { text = readFileSync(path, 'utf8'); }
  catch (e) {
    add('meta-unreadable', `${label}: unreadable (${e.code ?? 'error'})`);
    return null;
  }
  let value;
  try { value = JSON.parse(text); }
  catch {
    add('meta-invalid', `${label}: invalid JSON`);
    return null;
  }
  if (!Array.isArray(value)) {
    add('meta-schema', `${label}: expected a JSON array`);
    return null;
  }
  return value;
}

function validateMetaArrays(releases, advisories, track) {
  if (releases) {
    if (releases.length === 0) {
      track('meta-schema', 'knowledge/_meta/releases.json: must contain at least one release');
    }
    for (let i = 0; i < releases.length; i++) {
      const r = releases[i];
      if (!isPlainObject(r)) {
        track('meta-schema', `knowledge/_meta/releases.json: releases[${i}] must be an object`);
        continue;
      }
      if (typeof r.tag_name !== 'string' || !r.tag_name.trim()) {
        track('meta-schema', `knowledge/_meta/releases.json: releases[${i}] missing tag_name`);
      }
      if (r.name !== undefined && typeof r.name !== 'string') {
        track('meta-schema', `knowledge/_meta/releases.json: releases[${i}] name must be a string`);
      }
    }
  }
  if (advisories) {
    for (let i = 0; i < advisories.length; i++) {
      if (!isPlainObject(advisories[i])) {
        track('meta-schema', `knowledge/_meta/advisories.json: advisories[${i}] must be an object`);
      }
    }
  }
}

/** Walk a directory without following symlinks; returns { files, problems }. */
function walkSnapshotDir(dir) {
  const files = new Map();
  const problems = [];
  const visit = (abs, rel) => {
    let names;
    try { names = readdirSync(abs).sort(); }
    catch (e) {
      const label = rel || '.';
      problems.push({ code: 'unreadable-dir', path: label, message: `unreadable directory: ${label} (${e.code ?? 'error'})` });
      return;
    }
    for (const name of names) {
      const childAbs = join(abs, name);
      const childRel = rel ? `${rel}/${name}` : name;
      let st;
      try { st = lstatSync(childAbs); }
      catch (e) {
        problems.push({ code: 'unreadable-path', path: childRel, message: `unreadable path: ${childRel} (${e.code ?? 'error'})` });
        continue;
      }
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
  if (!isValidSourceId(id)) {
    add('invalid-source-id', `source-lock.json: invalid source id ${JSON.stringify(id)}`, { source: id });
  }
  if (!isValidSourceId(entry.id)) add('invalid-source-id', `source-lock.json: source ${id} has invalid id ${JSON.stringify(entry.id)}`, { source: id });
  else if (entry.id !== id) add('lock-schema', `source-lock.json: source ${id} has id "${entry.id}"`, { source: id });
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
  const releases = readJsonArrayFile(join(base, 'knowledge', '_meta', 'releases.json'), 'knowledge/_meta/releases.json', track);
  const advisories = readJsonArrayFile(join(base, 'knowledge', '_meta', 'advisories.json'), 'knowledge/_meta/advisories.json', track);
  validateMetaArrays(releases, advisories, track);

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
        if (!isValidSourceId(s.id)) {
          track('sources-schema', `shared/sources.json: invalid source id ${JSON.stringify(s.id)}`, { source: s.id });
          continue;
        }
        if (registry.has(s.id)) track('sources-schema', `shared/sources.json: duplicate source id ${s.id}`);
        else registry.set(s.id, s);
      }
    }
  }

  const lockIds = Object.keys(lock.sources).sort();
  const validLockIds = lockIds.filter(isValidSourceId);
  for (const id of lockIds) {
    if (!isValidSourceId(id)) {
      track('invalid-source-id', `source-lock.json: invalid source id ${JSON.stringify(id)}`, { source: id });
      continue;
    }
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

  // Coherence with knowledge/manifest.json and _meta arrays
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
        if (!isValidSourceId(ms.id)) {
          track('manifest-schema', `knowledge/manifest.json: invalid source id ${JSON.stringify(ms.id)}`, { source: ms.id });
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
      for (const id of validLockIds) {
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
      for (const key of ['sources', 'files', 'bytes', 'releases', 'advisories']) {
        if (!Number.isInteger(counts[key]) || counts[key] < 0) {
          track('manifest-schema', `knowledge/manifest.json: counts.${key} must be a non-negative integer`);
        }
      }
      let lockFiles = 0;
      let lockBytes = 0;
      for (const id of validLockIds) {
        const e = lock.sources[id];
        if (!isPlainObject(e)) continue;
        if (Number.isInteger(e.fileCount)) lockFiles += e.fileCount;
        if (Number.isInteger(e.bytes)) lockBytes += e.bytes;
      }
      if (Number.isInteger(counts.sources) && counts.sources !== validLockIds.length) {
        track('manifest-coherence', `manifest counts.sources=${counts.sources} != lock sources=${validLockIds.length}`);
      }
      if (Number.isInteger(counts.files) && counts.files !== lockFiles) {
        track('manifest-coherence', `manifest counts.files=${counts.files} != lock files=${lockFiles}`);
      }
      if (Number.isInteger(counts.bytes) && counts.bytes !== lockBytes) {
        track('manifest-coherence', `manifest counts.bytes=${counts.bytes} != lock bytes=${lockBytes}`);
      }
      if (Number.isInteger(counts.releases)) {
        if (!releases) {
          // Missing/invalid releases.json already reported above.
        } else if (counts.releases !== releases.length) {
          track('manifest-coherence', `manifest counts.releases=${counts.releases} != releases.json length=${releases.length}`);
        }
      }
      if (Number.isInteger(counts.advisories)) {
        if (!advisories) {
          // Missing/invalid advisories.json already reported above.
        } else if (counts.advisories !== advisories.length) {
          track('manifest-coherence', `manifest counts.advisories=${counts.advisories} != advisories.json length=${advisories.length}`);
        }
      }
    }
  }
  if (releases) {
    const latest = isPlainObject(releases[0]) ? releases[0].tag_name : undefined;
    if (typeof latest === 'string' && latest.trim() && latest !== lock.bloodLatest) {
      track('manifest-coherence', `releases.json latest tag ${latest} != lock bloodLatest ${lock.bloodLatest}`);
    } else if (typeof latest !== 'string' || !latest.trim()) {
      track('meta-schema', 'knowledge/_meta/releases.json: latest release missing tag_name');
    }
  }

  // Reject symlinked knowledge directories and stray top-level upstream entries.
  for (const rel of ['knowledge', 'knowledge/upstream']) {
    try {
      if (lstatSync(join(base, rel)).isSymbolicLink()) {
        track('symlink', `${rel} is a symlink`, { path: rel });
      }
    } catch { /* missing dirs are reported below / per source */ }
  }
  const upstreamRoot = resolve(base, 'knowledge', 'upstream');
  let upstreamStat = null;
  try { upstreamStat = lstatSync(upstreamRoot); } catch { /* missing */ }
  if (!upstreamStat) {
    track('missing-upstream', 'knowledge/upstream: missing directory', { path: 'knowledge/upstream' });
  } else if (upstreamStat.isSymbolicLink()) {
    // Already reported in the knowledge/upstream symlink check above.
  } else if (!upstreamStat.isDirectory()) {
    track('invalid-upstream', 'knowledge/upstream is not a directory', { path: 'knowledge/upstream' });
  } else {
    let upstreamNames = [];
    try { upstreamNames = readdirSync(upstreamRoot).sort(); }
    catch (e) {
      track('unreadable-dir', `knowledge/upstream: unreadable directory (${e.code ?? 'error'})`, { path: 'knowledge/upstream' });
    }
    for (const name of upstreamNames) {
      const childAbs = join(upstreamRoot, name);
      let st;
      try { st = lstatSync(childAbs); }
      catch (e) {
        track('unreadable-path', `knowledge/upstream/${name}: unreadable (${e.code ?? 'error'})`, { path: `knowledge/upstream/${name}` });
        continue;
      }
      if (!Object.hasOwn(lock.sources, name)) {
        summary.extra++;
        const kind = st.isSymbolicLink() ? 'symlink' : st.isDirectory() ? 'directory' : st.isFile() ? 'file' : 'special';
        const message = st.isSymbolicLink()
          ? `knowledge/upstream: extra top-level symlink: ${name}`
          : st.isDirectory()
            ? `knowledge/upstream: extra top-level directory (unknown source): ${name}`
            : `knowledge/upstream: extra top-level file: ${name}`;
        track('extra-top-level', message, { path: `knowledge/upstream/${name}`, entryType: kind });
      } else if (st.isSymbolicLink()) {
        track('symlink', `knowledge/upstream/${name}: source entry is a symlink`, { source: name, path: `knowledge/upstream/${name}` });
      } else if (!st.isDirectory()) {
        track('invalid-dir', `knowledge/upstream/${name}: source entry is not a directory`, { source: name, path: `knowledge/upstream/${name}` });
      }
    }
  }

  // Per-source lock schema + disk verification
  let idsToVerify = validLockIds;
  if (source !== null) {
    if (typeof source !== 'string' || !source.trim()) {
      track('unknown-source', 'unknown source: empty source filter');
      idsToVerify = [];
    } else if (!isValidSourceId(source) || !Object.hasOwn(lock.sources, source)) {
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

    const dir = resolve(upstreamRoot, id);
    const insideUpstream = dir.startsWith(upstreamRoot + sep) && dir !== upstreamRoot;
    let dirStat = null;
    if (!insideUpstream) {
      missing = lockedFiles.size;
      track('invalid-source-id', `source ${JSON.stringify(id)} resolves outside knowledge/upstream`, { source: id });
    } else {
      try { dirStat = lstatSync(dir); } catch { /* missing */ }
    }
    if (!insideUpstream) {
      // invalid source id already reported
    } else if (!dirStat) {
      missing = lockedFiles.size;
      track('missing-dir', `missing snapshot dir: ${id}`, { source: id });
    } else if (dirStat.isSymbolicLink()) {
      missing = lockedFiles.size;
      track('symlink-dir', `snapshot dir is a symlink: ${id}`, { source: id });
    } else if (!dirStat.isDirectory()) {
      missing = lockedFiles.size;
      track('invalid-dir', `snapshot path is not a directory: ${id}`, { source: id });
    } else {
      let walked;
      try { walked = walkSnapshotDir(dir); }
      catch (e) {
        walked = { files: new Map(), problems: [] };
        track('unreadable-file', `source ${id}: unreadable snapshot directory (${e.code ?? 'error'})`, { source: id });
      }
      const { files: actualFiles, problems } = walked;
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
        let buf;
        try { buf = readFileSync(abs); }
        catch (e) {
          missing++;
          track('unreadable-file', `${id}/${relPath}: unreadable (${e.code ?? 'error'})`, { source: id, path: relPath });
          continue;
        }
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
