import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  cpSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { P, readJson, resolveReadPath, isAllowedReadPath, BundlePathError } from '../tools/lib.mjs';
import { handleMessage, TOOLS } from '../mcp/server.mjs';

const root = P.root;
const cli = join(root, 'tools', 'cli.mjs');

function writeRel(base, rel, content) {
  const abs = join(base, rel);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, content, 'utf8');
}

function runCli(args) {
  const obsDir = mkdtempSync(join(tmpdir(), 'bloodlang-allowlist-cli-'));
  try {
    return spawnSync(process.execPath, [cli, ...args], {
      cwd: root,
      env: { ...process.env, BLOODLANG_OBSERVABILITY_DIR: obsDir },
      encoding: 'utf8',
      timeout: 60000,
    });
  } finally {
    rmSync(obsDir, { recursive: true, force: true });
  }
}

async function callTool(name, args) {
  return handleMessage({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name, arguments: args } }, { trace: false });
}

async function toolJson(name, args) {
  const res = await callTool(name, args);
  assert.ok(res.result, 'tool failed: ' + JSON.stringify(res.error));
  return JSON.parse(res.result.content[0].text);
}

async function expectDenied(name, args, pattern) {
  const res = await callTool(name, args);
  assert.ok(res.error, 'expected error for ' + name + ' ' + JSON.stringify(args));
  assert.equal(res.error.code, -32602, JSON.stringify(args));
  assert.equal(res.result, undefined);
  if (pattern) assert.match(res.error.message, pattern);
  return res.error;
}

