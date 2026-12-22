---
name: auth-session-hardening
description: Implement production-grade authentication, JWT handling, session management, OAuth2, and password security. Use when building login, signup, token refresh, or MFA flows.
---

# Authentication & Session Hardening

## Passwords & Credentials
- Hash passwords exclusively with `Argon2id` (preferred) or `bcrypt` (cost factor >= 12); never use MD5, SHA-1, or SHA-256 for passwords.
- Enforce minimum password length (>= 10 characters) without arbitrary complexity rules that break password managers, and check against breached password lists if available.
- Return generic error messages on login/password-reset ("Invalid email or password") to prevent user enumeration.

## Tokens & Cookies
- Keep JWT access tokens short-lived (5–15 minutes) and verify `alg`, `iss`, and `aud` claims strictly (reject `alg: none`).
- Store refresh tokens in `HttpOnly`, `Secure`, `SameSite=Strict` (or `Lax`) cookies—never in `localStorage`.
- Implement refresh token rotation with reuse detection (revoke the entire token family if an old refresh token is replayed).
- Regenerate session identifiers immediately after login or privilege elevation to prevent session fixation.
