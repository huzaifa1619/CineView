ALTER TABLE bookings
  ADD COLUMN cancelled_at TIMESTAMPTZ,
  ADD COLUMN refund_amount NUMERIC(10, 2),
  ADD CONSTRAINT bookings_simulated_refund_check CHECK (
    (cancelled_at IS NULL AND refund_amount IS NULL)
    OR (cancelled_at IS NOT NULL AND refund_amount IS NOT NULL
        AND booking_status = 'cancelled' AND refund_amount = total_amount)
  );

ALTER TABLE booking_seats ADD COLUMN released_at TIMESTAMPTZ;
CREATE UNIQUE INDEX idx_booking_seats_occupied
  ON booking_seats(showtime_id, seat_id) WHERE released_at IS NULL;
ALTER TABLE booking_seats DROP CONSTRAINT booking_seats_showtime_id_seat_id_key;

CREATE INDEX idx_bookings_refund_date ON bookings(cancelled_at) WHERE refund_amount IS NOT NULL;

CREATE VIEW simulated_revenue_events AS
  SELECT r.showtime_id, p.created_at AS occurred_at, p.amount AS gross, 0::numeric AS refund
  FROM payments p JOIN seat_reservations r ON r.id = p.reservation_id
  WHERE p.payment_status = 'succeeded'
  UNION ALL
  SELECT showtime_id, cancelled_at, 0::numeric, refund_amount
  FROM bookings WHERE refund_amount IS NOT NULL;