describe('read allowlist: shared lib and symlink jail', () => {
  test('isAllowedReadPath only accepts the documented roots and PROVENANCE', () => {
    for (const p of [
      'skills/bloodlang/SKILL.md',
      'knowledge/upstream/blood-core/docs/guide/ownership.md',
      'knowledge/community/2026-12-30-ecosystem-sources-dossier.md',
      'knowledge/PROVENANCE.md',
    ]) assert.equal(isAllowedReadPath(p), true, p);
    for (const p of [
      '', 'skills/', 'knowledge/upstream/', 'knowledge/community/',
      'shared/sources.json', 'tools/cli.mjs', 'tests/contract-mcp.test.mjs', 'docs/README.md',
      'package.json', 'install.sh', 'evals/routing.json', 'knowledge/manifest.json',
      '../etc/passwd', 'skills/../package.json', 'skills/a\u0000b', 'skills\\x', 'guide/ownership', null, 42,
    ]) assert.equal(isAllowedReadPath(p), false, String(p));
  });

  test('resolveReadPath enforces lexical + realpath allowlist against symlinks in a temp root', (t) => {
    const base = mkdtempSync(join(tmpdir(), 'bloodlang-read-root-'));
    const realBase = realpathSync(base);
    const outside = mkdtempSync(join(tmpdir(), 'bloodlang-read-outside-'));
    t.after(() => { rmSync(base, { recursive: true, force: true }); rmSync(outside, { recursive: true, force: true }); });
    writeRel(base, 'skills/a.md', '# skill\n');
    mkdirSync(join(base, 'skills', 'sub'), { recursive: true });
    writeRel(base, 'knowledge/PROVENANCE.md', '# provenance\n');
    writeRel(base, 'knowledge/upstream/blood-core/docs/guide/ownership.md', '# ownership\n');
    writeRel(base, 'knowledge/community/doc.md', '# community\n');
    writeRel(base, 'shared/sources.json', '{"secret":true}\n');
    writeRel(outside, 'secret.txt', 'OUTSIDE_SECRET\n');
    symlinkSync('../shared/sources.json', join(base, 'skills', 'file-link.md'));
    symlinkSync('../shared', join(base, 'skills', 'dir-link'));
    symlinkSync(join(outside, 'secret.txt'), join(base, 'skills', 'out-link.md'));
    symlinkSync('../knowledge/PROVENANCE.md', join(base, 'skills', 'prov-link.md'));
    symlinkSync(join(outside, 'secret.txt'), join(base, 'knowledge', 'upstream', 'escape.md'));
    symlinkSync(join(outside, 'secret.txt'), join(base, 'root-link.md'));

    assert.equal(resolveReadPath(base, 'skills/a.md'), join(realBase, 'skills', 'a.md'));
    assert.equal(resolveReadPath(base, 'knowledge/PROVENANCE.md'), join(realBase, 'knowledge', 'PROVENANCE.md'));
    assert.equal(resolveReadPath(base, 'knowledge/upstream/blood-core/docs/guide/ownership.md'), join(realBase, 'knowledge', 'upstream', 'blood-core', 'docs', 'guide', 'ownership.md'));
    assert.equal(resolveReadPath(base, 'knowledge/community/doc.md'), join(realBase, 'knowledge', 'community', 'doc.md'));
    assert.equal(resolveReadPath(base, 'guide/ownership'), join(realBase, 'knowledge', 'upstream', 'blood-core', 'docs', 'guide', 'ownership.md'));
    assert.equal(resolveReadPath(base, 'guide/OWNERSHIP.md'), join(realBase, 'knowledge', 'upstream', 'blood-core', 'docs', 'guide', 'ownership.md'));
    assert.equal(resolveReadPath(base, 'skills/prov-link.md'), join(realBase, 'knowledge', 'PROVENANCE.md'));

    assert.throws(() => resolveReadPath(base, 'skills/file-link.md'), (e) => e instanceof BundlePathError && e.kind === 'forbidden' && /allowlist/.test(e.message));
    assert.throws(() => resolveReadPath(base, 'skills/dir-link/sources.json'), (e) => e instanceof BundlePathError && e.kind === 'forbidden');
    assert.throws(() => resolveReadPath(base, 'skills/out-link.md'), (e) => e instanceof BundlePathError && /escapes the knowledge root/.test(e.message));
    assert.throws(() => resolveReadPath(base, 'knowledge/upstream/escape.md'), (e) => e instanceof BundlePathError && /escapes the knowledge root/.test(e.message));
    assert.throws(() => resolveReadPath(base, 'skills'), (e) => e instanceof BundlePathError && e.kind === 'forbidden' && /allowlist/.test(e.message));
    assert.throws(() => resolveReadPath(base, 'skills/sub'), (e) => e instanceof BundlePathError && /not a file/.test(e.message));
    assert.throws(() => resolveReadPath(base, 'skills/missing.md'), (e) => e instanceof BundlePathError && e.kind === 'not-found' && /not found: skills\/missing\.md/.test(e.message));
    for (const disallowed of [
      'docs/public/README.md', 'docs/internal/README.md', 'shared/sources.json',
      'tools/cli.mjs', 'README.md', 'package.json', 'evals/routing.json', 'no-such-file.md',
      'root-link.md',
    ]) {
      assert.throws(
        () => resolveReadPath(base, disallowed),
        (e) => e instanceof BundlePathError && e.kind === 'forbidden' && /allowlist/.test(e.message),
        disallowed,
      );
    }
    assert.throws(() => resolveReadPath(base, 'skills/a.md\u0000'), (e) => e instanceof BundlePathError && /NUL/.test(e.message));
    assert.throws(() => resolveReadPath(base, 'skills/' + 'a'.repeat(600)), (e) => e instanceof BundlePathError && /too long/.test(e.message));
    assert.throws(() => resolveReadPath(base, '../../etc/passwd'), (e) => e instanceof BundlePathError && /traversal/.test(e.message));
    assert.throws(() => resolveReadPath(base, '/etc/passwd'), (e) => e instanceof BundlePathError && /absolute/.test(e.message));
  });
});

