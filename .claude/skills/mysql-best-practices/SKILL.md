---
name: mysql-best-practices
description: Prevent common MySQL pitfalls regarding character sets, indexing, locking, and query execution plans.
---

# MySQL Engineering Standards

## Schema & Data Types
- Always use `utf8mb4` character set and `utf8mb4_unicode_ci` (or `utf8mb4_0900_ai_ci` in MySQL 8+) collation to support full Unicode/emojis.
- Use `BIGINT UNSIGNED` for auto-increment primary keys and `DECIMAL` (never `FLOAT`/`DOUBLE`) for monetary values.
- Store timestamps in UTC using `DATETIME(6)` or `TIMESTAMP(6)`.

## Query & Locking Optimization
- Avoid `SELECT *`; explicitly list needed columns to enable covering indexes.
- Be mindful of composite index column order (leftmost prefix rule: equality columns first, range columns last).
- Keep transactions short to prevent InnoDB row-lock contention and deadlocks; always access tables in a consistent order.
