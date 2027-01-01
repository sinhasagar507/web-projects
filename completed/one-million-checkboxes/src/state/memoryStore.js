import { BYTES } from "../config.js";

// Bit i lives in byte i>>3, MSB-first (mask 0x80 >> (i & 7)).
// Same ordering as Redis SETBIT, so the client decodes both backends the same way.
export function createMemoryStore() {
  const bits = new Uint8Array(BYTES);

  return {
    name: "memory",

    async getSnapshot() {
      return Buffer.from(bits);
    },

    async set(index, checked) {
      const byte = index >> 3;
      const mask = 0x80 >> (index & 7);
      if (checked) bits[byte] |= mask;
      else bits[byte] &= ~mask;
    },
  };
}
