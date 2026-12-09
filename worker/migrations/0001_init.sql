-- Initial schema. Migrations are append-only: never edit this file after it is applied;
-- add 0002_*.sql for changes. Users are created with tools/create-user.mjs, not here,
-- so no credentials or seed data live in the repository.

CREATE TABLE users (
  id            TEXT PRIMARY KEY,
  username      TEXT NOT NULL UNIQUE COLLATE NOCASE,
  display_name  TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  created_ms    INTEGER NOT NULL
);

-- Sessions are kept until the user logs out (or an admin deletes them).
-- Only a SHA-256 of the cookie token is stored, never the token itself.
CREATE TABLE sessions (
  token_hash   TEXT PRIMARY KEY,
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  created_ms   INTEGER NOT NULL,
  last_seen_ms INTEGER NOT NULL
);
CREATE INDEX sessions_user ON sessions(user_id);

-- Failed-login throttle, keyed by username.
CREATE TABLE login_failures (
  username        TEXT PRIMARY KEY COLLATE NOCASE,
  failures        INTEGER NOT NULL,
  locked_until_ms INTEGER NOT NULL DEFAULT 0
);

-- One row per (user, word). Last write wins on updated_ms; synced_ms is the server
-- clock at the time the row last changed, so devices pull with a server-side cursor.
CREATE TABLE card_state (
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  card_id      TEXT NOT NULL,
  ease         REAL NOT NULL,
  interval_min REAL NOT NULL,
  due_ms       INTEGER NOT NULL,
  reps         INTEGER NOT NULL,
  lapses       INTEGER NOT NULL,
  learned_day  INTEGER NOT NULL,
  updated_ms   INTEGER NOT NULL,
  synced_ms    INTEGER NOT NULL,
  PRIMARY KEY (user_id, card_id)
);
CREATE INDEX card_state_sync ON card_state(user_id, synced_ms);

-- One row per (user, day of the course).
CREATE TABLE day_progress (
  user_id      TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  day          INTEGER NOT NULL,
  words_done   INTEGER NOT NULL DEFAULT 0,
  grammar_done INTEGER NOT NULL DEFAULT 0,
  say_done     INTEGER NOT NULL DEFAULT 0,
  completed_ms INTEGER,
  updated_ms   INTEGER NOT NULL,
  synced_ms    INTEGER NOT NULL,
  PRIMARY KEY (user_id, day)
);
CREATE INDEX day_progress_sync ON day_progress(user_id, synced_ms);
