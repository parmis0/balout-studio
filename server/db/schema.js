import { sql } from 'drizzle-orm';
import {
  bigint,
  boolean,
  check,
  customType,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { LEAD_STATUSES } from '../../shared/lead-status.js';

// The local database gives back a Uint8Array, PostgreSQL a Buffer.
const bytea = customType({
  dataType: () => 'bytea',
  fromDriver: (value) => Buffer.from(value),
});

const statusList = sql.raw(LEAD_STATUSES.map((status) => `'${status}'`).join(', '));

/** A request for a free visit, sent from the contact form. */
export const leads = pgTable(
  'leads',
  {
    id: uuid().primaryKey().defaultRandom(),
    // Made by the browser: sending the same request twice stores it once.
    requestId: uuid('request_id').notNull().unique(),
    trackingCode: text('tracking_code').notNull().unique(),
    status: text({ enum: LEAD_STATUSES }).notNull().default('new'),
    name: text().notNull(),
    phone: text().notNull(),
    projectType: text('project_type').notNull(),
    area: text(),
    preferredTime: text('preferred_time'),
    message: text(),
    // Result of the price calculator, as shown to the visitor.
    estimate: text(),
    // Secret part of the link that opens the bot; removed when the customer uses it.
    chatCode: text('chat_code').unique(),
    // When the owner got the message about this request.
    ownerNotifiedAt: timestamp('owner_notified_at', { withTimezone: true }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    check('leads_status_check', sql`${table.status} in (${statusList})`),
    index('leads_status_created_at_idx').on(table.status, table.createdAt.desc()),
    index('leads_phone_created_at_idx').on(table.phone, table.createdAt.desc()),
  ],
);

/** Bots connected in the admin panel, at most one per messenger. */
export const bots = pgTable('bots', {
  // 'telegram' or 'bale', see server/bot/platforms.js.
  platform: text().primaryKey(),
  // Locked with SECRET_KEY; null while the token comes from the server's own settings.
  sealedToken: text('sealed_token'),
  // The last known name, so the site has its links before the messenger has answered.
  username: text(),
  // Conversation of the person who gets the requests and questions.
  ownerId: bigint('owner_id', { mode: 'number' }),
  // SHA-256 of the code in the link that makes somebody the owner, and how long it works.
  ownerCodeHash: text('owner_code_hash'),
  ownerCodeUntil: timestamp('owner_code_until', { withTimezone: true }),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/** A customer's conversation with the bot. The id is made by `chatKey`, for example "telegram:123". */
export const botChats = pgTable(
  'bot_chats',
  {
    id: text().primaryKey(),
    leadId: uuid('lead_id').references(() => leads.id, { onDelete: 'set null' }),
    // The next message goes to the owner as it is.
    awaitingQuestion: boolean('awaiting_question').notNull().default(false),
    // The question the bot answered itself, kept for "this did not answer my question".
    lastQuestion: text('last_question'),
    updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('bot_chats_lead_id_idx').on(table.leadId)],
);

/** Messages the bot sent to the owner; a reply to one of them finds its way to the customer here. */
export const ownerMessages = pgTable(
  'owner_messages',
  {
    ownerChatId: text('owner_chat_id').notNull(),
    messageId: integer('message_id').notNull(),
    // 'media' is a photo or file that belongs to the question before it.
    kind: text({ enum: ['lead', 'question', 'media'] }).notNull(),
    chatId: text('chat_id'),
    leadId: uuid('lead_id').references(() => leads.id, { onDelete: 'cascade' }),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [
    primaryKey({ columns: [table.ownerChatId, table.messageId] }),
    index('owner_messages_chat_id_created_at_idx').on(table.chatId, table.createdAt),
    index('owner_messages_lead_id_idx').on(table.leadId),
  ],
);

/** People who may open the admin panel. Made with `npm run admin:create`. */
export const admins = pgTable('admins', {
  id: uuid().primaryKey().defaultRandom(),
  username: text().notNull().unique(),
  passwordHash: text('password_hash').notNull(),
  // The password came from somebody else; nothing else works until it is replaced.
  mustChangePassword: boolean('must_change_password').notNull().default(false),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});

/** The cookie holds the token itself; a copy of this table is of no use to a thief. */
export const adminSessions = pgTable('admin_sessions', {
  tokenHash: text('token_hash').primaryKey(),
  adminId: uuid('admin_id')
    .notNull()
    .references(() => admins.id, { onDelete: 'cascade' }),
  expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
  lastUsedAt: timestamp('last_used_at', { withTimezone: true }).notNull().defaultNow(),
});

/** Keys for a forgotten password (ADMIN_RECOVERY_KEY) that were used, as SHA-256; each works once. */
export const usedRecoveryKeys = pgTable('used_recovery_keys', {
  keyHash: text('key_hash').primaryKey(),
  usedAt: timestamp('used_at', { withTimezone: true }).notNull().defaultNow(),
});

/** History of a request: notes of the team, changes of status and messages sent through the bot. */
export const leadEvents = pgTable(
  'lead_events',
  {
    id: uuid().primaryKey().defaultRandom(),
    leadId: uuid('lead_id')
      .notNull()
      .references(() => leads.id, { onDelete: 'cascade' }),
    kind: text({ enum: ['note', 'status', 'message'] }).notNull(),
    // The note, the message, or the new status.
    text: text().notNull(),
    // A name instead of a reference, so the history outlives the account.
    author: text().notNull(),
    createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => [index('lead_events_lead_id_created_at_idx').on(table.leadId, table.createdAt)],
);

/** Sections of shared/content/defaults.js that were changed in the admin panel. */
export const contentSections = pgTable('content_sections', {
  section: text().primaryKey(),
  value: jsonb().notNull(),
  updatedBy: text('updated_by').notNull(),
  updatedAt: timestamp('updated_at', { withTimezone: true }).notNull().defaultNow(),
});

/**
 * Uploaded photos, as two WebP files each. They live in the database because many hosts empty the disk
 * on every release, and so one backup holds everything.
 */
export const images = pgTable('images', {
  id: uuid().primaryKey().defaultRandom(),
  large: bytea().notNull(),
  small: bytea().notNull(),
  createdBy: text('created_by').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).notNull().defaultNow(),
});
