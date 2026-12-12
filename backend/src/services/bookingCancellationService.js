const ApiError = require('../utils/ApiError');
const { requireActiveAccount } = require('./accountSessions');
const { withScreeningTransaction } = require('./screeningIntegrity');

function cancellationWindow(start, now) {
  return `${start} >= ${now} + INTERVAL '2 hours'`;
}

const cancellationFields = `
  b.cancelled_at, b.refund_amount, s.start_time - INTERVAL '2 hours' AS cancellation_cutoff,
  ${cancellationWindow('s.start_time', 'statement_timestamp()')} AS in_cancellation_window,
  s.end_time <= statement_timestamp() AS screening_completed`;

function cancellationInfo(row) {
  let reason = null;
  if (row.booking_status === 'cancelled') reason = 'This booking is already cancelled.';
  else if (row.screening_completed) reason = 'This screening has already ended.';
  else if (row.booking_status !== 'confirmed') reason = 'Only confirmed bookings can be cancelled.';
  else if (!row.in_cancellation_window) reason = 'Bookings can be cancelled up to two hours before the screening.';

  return {
    canCancel: !reason,
    reason,
    cutoffAt: row.cancellation_cutoff,
    cancelledAt: row.cancelled_at,
    refundAmount: row.refund_amount == null ? null : Number(row.refund_amount),
  };
}

async function cancelBooking(reference, userId, sessionId) {
  const normalized = String(reference || '').trim().toUpperCase();
  if (!/^CV-[A-Z0-9]{4,12}$/.test(normalized)) throw new ApiError(400, 'Invalid booking reference format.');

  return withScreeningTransaction(async (client) => {
    await requireActiveAccount(client, userId, sessionId, { lock: true });
    const { rows: [booking] } = await client.query(
      `SELECT b.id, b.user_id, b.booking_status, b.reservation_id, ${cancellationFields}
       FROM bookings b JOIN showtimes s ON s.id = b.showtime_id
       WHERE b.booking_reference = $1 FOR UPDATE OF b`, [normalized]);
    if (!booking) throw new ApiError(404, 'Booking not found.');
    if (booking.user_id !== userId) throw new ApiError(403, 'Access denied.');
    const eligibility = cancellationInfo(booking);
    if (!eligibility.canCancel) throw new ApiError(409, eligibility.reason);

    const { rows: [cancelled] } = await client.query(
      `UPDATE bookings SET booking_status = 'cancelled', cancelled_at = statement_timestamp(), refund_amount = total_amount
       WHERE id = $1 RETURNING cancelled_at, refund_amount`, [booking.id]);
    await client.query('UPDATE booking_seats SET released_at = $2 WHERE booking_id = $1', [booking.id, cancelled.cancelled_at]);
    if (booking.reservation_id) {
      // Booking seats already hold the historical seat descriptions and prices.
      await client.query('DELETE FROM reservation_seats WHERE reservation_id = $1', [booking.reservation_id]);
      await client.query("UPDATE seat_reservations SET status = 'cancelled', updated_at = $2 WHERE id = $1",
        [booking.reservation_id, cancelled.cancelled_at]);
    }
    return { status: 'cancelled', cancellation: cancellationInfo({ ...booking, ...cancelled, booking_status: 'cancelled' }) };
  });
}

module.exports = { cancelBooking, cancellationFields, cancellationInfo, cancellationWindow };
