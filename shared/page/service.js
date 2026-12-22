import { buildContent } from '../content/build.js';
import { PLACE } from '../content/insert.js';
import { SERVICE_PAGES } from '../content/service-pages.js';
import { escapeHtml } from '../escape-html.js';
import { formatNumber } from '../format.js';
import { faqData, headTags, isRealBusiness, RIALS_PER_MILLION_TOMAN } from './head.js';
import { fillSite, fillTitle, replace } from './render.js';
import { siteLinks } from './site-data.js';
import { LISTS, photoUrl, questionTemplate } from './templates.js';

export const SERVICE_PLACE = '<!-- service -->';

const two = (n) => formatNumber(n).padStart(2, '۰');
const paragraphs = (texts = []) => texts.map((text) => `<p>${escapeHtml(text)}</p>`).join('');
const list = (items = []) =>
  items.length ? `<ul>${items.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}</ul>` : '';

/** What a service page says, from the content of the panel and SERVICE_PAGES. */
export function serviceInfo(content, index) {
  const { SITE, SPACES } = content;
  const page = SERVICE_PAGES[index];
  const space = SPACES[index];
  const price = formatNumber(space.startPrice);
  return {
    ...page,
    space,
    index,
    path: `/${page.slug}`,
    heading: `${page.keyword} سفارشی در ${SITE.city}`,
    // Under 60 letters, so Google shows it whole; the brand comes last.
    title: `${page.keyword} سفارشی در ${SITE.city} | ${SITE.brand}`,
    description: `طراحی، ساخت و نصب ${page.keyword} در ${SITE.city}، از متری ${price} میلیون تومان، با بازدید و طرح سه‌بعدی رایگان.`,
  };
}

/** Facts of a service page: the service, the way back to the home page and its questions. */
function serviceData(content, info, siteUrl, url) {
  const { SITE } = content;
  return [
    {
      '@type': 'Service',
      '@id': `${url}#service`,
      name: info.keyword,
      serviceType: info.space.name,
      description: info.summary,
      url,
      areaServed: { '@type': 'City', name: SITE.city },
      // The sample business and its prices are not facts.
      ...(isRealBusiness(content) && {
        provider: { '@id': `${siteUrl}/#business` },
        offers: {
          '@type': 'Offer',
          priceSpecification: {
            '@type': 'UnitPriceSpecification',
            minPrice: info.space.startPrice * RIALS_PER_MILLION_TOMAN,
            priceCurrency: 'IRR',
            unitCode: 'MTR',
          },
        },
      }),
    },
    {
      '@type': 'BreadcrumbList',
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'خانه', item: `${siteUrl}/` },
        { '@type': 'ListItem', position: 2, name: info.space.name, item: url },
      ],
    },
    faqData(info.questions, url),
  ];
}

const tableHtml = ({ title, columns, rows }) => `
            <div class="svc-table" tabindex="0" role="region" aria-label="${escapeHtml(title)}"><table>
              <thead><tr>${columns.map((name) => `<th scope="col">${escapeHtml(name)}</th>`).join('')}</tr></thead>
              <tbody>${rows
                .map(
                  ([name, ...cells]) =>
                    `<tr><th scope="row">${escapeHtml(name)}</th>${cells.map((cell) => `<td>${escapeHtml(cell)}</td>`).join('')}</tr>`,
                )
                .join('')}</tbody>
            </table></div>`;

const photos = ({ GALLERY }) =>
  GALLERY.photos
    .slice(0, 3)
    .map(
      ({ image, caption }) =>
        `<figure><img src="${photoUrl(image, 'small')}" alt="${escapeHtml(caption)}" loading="lazy" width="640" height="480"><figcaption>${escapeHtml(caption)}</figcaption></figure>`,
    )
    .join('');

/** The page, part by part. Each part has an id, so the table of contents can point to it. */
function parts(content, info) {
  const { SITE } = content;
  const isKitchen = info.index === 0;
  const sections = info.sections.map((section, i) => ({
    id: `part-${i + 1}`,
    title: section.title,
    html: paragraphs(section.text) + list(section.list),
  }));
  return [
    ...sections,
    { id: 'sizes', title: info.table.title, html: tableHtml(info.table) },
    {
      id: 'price',
      title: `قیمت ${info.keyword} چطور حساب می‌شود؟`,
      html:
        paragraphs(info.pricing) +
        `<p class="svc-own">در ${escapeHtml(SITE.brand)}: از متری <b>${formatNumber(info.space.startPrice)}</b> میلیون تومان. قیمت دقیق بعد از بازدید رایگان، در پیش‌فاکتوری تفکیک‌شده مشخص می‌شود.</p>` +
        (isKitchen
          ? `<div class="details compare-table">${LISTS.tierTable(content)}</div>
             <p><a class="svc-arrow" href="./#calc">قیمت آشپزخانه خودتان را با ماشین‌حساب ببینید</a></p>
             <div class="svc-photos">${photos(content)}</div>`
          : ''),
    },
    {
      id: 'faq',
      title: `سؤال‌های رایج درباره ${info.keyword}`,
      html: `<div class="details faq">${info.questions.map(questionTemplate).join('')}</div>`,
    },
  ];
}

