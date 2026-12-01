-- Migration 006: Confirmed bookings, booking_seats, and simulated payments

CREATE TABLE IF NOT EXISTS bookings (
  id SERIAL PRIMARY KEY,
  booking_reference VARCHAR(16) NOT NULL UNIQUE,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  showtime_id INTEGER NOT NULL REFERENCES showtimes(id) ON DELETE RESTRICT,
  reservation_id INTEGER UNIQUE REFERENCES seat_reservations(id) ON DELETE SET NULL,
  total_amount NUMERIC(10, 2) NOT NULL CHECK (total_amount > 0),
  booking_status VARCHAR(20) NOT NULL DEFAULT 'confirmed'
    CHECK (booking_status IN ('confirmed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  confirmed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_bookings_user ON bookings(user_id);
CREATE INDEX IF NOT EXISTS idx_bookings_showtime ON bookings(showtime_id);

CREATE TABLE IF NOT EXISTS booking_seats (
  id SERIAL PRIMARY KEY,
  booking_id INTEGER NOT NULL REFERENCES bookings(id) ON DELETE CASCADE,
  seat_id INTEGER NOT NULL REFERENCES hall_seats(id) ON DELETE RESTRICT,
  showtime_id INTEGER NOT NULL REFERENCES showtimes(id) ON DELETE RESTRICT,
  row_label VARCHAR(5) NOT NULL,
  seat_number INTEGER NOT NULL CHECK (seat_number > 0),
  seat_category_name VARCHAR(50) NOT NULL,
  seat_price NUMERIC(10, 2) NOT NULL CHECK (seat_price > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (showtime_id, seat_id)
);

CREATE INDEX IF NOT EXISTS idx_booking_seats_booking ON booking_seats(booking_id);

CREATE TABLE IF NOT EXISTS payments (
  id SERIAL PRIMARY KEY,
  booking_id INTEGER REFERENCES bookings(id) ON DELETE SET NULL,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE RESTRICT,
  reservation_id INTEGER NOT NULL REFERENCES seat_reservations(id) ON DELETE RESTRICT,
  transaction_ref VARCHAR(32) NOT NULL UNIQUE,
  payment_method VARCHAR(20) NOT NULL
    CHECK (payment_method IN ('card', 'jazzcash', 'easypaisa')),
  amount NUMERIC(10, 2) NOT NULL CHECK (amount > 0),
  payment_status VARCHAR(20) NOT NULL
    CHECK (payment_status IN ('succeeded', 'failed')),
  failure_reason VARCHAR(255),
  idempotency_key VARCHAR(128) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, idempotency_key)
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_one_success_per_reservation
  ON payments(reservation_id)
  WHERE payment_status = 'succeeded';

CREATE INDEX IF NOT EXISTS idx_payments_user ON payments(user_id);
CREATE INDEX IF NOT EXISTS idx_payments_reservation ON payments(reservation_id);
