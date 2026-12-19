const WINDOW = 60_000;

/** Counts messages per conversation in memory; losing the counts at a restart does no harm. */
export function createRateLimit(max) {
  let counts = new Map();
  let windowStart = 0;

  /** 'ok', 'warn' for the first message over the limit, then 'ignore'. */
  return (key) => {
    const now = Date.now();
    if (now - windowStart > WINDOW) {
      counts = new Map();
      windowStart = now;
    }
    const total = (counts.get(key) ?? 0) + 1;
    counts.set(key, total);
    if (total <= max) return 'ok';
    return total === max + 1 ? 'warn' : 'ignore';
  };
}
