import { test } from 'node:test';
import assert from 'node:assert/strict';
import { passMark, scoreUnit } from '../src/lib/unit-test.js';

test('a unit of 50 words needs 40 right, and 5 checks need 4', () => {
  assert.equal(passMark(50), 40);
  assert.equal(passMark(5), 4);
});

test('a unit passes with 80% of words and 80% of checks', () => {
  const words = Array.from({ length: 50 }, (_, i) => i < 40);
  const checks = [true, true, true, true, false];
  assert.equal(scoreUnit(words, checks).passed, true);
});

test('39 of 50 words is not enough, even with every check right', () => {
  const words = Array.from({ length: 50 }, (_, i) => i < 39);
  assert.equal(scoreUnit(words, [true, true, true, true, true]).passed, false);
});

test('3 of 5 grammar checks is not enough, even with every word right', () => {
  assert.equal(scoreUnit(Array(50).fill(true), [true, true, true, false, false]).passed, false);
});

test('an empty unit never passes', () => {
  assert.equal(scoreUnit([], []).passed, false);
});
