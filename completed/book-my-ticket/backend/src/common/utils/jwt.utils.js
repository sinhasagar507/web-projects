import jwt from "jsonwebtoken";

import { env } from "../config/env.js";
import { ApiError } from "./ApiError.js";

function signToken(payload, secret, expiresIn) {
  return jwt.sign(payload, secret, { expiresIn });
}

export function createAccessToken(user) {
  return signToken(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
      type: "access",
    },
    env.jwt.accessSecret,
    env.jwt.accessExpiresIn,
  );
}

export function createRefreshToken(user) {
  return signToken(
    {
      sub: user.id,
      email: user.email,
      role: user.role,
      type: "refresh",
    },
    env.jwt.refreshSecret,
    env.jwt.refreshExpiresIn,
  );
}

export function verifyAccessToken(token) {
  const decodedToken = jwt.verify(token, env.jwt.accessSecret);

  if (decodedToken.type !== "access") {
    throw new ApiError(401, "Invalid access token");
  }

  return decodedToken;
}

export function verifyRefreshToken(token) {
  const decodedToken = jwt.verify(token, env.jwt.refreshSecret);

  if (decodedToken.type !== "refresh") {
    throw new ApiError(401, "Invalid refresh token");
  }

  return decodedToken;
}
