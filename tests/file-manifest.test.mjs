import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { P } from '../tools/lib.mjs';
import {
  auditFiles, parseManifest, parseArgs, lsTracked, AUDIT_KIND, USAGE,
} from '../scripts/audit-files.mjs';

const root = P.root;
const script = join(root, 'scripts', 'audit-files.mjs');

const EXCLUSION_LINE = 'Excluded from this manifest: `knowledge/upstream/**` — those upstream snapshot files are inventoried by `shared/source-lock.json` and verified by `node tools/cli.mjs verify`.';

function writeRel(dir, rel, content) {
  const abs = join(dir, rel);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, content);
}

function git(dir, args) {
  const res = spawnSync('git', ['-C', dir, ...args], {
    encoding: 'utf8',
    env: { ...process.env, GIT_CONFIG_NOSYSTEM: '1' },
  });
  assert.equal(res.status, 0, `git ${args.join(' ')} failed: ${res.stderr}`);
  return res;
}

function row(path, purpose = 'Repository file with a specific purpose in the fixture', verification = 'node --test tests/fixture.test.mjs') {
  return `| \`${path}\` | ${purpose} | \`${verification}\` |`;
}

function buildManifest(rows, { exclusionLine = EXCLUSION_LINE, header = '| Path | Purpose | Verification |', separator = '| --- | --- | --- |', extra = '' } = {}) {
  return [
    '# File Manifest',
    '',
    'Scope: every tracked file in the main repository.',
    exclusionLine,
    extra,
    '',
    header,
    separator,
    ...rows,
    '',
  ].join('\n');
}

function makeGitFixture(t, {
  files = {
    'README.md': '# Fixture\n',
    'src/a.mjs': 'export const a = 1;\n',
    'knowledge/upstream/demo/x.md': '# upstream\n',
  },
  rows = null,
  manifest = null,
  commit = true,
} = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'bloodlang-manifest-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  git(dir, ['init', '-q']);
  for (const [rel, content] of Object.entries(files)) writeRel(dir, rel, content);
  const defaultRows = rows ?? [
    row('FILE-MANIFEST.md', 'Auditable manifest table for every tracked main-repo file'),
    row('README.md', 'Fixture repository readme documenting the sample project'),
    row('src/a.mjs', 'Fixture source module exporting the constant a for tests'),
  ];
  writeRel(dir, 'FILE-MANIFEST.md', manifest ?? buildManifest(defaultRows));
  git(dir, ['add', '-A']);
  if (commit) git(dir, ['-c', 'user.email=test@example.com', '-c', 'user.name=Test', 'commit', '-qm', 'init']);
  return dir;
}

function runScript(args) {
  return spawnSync(process.execPath, [script, ...args], {
    cwd: root,
    encoding: 'utf8',
    timeout: 60000,
  });
}

