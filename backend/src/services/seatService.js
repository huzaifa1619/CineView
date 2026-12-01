'use strict';
const db = require('../config/db');
const ApiError = require('../utils/ApiError');

/**
 * Returns all seats for the hall linked to `showtimeId`,
 * annotated with availability status for that showtime.
 * Status: 'available' | 'booked' | 'locked' | 'mine'
 */
async function getHallSeatsWithAvailability(showtimeId, currentUserId = null) {
  // Expire stale reservations first (best-effort)
  await db.query(
    `WITH expired AS (
       UPDATE seat_reservations
          SET status = 'expired', updated_at = NOW()
        WHERE status = 'active' AND expires_at < NOW()
       RETURNING id
     )
     DELETE FROM reservation_seats
      WHERE reservation_id IN (SELECT id FROM expired)`
  );

  // Validate showtime
  const stRes = await db.query(
    `SELECT s.id, s.hall_id, s.start_time, s.is_active,
            ch.is_active AS hall_active,
            c.is_active  AS cinema_active,
            m.status     AS movie_status
       FROM showtimes s
       JOIN cinema_halls ch ON ch.id = s.hall_id
       JOIN cinemas c       ON c.id  = ch.cinema_id
       JOIN movies m        ON m.id  = s.movie_id
      WHERE s.id = $1 LIMIT 1`,
    [showtimeId]
  );
  if (stRes.rows.length === 0) throw new ApiError(404, 'Showtime not found.');
  const st = stRes.rows[0];
  if (!st.is_active || !st.hall_active || !st.cinema_active)
    throw new ApiError(404, 'Showtime is unavailable.');
  if (st.movie_status !== 'now_showing')
    throw new ApiError(400, 'Seat selection is only available for now-showing movies.');

  const hallId = st.hall_id;

  // Get seats with occupation info
  const seatsRes = await db.query(
    `SELECT
       hs.id,
       hs.row_label,
       hs.seat_number,
       hs.grid_row,
       hs.grid_col,
       hs.is_aisle,
       sc.id         AS category_id,
       sc.name       AS category_name,
       sc.slug       AS category_slug,
       sc.color_hex  AS category_color,
       ssp.price,
       bs.id             AS booked_seat_id,
       rs.reservation_id AS res_id,
       sr.user_id        AS res_user_id,
       sr.status         AS res_status
     FROM hall_seats hs
     JOIN seat_categories sc       ON sc.id  = hs.category_id
     LEFT JOIN showtime_seat_prices ssp
       ON ssp.showtime_id = $1 AND ssp.category_id = hs.category_id
     LEFT JOIN booking_seats bs
       ON bs.seat_id = hs.id AND bs.showtime_id = $1
     LEFT JOIN reservation_seats rs
       ON rs.seat_id = hs.id AND rs.showtime_id = $1
     LEFT JOIN seat_reservations sr
       ON sr.id = rs.reservation_id AND sr.status IN ('active', 'confirmed')
     WHERE hs.hall_id = $2 AND hs.is_active = TRUE
     ORDER BY hs.grid_row ASC, hs.grid_col ASC`,
    [showtimeId, hallId]
  );

  // Fetch prices by category for the legend
  const pricesRes = await db.query(
    `SELECT sc.id, sc.name, sc.slug, sc.color_hex, sc.display_order, ssp.price
       FROM seat_categories sc
       LEFT JOIN showtime_seat_prices ssp
         ON ssp.showtime_id = $1 AND ssp.category_id = sc.id
       ORDER BY sc.display_order ASC`,
    [showtimeId]
  );

  const seats = seatsRes.rows.map((row) => {
    let status = 'available';
    if (row.booked_seat_id) {
      status = 'booked';
    } else if (row.res_id && row.res_status) {
      if (row.res_status === 'confirmed') {
        status = 'booked';
      } else if (row.res_user_id === currentUserId) {
        status = 'mine';
      } else {
        status = 'locked';
      }
    }
    return {
      id: row.id,
      rowLabel: row.row_label,
      seatNumber: row.seat_number,
      gridRow: row.grid_row,
      gridCol: row.grid_col,
      isAisle: row.is_aisle,
      status,
      category: {
        id: row.category_id,
        name: row.category_name,
        slug: row.category_slug,
        color: row.category_color,
      },
      price: row.price ? Number(row.price) : null,
    };
  });

  let activeReservation = null;
  if (currentUserId) {
    const activeRes = await db.query(
      `SELECT id, status, expires_at
         FROM seat_reservations
        WHERE user_id = $1 AND showtime_id = $2 AND status = 'active' AND expires_at > NOW()
        ORDER BY created_at DESC
        LIMIT 1`,
      [currentUserId, showtimeId]
    );
    if (activeRes.rows.length > 0) {
      activeReservation = {
        id: activeRes.rows[0].id,
        status: activeRes.rows[0].status,
        expiresAt: activeRes.rows[0].expires_at,
      };
    }
  }

  return {
    showtimeId: parseInt(showtimeId),
    hallId,
    activeReservation,
    seats,
    categories: pricesRes.rows.map((r) => ({
      id: r.id,
      name: r.name,
      slug: r.slug,
      color: r.color_hex,
      displayOrder: r.display_order,
      price: r.price ? Number(r.price) : null,
    })),
  };
}

module.exports = { getHallSeatsWithAvailability };
