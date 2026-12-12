const db = require('../config/db');
const ApiError = require('../utils/ApiError');
const { requireCalendarDate, requirePositiveInteger, optionalFilterId, requireQueryString, requireStatusFilter } = require('../utils/adminInput');

async function listAdminBookings(filters) {
  return db.withReadSnapshot((conn) => readBookings(conn, filters));
}

async function readBookings(conn, {
  q = '',
  startDate = '',
  endDate = '',
  cinemaId = '',
  movieId = '',
  paymentStatus = '',
  bookingStatus = '',
  sort = 'newest',
  page = 1,
  limit = 10,
} = {}) {
  const search = requireQueryString(q, 'Search');
  const cinema = optionalFilterId(cinemaId, 'Cinema ID');
  const movie = optionalFilterId(movieId, 'Movie ID');
  const start = startDate === '' ? null : requireCalendarDate(startDate, 'Start date');
  const end = endDate === '' ? null : requireCalendarDate(endDate, 'End date');
  if (start && end && start > end) throw new ApiError(400, 'Start date must be on or before end date.');
  requireStatusFilter(bookingStatus, ['confirmed', 'cancelled'], 'booking status');
  requireStatusFilter(paymentStatus, ['succeeded', 'failed', 'unpaid', 'pending'], 'payment status');
  const order = sort === 'oldest' ? 'b.created_at ASC, b.id ASC' : sort === 'amount' ? 'b.total_amount DESC, b.id DESC' : 'b.created_at DESC, b.id DESC';

  const scopeParams = [search ? '%' + search + '%' : null, start, end, cinema, movie];
  const params = [...scopeParams, bookingStatus === 'all' ? '' : bookingStatus,
    paymentStatus === 'pending' ? 'unpaid' : paymentStatus === 'all' ? '' : paymentStatus];
  const commonSearch = 'u.full_name ILIKE $1 OR u.email ILIKE $1 OR m.title ILIKE $1';
  const venueScope = 'AND ($4::int IS NULL OR c.id = $4) AND ($5::int IS NULL OR m.id = $5)';
  const whereClause = `WHERE ($1::text IS NULL OR b.booking_reference ILIKE $1 OR ${commonSearch})
       AND ($2::date IS NULL OR DATE(b.created_at AT TIME ZONE 'Asia/Karachi') >= $2)
       AND ($3::date IS NULL OR DATE(b.created_at AT TIME ZONE 'Asia/Karachi') <= $3)
       ${venueScope}
       AND ($6::text = '' OR b.booking_status = $6)
       AND ($7::text = '' OR COALESCE(lp.payment_status, 'unpaid') = $7)`;
  const paymentJoin = `LEFT JOIN LATERAL (
       SELECT p.payment_status, p.payment_method, p.transaction_ref, p.amount
       FROM payments p
       WHERE p.booking_id = b.id OR p.reservation_id = b.reservation_id
       ORDER BY (p.payment_status = 'succeeded') DESC, p.created_at DESC, p.id DESC
       LIMIT 1
     ) lp ON TRUE`;

  const statsRes = await conn.query(
    `SELECT COUNT(*)::int AS total_bookings,
       COUNT(*) FILTER (WHERE b.booking_status = 'confirmed')::int AS completed_count,
       COUNT(*) FILTER (WHERE b.booking_status = 'cancelled')::int AS cancelled_count,
       COALESCE(SUM(lp.amount) FILTER (WHERE lp.payment_status = 'succeeded'), 0) AS gross_payments,
       COALESCE(SUM(b.refund_amount), 0) AS simulated_refunds
     FROM bookings b
     JOIN users u ON u.id = b.user_id
     JOIN showtimes s ON s.id = b.showtime_id
     JOIN movies m ON m.id = s.movie_id
     JOIN cinema_halls ch ON ch.id = s.hall_id
     JOIN cinemas c ON c.id = ch.cinema_id
     ${paymentJoin}
     ${whereClause}`,
    params
  );

  const pendingRes = await conn.query(
    `SELECT COUNT(*)::int AS active_reservations
       FROM seat_reservations r
       JOIN users u ON u.id = r.user_id
       JOIN showtimes s ON s.id = r.showtime_id
       JOIN movies m ON m.id = s.movie_id
       JOIN cinema_halls ch ON ch.id = s.hall_id
       JOIN cinemas c ON c.id = ch.cinema_id
      WHERE r.status = 'active' AND r.expires_at > NOW()
        AND ($1::text IS NULL OR ${commonSearch})
        AND ($2::date IS NULL OR DATE(r.created_at AT TIME ZONE 'Asia/Karachi') >= $2)
        AND ($3::date IS NULL OR DATE(r.created_at AT TIME ZONE 'Asia/Karachi') <= $3)
        ${venueScope}`,
    scopeParams
  );

  const safeLimit = Math.min(requirePositiveInteger(limit, 'Limit'), 100);
  const safePage = requirePositiveInteger(page, 'Page');
  const offset = (safePage - 1) * safeLimit;
  const listParams = [...params, safeLimit, offset];

  const rowsRes = await conn.query(
    `SELECT
       b.id,
       b.booking_reference AS "bookingReference",
       b.total_amount AS "totalAmount",
       b.booking_status AS "bookingStatus",
       b.created_at AS "createdAt",
       b.confirmed_at AS "confirmedAt",
       b.cancelled_at AS "cancelledAt",
       b.refund_amount AS "refundAmount",
       u.id AS "customerId",
       u.full_name AS "customerName",
       CASE WHEN u.deleted_at IS NULL THEN u.email END AS "customerEmail",
       m.id AS "movieId",
       m.title AS "movieTitle",
       m.poster_path AS "posterPath",
       m.age_rating AS "ageRating",
       c.id AS "cinemaId",
       b.cinema_name AS "cinemaName",
       ch.name AS "hallName",
       s.start_time AS "showtimeStart",
       s.screening_format AS "screeningFormat",
       COALESCE(lp.payment_status, 'unpaid') AS "paymentStatus",
       lp.payment_method AS "paymentMethod",
       lp.transaction_ref AS "transactionRef",
       COALESCE(
         ARRAY_AGG(bs.row_label || bs.seat_number ORDER BY bs.row_label, bs.seat_number)
         FILTER (WHERE bs.id IS NOT NULL),
         ARRAY[]::text[]
       ) AS seats
     FROM bookings b
     JOIN users u ON u.id = b.user_id
     JOIN showtimes s ON s.id = b.showtime_id
     JOIN movies m ON m.id = s.movie_id
     JOIN cinema_halls ch ON ch.id = s.hall_id
     JOIN cinemas c ON c.id = ch.cinema_id
     LEFT JOIN booking_seats bs ON bs.booking_id = b.id
     ${paymentJoin}
     ${whereClause}
     GROUP BY b.id, u.id, m.id, c.id, ch.id, s.id, lp.payment_status, lp.payment_method, lp.transaction_ref
     ORDER BY ${order}
     LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`,
    listParams
  );

  return {
    bookings: rowsRes.rows.map((r) => ({
      ...r,
      totalAmount: Number(r.totalAmount) || 0,
      refundAmount: r.refundAmount == null ? null : Number(r.refundAmount),
    })),
    total: statsRes.rows[0].total_bookings,
    page: safePage,
    limit: safeLimit,
    stats: { ...statsRes.rows[0], gross_payments: Number(statsRes.rows[0].gross_payments),
      simulated_refunds: Number(statsRes.rows[0].simulated_refunds),
      simulated_revenue: Number(statsRes.rows[0].gross_payments) - Number(statsRes.rows[0].simulated_refunds), active_reservations: pendingRes.rows[0].active_reservations },
  };
}

