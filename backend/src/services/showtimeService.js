const db = require('../config/db');
const ApiError = require('../utils/ApiError');

const PUBLIC_CINEMA_FIELDS = 'id, name, city, address, image_path AS "imagePath", latitude, longitude, phone_number AS "phoneNumber", facilities';

async function listLocations() {
  const result = await db.query(
    `
      SELECT DISTINCT city
      FROM cinemas
      WHERE is_active = TRUE
      ORDER BY city ASC
    `
  );
  return result.rows.map((r) => r.city);
}

async function listCinemas({ city = '', search = '' } = {}) {
  const params = [];
  let whereClause = 'WHERE is_active = TRUE';

  if (city) {
    params.push(city);
    whereClause += ` AND LOWER(city) = LOWER($${params.length})`;
  }
  if (search) {
    params.push(search);
    whereClause += ` AND STRPOS(LOWER(name), LOWER($${params.length})) > 0`;
  }

  const result = await db.query(
    `
      SELECT ${PUBLIC_CINEMA_FIELDS}
      FROM cinemas
      ${whereClause}
      ORDER BY city ASC, name ASC
    `,
    params
  );

  return result.rows;
}

async function getCinemaById(id) {
  const { rows: [cinema] } = await db.query(
    `SELECT ${PUBLIC_CINEMA_FIELDS} FROM cinemas WHERE id = $1 AND is_active = TRUE`,
    [id]
  );
  if (!cinema) throw new ApiError(404, 'Cinema not found.');
  return cinema;
}

async function listShowtimes({ movieId, cinemaId, date }) {
  const movieRes = await db.query(
    `SELECT id, status FROM movies WHERE id = $1 AND status <> 'inactive' LIMIT 1`,
    [movieId]
  );

  if (movieRes.rows.length === 0) {
    throw new ApiError(404, 'Movie not found.');
  }

  if (movieRes.rows[0].status === 'coming_soon') {
    return {
      showtimes: [],
      comingSoon: true,
    };
  }

  const result = await db.query(
    `
      SELECT
        s.id,
        s.movie_id,
        s.hall_id,
        s.start_time,
        s.end_time,
        s.base_price,
        ch.name AS hall_name,
        ch.hall_type,
        s.screening_format,
        ch.total_rows,
        ch.total_cols,
        c.id AS cinema_id,
        c.name AS cinema_name,
        c.city AS cinema_city,
        c.address AS cinema_address
      FROM showtimes s
      JOIN cinema_halls ch ON ch.id = s.hall_id
      JOIN cinemas c ON c.id = ch.cinema_id
      WHERE s.movie_id = $1
        AND c.id = $2
        AND (s.start_time AT TIME ZONE 'Asia/Karachi')::date = $3::date
        AND s.is_active = TRUE
        AND ch.is_active = TRUE
        AND c.is_active = TRUE
        AND s.start_time > NOW()
      ORDER BY s.start_time ASC, ch.name ASC
    `,
    [movieId, cinemaId, date]
  );

  return {
    comingSoon: false,
    showtimes: result.rows.map((row) => ({
      id: row.id,
      movieId: row.movie_id,
      hallId: row.hall_id,
      hallName: row.hall_name,
      hallType: row.hall_type,
      screeningFormat: row.screening_format,
      totalRows: row.total_rows,
      totalCols: row.total_cols,
      cinemaId: row.cinema_id,
      cinemaName: row.cinema_name,
      cinemaCity: row.cinema_city,
      cinemaAddress: row.cinema_address,
      startTime: row.start_time,
      endTime: row.end_time,
      basePrice: Number(row.base_price),
    })),
  };
}

async function getShowtimeById(id) {
  const result = await db.query(
    `
      SELECT
        s.id,
        s.movie_id,
        s.hall_id,
        s.start_time,
        s.end_time,
        s.base_price,
        s.is_active AS showtime_active,
        ch.name AS hall_name,
        ch.hall_type,
        s.screening_format,
        ch.total_rows,
        ch.total_cols,
        ch.is_active AS hall_active,
        c.id AS cinema_id,
        c.name AS cinema_name,
        c.city AS cinema_city,
        c.address AS cinema_address,
        c.is_active AS cinema_active,
        m.title AS movie_title,
        m.poster_path AS movie_poster_path,
        m.backdrop_path AS movie_backdrop_path,
        m.duration_minutes AS movie_duration_minutes,
        m.age_rating AS movie_age_rating,
        m.status AS movie_status
      FROM showtimes s
      JOIN cinema_halls ch ON ch.id = s.hall_id
      JOIN cinemas c ON c.id = ch.cinema_id
      JOIN movies m ON m.id = s.movie_id
      WHERE s.id = $1
      LIMIT 1
    `,
    [id]
  );

  if (result.rows.length === 0) {
    throw new ApiError(404, 'Showtime not found.');
  }

  const row = result.rows[0];
  if (
    !row.showtime_active ||
    !row.hall_active ||
    !row.cinema_active ||
    row.movie_status !== 'now_showing'
  ) {
    throw new ApiError(404, 'Showtime is unavailable.');
  }

  if (new Date(row.start_time) <= new Date()) {
    throw new ApiError(410, 'This showtime has already started or expired.');
  }

  return {
    id: row.id,
    startTime: row.start_time,
    endTime: row.end_time,
    basePrice: Number(row.base_price),
    screeningFormat: row.screening_format,
    movie: {
      id: row.movie_id,
      title: row.movie_title,
      posterPath: row.movie_poster_path,
      backdropPath: row.movie_backdrop_path,
      durationMinutes: row.movie_duration_minutes,
      ageRating: row.movie_age_rating,
      status: row.movie_status,
    },
    cinema: {
      id: row.cinema_id,
      name: row.cinema_name,
      city: row.cinema_city,
      address: row.cinema_address,
    },
    hall: {
      id: row.hall_id,
      name: row.hall_name,
      hallType: row.hall_type,
      screeningFormat: row.screening_format,
      totalRows: row.total_rows,
      totalCols: row.total_cols,
    },
  };
}

module.exports = {
  listLocations,
  listCinemas,
  getCinemaById,
  listShowtimes,
  getShowtimeById,
};
