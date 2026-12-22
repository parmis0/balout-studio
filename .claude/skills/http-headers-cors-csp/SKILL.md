---
name: http-headers-cors-csp
description: Configure strict HTTP security headers, CORS policies, CSRF protection, and rate limiting for web backends and APIs.
---

# HTTP Headers, CORS, CSRF & Rate Limiting

## Security Headers & CORS
- Configure strict CORS: never use `Access-Control-Allow-Origin: *` alongside `Access-Control-Allow-Credentials: true`; validate origins against an explicit allowlist.
- Enforce security headers (via Helmet or reverse proxy):
  - `Strict-Transport-Security: max-age=31536000; includeSubDomains; preload`
  - `X-Content-Type-Options: nosniff`
  - `X-Frame-Options: DENY`
  - `Content-Security-Policy` (CSP) restricting script, style, and connect sources.
- Disable framework fingerprinting headers (e.g., `X-Powered-By`).

## CSRF & Abuse Prevention
- Enforce CSRF tokens or double-submit cookies for any state-changing endpoint authenticated via cookies.
- Apply tiered rate limiting (IP + User ID) with exponential backoff on `/login`, `/register`, `/forgot-password`, `/otp`, and expensive search/export endpoints.
