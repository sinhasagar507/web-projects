import { pool } from "../../common/config/db.js";
import { ApiError } from "../../common/utils/ApiError.js";
import { generateOpaqueToken } from "../../common/utils/crypto.utils.js";
import { findUserById } from "../auth/auth.models.js";
import { findShowDetailsById } from "../movies/movies.models.js";
import {
  createBooking,
  createBookingSeats,
  findBookedSeatIdsForSeats,
  findBookingSeatsByBookingId,
  findBookingsByUserId,
} from "./bookings.models.js";
import {
  findSeatsForBooking,
  markLegacySeatsBooked,
} from "../seats/seats.models.js";

const CONFIRMED_BOOKING_STATUS = "confirmed";
const DEFAULT_CURRENCY = "INR";

function toMoney(value) {
  return Number(Number(value || 0).toFixed(2));
}

function buildBookingReference() {
  return `BMT-${generateOpaqueToken(6).toUpperCase()}`;
}

function toSeatResponse(seat, fallback = {}) {
  return {
    id: seat.id,
    rowLabel: seat.row_label,
    seatNumber: seat.seat_number,
    category: seat.category_name || fallback.categoryName || null,
    price: toMoney(seat.price ?? fallback.price),
    currency: seat.currency || fallback.currency || DEFAULT_CURRENCY,
  };
}

function toBookingResponse(booking, bookingSeats = [], show = null) {
  return {
    id: booking.id,
    bookingReference: booking.booking_reference,
    status: booking.status,
    userId: booking.user_id,
    showId: booking.show_id,
    subtotalAmount: toMoney(booking.subtotal_amount),
    convenienceFee: toMoney(booking.convenience_fee),
    taxAmount: toMoney(booking.tax_amount),
    totalAmount: toMoney(booking.total_amount),
    currency: booking.currency,
    createdAt: booking.created_at,
    updatedAt: booking.updated_at,
    show: show
      ? {
          id: show.id,
          movieId: show.movie_id,
          movieTitle: show.movie_title,
          theatreName: show.theatre_name,
          screenName: show.screen_name,
          cityName: show.city_name,
          showDate: show.show_date,
          startTime: show.start_time,
          endTime: show.end_time,
        }
      : null,
    seats: bookingSeats.map((seat) => ({
      id: seat.seat_id,
      price: toMoney(seat.price),
      createdAt: seat.created_at,
    })),
  };
}

function assertNoMissingSeats(requestedSeatIds, seats) {
  const foundSeatIds = new Set(seats.map((seat) => Number(seat.id)));
  const missingSeatIds = requestedSeatIds.filter((seatId) => {
    return !foundSeatIds.has(Number(seatId));
  });

  if (missingSeatIds.length > 0) {
    throw new ApiError(400, "One or more seats are invalid for this show", {
      seatIds: missingSeatIds,
    });
  }
}

function assertSeatsArePriced(seats) {
  const unpricedSeatIds = seats
    .filter((seat) => seat.price === null || seat.price === undefined)
    .map((seat) => seat.id);

  if (unpricedSeatIds.length > 0) {
    throw new ApiError(400, "One or more seats do not have show pricing", {
      seatIds: unpricedSeatIds,
    });
  }
}

function assertSeatsNotLegacyBooked(seats) {
  const bookedSeatIds = seats
    .filter((seat) => Number(seat.isbooked) === 1)
    .map((seat) => seat.id);

  if (bookedSeatIds.length > 0) {
    throw new ApiError(409, "One or more seats are already booked", {
      seatIds: bookedSeatIds,
    });
  }
}

async function assertSeatsNotBooked(showId, seatIds, options = {}) {
  const bookedSeatIds = await findBookedSeatIdsForSeats(showId, seatIds, options);

  if (bookedSeatIds.length > 0) {
    throw new ApiError(409, "One or more seats are already booked", {
      seatIds: bookedSeatIds,
    });
  }
}

export async function createUserBooking(userId, bookingRequest) {
  const requestedSeatIds = [...new Set(bookingRequest.seatIds)].sort(
    (a, b) => a - b,
  );
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    const user = await findUserById(userId, { queryable: client });

    if (!user) {
      throw new ApiError(401, "Authenticated user no longer exists");
    }

    const show = await findShowDetailsById(bookingRequest.showId, {
      queryable: client,
    });

    if (!show) {
      throw new ApiError(404, "Show not found");
    }

    if (show.status !== "scheduled") {
      throw new ApiError(400, "Show is not available for booking");
    }

    const seats = await findSeatsForBooking(show.id, requestedSeatIds, {
      queryable: client,
    });

    assertNoMissingSeats(requestedSeatIds, seats);
    assertSeatsArePriced(seats);
    assertSeatsNotLegacyBooked(seats);
    await assertSeatsNotBooked(show.id, requestedSeatIds, { queryable: client });

    const subtotalAmount = toMoney(
      seats.reduce((sum, seat) => sum + Number(seat.price), 0),
    );
    const convenienceFee = 0;
    const taxAmount = 0;
    const totalAmount = toMoney(subtotalAmount + convenienceFee + taxAmount);
    const currency = seats[0]?.currency || DEFAULT_CURRENCY;

    const booking = await createBooking(
      {
        userId,
        showId: show.id,
        bookingReference: buildBookingReference(),
        status: CONFIRMED_BOOKING_STATUS,
        subtotalAmount,
        convenienceFee,
        taxAmount,
        totalAmount,
        currency,
      },
      { queryable: client },
    );

    const bookingSeats = await createBookingSeats(
      seats.map((seat) => ({
        bookingId: booking.id,
        showId: show.id,
        seatId: seat.id,
        price: toMoney(seat.price),
      })),
      { queryable: client },
    );

    await markLegacySeatsBooked(requestedSeatIds, user.name, {
      queryable: client,
    });

    await client.query("COMMIT");

    return {
      booking: {
        ...toBookingResponse(booking, bookingSeats, show),
        seats: seats.map(toSeatResponse),
      },
    };
  } catch (error) {
    await client.query("ROLLBACK");

    if (error.code === "23505") {
      throw new ApiError(409, "One or more seats are already booked");
    }

    throw error;
  } finally {
    client.release();
  }
}

export async function getUserBookings(userId) {
  const user = await findUserById(userId);

  if (!user) {
    throw new ApiError(401, "Authenticated user no longer exists");
  }

  const bookings = await findBookingsByUserId(userId);
  const bookingsWithSeats = await Promise.all(
    bookings.map(async (booking) => {
      const [bookingSeats, show] = await Promise.all([
        findBookingSeatsByBookingId(booking.id),
        findShowDetailsById(booking.show_id),
      ]);

      return toBookingResponse(booking, bookingSeats, show);
    }),
  );

  return {
    bookings: bookingsWithSeats,
  };
}
