// Local copy of one learner's progress, kept in localStorage so the app works offline.
// Every change is marked dirty and pushed by syncNow(); the server applies last-write-wins
// on each row's `updated` time, and returns rows changed since our last pull.
import { sync } from './api.js';
import { grade, newCard } from './srs.js';

const KEY = userId => `sp.v1.${userId}`;
const emptyState = () => ({ cards: {}, days: {}, dirty: { cards: {}, days: {} }, lastSync: 0 });

let userId = null;
let state = emptyState();

export function openStore(id) {
  userId = id;
  const raw = localStorage.getItem(KEY(id));
  state = raw ? { ...emptyState(), ...JSON.parse(raw) } : emptyState();
  return state;
}

export function closeStore() {
  userId = null;
  state = emptyState();
}

export const hasUnsynced = () =>
  Object.keys(state.dirty.cards).length + Object.keys(state.dirty.days).length > 0;

export function forgetUser(id) {
  localStorage.removeItem(KEY(id));
}

function persist() {
  if (userId) localStorage.setItem(KEY(userId), JSON.stringify(state));
}

export const cards = () => state.cards;

export function dayRow(day) {
  return state.days[day] ?? { day, wordsDone: 0, grammarDone: 0, sayDone: 0, completed: null, testedOut: false, updated: 0 };
}

export function allDayRows() {
  return state.days;
}

function saveCard(card) {
  state.cards[card.id] = card;
  state.dirty.cards[card.id] = card.updated;
  persist();
  return card;
}

/**
 * Start a card for a word, grammar rule (g-<lesson>) or practice question (p-<lesson>-<n>).
 * First review is tomorrow unless firstDueMin says otherwise. A card that exists is left alone.
 */
export function learnCard(id, day, now, firstDueMin, reps) {
  if (state.cards[id]) return state.cards[id];
  return saveCard(newCard(id, day, now, firstDueMin, reps));
}

/** Accept a new word: it becomes a card that is first reviewed tomorrow. */
export const learnWord = (id, day, now) => learnCard(id, day, now);

export function reviewCard(id, g, now) {
  return saveCard(grade(state.cards[id], g, now));
}

export const reviewWord = reviewCard;

/** Merge a partial update into a day's progress; marks it completed when all parts are done. */
export function updateDay(day, patch, now) {
  const row = { ...dayRow(day), ...patch, updated: now };
  if (row.completed === null && row.wordsDone >= 10 && row.grammarDone && row.sayDone) {
    row.completed = now;
  }
  state.days[day] = row;
  state.dirty.days[day] = row.updated;
  persist();
  return row;
}

const wireCard = c => ({
  id: c.id, ease: c.ease, intervalMin: c.intervalMin, due: c.due, reps: c.reps,
  lapses: c.lapses, learnedDay: c.learnedDay, updated: c.updated,
});
const wireDay = d => ({
  day: d.day, wordsDone: d.wordsDone, grammarDone: d.grammarDone, sayDone: d.sayDone,
  completed: d.completed, testedOut: Boolean(d.testedOut), updated: d.updated,
});

/** Push dirty rows, then merge whatever the server has that is newer than our copy. */
export async function syncNow() {
  if (!userId || typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { ok: false, reason: 'offline' };
  }
  const sentCards = { ...state.dirty.cards };
  const sentDays = { ...state.dirty.days };
  const payload = {
    cards: Object.keys(sentCards).map(id => state.cards[id]).filter(Boolean).map(wireCard),
    days: Object.keys(sentDays).map(d => state.days[d]).filter(Boolean).map(wireDay),
    since: state.lastSync,
  };
  const res = await sync(payload);
  // Clear only what was sent and not changed again while the request was in flight.
  for (const [id, u] of Object.entries(sentCards)) if (state.dirty.cards[id] === u) delete state.dirty.cards[id];
  for (const [d, u] of Object.entries(sentDays)) if (state.dirty.days[d] === u) delete state.dirty.days[d];
  for (const c of res.cards) {
    const local = state.cards[c.id];
    if (!local || c.updated > local.updated) state.cards[c.id] = c;
  }
  for (const d of res.days) {
    const local = state.days[d.day];
    if (!local || d.updated > local.updated) state.days[d.day] = d;
  }
  state.lastSync = res.now;
  persist();
  return { ok: true };
}
