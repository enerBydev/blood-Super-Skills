import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve, sep } from 'node:path';
import { P } from '../tools/lib.mjs';
import {
  auditDocs,
  extractMarkdownLinkTargets,
  listRepoFiles,
  PLACEHOLDER_RE,
  parseManifestPaths,
  stripMarkdownNonProse,
  stripUrls,
} from '../scripts/audit-docs.mjs';

const repoRoot = P.root;
const docsPublic = join(repoRoot, 'docs', 'public');
const docsInternal = join(repoRoot, 'docs', 'internal');
const publicReady = existsSync(join(docsPublic, 'README.md'));
const internalReady = existsSync(join(docsInternal, 'README.md'));

const ROOT_GOVERNANCE = [
  'CONTRIBUTING.md',
  'SECURITY.md',
  'CODEOWNERS',
  'SUPPORT.md',
  '.github/ISSUE_TEMPLATE/issue.md',
  '.github/pull_request_template.md',
  '.editorconfig',
  '.gitattributes',
  'README.md',
  'AGENTS.md',
  'CHANGELOG.md',
  'docs/README.md',
];

const PUBLIC_REQUIRED = [
  'README.md',
  'FILE-MANIFEST.md',
  'REQUIREMENTS.md',
  'API.md',
  'TESTING.md',
  'OBSERVABILITY.md',
  'HARNESSES.md',
  'PROVENANCE.md',
  'RELEASE.md',
  'architecture/ARCHITECTURE.md',
  'guides/OFFLINE-INSTALL.md',
  'guides/PUBLISHING.md',
  'reference/SKILL-VERSIONING.md',
  'adr/README.md',
  'adr/ADR-0001-router-and-domain-skills.md',
  'adr/ADR-0002-zero-dependency-shared-core.md',
  'adr/ADR-0003-deterministic-lexical-retrieval.md',
  'adr/ADR-0004-read-only-mcp.md',
  'adr/ADR-0005-docs-federation-submodules.md',
  'adr/ADR-0006-branch-model.md',
  'adr/ADR-0007-dev-eval-loop-worktree.md',
  'adr/ADR-0008-provenance-untrusted-content.md',
  'adr/ADR-0009-observability-five-pillars.md',
  'adr/ADR-0010-provenance-scan-file-manifest.md',
  'adr/ADR-0011-ci-release-topology.md',
];

const INTERNAL_REQUIRED = [
  'README.md',
  'FILE-MANIFEST.md',
  'program/README.md',
  'program/PROGRAM.md',
  'program/ROADMAP.md',
  'program/ISSUE-CATALOG.md',
  'program/FILE-PLAN.md',
  'quality/README.md',
  'quality/QUALITY-GATES.md',
  'quality/RISK-REGISTER.md',
  'operations/README.md',
  'operations/OPERATIONS.md',
  'operations/DECISION-LOG.md',
  'evidence/README.md',
  'evaluation/README.md',
  'evaluation/EVALUATION-LOG.md',
];

