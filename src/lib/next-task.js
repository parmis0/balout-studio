/** Lets the browser draw and answer the visitor before the script goes on. */
export const nextTask = () =>
  globalThis.scheduler?.yield ? scheduler.yield() : new Promise((resolve) => setTimeout(resolve));
