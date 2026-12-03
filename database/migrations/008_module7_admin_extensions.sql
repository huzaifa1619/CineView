-- Migration 008: Module 7 Admin Panel & Management System extensions

-- 1. User account activation/deactivation support
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS is_active BOOLEAN NOT NULL DEFAULT TRUE;

CREATE INDEX IF NOT EXISTS idx_users_is_active
  ON users (is_active, role);

-- 2. Optional transparent movie title artwork for HeroCarousel & Admin Movies
ALTER TABLE movies
  ADD COLUMN IF NOT EXISTS title_logo_path TEXT;

-- 3. Optional cinema location image
ALTER TABLE cinemas
  ADD COLUMN IF NOT EXISTS image_path TEXT;

-- 4. Hall supported screening formats (array of format labels)
ALTER TABLE cinema_halls
  ADD COLUMN IF NOT EXISTS supported_formats TEXT[] NOT NULL DEFAULT ARRAY['2D']::TEXT[];

UPDATE cinema_halls
SET supported_formats = CASE
  WHEN hall_type = 'IMAX' THEN ARRAY['IMAX', '3D', '2D']::TEXT[]
  WHEN hall_type = 'Dolby Atmos' THEN ARRAY['Dolby Atmos', '3D', '2D']::TEXT[]
  WHEN hall_type = 'VIP' THEN ARRAY['VIP', '2D']::TEXT[]
  ELSE ARRAY['2D', '3D']::TEXT[]
END
WHERE supported_formats = ARRAY['2D']::TEXT[];

-- 5. Screening format per showtime
ALTER TABLE showtimes
  ADD COLUMN IF NOT EXISTS screening_format VARCHAR(50) NOT NULL DEFAULT '2D';

UPDATE showtimes s
SET screening_format = CASE
  WHEN ch.hall_type IN ('IMAX', 'Dolby Atmos', 'VIP') THEN ch.hall_type
  ELSE '2D'
END
FROM cinema_halls ch
WHERE s.hall_id = ch.id
  AND s.screening_format = '2D';

-- 6. Default per-hall seat category pricing (for Seating Layouts & future showtimes)
CREATE TABLE IF NOT EXISTS hall_category_prices (
  id SERIAL PRIMARY KEY,
  hall_id INTEGER NOT NULL REFERENCES cinema_halls(id) ON DELETE CASCADE,
  category_id INTEGER NOT NULL REFERENCES seat_categories(id) ON DELETE CASCADE,
  price NUMERIC(10, 2) NOT NULL CHECK (price > 0),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (hall_id, category_id)
);

-- Seed default hall_category_prices for existing halls if not present
INSERT INTO hall_category_prices (hall_id, category_id, price)
SELECT
  ch.id,
  sc.id,
  CASE
    WHEN sc.slug = 'vip' THEN
      CASE ch.hall_type WHEN 'IMAX' THEN 2500 WHEN 'VIP' THEN 2400 WHEN 'Dolby Atmos' THEN 2200 ELSE 1800 END
    WHEN sc.slug = 'premium' THEN
      CASE ch.hall_type WHEN 'IMAX' THEN 2100 WHEN 'VIP' THEN 2000 WHEN 'Dolby Atmos' THEN 1800 ELSE 1500 END
    ELSE
      CASE ch.hall_type WHEN 'IMAX' THEN 1800 WHEN 'VIP' THEN 1700 WHEN 'Dolby Atmos' THEN 1500 ELSE 1200 END
  END
FROM cinema_halls ch
CROSS JOIN seat_categories sc
ON CONFLICT (hall_id, category_id) DO NOTHING;

-- 7. Reporting indexes
CREATE INDEX IF NOT EXISTS idx_bookings_created_at
  ON bookings (created_at DESC);

CREATE INDEX IF NOT EXISTS idx_payments_created_status
  ON payments (created_at DESC, payment_status);
