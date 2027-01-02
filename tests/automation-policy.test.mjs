import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { checkVersion, extractReleaseNotes, hasChangelogSection, parseArgs, formatReport } from '../scripts/check-version.mjs';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const workflowsDir = join(root, '.github', 'workflows');
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const workflowFiles = () => readdirSync(workflowsDir).filter((name) => /\.ya?ml$/.test(name)).sort();
const readWorkflow = (name) => readFileSync(join(workflowsDir, name), 'utf8');

const OWNED_WORKFLOWS = [
  'blood-sync.yml',
  'monitor.yml',
  'benchmark.yml',
  'docs.yml',
  'codeql.yml',
  'scorecard.yml',
  'dependency-review.yml',
  'release.yml',
  'publish-npm.yml',
];

const ALLOWED_SECRETS = {
  'blood-sync.yml': ['GITHUB_TOKEN'],
  'monitor.yml': ['GITHUB_TOKEN'],
  'benchmark.yml': [],
  'docs.yml': [],
  'codeql.yml': [],
  'scorecard.yml': [],
  'dependency-review.yml': [],
  'release.yml': ['GITHUB_TOKEN'],
  'publish-npm.yml': ['NPM_TOKEN'],
};

const EXPECTED_TOP_PERMISSIONS = {
  'blood-sync.yml': { contents: 'write', 'pull-requests': 'write', issues: 'write', actions: 'write' },
  'monitor.yml': { contents: 'read', issues: 'write' },
  'benchmark.yml': { contents: 'read' },
  'docs.yml': { contents: 'read' },
  'codeql.yml': { contents: 'read' },
  'scorecard.yml': { contents: 'read' },
  'dependency-review.yml': { contents: 'read' },
  'release.yml': { contents: 'write' },
  'publish-npm.yml': { contents: 'read' },
};

const hasPyYaml = spawnSync('python3', ['-c', 'import yaml'], { encoding: 'utf8' }).status === 0;

function parseYamlWithPython(text) {
  const res = spawnSync('python3', ['-c', 'import sys, yaml; yaml.safe_load(sys.stdin.read())'], {
    input: text,
    encoding: 'utf8',
    timeout: 15000,
  });
  assert.equal(res.status, 0, 'YAML parse failed: ' + (res.stderr || '').slice(0, 400));
}

function usesEntries(text) {
  const entries = [];
  const lines = text.split(/\r?\n/);
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i].match(/^\s*(?:-\s*)?uses:\s*([^\s#]+)(?:\s+#\s*(.+?))?\s*$/);
    if (m) entries.push({ line: i + 1, ref: m[1], comment: m[2] ?? '' });
  }
  return entries;
}

function topPermissions(text) {
  const m = text.match(/^permissions:\n((?:  [^\n]+\n)+)/m);
  const out = {};
  if (!m) return out;
  for (const line of m[1].split('\n')) {
    const mm = line.match(/^\s{2}([a-z-]+):\s*(read|write|none)\s*$/);
    if (mm) out[mm[1]] = mm[2];
  }
  return out;
}

function stepSection(text, title) {
  const marker = '- name: ' + title;
  const start = text.indexOf(marker);
  assert.ok(start >= 0, 'missing workflow step: ' + title);
  const rest = text.slice(start + marker.length);
  const next = rest.search(/\n      - name: /);
  return text.slice(start, next >= 0 ? start + marker.length + next : text.length);
}

function triggerBlock(text) {
  const m = text.match(/^on:\n((?:[ \t]+.*\n|\n)*)/m);
  return m ? m[1] : '';
}

function stepRunScript(text, title) {
  const section = stepSection(text, title);
  const lines = section.split(/\r?\n/);
  const runIdx = lines.findIndex((line) => /^\s+run:\s*\|/.test(line));
  assert.ok(runIdx >= 0, 'missing run block in step: ' + title);
  const runIndent = lines[runIdx].match(/^(\s*)/)[1].length;
  const body = [];
  for (let i = runIdx + 1; i < lines.length; i++) {
    const line = lines[i];
    if (line.trim() === '') { body.push(''); continue; }
    const indent = line.match(/^(\s*)/)[1].length;
    if (indent <= runIndent) break;
    body.push(line.slice(Math.min(indent, runIndent + 2)));
  }
  return body.join('\n');
}

function jobSection(text, name) {
  const marker = '\n  ' + name + ':\n';
  const start = text.indexOf(marker);
  assert.ok(start >= 0, 'missing workflow job: ' + name);
  const rest = text.slice(start + marker.length);
  const next = rest.search(/\n  [a-z0-9-]+:\n/);
  return text.slice(start, next >= 0 ? start + marker.length + next : text.length);
}

function writeRel(dir, rel, content) {
  const abs = join(dir, rel);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, content, 'utf8');
}

function versionFixture(t, opts = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'bloodlang-version-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const version = opts.version ?? '0.1.0';
  writeRel(dir, 'VERSION', version + '\n');
  writeRel(dir, 'package.json', JSON.stringify({ name: 'fixture', version: opts.packageVersion ?? version }, null, 2) + '\n');
  writeRel(dir, '.claude-plugin/plugin.json', JSON.stringify({ name: 'fixture', version: opts.pluginVersion ?? version }, null, 2) + '\n');
  if (opts.withManifest) {
    writeRel(dir, 'knowledge/manifest.json', JSON.stringify({ bundleVersion: opts.manifestVersion ?? version }, null, 2) + '\n');
  }
  const changelog = opts.changelog === undefined ? [
    '# Changelog',
    '',
    '## [Unreleased]',
    '',
    '### Added',
    '- pending work',
    '',
    '## [' + version + '] - 2026-12-31',
    '',
    '### Added',
    '- release work',
    '',
  ].join('\n') : opts.changelog;
  if (changelog !== null) writeRel(dir, 'CHANGELOG.md', changelog);
  return dir;
}

function runCheck(args) {
  return spawnSync(process.execPath, [join(root, 'scripts', 'check-version.mjs'), ...args], {
    cwd: root,
    encoding: 'utf8',
    timeout: 15000,
  });
}

