import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  assembleCourse, buildPool, extractTerms, headword, parseColloquial, parseDays, parsePractice, parseUnits, stripArticle, unitRanges, validateDays, wordId,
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

test('parseDays: a course tag on the header keeps the lesson for that course only', () => {
  const text = [
    '# Day 1 [mexican]: Mx', 'Rule: R mx', 'Body: B', 'Check: Q', '+ a', '- b', 'Say: x :: y',
    '# Day 1 [puerto-rican]: Pr', 'Rule: R pr', 'Body: B', 'Check: Q', '+ a', '- b', 'Say: x :: y',
  ].join('\n');
  assert.deepEqual(parseDays(text, 't', 'mexican').map(d => d.title), ['Mx']);
  assert.deepEqual(parseDays(text, 't', 'puerto-rican').map(d => d.title), ['Pr']);
});

test('parseDays: tagged lines win for their course and are ignored by the other', () => {
  const text = [
    '# Day 1: T', 'Rule: Shared rule', 'Rule@puerto-rican: PR rule', 'Body: B', 'Example: a :: b', 'Example@puerto-rican: c :: d',
    'Check: Q', '+ a', '- b', 'Say: x :: y', 'Say@mexican: mx :: line',
  ].join('\n');
  const [mx] = parseDays(text, 't', 'mexican');
  const [pr] = parseDays(text, 't', 'puerto-rican');
  assert.equal(mx.rule, 'Shared rule');
  assert.equal(pr.rule, 'PR rule');
  assert.deepEqual(mx.examples.map(e => e.es), ['a']);
  assert.deepEqual(pr.examples.map(e => e.es), ['c']);
  assert.deepEqual(mx.say.map(e => e.es), ['mx']);
  assert.deepEqual(pr.say.map(e => e.es), ['x']);
});

test('parseDays refuses a tagged Check', () => {
  assert.throws(() => parseDays('# Day 1: T\nRule: R\nBody: B\nCheck@mexican: Q\n+ a\n- b', 't', 'mexican'), /tag the whole lesson/);
});

test('parseUnits reads an optional lesson count, and unitRanges lays units end to end', () => {
  const units = parseUnits('1 :: A :: home\n2 :: B :: home :: 6\n3 :: C :: work');
  assert.deepEqual(unitRanges(units).map(u => [u.firstDay, u.lastDay]), [[1, 5], [6, 11], [12, 16]]);
  assert.throws(() => parseUnits('1 :: A :: work\n2 :: B :: home'), /home units must come before/);
});

test('parsePractice reads typed and multiple-choice questions by lesson', () => {
  const map = parsePractice([
    '# comment', '## Lesson 3', 'Q: Say "hi"', 'A: Hola | Quiubo', 'MC: Pick', '+ yes', '- no', 'Why: because',
    '## Lesson 9', 'Q: Two', 'A: Dos',
  ].join('\n'));
  assert.deepEqual([...map.keys()], [3, 9]);
  const [qa, mc] = map.get(3);
  assert.deepEqual(qa, { id: 'p-3-1', kind: 'qa', q: 'Say "hi"', answers: ['Hola', 'Quiubo'] });
  assert.equal(mc.id, 'p-3-2');
  assert.equal(mc.answer, 0);
  assert.equal(mc.why, 'because');
});

test('parsePractice rejects a question with no answer', () => {
  assert.throws(() => parsePractice('## Lesson 1\nQ: Hm\nQ: Next\nA: x'), /no A: line/);
  assert.throws(() => parsePractice('## Lesson 1\nMC: Hm\n- a\n- b'), /no \+ option/);
});
