---
name: typescript-node-patterns
description: TypeScript and Node.js backend standards enforcing strict typing, runtime schema validation, and safe async error handling.
---

# TypeScript & Node.js Backend Standards

## Type Safety & Validation
- Assume `strict: true` in `tsconfig.json`; never use `any` (use `unknown` with type guards instead).
- Validate all external inputs and environment variables at startup/runtime using Zod or Valibot, and infer TypeScript types from those schemas.

## Async & Error Handling
- Never leave floating promises unhandled; handle errors centrally in global Express/Fastify/NestJS error middleware.
- Use discriminated unions (`Result<T, E>`) or typed custom `AppError` classes with explicit HTTP status codes for expected domain failures.
- Handle `SIGTERM` and `SIGINT` signals gracefully to close HTTP servers and database pools before process exit.