const SECRET_PATTERNS = [
  /-----[A-Z ]*PRIVATE KEY-----/,
  /\bgh[pousr]_[A-Za-z0-9]{20,}/,
  /\bgithub_pat_[A-Za-z0-9_]{20,}/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bsk-[A-Za-z0-9-]{20,}/,
  /\bxox[baprs]-[A-Za-z0-9-]{10,}/,
  /\bnpm_[A-Za-z0-9]{20,}/,
  /\bAIza[0-9A-Za-z_-]{35}\b/,
  /\beyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/,
  /https?:\/\/[^\s/@]+:[^\s/@]+@/i,
  /(?:api[_-]?key|secret|password|token)\s*[:=]\s*["'][A-Za-z0-9_-]{16,}["']/i,
];

function read(rel) {
  return readFileSync(join(repoRoot, rel), 'utf8');
}

function readAbs(abs) {
  return readFileSync(abs, 'utf8');
}

function listMarkdown(absDir, rel = '') {
  const out = [];
  const dir = rel ? join(absDir, rel) : absDir;
  for (const name of readdirSync(dir).sort()) {
    if (name === '.git') continue;
    const childRel = rel ? `${rel}/${name}` : name;
    const childAbs = join(absDir, childRel);
    let isDir = false;
    try { isDir = readdirSync(childAbs) !== undefined; } catch { isDir = false; }
    if (isDir) out.push(...listMarkdown(absDir, childRel));
    else if (name.toLowerCase().endsWith('.md')) out.push(childRel);
  }
  return out;
}

function findLinks(text) {
  return extractMarkdownLinkTargets(text);
}

function isExternal(target) {
  return target.startsWith('#') || /^[A-Za-z][A-Za-z0-9+.-]*:/.test(target) || target.startsWith('//');
}

function brokenRelativeLinks(baseDir, relFile, text) {
  const broken = [];
  for (const rawTarget of findLinks(text)) {
    if (isExternal(rawTarget)) continue;
    let target = rawTarget;
    const hash = target.indexOf('#');
    if (hash >= 0) target = target.slice(0, hash);
    const query = target.indexOf('?');
    if (query >= 0) target = target.slice(0, query);
    if (!target) continue;
    try { target = decodeURIComponent(target); } catch { /* keep raw */ }
    const resolved = target.startsWith('/')
      ? resolve(baseDir, `.${target}`)
      : resolve(dirname(join(baseDir, relFile)), target);
    const rootAbs = resolve(baseDir);
    const inside = resolved === rootAbs || resolved.startsWith(rootAbs + sep);
    if (inside && !existsSync(resolved)) {
      // Uninitialized docs submodules have no content in a plain clone; links
      // into them are validated only when that docs repo is initialized, while
      // links inside initialized docs stay strictly checked.
      const publicRoot = resolve(rootAbs, 'docs', 'public');
      const internalRoot = resolve(rootAbs, 'docs', 'internal');
      const inDocs = (dir) => resolved === dir || resolved.startsWith(dir + sep);
      if (inDocs(publicRoot) && !existsSync(join(publicRoot, 'README.md'))) continue;
      if (inDocs(internalRoot) && !existsSync(join(internalRoot, 'README.md'))) continue;
    }
    if (!inside || !existsSync(resolved)) broken.push(`${relFile} -> ${rawTarget}`);
  }
  return broken;
}

function prose(text) {
  return stripUrls(stripMarkdownNonProse(text));
}

function secretFindings(text) {
  return SECRET_PATTERNS
    .map((re) => re.exec(text)?.[0])
    .filter(Boolean);
}

describe('governance: required files and templates', () => {
  test('required governance files exist', () => {
    for (const rel of ROOT_GOVERNANCE) {
      assert.ok(existsSync(join(repoRoot, rel)), `missing governance file: ${rel}`);
    }
  });

  test('issue template contains the minimum sections', () => {
    const text = read('.github/ISSUE_TEMPLATE/issue.md');
    for (const section of ['Contexto', 'Alcance', 'Entregables', 'Aceptación', 'Evidencia']) {
      assert.match(text, new RegExp(`^## ${section}$`, 'm'), `issue template missing section ${section}`);
    }
  });

  test('pull request template contains the minimum sections and checklist', () => {
    const text = read('.github/pull_request_template.md');
    for (const section of ['Resumen', 'Issue relacionado', 'Cambios', 'Documentación', 'Pruebas', 'Riesgos y limitaciones', 'Checklist']) {
      assert.match(text, new RegExp(`^## ${section}$`, 'm'), `PR template missing section ${section}`);
    }
    assert.match(text, /Closes #/);
    assert.match(text, /- \[ \]/, 'PR template needs checkboxes');
  });

  test('editorconfig, gitattributes and CODEOWNERS are well formed', () => {
    const editor = read('.editorconfig');
    assert.match(editor, /^root = true$/m);
    assert.match(editor, /charset = utf-8/);
    assert.match(editor, /end_of_line = lf/);
    assert.match(editor, /insert_final_newline = true/);
    const attrs = read('.gitattributes');
    assert.match(attrs, /^\* text=auto$/m);
    assert.match(attrs, /^\*\.md text eol=lf$/m);
    assert.match(attrs, /^\*\.png binary$/m);
    const owners = read('CODEOWNERS');
    assert.match(owners, /^\* @[A-Za-z0-9-]+$/m);
    assert.match(owners, /^\/\.github\/ @[A-Za-z0-9-]+$/m);
    assert.match(owners, /^\/docs\/ @[A-Za-z0-9-]+$/m);
  });
});

describe('governance: warnings and versions', () => {
  test('critical warnings are present in root governance docs', () => {
    const docs = {
      'README.md': read('README.md'),
      'SECURITY.md': read('SECURITY.md'),
      'CONTRIBUTING.md': read('CONTRIBUTING.md'),
    };
    for (const [file, text] of Object.entries(docs)) {
      const lower = text.toLowerCase();
      assert.ok(lower.includes('pre-alpha'), `${file}: missing pre-alpha warning`);
      assert.ok(/(criptograf|cripto|tls)/.test(lower), `${file}: missing crypto/TLS warning`);
      assert.ok(lower.includes('ownership'), `${file}: missing ownership checker warning`);
      assert.ok(lower.includes('anomalyco/blood'), `${file}: missing upstream policy warning`);
    }
    assert.match(read('README.md'), /no se abren PRs[^\n]*anomalyco\/blood/i);
    assert.match(read('SECURITY.md'), /no se abren PRs externos a[^\n]*anomalyco\/blood/i);
  });

  test('version carriers are consistent and match the changelog', () => {
    const version = read('VERSION').trim();
    assert.match(version, /^\d+\.\d+\.\d+$/);
    const pkg = JSON.parse(read('package.json'));
    const plugin = JSON.parse(read('.claude-plugin/plugin.json'));
    const manifest = JSON.parse(read('knowledge/manifest.json'));
    assert.equal(pkg.version, version);
    assert.equal(plugin.version, version);
    assert.equal(manifest.bundleVersion, version);
    assert.equal(pkg.dependencies, undefined, 'runtime dependencies must stay empty');
    const changelog = read('CHANGELOG.md');
    assert.match(changelog, /^# Changelog$/m);
    assert.match(changelog, /Keep a Changelog/);
    assert.match(changelog, /^## \[Unreleased\]$/m);
    assert.match(changelog, new RegExp(`^## \\[${version.replace(/\./g, '\\.')}\\] - \\d{4}-\\d{2}-\\d{2}$`, 'm'));
    assert.match(changelog, /^### Added$/m);
  });

  test('root docs live snapshot and quality statistics match bundle, index, evals and allowlist', () => {
    const manifest = JSON.parse(read('knowledge/manifest.json'));
    const index = JSON.parse(read('knowledge/search-index.json'));
    const guides = JSON.parse(read('shared/guide-topics.json')).topics.length;
    const allowlist = JSON.parse(read('shared/scan-allowlist.json')).entries;
    const routing = JSON.parse(read('evals/routing.json')).cases;
    const golden = JSON.parse(read('evals/golden-qa.json')).questions;
    const holdoutDoc = JSON.parse(read('evals/holdout.json'));
    const holdout = holdoutDoc.routing.length + holdoutDoc.questions.length;
    const baseline = JSON.parse(read('evals/baseline.json'));
    const quality = JSON.parse(read('shared/quality-baseline.json'));
    const manifestRows = parseManifestPaths(read('FILE-MANIFEST.md')).length;
    const scanned = listRepoFiles(join(repoRoot, 'knowledge', 'upstream')).length
      + listRepoFiles(join(repoRoot, 'knowledge', 'community')).length;
    const counts = manifest.counts;
    const fmt = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
    const bytes = fmt(counts.bytes);
    const terms = fmt(index.totals.terms);
    const thresholds = quality.coverage.thresholds;
    const instrumented = quality.coverage.instrumented.length;
    const mrr = baseline.metrics.golden.mrr;

    const readme = read('README.md');
    assert.ok(readme.includes(manifest.bloodLatest), 'README.md missing current Blood version ' + manifest.bloodLatest);
    for (const needle of [
      `${counts.files} archivos`,
      `${bytes} bytes`,
      `${index.totals.documents} documentos`,
      `${index.totals.sections} secciones`,
      `${terms} términos`,
      `${guides} guías oficiales`,
      `${counts.releases} releases y ${counts.advisories} advisories`,
      `${allowlist.length} entradas benignas`,
      `${scanned} archivos`,
      `${routing.length} casos de routing`,
      `${routing.length} routing + ${golden.length} QA`,
      `MRR ${mrr}`,
      `${thresholds.lines}/${thresholds.branches}/${thresholds.functions} sobre ${instrumented} archivos instrumentados`,
      `${manifestRows} filas / ${manifestRows} archivos`,
      'tools/sync-heal.mjs',
      'scripts/check-upstream-release.mjs',
    ]) {
      assert.ok(readme.includes(needle), `README.md missing live metric: ${needle}`);
    }

    const contributing = read('CONTRIBUTING.md');
    for (const needle of [
      `${index.totals.sections} secciones`,
      `${counts.files}/${counts.files} archivos`,
      `${manifestRows} filas / ${manifestRows} archivos`,
      `${routing.length}+${golden.length} + holdout ${holdout}`,
      `${thresholds.lines}/${thresholds.branches}/${thresholds.functions}`,
    ]) {
      assert.ok(contributing.includes(needle), `CONTRIBUTING.md missing live metric: ${needle}`);
    }
    assert.match(contributing, /tests con ambos submódulos/);

    const security = read('SECURITY.md');
    for (const needle of [
      `${scanned} archivos`,
      `${allowlist.length} entradas benignas`,
      `${counts.files} archivos`,
      `${bytes} bytes`,
      `${manifestRows} filas / ${manifestRows} archivos`,
    ]) {
      assert.ok(security.includes(needle), `SECURITY.md missing live metric: ${needle}`);
    }
    assert.match(security, /blood-sync[^\n]*actions/);

    const agents = read('AGENTS.md');
    for (const needle of [
      manifest.bloodLatest,
      `${counts.files} files`,
      `${bytes} bytes`,
      `${index.totals.documents} docs`,
      `${index.totals.sections} sections`,
      `${terms} terms`,
      `${guides} guide cards`,
      `${allowlist.length} allowlisted`,
      `${scanned} scanned`,
      `${routing.length} routing + ${golden.length} QA`,
      String(mrr),
      `${instrumented} instrumented`,
      `${manifestRows} rows`,
      'tools/sync-heal.mjs',
      'scripts/check-upstream-release.mjs',
    ]) {
      assert.ok(agents.includes(needle), `AGENTS.md missing live metric: ${needle}`);
    }
    for (const [file, text] of [['README.md', readme], ['CONTRIBUTING.md', contributing], ['SECURITY.md', security], ['AGENTS.md', agents]]) {
      assert.doesNotMatch(text, /v0\.0\.28|491 archivos|491\/491|2530 secciones|367 tests|6 entradas benignas/, file + ' still has stale snapshot/quality statistics');
    }
    const tarballDigest = 'f6e53f30123e7b1b7a8c2235290764dc2d6549943a50b1d67f9751eaccbd9e42';
    const sumsDigest = '5f07dae6da9b18304c45d8de393bd9d38392e0dc5525c39629b0a28063e174e8';
    const sbomDigest = 'c97fb326da8b3a2054e485304fb8a99d9ace6dc2cf1ee6cde846229fcd0d15c7';
    assert.ok(readme.includes(`\`blood-super-skills-0.2.1.tgz\` (4,805,458 B, SHA256 \`${tarballDigest}\`)`), 'README missing tarball digest/size association');
    assert.ok(readme.includes(`\`SHA256SUMS\` (196 B, SHA256 \`${sumsDigest}\`)`), 'README missing SHA256SUMS digest/size association');
    assert.ok(readme.includes(`\`blood-super-skills-0.2.1.sbom.json\` (111,226 B, SHA256 \`${sbomDigest}\`)`), 'README missing SBOM digest/size association');
    assert.ok(!readme.includes(`\`SHA256SUMS\` (196 B, SHA256 \`${sbomDigest}\`)`), 'SBOM digest must not be attributed to SHA256SUMS');
  });

  test('approved model loop and release target are documented', () => {
    assert.match(read('AGENTS.md'), /0\.1\.0/);
    assert.match(read('AGENTS.md'), /v0\.2\.0/);
    assert.match(read('AGENTS.md'), /v0\.2\.1/);
    if (internalReady) {
      const ops = readAbs(join(docsInternal, 'operations/OPERATIONS.md'));
      assert.ok(ops.includes('tokenrouter/deepseek/deepseek-v4.1-flash#max'), 'OPERATIONS misses canonical dev model');
      assert.ok(ops.includes('opencode/crux-alpha-free#max'), 'OPERATIONS misses canonical eval model');
      assert.ok(ops.includes('tokenrouter/deepseek/deepseek-v4.1-flash-1214-free#max'), 'OPERATIONS misses active fallback');
      assert.match(ops, /dev \(tokenrouter\/deepseek\/deepseek-v4\.1-flash#max\)/);
      assert.match(ops, /eval \(opencode\/crux-alpha-free#max\)/);
      assert.match(ops, /worktree/i);
      assert.match(ops, /staging/);
      assert.match(ops, /develop/);
      assert.match(ops, /main/);
      assert.match(ops, /merge commit \(no squash\)/);
      assert.match(ops, /fast-forward/);
      assert.match(ops, /alinear|alineación|alinea/i);
      assert.match(ops, /rama \`main\`|branch \`main\`/);
      assert.match(ops, /auto_classify/);
      assert.ok(ops.includes('openrouter/typesafe/jev-1.16'), 'OPERATIONS missing auto_classify model record');
      const program = readAbs(join(docsInternal, 'program/PROGRAM.md'));
      assert.match(program, /0\.1\.0/);
      assert.match(program, /v0\.2\.0/);
      assert.match(program, /0\.2\.1/);
      assert.match(program, /M0/);
      assert.match(program, /M4/);
    }
  });
});

describe('governance: links, placeholders and secrets in root files', () => {
  test('root README and governance docs relative links resolve', () => {
    const files = ['README.md', 'CONTRIBUTING.md', 'SECURITY.md', 'SUPPORT.md', 'AGENTS.md', 'docs/README.md'];
    const broken = [];
    for (const rel of files) broken.push(...brokenRelativeLinks(repoRoot, rel, read(rel)));
    assert.deepEqual(broken, []);
  });

  test('root governance files contain no placeholder markers', () => {
    const files = ['README.md', 'AGENTS.md', 'CONTRIBUTING.md', 'SECURITY.md', 'SUPPORT.md', 'CHANGELOG.md', '.github/ISSUE_TEMPLATE/issue.md', '.github/pull_request_template.md'];
    for (const rel of files) {
      const text = prose(read(rel));
      assert.equal(PLACEHOLDER_RE.test(text), false, `placeholder marker in ${rel}`);
    }
  });

  test('secret scanner and placeholder detector catch synthetic fixtures', () => {
    const synthetic = ['ghp', '_', 'A'.repeat(30)].join('');
    assert.ok(secretFindings(`token: ${synthetic}`).length > 0);
    assert.ok(PLACEHOLDER_RE.test(['TO', 'DO'].join('')));
    assert.deepEqual(secretFindings('no secrets here, password is documented in SECURITY.md'), []);
  });
});

describe('governance: public docs', () => {
  test('required public docs exist and audit passes', { skip: publicReady ? false : 'docs/public is not initialized' }, () => {
    for (const rel of PUBLIC_REQUIRED) {
      assert.ok(existsSync(join(docsPublic, rel)), `missing public doc: ${rel}`);
    }
    const report = auditDocs(repoRoot, { publicOnly: true });
    assert.equal(report.ok, true, JSON.stringify(report.errors, null, 2));
  });

  test('public README indexes every document and every ADR', { skip: publicReady ? false : 'docs/public is not initialized' }, () => {
    const readme = readAbs(join(docsPublic, 'README.md'));
    const targets = findLinks(readme);
    for (const rel of PUBLIC_REQUIRED) {
      if (rel === 'README.md') continue;
      assert.ok(targets.includes(rel), `public README does not link ${rel}`);
    }
  });

  test('ADR index and ADR records are consistent', { skip: publicReady ? false : 'docs/public is not initialized' }, () => {
    const adrDir = join(docsPublic, 'adr');
    const files = readdirSync(adrDir).filter((f) => /^ADR-\d{4}-.+\.md$/.test(f)).sort();
    assert.ok(files.length >= 11, `expected at least 11 ADR records, found ${files.length}`);
    const index = readAbs(join(adrDir, 'README.md'));
    const indexTargets = findLinks(index);
    for (const file of files) {
      assert.ok(indexTargets.includes(file), `adr/README.md does not link ${file}`);
      const text = readAbs(join(adrDir, file));
      for (const section of ['Status', 'Context', 'Decision', 'Consequences']) {
        assert.match(text, new RegExp(`^## ${section}$`, 'm'), `${file} missing ${section}`);
      }
      assert.match(text, /^## Status\n\n(?:proposed|accepted|superseded by \d{4}|deprecated)\b/m, `${file} has invalid status`);
      assert.match(text, /^# ADR-\d{4} — /m, `${file} missing title`);
    }
    for (const n of ['0001', '0005', '0008', '0009', '0010', '0011']) {
      assert.ok(files.some((f) => f.startsWith(`ADR-${n}-`)), `missing ADR-${n}`);
    }
    const publicReadme = readAbs(join(docsPublic, 'README.md'));
    for (const file of files) {
      assert.ok(publicReadme.includes(`adr/${file}`), `public README missing ADR link ${file}`);
    }
  });

  test('public docs have no placeholders, secret-like values or internal program paths', { skip: publicReady ? false : 'docs/public is not initialized' }, () => {
    for (const rel of listMarkdown(docsPublic)) {
      const text = readAbs(join(docsPublic, rel));
      assert.equal(PLACEHOLDER_RE.test(prose(text)), false, `placeholder marker in docs/public/${rel}`);
      const secrets = secretFindings(text);
      assert.deepEqual(secrets, [], `secret-like value in docs/public/${rel}: ${secrets.join(', ')}`);
      assert.doesNotMatch(text, /docs\/internal\/(program|quality|operations|evaluation|evidence)\//, `internal program path leaked in docs/public/${rel}`);
      assert.doesNotMatch(text, /blood-Super-Skills-docs-internal\.git#|ssh:\/\/.*@/, `credential-like URL in docs/public/${rel}`);
    }
  });

  test('public docs preserve critical warnings and honest status labels', { skip: publicReady ? false : 'docs/public is not initialized' }, () => {
    const readme = readAbs(join(docsPublic, 'README.md')).toLowerCase();
    assert.ok(readme.includes('pre-alpha'));
    assert.ok(readme.includes('cryptography and tls are unaudited'));
    assert.ok(readme.includes('ownership checker'));
    assert.ok(readme.includes('anomalyco/blood'));
    const version = read('VERSION').trim();
    assert.ok(readme.includes(version), 'public README must state current version');
    const obs = readAbs(join(docsPublic, 'OBSERVABILITY.md')).toLowerCase();
    for (const pillar of ['monitorear', 'medir', 'trazar', 'observar', 'testear']) {
      assert.ok(obs.includes(pillar), `OBSERVABILITY missing pillar ${pillar}`);
    }
    assert.ok(obs.includes('implemented'));
    assert.ok(obs.includes(version));
    const release = readAbs(join(docsPublic, 'RELEASE.md')).toLowerCase();
    assert.ok(release.includes('0.2.0'));
    assert.ok(release.includes('0.2.1'));
    assert.match(release, /no npm package has been published/);
    assert.ok(release.includes('released'));
    assert.match(release, /53292697572/);
    assert.ok(release.includes('3c4bcec'));
    assert.ok(release.includes('eb11cd5'));
    assert.ok(release.includes('53292658331'));
    assert.match(release, /merge commit \(not squash\)/);
    assert.match(release, /fast-forward/);
    assert.match(release, /aggregator .*branch .*\`main\`|branch \`main\` pinned to the release commit/);
    assert.match(release, /update = none/);
    assert.match(release, /eotp\/2fa|eotp/);
  });
});

describe('governance: internal docs', () => {
  test('required internal docs exist and full audit passes', { skip: internalReady ? false : 'docs/internal is not initialized' }, () => {
    for (const rel of INTERNAL_REQUIRED) {
      assert.ok(existsSync(join(docsInternal, rel)), `missing internal doc: ${rel}`);
    }
    const report = auditDocs(repoRoot, { requireInternal: true });
    assert.equal(report.ok, true, JSON.stringify(report.errors, null, 2));
  });

  test('issue catalog covers all 17 issues with GitHub numbers, dependencies, deliverables and acceptance', { skip: internalReady ? false : 'docs/internal is not initialized' }, () => {
    const catalog = readAbs(join(docsInternal, 'program/ISSUE-CATALOG.md'));
    const issues = [
      ['ISS-001', 3], ['ISS-002', 4], ['ISS-003', 5], ['ISS-004', 6], ['ISS-005', 7],
      ['ISS-006', 8], ['ISS-007', 9], ['ISS-008', 10], ['ISS-009', 11], ['ISS-010', 12],
      ['ISS-011', 26], ['ISS-012', 30], ['ISS-013', 31], ['ISS-014', 32], ['ISS-015', 33], ['ISS-016', 38],
      ['ISS-017', 43],
    ];
    assert.equal(issues.length, 17);
    for (const [id, issueNumber] of issues) {
      const heading = new RegExp(`^## ${id} — #${issueNumber} — `, 'm');
      assert.match(catalog, heading, `catalog missing section for ${id} (#${issueNumber})`);
      const start = catalog.search(heading);
      const rest = catalog.slice(start);
      const next = rest.slice(1).search(/^## (?:ISS-\d{3} |Reglas del catálogo)/m);
      const section = next >= 0 ? rest.slice(0, next + 1) : rest;
      assert.match(section, /\*\*Dependencias:\*\*/, `${id} missing dependencies`);
      assert.match(section, /\*\*Alcance:\*\*/, `${id} missing scope`);
      assert.match(section, /\*\*Entregables:\*\*/, `${id} missing deliverables`);
      assert.match(section, /\*\*Aceptación:\*\*/, `${id} missing acceptance`);
      assert.ok(section.includes(`https://github.com/enerBydev/blood-Super-Skills/issues/${issueNumber}`), `${id} missing GitHub issue URL`);
    }
    for (const [id, n] of issues.slice(0, 16)) {
      assert.match(catalog, new RegExp(`${id} \\| #${n} \\|.*\\*\\*Cerrado\\*\\*`), `${id} should be Cerrado in summary table`);
    }
    assert.match(catalog, /ISS-017 \| #43 \|.*\*\*En progreso\*\*/);
    for (const sha of ['5e4639d', '11aae0e', '997d45f', '6f4a543', 'a7f8667', '0568554', 'c7db2db', 'd842456', 'eb76107', 'a3db686', 'fe10821', 'b88dc91', '36cecba', '3e3adb0', '478a2f2', '3c4bcec', 'eb11cd5', '8c919a3', '3fc8498']) {
      assert.ok(catalog.includes(sha), `issue catalog missing merge SHA ${sha}`);
    }
    assert.match(catalog, /53226615584/);
    assert.match(catalog, /0e76912/);
    assert.match(catalog, /53292697572/);
  });

  test('quality gates report exact current metrics consistent with live repo data', { skip: internalReady ? false : 'docs/internal is not initialized' }, () => {
    const gates = readAbs(join(docsInternal, 'quality/QUALITY-GATES.md'));
    for (const state of ['sin-baseline', 'baseline', 'gate', 'ratchet']) {
      assert.ok(gates.includes(`\`${state}\``) || gates.includes(state), `QUALITY-GATES missing state ${state}`);
    }
    assert.match(gates, /no se inventa/i);
    assert.match(gates, /cobertura/i);
    assert.match(gates, /benchmark/i);
    assert.match(gates, /evals/i);
    const index = JSON.parse(read('knowledge/search-index.json'));
    const routing = JSON.parse(read('evals/routing.json')).cases;
    const golden = JSON.parse(read('evals/golden-qa.json')).questions;
    const holdoutDoc = JSON.parse(read('evals/holdout.json'));
    const holdout = holdoutDoc.routing.length + holdoutDoc.questions.length;
    const evalTotal = routing.length + golden.length + holdout;
    const baseline = JSON.parse(read('evals/baseline.json'));
    const quality = JSON.parse(read('shared/quality-baseline.json'));
    const manifest = JSON.parse(read('knowledge/manifest.json'));
    const manifestRows = parseManifestPaths(read('FILE-MANIFEST.md')).length;
    const allowlist = JSON.parse(read('shared/scan-allowlist.json')).entries;
    const scanned = listRepoFiles(join(repoRoot, 'knowledge', 'upstream')).length
      + listRepoFiles(join(repoRoot, 'knowledge', 'community')).length;
    const thresholds = quality.coverage.thresholds;
    const thresholdStr = `${thresholds.lines}/${thresholds.branches}/${thresholds.functions}`;
    const instrumented = quality.coverage.instrumented.length;
    const mrr = baseline.metrics.golden.mrr;
    // Exact live values the internal gate catalog must state (no loose regexes).
    assert.equal(index.totals.sections, 2636);
    assert.equal(routing.length, 118);
    assert.equal(golden.length, 75);
    assert.equal(holdout, 16);
    assert.equal(evalTotal, 209);
    assert.equal(baseline.metrics.golden.total, 75);
    assert.equal(baseline.metrics.overall.total, 193);
    assert.equal(mrr, 0.879333);
    assert.equal(thresholdStr, '90/80/92');
    assert.equal(instrumented, 22);
    assert.equal(manifestRows, 126);
    assert.equal(manifest.counts.files, 525);
    assert.equal(allowlist.length, 7);
    assert.equal(scanned, 526);
    for (const needle of [
      '402 tests',
      '402/402',
      '389 pass + 13 skips',
      '395 pass + 7 skips',
      `${index.totals.sections} secciones`,
      `${routing.length} routing + ${golden.length} QA`,
      `${evalTotal} passed`,
      `${baseline.metrics.overall.total}/${baseline.metrics.overall.total}`,
      `MRR ${mrr}`,
      '16/16',
      thresholdStr,
      `${instrumented} archivos instrumentados`,
      `${manifestRows} filas / ${manifestRows} archivos`,
      '525/525',
      `${scanned} files`,
      `${allowlist.length} findings (${allowlist.length} allowed`,
    ]) {
      assert.ok(gates.includes(needle), `QUALITY-GATES missing exact current metric: ${needle}`);
    }
    assert.doesNotMatch(gates, /\b367 tests\b|\b184\/184\b|\b0\.876889\b|\b491\/491\b|\b2530 secciones\b|\b123 filas\b|\b90\/79\/92\b/);
  });

  test('risk register includes ISS-001 residuals and model fallback', { skip: internalReady ? false : 'docs/internal is not initialized' }, () => {
    const risks = readAbs(join(docsInternal, 'quality/RISK-REGISTER.md'));
    for (const id of ['F1-R', 'F2-R', 'F3-R', 'F5-R']) {
      assert.ok(risks.includes(id), `RISK-REGISTER missing residual ${id}`);
    }
    assert.ok(risks.includes('tokenrouter/deepseek/deepseek-v4.1-flash#max'));
    assert.ok(risks.includes('opencode/crux-alpha-free#max'));
    assert.ok(risks.includes('tokenrouter/deepseek/deepseek-v4.1-flash-1214-free#max'));
    assert.ok(risks.includes('OpenRouter'));
    assert.match(risks, /saldo/);
    assert.match(risks, /límite de uso gratuito/);
    for (const id of ['R-019', 'R-025', 'R-026', 'R-027', 'R-028', 'S-01', 'NFD-01', 'TOML-01', 'IL-BQ', 'R2-03', 'EV-011', 'F-03-R2']) {
      assert.ok(risks.includes(id), `RISK-REGISTER missing updated risk/residual ${id}`);
    }
    assert.match(risks, /R-012 \|.*Cerrado/);
    assert.match(risks, /R-023 \|.*Cerrado/);
    assert.match(risks, /R-024 \|.*Cerrado/);
    assert.match(risks, /R-019 \|.*Mitigado con límites/);
    assert.match(risks, /R-025 \|.*Cerrado/);
    assert.match(risks, /R-026 \|.*Abierto \(operador\)/);
    assert.match(risks, /R-027 \|.*Cerrado/);
    assert.ok(risks.includes('53292658331'));
    assert.ok(risks.includes('3c4bcec'));
  });

  test('operations document handoffs, severities and definition of done', { skip: internalReady ? false : 'docs/internal is not initialized' }, () => {
    const ops = readAbs(join(docsInternal, 'operations/OPERATIONS.md'));
    for (const needle of ['Plantilla dev→eval', 'Plantilla eval→dev', 'S1 Bloqueante', 'S2 Alta', 'S3 Media', 'S4 Baja', 'Definición de terminado', 'Orden de submódulos', 'Promoción']) {
      assert.ok(ops.includes(needle), `OPERATIONS missing ${needle}`);
    }
    assert.match(ops, /git submodule update --init --recursive/);
    assert.match(ops, /squash/i);
    assert.match(ops, /merge commit \(no squash\)/);
    assert.match(ops, /fast-forward/);
    assert.match(ops, /update = none/);
    assert.ok(ops.includes('rama \`main\`') || ops.includes('rama `main`'), 'OPERATIONS missing aggregator main branch');
    assert.ok(ops.includes('53226615584'));
    assert.ok(ops.includes('enforce_admins'));
    assert.ok(ops.includes('auto_classify'));
    assert.ok(ops.includes('53292697572'));
    assert.ok(ops.includes('eb11cd5'));
    assert.ok(ops.includes('53292658331'));
  });

  test('evaluation log documents ISS-001 rounds and residual findings', { skip: internalReady ? false : 'docs/internal is not initialized' }, () => {
    const log = readAbs(join(docsInternal, 'evaluation/EVALUATION-LOG.md'));
    assert.match(log, /ISS-001/);
    assert.match(log, /ISS-002/);
    assert.match(log, /2 \(|2 rondas|Rondas:\*\* 2/);
    assert.match(log, /PASS/);
    assert.match(log, /5e4639d/);
    assert.match(log, /a9b4ef5/);
    assert.match(log, /e831b5c/);
    assert.ok(log.includes('fallback'));
    for (const id of ['## #26', '## #30', '## #31', '## #32', '## #33', '## #38', '## #43']) {
      assert.ok(log.includes(id), `EVALUATION-LOG missing entry ${id}`);
    }
    assert.ok(log.includes('53226615584'));
    assert.ok(log.includes('53292697572'));
    assert.ok(log.includes('auto_classify'));
    assert.ok(log.includes('openrouter/typesafe/jev-1.16'));
  });
});
