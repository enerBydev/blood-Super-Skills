import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { P } from '../tools/lib.mjs';

const root = P.root;
const script = join(root, 'tools', 'register-mcp.mjs');
const server = join(root, 'mcp', 'server.mjs');

function writeRel(base, rel, content) {
  const abs = join(base, rel);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, content, 'utf8');
}

function listFiles(dir) {
  const out = [];
  const stack = [dir];
  while (stack.length) {
    const cur = stack.pop();
    for (const name of readdirSync(cur)) {
      const abs = join(cur, name);
      const st = statSync(abs);
      if (st.isDirectory()) stack.push(abs);
      else if (st.isFile()) out.push(relative(dir, abs).split(sep).join('/'));
    }
  }
  return out.sort();
}

function withHome(fn) {
  const home = mkdtempSync(join(tmpdir(), 'bloodlang-register-mcp-'));
  const env = { ...process.env, HOME: home, XDG_CONFIG_HOME: join(home, '.config') };
  try {
    return fn({ home, env });
  } finally {
    rmSync(home, { recursive: true, force: true });
  }
}

function runReg(env, args, scriptPath = script) {
  return spawnSync(process.execPath, [scriptPath, ...args], {
    cwd: root,
    env,
    encoding: 'utf8',
    timeout: 30000,
  });
}

const pythonTomllib = spawnSync('python3', ['-c', 'import tomllib'], { encoding: 'utf8' }).status === 0;
const skipNoTomllib = pythonTomllib ? false : 'python3 tomllib not available';

function parseTomlWithPython(text) {
  const res = spawnSync('python3', ['-c', 'import sys,json,tomllib; print(json.dumps(tomllib.loads(sys.stdin.read()), default=str))'], {
    input: text, encoding: 'utf8', timeout: 30000,
  });
  assert.equal(res.status, 0, res.stderr);
  return JSON.parse(res.stdout);
}

const PATHS = (home) => ({
  opencode: join(home, '.config', 'opencode', 'opencode.json'),
  claude: join(home, '.claude.json'),
  codex: join(home, '.codex', 'config.toml'),
  cursor: join(home, '.cursor', 'mcp.json'),
});

