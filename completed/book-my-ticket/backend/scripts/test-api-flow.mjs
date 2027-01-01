import { pool } from "../src/common/config/db.js";

const SEEDED_SHOW_ID = "66666666-6666-6666-6666-666666666666";
const UNKNOWN_SHOW_ID = "77777777-7777-7777-7777-777777777777";
const TEST_EMAIL_PREFIX = "requestly.test";

let localServer = null;

function assert(condition, message, details = null) {
  if (!condition) {
    const error = new Error(message);
    error.details = details;
    throw error;
  }
}

function logStep(message) {
  console.log(`✓ ${message}`);
}

async function startLocalApiIfNeeded() {
  if (process.env.API_BASE_URL) {
    return process.env.API_BASE_URL.replace(/\/$/, "");
  }

  const [{ default: app }, { errorHandler, notFoundHandler }] =
    await Promise.all([
      import("../src/app.js"),
      import("../src/common/middleware/error.middleware.js"),
    ]);

  app.use(notFoundHandler);
  app.use(errorHandler);

  localServer = app.listen(0, "127.0.0.1");

  await new Promise((resolve, reject) => {
    localServer.once("listening", resolve);
    localServer.once("error", reject);
  });

  const address = localServer.address();

  return `http://127.0.0.1:${address.port}`;
}

