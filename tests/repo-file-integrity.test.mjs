import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { P, readJson } from '../tools/lib.mjs';
import { parseGitmodules } from '../scripts/audit-docs.mjs';
import { runIngest } from '../tools/ingest.mjs';

const root = P.root;
const read = (rel) => readFileSync(join(root, rel), 'utf8');
const gitAvailable = spawnSync('git', ['--version'], { encoding: 'utf8' }).status === 0;

function gitmoduleKey(text, name, key) {
  const marker = `[submodule "${name}"]`;
  const start = text.indexOf(marker);
  assert.ok(start >= 0, `.gitmodules missing ${marker}`);
  const rest = text.slice(start + marker.length);
  const end = rest.search(/\n\[/);
  const section = end >= 0 ? rest.slice(0, end) : rest;
  const match = new RegExp(`^\\s*${key}\\s*=\\s*([^\\s#;]+)`, 'mi').exec(section);
  return match ? match[1] : null;
}

function checkLicense(text) {
  const errors = [];
  for (const needle of [
    'MIT License',
    'Copyright (c)',
    'Permission is hereby granted, free of charge',
    'THE SOFTWARE IS PROVIDED "AS IS"',
    'WITHOUT WARRANTY OF ANY KIND',
  ]) {
    if (!text.includes(needle)) errors.push(`LICENSE missing: ${needle}`);
  }
  return errors;
}

function checkGitignore(text) {
  const errors = [];
  const lines = new Set(text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean));
  for (const required of ['node_modules/', '.cache/', 'dist/', 'coverage/', 'reports/', '.bloodlang/', '*.log', '.DS_Store']) {
    if (!lines.has(required)) errors.push(`.gitignore missing entry: ${required}`);
  }
  return errors;
}

function bracketBalance(text) {
  const stack = [];
  const pairs = { '[': ']', '{': '}', '(': ')' };
  const closing = new Set(Object.values(pairs));
  let quote = null;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      if (ch === '\\') i++;
      else if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") { quote = ch; continue; }
    if (ch === '#') {
      while (i < text.length && text[i] !== '\n') i++;
      continue;
    }
    if (pairs[ch]) stack.push(pairs[ch]);
    else if (closing.has(ch)) {
      if (stack.pop() !== ch) return false;
    }
  }
  return quote === null && stack.length === 0;
}

