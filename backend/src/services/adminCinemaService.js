const db = require('../config/db');
const ApiError = require('../utils/ApiError');
const { requirePositiveInteger, requireQueryString } = require('../utils/adminInput');
const { DEFAULT_CATEGORY_PRICES, CONFIGURED_HALL_PRICE, getHallCategoryPrices, withScreeningTransaction } = require('./screeningIntegrity');
const { toPublicUploadUrl } = require('../middleware/uploadMiddleware');
const { parseCinemaLocation } = require('../validators/cinemaLocationValidator');

function getDefaultFormatsForHallType(hallType) {
  if (hallType === 'IMAX') return ['IMAX', '3D', '2D'];
  if (hallType === 'Dolby Atmos') return ['Dolby Atmos', '3D', '2D'];
  if (hallType === 'VIP') return ['VIP', '2D'];
  return ['2D', '3D'];
}

async function getVenueReferences(client, id, isCinema = false) {
  const venueFilter = isCinema ? 'h.cinema_id = $1' : 'h.id = $1';
  const { rows: [refs] } = await client.query(
    `WITH screenings AS (
       SELECT s.id, s.end_time
       FROM showtimes s JOIN cinema_halls h ON h.id = s.hall_id
       WHERE ${venueFilter}
     )
     SELECT EXISTS (SELECT 1 FROM screenings) AS has_showtimes,
            EXISTS (SELECT 1 FROM bookings b JOIN screenings s ON s.id = b.showtime_id) AS has_bookings,
            EXISTS (SELECT 1 FROM bookings b JOIN screenings s ON s.id = b.showtime_id
                    WHERE b.booking_status = 'confirmed' AND s.end_time > statement_timestamp()) AS has_live_bookings,
            EXISTS (SELECT 1 FROM seat_reservations r JOIN screenings s ON s.id = r.showtime_id
                    WHERE r.status = 'active' AND r.expires_at > statement_timestamp()) AS has_holds,
            EXISTS (SELECT 1 FROM seat_reservations r JOIN screenings s ON s.id = r.showtime_id
                    WHERE r.status = 'active' AND r.expires_at > statement_timestamp()
                      AND s.end_time > statement_timestamp()) AS has_live_holds`,
    [id]
  );
  return refs;
}

function requireEmptyVenue(refs) {
  if (refs.has_live_bookings || refs.has_holds) {
    throw new ApiError(409, 'This venue has upcoming bookings or active reservations.');
  }
}

async function deactivateCinema(client, id) {
  await client.query('UPDATE cinemas SET is_active = FALSE, updated_at = NOW() WHERE id = $1', [id]);
  await client.query('UPDATE cinema_halls SET is_active = FALSE, updated_at = NOW() WHERE cinema_id = $1', [id]);
}

function rowIndexToLabel(idx) {
  if (idx < 26) return String.fromCharCode(65 + idx);
  return `A${String.fromCharCode(65 + (idx - 26))}`;
}

