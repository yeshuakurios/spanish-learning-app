// Learn tab: the lesson path. Every lesson is a node, grouped by unit. Finished lessons open
// their recap, the current lesson opens its card (start, test out), later lessons are locked.
import { allDayRows, cards, dayRow } from '../lib/store.js';
import { currentDay, isComplete } from '../lib/plan.js';
import { dueCards } from '../lib/srs.js';
import { ctx, partTitle } from './context.js';
import { button, h } from './dom.js';
import { page } from './shell.js';

// Sideways nudge (in rem) for each node, so the path winds like a snake.
const WIGGLE = [0, 2.2, 3.4, 2.2, 0, -2.2, -3.4, -2.2];

export function renderToday() {
  const rows = allDayRows();
  const dayNum = currentDay(ctx.course.days, rows);
  const dueCount = dueCards(cards(), ctx.now()).length;

  const nodes = [];
  let currentNode = null;
  for (const unit of ctx.course.units) {
    const days = ctx.course.days.filter(d => d.unit === unit.number);
    const doneCount = days.filter(d => isComplete(rows[d.day])).length;
    const locked = dayNum !== null && days[0].day > dayNum;
    nodes.push(h('div', { class: `unit-banner ${unit.part === 'work' ? 'work' : ''} ${locked ? 'locked' : ''}`, role: 'heading', 'aria-level': '2' },
      h('p', { class: 'unit-kicker' }, `Unit ${unit.number} · ${partTitle(unit.part)}`),
      h('p', { class: 'unit-name' }, unit.title),
      h('p', { class: 'unit-count' }, `${doneCount} of ${days.length} lessons`),
    ));
    days.forEach((d, i) => {
      const node = pathNode(d, i, rows, dayNum, dueCount);
      if (d.day === dayNum) currentNode = node;
      nodes.push(...node.items);
    });
  }

  const view = page('Learn',
    dayNum === null ? h('section', { class: 'card center' },
      h('h2', {}, 'Course complete'),
      h('p', { class: 'muted' }, 'You have finished every lesson in this course. Keep the reviews going.'),
      dueCount ? button(`Review ${dueCount} due`, () => ctx.go('#/review')) : null,
    ) : null,
    h('div', { class: 'path' }, nodes),
  );
  // mount() scrolls to the top after this returns, so centre the current lesson on the next tick.
  if (currentNode) setTimeout(() => currentNode.anchor.scrollIntoView({ block: 'center' }), 0);
  return view;
}

function pathNode(d, i, rows, dayNum, dueCount) {
  const done = isComplete(rows[d.day]);
  const current = d.day === dayNum;
  const state = done ? 'done' : current ? 'current' : 'locked';
  const label = `Lesson ${d.day}: ${d.title} (${state === 'done' ? 'finished' : state === 'current' ? 'next up' : 'locked'})`;
  const row = dayRow(d.day);
  const offset = WIGGLE[i % WIGGLE.length];
  const glyph = done ? '✓' : '★';
  const tag = done ? 'a' : 'button';
  const attrs = {
    class: `node ${state} ${d.part === 'work' ? 'work' : ''}`,
    'aria-label': label,
    title: label,
    style: current ? `--pct:${Math.min(row.wordsDone, 10) * 10}` : undefined,
  };
  if (done) attrs.href = `#/day/${d.day}`;
  else {
    attrs.type = 'button';
    attrs['aria-disabled'] = current ? undefined : 'true';
    if (current) attrs['aria-expanded'] = 'true';
  }
  const el = h(tag, attrs, glyph);
  const wrap = h('div', { class: `node-wrap ${state}`, style: `transform:translateX(${offset}rem)` },
    current ? h('span', { class: 'start-bubble' }, row.wordsDone ? 'CONTINUE' : 'START') : null,
    el,
  );
  if (current) el.addEventListener('click', () => ctx.go(`#/session/${d.day}`));
  const items = [wrap];
  if (current) items.push(lessonCard(d, row, dueCount));
  return { items, anchor: wrap };
}

/** The open card under the current node: what's in the lesson, start, and the unit test-out. */
function lessonCard(day, row, dueCount) {
  const started = row.wordsDone + row.grammarDone + row.sayDone > 0;
  return h('section', { class: `card lesson-card ${day.part === 'work' ? 'work' : ''}` },
    h('p', { class: 'eyebrow' }, `Unit ${day.unit} · ${partTitle(day.part)} · Lesson ${day.day} of ${ctx.course.totalDays}`),
    h('h2', {}, day.title),
    h('p', { class: 'muted small' }, `${ctx.course.units[day.unit - 1].title} · about 5 minutes`),
    h('ol', { class: 'steps' },
      h('li', {}, dueCount ? `Warm-up: up to 5 of ${dueCount} due reviews` : 'Warm-up: nothing due'),
      h('li', { class: row.wordsDone >= 10 ? 'done' : '' }, `Ten new words (${Math.min(row.wordsDone, 10)}/10)`),
      h('li', { class: row.grammarDone ? 'done' : '' }, `Grammar: ${day.grammar.title}`),
      h('li', { class: row.sayDone ? 'done' : '' }, 'Say one line out loud at home tonight'),
    ),
    button(started ? 'Continue the lesson' : 'Start the lesson', () => ctx.go(`#/session/${day.day}`), 'primary wide'),
    button(`Already know Unit ${day.unit}? Test out`, () => ctx.go(`#/test/${day.unit}`), 'secondary wide'),
  );
}
