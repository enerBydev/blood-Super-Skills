import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { P } from '../tools/lib.mjs';
import {
  BOT_AUTHORS,
  CONVENTIONAL_TYPES,
  ISSUE_LINK_RE,
  POLICY_CHANGE_LABEL,
  PROTECTED_WORKFLOW_PATH,
  evaluatePullRequest,
  evaluateWorkflowGuard,
  hasIssueLink,
  isBotAuthor,
  normalizeLabels,
  parseArgs,
  run,
  stripCodeForIssueLink,
  validateTitle,
  validateTopology,
} from '../scripts/check-pr-policy.mjs';

const root = P.root;
const script = join(root, 'scripts', 'check-pr-policy.mjs');

function event({ title, body = '', base, head, author = 'human-contributor', labels = [] }) {
  return JSON.stringify({
    action: 'opened',
    pull_request: {
      number: 42,
      title,
      body,
      base: { ref: base },
      head: { ref: head },
      user: { login: author },
      labels: labels.map((name) => ({ name })),
    },
  });
}

function runCli(args, env = {}) {
  const childEnv = { ...process.env, ...env };
  if (!Object.hasOwn(env, 'GITHUB_EVENT_PATH')) delete childEnv.GITHUB_EVENT_PATH;
  return spawnSync(process.execPath, [script, ...args], {
    cwd: root,
    env: childEnv,
    encoding: 'utf8',
    timeout: 30000,
  });
}

