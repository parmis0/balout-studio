import { formatNumber } from '../../shared/format.js';
import { el } from './el.js';
import { STATUS_LABELS } from './format.js';
import { icon } from './icons.js';
import { countTo } from './motion.js';
import { routeLink } from './route.js';

const STAGES = [
  ['new', 'spark'],
  ['contacted', 'phone'],
  ['visit', 'calendar'],
  ['contract', 'contract'],
];

// The server gives plain days such as 2026-12-22, so no time zone may move them.
const named = (options) => {
  const format = new Intl.DateTimeFormat('fa-IR', { timeZone: 'UTC', ...options });
  return (day) => format.format(new Date(`${day}T00:00:00Z`));
};
const dayNumber = named({ day: 'numeric' });
const fullDay = named({ weekday: 'long', day: 'numeric', month: 'long' });

/** Above the list: how many requests wait at each stage, and how many came in lately. */
export function createOverview() {
  const stages = STAGES.map(([status, name]) => {
    const number = el('strong', { class: 'is-waiting' }, '۰');
    const view = el(
      'a',
      { class: `stage is-${status}` },
      icon(name),
      number,
      el('span', {}, STATUS_LABELS[status]),
    );
    return { status, number, view };
  });
  const total = el('strong', {});
  const columns = el('ol', { class: 'days' });
  const chart = el(
    'section',
    { class: 'recent', 'aria-label': 'درخواست‌های دو هفتهٔ گذشته' },
    el('header', {}, el('h2', {}, 'دو هفتهٔ گذشته'), el('p', {}, total, ' درخواست')),
    columns,
  );

  return {
    view: el(
      'div',
      { class: 'overview' },
      el(
        'nav',
        { class: 'stages', 'aria-label': 'درخواست‌ها در هر مرحله' },
        stages.map(({ view }) => view),
      ),
      chart,
    ),

    showCounts(counts) {
      for (const { status, number, view } of stages) {
        view.href = routeLink({ status, page: '1', lead: '', q: '' });
        number.classList.remove('is-waiting');
        countTo(number, counts[status] ?? 0);
      }
    },

    /** Without numbers there is no chart, only the stages. */
    hideDays() {
      if (!columns.firstChild) chart.hidden = true;
    },

    showDays(days) {
      const most = Math.max(1, ...days.map((day) => day.total));
      chart.hidden = false;
      countTo(
        total,
        days.reduce((sum, day) => sum + day.total, 0),
      );
      // Drawn once; later only the heights change, so nothing starts over with every refresh.
      if (!columns.firstChild) {
        columns.append(
          ...days.map((day, i) =>
            el(
              'li',
              { tabindex: '0', style: `--i: ${i}`, class: i === days.length - 1 && 'is-today' },
              el('span', { class: 'tip', 'aria-hidden': 'true' }),
              el('span', { class: 'column' }),
              el('small', { 'aria-hidden': 'true' }),
            ),
          ),
        );
      }
      days.forEach(({ day, total: count }, i) => {
        const item = columns.children[i];
        const [tip, column, label] = item.children;
        const text = `${fullDay(day)}: ${count ? `${formatNumber(count)} درخواست` : 'بدون درخواست'}`;
        item.setAttribute('aria-label', text);
        tip.textContent = text;
        column.style.setProperty('--share', count / most);
        label.textContent = i === days.length - 1 ? 'امروز' : dayNumber(day);
      });
    },
  };
}