async function generateHallSeats(client, hallId, totalRows, totalCols, aisleCols) {
  const catRes = await client.query('SELECT id, slug FROM seat_categories');
  const catMap = Object.fromEntries(catRes.rows.map((r) => [r.slug, r.id]));

  const defaultAisleCol = totalCols >= 6 ? Math.floor(totalCols / 2) : -1;
  const aisleSet = new Set(
    Array.isArray(aisleCols) ? aisleCols.map(Number) : [defaultAisleCol]
  );

  for (let r = 0; r < totalRows; r += 1) {
    const rowLabel = rowIndexToLabel(r);
    let catSlug = 'standard';
    if (r >= totalRows - 2) {
      catSlug = 'vip';
    } else if (r >= Math.floor(totalRows / 2)) {
      catSlug = 'premium';
    }
    const categoryId = catMap[catSlug] || catMap.standard;

    let seatNum = 1;
    for (let c = 0; c < totalCols; c += 1) {
      const isAisle = aisleSet.has(c);
      await client.query(
        `INSERT INTO hall_seats (hall_id, category_id, row_label, seat_number, grid_row, grid_col, is_aisle, is_active)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [hallId, categoryId, rowLabel, seatNum, r, c, isAisle, !isAisle]
      );
      seatNum += 1;
    }
  }
}

async function getCinemasOverview({ q = '', status = 'all' } = {}) {
  const conditions = [];
  const params = [];

  if (q) {
    params.push(`%${requireQueryString(q, 'Search')}%`);
    conditions.push(`(c.name ILIKE $${params.length} OR c.city ILIKE $${params.length} OR c.address ILIKE $${params.length})`);
  }

  if (status === 'active') conditions.push('c.is_active = TRUE');
  else if (status === 'inactive') conditions.push('c.is_active = FALSE');

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const summaryRes = await db.query(
    `SELECT
       COUNT(*)::int AS total_locations,
       COUNT(*) FILTER (WHERE is_active = TRUE)::int AS active_locations,
       (SELECT COUNT(*)::int FROM cinema_halls) AS total_halls,
       (SELECT COUNT(*)::int FROM hall_seats WHERE is_active = TRUE AND is_aisle = FALSE) AS total_seats
     FROM cinemas`
  );

  const cinemasRes = await db.query(
    `WITH cinema_halls_agg AS (
       SELECT
         ch.cinema_id,
         COUNT(ch.id)::int AS hall_count,
         COALESCE(SUM((
           SELECT COUNT(*)::int FROM hall_seats hs
           WHERE hs.hall_id = ch.id AND hs.is_active = TRUE AND hs.is_aisle = FALSE
         )), 0)::int AS total_seats
       FROM cinema_halls ch
       GROUP BY ch.cinema_id
     ),
     cinema_occ AS (
       SELECT
         ch.cinema_id,
         COALESCE(SUM((
           SELECT COUNT(*)::int FROM booking_seats bs
           JOIN bookings b ON b.id = bs.booking_id
           WHERE bs.showtime_id = s.id AND b.booking_status = 'confirmed'
         )), 0)::int AS booked_seats,
         COALESCE(SUM((
           SELECT COUNT(*)::int FROM hall_seats hs
           WHERE hs.hall_id = ch.id AND hs.is_active = TRUE AND hs.is_aisle = FALSE
         )), 0)::int AS capacity_seats
       FROM showtimes s
       JOIN cinema_halls ch ON ch.id = s.hall_id
       WHERE s.is_active = TRUE
       GROUP BY ch.cinema_id
     )
     SELECT
       c.id,
       c.name,
       c.city,
       c.address,
       c.image_path AS "imagePath",
       c.latitude,
       c.longitude,
       c.phone_number AS "phoneNumber",
       c.facilities,
       c.is_active AS "isActive",
       c.created_at AS "createdAt",
       COALESCE(cha.hall_count, 0)::int AS "hallCount",
       COALESCE(cha.total_seats, 0)::int AS "totalSeats",
       COALESCE(co.capacity_seats, 0)::int AS "screeningSeats",
       CASE
         WHEN COALESCE(co.capacity_seats, 0) > 0
           THEN ROUND((co.booked_seats::numeric / co.capacity_seats::numeric) * 100, 1)
         ELSE 0
       END AS "occupancyRate"
     FROM cinemas c
     LEFT JOIN cinema_halls_agg cha ON cha.cinema_id = c.id
     LEFT JOIN cinema_occ co ON co.cinema_id = c.id
     ${whereClause}
     ORDER BY c.is_active DESC, c.id ASC`,
    params
  );

  const cinemas = cinemasRes.rows.map((cinema) => ({ ...cinema, occupancyRate: Number(cinema.occupancyRate) }));
  const avgOccupancy =
    cinemas.length > 0
      ? Math.round(cinemas.reduce((acc, c) => acc + c.occupancyRate, 0) * 10 / cinemas.length) / 10
      : 0;

  return {
    summary: {
      totalLocations: summaryRes.rows[0].total_locations,
      activeLocations: summaryRes.rows[0].active_locations,
      totalHalls: summaryRes.rows[0].total_halls,
      totalSeats: summaryRes.rows[0].total_seats,
      avgOccupancy,
    },
    cinemas,
  };
}

async function createCinema(body, imageFile) {
  return withScreeningTransaction(async (client) => {
    const name = (body.name || '').trim();
    const city = (body.city || '').trim();
    const address = (body.address || '').trim();
    const isActive = body.isActive !== false && body.isActive !== 'false';
    const imagePath = imageFile ? toPublicUploadUrl('cinemas', imageFile.filename) : null;
    const location = parseCinemaLocation(body);

    if (!name || !city || !address) {
      throw new ApiError(400, 'Cinema name, city, and address are required.');
    }

    const dup = await client.query(
      'SELECT id FROM cinemas WHERE LOWER(name) = LOWER($1) AND LOWER(city) = LOWER($2) LIMIT 1',
      [name, city]
    );
    if (dup.rows.length > 0) {
      throw new ApiError(409, 'A cinema with this name already exists in this city.');
    }

    const res = await client.query(
      `INSERT INTO cinemas (name, city, address, image_path, is_active, latitude, longitude, phone_number, facilities)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)
       RETURNING id, name, city, address, image_path AS "imagePath", is_active AS "isActive", created_at AS "createdAt",
                 latitude, longitude, phone_number AS "phoneNumber", facilities`,
      [name, city, address, imagePath, isActive, ...location]
    );
    return res.rows[0];
  });
}

async function updateCinema(id, body, imageFile) {
  return withScreeningTransaction(async (client) => {
    const existingRes = await client.query('SELECT * FROM cinemas WHERE id = $1 LIMIT 1', [id]);
    if (existingRes.rows.length === 0) {
      throw new ApiError(404, 'Cinema not found.');
    }
    const existing = existingRes.rows[0];

    const name = body.name !== undefined ? String(body.name).trim() : existing.name;
    const city = body.city !== undefined ? String(body.city).trim() : existing.city;
    const address = body.address !== undefined ? String(body.address).trim() : existing.address;
    const isActive =
      body.isActive !== undefined ? body.isActive !== false && body.isActive !== 'false' : existing.is_active;
    const imagePath = imageFile ? toPublicUploadUrl('cinemas', imageFile.filename) : existing.image_path;
    const location = parseCinemaLocation(body, existing);

    if (!name || !city || !address) {
      throw new ApiError(400, 'Cinema name, city, and address are required.');
    }

    const identityChanged = name !== existing.name || city !== existing.city || address !== existing.address;
    const deactivating = existing.is_active && !isActive;
    if (identityChanged || deactivating) {
      const refs = await getVenueReferences(client, id, true);
      if (identityChanged && (refs.has_live_bookings || refs.has_live_holds)) {
        throw new ApiError(409, 'Cinema name, city, and address cannot change while a current or upcoming screening has confirmed bookings or active reservations.');
      }
      if (deactivating) requireEmptyVenue(refs);
    }

    const dup = await client.query(
      'SELECT id FROM cinemas WHERE LOWER(name) = LOWER($1) AND LOWER(city) = LOWER($2) AND id <> $3 LIMIT 1',
      [name, city, id]
    );
    if (dup.rows.length > 0) {
      throw new ApiError(409, 'Another cinema with this name already exists in this city.');
    }

    const res = await client.query(
      `UPDATE cinemas
       SET name = $1, city = $2, address = $3, image_path = $4, is_active = $5,
           latitude = $6, longitude = $7, phone_number = $8, facilities = $9, updated_at = NOW()
       WHERE id = $10
       RETURNING id, name, city, address, image_path AS "imagePath", is_active AS "isActive", created_at AS "createdAt",
                 latitude, longitude, phone_number AS "phoneNumber", facilities`,
      [name, city, address, imagePath, isActive, ...location, id]
    );
    if (deactivating) await deactivateCinema(client, id);
    return res.rows[0];
  });
}

async function deleteOrDeactivateCinema(id) {
  return withScreeningTransaction(async (client) => {
    const existingRes = await client.query('SELECT id FROM cinemas WHERE id = $1 LIMIT 1', [id]);
    if (existingRes.rows.length === 0) {
      throw new ApiError(404, 'Cinema not found.');
    }

    const refs = await getVenueReferences(client, id, true);
    requireEmptyVenue(refs);
    if (refs.has_showtimes) {
      await deactivateCinema(client, id);
      return { deactivated: true, deleted: false, message: 'Cinema has linked showtimes or bookings and was deactivated.' };
    }

    await client.query('DELETE FROM cinemas WHERE id = $1', [id]);
    return { deactivated: false, deleted: true, message: 'Cinema deleted permanently.' };
  });
}

async function listAdminHalls({ cinemaId = '', q = '', status = 'all' } = {}, conn = db) {
  const conditions = [];
  const params = [];

  if (cinemaId && cinemaId !== 'all') {
    params.push(requirePositiveInteger(cinemaId, 'Cinema ID'));
    conditions.push(`ch.cinema_id = $${params.length}`);
  }
  if (q) {
    params.push(`%${requireQueryString(q, 'Search')}%`);
    conditions.push(`(ch.name ILIKE $${params.length} OR c.name ILIKE $${params.length})`);
  }
  if (status === 'active') conditions.push('ch.is_active = TRUE');
  else if (status === 'inactive') conditions.push('ch.is_active = FALSE');

  const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(' AND ')}` : '';

  const res = await conn.query(
    `SELECT
       ch.id,
       ch.cinema_id AS "cinemaId",
       c.name AS "cinemaName",
       c.city AS "cinemaCity",
       ch.name,
       ch.total_rows AS "totalRows",
       ch.total_cols AS "totalCols",
       ch.hall_type AS "hallType",
       ch.supported_formats AS "supportedFormats",
       ch.is_active AS "isActive",
       (SELECT COUNT(*)::int FROM hall_seats hs WHERE hs.hall_id = ch.id AND hs.is_active = TRUE AND hs.is_aisle = FALSE) AS "seatCount",
       (SELECT COUNT(*)::int FROM showtimes s WHERE s.hall_id = ch.id AND s.is_active = TRUE AND s.start_time > NOW()) AS "upcomingShowtimes",
       (
         SELECT COALESCE(
           JSON_AGG(JSON_BUILD_OBJECT('categoryId', sc.id, 'name', sc.name, 'slug', sc.slug, 'price', hcp.price) ORDER BY sc.display_order),
           '[]'::json
         )
         FROM seat_categories sc
         LEFT JOIN hall_category_prices hcp ON hcp.category_id = sc.id AND hcp.hall_id = ch.id AND ${CONFIGURED_HALL_PRICE}
       ) AS "categoryPrices"
     FROM cinema_halls ch
     JOIN cinemas c ON c.id = ch.cinema_id
     ${whereClause}
     ORDER BY c.id ASC, ch.id ASC`,
    params
  );

  return res.rows.map((hall) => ({
    ...hall,
    categoryPrices: hall.categoryPrices.map((row) => ({
      ...row, price: Number(row.price ?? DEFAULT_CATEGORY_PRICES[row.slug] ?? DEFAULT_CATEGORY_PRICES.standard),
    })),
  }));
}

async function createHall(body) {
  const cinemaId = Number(body.cinemaId);
  const name = (body.name || '').trim();
  const totalRows = Number(body.totalRows);
  const totalCols = Number(body.totalCols);
  const hallType = (body.hallType || 'Standard').trim();
  const supportedFormats =
    Array.isArray(body.supportedFormats) && body.supportedFormats.length > 0
      ? body.supportedFormats
      : getDefaultFormatsForHallType(hallType);
  const isActive = body.isActive !== false;

  if (!Number.isInteger(cinemaId) || cinemaId <= 0) {
    throw new ApiError(400, 'Valid cinema is required.');
  }
  if (!name) {
    throw new ApiError(400, 'Hall name is required.');
  }
  if (!Number.isInteger(totalRows) || totalRows < 2 || totalRows > 26) {
    throw new ApiError(400, 'Rows must be between 2 and 26.');
  }
  if (!Number.isInteger(totalCols) || totalCols < 4 || totalCols > 30) {
    throw new ApiError(400, 'Columns must be between 4 and 30.');
  }

  return withScreeningTransaction(async (client) => {
    const dup = await client.query(
      'SELECT id FROM cinema_halls WHERE cinema_id = $1 AND LOWER(name) = LOWER($2) LIMIT 1',
      [cinemaId, name]
    );
    if (dup.rows.length > 0) {
      throw new ApiError(409, 'A hall with this name already exists in the selected cinema.');
    }

    const insertRes = await client.query(
      `INSERT INTO cinema_halls (cinema_id, name, total_rows, total_cols, hall_type, supported_formats, is_active)
       VALUES ($1, $2, $3, $4, $5, $6, $7)
       RETURNING id`,
      [cinemaId, name, totalRows, totalCols, hallType, supportedFormats, isActive]
    );
    const hallId = insertRes.rows[0].id;

    await generateHallSeats(client, hallId, totalRows, totalCols, body.aisleCols);

    const catRes = await client.query('SELECT id, slug FROM seat_categories');
    const defaults = DEFAULT_CATEGORY_PRICES;
    const providedPrices = body.categoryPrices || {};

    for (const cat of catRes.rows) {
      const price = Number(providedPrices[cat.slug] ?? providedPrices[cat.id] ?? defaults[cat.slug] ?? defaults.standard);
      if (!Number.isFinite(price) || price <= 0 || price > 99999999.99) {
        throw new ApiError(400, 'All category prices must be valid positive amounts.');
      }
      await client.query(
        `INSERT INTO hall_category_prices (hall_id, category_id, price)
         VALUES ($1, $2, $3)
         ON CONFLICT (hall_id, category_id) DO UPDATE SET price = EXCLUDED.price, updated_at = NOW()`,
        [hallId, cat.id, price]
      );
    }

    const halls = await listAdminHalls({ cinemaId }, client);
    return halls.find((h) => h.id === hallId);
  });
}

async function updateHall(id, body) {
  return withScreeningTransaction(async (client) => {
    const existingRes = await client.query('SELECT * FROM cinema_halls WHERE id = $1 LIMIT 1', [id]);
    if (existingRes.rows.length === 0) {
      throw new ApiError(404, 'Hall not found.');
    }
    const existing = existingRes.rows[0];

    const cinemaId = body.cinemaId !== undefined ? Number(body.cinemaId) : existing.cinema_id;
    const name = body.name !== undefined ? String(body.name).trim() : existing.name;
    const hallType = body.hallType !== undefined ? String(body.hallType).trim() : existing.hall_type;
    const supportedFormats =
      Array.isArray(body.supportedFormats) && body.supportedFormats.length > 0
        ? body.supportedFormats
        : existing.supported_formats;
    const isActive = body.isActive ?? existing.is_active;
    if (!Number.isInteger(cinemaId) || cinemaId <= 0 || !name || typeof isActive !== 'boolean') {
      throw new ApiError(400, 'Valid cinema, hall name and status are required.');
    }

    const refs = await getVenueReferences(client, id);
    if (refs.has_showtimes && cinemaId !== existing.cinema_id) {
      throw new ApiError(409, 'Cannot move a hall with scheduled or historical screenings.');
    }
    if (refs.has_bookings && (name !== existing.name || hallType !== existing.hall_type)) {
      throw new ApiError(409, 'Cannot change the hall details of an existing booking.');
    }
    if (!isActive) requireEmptyVenue(refs);

    const formatConflict = await client.query(
      'SELECT 1 FROM showtimes WHERE hall_id = $1 AND is_active AND end_time > clock_timestamp() ' +
      'AND NOT (screening_format = ANY($2::text[])) LIMIT 1',
      [id, supportedFormats]
    );
    if (formatConflict.rowCount) throw new ApiError(409, 'Keep formats used by active screenings.');

    const dup = await client.query(
      'SELECT id FROM cinema_halls WHERE cinema_id = $1 AND LOWER(name) = LOWER($2) AND id <> $3 LIMIT 1',
      [cinemaId, name, id]
    );
    if (dup.rows.length > 0) {
      throw new ApiError(409, 'Another hall with this name already exists in the selected cinema.');
    }

    await client.query(
      `UPDATE cinema_halls
       SET cinema_id = $1, name = $2, hall_type = $3, supported_formats = $4, is_active = $5, updated_at = NOW()
       WHERE id = $6`,
      [cinemaId, name, hallType, supportedFormats, isActive, id]
    );

    const halls = await listAdminHalls({ cinemaId }, client);
    return halls.find((h) => h.id === Number(id));
  });
}

async function deleteOrDeactivateHall(id) {
  return withScreeningTransaction(async (client) => {
    const existingRes = await client.query('SELECT id FROM cinema_halls WHERE id = $1 LIMIT 1', [id]);
    if (existingRes.rows.length === 0) {
      throw new ApiError(404, 'Hall not found.');
    }

    const refs = await getVenueReferences(client, id);
    requireEmptyVenue(refs);
    if (refs.has_showtimes) {
      await client.query('UPDATE cinema_halls SET is_active = FALSE, updated_at = NOW() WHERE id = $1', [id]);
      return { deactivated: true, deleted: false, message: 'Hall has linked showtimes or bookings and was deactivated.' };
    }

    await client.query('DELETE FROM cinema_halls WHERE id = $1', [id]);
    return { deactivated: false, deleted: true, message: 'Hall deleted permanently.' };
  });
}

async function getHallLayout(hallId, conn = db) {
  const hallRes = await conn.query(
    `SELECT ch.*, c.name AS cinema_name, c.city AS cinema_city
     FROM cinema_halls ch
     JOIN cinemas c ON c.id = ch.cinema_id
     WHERE ch.id = $1
     LIMIT 1`,
    [hallId]
  );
  if (hallRes.rows.length === 0) {
    throw new ApiError(404, 'Hall not found.');
  }

  const refsRes = await conn.query(
    `SELECT
       (SELECT COUNT(*)::int FROM booking_seats bs JOIN hall_seats hs ON hs.id = bs.seat_id WHERE hs.hall_id = $1) AS booking_seats,
       (SELECT COUNT(*)::int FROM reservation_seats rs JOIN hall_seats hs ON hs.id = rs.seat_id JOIN seat_reservations r ON r.id = rs.reservation_id WHERE hs.hall_id = $1 AND r.status = 'active' AND r.expires_at > clock_timestamp()) AS reservation_seats`,
    [hallId]
  );
  const hasProtectedSeats =
    refsRes.rows[0].booking_seats > 0 || refsRes.rows[0].reservation_seats > 0;

  const categoriesRes = await conn.query(
    'SELECT id, name, slug, color_hex AS "colorHex", display_order AS "displayOrder" FROM seat_categories ORDER BY display_order ASC'
  );

  const categoryPrices = await getHallCategoryPrices(conn, hallId);

  const seatsRes = await conn.query(
    `SELECT
       hs.id,
       hs.category_id AS "categoryId",
       sc.slug AS "categorySlug",
       sc.name AS "categoryName",
       sc.color_hex AS "colorHex",
       hs.row_label AS "rowLabel",
       hs.seat_number AS "seatNumber",
       hs.grid_row AS "gridRow",
       hs.grid_col AS "gridCol",
       hs.is_aisle AS "isAisle",
       hs.is_active AS "isActive"
     FROM hall_seats hs
     JOIN seat_categories sc ON sc.id = hs.category_id
     WHERE hs.hall_id = $1
     ORDER BY hs.grid_row ASC, hs.grid_col ASC`,
    [hallId]
  );

  const h = hallRes.rows[0];
  return {
    hall: {
      id: h.id,
      cinemaId: h.cinema_id,
      cinemaName: h.cinema_name,
      cinemaCity: h.cinema_city,
      name: h.name,
      totalRows: h.total_rows,
      totalCols: h.total_cols,
      hallType: h.hall_type,
      supportedFormats: h.supported_formats,
    },
    hasProtectedSeats,
    categories: categoriesRes.rows,
    categoryPrices: categoryPrices.map(({ id, ...price }) => ({ categoryId: id, ...price })),
    seats: seatsRes.rows,
  };
}

async function updateHallLayout(hallId, body) {
  return withScreeningTransaction(async (client) => {
    const layout = await getHallLayout(hallId, client);

    if (body.regenerateGrid) {
      if (layout.hasProtectedSeats) {
        throw new ApiError(
          409,
          'Cannot rebuild seat grid for a hall with existing bookings or reservations. You may update seat categories, aisles, or default pricing instead.'
        );
      }
      const totalRows = Number(body.totalRows || layout.hall.totalRows);
      const totalCols = Number(body.totalCols || layout.hall.totalCols);
      if (!Number.isInteger(totalRows) || totalRows < 2 || totalRows > 26 || !Number.isInteger(totalCols) || totalCols < 4 || totalCols > 30) {
        throw new ApiError(400, 'Rows must be 2–26 and columns 4–30.');
      }

      if (body.aisleCols !== undefined && (!Array.isArray(body.aisleCols) ||
          body.aisleCols.some((column) => !Number.isInteger(column) || column < 0 || column >= totalCols))) {
        throw new ApiError(400, 'Aisle columns must be valid positions in the new grid.');
      }
      await client.query('DELETE FROM hall_seats WHERE hall_id = $1', [hallId]);
      await client.query(
        'UPDATE cinema_halls SET total_rows = $1, total_cols = $2, updated_at = NOW() WHERE id = $3',
        [totalRows, totalCols, hallId]
      );
      await generateHallSeats(client, hallId, totalRows, totalCols, body.aisleCols);
    } else if (Array.isArray(body.seats)) {
      for (const s of body.seats) {
        const seat = layout.seats.find((candidate) => candidate.id === s.id);
        if (!seat || (s.categoryId != null && !layout.categories.some((category) => category.id === s.categoryId))
            || (s.isAisle != null && typeof s.isAisle !== 'boolean')
            || (s.isActive != null && typeof s.isActive !== 'boolean')) {
          throw new ApiError(400, 'Invalid seat or category change.');
        }
        const categoryId = s.categoryId ?? seat.categoryId;
        const isAisle = s.isAisle ?? seat.isAisle;
        const isActive = !isAisle && (s.isActive ?? seat.isActive);
        if (categoryId === seat.categoryId && isAisle === seat.isAisle && isActive === seat.isActive) continue;
        const protectedSeat = await client.query(
          `SELECT 1 FROM reservation_seats rs JOIN seat_reservations r ON r.id = rs.reservation_id
             WHERE rs.seat_id = $1 AND r.status = 'active' AND r.expires_at > clock_timestamp()
           UNION ALL
           SELECT 1 FROM booking_seats bs JOIN bookings b ON b.id = bs.booking_id
             JOIN showtimes st ON st.id = b.showtime_id
             WHERE bs.seat_id = $1 AND b.booking_status = 'confirmed' AND st.end_time > clock_timestamp()
           LIMIT 1`,
          [seat.id]
        );
        if (protectedSeat.rowCount) throw new ApiError(409, 'Cannot change a reserved or upcoming booked seat.');
        await client.query(
          'UPDATE hall_seats SET category_id = $1, is_aisle = $2, is_active = $3 WHERE id = $4',
          [categoryId, isAisle, isActive, seat.id]
        );
      }
    }

    if (Array.isArray(body.categoryPrices)) {
      for (const cp of body.categoryPrices) {
        const price = Number(cp.price);
        if (!layout.categories.some((category) => category.id === cp.categoryId) || !Number.isFinite(price) || price <= 0 || price > 99999999.99) {
          throw new ApiError(400, 'All category prices must be positive numbers.');
        }
        await client.query(
          `INSERT INTO hall_category_prices (hall_id, category_id, price, updated_at)
           VALUES ($1, $2, $3, NOW())
           ON CONFLICT (hall_id, category_id)
           DO UPDATE SET price = EXCLUDED.price, updated_at = NOW()`,
          [hallId, cp.categoryId, price]
        );
      }
    }

    return getHallLayout(hallId, client);
  });
}

module.exports = {
  getCinemasOverview,
  createCinema,
  updateCinema,
  deleteOrDeactivateCinema,
  listAdminHalls,
  createHall,
  updateHall,
  deleteOrDeactivateHall,
  getHallLayout,
  updateHallLayout,
};
