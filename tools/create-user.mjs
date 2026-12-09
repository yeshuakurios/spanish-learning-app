#!/usr/bin/env node
// Create (or reset the password of) a sign-in account in D1.
//
//   npm run create-user -- --username boss --name "Full Name" --target remote
//   npm run create-user -- --username me   --name "My Name"   --target local
//
// The password is typed at a hidden prompt (or passed as CREATE_USER_PASSWORD for scripted use).
// Only the PBKDF2 hash is written to the database. The SQL goes through a private temp file
// that is deleted straight after wrangler runs.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import readline from 'node:readline';
import { hashPassword } from '../worker/src/password.js';

const USERNAME = /^[a-z0-9_.-]{2,32}$/i;
const DATABASE = 'spanish-learning';

function args(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i += 2) out[argv[i].replace(/^--/, '')] = argv[i + 1];
  return out;
}

function readPassword(prompt) {
  process.stdout.write(prompt);
  const tty = process.stdin.isTTY;
  if (tty) execFileSync('stty', ['-echo'], { stdio: 'inherit' });
  const rl = readline.createInterface({ input: process.stdin });
  return new Promise(resolve => {
    rl.once('line', line => {
      rl.close();
      if (tty) execFileSync('stty', ['echo'], { stdio: 'inherit' });
      process.stdout.write('\n');
      resolve(line);
    });
  });
}

const sqlText = s => `'${String(s).replace(/'/g, "''")}'`;

async function main() {
  const opts = args(process.argv.slice(2));
  const username = (opts.username ?? '').trim();
  const name = (opts.name ?? '').trim();
  const target = opts.target;
  if (!USERNAME.test(username)) throw new Error('--username must be 2-32 letters, digits, dot, dash or underscore');
  if (!name || name.length > 60) throw new Error('--name is required (max 60 characters)');
  if (target !== 'local' && target !== 'remote') throw new Error('--target must be "local" or "remote"');

  const password = process.env.CREATE_USER_PASSWORD ?? await readPassword(`Password for ${username} (10+ characters): `);
  const hash = await hashPassword(password);
  const sql = `INSERT INTO users (id, username, display_name, password_hash, created_ms)
VALUES (${sqlText(randomUUID())}, ${sqlText(username)}, ${sqlText(name)}, ${sqlText(hash)}, ${Date.now()})
ON CONFLICT(username) DO UPDATE SET display_name = excluded.display_name, password_hash = excluded.password_hash;
DELETE FROM sessions WHERE user_id IN (SELECT id FROM users WHERE username = ${sqlText(username)});
`;

  const dir = mkdtempSync(join(tmpdir(), 'sp-user-'));
  const file = join(dir, 'create-user.sql');
  try {
    writeFileSync(file, sql, { mode: 0o600 });
    execFileSync('npx', ['wrangler', 'd1', 'execute', DATABASE, `--${target}`, '--file', file], { stdio: 'inherit' });
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
  console.log(`Account "${username}" is ready on ${target}. Existing sessions for it were signed out.`);
}

main().catch(err => {
  console.error(err.message);
  process.exit(1);
});
