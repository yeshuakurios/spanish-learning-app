import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DAY_MIN, MINUTE, dueCards, grade, isDue, isMastered, newCard } from '../src/lib/srs.js';

const NOW = Date.UTC(2026, 11, 9, 12, 0, 0);

test('a newly learned word is due again tomorrow', () => {
  const c = newCard('hola', 1, NOW);
  assert.equal(c.intervalMin, DAY_MIN);
  assert.equal(c.due, NOW + DAY_MIN * MINUTE);
  assert.equal(isDue(c, NOW), false);
  assert.equal(isDue(c, NOW + DAY_MIN * MINUTE), true);
});

test('again resets the interval to 10 minutes and counts a lapse', () => {
  const c = grade(newCard('hola', 1, NOW), 0, NOW);
  assert.equal(c.intervalMin, 10);
  assert.equal(c.lapses, 1);
  assert.ok(c.ease < 2.5);
  assert.ok(c.ease >= 1.3);
});

test('good grows the interval by the ease factor', () => {
  const c = grade(newCard('hola', 1, NOW), 2, NOW);
  assert.equal(c.intervalMin, DAY_MIN * 2.5);
  assert.equal(c.reps, 2);
});

test('easy grows faster than good', () => {
  const base = newCard('hola', 1, NOW);
  assert.ok(grade(base, 3, NOW).intervalMin > grade(base, 2, NOW).intervalMin);
});

test('grade never mutates its input', () => {
  const c = newCard('hola', 1, NOW);
  const snapshot = JSON.stringify(c);
  grade(c, 2, NOW);
  assert.equal(JSON.stringify(c), snapshot);
});

test('ease never drops below 1.3 however often a word is missed', () => {
  let c = newCard('hola', 1, NOW);
  for (let i = 0; i < 20; i++) c = grade(c, 0, NOW);
  assert.equal(c.ease, 1.3);
});

test('a word is mastered at a 21-day interval', () => {
  let c = newCard('hola', 1, NOW);
  let t = NOW;
  for (let i = 0; i < 10 && !isMastered(c); i++) {
    c = grade(c, 2, t);
    t = c.due;
  }
  assert.ok(isMastered(c));
});

test('grade rejects values outside 0-3', () => {
  assert.throws(() => grade(newCard('hola', 1, NOW), 4, NOW), /grade must be 0-3/);
});

test('dueCards returns only due cards, most overdue first', () => {
  const a = { ...newCard('a', 1, NOW), due: NOW - 5 };
  const b = { ...newCard('b', 1, NOW), due: NOW - 50 };
  const c = { ...newCard('c', 1, NOW), due: NOW + 1000 };
  assert.deepEqual(dueCards({ a, b, c }, NOW).map(x => x.id), ['b', 'a']);
  assert.deepEqual(dueCards({ a, b, c }, NOW, 1).map(x => x.id), ['b']);
});
