// Home screen: today's lesson, the words, the rule and tonight's line to say at home.
import { cardKind } from '../lib/items.js';
import { allDayRows, cards, dayRow } from '../lib/store.js';
import { currentDay, streak } from '../lib/plan.js';
import { dueCards, isMastered } from '../lib/srs.js';
import { ctx, partTitle } from './context.js';
import { button, h, progressBar, speakButton } from './dom.js';
import { page } from './shell.js';

export function renderToday() {
  const rows = allDayRows();
  const now = ctx.now();
  const dayNum = currentDay(ctx.course.days, rows);
  const dueCount = dueCards(cards(), now).length;
  const days = streak(rows, now, ctx.offsetMin);
  const wordCards = Object.values(cards()).filter(c => cardKind(c.id) === 'word');
  const learned = wordCards.length;

  if (dayNum === null) {
    return page('Today',
      h('section', { class: 'card center' },
        h('h2', {}, 'Course complete'),
        h('p', { class: 'muted' }, 'You have finished every lesson in this course. Keep the reviews going.'),
        dueCount ? button(`Review ${dueCount} due`, () => ctx.go('#/review')) : null,
      ),
    );
  }

  const day = ctx.dayIndex.get(dayNum);
  const row = dayRow(dayNum);
  const started = row.wordsDone + row.grammarDone + row.sayDone > 0;

  return page('Today',
    h('section', { class: 'card today' },
      h('p', { class: 'eyebrow' }, `Unit ${day.unit} · ${partTitle(day.part)} · Lesson ${dayNum} of ${ctx.course.totalDays}`),
      h('p', { class: 'muted small' }, `${ctx.course.units[day.unit - 1].title} · about 5 minutes`),
      h('h2', {}, day.title),
      progressBar(row.wordsDone, 10),
      h('ol', { class: 'steps' },
        h('li', { class: '' }, dueCount ? `Warm-up: up to 5 of ${dueCount} due reviews` : 'Warm-up: nothing due'),
        h('li', { class: row.wordsDone >= 10 ? 'done' : '' }, `Ten new words (${Math.min(row.wordsDone, 10)}/10)`),
        h('li', { class: row.grammarDone ? 'done' : '' }, `Grammar: ${day.grammar.title}`),
        h('li', { class: row.sayDone ? 'done' : '' }, 'Say one line out loud at home tonight'),
      ),
      button(started ? 'Continue the lesson' : 'Start the lesson', () => ctx.go(`#/session/${dayNum}`), 'primary wide'),
      button(`Already know Unit ${day.unit}? Test out`, () => ctx.go(`#/test/${day.unit}`), 'secondary wide'),
    ),
    h('section', { class: 'card' },
      h('h3', {}, 'Say it tonight'),
      h('p', { class: 'say-line' }, day.say[0].es),
      h('p', { class: 'muted' }, day.say[0].en),
      speakButton(day.say[0].es),
    ),
    h('section', { class: 'card' },
      h('div', { class: 'row between' },
        h('h3', {}, 'Today’s words'),
        h('span', { class: 'muted small' }, 'Colloquial first'),
      ),
      h('ul', { class: 'word-list' }, day.words.map(w => h('li', {},
        h('span', { class: 'es' }, w.colloquial ? w.colloquial.split(',')[0] : w.es),
        w.colloquial ? h('span', { class: 'std' }, ` (${w.es})`) : null,
        h('span', { class: 'en' }, ` — ${w.en}`),
      ))),
    ),
    h('section', { class: 'stats-row' },
      stat(days ? `🔥 ${days}` : '0', 'day streak'),
      stat(String(learned), 'words learned'),
      stat(String(wordCards.filter(isMastered).length), 'mastered'),
    ),
    dueCount ? h('p', { class: 'notice' }, `${dueCount} review${dueCount === 1 ? '' : 's'} due (words, rules and practice). `,
      h('a', { href: '#/review' }, 'Review now')) : null,
    h('p', { class: 'muted small' }, `Lesson ${dayNum} rule: ${day.grammar.title}.`),
  );
}

function stat(value, label) {
  return h('div', { class: 'stat' }, h('div', { class: 'stat-value' }, value), h('div', { class: 'stat-label' }, label));
}
