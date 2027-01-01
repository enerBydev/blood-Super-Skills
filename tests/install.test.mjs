import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  chmodSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, readdirSync, rmSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { P } from '../tools/lib.mjs';

const installScript = join(P.root, 'install.sh');
const bashAvailable = spawnSync('bash', ['--version']).status === 0;
const skipNoBash = bashAvailable ? false : 'bash is not available';
const SKILLS = [
  'bloodlang',
  'bloodlang-language',
  'bloodlang-cli',
  'bloodlang-compiler',
  'bloodlang-verify',
  'bloodlang-ecosystem',
];
const HARNESS_DIRS = [
  ['opencode', (home) => join(home, '.config', 'opencode', 'skills')],
  ['claude', (home) => join(home, '.claude', 'skills')],
  ['codex', (home) => join(home, '.codex', 'skills')],
  ['cursor', (home) => join(home, '.cursor', 'skills')],
  ['generic', (home) => join(home, '.agents', 'skills')],
];

function withTempHome(fn) {
  const home = mkdtempSync(join(tmpdir(), 'bloodlang-install-'));
  const bin = join(home, 'bin');
  const env = {
    ...process.env,
    HOME: home,
    XDG_CONFIG_HOME: join(home, '.config'),
    BLOODLANG_BIN_DIR: bin,
  };
  try {
    return fn({ home, bin, env });
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}

function runInstall(env, args, cwd = P.root) {
  return spawnSync('bash', [installScript, ...args], { env, encoding: 'utf8', cwd });
}

function assertSkillLinks(dir) {
  for (const name of SKILLS) {
    const dst = join(dir, name);
    assert.ok(lstatSync(dst).isSymbolicLink(), dst + ' should be a symlink');
    assert.equal(readlinkSync(dst), resolve(P.root, 'skills', name), dst + ' target');
  }
}

describe('install.sh hardening (temp HOME)', () => {
  test('--help/-h document options and unknown/malformed args exit 2', { skip: skipNoBash }, () => {
    withTempHome(({ env }) => {
      for (const flag of ['--help', '-h']) {
        const res = runInstall(env, [flag]);
        assert.equal(res.status, 0, res.stderr);
        assert.match(res.stdout, /Usage: \.\/install\.sh \[options\]/);
        for (const needle of ['--harness', '--uninstall', '--project', '--no-bin', '--mcp', 'BLOODLANG_BIN_DIR', 'XDG_CONFIG_HOME']) {
          assert.ok(res.stdout.includes(needle), 'help missing ' + needle);
        }
        assert.equal(res.stderr, '');
      }
      for (const args of [['--bogus'], ['-x'], ['--harness'], ['--harness', '--no-bin'], ['--harness=bogus'], ['--harness', 'opencode,bogus'], ['--harness='], ['extra'], ['--', 'extra']]) {
        const res = runInstall(env, args);
        assert.equal(res.status, 2, args.join(' ') + ' -> ' + res.status + ' ' + res.stderr);
        assert.notEqual(res.stderr, '', args.join(' '));
        assert.equal(existsSync(env.BLOODLANG_BIN_DIR), false, '_no side effects on usage error_');
      }
      assert.match(runInstall(env, ['--bogus']).stderr, /unknown flag: --bogus/);
      assert.match(runInstall(env, ['extra']).stderr, /unexpected argument: extra/);
    });
  });

  test('installs six skills for all five harnesses plus CLI and is idempotent', { skip: skipNoBash }, () => {
    withTempHome(({ home, bin, env }) => {
      const first = runInstall(env, []);
      assert.equal(first.status, 0, first.stderr || first.stdout);
      for (const [name, dirFor] of HARNESS_DIRS) {
        const dir = dirFor(home);
        assertSkillLinks(dir);
        assert.equal(readdirSync(dir).filter((n) => SKILLS.includes(n)).length, 6, name);
      }
      const binLink = join(bin, 'bloodlang');
      assert.ok(lstatSync(binLink).isSymbolicLink());
      assert.equal(readlinkSync(binLink), resolve(P.root, 'tools', 'cli.mjs'));
      assert.equal(readdirSync(bin).length, 1, 'bin dir must only contain bloodlang');

      const snapshot = new Map();
      for (const [, dirFor] of HARNESS_DIRS) {
        const dir = dirFor(home);
        for (const name of readdirSync(dir).sort()) snapshot.set(join(dir, name), readlinkSync(join(dir, name)));
      }
      const second = runInstall(env, ['--harness', 'all']);
      assert.equal(second.status, 0, second.stderr || second.stdout);
      assert.match(second.stdout, /already linked/);
      for (const [p, target] of snapshot) {
        assert.equal(readlinkSync(p), target, 'idempotent link target ' + p);
      }
      for (const [name, dirFor] of HARNESS_DIRS) {
        assert.equal(readdirSync(dirFor(home)).filter((n) => SKILLS.includes(n)).length, 6, name + ' after rerun');
      }
    });
  });

  test('respects HOME, XDG_CONFIG_HOME, BLOODLANG_BIN_DIR and project scope', { skip: skipNoBash }, (t) => {
    withTempHome(({ home, env }) => {
      const customXdg = join(home, 'custom-xdg');
      const customBin = join(home, 'custom-bin');
      const customEnv = { ...env, XDG_CONFIG_HOME: customXdg, BLOODLANG_BIN_DIR: customBin };
      const res = runInstall(customEnv, ['--harness=opencode,claude', '--bin']);
      assert.equal(res.status, 0, res.stderr || res.stdout);
      assertSkillLinks(join(customXdg, 'opencode', 'skills'));
      assertSkillLinks(join(home, '.claude', 'skills'));
      assert.equal(existsSync(join(home, '.config', 'opencode', 'skills')), false);
      assert.ok(lstatSync(join(customBin, 'bloodlang')).isSymbolicLink());

      const only = runInstall(env, ['--harness', 'codex', '--no-bin']);
      assert.equal(only.status, 0, only.stderr || only.stdout);
      assertSkillLinks(join(home, '.codex', 'skills'));
      assert.equal(existsSync(join(home, '.claude', 'skills', 'bloodlang')), true, 'previous install stays');
    });

    withTempHome(({ env }) => {
      const project = mkdtempSync(join(tmpdir(), 'bloodlang-install-project-'));
      t.after(() => rmSync(project, { recursive: true, force: true }));
      const res = runInstall(env, ['--harness', 'cursor', '--project', '--no-bin'], project);
      assert.equal(res.status, 0, res.stderr || res.stdout);
      assertSkillLinks(join(project, '.cursor', 'skills'));
      const rule = join(project, '.cursor', 'rules', 'bloodlang.mdc');
      assert.ok(existsSync(rule));
      assert.ok(readFileSync(rule, 'utf8').includes(join(P.root, 'skills')));
    });
  });

  test('preserves existing non-symlink binary unless --force and never touches foreign CLI symlink on uninstall', { skip: skipNoBash }, () => {
    withTempHome(({ home, bin, env }) => {
      mkdirSync(bin, { recursive: true });
      const binLink = join(bin, 'bloodlang');
      writeFileSync(binLink, '#!/bin/sh\necho user binary\n');
      const skip = runInstall(env, ['--harness', 'opencode']);
      assert.equal(skip.status, 0, skip.stderr || skip.stdout);
      assert.equal(readFileSync(binLink, 'utf8'), '#!/bin/sh\necho user binary\n');
      assert.match(skip.stderr, /skip .*bloodlang \(exists, not a symlink; use --force to replace\)/);
      assertSkillLinks(join(home, '.config', 'opencode', 'skills'));

      const forced = runInstall(env, ['--harness', 'opencode', '--force']);
      assert.equal(forced.status, 0, forced.stderr || forced.stdout);
      assert.ok(lstatSync(binLink).isSymbolicLink());
      assert.equal(readlinkSync(binLink), resolve(P.root, 'tools', 'cli.mjs'));

      const un = runInstall(env, ['--uninstall']);
      assert.equal(un.status, 0, un.stderr || un.stdout);
      assert.equal(existsSync(binLink), false);
      for (const [, dirFor] of HARNESS_DIRS) {
        const dir = dirFor(home);
        if (!existsSync(dir)) continue;
        for (const name of SKILLS) assert.equal(existsSync(join(dir, name)), false, join(dir, name));
      }
      const again = runInstall(env, ['--uninstall']);
      assert.equal(again.status, 0, again.stderr || again.stdout);

      mkdirSync(bin, { recursive: true });
      const foreign = join(home, 'foreign-cli');
      symlinkSync(foreign, binLink);
      const unForeign = runInstall(env, ['--uninstall']);
      assert.equal(unForeign.status, 0, unForeign.stderr || unForeign.stdout);
      assert.equal(readlinkSync(binLink), foreign);
      assert.match(unForeign.stderr, /symlink not managed/);
    });
  });

  test('--mcp registers all four harness configs via register-mcp and is idempotent', { skip: skipNoBash }, () => {
    withTempHome(({ home, env }) => {
      const first = runInstall(env, ['--harness', 'opencode', '--no-bin', '--mcp']);
      assert.equal(first.status, 0, first.stderr || first.stdout);
      const opencode = join(home, '.config', 'opencode', 'opencode.json');
      const claude = join(home, '.claude.json');
      const codex = join(home, '.codex', 'config.toml');
      const cursor = join(home, '.cursor', 'mcp.json');
      for (const file of [opencode, claude, codex, cursor]) assert.ok(existsSync(file), file);
      assert.ok(JSON.parse(readFileSync(opencode, 'utf8')).mcp.servers.bloodlang);
      assert.ok(JSON.parse(readFileSync(claude, 'utf8')).mcpServers.bloodlang);
      assert.ok(readFileSync(codex, 'utf8').includes('[mcp_servers.bloodlang]'));
      assert.ok(JSON.parse(readFileSync(cursor, 'utf8')).mcpServers.bloodlang);
      const snapshot = [opencode, claude, codex, cursor].map((f) => readFileSync(f, 'utf8'));
      const second = runInstall(env, ['--harness', 'opencode', '--no-bin', '--mcp']);
      assert.equal(second.status, 0, second.stderr || second.stdout);
      assert.deepEqual([opencode, claude, codex, cursor].map((f) => readFileSync(f, 'utf8')), snapshot);
      for (const file of [opencode, claude, codex, cursor]) assert.equal(existsSync(`${file}.bak-bloodlang`), false);
    });
  });

  test('--project --mcp is rejected with exit 2 and creates nothing', { skip: skipNoBash }, (t) => {
    withTempHome(({ env }) => {
      const project = mkdtempSync(join(tmpdir(), 'bloodlang-install-proj-mcp-'));
      t.after(() => rmSync(project, { recursive: true, force: true }));
      const res = runInstall(env, ['--project', '--mcp'], project);
      assert.equal(res.status, 2, res.stdout + res.stderr);
      assert.match(res.stderr, /--project cannot be combined with --mcp/);
      assert.equal(existsSync(join(project, '.cursor')), false);
      assert.equal(existsSync(join(project, '.opencode')), false);
      assert.equal(existsSync(join(env.HOME, '.config', 'opencode', 'opencode.json')), false);
      assert.equal(existsSync(env.BLOODLANG_BIN_DIR), false);
    });
  });

  test('--mcp propagates register-mcp failure (exit 1) while skills remain installed', { skip: skipNoBash }, () => {
    withTempHome(({ home, env }) => {
      const badConfig = join(home, '.config', 'opencode', 'opencode.json');
      mkdirSync(join(home, '.config', 'opencode'), { recursive: true });
      writeFileSync(badConfig, '{ not valid json', 'utf8');
      const res = runInstall(env, ['--harness', 'opencode', '--no-bin', '--mcp']);
      assert.equal(res.status, 1, res.stdout + res.stderr);
      assert.match(res.stderr, /automatic MCP registration failed/);
      assert.match(res.stderr, /opencode: invalid JSON/);
      assertSkillLinks(join(home, '.config', 'opencode', 'skills'));
      assert.equal(readFileSync(badConfig, 'utf8'), '{ not valid json');
      assert.equal(existsSync(`${badConfig}.bak-bloodlang`), false);
    });
  });

  test('preserves foreign skill/binary symlinks without --force and replaces them with --force', { skip: skipNoBash }, () => {
    withTempHome(({ home, bin, env }) => {
      const skillsDir = join(home, '.config', 'opencode', 'skills');
      mkdirSync(skillsDir, { recursive: true });
      const foreignSkill = join(home, 'foreign-skill');
      writeFileSync(foreignSkill, 'foreign skill\n');
      symlinkSync(foreignSkill, join(skillsDir, 'bloodlang'));
      mkdirSync(bin, { recursive: true });
      const foreignCli = join(home, 'foreign-cli');
      writeFileSync(foreignCli, 'foreign cli\n');
      symlinkSync(foreignCli, join(bin, 'bloodlang'));

      const kept = runInstall(env, ['--harness', 'opencode']);
      assert.equal(kept.status, 0, kept.stderr || kept.stdout);
      assert.equal(readlinkSync(join(skillsDir, 'bloodlang')), foreignSkill);
      assert.equal(readlinkSync(join(bin, 'bloodlang')), foreignCli);
      assert.match(kept.stderr, /symlink not managed by this install/);
      for (const name of SKILLS.slice(1)) {
        assert.equal(readlinkSync(join(skillsDir, name)), resolve(P.root, 'skills', name));
      }

      const forced = runInstall(env, ['--harness', 'opencode', '--force']);
      assert.equal(forced.status, 0, forced.stderr || forced.stdout);
      assert.equal(readlinkSync(join(skillsDir, 'bloodlang')), resolve(P.root, 'skills', 'bloodlang'));
      assert.equal(readlinkSync(join(bin, 'bloodlang')), resolve(P.root, 'tools', 'cli.mjs'));
    });
  });

  test('install.sh --mcp invoked through a symlinked repository directory creates four configs', { skip: skipNoBash }, () => {
    withTempHome(({ home, env }) => {
      const linkDir = join(home, 'repo-link');
      symlinkSync(P.root, linkDir, 'dir');
      const res = spawnSync('bash', [join(linkDir, 'install.sh'), '--harness', 'opencode', '--no-bin', '--mcp'], {
        env, encoding: 'utf8', cwd: home,
      });
      assert.equal(res.status, 0, res.stderr || res.stdout);
      assert.equal(res.stderr, '');
      const opencode = join(home, '.config', 'opencode', 'opencode.json');
      const claude = join(home, '.claude.json');
      const codex = join(home, '.codex', 'config.toml');
      const cursor = join(home, '.cursor', 'mcp.json');
      for (const file of [opencode, claude, codex, cursor]) assert.ok(existsSync(file), file);
      assert.ok(JSON.parse(readFileSync(opencode, 'utf8')).mcp.servers.bloodlang);
      assert.ok(JSON.parse(readFileSync(claude, 'utf8')).mcpServers.bloodlang);
      assert.ok(readFileSync(codex, 'utf8').includes('[mcp_servers.bloodlang]'));
      assert.ok(JSON.parse(readFileSync(cursor, 'utf8')).mcpServers.bloodlang);
      assertSkillLinks(join(home, '.config', 'opencode', 'skills'));
    });
  });

  test('install.sh resolves symlinked repo dir without readlink -f (BSD/macOS readlink)', { skip: skipNoBash || process.platform === 'win32' ? 'requires POSIX bash/readlink' : false }, () => {
    const readlinkProbe = spawnSync('bash', ['-c', 'command -v readlink'], { encoding: 'utf8' });
    if (readlinkProbe.status !== 0 || !readlinkProbe.stdout.trim()) return;
    const realReadlink = readlinkProbe.stdout.trim();
    withTempHome(({ home, env }) => {
      const fakeBin = join(home, 'fake-bin');
      mkdirSync(fakeBin, { recursive: true });
      const fakeReadlink = join(fakeBin, 'readlink');
      writeFileSync(fakeReadlink, '#!/bin/sh\nfor arg in "$@"; do case "$arg" in -f|--canonicalize*) echo "readlink: illegal option -- f" >&2; exit 1;; esac; done\nexec "' + realReadlink + '" "$@"\n', 'utf8');
      chmodSync(fakeReadlink, 0o755);
      const linkDir = join(home, 'repo-link-no-f');
      symlinkSync(P.root, linkDir, 'dir');
      const res = spawnSync('bash', [join(linkDir, 'install.sh'), '--harness', 'opencode', '--no-bin'], {
        env: { ...env, PATH: fakeBin + ':' + env.PATH },
        encoding: 'utf8',
        cwd: home,
      });
      assert.equal(res.status, 0, res.stderr || res.stdout);
      assertSkillLinks(join(home, '.config', 'opencode', 'skills'));
    });
  });

  test('installer script performs no network access', () => {
    const text = readFileSync(installScript, 'utf8');
    assert.doesNotMatch(text, /\b(curl|wget)\b/);
    assert.doesNotMatch(text, /https?:\/\//);
    assert.doesNotMatch(text, /npm (install|i)\b/);
  });
});
