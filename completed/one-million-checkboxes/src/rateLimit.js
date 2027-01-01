import { RATE_LIMIT } from "./config.js";

// Fixed window per key: at most MAX actions per WINDOW_MS.
// The counts live in this process only. With several servers, use redisRateLimit.js.
export function createRateLimiter({ MAX, WINDOW_MS } = RATE_LIMIT) {
  const windows = new Map(); // key -> { count, windowStart }

  // Forget finished windows, otherwise the Map grows forever
  setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of windows) {
      if (now - entry.windowStart >= WINDOW_MS) windows.delete(key);
    }
  }, WINDOW_MS).unref();

  return {
    // async so it can be swapped with the Redis version
    async take(key) {
      const now = Date.now();
      const entry = windows.get(key);

      // First action, or the old window has ended: start a new window
      if (!entry || now - entry.windowStart >= WINDOW_MS) {
        windows.set(key, { count: 1, windowStart: now });
        return true;
      }

      // Same window: reject at the limit, otherwise count it
      if (entry.count >= MAX) return false;
      entry.count += 1;
      return true;
    },
  };
}
