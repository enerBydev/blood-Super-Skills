#!/usr/bin/env node
// Compare the latest upstream Blood core release (plain vX.Y.Z tags) with the
// pinned bloodLatest in knowledge/manifest.json. Used by monitor.yml as an
// online freshness check; the offline `bloodlang monitor` CLI is unchanged.
import { readFileSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { filterCoreReleases } from '../tools/ingest.mjs';

export const UPSTREAM_CHECK_KIND = 'bloodlang-upstream-release-check';
export const USAGE = `Usage: node scripts/check-upstream-release.mjs --releases <file> --manifest <file> [--json] [--fail-on-stale]

Compares the newest core Blood release tag (vX.Y.Z) in a GitHub releases
payload (array of releases, array of paginated pages, or single release object)
against manifest.bloodLatest. Satellite releases (bwc-*, btoml-*, ...) are ignored.

Exit codes: 0 ok/not behind, 1 behind (with --fail-on-stale) or invalid input, 2 usage error.`;

export function flattenReleasesPayload(payload) {
  if (Array.isArray(payload)) {
    if (payload.every((item) => Array.isArray(item))) return payload.flat();
    return payload;
  }
  if (payload && typeof payload === 'object' && typeof payload.tag_name === 'string') return [payload];
  return [];
}

export function compareCoreTags(a, b) {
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

export function evaluateUpstreamFreshness({ releases, manifestBloodLatest }) {
  const flattened = flattenReleasesPayload(releases);
  const core = filterCoreReleases(flattened);
  const latestCore = core.length && typeof core[0].tag_name === 'string' ? core[0].tag_name : null;
  const manifest = typeof manifestBloodLatest === 'string' && manifestBloodLatest.trim() ? manifestBloodLatest.trim() : null;
  const comparison = latestCore && manifest ? compareCoreTags(latestCore, manifest) : null;
  const behind = comparison === null ? false : comparison > 0;
  return {
    schema: 1,
    kind: UPSTREAM_CHECK_KIND,
    latestCore,
    manifestBloodLatest: manifest,
    behind,
    coreReleaseCount: core.length,
    totalReleaseCount: flattened.length,
  };
}

export function parseArgs(argv) {
  const opts = { releases: null, manifest: null, json: false, failOnStale: false, help: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') { opts.help = true; continue; }
    if (arg === '--json') { opts.json = true; continue; }
    if (arg === '--fail-on-stale') { opts.failOnStale = true; continue; }
    if (arg === '--releases' || arg === '--manifest') {
      const key = arg.slice(2);
      const value = argv[++i];
      if (!value || value.startsWith('--')) return { error: arg + ' requires a file path' };
      opts[key] = resolve(value);
      continue;
    }
    if (arg.startsWith('--releases=') || arg.startsWith('--manifest=')) {
      const eq = arg.indexOf('=');
      const key = arg.slice(2, eq);
      const value = arg.slice(eq + 1);
      if (!value) return { error: '--' + key + ' requires a file path' };
      opts[key] = resolve(value);
      continue;
    }
    return { error: 'unknown argument: ' + arg };
  }
  return opts;
}

function readJsonFile(path, label) {
  let text;
  try { text = readFileSync(path, 'utf8'); }
  catch (e) { throw new Error(label + ': cannot read ' + path + ' (' + (e?.code ?? 'error') + ')'); }
  try { return JSON.parse(text); }
  catch (e) { throw new Error(label + ': invalid JSON (' + e.message + ')'); }
}

export function run(argv, io = { out: (s) => process.stdout.write(s), err: (s) => process.stderr.write(s) }) {
  const opts = parseArgs(argv);
  if (opts.error) { io.err('check-upstream-release: ' + opts.error + '\n' + USAGE + '\n'); return 2; }
  if (opts.help) { io.out(USAGE + '\n'); return 0; }
  if (!opts.releases || !opts.manifest) {
    io.err('check-upstream-release: --releases and --manifest are required\n' + USAGE + '\n');
    return 2;
  }
  let report;
  try {
    const releases = readJsonFile(opts.releases, 'releases');
    const manifest = readJsonFile(opts.manifest, 'manifest');
    if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
      throw new Error('manifest: expected a JSON object');
    }
    report = evaluateUpstreamFreshness({ releases, manifestBloodLatest: manifest.bloodLatest });
  } catch (e) {
    io.err('check-upstream-release: ' + e.message + '\n');
    return 1;
  }
  if (opts.json) io.out(JSON.stringify(report, null, 2) + '\n');
  else {
    io.out(
      'upstream core release: ' + (report.latestCore ?? 'unknown')
      + ' | manifest bloodLatest: ' + (report.manifestBloodLatest ?? 'unknown')
      + ' | behind: ' + (report.behind ? 'yes' : 'no') + '\n',
    );
  }
  if (opts.failOnStale && report.behind) return 1;
  return 0;
}

let isMain = false;
try {
  isMain = Boolean(process.argv[1])
    && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url));
} catch {
  isMain = false;
}
if (isMain) process.exit(run(process.argv.slice(2)));
