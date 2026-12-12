'use strict';
const crypto = require('crypto');
const db = require('../config/db');
const ApiError = require('../utils/ApiError');
const { cancellationFields, cancellationInfo } = require('./bookingCancellationService');
const { requireActiveAccount } = require('./accountSessions');
const { lockScreeningWrites, requireBookableScreening } = require('./screeningIntegrity');
const reservationService = require('./reservationService');

const REF_ALPHABET = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';

function generateBookingReference() {
  const bytes = crypto.randomBytes(6);
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += REF_ALPHABET[bytes[i] % REF_ALPHABET.length];
  }
  return `CV-${code}`;
}

function generateTransactionRef() {
  const rand = crypto.randomBytes(4).toString('hex').toUpperCase();
  return `TXN-${Date.now().toString(36).toUpperCase()}-${rand}`;
}

function generateTicketToken() {
  return crypto.randomBytes(24).toString('hex');
}

/**
 * Validates simulated payment inputs and returns deterministic outcome.
 * Never logs or persists sensitive card/wallet credentials.
 */
function evaluateSimulatedPayment(paymentMethod, details = {}) {
  if (!['card', 'jazzcash', 'easypaisa'].includes(paymentMethod)) {
    throw new ApiError(400, 'Unsupported payment method.');
  }

  if (paymentMethod === 'card') {
    const holder = String(details.cardholderName || '').trim();
    const digits = String(details.cardNumber || '').replace(/\s+/g, '');
    const expiry = String(details.expiry || '').trim();
    const cvv = String(details.cvv || '').trim();

    if (holder.length < 2) {
      throw new ApiError(400, 'Please enter a valid cardholder name.');
    }
    if (!/^\d{16}$/.test(digits)) {
      throw new ApiError(400, 'Card number must be 16 digits.');
    }
    const expMatch = /^(\d{2})\/(\d{2})$/.exec(expiry);
    if (!expMatch) {
      throw new ApiError(400, 'Expiry date must be in MM/YY format.');
    }
    const month = parseInt(expMatch[1], 10);
    const year = 2000 + parseInt(expMatch[2], 10);
    if (month < 1 || month > 12) {
      throw new ApiError(400, 'Invalid expiry month.');
    }
    const now = new Date();
    const expEnd = new Date(year, month, 0, 23, 59, 59, 999);
    if (expEnd < now) {
      throw new ApiError(400, 'Card has expired. Please use a valid future expiry date.');
    }
    if (!/^\d{3}$/.test(cvv)) {
      throw new ApiError(400, 'CVV must be a 3-digit code.');
    }

    if (digits === '4242424242424242') {
      return { approved: true, failureReason: null };
    }
    if (digits === '4000000000000002') {
      return { approved: false, failureReason: 'Card declined by test issuer.' };
    }
    throw new ApiError(400, 'Unsupported card number. Please use the provided test card credentials.');
  }

  // JazzCash or Easypaisa
  const mobile = String(details.mobileNumber || '').replace(/[\s-]+/g, '');
  const code = String(details.verificationCode || '').trim();

  if (!/^03\d{9}$/.test(mobile)) {
    throw new ApiError(400, 'Mobile number must be a valid 11-digit Pakistani number (03XXXXXXXXX).');
  }
  if (!/^\d{6}$/.test(code)) {
    throw new ApiError(400, 'Verification code must be 6 digits.');
  }
  if (code !== '123456') {
    throw new ApiError(400, 'Invalid verification code. Please use the demo code 123456.');
  }

  if (mobile === '03000000001') {
    return { approved: true, failureReason: null };
  }
  if (mobile === '03000000002') {
    return { approved: false, failureReason: 'Mobile wallet payment declined.' };
  }
  throw new ApiError(
    400,
    'Unsupported test mobile number. Please use 03000000001 (success) or 03000000002 (declined).'
  );
}

/**
 * Returns the authenticated user's active reservation & checkout summary for a showtime.
 */
async function getCheckoutSummaryByShowtime(showtimeId, userId) {
  const activeRes = await db.query(
    `SELECT id
       FROM seat_reservations
      WHERE user_id = $1 AND showtime_id = $2 AND status = 'active' AND expires_at > NOW()
      ORDER BY created_at DESC
      LIMIT 1`,
    [userId, showtimeId]
  );

  if (activeRes.rows.length === 0) {
    throw new ApiError(410, 'Your seat reservation has expired or was not found. Please select seats again.');
  }

  await requireBookableScreening(db, showtimeId);
  return reservationService.getReservation(activeRes.rows[0].id, userId);
}

