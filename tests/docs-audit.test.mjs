import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, unlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { auditDocs, extractMarkdownAnchors, githubHeadingSlug, parseGitmodules, parseManifestPaths } from '../scripts/audit-docs.mjs';
import { P } from '../tools/lib.mjs';

const repoRoot = P.root;
const auditScript = join(repoRoot, 'scripts', 'audit-docs.mjs');

const GITMODULES = `[submodule "docs/public"]
\tpath = docs/public
\turl = https://github.com/enerBydev/blood-Super-Skills-docs.git
\tbranch = main
[submodule "docs/internal"]
\tpath = docs/internal
\turl = git@github.com:enerBydev/blood-Super-Skills-docs-internal.git
\tbranch = main
\tupdate = none
`;

const PUBLIC_DOCS = {
  'README.md': `# Public docs

See the [offline guide](guides/OFFLINE-INSTALL.md#install), the
[external site](https://example.com/docs), [email](mailto:docs@example.com),
and the [local anchor](#public-docs).

Inline code such as \`[ignored](missing.md)\` is not a link.

\`\`\`md
[ignored fenced link](also-missing.md)
\`\`\`

Normal prose uses todo, TODOS and mastodon without triggering markers.
`,
  'architecture/ARCHITECTURE.md': '# Architecture\n\nReturn to [README](../README.md).\n',
  'guides/OFFLINE-INSTALL.md': '# Offline install\n\n## Install\n\nSee [publishing](PUBLISHING.md).\n',
  'guides/PUBLISHING.md': '# Publishing\n\nSee [versioning](../reference/SKILL-VERSIONING.md).\n',
  'reference/SKILL-VERSIONING.md': '# Versioning\n\nSee [ADR index](../adr/README.md).\n',
  'adr/README.md': '# ADR index\n\nSee [architecture](../architecture/ARCHITECTURE.md).\n',
};

const INTERNAL_DOCS = {
  'README.md': '# Internal docs\n\nSee [program](program/README.md).\n',
  'program/README.md': '# Program\n\nBack to [README](../README.md).\n',
  'quality/README.md': '# Quality\n\nBack to [README](../README.md).\n',
  'operations/README.md': '# Operations\n\nBack to [README](../README.md).\n',
  'evidence/README.md': '# Evidence\n\nBack to [README](../README.md).\n',
  'evaluation/README.md': '# Evaluation\n\nBack to [README](../README.md).\n',
};

function writeFile(root, rel, content) {
  const abs = join(root, rel);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, content);
}

function writeManifest(root, repo, files, { backtick = true } = {}) {
  const rows = files.map((f) => {
    const cell = backtick ? `\`${f}\`` : f;
    return `| ${cell} | fixture file |`;
  }).join('\n');
  writeFile(root, `${repo}/FILE-MANIFEST.md`, `# File manifest\n\n| File | Purpose |\n| --- | --- |\n${rows}\n`);
}

function removeManifestEntry(root, repo, entry) {
  const abs = join(root, repo, 'FILE-MANIFEST.md');
  const lines = readFileSync(abs, 'utf8').split('\n').filter((line) => !line.trim().startsWith(`| \`${entry}\` |`));
  writeFileSync(abs, lines.join('\n'));
}

function addManifestEntry(root, repo, entry) {
  const abs = join(root, repo, 'FILE-MANIFEST.md');
  const text = readFileSync(abs, 'utf8');
  writeFileSync(abs, `${text.trimEnd()}\n| \`${entry}\` | added |\n`);
}

function appendFile(root, rel, addition) {
  const abs = join(root, rel);
  writeFileSync(abs, readFileSync(abs, 'utf8') + addition);
}

function makeFixture({ internal = true, backtick = true } = {}) {
  const root = mkdtempSync(join(tmpdir(), 'blood-docs-audit-'));
  writeFile(root, '.gitmodules', GITMODULES);
  writeFile(root, 'docs/README.md', '# Documentation federation\n\nFixture.\n');
  for (const [rel, content] of Object.entries(PUBLIC_DOCS)) writeFile(root, `docs/public/${rel}`, content);
  writeManifest(root, 'docs/public', ['README.md', 'FILE-MANIFEST.md', ...Object.keys(PUBLIC_DOCS).filter((f) => f !== 'README.md')], { backtick });
  if (internal) {
    for (const [rel, content] of Object.entries(INTERNAL_DOCS)) writeFile(root, `docs/internal/${rel}`, content);
    writeManifest(root, 'docs/internal', ['README.md', 'FILE-MANIFEST.md', ...Object.keys(INTERNAL_DOCS).filter((f) => f !== 'README.md')]);
  }
  return root;
}

function withFixture(fn, opts) {
  const root = makeFixture(opts);
  try { fn(root); } finally { rmSync(root, { recursive: true, force: true }); }
}

