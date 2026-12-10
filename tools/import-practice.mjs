// One-off importer: copies the practice questions (Q/A and multiple choice) from
// the education repo's Mexican Spanish course into content/courses/mexican/practice.md,
// filed under the lesson that teaches each topic. Spoken homework cards (🗣️) are
// skipped because the lesson's "Say it" step already covers speaking.
//
//   node tools/import-practice.mjs ../education/courses/mexican-spanish.md
//
// Re-running overwrites practice.md, so hand edits belong in the education
// course or after the import.
import { readFileSync, writeFileSync } from 'node:fs';

// Education section heading -> the lesson in this course that teaches it.
const SECTION_DAY = {
  'Pronunciation and stress': 2,
  'Greetings and daily check-ins': 1,
  'Present tense: regular verbs': 8,
  'Ser vs estar in real use': 11,
  'Core irregular verbs': 15,
  'Numbers, time and the family schedule': 22,
  'Questions and basics': 18,
  'Gustar and shared tastes': 20,
  'Articles, gender and adjectives': 6,
  'Mexican slang and affectionate fillers': 94,
  'Family, kids and home': 12,
  'Cooking and eating together': 13,
  'Present progressive and near future': 24,
  'Preterite: what happened today': 26,
  'Imperfect: the background of the story': 29,
  'Present perfect': 32,
  'Por vs para': 34,
  'Reflexive verbs and commands': 54,
  'Comparisons': 59,
  'The subjunctive: talking about wishes, doubts and feelings': 63,
  'Terms of endearment and everyday affection': 230,
  'Talking about feelings and giving emotional support': 201,
  'Apologizing and making up': 107,
  'Compliments and keeping the spark': 194,
  'Texting shorthand with your wife': 99,
  'Time, days and routine': 132,
  'The household routine: morning and evening': 45,
  'Household objects and chores': 232,
  'Family structure and ages': 48,
  'School logistics and homework': 105,
  'Discipline, affection and everyday instructions to kids': 56,
  'The concept of making and changing plans': 266,
  'Calendar vocabulary and frequency': 91,
  'The "let\'s" command — deciding things together': 58,
  'Disagreeing calmly and resolving it': 225,
  'Future tense': 36,
  'Imperfect subjunctive and si-clauses': 75,
  'Reported speech: telling your spouse what someone else said': 76,
  'Telling a real story: combining tenses under pressure': 261,
};

// Unit 10 is about study habits, not Spanish: no practice cards from it.
const SKIP = new Set([
  'The daily rhythm: homework first, cards second',
  'Building a real listening diet together',
  'Checkpoints that matter to your actual life',
]);

const [source] = process.argv.slice(2);
if (!source) throw new Error('usage: node tools/import-practice.mjs <path to mexican-spanish.md>');
const lines = readFileSync(source, 'utf8').split('\n');

const byDay = new Map();
let section = null;
let unitOne = true;
let item = null;
const unmapped = new Set();

function flush() {
  if (!item) return;
  const day = SECTION_DAY[section];
  if (SKIP.has(section)) { item = null; return; }
  if (day === undefined) unmapped.add(section);
  else {
    if (!byDay.has(day)) byDay.set(day, []);
    byDay.get(day).push(item);
  }
  item = null;
}

for (const raw of lines) {
  const line = raw.trimEnd();
  if (/^## Unit 2\b/.test(line)) unitOne = false;
  if (/^##+ /.test(line)) { flush(); section = line.replace(/^##+ /, '').trim(); continue; }
  if (unitOne) continue;
  if (line.startsWith('Q: ')) {
    flush();
    if (line.includes('🗣️')) { item = null; continue; }
    item = [line];
  } else if (line.startsWith('MC: ')) {
    flush();
    item = [line];
  } else if (item && /^(A: |\+ |- )/.test(line)) {
    item.push(line);
  } else if (item && line.startsWith('Why: ')) {
    item.push(line);
  } else {
    flush();
  }
}
flush();
if (unmapped.size) throw new Error(`no lesson for: ${[...unmapped].join('; ')}`);

const out = [
  '# Practice questions for the Mexican course, imported from the education app',
  '# by tools/import-practice.mjs. Each "## Lesson N" block becomes spaced-repetition',
  '# practice cards that start after that lesson. Q/A answers list accepted',
  '# alternatives with " | "; MC marks the right option with + and wrong ones with -.',
  '',
];
for (const day of [...byDay.keys()].sort((a, b) => a - b)) {
  out.push(`## Lesson ${day}`);
  for (const it of byDay.get(day)) out.push(...it, '');
}
writeFileSync(new URL('../content/courses/mexican/practice.md', import.meta.url), out.join('\n'));
const count = [...byDay.values()].reduce((n, l) => n + l.length, 0);
console.log(`wrote ${count} practice items across ${byDay.size} lessons`);
