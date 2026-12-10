import { test } from 'node:test';
import assert from 'node:assert/strict';
import { QUESTIONS, passMark, sampleUnitTest, scoreUnit } from '../src/lib/unit-test.js';

const lesson = (day, words = 10) => ({ day, words: Array.from({ length: words }, (_, i) => ({ id: `w${day}-${i}` })) });
const seeded = (seed = 1) => () => ((seed = (seed * 16807) % 2147483647) - 1) / 2147483646;

test('20 questions need 17 right (85%)', () => {
  assert.equal(QUESTIONS, 20);
  assert.equal(passMark(20), 17);
});

test('17 of 20 passes, 16 of 20 does not', () => {
  assert.equal(scoreUnit(Array.from({ length: 20 }, (_, i) => i < 17)).passed, true);
  assert.equal(scoreUnit(Array.from({ length: 20 }, (_, i) => i < 16)).passed, false);
});

test('an empty test never passes', () => {
  assert.equal(scoreUnit([]).passed, false);
});

test('a five-lesson unit: one check per lesson plus 15 distinct words, 20 in all', () => {
  const days = [1, 2, 3, 4, 5].map(d => lesson(d));
  const qs = sampleUnitTest(days, 20, seeded(7));
  assert.equal(qs.length, 20);
  assert.deepEqual(qs.filter(q => q.kind === 'grammar').map(q => q.day.day).sort(), [1, 2, 3, 4, 5]);
  const words = qs.filter(q => q.kind === 'word').map(q => q.word.id);
  assert.equal(words.length, 15);
  assert.equal(new Set(words).size, 15);
});

test('a six-lesson unit still asks 20: six checks and 14 words', () => {
  const qs = sampleUnitTest([1, 2, 3, 4, 5, 6].map(d => lesson(d)), 20, seeded(3));
  assert.equal(qs.length, 20);
  assert.equal(qs.filter(q => q.kind === 'grammar').length, 6);
});

test('different sittings draw different words', () => {
  const days = [1, 2, 3, 4, 5].map(d => lesson(d));
  const a = sampleUnitTest(days, 20, seeded(1)).filter(q => q.kind === 'word').map(q => q.word.id).sort().join();
  const b = sampleUnitTest(days, 20, seeded(99)).filter(q => q.kind === 'word').map(q => q.word.id).sort().join();
  assert.notEqual(a, b);
});
