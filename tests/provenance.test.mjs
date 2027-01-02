import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  chmodSync, cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { P, gitBlobSha, readJson } from '../tools/lib.mjs';
import { verifyProvenance, PROVENANCE_KIND } from '../tools/provenance.mjs';
import { validateBundle } from '../tools/observability/checks.mjs';

const root = P.root;
const cli = join(root, 'tools', 'cli.mjs');

function writeRel(dir, rel, content) {
  const abs = join(dir, rel);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, content);
}

function writeJson(dir, rel, value) {
  writeRel(dir, rel, JSON.stringify(value, null, 2) + '\n');
}

function makeFixture(t, overrides = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'bloodlang-prov-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const files = overrides.files ?? { 'a.md': 'alpha\n', 'b.md': 'beta\n' };
  const entries = Object.keys(files).sort().map((path) => ({
    path,
    sha: gitBlobSha(Buffer.from(files[path])),
    bytes: Buffer.byteLength(files[path]),
  }));
  for (const [path, text] of Object.entries(files)) writeRel(dir, `knowledge/upstream/demo/${path}`, text);
  const totalBytes = entries.reduce((n, f) => n + f.bytes, 0);
  const treeSha = 'a'.repeat(40);
  const sources = {
    schema: 1,
    updated: '2026-01-01',
    sources: [
      { id: 'demo', title: 'Demo source', kind: 'docs-repo', repo: 'org/demo', branch: 'main', ingest: true, community: false },
      { id: 'live', title: 'Live source', kind: 'community', repo: 'org/live', branch: 'main', ingest: false },
    ],
  };
  const lock = {
    schema: 1,
    generatedAt: '2026-01-01T00:00:00.000Z',
    bloodLatest: 'v1.2.3',
    sources: {
      demo: {
        id: 'demo', title: 'Demo source', repo: 'org/demo', branch: 'main', treeSha,
        fileCount: entries.length, bytes: totalBytes, files: entries,
        fetchedAt: '2026-01-01T00:00:00.000Z',
      },
    },
  };
  const manifest = {
    schema: 1,
    bundle: 'blood-super-skills',
    bundleVersion: '0.1.0',
    generatedAt: lock.generatedAt,
    bloodLatest: lock.bloodLatest,
    counts: {
      sources: 1, files: entries.length, bytes: totalBytes, releases: 1, advisories: 1,
    },
    sources: [
      { id: 'demo', repo: 'org/demo', branch: 'main', treeSha, fileCount: entries.length, bytes: totalBytes, community: false },
    ],
  };
  writeJson(dir, 'shared/sources.json', overrides.sources ?? sources);
  writeJson(dir, 'shared/source-lock.json', overrides.lock ?? lock);
  writeJson(dir, 'knowledge/manifest.json', overrides.manifest ?? manifest);
  writeJson(dir, 'knowledge/_meta/releases.json', [{ tag_name: 'v1.2.3' }]);
  writeJson(dir, 'knowledge/_meta/advisories.json', [{ ghsa_id: 'GHSA-test' }]);
  return { dir, lock, manifest, sources, entries, totalBytes, treeSha };
}

function mutateJson(dir, rel, fn) {
  const abs = join(dir, rel);
  const value = JSON.parse(readFileSync(abs, 'utf8'));
  fn(value);
  writeFileSync(abs, JSON.stringify(value, null, 2) + '\n');
}

function runCli(args, t) {
  const obsDir = mkdtempSync(join(tmpdir(), 'bloodlang-prov-obs-'));
  t.after(() => rmSync(obsDir, { recursive: true, force: true }));
  return spawnSync(process.execPath, [cli, ...args], {
    cwd: root,
    env: { ...process.env, BLOODLANG_OBSERVABILITY_DIR: obsDir },
    encoding: 'utf8',
    timeout: 60000,
  });
}

