---
name: architecture-patterns
description: Enforce Clean Architecture, Hexagonal (Ports & Adapters), and Domain-Driven Design (DDD) boundaries in backend codebases.
---

# Clean & Hexagonal Architecture Rules

## Dependency Rule
- Source code dependencies must only point inward toward the Domain layer.
- The Domain layer (entities, value objects, domain errors) must have ZERO dependencies on frameworks, ORMs, or HTTP libraries.

## Layer Responsibilities
- **Domain Layer:** Core business rules, entity invariants, and repository interfaces (Ports).
- **Application Layer:** Use-cases/command handlers orchestrating domain objects and transactions.
- **Infrastructure Layer:** Concrete implementations (Adapters) for databases, external APIs, message brokers, and caches.
- **Presentation Layer:** HTTP controllers, GraphQL resolvers, DTOs, and request/response mappers.
