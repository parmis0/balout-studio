/**
 * The fixed part of the quality levels; prices and texts are edited in the panel.
 * `layers` are the parts of the exploded door picture (tier-<id>.webp), front to back; x and y place
 * the numbered dot, in percent of the picture.
 */
export const TIER_DESIGNS = [
  {
    id: 'economy',
    name: 'اقتصادی',
    edge: 'نوار PVC، حدود ۱ میل',
    alt: 'درِ ملامینه با لایه‌های جدا از هم',
    layers: [
      { name: 'روکش ملامینه طرح‌دار', note: 'سطح سخت و ارزان', x: 29.2, y: 49.4 },
      { name: 'مغز MDF معمولی', note: '۱۶ میل؛ در رطوبت باد می‌کند', x: 61.2, y: 41.0 },
      { name: 'نوار لبه PVC', note: 'حدود ۱ میل', x: 68.8, y: 66.1 },
      { name: 'پشت ملامینه', note: 'سفید ساده', x: 72.4, y: 25.1 },
    ],
  },
  {
    id: 'standard',
    name: 'استاندارد',
    popular: true,
    edge: 'نوار ABS هم‌رنگ',
    alt: 'درِ هایگلاس با لایه‌های جدا از هم',
    layers: [
      { name: 'ورق اکریلیک براق', note: 'هایگلاس، فقط روی رو', x: 29.2, y: 49.4 },
      { name: 'مغز MDF ضدرطوبت', note: '۱۶ میل، سبزرنگ', x: 61.2, y: 41.0 },
      { name: 'نوار لبه ABS', note: 'هم‌رنگ و براق', x: 68.8, y: 66.1 },
      { name: 'پشت ملامینه', note: 'پشت در براق نیست', x: 72.4, y: 25.1 },
    ],
  },
  {
    id: 'luxury',
    name: 'لوکس',
    edge: 'رنگ‌شده و گرد، بدون نوار',
    alt: 'درِ پلی‌اورتان با لایه‌های جدا از هم',
    layers: [
      { name: 'کیلر شفاف', note: 'محافظ رنگ', x: 25.1, y: 59.5 },
      { name: 'رنگ پلی‌اورتان', note: 'پاششی، کوره‌ای', x: 53.4, y: 30.0 },
      { name: 'آستر', note: 'زیرسازی رنگ', x: 61.3, y: 28.0 },
      { name: 'مغز MDF ضدرطوبت', note: '۱۸ میل، لبه گرد و بدون نوار', x: 68.7, y: 38.7 },
      { name: 'رنگ پشت در', note: 'پشت هم رنگ می‌خورد', x: 76.2, y: 24.1 },
    ],
  },
];
