#!/usr/bin/env node
// check-pr-policy.mjs — zero-dependency PR policy gate.
//
// Validates:
//   1. Conventional Commits title: <type>[(scope)][!]: <subject>
//      allowed types: feat, fix, docs, test, ci, chore, refactor, build, perf, revert
//   2. Issue reference in the body for human PRs: Closes/Fixes/Refs #N
//      (allowlisted bots github-actions[bot] and dependabot[bot] are exempt
//      from the issue link but must still pass title and topology rules)
//   3. Branch topology:
//      - base develop accepts issue-*, blood-sync/*, docs/*, dependabot/*, sync/*
//      - base main accepts only develop, staging, hotfix/*
//      - base staging rejects pull requests (temporary branch created from
//        develop by maintainers; it never receives feature PRs)
//      - any other base branch is rejected
//
// `--workflow-guard` mode guards .github/workflows/pr-policy.yml: a PR that
// modifies the policy workflow requires the "policy-change" label (maintainer
// reviewed); while the base branch lacks that workflow (bootstrap) changes are
// allowed with a warning.
//
// Input: GITHUB_EVENT_PATH (GitHub pull_request event JSON) or --event <file>.
// Env overrides (used by tests and local checks): PR_TITLE, PR_BODY, BASE_REF,
// HEAD_REF, PR_AUTHOR, PR_LABELS (comma-separated, for --workflow-guard).
// --workflow-guard also reads WORKFLOW_BASE_HAS=0|1 and WORKFLOW_CHANGED=0|1.
//
// Exit codes: 0 accepted, 1 policy rejected, 2 usage/input error.
import { readFileSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const CONVENTIONAL_TYPES = [
  'feat', 'fix', 'docs', 'test', 'ci', 'chore', 'refactor', 'build', 'perf', 'revert',
];

export const CONVENTIONAL_TITLE_RE = new RegExp(
  '^(?:' + CONVENTIONAL_TYPES.join('|') + ')(?:\\([A-Za-z0-9][A-Za-z0-9._/-]*\\))?!?: \\S.*$',
);

export const ISSUE_LINK_RE = /\b(?:close[sd]?|fix(?:e[sd])?|resolve[sd]?|refs?)\s+#([1-9]\d*)(?![-\w])/i;

export const POLICY_CHANGE_LABEL = 'policy-change';
export const PROTECTED_WORKFLOW_PATH = '.github/workflows/pr-policy.yml';

export const BOT_AUTHORS = new Set(['github-actions[bot]', 'dependabot[bot]']);

export const DEVELOP_HEAD_RULES = [
  { label: 'issue-*', pattern: /^issue-[A-Za-z0-9][A-Za-z0-9._-]*$/ },
  { label: 'blood-sync/*', pattern: /^blood-sync\/[A-Za-z0-9._-]+$/ },
  { label: 'docs/*', pattern: /^docs\/[A-Za-z0-9._-]+$/ },
  { label: 'dependabot/*', pattern: /^dependabot\/[A-Za-z0-9._/-]+$/ },
  { label: 'sync/*', pattern: /^sync\/[A-Za-z0-9._/-]+$/ },
];

export const MAIN_HEAD_RULES = [
  { label: 'develop', pattern: /^develop$/ },
  { label: 'staging', pattern: /^staging$/ },
  { label: 'hotfix/*', pattern: /^hotfix\/[A-Za-z0-9][A-Za-z0-9._-]*$/ },
];

export const USAGE = `Usage: node scripts/check-pr-policy.mjs [--event <file>] [--workflow-guard]

Reads the pull_request event JSON from --event <file> or GITHUB_EVENT_PATH.
Env overrides: PR_TITLE, PR_BODY, BASE_REF, HEAD_REF, PR_AUTHOR, PR_LABELS.
--workflow-guard uses WORKFLOW_BASE_HAS=0|1 and WORKFLOW_CHANGED=0|1 and
requires the "policy-change" label when the PR edits ${PROTECTED_WORKFLOW_PATH}.
Exit codes: 0 accepted, 1 policy rejected, 2 usage/input error.`;

/** Validate a PR title against Conventional Commits. Returns null when valid, else an error message. */
export function validateTitle(title) {
  const t = typeof title === 'string' ? title.trim() : '';
  if (!t) return 'title is missing or empty';
  if (t.includes('\n') || t.includes('\r')) return 'title must be a single line';
  if (!CONVENTIONAL_TITLE_RE.test(t)) {
    return 'title must follow Conventional Commits <type>(optional scope)!: <subject> with type in '
      + CONVENTIONAL_TYPES.join(', ') + '; got ' + JSON.stringify(t);
  }
  return null;
}

/**
 * Remove fenced code blocks, 4-space/tab indented code blocks (including
 * blockquote-indented code), HTML comments (closed or unterminated) and inline
 * code spans so placeholders in code/comments do not count. Backslash-escaped
 * backticks are literal prose characters, not code delimiters.
 */
export function stripCodeForIssueLink(body) {
  if (typeof body !== 'string' || !body) return '';
  const kept = [];
  let fence = null;
  for (const line of body.split(/\r?\n/)) {
    if (!fence) {
      const open = /^\s*(`{3,}|~{3,})/.exec(line);
      if (open) {
        fence = { char: open[1][0], len: open[1].length };
        continue;
      }
      // Indented code, including inside blockquotes (CommonMark allows an
      // optional space after each '>' marker; 4 spaces after '>' also count).
      if (/^(?: {0,3}> ?)* {0,3}(?: {4}|\t)/.test(line)) continue;
      kept.push(line);
      continue;
    }
    const closeRe = new RegExp('^\\s*' + (fence.char === '`' ? '`' : '~') + '{' + fence.len + ',}\\s*$');
    if (closeRe.test(line)) fence = null;
  }
  // Strip both closed and unterminated HTML comments; an unclosed comment
  // runs to end of body just like CommonMark HTML block behavior.
  const withoutBlocks = kept.join('\n').replace(/<!--[\s\S]*?(?:-->|$)/g, (m) => m.replace(/[^\n]/g, ' '));
  let out = '';
  for (let i = 0; i < withoutBlocks.length;) {
    if (withoutBlocks[i] === '\\' && i + 1 < withoutBlocks.length) {
      out += withoutBlocks.slice(i, i + 2);
      i += 2;
      continue;
    }
    if (withoutBlocks[i] !== '`') {
      out += withoutBlocks[i];
      i++;
      continue;
    }
    let n = 0;
    while (withoutBlocks[i + n] === '`') n++;
    const ticks = '`'.repeat(n);
    const end = withoutBlocks.indexOf(ticks, i + n);
    if (end === -1) {
      out += ticks;
      i += n;
      continue;
    }
    out += ' ';
    i = end + n;
  }
  return out;
}

/** True when the PR body contains Closes/Fixes/Refs (or equivalent) #N outside code. */
export function hasIssueLink(body) {
  return typeof body === 'string' && ISSUE_LINK_RE.test(stripCodeForIssueLink(body));
}

export function isBotAuthor(author) {
  return typeof author === 'string' && BOT_AUTHORS.has(author);
}

/** Normalize event label objects or label strings into trimmed names. */
export function normalizeLabels(labels) {
  if (!Array.isArray(labels)) return [];
  const out = [];
  for (const label of labels) {
    const name = typeof label === 'string' ? label : (label && typeof label === 'object' ? label.name : undefined);
    if (typeof name === 'string' && name.trim()) out.push(name.trim());
  }
  return out;
}

/** Workflow-tampering guard: require "policy-change" label for pr-policy.yml edits. */
export function evaluateWorkflowGuard({ baseHasWorkflow, workflowChanged, labels = [] }) {
  const names = normalizeLabels(labels);
  const errors = [];
  const warnings = [];
  if (!baseHasWorkflow) {
    warnings.push(
      'bootstrap: base tree does not contain ' + PROTECTED_WORKFLOW_PATH
      + '; allowing workflow changes without the ' + POLICY_CHANGE_LABEL
      + ' label until the base branch includes it',
    );
    return { ok: true, bootstrap: true, errors, warnings };
  }
  if (workflowChanged && !names.includes(POLICY_CHANGE_LABEL)) {
    errors.push(
      'PR modifies ' + PROTECTED_WORKFLOW_PATH + ' without the required "'
      + POLICY_CHANGE_LABEL + '" label; a maintainer must review the workflow change and add the label',
    );
    return { ok: false, bootstrap: false, errors, warnings };
  }
  return { ok: true, bootstrap: false, errors, warnings };
}

/** Validate branch topology. Returns an array of error strings (empty when valid). */
export function validateTopology(base, head) {
  const b = typeof base === 'string' ? base : '';
  const h = typeof head === 'string' ? head : '';
  if (!b || !h) return ['base and head branch names are required'];
  if (b === 'develop') {
    if (DEVELOP_HEAD_RULES.some((rule) => rule.pattern.test(h))) return [];
    return [
      'develop accepts only ' + DEVELOP_HEAD_RULES.map((rule) => rule.label).join(', ')
      + '; got head ' + JSON.stringify(h),
    ];
  }
  if (b === 'main') {
    if (MAIN_HEAD_RULES.some((rule) => rule.pattern.test(h))) return [];
    return [
      'main accepts only ' + MAIN_HEAD_RULES.map((rule) => rule.label).join(', ')
      + '; got head ' + JSON.stringify(h),
    ];
  }
  if (b === 'staging') {
    return [
      'pull requests targeting staging are not allowed; staging is a temporary branch created from develop (got head '
      + JSON.stringify(h) + ')',
    ];
  }
  return ['unsupported PR base branch ' + JSON.stringify(b) + '; allowed bases: main, develop, staging (staging rejects PRs)'];
}

/** Evaluate the full PR policy for normalized input fields. */
export function evaluatePullRequest({ title, body, base, head, author }) {
  const errors = [];
  const titleError = validateTitle(title);
  if (titleError) errors.push(titleError);
  errors.push(...validateTopology(base, head));
  if (!isBotAuthor(author) && !hasIssueLink(body)) {
    errors.push('body must reference an issue for human PRs using Closes #N, Fixes #N or Refs #N');
  }
  return { ok: errors.length === 0, errors };
}

export function parseArgs(argv) {
  const opts = { event: null, help: false, workflowGuard: false };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--help' || arg === '-h') { opts.help = true; continue; }
    if (arg === '--workflow-guard') { opts.workflowGuard = true; continue; }
    if (arg === '--event') {
      const value = argv[++i];
      if (!value || value.startsWith('--')) return { error: '--event requires a file path' };
      opts.event = resolve(value);
      continue;
    }
    if (arg.startsWith('--event=')) {
      const value = arg.slice('--event='.length);
      if (!value) return { error: '--event requires a file path' };
      opts.event = resolve(value);
      continue;
    }
    return { error: 'unknown argument: ' + arg };
  }
  return opts;
}

function readEventFile(path) {
  let text;
  try {
    text = readFileSync(path, 'utf8');
  } catch (e) {
    return { error: 'cannot read event file ' + JSON.stringify(path) + ': ' + (e?.code ?? e?.message ?? 'error') };
  }
  let data;
  try {
    data = JSON.parse(text);
  } catch (e) {
    return { error: 'event file ' + JSON.stringify(path) + ' is not valid JSON: ' + e.message };
  }
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return { error: 'event file ' + JSON.stringify(path) + ' must contain a JSON object' };
  }
  return { data };
}

