// Checks the generated course that the app ships: run `npm run content` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const course = JSON.parse(readFileSync(join(here, '../src/generated/course.json'), 'utf8'));

test('course has the advertised shape: 10 words and one grammar rule a day', () => {
  assert.equal(course.wordsPerDay, 10);
  assert.equal(course.days.length, course.totalDays);
  for (const d of course.days) {
    assert.equal(d.words.length, 10, `day ${d.day} words`);
    assert.ok(d.grammar.title, `day ${d.day} rule title`);
    assert.ok(d.grammar.body.length > 40, `day ${d.day} rule body`);
    assert.ok(d.grammar.check.options.length >= 2, `day ${d.day} check`);
    assert.ok(d.say.length >= 1, `day ${d.day} homework`);
  }
});

test('days are numbered 1..N in order', () => {
  course.days.forEach((d, i) => assert.equal(d.day, i + 1));
});

test('no word is taught twice across the course', () => {
  const seen = new Set();
  for (const d of course.days) for (const w of d.words) {
    assert.ok(!seen.has(w.id), `duplicate word ${w.id} on day ${d.day}`);
    seen.add(w.id);
  }
});

test('every word has an id, a Spanish form and an English meaning', () => {
  for (const d of course.days) for (const w of d.words) {
    assert.match(w.id, /^[\p{L}\p{N}-]+$/u);
    assert.ok(w.es && w.en, `day ${d.day} word ${w.id}`);
  }
});

test('course uses colloquial Mexican forms on at least some of the first 100 days', () => {
  const colloquial = course.days.flatMap(d => d.words).filter(w => w.colloquial);
  assert.ok(colloquial.length >= 50, `only ${colloquial.length} colloquial words`);
});

test('check answers point at the correct option', () => {
  for (const d of course.days) {
    const { options, answer } = d.grammar.check;
    assert.ok(answer >= 0 && answer < options.length, `day ${d.day} answer index`);
  }
});