/** The main part of a service page. Links are relative, like the rest of the build. */
function serviceMain(content, info) {
  const { SITE, SPACES, STEPS } = content;
  const { space, index } = info;
  const next = (index + 1) % SERVICE_PAGES.length;
  const all = parts(content, info);
  const colours = (page) => `--svc: ${page.color}; --svc-ink: ${page.ink}; --glow: ${page.glow}`;
  return `
    <div class="svc" style="${colours(info)}">
      <section class="svc-hero">
        <div class="wrap svc-hero-grid">
          <div class="svc-copy">
            <nav class="crumbs" aria-label="مسیر صفحه">
              <a href="./">خانه</a><span aria-hidden="true">/</span><a href="./#spaces">خدمات</a><span aria-hidden="true">/</span><span aria-current="page">${escapeHtml(space.name)}</span>
            </nav>
            <p class="svc-no"><b>${two(index + 1)}</b> / ${two(SERVICE_PAGES.length)}</p>
            <h1>${escapeHtml(info.heading)}</h1>
            <p class="lead">${escapeHtml(info.summary)}</p>
            <p class="svc-intro">${escapeHtml(info.intro)}</p>
            <ul class="chips">${space.features.map((feature) => `<li>${escapeHtml(feature)}</li>`).join('')}</ul>
            <div class="svc-cta">
              <a class="btn btn-gold" href="./#contact">رزرو بازدید و متره رایگان</a>
              <a class="btn btn-line" href="${escapeHtml(siteLinks(content).tel)}">تماس: <span dir="ltr">${escapeHtml(SITE.phoneText)}</span></a>
            </div>
          </div>
          <div class="svc-door" aria-hidden="true">
            <div class="sd-box">
              <div class="sd-inside">
                <span class="sd-from">از متری</span>
                <b class="sd-price">${formatNumber(space.startPrice)}</b>
                <span class="sd-unit">میلیون تومان</span>
                <i class="sd-shelf"></i>
                <span class="sd-name">${escapeHtml(space.name)}</span>
              </div>
              <div class="sd-door"><i class="sd-front"><em>${two(index + 1)}</em></i><i class="sd-back"></i></div>
            </div>
            <i class="sd-shadow"></i>
          </div>
        </div>
      </section>

      <div class="wrap svc-body">
        <aside class="svc-toc">
          <p class="f-h">در این صفحه</p>
          <ol>${all.map(({ id, title }) => `<li><a href="#${id}">${escapeHtml(title)}</a></li>`).join('')}</ol>
        </aside>
        <article class="svc-article">
${all
  .map(
    ({ id, title, html }) => `
          <section class="svc-part" id="${id}">
            <h2>${escapeHtml(title)}</h2>
            ${html}
          </section>`,
  )
  .join('')}
          <section class="svc-part svc-how">
            <h2>از اولین تماس تا روز تحویل</h2>
            <ol class="how">${STEPS.map(({ title, duration }) => `<li><b>${escapeHtml(title)}</b><span>${escapeHtml(duration)}</span></li>`).join('')}</ol>
            <p><a class="svc-arrow" href="./#process">جزئیات هر مرحله و تعهدهای قرارداد</a></p>
          </section>
        </article>
      </div>

      <a class="svc-next" href="./${SERVICE_PAGES[next].slug}" style="${colours(SERVICE_PAGES[next])}">
        <span class="wrap"><small>خدمت بعدی</small><b>${escapeHtml(SPACES[next].name)}</b><i aria-hidden="true">←</i></span>
      </a>

      <section class="svc-end">
        <div class="wrap">
          <h2>بازدید و طرح سه‌بعدی رایگان</h2>
          <p>طراح ما به محل می‌آید، اندازه می‌گیرد و طرح ${escapeHtml(info.keyword)} شما را قبل از ساخت نشانتان می‌دهد.</p>
          <a class="btn btn-gold" href="./#contact">رزرو بازدید</a>
          <ul class="svc-links">${SERVICE_PAGES.map((page, i) =>
            i === index
              ? ''
              : `<li><a href="./${page.slug}">${escapeHtml(SPACES[i].name)}</a></li>`,
          ).join('')}</ul>
        </div>
      </section>
    </div>`;
}

/** Writes one service page from service.html. `index` is the place of the service in the panel. */
export function renderServicePage(html, saved, siteUrl, index) {
  const content = buildContent(saved);
  const info = serviceInfo(content, index);
  html = fillTitle(html, info.title, info.description);
  const tags = headTags(content, siteUrl, {
    path: info.path,
    title: info.title,
    description: info.description,
    data: (url) => serviceData(content, info, siteUrl, url),
  });
  html = replace(html, PLACE, () => tags);
  html = replace(html, SERVICE_PLACE, () => serviceMain(content, info));
  return fillSite(html, content);
}
