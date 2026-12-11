const db = require('../config/db');
const ApiError = require('../utils/ApiError');
const { toPublicUploadUrl } = require('../middleware/uploadMiddleware');
const { requireCalendarDate, requirePositiveInteger, requireQueryString } = require('../utils/adminInput');
const { withScreeningTransaction } = require('./screeningIntegrity');
const { parseYouTubeTrailer } = require('../../../shared/youtubeTrailer.mjs');
const { titleLogoDefaults, titleLogoScaleRange } = require('../../../shared/titleLogoSettings.mjs');

function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 120) || 'movie';
}

async function generateUniqueSlug(client, title, excludeId = null) {
  const base = slugify(title);
  let candidate = base;
  let counter = 1;

  while (true) {
    const params = [candidate];
    let sql = 'SELECT id FROM movies WHERE slug = $1';
    if (excludeId) {
      params.push(excludeId);
      sql += ' AND id <> $2';
    }
    const res = await client.query(`${sql} LIMIT 1`, params);
    if (res.rows.length === 0) {
      return candidate;
    }
    counter += 1;
    candidate = `${base}-${counter}`;
  }
}

function mapAdminMovieRow(row) {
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
    showtimeCount: Number(row.showtime_count) || 0,
    bookingCount: Number(row.booking_count) || 0,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

async function listAllGenres() {
  const res = await db.query('SELECT id, name, slug FROM genres ORDER BY name ASC');
  return res.rows;
}

async function listAdminMovies({ q = '', genre = '', status = '', featured = 'all', sort = 'newest', page = 1, limit = 10 } = {}) {
  const conditions = [];
  const params = [];

  if (q) {
    params.push(`%${requireQueryString(q, 'Search')}%`);
    conditions.push(`(m.title ILIKE $${params.length} OR COALESCE(m.director, '') ILIKE $${params.length})`);
  }

  if (status && status !== 'all') {
    params.push(status);
    conditions.push(`m.status = $${params.length}`);
  }

  if (featured !== 'all' && featured !== '') {
    if (!['true', 'false'].includes(featured)) throw new ApiError(400, 'Invalid featured filter.');
    params.push(featured === 'true');
    conditions.push(`m.is_featured = $${params.length}`);
  }

  if (genre && genre !== 'all') {
    params.push(genre);
    conditions.push(`
      EXISTS (
        SELECT 1
        FROM movie_genres mg2
        JOIN genres g2 ON g2.id = mg2.genre_id
        WHERE mg2.movie_id = m.id
          AND (LOWER(g2.slug) = LOWER($${params.length}) OR g2.id::text = $${params.length})
      )
    `);
  }

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const statsRes = await db.query(
    `SELECT
       COUNT(*)::int AS total_movies,
       COUNT(*) FILTER (WHERE status = 'now_showing')::int AS now_showing,
       COUNT(*) FILTER (WHERE status = 'coming_soon')::int AS coming_soon,
       COUNT(*) FILTER (WHERE status = 'inactive')::int AS inactive_count,
       COUNT(*) FILTER (WHERE is_featured AND status <> 'inactive')::int AS featured_count
     FROM movies`
  );

  const countRes = await db.query(
    `SELECT COUNT(*)::int AS total FROM movies m ${whereClause}`,
    params
  );

  const safeLimit = Math.min(requirePositiveInteger(limit, 'Limit'), 100);
  const safePage = requirePositiveInteger(page, 'Page');
  const offset = (safePage - 1) * safeLimit;

  let orderSql = 'm.created_at DESC, m.id DESC';
  if (sort === 'title') orderSql = 'm.title ASC';
  else if (sort === 'release') orderSql = 'm.release_date DESC NULLS LAST, m.id DESC';
  else if (sort === 'featured') orderSql = 'm.is_featured DESC, COALESCE(m.featured_order, 999) ASC, m.id DESC';

  const listParams = [...params, safeLimit, offset];
  const res = await db.query(
    `SELECT
       m.*, m.release_date::text AS release_date,
       COALESCE(
         JSON_AGG(DISTINCT JSONB_BUILD_OBJECT('id', g.id, 'name', g.name, 'slug', g.slug))
         FILTER (WHERE g.id IS NOT NULL),
         '[]'::json
       ) AS genres,
       (SELECT COUNT(*)::int FROM showtimes s WHERE s.movie_id = m.id AND s.is_active = TRUE) AS showtime_count,
       (SELECT COUNT(*)::int
        FROM bookings b
        JOIN showtimes s2 ON s2.id = b.showtime_id
        WHERE s2.movie_id = m.id AND b.booking_status = 'confirmed') AS booking_count
     FROM movies m
     LEFT JOIN movie_genres mg ON mg.movie_id = m.id
     LEFT JOIN genres g ON g.id = mg.genre_id
     ${whereClause}
     GROUP BY m.id
     ORDER BY ${orderSql}
     LIMIT $${listParams.length - 1} OFFSET $${listParams.length}`,
    listParams
  );

  return {
    movies: res.rows.map(mapAdminMovieRow),
    total: countRes.rows[0]?.total ?? 0,
    page: safePage,
    limit: safeLimit,
    stats: statsRes.rows[0],
  };
}

async function getAdminMovieById(id, conn = db) {
  if (!Number.isInteger(id) || id <= 0 || id > 2147483647) throw new ApiError(400, 'A valid movie ID is required.');
  const res = await conn.query(
    `SELECT
       m.*, m.release_date::text AS release_date,
       COALESCE(
         JSON_AGG(DISTINCT JSONB_BUILD_OBJECT('id', g.id, 'name', g.name, 'slug', g.slug))
         FILTER (WHERE g.id IS NOT NULL),
         '[]'::json
       ) AS genres,
       (SELECT COUNT(*)::int FROM showtimes s WHERE s.movie_id = m.id AND s.is_active = TRUE) AS showtime_count,
       (SELECT COUNT(*)::int
        FROM bookings b
        JOIN showtimes s2 ON s2.id = b.showtime_id
        WHERE s2.movie_id = m.id AND b.booking_status = 'confirmed') AS booking_count
     FROM movies m
     LEFT JOIN movie_genres mg ON mg.movie_id = m.id
     LEFT JOIN genres g ON g.id = mg.genre_id
     WHERE m.id = $1
     GROUP BY m.id
     LIMIT 1`,
    [id]
  );

  if (res.rows.length === 0) {
    throw new ApiError(404, 'Movie not found.');
  }

  return mapAdminMovieRow(res.rows[0]);
}

function parseGenreIds(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) {
    return raw.map((x) => Number(x)).filter((n) => Number.isInteger(n) && n > 0 && n <= 2147483647);
  }
  if (typeof raw === 'string') {
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed.map((x) => Number(x)).filter((n) => Number.isInteger(n) && n > 0);
      }
    } catch {
      return raw
        .split(',')
        .map((x) => Number(x.trim()))
        .filter((n) => Number.isInteger(n) && n > 0);
    }
  }
  return [];
}