function assertFailure(report, code, ...substrings) {
  assert.equal(report.ok, false, 'expected audit failure');
  const matches = report.errors.filter((e) => e.code === code);
  assert.ok(matches.length > 0, `expected error code ${code}, got ${JSON.stringify(report.errors)}`);
  for (const text of substrings) {
    assert.ok(
      matches.some((e) => e.message.includes(text)),
      `expected ${code} to mention ${JSON.stringify(text)}, got ${JSON.stringify(matches)}`,
    );
  }
}

function runCli(args) {
  return spawnSync(process.execPath, [auditScript, ...args], { cwd: repoRoot, encoding: 'utf8' });
}

describe('docs audit: valid fixtures', () => {
  test('public-only fixture passes default and public-only audits', () => {
    withFixture((root) => {
      const report = auditDocs(root, { requireInternal: false });
      assert.equal(report.ok, true, JSON.stringify(report.errors));
      assert.deepEqual(report.audited, ['docs/public']);
      assert.deepEqual(report.skipped, ['docs/internal']);
      const publicOnly = auditDocs(root, { publicOnly: true });
      assert.equal(publicOnly.ok, true, JSON.stringify(publicOnly.errors));
      assert.deepEqual(publicOnly.audited, ['docs/public']);
      assert.deepEqual(publicOnly.skipped, ['docs/internal']);
    }, { internal: false });
  });

  test('full fixture passes default, public-only and require-internal audits', () => {
    withFixture((root) => {
      for (const options of [{}, { publicOnly: true }, { requireInternal: true }]) {
        const report = auditDocs(root, options);
        assert.equal(report.ok, true, JSON.stringify(report.errors));
      }
      const full = auditDocs(root, { requireInternal: true });
      assert.deepEqual(full.audited, ['docs/public', 'docs/internal']);
      assert.deepEqual(full.skipped, []);
      assert.equal(full.mode, 'require-internal');
    });
  });

  test('--public-only ignores a broken internal repo', () => {
    withFixture((root) => {
      appendFile(root, 'docs/internal/README.md', '\n[broken](missing.md)\n');
      assert.equal(auditDocs(root, { publicOnly: true }).ok, true);
      const defaultReport = auditDocs(root);
      assert.equal(defaultReport.ok, false);
      assertFailure(defaultReport, 'broken-link', 'README.md');
      assert.ok(defaultReport.errors.some((e) => e.repo === 'docs/internal' && e.code === 'broken-link'));
    });
  });

  test('accepts manifest paths with and without backticks', () => {
    withFixture((root) => {
      const files = ['README.md', 'FILE-MANIFEST.md', ...Object.keys(PUBLIC_DOCS).filter((f) => f !== 'README.md')];
      writeManifest(root, 'docs/public', files, { backtick: false });
      const report = auditDocs(root, { publicOnly: true });
      assert.equal(report.ok, true, JSON.stringify(report.errors));
      assert.equal(parseManifestPaths('| File | Purpose |\n| --- | --- |\n| \`README.md\` | x |\n| FILE-MANIFEST.md | y |\n').length, 2);
    });
  });

  test('accepts ./ prefixed manifest entries and existing root-relative links', () => {
    withFixture((root) => {
      const files = ['README.md', 'FILE-MANIFEST.md', ...Object.keys(PUBLIC_DOCS).filter((f) => f !== 'README.md')];
      writeManifest(root, 'docs/public', files.map((f) => `./${f}`));
      appendFile(root, 'docs/public/README.md', '\n[Root link](/guides/PUBLISHING.md)\n');
      const report = auditDocs(root, { publicOnly: true });
      assert.equal(report.ok, true, JSON.stringify(report.errors));
    });
  });

  test('CLI --json is deterministic and reports expected shape', () => {
    withFixture((root) => {
      const first = runCli(['--root', root, '--json']);
      const second = runCli(['--root', root, '--json']);
      assert.equal(first.status, 0, first.stderr);
      assert.equal(second.status, 0, second.stderr);
      assert.equal(first.stdout, second.stdout);
      const parsed = JSON.parse(first.stdout);
      assert.equal(parsed.ok, true);
      assert.deepEqual(parsed.audited, ['docs/public', 'docs/internal']);
      assert.deepEqual(parsed.errors, []);
      assert.equal(parsed.mode, 'default');
      const textRun = runCli(['--root', root]);
      assert.equal(textRun.status, 0);
      assert.match(textRun.stdout, /docs audit OK/);
    });
  });
});

