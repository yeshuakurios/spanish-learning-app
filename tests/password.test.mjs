import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hashPassword, verifyPassword } from '../worker/src/password.js';

test('a password verifies against its own hash and not another', async () => {
  const stored = await hashPassword('correct horse battery', { iterations: 1000 });
  assert.equal(await verifyPassword('correct horse battery', stored), true);
  assert.equal(await verifyPassword('correct horse batterx', stored), false);
});

test('each hash uses a fresh salt', async () => {
  const a = await hashPassword('same password here', { iterations: 1000 });
  const b = await hashPassword('same password here', { iterations: 1000 });
  assert.notEqual(a, b);
});

test('short passwords are refused', async () => {
  await assert.rejects(hashPassword('short'), /at least 10/);
});

test('malformed stored hashes never verify', async () => {
  assert.equal(await verifyPassword('anything here', 'not-a-hash'), false);
  assert.equal(await verifyPassword('anything here', 'pbkdf2$0$AAAA$AAAA'), false);
  assert.equal(await verifyPassword('anything here', undefined), false);
});
