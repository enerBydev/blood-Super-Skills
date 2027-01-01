import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { P } from '../tools/lib.mjs';

const root = P.root;
const expectVersion = readFileSync(join(root, 'VERSION'), 'utf8').trim();
const npmProbe = spawnSync('npm', ['--version'], { encoding: 'utf8' });
const tarProbe = spawnSync('tar', ['--version'], { encoding: 'utf8' });
const skip = npmProbe.status !== 0
  ? 'npm is not available; package smoke skipped'
  : (tarProbe.status !== 0 ? 'tar is not available; package smoke skipped' : false);

const REQUIRED_ENTRIES = [
  'package/package.json',
  'package/README.md',
  'package/AGENTS.md',
  'package/LICENSE',
  'package/install.sh',
  'package/docs/README.md',
  'package/mcp/server.mjs',
  'package/mcp/search.mjs',
  'package/mcp/build-index.mjs',
  'package/tools/cli.mjs',
  'package/tools/lib.mjs',
  'package/tools/register-mcp.mjs',
  'package/tools/smoke-mcp.mjs',
  'package/tools/provenance.mjs',
  'package/tools/scan.mjs',
  'package/tools/evals.mjs',
  'package/tools/observability/checks.mjs',
  'package/shared/source-lock.json',
  'package/shared/sources.json',
  'package/shared/routing.json',
  'package/shared/guide-topics.json',
  'package/shared/scan-allowlist.json',
  'package/shared/quality-baseline.json',
  'package/knowledge/search-index.json',
  'package/knowledge/manifest.json',
  'package/knowledge/PROVENANCE.md',
  'package/knowledge/upstream/blood-core/docs/guide/ownership.md',
  'package/knowledge/community/2026-12-30-ecosystem-sources-dossier.md',
  'package/skills/bloodlang/SKILL.md',
  'package/skills/bloodlang-verify/SKILL.md',
  'package/adapters/opencode-mcp.json',
  'package/adapters/claude-mcp.json',
  'package/adapters/codex-config.toml.snippet',
  'package/adapters/AGENTS.md',
];

const REQUIRED_DIRS = ['skills/', 'knowledge/', 'shared/', 'mcp/', 'tools/', 'adapters/', 'docs/'];

function listExtracted(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const abs = join(dir, name);
    const st = statSync(abs);
    if (st.isDirectory()) listExtracted(abs, out);
    else if (st.isFile()) out.push(abs);
  }
  return out.sort();
}

