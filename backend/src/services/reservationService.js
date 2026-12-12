'use strict';
const db = require('../config/db');
const ApiError = require('../utils/ApiError');
const { requireActiveAccount } = require('./accountSessions');
const { lockScreeningWrites, requireBookableScreening } = require('./screeningIntegrity');

const MAX_SEATS = 6;
const HOLD_MINUTES = 5;

async function expireOldReservations(conn) {
  if (!conn) {
    const client = await db.pool.connect();
    try {
      await client.query('BEGIN');
      await lockScreeningWrites(client);
      await expireOldReservations(client);
      await client.query('COMMIT');
    } catch (err) {
      await client.query('ROLLBACK');
      throw err;
    } finally {
      client.release();
    }
    return;
  }
  await conn.query(
    `WITH expired AS (
       UPDATE seat_reservations
          SET status = 'expired', updated_at = NOW()
        WHERE status = 'active' AND expires_at <= clock_timestamp()
       RETURNING id
     )
     DELETE FROM reservation_seats
      WHERE reservation_id IN (SELECT id FROM expired)`
  );
}

/**
 * Returns the full reservation with seat + category + price detail.
 * Throws 404 / 403 as appropriate.
 */
async function getReservation(reservationId, userId, conn = db) {
  if (conn === db) await expireOldReservations();

  const resRes = await conn.query(
    `SELECT sr.id, sr.user_id, sr.showtime_id, sr.status, sr.expires_at, sr.created_at,
            s.start_time, s.end_time, s.screening_format,
            (SELECT b.booking_reference FROM bookings b WHERE b.reservation_id = sr.id AND b.user_id = sr.user_id)
              AS booking_reference,
            ch.name AS hall_name, ch.hall_type,
            c.name  AS cinema_name, c.city AS cinema_city,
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
            ) AS movie_genres
       FROM seat_reservations sr
       JOIN showtimes s      ON s.id  = sr.showtime_id
       JOIN cinema_halls ch  ON ch.id = s.hall_id
       JOIN cinemas c        ON c.id  = ch.cinema_id
       JOIN movies m         ON m.id  = s.movie_id
      WHERE sr.id = $1 LIMIT 1`,
    [reservationId]
  );
  if (resRes.rows.length === 0) throw new ApiError(404, 'Reservation not found.');
  const res = resRes.rows[0];
  if (res.user_id !== userId) throw new ApiError(403, 'Access denied.');

  const seatsRes = await conn.query(
    `SELECT rs.id, rs.seat_id, rs.price_paid,
            hs.row_label, hs.seat_number,
            sc.id   AS category_id,
            sc.name AS category_name,
            sc.slug AS category_slug,
            sc.color_hex AS category_color
       FROM reservation_seats rs
       JOIN hall_seats hs      ON hs.id = rs.seat_id
       JOIN seat_categories sc ON sc.id = hs.category_id
      WHERE rs.reservation_id = $1
      ORDER BY hs.row_label ASC, hs.seat_number ASC`,
    [reservationId]
  );

  const seats = seatsRes.rows.map((r) => ({
    id: r.id,
    seatId: r.seat_id,
    rowLabel: r.row_label,
    seatNumber: r.seat_number,
    pricePaid: Number(r.price_paid),
    category: {
      id: r.category_id,
      name: r.category_name,
      slug: r.category_slug,
      color: r.category_color,
    },
  }));

  const totalAmount = seats.reduce((sum, s) => sum + s.pricePaid, 0);

  return {
    id: res.id,
    userId: res.user_id,
    showtimeId: res.showtime_id,
    status: res.status,
    expiresAt: res.expires_at,
    createdAt: res.created_at,
    totalAmount,
    ...(res.status === 'confirmed' ? { bookingReference: res.booking_reference } : {}),
    seats,
    showtime: {
      startTime: res.start_time,
      endTime: res.end_time,
      hallName: res.hall_name,
      hallType: res.hall_type,
      screeningFormat: res.screening_format,
      cinemaName: res.cinema_name,
      cinemaCity: res.cinema_city,
    },
    movie: {
      id: res.movie_id,
      title: res.movie_title,
      posterPath: res.movie_poster_path,
      durationMinutes: res.movie_duration_minutes,
      ageRating: res.movie_age_rating,
      genres: Array.isArray(res.movie_genres) ? res.movie_genres : [],
    },
  };
}

/**
 * Creates a new reservation with the given seats.
 * Uses SELECT ... FOR UPDATE to prevent double-booking.
 */
