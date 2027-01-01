# Requestly API Testing Guide

Use the existing Docker Postgres container and the local backend. No new database install is required.

## Environment

Create a Requestly environment with these variables:

```text
baseUrl = http://localhost:8080
showId = 66666666-6666-6666-6666-666666666666
accessToken =
```

Set `accessToken` after the login request returns `data.accessToken`.

Requestly supports importing Postman collection and environment JSON files. Import these files from this repo:

```text
backend/requestly/book-my-ticket.postman_collection.json
backend/requestly/book-my-ticket.postman_environment.json
```

After import, run `POST login`; the collection test script stores `data.accessToken` into the active environment.

## Preflight

Confirm Docker and database health:

```bash
docker ps --filter name=book-my-ticket-postgres
docker exec book-my-ticket-postgres pg_isready -U postgres -d sql_class_2_db
```

Confirm schema:

```bash
docker exec book-my-ticket-postgres psql -U postgres -d sql_class_2_db -c "SELECT table_name FROM information_schema.tables WHERE table_schema = 'public' ORDER BY table_name;"
```

Start the backend:

```bash
npm run dev
```

## Requestly Requests

### Health

```http
GET {{baseUrl}}/health
```

Expected: `200`.

### Movie Browsing

```http
GET {{baseUrl}}/api/v1/movies
GET {{baseUrl}}/api/v1/movies/dhurandhar-the-revenge
GET {{baseUrl}}/api/v1/movies/shows/{{showId}}/seats
```

Expected: `200`.

### Register

```http
POST {{baseUrl}}/api/v1/auth/register
Content-Type: application/json
```

```json
{
  "name": "Requestly Test User",
  "email": "requestly.test@example.com",
  "password": "password123"
}
```

Expected: `201`.

### Login

```http
POST {{baseUrl}}/api/v1/auth/login
Content-Type: application/json
```

```json
{
  "email": "requestly.test@example.com",
  "password": "password123"
}
```

Expected: `200`. Save `data.accessToken` into the Requestly `accessToken` variable.

### Current User

```http
GET {{baseUrl}}/api/v1/auth/me
Authorization: Bearer {{accessToken}}
```

Expected: `200`.

### Create Booking

```http
POST {{baseUrl}}/api/v1/bookings
Authorization: Bearer {{accessToken}}
Content-Type: application/json
```

```json
{
  "showId": "{{showId}}",
  "seatIds": [1, 2]
}
```

Expected: `201`.

### My Bookings

```http
GET {{baseUrl}}/api/v1/bookings/me
Authorization: Bearer {{accessToken}}
```

Expected: `200`.

## Negative Tests

Run these from Requestly:

```http
POST {{baseUrl}}/api/v1/bookings
```

Expected without `Authorization`: `401`.

```json
{
  "seatIds": [1]
}
```

Expected missing `showId`: `400`.

```json
{
  "showId": "{{showId}}",
  "seatIds": []
}
```

Expected empty seats: `400`.

```json
{
  "showId": "{{showId}}",
  "seatIds": [1, 1]
}
```

Expected duplicate seats in request: `400`.

```json
{
  "showId": "{{showId}}",
  "seatIds": [1, 2]
}
```

Expected after seats are already booked: `409`.

## Database Assertions

```bash
docker exec book-my-ticket-postgres psql -U postgres -d sql_class_2_db -c "SELECT id, user_id, show_id, booking_reference, status, total_amount FROM bookings ORDER BY created_at DESC;"
docker exec book-my-ticket-postgres psql -U postgres -d sql_class_2_db -c "SELECT booking_id, show_id, seat_id, price FROM booking_seats ORDER BY created_at DESC;"
docker exec book-my-ticket-postgres psql -U postgres -d sql_class_2_db -c "SELECT show_id, seat_id, COUNT(*) FROM booking_seats GROUP BY show_id, seat_id HAVING COUNT(*) > 1;"
docker exec book-my-ticket-postgres psql -U postgres -d sql_class_2_db -c "SELECT id, name, isbooked FROM seats WHERE id IN (1, 2);"
```

The duplicate query should return zero rows.

## Automated Senior-Level Flow

Run the repeatable integration flow:

```bash
npm run test:api
```

The script starts the Express app on a random local port, resets booking test data, exercises the critical routes, runs duplicate and concurrency checks, and validates database invariants.
