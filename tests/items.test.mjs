import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cardKind, grammarId, interleave, staggerMin, wordMode } from '../src/lib/items.js';
import { DAY_MIN, KNEW_MIN, MINUTE, newCard } from '../src/lib/srs.js';

test('card kinds come from the id', () => {
  assert.equal(cardKind('la-casa'), 'word');
  assert.equal(cardKind(grammarId(12)), 'grammar');
  assert.equal(cardKind('p-22-3'), 'practice');
  assert.equal(cardKind('g-casa'), 'word');
});

test('words escalate: pick, then type, then by ear every other time once solid', () => {
  assert.equal(wordMode({ reps: 1 }, true), 'pick');
  assert.equal(wordMode({ reps: 2 }, true), 'type');
  assert.equal(wordMode({ reps: 3 }, true), 'type');
  assert.equal(wordMode({ reps: 4 }, true), 'listen');
  assert.equal(wordMode({ reps: 5 }, true), 'type');
  assert.equal(wordMode({ reps: 6 }, true), 'listen');
});

test('no listening questions on a device that cannot speak Spanish', () => {
  assert.equal(wordMode({ reps: 4 }, false), 'type');
});

test('a word you already knew skips a stage and waits four days', () => {
  const now = 1_000_000;
  const card = newCard('agua', 3, now, KNEW_MIN, 2);
  assert.equal(card.due, now + 4 * DAY_MIN * MINUTE);
  assert.equal(wordMode(card, true), 'type');
});

test('a batch is spread over the next week, one day at a time', () => {
  assert.deepEqual([0, 1, 6, 7].map(i => staggerMin(i) / DAY_MIN), [1, 2, 7, 1]);
  assert.deepEqual([0, 1, 2, 3].map(i => staggerMin(i, 3) / DAY_MIN), [1, 2, 3, 1]);
});

test('a review sitting mixes kinds: about three words per rule or practice question', () => {
  const cards = ['a', 'b', 'c', 'd', 'e', 'g-1', 'g-2', 'p-1-1'].map(id => ({ id }));
  assert.deepEqual(interleave(cards).map(c => c.id), ['a', 'b', 'c', 'g-1', 'p-1-1', 'd', 'e', 'g-2']);
});
