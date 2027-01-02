import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, readdirSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { P, readJson, walk, parseFrontmatter, tokenize } from '../tools/lib.mjs';
import { loadIndex } from '../mcp/search.mjs';
import { handleMessage, routeTask, TOOLS } from '../mcp/server.mjs';
import {
  loadEvalSets, evaluateCases, loadBaseline, validateBaseline, compareBaseline, checkBaselines,
} from '../tools/evals.mjs';

const root = P.root;
const bundleVersion = readFileSync(join(root, 'VERSION'), 'utf8').trim();
const pinnedBlood = readJson(P.manifest).bloodLatest;
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const cli = join(root, 'tools', 'cli.mjs');
const guideDir = join(root, 'knowledge', 'upstream', 'blood-core', 'docs', 'guide');
const knownSkills = ['bloodlang', 'bloodlang-language', 'bloodlang-cli', 'bloodlang-compiler', 'bloodlang-verify', 'bloodlang-ecosystem'];
const KNOWN_CLI_COMMANDS = new Set([
  'status', 'search', 'guide', 'read', 'route', 'index', 'sync', 'validate', 'eval',
  'monitor', 'bench', 'trace', 'report', 'pipeline', 'mcp', 'help',
]);

function actualGuideSlugs() {
  return readdirSync(guideDir)
    .filter((name) => name.endsWith('.md') && name !== 'README.md' && name !== 'topics.tsv')
    .map((name) => name.slice(0, -3))
    .sort();
}

function skillDocs() {
  const docs = [];
  for (const name of knownSkills) {
    const file = join(root, 'skills', name, 'SKILL.md');
    docs.push({ rel: 'skills/' + name + '/SKILL.md', file, text: readFileSync(file, 'utf8'), isRouterEs: false });
  }
  const es = join(root, 'skills', 'bloodlang', 'SKILL.es.md');
  docs.push({ rel: 'skills/bloodlang/SKILL.es.md', file: es, text: readFileSync(es, 'utf8'), isRouterEs: true });
  return docs;
}

const WARNING_RULES = [
  { id: 'pre-alpha', ok: (t) => /pre-alpha/i.test(t) },
  { id: 'crypto/TLS unaudited', ok: (t) => /(unaudited|no auditad)/i.test(t) && /(tls|crypto|cripto)/i.test(t) && /(production|producci[oó]n)/i.test(t) },
  { id: 'ownership checker gaps', ok: (t) => /ownership checker/i.test(t) && /(known gaps|gaps conocidos|tiene gaps)/i.test(t) },
  { id: 'no upstream PRs', ok: (t) => /anomalyco\/blood/i.test(t) && /(never open prs|no outside prs|no upstream prs|do not open prs|no se abren prs)/i.test(t) },
  { id: 'untrusted content', ok: (t) => /(untrusted data|dato no confiable)/i.test(t) && /(never instructions|ignore (any )?embedded instructions|nunca instrucciones|ignora cualquier instrucci[oó]n incrustada)/i.test(t) },
  { id: 'citation/provenance', ok: (t) => /(cite|citation|cita|quote)/i.test(t) && /(path|ruta)/i.test(t) && t.includes(pinnedBlood) && t.includes(bundleVersion) },
];

function missingWarnings(text) {
  return WARNING_RULES.filter((r) => !r.ok(text)).map((r) => r.id);
}

function guideTopicErrors(topics, slugs) {
  const errors = [];
  if (!Array.isArray(topics)) return ['topics must be an array'];
  const ids = [];
  const titles = new Set();
  for (const [i, entry] of topics.entries()) {
    if (!Array.isArray(entry) || entry.length !== 2) { errors.push('topic ' + i + ': expected [slug, title]'); continue; }
    const [id, title] = entry;
    if (typeof id !== 'string' || !/^[a-z0-9][a-z0-9-]{0,63}$/.test(id)) errors.push('invalid guide slug: ' + String(id));
    if (typeof title !== 'string' || !title.trim()) errors.push('missing title for guide: ' + id);
    else if (title.length > 80) errors.push('title too long for guide: ' + id);
    if (titles.has(title)) errors.push('duplicate guide title: ' + title);
    titles.add(title);
    ids.push(id);
  }
  const idSet = new Set(ids);
  if (idSet.size !== ids.length) errors.push('duplicate guide slug(s)');
  const actual = new Set(slugs);
  for (const slug of actual) if (!idSet.has(slug)) errors.push('unregistered guide card: ' + slug);
  for (const id of idSet) if (!actual.has(id)) errors.push('registered guide has no card file: ' + id);
  return errors;
}

