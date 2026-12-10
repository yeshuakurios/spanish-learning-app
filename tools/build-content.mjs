// Builds one course file per course into src/generated/courses/<id>.json.
//
// Shared inputs:  content/source/mexican-spanish.md and mexican-spanish-vocab.md (the 2,910-word pool),
//                 content/source/word-order.tsv and units.txt (the order and the unit plan, shared by both courses).
// Per course:     content/courses/<id>/colloquial.txt (the local word forms)
//                 content/courses/<id>/days/*.md      (the hand-written day lessons)
// Run with: npm run content
import { readFileSync, readdirSync, writeFileSync, mkdirSync, rmSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assembleCourse, buildPool, courseSequence, extractTerms, parseColloquial, parseDays, parseUnits, splitOrder } from './course-lib.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = p => readFileSync(join(root, p), 'utf8');

// Keep these ids in step with tools/create-user.mjs (--course) and the Worker's default course.
export const COURSES = {
  mexican: {
    title: 'Mexican Spanish at Home',
    description: 'Ten new words and one grammar rule a day, about five minutes. Colloquial Mexican Spanish first, so you sound like family, not a textbook.',
  },
  'puerto-rican': {
    title: 'Puerto Rican Spanish at Home',
    description: 'Ten new words and one grammar rule a day, about five minutes. Puerto Rican Spanish first: pana, guagua, chévere, and the way family really talks.',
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
  const dayFiles = readdirSync(join(root, base, 'days')).filter(f => f.endsWith('.md')).sort((a, b) => parseInt(a, 10) - parseInt(b, 10));
  const days = parseDays(dayFiles.map(f => read(join(base, 'days', f))).join('\n'), base);

  const course = assembleCourse({ pool: sequence, days, colloquial, units, ...meta });
  const file = join(outDir, `${id}.json`);
  writeFileSync(file, JSON.stringify(course, null, 1) + '\n');
  console.log(`${id}: ${course.totalDays} days, ${course.totalDays * course.wordsPerDay} words used of ${pool.length} in the pool, ${dayFiles.length} day file(s)`);
}