describe('docs audit: manifest failures', () => {
  test('detects incomplete manifest coverage', () => {
    withFixture((root) => {
      removeManifestEntry(root, 'docs/public', 'guides/PUBLISHING.md');
      assertFailure(auditDocs(root, { publicOnly: true }), 'manifest-coverage', 'guides/PUBLISHING.md');
    });
  });

  test('detects manifest missing its own entry', () => {
    withFixture((root) => {
      removeManifestEntry(root, 'docs/public', 'FILE-MANIFEST.md');
      assertFailure(auditDocs(root, { publicOnly: true }), 'manifest-coverage', 'FILE-MANIFEST.md');
    });
  });

  test('detects manifest entry that does not exist', () => {
    withFixture((root) => {
      addManifestEntry(root, 'docs/public', 'guides/GHOST.md');
      assertFailure(auditDocs(root, { publicOnly: true }), 'manifest-entry-missing', 'guides/GHOST.md');
    });
  });

  test('detects duplicate manifest entries', () => {
    withFixture((root) => {
      addManifestEntry(root, 'docs/public', 'README.md');
      assertFailure(auditDocs(root, { publicOnly: true }), 'manifest-duplicate', 'README.md');
    });
  });

  test('detects escaping manifest entries', () => {
    withFixture((root) => {
      addManifestEntry(root, 'docs/public', '../outside.md');
      assertFailure(auditDocs(root, { publicOnly: true }), 'manifest-entry-missing', '../outside.md');
    });
  });

  test('detects missing FILE-MANIFEST.md', () => {
    withFixture((root) => {
      unlinkSync(join(root, 'docs/public/FILE-MANIFEST.md'));
      assertFailure(auditDocs(root, { publicOnly: true }), 'manifest-missing', 'FILE-MANIFEST.md');
    });
  });

  test('detects internal manifest failures when internal is present', () => {
    withFixture((root) => {
      removeManifestEntry(root, 'docs/internal', 'evaluation/README.md');
      const report = auditDocs(root);
      assertFailure(report, 'manifest-coverage', 'evaluation/README.md');
      assert.equal(report.errors.some((e) => e.repo === 'docs/internal'), true);
    });
  });

  test('parses only the inventory table and ignores auxiliary explanatory tables', () => {
    withFixture((root) => {
      appendFile(root, 'docs/public/FILE-MANIFEST.md', [
        '',
        '## Directory legend',
        '',
        '| Directory | Purpose |',
        '| --- | --- |',
        '| guides | User-facing guides |',
        '| architecture | Architecture notes |',
        '',
        '## Later path-like table',
        '',
        '| File | Notes |',
        '| --- | --- |',
        '| not-a-real-file.md | ignored because it is not the first path-like table |',
        '',
      ].join('\n'));
      const report = auditDocs(root, { publicOnly: true });
      assert.equal(report.ok, true, JSON.stringify(report.errors));
      const parsed = parseManifestPaths([
        '| Notes | Value |',
        '| --- | --- |',
        '| ignore | me |',
        '',
        '| Path | Purpose |',
        '| --- | --- |',
        '| \`README.md\` | docs |',
        '',
      ].join('\n'));
      assert.deepEqual(parsed, ['README.md']);
    });
  });

  test('accepts in-repository symlinks that are listed in the manifest', () => {
    withFixture((root) => {
      symlinkSync('README.md', join(root, 'docs/public/alias.md'));
      addManifestEntry(root, 'docs/public', 'alias.md');
      const report = auditDocs(root, { publicOnly: true });
      assert.equal(report.ok, true, JSON.stringify(report.errors));
    });
  });

  test('rejects symlinks that escape the docs repository', () => {
    withFixture((root) => {
      writeFile(root, 'outside.md', '# Outside\n');
      symlinkSync('../../outside.md', join(root, 'docs/public/escape.md'));
      addManifestEntry(root, 'docs/public', 'escape.md');
      const report = auditDocs(root, { publicOnly: true });
      assertFailure(report, 'symlink-invalid', 'escape.md');
      assertFailure(report, 'symlink-invalid', 'escapes the repository');
    });
  });

  test('rejects broken symlinks in the docs repository', () => {
    withFixture((root) => {
      symlinkSync('missing-target.md', join(root, 'docs/public/guides/broken.md'));
      addManifestEntry(root, 'docs/public', 'guides/broken.md');
      const report = auditDocs(root, { publicOnly: true });
      assertFailure(report, 'symlink-invalid', 'guides/broken.md');
      assertFailure(report, 'symlink-invalid', 'broken target');
    });
  });
});

