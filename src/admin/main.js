import { callApi } from '../lib/api.js';
import { $ } from '../lib/dom.js';
import { el } from './el.js';
import { createPanel } from './panel.js';
import { createPasswordForm } from './password-form.js';
import { createRecovery } from './recovery.js';
import { createSignIn } from './sign-in.js';

const app = $('#app');
let panel = null;

function showSignIn() {
  panel?.stop();
  panel = null;
  document.title = 'ورود به پنل';
  const signIn = createSignIn({ onSignedIn: showPanel, onForgotten: showRecovery });
  app.replaceChildren(signIn.view);
  signIn.focus();
}

function showRecovery() {
  document.title = 'بازیابی ورود';
  const recovery = createRecovery({ onSignedIn: showPanel, onClose: showSignIn });
  app.replaceChildren(recovery.view);
  recovery.start();
}

/** For an account with a temporary password: nothing else opens before it is replaced. */
function showFirstPassword({ username }) {
  document.title = 'رمز تازه';
  const form = createPasswordForm({
    username,
    async onSubmit(passwords) {
      try {
        showPanel((await callApi('PUT', '/admin/password', passwords)).data);
      } catch (error) {
        if (error.code === 'signed_out') showSignIn();
        else throw error;
      }
    },
  });
  app.replaceChildren(
    el(
      'main',
      { class: 'sign-in' },
      el(
        'div',
        {},
        el('h1', {}, 'رمز خودتان را بگذارید'),
        el('p', {}, 'رمزی که به شما داده‌اند موقت است. از این به بعد فقط خودتان رمز را می‌دانید.'),
        form,
      ),
    ),
  );
  form.querySelector('input:not([hidden])').focus();
}

function showPanel({ username, mustChangePassword }) {
  if (mustChangePassword) {
    showFirstPassword({ username });
    return;
  }
  // Several calls may find out at once that the session has ended.
  panel = createPanel({ username, onSignedOut: () => panel && showSignIn() });
  app.replaceChildren(panel.view);
  panel.start();
}

async function start() {
  try {
    showPanel((await callApi('GET', '/admin/session')).data);
  } catch (error) {
    if (error.code === 'signed_out') {
      showSignIn();
      return;
    }
    app.replaceChildren(
      el(
        'main',
        { class: 'sign-in' },
        el(
          'div',
          {},
          el('p', { role: 'alert' }, error.message),
          el('button', { class: 'btn btn-gold', type: 'button', onClick: start }, 'تلاش دوباره'),
        ),
      ),
    );
  }
}

start();
