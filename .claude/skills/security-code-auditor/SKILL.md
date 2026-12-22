---
name: security-code-auditor
description: Audit existing backend codebases for vulnerabilities, misconfigurations, and logic flaws. Use when reviewing PRs or running a full security audit of the site.
---

# Security Code Audit Checklist

When asked to audit or review code for security, systematically inspect and report findings by severity (Critical, High, Medium, Low) across:
1. **Authentication & Authorization:** Missing auth middleware on routes, IDOR/BOLA vulnerabilities, privilege escalation paths, weak JWT validation.
2. **Input & Data Flow:** Unvalidated inputs, SQL/NoSQL injection, XSS in server-rendered templates, path traversal in file operations, SSRF.
3. **Configuration & Secrets:** Hardcoded secrets, permissive CORS, missing rate limits, debug mode enabled in production configs, verbose stack traces in HTTP responses.
4. **Business Logic:** Race conditions in balance/coupon/inventory updates (missing DB locks or atomic transactions), replayable webhooks (missing HMAC signature + timestamp verification).

For every finding, provide:
- Exact file path and line number.
- Exploit scenario explaining the real-world impact.
- Concrete code patch fixing the vulnerability.