describe('MCP bloodlang_read allowlist and strict validation', () => {
  test('allowed reads work: skills, upstream, community, PROVENANCE and guide alias', async () => {
    const skillRel = 'skills/bloodlang/SKILL.md';
    assert.equal((await toolJson('bloodlang_read', { path: skillRel })).content, readFileSync(join(root, skillRel), 'utf8'));
    const provRel = 'knowledge/PROVENANCE.md';
    assert.equal((await toolJson('bloodlang_read', { path: provRel })).content, readFileSync(join(root, provRel), 'utf8'));
    const upRel = 'knowledge/upstream/blood-core/docs/guide/ownership.md';
    assert.equal((await toolJson('bloodlang_read', { path: upRel })).content, readFileSync(join(root, upRel), 'utf8'));
    const commRel = 'knowledge/community/2026-12-30-ecosystem-sources-dossier.md';
    const comm = await toolJson('bloodlang_read', { path: commRel });
    const commFull = readFileSync(join(root, commRel), 'utf8');
    assert.ok(comm.content.startsWith(commFull.slice(0, 500)));
    assert.equal(comm.path, commRel);
    const alias = await toolJson('bloodlang_read', { path: 'guide/ownership' });
    assert.equal(alias.content, readFileSync(join(root, upRel), 'utf8'));
    assert.equal((await toolJson('bloodlang_read', { path: 'guide/ownership.md' })).content, alias.content);
    assert.equal((await toolJson('bloodlang_read', { path: 'guide/OWNERSHIP' })).content, alias.content);
  });

  test('disallowed existing repo files are rejected with -32602 and no content', async () => {
    const forbidden = [
      'shared/sources.json', 'shared/routing.json', 'shared/guide-topics.json',
      'tools/cli.mjs', 'tools/lib.mjs', 'tests/contract-mcp.test.mjs', 'scripts/audit-files.mjs',
      'docs/README.md', 'docs/public/README.md', 'docs/internal/README.md', 'package.json', 'install.sh',
      '.gitignore', '.github/workflows/ci.yml', '.mcp.json',
      'evals/routing.json', 'knowledge/manifest.json',
      'knowledge/search-index.json', 'knowledge/_meta/releases.json',
      'README.md', 'AGENTS.md', 'LICENSE', 'mcp/server.mjs', 'adapters/AGENTS.md',
      'no-such-file.md', 'shared/missing.json',
    ];
    for (const p of forbidden) {
      const err = await expectDenied('bloodlang_read', { path: p }, /read allowlist/);
      assert.ok(!JSON.stringify(err).includes('SECRET'), p);
    }
  });

  test('path traversal, absolute paths, NUL, directories and overflow are rejected', async () => {
    for (const p of [
      '../../etc/passwd', '/etc/passwd', join(root, 'README.md'), 'skills/../package.json',
      'knowledge/upstream/../manifest.json', 'knowledge/upstream/blood-core/../../../../etc/passwd',
      'knowledge\\..\\README.md', 'skills/\u0000x', 'knowledge/upstream/README.md\u0000',
      './skills/../package.json', 'guide/../package.json', 'guide/../../etc/passwd',
      'guide/ownership/../../package.json', 'knowledge/PROVENANCE.md/../manifest.json',
      '%2e%2e/package.json', 'skills/%2e%2e/package.json', 'guide/%2e%2e/package.json',
      'skills/' + 'a'.repeat(600), '.git/HEAD', '.git/config',
    ]) {
      await expectDenied('bloodlang_read', { path: p });
    }
    await expectDenied('bloodlang_read', { path: '../../etc/passwd' }, /traversal/);
    await expectDenied('bloodlang_read', { path: '/etc/passwd' }, /absolute paths/);
    await expectDenied('bloodlang_read', { path: 'skills/\u0000x' }, /NUL/);
    await expectDenied('bloodlang_read', { path: 'skills' }, /read allowlist/);
    await expectDenied('bloodlang_read', { path: 'knowledge' }, /read allowlist/);
    await expectDenied('bloodlang_read', { path: 'knowledge/upstream' }, /read allowlist/);
    await expectDenied('bloodlang_read', { path: 'skills/bloodlang' }, /not a file|cannot read/);
    await expectDenied('bloodlang_read', { path: 'knowledge/upstream/blood-core/docs/guide/missing-card.md' }, /cannot read/);
  });


  test('strict schemas/bounds align: query 1..2000, limit 1..50, route 1..2000, guide <=64, dynamic topics', async () => {
    const topics = readJson(join(root, 'shared', 'guide-topics.json')).topics.map(([id]) => id);
    const guideTool = TOOLS.find((t) => t.name === 'bloodlang_guide');
    for (const id of [...topics, 'http', 'resilience', 'telemetry', 'list']) {
      assert.ok(guideTool.description.includes(id), 'guide description missing ' + id);
      assert.ok(guideTool.inputSchema.properties.topic.description.includes(id), 'topic schema description missing ' + id);
    }
    assert.equal(guideTool.inputSchema.properties.topic.maxLength, 64);
    const searchTool = TOOLS.find((t) => t.name === 'bloodlang_search');
    assert.equal(searchTool.inputSchema.properties.query.maxLength, 2000);
    assert.equal(searchTool.inputSchema.properties.limit.minimum, 1);
    assert.equal(searchTool.inputSchema.properties.limit.maximum, 50);
    assert.equal(TOOLS.find((t) => t.name === 'bloodlang_route').inputSchema.properties.task.maxLength, 2000);
    assert.equal(TOOLS.find((t) => t.name === 'bloodlang_read').inputSchema.properties.maxChars.minimum, 500);
    assert.equal(TOOLS.find((t) => t.name === 'bloodlang_read').inputSchema.properties.maxChars.maximum, 60000);

    assert.equal((await toolJson('bloodlang_search', { query: 'a'.repeat(2000) })).count, 0);
    await expectDenied('bloodlang_search', { query: 'a'.repeat(2001) }, /query too long/);
    assert.equal((await toolJson('bloodlang_route', { task: 'a'.repeat(2000) })).skill, 'bloodlang');
    await expectDenied('bloodlang_route', { task: 'a'.repeat(2001) }, /task too long/);
    await expectDenied('bloodlang_guide', { topic: 'a'.repeat(65) }, /topic too long/);
    await expectDenied('bloodlang_guide', { topic: ' ' + 'a'.repeat(64) }, /topic too long/);
    await expectDenied('bloodlang_guide', { topic: 'a'.repeat(64) }, /unknown guide topic/);
    await expectDenied('bloodlang_read', { path: 'skills/bloodlang/SKILL.md', maxChars: 499 }, /maxChars/);
    await expectDenied('bloodlang_read', { path: 'skills/bloodlang/SKILL.md', maxChars: 60001 }, /maxChars/);
  });
});