async function getAdminBookingDetail(idOrRef) {
  const isNumeric = /^\d+$/.test(String(idOrRef));
  const whereSql = isNumeric ? 'b.id = $1' : 'UPPER(b.booking_reference) = UPPER($1)';
  const param = isNumeric ? requirePositiveInteger(idOrRef, 'Booking ID') : String(idOrRef).trim();

  const res = await db.query(
    `SELECT
       b.id,
       b.booking_reference AS "bookingReference",
       b.total_amount AS "totalAmount",
       b.booking_status AS "bookingStatus",
       b.created_at AS "createdAt",
       b.confirmed_at AS "confirmedAt",
       b.cancelled_at AS "cancelledAt",
       b.refund_amount AS "refundAmount",
       u.id AS "customerId",
       u.full_name AS "customerName",
       CASE WHEN u.deleted_at IS NULL THEN u.email END AS "customerEmail",
       m.id AS "movieId",
       m.title AS "movieTitle",
       m.poster_path AS "posterPath",
       m.age_rating AS "ageRating",
       m.duration_minutes AS "durationMinutes",
       b.cinema_name AS "cinemaName",
       b.cinema_city AS "cinemaCity",
       b.cinema_address AS "cinemaAddress",
       ch.name AS "hallName",
       ch.hall_type AS "hallType",
       s.start_time AS "showtimeStart",
       s.end_time AS "showtimeEnd",
       s.screening_format AS "screeningFormat"
     FROM bookings b
     JOIN users u ON u.id = b.user_id
     JOIN showtimes s ON s.id = b.showtime_id
     JOIN movies m ON m.id = s.movie_id
     JOIN cinema_halls ch ON ch.id = s.hall_id
     WHERE ${whereSql}
     LIMIT 1`,
    [param]
  );

  if (res.rows.length === 0) {
    throw new ApiError(404, 'Booking not found.');
  }

  const booking = res.rows[0];

  const seatsRes = await db.query(
    `SELECT
       row_label AS "rowLabel",
       seat_number AS "seatNumber",
       seat_category_name AS "categoryName",
       seat_price AS "seatPrice"
     FROM booking_seats
     WHERE booking_id = $1
     ORDER BY row_label ASC, seat_number ASC`,
    [booking.id]
  );

  const paymentsRes = await db.query(
    `SELECT
       transaction_ref AS "transactionRef",
       payment_method AS "paymentMethod",
       amount,
       payment_status AS "paymentStatus",
       failure_reason AS "failureReason",
       created_at AS "createdAt"
     FROM payments
     WHERE booking_id = $1 OR reservation_id = (SELECT reservation_id FROM bookings WHERE id = $1)
     ORDER BY created_at DESC, id DESC`,
    [booking.id]
  );

  return {
    ...booking,
    totalAmount: Number(booking.totalAmount) || 0,
    refundAmount: booking.refundAmount == null ? null : Number(booking.refundAmount),
    seats: seatsRes.rows.map((s) => ({
      ...s,
      label: `${s.rowLabel}${s.seatNumber}`,
      seatPrice: Number(s.seatPrice) || 0,
    })),
    payments: paymentsRes.rows.map((p) => ({
      ...p,
      amount: Number(p.amount) || 0,
    })),
  };
}

module.exports = {
  listAdminBookings,
  getAdminBookingDetail,
};
