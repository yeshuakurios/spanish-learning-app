// Profile tab: who is signed in, the headline numbers, and sign out.
import { cardKind } from '../lib/items.js';
import { allDayRows, cards } from '../lib/store.js';
import { isComplete, streak } from '../lib/plan.js';
import { isMastered } from '../lib/srs.js';
import { ctx } from './context.js';
import { button, h } from './dom.js';
import { page } from './shell.js';

export function renderProfile() {
  const rows = allDayRows();
  const words = Object.values(cards()).filter(c => cardKind(c.id) === 'word');
  const done = ctx.course.days.filter(d => isComplete(rows[d.day])).length;
  const days = streak(rows, ctx.now(), ctx.offsetMin);
  const stat = (value, label) => h('div', { class: 'stat' }, h('div', { class: 'stat-value' }, value), h('div', { class: 'stat-label' }, label));
  return page('Profile',
    h('section', { class: 'card' },
      h('h2', {}, ctx.user.displayName),
      h('p', { class: 'muted' }, ctx.course.title),
    ),
    h('section', { class: 'stats-row' },
      stat(days ? `🔥 ${days}` : '0', 'day streak'),
      stat(`${done}/${ctx.course.totalDays}`, 'lessons done'),
      stat(String(words.length), 'words learned'),
      stat(String(words.filter(isMastered).length), 'mastered'),
    ),
    button('Sign out', () => ctx.signOut(), 'danger wide'),
  );
}
