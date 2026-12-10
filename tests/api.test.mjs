// Runs the Worker's API handlers against an in-memory SQLite database that uses the
// real D1 migration. D1 is SQLite, so the SQL is exercised as it will run in production.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { handleApi } from '../worker/src/api.js';
import { hashPassword } from '../worker/src/password.js';

const here = dirname(fileURLToPath(import.meta.url));
const MIGRATION = ['0001_init.sql', '0002_course_and_name_login.sql', '0003_tested_out.sql']
  .map(f => readFileSync(join(here, '../worker/migrations', f), 'utf8'))
  .join('\n');
const T0 = Date.UTC(2026, 11, 9, 12, 0, 0);
const DAY = 24 * 60 * 60 * 1000;

// Minimal D1-compatible binding over node:sqlite (prepare/bind/run/all/first/batch).
function makeDb() {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON');
  db.exec(MIGRATION);
  return {
    raw: db,
    prepare(sql) {
      const stmt = db.prepare(sql);
      let params = [];
      const api = {
        bind(...args) { params = args; return api; },
        async run() { stmt.run(...params); return { success: true }; },
        async all() { return { results: stmt.all(...params) }; },
        async first() { return stmt.get(...params) ?? null; },
        _run() { return stmt.run(...params); },
      };
      return api;
    },
    async batch(list) {
      db.exec('BEGIN');
      try {
        for (const s of list) s._run();
        db.exec('COMMIT');
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
      return [];
    },
  };
}

const json = (path, body, cookie, method = 'POST') => new Request(`https://app.test${path}`, {
  method,
  headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
  body: body === undefined ? undefined : JSON.stringify(body),
});
const get = (path, cookie) => new Request(`https://app.test${path}`, { headers: cookie ? { cookie } : {} });

async function addUser(env, username, password, displayName = username, { course = 'mexican' } = {}) {
  const hash = password ? await hashPassword(password, { iterations: 1000 }) : '';
  await env.DB.prepare(
    'INSERT INTO users (id, username, display_name, password_hash, created_ms, course, password_required) VALUES (?, ?, ?, ?, ?, ?, ?)',
  ).bind(crypto.randomUUID(), username, displayName, hash, T0, course, password ? 1 : 0).run();
}

const cookieFrom = res => res.headers.get('set-cookie').split(';')[0];

let env;
beforeEach(async () => {
  env = { DB: makeDb() };
  await addUser(env, 'boss', null, 'Boss', { course: 'puerto-rican' });
  await addUser(env, 'me', 'my-password-123', 'Me');
});

test('a name-only account signs in with just its name, and gets its course', async () => {
  const res = await handleApi(json('/api/login', { username: 'boss' }), env, T0);
  assert.equal(res.status, 200);
  const body = await res.json();
  assert.equal(body.user.displayName, 'Boss');
  assert.equal(body.user.course, 'puerto-rican');
  assert.ok(!('passwordHash' in body.user) && !('password_hash' in body.user));
  const cookie = res.headers.get('set-cookie');
  assert.match(cookie, /HttpOnly/);
  const me = await handleApi(get('/api/me', cookieFrom(res)), env, T0);
  assert.equal(me.status, 200);
  assert.equal((await me.json()).user.course, 'puerto-rican');
});

test('a name-only account ignores any password typed into the form', async () => {
  const res = await handleApi(json('/api/login', { username: 'boss', password: 'anything-at-all' }), env, T0);
  assert.equal(res.status, 200);
  assert.equal((await res.json()).user.username, 'boss');
});

test('a password account asks for the password when none is given, without revealing whether the name exists', async () => {
  const known = await handleApi(json('/api/login', { username: 'me' }), env, T0);
  const unknown = await handleApi(json('/api/login', { username: 'nobody-here' }), env, T0);
  assert.equal(known.status, 200);
  assert.equal(unknown.status, 200);
  assert.deepEqual(await known.json(), { passwordRequired: true });
  assert.deepEqual(await unknown.json(), { passwordRequired: true });
});

test('login with the right password sets an HttpOnly, Secure session cookie', async () => {
  const res = await handleApi(json('/api/login', { username: 'me', password: 'my-password-123' }), env, T0);
  assert.equal(res.status, 200);
  const setCookie = res.headers.get('set-cookie');
  assert.match(setCookie, /^sp_session=[^;]+;/);
  assert.match(setCookie, /HttpOnly/);
  assert.match(setCookie, /Secure/);
  assert.match(setCookie, /SameSite=Lax/);
  assert.equal((await res.json()).user.displayName, 'Me');
});

test('wrong password and unknown user both get the same 401', async () => {
  const wrong = await handleApi(json('/api/login', { username: 'me', password: 'nope-nope-nope' }), env, T0);
  const unknown = await handleApi(json('/api/login', { username: 'ghost', password: 'nope-nope-nope' }), env, T0);
  assert.equal(wrong.status, 401);
  assert.equal(unknown.status, 401);
  assert.deepEqual(await wrong.json(), await unknown.json());
});

test('login is refused after repeated failures, then allowed again after the lock expires', async () => {
  for (let i = 0; i < 8; i++) {
    await handleApi(json('/api/login', { username: 'me', password: 'wrong-wrong-1' }), env, T0);
  }
  const locked = await handleApi(json('/api/login', { username: 'me', password: 'my-password-123' }), env, T0 + 60_000);
  assert.equal(locked.status, 429);
  const later = await handleApi(json('/api/login', { username: 'me', password: 'my-password-123' }), env, T0 + 16 * 60_000);
  assert.equal(later.status, 200);
});

test('a signed-in session persists across days until logout', async () => {
  const login = await handleApi(json('/api/login', { username: 'me', password: 'my-password-123' }), env, T0);
  const cookie = cookieFrom(login);
  for (const days of [1, 30, 200]) {
    const me = await handleApi(get('/api/me', cookie), env, T0 + days * DAY);
    assert.equal(me.status, 200, `still signed in after ${days} days`);
  }
  const out = await handleApi(json('/api/logout', undefined, cookie), env, T0 + 201 * DAY);
  assert.equal(out.status, 200);
  assert.match(out.headers.get('set-cookie'), /Max-Age=0/);
  const after = await handleApi(get('/api/me', cookie), env, T0 + 201 * DAY);
  assert.equal(after.status, 401);
});

test('sessions are stored as hashes, not as the cookie value', async () => {
  const login = await handleApi(json('/api/login', { username: 'me', password: 'my-password-123' }), env, T0);
  const token = cookieFrom(login).split('=')[1];
  const rows = env.DB.raw.prepare('SELECT token_hash FROM sessions').all();
  assert.equal(rows.length, 1);
  assert.notEqual(rows[0].token_hash, token);
  assert.equal(rows[0].token_hash.length, 64);
});

test('API routes need a session and JSON content type', async () => {
  const anon = await handleApi(json('/api/sync', { cards: [], days: [], since: 0 }), env, T0);
  assert.equal(anon.status, 401);
  const login = await handleApi(json('/api/login', { username: 'me', password: 'my-password-123' }), env, T0);
  const badType = new Request('https://app.test/api/login', { method: 'POST', body: 'x=1' });
  assert.equal((await handleApi(badType, env, T0)).status, 415);
  assert.equal((await handleApi(json('/api/sync', {}, cookieFrom(login)), env, T0)).status, 200);
});

test('unknown /api paths are 404 and non-API paths pass through', async () => {
  assert.equal((await handleApi(get('/api/nope'), env, T0)).status, 404);
  assert.equal(await handleApi(get('/courses'), env, T0), null);
});

const card = (id, over = {}) => ({
  id, ease: 2.5, intervalMin: 1440, due: T0 + DAY, reps: 1, lapses: 0, learnedDay: 1, updated: T0, ...over,
});

async function signIn(username, password) {
  const res = await handleApi(json('/api/login', { username, password }), env, T0);
  return cookieFrom(res);
}

test('sync stores cards and days, and another device pulls them', async () => {
  const phone = await signIn('me', 'my-password-123');
  const pushed = await handleApi(json('/api/sync', {
    cards: [card('hola'), card('casa')],
    days: [{ day: 1, wordsDone: 10, grammarDone: 1, sayDone: 1, completed: T0, updated: T0 }],
    since: 0,
  }, phone), env, T0);
  assert.equal(pushed.status, 200);
  const pushedBody = await pushed.json();
  assert.equal(pushedBody.cards.length, 2);

  const laptop = await signIn('me', 'my-password-123');
  const pulled = await (await handleApi(json('/api/sync', { cards: [], days: [], since: 0 }, laptop), env, T0 + 1000)).json();
  assert.deepEqual(pulled.cards.map(c => c.id).sort(), ['casa', 'hola']);
  assert.equal(pulled.days[0].completed, T0);
});

test('a day passed by the test-out is stored and pulled back as tested out', async () => {
  const phone = await signIn('me', 'my-password-123');
  await handleApi(json('/api/sync', {
    cards: [],
    days: [{ day: 1, wordsDone: 10, grammarDone: 1, sayDone: 0, completed: null, testedOut: true, updated: T0 }],
    since: 0,
  }, phone), env, T0);
  // A later write from a device that does not know about the test-out must not clear it.
  await handleApi(json('/api/sync', {
    cards: [], days: [{ day: 1, wordsDone: 10, grammarDone: 1, sayDone: 1, completed: T0 + 1, updated: T0 + 1 }], since: 0,
  }, phone), env, T0 + 1);
  const laptop = await signIn('me', 'my-password-123');
  const pulled = await (await handleApi(json('/api/sync', { cards: [], days: [], since: 0 }, laptop), env, T0 + 2000)).json();
  assert.equal(pulled.days[0].testedOut, true);
  assert.equal(pulled.days[0].completed, T0 + 1);
});

test('a lesson day is not marked tested out', async () => {
  const phone = await signIn('me', 'my-password-123');
  await handleApi(json('/api/sync', {
    cards: [], days: [{ day: 2, wordsDone: 10, grammarDone: 1, sayDone: 1, completed: T0, updated: T0 }], since: 0,
  }, phone), env, T0);
  const pulled = await (await handleApi(json('/api/sync', { cards: [], days: [], since: 0 }, phone), env, T0 + 1000)).json();
  assert.equal(pulled.days.find(d => d.day === 2).testedOut, false);
});

test('last write wins: an older update never overwrites a newer one', async () => {
  const cookie = await signIn('me', 'my-password-123');
  await handleApi(json('/api/sync', { cards: [card('hola', { intervalMin: 5000, updated: T0 + 5000 })], days: [], since: 0 }, cookie), env, T0);
  await handleApi(json('/api/sync', { cards: [card('hola', { intervalMin: 10, updated: T0 + 1000 })], days: [], since: 0 }, cookie), env, T0 + 1);
  const row = env.DB.raw.prepare("SELECT interval_min FROM card_state WHERE card_id = 'hola'").get();
  assert.equal(row.interval_min, 5000);
});

test('one user never sees another user\'s progress', async () => {
  const mine = await signIn('me', 'my-password-123');
  const bosses = await signIn('boss', 'boss-password-1');
  await handleApi(json('/api/sync', { cards: [card('secreto')], days: [], since: 0 }, mine), env, T0);
  const theirs = await (await handleApi(json('/api/sync', { cards: [], days: [], since: 0 }, bosses), env, T0)).json();
  assert.deepEqual(theirs.cards, []);
});

test('sync rejects malformed rows and oversized batches', async () => {
  const cookie = await signIn('me', 'my-password-123');
  const bad = await handleApi(json('/api/sync', { cards: [{ id: '../etc', ease: 'x' }], days: [], since: 0 }, cookie), env, T0);
  assert.equal(bad.status, 400);
  const many = Array.from({ length: 501 }, (_, i) => card(`w${i}`));
  assert.equal((await handleApi(json('/api/sync', { cards: many, days: [], since: 0 }, cookie), env, T0)).status, 413);
});

test('a sync cursor returns only rows changed since the last pull', async () => {
  const cookie = await signIn('me', 'my-password-123');
  await handleApi(json('/api/sync', { cards: [card('old')], days: [], since: 0 }, cookie), env, T0);
  const first = await (await handleApi(json('/api/sync', { cards: [], days: [], since: 0 }, cookie), env, T0 + 10_000)).json();
  assert.equal(first.now, T0 + 10_000);
  await handleApi(json('/api/sync', { cards: [card('new')], days: [], since: 0 }, cookie), env, T0 + 60_000);
  const second = await (await handleApi(json('/api/sync', { cards: [], days: [], since: first.now }, cookie), env, T0 + 61_000)).json();
  assert.deepEqual(second.cards.map(c => c.id), ['new']);
});
