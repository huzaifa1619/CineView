-- Use the existing scheduling and booking lock during the historical backfill.
SELECT pg_advisory_xact_lock(724913, 7);

ALTER TABLE bookings ADD COLUMN screening_format VARCHAR(50);

UPDATE bookings b
SET screening_format = s.screening_format
FROM showtimes s
WHERE s.id = b.showtime_id;

ALTER TABLE bookings ALTER COLUMN screening_format SET NOT NULL;

CREATE FUNCTION snapshot_booking_screening_format() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  SELECT s.screening_format INTO STRICT NEW.screening_format
  FROM showtimes s WHERE s.id = NEW.showtime_id;
  RETURN NEW;
END;
$$;

CREATE TRIGGER bookings_snapshot_screening_format
  BEFORE INSERT ON bookings
  FOR EACH ROW EXECUTE FUNCTION snapshot_booking_screening_format();
