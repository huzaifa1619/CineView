const db = require('../config/db');
const ApiError = require('../utils/ApiError');
const { requireCalendarDate, requirePositiveInteger, optionalFilterId, requireQueryString, requireStatusFilter } = require('../utils/adminInput');

const { TURNAROUND_MINUTES, withScreeningTransaction, saveShowtimePrices } = require('./screeningIntegrity');
const { canonicalFormat } = require('../utils/screeningFormats');

const SHOWTIME_ROWS = `SELECT
       s.id,
       s.movie_id AS "movieId",
       m.title AS "movieTitle",
       m.poster_path AS "posterPath",
       m.duration_minutes AS "durationMinutes",
       c.id AS "cinemaId",
       c.name AS "cinemaName",
       c.city AS "cinemaCity",
       ch.id AS "hallId",
       ch.name AS "hallName",
       ch.hall_type AS "hallType",
       s.start_time AS "startTime",
       s.end_time AS "endTime",
       s.base_price AS "basePrice",
       COALESCE((SELECT json_agg(json_build_object('name', sc.name, 'slug', sc.slug, 'price', p.price) ORDER BY sc.display_order)
         FROM showtime_seat_prices p JOIN seat_categories sc ON sc.id = p.category_id WHERE p.showtime_id = s.id), '[]'::json) AS "categoryPrices",
       s.screening_format AS "screeningFormat",
       s.is_active AS "isActive",
       (SELECT COUNT(*)::int FROM hall_seats hs WHERE hs.hall_id = ch.id AND hs.is_active = TRUE AND hs.is_aisle = FALSE) AS "totalSeats",
       (SELECT COUNT(*)::int
        FROM booking_seats bs
        JOIN bookings b ON b.id = bs.booking_id
        WHERE bs.showtime_id = s.id AND b.booking_status = 'confirmed') AS "bookedSeats",
       (SELECT COUNT(*)::int FROM bookings b WHERE b.showtime_id = s.id AND b.booking_status = 'confirmed') AS "confirmedBookings",
       CASE
         WHEN s.is_active = FALSE THEN 'cancelled'
         WHEN s.start_time <= NOW() AND s.end_time > NOW() THEN 'running'
         WHEN s.end_time <= NOW() THEN 'completed'
         ELSE 'scheduled'
       END AS "computedStatus"
     FROM showtimes s
     JOIN movies m ON m.id = s.movie_id
     JOIN cinema_halls ch ON ch.id = s.hall_id
     JOIN cinemas c ON c.id = ch.cinema_id`;

function mapShowtime(row) {
  return {
    ...row,
    basePrice: Number(row.basePrice),
    occupancyRate: row.totalSeats > 0 ? Math.round(row.bookedSeats * 1000 / row.totalSeats) / 10 : 0,
  };
}

async function getSavedShowtime(client, id) {
  const { rows } = await client.query(`${SHOWTIME_ROWS} WHERE s.id = $1`, [id]);
  if (!rows.length) throw new ApiError(404, 'Showtime not found.');
  return mapShowtime(rows[0]);
}

async function getAdminShowtime(id) {
  return getSavedShowtime(db, id);
}