describe('docs audit: markdown link failures', () => {
  test('detects broken relative links, anchors and root-relative links', () => {
    withFixture((root) => {
      appendFile(root, 'docs/public/README.md', '\n[broken](missing.md)\n[nested](../guides/nope.md#part)\n[root](/missing-root.md)\n');
      const report = auditDocs(root, { publicOnly: true });
      assertFailure(report, 'broken-link', 'missing.md');
      assertFailure(report, 'broken-link', '../guides/nope.md#part');
      assertFailure(report, 'broken-link', '/missing-root.md');
    });
  });

  test('detects broken reference-style definitions and nested file links', () => {
    withFixture((root) => {
      appendFile(root, 'docs/public/guides/PUBLISHING.md', '\n[ref][target]\n\n[target]: ../missing-ref.md\n');
      assertFailure(auditDocs(root, { publicOnly: true }), 'broken-link', '../missing-ref.md');
    });
  });

  test('detects broken links in internal docs', () => {
    withFixture((root) => {
      appendFile(root, 'docs/internal/program/README.md', '\n[missing](../quality/missing.md)\n');
      for (const report of [auditDocs(root), auditDocs(root, { requireInternal: true })]) {
        assertFailure(report, 'broken-link', 'program/README.md');
        assert.ok(report.errors.some((e) => e.repo === 'docs/internal' && e.code === 'broken-link'));
      }
    });
  });

  test('ignores external, mailto, anchor and code-span links', () => {
    withFixture((root) => {
      appendFile(root, 'docs/public/README.md', '\n[ok](https://example.org/x) [ok2](http://example.org/y) [mail](mailto:a@b.c) [anchor](#here)\n');
      const report = auditDocs(root, { publicOnly: true });
      assert.equal(report.ok, true, JSON.stringify(report.errors));
    });
  });

  test('accepts balanced parentheses and nested brackets in valid inline links/images', () => {
    withFixture((root) => {
      writeFile(root, 'docs/public/guides/a(1).md', '# Parenthesized filename\n');
      addManifestEntry(root, 'docs/public', 'guides/a(1).md');
      appendFile(root, 'docs/public/README.md', '\n[see [1]](guides/a(1).md) and ![img [v1]](guides/a(1).md)\n');
      const report = auditDocs(root, { publicOnly: true });
      assert.equal(report.ok, true, JSON.stringify(report.errors));
    });
  });

  test('detects broken links with nested brackets in link text', () => {
    withFixture((root) => {
      appendFile(root, 'docs/public/README.md', '\n[see [1]](missing.md)\n');
      assertFailure(auditDocs(root, { publicOnly: true }), 'broken-link', 'missing.md');
    });
  });

  test('ignores link-like lines inside indented code blocks', () => {
    withFixture((root) => {
      appendFile(root, 'docs/public/README.md', '\n\n    [indented](missing.md)\n\n\t[tabbed](also-missing.md)\n    [immediate](third-missing.md)\n');
      const report = auditDocs(root, { publicOnly: true });
      assert.equal(report.ok, true, JSON.stringify(report.errors));
    });
  });

  test('detects broken destinations of images nested inside clickable links', () => {
    withFixture((root) => {
      appendFile(root, 'docs/public/README.md', '\n[![alt](missing-image.png)](guides/missing-target.md)\n');
      const report = auditDocs(root, { publicOnly: true });
      assertFailure(report, 'broken-link', 'missing-image.png');
      assertFailure(report, 'broken-link', 'guides/missing-target.md');
    });
  });

  test('parses angle-bracket destinations containing parentheses', () => {
    withFixture((root) => {
      writeFile(root, 'docs/public/guides/b(1).md', '# Parenthesized target\n');
      addManifestEntry(root, 'docs/public', 'guides/b(1).md');
      appendFile(root, 'docs/public/README.md', '\n[ok angle](<guides/b(1).md>) [bad angle](<guides/missing)file.md>)\n');
      const report = auditDocs(root, { publicOnly: true });
      assert.equal(report.errors.some((e) => e.message.includes('guides/b(1).md')), false, JSON.stringify(report.errors));
      assertFailure(report, 'broken-link', 'guides/missing)file.md');
    });
  });

  test('audits links and placeholders in nested list items and list continuations', () => {
    withFixture((root) => {
      appendFile(root, 'docs/public/README.md', [
        '',
        '- list item',
        '    - nested [broken nested](guides/missing-nested.md)',
        '    continuation [broken continuation](guides/missing-cont.md) TODO in continuation',
        '',
      ].join('\n'));
      const report = auditDocs(root, { publicOnly: true });
      assertFailure(report, 'broken-link', 'guides/missing-nested.md');
      assertFailure(report, 'broken-link', 'guides/missing-cont.md');
      assertFailure(report, 'placeholder-marker', 'TODO');
    });
  });

  test('audits 4-space and tab paragraph continuation lines as prose', () => {
    withFixture((root) => {
      appendFile(root, 'docs/public/README.md', [
        '',
        'Some paragraph',
        '    continuation [space broken](guides/para-missing.md) TODO para',
        'Another paragraph',
        '\tcontinuation [tab broken](guides/tab-missing.md) FIXME tab',
        '',
      ].join('\n'));
      const report = auditDocs(root, { publicOnly: true });
      assertFailure(report, 'broken-link', 'guides/para-missing.md');
      assertFailure(report, 'broken-link', 'guides/tab-missing.md');
      assertFailure(report, 'placeholder-marker', 'TODO', 'FIXME');
    });
  });

  test('ignores indented code blocks nested inside list items', () => {
    withFixture((root) => {
      appendFile(root, 'docs/public/README.md', '\n- list item\n\n      [ignored code](guides/missing-list-code.md) TODO in list code\n');
      const report = auditDocs(root, { publicOnly: true });
      assert.equal(report.ok, true, JSON.stringify(report.errors));
    });
  });

  test('unindented heading terminates a list so a following indented block is code', () => {
    withFixture((root) => {
      appendFile(root, 'docs/public/README.md', [
        '',
        '- item',
        '# Heading',
        '',
        '    [ignored after heading](guides/missing-after-heading.md) TODO after heading',
        '',
      ].join('\n'));
      const report = auditDocs(root, { publicOnly: true });
      assert.equal(report.ok, true, JSON.stringify(report.errors));
    });
  });

  test('ignores indented code in blockquotes but audits blockquote prose', () => {
    withFixture((root) => {
      appendFile(root, 'docs/public/README.md', '\n>     [ignored quote code](guides/missing-quote-code.md)\n> [broken quote link](guides/missing-quote-link.md) TODO in quote\n');
      const report = auditDocs(root, { publicOnly: true });
      assertFailure(report, 'broken-link', 'guides/missing-quote-link.md');
      assertFailure(report, 'placeholder-marker', 'TODO');
      assert.equal(report.errors.some((e) => e.message.includes('missing-quote-code.md')), false, JSON.stringify(report.errors));
    });
  });

  test('validates anchors for relative local markdown links', () => {
    withFixture((root) => {
      writeFile(root, 'docs/public/guides/ANCHORS.md', [
        '# Anchors Guide',
        '',
        '## Setup Steps',
        '',
        '## Setup Steps',
        '',
        '## `code` and titles',
        '',
        '## snake_case_name',
        '',
        '## _emphasis_ and snake_case_name',
        '',
        'Setext Section',
        '--------------',
        '',
        '```md',
        '## Fake Heading',
        '```',
        '',
      ].join('\n'));
      addManifestEntry(root, 'docs/public', 'guides/ANCHORS.md');
      appendFile(root, 'docs/public/README.md', [
        '',
        '[a1](guides/ANCHORS.md#setup-steps)',
        '[a2](guides/ANCHORS.md#setup-steps-1)',
        '[a3](guides/ANCHORS.md#code-and-titles)',
        '[a4](guides/ANCHORS.md#setext-section)',
        '[a5](guides/ANCHORS.md#snake_case_name)',
        '[a6](guides/ANCHORS.md#emphasis-and-snake_case_name)',
        '[bad](guides/ANCHORS.md#missing-anchor)',
        '[fake](guides/ANCHORS.md#fake-heading)',
        '',
      ].join('\n'));
      const report = auditDocs(root, { publicOnly: true });
      for (const ok of ['#setup-steps', '#setup-steps-1', '#code-and-titles', '#setext-section', '#snake_case_name', '#emphasis-and-snake_case_name']) {
        assert.equal(report.errors.some((e) => e.message.includes(ok)), false, ok + ' :: ' + JSON.stringify(report.errors));
      }
      assertFailure(report, 'broken-link', 'missing-anchor');
      assertFailure(report, 'broken-link', 'fake-heading');
      assert.equal(githubHeadingSlug('Setup Steps'), 'setup-steps');
      assert.equal(githubHeadingSlug('`code` and titles'), 'code-and-titles');
      assert.equal(githubHeadingSlug('snake_case_name'), 'snake_case_name');
      assert.equal(githubHeadingSlug('_emphasis_ and snake_case_name'), 'emphasis-and-snake_case_name');
      const anchors = extractMarkdownAnchors('## Setup Steps\n\n## Setup Steps\n\n## Setup Steps\n\n```\n## Fake\n```\n');
      assert.deepEqual([...anchors].sort(), ['setup-steps', 'setup-steps-1', 'setup-steps-2']);
    });
  });

  test('audits relative links and anchors in docs/README.md', () => {
    withFixture((root) => {
      appendFile(root, 'docs/README.md', '\n[ok](public/guides/PUBLISHING.md) [ok anchor](public/guides/PUBLISHING.md#publishing) [broken](public/missing.md) [bad anchor](public/guides/PUBLISHING.md#nope)\n');
      const report = auditDocs(root, { publicOnly: true });
      assertFailure(report, 'broken-link', 'public/missing.md');
      assertFailure(report, 'broken-link', '#nope');
      assert.ok(report.errors.some((e) => e.repo === 'docs'), JSON.stringify(report.errors));
      assert.equal(report.errors.some((e) => e.message.includes('#publishing')), false, JSON.stringify(report.errors));
    });
  });
});

