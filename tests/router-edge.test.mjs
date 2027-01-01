import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { routeTask } from '../mcp/server.mjs';

describe('router edges', () => {
  test('word boundaries reject suffix/prefix/underscore matches', () => {
    assert.equal(routeTask('blood-web').skill, 'bloodlang-ecosystem');
    assert.equal(routeTask('xblood-web').skill, 'bloodlang');
    assert.equal(routeTask('blood-webx').skill, 'bloodlang');
    assert.equal(routeTask('thorn').skill, 'bloodlang-ecosystem');
    assert.equal(routeTask('thorny').skill, 'bloodlang');
    assert.equal(routeTask('ownership').skill, 'bloodlang-language');
    assert.equal(routeTask('ownership_checker').skill, 'bloodlang');
    assert.equal(routeTask('ownership checker').skill, 'bloodlang-compiler');
  });

  test('case and whitespace are normalized', () => {
    const res = routeTask('  Make   A\tFILM\nin BLOODSHOT  ');
    assert.equal(res.skill, 'bloodlang-ecosystem');
    assert.deepEqual(res.matched, ['bloodshot', 'film']);
    assert.equal(res.score, 2);
    assert.equal(routeTask('OWNERSHIP').skill, 'bloodlang-language');
    assert.equal(routeTask('github   action').skill, 'bloodlang-compiler');
    assert.deepEqual(routeTask('github   action').matched, ['github action']);
    assert.equal(routeTask('github action').score, 2);
  });

  test('multi-word keywords weigh 2 and higher score wins regardless of rule order', () => {
    const single = routeTask('compiler');
    assert.equal(single.skill, 'bloodlang-compiler');
    assert.equal(single.score, 1);
    const multi = routeTask('github action');
    assert.equal(multi.score, 2);
    const combined = routeTask('compiler ownership borrow');
    assert.equal(combined.skill, 'bloodlang-language');
    assert.deepEqual(combined.matched, ['ownership', 'borrow']);
    assert.equal(combined.score, 2);
  });

  test('ties are resolved deterministically by first rule in routing order', () => {
    const ecosystemVsLanguage = routeTask('bloodshot ownership');
    assert.equal(ecosystemVsLanguage.score, 1);
    assert.equal(ecosystemVsLanguage.skill, 'bloodlang-ecosystem');
    assert.deepEqual(ecosystemVsLanguage.matched, ['bloodshot']);

    const compilerVsLanguage = routeTask('compiler ownership');
    assert.equal(compilerVsLanguage.score, 1);
    assert.equal(compilerVsLanguage.skill, 'bloodlang-compiler');
    assert.deepEqual(compilerVsLanguage.matched, ['compiler']);

    for (let i = 0; i < 5; i++) {
      assert.deepEqual(routeTask('bloodshot ownership'), ecosystemVsLanguage);
      assert.deepEqual(routeTask('compiler ownership'), compilerVsLanguage);
    }
  });

  test('unmatched and empty tasks fall back to the default skill', () => {
    for (const task of ['tell me about gardening', '', '   ', '...', '12345', null, undefined, 42]) {
      const res = routeTask(task);
      assert.equal(res.skill, 'bloodlang');
      assert.equal(res.score, 0);
      assert.deepEqual(res.matched, []);
    }
  });

  test('Spanish and English tasks route consistently', () => {
    assert.equal(routeTask('escribe una escena con Bloodshot para una película').skill, 'bloodlang-ecosystem');
    assert.equal(routeTask('diseña una web con blood-web islands').skill, 'bloodlang-ecosystem');
    assert.equal(routeTask('revisa el ownership checker del compilador').skill, 'bloodlang-compiler');
    assert.equal(routeTask('audita tls con wycheproof y constant time').skill, 'bloodlang-verify');
    assert.equal(routeTask('crea un proyecto con blood new').skill, 'bloodlang-cli');
    assert.equal(routeTask('write concurrent tasks with channels and race').skill, 'bloodlang-language');
    assert.equal(routeTask('install blood via homebrew or AUR').skill, 'bloodlang-cli');
    assert.equal(routeTask('publish a thorn package recipe to thorn-packages').skill, 'bloodlang-ecosystem');
  });

  test('routeTask output shape is stable and deterministic', () => {
    const a = routeTask('audit pkg/tls with wycheproof and constant time');
    const b = routeTask('audit pkg/tls with wycheproof and constant time');
    assert.deepEqual(a, b);
    assert.deepEqual(Object.keys(a), ['skill', 'score', 'matched']);
    assert.equal(a.skill, 'bloodlang-verify');
    assert.ok(Array.isArray(a.matched));
    assert.ok(a.score > 0);
  });
});
