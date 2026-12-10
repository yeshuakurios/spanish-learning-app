// JSON API handlers. Pure functions of (request, env, now) so tests can run them
// against an in-memory SQLite database with the same schema as D1.
import { hashPassword, verifyPassword } from './password.js';

export const SESSION_COOKIE = 'sp_session';
const ONE_YEAR_S = 60 * 60 * 24 * 365;
const MAX_ROWS = 500;
const MAX_DAY = 1000;
const LOCK_AFTER = 8;
const LOCK_MS = 15 * 60 * 1000;
const SYNC_OVERLAP_MS = 2000;
const USERNAME = /^[a-z0-9_.-]{2,32}$/i;
const CARD_ID = /^[\p{L}\p{N}-]{1,120}$/u;

const json = (body, status = 200, headers = {}) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });

const fail = (status, error) => json({ error }, status);

export function readCookie(request, name) {
  const header = request.headers.get('cookie') ?? '';
  for (const part of header.split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === name) return v.join('=');
  }
  return null;
}

function sessionCookie(token, maxAge = ONE_YEAR_S) {
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${maxAge}`;
}

function randomToken() {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  let s = '';
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export async function sha256Hex(text) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}

/** Returns { user, tokenHash } for a valid session cookie, or null. */
export async function currentUser(request, env, now) {
  const token = readCookie(request, SESSION_COOKIE);
  if (!token) return null;
  const tokenHash = await sha256Hex(token);
  const row = await env.DB.prepare(
    'SELECT u.id, u.username, u.display_name, u.course, s.last_seen_ms FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ?',
  ).bind(tokenHash).first();
  if (!row) return null;
  if (now - row.last_seen_ms > 24 * 60 * 60 * 1000) {
    await env.DB.prepare('UPDATE sessions SET last_seen_ms = ? WHERE token_hash = ?').bind(now, tokenHash).run();
  }
  return { user: publicUser(row), tokenHash };
}

/** The user as the client sees it. Never includes the password hash. */
const publicUser = row => ({ id: row.id, username: row.username, displayName: row.display_name, course: row.course });

async function startSession(user, env, now) {
  await env.DB.prepare('DELETE FROM login_failures WHERE username = ?').bind(user.username).run();
  const token = randomToken();
  await env.DB.prepare('INSERT INTO sessions (token_hash, user_id, created_ms, last_seen_ms) VALUES (?, ?, ?, ?)')
    .bind(await sha256Hex(token), user.id, now, now).run();
  return json({ user: publicUser(user) }, 200, { 'set-cookie': sessionCookie(token) });
}

async function login(request, env, now) {
  if (!(request.headers.get('content-type') ?? '').includes('application/json')) {
    return fail(415, 'expected application/json');
  }
  let body;
  try { body = await request.json(); } catch { return fail(400, 'invalid JSON'); }
  const username = typeof body?.username === 'string' ? body.username.trim() : '';
  const password = typeof body?.password === 'string' ? body.password : '';
  if (!USERNAME.test(username) || password.length > 256) {
    return fail(400, 'enter your username');
  }

  const throttle = await env.DB.prepare('SELECT failures, locked_until_ms FROM login_failures WHERE username = ?')
    .bind(username).first();
  if (throttle && throttle.locked_until_ms > now) {
    return fail(429, 'too many failed attempts, try again in a few minutes');
  }

  const user = await env.DB.prepare(
    'SELECT id, username, display_name, course, password_hash, password_required FROM users WHERE username = ?',
  ).bind(username).first();

  // Name-only accounts sign in with the name alone.
  if (user && user.password_required === 0) return startSession(user, env, now);

  // Without a password, ask for one. Unknown names get the same answer, so this does not reveal which accounts exist.
  if (!password) return json({ passwordRequired: true }, 200);

  // Verify even for unknown usernames so the response time does not reveal which accounts exist.
  const ok = await verifyPassword(password, user?.password_hash ?? await getDummyHash());
  if (!user || !ok) {
    const failures = (throttle?.failures ?? 0) + 1;
    const lockedUntil = failures >= LOCK_AFTER ? now + LOCK_MS : 0;
    await env.DB.prepare(
      'INSERT INTO login_failures (username, failures, locked_until_ms) VALUES (?, ?, ?) ' +
      'ON CONFLICT(username) DO UPDATE SET failures = excluded.failures, locked_until_ms = excluded.locked_until_ms',
    ).bind(username, failures >= LOCK_AFTER ? 0 : failures, lockedUntil).run();
    return fail(401, 'wrong username or password');
  }
  return startSession(user, env, now);
}

async function logout(request, env, now) {
  const token = readCookie(request, SESSION_COOKIE);
  if (token) {
    await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256Hex(token)).run();
  }
  return json({ ok: true }, 200, { 'set-cookie': sessionCookie('', 0) });
}

async function me(request, env, now) {
  const auth = await currentUser(request, env, now);
  if (!auth) return fail(401, 'not signed in');
  // Refresh the cookie lifetime on every app start so an active user stays signed in.
  const token = readCookie(request, SESSION_COOKIE);
  return json({ user: auth.user }, 200, { 'set-cookie': sessionCookie(token) });
}

const isInt = (v, min, max) => Number.isInteger(v) && v >= min && v <= max;
const isNum = (v, min, max) => typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;

function validateCard(c) {
  return c && typeof c.id === 'string' && CARD_ID.test(c.id) &&
    isNum(c.ease, 1, 10) && isNum(c.intervalMin, 0, 1e9) && isNum(c.due, 0, 1e15) &&
    isInt(c.reps, 0, 1e6) && isInt(c.lapses, 0, 1e6) && isInt(c.learnedDay, 0, MAX_DAY) &&
    isNum(c.updated, 0, 1e15);
}

function validateDay(d) {
  return d && isInt(d.day, 1, MAX_DAY) && isInt(d.wordsDone, 0, 1000) && isInt(d.grammarDone, 0, 1) &&
    isInt(d.sayDone, 0, 1) && (d.completed === null || isNum(d.completed, 0, 1e15)) && isNum(d.updated, 0, 1e15) &&
    (d.testedOut === undefined || typeof d.testedOut === 'boolean');
}

async function sync(request, env, now) {
  const auth = await currentUser(request, env, now);
  if (!auth) return fail(401, 'not signed in');
  if (!(request.headers.get('content-type') ?? '').includes('application/json')) {
    return fail(415, 'expected application/json');
  }
  let body;
  try { body = await request.json(); } catch { return fail(400, 'invalid JSON'); }
  const cards = Array.isArray(body?.cards) ? body.cards : [];
  const days = Array.isArray(body?.days) ? body.days : [];
  const since = isNum(body?.since, 0, 1e15) ? body.since : 0;
  if (cards.length > MAX_ROWS || days.length > MAX_ROWS) return fail(413, 'too many rows in one sync');
  if (!cards.every(validateCard) || !days.every(validateDay)) return fail(400, 'invalid row');

  const uid = auth.user.id;
  const statements = [];
  for (const c of cards) {
    statements.push(env.DB.prepare(
      `INSERT INTO card_state (user_id, card_id, ease, interval_min, due_ms, reps, lapses, learned_day, updated_ms, synced_ms)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, card_id) DO UPDATE SET
         ease = excluded.ease, interval_min = excluded.interval_min, due_ms = excluded.due_ms,
         reps = excluded.reps, lapses = excluded.lapses, learned_day = excluded.learned_day,
         updated_ms = excluded.updated_ms, synced_ms = excluded.synced_ms
       WHERE excluded.updated_ms > card_state.updated_ms`,
    ).bind(uid, c.id, c.ease, c.intervalMin, c.due, c.reps, c.lapses, c.learnedDay, c.updated, now));
  }
  for (const d of days) {
    statements.push(env.DB.prepare(
      `INSERT INTO day_progress (user_id, day, words_done, grammar_done, say_done, completed_ms, updated_ms, synced_ms, tested_out)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON CONFLICT(user_id, day) DO UPDATE SET
         words_done = excluded.words_done, grammar_done = excluded.grammar_done, say_done = excluded.say_done,
         completed_ms = excluded.completed_ms, updated_ms = excluded.updated_ms, synced_ms = excluded.synced_ms,
         tested_out = MAX(day_progress.tested_out, excluded.tested_out)
       WHERE excluded.updated_ms > day_progress.updated_ms`,
    ).bind(uid, d.day, d.wordsDone, d.grammarDone, d.sayDone, d.completed, d.updated, now, d.testedOut ? 1 : 0));
  }
  if (statements.length) await env.DB.batch(statements);

  const cursor = Math.max(0, since - SYNC_OVERLAP_MS);
  const cardRows = await env.DB.prepare(
    `SELECT card_id, ease, interval_min, due_ms, reps, lapses, learned_day, updated_ms
       FROM card_state WHERE user_id = ? AND synced_ms > ?`,
  ).bind(uid, cursor).all();
  const dayRows = await env.DB.prepare(
    `SELECT day, words_done, grammar_done, say_done, completed_ms, updated_ms, tested_out
       FROM day_progress WHERE user_id = ? AND synced_ms > ?`,
  ).bind(uid, cursor).all();

  return json({
    now,
    cards: cardRows.results.map(r => ({
      id: r.card_id, ease: r.ease, intervalMin: r.interval_min, due: r.due_ms, reps: r.reps,
      lapses: r.lapses, learnedDay: r.learned_day, updated: r.updated_ms,
    })),
    days: dayRows.results.map(r => ({
      day: r.day, wordsDone: r.words_done, grammarDone: r.grammar_done, sayDone: r.say_done,
      completed: r.completed_ms, updated: r.updated_ms, testedOut: Boolean(r.tested_out),
    })),
  });
}

// A throwaway hash so unknown usernames take about as long to reject as real ones.
let dummyHashPromise;
function getDummyHash() {
  dummyHashPromise ??= hashPassword('dummy-password-for-timing');
  return dummyHashPromise;
}

/** Route an /api/* request. Returns null when the path is not an API route. */
export async function handleApi(request, env, now = Date.now()) {
  const { pathname } = new URL(request.url);
  const method = request.method;
  if (pathname === '/api/login' && method === 'POST') return login(request, env, now);
  if (pathname === '/api/logout' && method === 'POST') return logout(request, env, now);
  if (pathname === '/api/me' && method === 'GET') return me(request, env, now);
  if (pathname === '/api/sync' && method === 'POST') return sync(request, env, now);
  if (pathname.startsWith('/api/')) return fail(404, 'no such endpoint');
  return null;
}
