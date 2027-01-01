import { RATE_LIMIT } from "../config.js";

// Redis runs a Lua script as one uninterrupted step (atomic). With separate commands,
// two servers could both read "4 used" and both allow a 5th, or a crash between INCR
// and PEXPIRE could leave a count that never resets.
const TAKE = `
local count = redis.call('INCR', KEYS[1])
if count == 1 then
  redis.call('PEXPIRE', KEYS[1], ARGV[1])
end
return count
`;

// Same take(key) as rateLimit.js, but every server shares the counts.
export function createRedisRateLimiter(redis, { MAX, WINDOW_MS } = RATE_LIMIT) {
  return {
    async take(key) {
      const count = await redis.eval(TAKE, 1, `rl:${key}`, WINDOW_MS);
      return count <= MAX;
    },
  };
}
