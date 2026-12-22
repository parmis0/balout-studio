import { and, asc, count, desc, eq, gt, lt, ne, or, sql } from 'drizzle-orm';
import { normalizePhone, toLatinDigits } from '../../shared/phone.js';
import { adminSessions, admins, leadEvents, leads, usedRecoveryKeys } from '../db/schema.js';

const listColumns = {
  id: leads.id,
  trackingCode: leads.trackingCode,
  status: leads.status,
  name: leads.name,
  phone: leads.phone,
  projectType: leads.projectType,
  area: leads.area,
  createdAt: leads.createdAt,
};
const detailColumns = {
  ...listColumns,
  preferredTime: leads.preferredTime,
  message: leads.message,
  estimate: leads.estimate,
};

/** Finds the text anywhere in a column; % and _ are ordinary characters. */
const contains = (column, text) =>
  // People type Persian with Arabic letters too.
  sql`translate(${column}, 'يك', 'یک') ilike ${`%${text.replace(/[\\%_]/g, '\\$&')}%`}`;

function matches(search) {
  if (!search) return undefined;
  const text = search.replace(/ي/g, 'ی').replace(/ك/g, 'ک');
  const phone = normalizePhone(search);
  return or(
    contains(leads.name, text),
    contains(leads.area, text),
    contains(leads.projectType, text),
    phone ? contains(leads.phone, phone) : undefined,
    contains(leads.trackingCode, toLatinDigits(search)),
  );
}

