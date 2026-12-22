import { MATERIALS, PRICE_LABELS, RATING_LABELS, RATING_NAMES } from '../../src/data/materials.js';
import { SERVICE_PAGES } from '../content/service-pages.js';
import { escapeHtml } from '../escape-html.js';
import { formatNumber } from '../format.js';
import { chatLink } from './chat-links.js';

/*
 * Lists of the page. The server writes them into the HTML, so search engines and link previews read
 * the whole text without running scripts; a build without the server fills them in the browser.
 */

/** Uploaded photos have a UUID, the pictures that come with the site a name. `size` is large or small. */
export const photoUrl = (image, size, assets = './assets/') =>
  /^[\da-f]{8}-[\da-f-]{27}$/.test(image)
    ? `/api/v1/images/${image}/${size}`
    : `${assets}img/${image}${size === 'small' ? '-m' : ''}.webp`;

const spaceTemplate = ({ name, startPrice, features }, i) => `
  <div class="bay" tabindex="0" role="button" aria-label="${escapeHtml(name)}، باز کردن در" style="--svc: ${SERVICE_PAGES[i].color}; --svc-ink: ${SERVICE_PAGES[i].ink}; --glow: ${SERVICE_PAGES[i].glow}">
    <div class="inside">
      <h3>${escapeHtml(name)}</h3>
      <p class="in-price">از متری <b>${formatNumber(startPrice)}</b>میلیون تومان</p>
      <ul>${features.map((feature) => `<li>${escapeHtml(feature)}</li>`).join('')}</ul>
      <a href="#contact" data-type="${escapeHtml(name)}">درخواست مشاوره</a>
      <a class="in-more" href="./${SERVICE_PAGES[i].slug}">جزئیات کامل</a>
    </div>
    <div class="cw-door"><i class="d-front"><b>${escapeHtml(name)}</b></i><i class="d-back"></i></div>
  </div>`;

const stepTemplate = ({ title, duration, text }, i) => `
  <li class="step">
    <div class="st-top"><em>${formatNumber(i + 1)}</em><span class="when">${escapeHtml(duration)}</span></div>
    <h3>${escapeHtml(title)}</h3>
    <p>${escapeHtml(text)}</p>
  </li>`;

const shotTemplate = ({ image, caption }, i, assets) => `
  <button class="shot" type="button" data-index="${i}">
    <span class="shot-in"><img src="${photoUrl(image, 'small', assets)}" alt="${escapeHtml(caption)}" loading="lazy"></span>
    <span class="cap"><em>${formatNumber(i + 1)}</em>${escapeHtml(caption)}</span>
  </button>`;

const promiseTemplate = ({ title, text }) =>
  `<li><b>${escapeHtml(title)}</b><p>${escapeHtml(text)}</p></li>`;

export const questionTemplate = ({ question, answer }) => `
  <details>
    <summary>${escapeHtml(question)}</summary>
    <div class="unfold"><p>${escapeHtml(answer)}</p></div>
  </details>`;

const cell = (text) => `<td>${escapeHtml(text)}</td>`;

/** A table in a row that unfolds. The first cell of every row is its name. */
const tableTemplate = (title, columns, rows) => `
  <details>
    <summary>${title}</summary>
    <div class="unfold"><div tabindex="0" role="region" aria-label="${title}"><table>
      <thead><tr>${columns.map((name) => `<th scope="col">${name}</th>`).join('')}</tr></thead>
      <tbody>${rows
        .map(
          ([name, ...cells]) =>
            `<tr><th scope="row">${escapeHtml(name)}</th>${cells.map(cell).join('')}</tr>`,
        )
        .join('')}</tbody>
    </table></div></div>
  </details>`;

const tierTable = ({ TIERS }) =>
  tableTemplate(
    'مقایسه قیمت، ضمانت و زمان سه سطح',
    ['سطح', 'هر متر با نصب', ...TIERS[0].specs.map(([label]) => label), 'مناسب برای'],
    TIERS.map(({ name, price, specs, audience }) => [
      name,
      `${formatNumber(price)} میلیون تومان`,
      ...specs.map(([, value]) => value),
      audience,
    ]),
  );

const materialTable = () =>
  tableTemplate(
    'مقایسه ملامینه، هایگلاس، ممبران، پلی‌اورتان و روکش چوب',
    ['جنس در', ...RATING_NAMES, 'قیمت', 'زمان ساخت در', 'مناسب برای'],
    MATERIALS.map(({ name, ratings, priceLevel, leadTime, bestFor }) => [
      name,
      ...ratings.map((rating) => RATING_LABELS[rating]),
      PRICE_LABELS[priceLevel],
      leadTime,
      bestFor,
    ]),
  );

/** Below the questions: the bots, or the phone while no bot answers. */
const askTemplate = ({ SITE }) =>
  SITE.chats.length
    ? `
  <p class="muted">جواب سؤالتان نیست؟ از ربات ما بپرسید. جواب‌های آماده همان لحظه می‌رسد و بقیه را کارشناس ما پاسخ می‌دهد.</p>
  <p class="chat-btns">${SITE.chats.map((chat) => chatLink(chat, 'سؤال در', 'btn btn-dark')).join('')}</p>`
    : `
  <p class="muted">جواب سؤالتان نیست؟ تماس بگیرید: ${escapeHtml(SITE.hours)}.</p>
  <a class="btn btn-dark" href="tel:${escapeHtml(SITE.phone)}">تماس تلفنی</a>`;

const contactChats = ({ SITE }) =>
  SITE.chats
    .map(
      ({ url, label }) =>
        `<a href="${escapeHtml(url)}" target="_blank" rel="noopener"><small>پاسخ خودکار و ارتباط با کارشناس</small>گفت‌وگو در ${escapeHtml(label)}</a>`,
    )
    .join('');

const all = (items, template) => items.map(template).join('');

/** HTML of each list, by the id of its element in index.html. */
export const LISTS = {
  spacesList: ({ SPACES }) => all(SPACES, spaceTemplate),
  tierTable,
  materialTable,
  steps: ({ STEPS }) => all(STEPS, stepTemplate),
  track: ({ GALLERY }, assets) => all(GALLERY.photos, (photo, i) => shotTemplate(photo, i, assets)),
  promises: ({ PROMISES }) => all(PROMISES, promiseTemplate),
  askLinks: askTemplate,
  contactChats,
  faqList: ({ FAQ }) => all(FAQ, questionTemplate),
};
