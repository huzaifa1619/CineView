-- Migration 005: Seat selection, reservations and pricing

-- Seat categories: Standard / Premium / VIP
CREATE TABLE IF NOT EXISTS seat_categories (
  id SERIAL PRIMARY KEY,
  name VARCHAR(50) NOT NULL UNIQUE,
  slug VARCHAR(50) NOT NULL UNIQUE,
  color_hex VARCHAR(10) NOT NULL,
  display_order INTEGER NOT NULL DEFAULT 0,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- Individual seats per hall
CREATE TABLE IF NOT EXISTS hall_seats (
  id SERIAL PRIMARY KEY,
  hall_id INTEGER NOT NULL REFERENCES cinema_halls(id) ON DELETE CASCADE,
  category_id INTEGER NOT NULL REFERENCES seat_categories(id),
  row_label VARCHAR(5) NOT NULL,
  seat_number INTEGER NOT NULL CHECK (seat_number > 0),
  grid_row INTEGER NOT NULL,
  grid_col INTEGER NOT NULL,
  is_aisle BOOLEAN NOT NULL DEFAULT FALSE,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (hall_id, row_label, seat_number)
);
CREATE INDEX IF NOT EXISTS idx_hall_seats_hall ON hall_seats(hall_id) WHERE is_active = TRUE;

-- Price per showtime per category
CREATE TABLE IF NOT EXISTS showtime_seat_prices (
  id SERIAL PRIMARY KEY,
  showtime_id INTEGER NOT NULL REFERENCES showtimes(id) ON DELETE CASCADE,
  category_id INTEGER NOT NULL REFERENCES seat_categories(id),
  price NUMERIC(10,2) NOT NULL CHECK (price > 0),
  UNIQUE (showtime_id, category_id)
);

-- 5-minute temporary seat holds
CREATE TABLE IF NOT EXISTS seat_reservations (
  id SERIAL PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  showtime_id INTEGER NOT NULL REFERENCES showtimes(id) ON DELETE CASCADE,
  status VARCHAR(20) NOT NULL DEFAULT 'active'
    CHECK (status IN ('active', 'expired', 'cancelled', 'confirmed')),
  expires_at TIMESTAMPTZ NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_seat_reservations_user_showtime
  ON seat_reservations(user_id, showtime_id) WHERE status = 'active';
CREATE INDEX IF NOT EXISTS idx_seat_reservations_expires
  ON seat_reservations(expires_at) WHERE status = 'active';

-- Seats held within a reservation
CREATE TABLE IF NOT EXISTS reservation_seats (
  id SERIAL PRIMARY KEY,
  reservation_id INTEGER NOT NULL REFERENCES seat_reservations(id) ON DELETE CASCADE,
  seat_id INTEGER NOT NULL REFERENCES hall_seats(id) ON DELETE CASCADE,
  showtime_id INTEGER NOT NULL REFERENCES showtimes(id) ON DELETE CASCADE,
  price_paid NUMERIC(10,2) NOT NULL CHECK (price_paid > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (showtime_id, seat_id)
);
CREATE INDEX IF NOT EXISTS idx_reservation_seats_reservation
  ON reservation_seats(reservation_id);
