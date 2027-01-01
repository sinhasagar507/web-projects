import { rateLimit } from "express-rate-limit";

function createLimiter(limit, windowMs, message) {
  return rateLimit({
    windowMs,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: {
      success: false,
      message,
    },
  });
}

export const authRegisterLimiter = createLimiter(
  10,
  15 * 60 * 1000,
  "Too many registration attempts. Please try again later.",
);

export const authLoginLimiter = createLimiter(
  10,
  15 * 60 * 1000,
  "Too many login attempts. Please try again later.",
);

export const authForgotPasswordLimiter = createLimiter(
  5,
  15 * 60 * 1000,
  "Too many password reset requests. Please try again later.",
);