describe('CLI read allowlist and flag policy', () => {
  test('read enforces the same allowlist and realpath jail as MCP', () => {
    const allowed = ['skills/bloodlang/SKILL.md', 'knowledge/PROVENANCE.md', 'knowledge/upstream/blood-core/docs/guide/ownership.md', 'knowledge/community/2026-12-30-ecosystem-sources-dossier.md', 'guide/ownership', 'guide/ownership.md'];
    for (const p of allowed) {
      const res = runCli(['read', p]);
      assert.equal(res.status, 0, p + ': ' + res.stderr);
      assert.equal(res.stderr, '');
      assert.ok(res.stdout.length > 0, p);
    }
    assert.match(runCli(['read', 'guide/ownership']).stdout, /ownership|borrow/i);

    for (const p of [
      'shared/sources.json', 'tools/cli.mjs', 'package.json', 'install.sh', 'tests/contract-mcp.test.mjs',
      'docs/README.md', 'docs/public/README.md', 'docs/internal/README.md', 'evals/routing.json', 'knowledge/manifest.json',
      'knowledge/_meta/releases.json', '.github/workflows/ci.yml', 'README.md',
      'mcp/server.mjs', 'adapters/AGENTS.md', 'no-such-file.md', 'shared/missing.json',
    ]) {
      const res = runCli(['read', p]);
      assert.equal(res.status, 2, p);
      assert.equal(res.stdout, '', p);
      assert.match(res.stderr, /read allowlist/, p);
    }
    for (const p of ['../../etc/passwd', '/etc/passwd', 'skills/../package.json', 'knowledge\\..\\README.md', join(root, 'README.md'), 'guide/../package.json', '.git/HEAD']) {
      const res = runCli(['read', p]);
      assert.equal(res.status, 2, p);
      assert.equal(res.stdout, '', p);
      assert.notEqual(res.stderr, '', p);
    }
    assert.match(runCli(['read', '../../etc/passwd']).stderr, /traversal/);
    assert.match(runCli(['read', '/etc/passwd']).stderr, /absolute paths/);
    const skillsDir = runCli(['read', 'skills']);
    assert.equal(skillsDir.status, 2);
    assert.equal(skillsDir.stdout, '');
    assert.match(skillsDir.stderr, /read allowlist/);
    const missingAllowed = runCli(['read', 'skills/no-such-file.md']);
    assert.equal(missingAllowed.status, 2);
    assert.equal(missingAllowed.stdout, '');
    assert.match(missingAllowed.stderr, /not found: skills\/no-such-file\.md/);
    const allowedDir = runCli(['read', 'skills/bloodlang']);
    assert.equal(allowedDir.status, 2);
    assert.equal(allowedDir.stdout, '');
    assert.match(allowedDir.stderr, /not found: skills\/bloodlang/);


    for (const args of [
      ['read', 'skills/bloodlang/SKILL.md', '--max-chars', '0'],
      ['read', 'skills/bloodlang/SKILL.md', '--max-chars', '60001'],
      ['read', 'skills/bloodlang/SKILL.md', '--max-chars', 'abc'],
      ['read', 'skills/bloodlang/SKILL.md', '--bogus'],
      ['read', 'skills/bloodlang/SKILL.md', 'extra'],
    ]) {
      const bad = runCli(args);
      assert.equal(bad.status, 2, args.join(' '));
      assert.notEqual(bad.stderr, '');
    }
    const truncated = runCli(['read', 'skills/bloodlang/SKILL.md', '--max-chars', '20']);
    assert.equal(truncated.status, 0, truncated.stderr);
    assert.match(truncated.stdout, /…\[truncated\]/);
  });

  test('help/--help/-h accept no args and sync/mcp reject flags and extras', () => {
    for (const arg of ['help', '--help', '-h']) {
      const ok = runCli([arg]);
      assert.equal(ok.status, 0, ok.stderr);
      assert.match(ok.stdout, /Usage:/);
      assert.match(ok.stdout, /bloodlang doctor/);
      assert.match(ok.stdout, /read allowlisted|allowlisted bundled|allowlist/i);
    }
    for (const args of [
      ['help', '-x'], ['help', 'extra'], ['--help', '--bogus'], ['-h', 'extra'],
      ['sync', '--bogus'], ['sync', '-x'], ['sync', 'extra'], ['sync', '--help'],
      ['mcp', '-x'], ['mcp', '--bogus'], ['mcp', 'extra'],
    ]) {
      const bad = runCli(args);
      assert.equal(bad.status, 2, args.join(' '));
      assert.equal(bad.stdout, '', args.join(' '));
      assert.match(bad.stderr, /unknown flag|unexpected argument/, args.join(' '));
    }
    assert.match(runCli(['help', '-x']).stderr, /unknown flag: -x/);
    assert.match(runCli(['sync', '--bogus']).stderr, /unknown flag: --bogus/);
    assert.match(runCli(['mcp', '-x']).stderr, /unknown flag: -x/);
  });
});


