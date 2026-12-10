// Page chrome. Tab pages get a top bar (streak, words, due reviews) and a bottom tab bar.
// Lessons, reviews and tests are "focus" pages: a close button, no tab bar, answers pinned to the bottom.
import { cardKind } from '../lib/items.js';
import { allDayRows, cards } from '../lib/store.js';
import { streak } from '../lib/plan.js';
import { dueCards } from '../lib/srs.js';
import { ctx } from './context.js';
import { h } from './dom.js';

const FOCUS_ROUTES = ['session', 'review', 'test'];
const routeName = () => location.hash.replace(/^#\/?/, '').split('/')[0] || 'today';

const flag = () => (ctx.user?.course === 'puerto-rican' ? '🇵🇷' : '🇲🇽');

function tab(href, icon, label, badge) {
  const current = routeName() === href.slice(2) || (href === '#/today' && ['', 'day', 'today'].includes(routeName()));
  return h('a', { href, class: 'tab', 'aria-current': current ? 'page' : undefined },
    h('span', { class: 'tab-icon', 'aria-hidden': 'true' }, icon),
    label,
    badge ? h('span', { class: 'badge', 'aria-label': `${badge} due` }, String(badge > 99 ? '99+' : badge)) : null,
  );
}

function tabBar() {
  const due = dueCards(cards(), ctx.now()).length;
  return h('nav', { class: 'tabbar', 'aria-label': 'Main' },
    h('div', { class: 'tabbar-inner' },
      tab('#/today', '🏠', 'Learn'),
      tab('#/review', '🔁', 'Review', due),
      tab('#/progress', '🏆', 'Progress'),
      tab('#/profile', '👤', 'Profile'),
    ),
  );
}

function topBar(title) {
  const rows = allDayRows();
  const days = streak(rows, ctx.now(), ctx.offsetMin);
  const words = Object.values(cards()).filter(c => cardKind(c.id) === 'word').length;
  return h('header', { class: 'stats-bar' },
    h('div', { class: 'top' },
      h('div', { class: 'row' }, h('span', { class: 'flag-sm', 'aria-hidden': 'true' }, flag()), h('h1', { class: 'top-title' }, title)),
      h('div', { class: 'chip-row' },
        h('span', { class: `chip fire${days ? '' : ' quiet'}`, title: 'Day streak' }, `🔥 ${days}`),
        h('span', { class: 'chip words', title: 'Words learned' }, `📚 ${words}`),
      ),
    ),
  );
}

function focusTop(title) {
  return h('header', { class: 'focus-top' },
    h('a', { href: '#/today', class: 'close', 'aria-label': 'Close and go back to the lesson path' }, '✕'),
    h('h1', { class: 'top-sub' }, title),
  );
}

export function page(title, ...children) {
  const signedIn = Boolean(ctx.user);
  const focus = signedIn && FOCUS_ROUTES.includes(routeName());
  const notice = ctx.syncError ? h('p', { class: 'notice', role: 'status' }, ctx.syncError) : null;
  if (!signedIn) {
    return h('main', { class: 'page plain' },
      h('header', { class: 'brand' },
        h('span', { class: 'flag', 'aria-hidden': 'true' }, '🌎'),
        h('div', { class: 'brand-title' }, 'Spanish at Home'),
      ),
      notice,
      ...children,
    );
  }
  if (focus) return h('main', { class: 'page focus' }, focusTop(title), notice, ...children);
  return h('main', { class: 'page' }, topBar(title), notice, ...children, tabBar());
}