describe('provenance: real repository', () => {
  test('real bundle passes full verification and validate integration', () => {
    const manifest = readJson(P.manifest);
    const lock = readJson(P.lock);
    const expectedSources = Object.keys(lock.sources).length;
    const expectedFiles = manifest.counts.files;
    const expectedBytes = manifest.counts.bytes;
    const bloodCoreFiles = lock.sources['blood-core'].fileCount;
    const report = verifyProvenance({ root });
    assert.equal(report.kind, PROVENANCE_KIND);
    assert.equal(report.ok, true, JSON.stringify(report.errors));
    assert.equal(report.summary.sources, expectedSources);
    assert.equal(report.summary.filesLocked, expectedFiles);
    assert.equal(report.summary.filesVerified, expectedFiles);
    assert.equal(report.summary.missing, 0);
    assert.equal(report.summary.modified, 0);
    assert.equal(report.summary.extra, 0);
    assert.equal(report.summary.bytesVerified, expectedBytes);
    assert.equal(report.errors.length, 0);
    const validation = validateBundle({ root });
    assert.equal(validation.ok, true, JSON.stringify(validation.errors));
    assert.equal(validation.sourceCount, expectedSources);
    assert.equal(validation.fileCount, expectedFiles);
  });

  test('real CLI verify supports text, JSON, --source and rejects bad usage', (t) => {
    const manifest = readJson(P.manifest);
    const lock = readJson(P.lock);
    const expectedSources = Object.keys(lock.sources).length;
    const expectedFiles = manifest.counts.files;
    const expectedBytes = manifest.counts.bytes;
    const bloodCoreFiles = lock.sources['blood-core'].fileCount;
    const text = runCli(['verify'], t);
    assert.equal(text.status, 0, text.stderr);
    assert.ok(text.stdout.includes(`verified ${expectedSources} sources, ${expectedFiles}/${expectedFiles} files, ${expectedBytes} bytes`), text.stdout);
    const json = runCli(['verify', '--json'], t);
    assert.equal(json.status, 0, json.stderr);
    assert.equal(json.stderr, '');
    const report = JSON.parse(json.stdout);
    assert.equal(report.ok, true);
    assert.equal(report.summary.filesVerified, expectedFiles);
    const filtered = runCli(['verify', '--source', 'blood-core', '--json'], t);
    assert.equal(filtered.status, 0, filtered.stderr);
    const filteredReport = JSON.parse(filtered.stdout);
    assert.equal(filteredReport.source, 'blood-core');
    assert.equal(filteredReport.summary.sources, 1);
    assert.equal(filteredReport.summary.filesVerified, bloodCoreFiles);
    const unknown = runCli(['verify', '--source', 'no-such-source', '--json'], t);
    assert.equal(unknown.status, 1);
    assert.match(JSON.parse(unknown.stdout).errors.join('\n'), /unknown source: no-such-source/);
    assert.equal(runCli(['verify', '--bogus'], t).status, 2);
    assert.equal(runCli(['verify', 'extra'], t).status, 2);
    assert.equal(runCli(['verify', '--root', join(root, 'does-not-exist')], t).status, 2);
  });
});