function makeHermeticReadRoot(t) {
  const dir = mkdtempSync(join(tmpdir(), 'bloodlang-read-hermetic-'));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  for (const sub of ['tools', 'mcp', 'shared', 'skills']) {
    cpSync(join(root, sub), join(dir, sub), { recursive: true });
  }
  cpSync(join(root, 'package.json'), join(dir, 'package.json'));
  for (const rel of [
    'knowledge/PROVENANCE.md',
    'knowledge/upstream/blood-core/docs/guide/ownership.md',
    'knowledge/community/2026-12-30-ecosystem-sources-dossier.md',
  ]) {
    mkdirSync(dirname(join(dir, rel)), { recursive: true });
    cpSync(join(root, rel), join(dir, rel));
  }
  return dir;
}

function runHermeticCli(dir, args) {
  const obsDir = mkdtempSync(join(tmpdir(), 'bloodlang-read-hermetic-obs-'));
  try {
    return spawnSync(process.execPath, [join(dir, 'tools', 'cli.mjs'), ...args], {
      cwd: dir,
      env: { ...process.env, BLOODLANG_OBSERVABILITY_DIR: obsDir },
      encoding: 'utf8',
      timeout: 60000,
    });
  } finally {
    rmSync(obsDir, { recursive: true, force: true });
  }
}

function runHermeticMcp(dir, relPath) {
  const script = [
    'import { handleMessage } from ' + JSON.stringify(pathToFileURL(join(dir, 'mcp', 'server.mjs')).href) + ';',
    "const res = await handleMessage({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'bloodlang_read', arguments: { path: process.env.READ_PATH } } }, { trace: false });",
    'process.stdout.write(JSON.stringify(res));',
  ].join('\n');
  const res = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
    cwd: dir,
    env: { ...process.env, READ_PATH: relPath },
    encoding: 'utf8',
    timeout: 60000,
  });
  assert.equal(res.status, 0, res.stderr || res.stdout);
  return JSON.parse(res.stdout);
}

