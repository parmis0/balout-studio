import { chatMark } from '../../shared/page/chat-links.js';
import { el } from './el.js';

const REFRESH_EVERY = 5000;

/** What each state means, and whether it needs attention. */
const STATES = {
  off: ['وصل نیست', ''],
  connecting: ['در حال اتصال…', ''],
  online: ['روشن است و جواب می‌دهد', 'is-good'],
  offline: ['سرور فعلاً به این پیام‌رسان دسترسی ندارد؛ خودش دوباره امتحان می‌کند', 'is-bad'],
  conflict: ['همین توکن جای دیگری هم روشن است؛ آن‌جا خاموشش کنید', 'is-bad'],
  undelivered: ['پیام‌رسان نتوانست پیام‌ها را به سایت برساند؛ خودش دوباره امتحان می‌کند', 'is-bad'],
  rejected: ['توکن دیگر معتبر نیست؛ توکن تازه بگیرید و وارد کنید', 'is-bad'],
  locked: ['کلید سرور عوض شده است؛ توکن را دوباره وارد کنید', 'is-bad'],
};

const markOf = (platform) => {
  const place = el('span', { class: 'bot-mark' });
  // Fixed markup of our own, nothing from outside.
  place.innerHTML = chatMark(platform);
  return place;
};
const field = (label, props) => {
  const input = el('input', { dir: 'ltr', required: true, ...props });
  return { input, view: el('label', {}, label, input) };
};
const passwordField = () =>
  field('رمز پنل، برای اطمینان', { type: 'password', autocomplete: 'current-password' });

