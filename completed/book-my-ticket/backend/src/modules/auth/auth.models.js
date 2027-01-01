import { pool } from "../../common/config/db.js";

const safeUserSelect = `
  id,
  name,
  email,
  role,
  is_verified,
  created_at,
  updated_at
`;

const fullUserSelect = `
  id,
  name,
  email,
  password_hash,
  role,
  is_verified,
  verification_token_hash,
  verification_token_expires_at,
  refresh_token_hash,
  reset_password_token_hash,
  reset_password_expires_at,
  created_at,
  updated_at
`;

function getQueryable(queryable = pool) {
  return queryable;
}

function buildUpdateStatement(fields, startIndex = 2) {
  const entries = Object.entries(fields).filter(([, value]) => value !== undefined);

  const setFragments = entries.map(([field], index) => {
    return `${field} = $${index + startIndex}`;
  });

  const values = entries.map(([, value]) => value);

  return { setFragments, values };
}

export async function findUserByEmail(email, options = {}) {
  const queryable = getQueryable(options.queryable);
  const selectClause = options.includeSensitive ? fullUserSelect : safeUserSelect;
  const result = await queryable.query(
    `SELECT ${selectClause} FROM users WHERE email = $1 LIMIT 1`,
    [email],
  );

  return result.rows[0] || null;
}

export async function findUserById(id, options = {}) {
  const queryable = getQueryable(options.queryable);
  const selectClause = options.includeSensitive ? fullUserSelect : safeUserSelect;
  const result = await queryable.query(
    `SELECT ${selectClause} FROM users WHERE id = $1 LIMIT 1`,
    [id],
  );

  return result.rows[0] || null;
}

export async function findUserByVerificationTokenHash(tokenHash, options = {}) {
  const queryable = getQueryable(options.queryable);
  const result = await queryable.query(
    `SELECT ${fullUserSelect} FROM users WHERE verification_token_hash = $1 LIMIT 1`,
    [tokenHash],
  );

  return result.rows[0] || null;
}

export async function findUserByResetTokenHash(tokenHash, options = {}) {
  const queryable = getQueryable(options.queryable);
  const result = await queryable.query(
    `SELECT ${fullUserSelect} FROM users WHERE reset_password_token_hash = $1 LIMIT 1`,
    [tokenHash],
  );

  return result.rows[0] || null;
}

export async function createUser(userData, options = {}) {
  const queryable = getQueryable(options.queryable);
  const result = await queryable.query(
    `
      INSERT INTO users (
        name,
        email,
        password_hash,
        role,
        is_verified,
        verification_token_hash,
        verification_token_expires_at,
        refresh_token_hash
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
      RETURNING ${fullUserSelect}
    `,
    [
      userData.name,
      userData.email,
      userData.passwordHash,
      userData.role,
      userData.isVerified,
      userData.verificationTokenHash,
      userData.verificationTokenExpiresAt,
      userData.refreshTokenHash,
    ],
  );

  return result.rows[0];
}

export async function updateUserById(userId, fields, options = {}) {
  const queryable = getQueryable(options.queryable);
  const { setFragments, values } = buildUpdateStatement(fields);

  if (setFragments.length === 0) {
    return findUserById(userId, {
      queryable,
      includeSensitive: Boolean(options.includeSensitive),
    });
  }

  setFragments.push(`updated_at = NOW()`);
  const selectClause = options.includeSensitive ? fullUserSelect : safeUserSelect;
  const result = await queryable.query(
    `
      UPDATE users
      SET ${setFragments.join(", ")}
      WHERE id = $1
      RETURNING ${selectClause}
    `,
    [userId, ...values],
  );

  return result.rows[0] || null;
}

export function toSafeUser(user) {
  if (!user) {
    return null;
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    isVerified: user.is_verified,
    createdAt: user.created_at,
    updatedAt: user.updated_at,
  };
}
