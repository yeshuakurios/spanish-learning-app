// Orders the 2,910-word pool for the course: home vocabulary from most to least frequent,
// then work vocabulary from most to least frequent. Writes content/source/word-order.tsv,
// which tools/build-content.mjs reads. Run it only when the pool or the frequency data changes.
//
//   node tools/rank-pool.mjs path/to/es_full.txt
//
// The frequency file is the FrequencyWords list for Spanish (hermitdave/FrequencyWords, 2018, from
// OpenSubtitles): one "word count" pair per line, most frequent first. It is not committed, because
// it is 14 MB. The file is a subtitle corpus, so it is the closest available proxy for everyday speech,
// not a count of what is said at home.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildPool, extractTerms, headword, stripArticle, wordId } from './course-lib.mjs';

// Sets are keyed by word id without its article, so "el trabajo" matches "trabajo".
const key = text => stripArticle(wordId(text));

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const read = p => readFileSync(join(root, p), 'utf8');

// Work vocabulary: whole subsections of the vocabulary file that are about jobs and offices.
const WORK_SECTIONS = new Set([
  'Work and errands',
  'Office and school supplies',
  'Work and office vocabulary extras',
  'Professions and jobs',
]);
// Items inside those sections that are everyday life, not work.
const NOT_WORK = new Set([
  'mandado', 'hacer mandados', 'recado', 'lista', 'banco', 'tienda', 'supermercado', 'mercado',
  'farmacia', 'gasolinera', 'correo', 'paquete', 'entrega', 'tarea', 'descanso', 'vacaciones',
  'fin de mes', 'pagar', 'deber dinero', 'ahorrar', 'gastar', 'prestar', 'pedir prestado',
  'tijeras', 'regla (medida)',
].map(key));
// Work words that sit in other sections.
const WORK_EXTRA = new Set([
  'correo electrónico', 'imprimir', 'archivo', 'formulario', 'llenar', 'tramitar', 'trámite',
  'firma', 'computadora portátil',
].map(key));
// English glosses that mark work even outside those sections.
const WORK_GLOSS = /\b(office|boss|employee|employer|company|business|meeting|manager|salary|career|colleague|contract|project|shift|interview|promotion|retire|hire|job|profession)\b/i;
const NOT_WORK_GLOSS = /\b(homework|errand|to-do|rent|bill|family)\b/i;

const sectionOf = new Map();
{
  const lines = read('content/source/mexican-spanish-vocab.md').split('\n');
  let section = '';
  for (const line of lines) {
    if (/^### /.test(line)) section = line.slice(4).trim();
    else if (/^## /.test(line)) section = '';
    else if (line.includes(' :: ')) {
      const es = headword(line.slice(0, line.indexOf(' :: ')).trim());
      if (!sectionOf.has(es)) sectionOf.set(es, section);
    }
  }
}

const pool = buildPool(
  extractTerms(read('content/source/mexican-spanish.md'), { skipUnitOne: true }),
  extractTerms(read('content/source/mexican-spanish-vocab.md')),
);

const freqPath = process.argv[2];
if (!freqPath) throw new Error('usage: node tools/rank-pool.mjs <FrequencyWords es_full.txt>');
const rank = new Map();
readFileSync(freqPath, 'utf8').split('\n').forEach((line, i) => {
  const word = line.split(' ')[0];
  if (word && !rank.has(word)) rank.set(word, i + 1);
});

const strip = s => s.normalize('NFD').replace(/[̀-ͯ]/g, '');
const stripped = new Map();
for (const [word, r] of rank) if (!stripped.has(strip(word))) stripped.set(strip(word), r);
const oneRank = token => rank.get(token) ?? stripped.get(strip(token)) ?? null;

/** A phrase is only as common as its rarest word. */
function phraseRank(text) {
  const tokens = text.toLowerCase().split(/\s+/).map(t => t.replace(/[^\p{L}]/gu, '')).filter(Boolean);
  let worst = 0;
  for (const t of tokens) {
    const r = oneRank(t);
    if (r == null) return null;
    worst = Math.max(worst, r);
  }
  return tokens.length ? worst : null;
}

/** Verbs: the corpus counts conjugated forms, not infinitives, so use the commonest of the infinitive and the 1st and 3rd person singular. */
function verbRank(es, en) {
  const base = phraseRank(es);
  if (!/^to /.test(en) || !/^[\p{L}]+(ar|er|ir)$/u.test(es) || es.length < 4) return base;
  const stem = es.slice(0, -2);
  const third = es.endsWith('ar') ? stem + 'a' : stem + 'e';
  const first = stem + 'o';
  const candidates = [base, oneRank(third), oneRank(first)].filter(r => r != null);
  return Math.min(...candidates);
}

function isWork(w) {
  const section = sectionOf.get(w.es) ?? '';
  const id = key(w.es);
  if (WORK_EXTRA.has(id)) return true;
  if (NOT_WORK.has(id)) return false;
  if (WORK_SECTIONS.has(section)) return true;
  return WORK_GLOSS.test(w.en) && !NOT_WORK_GLOSS.test(w.en);
}

const rows = pool.map((w, index) => ({
  id: w.id,
  set: isWork(w) ? 'work' : 'home',
  rank: verbRank(w.es, w.en) ?? Number.MAX_SAFE_INTEGER,
  es: w.es,
  en: w.en,
  index,
}));

const byFrequency = (a, b) => a.rank - b.rank || a.index - b.index;
const ordered = [
  ...rows.filter(r => r.set === 'home').sort(byFrequency),
  ...rows.filter(r => r.set === 'work').sort(byFrequency),
];

const header = '# Word order for the course. Generated by tools/rank-pool.mjs from the FrequencyWords\n' +
  '# Spanish list. Columns: position, word id, set (home or work), frequency rank (1 = most frequent),\n' +
  '# Spanish, English. Home words come first, most to least frequent; then work words, most to least frequent.\n';
const lines = ordered.map((r, i) => [i + 1, r.id, r.set, r.rank === Number.MAX_SAFE_INTEGER ? '' : r.rank, r.es, r.en].join('\t'));
writeFileSync(join(root, 'content/source/word-order.tsv'), header + lines.join('\n') + '\n');

const home = ordered.filter(r => r.set === 'home').length;
console.log(`pool ${pool.length}: home ${home}, work ${ordered.length - home}`);
console.log(`first 1000: ${ordered.slice(0, 1000).filter(r => r.set === 'work').length} work words`);