describe('docs audit: placeholder markers', () => {
  for (const marker of ['TODO', 'TBD', 'FIXME']) {
    test(`detects ${marker} placeholder marker`, () => {
      withFixture((root) => {
        appendFile(root, 'docs/public/guides/PUBLISHING.md', `\nAction item: ${marker} later.\n`);
        const report = auditDocs(root, { publicOnly: true });
        assertFailure(report, 'placeholder-marker', marker);
        assertFailure(report, 'placeholder-marker', 'guides/PUBLISHING.md');
      });
    });
  }

  test('detects placeholder in internal docs', () => {
    withFixture((root) => {
      appendFile(root, 'docs/internal/quality/README.md', '\nFIXME before release\n');
      assertFailure(auditDocs(root), 'placeholder-marker', 'FIXME');
    });
  });

  test('does not flag lowercase prose or words containing marker letters', () => {
    withFixture((root) => {
      appendFile(root, 'docs/public/README.md', '\nTodo list, todos los días, mastodon, XTBDX, XTODO, TODO2.\n');
      const report = auditDocs(root, { publicOnly: true });
      assert.equal(report.ok, true, JSON.stringify(report.errors));
    });
  });

  test('flags underscore-delimited marker tokens such as TODO_ITEM', () => {
    withFixture((root) => {
      appendFile(root, 'docs/public/README.md', '\nTODO_ITEM FIXME_LATER TBD_NOTE\n');
      const report = auditDocs(root, { publicOnly: true });
      assertFailure(report, 'placeholder-marker', 'TODO');
      assertFailure(report, 'placeholder-marker', 'FIXME');
      assertFailure(report, 'placeholder-marker', 'TBD');
    });
  });

  test('strips bare domains, link titles and image destinations consistently', () => {
    withFixture((root) => {
      appendFile(root, 'docs/public/README.md', [
        '',
        'Bare domains: example.com/TODO/path, sub.example.org/TBD, blood-lang.org/FIXME.',
        'Inline title: [ok](guides/PUBLISHING.md "TODO title").',
        'Image title: ![alt](guides/PUBLISHING.md "FIXME title").',
        'Angle: [ok](<guides/PUBLISHING.md>).',
        '',
        '[ref]: guides/PUBLISHING.md "TBD title"',
        '',
        '[ref2]: guides/PUBLISHING.md',
        '  "FIXME multiline title"',
        '',
      ].join('\n'));
      const report = auditDocs(root, { publicOnly: true });
      assert.equal(report.ok, true, JSON.stringify(report.errors));
    });
  });

  test('flags placeholders in link text and image alt text', () => {
    withFixture((root) => {
      appendFile(root, 'docs/public/README.md', '\n[link TODO](guides/PUBLISHING.md) ![alt TBD](guides/PUBLISHING.md)\n');
      const report = auditDocs(root, { publicOnly: true });
      assertFailure(report, 'placeholder-marker', 'TODO');
      assertFailure(report, 'placeholder-marker', 'TBD');
    });
  });

  test('checks and strips destinations of images nested in clickable links', () => {
    withFixture((root) => {
      appendFile(root, 'docs/public/README.md', '\n[![alt](guides/missing-TODO-image.png)](guides/PUBLISHING.md)\n');
      const report = auditDocs(root, { publicOnly: true });
      assertFailure(report, 'broken-link', 'missing-TODO-image.png');
      assert.equal(report.errors.some((e) => e.code === 'placeholder-marker'), false, JSON.stringify(report.errors));
    });
  });

  test('ignores markers in fenced code, indented code, inline code, comments and URLs', () => {
    withFixture((root) => {
      writeFile(root, 'docs/public/TODO_ref.md', '# Ref target\n');
      addManifestEntry(root, 'docs/public', 'TODO_ref.md');
      appendFile(root, 'docs/public/README.md', [
        '',
        '',
        '\`\`\`md',
        'TODO in fenced code',
        '\`\`\`',
        '',
        '    TODO in indented code',
        '',
        'Inline \`TODO in inline code\` and <!-- TODO in comment --> and',
        'https://example.com/TODO/path and www.example.com/TBD/page and mailto:TODO@example.com.',
        'A [link](https://example.com/FIXME/path) destination is not prose.',
        'A reference definition destination is not prose either:',
        '',
        '[ref]: TODO_ref.md',
        '',
      ].join('\n'));
      const report = auditDocs(root, { publicOnly: true });
      assert.equal(report.ok, true, JSON.stringify(report.errors));
    });
  });
});

