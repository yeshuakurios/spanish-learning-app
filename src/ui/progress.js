// Progress overview (every day as a tile) and read-only recaps of finished days.
import { cardKind } from '../lib/items.js';
import { allDayRows, cards, dayRow } from '../lib/store.js';
import { currentDay, isComplete, streak } from '../lib/plan.js';
import { isMastered } from '../lib/srs.js';
import { ctx, partTitle } from './context.js';
import { button, h, progressBar, speakButton } from './dom.js';
import { page } from './shell.js';

export function renderProgress() {
  const rows = allDayRows();
  const all = Object.values(cards()).filter(c => cardKind(c.id) === 'word');
  const done = ctx.course.days.filter(d => isComplete(rows[d.day])).length;
  const today = currentDay(ctx.course.days, rows);
  const days = streak(rows, ctx.now(), ctx.offsetMin);

  return page('Progress',
    h('section', { class: 'stats-row' },
      stat(`${done}/${ctx.course.totalDays}`, 'lessons done'),
      stat(String(all.length), 'words learned'),
      stat(String(all.filter(isMastered).length), 'mastered'),
      stat(days ? `🔥 ${days}` : '0', 'day streak'),
    ),
    progressBar(done, ctx.course.totalDays),
    ctx.course.units.map(unit => h('section', { class: 'card' },
      h('h3', {}, `Unit ${unit.number} · ${partTitle(unit.part)}`),
      h('p', { class: 'muted small' }, unit.title),
      h('div', { class: 'grid', role: 'list' }, ctx.course.days.filter(d => d.unit === unit.number).map(d => {
        const status = isComplete(rows[d.day]) ? 'done' : d.day === today ? 'today' : dayRow(d.day).wordsDone ? 'started' : 'todo';
        const label = `Lesson ${d.day}: ${d.title} (${status}${rows[d.day]?.testedOut ? ', tested out' : ''})`;
        return h('a', {
          class: `tile ${status}`,
          role: 'listitem',
          href: status === 'done' ? `#/day/${d.day}` : status === 'todo' ? undefined : '#/today',
          'aria-label': label,
          title: label,
          'aria-disabled': status === 'todo' ? 'true' : undefined,
        }, String(d.day));
      })),
    )),
    h('p', { class: 'muted small' }, 'Tap a finished lesson to see it again. Lessons unlock one at a time.'),
  );
}

export function renderRecap(dayNum) {
  const day = ctx.dayIndex.get(dayNum);
  if (!day) {
    ctx.go('#/progress');
    return page('Progress', h('p', {}, 'Not in the course.'));
  }
  return page(`Lesson ${day.day}: ${day.title}`,
    h('section', { class: 'card' },
      h('h2', {}, day.grammar.title),
      h('p', { class: 'body' }, day.grammar.body),
      day.grammar.examples.length ? h('ul', { class: 'examples' }, day.grammar.examples.map(ex => h('li', {},
        h('span', { class: 'es' }, ex.es), h('span', { class: 'en' }, ` — ${ex.en}`), speakButton(ex.es, '🔊')))) : null,
    ),
    h('section', { class: 'card' },
      h('h3', {}, 'Words'),
      h('ul', { class: 'word-list' }, day.words.map(w => h('li', {},
        h('span', { class: 'es' }, w.colloquial ? w.colloquial.split(',')[0] : w.es),
        w.colloquial ? h('span', { class: 'std' }, ` (${w.es})`) : null,
        h('span', { class: 'en' }, ` — ${w.en}`),
        speakButton(w.colloquial ? w.colloquial.split(',')[0] : w.es, '🔊'),
      ))),
    ),
    h('section', { class: 'card' },
      h('h3', {}, 'Say it at home'),
      h('p', { class: 'say-line' }, day.say[0].es),
      h('p', { class: 'muted' }, day.say[0].en),
      speakButton(day.say[0].es, '🔊 Hear it'),
    ),
    button('Back to progress', () => ctx.go('#/progress'), 'ghost'),
  );
}

function stat(value, label) {
  return h('div', { class: 'stat' }, h('div', { class: 'stat-value' }, value), h('div', { class: 'stat-label' }, label));
}
