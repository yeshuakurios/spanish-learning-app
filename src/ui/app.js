// Boot, sign-in state, routing. Views are imported here and nowhere else touches routing.
import { ApiError, logout as apiLogout, me } from '../lib/api.js';
import { closeStore, forgetUser, hasUnsynced, openStore, syncNow } from '../lib/store.js';
import { speak } from '../lib/speech.js';
import { ctx, loadCourse } from './context.js';
import { mount, setSpeak } from './dom.js';
import { renderLogin } from './login.js';
import { renderToday } from './today.js';
import { renderSession } from './session.js';
import { renderReview } from './review.js';
import { renderUnitTest } from './unit-test.js';
import { renderProgress, renderRecap } from './progress.js';
import { renderProfile } from './profile.js';

setSpeak(speak);

const LAST_USER = 'sp.lastUser';
const OFFLINE_NOTE = 'Offline: progress is saved on this phone and will sync when you are back online.';

function parse(hash) {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean);
  return { name: parts[0] ?? 'today', arg: Number(parts[1]) || null };
}

export function route() {
  if (!ctx.user) {
    if (location.hash !== '#/login') location.hash = '#/login';
    return mount(renderLogin());
  }
  const { name, arg } = parse(location.hash);
  switch (name) {
    case 'session': return mount(renderSession(arg));
    case 'review': return mount(renderReview());
    case 'test': return mount(renderUnitTest(arg));
    case 'progress': return mount(renderProgress());
    case 'profile': return mount(renderProfile());
    case 'day': return mount(renderRecap(arg));
    case 'login': location.hash = '#/today'; return route();
    default: return mount(renderToday());
  }
}

async function syncSoon() {
  if (!ctx.user) return;
  try {
    await syncNow();
    ctx.syncError = null;
  } catch (err) {
    if (err instanceof ApiError && err.status === 401) return signedOut();
    ctx.syncError = OFFLINE_NOTE;
  }
  // Never redraw a lesson, test or review mid-question: the learner would lose a half-answered step.
  const { name } = parse(location.hash);
  if (!document.hidden && !['session', 'test', 'review'].includes(name)) route();
}

async function signedIn(user) {
  await loadCourse(user.course);
  ctx.user = user;
  ctx.syncError = null;
  openStore(user.id);
  localStorage.setItem(LAST_USER, JSON.stringify(user));
  location.hash = '#/today';
  route();
  syncSoon();
}

function signedOut() {
  ctx.user = null;
  closeStore();
  localStorage.removeItem(LAST_USER);
  location.hash = '#/login';
  route();
}

async function signOut() {
  if (hasUnsynced()) {
    try { await syncNow(); } catch { /* offline: keep the local copy for the next sign-in */ }
  }
  try { await apiLogout(); } catch { /* the session may already be gone */ }
  if (!hasUnsynced()) forgetUser(ctx.user.id);
  signedOut();
}

ctx.rerender = route;
ctx.onSignedIn = signedIn;
ctx.signOut = signOut;
ctx.syncSoon = syncSoon;

/** Restore the session if the server still has it; otherwise offer sign-in. */
export async function start() {
  window.addEventListener('hashchange', route);
  window.addEventListener('online', syncSoon);
  document.addEventListener('visibilitychange', () => { if (!document.hidden) syncSoon(); });
  try {
    const { user } = await me();
    await signedIn(user);
  } catch (err) {
    const cached = JSON.parse(localStorage.getItem(LAST_USER) ?? 'null');
    if (!(err instanceof ApiError) && cached) {
      // Offline, and this phone was signed in before: keep working on the local copy.
      // Phones signed in before courses existed have no course on their cached user: they were Mexican.
      await loadCourse(cached.course ?? 'mexican');
      ctx.user = cached;
      openStore(cached.id);
      ctx.syncError = OFFLINE_NOTE;
      if (!location.hash || location.hash === '#/login') location.hash = '#/today';
      return route();
    }
    if (err instanceof ApiError && err.status === 401) localStorage.removeItem(LAST_USER);
    location.hash = '#/login';
    route();
  }
}
