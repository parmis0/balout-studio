import { LEAD_STATUSES } from '../../shared/lead-status.js';
import { formatNumber } from '../../shared/format.js';
import { el } from './el.js';
import { formatWhen, initial, STATUS_LABELS } from './format.js';
import { icon } from './icons.js';
import { rise } from './motion.js';
import { routeLink } from './route.js';

export function createLeadList() {
  const tabs = el('nav', { class: 'tabs', 'aria-label': 'وضعیت درخواست‌ها' });
  const waiting = () =>
    el(
      'li',
      { class: 'waiting', 'aria-hidden': 'true' },
      Array.from({ length: 3 }, () => el('span', {})),
    );
  const list = el('ul', { class: 'leads' }, Array.from({ length: 6 }, waiting));
  const message = el('p', { class: 'list-note', role: 'status' });
  const pager = el('nav', { class: 'pager', 'aria-label': 'صفحه‌ها' });

  const tab = (status, label, total, current) =>
    el(
      'a',
      {
        href: routeLink({ status, page: '1', lead: '' }),
        'aria-current': status === current && 'true',
      },
      label,
      el('span', {}, formatNumber(total)),
    );

  const row = (lead, openId) =>
    el(
      'li',
      {},
      el(
        'a',
        {
          class: `lead is-${lead.status}`,
          href: routeLink({ lead: lead.id }),
          'data-id': lead.id,
          'aria-current': lead.id === openId && 'true',
        },
        el('span', { class: 'avatar', 'aria-hidden': 'true' }, initial(lead.name)),
        el('strong', {}, lead.name),
        el('time', { datetime: lead.createdAt }, formatWhen(lead.createdAt)),
        el(
          'span',
          { class: 'lead-what' },
          [lead.projectType, lead.area].filter(Boolean).join('، '),
        ),
        el('span', { class: 'status' }, STATUS_LABELS[lead.status]),
        icon('next'),
      ),
    );

  function emptyText({ q, status }) {
    if (q) return `چیزی با «${q}» پیدا نشد. نام، شماره موبایل یا کد پیگیری را امتحان کنید.`;
    if (status) return 'درخواستی با این وضعیت نیست.';
    return 'هنوز درخواستی نرسیده است. درخواست‌های فرم سایت همین‌جا می‌آیند.';
  }

  const view = el(
    'section',
    { class: 'list', 'aria-label': 'درخواست‌ها' },
    tabs,
    message,
    list,
    pager,
  );

  /** Beside an open request the list scrolls on its own; brings the open one into it. */
  function showOpen() {
    const open = list.querySelector('[aria-current]');
    if (!open) return;
    const [box, row] = [view.getBoundingClientRect(), open.getBoundingClientRect()];
    if (row.top < box.top || row.bottom > box.bottom) {
      view.scrollTop += row.top - box.top - box.height / 3;
    }
  }

  return {
    view,

    /** `isOther`: not the same list as before, so its rows come in one after the other. */
    show(leads, { page, pageCount, counts }, route, isOther) {
      const all = Object.entries(counts).reduce(
        (sum, [status, total]) => (status === 'spam' ? sum : sum + total),
        0,
      );
      tabs.replaceChildren(
        tab('', 'همه', all, route.status),
        ...LEAD_STATUSES.map((status) =>
          tab(status, STATUS_LABELS[status], counts[status] ?? 0, route.status),
        ),
      );
      list.replaceChildren(...leads.map((lead) => row(lead, route.lead)));
      if (isOther) [...list.children].slice(0, 12).forEach((item, i) => rise(item, i * 35));
      message.textContent = leads.length ? '' : emptyText(route);

      pager.replaceChildren();
      if (pageCount === 1) return;
      if (page > 1)
        pager.append(el('a', { href: routeLink({ page: String(page - 1) }) }, 'جدیدترها'));
      pager.append(el('span', {}, `صفحه ${formatNumber(page)} از ${formatNumber(pageCount)}`));
      if (page < pageCount)
        pager.append(el('a', { href: routeLink({ page: String(page + 1) }) }, 'قدیمی‌ترها'));
    },

    /** Marks the open request without loading the list again. */
    markOpen(route) {
      for (const link of list.querySelectorAll('a')) {
        if (link.dataset.id === route.lead) link.setAttribute('aria-current', 'true');
        else link.removeAttribute('aria-current');
      }
      showOpen();
    },

    showError(text) {
      list.replaceChildren();
      message.textContent = text;
    },
  };
}
