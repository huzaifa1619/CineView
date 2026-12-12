const db = require('../config/db');
const ApiError = require('../utils/ApiError');

function mapMovieRow(row) {
  return {
    id: row.id,
    title: row.title,
    slug: row.slug,
    description: row.description,
    durationMinutes: row.duration_minutes,
    releaseDate: row.release_date,
    ageRating: row.age_rating,
    director: row.director,
    cast: row.cast_members,
    language: row.language,
    posterPath: row.poster_path,
    backdropPath: row.backdrop_path,
    backdropPositionX: row.backdrop_position_x,
    backdropPositionY: row.backdrop_position_y,
    titleLogoPath: row.title_logo_path || null,
    titleLogoScale: row.title_logo_scale,
    titleLogoPositionX: row.title_logo_position_x,
    titleLogoPositionY: row.title_logo_position_y,
    trailerUrl: row.trailer_url,
    status: row.status,
    isFeatured: row.is_featured,
    featuredOrder: row.featured_order,
    genres: Array.isArray(row.genres) ? row.genres : [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

const movieSelect = (extraFields = '') => `
  SELECT
    m.id,
    m.title,
    m.slug,
    m.description,
    m.duration_minutes,
    m.release_date,
    m.age_rating,
    m.director,
    m.cast_members,
    m.language,
    m.poster_path,
    m.backdrop_path,
    m.backdrop_position_x,
    m.backdrop_position_y,
    m.title_logo_path,
    m.title_logo_scale,
    m.title_logo_position_x,
    m.title_logo_position_y,
    m.trailer_url,
    m.status,
    m.is_featured,
    m.featured_order,
    m.created_at,
    m.updated_at,
    COALESCE(
      JSON_AGG(
        JSON_BUILD_OBJECT('id', g.id, 'name', g.name, 'slug', g.slug)
        ORDER BY g.name
      ) FILTER (WHERE g.id IS NOT NULL),
      '[]'::json
    ) AS genres
    ${extraFields}
  FROM movies m
  LEFT JOIN movie_genres mg ON mg.movie_id = m.id
  LEFT JOIN genres g ON g.id = mg.genre_id
`;
const MOVIE_SELECT_BASE = movieSelect();

async function listMovies({ q = '', genre = '', status = '', limit = 24, offset = 0 } = {}) {
  const conditions = ["m.status <> 'inactive'"];
  const params = [];

  if (q) {
    params.push(`%${q}%`);
    conditions.push(`m.title ILIKE $${params.length}`);
  }

  if (status) {
    params.push(status);
    conditions.push(`m.status = $${params.length}`);
  }

  if (genre) {
    params.push(genre);
    conditions.push(`
      EXISTS (
        SELECT 1
        FROM movie_genres mg2
        JOIN genres g2 ON g2.id = mg2.genre_id
        WHERE mg2.movie_id = m.id
          AND (LOWER(g2.slug) = LOWER($${params.length}) OR LOWER(g2.name) = LOWER($${params.length}))
      )
    `);
  }

  const whereClause = `WHERE ${conditions.join(' AND ')}`;

  const countResult = await db.query(
    `SELECT COUNT(*)::int AS total FROM movies m ${whereClause}`,
    params
  );

  const listParams = [...params, limit, offset];
  const limitIdx = listParams.length - 1;
  const offsetIdx = listParams.length;

  const result = await db.query(
    `
      ${MOVIE_SELECT_BASE}
      ${whereClause}
      GROUP BY m.id
      ORDER BY
        CASE WHEN m.status = 'now_showing' THEN 0 ELSE 1 END,
        COALESCE(m.featured_order, 999),
        m.release_date DESC,
        m.id ASC
      LIMIT $${limitIdx} OFFSET $${offsetIdx}
    `,
    listParams
  );

  return {
    movies: result.rows.map(mapMovieRow),
    total: countResult.rows[0]?.total ?? 0,
  };
}

async function listFeaturedMovies() {
  const result = await db.query(
    `
      ${MOVIE_SELECT_BASE}
      WHERE m.is_featured = TRUE AND m.status <> 'inactive'
      GROUP BY m.id
      ORDER BY COALESCE(m.featured_order, 999) ASC, m.id ASC
      LIMIT 6
    `
  );

  return result.rows.map(mapMovieRow);
}

async function listMoviesAtCinema(cinemaId) {
  const { rows } = await db.query(
    `${movieSelect(", TO_CHAR(upcoming.starts_at AT TIME ZONE 'Asia/Karachi', 'YYYY-MM-DD') AS first_showtime_date, upcoming.formats")}
     JOIN (
       SELECT s.movie_id, MIN(s.start_time) AS starts_at,
              ARRAY_AGG(DISTINCT s.screening_format ORDER BY s.screening_format) AS formats
       FROM showtimes s
       JOIN cinema_halls h ON h.id = s.hall_id
       JOIN cinemas c ON c.id = h.cinema_id
       WHERE c.id = $1 AND c.is_active AND h.is_active AND s.is_active AND s.start_time > NOW()
       GROUP BY s.movie_id
     ) upcoming ON upcoming.movie_id = m.id
     WHERE m.status = 'now_showing'
     GROUP BY m.id, upcoming.starts_at, upcoming.formats
     ORDER BY upcoming.starts_at, m.title, m.id`,
    [cinemaId]
  );
  return rows.map((row) => ({ ...mapMovieRow(row), firstShowtimeDate: row.first_showtime_date, screeningFormats: row.formats }));
}

async function getMovieById(id) {
  const result = await db.query(
    `
      ${MOVIE_SELECT_BASE}
      WHERE m.id = $1 AND m.status <> 'inactive'
      GROUP BY m.id
      LIMIT 1
    `,
    [id]
  );

  if (result.rows.length === 0) {
    throw new ApiError(404, 'Movie not found.');
  }

  return mapMovieRow(result.rows[0]);
}

async function listGenres() {
  const result = await db.query(
    `
      SELECT g.id, g.name, g.slug
      FROM genres g
      WHERE EXISTS (
        SELECT 1
        FROM movie_genres mg
        JOIN movies m ON m.id = mg.movie_id
        WHERE mg.genre_id = g.id AND m.status <> 'inactive'
      )
      ORDER BY g.name ASC
    `
  );

  return result.rows;
}

module.exports = {
  listMovies,
  listFeaturedMovies,
  listMoviesAtCinema,
  getMovieById,
  listGenres,
};
