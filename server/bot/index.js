import { setTimeout as wait } from 'node:timers/promises';
import { buildContent } from '../../shared/content/build.js';
import { createBotApi } from './api.js';
import { createConversation } from './conversation.js';
import { owner } from './messages.js';
import { PLATFORMS } from './platforms.js';
import { createBotRepository } from './repository.js';

const DAY = 24 * 60 * 60 * 1000;
const POLL_SECONDS = 25;
const RETRY_DELAY = 10_000;
// Longer than this without the messenger, and the site stops sending people to the bot.
const GRACE = 2 * 60_000;
// Requests older than this are not announced, for example after the bot is switched on.
const ANNOUNCE_WINDOW = 3 * DAY;
const ANNOUNCE_BATCH = 20;
const ANNOUNCE_PAUSE = 5 * 60_000;

const COMMANDS = [
  { command: 'start', description: 'شروع' },
  { command: 'help', description: 'فهرست سؤال‌ها' },
];

const defaultContent = buildContent();
const getDefaultContent = () => defaultContent;

const silent = { info() {}, warn() {}, error() {} };

/** A hub for a bot that runs on its own. */
const alone = {
  claimOwner: async () => false,
  tellOwnerElsewhere: async () => null,
};

/** Number of the bot, the part of a token that is not secret. */
export const botIdOf = (token) => token.split(':')[0];

/**
 * The assistant on Telegram or Bale. It fetches its messages by long polling, so it needs no public
 * address and also works on a developer's computer. Only one process may run per token.
 * `username` is the name it had the last time, `hub` connects it to other bots; see manager.js.
 */
