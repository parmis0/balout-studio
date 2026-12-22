import { setTimeout as wait } from 'node:timers/promises';

/** Stands in for the Bot API: keeps what the bot sends and hands out the updates it is given. */
export function createFakeMessenger() {
  const calls = [];
  const queue = [];
  const failures = [];
  let messageId = 100;
  let webhook = {};
  let updateId = 1;

  const results = {
    getMe: () => ({ id: 1, is_bot: true, username: 'balout_test_bot' }),
    getUpdates: async ({ offset, timeout }, signal) => {
      while (queue.length && offset && queue[0].update_id < offset) queue.shift();
      for (let i = 0; !queue.length && timeout && i < 500; i++) await wait(10, null, { signal });
      return [...queue];
    },
    setWebhook: ({ url }) => {
      webhook = { url, pending_update_count: 0 };
    },
    deleteWebhook: () => {
      webhook = {};
    },
    getWebhookInfo: () => ({ url: '', ...webhook }),
    sendMessage: () => ({ message_id: ++messageId }),
    forwardMessage: () => ({ message_id: ++messageId }),
  };

  async function fetch(url, { body, signal }) {
    const method = url.split('/').at(-1);
    const payload = JSON.parse(body);
    calls.push({ method, payload, url });
    const failure = failures.findIndex((item) => item.method === method);
    if (failure >= 0) {
      const [{ error }] = failures.splice(failure, 1);
      if (!error) throw new TypeError(`fetch failed for ${url}`);
      return Response.json({ ok: false, ...error }, { status: error.error_code });
    }
    const result = (await results[method]?.(payload, signal)) ?? true;
    return Response.json({ ok: true, result });
  }

  return {
    fetch,
    calls,
    /** The next call of this method fails; without an error there is no answer at all. */
    failNext: (method, error) => failures.push({ method, error }),
    push: (update) => queue.push({ update_id: ++updateId, ...update }),
    sentTo: (chatId) =>
      calls
        .filter(({ method, payload }) => method === 'sendMessage' && payload.chat_id === chatId)
        .map(({ payload }) => payload),
    /** What getWebhookInfo answers, with `changes` made to it first. */
    webhook: (changes) => Object.assign(webhook, changes),
    lastMessageId: () => messageId,
    clear: () => calls.splice(0),
  };
}
