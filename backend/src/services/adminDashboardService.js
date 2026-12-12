const db = require('../config/db');
const ApiError = require('../utils/ApiError');

function parseRangeDays(range = '30d') {
  if (range === '7d') return 7;
  if (range === '90d') return 90;
  if (range === '365d' || range === 'all') return 365;
  if (range === '30d') return 30;
  throw new ApiError(400, 'Invalid dashboard range.');
}

function computeGrowth(current, previous) {
  const cur = Number(current) || 0;
  const prev = Number(previous) || 0;
  if (prev === 0) {
    return cur !== 0 ? null : 0;
  }
  return Number((((cur - prev) / Math.abs(prev)) * 100).toFixed(1));
}

async function getDashboardData(filters) {
  return db.withReadSnapshot((conn) => readDashboard(conn, filters));
}

async function readDashboard(conn, { range = '30d' } = {}) {
  const days = parseRangeDays(range);
  const today = "(NOW() AT TIME ZONE 'Asia/Karachi')::date";
  const periodStart = `((${today} - ($1::int - 1))::timestamp AT TIME ZONE 'Asia/Karachi')`;
  const previousStart = `((${today} - ($1::int * 2 - 1))::timestamp AT TIME ZONE 'Asia/Karachi')`;

  // Successful charges and simulated refunds use their own event dates.
  const revenueRes = await conn.query(
    `SELECT
       COALESCE(SUM(gross - refund) FILTER (WHERE occurred_at >= ${periodStart}), 0) AS current_revenue,
       COALESCE(SUM(gross) FILTER (WHERE occurred_at >= ${periodStart}), 0) AS gross_payments,
       COALESCE(SUM(refund) FILTER (WHERE occurred_at >= ${periodStart}), 0) AS simulated_refunds,
       COALESCE(SUM(gross - refund) FILTER (WHERE occurred_at >= ${previousStart}
         AND occurred_at < ${periodStart}), 0) AS previous_revenue
     FROM simulated_revenue_events`, [days]
  );

  // 2. Bookings Counts & Status Distribution
  const bookingsRes = await conn.query(
    `SELECT
       COUNT(*) FILTER (WHERE b.booking_status = 'cancelled' AND
         COALESCE(b.cancelled_at, b.created_at) >= ${periodStart})::int AS period_cancelled,
       COUNT(*) FILTER (
         WHERE b.booking_status = 'confirmed'
           AND b.created_at >= ${periodStart}
       )::int AS period_confirmed,
       COUNT(*) FILTER (
         WHERE b.booking_status = 'confirmed'
           AND b.created_at >= ${previousStart}
           AND b.created_at < ${periodStart}
       )::int AS previous_confirmed
     FROM bookings b`,
    [days]
  );

  // 3. Pending reservations count
  const pendingRes = await conn.query(
    `SELECT COUNT(*)::int AS active_reservations
     FROM seat_reservations
     WHERE status = 'active' AND expires_at > NOW()`
  );

  // 4. Users KPIs
  const usersRes = await conn.query(
    `SELECT
       COUNT(*) FILTER (WHERE role = 'user' AND deleted_at IS NULL)::int AS total_customers,
       COUNT(*) FILTER (WHERE role = 'user' AND deleted_at IS NULL AND is_active = TRUE)::int AS active_customers,
       COUNT(*) FILTER (
         WHERE role = 'user' AND deleted_at IS NULL AND created_at >= ${periodStart}
       )::int AS period_new_users,
       COUNT(*) FILTER (
         WHERE role = 'user' AND deleted_at IS NULL
           AND created_at >= ${previousStart}
           AND created_at < ${periodStart}
       )::int AS previous_new_users
     FROM users`,
    [days]
  );

  // 5. Movies, Cinemas & Halls KPIs
  const inventoryRes = await conn.query(
    `SELECT
       (SELECT COUNT(*)::int FROM movies WHERE status <> 'inactive') AS active_movies,
       (SELECT COUNT(*)::int FROM movies WHERE status = 'now_showing') AS now_showing_movies,
       (SELECT COUNT(*)::int FROM movies WHERE status = 'coming_soon') AS coming_soon_movies,
       (SELECT COUNT(*)::int FROM cinemas WHERE is_active = TRUE) AS active_cinemas,
       (SELECT COUNT(*)::int FROM cinemas) AS total_cinemas,
       (SELECT COUNT(*)::int FROM cinema_halls WHERE is_active = TRUE) AS active_halls,
       (SELECT COUNT(*)::int FROM cinema_halls) AS total_halls`
  );

  // 6. Seat Occupancy across active showtimes in period
  const occupancyRes = await conn.query(
    `WITH showtime_caps AS (
       SELECT
         s.id AS showtime_id,
         COUNT(hs.id) FILTER (WHERE hs.is_active AND NOT hs.is_aisle)::int AS total_seats
       FROM showtimes s
       JOIN cinema_halls ch ON ch.id = s.hall_id
       LEFT JOIN hall_seats hs ON hs.hall_id = ch.id
       WHERE s.is_active = TRUE
         AND s.start_time < ((((NOW() AT TIME ZONE 'Asia/Karachi')::date + 1))::timestamp AT TIME ZONE 'Asia/Karachi')
         AND s.start_time >= ${periodStart}
       GROUP BY s.id
     ),
     showtime_booked AS (
       SELECT
         bs.showtime_id,
         COUNT(bs.id)::int AS booked_seats
       FROM booking_seats bs
       JOIN bookings b ON b.id = bs.booking_id AND b.booking_status = 'confirmed'
       GROUP BY bs.showtime_id
     )
     SELECT
       COALESCE(SUM(sc.total_seats), 0)::int AS total_seats,
       COALESCE(SUM(COALESCE(sb.booked_seats, 0)), 0)::int AS occupied_seats
     FROM showtime_caps sc
     LEFT JOIN showtime_booked sb ON sb.showtime_id = sc.showtime_id`,
    [days]
  );

  // 7. Daily Revenue / Bookings / Users Trend (PKT timezone)
  const trendRes = await conn.query(
    `WITH days AS (
       SELECT generate_series(
         (NOW() AT TIME ZONE 'Asia/Karachi')::date - ($1::int - 1),
         (NOW() AT TIME ZONE 'Asia/Karachi')::date,
         INTERVAL '1 day'
       )::date AS day_date
     ),
     daily_rev AS (
       SELECT
         DATE(occurred_at AT TIME ZONE 'Asia/Karachi') AS day_date,
         SUM(gross - refund) AS revenue, SUM(gross) AS gross, SUM(refund) AS refund
       FROM simulated_revenue_events
       WHERE occurred_at >= ${periodStart}
       GROUP BY 1
     ),
     daily_bk AS (
       SELECT
         DATE(b.created_at AT TIME ZONE 'Asia/Karachi') AS day_date,
         COUNT(*)::int AS bookings
       FROM bookings b
       WHERE b.booking_status = 'confirmed'
         AND b.created_at >= ${periodStart}
       GROUP BY 1
     ),
     daily_usr AS (
       SELECT
         DATE(u.created_at AT TIME ZONE 'Asia/Karachi') AS day_date,
         COUNT(*)::int AS users
       FROM users u
       WHERE u.role = 'user'
         AND u.created_at >= ${periodStart}
       GROUP BY 1
     )
     SELECT
       TO_CHAR(d.day_date, 'YYYY-MM-DD') AS date,
       TO_CHAR(d.day_date, 'Mon DD') AS label,
       COALESCE(dr.revenue, 0) AS revenue, COALESCE(dr.gross, 0) AS gross, COALESCE(dr.refund, 0) AS refund,
       COALESCE(dbk.bookings, 0)::int AS bookings,
       COALESCE(du.users, 0)::int AS users
     FROM days d
     LEFT JOIN daily_rev dr ON dr.day_date = d.day_date
     LEFT JOIN daily_bk dbk ON dbk.day_date = d.day_date
     LEFT JOIN daily_usr du ON du.day_date = d.day_date
     ORDER BY d.day_date ASC`,
    [days]
  );

  // 8. Bookings by Cinema
  const cinemaDistRes = await conn.query(
    `SELECT
       c.id,
       c.name,
       c.city,
       COUNT(b.id) FILTER (WHERE b.booking_status = 'confirmed')::int AS bookings,
       COALESCE((SELECT SUM(e.gross - e.refund) FROM simulated_revenue_events e
         JOIN showtimes screening ON screening.id = e.showtime_id
         JOIN cinema_halls venue ON venue.id = screening.hall_id
         WHERE venue.cinema_id = c.id AND e.occurred_at >= ${periodStart}), 0) AS revenue
     FROM cinemas c
     LEFT JOIN cinema_halls ch ON ch.cinema_id = c.id
     LEFT JOIN showtimes s ON s.hall_id = ch.id
     LEFT JOIN bookings b ON b.showtime_id = s.id AND b.created_at >= ${periodStart}
     GROUP BY c.id
     ORDER BY bookings DESC, revenue DESC, c.id ASC
     LIMIT 6`,
    [days]
  );

  // 9. Top Movies by Bookings
  const topMoviesRes = await conn.query(
    `SELECT
       m.id,
       m.title,
       m.poster_path AS "posterPath",
       COUNT(b.id) FILTER (WHERE b.booking_status = 'confirmed')::int AS bookings,
       COALESCE((SELECT SUM(e.gross - e.refund) FROM simulated_revenue_events e
         JOIN showtimes screening ON screening.id = e.showtime_id
         WHERE screening.movie_id = m.id AND e.occurred_at >= ${periodStart}), 0) AS revenue
     FROM movies m
     LEFT JOIN showtimes s ON s.movie_id = m.id
     LEFT JOIN bookings b ON b.showtime_id = s.id AND b.created_at >= ${periodStart}
     GROUP BY m.id
     ORDER BY bookings DESC, revenue DESC, m.id ASC
     LIMIT 5`,
    [days]
  );

  // 10. Recent Bookings
  const recentBookingsRes = await conn.query(
    `SELECT
       b.id,
       b.booking_reference AS "bookingReference",
       b.total_amount AS "totalAmount",
       b.booking_status AS "bookingStatus",
       b.created_at AS "createdAt",
       u.full_name AS "customerName",
       CASE WHEN u.deleted_at IS NULL THEN u.email END AS "customerEmail",
       m.title AS "movieTitle",
       m.poster_path AS "posterPath",
       b.cinema_name AS "cinemaName",
       ch.name AS "hallName",
       s.start_time AS "showtimeStart",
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
     LEFT JOIN booking_seats bs ON bs.booking_id = b.id
     WHERE b.booking_status = 'confirmed' AND b.created_at >= ${periodStart}
     GROUP BY b.id, u.id, m.id, ch.id, s.id
     ORDER BY b.created_at DESC
     LIMIT 6`,
    [days]
  );

  // 11. Upcoming Showtimes
  const upcomingShowtimesRes = await conn.query(
    `SELECT
       s.id,
       s.start_time AS "startTime",
       s.screening_format AS "screeningFormat",
       s.base_price AS "basePrice",
       m.title AS "movieTitle",
       m.poster_path AS "posterPath",
       c.name AS "cinemaName",
       ch.name AS "hallName",
       (SELECT COUNT(*)::int FROM hall_seats hs WHERE hs.hall_id = ch.id AND hs.is_active AND NOT hs.is_aisle) AS "totalSeats",
       (SELECT COUNT(*)::int
        FROM booking_seats bs
        JOIN bookings b ON b.id = bs.booking_id
        WHERE bs.showtime_id = s.id AND b.booking_status = 'confirmed') AS "bookedSeats"
     FROM showtimes s
     JOIN movies m ON m.id = s.movie_id
     JOIN cinema_halls ch ON ch.id = s.hall_id
     JOIN cinemas c ON c.id = ch.cinema_id
     WHERE s.is_active AND ch.is_active AND c.is_active AND m.status = 'now_showing' AND s.start_time > NOW()
     ORDER BY s.start_time ASC
     LIMIT 5`
  );

  const rev = revenueRes.rows[0];
  const bk = bookingsRes.rows[0];
  const usr = usersRes.rows[0];
  const inv = inventoryRes.rows[0];
  const occ = occupancyRes.rows[0];

  const totalSeats = Number(occ.total_seats) || 0;
  const occupiedSeats = Number(occ.occupied_seats) || 0;
  const occupancyRate = totalSeats > 0 ? Math.round(occupiedSeats * 1000 / totalSeats) / 10 : 0;

  return {
    range: days === 365 ? '365d' : range,
    kpis: {
      totalRevenue: Number(rev.current_revenue) || 0,
      grossPayments: Number(rev.gross_payments), simulatedRefunds: Number(rev.simulated_refunds),
      revenueGrowth: computeGrowth(rev.current_revenue, rev.previous_revenue),
      confirmedBookings: bk.period_confirmed,
      periodBookings: bk.period_confirmed,
      bookingsGrowth: computeGrowth(bk.period_confirmed, bk.previous_confirmed),
      registeredCustomers: usr.total_customers,
      activeCustomers: usr.active_customers,
      usersGrowth: computeGrowth(usr.period_new_users, usr.previous_new_users),
      activeMovies: inv.active_movies,
      nowShowingMovies: inv.now_showing_movies,
      comingSoonMovies: inv.coming_soon_movies,
      activeCinemas: inv.active_cinemas,
      totalCinemas: inv.total_cinemas,
      activeHalls: inv.active_halls,
      totalHalls: inv.total_halls,
      occupancyRate,
      occupiedSeats,
      availableSeats: Math.max(0, totalSeats - occupiedSeats),
      totalSeats,
    },
    bookingStatusDistribution: {
      confirmed: bk.period_confirmed,
      cancelled: bk.period_cancelled,
    },
    activeReservations: pendingRes.rows[0]?.active_reservations ?? 0,
    trend: trendRes.rows.map((r) => ({
      date: r.date,
      label: r.label,
      revenue: Number(r.revenue) || 0,
      grossPayments: Number(r.gross), simulatedRefunds: Number(r.refund),
      bookings: r.bookings,
      users: r.users,
    })),
    bookingsByCinema: cinemaDistRes.rows.map((c) => ({
      ...c,
      revenue: Number(c.revenue) || 0,
    })),
    topMovies: topMoviesRes.rows.map((m) => ({
      ...m,
      revenue: Number(m.revenue) || 0,
    })),
    recentBookings: recentBookingsRes.rows.map((b) => ({
      ...b,
      totalAmount: Number(b.totalAmount) || 0,
    })),
    upcomingShowtimes: upcomingShowtimesRes.rows.map((s) => ({
      ...s,
      basePrice: Number(s.basePrice) || 0,
    })),
  };
}

module.exports = {
  getDashboardData,
};
