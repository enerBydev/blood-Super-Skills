#!/usr/bin/env node
// Self-healing for shared/scan-allowlist.json after an upstream sync.
// Re-pins existing (path, rule) entries whose file SHA changed, removes
// obsolete entries whose finding disappeared, and NEVER auto-allows new
// (path, rule) findings: those stay unresolved and fail `scan --strict`
// until a human reviews them. Does not modify scan rules (tools/scan.mjs).
import { readFileSync, writeFileSync, realpathSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { P } from './lib.mjs';
import { scanBundle } from './scan.mjs';

export const SYNC_HEAL_KIND = 'bloodlang-sync-heal-report';
export const USAGE = `Usage: node tools/sync-heal.mjs [--root <dir>] [--dry-run] [--json] [--help]

Re-pins existing shared/scan-allowlist.json entries (path + rule) to the current
git blob SHA when the matching finding still exists, removes entries whose
finding disappeared, and never adds new (path + rule) allowlist entries.

Options:
  --root <dir>   Repository root to heal (default: this repository)
  --dry-run      Report changes without writing shared/scan-allowlist.json
  --json         Print the report as JSON
  -h, --help     Show this help

Exit codes: 0 healed/reported, 1 invalid allowlist or scan errors, 2 usage error.`;

function isPlainObject(v) {
  return Boolean(v) && typeof v === 'object' && !Array.isArray(v);
}

function compareEntries(a, b) {
  if (a.path !== b.path) return a.path < b.path ? -1 : 1;
  if (a.rule !== b.rule) return a.rule < b.rule ? -1 : 1;
  if (a.fileSha !== b.fileSha) return a.fileSha < b.fileSha ? -1 : 1;
  return 0;
}

export function planAllowlistHeal({ doc, findings }) {
  const repinned = [];
  const removed = [];
  const unchanged = [];
  const findingsByKey = new Map();
  for (const f of findings) {
    if (!f || typeof f.path !== 'string' || typeof f.rule !== 'string') continue;
    const key = f.path + '|' + f.rule;
    if (!findingsByKey.has(key)) findingsByKey.set(key, []);
    findingsByKey.get(key).push(f);
  }
  const entries = [];
  for (const entry of doc.entries) {
    const matches = (findingsByKey.get(entry.path + '|' + entry.rule) ?? [])
      .slice()
      .sort((a, b) => (a.fileSha < b.fileSha ? -1 : a.fileSha > b.fileSha ? 1 : 0));
    if (!matches.length) {
      removed.push({ path: entry.path, rule: entry.rule, fileSha: entry.fileSha });
      continue;
    }
    const exact = matches.find((f) => f.fileSha === entry.fileSha);
    if (exact) {
      entries.push(entry);
      unchanged.push({ path: entry.path, rule: entry.rule, fileSha: entry.fileSha });
      continue;
    }
    const target = matches[0];
    repinned.push({ path: entry.path, rule: entry.rule, from: entry.fileSha, to: target.fileSha });
    entries.push({ path: entry.path, rule: entry.rule, fileSha: target.fileSha, reason: entry.reason });
  }
  entries.sort(compareEntries);
  const healedKeys = new Map();
  for (const e of entries) {
    const key = e.path + '|' + e.rule;
    if (!healedKeys.has(key)) healedKeys.set(key, new Set());
    healedKeys.get(key).add(e.fileSha);
  }
  const unresolved = findings
    .filter((f) => {
      const set = healedKeys.get(f.path + '|' + f.rule);
      return !(set && set.has(f.fileSha));
    })
    .map((f) => ({ path: f.path, rule: f.rule, fileSha: f.fileSha }))
    .sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : a.rule < b.rule ? -1 : a.rule > b.rule ? 1 : a.fileSha < b.fileSha ? -1 : a.fileSha > b.fileSha ? 1 : 0));
  const nextEntries = entries.map((e) => ({ path: e.path, rule: e.rule, fileSha: e.fileSha, reason: e.reason }));
  const nextDoc = { ...doc, entries: nextEntries };
  return { nextDoc, repinned, removed, unchanged, unresolved };
}

