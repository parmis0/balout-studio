import { SITE } from '../content.js';
import { callApi } from '../lib/api.js';
import { el } from './el.js';
import { play } from './motion.js';

export function createSignIn({ onSignedIn, onForgotten }) {
  const note = el('p', { class: 'form-error', role: 'alert' });
  const username = el('input', {
    name: 'username',
    autocomplete: 'username',
    autocapitalize: 'none',
    spellcheck: 'false',
    dir: 'ltr',
    required: true,
  });
  const password = el('input', {
    name: 'password',
    type: 'password',
    autocomplete: 'current-password',
    dir: 'ltr',
    required: true,
  });
  const submit = el('button', { class: 'btn btn-gold', type: 'submit' }, 'ورود');

  async function handleSubmit(event) {
    event.preventDefault();
    submit.disabled = true;
    note.textContent = '';
    try {
      const { data } = await callApi('POST', '/admin/session', {
        username: username.value,
        password: password.value,
      });
      onSignedIn(data);
    } catch (error) {
      note.textContent = error.message;
      submit.disabled = false;
      password.select();
      play(
        view,
        [0, -8, 7, -5, 3, 0].map((x) => ({ transform: `translateX(${x}px)` })),
        { duration: 380, easing: 'ease-out' },
      );
    }
  }

  const view = el(
    'main',
    { class: 'sign-in' },
    el(
      'form',
      { onSubmit: handleSubmit },
      el('h1', {}, `پنل ${SITE.brand}`),
      el('label', {}, 'نام کاربری', username),
      el('label', {}, 'رمز عبور', password),
      note,
      submit,
      el(
        'button',
        { type: 'button', class: 'link', onClick: onForgotten },
        'نام کاربری یا رمز را فراموش کرده‌ام',
      ),
    ),
  );
  return { view, focus: () => username.focus() };
}
