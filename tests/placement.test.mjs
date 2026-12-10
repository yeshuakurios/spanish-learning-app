import { test } from 'node:test';
import assert from 'node:assert/strict';
import { scoreTest, TEST_WORDS, WORDS_TO_PASS } from '../src/lib/placement.js';

test('a day is passed with 8 of 10 words and the grammar check right', () => {
  const words = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((_, i) => i < WORDS_TO_PASS);
  assert.equal(TEST_WORDS, 10);
  assert.equal(scoreTest(words, true).passed, true);
  assert.equal(scoreTest(words, true).right, 8);
});

test('seven of ten is not enough, even with the grammar check right', () => {
  const words = [true, true, true, true, true, true, true, false, false, false];
  assert.equal(scoreTest(words, true).passed, false);
});

test('a wrong grammar check fails, even with every word right', () => {
  assert.equal(scoreTest(Array(10).fill(true), false).passed, false);
});

test('an empty test never passes', () => {
  assert.equal(scoreTest([], true).passed, false);
});
