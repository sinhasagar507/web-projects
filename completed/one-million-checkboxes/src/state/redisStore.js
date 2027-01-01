import { BYTES, REDIS_KEY } from "../config.js";

export function createRedisStore(redis) {
  return {
    name: "redis",

    async getSnapshot() {
      const buf = await redis.getBuffer(REDIS_KEY);
      const out = Buffer.alloc(BYTES);
      // Missing key -> null. Redis only allocates up to the highest set bit,
      // so a shorter buffer is zero-padded to the full 125,000 bytes.
      if (buf) buf.copy(out, 0, 0, BYTES);
      return out;
    },

    async set(index, checked) {
      await redis.setbit(REDIS_KEY, index, checked ? 1 : 0);
    },
  };
}
