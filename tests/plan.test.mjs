import { test } from 'node:test';
import assert from 'node:assert/strict';
import { currentDay, dateKey, normalizeAnswer, streak, unlearnedWords } from '../src/lib/plan.js';

const DAY = 24 * 60 * 60 * 1000;
const NOON = Date.UTC(2026, 11, 9, 18, 0, 0); // 12:00 in Mexico City (UTC-6)
const OFFSET = -360;

test('dateKey uses the supplied zone offset', () => {
  assert.equal(dateKey(Date.UTC(2026, 11, 9, 3, 0, 0), OFFSET), '2026-12-08');
  assert.equal(dateKey(Date.UTC(2026, 11, 9, 9, 0, 0), OFFSET), '2026-12-09');
});

test('currentDay is the first incomplete day, and null when all are done', () => {
  const days = [{ day: 1 }, { day: 2 }, { day: 3 }];
  assert.equal(currentDay(days, {}), 1);
  assert.equal(currentDay(days, { 1: { completed: NOON } }), 2);
  assert.equal(currentDay(days, { 1: { completed: 1 }, 2: { completed: 1 }, 3: { completed: 1 } }), null);
});

test('streak counts consecutive completed local days ending today', () => {
  const progress = {
    1: { completed: NOON - 2 * DAY },
    2: { completed: NOON - DAY },
    3: { completed: NOON },
  };
  assert.equal(streak(progress, NOON, OFFSET), 3);
});

test('streak survives until the end of today when today is not finished yet', () => {
  const progress = { 1: { completed: NOON - DAY } };
  assert.equal(streak(progress, NOON, OFFSET), 1);
});

test('streak resets after a missed day', () => {
  const progress = { 1: { completed: NOON - 3 * DAY } };
  assert.equal(streak(progress, NOON, OFFSET), 0);
});

test('unlearnedWords lists the day words that have no card yet', () => {
  const day = { words: [{ id: 'a' }, { id: 'b' }, { id: 'c' }] };
  assert.deepEqual(unlearnedWords(day, { b: {} }).map(w => w.id), ['a', 'c']);
});

test('normalizeAnswer ignores case, accents, punctuation and spacing', () => {
  assert.equal(normalizeAnswer('  ¿Cómo  ESTÁS? '), 'como estas');
  assert.equal(normalizeAnswer('Platicamos.'), normalizeAnswer('platicamos'));
  assert.notEqual(normalizeAnswer('hablo'), normalizeAnswer('hablas'));
});
