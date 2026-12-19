import { ApiError } from '../lib/errors.js';

const WINDOW = 15 * 60 * 1000;

/**
 * Limits wrong passwords per account, on top of the limit per address: guessing from many addresses at
 * once does not help. Counted in memory, which is enough for the one process this server runs as.
 */
export function createAttempts(max, window = WINDOW) {
  const counts = new Map();

  return {
    /** Counts before the password is checked, so attempts sent at the same moment count too. */
    take(key) {
      const now = Date.now();
      for (const [other, { until }] of counts) if (until <= now) counts.delete(other);
      const entry = counts.get(key) ?? { total: 0, until: now + window };
      counts.set(key, entry);
      entry.total += 1;
      if (entry.total > max) {
        throw new ApiError(
          429,
          'too_many_attempts',
          'رمز چند بار اشتباه وارد شد. یک ربع دیگر دوباره امتحان کنید.',
        );
      }
    },
    clear: (key) => counts.delete(key),
  };
}
