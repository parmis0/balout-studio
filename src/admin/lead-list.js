import { LEAD_STATUSES } from '../../shared/lead-status.js';
import { formatNumber } from '../../shared/format.js';
import { el } from './el.js';
import { formatWhen, STATUS_LABELS } from './format.js';
import { routeLink } from './route.js';

export function createLeadList() {
  const tabs = el('nav', { class: 'tabs', 'aria-label': 'وضعیت درخواست‌ها' });
  const list = el('ul', { class: 'leads' });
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
        el('strong', {}, lead.name),
        el('time', { datetime: lead.createdAt }, formatWhen(lead.createdAt)),
        el(
          'span',
          { class: 'lead-what' },
          [lead.projectType, lead.area].filter(Boolean).join('، '),
        ),
        el('span', { class: 'status' }, STATUS_LABELS[lead.status]),
      ),
    );

  function emptyText({ q, status }) {
    if (q) return `چیزی با «${q}» پیدا نشد. نام، شماره موبایل یا کد پیگیری را امتحان کنید.`;
    if (status) return 'درخواستی با این وضعیت نیست.';
    return 'هنوز درخواستی نرسیده است. درخواست‌های فرم سایت همین‌جا می‌آیند.';
  }

  return {
    view: el('section', { class: 'list', 'aria-label': 'درخواست‌ها' }, tabs, message, list, pager),

    show(leads, { page, pageCount, counts }, route) {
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
    },

    showError(text) {
      message.textContent = text;
    },
  };
}
