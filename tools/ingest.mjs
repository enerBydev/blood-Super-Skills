#!/usr/bin/env node
// Deterministic knowledge ingest for the Blood SuperSkill.
// - Uses the GitHub trees API (1 call/repo) + raw file downloads (no API quota).
// - Verifies every blob against its git object SHA-1.
// - Writes knowledge/upstream/<source>/..., shared/source-lock.json,
//   knowledge/manifest.json and knowledge/PROVENANCE.md.
import { rmSync, mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import {
  P, readJson, writeJson, fetchJson, fetchBuffer, gitBlobSha, pool, relPosix,
} from './lib.mjs';

const API = 'https://api.github.com';
const RAW = 'https://raw.githubusercontent.com';
const MD = /\.mdx?$/i;
export const CORE_RELEASE_TAG_RE = /^v\d+\.\d+\.\d+$/;
export const RELEASES_PER_PAGE = 100;
export const RELEASES_MAX_PAGES = 10;

function log(...a) { console.log('[ingest]', ...a); }

/** Core Blood releases use plain vX.Y.Z tags; satellite repos use prefixed tags (bwc-*, btoml-*, ...). */
export function isCoreReleaseTag(tag) {
  return typeof tag === 'string' && CORE_RELEASE_TAG_RE.test(tag);
}

/** Compare two core vX.Y.Z tags semantically. Returns -1/0/1 or null when either is not core. */
export function compareCoreReleaseTags(a, b) {
  const re = /^v(\d+)\.(\d+)\.(\d+)$/;
  const ma = re.exec(String(a));
  const mb = re.exec(String(b));
  if (!ma || !mb) return null;
  for (let i = 1; i <= 3; i++) {
    const da = Number(ma[i]);
    const db = Number(mb[i]);
    if (da !== db) return da < db ? -1 : 1;
  }
  return 0;
}

/** Core published releases only (no satellites, drafts or prereleases), highest semver first. */
export function filterCoreReleases(releases) {
  if (!Array.isArray(releases)) return [];
  return releases
    .filter((r) => r && typeof r === 'object' && !r.draft && !r.prerelease && isCoreReleaseTag(r.tag_name))
    .slice()
    .sort((x, y) => (compareCoreReleaseTags(y.tag_name, x.tag_name) ?? 0));
}

/** Fetch all core Blood releases (paginated, newest first) from the GitHub releases API. */
export async function fetchCoreReleases({
  fetchJsonFn = fetchJson,
  api = API,
  repo = 'anomalyco/blood',
  perPage = RELEASES_PER_PAGE,
  maxPages = RELEASES_MAX_PAGES,
} = {}) {
  const all = [];
  for (let page = 1; page <= maxPages; page++) {
    const batch = await fetchJsonFn(`${api}/repos/${repo}/releases?per_page=${perPage}&page=${page}`);
    if (!Array.isArray(batch)) throw new Error('releases response is not an array');
    all.push(...batch);
    if (batch.length < perPage) break;
  }
  return filterCoreReleases(all);
}

function selectEntries(source, tree) {
  const out = [];
  for (const e of tree) {
    if (e.type !== 'blob') continue;
    const p = e.path;
    // 0) agent-facing llms.txt indexes are plain text (not .md)
    if (/(^|\/)llms(-full)?\.txt$/i.test(p)) { out.push(e); continue; }
    // 1) whole-prefix captures (any extension), e.g. skills/blood examples
    if ((source.allFilesPrefixes ?? []).some((pre) => p.startsWith(pre))) { out.push(e); continue; }
    // 2) markdown only from here on
    if (!MD.test(p)) continue;
    const isRoot = !p.includes('/');
    const isGithub = p.startsWith('.github/');
    if (isRoot && source.includeRootMarkdown) { out.push(e); continue; }
    if (isGithub && source.includeGithubMarkdown) { out.push(e); continue; }
    if ((source.prefixes ?? []).some((pre) => p.startsWith(pre))) {
      if (source.markdownOnlyPrefixes) {
        if (source.markdownOnlyPrefixes.some((pre) => p.startsWith(pre))) out.push(e);
      } else {
        out.push(e); // markdownOnly source
      }
    }
  }
  // de-duplicate by path, deterministic order
  const seen = new Set();
  return out.filter((e) => (seen.has(e.path) ? false : (seen.add(e.path), true)))
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

async function ingestSource(source) {
  const url = `${API}/repos/${source.repo}/git/trees/${encodeURIComponent(source.branch)}?recursive=1`;
  const treeDoc = await fetchJson(url);
  if (!Array.isArray(treeDoc.tree)) throw new Error(`No tree for ${source.repo}@${source.branch}: ${JSON.stringify(treeDoc).slice(0, 200)}`);
  if (treeDoc.truncated) throw new Error(`Tree truncated for ${source.repo}; refine prefixes in sources.json`);
  const selected = selectEntries(source, treeDoc.tree);
  const dest = join(P.upstream, source.id);
  rmSync(dest, { recursive: true, force: true });
  mkdirSync(dest, { recursive: true });

  const files = [];
  let bytes = 0;
  const failures = [];
  await pool(selected, 8, async (entry) => {
    const enc = entry.path.split('/').map(encodeURIComponent).join('/');
    const buf = await fetchBuffer(`${RAW}/${source.repo}/${source.branch}/${enc}`);
    const actual = gitBlobSha(buf);
    if (actual !== entry.sha) {
      failures.push(`${source.id}/${entry.path}: sha mismatch tree=${entry.sha} got=${actual}`);
      return;
    }
    const target = join(dest, entry.path);
    mkdirSync(join(target, '..'), { recursive: true });
    writeFileSync(target, buf);
    bytes += buf.length;
    files.push({ path: entry.path, sha: entry.sha, bytes: buf.length });
  });
  if (failures.length) throw new Error(failures.slice(0, 5).join('\n'));
  files.sort((a, b) => (a.path < b.path ? -1 : 1));
  log(`${source.id}: ${files.length} files, ${(bytes / 1024).toFixed(0)} KiB @ ${treeDoc.sha.slice(0, 10)}`);
  return {
    id: source.id, title: source.title, repo: source.repo, branch: source.branch,
    treeSha: treeDoc.sha, fileCount: files.length, bytes, files,
    fetchedAt: new Date().toISOString(),
  };
}

function renderProvenance(sources, lockEntries, meta) {
  const L = [];
  L.push('# Provenance — Blood SuperSkill knowledge sources');
  L.push('');
  L.push('Generated by `node tools/cli.mjs sync`. Every ingested file is verified against its GitHub git-blob SHA-1 and recorded in `shared/source-lock.json`. Do not edit `knowledge/upstream/` by hand; change `shared/sources.json` and re-sync.');
  L.push('');
  L.push(`- Blood latest release: **${meta.latestRelease ?? 'unknown'}** (${meta.releaseCount} releases captured in \`_meta/releases.json\`)`);
  L.push(`- Security advisories captured: ${meta.advisoryCount}`);
  L.push('');
  L.push('## Ingested sources (versioned snapshots)');
  L.push('');
  L.push('| Source | Repository | Branch | Tree SHA | Files | KiB |');
  L.push('|---|---|---|---|---:|---:|');
  for (const e of lockEntries) {
    L.push(`| ${e.id} | [${e.repo}](https://github.com/${e.repo}) | \`${e.branch}\` | \`${e.treeSha.slice(0, 12)}\` | ${e.fileCount} | ${(e.bytes / 1024).toFixed(0)} |`);
  }
  L.push('');
  L.push('## Live / provenance-only sources (not snapshotted)');
  L.push('');
  L.push('These are documented in `shared/sources.json` and queried live by agents when freshness matters:');
  L.push('');
  for (const s of sources.filter((x) => !x.ingest)) {
    L.push(`- **${s.id}** — ${s.title}. ${s.url ? `<${s.url}>` : ''}${s.note ? ` _${s.note}_` : ''}`);
  }
  L.push('');
  L.push('## Canonical upstream map (Blood core)');
  L.push('');
  L.push('- Language guides: `knowledge/upstream/blood-core/docs/guide/*.md` (same cards as `blood guide`).');
  L.push('- Agent skill: `knowledge/upstream/blood-core/skills/blood/SKILL.md` + `references/` + `examples/`.');
  L.push('- Package catalog: `knowledge/upstream/blood-core/pkg/README.md` and `pkg/<name>/README.md`.');
  L.push('- Apps: `knowledge/upstream/blood-core/apps/<app>/README.md`.');
  L.push('- Release notes: `knowledge/upstream/blood-core/releases/v*.md`; machine data `knowledge/_meta/releases.json`.');
  L.push('- Security: `knowledge/upstream/blood-core/.github/SECURITY.md` + `knowledge/_meta/advisories.json`.');
  L.push('- Ecosystem satellites: `knowledge/upstream/<satellite-id>/`.');
  L.push('- Community indexes (non-canonical): `knowledge/upstream/awesome-*/` and `knowledge/community/`.');
  L.push('');
  return L.join('\n');
}

export async function runIngest() {
  const cfg = readJson(P.sources);
  const ingested = cfg.sources.filter((s) => s.ingest && s.repo);
  log(`syncing ${ingested.length} ingested sources (${cfg.sources.length} registered total)`);

  const lockEntries = [];
  for (const s of ingested) {
    // sequential across repos to be gentle with the API; downloads inside are parallel
    lockEntries.push(await ingestSource(s));
  }

  mkdirSync(P.meta, { recursive: true });
  let releases = [];
  let advisories = [];
  try {
    // Only core Blood releases (vX.Y.Z) are captured; upstream also publishes
    // satellite releases (bwc-*, btoml-*, ...) that sort first in the API.
    releases = await fetchCoreReleases();
    // Strip volatile per-asset download counters so the meta file only changes
    // when release metadata/notes/assets actually change (avoids noisy sync PRs).
    const stableReleases = releases.map((r) => ({
      ...r,
      assets: (r.assets ?? []).map((a) => { const { download_count, ...rest } = a; return rest; }),
    }));
    writeFileSync(join(P.meta, 'releases.json'), JSON.stringify(stableReleases, null, 2) + '\n');
  } catch (e) { log('releases fetch failed:', e.message); }
  try {
    advisories = await fetchJson(`${API}/repos/anomalyco/blood/security-advisories?per_page=100`);
    writeFileSync(join(P.meta, 'advisories.json'), JSON.stringify(advisories, null, 2) + '\n');
  } catch (e) { log('advisories fetch failed:', e.message); }

  const latestRelease = Array.isArray(releases) && releases[0] ? releases[0].tag_name : null;
  const meta = { latestRelease, releaseCount: Array.isArray(releases) ? releases.length : 0, advisoryCount: Array.isArray(advisories) ? advisories.length : 0 };

  // Timestamp stability: a re-sync against identical tree SHAs must not create
  // a diff (otherwise the scheduled workflow opens empty PRs every 6h).
  const prevLock = existsSync(P.lock) ? readJson(P.lock) : null;
  const prevIds = new Set(Object.keys(prevLock?.sources ?? {}));
  const nextIds = new Set(lockEntries.map((e) => e.id));
  let substantiveChange = !prevLock || prevIds.size !== nextIds.size ||
    [...nextIds].some((id) => !prevIds.has(id)) ||
    prevLock.bloodLatest !== latestRelease;
  for (const e of lockEntries) {
    const old = prevLock?.sources?.[e.id];
    const same = old && old.treeSha === e.treeSha && old.fileCount === e.fileCount &&
      JSON.stringify((old.files ?? []).map((f) => f.sha)) === JSON.stringify(e.files.map((f) => f.sha));
    if (same) {
      e.fetchedAt = old.fetchedAt ?? e.fetchedAt;
    } else {
      substantiveChange = true;
    }
  }
  const generatedAt = substantiveChange || !prevLock
    ? new Date().toISOString()
    : (prevLock.generatedAt ?? new Date().toISOString());

  const lock = {
    schema: 1,
    generatedAt,
    bloodLatest: latestRelease,
    sources: Object.fromEntries(lockEntries.map((e) => [e.id, e])),
  };
  writeJson(P.lock, lock);

  const manifest = {
    schema: 1,
    bundle: 'blood-super-skills',
    bundleVersion: readJson(join(P.root, 'package.json')).version,
    generatedAt: lock.generatedAt,
    bloodLatest: latestRelease,
    counts: {
      sources: lockEntries.length,
      files: lockEntries.reduce((n, e) => n + e.fileCount, 0),
      bytes: lockEntries.reduce((n, e) => n + e.bytes, 0),
      releases: meta.releaseCount,
      advisories: meta.advisoryCount,
    },
    sources: lockEntries.map((e) => ({ id: e.id, repo: e.repo, branch: e.branch, treeSha: e.treeSha, fileCount: e.fileCount, bytes: e.bytes, community: !!cfg.sources.find((s) => s.id === e.id)?.community })),
  };
  writeJson(P.manifest, manifest);
  writeFileSync(P.provenance, renderProvenance(cfg.sources, lockEntries, meta));
  log(`done: ${manifest.counts.files} files, ${(manifest.counts.bytes / 1048576).toFixed(1)} MiB, blood ${latestRelease}`);
  return manifest;
}

if (process.argv[1] && import.meta.url === `file://${process.argv[1]}`) {
  runIngest().catch((e) => { console.error('[ingest] FATAL', e.message); process.exit(1); });
}