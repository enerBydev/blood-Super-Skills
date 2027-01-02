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

function escapeRegExp(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function versionHeadingRegex(version) {
  const escaped = escapeRegExp(version);
  return new RegExp('^(?:\\[v?' + escaped + '\\]|v?' + escaped + ')(?:\\s+-\\s+\\d{4}-\\d{2}-\\d{2})?$');
}

export const UNRELEASED_TITLE_RE = /^(?:\[Unreleased\]|Unreleased)$/;

/**
 * Split a Keep-a-Changelog file into level-2 sections, ignoring headings that
 * appear inside ``` or ~~~ fenced code blocks.
 */
export function parseChangelog(text) {
  const lines = String(text).split(/\r?\n/);
  const sections = [];
  let current = null;
  let fence = null;
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i];
    const fenceMatch = /^\s{0,3}(`{3,}|~{3,})(.*)$/.exec(raw);
    if (fence) {
      if (fenceMatch && fenceMatch[1][0] === fence.char && fenceMatch[1].length >= fence.len && fenceMatch[2].trim() === '') {
        fence = null;
        if (current) current.body.push({ text: raw, fence: true });
      } else if (current) {
        current.body.push({ text: raw, code: true });
      }
      continue;
    }
    if (fenceMatch) {
      fence = { char: fenceMatch[1][0], len: fenceMatch[1].length };
      if (current) current.body.push({ text: raw, fence: true });
      continue;
    }
    const headingMatch = /^##\s+(.*?)\s*$/.exec(raw);
    if (headingMatch) {
      current = { heading: raw.trim(), title: headingMatch[1], line: i + 1, body: [] };
      sections.push(current);
      continue;
    }
    if (current) current.body.push({ text: raw, code: false });
  }
  return sections;
}

export function sectionHasContent(section) {
  if (!section || !Array.isArray(section.body)) return false;
  return section.body.some((item) => {
    if (item.fence) return false;
    const text = item.text.trim();
    if (!text) return false;
    if (item.code) return true;
    return !/^#{1,6}\s/.test(text);
  });
}

export function findVersionSection(sections, version) {
  const re = versionHeadingRegex(version);
  return sections.find((section) => re.test(section.title)) ?? null;
}

export function hasChangelogSection(text, version) {
  const section = findVersionSection(parseChangelog(text), version);
  return section ? section.heading : null;
}

/**
 * Extract a release section for GitHub release notes. Reuses the fence-aware
 * changelog parser and strict version-heading matcher (fenced fake headings
 * and malformed headings are ignored; nested ## headings inside the section's
 * own fenced code blocks remain part of the body). Returns null when absent.
 */
export function extractReleaseNotes(text, version) {
  const normalized = String(version ?? '').trim().replace(/^v/, '');
  if (!VERSION_RE.test(normalized)) return null;
  const section = findVersionSection(parseChangelog(text), normalized);
  if (!section) return null;
  const body = section.body.map((item) => item.text).join('\n').trim();
  return { heading: section.heading, version: normalized, body };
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
  } else {
    const sections = parseChangelog(changelogRes.value);
    if (version !== null && VERSION_RE.test(version)) {
      const target = findVersionSection(sections, version);
      if (!target) {
        errors.push(CHANGELOG_FILE + ': missing section for version ' + version + ' (expected well-formed "## [' + version + '] - YYYY-MM-DD" or "## [' + version + ']")');
      } else {
        heading = target.heading;
        if (!sectionHasContent(target)) {
          errors.push(CHANGELOG_FILE + ': section for version ' + version + ' is empty');
        }
      }
    }
    const unreleased = sections.find((section) => UNRELEASED_TITLE_RE.test(section.title));
    if (unreleased && !sectionHasContent(unreleased)) {
      errors.push(CHANGELOG_FILE + ': Unreleased section is empty');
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
  - CHANGELOG.md has a well-formed, non-empty section for the version
    (## [x.y.z] - YYYY-MM-DD, ## [x.y.z], or ## x.y.z; fenced headings ignored)
  - a present ## [Unreleased] section is non-empty (no empty Unreleased at release)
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