/** Connects the bots on Telegram and Bale. `call` runs an API call below /admin. */
export function createBotsPage({ call, showAlert }) {
  const cards = el('div', { class: 'bots' });
  let shown = '';
  let timer = null;

  /** Form with one or two fields. `onSend(values)` may throw an error to show. */
  function form({ intro, fields, button, isDanger, onSend, onClose }) {
    const note = el('p', { class: 'form-error', role: 'alert' });
    const submit = el(
      'button',
      { type: 'submit', class: `btn ${isDanger ? 'btn-danger' : 'btn-gold'}` },
      button,
    );
    async function handleSubmit(event) {
      event.preventDefault();
      if (submit.disabled) return;
      submit.disabled = true;
      note.textContent = '';
      try {
        await onSend(fields.map(({ input }) => input.value));
      } catch (error) {
        note.textContent = error.message;
        submit.disabled = false;
        const isToken = error.details?.[0]?.field === 'token';
        (isToken ? fields[0] : fields.at(-1)).input.select();
      }
    }
    return el(
      'form',
      { class: 'password-form', onSubmit: handleSubmit },
      intro,
      fields.map(({ view }) => view),
      note,
      el(
        'p',
        { class: 'form-actions' },
        submit,
        onClose && el('button', { type: 'button', class: 'link', onClick: onClose }, 'انصراف'),
      ),
    );
  }

  function createCard(platform) {
    const title = el('h2', {});
    const state = el('p', { class: 'bot-state', role: 'status' });
    const body = el('div', { class: 'bot-body' });
    const extra = el('div');
    let bot = null;
    let drawn = '';

    const close = () => extra.replaceChildren();
    const open = (view) => {
      extra.replaceChildren(view);
      extra.querySelector('input')?.focus();
    };

    function tokenForm({ onClose } = {}) {
      const token = field(`توکن ربات ${bot.label}`, {
        autocomplete: 'off',
        spellcheck: 'false',
        placeholder: '123456789:ABC…',
      });
      return form({
        intro: el(
          'ol',
          { class: 'bot-steps' },
          el(
            'li',
            {},
            `در ${bot.label} گفت‌وگوی `,
            el(
              'a',
              { href: bot.father, target: '_blank', rel: 'noopener' },
              el('bdi', { dir: 'ltr' }, '@BotFather'),
            ),
            ' را باز کنید و ',
            el('bdi', { dir: 'ltr' }, '/newbot'),
            ' را بفرستید.',
          ),
          el('li', {}, 'یک نام و یک نام کاربری انگلیسی برای ربات بدهید.'),
          el('li', {}, 'توکنی را که می‌فرستد کپی کنید و فقط همین‌جا بگذارید.'),
        ),
        fields: [token, passwordField()],
        button: 'وصل کردن ربات',
        onClose,
        async onSend([value, currentPassword]) {
          const { data, meta } = await call('PUT', `/bots/${platform}`, {
            token: value,
            currentPassword,
          });
          close();
          draw(data);
          if (meta.ownerLink) showOwnerLink(meta.ownerLink);
        },
      });
    }

    function showOwnerLink({ url, command }) {
      open(
        el(
          'div',
          { class: 'bot-owner' },
          el('p', {}, el('strong', {}, 'یک قدم مانده: '), 'بگویید پیام‌ها برای چه کسی بیاید.'),
          el(
            'p',
            {},
            el(
              'a',
              { class: 'btn btn-gold', href: url, target: '_blank', rel: 'noopener' },
              `باز کردن ربات در ${bot.label}`,
            ),
          ),
          el(
            'p',
            { class: 'hint' },
            'در ربات دکمهٔ «شروع» را بزنید. اگر باز نشد، این را در گفت‌وگوی ربات بفرستید:',
          ),
          el('p', { class: 'code bot-command', dir: 'ltr' }, command),
          el('p', { class: 'hint' }, 'این لینک یک بار و تا یک ربع کار می‌کند.'),
        ),
      );
    }

    const askPassword = ({ intro, button, isDanger, onSend }) =>
      open(
        form({
          intro: el('p', {}, intro),
          fields: [passwordField()],
          button,
          isDanger,
          onSend: ([currentPassword]) => onSend(currentPassword),
          onClose: close,
        }),
      );

    const connectOwner = () =>
      askPassword({
        intro: 'هر کس لینک بعدی را باز کند، درخواست‌ها و سؤال‌های این ربات برای او می‌رود.',
        button: 'گرفتن لینک',
        async onSend(currentPassword) {
          const { data } = await call('POST', `/bots/${platform}/owner-link`, { currentPassword });
          showOwnerLink(data);
        },
      });

    const disconnect = () =>
      askPassword({
        intro: 'ربات خاموش و توکن آن از پنل پاک می‌شود. خود ربات در پیام‌رسان می‌ماند.',
        button: 'قطع کردن ربات',
        isDanger: true,
        async onSend(currentPassword) {
          const { data } = await call('POST', `/bots/${platform}/removal`, { currentPassword });
          close();
          draw(data);
        },
      });

    async function sendTest({ currentTarget: button }) {
      button.disabled = true;
      try {
        await call('POST', `/bots/${platform}/test`);
        open(el('p', { class: 'bot-sent', role: 'status' }, 'پیام آزمایشی فرستاده شد.'));
      } catch (error) {
        open(el('p', { class: 'form-error', role: 'alert' }, error.message));
      } finally {
        button.disabled = false;
      }
    }

    const action = (label, onClick, kind = 'btn btn-line sm') =>
      el('button', { type: 'button', class: kind, onClick }, label);

    function drawBody() {
      if (!bot.source) {
        body.replaceChildren(tokenForm());
        return;
      }
      const rows = [
        [
          'ربات',
          bot.username
            ? el(
                'a',
                { href: bot.url ?? '#', target: '_blank', rel: 'noopener' },
                el('bdi', { dir: 'ltr' }, `@${bot.username}`),
              )
            : 'هنوز معلوم نیست',
        ],
        ['پیام‌ها برای', bot.hasOwner ? 'یک نفر وصل است' : 'هنوز کسی وصل نشده است'],
        bot.source === 'server' && ['توکن', 'در تنظیمات خود سرور است'],
      ].filter(Boolean);
      body.replaceChildren(
        el(
          'dl',
          { class: 'facts' },
          rows.map(([name, value]) => el('div', {}, el('dt', {}, name), el('dd', {}, value))),
        ),
        el(
          'p',
          { class: 'bot-actions' },
          bot.hasOwner && action('پیام آزمایشی', sendTest),
          bot.state !== 'locked' &&
            action(
              bot.hasOwner ? 'عوض کردن گیرنده' : 'وصل کردن حساب خودم',
              connectOwner,
              bot.hasOwner ? undefined : 'btn btn-gold sm',
            ),
          action('عوض کردن توکن', () => open(tokenForm({ onClose: close })), 'link'),
          bot.source === 'panel' && action('قطع کردن', disconnect, 'link'),
        ),
      );
    }

    return {
      view: el(
        'section',
        { class: 'bot', 'data-platform': platform },
        el('header', {}, markOf(platform), el('div', {}, title, state)),
        body,
        extra,
      ),

      /** Leaves a form alone that somebody is typing in. */
      update(next) {
        const hadOwner = bot?.hasOwner;
        bot = next;
        title.textContent = `ربات ${bot.label}`;
        const [text, kind] = STATES[bot.state];
        state.textContent = text;
        state.className = `bot-state ${kind}`;
        const key = JSON.stringify([
          bot.source,
          bot.username,
          bot.hasOwner,
          bot.url,
          bot.state === 'locked',
        ]);
        if (key !== drawn) drawBody();
        drawn = key;
        if (hadOwner === false && bot.hasOwner) {
          open(el('p', { class: 'bot-sent', role: 'status' }, 'حساب شما وصل شد.'));
        }
      },
    };
  }

  const byPlatform = new Map();
  function draw(list) {
    for (const bot of list) {
      if (!byPlatform.has(bot.platform)) {
        const card = createCard(bot.platform);
        byPlatform.set(bot.platform, card);
        cards.append(card.view);
      }
      byPlatform.get(bot.platform).update(bot);
    }
  }

  async function load() {
    if (document.visibilityState !== 'visible' && shown) return;
    try {
      draw((await call('GET', '/bots')).data);
      shown = 'yes';
    } catch (error) {
      showAlert(error.message);
    }
  }

  return {
    view: el(
      'main',
      { class: 'account is-wide' },
      el(
        'header',
        { class: 'page-head' },
        el('h1', {}, 'ربات‌ها'),
        el(
          'p',
          { class: 'muted' },
          'ربات به سؤال مشتری‌ها جواب می‌دهد، درخواست‌های سایت را برای شما می‌فرستد و سؤال‌های سخت را به شما می‌رساند. دکمهٔ هر ربات وقتی در سایت دیده می‌شود که آن ربات روشن باشد.',
        ),
      ),
      cards,
    ),

    show() {
      load();
      timer ??= setInterval(load, REFRESH_EVERY);
    },

    stop() {
      clearInterval(timer);
      timer = null;
    },
  };
}
