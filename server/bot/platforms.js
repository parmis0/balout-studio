/**
 * Messengers the bot can run on. Bale copies Telegram's Bot API, so one client serves both, as long as
 * it only uses what both document: plain text (no `parse_mode`) and inline buttons.
 * Docs: https://core.telegram.org/bots/api and https://docs.bale.ai
 */
export const PLATFORMS = {
  telegram: {
    label: 'تلگرام',
    api: 'https://api.telegram.org',
    link: 'https://t.me',
    father: 'https://t.me/BotFather',
    updateOptions: { allowed_updates: ['message', 'callback_query'] },
    // One at a time, so messages are answered in their order.
    webhookOptions: { max_connections: 1 },
  },
  bale: {
    label: 'بله',
    api: 'https://tapi.bale.ai',
    link: 'https://ble.ir',
    father: 'https://ble.ir/botfather',
    updateOptions: {},
    webhookOptions: {},
  },
};

/** "telegram:123": names a conversation across messengers. */
export const chatKey = (platform, chatId) => `${platform}:${chatId}`;
export function parseChatKey(key) {
  const [platform, chatId] = key.split(':');
  return { platform, chatId: Number(chatId) };
}
