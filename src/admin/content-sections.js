import { createId } from '../lib/api.js';

/*
 * The forms of the content editor, in the order of the menu. `fields` follow the shape of
 * shared/content/defaults.js; a section that is a list has one field without a key.
 * `anchor` is where the section is on the site.
 */

const text = (key, label, more) => ({ type: 'text', key, label, ...more });
const area = (key, label, more) => ({ type: 'area', key, label, ...more });
const number = (key, label, more) => ({ type: 'number', key, label, ...more });
const MILLION = 'میلیون تومان';

export const CONTENT_SECTIONS = [
  {
    id: 'business',
    icon: 'shop',
    title: 'نام و تماس',
    about: 'نام، شماره‌ها، نشانی و ساعت کاری',
    anchor: '#contact',
    fields: [
      text('brand', 'نام کسب‌وکار'),
      text('phone', 'تلفن', { dir: 'ltr' }),
      text('city', 'شهر'),
      text('address', 'نشانی'),
      text('mapUrl', 'لینک نقشه', {
        dir: 'ltr',
        hint: 'در گوگل‌مپ یا نشان، «اشتراک‌گذاری» را بزنید و لینک را اینجا بگذارید.',
      }),
      text('hours', 'ساعت کاری، همان‌طور که نوشته می‌شود'),
      number('openFrom', 'شروع پاسخگویی', { unit: 'ساعت' }),
      number('openTo', 'پایان پاسخگویی', {
        unit: 'ساعت',
        hint: 'نوشتهٔ «الان پاسخ می‌دهیم» کنار تلفن با این دو ساعت روشن و خاموش می‌شود.',
      }),
      { type: 'days', key: 'closedDays', label: 'روزهای تعطیل' },
    ],
  },
  {
    id: 'prices',
    icon: 'sum',
    title: 'قیمت و زمان',
    about: 'قیمت هر متر، سال ضمانت و هفته‌های ساخت',
    anchor: '#tiers',
    intro: 'ماشین‌حساب، سؤال‌های متداول و ربات همه از همین عددها استفاده می‌کنند.',
    fields: [
      number('economy', 'سطح اقتصادی، هر متر', { unit: MILLION }),
      number('standard', 'سطح استاندارد، هر متر', { unit: MILLION }),
      number('luxury', 'سطح لوکس، هر متر', { unit: MILLION }),
      number('worktopPerMetre', 'صفحه کار کوارتز، هر متر', { unit: MILLION }),
      number('warranty', 'ضمانت', { unit: 'سال' }),
      number('buildWeeks', 'از قرارداد تا نصب', { unit: 'هفته' }),
    ],
  },
  {
    id: 'hero',
    icon: 'heading',
    title: 'اول صفحه',
    about: 'تیتر بزرگ و توضیح زیر آن',
    anchor: '#hero',
    hasPlaceholders: true,
    fields: [
      area('title', 'تیتر', { hint: 'هر خط جدا می‌آید. کوتاه باشد تا در گوشی جا شود.' }),
      area('text', 'توضیح'),
    ],
  },
  {
    id: 'seo',
    icon: 'search',
    title: 'گوگل',
    about: 'عنوان و توضیح در نتیجهٔ جست‌وجو',
    anchor: '#hero',
    hasPlaceholders: true,
    hasSearchPreview: true,
    intro: 'گوگل گاهی متن دیگری از صفحه را نشان می‌دهد و تغییرها چند روز بعد در آن دیده می‌شوند.',
    fields: [
      text('title', 'عنوان', {
        hint: 'چیزی که مشتری جست‌وجو می‌کند اول بیاید، نام کسب‌وکار آخر. تا ۶۰ حرف کامل دیده می‌شود.',
      }),
      area('description', 'توضیح', {
        hint: 'یک دلیل برای باز کردن سایت: قیمت، ضمانت یا بازدید رایگان. تا ۱۵۵ حرف کامل دیده می‌شود.',
      }),
    ],
  },
  {
    id: 'spaces',
    icon: 'grid',
    title: 'خدمات',
    about: 'شش کابینتی که درشان باز می‌شود',
    anchor: '#spaces',
    hasPlaceholders: true,
    intro: 'اولی همیشه آشپزخانه است و قیمتش از سطح اقتصادی می‌آید.',
    fields: [
      {
        type: 'list',
        itemTitle: ({ name }) => name,
        fields: [
          text('name', 'نام'),
          number('startPrice', 'شروع قیمت هر متر', {
            unit: MILLION,
            isHidden: (item, index) => index === 0,
          }),
          {
            type: 'group',
            key: 'features',
            fields: [text(0, 'ویژگی اول'), text(1, 'ویژگی دوم'), text(2, 'ویژگی سوم')],
          },
        ],
      },
    ],
  },
  {
    id: 'gallery',
    icon: 'photo',
    title: 'نمونه‌کار',
    about: 'عکس‌ها و مشخصات پروژه',
    anchor: '#work',
    hasPlaceholders: true,
    fields: [
      text('title', 'نام پروژه'),
      text('size', 'متراژ'),
      text('level', 'سطح کیفیت'),
      text('duration', 'مدت اجرا'),
      text('place', 'محدوده'),
      {
        type: 'list',
        key: 'photos',
        label: 'عکس‌ها',
        canChange: true,
        addLabel: 'اضافه کردن عکس',
        addsPhotos: true,
        max: 24,
        itemTitle: ({ caption }) => caption || 'عکس تازه',
        fields: [{ type: 'photo', key: 'image', label: 'عکس' }, text('caption', 'نوشتهٔ زیر عکس')],
      },
    ],
  },
  {
    id: 'tiers',
    icon: 'levels',
    title: 'سطح‌های کیفیت',
    about: 'مشخصات اقتصادی، استاندارد و لوکس',
    anchor: '#tiers',
    hasPlaceholders: true,
    fields: [
      {
        type: 'list',
        itemTitle: (item, index) => ['اقتصادی', 'استاندارد', 'لوکس'][index],
        fields: [
          text('audience', 'مناسب برای'),
          text('door', 'جنس در'),
          text('hardware', 'لولا و ریل'),
          text('warranty', 'ضمانت'),
          text('time', 'ساخت و نصب'),
        ],
      },
    ],
  },
  {
    id: 'steps',
    icon: 'steps',
    title: 'مراحل کار',
    about: 'شش قدم از تماس تا تحویل',
    anchor: '#process',
    hasPlaceholders: true,
    fields: [
      {
        type: 'list',
        itemTitle: ({ title }) => title,
        fields: [text('title', 'عنوان'), text('duration', 'زمان'), area('text', 'توضیح')],
      },
    ],
  },
  {
    id: 'promises',
    icon: 'shield',
    title: 'تعهدها',
    about: 'چهار بند برگهٔ تعهدنامه',
    anchor: '#trust',
    hasPlaceholders: true,
    intro:
      'ربات بند سوم را برای زمان تحویل و بند چهارم را برای ضمانت نقل می‌کند؛ موضوعشان را جابه‌جا نکنید.',
    fields: [
      {
        type: 'list',
        itemTitle: ({ title }) => title,
        fields: [text('title', 'عنوان'), area('text', 'متن')],
      },
    ],
  },
  {
    id: 'faq',
    icon: 'question',
    title: 'سؤال‌ها',
    about: 'سؤال‌های متداول و جوابشان',
    anchor: '#faq',
    hasPlaceholders: true,
    intro:
      'ربات هم از جواب سؤال‌های اولیه استفاده می‌کند. سؤالی که خودتان اضافه کنید فقط در سایت دیده می‌شود.',
    fields: [
      {
        type: 'list',
        canChange: true,
        addLabel: 'اضافه کردن سؤال',
        max: 20,
        itemTitle: ({ question }) => question || 'سؤال تازه',
        create: () => ({ id: createId(), question: '', answer: '' }),
        fields: [text('question', 'سؤال'), area('answer', 'جواب')],
      },
    ],
  },
];
