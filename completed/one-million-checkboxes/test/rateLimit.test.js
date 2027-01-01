import assert from "node:assert/strict";
import { after, describe, test } from "node:test";
import { setTimeout as sleep } from "node:timers/promises";
import { Redis } from "ioredis";
import { createRateLimiter } from "../src/rateLimit.js";
import { createRedisRateLimiter } from "../src/state/redisRateLimit.js";

const LIMIT = { MAX: 5, WINDOW_MS: 300 };
const redis = new Redis(process.env.TEST_REDIS_URL || "redis://localhost:6379/15");
after(() => redis.quit());

const backends = {
  memory: () => createRateLimiter(LIMIT),
  redis: () => createRedisRateLimiter(redis, LIMIT),
};

for (const [name, create] of Object.entries(backends)) {
  describe(`${name} rate limiter`, () => {
    const key = () => `test:${name}:${Math.random()}`;

    test("allows MAX, rejects the next, and resets after the window", async () => {
      const limiter = create();
      const k = key();
      for (let i = 0; i < LIMIT.MAX; i++) assert.equal(await limiter.take(k), true);
      assert.equal(await limiter.take(k), false);
      await sleep(LIMIT.WINDOW_MS + 50);
      assert.equal(await limiter.take(k), true);
    });

    test("counts each key separately", async () => {
      const limiter = create();
      const [a, b] = [key(), key()];
      for (let i = 0; i < LIMIT.MAX; i++) await limiter.take(a);
      assert.equal(await limiter.take(a), false);
      assert.equal(await limiter.take(b), true);
    });
  });
}

test("two Redis limiters share one count, even for simultaneous requests", async () => {
  const [one, two] = [backends.redis(), backends.redis()];
  const k = `test:shared:${Math.random()}`;
  const results = await Promise.all(Array.from({ length: 40 }, (_, i) => (i % 2 ? one : two).take(k)));
  assert.equal(results.filter(Boolean).length, LIMIT.MAX);
});
