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

/**
 * The assistant on Telegram or Bale. It fetches its messages by long polling, so it needs no public
 * address and also works on a developer's computer. Only one process may run per token.
 */
export function createBot({
  db,
  token,
  platform = 'telegram',
  ownerId = null,
  getContent = getDefaultContent,
  fetch,
}) {
  const { label, api: baseUrl, link, updateOptions } = PLATFORMS[platform];
  const api = createBotApi({ baseUrl, token, fetch });
  const repository = createBotRepository(db);
  // Message numbers belong to one bot: with another token they start again, and an answer of the
  // owner must never reach the customer of an older message.
  const ownerKey = `${platform}:${token.split(':')[0]}:${ownerId}`;
  const stopping = new AbortController();

  // The server's logger only exists after the bot is created.
  let logger = silent;
  const log = {
    info: (...args) => logger.info(...args),
    warn: (...args) => logger.warn(...args),
    error: (...args) => logger.error(...args),
  };
  const handleUpdate = createConversation({
    api,
    repository,
    platform,
    ownerId,
    ownerKey,
    getContent,
    log,
  });

  let username = null;
  let online = false;
  let running = null;

  /* ---------- new requests ---------- */

  let announcing = null;
  let announceAfter = 0;
  // Whether a request may be waiting. Without it every poll would ask the database, and one that
  // sleeps when idle, as free ones do, would never sleep.
  let hasNews = true;

  async function announceLeads() {
    const since = new Date(Date.now() - ANNOUNCE_WINDOW);
    const waiting = await repository.findLeadsToAnnounce(since, ANNOUNCE_BATCH);
    for (const lead of waiting) {
      const sent = await api.call('sendMessage', { chat_id: ownerId, text: owner.newLead(lead) });
      await repository.markAnnounced(lead.id);
      await repository.saveOwnerMessage({
        ownerChatId: ownerKey,
        messageId: sent.message_id,
        kind: 'lead',
        leadId: lead.id,
      });
    }
    if (waiting.length === ANNOUNCE_BATCH) hasNews = true;
  }

  /**
   * Tells the owner about requests they have not heard of. Never throws; what fails is tried again,
   * so a request that arrives while the messenger is down is announced later.
   */
  async function notifyOwner() {
    hasNews = true;
    if (!ownerId || Date.now() < announceAfter) return;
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
    ({ username } = await api.call('getMe'));
    await api.call('setMyCommands', { commands: COMMANDS });
    log.info({ username, platform }, 'The bot is running');
    if (!ownerId) log.warn('BOT_OWNER_ID is missing: send /id to the bot to find it');
  }

  async function poll() {
    let offset;
    while (!stopping.signal.aborted) {
      try {
        if (!username) await connect();
        const updates = await api.request(
          'getUpdates',
          // The first call returns at once, to know quickly whether the bot can be reached.
          { offset, timeout: online ? POLL_SECONDS : 0, ...updateOptions },
          { timeout: (POLL_SECONDS + 10) * 1000, signal: stopping.signal },
        );
        online = true;
        // An empty answer means everything is confirmed. Telegram may start again with lower
        // numbers after a quiet week, so an old offset must not be kept.
        offset = undefined;
        for (const update of updates) {
          if (stopping.signal.aborted) break;
          if (update.message?.chat.id === ownerId) announceAfter = 0;
          await handleUpdate(update);
          offset = update.update_id + 1;
        }
        if (hasNews) await notifyOwner();
      } catch (error) {
        if (stopping.signal.aborted) break;
        online = false;
        if (error.code === 401 || error.code === 404) {
          log.error('The messenger does not accept BOT_TOKEN. The bot is off.');
          return;
        }
        log.warn({ reason: error.message }, 'The bot has no connection; trying again');
        const delay = (error.retryAfter ?? 0) * 1000 || RETRY_DELAY;
        await wait(delay, null, { signal: stopping.signal }).catch(() => {});
      }
    }
    online = false;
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

    /** Link that opens the conversation about a request; null while the bot cannot be reached. */
    chatLink(chatCode) {
      if (!online) return null;
      return { label, url: `${link}/${username}${chatCode ? `?start=${chatCode}` : ''}` };
    },

    notifyOwner,
    handleUpdate,
  };
}