function parseBoolFlag(value) {
  if (value === undefined || value === null) return null;
  const v = String(value).trim().toLowerCase();
  if (['1', 'true', 'yes', 'on'].includes(v)) return true;
  if (['0', 'false', 'no', 'off'].includes(v)) return false;
  return null;
}

/**
 * Run the policy gate. argv excludes node and script path.
 * io defaults to process stdout/stderr; env defaults to process.env.
 */
export function run(argv, env = process.env, io = { out: (s) => process.stdout.write(s), err: (s) => process.stderr.write(s) }) {
  const opts = parseArgs(argv);
  if (opts.error) {
    io.err('check-pr-policy: ' + opts.error + '\n' + USAGE + '\n');
    return 2;
  }
  if (opts.help) {
    io.out(USAGE + '\n');
    return 0;
  }

  const eventPath = opts.event || (env.GITHUB_EVENT_PATH ? resolve(env.GITHUB_EVENT_PATH) : null);
  let eventData = {};
  if (eventPath) {
    const read = readEventFile(eventPath);
    if (read.error) {
      io.err('check-pr-policy: ' + read.error + '\n');
      return 2;
    }
    eventData = read.data;
  }
  const pr = eventData && typeof eventData.pull_request === 'object' && !Array.isArray(eventData.pull_request)
    ? eventData.pull_request
    : {};
  const pick = (envKey, value) => (Object.prototype.hasOwnProperty.call(env, envKey) && env[envKey] !== undefined
    ? env[envKey]
    : value);
  const title = pick('PR_TITLE', pr.title);
  const body = pick('PR_BODY', pr.body);
  const base = pick('BASE_REF', pr.base && typeof pr.base === 'object' ? pr.base.ref : undefined);
  const head = pick('HEAD_REF', pr.head && typeof pr.head === 'object' ? pr.head.ref : undefined);
  const author = pick('PR_AUTHOR', pr.user && typeof pr.user === 'object' ? pr.user.login : undefined);

  if (opts.workflowGuard) {
    const baseHasWorkflow = parseBoolFlag(env.WORKFLOW_BASE_HAS);
    const workflowChanged = parseBoolFlag(env.WORKFLOW_CHANGED);
    if (baseHasWorkflow === null || workflowChanged === null) {
      io.err('check-pr-policy: --workflow-guard requires WORKFLOW_BASE_HAS=0|1 and WORKFLOW_CHANGED=0|1\n');
      return 2;
    }
    const labels = Object.prototype.hasOwnProperty.call(env, 'PR_LABELS') && env.PR_LABELS !== undefined
      ? String(env.PR_LABELS).split(',').map((s) => s.trim()).filter(Boolean)
      : normalizeLabels(pr.labels);
    const guard = evaluateWorkflowGuard({ baseHasWorkflow, workflowChanged, labels });
    for (const warning of guard.warnings) io.err('check-pr-policy: WARNING: ' + warning + '\n');
    if (!guard.ok) {
      io.err('PR workflow guard rejected:\n');
      for (const error of guard.errors) io.err('- ' + error + '\n');
      return 1;
    }
    io.out('Workflow guard accepted' + (guard.bootstrap ? ' (bootstrap mode)' : '') + '\n');
    return 0;
  }

  if (!eventPath && !Object.keys(env).some((k) => ['PR_TITLE', 'PR_BODY', 'BASE_REF', 'HEAD_REF', 'PR_AUTHOR'].includes(k))) {
    io.err('check-pr-policy: no event payload (set GITHUB_EVENT_PATH, pass --event <file>, or use env overrides)\n' + USAGE + '\n');
    return 2;
  }
  if (typeof base !== 'string' || !base || typeof head !== 'string' || !head) {
    io.err('check-pr-policy: missing base/head ref in event payload or BASE_REF/HEAD_REF env\n');
    return 2;
  }

  const result = evaluatePullRequest({ title, body, base, head, author });
  if (!result.ok) {
    io.err('PR policy rejected: ' + JSON.stringify(head) + ' -> ' + JSON.stringify(base) + '\n');
    for (const error of result.errors) io.err('- ' + error + '\n');
    return 1;
  }
  io.out(
    'PR policy accepted: ' + JSON.stringify(head) + ' -> ' + JSON.stringify(base)
    + (isBotAuthor(author) ? ' (bot author; issue link optional)' : '') + '\n',
  );
  return 0;
}

let isMain = false;
try {
  isMain = Boolean(process.argv[1])
    && realpathSync(resolve(process.argv[1])) === realpathSync(fileURLToPath(import.meta.url));
} catch {
  isMain = false;
}
if (isMain) process.exit(run(process.argv.slice(2), process.env));
