import { createMessages, owner } from './messages.js';
import { chatKey as makeChatKey } from './platforms.js';
import { createRateLimit } from './rate-limit.js';
import { shorten } from './text.js';
import { createTopics, smallTalk } from './topics.js';

const DAY = 24 * 60 * 60 * 1000;
const LINK_LIFETIME = 7 * DAY;
const MAX_QUESTIONS_PER_DAY = 15;
const MAX_MESSAGES_PER_MINUTE = 20;
// Leaves room for the customer's details within the 4096 characters of one message.
const MAX_QUESTION_LENGTH = 3000;
const MEDIA = ['photo', 'video', 'document', 'voice', 'audio', 'animation'];
const MAX_REMEMBERED_ALBUMS = 500;

/** Start of the secret in the link that makes somebody the owner; made in the admin panel. */
export const OWNER_CODE = 'owner_';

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

/**
 * Decides what to answer. Works on one update at a time and only in private chats.
 * `boss` is the owner's conversation, { id, key }; it changes when another owner is connected.
 * `hub` reaches the bots on other messengers, see manager.js.
 */
export function createConversation({ api, repository, platform, boss, hub, getContent, log }) {
  const getPhrases = createPhrasebook(getContent);
  const checkRate = createRateLimit(MAX_MESSAGES_PER_MINUTE);
  const chatKey = (id) => makeChatKey(platform, id);
  // The last album of a conversation: its photos arrive one by one but are one question.
  const albums = new Map();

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
    if (code?.startsWith(OWNER_CODE)) {
      await send(chatId, (await hub.claimOwner(code, chatId)) ? owner.connected : owner.oldLink);
      return;
    }
    const { customer, menuKeyboard } = getPhrases();
    const key = chatKey(chatId);
    const linked =
      code && (await repository.linkLead(key, code, new Date(Date.now() - LINK_LIFETIME)));
    const lead = linked || (await repository.findChat(key)).lead;
    await repository.saveChat(key, { awaitingQuestion: false, lastQuestion: null });
    await send(chatId, lead ? customer.greeting(lead) : customer.welcome);
    await send(chatId, customer.menu, menuKeyboard(Boolean(lead)));
  }

  /** Returns where the owner got the message; null when no owner is connected on any messenger. */
  async function tellOwner(text) {
    if (!boss.id) return hub.tellOwnerElsewhere(text);
    const sent = await send(boss.id, text);
    return { ownerChatId: boss.key, messageId: sent.message_id };
  }

  /** Sends a question to the owner. Returns whether it arrived; the customer is told either way. */
  async function forwardQuestion(chatId, sender, lead, text) {
    const { customer, menuOnly } = getPhrases();
    const key = chatKey(chatId);
    await repository.saveChat(key, { awaitingQuestion: false, lastQuestion: null });

    const since = new Date(Date.now() - DAY);
    if ((await repository.countQuestionsSince(key, since)) >= MAX_QUESTIONS_PER_DAY) {
      await send(chatId, customer.tooManyQuestions, menuOnly());
      return false;
    }

    const name = [sender?.first_name, sender?.last_name].filter(Boolean).join(' ') || 'ناشناس';
    const question = shorten(text, MAX_QUESTION_LENGTH);
    let place = null;
    try {
      place = await tellOwner(owner.question(lead, name, question, platform));
    } catch (error) {
      log.error({ reason: error.message }, 'Could not forward a question to the owner');
    }
    if (!place) {
      await send(chatId, customer.cannotForward, menuOnly());
      return false;
    }
    await repository.saveOwnerMessage({
      ...place,
      kind: 'question',
      chatId: key,
      leadId: lead?.id,
    });
    await send(chatId, customer.forwarded);
    return true;
  }

  /** Photos, voices and files go to the owner as they are, below a message that says whose they are. */
  async function forwardMedia(message) {
    const { customer, menuOnly } = getPhrases();
    const { chat, from, caption, message_id: messageId, media_group_id: album } = message;
    if (chat.id === boss.id) return send(chat.id, owner.howToReply);
    // A file stays within one messenger, so the owner has to be here too.
    if (!boss.id) return send(chat.id, customer.onlyText, menuOnly());

    const key = chatKey(chat.id);
    const { lead } = await repository.findChat(key);
    if (!album || albums.get(chat.id) !== album) {
      const text = [owner.mediaFollows, caption].filter(Boolean).join('\n');
      if (!(await forwardQuestion(chat.id, from, lead, text))) return undefined;
      if (albums.size >= MAX_REMEMBERED_ALBUMS) albums.clear();
      if (album) albums.set(chat.id, album);
    }
    const sent = await api.call('forwardMessage', {
      chat_id: boss.id,
      from_chat_id: chat.id,
      message_id: messageId,
    });
    return repository.saveOwnerMessage({
      ownerChatId: boss.key,
      messageId: sent.message_id,
      kind: 'media',
      chatId: key,
      leadId: lead?.id,
    });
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
    if (chat.id === boss.id) return send(chat.id, owner.howToReply);
    return forwardQuestion(chat.id, from, state.lead, text);
  }

  /* ---------- owner ---------- */

  /** Returns false when the message is not a reply to a customer's question or request. */
  async function answerCustomer(message) {
    const repliedTo = message.reply_to_message?.message_id;
    if (message.chat.id !== boss.id || !repliedTo) return false;
    const recipient = await repository.findRecipient(boss.key, repliedTo);
    if (!recipient) return false;

    let result = owner.delivered;
    if (!message.text) result = owner.onlyText;
    else if (!recipient.chatId) result = owner.notInBot(recipient.phone);
    else {
      try {
        // The customer may be on the other messenger.
        await hub.deliver(recipient.chatId, getPhrases().customer.ownerAnswer(message.text));
      } catch (error) {
        log.warn({ reason: error.message }, 'Could not deliver an answer of the owner');
        result = owner.blocked(recipient.phone);
      }
    }
    await send(boss.id, result);
    return true;
  }

  /* ---------- updates ---------- */

  async function handleMessage(message) {
    const { customer, menuKeyboard, menuOnly } = getPhrases();
    if (await answerCustomer(message)) return;
    const { chat, text } = message;
    if (!text) {
      if (MEDIA.some((kind) => message[kind])) await forwardMedia(message);
      else await send(chat.id, customer.onlyText, menuOnly());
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
