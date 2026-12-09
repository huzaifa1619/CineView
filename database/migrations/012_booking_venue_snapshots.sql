-- Serialize the backfill with application booking and venue writes.
SELECT pg_advisory_xact_lock(724913, 7);

ALTER TABLE bookings
  ADD COLUMN cinema_name VARCHAR(150),
  ADD COLUMN cinema_city VARCHAR(80),
  ADD COLUMN cinema_address VARCHAR(255);

UPDATE bookings b
SET cinema_name = c.name, cinema_city = c.city, cinema_address = c.address
FROM showtimes s
JOIN cinema_halls h ON h.id = s.hall_id
JOIN cinemas c ON c.id = h.cinema_id
WHERE b.showtime_id = s.id;

ALTER TABLE bookings
  ALTER COLUMN cinema_name SET NOT NULL,
  ALTER COLUMN cinema_city SET NOT NULL,
  ALTER COLUMN cinema_address SET NOT NULL;

CREATE FUNCTION snapshot_booking_venue() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  SELECT c.name, c.city, c.address
    INTO STRICT NEW.cinema_name, NEW.cinema_city, NEW.cinema_address
  FROM showtimes s
  JOIN cinema_halls h ON h.id = s.hall_id
  JOIN cinemas c ON c.id = h.cinema_id
  WHERE s.id = NEW.showtime_id;
  RETURN NEW;
END;
$$;

CREATE TRIGGER bookings_snapshot_venue
  BEFORE INSERT ON bookings
  FOR EACH ROW EXECUTE FUNCTION snapshot_booking_venue();