describe('provenance: tamper detection', () => {
  test('fixture passes cleanly and reports shape', () => {
    const fx = makeFixture(test);
    const report = verifyProvenance({ root: fx.dir });
    assert.equal(report.ok, true, JSON.stringify(report.errors));
    assert.equal(report.summary.sources, 1);
    assert.equal(report.summary.filesVerified, 2);
    assert.equal(report.summary.bytesVerified, fx.totalBytes);
    assert.equal(report.sources[0].ok, true);
  });

  test('detects modified file even when size is unchanged', (t) => {
    const fx = makeFixture(t);
    writeRel(fx.dir, 'knowledge/upstream/demo/a.md', 'ALPHA\n');
    const report = verifyProvenance({ root: fx.dir });
    assert.equal(report.ok, false);
    assert.equal(report.summary.modified, 1);
    assert.equal(report.summary.filesVerified, 1);
    assert.match(report.errors.join('\n'), /sha mismatch/);
    const cliRes = runCli(['verify', '--root', fx.dir, '--json'], t);
    assert.equal(cliRes.status, 1);
    assert.equal(JSON.parse(cliRes.stdout).ok, false);
    const human = runCli(['verify', '--root', fx.dir], t);
    assert.equal(human.status, 1);
    assert.match(human.stderr, /verify failed/);
  });

  test('detects missing, extra (nested/dotfile) files and wrong size metadata', (t) => {
    const missingFx = makeFixture(t);
    rmSync(join(missingFx.dir, 'knowledge/upstream/demo/b.md'));
    const missing = verifyProvenance({ root: missingFx.dir });
    assert.equal(missing.ok, false);
    assert.equal(missing.summary.missing, 1);
    assert.match(missing.errors.join('\n'), /missing file: b\.md/);

    const extraFx = makeFixture(t);
    writeRel(extraFx.dir, 'knowledge/upstream/demo/nested/extra.md', 'extra\n');
    writeRel(extraFx.dir, 'knowledge/upstream/demo/.hidden', 'hidden\n');
    const extra = verifyProvenance({ root: extraFx.dir });
    assert.equal(extra.ok, false);
    assert.equal(extra.summary.extra, 2);
    assert.match(extra.errors.join('\n'), /extra file: nested\/extra\.md/);
    assert.match(extra.errors.join('\n'), /extra file: \.hidden/);

    const sizeFx = makeFixture(t);
    mutateJson(sizeFx.dir, 'shared/source-lock.json', (lock) => {
      lock.sources.demo.files[0].bytes += 1;
      lock.sources.demo.bytes += 1;
    });
    mutateJson(sizeFx.dir, 'knowledge/manifest.json', (manifest) => {
      manifest.counts.bytes += 1;
      manifest.sources[0].bytes += 1;
    });
    const size = verifyProvenance({ root: sizeFx.dir });
    assert.equal(size.ok, false);
    assert.match(size.errors.join('\n'), /size mismatch/);
  });

  test('rejects symlinks and missing snapshot directories', (t) => {
    const fx = makeFixture(t);
    const outside = join(tmpdir(), `bloodlang-prov-outside-${process.pid}-${Date.now()}`);
    writeFileSync(outside, 'alpha\n');
    t.after(() => rmSync(outside, { force: true }));
    rmSync(join(fx.dir, 'knowledge/upstream/demo/a.md'));
    symlinkSync(outside, join(fx.dir, 'knowledge/upstream/demo/a.md'));
    symlinkSync(outside, join(fx.dir, 'knowledge/upstream/demo/link-extra'));
    const report = verifyProvenance({ root: fx.dir });
    assert.equal(report.ok, false);
    assert.match(report.errors.join('\n'), /symlink not allowed: a\.md/);
    assert.match(report.errors.join('\n'), /symlink not allowed: link-extra/);

    const missingDir = makeFixture(t);
    rmSync(join(missingDir.dir, 'knowledge/upstream/demo'), { recursive: true, force: true });
    const dirReport = verifyProvenance({ root: missingDir.dir });
    assert.equal(dirReport.ok, false);
    assert.match(dirReport.errors.join('\n'), /missing snapshot dir: demo/);
    assert.equal(dirReport.summary.missing, 2);

    const rootLink = makeFixture(t);
    const relocated = mkdtempSync(join(tmpdir(), 'bloodlang-prov-relocated-'));
    t.after(() => rmSync(relocated, { recursive: true, force: true }));
    const moved = join(relocated, 'upstream-real');
    cpSync(join(rootLink.dir, 'knowledge/upstream'), moved, { recursive: true });
    rmSync(join(rootLink.dir, 'knowledge/upstream'), { recursive: true, force: true });
    symlinkSync(moved, join(rootLink.dir, 'knowledge/upstream'), 'dir');
    const linkReport = verifyProvenance({ root: rootLink.dir });
    assert.equal(linkReport.ok, false);
    assert.match(linkReport.errors.join('\n'), /knowledge\/upstream is a symlink/);
  });

  test('rejects malformed lock schema, bad treeSha, hashes, paths, counts and duplicates', (t) => {
    const fx = makeFixture(t);
    const check = (mutate, pattern) => {
      mutateJson(fx.dir, 'shared/source-lock.json', mutate);
      const report = verifyProvenance({ root: fx.dir });
      assert.equal(report.ok, false, `expected failure for ${pattern}`);
      assert.match(report.errors.join('\n'), pattern);
      // restore baseline lock
      writeJson(fx.dir, 'shared/source-lock.json', fx.lock);
    };
    check((l) => { l.schema = 2; }, /unsupported schema/);
    check((l) => { l.bloodLatest = 'latest'; }, /invalid bloodLatest/);
    check((l) => { l.sources.demo.treeSha = 'not-a-sha'; }, /invalid treeSha/);
    check((l) => { l.sources.demo.fileCount = 99; }, /fileCount=99/);
    check((l) => { l.sources.demo.bytes = -1; }, /invalid bytes/);
    check((l) => { l.sources.demo.files[0].sha = 'xyz'; }, /invalid sha/);
    check((l) => { l.sources.demo.files[0].path = '../escape.md'; }, /invalid file path/);
    check((l) => { l.sources.demo.files[0].bytes = -5; }, /invalid bytes/);
    check((l) => { l.sources.demo.files.push({ ...l.sources.demo.files[0] }); }, /duplicate path/);
    check((l) => { l.sources.demo.bytes += 10; }, /file bytes sum/);
    check((l) => { l.sources.demo.id = 'other'; }, /has id "other"/);
    check((l) => { l.sources.demo.repo = ''; }, /missing repo/);
    check((l) => { l.sources.demo.branch = ''; }, /missing branch/);
    check((l) => { l.sources.demo.files = 'nope'; }, /files must be an array/);
    check((l) => { l.sources.demo = null; }, /is not an object/);
    check((l) => { l.sources = {}; }, /sources must be a non-empty object/);

    writeRel(fx.dir, 'shared/source-lock.json', '{ bad json');
    const badJson = verifyProvenance({ root: fx.dir });
    assert.equal(badJson.ok, false);
    assert.match(badJson.errors.join('\n'), /invalid JSON/);
  });

  test('detects incoherence with shared/sources.json', (t) => {
    const fx = makeFixture(t);
    const checkSources = (mutate, pattern) => {
      mutateJson(fx.dir, 'shared/sources.json', mutate);
      const report = verifyProvenance({ root: fx.dir });
      assert.equal(report.ok, false, `expected failure for ${pattern}`);
      assert.match(report.errors.join('\n'), pattern);
      writeJson(fx.dir, 'shared/sources.json', fx.sources);
    };
    checkSources((s) => { s.sources = s.sources.filter((x) => x.id !== 'demo'); }, /not registered in shared\/sources\.json: demo/);
    checkSources((s) => { s.sources[0].repo = 'org/other'; }, /lock repo .* != sources\.json repo/);
    checkSources((s) => { s.sources[0].branch = 'dev'; }, /lock branch .* != sources\.json branch/);
    checkSources((s) => { s.sources[0].ingest = false; }, /ingest is not true/);
    checkSources((s) => { s.sources.push({ id: 'demo', repo: 'org/demo', branch: 'main', ingest: true }); }, /duplicate source id demo/);
    checkSources((s) => { s.sources.push({ title: 'no id' }); }, /missing id/);
    checkSources((s) => { s.sources.push({ id: 'ghost', repo: 'org/ghost', branch: 'main', ingest: true }); }, /registered ingest source missing from source-lock\.json: ghost/);
    checkSources((s) => { s.sources = {}; }, /sources must be an array/);

    writeRel(fx.dir, 'shared/sources.json', '{ bad json');
    const bad = verifyProvenance({ root: fx.dir });
    assert.equal(bad.ok, false);
    assert.match(bad.errors.join('\n'), /shared\/sources\.json: invalid JSON/);
  });

  test('detects manifest and metadata incoherence', (t) => {
    const fx = makeFixture(t);
    const checkManifest = (mutate, pattern) => {
      mutateJson(fx.dir, 'knowledge/manifest.json', mutate);
      const report = verifyProvenance({ root: fx.dir });
      assert.equal(report.ok, false, `expected failure for ${pattern}`);
      assert.match(report.errors.join('\n'), pattern);
      writeJson(fx.dir, 'knowledge/manifest.json', fx.manifest);
    };
    checkManifest((m) => { m.bloodLatest = 'v9.9.9'; }, /manifest bloodLatest/);
    checkManifest((m) => { m.generatedAt = '2020-01-01T00:00:00.000Z'; }, /manifest generatedAt/);
    checkManifest((m) => { m.sources = 'nope'; }, /sources must be an array/);
    checkManifest((m) => { m.sources[0].treeSha = 'b'.repeat(40); }, /treeSha mismatch/);
    checkManifest((m) => { m.sources[0].fileCount = 5; }, /fileCount mismatch/);
    checkManifest((m) => { m.sources[0].bytes = 5; }, /bytes mismatch/);
    checkManifest((m) => { m.sources[0].community = true; }, /community flag mismatch/);
    checkManifest((m) => { m.sources.push({ id: 'demo', repo: 'org/demo', branch: 'main', treeSha: fx.treeSha, fileCount: 2, bytes: fx.totalBytes, community: false }); }, /duplicate source demo/);
    checkManifest((m) => { m.sources.push({ id: 'ghost', repo: 'org/ghost', branch: 'main', treeSha: fx.treeSha, fileCount: 0, bytes: 0 }); }, /manifest source missing from lock: ghost/);
    checkManifest((m) => { m.sources = []; }, /lock source missing from manifest sources: demo/);
    checkManifest((m) => { m.sources.push({ title: 'missing id' }); }, /source entry missing id/);
    checkManifest((m) => { m.counts = null; }, /counts must be an object/);
    checkManifest((m) => { m.counts.sources = 2; }, /counts\.sources/);
    checkManifest((m) => { m.counts.files = 99; }, /counts\.files/);
    checkManifest((m) => { m.counts.bytes = 99; }, /counts\.bytes/);
    checkManifest((m) => { m.counts.releases = 99; }, /counts\.releases/);
    checkManifest((m) => { m.counts.advisories = 99; }, /counts\.advisories/);

    writeJson(fx.dir, 'knowledge/_meta/releases.json', [{ tag_name: 'v0.0.1' }]);
    const staleRelease = verifyProvenance({ root: fx.dir });
    assert.equal(staleRelease.ok, false);
    assert.match(staleRelease.errors.join('\n'), /releases\.json latest tag v0\.0\.1 != lock bloodLatest v1\.2\.3/);
    writeRel(fx.dir, 'knowledge/_meta/advisories.json', '{ broken');
    const badMeta = verifyProvenance({ root: fx.dir });
    assert.match(badMeta.errors.join('\n'), /advisories\.json: invalid JSON/);

    writeRel(fx.dir, 'shared/source-lock.json', '{ bad json');
    const missing = verifyProvenance({ root: join(fx.dir, 'nope') });
    assert.equal(missing.ok, false);
    assert.match(missing.errors.join('\n'), /shared\/source-lock\.json: missing/);
  });

  test('unreadable knowledge/upstream, lock or manifest fail closed with structured JSON and exit 1', (t) => {
    if (typeof process.getuid === 'function' && process.getuid() === 0) {
      t.skip('root user bypasses chmod 000 permission checks');
      return;
    }
    const restore = (path, mode) => { try { chmodSync(path, mode); } catch { /* ignore */ } };

    const fx = makeFixture(t);
    const upstream = join(fx.dir, 'knowledge', 'upstream');
    chmodSync(upstream, 0o000);
    t.after(() => restore(upstream, 0o755));
    try {
      let report;
      assert.doesNotThrow(() => { report = verifyProvenance({ root: fx.dir }); });
      assert.equal(report.ok, false);
      assert.match(report.errors.join('\n'), /knowledge\/upstream: unreadable directory/);
      assert.ok(report.issues.some((i) => i.code === 'unreadable-dir' && i.path === 'knowledge/upstream'));
      const cliRes = runCli(['verify', '--root', fx.dir, '--json'], t);
      assert.equal(cliRes.status, 1, cliRes.stderr);
      const payload = JSON.parse(cliRes.stdout);
      assert.equal(payload.ok, false);
      assert.ok(payload.errors.some((e) => /unreadable directory/.test(e)));
      assert.ok(payload.issues.some((i) => i.code === 'unreadable-dir'));
    } finally {
      restore(upstream, 0o755);
    }

    const lockFx = makeFixture(t);
    const lockFile = join(lockFx.dir, 'shared', 'source-lock.json');
    chmodSync(lockFile, 0o000);
    t.after(() => restore(lockFile, 0o600));
    try {
      const report = verifyProvenance({ root: lockFx.dir });
      assert.equal(report.ok, false);
      assert.match(report.errors.join('\n'), /shared\/source-lock\.json: unreadable/);
      const cliRes = runCli(['verify', '--root', lockFx.dir, '--json'], t);
      assert.equal(cliRes.status, 1, cliRes.stderr);
      const payload = JSON.parse(cliRes.stdout);
      assert.equal(payload.ok, false);
      assert.ok(payload.errors.some((e) => /source-lock\.json: unreadable/.test(e)));
    } finally {
      restore(lockFile, 0o600);
    }

    const manifestFx = makeFixture(t);
    const manifestFile = join(manifestFx.dir, 'knowledge', 'manifest.json');
    chmodSync(manifestFile, 0o000);
    t.after(() => restore(manifestFile, 0o600));
    try {
      const report = verifyProvenance({ root: manifestFx.dir });
      assert.equal(report.ok, false);
      assert.match(report.errors.join('\n'), /knowledge\/manifest\.json: unreadable/);
      const cliRes = runCli(['verify', '--root', manifestFx.dir, '--json'], t);
      assert.equal(cliRes.status, 1, cliRes.stderr);
      const payload = JSON.parse(cliRes.stdout);
      assert.equal(payload.ok, false);
      assert.ok(payload.errors.some((e) => /manifest\.json: unreadable/.test(e)));
    } finally {
      restore(manifestFile, 0o600);
    }
  });

  test('source filter validates only the selected source and rejects unknown sources', (t) => {
    const fx = makeFixture(t);
    const ok = verifyProvenance({ root: fx.dir, source: 'demo' });
    assert.equal(ok.ok, true, JSON.stringify(ok.errors));
    assert.equal(ok.summary.sources, 1);
    const unknown = verifyProvenance({ root: fx.dir, source: 'nope' });
    assert.equal(unknown.ok, false);
    assert.match(unknown.errors.join('\n'), /unknown source: nope/);
    assert.equal(unknown.sources.length, 0);
  });
});

