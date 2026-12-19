import { createMessages, owner } from './messages.js';
import { createRateLimit } from './rate-limit.js';
import { shorten } from './text.js';
import { createTopics, smallTalk } from './topics.js';

const DAY = 24 * 60 * 60 * 1000;
const LINK_LIFETIME = 7 * DAY;
const MAX_QUESTIONS_PER_DAY = 15;
const MAX_MESSAGES_PER_MINUTE = 20;
// Leaves room for the customer's details within the 4096 characters of one message.
const MAX_QUESTION_LENGTH = 3000;

/** What the bot knows and says. Made again only after the content was changed in the admin panel. */
function createPhrasebook(getContent) {
  let content = null;
  let phrases = null;
  return () => {
    if (content !== getContent()) {
      content = getContent();
      const { topics, findTopic, matchTopics } = createTopics(content);
      phrases = { findTopic, matchTopics, ...createMessages(content, topics) };
    }
    return phrases;
  };
}

/** Decides what to answer. Works on one update at a time and only in private chats. */
export function createConversation({
  api,
  repository,
  platform,
  ownerId,
  ownerKey,
  getContent,
  log,
}) {
  const getPhrases = createPhrasebook(getContent);
  const checkRate = createRateLimit(MAX_MESSAGES_PER_MINUTE);
  const chatKey = (id) => `${platform}:${id}`;
  const chatIdOf = (key) => Number(key.slice(key.indexOf(':') + 1));

  const send = (chatId, text, keyboard) =>
    api.call('sendMessage', {
      chat_id: chatId,
      text,
      ...(keyboard && { reply_markup: keyboard }),
    });

  /** Changes the message that holds the pressed button, so the chat does not fill up with menus. */
  async function show(message, text, keyboard) {
    try {
      await api.call('editMessageText', {
        chat_id: message.chat.id,
        message_id: message.message_id,
        text,
        reply_markup: keyboard,
      });
    } catch (error) {
      // Pressing the same button twice changes nothing, which the API reports as an error.
      if (/not modified/i.test(error.message)) return;
      if (error.isTemporary) throw error;
      await send(message.chat.id, text, keyboard);
    }
  }

  /* ---------- customer ---------- */

  async function start(chatId, code) {
    const { customer, menuKeyboard } = getPhrases();
    const key = chatKey(chatId);
    const linked =
      code && (await repository.linkLead(key, code, new Date(Date.now() - LINK_LIFETIME)));
    const lead = linked || (await repository.findChat(key)).lead;
    await repository.saveChat(key, { awaitingQuestion: false, lastQuestion: null });
    await send(chatId, lead ? customer.greeting(lead) : customer.welcome);
    await send(chatId, customer.menu, menuKeyboard(Boolean(lead)));
  }

  async function forwardQuestion(chatId, sender, lead, text) {
    const { customer, contactKeyboard } = getPhrases();
    const key = chatKey(chatId);
    await repository.saveChat(key, { awaitingQuestion: false, lastQuestion: null });
    if (!ownerId) return send(chatId, customer.cannotForward, contactKeyboard());

    const since = new Date(Date.now() - DAY);
    if ((await repository.countQuestionsSince(key, since)) >= MAX_QUESTIONS_PER_DAY) {
      return send(chatId, customer.tooManyQuestions, contactKeyboard());
    }

    const name = [sender?.first_name, sender?.last_name].filter(Boolean).join(' ') || 'ناشناس';
    const question = shorten(text, MAX_QUESTION_LENGTH);
    let sent;
    try {
      sent = await send(ownerId, owner.question(lead, name, question));
    } catch (error) {
      log.error({ reason: error.message }, 'Could not forward a question to the owner');
      return send(chatId, customer.cannotForward, contactKeyboard());
    }
    await repository.saveOwnerMessage({
      ownerChatId: ownerKey,
      messageId: sent.message_id,
      kind: 'question',
      chatId: key,
      leadId: lead?.id,
    });
    return send(chatId, customer.forwarded);
  }

  async function answerText(message) {
    const { customer, matchTopics, menuKeyboard, answerKeyboard } = getPhrases();
    const { chat, from, text } = message;
    const key = chatKey(chat.id);
    const state = await repository.findChat(key);
    if (state.awaitingQuestion) return forwardQuestion(chat.id, from, state.lead, text);

    const topics = matchTopics(text);
    if (topics.length) {
      await repository.saveChat(key, { lastQuestion: shorten(text, MAX_QUESTION_LENGTH) });
      const answer = topics.map((topic) => topic.answer(state.lead)).join('\n\n———\n\n');
      return send(chat.id, shorten(answer, 4096), answerKeyboard(topics));
    }

    const talk = smallTalk(text);
    if (talk === 'thanks') return send(chat.id, customer.thanks);
    if (talk === 'greeting') return send(chat.id, customer.menu, menuKeyboard(Boolean(state.lead)));
    if (chat.id === ownerId) return send(chat.id, owner.howToReply);
    return forwardQuestion(chat.id, from, state.lead, text);
  }

  /* ---------- owner ---------- */

  /** Returns false when the message is not a reply to a customer's question or request. */
  async function answerCustomer(message) {
    const repliedTo = message.reply_to_message?.message_id;
    if (message.chat.id !== ownerId || !repliedTo) return false;
    const recipient = await repository.findRecipient(ownerKey, repliedTo);
    if (!recipient) return false;

    let result = owner.delivered;
    if (!message.text) result = owner.onlyText;
    else if (!recipient.chatId) result = owner.notInBot(recipient.phone);
    else {
      try {
        await send(chatIdOf(recipient.chatId), getPhrases().customer.ownerAnswer(message.text));
      } catch (error) {
        log.warn({ reason: error.message }, 'Could not deliver an answer of the owner');
        result = owner.blocked(recipient.phone);
      }
    }
    await send(ownerId, result);
    return true;
  }

  /* ---------- updates ---------- */

  async function handleMessage(message) {
    const { customer, menuKeyboard, contactKeyboard } = getPhrases();
    if (await answerCustomer(message)) return;
    const { chat, text } = message;
    if (!text) {
      await send(chat.id, customer.onlyText, contactKeyboard());
      return;
    }

    const [command, argument] = text.trim().split(/\s+/);
    if (command === '/start') await start(chat.id, argument);
    else if (command === '/help') {
      const { lead } = await repository.findChat(chatKey(chat.id));
      await send(chat.id, customer.menu, menuKeyboard(Boolean(lead)));
    } else if (command === '/id') await send(chat.id, String(chat.id));
    else await answerText(message);
  }

  async function handleButton({ message, from, data = '' }) {
    const { customer, findTopic, menuKeyboard, topicKeyboard } = getPhrases();
    const key = chatKey(message.chat.id);
    const { lead, lastQuestion } = await repository.findChat(key);
    const [action, id] = data.split(':');

    if (action === 'topic' && findTopic(id)) {
      const topic = findTopic(id);
      await show(message, topic.answer(lead), topicKeyboard(topic, Boolean(lead)));
    } else if (action === 'status') {
      await show(
        message,
        lead ? customer.status(lead) : customer.noLead,
        menuKeyboard(Boolean(lead)),
      );
    } else if (action === 'human' || (action === 'forward' && !lastQuestion)) {
      await repository.saveChat(key, { awaitingQuestion: true });
      await send(message.chat.id, customer.askQuestion);
    } else if (action === 'forward') {
      await forwardQuestion(message.chat.id, from, lead, lastQuestion);
    } else {
      // Also for buttons of an older version of the bot.
      await show(message, customer.menu, menuKeyboard(Boolean(lead)));
    }
  }

  /** Never throws: one broken update must not stop the bot. */
  return async function handleUpdate(update) {
    const { message, callback_query: press } = update;
    const chat = message?.chat ?? press?.message?.chat;
    if (chat?.type !== 'private') return;

    try {
      // First of all, because the button shows a spinner until it is answered.
      if (press) {
        await api.call('answerCallbackQuery', { callback_query_id: press.id }).catch(() => {});
      }
      const rate = checkRate(chat.id);
      if (rate === 'warn') await send(chat.id, getPhrases().customer.slowDown);
      if (rate !== 'ok') return;
      await (press ? handleButton(press) : handleMessage(message));
    } catch (error) {
      const { message: reason, stack } = error.cause ?? error;
      log.error({ updateId: update.update_id, reason, stack }, 'Could not handle a bot update');
      await send(chat.id, getPhrases().customer.failed).catch(() => {});
    }
  };
}