describe('file manifest: fixture git repository', () => {
  test('fixture passes with upstream excluded and explicit documentation', (t) => {
    const dir = makeGitFixture(t);
    const report = auditFiles({ root: dir });
    assert.equal(report.kind, AUDIT_KIND);
    assert.equal(report.ok, true, JSON.stringify(report.errors));
    assert.equal(report.tracked, 4);
    assert.equal(report.excluded, 1);
    assert.equal(report.expected, 3);
    assert.equal(report.entries, 3);
    assert.deepEqual(report.errors, []);
    const tracked = lsTracked(dir);
    assert.equal(tracked.error, undefined);
    assert.deepEqual(tracked.files, ['FILE-MANIFEST.md', 'README.md', 'knowledge/upstream/demo/x.md', 'src/a.mjs']);
  });

  test('gitlink entries without initialized directories are valid tracked entries', (t) => {
    const dir = makeGitFixture(t, {
      rows: [
        row('FILE-MANIFEST.md', 'Auditable manifest table for every tracked main-repo file'),
        row('README.md', 'Fixture repository readme documenting the sample project'),
        row('src/a.mjs', 'Fixture source module exporting the constant a for tests'),
        row('docs/public', 'Git submodule gitlink entry for public docs without a directory', 'node --test tests/docs-audit.test.mjs'),
      ],
    });
    git(dir, ['update-index', '--add', '--cacheinfo', `160000,${'a'.repeat(40)},docs/public`]);
    const report = auditFiles({ root: dir });
    assert.equal(report.ok, true, JSON.stringify(report.errors));
    assert.equal(report.expected, 4);
    assert.equal(report.entries, 4);
  });

  test('fails when a tracked file has no manifest entry', (t) => {
    const dir = makeGitFixture(t);
    writeRel(dir, 'docs/new.md', '# new\n');
    git(dir, ['add', 'docs/new.md']);
    const report = auditFiles({ root: dir });
    assert.equal(report.ok, false);
    assert.ok(report.errors.includes('missing manifest entry: docs/new.md'), JSON.stringify(report.errors));
  });

  test('fails on ghost, duplicate and missing-on-disk entries', (t) => {
    const rows = [
      row('FILE-MANIFEST.md', 'Auditable manifest table for every tracked main-repo file'),
      row('README.md', 'Fixture repository readme documenting the sample project'),
      row('src/a.mjs', 'Fixture source module exporting the constant a for tests'),
      row('ghost.txt', 'Ghost entry that does not exist in the git index at all'),
    ];
    const ghostDir = makeGitFixture(t, { rows });
    const ghost = auditFiles({ root: ghostDir });
    assert.equal(ghost.ok, false);
    assert.match(ghost.errors.join('\n'), /ghost manifest entry \(not tracked\): ghost\.txt/);

    const dupRows = [
      row('FILE-MANIFEST.md', 'Auditable manifest table for every tracked main-repo file'),
      row('README.md', 'Fixture repository readme documenting the sample project'),
      row('README.md', 'Duplicate fixture readme row used to test duplicate detection'),
      row('src/a.mjs', 'Fixture source module exporting the constant a for tests'),
    ];
    const dupDir = makeGitFixture(t, { rows: dupRows });
    const dup = auditFiles({ root: dupDir });
    assert.equal(dup.ok, false);
    assert.match(dup.errors.join('\n'), /duplicate manifest entry: README\.md/);

    const deletedDir = makeGitFixture(t);
    rmSync(join(deletedDir, 'README.md'));
    const deleted = auditFiles({ root: deletedDir });
    assert.equal(deleted.ok, false);
    assert.match(deleted.errors.join('\n'), /manifest entry missing on disk: README\.md/);
  });

  test('fails on placeholder, generic, short or non-runnable rows and invalid paths', (t) => {
    const placeholder = makeGitFixture(t, {
      rows: [
        row('FILE-MANIFEST.md', 'Auditable manifest table for every tracked main-repo file'),
        row('README.md', 'TODO fill this in later when someone has time'),
        row('src/a.mjs', 'Fixture source module exporting the constant a for tests'),
      ],
    });
    const placeholderReport = auditFiles({ root: placeholder });
    assert.equal(placeholderReport.ok, false);
    assert.match(placeholderReport.errors.join('\n'), /placeholder marker in manifest row for README\.md/);

    const generic = makeGitFixture(t, {
      rows: [
        row('FILE-MANIFEST.md', 'Auditable manifest table for every tracked main-repo file'),
        row('README.md', 'file', 'node --test tests/fixture.test.mjs'),
        row('src/a.mjs', 'Fixture source module exporting the constant a for tests', 'TBD'),
      ],
    });
    const genericReport = auditFiles({ root: generic });
    assert.equal(genericReport.ok, false);
    assert.match(genericReport.errors.join('\n'), /generic or empty purpose for README\.md/);
    assert.match(genericReport.errors.join('\n'), /placeholder marker in manifest row for src\/a\.mjs/);
    assert.match(genericReport.errors.join('\n'), /missing or non-runnable verification for src\/a\.mjs/);

    const badVerify = makeGitFixture(t, {
      rows: [
        row('FILE-MANIFEST.md', 'Auditable manifest table for every tracked main-repo file'),
        row('README.md', 'Fixture repository readme documenting the sample project', 'just trust me'),
        row('src/a.mjs', 'Fixture source module exporting the constant a for tests'),
      ],
    });
    assert.match(auditFiles({ root: badVerify }).errors.join('\n'), /missing or non-runnable verification for README\.md/);

    const badPath = makeGitFixture(t, {
      rows: [
        row('FILE-MANIFEST.md', 'Auditable manifest table for every tracked main-repo file'),
        row('README.md', 'Fixture repository readme documenting the sample project'),
        row('src/a.mjs', 'Fixture source module exporting the constant a for tests'),
        row('../outside', 'Escaping path row that must never be accepted by audit script'),
      ],
    });
    const badPathReport = auditFiles({ root: badPath });
    assert.equal(badPathReport.ok, false);
    assert.match(badPathReport.errors.join('\n'), /invalid path \.\.\/outside/);
  });

  test('requires explicit exclusion documentation and rejects listed upstream paths', (t) => {
    const undoc = makeGitFixture(t, {
      manifest: buildManifest([
        row('FILE-MANIFEST.md', 'Auditable manifest table for every tracked main-repo file'),
        row('README.md', 'Fixture repository readme documenting the sample project'),
        row('src/a.mjs', 'Fixture source module exporting the constant a for tests'),
      ], { exclusionLine: 'Nothing is excluded from this fixture manifest at all.' }),
    });
    const result = auditFiles({ root: undoc });
    assert.equal(result.ok, false);
    assert.match(result.errors.join('\n'), /knowledge\/upstream\/\*\*/);
    assert.match(result.errors.join('\n'), /shared\/source-lock\.json/);

    const listed = makeGitFixture(t, {
      rows: [
        row('FILE-MANIFEST.md', 'Auditable manifest table for every tracked main-repo file'),
        row('README.md', 'Fixture repository readme documenting the sample project'),
        row('src/a.mjs', 'Fixture source module exporting the constant a for tests'),
        row('knowledge/upstream/demo/x.md', 'Upstream snapshot file should never be listed here'),
      ],
    });
    const listedReport = auditFiles({ root: listed });
    assert.equal(listedReport.ok, false);
    assert.match(listedReport.errors.join('\n'), /manifest entry lists excluded upstream path: knowledge\/upstream\/demo\/x\.md/);
  });

  test('parseManifest and error paths handle malformed manifests and non-git roots', (t) => {
    assert.match(parseManifest('# no table').errors.join('\n'), /missing table header/);
    assert.match(parseManifest('| Path | Purpose | Verification |\nnot a separator').errors.join('\n'), /separator row/);
    const malformed = parseManifest('| Path | Purpose | Verification |\n| --- | --- | --- |\n| a | b |\n');
    assert.match(malformed.errors.join('\n'), /malformed table row/);
    assert.match(parseManifest('| Path | Purpose | Verification |\n| --- | --- | --- |\n').errors.join('\n'), /contains no rows/);
    assert.deepEqual(parseManifest('| Path | Purpose | Verification |\n| --- | --- | --- |\n| `a` | purpose | `npm test` |\n').rows, [
      { path: 'a', purpose: 'purpose', verification: 'npm test', line: 3 },
    ]);

    const empty = mkdtempSync(join(tmpdir(), 'bloodlang-manifest-empty-'));
    t.after(() => rmSync(empty, { recursive: true, force: true }));
    const missingManifest = auditFiles({ root: empty });
    assert.equal(missingManifest.ok, false);
    assert.match(missingManifest.errors.join('\n'), /FILE-MANIFEST\.md: missing/);

    writeRel(empty, 'FILE-MANIFEST.md', buildManifest([row('FILE-MANIFEST.md')]));
    const nonGit = auditFiles({ root: empty });
    assert.equal(nonGit.ok, false);
    assert.match(nonGit.errors.join('\n'), /git ls-files failed/);
  });
});

