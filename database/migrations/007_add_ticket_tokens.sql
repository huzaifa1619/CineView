-- Migration 007: Cryptographic ticket verification tokens on bookings

ALTER TABLE bookings
  ADD COLUMN IF NOT EXISTS ticket_token VARCHAR(64);

-- Securely backfill any existing bookings missing a token using core PostgreSQL CSPRNG UUIDs
UPDATE bookings
   SET ticket_token = REPLACE(gen_random_uuid()::text || SUBSTRING(gen_random_uuid()::text, 1, 16), '-', '')
 WHERE ticket_token IS NULL;

ALTER TABLE bookings
  ALTER COLUMN ticket_token SET NOT NULL;

CREATE UNIQUE INDEX IF NOT EXISTS idx_bookings_ticket_token
  ON bookings(ticket_token);
