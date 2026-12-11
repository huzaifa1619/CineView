ALTER TABLE movies
  ADD COLUMN title_logo_scale SMALLINT NOT NULL DEFAULT 100
    CONSTRAINT movies_title_logo_scale_range CHECK (title_logo_scale BETWEEN 25 AND 150),
  ADD COLUMN title_logo_position_x SMALLINT NOT NULL DEFAULT 0
    CONSTRAINT movies_title_logo_position_x_range CHECK (title_logo_position_x BETWEEN 0 AND 100),
  ADD COLUMN title_logo_position_y SMALLINT NOT NULL DEFAULT 50
    CONSTRAINT movies_title_logo_position_y_range CHECK (title_logo_position_y BETWEEN 0 AND 100);
