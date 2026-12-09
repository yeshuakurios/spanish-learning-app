// Page chrome: header, navigation and the status line shown when offline.
import { ctx } from './context.js';
import { button, h } from './dom.js';

function navLink(href, label) {
  const current = location.hash.startsWith(href.slice(1));
  return h('a', { href, class: 'nav-link', 'aria-current': current ? 'page' : undefined }, label);
}

function header(title) {
  const signedIn = Boolean(ctx.user);
  return h('header', { class: 'top' },
    h('div', { class: 'brand' },
      h('span', { class: 'flag', 'aria-hidden': 'true' }, '🇲🇽'),
      h('div', {},
        h('div', { class: 'brand-title' }, title),
        h('div', { class: 'brand-sub' }, signedIn ? `Signed in as ${ctx.user.displayName}` : 'Ten words and one rule a day'),
      ),
    ),
    signedIn ? h('nav', { class: 'nav', 'aria-label': 'Main' },
      navLink('#/today', 'Today'),
      navLink('#/review', 'Review'),
      navLink('#/progress', 'Progress'),
      button('Sign out', () => ctx.signOut(), 'ghost', { class: 'btn btn-ghost nav-out' }),
    ) : null,
  );
}

export function page(title, ...children) {
  return h('main', { class: 'page' },
    header(title),
    ctx.syncError ? h('p', { class: 'notice', role: 'status' }, ctx.syncError) : null,
    ...children,
  );
}
