import {
  buildInsertQuery,
  buildUpdateByIdQuery,
  getQueryable,
} from "../../common/utils/model.utils.js";

const seatCategorySelect = `
  id,
  name,
  description
`;

const seatSelect = `
  id,
  screen_id,
  seat_category_id,
  row_label,
  seat_number,
  is_accessible,
  is_active,
  created_at,
  updated_at
`;

const showSeatPriceSelect = `
  id,
  show_id,
  seat_category_id,
  price,
  currency,
  created_at,
  updated_at
`;

export async function createSeatCategory(categoryData, options = {}) {
  const queryable = getQueryable(options.queryable);
  const query = buildInsertQuery(
    "seat_categories",
    {
      name: categoryData.name,
      description: categoryData.description,
    },
    seatCategorySelect,
  );
  const result = await queryable.query(query.text, query.values);

  return result.rows[0];
}

export async function findSeatCategories(options = {}) {
  const queryable = getQueryable(options.queryable);
  const result = await queryable.query(
    `SELECT ${seatCategorySelect} FROM seat_categories ORDER BY name ASC`,
  );

  return result.rows;
}

export async function findSeatCategoryById(categoryId, options = {}) {
  const queryable = getQueryable(options.queryable);
  const result = await queryable.query(
    `
      SELECT ${seatCategorySelect}
      FROM seat_categories
      WHERE id = $1
      LIMIT 1
    `,
    [categoryId],
  );

  return result.rows[0] || null;
}

export async function createSeat(seatData, options = {}) {
  const queryable = getQueryable(options.queryable);
  const query = buildInsertQuery(
    "seats",
    {
      screen_id: seatData.screenId,
      seat_category_id: seatData.seatCategoryId,
      row_label: seatData.rowLabel,
      seat_number: seatData.seatNumber,
      is_accessible: seatData.isAccessible,
      is_active: seatData.isActive,
    },
    seatSelect,
  );
  const result = await queryable.query(query.text, query.values);

  return result.rows[0];
}

export async function findSeatsByScreenId(screenId, options = {}) {
  const queryable = getQueryable(options.queryable);
  const result = await queryable.query(
    `
      SELECT ${seatSelect}
      FROM seats
      WHERE screen_id = $1
      ORDER BY row_label ASC, seat_number ASC
    `,
    [screenId],
  );

  return result.rows;
}

export async function findSeatById(seatId, options = {}) {
  const queryable = getQueryable(options.queryable);
  const result = await queryable.query(
    `SELECT ${seatSelect} FROM seats WHERE id = $1 LIMIT 1`,
    [seatId],
  );

  return result.rows[0] || null;
}

export async function updateSeatById(seatId, seatData, options = {}) {
  const queryable = getQueryable(options.queryable);
  const query = buildUpdateByIdQuery(
    "seats",
    seatId,
    {
      screen_id: seatData.screenId,
      seat_category_id: seatData.seatCategoryId,
      row_label: seatData.rowLabel,
      seat_number: seatData.seatNumber,
      is_accessible: seatData.isAccessible,
      is_active: seatData.isActive,
    },
    seatSelect,
  );

  if (!query) {
    return findSeatById(seatId, options);
  }

  const result = await queryable.query(query.text, query.values);

  return result.rows[0] || null;
}

export async function createShowSeatPrice(priceData, options = {}) {
  const queryable = getQueryable(options.queryable);
  const query = buildInsertQuery(
    "show_seat_prices",
    {
      show_id: priceData.showId,
      seat_category_id: priceData.seatCategoryId,
      price: priceData.price,
      currency: priceData.currency,
    },
    showSeatPriceSelect,
  );
  const result = await queryable.query(query.text, query.values);

  return result.rows[0];
}

export async function findShowSeatPricesByShowId(showId, options = {}) {
  const queryable = getQueryable(options.queryable);
  const result = await queryable.query(
    `
      SELECT ${showSeatPriceSelect}
      FROM show_seat_prices
      WHERE show_id = $1
      ORDER BY price ASC
    `,
    [showId],
  );

  return result.rows;
}

export async function findShowSeatPriceByCategory(
  showId,
  seatCategoryId,
  options = {},
) {
  const queryable = getQueryable(options.queryable);
  const result = await queryable.query(
    `
      SELECT ${showSeatPriceSelect}
      FROM show_seat_prices
      WHERE show_id = $1 AND seat_category_id = $2
      LIMIT 1
    `,
    [showId, seatCategoryId],
  );

  return result.rows[0] || null;
}

export async function findShowSeatAvailability(showId, options = {}) {
  const queryable = getQueryable(options.queryable);
  const result = await queryable.query(
    `
      SELECT
        seats.id,
        seats.screen_id,
        seats.seat_category_id,
        seats.row_label,
        seats.seat_number,
        seats.is_accessible,
        seats.is_active,
        seat_categories.name AS category_name,
        show_seat_prices.price,
        show_seat_prices.currency,
        CASE
          WHEN seats.isbooked = 1 OR booking_seats.seat_id IS NOT NULL THEN 'booked'
          WHEN seat_locks.seat_id IS NOT NULL THEN 'locked'
          ELSE 'available'
        END AS status
      FROM shows
      INNER JOIN seats ON seats.screen_id = shows.screen_id
      LEFT JOIN seat_categories ON seat_categories.id = seats.seat_category_id
      LEFT JOIN show_seat_prices
        ON show_seat_prices.show_id = shows.id
        AND show_seat_prices.seat_category_id = seats.seat_category_id
      LEFT JOIN booking_seats
        ON booking_seats.show_id = shows.id
        AND booking_seats.seat_id = seats.id
      LEFT JOIN seat_locks
        ON seat_locks.show_id = shows.id
        AND seat_locks.seat_id = seats.id
        AND seat_locks.status = 'active'
        AND seat_locks.locked_until > NOW()
      WHERE shows.id = $1
        AND seats.is_active = TRUE
      ORDER BY seats.row_label ASC, seats.seat_number ASC
    `,
    [showId],
  );

  return result.rows;
}

export async function findSeatsForBooking(showId, seatIds, options = {}) {
  const queryable = getQueryable(options.queryable);
  const result = await queryable.query(
    `
      SELECT
        seats.id,
        seats.screen_id,
        seats.seat_category_id,
        seats.row_label,
        seats.seat_number,
        seats.isbooked,
        seats.is_accessible,
        seat_categories.name AS category_name,
        show_seat_prices.price,
        show_seat_prices.currency
      FROM shows
      INNER JOIN seats ON seats.screen_id = shows.screen_id
      LEFT JOIN seat_categories ON seat_categories.id = seats.seat_category_id
      LEFT JOIN show_seat_prices
        ON show_seat_prices.show_id = shows.id
        AND show_seat_prices.seat_category_id = seats.seat_category_id
      WHERE shows.id = $1
        AND seats.id = ANY($2::int[])
        AND seats.is_active = TRUE
      ORDER BY seats.id ASC
      FOR UPDATE OF seats
    `,
    [showId, seatIds],
  );

  return result.rows;
}

export async function markLegacySeatsBooked(seatIds, bookedByName, options = {}) {
  const queryable = getQueryable(options.queryable);
  const result = await queryable.query(
    `
      UPDATE seats
      SET
        isbooked = 1,
        name = $2,
        updated_at = NOW()
      WHERE id = ANY($1::int[])
      RETURNING ${seatSelect}
    `,
    [seatIds, bookedByName],
  );

  return result.rows;
}
