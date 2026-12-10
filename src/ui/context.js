// Shared state for the views. Views receive this object; the app shell fills in the functions.
// The course is loaded per user after sign-in, so each person sees only their own course.
import { grammarId } from '../lib/items.js';
import { setAccent } from '../lib/speech.js';

const courseFiles = import.meta.glob('../generated/courses/*.json');

export const ctx = {
  course: null,
  dayIndex: new Map(),
  wordIndex: new Map(),
  // Grammar (g-<lesson>) and practice (p-<lesson>-<n>) review items, by card id.
  itemIndex: new Map(),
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

/** Loads a course by id ("mexican", "puerto-rican") and makes it the one the views read. */
export async function loadCourse(id) {
  const load = courseFiles[`../generated/courses/${id}.json`];
  if (!load) throw new Error(`Unknown course "${id}"`);
  const { default: course } = await load();
  ctx.course = course;
  setAccent(id);
  ctx.dayIndex = new Map(course.days.map(d => [d.day, d]));
  ctx.wordIndex = new Map(course.days.flatMap(d => d.words.map(w => [w.id, { ...w, day: d.day }])));
  ctx.itemIndex = new Map(course.days.flatMap(d => [
    [grammarId(d.day), { kind: 'grammar', day: d }],
    ...(d.practice ?? []).map(p => [p.id, { kind: 'practice', item: p, day: d }]),
  ]));
  return course;
}

/** The course's name for a part: "At home" or "At work". */
export const partTitle = id => ctx.course.parts?.find(p => p.id === id)?.title ?? id;

/** The cheer for a right answer, in the learner's own Spanish. */
export const cheer = () => (ctx.user?.course === 'puerto-rican' ? '¡Chévere!' : '¡Qué padre!');