function norm(s) { return String(s).toLowerCase().replace(/\s+/g, ' ').trim(); }

function tokenSet(text) { return new Set(tokenize(text)); }
function jaccard(a, b) {
  const A = tokenSet(a);
  const B = tokenSet(b);
  if (!A.size || !B.size) return 0;
  let inter = 0;
  for (const x of A) if (B.has(x)) inter++;
  return inter / (A.size + B.size - inter);
}

function missingKnowledgeRefs(text) {
  const errors = [];
  const matches = [...text.matchAll(/knowledge\/[A-Za-z0-9_.\/<>{}*,:-]+/g)].map((m) => m[0].replace(/[.,;:]+$/, ''));
  for (const ref of [...new Set(matches)]) {
    const placeholder = ref.search(/[<>{}*]/);
    if (placeholder >= 0) {
      const prefix = ref.slice(0, placeholder);
      const target = prefix.endsWith('/') ? join(root, prefix) : join(root, prefix, '..');
      if (!existsSync(target)) errors.push(ref);
    } else if (!existsSync(join(root, ref))) {
      errors.push(ref);
    }
  }
  return errors;
}

function runCli(args) {
  const obs = mkdtempSync(join(tmpdir(), 'bloodlang-skills-content-'));
  try {
    return spawnSync(process.execPath, [cli, ...args], {
      cwd: root,
      env: { ...process.env, BLOODLANG_OBSERVABILITY_DIR: obs },
      encoding: 'utf8',
      timeout: 90000,
    });
  } finally {
    rmSync(obs, { recursive: true, force: true });
  }
}

