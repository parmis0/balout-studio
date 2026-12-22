---
name: backend-development
description: Production backend implementation covering microservices, Redis caching, background jobs, and observability in NestJS, FastAPI, or Django.
---

# Production Backend Development

## System Reliability & Caching
- Implement Redis caching (Cache-Aside pattern) for read-heavy, infrequently mutated data with explicit TTLs.
- Offload slow operations (emails, webhooks, file processing) to asynchronous background queues with retry/dead-letter policies.
- Design idempotent endpoints (using Idempotency-Key headers) for payment or state-mutating operations.

## Observability & Code Quality
- Use structured JSON logging with correlation/request IDs across service boundaries.
- Expose `/health` (liveness) and `/ready` (readiness checking DB/Redis connectivity) endpoints.
- Keep controllers/routes thin; isolate all business rules inside testable service classes.
- Write unit tests for core domain logic and integration tests for critical API flows.
