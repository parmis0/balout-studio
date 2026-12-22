---
name: secrets-supply-chain
description: Prevent secret leaks, insecure cryptography, sensitive data exposure in logs, and vulnerable dependencies.
---

# Secrets, Cryptography & Data Privacy

## Secret Management & Logging
- NEVER hardcode API keys, JWT secrets, database URLs, or private keys in source code or commit `.env` files.
- Validate required environment variables at startup and fail fast if missing or using weak default secrets.
- Redact sensitive fields (`password`, `token`, `authorization`, `cookie`, `secret`, `creditCard`, `nationalId`) from all application logs, error trackers (Sentry), and API error responses.

## Cryptography & Dependencies
- Use cryptographically secure random generators (`crypto.randomBytes`, Python `secrets` module) for tokens, OTPs, and nonces—never `Math.random()` or `random`.
- Encrypt sensitive PII at rest using authenticated encryption (`AES-256-GCM`) with managed keys.
- Lock dependency versions (`package-lock.json`, `poetry.lock`, `uv.lock`) and run `npm audit` / `pip-audit` checks before adding new packages.
