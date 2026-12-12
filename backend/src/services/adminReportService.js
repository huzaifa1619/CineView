const db = require('../config/db');
const { buildCsv } = require('../utils/csv');
const ApiError = require('../utils/ApiError');
const { requireCalendarDate, optionalFilterId } = require('../utils/adminInput');

function normalizeDateRange({ startDate, endDate }) {
  const pktNow = new Date(Date.now() + 5 * 60 * 60 * 1000);
  const end = endDate === '' ? pktNow.toISOString().slice(0, 10) : requireCalendarDate(endDate, 'End date');
  const startObj = new Date(`${end}T00:00:00Z`);
  startObj.setUTCDate(startObj.getUTCDate() - 29);
  const start = startDate === '' ? startObj.toISOString().slice(0, 10) : requireCalendarDate(startDate, 'Start date');
  if (start > end) throw new ApiError(400, 'Start date must be on or before end date.');

  const sDate = new Date(`${start}T00:00:00Z`);
  const eDate = new Date(`${end}T00:00:00Z`);
  const spanDays = Math.max(1, Math.round((eDate - sDate) / 86400000) + 1);

  const prevEndObj = new Date(sDate);
  prevEndObj.setUTCDate(prevEndObj.getUTCDate() - 1);
  const prevStartObj = new Date(prevEndObj);
  prevStartObj.setUTCDate(prevStartObj.getUTCDate() - (spanDays - 1));

  return {
    startDate: start,
    endDate: end,
    prevStartDate: prevStartObj.toISOString().slice(0, 10),
    prevEndDate: prevEndObj.toISOString().slice(0, 10),
    spanDays,
  };
}

function safeGrowth(current, previous) {
  const c = Number(current) || 0;
  const p = Number(previous) || 0;
  if (p === 0) return null;
  return Number((((c - p) / Math.abs(p)) * 100).toFixed(1));
}

async function getAdminReports(filters, { includePdfDetails = false } = {}) {
  return db.withReadSnapshot((conn) => readReports(conn, filters, includePdfDetails));
}

async function readScreeningFormats(conn, params) {
  const { rows: screeningFormats } = await conn.query(
    `SELECT b.screening_format AS format, COUNT(*)::int AS count
       FROM bookings b
       JOIN showtimes s ON s.id = b.showtime_id
       JOIN cinema_halls ch ON ch.id = s.hall_id
      WHERE b.booking_status = 'confirmed'
        AND DATE(b.created_at AT TIME ZONE 'Asia/Karachi') BETWEEN $1::date AND $2::date
        AND ($3::int IS NULL OR ch.cinema_id = $3)
        AND ($4::int IS NULL OR s.movie_id = $4)
      GROUP BY b.screening_format
      ORDER BY count DESC, format ASC`, params
  );
  return screeningFormats;
}

async function readRecentBookings(conn, params) {
  const { rows: recentBookings } = await conn.query(
    `WITH recent AS (
       SELECT b.id, b.booking_reference AS reference, m.title AS movie, b.cinema_name AS cinema,
              b.total_amount AS amount, b.booking_status AS status, b.created_at
         FROM bookings b
         JOIN showtimes s ON s.id = b.showtime_id
         JOIN cinema_halls ch ON ch.id = s.hall_id
         JOIN movies m ON m.id = s.movie_id
        WHERE DATE(b.created_at AT TIME ZONE 'Asia/Karachi') BETWEEN $1::date AND $2::date
          AND ($3::int IS NULL OR ch.cinema_id = $3)
          AND ($4::int IS NULL OR s.movie_id = $4)
        ORDER BY b.created_at DESC, b.id DESC
        LIMIT 5
     )
     SELECT reference, movie, cinema, amount, status,
            ARRAY(SELECT bs.row_label || bs.seat_number FROM booking_seats bs
                   WHERE bs.booking_id = recent.id ORDER BY bs.row_label, bs.seat_number) AS seats
       FROM recent
      ORDER BY created_at DESC, id DESC`, params
  );
  return recentBookings;
}