/**
 * Fetches full confirmed booking details by booking_reference (owner-only).
 */
async function getBookingByReference(bookingReference, userId, conn = db) {
  const normalizedRef = String(bookingReference || '').trim().toUpperCase();
  if (!/^CV-[A-Z0-9]{4,12}$/.test(normalizedRef)) {
    throw new ApiError(400, 'Invalid booking reference format.');
  }

  const bookingRes = await conn.query(
    `SELECT b.id, b.booking_reference, b.user_id, b.showtime_id, b.reservation_id,
            b.total_amount, b.booking_status, b.created_at, b.confirmed_at, ${cancellationFields},
            s.start_time, s.end_time, s.screening_format,
            ch.name AS hall_name, ch.hall_type,
            b.cinema_name, b.cinema_city, b.cinema_address,
            m.id    AS movie_id, m.title AS movie_title,
            m.poster_path AS movie_poster_path,
            m.duration_minutes AS movie_duration_minutes,
            m.age_rating AS movie_age_rating,
            COALESCE(
              (SELECT JSON_AGG(g.name ORDER BY g.name)
                 FROM movie_genres mg
                 JOIN genres g ON g.id = mg.genre_id
                WHERE mg.movie_id = m.id),
              '[]'::json
            ) AS movie_genres,
            p.transaction_ref, p.payment_method, p.payment_status, p.created_at AS paid_at
       FROM bookings b
       JOIN showtimes s      ON s.id  = b.showtime_id
       JOIN cinema_halls ch  ON ch.id = s.hall_id
       JOIN movies m         ON m.id  = s.movie_id
       LEFT JOIN payments p  ON p.booking_id = b.id AND p.payment_status = 'succeeded'
      WHERE UPPER(b.booking_reference) = $1
      LIMIT 1`,
    [normalizedRef]
  );

  if (bookingRes.rows.length === 0) {
    throw new ApiError(404, 'Booking not found.');
  }

  const row = bookingRes.rows[0];
  if (row.user_id !== userId) {
    throw new ApiError(403, 'Access denied.');
  }

  const seatsRes = await conn.query(
    `SELECT id, seat_id, row_label, seat_number, seat_category_name, seat_price
       FROM booking_seats
      WHERE booking_id = $1
      ORDER BY row_label ASC, seat_number ASC`,
    [row.id]
  );

  return {
    id: row.id,
    bookingReference: row.booking_reference,
    status: row.booking_status,
    cancellation: cancellationInfo(row),
    totalAmount: Number(row.total_amount),
    createdAt: row.created_at,
    confirmedAt: row.confirmed_at,
    payment: {
      transactionRef: row.transaction_ref,
      method: row.payment_method,
      status: row.payment_status || 'succeeded',
      paidAt: row.paid_at,
    },
    movie: {
      id: row.movie_id,
      title: row.movie_title,
      posterPath: row.movie_poster_path,
      durationMinutes: row.movie_duration_minutes,
      ageRating: row.movie_age_rating,
      genres: Array.isArray(row.movie_genres) ? row.movie_genres : [],
    },
    showtime: {
      id: row.showtime_id,
      startTime: row.start_time,
      endTime: row.end_time,
      cinemaName: row.cinema_name,
      cinemaCity: row.cinema_city,
      cinemaAddress: row.cinema_address,
      hallName: row.hall_name,
      hallType: row.hall_type,
      screeningFormat: row.screening_format,
    },
    seats: seatsRes.rows.map((s) => ({
      id: s.id,
      seatId: s.seat_id,
      rowLabel: s.row_label,
      seatNumber: s.seat_number,
      categoryName: s.seat_category_name,
      price: Number(s.seat_price),
    })),
  };
}

/**
 * Atomically simulates payment and converts an active reservation into a confirmed booking.
 * Enforces idempotency, reservation expiry, ownership, DB price calculation, and row locking.
 */
