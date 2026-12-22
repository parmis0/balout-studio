import { createHmac } from 'node:crypto';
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
// With a webhook: how often to ask the messenger whether it still works.
const CHECK_EVERY = 60_000;
const MAX_FAILED_CHECKS = 3;
const RECENT_ERROR = 10 * 60;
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

/** Secret part of the address the messenger brings messages to; Bale has no other way to prove itself. */
const webhookKeyOf = (token) => createHmac('sha256', token).update('webhook').digest('base64url');

/**
 * The assistant on Telegram or Bale. With `webhookBase`, the public address of the site, the messenger
 * brings each message, which also wakes a server that sleeps when idle. Without it the bot fetches them
 * by long polling, which works on a developer's computer; then only one process may run per token.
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
  webhookBase = null,
  hub = alone,
  fetch,
}) {
  const { label, api: baseUrl, link, updateOptions, webhookOptions } = PLATFORMS[platform];
  const webhookKey = webhookKeyOf(token);
  const webhookUrl = webhookBase && `${webhookBase}/api/v1/bots/${platform}/${webhookKey}`;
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

  // 'connecting', 'online', 'offline', 'conflict' (another server uses the token), 'undelivered' (the
  // messenger cannot reach the site) or 'rejected'.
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
    if (webhookUrl) {
      await api.call('setWebhook', { url: webhookUrl, ...updateOptions, ...webhookOptions });
    }
    // Neither call is worth staying offline for.
    for (const [method, payload] of [
      // A webhook would keep the messages away from here.
      !webhookUrl && ['deleteWebhook', {}],
      ['setMyCommands', { commands: COMMANDS }],
    ].filter(Boolean)) {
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

  /* ---------- webhook ---------- */

  let checkedAt = 0;
  let failedChecks = 0;

  /** Makes sure the messenger brings the messages here. Never throws. */
  async function checkWebhook() {
    try {
      const info = await api.call('getWebhookInfo');
      const isSet = info?.url === webhookUrl;
      if (!isSet || !username) await connect();
      const errorAge = Date.now() / 1000 - (info?.last_error_date ?? 0);
      const isStuck = isSet && info.pending_update_count > 0 && errorAge < RECENT_ERROR;
      state = isStuck ? 'undelivered' : 'online';
      failedChecks = 0;
      if (isStuck) {
        log.warn(
          { platform, reason: info.last_error_message },
          'The messenger cannot reach the site',
        );
      }
      if (hasNews) await notifyOwner();
    } catch (error) {
      failedChecks += 1;
      state = error.code === 401 || error.code === 404 ? 'rejected' : 'offline';
      log.warn({ platform, reason: error.message }, 'The bot has no connection');
    }
  }

  // One update at a time, as with polling: a question belongs to the button pressed before it.
  let received = Promise.resolve();
  function receive(update) {
    received = received.then(async () => {
      state = 'online';
      const chat = (update.message ?? update.callback_query?.message)?.chat;
      if (chat && chat.id === boss.id) announceAfter = 0;
      await handleUpdate(update);
      if (hasNews) await notifyOwner();
    });
    return received;
  }

  /** Whether nobody would answer. With a webhook the messenger keeps trying, so it takes more to say so. */
  function isGone() {
    if (stopping.signal.aborted || state === 'rejected' || state === 'undelivered') return true;
    if (webhookUrl) return failedChecks >= MAX_FAILED_CHECKS;
    return state !== 'online' && Date.now() - lastAnswer > GRACE;
  }

  return {
    start(serverLog) {
      logger = serverLog ?? silent;
      if (webhookUrl) this.check();
      else running ??= poll();
    },

    /** With a webhook: looks again whether it works, unless that was a moment ago. */
    check() {
      if (!webhookUrl || Date.now() - checkedAt < CHECK_EVERY) return running;
      checkedAt = Date.now();
      running = checkWebhook();
      return running;
    },

    webhookKey: webhookUrl && webhookKey,

    /** Handles an update the messenger brought; resolves when it is answered. */
    receive,

    /** The messenger stops bringing messages here. */
    async leave() {
      if (webhookUrl) await api.request('deleteWebhook', {}).catch(() => {});
    },

    async stop() {
      stopping.abort();
      await running;
      await received;
      await announcing;
    },

    /** For the admin panel. */
    getStatus: () => ({ state, username, hasOwner: Boolean(boss.id) }),

    /**
     * Link that opens the bot, or null while nobody would answer there. A short gap does not count:
     * the messenger keeps what customers write in the meantime.
     */
    chatLink(startCode) {
      if (!username || isGone()) return null;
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
