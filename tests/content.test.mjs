// Checks the generated courses that the app ships: run `npm run content` first.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const here = dirname(fileURLToPath(import.meta.url));
const load = id => JSON.parse(readFileSync(join(here, `../src/generated/courses/${id}.json`), 'utf8'));
const courses = Object.fromEntries(['mexican', 'puerto-rican'].map(id => [id, load(id)]));

for (const [id, course] of Object.entries(courses)) {
  test(`${id}: 10 words and one grammar rule a day, each with a homework line`, () => {
    assert.equal(course.wordsPerDay, 10);
    assert.equal(course.days.length, course.totalDays);
    assert.equal(course.totalDays, 100);
    for (const d of course.days) {
      assert.equal(d.words.length, 10, `day ${d.day} words`);
      assert.ok(d.grammar.title, `day ${d.day} rule title`);
      assert.ok(d.grammar.body.length > 40, `day ${d.day} rule body`);
      assert.ok(d.grammar.check.options.length >= 2, `day ${d.day} check`);
      assert.ok(d.say.length >= 1, `day ${d.day} homework`);
    }
  });

  test(`${id}: no word is taught twice across the course`, () => {
    const seen = new Set();
    for (const d of course.days) for (const w of d.words) {
      assert.ok(!seen.has(w.id), `duplicate word ${w.id} on day ${d.day}`);
      seen.add(w.id);
    }
  });

  test(`${id}: every word has an id, a Spanish form and an English meaning`, () => {
    for (const d of course.days) for (const w of d.words) {
      assert.match(w.id, /^[\p{L}\p{N}-]+$/u);
      assert.ok(w.es && w.en, `day ${d.day} word ${w.id}`);
    }
  });

  test(`${id}: check answers point at a real option`, () => {
    for (const d of course.days) {
      const { options, answer } = d.grammar.check;
      assert.ok(answer >= 0 && answer < options.length, `day ${d.day} answer index`);
    }
  });
}

test('both courses use the same words on the same days', () => {
  const words = c => c.days.map(d => d.words.map(w => w.id).join(' '));
  assert.deepEqual(words(courses.mexican), words(courses['puerto-rican']));
});

test('each course has its own colloquial forms, and they differ', () => {
  const forms = c => c.days.flatMap(d => d.words).filter(w => w.colloquial).map(w => `${w.id}=${w.colloquial}`);
  const mx = forms(courses.mexican);
  const pr = forms(courses['puerto-rican']);
  assert.ok(mx.length >= 50, `only ${mx.length} Mexican colloquial words`);
  assert.ok(pr.length >= 20, `only ${pr.length} Puerto Rican colloquial words`);
  assert.notDeepEqual(mx, pr);
  assert.ok(courses['puerto-rican'].days.flatMap(d => d.words).some(w => /guagua|pana|nevera|zafacón|chévere|chavos|china/.test(w.colloquial ?? '')),
    'Puerto Rican course has no Puerto Rican forms');
});

test('days are numbered 1..N in order', () => {
  for (const course of Object.values(courses)) course.days.forEach((d, i) => assert.equal(d.day, i + 1));
});

// The word order: home words from most to least frequent, then work words the same way.
import { readFileSync as readOrder } from 'node:fs';
const orderRows = readOrder(join(here, '../content/source/word-order.tsv'), 'utf8')
  .split('\n').filter(l => l && !l.startsWith('#')).map(l => l.split('\t'));

test('word order: home words come before work words, each by frequency', () => {
  const sets = orderRows.map(r => r[2]);
  const firstWork = sets.indexOf('work');
  assert.ok(firstWork > 0, 'there are home words before the work words');
  assert.ok(sets.slice(firstWork).every(s => s === 'work'), 'no home word after a work word');
  const ranks = set => orderRows.filter(r => r[2] === set).map(r => Number(r[3]));
  for (const set of ['home', 'work']) {
    const r = ranks(set);
    assert.ok(r.every(Number.isFinite), `every ${set} word has a frequency rank`);
    assert.ok(r.every((v, i) => i === 0 || v >= r[i - 1]), `${set} words run from most to least frequent`);
  }
});

test('word order: day N teaches order positions (N-1)*10+1 to N*10', () => {
  for (const course of Object.values(courses)) {
    course.days.forEach((d, i) => {
      const expected = orderRows.slice(i * 10, i * 10 + 10).map(r => r[1]);
      assert.deepEqual(d.words.map(w => w.id), expected, `day ${d.day} follows the word order`);
    });
  }
});
