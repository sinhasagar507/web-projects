CREATE EXTENSION IF NOT EXISTS pgcrypto;

CREATE TABLE IF NOT EXISTS cities (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(100) NOT NULL,
  state VARCHAR(100),
  country VARCHAR(100) NOT NULL DEFAULT 'India',
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS theatres (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  city_id UUID NOT NULL REFERENCES cities(id),
  name VARCHAR(150) NOT NULL,
  address TEXT,
  latitude DECIMAL(10, 7),
  longitude DECIMAL(10, 7),
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS screens (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  theatre_id UUID NOT NULL REFERENCES theatres(id),
  name VARCHAR(100) NOT NULL,
  total_rows INT NOT NULL,
  total_columns INT NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS movies (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  title VARCHAR(255) NOT NULL,
  description TEXT,
  duration_minutes INT NOT NULL,
  language VARCHAR(50) NOT NULL,
  genre VARCHAR(100),
  certificate VARCHAR(20),
  release_date DATE,
  poster_url VARCHAR(500),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS shows (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  movie_id UUID NOT NULL REFERENCES movies(id),
  screen_id UUID NOT NULL REFERENCES screens(id),
  show_date DATE NOT NULL,
  start_time TIME NOT NULL,
  end_time TIME NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'scheduled',
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT shows_status_check CHECK (
    status IN ('scheduled', 'cancelled', 'completed')
  )
);

CREATE TABLE IF NOT EXISTS seat_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  name VARCHAR(80) NOT NULL UNIQUE,
  description TEXT
);

ALTER TABLE seats
  ADD COLUMN IF NOT EXISTS screen_id UUID REFERENCES screens(id),
  ADD COLUMN IF NOT EXISTS seat_category_id UUID REFERENCES seat_categories(id),
  ADD COLUMN IF NOT EXISTS row_label VARCHAR(10),
  ADD COLUMN IF NOT EXISTS seat_number INT,
  ADD COLUMN IF NOT EXISTS is_accessible BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE,
  ADD COLUMN IF NOT EXISTS created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  ADD COLUMN IF NOT EXISTS updated_at TIMESTAMP NOT NULL DEFAULT NOW();

CREATE TABLE IF NOT EXISTS show_seat_prices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  show_id UUID NOT NULL REFERENCES shows(id),
  seat_category_id UUID NOT NULL REFERENCES seat_categories(id),
  price DECIMAL(10, 2) NOT NULL,
  currency VARCHAR(10) NOT NULL DEFAULT 'INR',
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  UNIQUE (show_id, seat_category_id)
);

CREATE TABLE IF NOT EXISTS bookings (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES users(id),
  show_id UUID NOT NULL REFERENCES shows(id),
  booking_reference VARCHAR(40) NOT NULL UNIQUE,
  status VARCHAR(30) NOT NULL DEFAULT 'confirmed',
  subtotal_amount DECIMAL(10, 2) NOT NULL,
  convenience_fee DECIMAL(10, 2) NOT NULL DEFAULT 0,
  tax_amount DECIMAL(10, 2) NOT NULL DEFAULT 0,
  total_amount DECIMAL(10, 2) NOT NULL,
  currency VARCHAR(10) NOT NULL DEFAULT 'INR',
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT bookings_status_check CHECK (
    status IN ('pending', 'confirmed', 'cancelled', 'expired')
  )
);

CREATE TABLE IF NOT EXISTS booking_seats (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  booking_id UUID NOT NULL REFERENCES bookings(id),
  show_id UUID NOT NULL REFERENCES shows(id),
  seat_id INT NOT NULL REFERENCES seats(id),
  price DECIMAL(10, 2) NOT NULL,
  created_at TIMESTAMP NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS seat_locks (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  show_id UUID NOT NULL REFERENCES shows(id),
  seat_id INT NOT NULL REFERENCES seats(id),
  user_id UUID NOT NULL REFERENCES users(id),
  locked_until TIMESTAMP NOT NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'active',
  created_at TIMESTAMP NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMP NOT NULL DEFAULT NOW(),
  CONSTRAINT seat_locks_status_check CHECK (
    status IN ('active', 'released', 'expired')
  )
);

CREATE UNIQUE INDEX IF NOT EXISTS booking_seats_show_seat_unique_idx
  ON booking_seats (show_id, seat_id);

CREATE UNIQUE INDEX IF NOT EXISTS seat_locks_active_show_seat_unique_idx
  ON seat_locks (show_id, seat_id)
  WHERE status = 'active';

CREATE INDEX IF NOT EXISTS shows_movie_id_idx ON shows (movie_id);
CREATE INDEX IF NOT EXISTS shows_screen_id_idx ON shows (screen_id);
CREATE INDEX IF NOT EXISTS seats_screen_id_idx ON seats (screen_id);
CREATE INDEX IF NOT EXISTS bookings_user_id_idx ON bookings (user_id);
CREATE INDEX IF NOT EXISTS booking_seats_booking_id_idx ON booking_seats (booking_id);

INSERT INTO cities (id, name, state, country)
VALUES (
  '11111111-1111-1111-1111-111111111111',
  'Mumbai',
  'Maharashtra',
  'India'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO theatres (id, city_id, name, address, latitude, longitude)
VALUES (
  '22222222-2222-2222-2222-222222222222',
  '11111111-1111-1111-1111-111111111111',
  'ChaiCode Cinema',
  'Starter Demo Theatre',
  19.0760000,
  72.8777000
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO screens (id, theatre_id, name, total_rows, total_columns)
VALUES (
  '33333333-3333-3333-3333-333333333333',
  '22222222-2222-2222-2222-222222222222',
  'Screen 1',
  4,
  5
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO seat_categories (id, name, description)
VALUES (
  '44444444-4444-4444-4444-444444444444',
  'Standard',
  'Default starter seat category'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO movies (
  id,
  title,
  description,
  duration_minutes,
  language,
  genre,
  certificate,
  release_date,
  poster_url,
  is_active
)
VALUES (
  '55555555-5555-5555-5555-555555555555',
  'Dhurandhar The Revenge',
  'Mock movie used for the Book My Ticket starter booking flow.',
  148,
  'Hindi',
  'Action',
  'UA',
  '2026-05-03',
  'https://placehold.co/480x720?text=Dhurandhar',
  TRUE
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO shows (
  id,
  movie_id,
  screen_id,
  show_date,
  start_time,
  end_time,
  status
)
VALUES (
  '66666666-6666-6666-6666-666666666666',
  '55555555-5555-5555-5555-555555555555',
  '33333333-3333-3333-3333-333333333333',
  '2026-05-03',
  '18:30',
  '21:00',
  'scheduled'
)
ON CONFLICT (id) DO NOTHING;

INSERT INTO show_seat_prices (show_id, seat_category_id, price, currency)
VALUES (
  '66666666-6666-6666-6666-666666666666',
  '44444444-4444-4444-4444-444444444444',
  250.00,
  'INR'
)
ON CONFLICT (show_id, seat_category_id) DO NOTHING;

UPDATE seats
SET
  screen_id = '33333333-3333-3333-3333-333333333333',
  seat_category_id = '44444444-4444-4444-4444-444444444444',
  row_label = CHR(65 + ((id - 1) / 5)),
  seat_number = ((id - 1) % 5) + 1,
  is_active = TRUE,
  updated_at = NOW()
WHERE id BETWEEN 1 AND 20
  AND screen_id IS NULL;
