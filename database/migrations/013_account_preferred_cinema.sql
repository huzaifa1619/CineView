ALTER TABLE users
  ADD COLUMN preferred_cinema_id INTEGER REFERENCES cinemas(id) ON DELETE SET NULL;

CREATE INDEX idx_users_preferred_cinema ON users(preferred_cinema_id)
  WHERE preferred_cinema_id IS NOT NULL;
