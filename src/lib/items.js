// What a review card is and how it is asked. Pure functions: no DOM, no storage.
//
// Three kinds of card share one spaced-repetition schedule:
//   word      id is the word id ("la-casa")       asked by pick, type or listen
//   grammar   id is "g-<lesson>"                   the lesson's check, options shuffled
//   practice  id is "p-<lesson>-<n>"               an imported question: typed answer or multiple choice
// Word ids never look like the other two (tests/items.test.mjs checks the built courses).
import { DAY_MIN } from './srs.js';

export const grammarId = day => `g-${day}`;

export function cardKind(id) {
  if (/^g-\d+$/.test(id)) return 'grammar';
  if (/^p-\d+-\d+$/.test(id)) return 'practice';
  return 'word';
}

/**
 * How to ask a word, by how often it has been recalled. New words are recognised (pick the
 * Spanish from four), then produced (type it), then, once solid, every other review is by ear
 * (hear it, type it) when the device can speak. Each step is harder, so a word that is
 * coming back is never asked the same easy way twice.
 */
export function wordMode(card, canSpeak) {
  if (card.reps < 2) return 'pick';
  if (card.reps >= 4 && canSpeak && card.reps % 2 === 0) return 'listen';
  return 'type';
}

/** First review for the i-th card of a batch, spread over `spread` days so one batch can't flood one day. */
export const staggerMin = (i, spread = 7) => (1 + (i % spread)) * DAY_MIN;

/** Fisher-Yates shuffle into a new array. rng returns [0, 1). */
export function shuffled(list, rng = Math.random) {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * Interleave due cards so a sitting mixes kinds instead of running 20 words then 20 rules.
 * Keeps the most-overdue-first order inside each kind.
 */
export function interleave(cards) {
  const byKind = { word: [], grammar: [], practice: [] };
  for (const c of cards) byKind[cardKind(c.id)].push(c);
  const out = [];
  // Roughly three words for each rule or practice question.
  while (out.length < cards.length) {
    for (let i = 0; i < 3 && byKind.word.length; i += 1) out.push(byKind.word.shift());
    if (byKind.grammar.length) out.push(byKind.grammar.shift());
    if (byKind.practice.length) out.push(byKind.practice.shift());
  }
  return out;
}
