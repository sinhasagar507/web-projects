import crypto from "crypto";

export function hashValue(value) {
  return crypto.createHash("sha256").update(value).digest("hex");
}

export function generateOpaqueToken(size = 32) {
  return crypto.randomBytes(size).toString("hex");
}

export function getFutureDate(minutesToAdd) {
  return new Date(Date.now() + minutesToAdd * 60 * 1000);
}
