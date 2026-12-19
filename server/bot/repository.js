import { and, asc, count, eq, gte, isNull, ne } from 'drizzle-orm';
import { botChats, leads, ownerMessages } from '../db/schema.js';

export const createBotRepository = (db) => ({
  /** The conversation and its request: { awaitingQuestion, lastQuestion, lead }. */
  async findChat(id) {
    const [row] = await db
      .select({ chat: botChats, lead: leads })
      .from(botChats)
      .leftJoin(leads, eq(leads.id, botChats.leadId))
      .where(eq(botChats.id, id));
    return { awaitingQuestion: false, lastQuestion: null, ...row?.chat, lead: row?.lead ?? null };
  },

  async saveChat(id, changes) {
    const values = { ...changes, updatedAt: new Date() };
    await db
      .insert(botChats)
      .values({ id, ...values })
      .onConflictDoUpdate({ target: botChats.id, set: values });
  },

  /** Connects the request behind a link to a conversation. A link works once. */
  linkLead(chatId, chatCode, createdSince) {
    return db.transaction(async (tx) => {
      const [lead] = await tx
        .update(leads)
        .set({ chatCode: null })
        .where(and(eq(leads.chatCode, chatCode), gte(leads.createdAt, createdSince)))
        .returning();
      if (!lead) return null;
      const values = { leadId: lead.id, updatedAt: new Date() };
      await tx
        .insert(botChats)
        .values({ id: chatId, ...values })
        .onConflictDoUpdate({ target: botChats.id, set: values });
      return lead;
    });
  },

  findLeadsToAnnounce(createdSince, limit) {
    return db
      .select()
      .from(leads)
      .where(
        and(
          isNull(leads.ownerNotifiedAt),
          ne(leads.status, 'spam'),
          gte(leads.createdAt, createdSince),
        ),
      )
      .orderBy(asc(leads.createdAt))
      .limit(limit);
  },

  async markAnnounced(leadId) {
    await db.update(leads).set({ ownerNotifiedAt: new Date() }).where(eq(leads.id, leadId));
  },

  async saveOwnerMessage(message) {
    await db.insert(ownerMessages).values(message).onConflictDoNothing();
  },

  /** Where an answer of the owner has to go; `chatId` is null until the customer opens the bot. */
  async findRecipient(ownerChatId, messageId) {
    const [message] = await db
      .select({ chatId: ownerMessages.chatId, leadId: ownerMessages.leadId, phone: leads.phone })
      .from(ownerMessages)
      .leftJoin(leads, eq(leads.id, ownerMessages.leadId))
      .where(
        and(eq(ownerMessages.ownerChatId, ownerChatId), eq(ownerMessages.messageId, messageId)),
      );
    if (!message || message.chatId) return message;
    const [chat] = await db
      .select({ id: botChats.id })
      .from(botChats)
      .where(eq(botChats.leadId, message.leadId));
    return { ...message, chatId: chat?.id ?? null };
  },

  async countQuestionsSince(chatId, since) {
    const [row] = await db
      .select({ total: count() })
      .from(ownerMessages)
      .where(and(eq(ownerMessages.chatId, chatId), gte(ownerMessages.createdAt, since)));
    return row.total;
  },
});
