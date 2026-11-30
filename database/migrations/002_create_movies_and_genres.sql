-- Module 2: Movies, Genres, and MovieGenres tables

CREATE TABLE IF NOT EXISTS genres (
  id SERIAL PRIMARY KEY,
  name VARCHAR(60) NOT NULL,
  slug VARCHAR(80) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_genres_name_lower ON genres (LOWER(name));
CREATE UNIQUE INDEX IF NOT EXISTS idx_genres_slug_lower ON genres (LOWER(slug));

CREATE TABLE IF NOT EXISTS movies (
  id SERIAL PRIMARY KEY,
  title VARCHAR(200) NOT NULL,
  slug VARCHAR(220) NOT NULL,
  description TEXT NOT NULL,
  duration_minutes INTEGER NOT NULL CHECK (duration_minutes > 0),
  release_date DATE NOT NULL,
  age_rating VARCHAR(20) NOT NULL,
  poster_path VARCHAR(500) NOT NULL,
  backdrop_path VARCHAR(500) NOT NULL,
  trailer_url VARCHAR(500),
  status VARCHAR(20) NOT NULL DEFAULT 'now_showing'
    CHECK (status IN ('now_showing', 'coming_soon', 'inactive')),
  is_featured BOOLEAN NOT NULL DEFAULT FALSE,
  featured_order INTEGER CHECK (featured_order IS NULL OR featured_order > 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_movies_slug_lower ON movies (LOWER(slug));
CREATE INDEX IF NOT EXISTS idx_movies_status ON movies (status);
CREATE INDEX IF NOT EXISTS idx_movies_featured ON movies (is_featured, featured_order) WHERE is_featured = TRUE;

CREATE TABLE IF NOT EXISTS movie_genres (
  movie_id INTEGER NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
  genre_id INTEGER NOT NULL REFERENCES genres(id) ON DELETE CASCADE,
  PRIMARY KEY (movie_id, genre_id)
);

CREATE INDEX IF NOT EXISTS idx_movie_genres_genre_id ON movie_genres (genre_id);