export function createBot({
  db,
  token,
  platform = 'telegram',
  ownerId = null,
  username = null,
  getContent = getDefaultContent,
  onUsername = async () => {},
  hub = alone,
  fetch,
}) {
  const { label, api: baseUrl, link, updateOptions } = PLATFORMS[platform];
  const api = createBotApi({ baseUrl, token, fetch });
  const repository = createBotRepository(db);
  // Message numbers belong to one bot: with another token they start again, and an answer of the
  // owner must never reach the customer of an older message.
  const boss = {};
  const setBoss = (id) => {
    boss.id = id;
    boss.key = `${platform}:${botIdOf(token)}:${id}`;
  };
  setBoss(ownerId);
  const stopping = new AbortController();

  // The server's logger only exists after the bot is created.
  let logger = silent;
  const log = {
    info: (...args) => logger.info(...args),
    warn: (...args) => logger.warn(...args),
    error: (...args) => logger.error(...args),
  };
  const send = (chatId, text) => api.call('sendMessage', { chat_id: chatId, text });
  const handleUpdate = createConversation({
    api,
    repository,
    platform,
    boss,
    hub: { deliver: (key, text) => send(Number(key.split(':')[1]), text), ...hub },
    getContent,
    log,
  });

  // 'connecting', 'online', 'offline', 'conflict' (another server uses the token) or 'rejected'.
  let state = 'connecting';
  let isConnected = false;
  let lastAnswer = Date.now();
  let running = null;

  /* ---------- new requests ---------- */

  let announcing = null;
  let announceAfter = 0;
  // Whether a request may be waiting. Without it every poll would ask the database, and one that
  // sleeps when idle, as free ones do, would never sleep.
  let hasNews = true;

  async function announceLeads() {
    const { id, key } = boss;
    const since = new Date(Date.now() - ANNOUNCE_WINDOW);
    const waiting = await repository.findLeadsToAnnounce(key, since, ANNOUNCE_BATCH);
    for (const lead of waiting) {
      const sent = await send(id, owner.newLead(lead));
      await repository.saveOwnerMessage({
        ownerChatId: key,
        messageId: sent.message_id,
        kind: 'lead',
        leadId: lead.id,
      });
      await repository.markAnnounced(lead.id);
    }
    // A full batch: there may be more.
    if (waiting.length === ANNOUNCE_BATCH) hasNews = true;
  }

  /**
   * Tells the owner about requests they have not heard of. Never throws; what fails is tried again,
   * so a request that arrives while the messenger is down is announced later.
   */
  async function notifyOwner() {
    hasNews = true;
    if (!boss.id || Date.now() < announceAfter) return;
    // One round at a time, or a request would be announced twice.
    while (announcing) await announcing;
    hasNews = false;
    announcing = announceLeads()
      .catch((error) => {
        hasNews = true;
        announceAfter = Date.now() + ANNOUNCE_PAUSE;
        const reason = (error.cause ?? error).message;
        log.error({ reason }, 'Could not tell the owner about a request. Did they start the bot?');
      })
      .finally(() => {
        announcing = null;
      });
    await announcing;
  }

  /* ---------- updates ---------- */

  async function connect() {
    const me = await api.call('getMe');
    // A webhook would keep the messages away from here. Neither call is worth staying offline for.
    for (const [method, payload] of [
      ['deleteWebhook', {}],
      ['setMyCommands', { commands: COMMANDS }],
    ]) {
      await api.call(method, payload).catch((error) => {
        if (error.isTemporary) throw error;
        log.warn({ platform, reason: error.message }, 'The bot starts without this setting');
      });
    }
    if (me.username !== username) {
      username = me.username;
      await onUsername(username);
    }
    isConnected = true;
    log.info({ username, platform }, 'The bot is running');
    if (!boss.id)
      log.warn({ platform }, 'The bot has no owner yet: connect one in the admin panel');
  }

  async function poll() {
    let offset;
    while (!stopping.signal.aborted) {
      try {
        if (!isConnected) await connect();
        const updates = await api.request(
          'getUpdates',
          // The first call returns at once, to know quickly whether the bot can be reached.
          { offset, timeout: state === 'online' ? POLL_SECONDS : 0, ...updateOptions },
          { timeout: (POLL_SECONDS + 10) * 1000, signal: stopping.signal },
        );
        state = 'online';
        lastAnswer = Date.now();
        // An empty answer means everything is confirmed. Telegram may start again with lower
        // numbers after a quiet week, so an old offset must not be kept.
        offset = undefined;
        for (const update of updates) {
          if (stopping.signal.aborted) break;
          if (update.message?.chat.id === boss.id) announceAfter = 0;
          await handleUpdate(update);
          offset = update.update_id + 1;
        }
        if (hasNews) await notifyOwner();
      } catch (error) {
        if (stopping.signal.aborted) break;
        if (error.code === 401 || error.code === 404) {
          state = 'rejected';
          log.error({ platform }, 'The messenger does not accept the token. The bot is off.');
          return;
        }
        state = error.code === 409 ? 'conflict' : 'offline';
        log.warn({ platform, reason: error.message }, 'The bot has no connection; trying again');
        const delay = (error.retryAfter ?? 0) * 1000 || RETRY_DELAY;
        await wait(delay, null, { signal: stopping.signal }).catch(() => {});
      }
    }
    state = 'offline';
    // Confirms what was handled, or the same messages would be answered again after a restart.
    if (offset) await api.request('getUpdates', { offset, limit: 1, timeout: 0 }).catch(() => {});
  }

  return {
    start(serverLog) {
      logger = serverLog ?? silent;
      running ??= poll();
    },

    async stop() {
      stopping.abort();
      await running;
      await announcing;
    },

    /** For the admin panel. */
    getStatus: () => ({ state, username, hasOwner: Boolean(boss.id) }),

    /**
     * Link that opens the bot, or null while nobody would answer there. A short gap does not count:
     * the messenger keeps what customers write in the meantime.
     */
    chatLink(startCode) {
      const isGone =
        stopping.signal.aborted ||
        state === 'rejected' ||
        (state !== 'online' && Date.now() - lastAnswer > GRACE);
      if (!username || isGone) return null;
      return {
        platform,
        label,
        url: `${link}/${username}${startCode ? `?start=${startCode}` : ''}`,
      };
    },

    /** From now on this conversation gets the requests and questions. */
    setOwner(id) {
      setBoss(id);
      announceAfter = 0;
      hasNews = true;
    },

    /** Returns where the owner got the text, or null without an owner. */
    async tellOwner(text) {
      if (!boss.id) return null;
      const { id, key } = boss;
      const sent = await send(id, text);
      return { ownerChatId: key, messageId: sent.message_id };
    },

    send,
    notifyOwner,
    handleUpdate,
  };
}
