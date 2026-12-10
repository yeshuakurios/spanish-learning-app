// Sign-in screen. Accounts are created by the owner with tools/create-user.mjs.
// Most accounts sign in with a name alone. If the account has a password, the password field
// appears after the first attempt.
import { ApiError, login } from '../lib/api.js';
import { ctx } from './context.js';
import { h } from './dom.js';
import { page } from './shell.js';

export function renderLogin() {
  const error = h('p', { class: 'error', role: 'alert', hidden: true });
  const hint = h('p', { class: 'muted small', hidden: true });
  const user = h('input', { id: 'username', name: 'username', autocomplete: 'username', autocapitalize: 'off', spellcheck: 'false', required: true });
  const pass = h('input', { id: 'password', name: 'password', type: 'password', autocomplete: 'current-password' });
  const passLabel = h('label', { for: 'password', hidden: true }, 'Password', pass);
  const submit = h('button', { class: 'btn btn-primary wide', type: 'submit' }, 'Sign in');
  let askedForPassword = false;

  const form = h('form', {
    class: 'card form',
    onsubmit: async e => {
      e.preventDefault();
      error.hidden = true;
      submit.disabled = true;
      submit.textContent = 'Signing in…';
      try {
        const res = await login(user.value.trim(), askedForPassword ? pass.value : undefined);
        if (res.passwordRequired) {
          askedForPassword = true;
          passLabel.hidden = false;
          pass.required = true;
          hint.textContent = 'This account has a password. Enter it to continue.';
          hint.hidden = false;
          pass.focus();
          return;
        }
        ctx.onSignedIn(res.user);
      } catch (err) {
        error.textContent = err instanceof ApiError
          ? err.message.replace(/^./, c => c.toUpperCase())
          : 'No connection. You need to be online to sign in the first time on this phone.';
        error.hidden = false;
        if (askedForPassword) pass.value = '';
      } finally {
        submit.disabled = false;
        submit.textContent = 'Sign in';
      }
    },
  },
    h('label', { for: 'username' }, 'Name', user),
    passLabel,
    hint,
    error,
    submit,
    h('p', { class: 'muted small' }, 'You stay signed in on this phone until you sign out.'),
  );

  return page('Sign in',
    h('section', { class: 'hero' },
      h('p', { class: 'lede' }, 'Ten new words and one grammar rule a day. About five minutes, colloquial Spanish from the first lesson.'),
    ),
    form,
  );
}
