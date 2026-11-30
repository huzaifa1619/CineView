-- Module 3: Cinemas, Cinema Halls, and Showtimes tables

CREATE EXTENSION IF NOT EXISTS btree_gist;

CREATE TABLE IF NOT EXISTS cinemas (
  id SERIAL PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  city VARCHAR(80) NOT NULL,
  address VARCHAR(255) NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_cinemas_name_city_lower
  ON cinemas (LOWER(name), LOWER(city));
CREATE INDEX IF NOT EXISTS idx_cinemas_city_active
  ON cinemas (LOWER(city), is_active);

CREATE TABLE IF NOT EXISTS cinema_halls (
  id SERIAL PRIMARY KEY,
  cinema_id INTEGER NOT NULL REFERENCES cinemas(id) ON DELETE CASCADE,
  name VARCHAR(100) NOT NULL,
  total_rows INTEGER NOT NULL CHECK (total_rows > 0 AND total_rows <= 50),
  total_cols INTEGER NOT NULL CHECK (total_cols > 0 AND total_cols <= 50),
  hall_type VARCHAR(40) NOT NULL DEFAULT 'Standard',
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_cinema_halls_cinema_name_lower
  ON cinema_halls (cinema_id, LOWER(name));
CREATE INDEX IF NOT EXISTS idx_cinema_halls_cinema_active
  ON cinema_halls (cinema_id, is_active);

CREATE TABLE IF NOT EXISTS showtimes (
  id SERIAL PRIMARY KEY,
  movie_id INTEGER NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
  hall_id INTEGER NOT NULL REFERENCES cinema_halls(id) ON DELETE CASCADE,
  start_time TIMESTAMPTZ NOT NULL,
  end_time TIMESTAMPTZ NOT NULL,
  base_price NUMERIC(10, 2) NOT NULL CHECK (base_price > 0),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  CHECK (end_time > start_time),
  CONSTRAINT excl_showtimes_no_hall_overlap
    EXCLUDE USING gist (
      hall_id WITH =,
      tstzrange(start_time, end_time, '[)') WITH &&
    )
    WHERE (is_active = TRUE)
);

CREATE INDEX IF NOT EXISTS idx_showtimes_movie_start
  ON showtimes (movie_id, start_time)
  WHERE is_active = TRUE;
CREATE INDEX IF NOT EXISTS idx_showtimes_hall_start
  ON showtimes (hall_id, start_time)
  WHERE is_active = TRUE;
