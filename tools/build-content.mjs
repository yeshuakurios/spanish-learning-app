// Builds one course file per course into src/generated/courses/<id>.json.
//
// Shared inputs:  content/source/mexican-spanish.md and mexican-spanish-vocab.md (the 2,910-word pool),
//                 content/source/word-order.tsv and units.txt (the order and the unit plan, shared by both courses).
// Per course:     content/courses/<id>/colloquial.txt (the local word forms)
//                 content/courses/<id>/days/*.md      (lessons written for one course)
//                 content/courses/<id>/practice.md    (optional extra practice questions, by lesson)
// Shared:         content/source/days/*.md            (lessons for both courses, with course tags where they differ)
// Run with: npm run content
import { readFileSync, readdirSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assembleCourse, buildPool, courseSequence, extractTerms, parseColloquial, parseDays, parsePractice, parseUnits, splitOrder } from './course-lib.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = p => readFileSync(join(root, p), 'utf8');

// Keep these ids in step with tools/create-user.mjs (--course) and the Worker's default course.
export const COURSES = {
  mexican: {
    title: 'Mexican Spanish: Home, then Work',
    description: 'Ten new words and one grammar rule a lesson, most common words first: 281 lessons at home, then 10 at work. Colloquial Mexican Spanish, so you sound like family, not a textbook.',
  },
  'puerto-rican': {
    title: 'Puerto Rican Spanish: Home, then Work',
    description: 'Ten new words and one grammar rule a lesson, most common words first: 281 lessons at home, then 10 at work. Puerto Rican Spanish: pana, guagua, chévere, and the way family really talks.',
  },
};

// Home words and work words, each most to least frequent (tools/rank-pool.mjs). The course teaches the
// home words its home units need, then the work words its work units need.
const pool = buildPool(
  extractTerms(read('content/source/mexican-spanish.md'), { skipUnitOne: true }),
  extractTerms(read('content/source/mexican-spanish-vocab.md')),
);
const units = parseUnits(read('content/source/units.txt'));
const sequence = courseSequence(splitOrder(pool, read('content/source/word-order.tsv')), units);

const outDir = join(root, 'src/generated/courses');
rmSync(join(root, 'src/generated'), { recursive: true, force: true });
mkdirSync(outDir, { recursive: true });

for (const [id, meta] of Object.entries(COURSES)) {
  const base = join('content/courses', id);
  if (!existsSync(join(root, base))) throw new Error(`missing content folder: ${base}`);
  const colloquial = parseColloquial(read(join(base, 'colloquial.txt')));
  // Lessons come from the course's own files and from the shared files in content/source/days/
  // (see parseDays for the course tags). A lesson number may be defined only once per course.
  const days = [];
  for (const dir of [join(base, 'days'), 'content/source/days']) {
    if (!existsSync(join(root, dir))) continue;
    const files = readdirSync(join(root, dir)).filter(f => f.endsWith('.md'));
    for (const f of files) days.push(...parseDays(read(join(dir, f)), join(dir, f), id));
  }
  days.sort((a, b) => a.day - b.day);
  days.forEach((d, i) => {
    if (i && d.day === days[i - 1].day) throw new Error(`${id}: lesson ${d.day} is defined twice`);
  });

  const practiceFile = join(base, 'practice.md');
  const practice = existsSync(join(root, practiceFile)) ? parsePractice(read(practiceFile), practiceFile) : null;

  const course = assembleCourse({ pool: sequence, days, colloquial, units, practice, ...meta });
  const file = join(outDir, `${id}.json`);
  writeFileSync(file, JSON.stringify(course, null, 1) + '\n');
  const practiceCount = course.days.reduce((n, d) => n + (d.practice?.length ?? 0), 0);
  console.log(`${id}: ${course.totalDays} lessons in ${course.units.length} units, ${course.totalDays * course.wordsPerDay} of ${pool.length} pool words, ${practiceCount} practice questions`);
}
