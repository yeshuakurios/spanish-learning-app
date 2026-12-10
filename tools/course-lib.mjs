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

const DAY_HEADER = /^# Day (\d+)(?: \[([a-z-]+)\])?:\s*(.+)$/;
const LINE_KEY = /^(Rule|Body|Example|Check|Say|Why)(?:@([a-z-]+))?:\s?(.*)$/;

/**
 * Parse hand-written lesson file(s) into day objects with grammar, check and homework.
 *
 * Shared lesson files serve both courses. Two tags let one file differ by course:
 *   "# Day 251 [mexican]: Title"  the whole lesson belongs to one course only;
 *   "Say@puerto-rican: ..."       the line is used by one course only. For a course, tagged
 *                                  Rule, Body and Why lines win over untagged ones, and tagged
 *                                  Example or Say lines replace the untagged list.
 * With no courseId every lesson and line is kept, as before.
 */
export function parseDays(text, source = 'days', courseId = null) {
  const days = [];
  let cur = null;
  let skipDay = false;
  let lastKey = null;
  let lastTagged = false;
  const fail = (n, msg) => { throw new Error(`${source}: day ${n}: ${msg}`); };
  const forCourse = tag => !tag || !courseId || tag === courseId;
  const finish = d => {
    if (!d) return;
    for (const key of ['examples', 'say']) {
      if (d.tagged[key].length) d[key] = d.tagged[key];
    }
    for (const key of ['rule', 'body', 'why']) {
      if (d.tagged[key] !== null) d[key] = d.tagged[key];
    }
    delete d.tagged;
  };
  for (const raw of text.split('\n')) {
    const line = raw.trimEnd();
    if (!line.trim()) continue;
    const hdr = line.match(DAY_HEADER);
    if (hdr) {
      finish(cur);
      skipDay = !forCourse(hdr[2]);
      cur = {
        day: Number(hdr[1]), title: hdr[3].trim(), rule: null, body: '', examples: [], check: null, say: [], why: '',
        tagged: { rule: null, body: null, why: null, examples: [], say: [] },
      };
      if (!skipDay) days.push(cur);
      lastKey = null;
      continue;
    }
    if (!cur) throw new Error(`${source}: content before first "# Day" header: ${line}`);
    if (skipDay) continue;
    const k = line.match(LINE_KEY);
    const option = /^[+-] /.test(line);
    if (!k && !option) {
      // continuation of the previous Body line
      if (lastKey === 'Body') {
        if (lastTagged === null) { /* skipped line */ }
        else if (lastTagged) cur.tagged.body += ' ' + line.trim();
        else cur.body += ' ' + line.trim();
      } else fail(cur.day, `unrecognised line: ${line}`);
      continue;
    }
    const key = k ? k[1] : line[0];
    const tag = k ? k[2] : undefined;
    const value = k ? k[3] : line.slice(2);
    lastKey = key;
    if (!forCourse(tag)) { lastTagged = null; continue; }
    const tagged = Boolean(tag && courseId);
    lastTagged = tagged;
    const pair = what => {
      const at = value.indexOf(' :: ');
      if (at < 1) fail(cur.day, `${what} needs " :: ": ${value}`);
      return { es: value.slice(0, at).trim(), en: value.slice(at + 4).trim() };
    };
    switch (key) {
      case 'Rule': if (tagged) cur.tagged.rule = value.trim(); else cur.rule = value.trim(); break;
      case 'Body': if (tagged) cur.tagged.body = value.trim(); else cur.body = value.trim(); break;
      case 'Why': if (tagged) cur.tagged.why = value.trim(); else cur.why = value.trim(); break;
      case 'Example': (tagged ? cur.tagged.examples : cur.examples).push(pair('Example')); break;
      case 'Say': (tagged ? cur.tagged.say : cur.say).push(pair('Say')); break;
      case 'Check':
        if (tag) fail(cur.day, 'Check cannot be tagged; tag the whole lesson instead');
        cur.check = { question: value.trim(), options: [], answer: null };
        break;
      case '+':
      case '-': {
        if (!cur.check) fail(cur.day, 'option before Check:');
        cur.check.options.push(value.trim());
        if (key === '+') {
          if (cur.check.answer !== null) fail(cur.day, 'more than one correct option');
          cur.check.answer = cur.check.options.length - 1;
        }
        break;
      }
      default: fail(cur.day, `unknown key ${key}`);
    }
  }
  finish(cur);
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
export function assembleCourse({ pool, days, colloquial, title, description, units = null, practice = null }) {
  validateDays(days);
  const ranges = units ? unitRanges(units) : null;
  if (ranges && days.length !== ranges.at(-1).lastDay) {
    throw new Error(`units cover ${ranges.at(-1).lastDay} lessons, the course has ${days.length}`);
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
    const unit = ranges ? ranges.find(u => d.day >= u.firstDay && d.day <= u.lastDay) : null;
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
      ...(practice?.get(d.day)?.length ? { practice: practice.get(d.day) } : {}),
    };
  });
  if (practice) {
    for (const day of practice.keys()) {
      if (day < 1 || day > out.length) throw new Error(`practice: lesson ${day} is not in the course`);
    }
  }
  const course = { title, description, wordsPerDay: WORDS_PER_DAY, totalDays: out.length, days: out };
  if (units) {
    course.parts = Object.entries(PART_TITLES).map(([id, t]) => ({ id, title: t }));
    course.units = ranges.map(u => ({ number: u.number, title: u.title, part: u.part, firstDay: u.firstDay, lastDay: u.lastDay }));
  }
  return course;
}


