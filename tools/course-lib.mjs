// Pure functions that turn the source course files into the day-by-day plan.
// Imported by tools/build-content.mjs and by tests/.

export const WORDS_PER_DAY = 10;
export const LESSONS_PER_UNIT = 5;
export const PART_TITLES = { home: 'At home', work: 'At work' };

/** Lowercase, strip accents and punctuation, collapse spaces: the stable key for a word. */
export function wordId(es) {
  return es
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    .replace(/[^a-zñ0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const ARTICLE = /^(el|la|los|las|un|una|unos|unas)-/;

/** The word id without a leading article: "el-tomate" -> "tomate". */
export function stripArticle(id) {
  return id.replace(ARTICLE, '');
}

/** Strip the explanation in parentheses from a headword: "amigo (informal)" -> "amigo". */
export function headword(es) {
  return es.replace(/\s*\(.*?\)\s*/g, ' ').trim();
}

/**
 * Pull `Term :: Definition` pairs out of a course file. Only lines after the
 * first `## Unit 2` heading count (Unit 1 defines grammar terms such as
 * "Dialect :: ..." that are not words to learn).
 */
export function extractTerms(markdown, { skipUnitOne = false } = {}) {
  const terms = [];
  let started = !skipUnitOne;
  for (const raw of markdown.split('\n')) {
    const line = raw.trimEnd();
    if (/^## /.test(line)) {
      if (skipUnitOne && /^## Unit 2\b/.test(line)) started = true;
      continue;
    }
    if (!started) continue;
    if (/^(Q|A|MC|Why|SEQ|BUILD|SORT|\+|-|=|\d+\.)[:. ]/.test(line)) continue;
    const at = line.indexOf(' :: ');
    if (at < 1) continue;
    const es = line.slice(0, at).trim();
    const en = line.slice(at + 4).trim();
    if (!es || !en || es.length > 60) continue;
    terms.push({ es, en });
  }
  return terms;
}

/** Merge term lists in order, keeping the first occurrence of each word id. */
export function buildPool(...lists) {
  const seen = new Set();
  const pool = [];
  for (const list of lists) {
    for (const t of list) {
      const id = wordId(headword(t.es));
      if (!id || seen.has(id)) continue;
      seen.add(id);
      pool.push({ id, es: headword(t.es), en: t.en });
    }
  }
  return pool;
}

/** Colloquial overrides: `standard :: colloquial alternatives | optional note`. */
export function parseColloquial(text) {
  const map = new Map();
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const at = line.indexOf(' :: ');
    if (at < 1) throw new Error(`colloquial line needs " :: ": ${line}`);
    const standard = wordId(line.slice(0, at));
    const rest = line.slice(at + 4);
    const [forms, note = ''] = rest.split('|').map(s => s.trim());
    map.set(standard, { colloquial: forms, note });
    // "el tomate / jitomate" must also match the plain headword "tomate"
    if (ARTICLE.test(standard)) map.set(stripArticle(standard), { colloquial: forms, note });
  }
  return map;
}

const DAY_HEADER = /^# Day (\d+):\s*(.+)$/;

/** Parse the hand-written day file(s) into day objects with grammar, checks and homework. */
export function parseDays(text, source = 'days') {
  const days = [];
  let cur = null;
  let lastKey = null;
  const fail = (n, msg) => { throw new Error(`${source}: day ${n}: ${msg}`); };
  for (const raw of text.split('\n')) {
    const line = raw.trimEnd();
    if (!line.trim()) continue;
    const h = line.match(DAY_HEADER);
    if (h) {
      cur = { day: Number(h[1]), title: h[2].trim(), rule: null, body: '', examples: [], check: null, say: [], why: '' };
      days.push(cur);
      lastKey = null;
      continue;
    }
    if (!cur) throw new Error(`${source}: content before first "# Day" header: ${line}`);
    const k = line.match(/^(Rule|Body|Example|Check|\+|-|Say|Why):\s?(.*)$/);
    if (!k && line.startsWith('+ ') === false && line.startsWith('- ') === false) {
      // continuation of the previous Body line
      if (lastKey === 'Body') cur.body += ' ' + line.trim();
      else fail(cur.day, `unrecognised line: ${line}`);
      continue;
    }
    const [, key, value] = k ?? [null, line[0], line.slice(2)];
    lastKey = key;
    switch (key) {
      case 'Rule': cur.rule = value.trim(); break;
      case 'Body': cur.body = value.trim(); break;
      case 'Example': {
        const at = value.indexOf(' :: ');
        if (at < 1) fail(cur.day, `Example needs " :: ": ${value}`);
        cur.examples.push({ es: value.slice(0, at).trim(), en: value.slice(at + 4).trim() });
        break;
      }
      case 'Check': cur.check = { question: value.trim(), options: [], answer: null }; break;
      case '+':
      case '-': {
        if (!cur.check) fail(cur.day, 'option before Check:');
        const opt = value.trim();
        cur.check.options.push(opt);
        if (key === '+') {
          if (cur.check.answer !== null) fail(cur.day, 'more than one correct option');
          cur.check.answer = cur.check.options.length - 1;
        }
        break;
      }
      case 'Say': {
        const at = value.indexOf(' :: ');
        if (at < 1) fail(cur.day, `Say needs " :: ": ${value}`);
        cur.say.push({ es: value.slice(0, at).trim(), en: value.slice(at + 4).trim() });
        break;
      }
      case 'Why': cur.why = value.trim(); break;
      default: fail(cur.day, `unknown key ${key}`);
    }
  }
  return days;
}

/** Throws if the day list is not a contiguous 1..N plan with every required part present. */
export function validateDays(days) {
  days.forEach((d, i) => {
    const fail = msg => { throw new Error(`day ${d.day}: ${msg}`); };
    if (d.day !== i + 1) fail(`expected day ${i + 1} next, found ${d.day}`);
    if (!d.title) fail('missing title');
    if (!d.rule) fail('missing Rule (every day needs a grammar rule)');
    if (!d.body) fail('missing Body');
    if (!d.check) fail('missing Check');
    if (d.check.options.length < 2 || d.check.options.length > 4) fail('Check needs 2-4 options');
    if (d.check.answer === null) fail('Check has no correct (+) option');
    if (new Set(d.check.options).size !== d.check.options.length) fail('duplicate Check options');
    if (d.say.length < 1) fail('missing Say (the homework line)');
  });
}

/**
 * Assemble the course: day N gets pool words [(N-1)*10 .. N*10), with colloquial
 * overrides applied. Days beyond the authored grammar are not emitted.
 */
export function assembleCourse({ pool, days, colloquial, title, description, units = null }) {
  validateDays(days);
  if (units && days.length !== units.length * LESSONS_PER_UNIT) {
    throw new Error(`units cover ${units.length * LESSONS_PER_UNIT} lessons, the course has ${days.length}`);
  }
  const needed = days.length * WORDS_PER_DAY;
  if (pool.length < needed) throw new Error(`pool has ${pool.length} words, need ${needed}`);
  const out = days.map((d, i) => {
    const words = pool.slice(i * WORDS_PER_DAY, (i + 1) * WORDS_PER_DAY).map(w => {
      const c = colloquial.get(w.id) ?? colloquial.get(stripArticle(w.id));
      return {
        id: w.id,
        es: w.es,
        en: w.en,
        ...(c ? { colloquial: c.colloquial, note: c.note } : {}),
      };
    });
    const unit = units ? units[Math.floor((d.day - 1) / LESSONS_PER_UNIT)] : null;
    return {
      day: d.day,
      ...(unit ? { unit: unit.number, part: unit.part } : {}),
      title: d.title,
      words,
      grammar: {
        title: d.rule,
        body: d.body,
        examples: d.examples,
        check: d.check,
      },
      say: d.say,
      why: d.why,
    };
  });
  const course = { title, description, wordsPerDay: WORDS_PER_DAY, totalDays: out.length, days: out };
  if (units) {
    course.parts = Object.entries(PART_TITLES).map(([id, t]) => ({ id, title: t }));
    course.units = units.map((u, i) => ({
      number: u.number,
      title: u.title,
      part: u.part,
      firstDay: i * LESSONS_PER_UNIT + 1,
      lastDay: (i + 1) * LESSONS_PER_UNIT,
    }));
  }
  return course;
}


/**
 * Units file: "number :: title :: part" per line, numbered 1.., home units before work units.
 * Every unit has LESSONS_PER_UNIT lessons, so the lesson count follows from the unit count.
 */
export function parseUnits(text) {
  const units = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const bits = line.split(' :: ').map(x => x.trim());
    if (bits.length !== 3) throw new Error(`units line needs "number :: title :: part": ${line}`);
    const [num, title, part] = bits;
    if (!(part in PART_TITLES)) throw new Error(`unknown part "${part}": ${line}`);
    units.push({ number: Number(num), title, part });
  }
  units.forEach((u, i) => {
    if (u.number !== i + 1) throw new Error(`unit ${u.number} should be ${i + 1}`);
  });
  const firstWork = units.findIndex(u => u.part === 'work');
  if (firstWork >= 0 && units.slice(firstWork).some(u => u.part !== 'work')) {
    throw new Error('home units must come before work units');
  }
  return units;
}

/**
 * Split the word order (content/source/word-order.tsv) into its home and work lists, in order.
 * The file must list every pool word exactly once.
 */
export function splitOrder(pool, orderTsv) {
  const byId = new Map(pool.map(w => [w.id, w]));
  const seen = new Set();
  const lists = { home: [], work: [] };
  for (const line of orderTsv.split('\n')) {
    if (!line || line.startsWith('#')) continue;
    const [, id, set] = line.split('\t');
    if (seen.has(id)) throw new Error(`word-order: duplicate id ${id}`);
    seen.add(id);
    const w = byId.get(id);
    if (!w) throw new Error(`word-order: unknown id ${id}`);
    if (!(set in lists)) throw new Error(`word-order: set must be home or work, got "${set}" for ${id}`);
    lists[set].push(w);
  }
  if (seen.size !== pool.length) throw new Error(`word-order: lists ${seen.size} words, pool has ${pool.length}`);
  return lists;
}

/** The words the course teaches, in lesson order: the home words the home units need, then the work words. */
export function courseSequence({ home, work }, units) {
  const homeNeed = units.filter(u => u.part === 'home').length * LESSONS_PER_UNIT * WORDS_PER_DAY;
  const workNeed = units.filter(u => u.part === 'work').length * LESSONS_PER_UNIT * WORDS_PER_DAY;
  if (home.length < homeNeed) throw new Error(`home words: ${home.length}, need ${homeNeed}`);
  if (work.length < workNeed) throw new Error(`work words: ${work.length}, need ${workNeed}`);
  return [...home.slice(0, homeNeed), ...work.slice(0, workNeed)];
}
