import { setTimeout as wait } from 'node:timers/promises';

const TIMEOUT = 10_000;
const ATTEMPTS = 3;
const LONGEST_WAIT = 30;

/** `code` is the API's error code, or 0 when there was no answer at all. */
export class BotApiError extends Error {
  constructor(method, { code = 0, description = 'no answer', retryAfter } = {}) {
    super(`${method}: ${code} ${description}`);
    this.code = code;
    this.retryAfter = retryAfter;
  }

  get isTemporary() {
    return this.code === 0 || this.code === 429 || this.code >= 500;
  }
}

/** Calls Bot API methods. Errors never hold the address, because the token is part of it. */
export function createBotApi({ baseUrl, token, fetch = globalThis.fetch }) {
  async function request(method, payload, { timeout = TIMEOUT, signal } = {}) {
    const signals = [AbortSignal.timeout(timeout), signal].filter(Boolean);
    let status;
    let answer;
    try {
      const response = await fetch(`${baseUrl}/bot${token}/${method}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
        signal: AbortSignal.any(signals),
      });
      status = response.status;
      answer = await response.json();
    } catch {
      throw new BotApiError(method, { code: status });
    }
    if (answer.ok) return answer.result;
    throw new BotApiError(method, {
      code: answer.error_code ?? status,
      description: answer.description,
      retryAfter: answer.parameters?.retry_after,
    });
  }

  /** Repeats a call that failed for a passing reason. */
  async function call(method, payload = {}) {
    for (let attempt = 1; ; attempt++) {
      try {
        return await request(method, payload);
      } catch (error) {
        const seconds = error.retryAfter ?? attempt;
        if (!error.isTemporary || attempt === ATTEMPTS || seconds > LONGEST_WAIT) throw error;
        await wait(seconds * 1000);
      }
    }
  }

  return { request, call };
}