export function healScanAllowlist({ root = P.root, dryRun = false } = {}) {
  const base = resolve(root);
  const allowPath = join(base, 'shared', 'scan-allowlist.json');
  const scan = scanBundle({ root: base });
  if (scan.errors.length) {
    throw new Error('scan failed, refusing to heal allowlist: ' + scan.errors.join('; '));
  }
  const before = readFileSync(allowPath, 'utf8');
  let doc;
  try { doc = JSON.parse(before); }
  catch (e) { throw new Error('shared/scan-allowlist.json: invalid JSON: ' + e.message); }
  if (!isPlainObject(doc) || !Array.isArray(doc.entries)) {
    throw new Error('shared/scan-allowlist.json: entries must be an array');
  }
  const plan = planAllowlistHeal({ doc, findings: scan.findings });
  const after = JSON.stringify(plan.nextDoc, null, 2) + '\n';
  const changed = before !== after;
  if (changed && !dryRun) writeFileSync(allowPath, after);
  const ok = plan.unresolved.length === 0;
  return {
    schema: 1,
    kind: SYNC_HEAL_KIND,
    ok,
    root: base,
    dryRun: Boolean(dryRun),
    changed,
    repinned: plan.repinned,
    removed: plan.removed,
    unchanged: plan.unchanged,
    unresolved: plan.unresolved,
    allowlist: { path: 'shared/scan-allowlist.json', entries: plan.nextDoc.entries.length },
  };
}

export function parseArgs(argv) {
  const opts = { root: P.root, dryRun: false, json: false, help: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') { opts.help = true; continue; }
    if (arg === '--dry-run') { opts.dryRun = true; continue; }
    if (arg === '--json') { opts.json = true; continue; }
    if (arg === '--root') {
      const value = argv[++i];
      if (!value || value.startsWith('--')) return { error: '--root requires a directory path' };
      opts.root = resolve(value);
      continue;
    }
    if (arg.startsWith('--root=')) {
      const value = arg.slice('--root='.length);
      if (!value) return { error: '--root requires a directory path' };
      opts.root = resolve(value);
      continue;
    }
    return { error: 'unknown argument: ' + arg };
  }
  return opts;
}

export function runCli(argv, io = { out: (s) => process.stdout.write(s), err: (s) => process.stderr.write(s) }) {
  const opts = parseArgs(argv);
  if (opts.error) { io.err('sync-heal: ' + opts.error + '\n' + USAGE + '\n'); return 2; }
  if (opts.help) { io.out(USAGE + '\n'); return 0; }
  let report;
  try { report = healScanAllowlist({ root: opts.root, dryRun: opts.dryRun }); }
  catch (e) { io.err('sync-heal: ' + e.message + '\n'); return 1; }
  if (opts.json) writeJsonOut(io.out, report);
  else {
    for (const r of report.repinned) io.out(`[repinned] ${r.path} (${r.rule}) ${r.from.slice(0, 12)} -> ${r.to.slice(0, 12)}\n`);
    for (const r of report.removed) io.out(`[removed] ${r.path} (${r.rule}) obsolete allowlist entry\n`);
    for (const r of report.unresolved) io.out(`[unresolved] ${r.path} (${r.rule}) — new finding is NOT auto-allowed\n`);
    io.out(`sync-heal: ${report.repinned.length} repinned, ${report.removed.length} removed, ${report.unchanged.length} unchanged, ${report.unresolved.length} unresolved${report.dryRun ? ' (dry-run)' : ''}\n`);
  }
  return report.ok ? 0 : 1;
}

function writeJsonOut(out, value) { out(JSON.stringify(value, null, 2) + '\n'); }

let isMain = false;
try {
  isMain = Boolean(process.argv[1])
    && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url));
} catch {
  isMain = false;
}
if (isMain) process.exit(runCli(process.argv.slice(2)));
