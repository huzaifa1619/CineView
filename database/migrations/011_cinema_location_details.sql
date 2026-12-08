ALTER TABLE cinemas
  ADD COLUMN latitude DOUBLE PRECISION,
  ADD COLUMN longitude DOUBLE PRECISION,
  ADD COLUMN phone_number VARCHAR(32),
  ADD COLUMN facilities TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],
  ADD CONSTRAINT cinemas_latitude_range CHECK (latitude BETWEEN -90 AND 90),
  ADD CONSTRAINT cinemas_longitude_range CHECK (longitude BETWEEN -180 AND 180),
  ADD CONSTRAINT cinemas_coordinate_pair CHECK ((latitude IS NULL) = (longitude IS NULL));