describe('docs audit: federation structure', () => {
  test('detects wrong public HTTPS URL and credential URLs', () => {
    withFixture((root) => {
      const gm = join(root, '.gitmodules');
      const original = readFileSync(gm, 'utf8');
      writeFileSync(gm, original.replace('https://github.com/enerBydev/blood-Super-Skills-docs.git', 'http://github.com/enerBydev/blood-Super-Skills-docs.git'));
      assertFailure(auditDocs(root, { publicOnly: true }), 'gitmodules-mapping', 'docs/public');
      writeFileSync(gm, original.replace('https://github.com/enerBydev/blood-Super-Skills-docs.git', 'https://user:token@github.com/enerBydev/blood-Super-Skills-docs.git'));
      assertFailure(auditDocs(root, { publicOnly: true }), 'gitmodules-mapping', 'docs/public');
    });
  });

  test('detects wrong internal URL and missing entries in .gitmodules', () => {
    withFixture((root) => {
      const gm = join(root, '.gitmodules');
      const original = readFileSync(gm, 'utf8');
      writeFileSync(gm, original.replace('git@github.com:enerBydev/blood-Super-Skills-docs-internal.git', 'https://github.com/enerBydev/blood-Super-Skills-docs-internal.git'));
      assertFailure(auditDocs(root), 'gitmodules-mapping', 'docs/internal');
      writeFileSync(gm, GITMODULES.split('[submodule "docs/internal"]')[0]);
      assertFailure(auditDocs(root), 'gitmodules-mapping', 'docs/internal');
      writeFileSync(gm, original.replace('path = docs/public', 'path = docs/public-other'));
      assertFailure(auditDocs(root, { publicOnly: true }), 'gitmodules-mapping', 'docs/public');
    });
  });

  test('accepts case-insensitive section names, git-config comments and quoted values', () => {
    withFixture((root) => {
      const gm = join(root, '.gitmodules');
      writeFileSync(gm, [
        '[Submodule "docs/public"]',
        '\tPATH = "docs/public"',
        '\tURL = https://github.com/enerBydev/blood-Super-Skills-docs.git # public docs',
        '\tBRANCH = main',
        '[SUBMODULE "docs/internal"]',
        '\tpath = docs/internal ; private docs',
        '\turl = "git@github.com:enerBydev/blood-Super-Skills-docs-internal.git" # ssh',
        '\tbranch = main',
        '\tupdate = none ; skipped by recursive clones',
        '',
      ].join('\n'));
      const report = auditDocs(root, { publicOnly: true });
      assert.equal(report.ok, true, JSON.stringify(report.errors));
    });
  });

  test('rejects legacy dotted submodule sections and duplicate section names', () => {
    withFixture((root) => {
      const gm = join(root, '.gitmodules');
      const original = readFileSync(gm, 'utf8');
      writeFileSync(gm, original.replace('[submodule "docs/public"]', '[submodule.docs/public]'));
      const legacy = auditDocs(root, { publicOnly: true });
      assertFailure(legacy, 'gitmodules-mapping', 'legacy dotted submodule section');
      writeFileSync(gm, original + '\n[submodule "docs/public"]\n\tpath = docs/public\n\turl = https://github.com/enerBydev/blood-Super-Skills-docs.git\n');
      const dup = auditDocs(root, { publicOnly: true });
      assertFailure(dup, 'gitmodules-mapping', 'declares submodule section "docs/public" more than once');
    });
  });

  test('rejects unexpected extra submodule sections', () => {
    withFixture((root) => {
      appendFile(root, '.gitmodules', [
        '',
        '[submodule "extra"]',
        '\tpath = docs/extra',
        '\turl = https://example.com/extra.git',
        '',
      ].join('\n'));
      const report = auditDocs(root, { publicOnly: true });
      assertFailure(report, 'gitmodules-mapping', 'extra');
      assertFailure(report, 'gitmodules-mapping', 'docs/extra');
    });
  });

  test('detects missing .gitmodules and missing docs/README.md', () => {
    withFixture((root) => {
      unlinkSync(join(root, '.gitmodules'));
      unlinkSync(join(root, 'docs/README.md'));
      const report = auditDocs(root, { publicOnly: true });
      assertFailure(report, 'gitmodules-missing', '.gitmodules');
      assertFailure(report, 'federation-readme-missing', 'docs/README.md');
    });
  });

  test('detects missing docs/public and never treats it as optional', () => {
    withFixture((root) => {
      rmSync(join(root, 'docs/public'), { recursive: true, force: true });
      mkdirSync(join(root, 'docs/public'), { recursive: true });
      const report = auditDocs(root, { publicOnly: true });
      assertFailure(report, 'repo-missing', 'docs/public');
    });
  });

  test('requires internal only with --require-internal; empty internal dir is uninitialized', () => {
    withFixture((root) => {
      assert.equal(auditDocs(root, { requireInternal: true }).ok, true);
      rmSync(join(root, 'docs/internal'), { recursive: true, force: true });
      const defaultReport = auditDocs(root);
      assert.equal(defaultReport.ok, true, JSON.stringify(defaultReport.errors));
      assert.deepEqual(defaultReport.skipped, ['docs/internal']);
      assertFailure(auditDocs(root, { requireInternal: true }), 'repo-missing', 'docs/internal');
      mkdirSync(join(root, 'docs/internal'));
      assert.equal(auditDocs(root).ok, true);
      assertFailure(auditDocs(root, { requireInternal: true }), 'repo-missing', 'docs/internal');
    });
  });

  test('a non-empty internal directory without README is audited and fails', () => {
    withFixture((root) => {
      unlinkSync(join(root, 'docs/internal/README.md'));
      removeManifestEntry(root, 'docs/internal', 'README.md');
      const report = auditDocs(root);
      assertFailure(report, 'required-file-missing', 'README.md');
    });
  });
});