function checkWorkflowText(name, text, required) {
  const errors = [];
  if (text.includes('\t')) errors.push(`${name}: YAML must not contain tabs`);
  if (!/^name:\s+\S+/m.test(text)) errors.push(`${name}: missing top-level name`);
  if (!/^on:\s*$/m.test(text)) errors.push(`${name}: missing on trigger block`);
  if (!/^jobs:\s*$/m.test(text)) errors.push(`${name}: missing jobs block`);
  if (!bracketBalance(text)) errors.push(`${name}: unbalanced brackets or quotes`);
  for (const needle of required) {
    if (!text.includes(needle)) errors.push(`${name}: missing required content: ${needle}`);
  }
  for (const m of text.matchAll(/(?:^|[\s"'`])((?:tools|scripts|mcp)\/[A-Za-z0-9_.-]+(?:\/[A-Za-z0-9_.-]+)*)/g)) {
    const rel = m[1];
    if (!existsSync(join(root, rel))) errors.push(`${name}: referenced path missing: ${rel}`);
  }
  if (text.includes('tests/*.test.mjs')) {
    const globDir = join(root, 'tests');
    if (!existsSync(globDir)) errors.push(`${name}: tests directory missing`);
  }
  return errors;
}

const REQUIRED_WORKFLOWS = {
  '.github/workflows/ci.yml': [
    'branches: [main, develop]',
    'pull_request:',
    'node-version: ${{ matrix.node }}',
    'npm test',
    'node tools/cli.mjs validate',
    'node tools/cli.mjs eval --check --holdout',
    'node tools/cli.mjs index --check',
    'node tools/cli.mjs verify',
    'node tools/cli.mjs scan --strict',
    'npm run audit:files',
    'npm run docs:audit:public',
  ],
  '.github/workflows/blood-sync.yml': [
    'schedule:',
    'workflow_dispatch:',
    'repository_dispatch:',
    'types: [blood-release]',
    'contents: write',
    'pull-requests: write',
    'node-version: \'22\'',
    'node tools/cli.mjs sync',
    'node --test tests/*.test.mjs',
    'node tools/cli.mjs validate',
    'node tools/cli.mjs eval',
    'node tools/cli.mjs index --check',
    'gh pr create',
  ],
};

function checkProvenanceDoc(text, lock) {
  const errors = [];
  if (!text.includes('shared/source-lock.json')) errors.push('PROVENANCE missing source-lock reference');
  if (!text.includes(lock.bloodLatest)) errors.push('PROVENANCE missing bloodLatest');
  for (const [id, entry] of Object.entries(lock.sources ?? {})) {
    if (!text.includes(`| ${id} |`)) errors.push(`PROVENANCE missing source row: ${id}`);
    if (typeof entry.treeSha === 'string' && !text.includes(entry.treeSha.slice(0, 12))) {
      errors.push(`PROVENANCE missing treeSha prefix for ${id}`);
    }
  }
  return errors;
}

describe('repo file integrity: root files backed by real checks', () => {
  test('LICENSE keeps the MIT license clauses', () => {
    const text = read('LICENSE');
    assert.deepEqual(checkLicense(text), []);
    assert.ok(checkLicense('').length > 0);
    assert.ok(checkLicense(text.replace('Permission is hereby granted, free of charge', 'removed')).length > 0);
  });

  test('.gitignore keeps required local artifact patterns', () => {
    const text = read('.gitignore');
    assert.deepEqual(checkGitignore(text), []);
    assert.ok(checkGitignore('node_modules/\n').length > 0);
  });

  test('GitHub workflows are parseable, keep triggers/commands and reference real scripts', () => {
    for (const [rel, required] of Object.entries(REQUIRED_WORKFLOWS)) {
      const text = read(rel);
      assert.deepEqual(checkWorkflowText(rel, text, required), [], rel);
    }
    const ci = read('.github/workflows/ci.yml');
    assert.ok(checkWorkflowText('.github/workflows/ci.yml', ci.replace('on:', 'disabled:'), REQUIRED_WORKFLOWS['.github/workflows/ci.yml']).length > 0);
    assert.ok(checkWorkflowText('.github/workflows/ci.yml', `${ci}\n\tbroken: tab\n`, REQUIRED_WORKFLOWS['.github/workflows/ci.yml']).length > 0);
    assert.ok(checkWorkflowText('.github/workflows/ci.yml', ci.replace('node tools/cli.mjs validate', 'node tools/ghost.mjs validate'), REQUIRED_WORKFLOWS['.github/workflows/ci.yml']).some((e) => /Referenced|referenced|missing/.test(e)));
    const sync = read('.github/workflows/blood-sync.yml');
    assert.ok(checkWorkflowText('.github/workflows/blood-sync.yml', sync.replace('workflow_dispatch:', 'manual:'), REQUIRED_WORKFLOWS['.github/workflows/blood-sync.yml']).length > 0);
  });

  test('.gitmodules and docs/README describe the federated docs submodules and clone policy', () => {
    const gitmodules = read('.gitmodules');
    const modules = parseGitmodules(gitmodules);
    assert.deepEqual(modules, [
      { name: 'docs/public', path: 'docs/public', url: 'https://github.com/enerBydev/blood-Super-Skills-docs.git' },
      { name: 'docs/internal', path: 'docs/internal', url: 'git@github.com:enerBydev/blood-Super-Skills-docs-internal.git' },
    ]);
    assert.equal(gitmoduleKey(gitmodules, 'docs/public', 'branch'), 'main');
    assert.equal(gitmoduleKey(gitmodules, 'docs/internal', 'branch'), 'main');
    assert.equal(gitmoduleKey(gitmodules, 'docs/internal', 'update'), 'none');
    assert.equal(gitmoduleKey(gitmodules, 'docs/public', 'update'), null);
    const docsReadme = read('docs/README.md');
    for (const needle of [
      'docs/public', 'docs/internal', 'blood-Super-Skills-docs', 'FILE-MANIFEST.md',
      '--recurse-submodules', 'update = none', 'branch = main',
      'git submodule update --init docs/public',
      'git -c submodule.docs/internal.update=checkout submodule update --init docs/internal',
    ]) {
      assert.ok(docsReadme.includes(needle), `docs/README.md missing ${needle}`);
    }
  });

  test('recursive clone skips an unreachable private-like submodule via update = none and keeps the superproject clean', { skip: gitAvailable ? false : 'git is not available' }, () => {
    const tmp = mkdtempSync(join(tmpdir(), 'blood-submodule-'));
    const env = {
      ...process.env,
      GIT_CONFIG_NOSYSTEM: '1',
      GIT_CONFIG_GLOBAL: join(tmp, 'no-global-gitconfig'),
      GIT_TERMINAL_PROMPT: '0',
    };
    const git = (args, cwd = tmp) => {
      const res = spawnSync('git', [
        '-c', 'protocol.file.allow=always',
        '-c', 'init.defaultBranch=main',
        '-c', 'user.name=Fixture',
        '-c', 'user.email=fixture@example.invalid',
        ...args,
      ], { cwd, encoding: 'utf8', env });
      assert.equal(res.status, 0, `git ${args.join(' ')} failed: ${res.stderr}`);
      return res.stdout;
    };
    try {
      const publicOrigin = join(tmp, 'public.git');
      const publicWork = join(tmp, 'public-work');
      const superDir = join(tmp, 'super');
      const cloneDir = join(tmp, 'clone');
      git(['init', '-q', '--bare', publicOrigin]);
      git(['init', '-q', publicWork]);
      writeFileSync(join(publicWork, 'README.md'), '# Public docs\n');
      git(['-C', publicWork, 'add', '.']);
      git(['-C', publicWork, 'commit', '-q', '-m', 'public docs']);
      const publicSha = git(['-C', publicWork, 'rev-parse', 'HEAD']).trim();
      git(['-C', publicWork, 'push', '-q', publicOrigin, 'main']);
      git(['init', '-q', superDir]);
      writeFileSync(join(superDir, 'root.txt'), 'root\n');
      writeFileSync(join(superDir, '.gitmodules'), [
        '[submodule "docs/public"]',
        '\tpath = docs/public',
        `\turl = ${pathToFileURL(publicOrigin).href}`,
        '\tbranch = main',
        '[submodule "docs/internal"]',
        '\tpath = docs/internal',
        `\turl = ${pathToFileURL(join(tmp, 'unreachable-private.git')).href}`,
        '\tbranch = main',
        '\tupdate = none',
        '',
      ].join('\n'));
      git(['-C', superDir, 'add', 'root.txt', '.gitmodules']);
      git(['-C', superDir, 'update-index', '--add', '--cacheinfo', `160000,${publicSha},docs/public`]);
      git(['-C', superDir, 'update-index', '--add', '--cacheinfo', `160000,${'1'.repeat(40)},docs/internal`]);
      git(['-C', superDir, 'commit', '-q', '-m', 'superproject with unreachable private submodule']);
      git(['clone', '-q', '--recurse-submodules', '--shallow-submodules', pathToFileURL(superDir).href, cloneDir]);
      assert.equal(readFileSync(join(cloneDir, 'docs/public/README.md'), 'utf8'), '# Public docs\n');
      assert.equal(existsSync(join(cloneDir, 'docs/internal/README.md')), false);
      assert.equal(existsSync(join(cloneDir, 'docs/internal/.git')), false);
      assert.equal(git(['-C', cloneDir, 'status', '--porcelain']), '');
      const submoduleStatus = git(['-C', cloneDir, 'submodule', 'status']);
      const publicLine = submoduleStatus.split('\n').find((line) => line.includes(' docs/public'));
      const internalLine = submoduleStatus.split('\n').find((line) => line.includes(' docs/internal'));
      assert.ok(publicLine && !publicLine.startsWith('-'), `docs/public should be initialized: ${submoduleStatus}`);
      assert.ok(internalLine && internalLine.startsWith('-'), `docs/internal should be skipped: ${submoduleStatus}`);
    } finally {
      rmSync(tmp, { recursive: true, force: true });
    }
  });

  test('adapters and plugin MCP configs stay well-formed and point to the real server', () => {
    const marketplace = JSON.parse(read('.claude-plugin/marketplace.json'));
    assert.equal(marketplace.name, 'blood-super-skills');
    assert.ok(marketplace.plugins.some((p) => p.name === 'blood-super-skills'));

    const mcp = JSON.parse(read('.mcp.json'));
    assert.equal(mcp.mcpServers.bloodlang.command, 'node');
    assert.ok(mcp.mcpServers.bloodlang.args.includes('${CLAUDE_PLUGIN_ROOT}/mcp/server.mjs'));
    assert.ok(existsSync(join(root, 'mcp/server.mjs')));

    const claude = JSON.parse(read('adapters/claude-mcp.json'));
    assert.equal(claude.mcpServers.bloodlang.type, 'stdio');
    assert.ok(claude.mcpServers.bloodlang.args.includes('__BLOOD_SKILL_ROOT__/mcp/server.mjs'));
    const opencode = JSON.parse(read('adapters/opencode-mcp.json'));
    assert.equal(opencode.mcp.servers.bloodlang.type, 'local');
    assert.ok(opencode.mcp.servers.bloodlang.command.includes('__BLOOD_SKILL_ROOT__/mcp/server.mjs'));
    const codex = read('adapters/codex-config.toml.snippet');
    assert.match(codex, /^\[mcp_servers\.bloodlang\]/m);
    assert.match(codex, /command = "node"/);
    assert.ok(codex.includes('__BLOOD_SKILL_ROOT__/mcp/server.mjs'));

    for (const rel of ['adapters/AGENTS.md', 'adapters/CLAUDE.md']) {
      const text = read(rel);
      for (const needle of ['BloodLang SuperSkill', 'anomalyco/blood', 'skills/bloodlang/SKILL.md', 'knowledge/upstream/']) {
        assert.ok(text.includes(needle), `${rel} missing ${needle}`);
      }
    }
    const command = read('adapters/commands/blood-sync.md');
    for (const needle of ['node tools/cli.mjs sync', 'node tools/cli.mjs validate', 'shared/source-lock.json']) {
      assert.ok(command.includes(needle), `blood-sync command missing ${needle}`);
    }
    const cursor = read('adapters/cursor/bloodlang.mdc');
    assert.match(cursor, /^---\n/);
    assert.ok(cursor.includes('**/*.blood'));
    assert.ok(cursor.includes('__BLOOD_SKILL_ROOT__/skills/bloodlang/SKILL.md'));
    assert.ok(cursor.includes('__BLOOD_SKILL_ROOT__/adapters/AGENTS.md'));
  });

  test('knowledge/PROVENANCE.md stays coherent with shared/source-lock.json', () => {
    const lock = readJson(join(root, 'shared/source-lock.json'));
    const text = read('knowledge/PROVENANCE.md');
    assert.deepEqual(checkProvenanceDoc(text, lock), []);
    assert.ok(checkProvenanceDoc('', lock).length > 0);
    assert.ok(checkProvenanceDoc(text.replace('| blood-core |', '| removed |'), lock).length > 0);
  });

  test('tools/ingest.mjs and tools/register-mcp.mjs keep their entrypoint contracts', () => {
    assert.equal(typeof runIngest, 'function');
    const ingest = read('tools/ingest.mjs');
    for (const needle of ['gitBlobSha(', 'writeJson(P.lock', 'knowledge/manifest.json', 'knowledge/PROVENANCE.md']) {
      assert.ok(ingest.includes(needle), `ingest.mjs missing ${needle}`);
    }
    const register = read('tools/register-mcp.mjs');
    for (const needle of ['mcp.servers.bloodlang', 'mcp_servers.bloodlang', 'claude', 'opencode', 'codex']) {
      assert.ok(register.includes(needle), `register-mcp.mjs missing ${needle}`);
    }
    const syntax = spawnSync(process.execPath, ['--check', join(root, 'tools/register-mcp.mjs')], { encoding: 'utf8' });
    assert.equal(syntax.status, 0, syntax.stderr);
  });
});
