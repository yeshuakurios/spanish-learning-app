// Shared state for the views. Views receive this object; the app shell fills in the functions.
import course from '../generated/course.json';

export const dayIndex = new Map(course.days.map(d => [d.day, d]));
export const wordIndex = new Map(course.days.flatMap(d => d.words.map(w => [w.id, { ...w, day: d.day }])));

export const ctx = {
  course,
  dayIndex,
  wordIndex,
  user: null,
  syncError: null,
  offsetMin: -new Date().getTimezoneOffset(),
  now: () => Date.now(),
  go(hash) { location.hash = hash; },
  // Filled in by app.js:
  rerender() {},
  signOut() {},
  onSignedIn() {},
  syncSoon() {},
};