describe('register-mcp: all four harnesses', () => {
  test('registers opencode/codex/claude/cursor from scratch and is byte-idempotent', () => {
    withHome(({ home, env }) => {
      const paths = PATHS(home);
      const first = runReg(env, ['opencode', 'codex', 'claude', 'cursor']);
      assert.equal(first.status, 0, first.stderr || first.stdout);
      assert.equal(first.stderr, '');
      assert.match(first.stdout, /created .*opencode\.json/);
      assert.match(first.stdout, /created .*config\.toml/);
      assert.match(first.stdout, /created .*\.claude\.json/);
      assert.match(first.stdout, /created .*mcp\.json/);

      const opencode = JSON.parse(readFileSync(paths.opencode, 'utf8'));
      assert.deepEqual(opencode.mcp.servers.bloodlang, { type: 'local', command: ['node', server], enabled: true });
      const claude = JSON.parse(readFileSync(paths.claude, 'utf8'));
      assert.deepEqual(claude.mcpServers.bloodlang, { type: 'stdio', command: 'node', args: [server] });
      const cursor = JSON.parse(readFileSync(paths.cursor, 'utf8'));
      assert.deepEqual(cursor.mcpServers.bloodlang, { command: 'node', args: [server] });
      const codex = readFileSync(paths.codex, 'utf8');
      assert.ok(codex.includes('# >>> bloodlang mcp >>>'));
      assert.ok(codex.includes('# <<< bloodlang mcp <<<'));
      assert.ok(codex.includes('[mcp_servers.bloodlang]'));
      assert.ok(codex.includes('command = "node"'));
      assert.ok(codex.includes(`args = [${JSON.stringify(server)}]`));

      const snapshot = new Map(Object.values(paths).map((p) => [p, readFileSync(p, 'utf8')]));
      const filesBefore = listFiles(home);
      assert.equal(filesBefore.length, 4, 'no backups on first creation');

      const second = runReg(env, ['opencode', 'codex', 'claude', 'cursor']);
      assert.equal(second.status, 0, second.stderr || second.stdout);
      assert.equal(second.stderr, '');
      for (const [p, content] of snapshot) assert.equal(readFileSync(p, 'utf8'), content, 'idempotent ' + p);
      assert.deepEqual(listFiles(home), filesBefore, 'idempotent rerun creates no backups');
      assert.equal((second.stdout.match(/already registered/g) || []).length, 4);
    });
  });

  test('default target is opencode only', () => {
    withHome(({ home, env }) => {
      const res = runReg(env, []);
      assert.equal(res.status, 0, res.stderr || res.stdout);
      const paths = PATHS(home);
      assert.ok(existsSync(paths.opencode));
      assert.equal(existsSync(paths.claude), false);
      assert.equal(existsSync(paths.codex), false);
      assert.equal(existsSync(paths.cursor), false);
    });
  });

  test('preserves existing config content and creates .bak-bloodlang* backups', () => {
    withHome(({ home, env }) => {
      const paths = PATHS(home);
      const originals = {
        opencode: JSON.stringify({ theme: 'dark', mcp: { servers: { other: { type: 'local', command: ['x'] } } } }, null, 2) + '\n',
        claude: JSON.stringify({ numStartups: 3, mcpServers: { other: { command: 'x' } } }, null, 2) + '\n',
        codex: '# my codex config\n[mcp_servers.other]\ncommand = "x"\n',
        cursor: JSON.stringify({ foo: 1, mcpServers: { other: { command: 'y' } } }, null, 2) + '\n',
      };
      writeRel(home, '.config/opencode/opencode.json', originals.opencode);
      writeRel(home, '.claude.json', originals.claude);
      writeRel(home, '.codex/config.toml', originals.codex);
      writeRel(home, '.cursor/mcp.json', originals.cursor);

      const res = runReg(env, ['opencode', 'codex', 'claude', 'cursor']);
      assert.equal(res.status, 0, res.stderr || res.stdout);
      for (const [id, file] of Object.entries(paths)) {
        assert.ok(existsSync(`${file}.bak-bloodlang`), id + ' backup missing');
        assert.equal(readFileSync(`${file}.bak-bloodlang`, 'utf8'), originals[id], id + ' backup content');
        assert.equal(existsSync(`${file}.bak-bloodlang.1`), false, id + ' unexpected second backup');
      }
      const opencode = JSON.parse(readFileSync(paths.opencode, 'utf8'));
      assert.equal(opencode.theme, 'dark');
      assert.deepEqual(opencode.mcp.servers.other, { type: 'local', command: ['x'] });
      assert.ok(opencode.mcp.servers.bloodlang);
      const claude = JSON.parse(readFileSync(paths.claude, 'utf8'));
      assert.equal(claude.numStartups, 3);
      assert.deepEqual(claude.mcpServers.other, { command: 'x' });
      assert.ok(claude.mcpServers.bloodlang);
      const cursor = JSON.parse(readFileSync(paths.cursor, 'utf8'));
      assert.equal(cursor.foo, 1);
      assert.deepEqual(cursor.mcpServers.other, { command: 'y' });
      assert.ok(cursor.mcpServers.bloodlang);
      const codex = readFileSync(paths.codex, 'utf8');
      assert.ok(codex.startsWith('# my codex config\n[mcp_servers.other]\ncommand = "x"\n'));
      assert.ok(codex.includes('# >>> bloodlang mcp >>>'));
      assert.ok(codex.includes('[mcp_servers.bloodlang]'));
      assert.equal(codex.match(/\[mcp_servers\.bloodlang\]/g).length, 1);

      const idempotent = runReg(env, ['opencode', 'codex', 'claude', 'cursor']);
      assert.equal(idempotent.status, 0, idempotent.stderr || idempotent.stdout);
      assert.equal(existsSync(`${paths.opencode}.bak-bloodlang.1`), false, 'idempotent rerun must not create backups');

      // A real change creates the next backup without overwriting the first one.
      const modifiedOpenCode = JSON.parse(readFileSync(paths.opencode, 'utf8'));
      modifiedOpenCode.mcp.servers.bloodlang.command = ['node', '/old/mcp/server.mjs'];
      const modifiedText = JSON.stringify(modifiedOpenCode, null, 2) + '\n';
      writeFileSync(paths.opencode, modifiedText, 'utf8');
      const changed = runReg(env, ['opencode']);
      assert.equal(changed.status, 0, changed.stderr || changed.stdout);
      assert.equal(readFileSync(`${paths.opencode}.bak-bloodlang`, 'utf8'), originals.opencode, 'first backup preserved');
      assert.equal(readFileSync(`${paths.opencode}.bak-bloodlang.1`, 'utf8'), modifiedText, 'second backup holds pre-change content');
      assert.deepEqual(JSON.parse(readFileSync(paths.opencode, 'utf8')).mcp.servers.bloodlang.command, ['node', server]);

      const codexModified = readFileSync(paths.codex, 'utf8').replace(JSON.stringify(server), JSON.stringify('/old/mcp/server.mjs'));
      writeFileSync(paths.codex, codexModified, 'utf8');
      const codexChanged = runReg(env, ['codex']);
      assert.equal(codexChanged.status, 0, codexChanged.stderr || codexChanged.stdout);
      assert.equal(readFileSync(`${paths.codex}.bak-bloodlang`, 'utf8'), originals.codex);
      assert.equal(readFileSync(`${paths.codex}.bak-bloodlang.1`, 'utf8'), codexModified);
      const codexAfter = readFileSync(paths.codex, 'utf8');
      assert.ok(codexAfter.includes(JSON.stringify(server)));
      assert.ok(!codexAfter.includes('/old/mcp/server.mjs'));
      assert.ok(codexAfter.startsWith('# my codex config\n[mcp_servers.other]\ncommand = "x"\n'));
    });
  });

  test('handles simple JSONC configs and preserves existing keys', () => {
    withHome(({ home, env }) => {
      const file = join(home, '.config', 'opencode', 'opencode.json');
      const original = '// user comment\n{\n  "theme": "dark", // inline\n  "mcp": {\n    "servers": {\n      "other": { "enabled": true, },\n    },\n  },\n}\n';
      writeRel(home, '.config/opencode/opencode.json', original);
      const res = runReg(env, ['opencode']);
      assert.equal(res.status, 0, res.stderr || res.stdout);
      const parsed = JSON.parse(readFileSync(file, 'utf8'));
      assert.equal(parsed.theme, 'dark');
      assert.deepEqual(parsed.mcp.servers.other, { enabled: true });
      assert.ok(parsed.mcp.servers.bloodlang);
      assert.equal(readFileSync(`${file}.bak-bloodlang`, 'utf8'), original);
      const again = runReg(env, ['opencode']);
      assert.equal(again.status, 0, again.stderr || again.stdout);
      assert.match(again.stdout, /already registered/);
    });
  });

  test('--dry-run reports plans without writing files or backups', () => {
    withHome(({ home, env }) => {
      const dry = runReg(env, ['opencode', 'codex', 'claude', 'cursor', '--dry-run']);
      assert.equal(dry.status, 0, dry.stderr || dry.stdout);
      assert.equal(dry.stderr, '');
      assert.match(dry.stdout, /would create/);
      assert.match(dry.stdout, /dry-run complete/);
      assert.deepEqual(listFiles(home), [], 'dry-run must not create files or directories');

      const paths = PATHS(home);
      const originals = {
        opencode: JSON.stringify({ theme: 'dark' }, null, 2) + '\n',
        claude: JSON.stringify({ numStartups: 1 }, null, 2) + '\n',
        codex: '# keep\n[mcp_servers.other]\ncommand = "x"\n',
        cursor: JSON.stringify({ foo: 1 }, null, 2) + '\n',
      };
      writeRel(home, '.config/opencode/opencode.json', originals.opencode);
      writeRel(home, '.claude.json', originals.claude);
      writeRel(home, '.codex/config.toml', originals.codex);
      writeRel(home, '.cursor/mcp.json', originals.cursor);
      const beforeFiles = listFiles(home);
      const dry2 = runReg(env, ['opencode', 'codex', 'claude', 'cursor', '--dry-run']);
      assert.equal(dry2.status, 0, dry2.stderr || dry2.stdout);
      assert.match(dry2.stdout, /would update/);
      for (const [id, file] of Object.entries(paths)) {
        assert.equal(readFileSync(file, 'utf8'), originals[id], id + ' unchanged by dry-run');
        assert.equal(existsSync(`${file}.bak-bloodlang`), false, id + ' no backup by dry-run');
      }
      assert.deepEqual(listFiles(home), beforeFiles);
    });
  });

  test('malformed configs fail without corrupting files or writing backups', () => {
    withHome(({ home, env }) => {
      const paths = PATHS(home);
      const originals = {
        '.config/opencode/opencode.json': '{ not valid json',
        '.claude.json': JSON.stringify({ mcpServers: [] }, null, 2) + '\n',
        '.codex/config.toml': '# >>> bloodlang mcp >>>\n[mcp_servers.bloodlang]\ncommand = "node"\n',
        '.cursor/mcp.json': '[1, 2]\n',
      };
      for (const [rel, content] of Object.entries(originals)) writeRel(home, rel, content);
      const beforeFiles = listFiles(home);
      const res = runReg(env, ['opencode', 'codex', 'claude', 'cursor']);
      assert.equal(res.status, 1);
      assert.match(res.stderr, /opencode: invalid JSON/);
      assert.match(res.stderr, /claude: .*"mcpServers" must be an object/);
      assert.match(res.stderr, /codex: malformed managed bloodlang block markers/);
      assert.match(res.stderr, /cursor: .*expected a JSON object/);
      assert.equal(readFileSync(paths.opencode, 'utf8'), originals['.config/opencode/opencode.json']);
      assert.equal(readFileSync(paths.claude, 'utf8'), originals['.claude.json']);
      assert.equal(readFileSync(paths.codex, 'utf8'), originals['.codex/config.toml']);
      assert.equal(readFileSync(paths.cursor, 'utf8'), originals['.cursor/mcp.json']);
      assert.deepEqual(listFiles(home), beforeFiles, 'malformed configs must not create backups or files');
      for (const file of Object.values(paths)) assert.equal(existsSync(`${file}.bak-bloodlang`), false);

      const dry = runReg(env, ['opencode', 'codex', 'claude', 'cursor', '--dry-run']);
      assert.equal(dry.status, 1);
      assert.deepEqual(listFiles(home), beforeFiles);
    });
  });

  test('valid targets still update when a sibling config is malformed; errors exit 1', () => {
    withHome(({ home, env }) => {
      const paths = PATHS(home);
      writeRel(home, '.config/opencode/opencode.json', '{ bad');
      const res = runReg(env, ['opencode', 'cursor']);
      assert.equal(res.status, 1);
      assert.match(res.stderr, /opencode: invalid JSON/);
      assert.equal(readFileSync(paths.opencode, 'utf8'), '{ bad');
      assert.equal(existsSync(`${paths.opencode}.bak-bloodlang`), false);
      assert.ok(existsSync(paths.cursor));
      assert.equal(JSON.parse(readFileSync(paths.cursor, 'utf8')).mcpServers.bloodlang.command, 'node');
    });
  });

  test('codex leaves an unmanaged [mcp_servers.bloodlang] block untouched', () => {
    withHome(({ home, env }) => {
      const file = join(home, '.codex', 'config.toml');
      const original = '[mcp_servers.bloodlang]\ncommand = "custom"\n';
      writeRel(home, '.codex/config.toml', original);
      const res = runReg(env, ['codex']);
      assert.equal(res.status, 0, res.stderr || res.stdout);
      assert.match(res.stdout, /leaving untouched/);
      assert.equal(readFileSync(file, 'utf8'), original);
      assert.equal(existsSync(`${file}.bak-bloodlang`), false);
    });
  });

  test('codex recognizes every valid existing mcp_servers.bloodlang form and never duplicates it', { skip: skipNoTomllib }, () => {
    const forms = [
      ['table-with-comment', '[mcp_servers.bloodlang] # manually managed\ncommand = "node"\nargs = ["/old/server.mjs"]\n'],
      ['quoted-table-key', '[mcp_servers."bloodlang"]\ncommand = "node"\nargs = ["/old/server.mjs"]\n'],
      ['literal-quoted-table-key', "[mcp_servers.'bloodlang']\ncommand = 'node'\n"],
      ['inline-table-under-parent', '[mcp_servers]\nbloodlang = { command = "node", args = ["/old/server.mjs"] }\n'],
      ['quoted-inline-key', '[mcp_servers]\n"bloodlang" = { command = "node", args = ["/old/server.mjs"] }\n'],
      ['root-dotted-inline', 'mcp_servers.bloodlang = { command = "node", args = ["/old/server.mjs"] }\n'],
      ['dotted-subkeys', '[mcp_servers]\nbloodlang.command = "node"\nbloodlang.args = ["/old/server.mjs"]\n'],
      ['dotted-subtable-header', '[mcp_servers.bloodlang.options]\ncommand = "node"\n'],
    ];
    for (const [name, original] of forms) {
      withHome(({ home, env }) => {
        const file = join(home, '.codex', 'config.toml');
        writeRel(home, '.codex/config.toml', original);
        const res = runReg(env, ['codex']);
        assert.equal(res.status, 0, name + ': ' + (res.stderr || res.stdout));
        assert.match(res.stdout, /leaving untouched/, name);
        assert.equal(readFileSync(file, 'utf8'), original, name + ' must stay byte-identical');
        assert.equal(existsSync(`${file}.bak-bloodlang`), false, name + ' must not create backup');
        assert.ok(!readFileSync(file, 'utf8').includes('# >>> bloodlang mcp >>>'), name + ' must not append managed block');
        const parsed = parseTomlWithPython(readFileSync(file, 'utf8'));
        assert.equal(typeof parsed.mcp_servers.bloodlang, 'object', name + ' tomllib parse');
        if (name === 'dotted-subtable-header') assert.equal(parsed.mcp_servers.bloodlang.options.command, 'node', name);
        else assert.equal(parsed.mcp_servers.bloodlang.command, 'node', name + ' tomllib parse');
      });
    }
  });

  test('codex valid fresh/update configs parse as TOML with tomllib and exactly one bloodlang table', { skip: skipNoTomllib }, () => {
    withHome(({ home, env }) => {
      const file = join(home, '.codex', 'config.toml');
      const fresh = runReg(env, ['codex']);
      assert.equal(fresh.status, 0, fresh.stderr || fresh.stdout);
      const parsedFresh = parseTomlWithPython(readFileSync(file, 'utf8'));
      assert.deepEqual(parsedFresh.mcp_servers.bloodlang, { command: 'node', args: [server] });
      assert.equal((readFileSync(file, 'utf8').match(/^\[mcp_servers\.bloodlang\]$/gm) || []).length, 1);

      const existing = '# keep me\nmodel = "x"\n[mcp_servers.other]\ncommand = "node"\nargs = [\n  "a",\n  "b",\n]\n';
      // use a separate home to exercise fresh append with multiline arrays
      withHome(({ home: home2, env: env2 }) => {
        const file2 = join(home2, '.codex', 'config.toml');
        writeRel(home2, '.codex/config.toml', existing);
        const res = runReg(env2, ['codex']);
        assert.equal(res.status, 0, res.stderr || res.stdout);
        assert.match(res.stdout, /created|updated/);
        const parsed = parseTomlWithPython(readFileSync(file2, 'utf8'));
        assert.equal(parsed.model, 'x');
        assert.deepEqual(parsed.mcp_servers.other, { command: 'node', args: ['a', 'b'] });
        assert.deepEqual(parsed.mcp_servers.bloodlang, { command: 'node', args: [server] });
        assert.ok(existsSync(`${file2}.bak-bloodlang`), 'backup for existing config');
        assert.equal(readFileSync(`${file2}.bak-bloodlang`, 'utf8'), existing);

        const brokenBlock = readFileSync(file2, 'utf8').replace(JSON.stringify(server), JSON.stringify('/old/mcp/server.mjs'));
        writeFileSync(file2, brokenBlock, 'utf8');
        const updated = runReg(env2, ['codex']);
        assert.equal(updated.status, 0, updated.stderr || updated.stdout);
        const parsedUpdated = parseTomlWithPython(readFileSync(file2, 'utf8'));
        assert.deepEqual(parsedUpdated.mcp_servers.bloodlang, { command: 'node', args: [server] });
        assert.equal(parsedUpdated.model, 'x');
        assert.equal((readFileSync(file2, 'utf8').match(/^\[mcp_servers\.bloodlang\]$/gm) || []).length, 1);
      });
    });
  });

  test('codex fails closed on malformed TOML without modifying the file or creating backups', () => {
    const malformed = [
      'not toml [[[',
      '[mcp_servers.bloodlang\ncommand = "node"\n',
      'model = "unterminated\n',
      '[mcp_servers]\nbloodlang = { command = "node"\n',
      'just some bare words\n',
      'model = "a"\nmodel = "b"\n',
      'mcp_servers.bloodlang.command = "node"\nmcp_servers.bloodlang.command = "npx"\n',
      '[mcp_servers]\nbloodlang.command = "node"\nbloodlang.command = "npx"\n',
      'model = bar\n',
      'created = 2026-13-45\n',
      'created = 2026-02-30\n',
      'time = 25:00:00\n',
      'inline = { a = 1, a = 2 }\n',
      'a.b = 1\n[a]\nc = 2\n',
      'x = "bad \u0001 char"\n',
      "x = 'bad \u0001 char'\n",
    ];
    for (const content of malformed) {
      withHome(({ home, env }) => {
        const file = join(home, '.codex', 'config.toml');
        writeRel(home, '.codex/config.toml', content);
        const res = runReg(env, ['codex']);
        assert.equal(res.status, 1, JSON.stringify(content) + ' -> ' + res.stdout + res.stderr);
        assert.match(res.stderr, /invalid TOML/);
        assert.equal(readFileSync(file, 'utf8'), content, 'malformed file must stay unchanged');
        assert.equal(existsSync(`${file}.bak-bloodlang`), false, 'malformed file must not create backup');
        const dry = runReg(env, ['codex', '--dry-run']);
        assert.equal(dry.status, 1);
        assert.equal(readFileSync(file, 'utf8'), content);
        assert.equal(existsSync(`${file}.bak-bloodlang`), false);
      });
    }
  });

  test('codex accepts valid TOML scalars, dates, multiline strings and dotted keys', { skip: skipNoTomllib }, () => {
    withHome(({ home, env }) => {
      const file = join(home, '.codex', 'config.toml');
      const original = [
        'title = "demo"',
        'created = 2026-12-31',
        'updated = 2026-12-31T23:59:59Z',
        'ratio = 0.5',
        'count = 1_000',
        'enabled = true',
        'list = [1, 2, 3,]',
        'note = """',
        'multi-line "quoted" note',
        '"""',
        'a.c = 1',
        '[a.b]',
        'y = 2',
        '[demo]',
        '"quoted.key" = \'literal\'',
        'config.nested = "ok"',
        '',
      ].join('\n');
      writeRel(home, '.codex/config.toml', original);
      const res = runReg(env, ['codex']);
      assert.equal(res.status, 0, res.stderr || res.stdout);
      const parsed = parseTomlWithPython(readFileSync(file, 'utf8'));
      assert.equal(parsed.title, 'demo');
      assert.equal(parsed.created, '2026-12-31');
      assert.equal(parsed.updated, '2026-12-31 23:59:59+00:00');
      assert.equal(parsed.ratio, 0.5);
      assert.equal(parsed.count, 1000);
      assert.equal(parsed.enabled, true);
      assert.deepEqual(parsed.list, [1, 2, 3]);
      assert.match(parsed.note, /multi-line "quoted" note/);
      assert.equal(parsed.a.c, 1);
      assert.equal(parsed.a.b.y, 2);
      assert.equal(parsed.demo['quoted.key'], 'literal');
      assert.equal(parsed.demo.config.nested, 'ok');
      assert.deepEqual(parsed.mcp_servers.bloodlang, { command: 'node', args: [server] });
    });
  });

  test('codex rejects TOML that tomllib rejects (dotted/table conflict, raw control chars)', { skip: skipNoTomllib }, () => {
    const cases = [
      'a.b = 1\n[a]\nc = 2\n',
      'x = "bad \u0001 char"\n',
      "x = 'bad \u0001 char'\n",
      'x = """hello \u0001"""\n',
    ];
    for (const content of cases) {
      const py = spawnSync('python3', ['-c', 'import sys,tomllib; tomllib.loads(sys.stdin.read())'], {
        input: content, encoding: 'utf8', timeout: 30000,
      });
      assert.notEqual(py.status, 0, 'tomllib oracle should reject ' + JSON.stringify(content));
      withHome(({ home, env }) => {
        const file = join(home, '.codex', 'config.toml');
        writeRel(home, '.codex/config.toml', content);
        const res = runReg(env, ['codex']);
        assert.equal(res.status, 1, JSON.stringify(content) + ' -> ' + res.stdout + res.stderr);
        assert.match(res.stderr, /invalid TOML/);
        assert.equal(readFileSync(file, 'utf8'), content, 'invalid TOML must stay unchanged');
        assert.equal(existsSync(`${file}.bak-bloodlang`), false, 'invalid TOML must not create backup');
        const dry = runReg(env, ['codex', '--dry-run']);
        assert.equal(dry.status, 1);
        assert.equal(readFileSync(file, 'utf8'), content);
        assert.equal(existsSync(`${file}.bak-bloodlang`), false);
      });
    }
  });

  test('codex ignores managed-like marker lines inside multiline strings and comments', () => {
    withHome(({ home, env }) => {
      const file = join(home, '.codex', 'config.toml');
      const original = [
        'note = """',
        '# >>> bloodlang mcp >>>',
        '# <<< bloodlang mcp <<<',
        '"""',
        "literal = '''",
        '# >>> bloodlang mcp >>>',
        '# <<< bloodlang mcp <<<',
        "'''",
        '# disabled: # >>> bloodlang mcp >>>',
        'x = 1 # <<< bloodlang mcp <<<',
        '[mcp_servers.other]',
        'command = "x"',
        '',
      ].join('\n');
      writeRel(home, '.codex/config.toml', original);
      const res = runReg(env, ['codex']);
      assert.equal(res.status, 0, res.stderr || res.stdout);
      assert.match(res.stdout, /updated/);
      const text = readFileSync(file, 'utf8');
      assert.ok(text.startsWith(original), 'original multiline markers and comments must be preserved');
      assert.equal((text.match(/^# >>> bloodlang mcp >>>$/gm) || []).length, 3);
      assert.equal((text.match(/^# <<< bloodlang mcp <<<$/gm) || []).length, 3);
      assert.equal((text.match(/^\[mcp_servers\.bloodlang\]$/gm) || []).length, 1);
      assert.ok(text.includes('# >>> bloodlang mcp >>>\n[mcp_servers.bloodlang]\ncommand = "node"'));
      if (!skipNoTomllib) {
        const parsed = parseTomlWithPython(text);
        assert.match(parsed.note, /# >>> bloodlang mcp >>>/);
        assert.match(parsed.note, /# <<< bloodlang mcp <<</);
        assert.match(parsed.literal, /# >>> bloodlang mcp >>>/);
        assert.equal(parsed.x, 1);
        assert.deepEqual(parsed.mcp_servers.other, { command: 'x' });
        assert.deepEqual(parsed.mcp_servers.bloodlang, { command: 'node', args: [server] });
      }
      assert.ok(existsSync(`${file}.bak-bloodlang`));
      const again = runReg(env, ['codex']);
      assert.equal(again.status, 0, again.stderr || again.stdout);
      assert.match(again.stdout, /already registered/);
      assert.equal(readFileSync(file, 'utf8'), text);
      assert.equal(existsSync(`${file}.bak-bloodlang.1`), false);
    });
  });

  test('codex fails closed on lone or duplicate managed marker lines', () => {
    const cases = [
      '# >>> bloodlang mcp >>>\n[mcp_servers.other]\ncommand = "x"\n',
      '[mcp_servers.other]\ncommand = "x"\n# <<< bloodlang mcp <<<\n',
      '# >>> bloodlang mcp >>>\n# >>> bloodlang mcp >>>\n# <<< bloodlang mcp <<<\n',
    ];
    for (const content of cases) {
      withHome(({ home, env }) => {
        const file = join(home, '.codex', 'config.toml');
        writeRel(home, '.codex/config.toml', content);
        const res = runReg(env, ['codex']);
        assert.equal(res.status, 1, JSON.stringify(content) + ' -> ' + res.stdout + res.stderr);
        assert.match(res.stderr, /malformed managed bloodlang block markers/);
        assert.equal(readFileSync(file, 'utf8'), content);
        assert.equal(existsSync(`${file}.bak-bloodlang`), false);
        const dry = runReg(env, ['codex', '--dry-run']);
        assert.equal(dry.status, 1);
        assert.equal(readFileSync(file, 'utf8'), content);
      });
    }
  });

  test('register-mcp invoked through a symlinked repository directory still writes configs', () => {
    withHome(({ home, env }) => {
      const linkDir = join(home, 'repo-link');
      symlinkSync(root, linkDir, 'dir');
      const res = runReg(env, ['cursor'], join(linkDir, 'tools', 'register-mcp.mjs'));
      assert.equal(res.status, 0, res.stderr || res.stdout);
      assert.match(res.stdout, /created|updated/);
      const cursor = JSON.parse(readFileSync(join(home, '.cursor', 'mcp.json'), 'utf8'));
      assert.deepEqual(cursor.mcpServers.bloodlang, { command: 'node', args: [server] });
    });
  });

  test('codex appends cleanly when existing file has no trailing newline', () => {
    withHome(({ home, env }) => {
      const file = join(home, '.codex', 'config.toml');
      writeRel(home, '.codex/config.toml', '[mcp_servers.other]\ncommand = "x"');
      const res = runReg(env, ['codex']);
      assert.equal(res.status, 0, res.stderr || res.stdout);
      const text = readFileSync(file, 'utf8');
      assert.ok(text.startsWith('[mcp_servers.other]\ncommand = "x"\n\n# >>> bloodlang mcp >>>\n'));
      assert.ok(text.endsWith('# <<< bloodlang mcp <<<\n'));
    });
  });

  test('usage errors exit 2 and --help/-h exit 0', () => {
    withHome(({ env }) => {
      for (const flag of ['--help', '-h']) {
        const res = runReg(env, [flag]);
        assert.equal(res.status, 0, res.stderr);
        assert.match(res.stdout, /Usage: node tools\/register-mcp\.mjs/);
        assert.match(res.stdout, /--dry-run/);
      }
      for (const args of [['--bogus'], ['-x'], ['--dry-run=1'], ['sublime'], ['opencode', 'nope']]) {
        const res = runReg(env, args);
        assert.equal(res.status, 2, args.join(' ') + ' -> ' + res.status + ' ' + res.stderr);
        assert.notEqual(res.stderr, '');
      }
      assert.match(runReg(env, ['--bogus']).stderr, /unknown flag: --bogus/);
      assert.match(runReg(env, ['sublime']).stderr, /unknown target: sublime/);
    });
  });
});
