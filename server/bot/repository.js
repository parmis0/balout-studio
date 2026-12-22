import { and, asc, count, desc, eq, gt, gte, ne, notExists } from 'drizzle-orm';
import { bots, botChats, leads, ownerMessages } from '../db/schema.js';

export const createBotRepository = (db) => ({
  /* ---------- connected bots ---------- */

  findBots: () => db.select().from(bots),

  async saveBot(platform, changes) {
    const values = { ...changes, updatedAt: new Date() };
    await db
      .insert(bots)
      .values({ platform, ...values })
      .onConflictDoUpdate({ target: bots.platform, set: values });
  },

  /** Makes this conversation the owner's. A code works once, and only for a while. */
  async claimOwner(platform, ownerCodeHash, ownerId) {
    const claimed = await db
      .update(bots)
      .set({ ownerId, ownerCodeHash: null, ownerCodeUntil: null, updatedAt: new Date() })
      .where(
        and(
          eq(bots.platform, platform),
          eq(bots.ownerCodeHash, ownerCodeHash),
          gt(bots.ownerCodeUntil, new Date()),
        ),
      )
      .returning({ platform: bots.platform });
    return claimed.length > 0;
  },

  async removeBot(platform) {
    await db.delete(bots).where(eq(bots.platform, platform));
  },

  /* ---------- conversations ---------- */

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

  /** Conversations that belong to a request, the one used last first. */
  async findChatsOfLead(leadId) {
    const rows = await db
      .select({ id: botChats.id })
      .from(botChats)
      .where(eq(botChats.leadId, leadId))
      .orderBy(desc(botChats.updatedAt));
    return rows.map(({ id }) => id);
  },

  /** Requests this owner has not heard of yet; every messenger has an owner of its own. */
  findLeadsToAnnounce(ownerChatId, createdSince, limit) {
    const announced = db
      .select({ id: ownerMessages.leadId })
      .from(ownerMessages)
      .where(
        and(
          eq(ownerMessages.leadId, leads.id),
          eq(ownerMessages.ownerChatId, ownerChatId),
          eq(ownerMessages.kind, 'lead'),
        ),
      );
    return db
      .select()
      .from(leads)
      .where(
        and(ne(leads.status, 'spam'), gte(leads.createdAt, createdSince), notExists(announced)),
      )
      .orderBy(asc(leads.createdAt))
      .limit(limit);
  },

  async markAnnounced(leadId) {
    await db.update(leads).set({ ownerNotifiedAt: new Date() }).where(eq(leads.id, leadId));
  },

  /** A number that is used again belongs to the newest message, or an answer would reach the wrong customer. */
  async saveOwnerMessage({ ownerChatId, messageId, kind, chatId = null, leadId = null }) {
    const values = { kind, chatId, leadId, createdAt: new Date() };
    await db
      .insert(ownerMessages)
      .values({ ownerChatId, messageId, ...values })
      .onConflictDoUpdate({
        target: [ownerMessages.ownerChatId, ownerMessages.messageId],
        set: values,
      });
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
      .where(eq(botChats.leadId, message.leadId))
      .orderBy(desc(botChats.updatedAt))
      .limit(1);
    return { ...message, chatId: chat?.id ?? null };
  },

  async countQuestionsSince(chatId, since) {
    const [row] = await db
      .select({ total: count() })
      .from(ownerMessages)
      .where(
        and(
          eq(ownerMessages.chatId, chatId),
          eq(ownerMessages.kind, 'question'),
          gte(ownerMessages.createdAt, since),
        ),
      );
    return row.total;
  },
});