async function listAdminShowtimes({
  q = '',
  sort = 'latest',
  date = '',
  cinemaId = '',
  hallId = '',
  movieId = '',
  format = '',
  status = 'all',
  page = 1,
  limit = 15,
} = {}) {
  const conditions = [];
  const params = [];
  const search = requireQueryString(q, 'Search');
  if (search) {
    params.push(`%${search}%`);
    conditions.push(`(m.title ILIKE $${params.length} OR c.name ILIKE $${params.length} OR ch.name ILIKE $${params.length})`);
  }
  const order = sort === 'earliest' ? 'ASC' : 'DESC';

  if (date && date !== 'all') {
    params.push(requireCalendarDate(date, 'Showtime date'));
    conditions.push(`DATE(s.start_time AT TIME ZONE 'Asia/Karachi') = $${params.length}::date`);
  }

  if (cinemaId && cinemaId !== 'all') {
    params.push(optionalFilterId(cinemaId, 'Cinema ID'));
    conditions.push(`c.id = $${params.length}`);
  }

  if (hallId && hallId !== 'all') {
    params.push(optionalFilterId(hallId, 'Hall ID'));
    conditions.push(`ch.id = $${params.length}`);
  }

  if (movieId && movieId !== 'all') {
    params.push(optionalFilterId(movieId, 'Movie ID'));
    conditions.push(`m.id = $${params.length}`);
  }

  if (format && format !== 'all') {
    params.push(requireQueryString(format, 'Screening format'));
    conditions.push(`LOWER(s.screening_format) = LOWER($${params.length})`);
  }

  requireStatusFilter(status, ['scheduled', 'running', 'completed', 'cancelled'], 'showtime status');
  if (status === 'scheduled') {
    conditions.push('s.is_active = TRUE AND s.start_time > NOW()');
  } else if (status === 'running') {
    conditions.push('s.is_active = TRUE AND s.start_time <= NOW() AND s.end_time > NOW()');
  } else if (status === 'completed') {
    conditions.push('s.is_active = TRUE AND s.end_time <= NOW()');
  } else if (status === 'cancelled') {
    conditions.push('s.is_active = FALSE');
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const statsRes = await db.query(
    `WITH st_metrics AS (
       SELECT
         s.id,
         s.is_active,
         s.start_time,
         s.end_time,
         (SELECT COUNT(*)::int FROM hall_seats hs WHERE hs.hall_id = s.hall_id AND hs.is_active = TRUE AND hs.is_aisle = FALSE) AS total_seats,
         (SELECT COUNT(*)::int FROM booking_seats bs JOIN bookings b ON b.id = bs.booking_id WHERE bs.showtime_id = s.id AND b.booking_status = 'confirmed') AS booked_seats
       FROM showtimes s
     )
     SELECT
       COUNT(*) FILTER (WHERE is_active = TRUE)::int AS total_showtimes,
       COUNT(*) FILTER (WHERE is_active AND start_time > NOW())::int AS upcoming,
       COUNT(*) FILTER (WHERE NOT is_active)::int AS cancelled,
       COUNT(*) FILTER (
         WHERE is_active = TRUE
           AND DATE(start_time AT TIME ZONE 'Asia/Karachi') = (NOW() AT TIME ZONE 'Asia/Karachi')::date
       )::int AS active_today,
       COALESCE(SUM(total_seats) FILTER (WHERE is_active = TRUE AND start_time >= NOW() - INTERVAL '7 days'), 0)::int AS total_seats,
       COALESCE(SUM(booked_seats) FILTER (WHERE is_active = TRUE AND start_time >= NOW() - INTERVAL '7 days'), 0)::int AS booked_seats,
       ARRAY(SELECT DISTINCT screening_format FROM showtimes ORDER BY screening_format) AS screening_formats
     FROM st_metrics`
  );

  const countRes = await db.query(
    `SELECT COUNT(*)::int AS total
     FROM showtimes s
     JOIN movies m ON m.id = s.movie_id
     JOIN cinema_halls ch ON ch.id = s.hall_id
     JOIN cinemas c ON c.id = ch.cinema_id
     ${whereClause}`,
    params
  );

  const safeLimit = Math.min(requirePositiveInteger(limit, 'Limit'), 100);
  const safePage = requirePositiveInteger(page, 'Page');
  const offset = (safePage - 1) * safeLimit;
  const listParams = [...params, safeLimit, offset];

  const rowsRes = await db.query(
    `${SHOWTIME_ROWS}
     ${whereClause}
     ORDER BY s.start_time ${order}, s.id ${order}
     LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`,
    listParams
  );

  const st = statsRes.rows[0];
  const avgOccupancy =
    st.total_seats > 0 ? Math.round((st.booked_seats / st.total_seats) * 100) : 0;

  return {
    showtimes: rowsRes.rows.map(mapShowtime),
    screeningFormats: st.screening_formats,
    total: countRes.rows[0]?.total ?? 0,
    page: safePage,
    limit: safeLimit,
    stats: {
      totalShowtimes: st.total_showtimes,
      activeToday: st.active_today,
      upcoming: st.upcoming,
      cancelled: st.cancelled,
      totalSeats: st.total_seats,
      avgOccupancy,
    },
  };
}

async function validateAndComputeShowtime(conn, {
  movieId,
  hallId,
  startTime,
  screeningFormat,
  basePrice,
  excludeShowtimeId = null,
  original = null,
}) {
  const mId = Number(movieId);
  const hId = Number(hallId);
  const price = Number(basePrice);

  if (!Number.isInteger(mId) || mId <= 0) throw new ApiError(400, 'Valid movie is required.');
  if (!Number.isInteger(hId) || hId <= 0) throw new ApiError(400, 'Valid hall is required.');
  if (!Number.isFinite(price) || price < 0.01 || price > 99999999.99) throw new ApiError(400, 'Base price must be greater than 0.');

  let startDate = startTime;
  if (typeof startTime === 'string') {
    const match = /^(\d{4}-\d{2}-\d{2})[T ]((?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?)(Z|[+-]\d{2}:\d{2})?$/.exec(startTime);
    if (!match) throw new ApiError(400, 'Valid showtime start date and time are required.');
    requireCalendarDate(match[1], 'Showtime date');
    startDate = new Date(match[1] + 'T' + match[2] + (match[3] || '+05:00'));
  }
  if (!(startDate instanceof Date) || Number.isNaN(startDate.getTime())) {
    throw new ApiError(400, 'Valid showtime start date and time are required.');
  }
  if (startDate <= new Date()) {
    throw new ApiError(400, 'Showtime cannot be scheduled in the past.');
  }

  const movieRes = await conn.query(
    'SELECT id, title, duration_minutes, status FROM movies WHERE id = $1 LIMIT 1',
    [mId]
  );
  if (movieRes.rows.length === 0) throw new ApiError(404, 'Movie not found.');
  const movie = movieRes.rows[0];
  if (movie.status === 'inactive') {
    throw new ApiError(400, 'Cannot schedule a showtime for an inactive movie.');
  }

  const hallRes = await conn.query(
    `SELECT ch.id, ch.name, ch.hall_type, ch.supported_formats, ch.is_active,
            c.name AS cinema_name, c.is_active AS cinema_is_active
     FROM cinema_halls ch
     JOIN cinemas c ON c.id = ch.cinema_id
     WHERE ch.id = $1
     LIMIT 1`,
    [hId]
  );
  if (hallRes.rows.length === 0) throw new ApiError(404, 'Cinema hall not found.');
  const hall = hallRes.rows[0];
  if (!hall.cinema_is_active || !hall.is_active) {
    throw new ApiError(400, 'Cannot schedule a showtime in an inactive cinema or hall.');
  }

  const supported = Array.isArray(hall.supported_formats) && hall.supported_formats.length > 0
    ? hall.supported_formats
    : ['2D'];
  const standardFormats = supported.map(canonicalFormat).filter(Boolean);
  const unchangedLegacy = original?.hall_id === hId && screeningFormat === original.screening_format &&
    !canonicalFormat(screeningFormat) && supported.includes(screeningFormat);
  const requestedFormat = screeningFormat == null ? standardFormats[0] : canonicalFormat(screeningFormat);
  const chosenFormat = unchangedLegacy ? screeningFormat : standardFormats.find((format) => format === requestedFormat);
  if (!chosenFormat) {
    throw new ApiError(
      400,
      standardFormats.length ? `Choose a format supported by ${hall.name}: ${standardFormats.join(', ')}.`
        : `Configure a supported screening format for ${hall.name} before scheduling.`
    );
  }

  const endDate = new Date(startDate.getTime() + movie.duration_minutes * 60000);
  const buffer = TURNAROUND_MINUTES;

  const overlapParams = [hId, startDate.toISOString(), endDate.toISOString(), buffer];
  let excludeSql = '';
  if (excludeShowtimeId) {
    overlapParams.push(Number(excludeShowtimeId));
    excludeSql = `AND s.id <> $${overlapParams.length}`;
  }

  const overlapRes = await conn.query(
    `SELECT s.id, s.start_time, s.end_time, m.title AS movie_title
     FROM showtimes s
     JOIN movies m ON m.id = s.movie_id
     WHERE s.hall_id = $1
       AND s.is_active = TRUE
       ${excludeSql}
       AND tstzrange(
             s.start_time - ($4::int * INTERVAL '1 minute'),
             s.end_time + ($4::int * INTERVAL '1 minute'),
             '[)'
           ) && tstzrange($2::timestamptz, $3::timestamptz, '[)')
     LIMIT 1`,
    overlapParams
  );

  if (overlapRes.rows.length > 0) {
    const conflict = overlapRes.rows[0];
    throw new ApiError(
      409,
      `Schedule conflict in ${hall.name}: overlaps with "${conflict.movie_title}" (including ${buffer}-minute turnaround buffer).`
    );
  }

  return {
    movieId: mId,
    hallId: hId,
    startTime: startDate.toISOString(),
    endTime: endDate.toISOString(),
    screeningFormat: chosenFormat,
    basePrice: Math.round(price * 100) / 100,
  };
}

async function createAdminShowtime(body) {
  return withScreeningTransaction(async (client) => {
    const valid = await validateAndComputeShowtime(client, body);
    const { rows: [{ id }] } = await client.query(
      'INSERT INTO showtimes (movie_id, hall_id, start_time, end_time, base_price, screening_format, is_active) VALUES ($1, $2, $3, $4, $5, $6, TRUE) RETURNING id',
      [valid.movieId, valid.hallId, valid.startTime, valid.endTime, valid.basePrice, valid.screeningFormat]
    );
    await saveShowtimePrices(client, id, valid.hallId, valid.basePrice);
    return getSavedShowtime(client, id);
  });
}

async function updateAdminShowtime(id, body) {
  return withScreeningTransaction(async (client) => {
    const { rows: [existing] } = await client.query('SELECT * FROM showtimes WHERE id = $1', [id]);
    if (!existing) throw new ApiError(404, 'Showtime not found.');
    if (!existing.is_active) throw new ApiError(409, 'Cannot modify a cancelled showtime.');

    const { rows: [refs] } = await client.query(
      'SELECT EXISTS (SELECT 1 FROM bookings WHERE showtime_id = $1) AS has_bookings, ' +
      "EXISTS (SELECT 1 FROM seat_reservations WHERE showtime_id = $1 AND status = 'active' AND expires_at > clock_timestamp()) AS has_holds",
      [id]
    );
    if (refs.has_bookings || refs.has_holds) {
      throw new ApiError(409, 'Cannot modify a showtime with bookings or active reservations.');
    }

    const valid = await validateAndComputeShowtime(client, {
      movieId: body.movieId ?? existing.movie_id,
      hallId: body.hallId ?? existing.hall_id,
      startTime: body.startTime ?? existing.start_time,
      screeningFormat: body.screeningFormat ?? existing.screening_format,
      basePrice: body.basePrice ?? existing.base_price,
      excludeShowtimeId: id,
      original: existing,
    });
    await client.query(
      'UPDATE showtimes SET movie_id = $1, hall_id = $2, start_time = $3, end_time = $4, ' +
      'base_price = $5, screening_format = $6, updated_at = NOW() WHERE id = $7',
      [valid.movieId, valid.hallId, valid.startTime, valid.endTime, valid.basePrice, valid.screeningFormat, id]
    );
    if (valid.hallId !== existing.hall_id || valid.basePrice !== Number(existing.base_price)) {
      await saveShowtimePrices(client, id, valid.hallId, valid.basePrice);
    }
    return getSavedShowtime(client, id);
  });
}

async function cancelAdminShowtime(id) {
  return withScreeningTransaction(async (client) => {
    const existing = await client.query('SELECT id FROM showtimes WHERE id = $1', [id]);
    if (!existing.rowCount) throw new ApiError(404, 'Showtime not found.');

    const confirmed = await client.query(
      "SELECT 1 FROM bookings WHERE showtime_id = $1 AND booking_status = 'confirmed' LIMIT 1",
      [id]
    );
    if (confirmed.rowCount) throw new ApiError(409, 'Cannot cancel a showtime with confirmed bookings.');

    await client.query('UPDATE showtimes SET is_active = FALSE, updated_at = NOW() WHERE id = $1', [id]);
    await client.query(
      "WITH holds AS (UPDATE seat_reservations SET status = 'cancelled', updated_at = NOW() " +
      "WHERE showtime_id = $1 AND status = 'active' RETURNING id) " +
      'DELETE FROM reservation_seats WHERE reservation_id IN (SELECT id FROM holds)',
      [id]
    );
    return { cancelled: true, message: 'Showtime cancelled successfully.' };
  });
}

module.exports = {
  listAdminShowtimes,
  getAdminShowtime,
  createAdminShowtime,
  updateAdminShowtime,
  cancelAdminShowtime,
};
