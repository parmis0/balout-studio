---
name: database-migrations
description: Safe, zero-downtime database schema migrations for Prisma, Drizzle, TypeORM, Alembic, or Django. Use whenever modifying tables, columns, or indexes.
---

# Zero-Downtime Database Migrations

## Mandatory Safety Rules
- NEVER rename or drop a column/table in a single deployment if active code still references it. Use the Expand-and-Contract pattern:
  1. Expand: Add new nullable column/table and dual-write.
  2. Backfill: Migrate existing data in small batches to avoid table locks.
  3. Contract: Switch reads to the new column, then drop the old one in a subsequent release.
- NEVER add a `NOT NULL` column to an existing table without a safe default value or multi-step backfill.
- Create indexes concurrently (`CREATE INDEX CONCURRENTLY` in Postgres) so write operations are not blocked.
- Always verify that a working down/rollback migration exists before applying changes.