describe('automation policy: workflow YAML and global guardrails', () => {
  test('all owned workflows exist with parseable structural YAML and pinned actions', () => {
    for (const name of OWNED_WORKFLOWS) {
      const path = join(workflowsDir, name);
      assert.ok(existsSync(path), 'missing workflow: ' + name);
      const text = readWorkflow(name);
      assert.ok(!text.includes('\t'), name + ': YAML must not contain tabs');
      assert.match(text, /^name:\s+\S+/m, name + ': missing top-level name');
      assert.match(text, /^on:\s*$/m, name + ': missing on trigger block');
      assert.match(text, /^jobs:\s*$/m, name + ': missing jobs block');
      assert.match(text, /^permissions:\s*$/m, name + ': missing top-level permissions');
      assert.ok(!/write-all/.test(text), name + ': write-all is forbidden');
      assert.ok(!/pull_request_target/.test(text), name + ': pull_request_target is forbidden');
      const uses = usesEntries(text);
      assert.ok(uses.length > 0, name + ': expected at least one action use');
      for (const use of uses) {
        assert.match(use.ref, /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_./-]+@[0-9a-f]{40}$/, name + ': action must be pinned to a 40-hex SHA: ' + use.ref);
        assert.match(use.comment, /^v\d/, name + ': pinned action needs a version comment: ' + use.ref);
      }
    }
  });

  test('owned workflows use least-privilege top-level permissions and allowed secrets only', () => {
    for (const name of OWNED_WORKFLOWS) {
      const text = readWorkflow(name);
      assert.deepEqual(topPermissions(text), EXPECTED_TOP_PERMISSIONS[name], name + ': unexpected top-level permissions');
      const secretRefs = [...text.matchAll(/secrets\.([A-Za-z0-9_]+)/g)].map((m) => m[1]);
      for (const ref of secretRefs) {
        assert.ok(ALLOWED_SECRETS[name].includes(ref), name + ': unexpected secret reference ' + ref);
      }
      for (const allowed of ALLOWED_SECRETS[name]) {
        assert.ok(secretRefs.includes(allowed), name + ': expected secret reference ' + allowed);
      }
      if (ALLOWED_SECRETS[name].length === 0) assert.equal(secretRefs.length, 0, name + ': must not reference secrets');
    }
  });

  test('global guardrail: no write-all, no pull_request_target, pinned actions across workflows', () => {
    const files = workflowFiles();
    assert.ok(files.includes('blood-sync.yml'));
    for (const name of files) {
      const rawText = readWorkflow(name);
      const text = rawText.split('\n').filter((line) => !/^\s*#/.test(line)).join('\n');
      assert.ok(!/write-all/.test(text), name + ': write-all is forbidden');
      assert.ok(!/pull_request_target/.test(text), name + ': pull_request_target is forbidden');
      // ci.yml is the legacy baseline owned by the parallel repo-policy issue;
      // its action pins are enforced once that issue is integrated.
      if (name === 'ci.yml') continue;
      for (const use of usesEntries(text)) {
        assert.match(use.ref, /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_./-]+@[0-9a-f]{40}$/, name + ': unpinned action ' + use.ref);
        assert.match(use.comment, /^v\d/, name + ': action missing version comment ' + use.ref);
      }
    }
  });

  test('owned workflows reference existing repository paths and npm scripts', () => {
    const pkg = JSON.parse(read('package.json'));
    assert.equal(pkg.dependencies, undefined, 'runtime dependencies must stay empty');
    assert.equal(pkg.devDependencies, undefined, 'dev dependencies must stay empty');
    assert.equal(pkg.optionalDependencies, undefined);
    assert.equal(pkg.peerDependencies, undefined);
    assert.equal(pkg.scripts['version:check'], 'node scripts/check-version.mjs');
    for (const name of OWNED_WORKFLOWS) {
      const text = readWorkflow(name);
      for (const m of text.matchAll(/(?:^|[\s"'`(])((?:tools|scripts|mcp)\/[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*)/g)) {
        assert.ok(existsSync(join(root, m[1])), name + ': referenced path missing: ' + m[1]);
      }
      for (const m of text.matchAll(/\bnpm run ([A-Za-z0-9:._-]+)/g)) {
        assert.ok(pkg.scripts[m[1]], name + ': referenced npm script missing: ' + m[1]);
      }
    }
  });

  test('workflows never use unquoted heredocs (backticks/variables stay literal or via printf args)', () => {
    for (const name of OWNED_WORKFLOWS) {
      const text = readWorkflow(name);
      for (const line of text.split(/\r?\n/)) {
        if (!line.includes('<<')) continue;
        assert.match(line, /<<'[A-Za-z0-9_]+'/, name + ': heredoc must be quoted: ' + line.trim());
        assert.ok(!/<<-?\s*[A-Za-z_]+/.test(line), name + ': unquoted heredoc is forbidden: ' + line.trim());
      }
    }
  });

  test('workflows and dependabot config parse as YAML when PyYAML is available', { skip: hasPyYaml ? false : 'python3 PyYAML not available' }, () => {
    for (const name of workflowFiles()) parseYamlWithPython(readWorkflow(name));
    parseYamlWithPython(read('.github/dependabot.yml'));
  });
});

describe('automation policy: blood-sync.yml', () => {
  test('triggers, permissions, sync and full gate are present', () => {
    const text = readWorkflow('blood-sync.yml');
    assert.match(text, /cron:\s*['"]23 \*\/6 \* \* \*['"]/);
    assert.match(text, /^\s+workflow_dispatch:\s*$/m);
    assert.match(text, /repository_dispatch:\s*\n\s+types:\s*\[blood-release\]/);
    assert.match(text, /ref:\s*develop/);
    assert.match(text, /node-version:\s*['"]22['"]/);
    assert.match(text, /^concurrency:\s*\n\s+group:\s*blood-sync/m);
    assert.ok(text.includes('node tools/cli.mjs sync'));
    for (const command of [
      'node --test tests/*.test.mjs',
      'node tools/cli.mjs validate',
      'node tools/cli.mjs eval --check --holdout',
      'node tools/cli.mjs index --check',
      'node tools/cli.mjs verify',
      'node tools/cli.mjs scan --strict',
      'npm run audit:files',
    ]) {
      assert.ok(text.includes(command), 'blood-sync gate missing: ' + command);
    }
    assert.ok(text.includes('git add -A'), 'blood-sync must stage synced files before audit:files');
    assert.ok(text.includes('GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}'));
  });

  test('opens a PR against develop with label and no PR when unchanged', () => {
    const text = readWorkflow('blood-sync.yml');
    assert.match(text, /PR_URL="\$\(gh pr create \\/m);
    assert.match(text, /--base develop/);
    assert.ok(!/--base main/.test(text), 'blood-sync must never target main');
    assert.match(text, /--label knowledge-sync/);
    assert.match(text, /gh label create knowledge-sync/);
    assert.match(text, /date -u \+%Y%m%d-%H%M%S/);
    assert.ok(text.includes('GITHUB_RUN_ID'), 'sync branch must include run id for uniqueness');
    assert.match(text, /git config user\.name "blood-skill-bot"/);
    assert.match(text, /git config user\.email "blood-skill-bot@users\.noreply\.github\.com"/);
    const prStep = stepSection(text, 'Open update PR against develop');
    assert.ok(prStep.includes('git diff --cached --quiet'));
    assert.ok(prStep.includes('git ls-files --others --exclude-standard'));
    assert.ok(prStep.includes('exit 0'));
    assert.ok(prStep.includes('git push -u origin "$BRANCH"'));
    assert.ok(prStep.includes('--body-file "$RUNNER_TEMP/pr-body.md"'));
    assert.ok(prStep.includes('gh workflow run ci.yml --ref "$BRANCH"'), 'best-effort CI dispatch missing');
    assert.match(prStep, /if ! gh workflow run ci\.yml --ref "\$BRANCH"; then/);
    assert.ok(prStep.includes('::warning::'), 'failed dispatch must warn instead of failing');
    assert.ok(prStep.includes('PR_URL="$(gh pr create'), 'PR URL capture missing');
    assert.ok(prStep.includes("awk -F'/pull/'"), 'PR number parsing missing');
    assert.ok(prStep.includes('echo "pr=') && prStep.includes('>> "$GITHUB_OUTPUT"'), 'PR number output missing');
    assert.ok(prStep.includes('gh workflow run pr-policy.yml --ref "$BRANCH" -f "pr_number='), 'pr-policy dispatch missing');
    assert.match(prStep, /if ! gh workflow run pr-policy\.yml --ref "\$BRANCH" -f "pr_number=/);
    assert.ok(prStep.includes('gh pr merge "$PR_NUM" --auto --squash'), 'best-effort auto-merge missing');
    assert.match(prStep, /if ! gh pr merge "\$PR_NUM" --auto --squash; then/);
    assert.match(prStep, /::warning::[^\n]*auto-merge/i, 'auto-merge failure must warn instead of failing');
  });

  test('generated PR body keeps backticks and branch literal without command substitution', (t) => {
    const text = readWorkflow('blood-sync.yml');
    const prStep = stepSection(text, 'Open update PR against develop');
    assert.ok(!/<<-?\s*EOF/.test(prStep), 'unquoted heredoc in PR body generation executes backticks');
    assert.ok(prStep.includes("printf -- '- Branch: `%s`\\n' \"${BRANCH}\""), 'branch line must use printf with a literal template');
    const script = stepRunScript(text, 'Open update PR against develop');
    const blockMatch = script.match(/(\{\n[\s\S]*?\n\} > "\$RUNNER_TEMP\/pr-body\.md")/);
    assert.ok(blockMatch, 'PR body printf block not found');
    const dir = mkdtempSync(join(tmpdir(), 'bloodlang-sync-body-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const shell = [
      'set -euo pipefail',
      'RUNNER_TEMP=' + JSON.stringify(dir),
      'TAG="v1.2.3"',
      'FILES="123"',
      'BRANCH="blood-sync/v1.2.3-20260101-000000-123"',
      'RUN_URL="https://example.invalid/actions/runs/123"',
      blockMatch[1],
    ].join('\n');
    const res = spawnSync('bash', ['-c', shell], { encoding: 'utf8', timeout: 15000 });
    assert.equal(res.status, 0, res.stderr || res.stdout);
    assert.equal(res.stderr, '', 'body generation stderr must be empty: ' + res.stderr);
    const body = readFileSync(join(dir, 'pr-body.md'), 'utf8');
    assert.ok(body.includes('Branch: `blood-sync/v1.2.3-20260101-000000-123`'), body);
    assert.ok(body.includes('**v1.2.3**'), body);
    assert.ok(body.includes('**123**'), body);
    assert.ok(body.includes('Workflow run: https://example.invalid/actions/runs/123'), body);
    assert.ok(!body.includes('Branch: ``'), body);
  });

  test('failure handling opens or updates a single sync-failure issue with run URL', () => {
    const text = readWorkflow('blood-sync.yml');
    const step = stepSection(text, 'Open or update sync-failure issue');
    assert.match(step, /if:\s*failure\(\)/);
    assert.ok(step.includes('gh issue list --label sync-failure --state open'));
    assert.ok(step.includes('gh issue comment "$EXISTING"'));
    assert.ok(step.includes('--label sync-failure'));
    assert.ok(step.includes('gh issue create'));
    assert.ok(step.includes('github.run_id') || text.includes('github.run_id'));
    assert.ok(step.includes('RUN_URL'));
  });
});

describe('automation policy: monitor.yml and benchmark.yml', () => {
  test('monitor runs daily freshness check, updates staleness issue and uploads report', () => {
    const text = readWorkflow('monitor.yml');
    assert.match(text, /cron:\s*['"]0 7 \* \* \*['"]/);
    assert.match(text, /^\s+workflow_dispatch:\s*$/m);
    assert.match(text, /node-version:\s*['"]22['"]/);
    assert.ok(text.includes('node tools/cli.mjs monitor --fail-on-stale --max-age-days 14 --json'));
    assert.ok(text.includes('reports/monitor.json'));
    assert.match(text, /^\s+name:\s*monitor-report\s*$/m);
    assert.ok(text.includes('if: always()'));
    assert.ok(text.includes('persist-credentials: false'));
    const upstreamStep = stepSection(text, 'Check upstream Blood core release');
    assert.match(upstreamStep, /continue-on-error:\s*true/);
    assert.ok(upstreamStep.includes('gh api "repos/anomalyco/blood/releases?per_page=100" --paginate --slurp'), 'upstream releases pagination missing');
    assert.ok(upstreamStep.includes('node scripts/check-upstream-release.mjs --releases reports/upstream-releases.json --manifest knowledge/manifest.json --json'));
    assert.ok(upstreamStep.includes('echo "behind=') && upstreamStep.includes('>> "$GITHUB_OUTPUT"'), 'upstream behind output missing');
    const issueStep = stepSection(text, 'Open or update staleness issue');
    assert.ok(issueStep.includes('gh issue list --label staleness --state open'));
    assert.ok(issueStep.includes('gh issue comment "$EXISTING"'));
    assert.ok(issueStep.includes('--label staleness'));
    assert.ok(issueStep.includes('gh issue create'));
    assert.ok(issueStep.includes('github.run_id') || text.includes('github.run_id'));
    assert.ok(issueStep.includes('max age: 14 days'));
    assert.match(issueStep, /steps\.freshness\.outcome == 'failure' \|\| steps\.upstream\.outcome == 'failure' \|\| steps\.upstream\.outputs\.behind == 'true'/);
    assert.ok(issueStep.includes('Upstream core release:'));
    assert.ok(issueStep.includes('reports/upstream-release.json'));
    const uploadStep = stepSection(text, 'Upload monitor report');
    assert.match(uploadStep, /if:\s*always\(\)/);
    assert.match(uploadStep, /path:\s*\|\n\s+reports\/monitor\.json\n\s+reports\/upstream-release\.json/);
    const failStep = stepSection(text, 'Fail run when stale');
    assert.match(failStep, /steps\.freshness\.outcome == 'failure' \|\| steps\.upstream\.outcome == 'failure' \|\| steps\.upstream\.outputs\.behind == 'true'/);
  });

  test('benchmark runs weekly with Node 24, measures, checks and uploads reports', () => {
    const text = readWorkflow('benchmark.yml');
    assert.match(text, /cron:\s*['"]15 5 \* \* 1['"]/);
    assert.match(text, /^\s+workflow_dispatch:\s*$/m);
    assert.match(text, /node-version:\s*['"]24['"]/);
    assert.ok(text.includes('node tools/cli.mjs bench --json --runs 5 --warmup 2'));
    assert.ok(text.includes('node tools/cli.mjs bench --check --json --runs 5 --warmup 2'));
    assert.ok(text.includes('reports/bench*.json'));
    assert.ok(text.includes('reports/bench.json'));
    assert.ok(text.includes('reports/bench-check.json'));
    const uploadStep = stepSection(text, 'Upload benchmark reports');
    assert.match(uploadStep, /if:\s*always\(\)/);
    assert.ok(uploadStep.includes('path: reports/bench*.json'));
    const checkStep = stepSection(text, 'Check benchmark regression');
    assert.ok(checkStep.includes('r.ok'), 'must validate bench check JSON ok flag');
    assert.ok(checkStep.includes('exit 1'), 'must fail the job on regression');
  });
});

describe('automation policy: docs.yml', () => {
  test('triggers, public-only docs init and audit without internal docs', () => {
    const text = readWorkflow('docs.yml');
    assert.match(text, /push:\s*\n\s+branches:\s*\[main\]/);
    assert.match(text, /^\s+pull_request:\s*$/m);
    assert.match(text, /^\s+workflow_dispatch:\s*$/m);
    assert.match(text, /submodules:\s*false/);
    assert.ok(text.includes('git submodule update --init docs/public'));
    assert.ok(!text.includes('docs/internal'), 'docs workflow must not reference the internal docs repo');
    assert.ok(!text.includes('--recursive'));
    assert.ok(text.includes('node scripts/audit-docs.mjs --public-only --json'));
    assert.match(text, /node-version:\s*['"]22['"]/);
    for (const action of [
      'actions/configure-pages@',
      'actions/jekyll-build-pages@',
      'actions/upload-pages-artifact@',
      'actions/deploy-pages@',
    ]) {
      assert.ok(text.includes('uses: ' + action), 'docs workflow missing action: ' + action);
    }
  });

  test('deploy runs only on main, never on PRs/forks, with pages/id-token permissions', () => {
    const text = readWorkflow('docs.yml');
    const deployIdx = text.indexOf('\n  deploy:\n');
    assert.ok(deployIdx > 0, 'missing deploy job');
    const deploy = text.slice(deployIdx);
    assert.match(deploy, /if:.*github\.event_name != 'pull_request'/);
    assert.match(deploy, /if:.*github\.ref == 'refs\/heads\/main'/);
    assert.match(deploy, /environment:\s*\n\s+name:\s*github-pages/);
    assert.match(deploy, /pages:\s*write/);
    assert.match(deploy, /id-token:\s*write/);
    assert.ok(!/secrets\./.test(deploy), 'deploy must not need secrets');
    const buildIdx = text.indexOf('\n  build:\n');
    const build = text.slice(buildIdx, deployIdx);
    assert.match(build, /permissions:\s*\n\s+contents:\s*read/);
    assert.ok(!/pages:\s*write/.test(build), 'build job must not get pages write');
    assert.ok(!/id-token:\s*write/.test(build), 'build job must not get id-token write');
    const configStep = stepSection(text, 'Configure Pages');
    assert.match(configStep, /if:\s*github\.event_name != 'pull_request'/);
    const uploadStep = stepSection(text, 'Upload Pages artifact');
    assert.match(uploadStep, /if:\s*github\.event_name != 'pull_request'/);
    assert.ok(uploadStep.includes('path: ./_site'));
  });
});

describe('automation policy: security workflows and dependabot', () => {
  test('codeql analyzes javascript-typescript on push/PR/schedule with pinned init/analyze', () => {
    const text = readWorkflow('codeql.yml');
    assert.match(text, /push:\s*\n\s+branches:\s*\[main, develop\]/);
    assert.match(text, /pull_request:\s*\n\s+branches:\s*\[main, develop\]/);
    assert.match(text, /schedule:\s*\n\s+- cron:\s*['"]30 4 \* \* 1['"]/);
    assert.ok(text.includes('languages: javascript-typescript'));
    assert.ok(text.includes('uses: github/codeql-action/init@'));
    assert.ok(text.includes('uses: github/codeql-action/analyze@'));
    assert.match(text, /security-events:\s*write/);
    assert.match(text, /actions:\s*read/);
    assert.match(text, /contents:\s*read/);
  });

  test('scorecard runs weekly, on branch protection and main pushes, publishing SARIF', () => {
    const text = readWorkflow('scorecard.yml');
    assert.match(text, /^\s+branch_protection_rule:\s*$/m);
    assert.match(text, /schedule:\s*\n\s+- cron:\s*['"]15 3 \* \* 1['"]/);
    assert.match(text, /push:\s*\n\s+branches:\s*\[main\]/);
    assert.ok(text.includes('uses: ossf/scorecard-action@'));
    assert.ok(text.includes('publish_results: true'));
    assert.ok(text.includes('uses: github/codeql-action/upload-sarif@'));
    assert.ok(text.includes('uses: actions/upload-artifact@'));
    assert.match(text, /security-events:\s*write/);
    assert.match(text, /id-token:\s*write/);
    assert.match(text, /actions:\s*read/);
    assert.match(text, /persist-credentials:\s*false/);
  });

  test('dependency-review runs on pull requests only, read-only, fail-on-severity high, and skips with zero declared dependencies', () => {
    const text = readWorkflow('dependency-review.yml');
    const triggers = triggerBlock(text);
    assert.ok(triggers.includes('pull_request:'));
    assert.ok(!triggers.includes('push:'));
    assert.ok(!triggers.includes('schedule:'));
    assert.ok(!triggers.includes('workflow_dispatch:'));
    assert.ok(text.includes('uses: actions/dependency-review-action@'));
    assert.match(text, /fail-on-severity: high/);
    assert.ok(!/\bwrite\b/.test(text.replace(/^\s*#.*$/gm, '')), 'dependency-review must stay read-only');
    assert.match(text, /id: deps/);
    assert.match(text, /Detect declared dependencies/);
    assert.match(text, /dependencies.*devDependencies.*optionalDependencies.*peerDependencies/);
    assert.match(text, /if: steps\.deps\.outputs\.has_deps == 'true'/);
    assert.match(text, /if: steps\.deps\.outputs\.has_deps != 'true'/);
    assert.match(text, /Zero-dependency skip notice/);
  });

  test('dependabot v2 config covers npm and github-actions weekly with grouped conventional commits', { skip: hasPyYaml ? false : 'python3 PyYAML not available' }, () => {
    const text = read('.github/dependabot.yml');
    const res = spawnSync('python3', ['-c', 'import sys, json, yaml; print(json.dumps(yaml.safe_load(sys.stdin.read())))'], {
      input: text,
      encoding: 'utf8',
      timeout: 15000,
    });
    assert.equal(res.status, 0, res.stderr);
    const data = JSON.parse(res.stdout);
    assert.equal(data.version, 2);
    assert.ok(Array.isArray(data.updates));
    assert.equal(data.updates.length, 2);
    const ecosystems = data.updates.map((u) => u['package-ecosystem']).sort();
    assert.deepEqual(ecosystems, ['github-actions', 'npm']);
    for (const update of data.updates) {
      assert.equal(update.schedule.interval, 'weekly');
      assert.ok(update.groups && Object.keys(update.groups).length > 0, 'dependabot groups missing');
      assert.ok(update['open-pull-requests-limit'] > 0, 'open-pull-requests-limit missing');
      assert.ok(update['commit-message'] && update['commit-message'].prefix, 'commit-message prefix missing');
      assert.ok(!('assignees' in update), 'assignees must be omitted');
      assert.ok(!('reviewers' in update), 'reviewers must be omitted');
    }
    assert.match(text, /prefix:\s*"chore\(deps\)"/);
    assert.match(text, /prefix:\s*"ci\(actions\)"/);
  });
});

describe('automation policy: release.yml and publish-npm.yml', () => {
  test('release triggers on v* tags and dispatch, validates version and runs the full gate', () => {
    const text = readWorkflow('release.yml');
    assert.match(text, /push:\s*\n\s+tags:\s*\n\s+-\s*['"]?v\*['"]?/);
    assert.match(text, /^\s+workflow_dispatch:\s*$/m);
    assert.match(text, /^\s+tag:/m);
    assert.match(text, /node-version:\s*['"]24['"]/);
    assert.ok(text.includes('node scripts/check-version.mjs --tag "$TAG" --json'));
    assert.ok(text.includes('git submodule update --init docs/public'));
    assert.ok(!text.includes('docs/internal'));
    for (const command of [
      'npm test',
      'node tools/cli.mjs validate',
      'node tools/cli.mjs eval --check --holdout',
      'node tools/cli.mjs index --check',
      'node tools/cli.mjs verify',
      'node tools/cli.mjs scan --strict',
      'npm run audit:files',
      'npm run docs:audit:public',
      'npm run test:coverage',
      'npm run package:smoke',
    ]) {
      assert.ok(text.includes(command), 'release gate missing: ' + command);
    }
  });

  test('release builds tarball, SHA256SUMS, deterministic SBOM and verifies GitHub Release assets', () => {
    const text = readWorkflow('release.yml');
    const artifactStep = stepSection(text, 'Build release artifacts (tarball, SHA256SUMS, deterministic SBOM)');
    assert.ok(artifactStep.includes('npm pack --json --pack-destination dist'));
    assert.ok(artifactStep.includes('sha256sum "$TARBALL" "$SBOM"'));
    assert.ok(artifactStep.includes('SHA256SUMS'));
    assert.ok(artifactStep.includes('SBOM='));
    assert.ok(artifactStep.includes('sha256'));
    assert.ok(artifactStep.includes('createHash'));
    assert.ok(artifactStep.includes('JSON.stringify(sbom'));
    assert.ok(artifactStep.includes('tool: { name:'));
    assert.ok(artifactStep.includes('files,'));
    assert.ok(!/new Date|Date\.now|generatedAt|generated_at/.test(text), 'release artifacts must be deterministic (no timestamps)');
    const notesStep = stepSection(text, 'Extract release notes from CHANGELOG.md');
    assert.ok(notesStep.includes('CHANGELOG.md'));
    assert.ok(notesStep.includes('release-notes.md'));
    const publishStep = stepSection(text, 'Create GitHub Release and verify assets');
    assert.ok(publishStep.includes('gh release create "$TAG"'));
    assert.ok(publishStep.includes('--notes-file dist/release-notes.md'));
    assert.ok(publishStep.includes('--verify-tag'));
    assert.ok(publishStep.includes('dist/SHA256SUMS'));
    assert.ok(publishStep.includes('"dist/${TARBALL}"'));
    assert.ok(publishStep.includes('"dist/${SBOM}"'));
    assert.ok(publishStep.includes('gh release view "$TAG"'));
    assert.ok(publishStep.includes('is missing asset'));
    assert.ok(publishStep.includes('gh release download "$TAG"'));
    assert.ok(publishStep.includes('sha256sum "$local_path"'));
    assert.ok(publishStep.includes('sha256sum "${VERIFY_DIR}/${asset_name}"'));
    assert.ok(publishStep.includes('differs from freshly generated artifact'));
    assert.ok(publishStep.includes('sha256sum -c SHA256SUMS'));
    assert.ok(publishStep.includes('GH_TOKEN: ${{ secrets.GITHUB_TOKEN }}'));
    assert.ok(!text.includes('npm publish'), 'release.yml must not publish to npm');
    assert.ok(!/git tag\b/.test(text), 'release.yml must not create tags');
  });

  test('release notes extraction is fence-aware and well-formed heading aware', () => {
    const changelog = [
      '# Changelog',
      '',
      '## [Unreleased]',
      '- pending',
      '',
      '```md',
      '## [0.1.0] - 2026-12-31',
      '- fake fenced notes',
      '```',
      '',
      '## [0.1.0] extra',
      '- malformed heading',
      '',
      '## [0.1.0] - 2026-12-31',
      '',
      '### Added',
      '- real notes',
      '',
      '```sh',
      '## heading inside real section fence',
      '```',
      '',
      '## [0.0.9] - 2026-01-01',
      '- old',
    ].join('\n');
    const notes = extractReleaseNotes(changelog, '0.1.0');
    assert.equal(notes.heading, '## [0.1.0] - 2026-12-31');
    assert.match(notes.body, /real notes/);
    assert.doesNotMatch(notes.body, /fake fenced notes/);
    assert.doesNotMatch(notes.body, /malformed heading/);
    assert.match(notes.body, /## heading inside real section fence/);
    assert.equal(extractReleaseNotes(changelog, 'v0.1.0').heading, '## [0.1.0] - 2026-12-31');
    assert.equal(extractReleaseNotes('# Changelog\n\n## [0.1.0] extra\n\n- nope\n', '0.1.0'), null);
    assert.equal(extractReleaseNotes('# Changelog\n', 'not-a-version'), null);
    const notesStep = stepSection(readWorkflow('release.yml'), 'Extract release notes from CHANGELOG.md');
    assert.ok(notesStep.includes("from './scripts/check-version.mjs'"), 'release notes step must reuse the check-version parser');
    assert.ok(notesStep.includes('extractReleaseNotes'), 'release notes step must call extractReleaseNotes');
  });

  test('release verification downloads assets, compares sha256 and fails on missing or tampered assets', (t) => {
    const text = readWorkflow('release.yml');
    const script = stepRunScript(text, 'Create GitHub Release and verify assets');
    const TAG = 'v0.1.0';
    const TARBALL = 'blood-super-skills-0.1.0.tgz';
    const SBOM = 'blood-super-skills-0.1.0.sbom.json';
    const sha = (buf) => createHash('sha256').update(buf).digest('hex');

    const fakeBin = mkdtempSync(join(tmpdir(), 'bloodlang-fake-gh-'));
    t.after(() => rmSync(fakeBin, { recursive: true, force: true }));
    const fakeGh = join(fakeBin, 'gh');
    writeFileSync(fakeGh, [
      '#!/usr/bin/env bash',
      'set -euo pipefail',
      'echo "$*" >> "${FAKE_GH_LOG}"',
      '[ "${1:-}" = "release" ] || exit 2',
      'sub="${2:-}"',
      'case "$sub" in',
      '  view)',
      '    if [ "${FAKE_RELEASE_EXISTS:-1}" = "0" ] && [ ! -f "${FAKE_REMOTE_DIR}/.created" ]; then exit 1; fi',
      '    case "$*" in',
      '      *"--json assets"*)',
      '        if [ -d "${FAKE_REMOTE_DIR}" ]; then (cd "${FAKE_REMOTE_DIR}" && for f in *; do [ -e "$f" ] && printf "%s\\n" "$f"; done); fi',
      '        exit 0 ;;',
      '      *"--json tagName,url,assets"*)',
      '        printf \'{"tag":"%s","url":"https://example.invalid/release"}\\n\' "${3:-}"',
      '        exit 0 ;;',
      '      *) exit 0 ;;',
      '    esac ;;',
      '  create)',
      '    mkdir -p "${FAKE_REMOTE_DIR}"',
      '    cp "${FAKE_LOCAL_DIST}"/* "${FAKE_REMOTE_DIR}"/',
      '    touch "${FAKE_REMOTE_DIR}/.created"',
      '    exit 0 ;;',
      '  download)',
      '    dir="."',
      '    patterns=()',
      '    shift 2',
      '    while [ $# -gt 0 ]; do',
      '      case "$1" in',
      '        --repo) shift 2 ;;',
      '        --dir) dir="$2"; shift 2 ;;',
      '        -p|--pattern) patterns+=("$2"); shift 2 ;;',
      '        *) shift ;;',
      '      esac',
      '    done',
      '    mkdir -p "$dir"',
      '    for pat in "${patterns[@]}"; do',
      '      if [ -f "${FAKE_REMOTE_DIR}/$pat" ]; then cp "${FAKE_REMOTE_DIR}/$pat" "$dir/$pat"; else exit 1; fi',
      '    done',
      '    exit 0 ;;',
      'esac',
      'exit 2',
    ].join('\n') + '\n', 'utf8');
    chmodSync(fakeGh, 0o755);

    const makeScenario = (name, { exists, tamper, omit }) => {
      const work = mkdtempSync(join(tmpdir(), 'bloodlang-release-' + name + '-'));
      t.after(() => rmSync(work, { recursive: true, force: true }));
      const remote = join(work, 'remote');
      const runnerTemp = join(work, 'runner');
      const log = join(work, 'gh.log');
      mkdirSync(remote, { recursive: true });
      mkdirSync(runnerTemp, { recursive: true });
      const tarball = 'tarball-bytes\n';
      const sbom = '{"schema":1}\n';
      writeRel(work, 'dist/' + TARBALL, tarball);
      writeRel(work, 'dist/' + SBOM, sbom);
      const lines = [
        sha(tarball) + '  ' + TARBALL,
        sha(sbom) + '  ' + SBOM,
      ].sort((a, b) => a.split('  ')[1].localeCompare(b.split('  ')[1]));
      writeRel(work, 'dist/SHA256SUMS', lines.join('\n') + '\n');
      if (exists) {
        writeFileSync(join(remote, TARBALL), tamper === 'tarball' ? 'tampered\n' : tarball);
        writeFileSync(join(remote, SBOM), tamper === 'sbom' ? '{"tampered":true}\n' : sbom);
        if (omit !== SBOM) writeFileSync(join(remote, 'SHA256SUMS'), lines.join('\n') + '\n');
      }
      const res = spawnSync('bash', ['-c', script], {
        cwd: work,
        encoding: 'utf8',
        timeout: 20000,
        env: {
          ...process.env,
          PATH: fakeBin + ':' + process.env.PATH,
          RUNNER_TEMP: runnerTemp,
          TAG,
          TARBALL,
          SBOM,
          REPO: 'enerBydev/blood-Super-Skills',
          GH_TOKEN: 'fake-token',
          FAKE_GH_LOG: log,
          FAKE_REMOTE_DIR: remote,
          FAKE_LOCAL_DIST: join(work, 'dist'),
          FAKE_RELEASE_EXISTS: exists ? '1' : '0',
        },
      });
      return { res, log: existsSync(log) ? readFileSync(log, 'utf8') : '', remote };
    };

    const okExisting = makeScenario('existing-ok', { exists: true });
    assert.equal(okExisting.res.status, 0, okExisting.res.stderr || okExisting.res.stdout);
    assert.match(okExisting.res.stdout, /verified/);
    assert.ok(okExisting.log.includes('release download'), okExisting.log);

    const tampered = makeScenario('tampered', { exists: true, tamper: 'tarball' });
    assert.equal(tampered.res.status, 1, tampered.res.stdout);
    assert.match(tampered.res.stdout + tampered.res.stderr, /differs from freshly generated artifact/);

    const missing = makeScenario('missing', { exists: true, omit: SBOM });
    assert.equal(missing.res.status, 1, missing.res.stdout);
    assert.match(missing.res.stdout + missing.res.stderr, /is missing asset/);

    const created = makeScenario('created', { exists: false });
    assert.equal(created.res.status, 0, created.res.stderr || created.res.stdout);
    assert.ok(created.log.includes('release create'), created.log);
    assert.ok(created.log.includes('release download'), created.log);
    assert.ok(existsSync(join(created.remote, TARBALL)));
  });

  test('publish-npm is manual, dry-run by default and guards real publish behind NPM_TOKEN', () => {
    const text = readWorkflow('publish-npm.yml');
    const triggers = triggerBlock(text);
    assert.ok(triggers.includes('workflow_dispatch:'));
    for (const forbidden of ['push:', 'pull_request:', 'release:', 'schedule:', 'repository_dispatch:']) {
      assert.ok(!triggers.includes(forbidden), 'publish-npm must only be manual; found trigger ' + forbidden);
    }
    assert.match(text, /dry_run:\s*\n\s+description:.*\n\s+required:\s*true\s*\n\s+type:\s*boolean\s*\n\s+default:\s*true/);
    assert.match(text, /^\s+ref:/m);
    assert.match(text, /node-version:\s*['"]24['"]/);
    assert.ok(text.includes('node scripts/check-version.mjs --json'));
    assert.ok(text.includes('git submodule update --init docs/public'));

    const modeJob = jobSection(text, 'mode');
    const dryJob = jobSection(text, 'dry-run');
    const publishJob = jobSection(text, 'publish');
    assert.match(modeJob, /outputs:\s*\n\s+dry_run:/);
    assert.match(dryJob, /if:\s*needs\.mode\.outputs\.dry_run == 'true'/);
    assert.match(publishJob, /if:\s*needs\.mode\.outputs\.dry_run == 'false'/);
    assert.ok(modeJob.includes('runs-on:'), 'mode job missing runs-on');
    assert.ok(!dryJob.includes('id-token'), 'dry-run job must not receive OIDC id-token permission');
    assert.ok(!modeJob.includes('id-token'), 'mode job must not receive OIDC id-token permission');
    assert.ok(!dryJob.includes('secrets.'), 'dry-run job must not reference secrets');
    assert.match(publishJob, /permissions:\s*\n\s+contents:\s*read\s*\n\s+id-token:\s*write/);
    assert.ok(!('id-token' in topPermissions(text)), 'top-level permissions must not grant id-token: write');

    const modeStep = stepSection(text, 'Resolve publish mode (fail closed to dry run)');
    assert.ok(modeStep.includes('DRY_RUN_INPUT:-true'), 'mode resolution must fail closed to dry run');
    assert.match(modeStep, /dry_run=false/);
    assert.match(modeStep, /dry_run=true/);
    const dryStep = stepSection(text, 'Validate package with npm pack --dry-run');
    assert.ok(dryStep.includes('npm pack --dry-run'));
    assert.ok(!dryStep.includes('npm publish'), 'dry-run step must never publish');
    assert.ok(!dryStep.includes('secrets.'), 'dry-run step must not read secrets');
    assert.ok(dryStep.includes('docs/public/README.md'));
    assert.ok(dryStep.includes("'docs/internal/'"));

    const guardStep = stepSection(text, 'Refuse real publish without NPM_TOKEN');
    assert.ok(guardStep.includes('NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}'));
    assert.ok(guardStep.includes('[ -z "${NODE_AUTH_TOKEN:-}" ]'));
    assert.ok(guardStep.includes('NPM_TOKEN secret is not configured'));
    assert.ok(guardStep.includes('exit 1'));

    const publishStep = stepSection(text, 'Publish to npm');
    assert.ok(publishStep.includes('NODE_AUTH_TOKEN: ${{ secrets.NPM_TOKEN }}'));
    assert.ok(publishStep.includes('[ -z "${NODE_AUTH_TOKEN:-}" ]'));
    assert.ok(publishStep.includes('npm publish --provenance --access public'));
    assert.ok(publishStep.includes('//registry.npmjs.org/:_authToken=${NODE_AUTH_TOKEN}'));
    assert.ok(publishStep.includes('NPM_CONFIG_USERCONFIG="$NPMRC"'));
    assert.ok(publishStep.includes('umask 077'));
  });
});

describe('check-version.mjs: real repository and fixtures', () => {
  test('real repository passes with the current VERSION and dynamic tag', () => {
    const version = read('VERSION').trim();
    assert.match(version, /^\d+\.\d+\.\d+$/, 'VERSION must be x.y.z');
    const res = runCheck(['--json']);
    assert.equal(res.status, 0, res.stderr || res.stdout);
    const report = JSON.parse(res.stdout);
    assert.equal(report.ok, true);
    assert.equal(report.version, version);
    assert.deepEqual(report.errors, []);
    assert.equal(report.changelog.hasSection, true);
    assert.equal(report.carriers.VERSION, version);
    assert.equal(report.carriers['package.json'], version);
    assert.equal(report.carriers['.claude-plugin/plugin.json'], version);
    if (report.carriers['knowledge/manifest.json'] !== undefined) {
      assert.equal(report.carriers['knowledge/manifest.json'], version);
    }
    const withTag = runCheck(['--tag', 'v' + version, '--json']);
    assert.equal(withTag.status, 0, withTag.stderr);
    assert.equal(JSON.parse(withTag.stdout).tag, 'v' + version);
    const human = runCheck([]);
    assert.equal(human.status, 0);
    assert.match(human.stdout, new RegExp('version check OK: ' + version.replace(/\./g, '\\.')));
    const wrongTag = runCheck(['--tag', 'v9.9.9', '--json']);
    assert.equal(wrongTag.status, 1);
    assert.match(JSON.parse(wrongTag.stdout).errors.join('\n'), new RegExp('expected v' + version.replace(/\./g, '\\.')));
  });

  test('valid fixture passes with bracketed or bare changelog heading and tag', (t) => {
    const dir = versionFixture(t);
    const res = runCheck(['--root', dir, '--tag', 'v0.1.0', '--json']);
    assert.equal(res.status, 0, res.stderr || res.stdout);
    const report = JSON.parse(res.stdout);
    assert.equal(report.ok, true);
    assert.equal(report.changelog.heading, '## [0.1.0] - 2026-12-31');
    const bare = versionFixture(t, {
      changelog: '# Changelog\n\n## 0.1.0\n\n### Added\n- bare heading\n',
    });
    const bareRes = runCheck(['--root', bare, '--json']);
    assert.equal(bareRes.status, 0, bareRes.stderr || bareRes.stdout);
  });

  test('detects carrier mismatches including optional manifest bundleVersion', (t) => {
    const pkgMismatch = runCheck(['--root', versionFixture(t, { packageVersion: '0.2.0' }), '--json']);
    assert.equal(pkgMismatch.status, 1);
    const pkgReport = JSON.parse(pkgMismatch.stdout);
    assert.equal(pkgReport.ok, false);
    assert.match(pkgReport.errors.join('\n'), /package\.json version "0\.2\.0" != VERSION "0\.1\.0"/);
    const pluginMismatch = runCheck(['--root', versionFixture(t, { pluginVersion: '0.9.9' }), '--json']);
    assert.equal(pluginMismatch.status, 1);
    assert.match(JSON.parse(pluginMismatch.stdout).errors.join('\n'), /\.claude-plugin\/plugin\.json version "0\.9\.9"/);
    const manifestMismatch = runCheck(['--root', versionFixture(t, { withManifest: true, manifestVersion: '0.3.0' }), '--json']);
    assert.equal(manifestMismatch.status, 1);
    assert.match(JSON.parse(manifestMismatch.stdout).errors.join('\n'), /knowledge\/manifest\.json bundleVersion "0\.3\.0"/);
    const manifestOk = runCheck(['--root', versionFixture(t, { withManifest: true }), '--json']);
    assert.equal(manifestOk.status, 0, manifestOk.stdout);
  });

  test('detects missing changelog section, wrong heading and missing files', (t) => {
    const noSection = versionFixture(t, { changelog: '# Changelog\n\n## [Unreleased]\n\n- pending\n' });
    const res = runCheck(['--root', noSection, '--json']);
    assert.equal(res.status, 1);
    assert.match(JSON.parse(res.stdout).errors.join('\n'), /CHANGELOG\.md: missing section for version 0\.1\.0/);
    const prefixOnly = versionFixture(t, { changelog: '# Changelog\n\n## [0.1.00] - 2026-12-31\n\n- nope\n' });
    assert.equal(runCheck(['--root', prefixOnly]).status, 1);
    const missingChangelog = versionFixture(t, { changelog: null });
    assert.equal(runCheck(['--root', missingChangelog]).status, 1);
    assert.match(runCheck(['--root', missingChangelog, '--json']).stdout, /CHANGELOG\.md: missing/);

    const dir = versionFixture(t);
    rmSync(join(dir, 'package.json'));
    rmSync(join(dir, 'VERSION'));
    const missing = runCheck(['--root', dir, '--json']);
    assert.equal(missing.status, 1);
    const errors = JSON.parse(missing.stdout).errors.join('\n');
    assert.match(errors, /VERSION: missing/);
    assert.match(errors, /package\.json: missing/);
  });

  test('changelog validation: empty version section, malformed heading and fenced headings fail', (t) => {
    const emptyMiddle = versionFixture(t, {
      changelog: '# Changelog\n\n## [Unreleased]\n\n- pending\n\n## [0.1.0] - 2026-12-31\n\n## [0.0.9] - 2026-01-01\n\n- old\n',
    });
    const emptyMiddleRes = runCheck(['--root', emptyMiddle, '--json']);
    assert.equal(emptyMiddleRes.status, 1);
    assert.match(JSON.parse(emptyMiddleRes.stdout).errors.join('\n'), /CHANGELOG\.md: section for version 0\.1\.0 is empty/);

    const headingOnly = versionFixture(t, { changelog: '# Changelog\n\n## [Unreleased]\n\n- pending\n\n## [0.1.0] - 2026-12-31\n' });
    assert.equal(runCheck(['--root', headingOnly]).status, 1);
    const subheadingOnly = versionFixture(t, { changelog: '# Changelog\n\n## [Unreleased]\n\n- pending\n\n## [0.1.0] - 2026-12-31\n\n### Added\n' });
    assert.match(runCheck(['--root', subheadingOnly, '--json']).stdout, /section for version 0\.1\.0 is empty/);

    for (const badHeading of [
      '## [0.1.0 - 2026-12-31',
      '## [0.1.0',
      '## [0.1.0] - 2026-12-31 extra text',
      '## [0.1.0] - not-a-date',
    ]) {
      const fixture = versionFixture(t, { changelog: '# Changelog\n\n## [Unreleased]\n\n- pending\n\n' + badHeading + '\n\n- release\n' });
      const badRes = runCheck(['--root', fixture, '--json']);
      assert.equal(badRes.status, 1, badHeading);
      assert.match(JSON.parse(badRes.stdout).errors.join('\n'), /CHANGELOG\.md: missing section for version 0\.1\.0/, badHeading);
    }

    for (const fence of ['\x60\x60\x60', '~~~~']) {
      const fenced = versionFixture(t, {
        changelog: '# Changelog\n\n## [Unreleased]\n\n- pending\n\n' + fence + 'md\n## [0.1.0] - 2026-12-31\n\n- fake inside fence\n' + fence + '\n',
      });
      const fencedRes = runCheck(['--root', fenced, '--json']);
      assert.equal(fencedRes.status, 1, fence);
      assert.match(JSON.parse(fencedRes.stdout).errors.join('\n'), /CHANGELOG\.md: missing section for version 0\.1\.0/, fence);
    }

    const fencedBeforeReal = versionFixture(t, {
      changelog: '# Changelog\n\n## [Unreleased]\n\n- pending\n\n\x60\x60\x60md\n## [0.1.0] - 2026-12-31\n- fake\n\x60\x60\x60\n\n## [0.1.0] - 2026-12-31\n\n- real notes\n',
    });
    const realRes = runCheck(['--root', fencedBeforeReal, '--json']);
    assert.equal(realRes.status, 0, realRes.stderr || realRes.stdout);
    assert.equal(JSON.parse(realRes.stdout).changelog.heading, '## [0.1.0] - 2026-12-31');
  });

  test('changelog validation: empty Unreleased fails, non-empty or absent Unreleased passes', (t) => {
    const emptyUnreleased = versionFixture(t, {
      changelog: '# Changelog\n\n## [Unreleased]\n\n## [0.1.0] - 2026-12-31\n\n- release notes\n',
    });
    for (const args of [['--root', emptyUnreleased], ['--root', emptyUnreleased, '--tag', 'v0.1.0']]) {
      const res = runCheck(args);
      assert.equal(res.status, 1, args.join(' '));
    }
    const emptyJson = runCheck(['--root', emptyUnreleased, '--tag', 'v0.1.0', '--json']);
    assert.match(JSON.parse(emptyJson.stdout).errors.join('\n'), /CHANGELOG\.md: Unreleased section is empty/);

    const headingOnlyUnreleased = versionFixture(t, {
      changelog: '# Changelog\n\n## [Unreleased]\n\n### Added\n\n## [0.1.0] - 2026-12-31\n\n- release notes\n',
    });
    assert.match(runCheck(['--root', headingOnlyUnreleased, '--json']).stdout, /Unreleased section is empty/);
    const bareUnreleased = versionFixture(t, {
      changelog: '# Changelog\n\n## Unreleased\n\n## [0.1.0] - 2026-12-31\n\n- release notes\n',
    });
    assert.match(runCheck(['--root', bareUnreleased, '--json']).stdout, /Unreleased section is empty/);

    const nonEmpty = versionFixture(t, {
      changelog: '# Changelog\n\n## [Unreleased]\n\n- pending work\n\n## [0.1.0] - 2026-12-31\n\n- release notes\n',
    });
    assert.equal(runCheck(['--root', nonEmpty, '--tag', 'v0.1.0', '--json']).status, 0);
    const absent = versionFixture(t, {
      changelog: '# Changelog\n\n## [0.1.0] - 2026-12-31\n\n- release notes\n',
    });
    assert.equal(runCheck(['--root', absent, '--tag', 'v0.1.0', '--json']).status, 0);
    const bareVersion = versionFixture(t, {
      changelog: '# Changelog\n\n## [Unreleased]\n\n- pending\n\n## 0.1.0 - 2026-12-31\n\n- bare version\n',
    });
    assert.equal(runCheck(['--root', bareVersion, '--json']).status, 0);
  });

  test('validates tag format and tag/version equality', (t) => {
    const dir = versionFixture(t);
    const mismatch = runCheck(['--root', dir, '--tag', 'v0.2.0', '--json']);
    assert.equal(mismatch.status, 1);
    const report = JSON.parse(mismatch.stdout);
    assert.equal(report.ok, false);
    assert.match(report.errors.join('\n'), /tag v0\.2\.0 does not match version 0\.1\.0 \(expected v0\.1\.0\)/);
    const malformed = runCheck(['--root', dir, '--tag', '1.2.3']);
    assert.equal(malformed.status, 1);
    assert.match(malformed.stdout, /invalid \(expected vX\.Y\.Z\)/);
    const equalsForm = runCheck(['--root=' + dir, '--tag=v0.1.0']);
    assert.equal(equalsForm.status, 0, equalsForm.stderr || equalsForm.stdout);
    const invalidVersion = versionFixture(t, { version: 'banana' });
    const badVersion = runCheck(['--root', invalidVersion, '--json']);
    assert.equal(badVersion.status, 1);
    assert.match(JSON.parse(badVersion.stdout).errors.join('\n'), /VERSION: invalid version "banana"/);
  });


  test('exports checkVersion, parseArgs, hasChangelogSection and formatReport', (t) => {
    const dir = versionFixture(t);
    const report = checkVersion({ root: dir, tag: 'v0.1.0' });
    assert.equal(report.ok, true);
    assert.equal(report.tag, 'v0.1.0');
    assert.match(formatReport(report), /version check OK: 0\.1\.0/);
    assert.equal(hasChangelogSection('## [0.1.0] - 2026-12-31', '0.1.0'), '## [0.1.0] - 2026-12-31');
    assert.equal(hasChangelogSection('## [0.1.00]', '0.1.0'), null);
    const bad = checkVersion({ root: versionFixture(t, { packageVersion: '0.2.0' }) });
    assert.equal(bad.ok, false);
    assert.match(formatReport(bad), /version check FAILED \(1 error\)/);
    assert.throws(() => checkVersion({ root: '/nonexistent-bloodlang-version-root' }), /root directory not found/);
    const badJson = versionFixture(t);
    writeRel(badJson, 'package.json', '{not json');
    const badJsonReport = checkVersion({ root: badJson });
    assert.equal(badJsonReport.ok, false);
    assert.match(badJsonReport.errors.join('\n'), /package\.json: invalid JSON/);
    const noManifestField = versionFixture(t);
    writeRel(noManifestField, 'knowledge/manifest.json', JSON.stringify({ name: 'fixture' }) + '\n');
    assert.equal(checkVersion({ root: noManifestField }).ok, true);
    const invalidManifestField = versionFixture(t);
    writeRel(invalidManifestField, 'knowledge/manifest.json', JSON.stringify({ bundleVersion: 7 }) + '\n');
    assert.match(checkVersion({ root: invalidManifestField }).errors.join('\n'), /bundleVersion must be a non-empty string/);
    const opts = parseArgs(['--json', '--tag', 'v0.1.0', '--root', dir]);
    assert.equal(opts.json, true);
    assert.equal(opts.tag, 'v0.1.0');
    assert.equal(opts.root, dir);
    assert.match(parseArgs(['--tag']).error, /--tag requires a value/);
    assert.match(parseArgs(['--root=']).error, /--root requires a value/);
  });

  test('usage errors exit 2 and help exits 0', () => {
    const unknown = runCheck(['--bogus']);
    assert.equal(unknown.status, 2);
    assert.match(unknown.stderr, /unknown argument: --bogus/);
    assert.match(unknown.stderr, /Usage: node scripts\/check-version\.mjs/);
    const missingValue = runCheck(['--tag']);
    assert.equal(missingValue.status, 2);
    assert.match(missingValue.stderr, /--tag requires a value/);
    const missingRoot = runCheck(['--root', '/nonexistent-bloodlang-version-root']);
    assert.equal(missingRoot.status, 2);
    assert.match(missingRoot.stderr, /root directory not found/);
    const help = runCheck(['--help']);
    assert.equal(help.status, 0);
    assert.match(help.stdout, /Usage: node scripts\/check-version\.mjs/);
  });
});