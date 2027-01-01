import {
  buildInsertQuery,
  buildUpdateByIdQuery,
  getQueryable,
} from "../../common/utils/model.utils.js";

const bookingSelect = `
  id,
  user_id,
  show_id,
  booking_reference,
  status,
  subtotal_amount,
  convenience_fee,
  tax_amount,
  total_amount,
  currency,
  created_at,
  updated_at
`;

const bookingSeatSelect = `
  id,
  booking_id,
  show_id,
  seat_id,
  price,
  created_at
`;

const seatLockSelect = `
  id,
  show_id,
  seat_id,
  user_id,
  locked_until,
  status,
  created_at,
  updated_at
`;

export async function createBooking(bookingData, options = {}) {
  const queryable = getQueryable(options.queryable);
  const query = buildInsertQuery(
    "bookings",
    {
      user_id: bookingData.userId,
      show_id: bookingData.showId,
      booking_reference: bookingData.bookingReference,
      status: bookingData.status,
      subtotal_amount: bookingData.subtotalAmount,
      convenience_fee: bookingData.convenienceFee,
      tax_amount: bookingData.taxAmount,
      total_amount: bookingData.totalAmount,
      currency: bookingData.currency,
    },
    bookingSelect,
  );
  const result = await queryable.query(query.text, query.values);

  return result.rows[0];
}

export async function findBookingById(bookingId, options = {}) {
  const queryable = getQueryable(options.queryable);
  const result = await queryable.query(
    `SELECT ${bookingSelect} FROM bookings WHERE id = $1 LIMIT 1`,
    [bookingId],
  );

  return result.rows[0] || null;
}

export async function findBookingByReference(bookingReference, options = {}) {
  const queryable = getQueryable(options.queryable);
  const result = await queryable.query(
    `
      SELECT ${bookingSelect}
      FROM bookings
      WHERE booking_reference = $1
      LIMIT 1
    `,
    [bookingReference],
  );

  return result.rows[0] || null;
}

export async function findBookingsByUserId(userId, options = {}) {
  const queryable = getQueryable(options.queryable);
  const result = await queryable.query(
    `
      SELECT ${bookingSelect}
      FROM bookings
      WHERE user_id = $1
      ORDER BY created_at DESC
    `,
    [userId],
  );

  return result.rows;
}

export async function updateBookingById(bookingId, bookingData, options = {}) {
  const queryable = getQueryable(options.queryable);
  const query = buildUpdateByIdQuery(
    "bookings",
    bookingId,
    {
      status: bookingData.status,
      subtotal_amount: bookingData.subtotalAmount,
      convenience_fee: bookingData.convenienceFee,
      tax_amount: bookingData.taxAmount,
      total_amount: bookingData.totalAmount,
      currency: bookingData.currency,
    },
    bookingSelect,
  );

  if (!query) {
    return findBookingById(bookingId, options);
  }

  const result = await queryable.query(query.text, query.values);

  return result.rows[0] || null;
}

export async function createBookingSeat(bookingSeatData, options = {}) {
  const queryable = getQueryable(options.queryable);
  const query = buildInsertQuery(
    "booking_seats",
    {
      booking_id: bookingSeatData.bookingId,
      show_id: bookingSeatData.showId,
      seat_id: bookingSeatData.seatId,
      price: bookingSeatData.price,
    },
    bookingSeatSelect,
  );
  const result = await queryable.query(query.text, query.values);

  return result.rows[0];
}

export async function createBookingSeats(bookingSeats, options = {}) {
  const queryable = getQueryable(options.queryable);

  if (bookingSeats.length === 0) {
    return [];
  }

  const values = [];
  const rows = bookingSeats.map((bookingSeat, index) => {
    const offset = index * 4;
    values.push(
      bookingSeat.bookingId,
      bookingSeat.showId,
      bookingSeat.seatId,
      bookingSeat.price,
    );

    return `($${offset + 1}, $${offset + 2}, $${offset + 3}, $${offset + 4})`;
  });

  const result = await queryable.query(
    `
      INSERT INTO booking_seats (booking_id, show_id, seat_id, price)
      VALUES ${rows.join(", ")}
      RETURNING ${bookingSeatSelect}
    `,
    values,
  );

  return result.rows;
}

export async function findBookingSeatsByBookingId(bookingId, options = {}) {
  const queryable = getQueryable(options.queryable);
  const result = await queryable.query(
    `
      SELECT ${bookingSeatSelect}
      FROM booking_seats
      WHERE booking_id = $1
      ORDER BY created_at ASC
    `,
    [bookingId],
  );

  return result.rows;
}

export async function findBookedSeatIdsByShowId(showId, options = {}) {
  const queryable = getQueryable(options.queryable);
  const result = await queryable.query(
    `
      SELECT seat_id
      FROM booking_seats
      WHERE show_id = $1
    `,
    [showId],
  );

  return result.rows.map((row) => row.seat_id);
}

export async function findBookedSeatIdsForSeats(showId, seatIds, options = {}) {
  const queryable = getQueryable(options.queryable);
  const result = await queryable.query(
    `
      SELECT booking_seats.seat_id
      FROM booking_seats
      INNER JOIN bookings ON bookings.id = booking_seats.booking_id
      WHERE booking_seats.show_id = $1
        AND booking_seats.seat_id = ANY($2::int[])
        AND bookings.status IN ('pending', 'confirmed')
    `,
    [showId, seatIds],
  );

  return result.rows.map((row) => row.seat_id);
}

export async function createSeatLock(seatLockData, options = {}) {
  const queryable = getQueryable(options.queryable);
  const query = buildInsertQuery(
    "seat_locks",
    {
      show_id: seatLockData.showId,
      seat_id: seatLockData.seatId,
      user_id: seatLockData.userId,
      locked_until: seatLockData.lockedUntil,
      status: seatLockData.status,
    },
    seatLockSelect,
  );
  const result = await queryable.query(query.text, query.values);

  return result.rows[0];
}

export async function findActiveSeatLocksByShowId(showId, options = {}) {
  const queryable = getQueryable(options.queryable);
  const result = await queryable.query(
    `
      SELECT ${seatLockSelect}
      FROM seat_locks
      WHERE show_id = $1
        AND status = 'active'
        AND locked_until > NOW()
      ORDER BY created_at ASC
    `,
    [showId],
  );

  return result.rows;
}

export async function updateSeatLockById(seatLockId, seatLockData, options = {}) {
  const queryable = getQueryable(options.queryable);
  const query = buildUpdateByIdQuery(
    "seat_locks",
    seatLockId,
    {
      locked_until: seatLockData.lockedUntil,
      status: seatLockData.status,
    },
    seatLockSelect,
  );

  if (!query) {
    const result = await queryable.query(
      `SELECT ${seatLockSelect} FROM seat_locks WHERE id = $1 LIMIT 1`,
      [seatLockId],
    );

    return result.rows[0] || null;
  }

  const result = await queryable.query(query.text, query.values);

  return result.rows[0] || null;
}
