import "dotenv/config";

function toNumber(value, fallback) {
  const parsedValue = Number(value);
  return Number.isFinite(parsedValue) ? parsedValue : fallback;
}

function toBoolean(value, fallback = false) {
  if (value === undefined) {
    return fallback;
  }

  return String(value).toLowerCase() === "true";
}

export const env = {
  nodeEnv: process.env.NODE_ENV || "development",
  port: toNumber(process.env.PORT, 8080),
  clientOrigin: process.env.CLIENT_ORIGIN || "http://localhost:3000",
  appBaseUrl: process.env.APP_BASE_URL || "http://localhost:8080",
  db: {
    host: process.env.DB_HOST || "localhost",
    port: toNumber(process.env.DB_PORT, 5433),
    user: process.env.DB_USER || "postgres",
    password: process.env.DB_PASSWORD || "postgres",
    name: process.env.DB_NAME || "sql_class_2_db",
  },
  jwt: {
    accessSecret:
      process.env.JWT_ACCESS_SECRET || "development-access-secret",
    refreshSecret:
      process.env.JWT_REFRESH_SECRET || "development-refresh-secret",
    accessExpiresIn: process.env.JWT_ACCESS_EXPIRES_IN || "15m",
    refreshExpiresIn: process.env.JWT_REFRESH_EXPIRES_IN || "7d",
  },
  auth: {
    verificationTokenTtlMinutes: toNumber(
      process.env.VERIFICATION_TOKEN_TTL_MINUTES,
      60,
    ),
    resetTokenTtlMinutes: toNumber(
      process.env.RESET_TOKEN_TTL_MINUTES,
      15,
    ),
  },
  mail: {
    from: process.env.MAIL_FROM || "no-reply@bookmyticket.local",
    host: process.env.MAIL_HOST || "",
    port: toNumber(process.env.MAIL_PORT, 587),
    secure: toBoolean(process.env.MAIL_SECURE),
    user: process.env.MAIL_USER || "",
    password: process.env.MAIL_PASSWORD || "",
  },
};
