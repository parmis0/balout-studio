---
name: owasp-api-security
description: Enforce OWASP Top 10 and OWASP API Security Top 10 protections. Use whenever creating or modifying API endpoints, handling user inputs, file uploads, or external requests.
---

# OWASP API & Web Security Standards

## Access Control & Authorization (BOLA / BFLA)
- Never rely solely on client-supplied IDs for resource access; always verify ownership or tenant scope against the authenticated user in the database query (`WHERE id = :id AND user_id = :currentUserId`).
- Enforce function-level authorization (RBAC/ABAC) explicitly on every administrative or sensitive endpoint; deny by default.
- Prevent Mass Assignment by explicitly picking allowed DTO/schema fields; never pass raw `req.body` directly to ORM `create` or `update` methods.

## Injection, SSRF & File Uploads
- Prevent SQL/NoSQL/Command injection by strictly using parameterized queries and avoiding `eval()`, `exec()`, or shell interpolation with user input.
- Prevent SSRF (Server-Side Request Forgery): if fetching user-provided URLs (webhooks, avatars), validate against an allowlist of domains/schemes and block private IP ranges (`127.0.0.1`, `169.254.169.254`, `10.0.0.0/8`, `192.168.0.0/16`).
- Secure file uploads: validate MIME types via magic bytes (not just file extensions), enforce strict file size limits, rename files to random UUIDs, and store them outside the executable web root (e.g., S3/object storage).
