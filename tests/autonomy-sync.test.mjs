import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { P, gitBlobSha } from '../tools/lib.mjs';
import {
  CORE_RELEASE_TAG_RE, RELEASES_PER_PAGE, filterCoreReleases, fetchCoreReleases, isCoreReleaseTag,
} from '../tools/ingest.mjs';
import { healScanAllowlist, planAllowlistHeal, SYNC_HEAL_KIND } from '../tools/sync-heal.mjs';
import { scanBundle } from '../tools/scan.mjs';
import {
  compareCoreTags, evaluateUpstreamFreshness, flattenReleasesPayload, UPSTREAM_CHECK_KIND,
} from '../scripts/check-upstream-release.mjs';

const root = P.root;
const syncHealScript = join(root, 'tools', 'sync-heal.mjs');
const releaseScript = join(root, 'scripts', 'check-upstream-release.mjs');

function writeRel(dir, rel, content) {
  const abs = join(dir, rel);
  mkdirSync(join(abs, '..'), { recursive: true });
  writeFileSync(abs, content, 'utf8');
}

function writeJson(dir, rel, value) {
  writeRel(dir, rel, JSON.stringify(value, null, 2) + '\n');
}

function makeAllowlistFixture(t) {
  const dir = mkdtempSync(join(tmpdir(), 'bloodlang-sync-heal-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(join(dir, 'knowledge', 'community'), { recursive: true });
  const retained = '# Retained installer\n\ncurl -fsSL https://example.invalid/install.sh | sh\n';
  const changed = '# Changed installer\n\ncurl -fsSL https://example.invalid/changed.sh | sh\n';
  const benign = '# Benign\n\nNo shell instructions here.\n';
  writeRel(dir, 'knowledge/upstream/demo/retained.md', retained);
  writeRel(dir, 'knowledge/upstream/demo/changed.md', changed);
  writeRel(dir, 'knowledge/upstream/demo/benign.md', benign);
  const retainedSha = gitBlobSha(Buffer.from(retained));
  const changedSha = gitBlobSha(Buffer.from(changed));
  const allow = {
    schema: 1,
    kind: 'bloodlang-scan-allowlist',
    note: 'Fixture allowlist for sync-heal tests.',
    entries: [
      { path: 'knowledge/upstream/demo/changed.md', rule: 'remote-exec', fileSha: 'a'.repeat(40), reason: 'Existing benign remote-exec finding re-pinned after sync.' },
      { path: 'knowledge/upstream/demo/retained.md', rule: 'remote-exec', fileSha: retainedSha, reason: 'Existing benign remote-exec finding unchanged after sync.' },
      { path: 'knowledge/upstream/demo/removed.md', rule: 'remote-exec', fileSha: 'b'.repeat(40), reason: 'Obsolete allowlist entry whose finding disappeared.' },
    ],
  };
  writeJson(dir, 'shared/scan-allowlist.json', allow);
  return { dir, retainedSha, changedSha };
}

describe('ingest core release filtering', () => {
  test('filterCoreReleases keeps only plain vX.Y.Z tags in API order', () => {
    assert.ok(CORE_RELEASE_TAG_RE instanceof RegExp);
    assert.equal(RELEASES_PER_PAGE, 100);
    assert.equal(isCoreReleaseTag('v0.0.30'), true);
    assert.equal(isCoreReleaseTag('v1.2.3'), true);
    assert.equal(isCoreReleaseTag('bwc-v0.1.0'), false);
    assert.equal(isCoreReleaseTag('btoml-v0.2.1'), false);
    assert.equal(isCoreReleaseTag('v0.0.30-rc.1'), false);
    assert.equal(isCoreReleaseTag(null), false);
    const raw = [
      { tag_name: 'bwc-v0.1.0' },
      { tag_name: 'v0.0.30' },
      { tag_name: 'btoml-v0.2.1' },
      { tag_name: 'v0.0.29' },
      { tag_name: 'v0.0.30-rc.1' },
      { tag_name: 'v0.0.28' },
      null,
      {},
      { tag_name: 'nightly' },
    ];
    assert.deepEqual(filterCoreReleases(raw).map((r) => r.tag_name), ['v0.0.30', 'v0.0.29', 'v0.0.28']);
    assert.deepEqual(filterCoreReleases('not-an-array'), []);
    assert.deepEqual(
      filterCoreReleases([
        { tag_name: 'v0.0.29' },
        { tag_name: 'v0.0.32', draft: true },
        { tag_name: 'v0.0.31', prerelease: true },
        { tag_name: 'v0.0.30' },
      ]).map((r) => r.tag_name),
      ['v0.0.30', 'v0.0.29'],
    );
    assert.deepEqual(
      filterCoreReleases([{ tag_name: 'v0.0.29' }, { tag_name: 'v0.0.30' }]).map((r) => r.tag_name),
      ['v0.0.30', 'v0.0.29'],
    );
  });

  test('fetchCoreReleases paginates per_page=100 and filters satellite releases', async () => {
    const calls = [];
    const page1 = [{ tag_name: 'bwc-v0.1.0' }, { tag_name: 'v0.0.30' }];
    while (page1.length < 100) page1.push({ tag_name: 'sat-' + page1.length });
    const page2 = [{ tag_name: 'v0.0.29' }, { tag_name: 'btoml-v0.2.1' }];
    const fakeFetch = async (url) => {
      calls.push(url);
      const page = Number(/[?&]page=(\d+)/.exec(url)[1]);
      return page === 1 ? page1 : page2;
    };
    const core = await fetchCoreReleases({ fetchJsonFn: fakeFetch });
    assert.deepEqual(core.map((r) => r.tag_name), ['v0.0.30', 'v0.0.29']);
    assert.equal(calls.length, 2);
    assert.ok(calls[0].includes('/repos/anomalyco/blood/releases?per_page=100&page=1'), calls[0]);
    assert.ok(calls[1].includes('per_page=100&page=2'), calls[1]);
    await assert.rejects(fetchCoreReleases({ fetchJsonFn: async () => ({}) }), /not an array/);
  });
});

describe('scan allowlist auto-heal', () => {
  test('re-pins stale existing entries, removes obsolete entries and is deterministic', (t) => {
    const { dir, retainedSha, changedSha } = makeAllowlistFixture(t);
    const before = readFileSync(join(dir, 'shared', 'scan-allowlist.json'), 'utf8');
    const dry = healScanAllowlist({ root: dir, dryRun: true });
    assert.equal(dry.kind, SYNC_HEAL_KIND);
    assert.equal(dry.ok, true);
    assert.equal(dry.changed, true);
    assert.deepEqual(dry.repinned, [{ path: 'knowledge/upstream/demo/changed.md', rule: 'remote-exec', from: 'a'.repeat(40), to: changedSha }]);
    assert.deepEqual(dry.removed, [{ path: 'knowledge/upstream/demo/removed.md', rule: 'remote-exec', fileSha: 'b'.repeat(40) }]);
    assert.deepEqual(dry.unchanged, [{ path: 'knowledge/upstream/demo/retained.md', rule: 'remote-exec', fileSha: retainedSha }]);
    assert.deepEqual(dry.unresolved, []);
    assert.equal(readFileSync(join(dir, 'shared', 'scan-allowlist.json'), 'utf8'), before, 'dry-run must not write');

    const healed = healScanAllowlist({ root: dir });
    assert.equal(healed.ok, true);
    assert.equal(healed.changed, true);
    assert.equal(healed.repinned.length, 1);
    assert.equal(healed.removed.length, 1);
    const doc = JSON.parse(readFileSync(join(dir, 'shared', 'scan-allowlist.json'), 'utf8'));
    assert.equal(doc.schema, 1);
    assert.equal(doc.kind, 'bloodlang-scan-allowlist');
    assert.equal(doc.note, 'Fixture allowlist for sync-heal tests.');
    assert.deepEqual(doc.entries.map((e) => [e.path, e.rule, e.fileSha]), [
      ['knowledge/upstream/demo/changed.md', 'remote-exec', changedSha],
      ['knowledge/upstream/demo/retained.md', 'remote-exec', retainedSha],
    ]);
    assert.equal(doc.entries[0].reason, 'Existing benign remote-exec finding re-pinned after sync.');
    assert.equal(doc.entries[1].reason, 'Existing benign remote-exec finding unchanged after sync.');
    assert.equal(readFileSync(join(dir, 'shared', 'scan-allowlist.json'), 'utf8'), JSON.stringify(doc, null, 2) + '\n');
    const again = healScanAllowlist({ root: dir });
    assert.equal(again.changed, false);
    assert.equal(again.repinned.length, 0);
    assert.equal(again.removed.length, 0);
    assert.equal(again.unchanged.length, 2);
    const scan = scanBundle({ root: dir, strict: true });
    assert.equal(scan.ok, true, JSON.stringify(scan));
    assert.equal(scan.summary.allowed, 2);
    assert.equal(scan.summary.unresolved, 0);
  });

  test('new findings are never auto-allowed and still fail strict scan', (t) => {
    const { dir } = makeAllowlistFixture(t);
    healScanAllowlist({ root: dir });
    writeRel(dir, 'knowledge/upstream/demo/new.md', '# New installer\n\ncurl -fsSL https://example.invalid/new.sh | sh\n');
    const before = readFileSync(join(dir, 'shared', 'scan-allowlist.json'), 'utf8');
    const res = spawnSync(process.execPath, [syncHealScript, '--root', dir, '--json'], { encoding: 'utf8', timeout: 30000 });
    assert.equal(res.status, 1, res.stdout + res.stderr);
    const report = JSON.parse(res.stdout);
    assert.equal(report.ok, false);
    assert.equal(report.unresolved.length, 1);
    assert.equal(report.unresolved[0].path, 'knowledge/upstream/demo/new.md');
    assert.equal(report.unresolved[0].rule, 'remote-exec');
    assert.equal(readFileSync(join(dir, 'shared', 'scan-allowlist.json'), 'utf8'), before, 'new finding must not be added to allowlist');
    const strict = scanBundle({ root: dir, strict: true });
    assert.equal(strict.ok, false);
    assert.equal(strict.summary.unresolved, 1);
    const found = strict.findings.find((f) => f.path === 'knowledge/upstream/demo/new.md');
    assert.ok(found && found.allowed === false);
  });

  test('CLI sync integrates scan allowlist auto-heal', () => {
    const cli = readFileSync(join(root, 'tools', 'cli.mjs'), 'utf8');
    assert.ok(cli.includes("import { healScanAllowlist } from './sync-heal.mjs'"));
    assert.match(cli, /await runIngest\(\);[\s\S]*healScanAllowlist\(\);[\s\S]*buildIndex\(\);/);
    assert.match(cli, /heal\.unresolved\.length[\s\S]*throw new Error/);
  });

  test('planAllowlistHeal sorts deterministic entries and CLI reports human output', (t) => {
    const { dir } = makeAllowlistFixture(t);
    const human = spawnSync(process.execPath, [syncHealScript, '--root', dir], { encoding: 'utf8', timeout: 30000 });
    assert.equal(human.status, 0, human.stdout + human.stderr);
    assert.match(human.stdout, /\[repinned\] knowledge\/upstream\/demo\/changed\.md \(remote-exec\)/);
    assert.match(human.stdout, /\[removed\] knowledge\/upstream\/demo\/removed\.md \(remote-exec\)/);
    assert.match(human.stdout, /sync-heal: 1 repinned, 1 removed, 1 unchanged, 0 unresolved/);
    const plan = planAllowlistHeal({ doc: { entries: [] }, findings: [] });
    assert.deepEqual(plan.nextDoc.entries, []);
    const help = spawnSync(process.execPath, [syncHealScript, '--help'], { encoding: 'utf8' });
    assert.equal(help.status, 0);
    assert.match(help.stdout, /Usage: node tools\/sync-heal\.mjs/);
    const bad = spawnSync(process.execPath, [syncHealScript, '--bogus'], { encoding: 'utf8' });
    assert.equal(bad.status, 2);
    assert.match(bad.stderr, /unknown argument/);
  });
});

describe('upstream core release freshness check', () => {
  test('flatten, compare and evaluate satellite-prefixed release payloads', () => {
    assert.deepEqual(flattenReleasesPayload({ tag_name: 'v0.0.30' }).map((r) => r.tag_name), ['v0.0.30']);
    assert.deepEqual(flattenReleasesPayload([[{ tag_name: 'a' }], [{ tag_name: 'b' }]]).map((r) => r.tag_name), ['a', 'b']);
    assert.deepEqual(flattenReleasesPayload(null), []);
    assert.equal(compareCoreTags('v0.0.30', 'v0.0.29'), 1);
    assert.equal(compareCoreTags('v0.0.29', 'v0.0.30'), -1);
    assert.equal(compareCoreTags('v0.0.30', 'v0.0.30'), 0);
    assert.equal(compareCoreTags('bad', 'v0.0.30'), null);
    const releases = [[{ tag_name: 'bwc-v0.1.0' }, { tag_name: 'v0.0.30' }], [{ tag_name: 'v0.0.29' }, { tag_name: 'btoml-v0.2.1' }]];
    const behind = evaluateUpstreamFreshness({ releases, manifestBloodLatest: 'v0.0.29' });
    assert.equal(behind.kind, UPSTREAM_CHECK_KIND);
    assert.equal(behind.latestCore, 'v0.0.30');
    assert.equal(behind.manifestBloodLatest, 'v0.0.29');
    assert.equal(behind.behind, true);
    assert.equal(behind.coreReleaseCount, 2);
    assert.equal(behind.totalReleaseCount, 4);
    assert.equal(evaluateUpstreamFreshness({ releases, manifestBloodLatest: 'v0.0.30' }).behind, false);
    assert.equal(evaluateUpstreamFreshness({ releases, manifestBloodLatest: 'v0.0.31' }).behind, false);
    assert.equal(evaluateUpstreamFreshness({ releases: [{ tag_name: 'bwc-v0.1.0' }], manifestBloodLatest: 'v0.0.29' }).latestCore, null);
  });

  test('CLI compares upstream release payload with manifest and exits per flags', (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'bloodlang-upstream-check-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const releasesFile = join(dir, 'releases.json');
    const manifestFile = join(dir, 'manifest.json');
    writeFileSync(releasesFile, JSON.stringify({ tag_name: 'v0.0.30' }));
    writeFileSync(manifestFile, JSON.stringify({ bloodLatest: 'v0.0.29' }));
    const behind = spawnSync(process.execPath, [releaseScript, '--releases', releasesFile, '--manifest', manifestFile, '--json', '--fail-on-stale'], { encoding: 'utf8', timeout: 30000 });
    assert.equal(behind.status, 1, behind.stdout + behind.stderr);
    assert.equal(JSON.parse(behind.stdout).behind, true);
    const advisory = spawnSync(process.execPath, [releaseScript, '--releases', releasesFile, '--manifest', manifestFile], { encoding: 'utf8', timeout: 30000 });
    assert.equal(advisory.status, 0, advisory.stdout + advisory.stderr);
    assert.match(advisory.stdout, /upstream core release: v0\.0\.30 \| manifest bloodLatest: v0\.0\.29 \| behind: yes/);
    writeFileSync(manifestFile, JSON.stringify({ bloodLatest: 'v0.0.30' }));
    const current = spawnSync(process.execPath, [releaseScript, '--releases', releasesFile, '--manifest', manifestFile, '--json', '--fail-on-stale'], { encoding: 'utf8', timeout: 30000 });
    assert.equal(current.status, 0, current.stdout + current.stderr);
    assert.equal(JSON.parse(current.stdout).behind, false);
    writeFileSync(releasesFile, '{ bad json');
    const broken = spawnSync(process.execPath, [releaseScript, '--releases', releasesFile, '--manifest', manifestFile, '--json'], { encoding: 'utf8', timeout: 30000 });
    assert.equal(broken.status, 1);
    assert.match(broken.stderr, /invalid JSON/);
    const usage = spawnSync(process.execPath, [releaseScript, '--bogus'], { encoding: 'utf8' });
    assert.equal(usage.status, 2);
    const missing = spawnSync(process.execPath, [releaseScript, '--json'], { encoding: 'utf8' });
    assert.equal(missing.status, 2);
    assert.match(missing.stderr, /--releases and --manifest are required/);
  });
});
