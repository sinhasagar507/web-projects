export const TOTAL = 1_000_000;
// 1 bit per checkbox -> 1,000,000 / 8 = 125,000 bytes
export const BYTES = Math.ceil(TOTAL / 8);

// Fixed windows: at most MAX actions every WINDOW_MS
export const RATE_LIMIT = { MAX: 5, WINDOW_MS: 5_000 }; // toggles, per user (or per IP without login)
export const HTTP_RATE_LIMIT = { MAX: 100, WINDOW_MS: 60_000 }; // HTTP requests, per IP

export const REDIS_KEY = "checkboxes";
