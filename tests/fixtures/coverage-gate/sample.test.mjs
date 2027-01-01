import { test } from 'node:test';
import assert from 'node:assert/strict';
import { add, classify } from './src.mjs';

test('add adds', () => {
  assert.equal(add(1, 2), 3);
});

test('classify positive', () => {
  assert.equal(classify(1), 'positive');
});