describe('package smoke: npm pack tarball', () => {
  test('tarball is complete, excludes internals, and packaged CLI + MCP smoke run', { skip }, (t) => {
    const dir = mkdtempSync(join(tmpdir(), 'bloodlang-package-smoke-'));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    const home = join(dir, 'home');
    const obs = join(dir, 'obs');
    const npmCache = join(dir, 'npm-cache');
    mkdirSync(home, { recursive: true });
    mkdirSync(obs, { recursive: true });

    const env = { ...process.env, HOME: home, XDG_CONFIG_HOME: join(home, '.config'), BLOODLANG_OBSERVABILITY_DIR: obs, npm_config_cache: npmCache };
    const pack = spawnSync('npm', ['pack', '--json', '--pack-destination', dir], {
      cwd: root, env, encoding: 'utf8', timeout: 120000, maxBuffer: 16 * 1024 * 1024,
    });
    assert.equal(pack.status, 0, pack.stderr || pack.stdout);
    let parsedPack;
    try { parsedPack = JSON.parse(pack.stdout); } catch (e) { assert.fail('npm pack --json output is not JSON: ' + pack.stdout.slice(0, 500)); }
    const packInfo = Array.isArray(parsedPack) ? parsedPack[0] : (parsedPack[0] ?? Object.values(parsedPack)[0]);
    assert.equal(packInfo.name, 'blood-super-skills');
    assert.equal(packInfo.version, expectVersion);
    const tgzs = readdirSync(dir).filter((name) => name.endsWith('.tgz'));
    assert.equal(tgzs.length, 1, 'expected exactly one tarball');
    const tgzPath = join(dir, tgzs[0]);
    const tgzSize = statSync(tgzPath).size;
    assert.ok(tgzSize > 1024 * 1024, 'tarball unexpectedly small: ' + tgzSize);
    assert.ok(tgzSize < 25 * 1024 * 1024, 'tarball unexpectedly large: ' + tgzSize);

    const list = spawnSync('tar', ['-tzf', tgzPath], { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
    assert.equal(list.status, 0, list.stderr);
    const entries = list.stdout.split('\n').filter(Boolean);
    assert.ok(entries.length > 500, 'tarball entry count too small: ' + entries.length);
    for (const entry of entries) {
      assert.ok(entry.startsWith('package/'), 'entry must be under package/: ' + entry);
      assert.ok(!entry.split('/').includes('..'), 'entry must not contain traversal: ' + entry);
      assert.ok(!entry.split('/').includes('.git'), 'tarball must not include .git metadata: ' + entry);
      const base = entry.slice('package/'.length);
      assert.ok(!base.startsWith('docs/internal/'), 'tarball must not include internal docs: ' + entry);
      assert.ok(!base.startsWith('reports/'), 'tarball must not include reports: ' + entry);
      assert.ok(!base.startsWith('.github/'), 'tarball must not include root .github: ' + entry);
      assert.ok(!base.startsWith('tests/'), 'tarball must not include tests: ' + entry);
      assert.ok(!base.startsWith('evals/'), 'tarball must not include evals: ' + entry);
      assert.ok(!base.startsWith('node_modules/'), 'tarball must not include node_modules: ' + entry);
      assert.ok(!base.startsWith('.bloodlang/'), 'tarball must not include local traces: ' + entry);
      assert.ok(!/\.bak-bloodlang/.test(base), 'tarball must not include backups: ' + entry);
    }
    for (const required of REQUIRED_ENTRIES) assert.ok(entries.includes(required), 'tarball missing ' + required);
    for (const prefix of REQUIRED_DIRS) assert.ok(entries.some((e) => e.startsWith('package/' + prefix)), 'tarball missing dir ' + prefix);
    assert.ok(entries.includes('package/docs/README.md'), 'docs/README.md must ship');
    const docsPublicReady = existsSync(join(root, 'docs', 'public', 'README.md')) && existsSync(join(root, 'docs', 'public', 'architecture', 'ARCHITECTURE.md'));
    if (docsPublicReady) {
      for (const rel of ['package/docs/public/README.md', 'package/docs/public/architecture/ARCHITECTURE.md']) {
        assert.ok(entries.includes(rel), 'initialized docs/public must ship ' + rel);
      }
      const publicDocs = entries.filter((e) => e.startsWith('package/docs/public/'));
      assert.ok(publicDocs.length >= 10, 'package/docs/public should be non-empty/complete: ' + publicDocs.length);
      assert.ok(!entries.some((e) => e.startsWith('package/docs/internal/')), 'docs/internal must never ship');
      assert.ok(!entries.some((e) => e.includes('/.git/') || e.endsWith('/.git')), 'no .git metadata under docs or anywhere');
    } else {
      assert.ok(!entries.some((e) => e.startsWith('package/docs/internal/')), 'docs/internal must never ship even without docs/public');
      assert.ok(!entries.some((e) => e.startsWith('package/docs/public/')), 'uninitialized docs/public should not ship partial files');
    }

    const extractDir = join(dir, 'extract');
    mkdirSync(extractDir);
    const extract = spawnSync('tar', ['-xzf', tgzPath, '-C', extractDir], { encoding: 'utf8' });
    assert.equal(extract.status, 0, extract.stderr);
    const pkgDir = join(extractDir, 'package');
    assert.ok(existsSync(join(pkgDir, 'package.json')));
    const pkgJson = JSON.parse(readFileSync(join(pkgDir, 'package.json'), 'utf8'));
    assert.equal(pkgJson.name, 'blood-super-skills');
    assert.equal(pkgJson.version, expectVersion);
    assert.equal(pkgJson.engines.node, '>=20');
    assert.equal(pkgJson.bin.bloodlang, 'tools/cli.mjs');
    assert.equal(pkgJson.bin['blood-super-skills'], 'tools/cli.mjs');
    assert.ok(!pkgJson.dependencies || Object.keys(pkgJson.dependencies).length === 0, 'no runtime dependencies');
    assert.ok(!pkgJson.devDependencies || Object.keys(pkgJson.devDependencies).length === 0, 'no dev dependencies');
    assert.ok(!pkgJson.optionalDependencies || Object.keys(pkgJson.optionalDependencies).length === 0, 'no optional dependencies');
    assert.ok(!pkgJson.peerDependencies || Object.keys(pkgJson.peerDependencies).length === 0, 'no peer dependencies');
    assert.equal(pkgJson.scripts['package:smoke'], 'node --test tests/package.test.mjs');
    assert.ok(statSync(join(pkgDir, 'install.sh')).mode & 0o111, 'install.sh stays executable in tarball');

    const absoluteHits = [];
    for (const abs of listExtracted(pkgDir)) {
      if (!/\.(md|mdx|json|mjs|js|cjs|sh|toml|txt|ya?ml)$/i.test(abs)) continue;
      const text = readFileSync(abs, 'utf8');
      if (text.includes('/home/enerby')) absoluteHits.push(abs.slice(pkgDir.length + 1));
    }
    assert.deepEqual(absoluteHits, [], 'packaged files must not contain author-local absolute paths');

    const runPkg = (args) => spawnSync(process.execPath, [join(pkgDir, 'tools', 'cli.mjs'), ...args], {
      cwd: pkgDir, env, encoding: 'utf8', timeout: 60000, maxBuffer: 16 * 1024 * 1024,
    });

    const status = runPkg(['status']);
    assert.equal(status.status, 0, status.stderr);
    assert.equal(status.stderr, '');
    const statusJson = JSON.parse(status.stdout);
    assert.equal(statusJson.skill, 'blood-super-skills');
    assert.equal(statusJson.version, expectVersion);
    assert.match(statusJson.bloodLatest, /^v0\.0\.\d+$/);
    assert.ok(statusJson.index.sections > 2000);
    assert.ok(statusJson.lockedSources >= 14);

    const search = runPkg(['search', 'ownership view', '--scope', 'guide', '--limit', '2', '--json']);
    assert.equal(search.status, 0, search.stderr);
    assert.equal(search.stderr, '');
    const hits = JSON.parse(search.stdout);
    assert.equal(hits.length, 2);
    for (const hit of hits) {
      assert.ok(hit.path.includes('/docs/guide/'));
      assert.equal(typeof hit.snippet, 'string');
    }

    const readOk = runPkg(['read', 'skills/bloodlang/SKILL.md', '--max-chars', '40']);
    assert.equal(readOk.status, 0, readOk.stderr);
    assert.match(readOk.stdout, /…\[truncated\]/);
    const readDenied = runPkg(['read', 'package.json']);
    assert.equal(readDenied.status, 2);
    assert.equal(readDenied.stdout, '');
    assert.match(readDenied.stderr, /read allowlist/);

    const smoke = spawnSync(process.execPath, [join(pkgDir, 'tools', 'smoke-mcp.mjs')], {
      cwd: pkgDir, env, encoding: 'utf8', timeout: 60000,
    });
    assert.equal(smoke.status, 0, smoke.stderr || smoke.stdout);
    assert.equal(smoke.stderr, '');
    assert.match(smoke.stdout, /^MCP STDIO SMOKE OK$/m);
    assert.match(smoke.stdout, /tools: bloodlang_search, bloodlang_read, bloodlang_guide, bloodlang_route, bloodlang_status/);

    const scan = runPkg(['scan', '--strict']);
    assert.equal(scan.status, 0, scan.stderr || scan.stdout);
    assert.equal(scan.stderr, '');
    assert.match(scan.stdout, /scan: .* -> OK/);

    const doctor = runPkg(['doctor', '--json']);
    assert.equal(doctor.status, 0, doctor.stderr || doctor.stdout);
    assert.equal(doctor.stderr, '');
    const doctorJson = JSON.parse(doctor.stdout);
    assert.equal(doctorJson.ok, true);
    assert.equal(doctorJson.bundle.ok, true);
    assert.equal(doctorJson.index.ok, true);
    assert.equal(doctorJson.provenance.ok, true);
    assert.equal(doctorJson.mcp.toolCount, 5);
  });
});