function withFixture(t, content, name = 'event.json') {
  const dir = mkdtempSync(join(tmpdir(), 'bloodlang-pr-policy-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const file = join(dir, name);
  writeFileSync(file, content, 'utf8');
  return file;
}

function writeEvent(t, payload) {
  return withFixture(t, payload);
}

describe('pr-policy: valid PR fixtures accepted via CLI', () => {
  test('human issue branch -> develop with Closes/Fixes/Refs issue link', (t) => {
    const cases = [
      event({ title: 'feat(ci): add integral CI policy', body: 'Closes #10', base: 'develop', head: 'issue-10-ci-branch-policy' }),
      event({ title: 'fix(policy): reject non-conventional titles', body: 'Fixes #10\n\nDetails.', base: 'develop', head: 'issue-12-policy-fix' }),
      event({ title: 'docs(policy): document branch topology', body: 'Refs #10', base: 'develop', head: 'docs/branch-topology' }),
      event({ title: 'ci(scope)!: adjust workflow permissions', body: 'closes #10', base: 'develop', head: 'issue-13-ci' }),
    ];
    for (const payload of cases) {
      const res = runCli(['--event', writeEvent(t, payload)]);
      assert.equal(res.status, 0, res.stdout + res.stderr);
      assert.equal(res.stderr, '');
      assert.match(res.stdout, /PR policy accepted/);
    }
  });

  test('blood-sync -> develop from github-actions[bot] may omit issue link', (t) => {
    const payload = event({
      title: 'chore(blood-sync): v0.0.29 knowledge refresh',
      body: 'Automated knowledge sync.',
      base: 'develop',
      head: 'blood-sync/v0.0.29-20261231-2343',
      author: 'github-actions[bot]',
    });
    const res = runCli(['--event', writeEvent(t, payload)]);
    assert.equal(res.status, 0, res.stdout + res.stderr);
    assert.match(res.stdout, /bot author; issue link optional/);
  });

  test('dependabot PR to develop may omit issue link', (t) => {
    const payload = event({
      title: 'ci(deps): bump actions/checkout from 7.0.0 to 7.0.1',
      body: '',
      base: 'develop',
      head: 'dependabot/github_actions/actions/checkout-7.0.1',
      author: 'dependabot[bot]',
    });
    const res = runCli(['--event', writeEvent(t, payload)]);
    assert.equal(res.status, 0, res.stdout + res.stderr);
  });

  test('release PRs develop/staging/hotfix -> main', (t) => {
    const cases = [
      event({ title: 'chore(release): prepare v0.2.0', body: 'Refs #12', base: 'main', head: 'develop' }),
      event({ title: 'chore(release): promote staging', body: 'Fixes #12', base: 'main', head: 'staging' }),
      event({ title: 'fix(security): patch scanner bypass', body: 'Fixes #7', base: 'main', head: 'hotfix/scanner-bypass' }),
    ];
    for (const payload of cases) {
      const res = runCli(['--event', writeEvent(t, payload)]);
      assert.equal(res.status, 0, payload + '\n' + res.stdout + res.stderr);
    }
  });

  test('sync/main-to-develop-* -> develop accepted; optional docs/* accepted', (t) => {
    const syncPayload = event({
      title: 'chore(sync): back-merge main into develop',
      body: '',
      base: 'develop',
      head: 'sync/main-to-develop-0568554abcdef',
      author: 'github-actions[bot]',
    });
    let res = runCli(['--event', writeEvent(t, syncPayload)]);
    assert.equal(res.status, 0, res.stdout + res.stderr);
    const docsPayload = event({
      title: 'docs(guides): fix offline install wording',
      body: 'Refs #10',
      base: 'develop',
      head: 'docs/offline-install',
    });
    res = runCli(['--event', writeEvent(t, docsPayload)]);
    assert.equal(res.status, 0, res.stdout + res.stderr);
  });
});

describe('pr-policy: symlinked script path', () => {
  test('main guard detects the script through a symlinked directory/file path', (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'bloodlang-pr-policy-symlink-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const realDir = join(dir, 'real');
    mkdirSync(join(realDir, 'scripts'), { recursive: true });
    symlinkSync(script, join(realDir, 'scripts', 'check-pr-policy.mjs'));
    const linkDir = join(dir, 'link');
    symlinkSync(realDir, linkDir, 'dir');
    const linkedScript = join(linkDir, 'scripts', 'check-pr-policy.mjs');
    const baseEnv = {
      ...process.env,
      PR_TITLE: 'feat: x',
      PR_BODY: 'Closes #26',
      BASE_REF: 'develop',
      HEAD_REF: 'issue-26-x',
      PR_AUTHOR: 'human',
    };
    delete baseEnv.GITHUB_EVENT_PATH;
    const valid = spawnSync(process.execPath, [linkedScript], {
      cwd: root,
      env: baseEnv,
      encoding: 'utf8',
      timeout: 30000,
    });
    assert.equal(valid.status, 0, valid.stdout + valid.stderr);
    assert.match(valid.stdout, /PR policy accepted/);
    const invalid = spawnSync(process.execPath, [linkedScript], {
      cwd: root,
      env: { ...baseEnv, PR_TITLE: 'Update policy' },
      encoding: 'utf8',
      timeout: 30000,
    });
    assert.equal(invalid.status, 1, invalid.stdout + invalid.stderr);
    assert.match(invalid.stderr, /PR policy rejected/);
  });
});

describe('pr-policy: rejected fixtures', () => {
  test('rejects non-conventional titles', (t) => {
    const titles = [
      'Update CI policy',
      'feat add policy',
      'Feat(ci): uppercase type',
      'style: reformat files',
      'feat:no space after colon',
      'feat(): empty scope',
      'chore(scope) missing bang',
      '',
    ];
    for (const title of titles) {
      const res = runCli(['--event', writeEvent(t, event({
        title, body: 'Closes #10', base: 'develop', head: 'issue-10-ci-branch-policy',
      }))]);
      assert.equal(res.status, 1, title + '\n' + res.stdout + res.stderr);
      assert.match(res.stderr, /PR policy rejected/);
      assert.match(res.stderr, /title/);
    }
  });

  test('rejects missing issue link for human PRs', (t) => {
    const fenced = ['```', 'Closes #12', '```'].join('\n');
    const tildeFenced = ['~~~', 'Fixes #3', '~~~'].join('\n');
    for (const body of [
      '', 'No issue here.', 'Closes #', 'Fixes nothing', 'Refs #abc', null,
      fenced, tildeFenced, '`Closes #12`', 'See `Refs #12` in code.',
      '    Closes #12', '\tFixes #12', '<!-- Closes #12 -->', '<!--\nCloses #12\n-->',
      'Closes #0', 'Closes #12-1', 'Closes #01', 'Fixes #12a',
    ]) {
      const res = runCli(['--event', writeEvent(t, event({
        title: 'feat(ci): add policy', body, base: 'develop', head: 'issue-10-ci-branch-policy',
      }))]);
      assert.equal(res.status, 1, String(body) + '\n' + res.stdout + res.stderr);
      assert.match(res.stderr, /issue/);
    }
  });

  test('bot authors still must pass title and topology rules', (t) => {
    const res = runCli(['--event', writeEvent(t, event({
      title: 'chore(sync): back-merge main into develop',
      body: '',
      base: 'main',
      head: 'issue-10-ci-branch-policy',
      author: 'github-actions[bot]',
    }))]);
    assert.equal(res.status, 1, res.stdout + res.stderr);
    assert.match(res.stderr, /main accepts only/);
    assert.doesNotMatch(res.stderr, /body must reference an issue/);
  });

  test('non-allowlisted bot without issue link is treated as human and rejected', (t) => {
    const res = runCli(['--event', writeEvent(t, event({
      title: 'ci(deps): bump dependency',
      body: '',
      base: 'develop',
      head: 'dependabot/npm/foo-1.0.0',
      author: 'renovate[bot]',
    }))]);
    assert.equal(res.status, 1, res.stdout + res.stderr);
    assert.match(res.stderr, /issue/);
  });

  test('rejects invalid branch topology', (t) => {
    const cases = [
      { base: 'main', head: 'issue-10-ci-branch-policy', why: /main accepts only/ },
      { base: 'main', head: 'feature/ci-policy', why: /main accepts only/ },
      { base: 'main', head: 'sync/main-to-develop-abc123', why: /main accepts only/ },
      { base: 'main', head: 'fix/typo', why: /main accepts only/ },
      { base: 'main', head: 'release/v0.2.1', why: /main accepts only/ },
      { base: 'staging', head: 'issue-10-ci-branch-policy', why: /staging/ },
      { base: 'staging', head: 'feature/ci-policy', why: /staging/ },
      { base: 'staging', head: 'develop', why: /staging/ },
      { base: 'develop', head: 'main', why: /develop accepts only/ },
      { base: 'develop', head: 'develop', why: /develop accepts only/ },
      { base: 'develop', head: 'feature/ci-policy', why: /develop accepts only/ },
      { base: 'release/v0.2.0', head: 'issue-10-ci-branch-policy', why: /unsupported PR base/ },
    ];
    for (const c of cases) {
      const res = runCli(['--event', writeEvent(t, event({
        title: 'feat(ci): add policy', body: 'Closes #10', base: c.base, head: c.head,
      }))]);
      assert.equal(res.status, 1, c.head + ' -> ' + c.base + '\n' + res.stdout + res.stderr);
      assert.match(res.stderr, c.why);
    }
  });
});

describe('pr-policy: input handling, env overrides and direct API', () => {
  test('env overrides work without an event file', () => {
    const res = runCli([], {
      PR_TITLE: 'feat(ci): env override title',
      PR_BODY: 'Closes #10',
      BASE_REF: 'develop',
      HEAD_REF: 'issue-10-ci-branch-policy',
      PR_AUTHOR: 'human-contributor',
    });
    assert.equal(res.status, 0, res.stdout + res.stderr);
    const rejected = runCli([], {
      PR_TITLE: 'bad title',
      PR_BODY: 'Closes #10',
      BASE_REF: 'develop',
      HEAD_REF: 'issue-10-ci-branch-policy',
      PR_AUTHOR: 'human-contributor',
    });
    assert.equal(rejected.status, 1, rejected.stdout + rejected.stderr);
  });

  test('env overrides take precedence over event payload', (t) => {
    const payload = event({ title: 'bad title', body: '', base: 'main', head: 'feature/x' });
    const file = writeEvent(t, payload);
    const res = runCli(['--event', file], {
      PR_TITLE: 'feat(ci): override bad event title',
      PR_BODY: 'Closes #10',
      BASE_REF: 'develop',
      HEAD_REF: 'issue-10-ci-branch-policy',
    });
    assert.equal(res.status, 0, res.stdout + res.stderr);
  });

  test('GITHUB_EVENT_PATH is read when --event is not passed', (t) => {
    const file = writeEvent(t, event({
      title: 'feat(ci): event path', body: 'Closes #10', base: 'develop', head: 'issue-10-ci-branch-policy',
    }));
    const res = runCli([], { GITHUB_EVENT_PATH: file });
    assert.equal(res.status, 0, res.stdout + res.stderr);
    assert.match(res.stdout, /PR policy accepted/);
  });

  test('usage and input errors exit 2 with clear messages', (t) => {
    assert.equal(runCli(['--help']).status, 0);
    assert.equal(runCli(['--bogus']).status, 2);
    assert.equal(runCli(['--event']).status, 2);
    assert.equal(runCli(['--event=']).status, 2);
    const missing = runCli(['--event', join(root, 'tests', 'fixtures', 'does-not-exist-event.json')]);
    assert.equal(missing.status, 2);
    assert.match(missing.stderr, /cannot read event file/);
    const invalid = runCli(['--event', withFixture(t, '{not json')]);
    assert.equal(invalid.status, 2);
    assert.match(invalid.stderr, /not valid JSON/);
    const array = runCli(['--event', withFixture(t, '[]')]);
    assert.equal(array.status, 2);
    assert.match(array.stderr, /JSON object/);
    const noBase = runCli(['--event', withFixture(t, JSON.stringify({ pull_request: { title: 'feat: x', body: 'Closes #1', head: { ref: 'issue-1-x' } } }))]);
    assert.equal(noBase.status, 2);
    assert.match(noBase.stderr, /missing base\/head ref/);
    const noInput = runCli([]);
    assert.equal(noInput.status, 2);
    assert.match(noInput.stderr, /no event payload/);
  });

  test('direct API validates titles, issue links, bots, topology and run()', (t) => {
    assert.deepEqual(CONVENTIONAL_TYPES, ['feat', 'fix', 'docs', 'test', 'ci', 'chore', 'refactor', 'build', 'perf', 'revert']);
    assert.deepEqual([...BOT_AUTHORS].sort(), ['dependabot[bot]', 'github-actions[bot]']);
    assert.equal(validateTitle('feat: x'), null);
    assert.equal(validateTitle('fix(scope)!: x'), null);
    assert.equal(validateTitle('build(a/b.c): x'), null);
    assert.match(validateTitle(''), /missing or empty/);
    assert.match(validateTitle('chore: x\nsecond line'), /single line/);
    assert.match(validateTitle('style: x'), /Conventional Commits/);
    for (const body of ['Closes #1', 'Fixes #2', 'Refs #3', 'closed #4', 'fixed #5', 'resolved #6', 'Resolves #7', 'ref #8', 'Closes #12.', 'Fixes #12)', 'Refs #12,' , 'Closes #12\n\nbody']) {
      assert.equal(hasIssueLink(body), true, body);
    }
    for (const body of [
      '', null, undefined, 'Closes #', 'Closes 12', 'Refs#1', 'Fixes #x', 'Closes #0', 'Closes #00',
      'Closes #01', 'Closes #12-1', 'Closes #12a', 'Closes #12_1', 'Fixes #12-9',
      ['```', 'Closes #12', '```'].join('\n'),
      ['~~~sh', 'Refs #12', '~~~'].join('\n'),
      ['text', '```', 'Fixes #12', '```', 'more'].join('\n'),
      '`Closes #12`', 'Use `Refs #12` here', 'Clo`xx`ses #12',
      '>     Closes #12', '>    Closes #12', '> >     Fixes #12', '>\tRefs #12',
    ]) {
      assert.equal(hasIssueLink(body), false, String(body));
    }
    assert.equal(hasIssueLink(['text', '```', 'Closes #12', '```', '', 'Closes #13'].join('\n')), true);
    assert.equal(hasIssueLink('Closes `#12`'), false);
    assert.equal(stripCodeForIssueLink('a `Closes #12` b'), 'a   b');
    assert.equal(stripCodeForIssueLink(['before', '```', 'Closes #12', '```', 'after'].join('\n')), 'before\nafter');
    for (const body of [
      '    Closes #12', '\tCloses #12', ['text', '    Closes #12', 'more'].join('\n'),
      '<!-- Closes #12 -->', ['<!--', 'Fixes #12', '-->', 'prose'].join('\n'),
      '<!-- Closes #12', ['prose', '<!--', 'Fixes #12', 'more prose'].join('\n'),
      ['>     Closes #12', '>    Fixes #12', '> >     Refs #12'].join('\n'),
    ]) {
      assert.equal(hasIssueLink(body), false, 'code/comment body must not count: ' + JSON.stringify(body));
    }
    for (const body of [
      ['    Closes #1', '', 'Closes #12'].join('\n'),
      ['<!-- note -->', 'Closes #12'].join('\n'),
      ['>     Closes #12', '', 'Closes #13'].join('\n'),
      'See `Closes #12` and Closes #13',
      '\\`Closes #12\\`',
      'Use \\`not code\\` then Closes #12',
    ]) {
      assert.equal(hasIssueLink(body), true, 'prose link must count: ' + JSON.stringify(body));
    }
    assert.equal(hasIssueLink('\\`Closes #12\\`'), true);
    assert.equal(stripCodeForIssueLink(['prose', '    Closes #12', 'Closes #13'].join('\n')), 'prose\nCloses #13');
    assert.equal(stripCodeForIssueLink(['prose', '<!-- Closes #12 -->', 'Closes #13'].join('\n')), 'prose\n' + ' '.repeat('<!-- Closes #12 -->'.length) + '\nCloses #13');
    assert.equal(stripCodeForIssueLink(['>     Closes #12', 'Closes #13'].join('\n')), 'Closes #13');
    assert.equal(stripCodeForIssueLink('prose <!-- Closes #12').includes('Closes'), false);
    assert.equal(hasIssueLink('Closes #12 <!--'), true);
    assert.equal(isBotAuthor('github-actions[bot]'), true);
    assert.equal(isBotAuthor('dependabot[bot]'), true);
    assert.equal(isBotAuthor('renovate[bot]'), false);
    assert.equal(isBotAuthor(null), false);
    assert.deepEqual(validateTopology('develop', 'issue-1-x'), []);
    assert.deepEqual(validateTopology('main', 'develop'), []);
    assert.deepEqual(validateTopology('main', 'staging'), []);
    assert.deepEqual(validateTopology('main', 'hotfix/v0.2.1'), []);
    assert.match(validateTopology('main', 'release/v0.2.0').join('\n'), /main accepts only develop, staging, hotfix\/\*/);
    assert.deepEqual(validateTopology('', 'x'), ['base and head branch names are required']);
    assert.match(validateTopology('staging', 'issue-1-x').join('\n'), /temporary branch/);
    assert.equal(ISSUE_LINK_RE.test('Closes #10'), true);

    const ok = evaluatePullRequest({ title: 'feat: x', body: 'Closes #1', base: 'develop', head: 'issue-1-x', author: 'a' });
    assert.equal(ok.ok, true);
    assert.deepEqual(ok.errors, []);
    const bad = evaluatePullRequest({ title: 'nope', body: 'none', base: 'main', head: 'issue-1-x', author: 'a' });
    assert.equal(bad.ok, false);
    assert.ok(bad.errors.length >= 3);

    const parsed = parseArgs(['--help']);
    assert.equal(parsed.help, true);
    assert.equal(parseArgs(['--workflow-guard']).workflowGuard, true);
    assert.match(parseArgs(['--event', 'x.json']).event, /x\.json$/);
    assert.match(parseArgs(['--event=x.json']).event, /x\.json$/);
    assert.match(parseArgs(['--event']).error, /requires a file path/);
    assert.match(parseArgs(['--nope']).error, /unknown argument/);

    assert.equal(POLICY_CHANGE_LABEL, 'policy-change');
    assert.equal(PROTECTED_WORKFLOW_PATH, '.github/workflows/pr-policy.yml');
    assert.deepEqual(normalizeLabels(['a', { name: 'b' }, { name: ' ' }, null, 7]), ['a', 'b']);
    assert.deepEqual(normalizeLabels('nope'), []);
    const guardOk = evaluateWorkflowGuard({ baseHasWorkflow: true, workflowChanged: false, labels: [] });
    assert.equal(guardOk.ok, true);
    assert.equal(guardOk.bootstrap, false);
    const guardBlocked = evaluateWorkflowGuard({ baseHasWorkflow: true, workflowChanged: true, labels: [] });
    assert.equal(guardBlocked.ok, false);
    assert.match(guardBlocked.errors.join('\n'), /policy-change/);
    assert.match(guardBlocked.errors.join('\n'), /pr-policy\.yml/);
    const guardLabeled = evaluateWorkflowGuard({ baseHasWorkflow: true, workflowChanged: true, labels: [{ name: 'policy-change' }] });
    assert.equal(guardLabeled.ok, true);
    assert.deepEqual(guardLabeled.errors, []);
    const guardBootstrap = evaluateWorkflowGuard({ baseHasWorkflow: false, workflowChanged: true, labels: [] });
    assert.equal(guardBootstrap.ok, true);
    assert.equal(guardBootstrap.bootstrap, true);
    assert.match(guardBootstrap.warnings.join('\n'), /bootstrap/);
    assert.match(guardBootstrap.warnings.join('\n'), /does not contain/);

    const out = [];
    const err = [];
    const io = { out: (s) => out.push(s), err: (s) => err.push(s) };
    assert.equal(run(['--help'], {}, io), 0);
    assert.match(out.join(''), /Usage:/);
    assert.equal(run(['--bogus'], {}, io), 2);
    assert.match(err.join(''), /unknown argument/);
    assert.equal(run([], {}, io), 2);
    assert.match(err.join(''), /no event payload/);
    assert.equal(run([], {
      PR_TITLE: 'feat(ci): direct run',
      PR_BODY: 'Closes #10',
      BASE_REF: 'develop',
      HEAD_REF: 'issue-10-ci-branch-policy',
      PR_AUTHOR: 'human-contributor',
    }, io), 0);
    assert.match(out.join(''), /PR policy accepted/);
    const file = withFixture(t, event({ title: 'bad', body: '', base: 'main', head: 'feature/x' }));
    assert.equal(run(['--event', file], {}, io), 1);
    assert.match(err.join(''), /PR policy rejected/);
    const missing = join(root, 'tests', 'fixtures', 'missing-event-xyz.json');
    assert.equal(run(['--event', missing], {}, io), 2);
    assert.equal(run(['--event', withFixture(t, '{bad')], {}, io), 2);
    assert.equal(run(['--event', withFixture(t, JSON.stringify({ pull_request: { title: 'feat: x', body: 'Closes #1' } }))], {}, io), 2);
    assert.equal(run(['--workflow-guard'], {}, io), 2);
    assert.equal(run(['--workflow-guard'], { WORKFLOW_BASE_HAS: '1', WORKFLOW_CHANGED: '1', PR_LABELS: '' }, io), 1);
    assert.match(err.join(''), /workflow guard rejected/);
    assert.equal(run(['--workflow-guard'], { WORKFLOW_BASE_HAS: '1', WORKFLOW_CHANGED: '1', PR_LABELS: 'policy-change' }, io), 0);
    assert.match(out.join(''), /Workflow guard accepted/);
    assert.equal(run(['--workflow-guard'], { WORKFLOW_BASE_HAS: '0', WORKFLOW_CHANGED: '1' }, io), 0);
    assert.match(err.join(''), /WARNING: bootstrap/);
  });
});

describe('pr-policy: workflow tampering guard fixtures', () => {
  test('blocks policy workflow changes without policy-change label', (t) => {
    const file = writeEvent(t, event({ title: 'feat(ci): add policy', body: 'Closes #10', base: 'develop', head: 'issue-10-ci', labels: [] }));
    const res = runCli(['--event', file, '--workflow-guard'], { WORKFLOW_BASE_HAS: '1', WORKFLOW_CHANGED: '1', PR_LABELS: '' });
    assert.equal(res.status, 1, res.stdout + res.stderr);
    assert.match(res.stderr, /workflow guard rejected/);
    assert.match(res.stderr, /policy-change/);
    assert.match(res.stderr, /pr-policy\.yml/);
  });

  test('accepts policy-change label from PR_LABELS env or event labels', (t) => {
    const unlabeled = writeEvent(t, event({ title: 'feat(ci): add policy', body: 'Closes #10', base: 'develop', head: 'issue-10-ci', labels: [] }));
    let res = runCli(['--event', unlabeled, '--workflow-guard'], { WORKFLOW_BASE_HAS: '1', WORKFLOW_CHANGED: '1', PR_LABELS: 'policy-change' });
    assert.equal(res.status, 0, res.stdout + res.stderr);
    assert.match(res.stdout, /Workflow guard accepted/);
    const labeled = writeEvent(t, event({ title: 'feat(ci): add policy', body: 'Closes #10', base: 'develop', head: 'issue-10-ci', labels: ['policy-change'] }));
    res = runCli(['--event', labeled, '--workflow-guard'], { WORKFLOW_BASE_HAS: '1', WORKFLOW_CHANGED: '1' });
    assert.equal(res.status, 0, res.stdout + res.stderr);
    res = runCli(['--event', unlabeled, '--workflow-guard'], { WORKFLOW_BASE_HAS: '1', WORKFLOW_CHANGED: '0' });
    assert.equal(res.status, 0, res.stdout + res.stderr);
  });

  test('allows bootstrap when base lacks pr-policy workflow with warning', (t) => {
    const file = writeEvent(t, event({ title: 'chore(release): promote develop', body: 'Closes #10', base: 'main', head: 'develop', labels: [] }));
    const res = runCli(['--event', file, '--workflow-guard'], { WORKFLOW_BASE_HAS: '0', WORKFLOW_CHANGED: '1', PR_LABELS: '' });
    assert.equal(res.status, 0, res.stdout + res.stderr);
    assert.match(res.stderr, /WARNING: bootstrap/);
    assert.match(res.stdout, /bootstrap mode/);
  });

  test('guard flags are required and input errors exit 2', () => {
    let res = runCli(['--workflow-guard'], {});
    assert.equal(res.status, 2);
    assert.match(res.stderr, /WORKFLOW_BASE_HAS=0\|1/);
    res = runCli(['--workflow-guard'], { WORKFLOW_BASE_HAS: 'maybe', WORKFLOW_CHANGED: '1' });
    assert.equal(res.status, 2);
  });
});