async function stopLocalApi() {
  if (!localServer) {
    return;
  }

  await new Promise((resolve, reject) => {
    localServer.close((error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });
}

async function resetTestData() {
  await pool.query("BEGIN");

  try {
    await pool.query("DELETE FROM booking_seats");
    await pool.query("DELETE FROM bookings");
    await pool.query("DELETE FROM seat_locks");
    await pool.query(
      "DELETE FROM users WHERE email LIKE $1",
      [`${TEST_EMAIL_PREFIX}.%@example.com`],
    );
    await pool.query(
      "UPDATE seats SET isbooked = 0, name = NULL WHERE id BETWEEN 1 AND 20",
    );
    await pool.query("COMMIT");
  } catch (error) {
    await pool.query("ROLLBACK");
    throw error;
  }
}

async function request(baseUrl, method, path, options = {}) {
  const headers = {
    accept: "application/json",
    ...options.headers,
  };

  const response = await fetch(`${baseUrl}${path}`, {
    method,
    headers: options.body
      ? {
          "content-type": "application/json",
          ...headers,
        }
      : headers,
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const text = await response.text();
  let body = null;

  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = { raw: text };
    }
  }

  return {
    status: response.status,
    body,
  };
}

function expectStatus(result, expectedStatus, label) {
  assert(
    result.status === expectedStatus,
    `${label}: expected ${expectedStatus}, got ${result.status}`,
    result.body,
  );
}

function bearer(accessToken) {
  return {
    authorization: `Bearer ${accessToken}`,
  };
}

async function assertDatabaseReady() {
  const health = await pool.query("SELECT NOW() AS now");
  assert(Boolean(health.rows[0]?.now), "Database did not return NOW()");

  const requiredTables = [
    "booking_seats",
    "bookings",
    "movies",
    "seat_categories",
    "seats",
    "show_seat_prices",
    "shows",
    "users",
  ];
  const result = await pool.query(
    `
      SELECT table_name
      FROM information_schema.tables
      WHERE table_schema = 'public'
        AND table_name = ANY($1::text[])
    `,
    [requiredTables],
  );
  const foundTables = new Set(result.rows.map((row) => row.table_name));
  const missingTables = requiredTables.filter((table) => !foundTables.has(table));

  assert(
    missingTables.length === 0,
    `Database is missing required tables: ${missingTables.join(", ")}`,
  );

  const seedResult = await pool.query(
    `
      SELECT
        (SELECT COUNT(*) FROM seats) AS seats_count,
        (SELECT COUNT(*) FROM movies) AS movies_count,
        (SELECT COUNT(*) FROM shows WHERE id = $1) AS seeded_show_count,
        (SELECT COUNT(*) FROM show_seat_prices WHERE show_id = $1) AS price_count
    `,
    [SEEDED_SHOW_ID],
  );
  const seed = seedResult.rows[0];

  assert(Number(seed.seats_count) >= 20, "Expected at least 20 seats");
  assert(Number(seed.movies_count) >= 1, "Expected at least one movie");
  assert(Number(seed.seeded_show_count) === 1, "Seeded show is missing");
  assert(Number(seed.price_count) >= 1, "Seeded show price is missing");
}

async function assertNoDuplicateBookedSeats() {
  const result = await pool.query(
    `
      SELECT show_id, seat_id, COUNT(*)
      FROM booking_seats
      GROUP BY show_id, seat_id
      HAVING COUNT(*) > 1
    `,
  );

  assert(result.rows.length === 0, "Duplicate booked seats found", result.rows);
}

async function assertLegacySeatsBooked(seatIds) {
  const result = await pool.query(
    `
      SELECT id, isbooked, name
      FROM seats
      WHERE id = ANY($1::int[])
      ORDER BY id ASC
    `,
    [seatIds],
  );

  assert(
    result.rows.every((row) => Number(row.isbooked) === 1 && row.name),
    "Starter seats table was not updated after booking",
    result.rows,
  );
}

async function run() {
  await assertDatabaseReady();
  logStep("database is reachable and booking schema is present");

  await resetTestData();
  logStep("test data reset");

  const baseUrl = await startLocalApiIfNeeded();
  console.log(`API under test: ${baseUrl}`);

  const health = await request(baseUrl, "GET", "/health");
  expectStatus(health, 200, "health");
  logStep("health route");

  const movies = await request(baseUrl, "GET", "/api/v1/movies");
  expectStatus(movies, 200, "movie list");
  assert(
    Array.isArray(movies.body?.data?.movies) &&
      movies.body.data.movies.length > 0,
    "movie list did not return movies",
    movies.body,
  );
  logStep("movie list route");

  const movieDetail = await request(
    baseUrl,
    "GET",
    "/api/v1/movies/dhurandhar-the-revenge",
  );
  expectStatus(movieDetail, 200, "movie detail");
  logStep("movie detail route");

  const availabilityBefore = await request(
    baseUrl,
    "GET",
    `/api/v1/movies/shows/${SEEDED_SHOW_ID}/seats`,
  );
  expectStatus(availabilityBefore, 200, "seat availability before booking");
  assert(
    availabilityBefore.body?.data?.availableSeatCount >= 20,
    "expected seeded seats to be available before booking",
    availabilityBefore.body,
  );
  logStep("seat availability route");

  const testEmail = `${TEST_EMAIL_PREFIX}.${Date.now()}@example.com`;
  const password = "password123";

  const register = await request(baseUrl, "POST", "/api/v1/auth/register", {
    body: {
      name: "Requestly Test User",
      email: testEmail,
      password,
    },
  });
  expectStatus(register, 201, "register");
  logStep("register route");

  const login = await request(baseUrl, "POST", "/api/v1/auth/login", {
    body: {
      email: testEmail,
      password,
    },
  });
  expectStatus(login, 200, "login");
  const accessToken = login.body?.data?.accessToken;
  assert(Boolean(accessToken), "login did not return accessToken", login.body);
  logStep("login route and token capture");

  const me = await request(baseUrl, "GET", "/api/v1/auth/me", {
    headers: bearer(accessToken),
  });
  expectStatus(me, 200, "me");
  assert(me.body?.data?.user?.email === testEmail, "me returned wrong user");
  logStep("authenticated me route");

  expectStatus(
    await request(baseUrl, "GET", "/api/v1/auth/me"),
    401,
    "me without token",
  );
  expectStatus(
    await request(baseUrl, "POST", "/api/v1/bookings", {
      body: {
        showId: SEEDED_SHOW_ID,
        seatIds: [1],
      },
    }),
    401,
    "create booking without token",
  );
  expectStatus(
    await request(baseUrl, "GET", "/api/v1/bookings/me"),
    401,
    "my bookings without token",
  );
  logStep("protected-route unauthorized checks");

  const validationCases = [
    {
      label: "missing showId",
      body: { seatIds: [1] },
      expectedStatus: 400,
    },
    {
      label: "empty seatIds",
      body: { showId: SEEDED_SHOW_ID, seatIds: [] },
      expectedStatus: 400,
    },
    {
      label: "duplicate seatIds",
      body: { showId: SEEDED_SHOW_ID, seatIds: [1, 1] },
      expectedStatus: 400,
    },
    {
      label: "invalid show uuid",
      body: { showId: "not-a-uuid", seatIds: [1] },
      expectedStatus: 400,
    },
    {
      label: "unknown show uuid",
      body: { showId: UNKNOWN_SHOW_ID, seatIds: [1] },
      expectedStatus: 404,
    },
    {
      label: "invalid seat for show",
      body: { showId: SEEDED_SHOW_ID, seatIds: [999] },
      expectedStatus: 400,
    },
  ];

  for (const validationCase of validationCases) {
    const result = await request(baseUrl, "POST", "/api/v1/bookings", {
      headers: bearer(accessToken),
      body: validationCase.body,
    });
    expectStatus(
      result,
      validationCase.expectedStatus,
      validationCase.label,
    );
  }
  logStep("validation and edge-case checks");

  const booking = await request(baseUrl, "POST", "/api/v1/bookings", {
    headers: bearer(accessToken),
    body: {
      showId: SEEDED_SHOW_ID,
      seatIds: [1, 2],
    },
  });
  expectStatus(booking, 201, "create booking");
  assert(
    booking.body?.data?.booking?.bookingReference,
    "booking reference missing",
    booking.body,
  );
  assert(
    booking.body?.data?.booking?.userId === me.body.data.user.id,
    "booking is not associated with authenticated user",
    booking.body,
  );
  logStep("successful booking");

  expectStatus(
    await request(baseUrl, "POST", "/api/v1/bookings", {
      headers: bearer(accessToken),
      body: {
        showId: SEEDED_SHOW_ID,
        seatIds: [1, 2],
      },
    }),
    409,
    "duplicate booking",
  );
  expectStatus(
    await request(baseUrl, "POST", "/api/v1/bookings", {
      headers: bearer(accessToken),
      body: {
        showId: SEEDED_SHOW_ID,
        seatIds: [2, 3],
      },
    }),
    409,
    "overlapping booking",
  );
  logStep("duplicate booking prevention");

  const concurrencyResults = await Promise.all([
    request(baseUrl, "POST", "/api/v1/bookings", {
      headers: bearer(accessToken),
      body: {
        showId: SEEDED_SHOW_ID,
        seatIds: [3],
      },
    }),
    request(baseUrl, "POST", "/api/v1/bookings", {
      headers: bearer(accessToken),
      body: {
        showId: SEEDED_SHOW_ID,
        seatIds: [3],
      },
    }),
  ]);
  const sortedConcurrencyStatuses = concurrencyResults
    .map((result) => result.status)
    .sort((a, b) => a - b);

  assert(
    sortedConcurrencyStatuses[0] === 201 &&
      sortedConcurrencyStatuses[1] === 409,
    "concurrency test did not produce one success and one conflict",
    concurrencyResults.map((result) => result.body),
  );
  logStep("concurrency duplicate-booking check");

  const myBookings = await request(baseUrl, "GET", "/api/v1/bookings/me", {
    headers: bearer(accessToken),
  });
  expectStatus(myBookings, 200, "my bookings");
  assert(
    myBookings.body?.data?.bookings?.length >= 2,
    "my bookings did not include created bookings",
    myBookings.body,
  );
  logStep("my bookings route");

  const availabilityAfter = await request(
    baseUrl,
    "GET",
    `/api/v1/movies/shows/${SEEDED_SHOW_ID}/seats`,
  );
  expectStatus(availabilityAfter, 200, "seat availability after booking");
  const bookedSeatIds = availabilityAfter.body.data.seats
    .filter((seat) => seat.status === "booked")
    .map((seat) => Number(seat.id));
  assert(
    [1, 2, 3].every((seatId) => bookedSeatIds.includes(seatId)),
    "booked seats were not reflected in availability",
    availabilityAfter.body,
  );
  logStep("availability reflects booked seats");

  await assertNoDuplicateBookedSeats();
  await assertLegacySeatsBooked([1, 2, 3]);
  logStep("database invariants");
}

try {
  await run();
  console.log("API integration flow passed");
} catch (error) {
  console.error("API integration flow failed");
  console.error(error.message);

  if (error.details) {
    console.error(JSON.stringify(error.details, null, 2));
  }

  process.exitCode = 1;
} finally {
  await stopLocalApi();
  await pool.end();
}
