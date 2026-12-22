import { MATERIALS } from '../../src/data/materials.js';
import { PLATFORMS } from './platforms.js';
import { shorten } from './text.js';

/* Everything the bot writes, as plain text: names and questions come from strangers. */

const STATUS_TEXT = {
  new: 'ثبت شده؛ برای هماهنگی بازدید تماس می‌گیریم',
  contacted: 'تماس گرفته شده',
  visit: 'در مرحله بازدید و طراحی',
  contract: 'قرارداد بسته شده',
  lost: 'بسته شده',
};

const facts = (pairs) =>
  pairs
    .filter(([, value]) => value)
    .map(([label, value]) => `${label}: ${value}`)
    .join('\n');

/* ---------- buttons ---------- */

const button = (text, data) => ({ text, callback_data: data });
const inRows = (buttons, size) =>
  Array.from({ length: Math.ceil(buttons.length / size) }, (_, row) =>
    buttons.slice(row * size, (row + 1) * size),
  );
const keyboard = (rows) => ({ inline_keyboard: rows });

const MATERIAL_ROWS = inRows(
  MATERIALS.map(({ id, name }) => button(name, `topic:material-${id}`)),
  2,
);
const HUMAN_ROW = [button('مشاوره با کارشناس', 'human')];

/** Buttons and texts for the customer. Takes the result of `buildContent` and the topics made from it. */
export function createMessages({ SITE }, topics) {
  const CALL_US = `تلفن ${SITE.phoneText} (${SITE.hours})`;

  const menuKeyboard = (hasLead) =>
    keyboard([
      ...inRows(
        topics
          .filter((topic) => topic.button)
          .map((topic) => button(topic.button, `topic:${topic.id}`)),
        2,
      ),
      ...(hasLead ? [[button('وضعیت درخواست من', 'status')]] : []),
      HUMAN_ROW,
    ]);

  /** Buttons under a topic opened from the menu. */
  const topicKeyboard = (topic, hasLead) =>
    topic.id === 'materials' || topic.material
      ? keyboard([...MATERIAL_ROWS, [button('بازگشت به فهرست', 'menu')]])
      : menuKeyboard(hasLead);

  /** Buttons under an answer to a written question: the bot may have misunderstood it. */
  const answerKeyboard = (answered) =>
    keyboard([
      ...(answered.some(({ id }) => id === 'materials') ? MATERIAL_ROWS : []),
      [button('جوابم را نگرفتم؛ ارجاع به کارشناس', 'forward')],
      [button('فهرست سؤال‌ها', 'menu')],
    ]);

  const menuOnly = () => keyboard([[button('فهرست سؤال‌ها', 'menu')]]);

  const customer = {
    greeting: (lead) =>
      [
        `سلام ${lead.name} عزیز!`,
        `درخواست شما برای «${lead.projectType}» ثبت شده است. کد پیگیری: ${lead.trackingCode}`,
        'کارشناس ما برای هماهنگی بازدید رایگان تماس می‌گیرد. تا آن موقع هر سؤالی دارید همین‌جا بپرسید.',
      ].join('\n'),
    welcome: `سلام! من ربات ${SITE.brand} هستم و به سؤال‌های شما درباره کابینت جواب می‌دهم.`,
    menu: 'سؤالتان را بنویسید یا یکی را انتخاب کنید:',
    status: (lead) =>
      facts([
        ['درخواست', lead.projectType],
        ['کد پیگیری', lead.trackingCode],
        ['وضعیت', STATUS_TEXT[lead.status] ?? STATUS_TEXT.new],
      ]),
    noLead: 'درخواستی به این گفت‌وگو وصل نیست. فرم سایت را پر کنید و دکمه پایان آن را بزنید.',
    askQuestion: 'سؤالتان را در یک پیام بنویسید تا کارشناس ما بررسی کند.',
    forwarded: `سؤالتان به کارشناس ما ارجاع شد. پاسخ ایشان همین‌جا می‌رسد.\nساعت کاری: ${SITE.hours}`,
    cannotForward: `این سؤال را کارشناس ما باید پاسخ دهد، ولی الان ارجاع آن ممکن نشد. لطفاً تماس بگیرید:\n${CALL_US}`,
    tooManyQuestions: `امروز سؤال‌های زیادی فرستاده‌اید. برای جواب سریع‌تر تماس بگیرید:\n${CALL_US}`,
    slowDown: 'پیام‌ها خیلی پشت سر هم می‌آیند؛ یک دقیقه دیگر ادامه دهید.',
    onlyText: `این نوع پیام را نمی‌توانم بخوانم. لطفاً سؤالتان را بنویسید یا تماس بگیرید:\n${CALL_US}`,
    thanks: 'خواهش می‌کنم! هر سؤال دیگری بود، همین‌جا بپرسید.',
    failed: `مشکلی پیش آمد. دوباره امتحان کنید یا تماس بگیرید:\n${CALL_US}`,
    ownerAnswer: (text) => shorten(`پاسخ کارشناس ${SITE.brand}:\n${text}`, 4096),
  };

  return { menuKeyboard, topicKeyboard, answerKeyboard, menuOnly, customer };
}

/* ---------- to the owner ---------- */

export const owner = {
  newLead: (lead) =>
    shorten(
      `درخواست تازه از سایت\n\n${facts([
        ['نام', lead.name],
        ['موبایل', lead.phone],
        ['نوع کار', lead.projectType],
        ['محل', lead.area],
        ['زمان تماس', lead.preferredTime],
        ['کد پیگیری', lead.trackingCode],
        ['برآورد سایت', lead.estimate],
        ['توضیحات', lead.message],
      ])}`,
      4096,
    ),
  question: (lead, senderName, text, platform) =>
    shorten(
      `سؤال مشتری از ${PLATFORMS[platform].label}\n${
        lead
          ? facts([
              ['نام', lead.name],
              ['موبایل', lead.phone],
              ['کد پیگیری', lead.trackingCode],
            ])
          : `${senderName} (فرم سایت را پر نکرده است)`
      }\n\n${text}\n\nبرای جواب، روی همین پیام Reply بزنید.`,
      4096,
    ),
  delivered: 'برای مشتری فرستاده شد.',
  notInBot: (phone) => `مشتری هنوز ربات را باز نکرده است. با او تماس بگیرید: ${phone}`,
  blocked: (phone) =>
    `پیام نرسید؛ شاید مشتری ربات را بسته باشد.${phone ? ` تماس بگیرید: ${phone}` : ''}`,
  mediaFollows: '(عکس یا فایل مشتری در پیام بعدی است)',
  connected:
    'وصل شد. از این به بعد درخواست‌های سایت و سؤال مشتری‌ها همین‌جا می‌آید.\nبرای جواب دادن، روی پیام مشتری Reply بزنید و بنویسید.',
  oldLink: 'این لینک قدیمی شده است. در پنل سایت، بخش «ربات‌ها»، لینک تازه بگیرید.',
  test: 'این یک پیام آزمایشی از پنل سایت است. اتصال درست کار می‌کند.',
  onlyText: 'فقط نوشته را می‌توانم برای مشتری بفرستم.',
  howToReply: 'برای جواب دادن به مشتری، روی پیام سؤال او Reply بزنید و جواب را بنویسید.',
};
