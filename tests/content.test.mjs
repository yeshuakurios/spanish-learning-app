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
    assert.equal(course.totalDays, 110);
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

test('word order: the course teaches the first 1,000 home words, then the 100 work words, in order', () => {
  const homeIds = orderRows.filter(r => r[2] === 'home').map(r => r[1]);
  const workIds = orderRows.filter(r => r[2] === 'work').map(r => r[1]);
  const expected = [...homeIds.slice(0, 1000), ...workIds.slice(0, 100)];
  for (const course of Object.values(courses)) {
    const taught = course.days.flatMap(d => d.words.map(w => w.id));
    assert.deepEqual(taught, expected);
  }
});

test('units: 5 lessons each, 20 home units then 2 work units, and work lessons use only work words', () => {
  for (const course of Object.values(courses)) {
    assert.equal(course.units.length, 22);
    assert.ok(course.units.every(u => u.lastDay - u.firstDay + 1 === 5), 'five lessons per unit');
    for (const d of course.days) {
      assert.equal(d.part, d.day <= 100 ? 'home' : 'work', `day ${d.day} part`);
      assert.equal(d.unit, Math.ceil(d.day / 5), `day ${d.day} unit`);
    }
  }
  const workIds = new Set(orderRows.filter(r => r[2] === 'work').map(r => r[1]));
  for (const d of courses.mexican.days.filter(x => x.part === 'work')) {
    for (const w of d.words) assert.ok(workIds.has(w.id), `day ${d.day} ${w.id} is a work word`);
  }
});

test('every lesson teaches a grammar concept, and the at-work lessons are written', () => {
  for (const course of Object.values(courses)) {
    for (const d of course.days) assert.ok(d.grammar.title && d.grammar.check, `day ${d.day}`);
    assert.ok(course.days.slice(100).every(d => d.grammar.body.length > 40), 'work lessons have a body');
  }
});
