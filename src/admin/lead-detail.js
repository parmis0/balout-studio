import { SITE } from '../content.js';
import { confirmButton } from './confirm-button.js';
import { el } from './el.js';
import { formatWhen, STATUS_LABELS } from './format.js';
import { routeLink } from './route.js';

// The way of a request that goes well; the others end it.
const PATH = ['new', 'contacted', 'visit', 'contract'];
const ENDINGS = ['lost', 'spam'];

const whatsappTo = ({ phone, name }) =>
  `https://wa.me/98${phone.slice(1)}?text=${encodeURIComponent(
    `سلام ${name} عزیز، از ${SITE.brand} پیام می‌دهم.`,
  )}`;

/**
 * `onChange(method, path, data)` calls the API below /admin/leads/<id>, shows the answer and returns
 * whether it worked.
 */
export function createLeadDetail({ onChange }) {
  const view = el('section', { class: 'detail', 'aria-label': 'جزئیات درخواست', tabindex: '-1' });
  // Notes that were not sent yet, so looking at another request does not lose them.
  const drafts = new Map();

  const backLink = () =>
    el('a', { class: 'back', href: routeLink({ lead: '' }) }, 'بازگشت به فهرست');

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

  function facts(lead) {
    const pairs = [
      ['نوع کار', lead.projectType],
      ['محل', lead.area],
      ['زمان تماس', lead.preferredTime],
      ['توضیحات', lead.message],
      ['برآورد سایت', lead.estimate],
    ];
    return el(
      'dl',
      { class: 'facts' },
      pairs
        .filter(([, value]) => value)
        .map(([label, value]) => el('div', {}, el('dt', {}, label), el('dd', {}, value))),
    );
  }

  const historyItem = (event) =>
    el(
      'li',
      { class: `is-${event.kind}` },
      el('p', {}, event.kind === 'status' ? `وضعیت شد: ${STATUS_LABELS[event.text]}` : event.text),
      el(
        'small',
        {},
        el('bdi', {}, event.author),
        `، ${formatWhen(event.createdAt, { withTime: true })}`,
        event.kind === 'note' &&
          confirmButton('حذف', () => onChange('DELETE', `/notes/${event.id}`)),
      ),
    );

  function noteForm(lead) {
    const field = el('textarea', {
      'aria-label': 'یادداشت تازه',
      placeholder: 'مثلاً: پنجشنبه ساعت ۱۰ بازدید',
      rows: '2',
      maxlength: '2000',
      required: true,
      value: drafts.get(lead.id) ?? '',
      onInput: () => drafts.set(lead.id, field.value),
    });
    const submit = el('button', { class: 'btn btn-dark sm', type: 'submit' }, 'ثبت یادداشت');

    async function handleSubmit(event) {
      event.preventDefault();
      const text = field.value.trim();
      if (!text || submit.disabled) return;
      submit.disabled = true;
      // The answer draws the form again, so the draft has to be gone before it arrives.
      drafts.delete(lead.id);
      if (await onChange('POST', '/notes', { text })) return;
      drafts.set(lead.id, field.value);
      submit.disabled = false;
    }
    return el('form', { class: 'note-form', onSubmit: handleSubmit }, field, submit);
  }

  return {
    view,

    show(lead) {
      view.replaceChildren(
        backLink(),
        el(
          'header',
          {},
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
            el('a', { class: 'btn btn-gold', href: `tel:${lead.phone}`, dir: 'ltr' }, lead.phone),
            el(
              'a',
              { class: 'btn btn-line', href: whatsappTo(lead), target: '_blank', rel: 'noopener' },
              'واتس‌اپ',
            ),
          ),
        ),
        statusControl(lead),
        facts(lead),
        el(
          'section',
          { class: 'history' },
          el('h2', {}, 'یادداشت‌ها و سابقه'),
          noteForm(lead),
          el('ol', {}, [...lead.events].reverse().map(historyItem)),
        ),
      );
    },

    /** Nothing is open. */
    clear() {
      view.replaceChildren(
        el('p', { class: 'detail-empty' }, 'برای دیدن جزئیات، یک درخواست را از فهرست باز کنید.'),
      );
    },

    showError(text) {
      view.replaceChildren(backLink(), el('p', { class: 'detail-empty', role: 'alert' }, text));
    },

    setBusy: (isBusy) => view.setAttribute('aria-busy', String(isBusy)),
    focus: () => view.focus({ preventScroll: true }),
  };
}
