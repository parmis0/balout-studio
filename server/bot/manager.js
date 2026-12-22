import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { setTimeout as wait } from 'node:timers/promises';
import { ApiError } from '../lib/errors.js';
import { createSecretBox } from '../lib/secret-box.js';
import { createBotApi } from './api.js';
import { OWNER_CODE } from './conversation.js';
import { botIdOf, createBot } from './index.js';
import { owner } from './messages.js';
import { parseChatKey, PLATFORMS } from './platforms.js';
import { createBotRepository } from './repository.js';

const OWNER_LINK_LIFETIME = 15 * 60 * 1000;
const LONGEST_STOP = 3000;
// How long a visitor or the panel waits at most for a messenger, on a server that may sleep right after.
const LONGEST_WAIT = 5000;
const REFRESH_EVERY = 60_000;
const LOOKUP_EVERY = 5000;

const hash = (text) => createHash('sha256').update(text).digest('hex');
const isSame = (a, b) => timingSafeEqual(Buffer.from(hash(a)), Buffer.from(hash(b)));
const atMost = (time, promise) => Promise.race([promise, wait(time, null, { ref: false })]);

const wrongToken = (message) =>
  new ApiError(422, 'validation_error', message, [{ field: 'token', message }]);

/**
 * All bots of the site, one per messenger: starts them, connects and disconnects them from the admin
 * panel, and carries messages between them. A bot can also come from the server's own settings,
 * `envBot`: { token, platform, ownerId }. What is set in the panel wins.
 *
 * With `webhookBase` (see index.js) several servers may run at once and each may sleep at any moment.
 * So nothing that matters is only in memory, and what the panel changed on another server is looked up.
 */
