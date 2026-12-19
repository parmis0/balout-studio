import { el } from './el.js';

const field = (label, autocomplete) => {
  const input = el('input', { type: 'password', autocomplete, dir: 'ltr', required: true });
  return { input, view: el('label', {}, label, input) };
};

/** Form for a new password. `onSubmit({ currentPassword, newPassword })` may throw an error to show. */
export function createPasswordForm({ username, onSubmit }) {
  const current = field('رمز فعلی', 'current-password');
  const fresh = field('رمز تازه', 'new-password');
  const repeated = field('تکرار رمز تازه', 'new-password');
  const note = el('p', { class: 'form-error', role: 'alert' });
  const submit = el('button', { class: 'btn btn-gold', type: 'submit' }, 'عوض کردن رمز');

  async function handleSubmit(event) {
    event.preventDefault();
    if (fresh.input.value !== repeated.input.value) {
      note.textContent = 'رمز تازه و تکرارش یکی نیستند.';
      repeated.input.select();
      return;
    }
    note.textContent = '';
    submit.disabled = true;
    try {
      await onSubmit({ currentPassword: current.input.value, newPassword: fresh.input.value });
    } catch (error) {
      note.textContent = error.message;
      const isNew = error.details?.[0]?.field === 'newPassword';
      (isNew ? fresh : current).input.select();
    } finally {
      submit.disabled = false;
    }
  }

  return el(
    'form',
    { class: 'password-form', onSubmit: handleSubmit },
    // Tells password managers which account this is.
    el('input', { autocomplete: 'username', value: username, hidden: true, readonly: true }),
    current.view,
    fresh.view,
    el('small', { class: 'hint' }, 'دست‌کم ۱۲ حرف. چند کلمهٔ بی‌ربط کنار هم بهترین رمز است.'),
    repeated.view,
    note,
    submit,
  );
}
