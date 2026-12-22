import { and, count, desc, eq, gte, ne } from 'drizzle-orm';
import { leads } from '../db/schema.js';

const receipt = {
  trackingCode: leads.trackingCode,
  createdAt: leads.createdAt,
  chatCode: leads.chatCode,
};

export const createLeadRepository = (db) => ({
  /** Returns undefined when the request id or the tracking code already exists. */
  async insert(lead) {
    const [row] = await db.insert(leads).values(lead).onConflictDoNothing().returning(receipt);
    return row;
  },

  async findByRequestId(requestId) {
    const [row] = await db.select(receipt).from(leads).where(eq(leads.requestId, requestId));
    return row;
  },

  /** Without spam, so false requests do not lock out the real owner of a number for long. */
  async countByPhoneSince(phone, since) {
    const [row] = await db
      .select({ total: count() })
      .from(leads)
      .where(and(eq(leads.phone, phone), ne(leads.status, 'spam'), gte(leads.createdAt, since)));
    return row.total;
  },

  findLatest(limit) {
    return db.select().from(leads).orderBy(desc(leads.createdAt)).limit(limit);
  },
});
