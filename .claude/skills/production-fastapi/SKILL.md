---
name: production-fastapi
description: Enforce production FastAPI architecture with Router/Service/Repository separation, Pydantic v2, Async SQLAlchemy, and Pytest.
---

# Production FastAPI Standards

## Project Structure & Typing
- Organize features by domain modules (`router.py`, `schemas.py`, `service.py`, `models.py`, `dependencies.py`).
- Use Python 3.11+ type hints everywhere and Pydantic v2 (`BaseModel`, `ConfigDict(from_attributes=True)`) for strict I/O validation.
- Inject dependencies cleanly using FastAPI's `Depends()` and `Annotated`.

## Async & Database
- Use `AsyncSession` (SQLAlchemy 2.0 style with `select()`) for all database operations.
- NEVER run synchronous/blocking I/O (like `requests` or heavy CPU tasks) inside `async def` route handlers; use `httpx.AsyncClient` or `run_in_threadpool`.
- Write async integration tests using `pytest-asyncio` and `httpx.AsyncClient` with transactional test isolation.
