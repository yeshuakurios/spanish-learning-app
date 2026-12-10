-- Per-user course, and accounts that sign in with a name only.
-- Existing accounts keep their password (password_required defaults to 1).
-- Name-only accounts are created with tools/create-user.mjs --no-password and store an
-- empty password_hash, which the login handler never reads.

ALTER TABLE users ADD COLUMN course TEXT NOT NULL DEFAULT 'mexican';
ALTER TABLE users ADD COLUMN password_required INTEGER NOT NULL DEFAULT 1 CHECK (password_required IN (0, 1));
