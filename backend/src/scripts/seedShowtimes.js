const { pool } = require('../config/db');
const env = require('../config/env');
const { TURNAROUND_MINUTES, DEFAULT_CATEGORY_PRICES, CONFIGURED_HALL_PRICE, lockScreeningWrites, saveShowtimePrices } = require('../services/screeningIntegrity');
const { canonicalFormat } = require('../utils/screeningFormats');

const CINEMAS = [
  // Islamabad
  {
    name: 'CineView Centaurus',
    city: 'Islamabad',
    address: 'F-8 Markaz, Jinnah Avenue, Islamabad',
    halls: [
      { name: 'Hall 1 (IMAX)', totalRows: 10, totalCols: 14, hallType: 'IMAX' },
      { name: 'Hall 2 (Dolby Atmos)', totalRows: 8, totalCols: 12, hallType: 'Dolby Atmos' },
      { name: 'Hall 3 (Standard)', totalRows: 8, totalCols: 10, hallType: 'Standard' },
    ],
  },
  {
    name: 'CineView Serena Arena',
    city: 'Islamabad',
    address: 'G-5/1, Khayaban-e-Suhrawardy, Islamabad',
    halls: [
      { name: 'Hall 1 (VIP Gold)', totalRows: 6, totalCols: 10, hallType: 'VIP' },
      { name: 'Hall 2 (Standard)', totalRows: 8, totalCols: 12, hallType: 'Standard' },
    ],
  },
  {
    name: 'CineView Giga Mall',
    city: 'Islamabad',
    address: 'DHA Phase II, GT Road, Islamabad',
    halls: [
      { name: 'Hall 1 (Dolby Atmos)', totalRows: 9, totalCols: 12, hallType: 'Dolby Atmos' },
      { name: 'Hall 2 (Standard)', totalRows: 8, totalCols: 10, hallType: 'Standard' },
    ],
  },
  // Rawalpindi
  {
    name: 'CineView Bahria Cineplex',
    city: 'Rawalpindi',
    address: 'Phase 7, Bahria Town, Rawalpindi',
    halls: [
      { name: 'Hall 1 (IMAX)', totalRows: 10, totalCols: 14, hallType: 'IMAX' },
      { name: 'Hall 2 (Standard)', totalRows: 8, totalCols: 12, hallType: 'Standard' },
    ],
  },
  {
    name: 'CineView Saddar Grand',
    city: 'Rawalpindi',
    address: 'Mall Road, Saddar, Rawalpindi',
    halls: [
      { name: 'Hall 1 (Dolby Atmos)', totalRows: 8, totalCols: 12, hallType: 'Dolby Atmos' },
      { name: 'Hall 2 (Standard)', totalRows: 7, totalCols: 10, hallType: 'Standard' },
    ],
  },
];

// 3h30m gap between slot starts ensures even 180-min movies never overlap
const DAILY_SLOTS = [
  { time: '11:00' },
  { time: '14:30' },
  { time: '18:00' },
  { time: '21:30' },
];

/**
 * Returns YYYY-MM-DD in Pakistan Standard Time (Asia/Karachi, UTC+5) for today + offsetDays.
 */
function getPakistanDateString(offsetDays = 0) {
  const pktNow = new Date(Date.now() + 5 * 60 * 60 * 1000 + offsetDays * 86400000);
  return pktNow.toISOString().slice(0, 10);
}

