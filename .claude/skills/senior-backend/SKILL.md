---
name: senior-backend
description: Build scalable, secure, and performant backend systems (Node.js, Python, Go, REST, GraphQL, Postgres). Use when designing APIs, optimizing database queries, implementing business logic, or handling authentication/authorization.
---

# Senior Backend Engineering Guidelines

## API Design Standards
- Follow RESTful conventions with proper HTTP methods and status codes (200, 201, 400, 401, 403, 404, 422, 500).
- Enforce strict request/response schema validation at the edge before executing business logic.
- Always implement cursor-based or limit/offset pagination for list endpoints.
- Return standardized, predictable error payloads without leaking stack traces or internal DB details.

## Database & Performance
- Eliminate N+1 query problems using eager loading, joins, or DataLoaders.
- Wrap multi-step write operations in explicit database transactions with proper rollback handling.
- Ensure foreign keys and frequently filtered/sorted columns have appropriate indexes.
- Use connection pooling and avoid holding connections open during external network calls.

## Security (OWASP)
- Never trust client input; sanitize and validate all parameters, headers, and payloads.
- Use parameterized queries/ORM bindings strictly to prevent SQL/NoSQL injection.
- Implement short-lived access tokens, secure refresh token rotation, and Role-Based Access Control (RBAC).
- Apply rate limiting on public and authentication endpoints.
