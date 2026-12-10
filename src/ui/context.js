// Shared state for the views. Views receive this object; the app shell fills in the functions.
// The course is loaded per user after sign-in, so each person sees only their own course.
const courseFiles = import.meta.glob('../generated/courses/*.json');

export const ctx = {
  course: null,
  dayIndex: new Map(),
  wordIndex: new Map(),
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
  ctx.dayIndex = new Map(course.days.map(d => [d.day, d]));
  ctx.wordIndex = new Map(course.days.flatMap(d => d.words.map(w => [w.id, { ...w, day: d.day }])));
  return course;
}

/** The course's name for a part: "At home" or "At work". */
export const partTitle = id => ctx.course.parts?.find(p => p.id === id)?.title ?? id;
