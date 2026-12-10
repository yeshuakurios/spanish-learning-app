// Test-out scoring. A learner who passes the test for a day gets that day's words and grammar
// marked done. The homework line still has to be said out loud, as with any other day.

export const TEST_WORDS = 10;
export const WORDS_TO_PASS = 8;

/**
 * results: one boolean per word (typed answer right or wrong), in day order.
 * grammarCorrect: whether the grammar check was answered right.
 * A pass needs the grammar check and at least WORDS_TO_PASS words right.
 */
export function scoreTest(results, grammarCorrect, wordsToPass = WORDS_TO_PASS) {
  const right = results.filter(Boolean).length;
  return {
    right,
    total: results.length,
    grammarCorrect: Boolean(grammarCorrect),
    passed: Boolean(grammarCorrect) && results.length > 0 && right >= wordsToPass,
  };
}
