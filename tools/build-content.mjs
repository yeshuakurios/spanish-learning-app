// Builds src/generated/course.json from content/source/*.md, content/source/colloquial.txt
// and the hand-written day files in content/days/*.md.
// Run with: npm run content
import { readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assembleCourse, buildPool, extractTerms, parseColloquial, parseDays } from './course-lib.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = p => readFileSync(join(root, p), 'utf8');

const mexican = read('content/source/mexican-spanish.md');
const vocab = read('content/source/mexican-spanish-vocab.md');
const pool = buildPool(
  extractTerms(mexican, { skipUnitOne: true }),
  extractTerms(vocab),
);
const colloquial = parseColloquial(read('content/source/colloquial.txt'));

const dayFiles = readdirSync(join(root, 'content/days')).filter(f => f.endsWith('.md')).sort();
const days = parseDays(dayFiles.map(f => read(join('content/days', f))).join('\n'), 'content/days');

const course = assembleCourse({
  pool,
  days,
  colloquial,
  title: 'Mexican Spanish at Home',
  description: 'Ten new words and one grammar rule a day, about five minutes. Colloquial Mexican Spanish first, so you sound like family, not a textbook.',
});

const outDir = join(root, 'src/generated');
mkdirSync(outDir, { recursive: true });
writeFileSync(join(outDir, 'course.json'), JSON.stringify(course, null, 1) + '\n');
console.log(`course: ${course.totalDays} days, ${course.totalDays * course.wordsPerDay} words used of ${pool.length} in the pool, ${dayFiles.length} day file(s)`);