async function createReservation(userId, showtimeId, seatIds, sessionId) {
  if (!Array.isArray(seatIds) || seatIds.length === 0)
    throw new ApiError(400, 'At least one seat must be selected.');
  if (seatIds.length > MAX_SEATS)
    throw new ApiError(400, `You can select a maximum of ${MAX_SEATS} seats.`);

  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    await lockScreeningWrites(client);
    await requireActiveAccount(client, userId, sessionId, { lock: true });

    await expireOldReservations(client);
    const { hall_id: hallId } = await requireBookableScreening(client, showtimeId);

    // Lock seats FOR UPDATE — prevents concurrent reservations
    const seatRes = await client.query(
      `SELECT hs.id, hs.hall_id, hs.category_id, hs.row_label, hs.seat_number
         FROM hall_seats hs
        WHERE hs.id = ANY($1::int[]) AND hs.hall_id = $2 AND hs.is_active = TRUE AND hs.is_aisle = FALSE
        FOR UPDATE`,
      [seatIds, hallId]
    );
    if (seatRes.rows.length !== seatIds.length)
      throw new ApiError(400, 'One or more selected seats are invalid for this showtime.');

    // Check for existing active reservations or confirmed bookings on these seats
    const bookedRes = await client.query(
      `SELECT seat_id FROM booking_seats WHERE seat_id = ANY($1::int[]) AND showtime_id = $2 AND released_at IS NULL`,
      [seatIds, showtimeId]
    );
    if (bookedRes.rows.length > 0) {
      throw new ApiError(409, 'One or more seats are already booked. Please choose different seats.');
    }

    const conflictRes = await client.query(
      `SELECT rs.seat_id
         FROM reservation_seats rs
         JOIN seat_reservations sr ON sr.id = rs.reservation_id
        WHERE rs.seat_id = ANY($1::int[])
          AND rs.showtime_id = $2
          AND sr.status = 'active'`,
      [seatIds, showtimeId]
    );
    if (conflictRes.rows.length > 0) {
      throw new ApiError(409, 'One or more seats are already reserved. Please choose different seats.');
    }

    // Get prices from DB (server-side, not client)
    const priceRes = await client.query(
      `SELECT ssp.category_id, ssp.price
         FROM showtime_seat_prices ssp
        WHERE ssp.showtime_id = $1`,
      [showtimeId]
    );
    const priceMap = {};
    priceRes.rows.forEach((r) => { priceMap[r.category_id] = Number(r.price); });

    // Create reservation
    const expiresAt = new Date(Date.now() + HOLD_MINUTES * 60 * 1000);
    const resInsert = await client.query(
      `INSERT INTO seat_reservations (user_id, showtime_id, status, expires_at)
         VALUES ($1, $2, 'active', $3)
         RETURNING id, expires_at, created_at`,
      [userId, showtimeId, expiresAt]
    );
    const reservationId = resInsert.rows[0].id;
    const finalExpiresAt = resInsert.rows[0].expires_at;

    // Insert reservation_seats
    const seatsDetail = [];
    for (const seat of seatRes.rows) {
      const price = priceMap[seat.category_id];
      if (!price) throw new ApiError(500, 'Price configuration missing for this showtime.');
      await client.query(
        `INSERT INTO reservation_seats (reservation_id, seat_id, showtime_id, price_paid)
           VALUES ($1, $2, $3, $4)`,
        [reservationId, seat.id, showtimeId, price]
      );
      seatsDetail.push({ seatId: seat.id, rowLabel: seat.row_label, seatNumber: seat.seat_number, pricePaid: price, categoryId: seat.category_id });
    }

    await client.query('COMMIT');

    return {
      reservationId,
      expiresAt: finalExpiresAt,
      seats: seatsDetail,
      totalAmount: seatsDetail.reduce((s, r) => s + r.pricePaid, 0),
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Adds more seats to an existing active reservation (same showtime).
 */
async function addSeatsToReservation(reservationId, userId, seatIds, sessionId) {
  if (!Array.isArray(seatIds) || seatIds.length === 0)
    throw new ApiError(400, 'At least one seat must be provided.');

  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    await lockScreeningWrites(client);
    await requireActiveAccount(client, userId, sessionId, { lock: true });

    await expireOldReservations(client);
    // Validate reservation ownership and status
    const resRes = await client.query(
      `SELECT id, user_id, showtime_id, status, expires_at
         FROM seat_reservations WHERE id = $1 FOR UPDATE`,
      [reservationId]
    );
    if (resRes.rows.length === 0) throw new ApiError(404, 'Reservation not found.');
    const res = resRes.rows[0];
    if (res.user_id !== userId) throw new ApiError(403, 'Access denied.');
    if (res.status !== 'active') throw new ApiError(400, 'Reservation is no longer active.');
    if (new Date(res.expires_at) <= new Date()) throw new ApiError(410, 'Reservation has expired.');

    // Count existing seats
    const countRes = await client.query(
      `SELECT COUNT(*)::int AS cnt FROM reservation_seats WHERE reservation_id = $1`,
      [reservationId]
    );
    const currentCount = countRes.rows[0].cnt;
    if (currentCount + seatIds.length > MAX_SEATS)
      throw new ApiError(400, `Cannot exceed ${MAX_SEATS} seats per reservation.`);

    // Lock seats
    const { hall_id: hallId } = await requireBookableScreening(client, res.showtime_id);

    const seatRes = await client.query(
      `SELECT hs.id, hs.category_id, hs.row_label, hs.seat_number
         FROM hall_seats hs
        WHERE hs.id = ANY($1::int[]) AND hs.hall_id = $2 AND hs.is_active = TRUE AND hs.is_aisle = FALSE
        FOR UPDATE`,
      [seatIds, hallId]
    );
    if (seatRes.rows.length !== seatIds.length)
      throw new ApiError(400, 'One or more selected seats are invalid.');

    // Check confirmed bookings & active holds
    const bookedRes = await client.query(
      `SELECT seat_id FROM booking_seats WHERE seat_id = ANY($1::int[]) AND showtime_id = $2 AND released_at IS NULL`,
      [seatIds, res.showtime_id]
    );
    if (bookedRes.rows.length > 0)
      throw new ApiError(409, 'One or more seats are already booked.');

    const conflictRes = await client.query(
      `SELECT rs.seat_id
         FROM reservation_seats rs
         JOIN seat_reservations sr ON sr.id = rs.reservation_id
        WHERE rs.seat_id = ANY($1::int[])
          AND rs.showtime_id = $2
          AND sr.status = 'active'`,
      [seatIds, res.showtime_id]
    );
    if (conflictRes.rows.length > 0)
      throw new ApiError(409, 'One or more seats are already reserved.');

    // Get prices
    const priceRes = await client.query(
      `SELECT ssp.category_id, ssp.price FROM showtime_seat_prices ssp WHERE ssp.showtime_id = $1`,
      [res.showtime_id]
    );
    const priceMap = {};
    priceRes.rows.forEach((r) => { priceMap[r.category_id] = Number(r.price); });

    for (const seat of seatRes.rows) {
      const price = priceMap[seat.category_id];
      if (!price) throw new ApiError(500, 'Price configuration missing.');
      await client.query(
        `INSERT INTO reservation_seats (reservation_id, seat_id, showtime_id, price_paid)
           VALUES ($1, $2, $3, $4) ON CONFLICT (showtime_id, seat_id) DO NOTHING`,
        [reservationId, seat.id, res.showtime_id, price]
      );
    }

    await client.query('COMMIT');
    return await getReservation(reservationId, userId, client);
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Removes a single seat from a reservation.
 * If 0 seats remain, cancels the reservation.
 */
async function removeSeatFromReservation(reservationId, userId, seatId, sessionId) {
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    await lockScreeningWrites(client);
    await requireActiveAccount(client, userId, sessionId, { lock: true });

    const resRes = await client.query(
      `SELECT id, user_id, showtime_id, status FROM seat_reservations WHERE id = $1 FOR UPDATE`,
      [reservationId]
    );
    if (resRes.rows.length === 0) throw new ApiError(404, 'Reservation not found.');
    const res = resRes.rows[0];
    if (res.user_id !== userId) throw new ApiError(403, 'Access denied.');
    if (res.status !== 'active') throw new ApiError(400, 'Reservation is no longer active.');

    await client.query(
      `DELETE FROM reservation_seats WHERE reservation_id = $1 AND seat_id = $2`,
      [reservationId, seatId]
    );

    const countRes = await client.query(
      `SELECT COUNT(*)::int AS cnt FROM reservation_seats WHERE reservation_id = $1`,
      [reservationId]
    );
    if (countRes.rows[0].cnt === 0) {
      await client.query(
        `UPDATE seat_reservations SET status = 'cancelled', updated_at = NOW() WHERE id = $1`,
        [reservationId]
      );
    }

    await client.query('COMMIT');
    return { success: true, seatsRemaining: countRes.rows[0].cnt };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

/**
 * Cancels an active reservation entirely.
 */
async function cancelReservation(reservationId, userId, sessionId) {
  const client = await db.pool.connect();
  try {
    await client.query('BEGIN');
    await lockScreeningWrites(client);
    await requireActiveAccount(client, userId, sessionId, { lock: true });

    const resRes = await client.query(
      `SELECT id, user_id, status FROM seat_reservations WHERE id = $1 FOR UPDATE`,
      [reservationId]
    );
    if (resRes.rows.length === 0) throw new ApiError(404, 'Reservation not found.');
    const res = resRes.rows[0];
    if (res.user_id !== userId) throw new ApiError(403, 'Access denied.');

    await client.query(
      `DELETE FROM reservation_seats WHERE reservation_id = $1`,
      [reservationId]
    );
    await client.query(
      `UPDATE seat_reservations SET status = 'cancelled', updated_at = NOW() WHERE id = $1`,
      [reservationId]
    );

    await client.query('COMMIT');
    return { success: true };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

module.exports = {
  getReservation,
  createReservation,
  addSeatsToReservation,
  removeSeatFromReservation,
  cancelReservation,
  expireOldReservations,
  MAX_SEATS,
};
