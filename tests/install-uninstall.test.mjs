import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  existsSync,
  lstatSync,
  mkdirSync,
  mkdtempSync,
  readlinkSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  writeFileSync,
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

function withTempHome(fn) {
  const home = mkdtempSync(join(tmpdir(), 'blood-install-uninstall-'));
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

function runInstall(env, args) {
  return spawnSync('bash', [installScript, ...args], {
    env,
    encoding: 'utf8',
    cwd: P.root,
  });
}

function opencodeSkillsDir(home) {
  return join(home, '.config', 'opencode', 'skills');
}

function assertManagedSymlinks(dir) {
  for (const name of SKILLS) {
    const dst = join(dir, name);
    assert.ok(lstatSync(dst).isSymbolicLink(), `${dst} should be a symlink`);
    assert.equal(readlinkSync(dst), resolve(P.root, 'skills', name), `${dst} target`);
  }
}

describe('install.sh install/uninstall e2e (temp HOME)', () => {
  test('installs six skill symlinks for opencode and is idempotent', { skip: skipNoBash }, () => {
    withTempHome(({ home, env }) => {
      const args = ['--harness', 'opencode', '--no-bin'];
      const first = runInstall(env, args);
      assert.equal(first.status, 0, first.stderr || first.stdout);
      const dir = opencodeSkillsDir(home);
      assertManagedSymlinks(dir);
      assert.equal(existsSync(join(env.BLOODLANG_BIN_DIR, 'bloodlang')), false, '--no-bin must skip CLI symlink');
      const second = runInstall(env, args);
      assert.equal(second.status, 0, second.stderr || second.stdout);
      assertManagedSymlinks(dir);
    });
  });

  test('uninstall removes managed skill symlinks, preserves user files, and is idempotent', { skip: skipNoBash }, () => {
    withTempHome(({ home, env }) => {
      const args = ['--harness', 'opencode', '--no-bin'];
      assert.equal(runInstall(env, args).status, 0);
      const dir = opencodeSkillsDir(home);
      const userFile = join(dir, 'user-note.txt');
      writeFileSync(userFile, 'keep me\n');
      const foreignTarget = join(home, 'foreign-target.md');
      writeFileSync(foreignTarget, 'foreign\n');
      const foreignLink = join(dir, 'bloodlang-foreign');
      symlinkSync(foreignTarget, foreignLink);

      const un = runInstall(env, ['--uninstall', ...args]);
      assert.equal(un.status, 0, un.stderr || un.stdout);
      for (const name of SKILLS) {
        assert.equal(existsSync(join(dir, name)), false, `${name} symlink should be removed`);
        // A dangling managed symlink would still be reported by lstat.
        assert.throws(() => lstatSync(join(dir, name)));
      }
      assert.ok(existsSync(userFile), 'user file must be preserved');
      assert.ok(lstatSync(foreignLink).isSymbolicLink(), 'foreign symlink must be preserved');
      assert.equal(readlinkSync(foreignLink), foreignTarget);

      const again = runInstall(env, ['--uninstall', ...args]);
      assert.equal(again.status, 0, again.stderr || again.stdout);
      assert.ok(existsSync(userFile));
    });
  });

  test('uninstall does not remove a managed-name symlink that points elsewhere', { skip: skipNoBash }, () => {
    withTempHome(({ home, env }) => {
      const args = ['--harness', 'opencode', '--no-bin'];
      assert.equal(runInstall(env, args).status, 0);
      const dir = opencodeSkillsDir(home);
      const other = join(home, 'other-skill.md');
      writeFileSync(other, 'not managed\n');
      unlinkSync(join(dir, 'bloodlang'));
      symlinkSync(other, join(dir, 'bloodlang'));

      const un = runInstall(env, ['--uninstall', ...args]);
      assert.equal(un.status, 0, un.stderr || un.stdout);
      assert.ok(lstatSync(join(dir, 'bloodlang')).isSymbolicLink(), 'foreign bloodlang symlink must be kept');
      assert.equal(readlinkSync(join(dir, 'bloodlang')), other);
      for (const name of SKILLS.slice(1)) {
        assert.equal(existsSync(join(dir, name)), false, `${name} should be removed`);
      }
    });
  });

  test('uninstall removes the CLI symlink only when it points to this clone', { skip: skipNoBash }, () => {
    withTempHome(({ home, env }) => {
      const args = ['--harness', 'opencode'];
      assert.equal(runInstall(env, args).status, 0);
      const binLink = join(env.BLOODLANG_BIN_DIR, 'bloodlang');
      assert.ok(lstatSync(binLink).isSymbolicLink());
      assert.equal(readlinkSync(binLink), join(P.root, 'tools', 'cli.mjs'));
      const un = runInstall(env, ['--uninstall', ...args]);
      assert.equal(un.status, 0, un.stderr || un.stdout);
      assert.equal(existsSync(binLink), false);
      assert.equal(existsSync(join(opencodeSkillsDir(home), 'bloodlang')), false);

      mkdirSync(env.BLOODLANG_BIN_DIR, { recursive: true });
      const foreignCli = join(home, 'foreign-cli.mjs');
      writeFileSync(foreignCli, '// foreign\n');
      symlinkSync(foreignCli, binLink);
      const un2 = runInstall(env, ['--uninstall', ...args]);
      assert.equal(un2.status, 0, un2.stderr || un2.stdout);
      assert.ok(lstatSync(binLink).isSymbolicLink(), 'foreign CLI symlink must be preserved');
      assert.equal(readlinkSync(binLink), foreignCli);
    });
  });
});