describe('provenance: top-level, source-id and metadata hardening', () => {
  test('rejects stray top-level files, unknown source dirs and top-level symlinks', (t) => {
    const strayFx = makeFixture(t);
    writeRel(strayFx.dir, 'knowledge/upstream/stray.txt', 'stray\n');
    const stray = verifyProvenance({ root: strayFx.dir });
    assert.equal(stray.ok, false);
    assert.equal(stray.summary.extra, 1);
    assert.match(stray.errors.join('\n'), /extra top-level file: stray\.txt/);

    const rogueFx = makeFixture(t);
    writeRel(rogueFx.dir, 'knowledge/upstream/rogue/README.md', '# rogue\n');
    const rogue = verifyProvenance({ root: rogueFx.dir });
    assert.equal(rogue.ok, false);
    assert.equal(rogue.summary.extra, 1);
    assert.match(rogue.errors.join('\n'), /extra top-level directory \(unknown source\): rogue/);
    const cliRes = runCli(['verify', '--root', rogueFx.dir, '--json'], t);
    assert.equal(cliRes.status, 1);
    assert.match(JSON.parse(cliRes.stdout).errors.join('\n'), /extra top-level directory \(unknown source\): rogue/);

    const linkFx = makeFixture(t);
    const outside = join(tmpdir(), `bloodlang-prov-link-${process.pid}-${Date.now()}`);
    writeFileSync(outside, 'outside\n');
    t.after(() => rmSync(outside, { force: true }));
    symlinkSync(outside, join(linkFx.dir, 'knowledge/upstream/sneaky'));
    const link = verifyProvenance({ root: linkFx.dir });
    assert.equal(link.ok, false);
    assert.equal(link.summary.extra, 1);
    assert.match(link.errors.join('\n'), /extra top-level symlink: sneaky/);

    const knownLinkFx = makeFixture(t);
    const relocated = mkdtempSync(join(tmpdir(), 'bloodlang-prov-dir-'));
    t.after(() => rmSync(relocated, { recursive: true, force: true }));
    cpSync(join(knownLinkFx.dir, 'knowledge/upstream'), join(relocated, 'real'), { recursive: true });
    rmSync(join(knownLinkFx.dir, 'knowledge/upstream/demo'), { recursive: true, force: true });
    symlinkSync(join(relocated, 'real', 'demo'), join(knownLinkFx.dir, 'knowledge/upstream/demo'), 'dir');
    const knownLink = verifyProvenance({ root: knownLinkFx.dir });
    assert.equal(knownLink.ok, false);
    assert.match(knownLink.errors.join('\n'), /knowledge\/upstream\/demo: source entry is a symlink/);
    assert.match(knownLink.errors.join('\n'), /snapshot dir is a symlink: demo/);

    const clean = makeFixture(t);
    assert.equal(verifyProvenance({ root: clean.dir, source: 'demo' }).ok, true);
  });

  test('rejects unsafe source ids in lock, sources.json and manifest with no path traversal', (t) => {
    const fx = makeFixture(t);
    const reset = () => {
      writeJson(fx.dir, 'shared/source-lock.json', fx.lock);
      writeJson(fx.dir, 'shared/sources.json', fx.sources);
      writeJson(fx.dir, 'knowledge/manifest.json', fx.manifest);
    };
    const badIds = ['../outside-web', '../../outside', 'a/b', '/absolute', 'a\\b', 'a\0b', '.', '..', '', 'Bad_ID', 'bad.id', '-leading', 'x'.repeat(65)];
    for (const badId of badIds) {
      const lock = JSON.parse(JSON.stringify(fx.lock));
      const entry = { ...lock.sources.demo, id: badId };
      lock.sources = { [badId]: entry };
      writeJson(fx.dir, 'shared/source-lock.json', lock);
      const report = verifyProvenance({ root: fx.dir });
      assert.equal(report.ok, false, `bad lock id accepted: ${JSON.stringify(badId)}`);
      assert.match(report.errors.join('\n'), /invalid source id/, `missing invalid id error for ${JSON.stringify(badId)}`);
      reset();
    }

    mutateJson(fx.dir, 'shared/source-lock.json', (l) => { l.sources.demo.id = '../outside-web'; });
    const entryBad = verifyProvenance({ root: fx.dir });
    assert.equal(entryBad.ok, false);
    assert.match(entryBad.errors.join('\n'), /invalid id/);
    reset();

    mutateJson(fx.dir, 'shared/sources.json', (s) => { s.sources[0].id = '../outside-web'; });
    const sourcesBad = verifyProvenance({ root: fx.dir });
    assert.equal(sourcesBad.ok, false);
    assert.match(sourcesBad.errors.join('\n'), /shared\/sources\.json: invalid source id/);
    reset();

    mutateJson(fx.dir, 'knowledge/manifest.json', (m) => { m.sources[0].id = '../outside-web'; });
    const manifestBad = verifyProvenance({ root: fx.dir });
    assert.equal(manifestBad.ok, false);
    assert.match(manifestBad.errors.join('\n'), /knowledge\/manifest\.json: invalid source id/);
    reset();

    // Even if a traversing source directory exists, verification must never resolve it.
    const outsideName = `bloodlang-prov-outside-${process.pid}-${Date.now()}`;
    const outsideDir = join(tmpdir(), outsideName);
    mkdirSync(join(outsideDir, 'demo'), { recursive: true });
    writeRel(outsideDir, 'demo/a.md', 'alpha\n');
    writeRel(outsideDir, 'demo/b.md', 'beta\n');
    t.after(() => rmSync(outsideDir, { recursive: true, force: true }));
    const relId = `../../../${outsideName}`;
    writeJson(fx.dir, 'shared/source-lock.json', {
      ...fx.lock,
      sources: { [relId]: { ...fx.lock.sources.demo, id: relId } },
    });
    writeJson(fx.dir, 'shared/sources.json', {
      ...fx.sources,
      sources: [{ ...fx.sources.sources[0], id: relId }, fx.sources.sources[1]],
    });
    writeJson(fx.dir, 'knowledge/manifest.json', {
      ...fx.manifest,
      sources: [{ ...fx.manifest.sources[0], id: relId }],
    });
    const traversal = verifyProvenance({ root: fx.dir });
    assert.equal(traversal.ok, false);
    assert.match(traversal.errors.join('\n'), /invalid source id/);
    assert.doesNotMatch(traversal.errors.join('\n'), /sha mismatch|verified/);
    reset();
  });

  test('requires valid _meta releases/advisories arrays and exact manifest counts', (t) => {
    const fx = makeFixture(t);
    const releasesReset = () => writeJson(fx.dir, 'knowledge/_meta/releases.json', [{ tag_name: 'v1.2.3' }]);
    const advisoriesReset = () => writeJson(fx.dir, 'knowledge/_meta/advisories.json', [{ ghsa_id: 'GHSA-test' }]);
    const releasesPath = join(fx.dir, 'knowledge/_meta/releases.json');
    const advisoriesPath = join(fx.dir, 'knowledge/_meta/advisories.json');

    rmSync(releasesPath);
    let r = verifyProvenance({ root: fx.dir });
    assert.equal(r.ok, false);
    assert.match(r.errors.join('\n'), /releases\.json: missing/);
    releasesReset();

    rmSync(advisoriesPath);
    r = verifyProvenance({ root: fx.dir, source: 'demo' });
    assert.equal(r.ok, false);
    assert.match(r.errors.join('\n'), /advisories\.json: missing/);
    advisoriesReset();

    for (const raw of ['{}', 'null', '"text"', '42']) {
      writeRel(fx.dir, 'knowledge/_meta/releases.json', raw);
      r = verifyProvenance({ root: fx.dir });
      assert.equal(r.ok, false);
      assert.match(r.errors.join('\n'), /releases\.json: expected a JSON array/);
      writeRel(fx.dir, 'knowledge/_meta/advisories.json', raw);
      releasesReset();
      r = verifyProvenance({ root: fx.dir });
      assert.equal(r.ok, false);
      assert.match(r.errors.join('\n'), /advisories\.json: expected a JSON array/);
      advisoriesReset();
    }

    writeRel(fx.dir, 'knowledge/_meta/releases.json', '{ broken');
    assert.match(verifyProvenance({ root: fx.dir }).errors.join('\n'), /releases\.json: invalid JSON/);
    releasesReset();

    for (const [raw, pattern] of [
      ['[]', /must contain at least one release/],
      ['[null]', /releases\[0\] must be an object/],
      ['[{"tag_name":""}]', /releases\[0\] missing tag_name/],
      ['[{}]', /releases\[0\] missing tag_name/],
      ['[{"tag_name":"v1.2.3","name":7}]', /releases\[0\] name must be a string/],
      ['[{"tag_name":"v9.9.9"}]', /latest tag v9\.9\.9 != lock bloodLatest v1\.2\.3/],
    ]) {
      writeRel(fx.dir, 'knowledge/_meta/releases.json', raw);
      const res = verifyProvenance({ root: fx.dir });
      assert.equal(res.ok, false, `releases accepted: ${raw}`);
      assert.match(res.errors.join('\n'), pattern, raw);
      releasesReset();
    }

    writeRel(fx.dir, 'knowledge/_meta/advisories.json', '[null]');
    r = verifyProvenance({ root: fx.dir });
    assert.equal(r.ok, false);
    assert.match(r.errors.join('\n'), /advisories\[0\] must be an object/);
    advisoriesReset();

    const manifestChecks = [
      [(m) => { delete m.counts.releases; }, /counts\.releases must be a non-negative integer/],
      [(m) => { m.counts.releases = -1; }, /counts\.releases must be a non-negative integer/],
      [(m) => { m.counts.releases = '1'; }, /counts\.releases must be a non-negative integer/],
      [(m) => { m.counts.releases = 2; }, /counts\.releases=2 != releases\.json length=1/],
      [(m) => { delete m.counts.advisories; }, /counts\.advisories must be a non-negative integer/],
      [(m) => { m.counts.advisories = '1'; }, /counts\.advisories must be a non-negative integer/],
      [(m) => { m.counts.advisories = 5; }, /counts\.advisories=5 != advisories\.json length=1/],
    ];
    for (const [mutate, pattern] of manifestChecks) {
      const manifest = JSON.parse(JSON.stringify(fx.manifest));
      mutate(manifest);
      writeJson(fx.dir, 'knowledge/manifest.json', manifest);
      const res = verifyProvenance({ root: fx.dir });
      assert.equal(res.ok, false);
      assert.match(res.errors.join('\n'), pattern);
      writeJson(fx.dir, 'knowledge/manifest.json', fx.manifest);
    }
    assert.equal(verifyProvenance({ root: fx.dir }).ok, true);
  });
});

describe('provenance: validate integration', () => {
  test('validateBundle fails when a real-copy upstream file is tampered', (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'bloodlang-prov-copy-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    for (const sub of ['skills', 'shared', 'knowledge']) {
      cpSync(join(root, sub), join(dir, sub), { recursive: true });
    }
    const clean = validateBundle({ root: dir });
    assert.equal(clean.ok, true, JSON.stringify(clean.errors));
    const rogueDir = join(dir, 'knowledge', 'upstream', 'rogue');
    mkdirSync(rogueDir, { recursive: true });
    writeFileSync(join(rogueDir, 'README.md'), '# rogue\n');
    const rogue = validateBundle({ root: dir });
    assert.equal(rogue.ok, false);
    assert.match(rogue.errors.join('\n'), /extra top-level directory \(unknown source\): rogue/);
    rmSync(rogueDir, { recursive: true, force: true });
    const target = join(dir, 'knowledge', 'upstream', 'blood-core', 'README.md');
    const original = readFileSync(target, 'utf8');
    writeFileSync(target, original.replace('Blood', 'BLOOD'));
    const tampered = validateBundle({ root: dir });
    assert.equal(tampered.ok, false);
    assert.match(tampered.errors.join('\n'), /sha mismatch/);
  });
});