async function readReports(conn, { startDate = '', endDate = '', cinemaId = '', movieId = '' } = {}, includePdfDetails) {
  const range = normalizeDateRange({ startDate, endDate });
  const cId = optionalFilterId(cinemaId, 'Cinema ID');
  const mId = optionalFilterId(movieId, 'Movie ID');

  // 1. Current & Previous Period KPIs (no join fan-out double counting)
  const kpiRes = await conn.query(
    `WITH filtered_bookings AS (
       SELECT
         b.id,
         b.user_id,
         b.booking_status,
         b.total_amount,
         (SELECT COUNT(*)::int FROM booking_seats bs WHERE bs.booking_id = b.id) AS tickets,
         DATE(COALESCE(b.cancelled_at, b.created_at) AT TIME ZONE 'Asia/Karachi') AS cancellation_date,
         DATE(b.created_at AT TIME ZONE 'Asia/Karachi') AS bk_date
       FROM bookings b
       JOIN showtimes s ON s.id = b.showtime_id
       JOIN cinema_halls ch ON ch.id = s.hall_id
       WHERE ($3::int IS NULL OR ch.cinema_id = $3)
         AND ($4::int IS NULL OR s.movie_id = $4)
     ),
     filtered_payments AS (
       SELECT
         p.amount,
         p.payment_status,
         DATE(p.created_at AT TIME ZONE 'Asia/Karachi') AS pay_date
       FROM payments p
       JOIN seat_reservations r ON r.id = p.reservation_id
       JOIN showtimes s ON s.id = r.showtime_id
       JOIN cinema_halls ch ON ch.id = s.hall_id
       WHERE ($3::int IS NULL OR ch.cinema_id = $3)
         AND ($4::int IS NULL OR s.movie_id = $4)
     ),
     filtered_revenue AS (
       SELECT e.gross, e.refund, DATE(e.occurred_at AT TIME ZONE 'Asia/Karachi') AS event_date
       FROM simulated_revenue_events e
       JOIN showtimes s ON s.id = e.showtime_id
       JOIN cinema_halls ch ON ch.id = s.hall_id
       WHERE ($3::int IS NULL OR ch.cinema_id = $3)
         AND ($4::int IS NULL OR s.movie_id = $4)
     )
     SELECT
       COALESCE((SELECT SUM(gross - refund) FROM filtered_revenue WHERE event_date BETWEEN $1::date AND $2::date), 0) AS current_revenue,
       COALESCE((SELECT SUM(gross - refund) FROM filtered_revenue WHERE event_date BETWEEN $5::date AND $6::date), 0) AS prev_revenue,
       COALESCE((SELECT SUM(gross) FROM filtered_revenue WHERE event_date BETWEEN $1::date AND $2::date), 0) AS gross_payments,
       COALESCE((SELECT SUM(refund) FROM filtered_revenue WHERE event_date BETWEEN $1::date AND $2::date), 0) AS simulated_refunds,
       (SELECT COUNT(*)::int FROM filtered_bookings WHERE booking_status = 'confirmed' AND bk_date BETWEEN $1::date AND $2::date) AS current_bookings,
       COALESCE((SELECT SUM(tickets) FROM filtered_bookings WHERE booking_status = 'confirmed' AND bk_date BETWEEN $1::date AND $2::date), 0)::int AS tickets_sold,
       (SELECT ROUND(AVG(total_amount), 2) FROM filtered_bookings WHERE booking_status = 'confirmed' AND bk_date BETWEEN $1::date AND $2::date) AS average_booking_value,
       (SELECT COUNT(*)::int FROM filtered_bookings WHERE booking_status = 'confirmed' AND bk_date BETWEEN $5::date AND $6::date) AS prev_bookings,
       (SELECT COUNT(*)::int FROM filtered_bookings WHERE booking_status = 'cancelled' AND cancellation_date BETWEEN $1::date AND $2::date) AS cancelled_bookings,
       (SELECT COUNT(DISTINCT user_id)::int FROM filtered_bookings WHERE booking_status = 'confirmed' AND bk_date BETWEEN $1::date AND $2::date) AS active_booking_users,
       (SELECT COUNT(DISTINCT f.user_id)::int FROM filtered_bookings f JOIN users u ON u.id = f.user_id
        WHERE u.role = 'user' AND u.is_active AND f.booking_status = 'confirmed' AND f.bk_date BETWEEN $1::date AND $2::date) AS active_accounts,
       (SELECT COUNT(*)::int FROM filtered_payments WHERE payment_status = 'failed' AND pay_date BETWEEN $1::date AND $2::date) AS failed_payments,
       (SELECT COUNT(*)::int FROM filtered_payments WHERE payment_status = 'succeeded' AND pay_date BETWEEN $1::date AND $2::date) AS successful_payments,
       (SELECT name FROM cinemas WHERE id = $3) AS cinema_name,
       (SELECT title FROM movies WHERE id = $4) AS movie_title`,
    [range.startDate, range.endDate, cId, mId, range.prevStartDate, range.prevEndDate]
  );

  // 2. Occupancy across showtimes in period
  const occRes = await conn.query(
    `WITH st AS (
       SELECT
         s.id,
         (SELECT COUNT(*)::int FROM hall_seats hs WHERE hs.hall_id = s.hall_id AND hs.is_active = TRUE AND hs.is_aisle = FALSE) AS total_seats,
         (SELECT COUNT(*)::int FROM booking_seats bs JOIN bookings b ON b.id = bs.booking_id WHERE bs.showtime_id = s.id AND b.booking_status = 'confirmed') AS booked_seats
       FROM showtimes s
       JOIN cinema_halls ch ON ch.id = s.hall_id
       WHERE s.is_active = TRUE
         AND DATE(s.start_time AT TIME ZONE 'Asia/Karachi') BETWEEN $1::date AND $2::date
         AND ($3::int IS NULL OR ch.cinema_id = $3)
         AND ($4::int IS NULL OR s.movie_id = $4)
     )
     SELECT
       COUNT(*)::int AS showtimes,
       COALESCE(SUM(total_seats), 0)::int AS total_seats,
       COALESCE(SUM(booked_seats), 0)::int AS booked_seats
     FROM st`,
    [range.startDate, range.endDate, cId, mId]
  );

  // 3. Daily Trend
  const trendRes = await conn.query(
    `WITH days AS (
       SELECT generate_series($1::date, $2::date, INTERVAL '1 day')::date AS day_date
     ),
     daily_pay AS (
       SELECT
         DATE(e.occurred_at AT TIME ZONE 'Asia/Karachi') AS day_date,
         SUM(e.gross - e.refund) AS revenue, SUM(e.gross) AS gross, SUM(e.refund) AS refund
       FROM simulated_revenue_events e
       JOIN showtimes s ON s.id = e.showtime_id
       JOIN cinema_halls ch ON ch.id = s.hall_id
       WHERE DATE(e.occurred_at AT TIME ZONE 'Asia/Karachi') BETWEEN $1::date AND $2::date
         AND ($3::int IS NULL OR ch.cinema_id = $3)
         AND ($4::int IS NULL OR s.movie_id = $4)
       GROUP BY 1
     ),
     daily_bk AS (
       SELECT
         DATE(b.created_at AT TIME ZONE 'Asia/Karachi') AS day_date,
         COUNT(*)::int AS bookings,
         SUM((SELECT COUNT(*) FROM booking_seats bs WHERE bs.booking_id = b.id))::int AS tickets
       FROM bookings b
       JOIN showtimes s ON s.id = b.showtime_id
       JOIN cinema_halls ch ON ch.id = s.hall_id
       WHERE b.booking_status = 'confirmed'
         AND DATE(b.created_at AT TIME ZONE 'Asia/Karachi') BETWEEN $1::date AND $2::date
         AND ($3::int IS NULL OR ch.cinema_id = $3)
         AND ($4::int IS NULL OR s.movie_id = $4)
       GROUP BY 1
     )
     SELECT
       TO_CHAR(d.day_date, 'YYYY-MM-DD') AS date,
       TO_CHAR(d.day_date, 'Mon DD') AS label,
       COALESCE(dp.revenue, 0) AS revenue, COALESCE(dp.gross, 0) AS gross, COALESCE(dp.refund, 0) AS refund,
       COALESCE(dbk.bookings, 0)::int AS bookings, COALESCE(dbk.tickets, 0)::int AS tickets
     FROM days d
     LEFT JOIN daily_pay dp ON dp.day_date = d.day_date
     LEFT JOIN daily_bk dbk ON dbk.day_date = d.day_date
     ORDER BY d.day_date ASC`,
    [range.startDate, range.endDate, cId, mId]
  );

  // 4. Hall Occupancy
  const hallOccRes = await conn.query(
    `SELECT
       ch.id,
       ch.name AS "hallName",
       c.name AS "cinemaName",
       COALESCE(SUM(st.total_seats), 0)::int AS "totalSeats",
       COALESCE(SUM(st.booked_seats), 0)::int AS "bookedSeats"
     FROM cinema_halls ch
     JOIN cinemas c ON c.id = ch.cinema_id
     LEFT JOIN LATERAL (
       SELECT
         s.id,
         (SELECT COUNT(*)::int FROM hall_seats hs WHERE hs.hall_id = ch.id AND hs.is_active = TRUE AND hs.is_aisle = FALSE) AS total_seats,
         (SELECT COUNT(*)::int FROM booking_seats bs JOIN bookings b ON b.id = bs.booking_id WHERE bs.showtime_id = s.id AND b.booking_status = 'confirmed') AS booked_seats
       FROM showtimes s
       WHERE s.hall_id = ch.id
         AND s.is_active = TRUE
         AND DATE(s.start_time AT TIME ZONE 'Asia/Karachi') BETWEEN $1::date AND $2::date
         AND ($4::int IS NULL OR s.movie_id = $4)
     ) st ON TRUE
     WHERE ($3::int IS NULL OR ch.cinema_id = $3)
     GROUP BY ch.id, c.id
     HAVING COUNT(st.id) > 0
     ORDER BY "bookedSeats" DESC, ch.id ASC
     LIMIT 8`,
    [range.startDate, range.endDate, cId, mId]
  );

  // 5. Top Performing Movies (strictly single-row aggregation)
  const topMoviesRes = await conn.query(
    `WITH movie_bk AS (
       SELECT
         s.movie_id,
         COUNT(b.id)::int AS bookings,
         SUM((SELECT COUNT(*) FROM booking_seats bs WHERE bs.booking_id = b.id))::int AS tickets
       FROM bookings b
       JOIN showtimes s ON s.id = b.showtime_id
       JOIN cinema_halls ch ON ch.id = s.hall_id
       WHERE b.booking_status = 'confirmed'
         AND DATE(b.created_at AT TIME ZONE 'Asia/Karachi') BETWEEN $1::date AND $2::date
         AND ($3::int IS NULL OR ch.cinema_id = $3)
         AND ($4::int IS NULL OR s.movie_id = $4)
       GROUP BY s.movie_id
     ),
     movie_pay AS (
       SELECT s.movie_id, SUM(e.gross - e.refund) AS revenue, SUM(e.gross) AS gross, SUM(e.refund) AS refund
       FROM simulated_revenue_events e
       JOIN showtimes s ON s.id = e.showtime_id
       JOIN cinema_halls ch ON ch.id = s.hall_id
       WHERE DATE(e.occurred_at AT TIME ZONE 'Asia/Karachi') BETWEEN $1::date AND $2::date
         AND ($3::int IS NULL OR ch.cinema_id = $3)
         AND ($4::int IS NULL OR s.movie_id = $4)
       GROUP BY s.movie_id
     ),
     movie_occ AS (
       SELECT
         s.movie_id,
         COALESCE(SUM((SELECT COUNT(*)::int FROM hall_seats hs WHERE hs.hall_id = s.hall_id AND hs.is_active = TRUE AND hs.is_aisle = FALSE)), 0)::int AS total_seats,
         COALESCE(SUM((SELECT COUNT(*)::int FROM booking_seats bs JOIN bookings b ON b.id = bs.booking_id WHERE bs.showtime_id = s.id AND b.booking_status = 'confirmed')), 0)::int AS booked_seats
       FROM showtimes s
       JOIN cinema_halls ch ON ch.id = s.hall_id
       WHERE s.is_active = TRUE
         AND DATE(s.start_time AT TIME ZONE 'Asia/Karachi') BETWEEN $1::date AND $2::date
         AND ($3::int IS NULL OR ch.cinema_id = $3)
         AND ($4::int IS NULL OR s.movie_id = $4)
       GROUP BY s.movie_id
     )
     SELECT
       m.id,
       m.title,
       m.poster_path AS "posterPath",
       COALESCE(mb.bookings, 0)::int AS bookings,
       COALESCE(mb.tickets, 0)::int AS tickets,
       COALESCE(mp.revenue, 0) AS revenue, COALESCE(mp.gross, 0) AS gross, COALESCE(mp.refund, 0) AS refund,
       CASE
         WHEN COALESCE(mo.total_seats, 0) > 0
           THEN ROUND((mo.booked_seats::numeric / mo.total_seats::numeric) * 100, 1)
         ELSE 0
       END AS occupancy
     FROM movies m
     LEFT JOIN movie_bk mb ON mb.movie_id = m.id
     LEFT JOIN movie_pay mp ON mp.movie_id = m.id
     LEFT JOIN movie_occ mo ON mo.movie_id = m.id
     WHERE mb.movie_id IS NOT NULL OR mp.movie_id IS NOT NULL OR mo.movie_id IS NOT NULL
     ORDER BY bookings DESC, revenue DESC, m.id ASC
     LIMIT 6`,
    [range.startDate, range.endDate, cId, mId]
  );

  // 6. Top Performing Cinemas
  const topCinemasRes = await conn.query(
    `WITH cinema_bk AS (
       SELECT
         ch.cinema_id,
         COUNT(b.id)::int AS bookings
       FROM bookings b
       JOIN showtimes s ON s.id = b.showtime_id
       JOIN cinema_halls ch ON ch.id = s.hall_id
       WHERE b.booking_status = 'confirmed'
         AND DATE(b.created_at AT TIME ZONE 'Asia/Karachi') BETWEEN $1::date AND $2::date
         AND ($3::int IS NULL OR ch.cinema_id = $3)
         AND ($4::int IS NULL OR s.movie_id = $4)
       GROUP BY ch.cinema_id
     ),
     cinema_pay AS (
       SELECT ch.cinema_id, SUM(e.gross - e.refund) AS revenue, SUM(e.gross) AS gross, SUM(e.refund) AS refund
       FROM simulated_revenue_events e
       JOIN showtimes s ON s.id = e.showtime_id
       JOIN cinema_halls ch ON ch.id = s.hall_id
       WHERE DATE(e.occurred_at AT TIME ZONE 'Asia/Karachi') BETWEEN $1::date AND $2::date
         AND ($3::int IS NULL OR ch.cinema_id = $3)
         AND ($4::int IS NULL OR s.movie_id = $4)
       GROUP BY ch.cinema_id
     ),
     cinema_occ AS (
       SELECT
         ch.cinema_id,
         COALESCE(SUM((SELECT COUNT(*)::int FROM hall_seats hs WHERE hs.hall_id = ch.id AND hs.is_active = TRUE AND hs.is_aisle = FALSE)), 0)::int AS total_seats,
         COALESCE(SUM((SELECT COUNT(*)::int FROM booking_seats bs JOIN bookings b ON b.id = bs.booking_id WHERE bs.showtime_id = s.id AND b.booking_status = 'confirmed')), 0)::int AS booked_seats
       FROM showtimes s
       JOIN cinema_halls ch ON ch.id = s.hall_id
       WHERE s.is_active = TRUE
         AND DATE(s.start_time AT TIME ZONE 'Asia/Karachi') BETWEEN $1::date AND $2::date
         AND ($3::int IS NULL OR ch.cinema_id = $3)
         AND ($4::int IS NULL OR s.movie_id = $4)
       GROUP BY ch.cinema_id
     )
     SELECT
       c.id,
       c.name,
       c.city,
       COALESCE(cb.bookings, 0)::int AS "totalBookings",
       COALESCE(cp.revenue, 0) AS revenue, COALESCE(cp.gross, 0) AS gross, COALESCE(cp.refund, 0) AS refund,
       CASE
         WHEN COALESCE(co.total_seats, 0) > 0
           THEN ROUND((co.booked_seats::numeric / co.total_seats::numeric) * 100, 1)
         ELSE 0
       END AS "avgOccupancy"
     FROM cinemas c
     LEFT JOIN cinema_bk cb ON cb.cinema_id = c.id
     LEFT JOIN cinema_pay cp ON cp.cinema_id = c.id
     LEFT JOIN cinema_occ co ON co.cinema_id = c.id
     WHERE cb.cinema_id IS NOT NULL OR cp.cinema_id IS NOT NULL OR co.cinema_id IS NOT NULL
     ORDER BY "totalBookings" DESC, revenue DESC, c.id ASC`,
    [range.startDate, range.endDate, cId, mId]
  );

  const kpi = kpiRes.rows[0];
  const occ = occRes.rows[0];
  const avgOccupancy =
    occ.total_seats > 0 ? Math.round(occ.booked_seats * 1000 / occ.total_seats) / 10 : 0;
  const period = [range.startDate, range.endDate, cId, mId];
  const screeningFormats = await readScreeningFormats(conn, period);
  const pdfDetails = includePdfDetails ? { recentBookings: await readRecentBookings(conn, period) } : undefined;

  return {
    range,
    filters: {
      cinema: cId == null ? 'All cinemas' : kpi.cinema_name || `Cinema #${cId}`,
      movie: mId == null ? 'All movies' : kpi.movie_title || `Movie #${mId}`,
    },
    kpis: {
      totalRevenue: Number(kpi.current_revenue) || 0,
      grossPayments: Number(kpi.gross_payments),
      simulatedRefunds: Number(kpi.simulated_refunds),
      revenueGrowth: safeGrowth(kpi.current_revenue, kpi.prev_revenue),
      totalBookings: kpi.current_bookings,
      ticketsSold: kpi.tickets_sold,
      averageBookingValue: kpi.average_booking_value == null ? null : Number(kpi.average_booking_value),
      bookingsGrowth: safeGrowth(kpi.current_bookings, kpi.prev_bookings),
      activeUsers: kpi.active_accounts,
      activeBookingUsers: kpi.active_booking_users,
      avgOccupancy,
      totalSeats: occ.total_seats,
      bookedSeats: occ.booked_seats,
      showtimes: occ.showtimes,
    },
    trend: trendRes.rows.map((r) => ({
      date: r.date,
      label: r.label,
      revenue: Number(r.revenue) || 0,
      grossPayments: Number(r.gross), simulatedRefunds: Number(r.refund),
      bookings: r.bookings,
      tickets: r.tickets,
    })),
    statusDistribution: {
      confirmed: kpi.current_bookings,
      cancelled: kpi.cancelled_bookings,
      failedPayments: kpi.failed_payments,
    },
    paymentDistribution: {
      succeeded: kpi.successful_payments,
      failed: kpi.failed_payments,
    },
    hallOccupancy: hallOccRes.rows.map((h) => ({
      ...h,
      occupancy: h.totalSeats > 0 ? Math.round(h.bookedSeats * 1000 / h.totalSeats) / 10 : 0,
    })),
    topMovies: topMoviesRes.rows.map((m) => ({
      ...m,
      revenue: Number(m.revenue) || 0,
      grossPayments: Number(m.gross), simulatedRefunds: Number(m.refund),
      occupancy: Number(m.occupancy) || 0,
    })),
    topCinemas: topCinemasRes.rows.map((c) => ({
      ...c,
      revenue: Number(c.revenue) || 0,
      grossPayments: Number(c.gross), simulatedRefunds: Number(c.refund),
      avgOccupancy: Number(c.avgOccupancy) || 0,
    })),
    screeningFormats,
    ...pdfDetails,
  };
}

