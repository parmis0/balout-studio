import { SITE } from '../../content.js';
import { formatNumber } from '../../../shared/format.js';
import { escapeHtml } from '../../../shared/escape-html.js';

const metres = (value) => `${formatNumber(value, 1)} متر`;
const millions = (value) => `${formatNumber(Math.round(value))} میلیون`;

const rowTemplate = (label, value, note = '') => `
  <div class="rc-row">
    <span>${label}${note && `<small>${note}</small>`}</span><i class="dots"></i><b>${value}</b>
  </div>`;

export function receiptTemplate({ layout, tier, withUpper, withWorktop }, estimate) {
  const rows = [
    rowTemplate('طول دیوارها', metres(estimate.walls)),
    layout.corners &&
      rowTemplate(
        'کسر گوشه‌ها',
        `${metres(estimate.cornerDeduction)} کمتر`,
        `${formatNumber(layout.corners)} گوشه، هر کدام ۶۰ سانت`,
      ),
    estimate.island &&
      rowTemplate('جزیره', metres(estimate.island), 'با ضریب ۱٫۳، چون دو طرفش کار می‌شود'),
    rowTemplate(
      withUpper ? 'کابینت پایین و بالا' : 'فقط کابینت پایین',
      millions(estimate.cabinetsPrice),
      `${metres(estimate.billedMetres)} × ${formatNumber(estimate.pricePerMetre, 1)} میلیون`,
    ),
    withWorktop
      ? rowTemplate(
          'صفحه کار کوارتز',
          millions(estimate.worktopPrice),
          `${metres(estimate.worktopMetres)} × ${formatNumber(SITE.worktopPerMetre)} میلیون`,
        )
      : rowTemplate('صفحه کار', 'حساب نشده'),
    rowTemplate('بازدید، متره، طرح سه‌بعدی', 'رایگان'),
    rowTemplate('حمل و نصب', 'شامل'),
  ];

  return `
    <div class="rc-h">
      <b>${escapeHtml(SITE.brand)}</b>
      <span>برآورد اولیه، آشپزخانه ${layout.name}، سطح ${tier.name}</span>
    </div>
    ${rows.filter(Boolean).join('')}
    <div class="rc-tot">
      <span>جمع حدودی</span>
      <b>${formatNumber(estimate.min)} تا ${formatNumber(estimate.max)}</b>
      <span>میلیون تومان</span>
    </div>
    <p class="rc-f">رقم دقیق بعد از متره رایگان مشخص می‌شود.</p>
    <a class="btn btn-dark wide" href="#contact" id="calcCta">همین برآورد را بفرستید</a>`;
}
