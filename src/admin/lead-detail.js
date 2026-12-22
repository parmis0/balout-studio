import { confirmButton } from './confirm-button.js';
import { el } from './el.js';
import { formatWhen, initial, STATUS_LABELS } from './format.js';
import { icon } from './icons.js';
import { play, rise } from './motion.js';
import { routeLink } from './route.js';

// The way of a request that goes well; the others end it.
const PATH = ['new', 'contacted', 'visit', 'contract'];
const ENDINGS = ['lost', 'spam'];

const HISTORY_LABELS = { message: 'پیام به مشتری در ' };

/**
 * `onChange(method, path, data)` calls the API below /admin/leads/<id>, shows the answer and returns
 * whether it worked.
 */
export function createLeadDetail({ onChange }) {
  const view = el('section', { class: 'detail', 'aria-label': 'جزئیات درخواست', tabindex: '-1' });
  // Notes that were not sent yet, so looking at another request does not lose them.
  const drafts = new Map();
  let shown = null;

  const backLink = () =>
    el('a', { class: 'back', href: routeLink({ lead: '' }) }, icon('back'), 'بازگشت به فهرست');

  function statusControl(lead) {
    const done = PATH.slice(0, Math.max(PATH.indexOf(lead.status), 0));
    const button = (status) =>
      el(
        'button',
        {
          type: 'button',
          class: done.includes(status) && 'is-done',
          'aria-pressed': String(status === lead.status),
          onClick: () => status !== lead.status && onChange('PATCH', '', { status }),
        },
        STATUS_LABELS[status],
      );
    return el(
      'div',
      { class: 'status-control', role: 'group', 'aria-label': 'وضعیت' },
      el('div', { class: 'path' }, PATH.map(button)),
      el('div', { class: 'endings' }, ENDINGS.map(button)),
    );
  }

  /** The line runs to the new stop, then the stop answers. */
  function showStep(from, to) {
    const stops = [...view.querySelectorAll('.path button')];
    const [start, end] = [Math.max(PATH.indexOf(from), 0), PATH.indexOf(to)];
    stops.slice(start, end + 1).forEach((stop, i) =>
      play(stop, [{ clipPath: 'inset(-8px -8px -8px 100%)' }, { clipPath: 'inset(-8px)' }], {
        delay: i * 160,
        duration: 260,
        fill: 'backwards',
      }),
    );
    play(
      view.querySelector('.status-control [aria-pressed="true"]'),
      [{ scale: 1 }, { scale: 1.14 }, { scale: 1 }],
      { delay: Math.max(end - start, 0) * 160 + 120 },
    );
  }

  function facts(lead) {
    const pairs = [
      ['tag', 'نوع کار', lead.projectType],
      ['pin', 'محل', lead.area],
      ['clock', 'زمان تماس', lead.preferredTime],
      ['text', 'توضیحات', lead.message],
      ['sum', 'برآورد سایت', lead.estimate],
    ];
    return el(
      'dl',
      { class: 'facts' },
      pairs
        .filter(([, , value]) => value)
        .map(([name, label, value]) =>
          el('div', {}, icon(name), el('dt', {}, label), el('dd', {}, value)),
        ),
    );
  }

  const historyItem = (event) =>
    el(
      'li',
      { class: `is-${event.kind}` },
      el(
        'p',
        {},
        event.kind === 'status'
          ? `وضعیت شد: ${STATUS_LABELS[event.text]}`
          : `${HISTORY_LABELS[event.kind] ?? ''}${event.text}`,
      ),
      el(
        'small',
        {},
        el('bdi', {}, event.author),
        `، ${formatWhen(event.createdAt, { withTime: true })}`,
        event.kind === 'note' &&
          confirmButton('حذف', () => onChange('DELETE', `/notes/${event.id}`)),
      ),
    );

  /** A text field with a button. What was typed is kept until it was sent. */
  function writeForm(lead, { path, label, placeholder, maxlength, button }) {
    const key = lead.id + path;
    const field = el('textarea', {
      'aria-label': label,
      placeholder,
      rows: '2',
      maxlength,
      required: true,
      value: drafts.get(key) ?? '',
      onInput: () => drafts.set(key, field.value),
    });
    const submit = el('button', { class: 'btn btn-dark sm', type: 'submit' }, button);

    async function handleSubmit(event) {
      event.preventDefault();
      const text = field.value.trim();
      if (!text || submit.disabled) return;
      submit.disabled = true;
      // The answer draws the form again, so the draft has to be gone before it arrives.
      drafts.delete(key);
      if (await onChange('POST', path, { text })) return;
      drafts.set(key, field.value);
      submit.disabled = false;
    }
    return el('form', { class: 'note-form', onSubmit: handleSubmit }, field, submit);
  }

  const noteForm = (lead) =>
    writeForm(lead, {
      path: '/notes',
      label: 'یادداشت تازه',
      placeholder: 'مثلاً: پنجشنبه ساعت ۱۰ بازدید',
      maxlength: '2000',
      button: 'ثبت یادداشت',
    });

  /** Writing through the bot; a messenger only allows it once the customer has opened the bot. */
  const messageSection = (lead) =>
    el(
      'section',
      { class: 'history' },
      el('h2', {}, 'پیام به مشتری'),
      lead.messengers.length
        ? writeForm(lead, {
            path: '/messages',
            label: 'پیام به مشتری',
            placeholder: 'مشتری این پیام را در ربات می‌گیرد',
            maxlength: '3000',
            button: `فرستادن در ${lead.messengers[0]}`,
          })
        : el(
            'p',
            { class: 'hint' },
            'این مشتری هنوز ربات را باز نکرده است. هر وقت باز کند، از همین‌جا می‌توانید به او پیام بدهید.',
          ),
    );

  return {
    view,

    show(lead) {
      const before = shown?.id === lead.id ? shown : null;
      shown = lead;
      view.replaceChildren(
        backLink(),
        el(
          'header',
          { class: `is-${lead.status}` },
          el('span', { class: 'avatar', 'aria-hidden': 'true' }, initial(lead.name)),
          el('h1', {}, lead.name),
          el(
            'p',
            { class: 'muted' },
            el('bdi', { class: 'code' }, lead.trackingCode),
            `، ${formatWhen(lead.createdAt, { withTime: true })}`,
          ),
          el(
            'p',
            { class: 'reach' },
            el(
              'a',
              { class: 'btn btn-gold', href: `tel:${lead.phone}`, dir: 'ltr' },
              icon('phone'),
              lead.phone,
            ),
            el('a', { class: 'btn btn-line', href: `sms:${lead.phone}` }, icon('message'), 'پیامک'),
          ),
        ),
        statusControl(lead),
        facts(lead),
        messageSection(lead),
        el(
          'section',
          { class: 'history' },
          el('h2', {}, 'یادداشت‌ها و سابقه'),
          noteForm(lead),
          el('ol', {}, [...lead.events].reverse().map(historyItem)),
        ),
      );
      if (!before) {
        [...view.children].forEach((part, i) => rise(part, i * 45));
        return;
      }
      if (lead.events.length > before.events.length) rise(view.querySelector('.history li'));
      if (lead.status !== before.status) showStep(before.status, lead.status);
    },

    /** Nothing is open. */
    clear() {
      shown = null;
      view.replaceChildren(
        el('p', { class: 'detail-empty' }, 'برای دیدن جزئیات، یک درخواست را از فهرست باز کنید.'),
      );
    },

    showError(text) {
      shown = null;
      view.replaceChildren(backLink(), el('p', { class: 'detail-empty', role: 'alert' }, text));
    },

    /** Until the first answer: the shape of what is coming. */
    showWaiting() {
      if (shown) return;
      view.replaceChildren(
        backLink(),
        el(
          'div',
          { class: 'waiting-page', 'aria-hidden': 'true' },
          Array.from({ length: 6 }, () => el('span', {})),
        ),
      );
    },

    setBusy: (isBusy) => view.setAttribute('aria-busy', String(isBusy)),
    focus: () => view.focus({ preventScroll: true }),
  };
}