describe('docs audit: required files', () => {
  test('detects missing required public file when manifest is consistent', () => {
    withFixture((root) => {
      unlinkSync(join(root, 'docs/public/architecture/ARCHITECTURE.md'));
      removeManifestEntry(root, 'docs/public', 'architecture/ARCHITECTURE.md');
      // Remove links to the deleted file so only required-file-missing is reported.
      writeFileSync(join(root, 'docs/public/README.md'), '# Public\n');
      writeFileSync(join(root, 'docs/public/adr/README.md'), '# ADR\n');
      const report = auditDocs(root, { publicOnly: true });
      assertFailure(report, 'required-file-missing', 'architecture/ARCHITECTURE.md');
      assert.equal(report.errors.some((e) => e.code === 'manifest-coverage'), false);
    });
  });

  test('detects missing required internal file', () => {
    withFixture((root) => {
      unlinkSync(join(root, 'docs/internal/evaluation/README.md'));
      removeManifestEntry(root, 'docs/internal', 'evaluation/README.md');
      const report = auditDocs(root, { requireInternal: true });
      assertFailure(report, 'required-file-missing', 'evaluation/README.md');
    });
  });
});

describe('docs audit: CLI usage and parsing', () => {
  test('unknown arguments and bad flag combinations exit 2', () => {
    const unknown = runCli(['--nope']);
    assert.equal(unknown.status, 2);
    assert.match(unknown.stderr, /unknown argument/);
    const conflict = runCli(['--require-internal', '--public-only']);
    assert.equal(conflict.status, 2);
    assert.match(conflict.stderr, /mutually exclusive/);
    const missingRoot = runCli(['--root']);
    assert.equal(missingRoot.status, 2);
    const badRoot = runCli(['--root', join(tmpdir(), 'definitely-missing-docs-audit-root')]);
    assert.equal(badRoot.status, 2);
    const help = runCli(['--help']);
    assert.equal(help.status, 0);
    assert.match(help.stdout, /Usage: node scripts\/audit-docs\.mjs/);
  });

  test('failing --json run exits 1 with structured errors', () => {
    withFixture((root) => {
      appendFile(root, 'docs/public/README.md', '\n[broken](missing.md)\n');
      const run = runCli(['--root', root, '--json']);
      assert.equal(run.status, 1);
      const report = JSON.parse(run.stdout);
      assert.equal(report.ok, false);
      assert.equal(Array.isArray(report.errors), true);
      assert.ok(report.errors.some((e) => e.code === 'broken-link' && e.repo === 'docs/public'));
      for (const e of report.errors) {
        assert.equal(typeof e.repo, 'string');
        assert.equal(typeof e.code, 'string');
        assert.equal(typeof e.message, 'string');
      }
    });
  });

  test('parseGitmodules handles quoted values, comments and branch/update keys', () => {
    const parsed = parseGitmodules(`# comment\n[submodule "docs/public"]\n\tpath = "docs/public"\n\turl = "https://example.com/docs.git"\n\tbranch = main\n[submodule "docs/internal"]\n\tpath = docs/internal\n\turl = git@example.com:docs.git\n\tbranch = main\n\tupdate = none\n`);
    assert.deepEqual(parsed.map((s) => [s.name, s.path, s.url]), [
      ['docs/public', 'docs/public', 'https://example.com/docs.git'],
      ['docs/internal', 'docs/internal', 'git@example.com:docs.git'],
    ]);
    assert.deepEqual(Object.keys(parsed[0]), ['name', 'path', 'url']);
    assert.deepEqual(Object.keys(parsed[1]), ['name', 'path', 'url']);
  });
});

// Real-repository checks skip gracefully for public-only checkouts: the public
// test needs an initialized docs/public submodule, and the internal test runs
// only when docs/internal/README.md exists.
describe('docs audit: real repository', () => {
  const publicReady = existsSync(join(repoRoot, 'docs/public/.git')) && existsSync(join(repoRoot, 'docs/public/README.md'));
  const internalReady = existsSync(join(repoRoot, 'docs/internal/README.md'));

  test('public docs submodule passes audit', { skip: publicReady ? false : 'docs/public submodule is not initialized' }, () => {
    const report = auditDocs(repoRoot, { publicOnly: true });
    assert.equal(report.ok, true, JSON.stringify(report.errors, null, 2));
    assert.deepEqual(report.audited, ['docs/public']);
  });

  test('internal docs pass audit when docs/internal/README.md exists', { skip: internalReady ? false : 'docs/internal is not initialized (no docs/internal/README.md)' }, () => {
    assert.ok(publicReady, 'docs/public must be initialized alongside docs/internal');
    const report = auditDocs(repoRoot, { requireInternal: true });
    assert.equal(report.ok, true, JSON.stringify(report.errors, null, 2));
    assert.deepEqual(report.audited, ['docs/public', 'docs/internal']);
  });
});
