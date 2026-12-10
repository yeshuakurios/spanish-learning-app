// Spaced repetition for words, grammar rules and practice questions. Pure functions: no DOM, no storage, no clock.
// Intervals are in minutes. Grades: 0 = again, 1 = hard, 2 = good, 3 = easy.

export const MINUTE = 60 * 1000;
export const DAY_MIN = 24 * 60;
export const MASTERED_MIN = 21 * DAY_MIN;
const MAX_INTERVAL_MIN = 365 * DAY_MIN;
const MIN_EASE = 1.3;
const AGAIN_MIN = 10;

/** First review of an item the learner already knew (right on sight, or passed in a unit test). */
export const KNEW_MIN = 4 * DAY_MIN;

/**
 * A card the learner has just met. First review is tomorrow unless firstDueMin says otherwise:
 * later for something they already knew, spread out for a batch so reviews don't pile up on one day.
 * Starting at reps 2 (knew it) skips the multiple-choice stage.
 */
export function newCard(id, learnedDay, now, firstDueMin = DAY_MIN, reps = 1) {
  return {
    id,
    ease: 2.5,
    intervalMin: firstDueMin,
    due: now + firstDueMin * MINUTE,
    reps,
    lapses: 0,
    learnedDay,
    updated: now,
  };
}

/** Returns the card after a review with grade 0-3. Never mutates the input. */
export function grade(card, g, now) {
  if (![0, 1, 2, 3].includes(g)) throw new Error(`grade must be 0-3, got ${g}`);
  let { ease, intervalMin, reps, lapses } = card;
  if (g === 0) {
    ease = Math.max(MIN_EASE, ease - 0.2);
    intervalMin = AGAIN_MIN;
    lapses += 1;
  } else if (g === 1) {
    ease = Math.max(MIN_EASE, ease - 0.15);
    intervalMin = Math.max(DAY_MIN, intervalMin * 1.2);
    reps += 1;
  } else if (g === 2) {
    intervalMin = Math.max(DAY_MIN, intervalMin * ease);
    reps += 1;
  } else {
    ease += 0.15;
    intervalMin = Math.max(DAY_MIN, intervalMin * ease * 1.3);
    reps += 1;
  }
  intervalMin = Math.min(intervalMin, MAX_INTERVAL_MIN);
  return { ...card, ease, intervalMin, reps, lapses, due: now + intervalMin * MINUTE, updated: now };
}

export const isDue = (card, now) => card.due <= now;

export const isMastered = card => card.intervalMin >= MASTERED_MIN;

/** Cards due now, most overdue first. */
export function dueCards(cards, now, limit = Infinity) {
  return Object.values(cards)
    .filter(c => isDue(c, now))
    .sort((a, b) => a.due - b.due)
    .slice(0, limit);
}
