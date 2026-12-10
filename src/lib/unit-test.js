// Unit test-out scoring. A learner who passes a unit's test has that unit's lessons marked done.
// Pass: at least 80% of the unit's words typed right, and at least 80% of its grammar checks right.

export const PASS_RATIO = 0.8;

/** Smallest number right that passes a set of `total` items. */
export const passMark = total => Math.ceil(PASS_RATIO * total);

/** wordResults and grammarResults: one boolean per item (true = right), in unit order. */
export function scoreUnit(wordResults, grammarResults) {
  const wordsRight = wordResults.filter(Boolean).length;
  const grammarRight = grammarResults.filter(Boolean).length;
  const passed = wordResults.length > 0 && grammarResults.length > 0 &&
    wordsRight >= passMark(wordResults.length) &&
    grammarRight >= passMark(grammarResults.length);
  return {
    wordsRight,
    words: wordResults.length,
    grammarRight,
    grammar: grammarResults.length,
    passed,
  };
}