/**
 * Units file: "number :: title :: part" per line, numbered 1.., home units before work units.
 * A unit has LESSONS_PER_UNIT lessons unless a fourth field gives its count: "56 :: Review :: home :: 6".
 */
export function parseUnits(text) {
  const units = [];
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const bits = line.split(' :: ').map(x => x.trim());
    if (bits.length !== 3 && bits.length !== 4) throw new Error(`units line needs "number :: title :: part [:: lessons]": ${line}`);
    const [num, title, part, count = String(LESSONS_PER_UNIT)] = bits;
    if (!(part in PART_TITLES)) throw new Error(`unknown part "${part}": ${line}`);
    const lessons = Number(count);
    if (!Number.isInteger(lessons) || lessons < 1) throw new Error(`unit ${num} needs a whole number of lessons: ${line}`);
    units.push({ number: Number(num), title, part, lessons });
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

/** First and last lesson of each unit, in order. */
export function unitRanges(units) {
  let next = 1;
  return units.map(u => {
    const lessons = u.lessons ?? LESSONS_PER_UNIT;
    const range = { ...u, lessons, firstDay: next, lastDay: next + lessons - 1 };
    next += lessons;
    return range;
  });
}

const lessonsIn = (units, part) => units.filter(u => u.part === part).reduce((n, u) => n + (u.lessons ?? LESSONS_PER_UNIT), 0);

/** The words the course teaches, in lesson order: the home words the home units need, then the work words. */
export function courseSequence({ home, work }, units) {
  const homeNeed = lessonsIn(units, 'home') * WORDS_PER_DAY;
  const workNeed = lessonsIn(units, 'work') * WORDS_PER_DAY;
  if (home.length < homeNeed) throw new Error(`home words: ${home.length}, need ${homeNeed}`);
  if (work.length < workNeed) throw new Error(`work words: ${work.length}, need ${workNeed}`);
  return [...home.slice(0, homeNeed), ...work.slice(0, workNeed)];
}

/**
 * Practice questions (content/courses/<id>/practice.md), filed under "## Lesson N":
 *   Q: prompt            A: answer | accepted alternative      (typed answer)
 *   MC: prompt           + right option, - wrong option         (multiple choice)
 * An optional "Why:" line follows either. Returns Map(lesson -> items); item ids are
 * "p-<lesson>-<n>", so add new items at the end of a lesson to keep learners' review history.
 */
export function parsePractice(text, source = 'practice') {
  const map = new Map();
  let day = null;
  let item = null;
  const fail = msg => { throw new Error(`${source}: lesson ${day}: ${msg}`); };
  const close = () => {
    if (!item) return;
    if (item.kind === 'qa' && !item.answers.length) fail(`"${item.q}" has no A: line`);
    if (item.kind === 'mc') {
      if (item.options.length < 2) fail(`"${item.q}" needs at least two options`);
      if (item.answer === null) fail(`"${item.q}" has no + option`);
    }
    item = null;
  };
  const add = it => {
    close();
    if (day === null) throw new Error(`${source}: question before the first "## Lesson N"`);
    const list = map.get(day);
    item = { id: `p-${day}-${list.length + 1}`, ...it };
    list.push(item);
  };
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('# ')) continue;
    const head = line.match(/^## Lesson (\d+)$/);
    if (head) {
      close();
      day = Number(head[1]);
      if (map.has(day)) throw new Error(`${source}: lesson ${day} appears twice`);
      map.set(day, []);
      continue;
    }
    if (line.startsWith('Q: ')) add({ kind: 'qa', q: line.slice(3).trim(), answers: [] });
    else if (line.startsWith('MC: ')) add({ kind: 'mc', q: line.slice(4).trim(), options: [], answer: null });
    else if (line.startsWith('A: ')) {
      if (item?.kind !== 'qa') fail(`A: without Q: ${line}`);
      item.answers.push(...line.slice(3).split(' | ').map(a => a.trim()).filter(Boolean));
    } else if (/^[+-] /.test(line)) {
      if (item?.kind !== 'mc') fail(`option without MC: ${line}`);
      item.options.push(line.slice(2).trim());
      if (line[0] === '+') {
        if (item.answer !== null) fail(`"${item.q}" has two + options`);
        item.answer = item.options.length - 1;
      }
    } else if (line.startsWith('Why: ')) {
      if (!item) fail(`Why: without a question: ${line}`);
      item.why = line.slice(5).trim();
    } else fail(`unrecognised line: ${line}`);
  }
  close();
  return map;
}
