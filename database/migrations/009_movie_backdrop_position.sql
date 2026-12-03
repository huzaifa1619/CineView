ALTER TABLE movies
  ADD COLUMN backdrop_position_x SMALLINT NOT NULL DEFAULT 50
    CHECK (backdrop_position_x BETWEEN 0 AND 100),
  ADD COLUMN backdrop_position_y SMALLINT NOT NULL DEFAULT 50
    CHECK (backdrop_position_y BETWEEN 0 AND 100);