async function simulatePayment({ userId, reservationId, paymentMethod, idempotencyKey, paymentDetails, sessionId }) {
  const cleanKey = String(idempotencyKey || '').trim();
  if (!cleanKey || cleanKey.length > 128) {
    throw new ApiError(400, 'A valid idempotencyKey is required.');
  }
  if (!reservationId || Number(reservationId) <= 0) {
    throw new ApiError(400, 'Valid reservationId is required.');
  }

  // Validate payment fields & deterministic outcome before opening write transaction
  const outcome = evaluateSimulatedPayment(paymentMethod, paymentDetails);

  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    await lockScreeningWrites(client);
    await requireActiveAccount(client, userId, sessionId, { lock: true });

    // Recheck idempotency after acquiring the shared write lock.
    const existingPayRes = await client.query(
      `SELECT p.id, p.booking_id, p.payment_status, p.failure_reason, p.transaction_ref,
              b.booking_reference
         FROM payments p
         LEFT JOIN bookings b ON b.id = p.booking_id
        WHERE p.user_id = $1 AND p.idempotency_key = $2
        LIMIT 1`,
      [userId, cleanKey]
    );

    if (existingPayRes.rows.length > 0) {
      await client.query('COMMIT');
      const prev = existingPayRes.rows[0];
      if (prev.payment_status === 'succeeded' && prev.booking_reference) {
        const booking = await getBookingByReference(prev.booking_reference, userId, client);
        return {
          success: true,
          idempotent: true,
          booking,
        };
      }
      return {
        success: false,
        statusCode: 402,
        message: 'Payment declined. Your seats are still reserved. Please try again or select another payment method.',
        failureReason: prev.failure_reason,
        transactionRef: prev.transaction_ref,
      };
    }

    // 1. Lock reservation row FOR UPDATE
    const resRes = await client.query(
      `SELECT id, user_id, showtime_id, status, expires_at
         FROM seat_reservations
        WHERE id = $1
        FOR UPDATE`,
      [reservationId]
    );
    if (resRes.rows.length === 0) {
      throw new ApiError(404, 'Reservation not found.');
    }
    const reservation = resRes.rows[0];

    // 2. Ownership check
    if (reservation.user_id !== userId) {
      throw new ApiError(403, 'Access denied.');
    }

    // 3. If already confirmed (e.g. concurrent tab/refresh), return existing booking idempotently
    if (reservation.status === 'confirmed') {
      const existingBookingRes = await client.query(
        `SELECT booking_reference FROM bookings WHERE reservation_id = $1 LIMIT 1`,
        [reservationId]
      );
      await client.query('COMMIT');
      if (existingBookingRes.rows.length > 0) {
        const booking = await getBookingByReference(existingBookingRes.rows[0].booking_reference, userId, client);
        return { success: true, idempotent: true, booking };
      }
      throw new ApiError(409, 'This reservation has already been confirmed.');
    }

    // 4. Verify reservation is active & not expired
    if (reservation.status !== 'active') {
      throw new ApiError(410, 'Your seat reservation is no longer active.');
    }
    if (new Date(reservation.expires_at) <= new Date()) {
      await client.query(
        `UPDATE seat_reservations SET status = 'expired', updated_at = NOW() WHERE id = $1`,
        [reservationId]
      );
      await client.query(`DELETE FROM reservation_seats WHERE reservation_id = $1`, [reservationId]);
      await client.query('COMMIT');
      throw new ApiError(410, 'Your seat reservation has expired. Please select your seats again.');
    }

    await requireBookableScreening(client, reservation.showtime_id);

    // 5. Fetch reserved seats and their locked-in reservation prices
    const seatsRes = await client.query(
      `SELECT rs.seat_id, hs.row_label, hs.seat_number, hs.hall_id,
              sc.name AS category_name,
              rs.price_paid AS authoritative_price
         FROM reservation_seats rs
         JOIN hall_seats hs      ON hs.id = rs.seat_id
         JOIN seat_categories sc ON sc.id = hs.category_id
         JOIN showtimes s        ON s.id  = rs.showtime_id
        WHERE rs.reservation_id = $1
          AND rs.showtime_id = $2
          AND hs.hall_id = s.hall_id
          AND hs.is_active AND NOT hs.is_aisle
        ORDER BY hs.row_label ASC, hs.seat_number ASC
        FOR UPDATE OF hs`,
      [reservationId, reservation.showtime_id]
    );

    const { rows: [{ total }] } = await client.query(
      'SELECT COUNT(*)::int AS total FROM reservation_seats WHERE reservation_id = $1', [reservationId]
    );
    if (!total || seatsRes.rowCount !== total) {
      throw new ApiError(409, 'One or more reserved seats are no longer available.');
    }

    // 6. Verify none of these seats are already confirmed in booking_seats
    const seatIds = seatsRes.rows.map((r) => r.seat_id);
    const conflictBooked = await client.query(
      `SELECT seat_id FROM booking_seats WHERE showtime_id = $1 AND seat_id = ANY($2::int[]) AND released_at IS NULL`,
      [reservation.showtime_id, seatIds]
    );
    if (conflictBooked.rows.length > 0) {
      throw new ApiError(409, 'One or more seats have already been booked.');
    }

    // 7. Server-side total calculation
    const totalAmount = seatsRes.rows.reduce(
      (sum, r) => sum + Number(r.authoritative_price),
      0
    );
    const txnRef = generateTransactionRef();

    // 8. Handle declined simulated payment (preserve active reservation!)
    if (!outcome.approved) {
      await client.query(
        `INSERT INTO payments
           (booking_id, user_id, reservation_id, transaction_ref, payment_method, amount, payment_status, failure_reason, idempotency_key)
         VALUES (NULL, $1, $2, $3, $4, $5, 'failed', $6, $7)`,
        [userId, reservationId, txnRef, paymentMethod, totalAmount, outcome.failureReason, cleanKey]
      );
      await client.query('COMMIT');
      return {
        success: false,
        statusCode: 402,
        message: 'Payment declined. Your seats are still reserved. Please try again or select another payment method.',
        failureReason: outcome.failureReason,
        transactionRef: txnRef,
        expiresAt: reservation.expires_at,
      };
    }

    // 9. Successful simulated payment: create booking + booking_seats + payment + finalize reservation
    let bookingRow = null;
    const ticketToken = generateTicketToken();
    for (let attempt = 0; attempt < 5; attempt++) {
      const ref = generateBookingReference();
      const bIns = await client.query(
        `INSERT INTO bookings (booking_reference, user_id, showtime_id, reservation_id, total_amount, booking_status, ticket_token)
         VALUES ($1, $2, $3, $4, $5, 'confirmed', $6)
         ON CONFLICT (booking_reference) DO NOTHING
         RETURNING id, booking_reference`,
        [ref, userId, reservation.showtime_id, reservationId, totalAmount, ticketToken]
      );
      if (bIns.rowCount) {
        bookingRow = bIns.rows[0];
        break;
      }
    }
    if (!bookingRow) {
      throw new ApiError(500, 'Could not generate unique booking reference.');
    }

    for (const s of seatsRes.rows) {
      await client.query(
        `INSERT INTO booking_seats
           (booking_id, seat_id, showtime_id, row_label, seat_number, seat_category_name, seat_price)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          bookingRow.id,
          s.seat_id,
          reservation.showtime_id,
          s.row_label,
          s.seat_number,
          s.category_name,
          Number(s.authoritative_price),
        ]
      );
    }

    await client.query(
      `INSERT INTO payments
         (booking_id, user_id, reservation_id, transaction_ref, payment_method, amount, payment_status, failure_reason, idempotency_key)
       VALUES ($1, $2, $3, $4, $5, $6, 'succeeded', NULL, $7)`,
      [bookingRow.id, userId, reservationId, txnRef, paymentMethod, totalAmount, cleanKey]
    );

    await client.query(
      `UPDATE seat_reservations SET status = 'confirmed', updated_at = NOW() WHERE id = $1`,
      [reservationId]
    );
    await client.query(`DELETE FROM reservation_seats WHERE reservation_id = $1`, [reservationId]);

    await client.query('COMMIT');

    const booking = await getBookingByReference(bookingRow.booking_reference, userId, client);
    return {
      success: true,
      idempotent: false,
      booking,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23505') {
      throw new ApiError(409, 'Booking conflict detected. One or more seats are already booked.');
    }
    throw err;
  } finally {
    client.release();
  }
}

module.exports = {
  evaluateSimulatedPayment,
  getCheckoutSummaryByShowtime,
  getBookingByReference,
  simulatePayment,
};
