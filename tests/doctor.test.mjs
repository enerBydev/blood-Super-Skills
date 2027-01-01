import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { P } from '../tools/lib.mjs';

const root = P.root;
const expectVersion = readFileSync(join(root, 'VERSION'), 'utf8').trim();
const cli = join(root, 'tools', 'cli.mjs');

function writeRel(base, rel, content) {
  const abs = join(base, rel);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, content, 'utf8');
}

function runDoctor(args, { home, xdg } = {}) {
  const obsDir = mkdtempSync(join(tmpdir(), 'bloodlang-doctor-obs-'));
  const env = { ...process.env, BLOODLANG_OBSERVABILITY_DIR: obsDir };
  if (home !== undefined) {
    env.HOME = home;
    env.XDG_CONFIG_HOME = xdg ?? join(home, '.config');
  }
  try {
    return spawnSync(process.execPath, [cli, 'doctor', ...args], {
      cwd: root,
      env,
      encoding: 'utf8',
      timeout: 60000,
    });
  } finally {
    rmSync(obsDir, { recursive: true, force: true });
  }
}

function tempDir(t, prefix) {
  const dir = mkdtempSync(join(tmpdir(), prefix));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  return dir;
}

describe('bloodlang doctor --json', () => {
  test('reports healthy core checks, docs, harness detection and deterministic JSON', (t) => {
    const home = tempDir(t, 'bloodlang-doctor-home-');
    writeRel(home, '.config/opencode/opencode.json', '// user comment\n{\n  "theme": "dark", // inline\n  "mcp": {\n    "servers": {\n      "bloodlang": { "type": "local", "command": ["node", "/x/mcp/server.mjs"], },\n    },\n  },\n}\n');
    writeRel(home, '.claude.json', JSON.stringify({ mcpServers: { bloodlang: { command: 'node', args: ['/x/mcp/server.mjs'] } } }));
    writeRel(home, '.codex/config.toml', '[mcp_servers.other]\ncommand = "x"\n\n[mcp_servers.bloodlang]\ncommand = "node"\nargs = ["/x/mcp/server.mjs"]\n');
    writeRel(home, '.cursor/mcp.json', JSON.stringify({ mcpServers: { bloodlang: { command: 'node', args: ['/x/mcp/server.mjs'] } } }));

    const res = runDoctor(['--json'], { home });
    assert.equal(res.status, 0, res.stderr || res.stdout);
    assert.equal(res.stderr, '');
    const report = JSON.parse(res.stdout);
    assert.equal(report.schema, 1);
    assert.equal(report.kind, 'bloodlang-doctor-report');
    assert.equal(report.ok, true);
    assert.equal(report.node.ok, true);
    assert.equal(report.node.required, '>=20');
    assert.match(report.node.version, /^\d+\.\d+\.\d+/);
    assert.ok(report.node.major >= 20);
    assert.equal(report.bundle.ok, true);
    assert.equal(report.bundle.version, expectVersion);
    assert.match(report.bundle.bloodLatest, /^v0\.0\.\d+$/);
    assert.equal(report.bundle.skills, 6);
    assert.ok(report.bundle.sources >= 14);
    assert.equal(report.bundle.error, null);
    assert.equal(report.index.ok, true);
    assert.ok(report.index.sections > 2000);
    assert.equal(report.index.sections, report.index.freshSections);
    assert.equal(report.index.error, null);
    assert.equal(report.provenance.ok, true);
    assert.ok(report.provenance.sources >= 14);
    assert.equal(report.provenance.filesVerified, report.provenance.filesLocked);
    assert.ok(report.provenance.filesVerified > 400);
    assert.ok(report.provenance.bytesVerified > 0);
    assert.equal(report.provenance.errorCount, 0);
    assert.equal(report.provenance.error, null);
    for (const name of ['public', 'internal']) {
      assert.equal(typeof report.docs[name].present, 'boolean');
      assert.equal(typeof report.docs[name].initialized, 'boolean');
    }
    for (const id of ['opencode', 'claude', 'codex', 'cursor']) {
      assert.equal(report.harnesses[id].present, true, id);
      assert.equal(report.harnesses[id].registered, true, id);
      assert.ok(report.harnesses[id].config.startsWith('~/'), id);
    }
    assert.equal(report.mcp.ok, true);
    assert.equal(report.mcp.toolCount, 5);
    assert.deepEqual(report.mcp.tools, ['bloodlang_search', 'bloodlang_read', 'bloodlang_guide', 'bloodlang_route', 'bloodlang_status']);
    assert.ok(!/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(res.stdout), 'doctor JSON must not contain timestamps');
    assert.ok(!res.stdout.includes(home), 'doctor JSON must not leak the absolute HOME path');

    const again = runDoctor(['--json'], { home });
    assert.equal(again.status, 0, again.stderr);
    assert.equal(again.stdout, res.stdout, 'doctor JSON must be deterministic');
  });

  test('absent HOME configs do not fail doctor; malformed/partial configs are reported honestly', (t) => {
    const emptyHome = tempDir(t, 'bloodlang-doctor-empty-');
    const absent = runDoctor(['--json'], { home: emptyHome });
    assert.equal(absent.status, 0, absent.stderr || absent.stdout);
    const absentReport = JSON.parse(absent.stdout);
    assert.equal(absentReport.ok, true);
    for (const id of ['opencode', 'claude', 'codex', 'cursor']) {
      assert.equal(absentReport.harnesses[id].present, false, id);
      assert.equal(absentReport.harnesses[id].registered, false, id);
    }

    const badHome = tempDir(t, 'bloodlang-doctor-bad-');
    writeRel(badHome, '.config/opencode/opencode.json', '{ not valid json');
    writeRel(badHome, '.claude.json', '[]');
    writeRel(badHome, '.codex/config.toml', '[mcp_servers.other]\ncommand = "x"\n');
    writeRel(badHome, '.cursor/mcp.json', JSON.stringify({ mcpServers: {} }));
    const bad = runDoctor(['--json'], { home: badHome });
    assert.equal(bad.status, 0, bad.stderr || bad.stdout);
    const badReport = JSON.parse(bad.stdout);
    assert.equal(badReport.ok, true);
    for (const id of ['opencode', 'claude', 'codex', 'cursor']) {
      assert.equal(badReport.harnesses[id].present, true, id);
      assert.equal(badReport.harnesses[id].registered, false, id);
    }
  });

  test('fails with structured checks on incomplete/empty bundle roots', (t) => {
    const empty = tempDir(t, 'bloodlang-doctor-blank-');
    const res = runDoctor(['--json', '--root', empty], { home: tempDir(t, 'bloodlang-doctor-h2-') });
    assert.equal(res.status, 1, res.stderr);
    assert.equal(res.stderr, '');
    const report = JSON.parse(res.stdout);
    assert.equal(report.ok, false);
    assert.equal(report.node.ok, true);
    assert.equal(report.bundle.ok, false);
    assert.equal(typeof report.bundle.error, 'string');
    assert.equal(report.bundle.skills, 0);
    assert.equal(report.provenance.ok, false);
    assert.ok(report.provenance.errorCount > 0);
    assert.equal(report.index.ok, false);
    assert.equal(typeof report.index.error, 'string');
    assert.equal(report.docs.public.present, false);
    assert.equal(report.docs.internal.present, false);
    assert.equal(report.mcp.ok, true);

    const partial = tempDir(t, 'bloodlang-doctor-partial-');
    writeRel(partial, 'package.json', JSON.stringify({ name: 'x', version: '0.1.0' }));
    writeRel(partial, 'knowledge/manifest.json', JSON.stringify({ bloodLatest: 'v0.0.28', counts: {} }));
    writeRel(partial, 'shared/source-lock.json', JSON.stringify({ schema: 1, sources: {} }));
    const partialRes = runDoctor(['--json', '--root', partial], { home: tempDir(t, 'bloodlang-doctor-h3-') });
    assert.equal(partialRes.status, 1);
    const partialReport = JSON.parse(partialRes.stdout);
    assert.equal(partialReport.ok, false);
    assert.equal(partialReport.bundle.ok, false, 'fewer than 6 skills / no locked sources must fail bundle check');
    assert.match(partialReport.bundle.error, /expected >=6 SKILL\.md/);
    assert.equal(partialReport.provenance.ok, false);
    assert.equal(partialReport.index.ok, false);
  });

  test('bundle check fails for empty skill dirs or invalid SKILL.md frontmatter', (t) => {
    const names = ['bloodlang', 'bloodlang-language', 'bloodlang-cli', 'bloodlang-compiler', 'bloodlang-verify', 'bloodlang-ecosystem'];
    const makeRoot = () => {
      const dir = tempDir(t, 'bloodlang-doctor-skills-');
      writeRel(dir, 'package.json', JSON.stringify({ name: 'fixture', version: '0.1.0' }));
      writeRel(dir, 'knowledge/manifest.json', JSON.stringify({ bloodLatest: 'v0.0.28', counts: {} }));
      writeRel(dir, 'shared/source-lock.json', JSON.stringify({ schema: 1, bloodLatest: 'v0.0.28', sources: { demo: { id: 'demo', repo: 'org/demo', branch: 'main', treeSha: 'a'.repeat(40), fileCount: 0, bytes: 0, files: [] } } }));
      writeRel(dir, 'shared/sources.json', JSON.stringify({ sources: [{ id: 'demo', repo: 'org/demo', branch: 'main' }] }));
      return dir;
    };
    const emptyDirs = makeRoot();
    for (const name of names) mkdirSync(join(emptyDirs, 'skills', name), { recursive: true });
    const emptyRes = runDoctor(['--json', '--root', emptyDirs], { home: tempDir(t, 'bloodlang-doctor-skills-h1-') });
    assert.equal(emptyRes.status, 1, emptyRes.stderr);
    const emptyReport = JSON.parse(emptyRes.stdout);
    assert.equal(emptyReport.ok, false);
    assert.equal(emptyReport.bundle.ok, false, 'six empty bloodlang* dirs must not pass bundle check');
    assert.equal(emptyReport.bundle.skills, 0);
    assert.match(emptyReport.bundle.error, /expected >=6 SKILL\.md, found 0/);

    const corrupt = makeRoot();
    const description = 'Concise fixture skill description that is long enough for frontmatter validation checks';
    for (const name of names) {
      writeRel(corrupt, `skills/${name}/SKILL.md`, `---\nname: ${name}\ndescription: ${description}\n---\n# ${name}\n`);
    }
    writeRel(corrupt, 'skills/bloodlang-language/SKILL.md', `---\nname: wrong-name\ndescription: short\n---\n# bad\n`);
    const corruptRes = runDoctor(['--json', '--root', corrupt], { home: tempDir(t, 'bloodlang-doctor-skills-h2-') });
    assert.equal(corruptRes.status, 1, corruptRes.stderr);
    const corruptReport = JSON.parse(corruptRes.stdout);
    assert.equal(corruptReport.bundle.ok, false);
    assert.equal(corruptReport.bundle.skills, 6);
    assert.match(corruptReport.bundle.error, /name "wrong-name" != dir "bloodlang-language"/);
  });

  test('human output works for OK and FAILED states and flags are validated', (t) => {
    const ok = runDoctor([], { home: tempDir(t, 'bloodlang-doctor-human-') });
    assert.equal(ok.status, 0, ok.stderr || ok.stdout);
    assert.equal(ok.stderr, '');
    assert.match(ok.stdout, /^node: ok /m);
    assert.match(ok.stdout, /^bundle: ok /m);
    assert.match(ok.stdout, /^index: ok /m);
    assert.match(ok.stdout, /^provenance: ok /m);
    assert.match(ok.stdout, /^docs: /m);
    assert.match(ok.stdout, /^harness opencode: /m);
    assert.match(ok.stdout, /^harness cursor: /m);
    assert.match(ok.stdout, /^mcp: ok tools=5 /m);
    assert.match(ok.stdout, /^doctor: OK$/m);

    const empty = tempDir(t, 'bloodlang-doctor-human-blank-');
    const bad = runDoctor(['--root', empty], { home: tempDir(t, 'bloodlang-doctor-human-h-') });
    assert.equal(bad.status, 1);
    assert.match(bad.stdout, /^node: ok /m);
    assert.match(bad.stdout, /^bundle: FAIL /m);
    assert.match(bad.stdout, /^index: FAIL /m);
    assert.match(bad.stdout, /^provenance: FAIL /m);
    assert.match(bad.stdout, /^docs: public=missing internal=missing$/m);
    assert.match(bad.stdout, /^doctor: FAILED$/m);

    for (const args of [['--bogus'], ['extra'], ['--root'], ['--root', join(tmpdir(), 'definitely-no-such-doctor-root')]]) {
      const res = runDoctor(args, { home: tempDir(t, 'bloodlang-doctor-flags-') });
      assert.equal(res.status, 2, args.join(' ') + ' -> ' + res.status + ' ' + res.stderr);
      assert.notEqual(res.stderr, '');
    }
    assert.match(runDoctor(['--bogus']).stderr, /unknown flag: --bogus/);
    assert.match(runDoctor(['--root']).stderr, /--root requires a value/);
  });
});
