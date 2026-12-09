// Day plan helpers. Pure functions over the generated course and the learner's progress.

/** Calendar date key (YYYY-MM-DD) for a timestamp. offsetMin is the zone offset in minutes east of UTC, e.g. -360 for Mexico City. */
export function dateKey(ms, offsetMin) {
  const d = new Date(ms + offsetMin * 60 * 1000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const isComplete = row => Boolean(row && row.completed);

/** The first day not yet completed, or null when the whole course is done. */
export function currentDay(days, progressByDay) {
  for (const d of days) {
    if (!isComplete(progressByDay[d.day])) return d.day;
  }
  return null;
}

/** Consecutive completed days ending today (or yesterday, if today is not finished yet). */
export function streak(progressByDay, now, offsetMin) {
  const done = new Set(
    Object.values(progressByDay).filter(isComplete).map(r => dateKey(r.completed, offsetMin)),
  );
  let cursor = now;
  if (!done.has(dateKey(cursor, offsetMin))) cursor -= 24 * 60 * 60 * 1000;
  let count = 0;
  while (done.has(dateKey(cursor, offsetMin))) {
    count += 1;
    cursor -= 24 * 60 * 60 * 1000;
  }
  return count;
}

/** Words of a day that the learner has not yet accepted. */
export function unlearnedWords(day, cards) {
  return day.words.filter(w => !cards[w.id]);
}

/** Accept-a-typed-answer comparison: ignores case, accents, punctuation and extra spaces. */
export function normalizeAnswer(text) {
  return String(text ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[¿¡?!.,;:"'“”«»()]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}
