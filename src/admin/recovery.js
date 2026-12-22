import { callApi } from '../lib/api.js';
import { el } from './el.js';

const field = (label, props) => {
  const input = el('input', { dir: 'ltr', required: true, ...props });
  return { input, view: el('label', {}, label, input) };
};
const code = (text) => el('bdi', { class: 'code', dir: 'ltr' }, text);

/** For a forgotten name or password: first the key from the server, then a new password. */
export function createRecovery({ onSignedIn, onClose }) {
  const key = field('کلید بازیابی', { type: 'password', autocomplete: 'off', maxlength: 200 });
  const place = el('div');

  function form({ intro, fields, button, onSend }) {
    const note = el('p', { class: 'form-error', role: 'alert' });
    const submit = el('button', { class: 'btn btn-gold', type: 'submit' }, button);
    async function handleSubmit(event) {
      event.preventDefault();
      submit.disabled = true;
      note.textContent = '';
      try {
        await onSend();
      } catch (error) {
        note.textContent = error.message;
        submit.disabled = false;
      }
    }
    place.replaceChildren(
      el(
        'form',
        { onSubmit: handleSubmit },
        el('h1', {}, 'بازیابی ورود'),
        intro,
        fields,
        note,
        submit,
        el('button', { type: 'button', class: 'link', onClick: onClose }, 'برگشت به صفحهٔ ورود'),
      ),
    );
  }

  function askKey() {
    form({
      intro: el(
        'ol',
        { class: 'recovery-steps' },
        el('li', {}, 'یک کلید تصادفی با دست‌کم ۳۲ حرف بسازید.'),
        el(
          'li',
          {},
          'در تنظیمات هاست سایت، بخش Environment Variables، آن را با نام ',
          code('ADMIN_RECOVERY_KEY'),
          ' ذخیره و سایت را دوباره منتشر کنید.',
        ),
        el('li', {}, 'همان کلید را این‌جا وارد کنید. هر کلید فقط یک بار کار می‌کند.'),
      ),
      fields: [key.view],
      button: 'ادامه',
      async onSend() {
        const { data } = await callApi('POST', '/admin/recovery', { key: key.input.value.trim() });
        askPassword(data.usernames);
      },
    });
    key.input.focus();
  }

  function askPassword(usernames) {
    const name = usernames.length
      ? {
          input: el(
            'select',
            { autocomplete: 'username', dir: 'ltr' },
            usernames.map((username) => el('option', { value: username }, username)),
          ),
        }
      : { input: el('input', { autocomplete: 'username', dir: 'ltr', required: true }) };
    const fresh = field('رمز تازه', { type: 'password', autocomplete: 'new-password' });
    const repeated = field('تکرار رمز تازه', { type: 'password', autocomplete: 'new-password' });
    form({
      intro: el(
        'p',
        { class: 'hint' },
        'کلید درست بود. رمز تازه دست‌کم ۱۲ حرف باشد؛ چند کلمهٔ بی‌ربط کنار هم بهترین رمز است.',
      ),
      fields: [el('label', {}, 'نام کاربری', name.input), fresh.view, repeated.view],
      button: 'گذاشتن رمز و ورود',
      async onSend() {
        if (fresh.input.value !== repeated.input.value) {
          throw new Error('رمز تازه و تکرارش یکی نیستند.');
        }
        const { data } = await callApi('PUT', '/admin/recovery', {
          key: key.input.value.trim(),
          username: name.input.value,
          newPassword: fresh.input.value,
        });
        onSignedIn(data);
      },
    });
    fresh.input.focus();
  }

  return { view: el('main', { class: 'sign-in' }, place), start: askKey };
}
