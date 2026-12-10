// Unit test-out: 20 questions sampled from the unit, 85% to pass (17 of 20).
// One grammar check per lesson; the rest are the unit's words, typed from memory.
import { shuffled } from './items.js';

export const QUESTIONS = 20;
export const PASS_RATIO = 0.85;

/** Smallest number right that passes a set of `total` items. */
export const passMark = total => Math.ceil(PASS_RATIO * total);

/**
 * The questions for one sitting: every lesson's grammar check, then words drawn at random
 * from the whole unit, shuffled together. Returns [{ kind: 'grammar', day } | { kind: 'word', word, day }].
 */
export function sampleUnitTest(days, total = QUESTIONS, rng = Math.random) {
  const grammar = days.map(day => ({ kind: 'grammar', day }));
  const allWords = days.flatMap(day => day.words.map(word => ({ kind: 'word', word, day })));
  const wordCount = Math.max(0, Math.min(allWords.length, total - grammar.length));
  return shuffled([...grammar, ...shuffled(allWords, rng).slice(0, wordCount)], rng);
}

/** results: one boolean per question (true = right). */
export function scoreUnit(results) {
  const right = results.filter(Boolean).length;
  return { right, total: results.length, need: passMark(results.length), passed: results.length > 0 && right >= passMark(results.length) };
}