function buildReportsCsv(report) {
  const headers = ['Section', 'Name', 'City / Detail', 'Bookings', 'Net simulated revenue (PKR)', 'Occupancy (%)', 'Unique customers', 'Average booking value (PKR)', 'Seats booked', 'Seat capacity', 'Gross payments (PKR)', 'Simulated refunds (PKR)', 'Tickets sold', 'Showtimes', 'Status count'];
  const rows = [
    ['Summary', `Period ${report.range.startDate} to ${report.range.endDate}`, 'Payment and refund dates (PKT)', report.kpis.totalBookings, report.kpis.totalRevenue, report.kpis.avgOccupancy, report.kpis.activeBookingUsers, report.kpis.averageBookingValue, report.kpis.bookedSeats, report.kpis.totalSeats, report.kpis.grossPayments, report.kpis.simulatedRefunds, report.kpis.ticketsSold, report.kpis.showtimes],
    ...report.topMovies.map((m) => ['Top Movie', m.title, '-', m.bookings, m.revenue, m.occupancy, '', '', '', '', m.grossPayments, m.simulatedRefunds, m.tickets]),
    ...report.topCinemas.map((c) => ['Top Cinema', c.name, c.city, c.totalBookings, c.revenue, c.avgOccupancy, '', '', '', '', c.grossPayments, c.simulatedRefunds]),
    ...report.hallOccupancy.map((hall) => ['Hall Occupancy', hall.hallName, hall.cinemaName, '', '', hall.occupancy, '', '', hall.bookedSeats, hall.totalSeats]),
    ...report.trend.map((day) => ['Daily Trend', day.date, 'PKT', day.bookings, day.revenue, '', '', '', '', '', day.grossPayments, day.simulatedRefunds, day.tickets]),
    ...(report.screeningFormats ?? []).map(({ format, count }) => ['Screening Format', format, 'Confirmed bookings by creation date (PKT)', count]),
    ['Booking Status', 'Confirmed', 'Booking creation date (PKT)', '', '', '', '', '', '', '', '', '', '', '', report.statusDistribution.confirmed],
    ['Booking Status', 'Cancelled', 'Cancellation date (PKT)', '', '', '', '', '', '', '', '', '', '', '', report.statusDistribution.cancelled],
    ['Payment Status', 'Succeeded', 'Payment attempt date (PKT)', '', '', '', '', '', '', '', '', '', '', '', report.paymentDistribution.succeeded],
    ['Payment Status', 'Failed', 'Payment attempt date (PKT)', '', '', '', '', '', '', '', '', '', '', '', report.paymentDistribution.failed],
  ];
  return buildCsv(headers, rows);
}

module.exports = {
  getAdminReports,
  buildReportsCsv,
};
