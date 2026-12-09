// Sign-in screen. Accounts are created by the owner with tools/create-user.mjs.
import { ApiError, login } from '../lib/api.js';
import { ctx } from './context.js';
import { h } from './dom.js';
import { page } from './shell.js';

export function renderLogin() {
  const error = h('p', { class: 'error', role: 'alert', hidden: true });
  const user = h('input', { id: 'username', name: 'username', autocomplete: 'username', autocapitalize: 'off', spellcheck: 'false', required: true });
  const pass = h('input', { id: 'password', name: 'password', type: 'password', autocomplete: 'current-password', required: true });
  const submit = h('button', { class: 'btn btn-primary wide', type: 'submit' }, 'Sign in');

  const form = h('form', {
    class: 'card form',
    onsubmit: async e => {
      e.preventDefault();
      error.hidden = true;
      submit.disabled = true;
      submit.textContent = 'Signing in…';
      try {
        const { user: signed } = await login(user.value.trim(), pass.value);
        ctx.onSignedIn(signed);
      } catch (err) {
        error.textContent = err instanceof ApiError
          ? err.message.replace(/^./, c => c.toUpperCase())
          : 'No connection. You need to be online to sign in the first time on this phone.';
        error.hidden = false;
        pass.value = '';
      } finally {
        submit.disabled = false;
        submit.textContent = 'Sign in';
      }
    },
  },
    h('label', { for: 'username' }, 'Username', user),
    h('label', { for: 'password' }, 'Password', pass),
    error,
    submit,
    h('p', { class: 'muted small' }, 'You stay signed in on this phone until you sign out.'),
  );

  return page('Sign in',
    h('section', { class: 'hero' },
      h('p', { class: 'lede' }, 'Ten new words and one grammar rule a day. About five minutes, colloquial Mexican Spanish from the first lesson.'),
    ),
    form,
  );
}
