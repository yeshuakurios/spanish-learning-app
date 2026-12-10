#!/usr/bin/env node
// Create (or update) a sign-in account in D1.
//
//   npm run create-user -- --username me   --name "My Name"   --course mexican --target local
//   npm run create-user -- --username boss --name "Full Name" --course puerto-rican --no-password --target remote
//
// By default the account needs a password, typed at a hidden prompt (or passed as
// CREATE_USER_PASSWORD for scripted use); only the PBKDF2 hash is stored.
// --no-password makes a name-only account: it signs in with its username alone, so anyone who
// knows that username can open it. Use it only where that is acceptable.
// --course chooses the course the account learns: mexican (default) or puerto-rican.
// The SQL goes through a private temp file that is deleted straight after wrangler runs.
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import readline from 'node:readline';
import { hashPassword } from '../worker/src/password.js';

const USERNAME = /^[a-z0-9_.-]{2,32}$/i;
const DATABASE = 'spanish-learning';
const COURSES = ['mexican', 'puerto-rican'];
const BOOLEAN_FLAGS = ['no-password'];

function args(argv) {
  const out = {};
  for (let i = 0; i < argv.length;) {
    const key = argv[i].replace(/^--/, '');
    if (BOOLEAN_FLAGS.includes(key)) { out[key] = true; i += 1; } else { out[key] = argv[i + 1]; i += 2; }
  }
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
  const course = opts.course ?? 'mexican';
  if (!COURSES.includes(course)) throw new Error(`--course must be one of: ${COURSES.join(', ')}`);
  const nameOnly = opts['no-password'] === true;

  let hash = '';
  if (!nameOnly) {
    const password = process.env.CREATE_USER_PASSWORD ?? await readPassword(`Password for ${username} (10+ characters): `);
    hash = await hashPassword(password);
  }
  const sql = `INSERT INTO users (id, username, display_name, password_hash, created_ms, course, password_required)
VALUES (${sqlText(randomUUID())}, ${sqlText(username)}, ${sqlText(name)}, ${sqlText(hash)}, ${Date.now()}, ${sqlText(course)}, ${nameOnly ? 0 : 1})
ON CONFLICT(username) DO UPDATE SET display_name = excluded.display_name, password_hash = excluded.password_hash,
  course = excluded.course, password_required = excluded.password_required;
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
  const how = nameOnly ? 'signs in with the name only' : 'signs in with a password';
  console.log(`Account "${username}" (${course}, ${how}) is ready on ${target}. Existing sessions for it were signed out.`);
}

main().catch(err => {
  console.error(err.message);
  process.exit(1);
});