describe('file manifest: real repository and CLI', () => {
  test('real repository audit passes and covers required categories', (t) => {
    const report = auditFiles({ root });
    assert.equal(report.ok, true, JSON.stringify(report.errors));
    assert.equal(report.entries, report.expected);
    assert.ok(report.expected >= 90, `unexpectedly few tracked files: ${report.expected}`);
    assert.ok(report.excluded >= 491);
    const manifest = readFileSync(join(root, 'FILE-MANIFEST.md'), 'utf8');
    for (const required of [
      'FILE-MANIFEST.md',
      'docs/public',
      'docs/internal',
      'knowledge/search-index.json',
      'knowledge/_meta/releases.json',
      'tools/provenance.mjs',
      'tools/scan.mjs',
      'scripts/audit-files.mjs',
      'shared/scan-allowlist.json',
      'tests/provenance.test.mjs',
      'tests/scan.test.mjs',
      'tests/file-manifest.test.mjs',
      '.github/workflows/ci.yml',
      'evals/baseline.json',
      'skills/bloodlang/SKILL.md',
    ]) {
      assert.ok(manifest.includes(`\`${required}\``), `manifest missing row for ${required}`);
    }
    assert.ok(!manifest.includes('| `knowledge/upstream/'), 'manifest must not list upstream files');
    for (const excluded of ['knowledge/upstream/**', 'shared/source-lock.json']) {
      assert.ok(manifest.includes(excluded), `manifest missing exclusion note ${excluded}`);
    }
  });

  test('CLI audit:files passes, prints JSON, and enforces usage errors', (t) => {
    const human = runScript([]);
    assert.equal(human.status, 0, human.stderr);
    assert.match(human.stdout, /file manifest OK: \d+ rows cover \d+ tracked files \(\d+ excluded knowledge\/upstream\/\*\* files inventoried by source-lock\.json\)/);
    const json = runScript(['--json']);
    assert.equal(json.status, 0, json.stderr);
    const payload = JSON.parse(json.stdout);
    assert.equal(payload.ok, true);
    assert.equal(payload.kind, AUDIT_KIND);
    const help = runScript(['--help']);
    assert.equal(help.status, 0);
    assert.match(help.stdout, /Usage: node scripts\/audit-files\.mjs/);
    assert.match(help.stderr, /^$/);
    assert.equal(USAGE.includes('--root'), true);

    const fixture = makeGitFixture(t);
    const fixtureRun = runScript(['--root', fixture, '--json']);
    assert.equal(fixtureRun.status, 0, fixtureRun.stderr);
    assert.equal(JSON.parse(fixtureRun.stdout).entries, 3);

    writeRel(fixture, 'extra.txt', 'extra\n');
    git(fixture, ['add', 'extra.txt']);
    const broken = runScript(['--root', fixture]);
    assert.equal(broken.status, 1);
    assert.match(broken.stdout, /file manifest audit FAILED/);
    assert.match(broken.stdout, /missing manifest entry: extra\.txt/);
    const brokenJson = runScript([`--root=${fixture}`, '--json']);
    assert.equal(brokenJson.status, 1);
    assert.equal(JSON.parse(brokenJson.stdout).ok, false);

    assert.equal(runScript(['--bogus']).status, 2);
    assert.equal(runScript(['--root']).status, 2);
    assert.equal(runScript(['--root', join(root, 'does-not-exist')]).status, 2);
    assert.equal(parseArgs(['--json', '--root', fixture]).json, true);
    assert.equal(parseArgs(['--json', '--root']).error, '--root requires a directory path');
    assert.equal(parseArgs(['--root=']).error, '--root requires a directory path');
  });
});
