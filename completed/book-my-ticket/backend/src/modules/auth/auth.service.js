import bcrypt from "bcryptjs";

import { pool } from "../../common/config/db.js";
import { env } from "../../common/config/env.js";
import { ApiError } from "../../common/utils/ApiError.js";
import {
  generateOpaqueToken,
  getFutureDate,
  hashValue,
} from "../../common/utils/crypto.utils.js";
import {
  createAccessToken,
  createRefreshToken,
  verifyRefreshToken,
} from "../../common/utils/jwt.utils.js";
import { sendVerificationEmail } from "../../common/utils/mail.utils.js";
import {
  createUser,
  findUserByEmail,
  findUserById,
  findUserByResetTokenHash,
  findUserByVerificationTokenHash,
  toSafeUser,
  updateUserById,
} from "./auth.models.js";

const PASSWORD_SALT_ROUNDS = 10;

function buildTokenPayload(user) {
  const accessToken = createAccessToken(user);
  const refreshToken = createRefreshToken(user);
  const refreshTokenHash = hashValue(refreshToken);

  return {
    accessToken,
    refreshToken,
    refreshTokenHash,
  };
}

function buildAuthResponse(user, tokens, extras = {}) {
  return {
    user: toSafeUser(user),
    accessToken: tokens.accessToken,
    refreshToken: tokens.refreshToken,
    ...extras,
  };
}

export async function registerUser({ name, email, password, role }) {
  const normalizedEmail = email.toLowerCase();
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const existingUser = await findUserByEmail(normalizedEmail, {
      queryable: client,
      includeSensitive: true,
    });

    if (existingUser) {
      throw new ApiError(409, "A user with this email already exists");
    }

    const passwordHash = await bcrypt.hash(password, PASSWORD_SALT_ROUNDS);
    const verificationToken = generateOpaqueToken();
    const verificationTokenHash = hashValue(verificationToken);
    const verificationTokenExpiresAt = getFutureDate(
      env.auth.verificationTokenTtlMinutes,
    );

    const newUser = await createUser(
      {
        name,
        email: normalizedEmail,
        passwordHash,
        role: role || "customer",
        isVerified: false,
        verificationTokenHash,
        verificationTokenExpiresAt,
        refreshTokenHash: null,
      },
      { queryable: client },
    );

    const tokens = buildTokenPayload(newUser);

    const updatedUser = await updateUserById(
      newUser.id,
      {
        refresh_token_hash: tokens.refreshTokenHash,
      },
      {
        queryable: client,
        includeSensitive: true,
      },
    );

    await sendVerificationEmail({
      email: updatedUser.email,
      name: updatedUser.name,
      token: verificationToken,
    });

    await client.query("COMMIT");

    return buildAuthResponse(updatedUser, tokens, {
      verificationToken:
        env.nodeEnv === "production" ? undefined : verificationToken,
    });
  } catch (error) {
    await client.query("ROLLBACK");
    throw error;
  } finally {
    client.release();
  }
}

export async function verifyUserAccount({ token }) {
  const tokenHash = hashValue(token);
  const user = await findUserByVerificationTokenHash(tokenHash, {
    includeSensitive: true,
  });

  if (!user) {
    throw new ApiError(400, "Verification token is invalid");
  }

  if (!user.verification_token_expires_at || user.verification_token_expires_at < new Date()) {
    throw new ApiError(400, "Verification token has expired");
  }

  const updatedUser = await updateUserById(user.id, {
    is_verified: true,
    verification_token_hash: null,
    verification_token_expires_at: null,
  });

  return {
    user: toSafeUser(updatedUser),
  };
}

export async function loginUser({ email, password }) {
  const normalizedEmail = email.toLowerCase();
  const user = await findUserByEmail(normalizedEmail, {
    includeSensitive: true,
  });

  if (!user) {
    throw new ApiError(401, "Invalid email or password");
  }

  const isPasswordValid = await bcrypt.compare(password, user.password_hash);

  if (!isPasswordValid) {
    throw new ApiError(401, "Invalid email or password");
  }

  const tokens = buildTokenPayload(user);
  const updatedUser = await updateUserById(
    user.id,
    {
      refresh_token_hash: tokens.refreshTokenHash,
    },
    { includeSensitive: true },
  );

  return buildAuthResponse(updatedUser, tokens);
}

export async function refreshUserToken({ refreshToken }) {
  if (!refreshToken) {
    throw new ApiError(400, "Refresh token is required");
  }

  let decodedToken;

  try {
    decodedToken = verifyRefreshToken(refreshToken);
  } catch (error) {
    throw new ApiError(401, error.message || "Invalid refresh token");
  }

  const user = await findUserById(decodedToken.sub, {
    includeSensitive: true,
  });

  if (!user || !user.refresh_token_hash) {
    throw new ApiError(401, "Refresh token is invalid");
  }

  if (user.refresh_token_hash !== hashValue(refreshToken)) {
    throw new ApiError(401, "Refresh token is invalid");
  }

  const tokens = buildTokenPayload(user);
  const updatedUser = await updateUserById(
    user.id,
    {
      refresh_token_hash: tokens.refreshTokenHash,
    },
    { includeSensitive: true },
  );

  return buildAuthResponse(updatedUser, tokens);
}

export async function forgotPassword({ email }) {
  const normalizedEmail = email.toLowerCase();
  const user = await findUserByEmail(normalizedEmail, {
    includeSensitive: true,
  });

  if (user) {
    const resetPasswordToken = generateOpaqueToken();
    const resetPasswordTokenHash = hashValue(resetPasswordToken);
    const resetPasswordExpiresAt = getFutureDate(env.auth.resetTokenTtlMinutes);

    await updateUserById(
      user.id,
      {
        reset_password_token_hash: resetPasswordTokenHash,
        reset_password_expires_at: resetPasswordExpiresAt,
      },
      { includeSensitive: true },
    );

    if (env.nodeEnv !== "production") {
      console.log(
        `Password reset token for ${user.email}: ${resetPasswordToken}`,
      );
    }
  }

  return {
    message:
      "If an account with that email exists, a password reset flow has been started.",
  };
}

export async function resetPassword({ token, newPassword }) {
  const tokenHash = hashValue(token);
  const user = await findUserByResetTokenHash(tokenHash, {
    includeSensitive: true,
  });

  if (!user) {
    throw new ApiError(400, "Password reset token is invalid");
  }

  if (!user.reset_password_expires_at || user.reset_password_expires_at < new Date()) {
    throw new ApiError(400, "Password reset token has expired");
  }

  const passwordHash = await bcrypt.hash(newPassword, PASSWORD_SALT_ROUNDS);

  await updateUserById(
    user.id,
    {
      password_hash: passwordHash,
      reset_password_token_hash: null,
      reset_password_expires_at: null,
      refresh_token_hash: null,
    },
    { includeSensitive: true },
  );

  return {
    message: "Password reset successful",
  };
}

export async function getCurrentUser(userId) {
  const user = await findUserById(userId);

  if (!user) {
    throw new ApiError(404, "User not found");
  }

  return {
    user: toSafeUser(user),
  };
}