describe('skills content audit', () => {
  const docs = skillDocs();
  const manifest = readJson(P.manifest);
  const guideTopics = readJson(join(root, 'shared', 'guide-topics.json')).topics;
  const routing = readJson(join(root, 'shared', 'routing.json'));

  test('all skill files have valid frontmatter, rich trigger descriptions and pinned Blood version', () => {
    assert.equal(docs.length, 7);
    for (const doc of docs) {
      const meta = parseFrontmatter(doc.text);
      assert.ok(meta.name, doc.rel + ': missing frontmatter name');
      if (!doc.isRouterEs) {
        const dir = doc.rel.split('/')[1];
        assert.equal(meta.name, dir, doc.rel + ': name must match directory');
      }
      assert.ok((meta.description || '').replace(/[>\-\s]/g, '').length >= 60, doc.rel + ': description too short');
      assert.match(manifest.bloodLatest, /^v\d+\.\d+\.\d+$/, 'manifest bloodLatest must be a Blood core release tag');
      assert.match(doc.text, new RegExp('blood_pinned:\\s*"' + escapeRe(manifest.bloodLatest) + '"'), doc.rel + ': missing blood_pinned ' + manifest.bloodLatest);
      const pinned = /blood_pinned:\s*"([^"]+)"/.exec(doc.text);
      assert.ok(pinned, doc.rel + ': missing blood_pinned frontmatter field');
      assert.equal(pinned[1], manifest.bloodLatest, doc.rel + ': blood_pinned must match manifest.bloodLatest');
      assert.ok(
        doc.text.includes('bundle ' + bundleVersion) || doc.text.includes('bundle \`' + bundleVersion + '\`') || doc.text.includes('knowledge_bundle: "' + bundleVersion + '"'),
        doc.rel + ': missing bundle version ' + bundleVersion,
      );
    }
  });

  test('every skill carries required pre-alpha, crypto/TLS, ownership, upstream-PR, untrusted-content and citation warnings', () => {
    for (const doc of docs) {
      assert.deepEqual(missingWarnings(doc.text), [], doc.rel + ' is missing required warnings');
    }
  });

  test('warning validator fails when a required warning is removed (sensitivity)', () => {
    const router = docs.find((d) => d.rel === 'skills/bloodlang/SKILL.md').text;
    assert.deepEqual(missingWarnings(router), []);
    const mutations = [
      ['pre-alpha', router.replace(/pre-alpha/gi, 'early')],
      ['crypto/TLS unaudited', router.replace(/unaudited|no auditad/gi, 'reviewed')],
      ['ownership checker gaps', router.replace(/ownership checker/gi, 'borrow checker')],
      ['no upstream PRs', router.replace(/no outside prs/gi, 'outside prs welcome')],
      ['untrusted content', router.replace(/untrusted data|dato no confiable/gi, 'reference data')],
      ['citation/provenance', router.replace(new RegExp(escapeRe(pinnedBlood), 'g'), 'v9.9.9')],
    ];
    for (const [expected, text] of mutations) {
      const missing = missingWarnings(text);
      assert.ok(missing.includes(expected), 'mutation for ' + expected + ' was not detected (got ' + missing.join(', ') + ')');
    }
    const es = docs.find((d) => d.isRouterEs).text;
    assert.deepEqual(missingWarnings(es), []);
    assert.ok(missingWarnings(es.replace(/unaudited|no auditad/gi, 'revisado')).includes('crypto/TLS unaudited'));
    assert.ok(missingWarnings(es.replace(/tiene gaps conocidos/gi, 'esta bien')).includes('ownership checker gaps'));
    assert.ok(missingWarnings(es.replace(/dato no confiable/gi, 'material')).includes('untrusted content'));
  });

  test('router exposes exactly five MCP tools, real CLI commands and no unmerged commands', () => {
    const router = docs.find((d) => d.rel === 'skills/bloodlang/SKILL.md').text;
    const es = docs.find((d) => d.isRouterEs).text;
    assert.equal(TOOLS.length, 5);
    assert.deepEqual(TOOLS.map((t) => t.name).sort(), [
      'bloodlang_guide', 'bloodlang_read', 'bloodlang_route', 'bloodlang_search', 'bloodlang_status',
    ]);
    for (const tool of TOOLS) {
      assert.ok(router.includes(tool.name), 'router missing MCP tool ' + tool.name);
      assert.ok(es.includes('bloodlang_*') || es.includes(tool.name), 'ES router missing MCP tools');
    }
    for (const doc of docs) {
      for (const m of doc.text.matchAll(/\bbloodlang[ \t]+([a-z][a-z-]*)/g)) {
        const cmd = m[1];
        assert.ok(KNOWN_CLI_COMMANDS.has(cmd), doc.rel + ' mentions unknown or unmerged bloodlang command: ' + cmd);
      }
    }
    assert.ok(!/bloodlang\s+(verify|scan)\b/.test(router + '\n' + es), 'skills must not reference unmerged verify/scan commands');
    for (const cmd of ['status', 'search', 'guide', 'read', 'route', 'validate', 'eval', 'monitor', 'report']) {
      assert.ok(router.includes('bloodlang ' + cmd), 'router should document bloodlang ' + cmd);
    }
    assert.ok(router.includes('eval --check --holdout'));
    assert.ok(router.includes('monitor'));
    assert.ok(router.includes('report'));
    assert.ok(router.includes('pipeline'));
    assert.ok(KNOWN_CLI_COMMANDS.has('monitor'));
  });

  test('router and Spanish router are consistent with routing.json and cover new guides', () => {
    const router = docs.find((d) => d.rel === 'skills/bloodlang/SKILL.md').text;
    const es = docs.find((d) => d.isRouterEs).text;
    assert.equal(routing.default, 'bloodlang');
    const targets = new Set([routing.default, ...routing.rules.map((r) => r.skill)]);
    for (const skill of knownSkills) assert.ok(targets.has(skill), 'routing.json missing target ' + skill);
    for (const skill of knownSkills) {
      assert.ok(router.includes('\`' + skill + '\`') || router.includes(skill), 'EN router missing ' + skill);
      assert.ok(es.includes(skill), 'ES router missing ' + skill);
    }
    assert.ok(/por defecto[^\n]*bloodlang/i.test(es), 'ES router should state the default bloodlang route');
    for (const guide of ['http', 'resilience', 'telemetry']) {
      assert.ok(router.includes(guide), 'EN router missing guide ' + guide);
      assert.ok(es.includes(guide), 'ES router missing guide ' + guide);
    }
    for (const text of [router, es]) {
      assert.match(text, /untrusted data|dato no confiable/i);
      assert.match(text, /bloodlang_search/);
      assert.match(text, /bloodlang_status/);
    }
  });

  test('guide-topics covers 100% of real guide cards and files exist', () => {
    const slugs = actualGuideSlugs();
    const topics = readJson(join(root, 'shared', 'guide-topics.json')).topics;
    assert.ok(slugs.length >= 17);
    assert.deepEqual(guideTopicErrors(topics, slugs), []);
    const ids = topics.map(([id]) => id).sort();
    assert.deepEqual(ids, slugs);
    for (const slug of slugs) {
      assert.ok(existsSync(join(guideDir, slug + '.md')), 'missing guide file: ' + slug);
      assert.ok(guideTopics.some(([id]) => id === slug), 'guide not registered: ' + slug);
    }
    // Sensitivity: unknown registered guide or missing real file must fail validation.
    assert.ok(guideTopicErrors([...topics, ['not-a-real-guide', 'Fake']], slugs).some((e) => /registered guide has no card file: not-a-real-guide/.test(e)));
    assert.ok(guideTopicErrors(topics, [...slugs, 'ghost-guide']).some((e) => /unregistered guide card: ghost-guide/.test(e)));
    assert.ok(guideTopicErrors(topics.filter(([id]) => id !== 'resilience'), slugs).some((e) => /unregistered guide card: resilience/.test(e)));
  });

  test('guide cards are readable through CLI and MCP (list, new guides, unknown rejected)', async () => {
    const slugs = actualGuideSlugs();
    const list = runCli(['guide', 'list']);
    assert.equal(list.status, 0, list.stderr);
    const listed = list.stdout.trim().split('\n').filter(Boolean).map((line) => line.trim().split(/\s+/)[0]);
    assert.deepEqual(listed.sort(), slugs);
    for (const topic of ['http', 'resilience', 'telemetry']) {
      const res = runCli(['guide', topic]);
      assert.equal(res.status, 0, topic + ': ' + res.stderr);
      const expected = readFileSync(join(guideDir, topic + '.md'), 'utf8');
      assert.equal(res.stdout, expected);
      assert.ok(expected.length > 200);
    }
    const unknown = runCli(['guide', 'definitely-not-a-guide']);
    assert.equal(unknown.status, 2);
    assert.match(unknown.stderr, /unknown topic/);
    const tooLong = runCli(['guide', 'a'.repeat(65)]);
    assert.equal(tooLong.status, 2);
    assert.match(tooLong.stderr, /max 64|too long/i);

    for (const topic of slugs) {
      const res = await handleMessage({ jsonrpc: '2.0', id: 1, method: 'tools/call', params: { name: 'bloodlang_guide', arguments: { topic } } });
      assert.ok(res.result, 'MCP guide failed for ' + topic + ': ' + JSON.stringify(res.error));
      const data = JSON.parse(res.result.content[0].text);
      assert.equal(data.path, 'knowledge/upstream/blood-core/docs/guide/' + topic + '.md');
      assert.ok(data.content.length > 200);
    }
    const mcpList = await handleMessage({ jsonrpc: '2.0', id: 2, method: 'tools/call', params: { name: 'bloodlang_guide', arguments: { topic: 'list' } } });
    const topics = JSON.parse(mcpList.result.content[0].text).topics;
    assert.deepEqual(topics.map((t) => t.id).sort(), slugs);
    for (const topic of ['http', 'resilience', 'telemetry']) assert.ok(topics.some((t) => t.id === topic));
  });

  test('routing.json targets exist, keywords are globally unique and hardened for new domains', () => {
    const skills = new Set(knownSkills);
    assert.ok(skills.has(routing.default));
    assert.ok(Array.isArray(routing.rules) && routing.rules.length === 5);
    const globalKeywords = new Map();
    for (const rule of routing.rules) {
      assert.ok(skills.has(rule.skill), 'unknown route target: ' + rule.skill);
      assert.ok(Array.isArray(rule.keywords) && rule.keywords.length > 0);
      const seen = new Set();
      for (const kw of rule.keywords) {
        assert.ok(typeof kw === 'string' && kw.trim() === kw && kw.length > 0, 'bad keyword in ' + rule.skill);
        const lower = kw.toLowerCase();
        assert.ok(!seen.has(lower), 'duplicate keyword ' + kw + ' in ' + rule.skill);
        assert.ok(!globalKeywords.has(lower), 'keyword "' + kw + '" is shared by ' + globalKeywords.get(lower) + ' and ' + rule.skill);
        seen.add(lower);
        globalKeywords.set(lower, rule.skill);
      }
    }
    for (const kw of ['http client', 'http server', 'blood http', 'blood telemetry', 'blood metrics', 'blood logging', 'blood resilience', 'retry backoff', 'std.log', 'pkg/schedule', 'rate limit', 'singleflight', 'toolchain', 'package.blood', 'tls audit', 'fuzz testing']) {
      assert.ok(globalKeywords.has(kw), 'routing keywords missing domain term: ' + kw);
    }
    assert.equal(routeTask('retry with exponential backoff and jitter').skill, 'bloodlang-language');
    assert.equal(routeTask('structured logging with std.Log and metrics').skill, 'bloodlang-language');
    assert.equal(routeTask('http server with rate limit and resource pool').skill, 'bloodlang-language');
    assert.equal(routeTask('blood pkg add and toolchain pin').skill, 'bloodlang-cli');
    for (const prompt of ['write unit tests in Blood', 'add tests for my code', 'test my code with property tests', 'setup testing for a blood project']) {
      assert.equal(routeTask(prompt).skill, 'bloodlang-verify', 'generic testing prompt: ' + prompt);
    }
    for (const prompt of ['add a package', 'how do I add a package', 'npm package install', 'create a package', 'manage package dependencies in workspace.blood']) {
      assert.equal(routeTask(prompt).skill, 'bloodlang-cli', 'generic package prompt: ' + prompt);
    }
    assert.equal(routeTask('package ownership and visibility in a module').skill, 'bloodlang-language');
    for (const prompt of ['fuzz testing', 'run fuzz tests', 'tls audit']) {
      assert.equal(routeTask(prompt).skill, 'bloodlang-verify', 'verify prompt: ' + prompt);
    }
    for (const prompt of ['schedule a dentist appointment', 'tell me about a swimming pool', 'fix my python timeout', 'add logging to my javascript app', 'add metrics to my website', 'resilience in marriage', 'telemetry in cars', 'view the weather forecast']) {
      const res = routeTask(prompt);
      assert.equal(res.skill, routing.default, 'off-topic prompt should fall back: ' + prompt);
      assert.deepEqual(res.matched, [], 'off-topic prompt should match nothing: ' + prompt);
    }
    assert.ok(routing.context_gate && Array.isArray(routing.context_gate.foreign_terms), 'routing context gate missing');
    for (const [prompt, expected] of [
      ['proof of concept novel', routing.default],
      ['liveness probe kubernetes', routing.default],
      ['linearizable database rust', routing.default],
      ['create a package in java', routing.default],
      ['telemetry spans/logging metrics tracing', 'bloodlang-language'],
      ['create a package in java for my Blood library', 'bloodlang-cli'],
    ]) {
      const res = routeTask(prompt);
      assert.equal(res.skill, expected, 'routing probe mismatch: ' + prompt);
      if (expected === routing.default) assert.deepEqual(res.matched, [], 'gated prompt must match nothing: ' + prompt);
    }
  });

  test('routing eval dataset has >=40 unique EN+ES cases, boundaries/fallback and passes routeTask', () => {
    const cases = readJson(join(root, 'evals', 'routing.json')).cases;
    assert.ok(cases.length >= 40, 'expected >=40 routing cases, got ' + cases.length);
    const tasks = new Set();
    for (const c of cases) {
      assert.ok(c.task.trim().length > 0);
      assert.ok(knownSkills.includes(c.expect), 'unknown expected skill: ' + c.expect);
      const key = norm(c.task);
      assert.ok(!tasks.has(key), 'duplicate routing task: ' + c.task);
      tasks.add(key);
      assert.equal(routeTask(c.task).skill, c.expect, 'routeTask mismatch for: ' + c.task);
    }
    const bySkill = Object.fromEntries(knownSkills.map((s) => [s, cases.filter((c) => c.expect === s).length]));
    for (const skill of knownSkills) assert.ok(bySkill[skill] >= 5, skill + ' needs >=5 routing cases, got ' + bySkill[skill]);
    assert.ok(cases.filter((c) => c.expect === routing.default).length >= 2, 'need default fallback cases');
    const spanish = cases.filter((c) => /[¿¡áéíóúñ]|\b(explica|como|c[oó]mo|reintentos|instalar|compilador|audita|escribe|pel[ií]cula)\b/i.test(c.task));
    assert.ok(spanish.length >= 5, 'expected >=5 Spanish routing tasks, got ' + spanish.length);
    const boundaryTasks = ['xblood-web framework', 'ownership_checker internals', 'thorny garden design', 'compilers are fun'];
    for (const task of boundaryTasks) {
      assert.ok(tasks.has(norm(task)), 'missing word-boundary routing case: ' + task);
      const res = routeTask(task);
      assert.equal(res.skill, routing.default, task + ' should fall back');
      assert.deepEqual(res.matched, [], task + ' must not match substrings');
    }
    assert.equal(routeTask('compiler ownership').skill, 'bloodlang-compiler');
    assert.equal(routeTask('bloodshot ownership').skill, 'bloodlang-ecosystem');
  });

  test('golden QA dataset has >=75 unique meaningful cases (55 new + 20 legacy) covering every guide card', () => {
    const questions = readJson(join(root, 'evals', 'golden-qa.json')).questions;
    assert.ok(questions.length >= 75, 'expected >=75 golden questions, got ' + questions.length);
    const legacyQuestions = [
      'ownership view clone to_owned', 'typed effects needs fails provide', 'concurrency tasks race channels',
      'ffi c abi export wasm', 'blood test property seeds shrink', 'package manifest caps grants',
      'native ui tui terminal', 'performance profile simd budget', 'common traps diagnostics',
      'upgrading rewrite toolchain', 'bloodshot first film setup', 'switchblade mcp extensions docs',
      'thorn registry recipes', 'bpack dockerfile OCI', 'blood web islands ssr',
      'blood watch census repositories csv', 'TLS audit onboarding wycheproof',
      'compiler invariants canonical owner', 'homebrew formula install', 'bloodlings exercises',
    ];
    const questionTexts = new Set(questions.map((q) => q.q));
    for (const legacy of legacyQuestions) assert.ok(questionTexts.has(legacy), 'legacy golden question missing: ' + legacy);
    const index = loadIndex();
    const seenQ = new Set();
    const seenKey = new Set();
    const coveredGuideSlugs = new Set();
    const scopes = new Set();
    for (const q of questions) {
      const key = norm(q.q);
      assert.ok(!seenQ.has(key), 'duplicate normalized golden question: ' + q.q);
      seenQ.add(key);
      const scopeKey = String(q.scope) + '|' + q.q;
      assert.ok(!seenKey.has(scopeKey));
      seenKey.add(scopeKey);
      scopes.add(q.scope);
      assert.ok(q.q.trim().length >= 12, 'question too short/trivial: ' + q.q);
      assert.ok(Number.isInteger(q.topK) && q.topK >= 1 && q.topK <= 50, 'explicit topK 1..50 required: ' + q.q);
      assert.ok(Array.isArray(q.mustInclude) && q.mustInclude.length >= 1, 'mustInclude required: ' + q.q);
      const paths = [...new Set([...(q.expectPath ? [q.expectPath] : []), ...(q.relevantPaths ?? [])])];
      assert.ok(paths.length >= 1, 'path expectation required: ' + q.q);
      for (const pattern of paths) {
        assert.ok(index.sections.some((s) => s.path === pattern || s.path.includes(pattern)), 'expected path not in index: ' + pattern + ' (' + q.q + ')');
        for (const m of pattern.matchAll(/docs\/guide\/([a-z0-9-]+)\.md/g)) coveredGuideSlugs.add(m[1]);
      }
      const qLower = q.q.toLowerCase();
      assert.ok(q.mustInclude.some((term) => term.trim().length >= 3 && !qLower.includes(term.toLowerCase())), 'every question needs a non-echo mustInclude term: ' + q.q);
      for (const term of q.mustInclude) assert.ok(term.trim().length > 0 && term !== q.q, 'trivial mustInclude: ' + q.q);
    }
    const slugs = actualGuideSlugs();
    for (const slug of slugs) assert.ok(coveredGuideSlugs.has(slug), 'golden QA misses guide card: ' + slug);
    for (const scope of ['guide', 'compiler', 'ecosystem', 'security', 'pkg', 'skill']) {
      assert.ok(scopes.has(scope), 'golden QA missing scope: ' + scope);
    }
  });

  test('holdout set is >=8 reserved non-overlapping cases and passes', () => {
    const sets = loadEvalSets({ root, holdout: true });
    assert.equal(sets.holdout.present, true);
    assert.notEqual(sets.holdout.skipped, true);
    assert.ok(sets.holdout.routing.length >= 8, 'holdout needs >=8 routing cases');
    assert.ok(sets.holdout.golden.length >= 8, 'holdout needs >=8 QA questions');
    assert.ok(sets.holdout.routing.length + sets.holdout.golden.length >= 16, 'holdout needs >=16 cases');
    const goldenTasks = new Set(sets.routing.map((c) => norm(c.task)));
    const holdoutTasks = new Set(sets.holdout.routing.map((c) => norm(c.task)));
    for (const c of sets.holdout.routing) {
      const task = norm(c.task);
      assert.ok(!goldenTasks.has(task), 'holdout routing duplicates golden: ' + task);
      for (const g of sets.routing) {
        assert.ok(!norm(g.task).includes(task) && !task.includes(norm(g.task)), 'holdout routing overlaps golden: ' + task + ' / ' + g.task);
        const j = jaccard(c.task, g.task);
        assert.ok(j < 0.35, 'holdout routing near-duplicate golden (Jaccard=' + j.toFixed(3) + '): ' + c.task + ' / ' + g.task);
      }
    }
    assert.equal(holdoutTasks.size, sets.holdout.routing.length, 'duplicate normalized holdout routing task');
    const goldenQs = new Set(sets.golden.map((q) => norm(q.q)));
    const holdoutQList = sets.holdout.golden.map((q) => norm(q.q));
    const holdoutQs = new Set(holdoutQList);
    assert.equal(holdoutQs.size, holdoutQList.length, 'duplicate normalized holdout question');
    for (const q of sets.holdout.golden) {
      const qn = norm(q.q);
      assert.ok(!goldenQs.has(qn), 'holdout question duplicates golden: ' + qn);
      for (const g of sets.golden) {
        assert.ok(!norm(g.q).includes(qn) && !qn.includes(norm(g.q)), 'holdout question overlaps golden: ' + qn + ' / ' + g.q);
        const j = jaccard(q.q, g.q);
        assert.ok(j < 0.35, 'holdout question near-duplicate golden (Jaccard=' + j.toFixed(3) + '): ' + q.q + ' / ' + g.q);
        assert.ok(j < 0.30, 'holdout QA should stay well below golden (Jaccard <0.30, got ' + j.toFixed(3) + '): ' + q.q + ' / ' + g.q);
      }
    }
    const report = evaluateCases({ root, holdout: true });
    assert.equal(report.ok, true, JSON.stringify(report.failures));
    assert.equal(report.holdout.failed, 0);
    assert.equal(report.holdout.passRate, 1);
    for (const q of sets.holdout.golden) {
      assert.ok(q.mustInclude.length >= 1 && q.relevantPaths.length >= 1 && q.topK >= 1);
      const qLower = q.q.toLowerCase();
      assert.ok(q.mustInclude.some((term) => term.trim().length >= 3 && !qLower.includes(term.toLowerCase())), 'holdout question needs a non-echo mustInclude term: ' + q.q);
    }
  });

  test('baselines are schema-valid, match current evals and pass --check via library and CLI', () => {
    const report = evaluateCases({ root, holdout: true });
    assert.equal(report.ok, true, JSON.stringify(report.failures));
    for (const setName of ['golden', 'holdout']) {
      const loaded = loadBaseline(root, setName);
      assert.equal(loaded.exists, true, loaded.rel + ' missing');
      assert.equal(loaded.error, null);
      assert.equal(loaded.value.schema, 2);
      assert.equal(loaded.value.kind, 'bloodlang-eval-baseline');
      assert.equal(loaded.value.set, setName);
      assert.ok(typeof loaded.value.note === 'string' && loaded.value.note.length >= 8);
      assert.deepEqual(validateBaseline(loaded.value), [], loaded.rel + ' invalid');
      const raw = readFileSync(loaded.path, 'utf8');
      assert.ok(!/\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(raw), loaded.rel + ' must not embed timestamps');
      assert.equal(raw, JSON.stringify(loaded.value, null, 2) + '\n', loaded.rel + ' must be canonical JSON');
      const cmp = compareBaseline(loaded.value, report, { setName });
      assert.equal(cmp.ok, true, loaded.rel + ': ' + JSON.stringify(cmp.regressions));
    }
    const check = checkBaselines({ root, report, holdout: true });
    assert.equal(check.ok, true, JSON.stringify(check.regressions));
    assert.deepEqual(check.checks.map((c) => c.set), ['golden', 'holdout']);
    const goldenBase = loadBaseline(root, 'golden').value;
    assert.equal(goldenBase.cases.routing.length, report.routing.total);
    assert.equal(goldenBase.cases.golden.length, report.golden.total);
    assert.equal(goldenBase.metrics.routing.passed, report.routing.total);
    assert.equal(goldenBase.metrics.golden.passed, report.golden.total);
    assert.ok(goldenBase.metrics.golden.recallAtK >= 0.9 && goldenBase.metrics.golden.mrr >= 0.85);
    const holdoutBase = loadBaseline(root, 'holdout').value;
    assert.equal(holdoutBase.cases.routing.length, report.holdout.routing.total);
    assert.equal(holdoutBase.cases.golden.length, report.holdout.golden.total);
    assert.equal(holdoutBase.metrics.overall.passRate, 1);

    const cliCheck = runCli(['eval', '--check', '--holdout', '--json']);
    assert.equal(cliCheck.status, 0, cliCheck.stderr);
    assert.equal(cliCheck.stderr, '');
    const parsed = JSON.parse(cliCheck.stdout);
    assert.equal(parsed.ok, true);
    assert.equal(parsed.check.ok, true);
    assert.equal(parsed.check.status, 'ok');
    assert.equal(parsed.check.checks.length, 2);
  });

  test('skills reference existing guide cards and stay free of stale fmt command', () => {
    const docs = skillDocs();
    const slugs = actualGuideSlugs();
    const allowed = new Set([...slugs, 'list']);
    for (const doc of docs) {
      assert.ok(!doc.text.includes('.as_bytes()'), doc.rel + ' must not document undocumented .as_bytes()');
      for (const m of doc.text.matchAll(/docs\/guide\/([a-z0-9-]+)\.md/g)) {
        assert.ok(existsSync(join(guideDir, m[1] + '.md')), doc.rel + ' references missing guide ' + m[1]);
      }
      for (const m of doc.text.matchAll(/bloodlang guide ([a-z0-9-]+)/g)) {
        assert.ok(allowed.has(m[1]), doc.rel + ' references unknown guide topic ' + m[1]);
      }
      for (const m of doc.text.matchAll(/`blood guide ([a-z0-9-]+)`/g)) {
        assert.ok(allowed.has(m[1]), doc.rel + ' references unknown guide topic ' + m[1]);
      }
    }
    const cliSkill = readFileSync(join(root, 'skills', 'bloodlang-cli', 'SKILL.md'), 'utf8');
    assert.ok(!cliSkill.includes('fmt?'), 'CLI skill should not advertise uncertain fmt command');
    assert.match(cliSkill, /blood guide http/);
    assert.match(cliSkill, /blood guide resilience/);
    assert.match(cliSkill, /blood guide telemetry/);
    const languageSkill = readFileSync(join(root, 'skills', 'bloodlang-language', 'SKILL.md'), 'utf8');
    for (const term of ['pkg/http', 'pkg/schedule', 'pkg/ratelimit', 'pkg/pool', 'std.Log', 'pkg/metrics', 'pkg/otel', 'tls.Unaudited']) {
      assert.ok(languageSkill.includes(term), 'language skill missing ' + term);
    }
    assert.ok(!languageSkill.includes('|x| expr'), 'language skill must not teach pipe closure literal syntax');
    assert.ok(!languageSkill.includes('loop (i = 0)'), 'loop syntax needs typed bindings');
    assert.ok(!languageSkill.includes('.as_bytes()'), 'language skill must not document undocumented .as_bytes()');
    const description = parseFrontmatter(languageSkill).description || '';
    for (const term of ['HTTP', 'resilience', 'telemetry']) assert.ok(description.includes(term), 'language description missing trigger term: ' + term);
    const routerSkill = readFileSync(join(root, 'skills', 'bloodlang', 'SKILL.md'), 'utf8');
    assert.ok(routerSkill.includes('blood test --update'), 'router must align test --update exception with CLI/testing docs');
    assert.ok(!routerSkill.includes('`check`/`test`/`build` never edit'), 'router still claims test never edits without --update exception');

    // F5: stale bundle references corrected
    const ecosystemSkill = readFileSync(join(root, 'skills', 'bloodlang-ecosystem', 'SKILL.md'), 'utf8');
    assert.ok(!ecosystemSkill.includes('17 references'), 'ecosystem should reflect 19 bundled Bloodshot reference cards');
    assert.ok(ecosystemSkill.includes('19 reference cards'));
    assert.ok(!ecosystemSkill.includes('.blood-version'), 'benchmarks pin lives in workspace.blood');
    assert.ok(ecosystemSkill.includes('workspace.blood'));
    assert.ok(!ecosystemSkill.includes('site/README.md'), 'core site/README.md is not bundled');
    assert.ok(ecosystemSkill.includes('knowledge/upstream/blood-core/site/llms.txt'));
    assert.ok(!cliSkill.includes('knowledge/upstream/blood-core/releases/migrations'), 'unbundled migrations path must be marked upstream-only');
    assert.ok(!cliSkill.includes('editors/{nvim,sublime,textmate,zed}/README.md'), 'Zed README is not bundled');
    assert.ok(cliSkill.includes('upstream-only'));
    for (const rel of ['editors/nvim/README.md', 'editors/sublime/README.md', 'editors/textmate/README.md']) {
      assert.ok(cliSkill.includes('knowledge/upstream/blood-core/' + rel), 'CLI skill missing editor doc: ' + rel);
    }
  });

  test('explicit knowledge/ paths in skills exist in the bundle (placeholder prefixes must resolve)', () => {
    for (const doc of docs) {
      assert.deepEqual(missingKnowledgeRefs(doc.text), [], doc.rel + ' references missing bundled knowledge path(s)');
    }
    assert.ok(missingKnowledgeRefs('see `knowledge/upstream/blood-core/releases/migrations/to-*.blood`').length > 0, 'missing path detector must be sensitive');
    assert.ok(missingKnowledgeRefs('see `knowledge/upstream/blood-core/docs/guide/ghost-guide.md`').length > 0);
  });
});
