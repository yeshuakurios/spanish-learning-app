import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  assembleCourse, buildPool, extractTerms, headword, parseColloquial, parseDays, stripArticle, validateDays, wordId,
} from '../tools/course-lib.mjs';

test('wordId strips accents, punctuation and parenthetical notes', () => {
  assert.equal(wordId('¿Cómo estás?'), 'como-estas');
  assert.equal(wordId('el tomate / jitomate'), 'el-tomate-jitomate');
  assert.equal(wordId('amigo (informal)'), 'amigo');
  assert.equal(wordId('mañana'), 'manana');
});

test('headword removes explanations in parentheses', () => {
  assert.equal(headword('bueno (informal)'), 'bueno');
});

test('stripArticle removes a leading article only', () => {
  assert.equal(stripArticle('el-tomate'), 'tomate');
  assert.equal(stripArticle('la-televisión'), 'televisión');
  assert.equal(stripArticle('elefante'), 'elefante');
});

test('extractTerms skips Unit 1 when asked and ignores quiz lines', () => {
  const md = [
    '## Unit 1: Foundations',
    'Dialect :: A regional variety',
    '## Unit 2: Survival',
    'hola :: hello',
    'Q: Say hello :: hi',
    'MC: pick',
    '+ hola',
    'casa :: house',
  ].join('\n');
  assert.deepEqual(extractTerms(md, { skipUnitOne: true }), [
    { es: 'hola', en: 'hello' },
    { es: 'casa', en: 'house' },
  ]);
  assert.equal(extractTerms(md).length, 3);
});

test('buildPool keeps the first occurrence of each word', () => {
  const pool = buildPool(
    [{ es: 'casa', en: 'house' }, { es: 'Casa', en: 'home' }],
    [{ es: 'el tomate / jitomate', en: 'tomato' }],
  );
  assert.deepEqual(pool.map(p => p.id), ['casa', 'el-tomate-jitomate']);
  assert.equal(pool[0].en, 'house');
});

test('parseColloquial maps standard words to colloquial forms and notes', () => {
  const map = parseColloquial('# comment\namigo :: cuate, compa | Mexican buddy\n\nhablar :: platicar');
  assert.deepEqual(map.get('amigo'), { colloquial: 'cuate, compa', note: 'Mexican buddy' });
  assert.equal(map.get('hablar').colloquial, 'platicar');
  assert.throws(() => parseColloquial('no separator here'), /needs " :: "/);
});

const DAY_OK = `# Day 1: Test day
Rule: Tú is default
Body: Use tú at home.
Example: ¿Cómo andas? :: How are you
Check: Which pronoun?
+ Tú
- Usted
- Vosotros
Say: Hola, mi amor :: Hi, my love
Why: Because.`;

test('parseDays reads a complete day with its check, example and homework', () => {
  const [d] = parseDays(DAY_OK);
  assert.equal(d.day, 1);
  assert.equal(d.rule, 'Tú is default');
  assert.equal(d.examples[0].es, '¿Cómo andas?');
  assert.equal(d.check.answer, 0);
  assert.deepEqual(d.check.options, ['Tú', 'Usted', 'Vosotros']);
  assert.equal(d.say[0].en, 'Hi, my love');
  validateDays([d]);
});

test('parseDays joins continuation lines onto Body', () => {
  const [d] = parseDays(DAY_OK.replace('Body: Use tú at home.', 'Body: Use tú.\nat home too.'));
  assert.equal(d.body, 'Use tú. at home too.');
});

test('parseDays rejects two correct options and an option before Check', () => {
  assert.throws(() => parseDays(DAY_OK.replace('- Usted', '+ Usted')), /more than one correct/);
  assert.throws(() => parseDays('# Day 1: x\n+ oops'), /content before|option before Check/);
});

test('validateDays requires a grammar rule for every day', () => {
  const [d] = parseDays(DAY_OK.replace('Rule: Tú is default\n', ''));
  assert.throws(() => validateDays([d]), /missing Rule/);
});

test('validateDays requires contiguous day numbers starting at 1', () => {
  const [d] = parseDays(DAY_OK.replace('# Day 1:', '# Day 2:'));
  assert.throws(() => validateDays([d]), /expected day 1/);
});

test('validateDays rejects duplicate options and missing homework', () => {
  const dup = parseDays(DAY_OK.replace('- Vosotros', '- Tú'));
  assert.throws(() => validateDays(dup), /duplicate Check options/);
  const noSay = parseDays(DAY_OK.replace('Say: Hola, mi amor :: Hi, my love\n', ''));
  assert.throws(() => validateDays(noSay), /missing Say/);
});

test('assembleCourse gives each day 10 words from the pool and applies colloquial forms', () => {
  const pool = Array.from({ length: 10 }, (_, i) => ({ id: `w${i}`, es: `w${i}`, en: `en${i}` }));
  pool[0] = { id: 'amigo', es: 'amigo', en: 'friend' };
  const colloquial = parseColloquial('amigo :: cuate | buddy');
  const days = parseDays(DAY_OK);
  const course = assembleCourse({ pool, days, colloquial, title: 'T', description: 'D' });
  assert.equal(course.totalDays, 1);
  assert.equal(course.days[0].words.length, 10);
  assert.equal(course.days[0].words[0].colloquial, 'cuate');
  assert.equal(course.days[0].words[0].note, 'buddy');
  assert.equal(course.days[0].grammar.check.answer, 0);
});

test('assembleCourse refuses to build days the pool cannot fill', () => {
  const days = parseDays(DAY_OK);
  assert.throws(() => assembleCourse({ pool: [], days, colloquial: new Map(), title: 'T', description: 'D' }), /need 10/);
});