function parseBoolean(val, fallback = false) {
  if (typeof val === 'boolean') return val;
  if (typeof val === 'string') {
    if (val.toLowerCase() === 'true' || val === '1') return true;
    if (val.toLowerCase() === 'false' || val === '0') return false;
  }
  return fallback;
}

function validateArtworkPath(value, label, required = false) {
  if (!value) {
    if (required) throw new ApiError(400, label + ' is required.');
    return;
  }
  let decoded;
  try { decoded = decodeURIComponent(value); } catch { throw new ApiError(400, label + ' has an invalid path.'); }
  const external = /^https?:\/\/[^/\s]+/i.test(value);
  const local = decoded.startsWith('/') && !decoded.startsWith('//') && !decoded.includes('\\')
    && !decoded.split(/[/?#]/).some((segment) => segment === '..');
  if (value.length > 500 || /[\x00-\x1f\x7f]/.test(decoded) || (!external && !local)) {
    throw new ApiError(400, label + ' has an invalid path.');
  }
}

function validateMovieFields({ title, description, durationMinutes, ageRating, director, language, featuredOrder, status }) {
  if (title.length < 2 || title.length > 200) throw new ApiError(400, 'Movie title must be 2?200 characters.');
  if (description.length < 10) throw new ApiError(400, 'Movie description must be at least 10 characters.');
  if (!Number.isInteger(durationMinutes) || durationMinutes < 30 || durationMinutes > 400) {
    throw new ApiError(400, 'Duration must be between 30 and 400 minutes.');
  }
  if (!ageRating || ageRating.length > 20 || director.length > 200 || !language || language.length > 60) {
    throw new ApiError(400, 'Age rating, director or language exceeds its field limits.');
  }
  if (featuredOrder != null && (!Number.isInteger(featuredOrder) || featuredOrder < 1 || featuredOrder > 2147483647)) {
    throw new ApiError(400, 'Featured order must be a positive integer.');
  }
  if (!['now_showing', 'coming_soon', 'inactive'].includes(status)) throw new ApiError(400, 'Invalid movie status.');
}

async function validateGenreIds(client, genreIds) {
  const unique = [...new Set(genreIds)];
  const matched = await client.query('SELECT id FROM genres WHERE id = ANY($1::int[])', [unique]);
  if (matched.rowCount !== unique.length) throw new ApiError(400, 'One or more movie genres are invalid.');
}

async function protectMovieScreenings(client, id, { changesStatus = false, changesIdentity = false } = {}) {
  if (!changesStatus && !changesIdentity) return;
  const { rows: [refs] } = await client.query(
    "SELECT EXISTS (SELECT 1 FROM bookings b JOIN showtimes s ON s.id = b.showtime_id WHERE s.movie_id = $1) AS has_history, " +
    "EXISTS (SELECT 1 FROM bookings b JOIN showtimes s ON s.id = b.showtime_id WHERE s.movie_id = $1 AND b.booking_status = 'confirmed' AND s.end_time > clock_timestamp()) AS has_live_bookings, " +
    "EXISTS (SELECT 1 FROM seat_reservations r JOIN showtimes s ON s.id = r.showtime_id WHERE s.movie_id = $1 AND r.status = 'active' AND r.expires_at > clock_timestamp()) AS has_holds",
    [id]
  );
  if ((changesStatus && refs.has_live_bookings) || ((changesIdentity || changesStatus) && refs.has_holds)
      || (changesIdentity && refs.has_history)) {
    throw new ApiError(409, 'This change would affect existing reservations or bookings.');
  }
}

function parseTrailerField(value) {
  if (value == null || (typeof value === 'string' && !value.trim())) return null;
  if (!parseYouTubeTrailer(value)) throw new ApiError(400, 'Enter a valid YouTube watch, share, or embed URL.');
  return value.trim();
}

function parsePercentage(value, previous, label, [min, max] = [0, 100]) {
  if (value === undefined) return previous;
  const numeric = typeof value === 'number' || (typeof value === 'string' && /^\d+$/.test(value));
  const position = numeric ? Number(value) : NaN;
  if (!Number.isInteger(position) || position < min || position > max) {
    throw new ApiError(400, `${label} must be a whole percentage from ${min} to ${max}.`);
  }
  return position;
}

function parseTitleLogoSettings(body, previous = titleLogoDefaults) {
  return [
    parsePercentage(body.titleLogoScale, previous.titleLogoScale, 'Title logo size', titleLogoScaleRange),
    parsePercentage(body.titleLogoPositionX, previous.titleLogoPositionX, 'Horizontal title logo position'),
    parsePercentage(body.titleLogoPositionY, previous.titleLogoPositionY, 'Vertical title logo position'),
  ];
}

async function createAdminMovie(body, files = {}) {
  const title = String(body.title ?? '').trim();
  const description = String(body.description ?? '').trim();
  const durationMinutes = Number(body.durationMinutes);
  const releaseDate = requireCalendarDate(body.releaseDate, 'Release date');
  const ageRating = String(body.ageRating ?? 'PG-13').trim();
  const director = String(body.director ?? '').trim() || 'TBA';
  const cast = String(body.cast ?? '').trim() || 'TBA';
  const language = String(body.language ?? 'English').trim();
  const trailerUrl = parseTrailerField(body.trailerUrl);
  const status = body.status ?? 'now_showing';
  const isFeatured = parseBoolean(body.isFeatured, false);
  const featuredOrder =
    body.featuredOrder !== undefined && body.featuredOrder !== '' && body.featuredOrder !== null
      ? Number(body.featuredOrder)
      : null;
  const genreIds = parseGenreIds(body.genreIds);
  const backdropPositionX = parsePercentage(body.backdropPositionX, 50, 'Horizontal backdrop position');
  const backdropPositionY = parsePercentage(body.backdropPositionY, 50, 'Vertical backdrop position');
  const titleLogoSettings = parseTitleLogoSettings(body);

  validateMovieFields({ title, description, durationMinutes, ageRating, director, language, featuredOrder, status });

  const posterFile = files?.poster?.[0];
  const backdropFile = files?.backdrop?.[0];
  const titleLogoFile = files?.titleLogo?.[0];

  const posterPath = posterFile
    ? toPublicUploadUrl('movies', posterFile.filename)
    : String(body.posterPath ?? '').trim() || null;
  const backdropPath = backdropFile
    ? toPublicUploadUrl('movies', backdropFile.filename)
    : String(body.backdropPath ?? '').trim() || null;
  const titleLogoPath = titleLogoFile
    ? toPublicUploadUrl('movies', titleLogoFile.filename)
    : String(body.titleLogoPath ?? '').trim() || null;

  validateArtworkPath(posterPath, 'Poster', true);
  validateArtworkPath(backdropPath, 'Backdrop', true);
  validateArtworkPath(titleLogoPath, 'Title logo');

  return withScreeningTransaction(async (client) => {
    await validateGenreIds(client, genreIds);
    const slug = await generateUniqueSlug(client, title);

    const insertRes = await client.query(
      `INSERT INTO movies (
         title, slug, description, duration_minutes, release_date,
         age_rating, director, cast_members, language,
         poster_path, backdrop_path, title_logo_path, trailer_url,
         status, is_featured, featured_order, backdrop_position_x, backdrop_position_y,
         title_logo_scale, title_logo_position_x, title_logo_position_y
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20,$21)
       RETURNING id`,
      [
        title,
        slug,
        description,
        durationMinutes,
        releaseDate,
        ageRating,
        director,
        cast,
        language,
        posterPath,
        backdropPath,
        titleLogoPath,
        trailerUrl,
        status,
        isFeatured,
        Number.isInteger(featuredOrder) ? featuredOrder : null,
        backdropPositionX,
        backdropPositionY,
        ...titleLogoSettings,
      ]
    );

    const movieId = insertRes.rows[0].id;
    for (const genreId of genreIds) {
      await client.query(
        'INSERT INTO movie_genres (movie_id, genre_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
        [movieId, genreId]
      );
    }

    return getAdminMovieById(movieId, client);
  });
}

async function updateAdminMovie(id, body, files = {}) {
  return withScreeningTransaction(async (client) => {
    const existing = await getAdminMovieById(id, client);

    const title = body.title !== undefined ? String(body.title).trim() : existing.title;
    const description =
      body.description !== undefined ? String(body.description).trim() : existing.description;
    const durationMinutes =
      body.durationMinutes !== undefined ? Number(body.durationMinutes) : existing.durationMinutes;
    const releaseDate =
      body.releaseDate !== undefined ? requireCalendarDate(body.releaseDate, 'Release date') : existing.releaseDate;
    const ageRating = body.ageRating !== undefined ? String(body.ageRating).trim() : existing.ageRating;
    const director = body.director !== undefined ? String(body.director ?? '').trim() || 'TBA' : existing.director;
    const cast = body.cast !== undefined ? String(body.cast ?? '').trim() || 'TBA' : existing.cast;
    const language = body.language !== undefined ? String(body.language).trim() : existing.language;
    const trailerUrl =
      body.trailerUrl !== undefined ? parseTrailerField(body.trailerUrl) : existing.trailerUrl;
    const status = body.status ?? existing.status;
    const isFeatured =
      body.isFeatured !== undefined ? parseBoolean(body.isFeatured, existing.isFeatured) : existing.isFeatured;
    const featuredOrder =
      body.featuredOrder !== undefined
        ? body.featuredOrder !== '' && body.featuredOrder !== null
          ? Number(body.featuredOrder)
          : null
        : existing.featuredOrder;
    const backdropPositionX = parsePercentage(body.backdropPositionX, existing.backdropPositionX, 'Horizontal backdrop position');
    const backdropPositionY = parsePercentage(body.backdropPositionY, existing.backdropPositionY, 'Vertical backdrop position');
    const titleLogoSettings = parseTitleLogoSettings(body, existing);

    validateMovieFields({ title, description, durationMinutes, ageRating, director, language, featuredOrder, status });

    const posterFile = files?.poster?.[0];
    const backdropFile = files?.backdrop?.[0];
    const titleLogoFile = files?.titleLogo?.[0];

    const posterPath = posterFile
      ? toPublicUploadUrl('movies', posterFile.filename)
      : body.posterPath !== undefined
        ? String(body.posterPath ?? '').trim() || existing.posterPath
        : existing.posterPath;

    const backdropPath = backdropFile
      ? toPublicUploadUrl('movies', backdropFile.filename)
      : body.backdropPath !== undefined
        ? String(body.backdropPath ?? '').trim() || existing.backdropPath
        : existing.backdropPath;

    let titleLogoPath = existing.titleLogoPath;
    if (titleLogoFile) {
      titleLogoPath = toPublicUploadUrl('movies', titleLogoFile.filename);
    } else if (parseBoolean(body.clearTitleLogo, false)) {
      titleLogoPath = null;
    } else if (body.titleLogoPath !== undefined && String(body.titleLogoPath).trim()) {
      titleLogoPath = String(body.titleLogoPath).trim();
    }

    if (posterPath !== existing.posterPath) validateArtworkPath(posterPath, 'Poster', true);
    if (backdropPath !== existing.backdropPath) validateArtworkPath(backdropPath, 'Backdrop', true);
    if (titleLogoPath !== existing.titleLogoPath) validateArtworkPath(titleLogoPath, 'Title logo');
    await protectMovieScreenings(client, id, {
      changesStatus: existing.status === 'now_showing' && status !== 'now_showing',
      changesIdentity: title !== existing.title || durationMinutes !== existing.durationMinutes,
    });

    await client.query(
      `UPDATE movies
       SET title = $1,
           description = $2,
           duration_minutes = $3,
           release_date = $4,
           age_rating = $5,
           director = $6,
           cast_members = $7,
           language = $8,
           poster_path = $9,
           backdrop_path = $10,
           title_logo_path = $11,
           trailer_url = $12,
           status = $13,
           is_featured = $14,
           featured_order = $15,
           backdrop_position_x = $16,
           backdrop_position_y = $17,
           title_logo_scale = $18,
           title_logo_position_x = $19,
           title_logo_position_y = $20,
           updated_at = NOW()
       WHERE id = $21`,
      [
        title,
        description,
        durationMinutes,
        releaseDate,
        ageRating,
        director,
        cast,
        language,
        posterPath,
        backdropPath,
        titleLogoPath,
        trailerUrl,
        status,
        isFeatured,
        Number.isInteger(featuredOrder) ? featuredOrder : null,
        backdropPositionX,
        backdropPositionY,
        ...titleLogoSettings,
        id,
      ]
    );

    if (body.genreIds !== undefined) {
      const genreIds = parseGenreIds(body.genreIds);
      await validateGenreIds(client, genreIds);
      await client.query('DELETE FROM movie_genres WHERE movie_id = $1', [id]);
      for (const genreId of genreIds) {
        await client.query(
          'INSERT INTO movie_genres (movie_id, genre_id) VALUES ($1, $2) ON CONFLICT DO NOTHING',
          [id, genreId]
        );
      }
    }

    return getAdminMovieById(id, client);
  });
}

async function deleteOrArchiveAdminMovie(id) {
  return withScreeningTransaction(async (client) => {
    await getAdminMovieById(id, client);
    await protectMovieScreenings(client, id, { changesStatus: true });

    const refsRes = await client.query(
      `SELECT
         (SELECT COUNT(*)::int FROM showtimes s WHERE s.movie_id = $1) AS showtime_count,
         (SELECT COUNT(*)::int
          FROM bookings b
          JOIN showtimes s ON s.id = b.showtime_id
          WHERE s.movie_id = $1) AS booking_count`,
      [id]
    );

    const { showtime_count: showtimesCount, booking_count: bookingsCount } = refsRes.rows[0];
    if (bookingsCount > 0 || showtimesCount > 0) {
      await client.query(
        `UPDATE movies
         SET status = 'inactive', is_featured = FALSE, updated_at = NOW()
         WHERE id = $1`,
        [id]
      );
      return {
        archived: true,
        deleted: false,
        message: 'Movie has linked showtimes or bookings and was safely archived (set to inactive).',
      };
    }

    await client.query('DELETE FROM movies WHERE id = $1', [id]);
    return {
      archived: false,
      deleted: true,
      message: 'Movie deleted permanently.',
    };
  });
}

module.exports = {
  listAllGenres,
  listAdminMovies,
  getAdminMovieById,
  createAdminMovie,
  updateAdminMovie,
  deleteOrArchiveAdminMovie,
};
