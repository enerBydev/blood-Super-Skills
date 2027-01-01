#!/usr/bin/env node
// check-version.mjs — verify version carriers, CHANGELOG section and optional release tag.
// Zero dependencies, Node >= 20 ESM. Exit codes: 0 ok, 1 validation failure, 2 usage error.
import { existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const DEFAULT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
export const VERSION_RE = /^\d+\.\d+\.\d+$/;
export const TAG_RE = /^v\d+\.\d+\.\d+$/;
export const CHANGELOG_FILE = 'CHANGELOG.md';

export const REQUIRED_CARRIERS = [
  { rel: 'VERSION', kind: 'text' },
  { rel: 'package.json', kind: 'json', field: 'version' },
  { rel: '.claude-plugin/plugin.json', kind: 'json', field: 'version' },
];

// The knowledge manifest is an additional version carrier when present
// (the repo governance test requires bundleVersion == VERSION); minimal
// fixtures without knowledge/manifest.json are accepted.
export const OPTIONAL_CARRIER = { rel: 'knowledge/manifest.json', kind: 'json', field: 'bundleVersion' };

function readTextFile(root, rel) {
  const abs = join(root, rel);
  if (!existsSync(abs)) return { ok: false, error: rel + ': missing' };
  try {
    if (!statSync(abs).isFile()) return { ok: false, error: rel + ': not a regular file' };
    return { ok: true, value: readFileSync(abs, 'utf8') };
  } catch (e) {
    return { ok: false, error: rel + ': unreadable (' + (e?.code ?? 'error') + ')' };
  }
}

function readJsonFile(root, rel) {
  const res = readTextFile(root, rel);
  if (!res.ok) return res;
  try {
    return { ok: true, value: JSON.parse(res.value) };
  } catch (e) {
    return { ok: false, error: rel + ': invalid JSON (' + e.message + ')' };
  }
}

export function hasChangelogSection(text, version) {
  const escaped = String(version).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const re = new RegExp('^##\\s+\\[?v?' + escaped + '\\]?(?=\\s|$)(.*)$', 'm');
  const match = re.exec(String(text));
  if (!match) return null;
  return match[0].trim();
}

export function checkVersion({ root = DEFAULT_ROOT, tag = '' } = {}) {
  const rootAbs = resolve(root);
  if (!existsSync(rootAbs) || !statSync(rootAbs).isDirectory()) {
    throw new Error('root directory not found: ' + rootAbs);
  }
  const errors = [];
  const carriers = {};
  const inputTag = typeof tag === 'string' ? tag.trim() : '';

  let version = null;
  const versionRes = readTextFile(rootAbs, 'VERSION');
  if (!versionRes.ok) {
    errors.push(versionRes.error);
  } else {
    version = versionRes.value.replace(/\r?\n$/, '').trim();
    carriers.VERSION = version;
    if (!version) errors.push('VERSION: empty file');
    else if (!VERSION_RE.test(version)) errors.push('VERSION: invalid version "' + version + '" (expected x.y.z)');
  }

  for (const carrier of REQUIRED_CARRIERS) {
    if (carrier.kind === 'text') continue;
    const res = readJsonFile(rootAbs, carrier.rel);
    if (!res.ok) {
      errors.push(res.error);
      continue;
    }
    const value = res.value && typeof res.value === 'object' && !Array.isArray(res.value)
      ? res.value[carrier.field]
      : undefined;
    if (typeof value !== 'string' || !value) {
      errors.push(carrier.rel + ': missing string field ' + carrier.field);
      continue;
    }
    carriers[carrier.rel] = value;
    if (version !== null && VERSION_RE.test(version) && value !== version) {
      errors.push(carrier.rel + ' ' + carrier.field + ' "' + value + '" != VERSION "' + version + '"');
    }
  }

  const optionalRes = readJsonFile(rootAbs, OPTIONAL_CARRIER.rel);
  if (existsSync(join(rootAbs, OPTIONAL_CARRIER.rel))) {
    if (!optionalRes.ok) {
      errors.push(optionalRes.error);
    } else {
      const value = optionalRes.value && typeof optionalRes.value === 'object' && !Array.isArray(optionalRes.value)
        ? optionalRes.value[OPTIONAL_CARRIER.field]
        : undefined;
      if (value !== undefined) {
        if (typeof value !== 'string' || !value) {
          errors.push(OPTIONAL_CARRIER.rel + ': field ' + OPTIONAL_CARRIER.field + ' must be a non-empty string');
        } else {
          carriers[OPTIONAL_CARRIER.rel] = value;
          if (version !== null && VERSION_RE.test(version) && value !== version) {
            errors.push(OPTIONAL_CARRIER.rel + ' ' + OPTIONAL_CARRIER.field + ' "' + value + '" != VERSION "' + version + '"');
          }
        }
      }
    }
  }

  let heading = null;
  const changelogRes = readTextFile(rootAbs, CHANGELOG_FILE);
  if (!changelogRes.ok) {
    errors.push(changelogRes.error);
  } else if (version !== null && VERSION_RE.test(version)) {
    heading = hasChangelogSection(changelogRes.value, version);
    if (!heading) {
      errors.push(CHANGELOG_FILE + ': missing section for version ' + version + ' (expected "## [' + version + ']" or "## ' + version + '")');
    }
  }

  let resolvedTag = null;
  if (inputTag) {
    if (!TAG_RE.test(inputTag)) {
      errors.push('tag "' + inputTag + '" is invalid (expected vX.Y.Z)');
    } else {
      resolvedTag = inputTag;
      if (version !== null && VERSION_RE.test(version) && inputTag !== 'v' + version) {
        errors.push('tag ' + inputTag + ' does not match version ' + version + ' (expected v' + version + ')');
      }
    }
  }

  return {
    schema: 1,
    ok: errors.length === 0,
    root: rootAbs,
    version,
    tag: resolvedTag,
    carriers,
    changelog: {
      file: CHANGELOG_FILE,
      heading,
      hasSection: Boolean(heading),
    },
    errors,
  };
}

export const USAGE = `Usage: node scripts/check-version.mjs [options]

Checks version coherence:
  - VERSION == package.json#version == .claude-plugin/plugin.json#version
  - knowledge/manifest.json#bundleVersion when the manifest exists
  - CHANGELOG.md contains a section for the version (## [x.y.z] or ## x.y.z)
  - optional --tag <vX.Y.Z> matches the version as "v<version>"

Options:
  --json          Print the report as JSON
  --tag <vX.Y.Z>  Verify the release tag matches the version
  --root <dir>    Repository root to check (default: this repository)
  -h, --help      Show this help

Exit codes: 0 ok, 1 validation failure, 2 usage error.`;

export function parseArgs(argv) {
  const opts = { json: false, tag: '', root: DEFAULT_ROOT, help: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--json') opts.json = true;
    else if (arg === '--help' || arg === '-h') opts.help = true;
    else if (arg === '--tag' || arg === '--root') {
      const value = argv[++i];
      if (value === undefined || value === '' || value.startsWith('--')) {
        return { error: arg + ' requires a value' };
      }
      opts[arg.slice(2)] = value;
    } else if (arg.startsWith('--tag=')) {
      opts.tag = arg.slice('--tag='.length);
      if (!opts.tag) return { error: '--tag requires a value' };
    } else if (arg.startsWith('--root=')) {
      opts.root = arg.slice('--root='.length);
      if (!opts.root) return { error: '--root requires a value' };
    } else {
      return { error: 'unknown argument: ' + arg };
    }
  }
  opts.root = resolve(opts.root);
  return opts;
}

export function formatReport(report) {
  if (report.ok) {
    const carriers = Object.entries(report.carriers).map(([k]) => k).join(', ');
    const tag = report.tag ? '; tag ' + report.tag : '';
    return 'version check OK: ' + report.version + ' (' + carriers + '; ' + report.changelog.file + ' section present' + tag + ')';
  }
  const lines = ['version check FAILED (' + report.errors.length + ' error' + (report.errors.length === 1 ? '' : 's') + ')'];
  for (const error of report.errors) lines.push('- ' + error);
  return lines.join('\n');
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.error) {
    console.error('check-version: ' + opts.error);
    console.error(USAGE);
    process.exit(2);
  }
  if (opts.help) {
    console.log(USAGE);
    process.exit(0);
  }
  let report;
  try {
    report = checkVersion({ root: opts.root, tag: opts.tag });
  } catch (err) {
    console.error('check-version: ' + err.message);
    process.exit(2);
  }
  if (opts.json) console.log(JSON.stringify(report, null, 2));
  else console.log(formatReport(report));
  process.exit(report.ok ? 0 : 1);
}

const isMain = process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url;
if (isMain) main();
