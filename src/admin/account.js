import { formatNumber } from '../../shared/format.js';
import { el } from './el.js';
import { formatWhen } from './format.js';
import { icon } from './icons.js';
import { createPasswordForm } from './password-form.js';

/** Own password, other devices and the people who may open the panel. */
export function createAccountPage({ call, showAlert, username, onSignedOut }) {
  const status = el('p', { class: 'account-status', role: 'status' });
  const passwordPlace = el('div');
  const devices = el('div');
  const people = el('ul', { class: 'people' });

  function drawPasswordForm() {
    passwordPlace.replaceChildren(
      createPasswordForm({
        username,
        async onSubmit(passwords) {
          await call('PUT', '/password', passwords);
          drawPasswordForm();
          status.textContent = 'رمز عوض شد و دستگاه‌های دیگر از پنل خارج شدند.';
          load();
        },
      }),
    );
  }

  async function signOutOthers() {
    try {
      await call('DELETE', '/sessions/others');
      await load();
    } catch (error) {
      showAlert(error.message);
    }
  }

  function drawDevices(others) {
    devices.replaceChildren(
      el(
        'p',
        {},
        others
          ? `روی ${formatNumber(others)} دستگاه یا مرورگر دیگر هم وارد پنل هستید.`
          : 'فقط روی همین دستگاه وارد پنل هستید.',
      ),
      ...(others
        ? [
            el(
              'button',
              { type: 'button', class: 'btn btn-line', onClick: signOutOthers },
              'خروج از دستگاه‌های دیگر',
            ),
          ]
        : []),
    );
  }

  /** Asks for the password before an account is removed. */
  function removalForm(person, close) {
    const password = el('input', {
      type: 'password',
      autocomplete: 'current-password',
      dir: 'ltr',
      required: true,
    });
    const note = el('p', { class: 'form-error', role: 'alert' });
    const submit = el('button', { type: 'submit', class: 'btn btn-danger' }, 'حذف حساب');

    async function handleSubmit(event) {
      event.preventDefault();
      submit.disabled = true;
      note.textContent = '';
      try {
        await call('POST', `/accounts/${person.id}/removal`, { currentPassword: password.value });
        if (person.isYou) onSignedOut();
        else await load();
      } catch (error) {
        note.textContent = error.message;
        submit.disabled = false;
        password.select();
      }
    }

    const form = el(
      'form',
      { class: 'password-form', onSubmit: handleSubmit },
      el(
        'p',
        {},
        person.isYou
          ? 'حساب خودتان حذف می‌شود و همین حالا از پنل بیرون می‌روید.'
          : 'این شخص دیگر نمی‌تواند وارد پنل شود. یادداشت‌هایش می‌مانند.',
      ),
      el('label', {}, 'رمز خودتان', password),
      note,
      el(
        'p',
        { class: 'form-actions' },
        submit,
        el('button', { type: 'button', class: 'link', onClick: close }, 'انصراف'),
      ),
    );
    return { form, focus: () => password.focus() };
  }

  function personRow(person, isOnly) {
    const place = el('div');
    const open = el(
      'button',
      {
        type: 'button',
        class: 'link',
        onClick() {
          const close = () => {
            place.replaceChildren();
            open.hidden = false;
            open.focus();
          };
          const { form, focus } = removalForm(person, close);
          place.replaceChildren(form);
          open.hidden = true;
          focus();
        },
      },
      'حذف',
    );
    const about = person.mustChangePassword
      ? 'هنوز رمز خودش را نگذاشته است'
      : `از ${formatWhen(person.createdAt)}`;
    return el(
      'li',
      {},
      el(
        'div',
        { class: 'person' },
        el('span', { class: 'avatar', 'aria-hidden': 'true' }, person.username[0]),
        el('bdi', {}, person.username),
        el('span', { class: 'muted' }, person.isYou ? `شما، ${about}` : about),
        !isOnly && open,
      ),
      place,
    );
  }

  async function load() {
    try {
      const { data, meta } = await call('GET', '/accounts');
      drawDevices(meta.otherSessions);
      people.replaceChildren(...data.map((person) => personRow(person, data.length === 1)));
    } catch (error) {
      showAlert(error.message);
    }
  }

  return {
    view: el(
      'main',
      { class: 'account' },
      el('header', { class: 'page-head' }, el('h1', {}, 'حساب'), status),
      el('section', {}, el('h2', {}, icon('lock'), 'رمز عبور'), passwordPlace),
      el('section', {}, el('h2', {}, icon('device'), 'دستگاه‌ها'), devices),
      el(
        'section',
        {},
        el('h2', {}, icon('people'), 'چه کسانی وارد پنل می‌شوند'),
        people,
        el(
          'p',
          { class: 'hint' },
          'برای امنیت بیشتر، حساب تازه فقط روی خود سرور و با دستور ',
          el('bdi', {}, 'npm run admin:create'),
          ' ساخته می‌شود. راه رمز فراموش‌شده در صفحهٔ ورود است.',
        ),
      ),
    ),

    show() {
      status.textContent = '';
      drawPasswordForm();
      load();
    },
  };
}