describe('read allowlist: hermetic no-submodule and public-only checkouts', () => {
  test('disallowed roots are denied before existence checks in no-submodule, public-only and full fixtures', (t) => {
    const dir = makeHermeticReadRoot(t);
    const deniedPaths = [
      'docs/public/README.md',
      'docs/internal/README.md',
      'shared/sources.json',
      'shared/missing.json',
      'package.json',
      'README.md',
      'no-such-file.md',
    ];

    const assertDenied = (stage) => {
      for (const rel of deniedPaths) {
        const cliRes = runHermeticCli(dir, ['read', rel]);
        assert.equal(cliRes.status, 2, stage + ' CLI ' + rel);
        assert.equal(cliRes.stdout, '', stage + ' CLI stdout ' + rel);
        assert.match(cliRes.stderr, /read allowlist/, stage + ' CLI ' + rel);
        const mcpRes = runHermeticMcp(dir, rel);
        assert.ok(mcpRes.error, stage + ' MCP expected error for ' + rel);
        assert.equal(mcpRes.error.code, -32602, stage + ' MCP ' + rel);
        assert.equal(mcpRes.result, undefined, stage + ' MCP result ' + rel);
        assert.match(mcpRes.error.message, /read allowlist/, stage + ' MCP ' + rel);
        assert.throws(
          () => resolveReadPath(dir, rel),
          (e) => e instanceof BundlePathError && e.kind === 'forbidden' && /allowlist/.test(e.message),
          stage + ' lib ' + rel,
        );
      }
    };

    const assertAllowed = (stage) => {
      const skillRel = 'skills/bloodlang/SKILL.md';
      const cliSkill = runHermeticCli(dir, ['read', skillRel]);
      assert.equal(cliSkill.status, 0, stage + ' CLI allowed: ' + cliSkill.stderr);
      assert.equal(cliSkill.stderr, '', stage);
      assert.ok(cliSkill.stdout.length > 0, stage);
      const mcpSkill = runHermeticMcp(dir, skillRel);
      assert.ok(mcpSkill.result, stage + ' MCP allowed');
      assert.equal(JSON.parse(mcpSkill.result.content[0].text).content, readFileSync(join(dir, skillRel), 'utf8'));
      const cliProv = runHermeticCli(dir, ['read', 'knowledge/PROVENANCE.md']);
      assert.equal(cliProv.status, 0, stage + ' CLI PROVENANCE: ' + cliProv.stderr);
      const cliGuide = runHermeticCli(dir, ['read', 'guide/ownership']);
      assert.equal(cliGuide.status, 0, stage + ' CLI guide: ' + cliGuide.stderr);
      assert.ok(cliGuide.stdout.length > 0, stage);

      const cliMissing = runHermeticCli(dir, ['read', 'skills/no-such-file.md']);
      assert.equal(cliMissing.status, 2, stage);
      assert.equal(cliMissing.stdout, '', stage);
      assert.match(cliMissing.stderr, /not found: skills\/no-such-file\.md/, stage);
      const mcpMissing = runHermeticMcp(dir, 'knowledge/upstream/blood-core/docs/guide/missing-card.md');
      assert.ok(mcpMissing.error, stage + ' MCP missing allowed');
      assert.equal(mcpMissing.error.code, -32602, stage);
      assert.match(mcpMissing.error.message, /cannot read/, stage);
      assert.throws(
        () => resolveReadPath(dir, 'skills/no-such-file.md'),
        (e) => e instanceof BundlePathError && e.kind === 'not-found' && /not found: skills\/no-such-file\.md/.test(e.message),
        stage,
      );
    };

    // (a) no docs/public or docs/internal (blood-sync checkout initializes nothing)
    assertDenied('no-submodule');
    assertAllowed('no-submodule');

    // (b) public-only checkout (release workflow initializes docs/public only)
    writeRel(dir, 'docs/public/README.md', 'PUBLIC_DOC_SECRET\n');
    assertDenied('public-only');
    assertAllowed('public-only');
    const publicMcp = runHermeticMcp(dir, 'docs/public/README.md');
    assert.ok(!JSON.stringify(publicMcp).includes('PUBLIC_DOC_SECRET'));

    // (c) both docs submodules present
    writeRel(dir, 'docs/internal/README.md', 'INTERNAL_DOC_SECRET\n');
    assertDenied('full');
    assertAllowed('full');
    const internalMcp = runHermeticMcp(dir, 'docs/internal/README.md');
    assert.ok(!JSON.stringify(internalMcp).includes('INTERNAL_DOC_SECRET'));
  });
});
