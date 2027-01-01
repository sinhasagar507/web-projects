import { pool } from "../config/db.js";

export function getQueryable(queryable = pool) {
  return queryable;
}

export function withoutUndefined(fields) {
  return Object.fromEntries(
    Object.entries(fields).filter(([, value]) => value !== undefined),
  );
}

export function buildInsertQuery(tableName, fields, returningClause = "*") {
  const entries = Object.entries(withoutUndefined(fields));

  if (entries.length === 0) {
    throw new Error(`No fields provided for insert into ${tableName}`);
  }

  const columns = entries.map(([field]) => field);
  const placeholders = entries.map((_, index) => `$${index + 1}`);
  const values = entries.map(([, value]) => value);

  return {
    text: `
      INSERT INTO ${tableName} (${columns.join(", ")})
      VALUES (${placeholders.join(", ")})
      RETURNING ${returningClause}
    `,
    values,
  };
}

export function buildUpdateByIdQuery(
  tableName,
  id,
  fields,
  returningClause = "*",
) {
  const entries = Object.entries(withoutUndefined(fields));

  if (entries.length === 0) {
    return null;
  }

  const setFragments = entries.map(([field], index) => {
    return `${field} = $${index + 2}`;
  });
  const values = entries.map(([, value]) => value);

  return {
    text: `
      UPDATE ${tableName}
      SET ${setFragments.join(", ")}, updated_at = NOW()
      WHERE id = $1
      RETURNING ${returningClause}
    `,
    values: [id, ...values],
  };
}