export async function createBots({
  db,
  getContent,
  envBot = null,
  secretKey = null,
  webhookBase = null,
  fetch,
}) {
  const repository = createBotRepository(db);
  const box = secretKey && createSecretBox(secretKey);
  const running = new Map(); // platform -> bot
  const settings = new Map(); // platform -> { token, ownerId, username, source, isLocked }
  let serverLog = null;
  let isStarted = false;

  /** Settings of one messenger, from the panel and the server together; null when it is not used. */
  function readSettings(platform, row) {
    const fromServer = envBot?.platform === platform ? envBot : null;
    const stored = row?.sealedToken ? (box?.open(row.sealedToken, platform) ?? null) : null;
    const token = stored ?? (row?.sealedToken ? null : fromServer?.token);
    if (!token && !row?.sealedToken) return null;
    return {
      token,
      // The token is there, but SECRET_KEY is not the one it was locked with.
      isLocked: !token,
      source: row?.sealedToken ? 'panel' : 'server',
      ownerId: row?.ownerId ?? (row?.sealedToken ? null : (fromServer?.ownerId ?? null)),
      username: row?.username ?? null,
    };
  }

  const hub = (platform) => ({
    async claimOwner(code, chatId) {
      if (!(await repository.claimOwner(platform, hash(code), chatId))) return false;
      settings.get(platform).ownerId = chatId;
      running.get(platform).setOwner(chatId);
      return true;
    },

    async tellOwnerElsewhere(text) {
      for (const [other, bot] of running) {
        if (other === platform || !bot.getStatus().hasOwner) continue;
        return bot.tellOwner(text);
      }
      return null;
    },

    deliver,
  });

  /** Sends a text to a conversation, whichever messenger it is on. */
  async function deliver(key, text) {
    const { platform, chatId } = parseChatKey(key);
    const bot = running.get(platform);
    if (!bot) throw new Error(`the bot on ${platform} is off`);
    await bot.send(chatId, text);
  }

  function launch(platform) {
    const { token, ownerId, username } = settings.get(platform);
    if (!token) return;
    const bot = createBot({
      db,
      token,
      platform,
      ownerId,
      username,
      getContent,
      hub: hub(platform),
      onUsername: (name) => repository.saveBot(platform, { username: name }),
      webhookBase,
      fetch,
    });
    running.set(platform, bot);
    if (isStarted) bot.start(serverLog);
  }

  /** Ends a bot without waiting long: a messenger that does not answer must not hold up the panel. */
  async function halt(platform) {
    const bot = running.get(platform);
    running.delete(platform);
    if (bot) await atMost(LONGEST_STOP, bot.stop());
  }

  /** Halts a bot whose token is taken away, so its messenger stops calling this site. */
  async function dismiss(platform) {
    const bot = running.get(platform);
    if (bot) await atMost(LONGEST_STOP, bot.leave());
    await halt(platform);
  }

  // One change at a time, or two people could start the same bot twice.
  let queue = Promise.resolve();
  const inTurn = (change) => {
    const result = queue.then(change);
    queue = result.catch(() => {});
    return result;
  };

  /** Brings the bots in line with the database. */
  async function sync() {
    const rows = await repository.findBots();
    for (const platform of Object.keys(PLATFORMS)) {
      const known = settings.get(platform);
      const found = readSettings(
        platform,
        rows.find((row) => row.platform === platform),
      );
      if (found && found.token === known?.token && found.source === known.source) {
        settings.set(platform, found);
        const bot = running.get(platform);
        if (found.ownerId !== known.ownerId) bot?.setOwner(found.ownerId);
        bot?.check();
        continue;
      }
      if (known) await halt(platform);
      settings.delete(platform);
      if (!found) continue;
      settings.set(platform, found);
      launch(platform);
    }
  }
  await sync();

  let refreshedAt = Date.now();
  /** Looks up what another server may have changed. Alone, with polling, there is nothing to look up. */
  async function refresh({ every = 0 } = {}) {
    if (!webhookBase || Date.now() - refreshedAt < every) return;
    refreshedAt = Date.now();
    await inTurn(sync);
  }

  const findByKey = (platform, key) => {
    const bot = running.get(platform);
    return bot?.webhookKey && isSame(bot.webhookKey, key) ? bot : null;
  };

  async function notifyOwners() {
    await Promise.all([...running.values()].map((bot) => bot.notifyOwner()));
  }

  /** Asks the messenger whose token this is, so a typing mistake shows at once. */
  async function checkToken(platform, token) {
    const { label, api: baseUrl } = PLATFORMS[platform];
    try {
      return await createBotApi({ baseUrl, token, fetch }).request('getMe', {});
    } catch (error) {
      if (error.isTemporary) {
        throw new ApiError(
          503,
          'messenger_unreachable',
          `سرور الان به ${label} دسترسی ندارد؛ چیزی ذخیره نشد. کمی بعد دوباره امتحان کنید.`,
        );
      }
      throw wrongToken(`${label} این توکن را قبول نکرد. آن را دوباره از BotFather کپی کنید.`);
    }
  }

  function requireBot(platform) {
    const bot = running.get(platform);
    if (!bot) throw new ApiError(409, 'bot_off', 'اول ربات را وصل کنید.');
    return bot;
  }

  /** Link and command that make whoever uses them first the owner, for a quarter of an hour. */
  async function createOwnerLink(platform) {
    const bot = requireBot(platform);
    const code = OWNER_CODE + randomBytes(16).toString('base64url');
    const link = bot.chatLink(code);
    if (!link) {
      throw new ApiError(409, 'bot_off', 'ربات هنوز وصل نشده است. چند ثانیه دیگر امتحان کنید.');
    }
    await repository.saveBot(platform, {
      ownerCodeHash: hash(code),
      ownerCodeUntil: new Date(Date.now() + OWNER_LINK_LIFETIME),
    });
    return { url: link.url, command: `/start ${code}` };
  }

  return {
    start(log) {
      serverLog = log;
      isStarted = true;
      for (const bot of running.values()) bot.start(log);
    },

    async stop() {
      await Promise.all([...running.values()].map((bot) => bot.stop()));
    },

    /* ---------- for the site ---------- */

    /** Links to the bots that answer now, for a page or, with the code of a request, for its sender. */
    links: (startCode) =>
      [...running.values()].map((bot) => bot.chatLink(startCode)).filter(Boolean),

    /** Never throws. */
    notifyOwners,

    /**
     * Tells the owners about a request that just came in. With polling the visitor does not wait for it.
     * With a webhook they do, for a moment, because the server may sleep once they have their answer.
     */
    async announce() {
      if (!webhookBase) {
        notifyOwners();
        return;
      }
      const told = refresh()
        .then(notifyOwners)
        .catch((error) => serverLog?.error(error));
      await atMost(LONGEST_WAIT, told);
    },

    /** For every request to the site: now and then it looks whether something changed. Never throws. */
    keepFresh() {
      refresh({ every: REFRESH_EVERY }).catch((error) => serverLog?.error(error));
    },

    /** An update brought by a messenger. Returns false when the secret in the address is wrong. */
    async receive(platform, key, update) {
      // A known address: the owner may have changed. An unknown one: the bot may be new.
      await refresh({ every: findByKey(platform, key) ? 0 : LOOKUP_EVERY });
      const bot = findByKey(platform, key);
      if (!bot) return false;
      await bot.receive(update);
      return true;
    },

    /* ---------- for the admin panel ---------- */

    refresh,

    describe: () =>
      Object.entries(PLATFORMS).map(([platform, { label, father }]) => {
        const { source = null, isLocked = false } = settings.get(platform) ?? {};
        const bot = running.get(platform);
        const { state = 'off', username = null, hasOwner = false } = bot?.getStatus() ?? {};
        return {
          platform,
          label,
          father,
          source,
          state: isLocked ? 'locked' : state,
          username,
          hasOwner,
          url: bot?.chatLink()?.url ?? null,
        };
      }),

    connect: (platform, token) =>
      inTurn(async () => {
        if (!box) {
          throw new ApiError(
            409,
            'no_secret_key',
            'روی سرور مقدار SECRET_KEY تنظیم نشده است؛ بدون آن توکن را امن نمی‌شود نگه داشت.',
          );
        }
        const { username } = await checkToken(platform, token);
        const before = settings.get(platform);
        // A new bot cannot write to somebody who never opened it, so its owner has to connect again.
        const isSameBot = Boolean(before?.token) && botIdOf(before.token) === botIdOf(token);
        const ownerId = isSameBot ? before.ownerId : null;
        await repository.saveBot(platform, {
          sealedToken: box.lock(token, platform),
          username,
          ownerId,
          ownerCodeHash: null,
          ownerCodeUntil: null,
        });
        await dismiss(platform);
        settings.set(platform, { token, ownerId, username, source: 'panel', isLocked: false });
        launch(platform);
        await atMost(LONGEST_WAIT, webhookBase ? running.get(platform).check() : null);
        return ownerId ? null : createOwnerLink(platform);
      }),

    /** Forgets the token. A bot from the server's settings takes over again, if there is one. */
    disconnect: (platform) =>
      inTurn(async () => {
        if (settings.get(platform)?.source !== 'panel') {
          throw new ApiError(
            409,
            'not_from_panel',
            'توکن این ربات در تنظیمات سرور است و فقط همان‌جا پاک می‌شود.',
          );
        }
        await repository.removeBot(platform);
        await dismiss(platform);
        settings.delete(platform);
        const fallback = readSettings(platform, null);
        if (!fallback) return;
        settings.set(platform, fallback);
        launch(platform);
      }),

    createOwnerLink,

    async sendTest(platform) {
      let place;
      try {
        place = await requireBot(platform).tellOwner(owner.test);
      } catch (error) {
        if (error instanceof ApiError) throw error;
        const { label } = PLATFORMS[platform];
        throw new ApiError(
          502,
          'not_sent',
          `پیام نرسید. مطمئن شوید ربات را در ${label} نبسته‌اید.`,
        );
      }
      if (!place) throw new ApiError(409, 'no_owner', 'اول حساب خودتان را به ربات وصل کنید.');
    },

    /** Names of the messengers on which this customer can be written to. */
    async findMessengers(leadId) {
      await refresh();
      const keys = await repository.findChatsOfLead(leadId);
      const platforms = keys.map((key) => parseChatKey(key).platform);
      return [...new Set(platforms)]
        .filter((platform) => running.has(platform))
        .map((platform) => PLATFORMS[platform].label);
    },

    /** Writes to the customer of a request where they used the bot last. Returns the messenger's name. */
    async sendToCustomer(leadId, text) {
      await refresh();
      const keys = await repository.findChatsOfLead(leadId);
      const key = keys.find((item) => running.has(parseChatKey(item).platform));
      if (!key) {
        throw new ApiError(409, 'not_in_bot', 'مشتری هنوز ربات را باز نکرده است؛ تماس بگیرید.');
      }
      try {
        await deliver(key, text);
      } catch {
        throw new ApiError(502, 'not_sent', 'پیام نرسید؛ شاید مشتری ربات را بسته باشد.');
      }
      return PLATFORMS[parseChatKey(key).platform].label;
    },
  };
}