export const createAdminRepository = (db) => ({
  /* ---------- accounts ---------- */

  async findAdmin(username) {
    const [admin] = await db.select().from(admins).where(eq(admins.username, username));
    return admin;
  },

  findAdmins: () =>
    db
      .select({
        id: admins.id,
        username: admins.username,
        mustChangePassword: admins.mustChangePassword,
        createdAt: admins.createdAt,
      })
      .from(admins)
      .orderBy(asc(admins.createdAt), asc(admins.id)),

  /** Adds an account, or gives an existing one a new password and signs it out everywhere. */
  saveAdmin(username, passwordHash, { mustChangePassword = false } = {}) {
    return db.transaction(async (tx) => {
      const [admin] = await tx
        .insert(admins)
        .values({ username, passwordHash, mustChangePassword })
        .onConflictDoUpdate({ target: admins.username, set: { passwordHash, mustChangePassword } })
        .returning({ id: admins.id });
      await tx.delete(adminSessions).where(eq(adminSessions.adminId, admin.id));
    });
  },

  async isRecoveryKeyUsed(keyHash) {
    const found = await db
      .select()
      .from(usedRecoveryKeys)
      .where(eq(usedRecoveryKeys.keyHash, keyHash));
    return found.length > 0;
  },

  /** 'done', 'used' for a key that worked before, or 'missing'. Only the first account may be new. */
  recoverAdmin({ keyHash, username, passwordHash }) {
    return db.transaction(async (tx) => {
      const all = await tx.select({ id: admins.id, username: admins.username }).from(admins);
      const known = all.find((admin) => admin.username === username);
      if (!known && all.length) return 'missing';
      const marked = await tx
        .insert(usedRecoveryKeys)
        .values({ keyHash })
        .onConflictDoNothing()
        .returning();
      if (!marked.length) return 'used';
      if (!known) {
        await tx.insert(admins).values({ username, passwordHash });
        return 'done';
      }
      await tx
        .update(admins)
        .set({ passwordHash, mustChangePassword: false })
        .where(eq(admins.id, known.id));
      await tx.delete(adminSessions).where(eq(adminSessions.adminId, known.id));
      return 'done';
    });
  },

  /** Returns false when the password is no longer the one that was checked. */
  changePassword({ id, passwordHash: checkedHash }, passwordHash) {
    return db.transaction(async (tx) => {
      const changed = await tx
        .update(admins)
        .set({ passwordHash, mustChangePassword: false })
        .where(and(eq(admins.id, id), eq(admins.passwordHash, checkedHash)))
        .returning({ id: admins.id });
      if (!changed.length) return false;
      await tx.delete(adminSessions).where(eq(adminSessions.adminId, id));
      return true;
    });
  },

  /** 'removed', 'missing', or 'last': somebody has to be able to sign in. Ends its sessions too. */
  removeAdmin(id) {
    return db.transaction(async (tx) => {
      // Locked, so two people cannot remove each other at the same moment.
      const all = await tx
        .select({ id: admins.id })
        .from(admins)
        .orderBy(asc(admins.id))
        .for('update');
      if (!all.some((admin) => admin.id === id)) return 'missing';
      if (all.length === 1) return 'last';
      await tx.delete(admins).where(eq(admins.id, id));
      return 'removed';
    });
  },

  /** Returns false when the password was changed, or the account removed, since it was checked. */
  addSession({ admin, tokenHash, expiresAt }) {
    return db.transaction(async (tx) => {
      const [current] = await tx
        .select({ passwordHash: admins.passwordHash })
        .from(admins)
        .where(eq(admins.id, admin.id))
        .for('update');
      if (current?.passwordHash !== admin.passwordHash) return false;
      await tx.delete(adminSessions).where(lt(adminSessions.expiresAt, new Date()));
      await tx.insert(adminSessions).values({ adminId: admin.id, tokenHash, expiresAt });
      return true;
    });
  },

  /** `usedSince`: a session that was not used for long has ended as well. */
  async findSession(tokenHash, usedSince) {
    const [session] = await db
      .select({
        id: admins.id,
        username: admins.username,
        mustChangePassword: admins.mustChangePassword,
        lastUsedAt: adminSessions.lastUsedAt,
      })
      .from(adminSessions)
      .innerJoin(admins, eq(admins.id, adminSessions.adminId))
      .where(
        and(
          eq(adminSessions.tokenHash, tokenHash),
          gt(adminSessions.expiresAt, new Date()),
          gt(adminSessions.lastUsedAt, usedSince),
        ),
      );
    return session;
  },

  async touchSession(tokenHash) {
    await db
      .update(adminSessions)
      .set({ lastUsedAt: new Date() })
      .where(eq(adminSessions.tokenHash, tokenHash));
  },

  async countSessions(adminId, usedSince) {
    const [{ total }] = await db
      .select({ total: count() })
      .from(adminSessions)
      .where(
        and(
          eq(adminSessions.adminId, adminId),
          gt(adminSessions.expiresAt, new Date()),
          gt(adminSessions.lastUsedAt, usedSince),
        ),
      );
    return total;
  },

  async removeOtherSessions(adminId, tokenHash) {
    await db
      .delete(adminSessions)
      .where(and(eq(adminSessions.adminId, adminId), ne(adminSessions.tokenHash, tokenHash)));
  },

  async removeSession(tokenHash) {
    await db.delete(adminSessions).where(eq(adminSessions.tokenHash, tokenHash));
  },

  /* ---------- requests ---------- */

  async findLeads({ status, search, limit, offset }) {
    // Spam is only shown when it is asked for.
    const filter = and(
      status ? eq(leads.status, status) : ne(leads.status, 'spam'),
      matches(search),
    );
    const [rows, [{ total }]] = await Promise.all([
      db
        .select(listColumns)
        .from(leads)
        .where(filter)
        .orderBy(desc(leads.createdAt), desc(leads.id))
        .limit(limit)
        .offset(offset),
      db.select({ total: count() }).from(leads).where(filter),
    ]);
    return { rows, total };
  },

  /** { new: 3, visit: 1, ... } */
  async countByStatus() {
    const rows = await db
      .select({ status: leads.status, total: count() })
      .from(leads)
      .groupBy(leads.status);
    return Object.fromEntries(rows.map(({ status, total }) => [status, total]));
  },

  /** Requests per day in Iran, without spam: [{ day: '2026-12-22', total: 3 }]. Days without any are missing. */
  countByDay(since) {
    const day = sql`to_char(${leads.createdAt} at time zone 'Asia/Tehran', 'YYYY-MM-DD')`;
    return db
      .select({ day: day.as('day'), total: count() })
      .from(leads)
      .where(and(ne(leads.status, 'spam'), gt(leads.createdAt, since)))
      .groupBy(sql`1`);
  },

  async findLead(id) {
    const [[lead], events] = await Promise.all([
      db.select(detailColumns).from(leads).where(eq(leads.id, id)),
      db
        .select({
          id: leadEvents.id,
          kind: leadEvents.kind,
          text: leadEvents.text,
          author: leadEvents.author,
          createdAt: leadEvents.createdAt,
        })
        .from(leadEvents)
        .where(eq(leadEvents.leadId, id))
        .orderBy(asc(leadEvents.createdAt)),
    ]);
    return lead && { ...lead, events };
  },

  /** Returns false when there is no such request. The same status again leaves no trace. */
  setStatus(id, status, author) {
    return db.transaction(async (tx) => {
      const [lead] = await tx
        .select({ status: leads.status })
        .from(leads)
        .where(eq(leads.id, id))
        .for('update');
      if (!lead) return false;
      if (lead.status === status) return true;
      await tx.update(leads).set({ status, updatedAt: new Date() }).where(eq(leads.id, id));
      await tx.insert(leadEvents).values({ leadId: id, kind: 'status', text: status, author });
      return true;
    });
  },

  async addNote(leadId, text, author) {
    await db.insert(leadEvents).values({ leadId, kind: 'note', text, author });
  },

  async addMessage(leadId, text, author) {
    await db.insert(leadEvents).values({ leadId, kind: 'message', text, author });
  },

  /** Only notes can be removed; changes of status stay in the history. */
  async removeNote(leadId, noteId) {
    const removed = await db
      .delete(leadEvents)
      .where(
        and(eq(leadEvents.id, noteId), eq(leadEvents.leadId, leadId), eq(leadEvents.kind, 'note')),
      )
      .returning({ id: leadEvents.id });
    return removed.length > 0;
  },
});