async function seedShowtimes(externalPool = pool) {
  const client = await externalPool.connect();
  try {
    await client.query('BEGIN');

    await lockScreeningWrites(client);

    const moviesRes = await client.query(`
      SELECT id, title, duration_minutes
      FROM movies
      WHERE status = 'now_showing'
      ORDER BY COALESCE(featured_order, 999) ASC, id ASC
    `);
    const nowShowingMovies = moviesRes.rows;

    if (nowShowingMovies.length === 0) {
      await client.query('COMMIT');
      console.log('No now_showing movies found; skipping showtime seeding.');
      return { cinemasSeeded: 0, hallsSeeded: 0, showtimesCreated: 0 };
    }

    const seededHalls = [];
    for (let cinemaIdx = 0; cinemaIdx < CINEMAS.length; cinemaIdx += 1) {
      const c = CINEMAS[cinemaIdx];
      await client.query(
        `INSERT INTO cinemas (name, city, address, is_active)
         VALUES ($1, $2, $3, TRUE)
         ON CONFLICT (LOWER(name), LOWER(city)) DO NOTHING`,
        [c.name, c.city, c.address]
      );
      const { rows: [cinema] } = await client.query(
        'SELECT id, is_active FROM cinemas WHERE LOWER(name) = LOWER($1) AND LOWER(city) = LOWER($2)',
        [c.name, c.city]
      );
      if (!cinema.is_active) continue;
      const cinemaId = cinema.id;

      for (let hIdx = 0; hIdx < c.halls.length; hIdx += 1) {
        const h = c.halls[hIdx];
        await client.query(
          `INSERT INTO cinema_halls (cinema_id, name, total_rows, total_cols, hall_type, is_active, supported_formats)
           VALUES ($1, $2, $3, $4, $5, TRUE, $6)
           ON CONFLICT (cinema_id, LOWER(name)) DO NOTHING`,
          [cinemaId, h.name, h.totalRows, h.totalCols, h.hallType, ['2D']]
        );
        const { rows: [hall] } = await client.query(
          `SELECT h.id, h.is_active, h.supported_formats, hcp.price FROM cinema_halls h
           LEFT JOIN seat_categories sc ON sc.slug = $3
           LEFT JOIN hall_category_prices hcp ON hcp.hall_id = h.id AND hcp.category_id = sc.id AND ${CONFIGURED_HALL_PRICE}
           WHERE h.cinema_id = $1 AND LOWER(h.name) = LOWER($2)`,
          [cinemaId, h.name, 'standard']
        );
        const format = hall.supported_formats.map(canonicalFormat).find(Boolean);
        if (hall.is_active && format) seededHalls.push({ ...hall, format, hallIdxInCinema: hIdx });
      }
    }

    let showtimesCreated = 0;
    const now = new Date();

    for (let dayOffset = 0; dayOffset < 7; dayOffset++) {
      const dateStr = getPakistanDateString(dayOffset);

      for (let hallIdx = 0; hallIdx < seededHalls.length; hallIdx++) {
        const hall = seededHalls[hallIdx];

        for (let slotIdx = 0; slotIdx < DAILY_SLOTS.length; slotIdx++) {
          const slot = DAILY_SLOTS[slotIdx];
          const startIso = `${dateStr}T${slot.time}:00+05:00`;
          const startDate = new Date(startIso);
          if (startDate <= now) {
            continue;
          }

          const cinemaSlotIndex = hall.hallIdxInCinema * DAILY_SLOTS.length + slotIdx;
          const movie =
            nowShowingMovies[(cinemaSlotIndex + dayOffset * 2) % nowShowingMovies.length];
          const endDate = new Date(startDate.getTime() + movie.duration_minutes * 60000);
          const ticketPrice = Number(hall.price ?? DEFAULT_CATEGORY_PRICES.standard);

          const insertRes = await client.query(
            `INSERT INTO showtimes (movie_id, hall_id, start_time, end_time, base_price, is_active, screening_format)
             SELECT $1, $2, $3::timestamptz, $4::timestamptz, $5, TRUE, $6
             WHERE NOT EXISTS (
               SELECT 1
               FROM showtimes s
               WHERE s.hall_id = $2
                 AND (s.start_time = $3::timestamptz OR (
                   s.is_active AND tstzrange(s.start_time - ($7::int * INTERVAL '1 minute'),
                     s.end_time + ($7::int * INTERVAL '1 minute'), '[)')
                   && tstzrange($3::timestamptz, $4::timestamptz, '[)')
                 ))
             )
             RETURNING id`,
            [movie.id, hall.id, startDate.toISOString(), endDate.toISOString(), ticketPrice,
              hall.format, TURNAROUND_MINUTES]
          );
          if (insertRes.rowCount > 0) {
            await saveShowtimePrices(client, insertRes.rows[0].id, hall.id, ticketPrice);
            showtimesCreated += 1;
          }
        }
      }
    }

    await client.query('COMMIT');
    console.log(
      `Seeded ${CINEMAS.length} cinemas, ${seededHalls.length} halls, and ${showtimesCreated} new showtimes on "${env.DB_NAME}".`
    );
    return {
      cinemasSeeded: CINEMAS.length,
      hallsSeeded: seededHalls.length,
      showtimesCreated,
    };
  } catch (err) {
    await client.query('ROLLBACK');
    throw err;
  } finally {
    client.release();
  }
}

if (require.main === module) {
  seedShowtimes(pool)
    .then(() => pool.end())
    .catch((err) => {
      console.error('Showtime seed failed:', err.message);
      process.exit(1);
    });
}

module.exports = { seedShowtimes, CINEMAS, getPakistanDateString };
