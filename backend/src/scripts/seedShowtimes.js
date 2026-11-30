const { pool } = require('../config/db');
const env = require('../config/env');

const CINEMAS = [
  // Islamabad
  {
    name: 'CineView Centaurus',
    city: 'Islamabad',
    address: 'F-8 Markaz, Jinnah Avenue, Islamabad',
    halls: [
      { name: 'Hall 1 (IMAX)', totalRows: 10, totalCols: 14, hallType: 'IMAX', basePrice: 1800 },
      { name: 'Hall 2 (Dolby Atmos)', totalRows: 8, totalCols: 12, hallType: 'Dolby Atmos', basePrice: 1500 },
      { name: 'Hall 3 (Standard)', totalRows: 8, totalCols: 10, hallType: 'Standard', basePrice: 1200 },
    ],
  },
  {
    name: 'CineView Serena Arena',
    city: 'Islamabad',
    address: 'G-5/1, Khayaban-e-Suhrawardy, Islamabad',
    halls: [
      { name: 'Hall 1 (VIP Gold)', totalRows: 6, totalCols: 10, hallType: 'VIP', basePrice: 2000 },
      { name: 'Hall 2 (Standard)', totalRows: 8, totalCols: 12, hallType: 'Standard', basePrice: 1300 },
    ],
  },
  {
    name: 'CineView Giga Mall',
    city: 'Islamabad',
    address: 'DHA Phase II, GT Road, Islamabad',
    halls: [
      { name: 'Hall 1 (Dolby Atmos)', totalRows: 9, totalCols: 12, hallType: 'Dolby Atmos', basePrice: 1500 },
      { name: 'Hall 2 (Standard)', totalRows: 8, totalCols: 10, hallType: 'Standard', basePrice: 1100 },
    ],
  },
  // Rawalpindi
  {
    name: 'CineView Bahria Cineplex',
    city: 'Rawalpindi',
    address: 'Phase 7, Bahria Town, Rawalpindi',
    halls: [
      { name: 'Hall 1 (IMAX)', totalRows: 10, totalCols: 14, hallType: 'IMAX', basePrice: 1700 },
      { name: 'Hall 2 (Standard)', totalRows: 8, totalCols: 12, hallType: 'Standard', basePrice: 1200 },
    ],
  },
  {
    name: 'CineView Saddar Grand',
    city: 'Rawalpindi',
    address: 'Mall Road, Saddar, Rawalpindi',
    halls: [
      { name: 'Hall 1 (Dolby Atmos)', totalRows: 8, totalCols: 12, hallType: 'Dolby Atmos', basePrice: 1400 },
      { name: 'Hall 2 (Standard)', totalRows: 7, totalCols: 10, hallType: 'Standard', basePrice: 1000 },
    ],
  },
];

// 3h30m gap between slot starts ensures even 180-min movies never overlap
const DAILY_SLOTS = [
  { time: '11:00', priceOffset: -200 },
  { time: '14:30', priceOffset: 0 },
  { time: '18:00', priceOffset: 0 },
  { time: '21:30', priceOffset: 200 },
];

/**
 * Returns YYYY-MM-DD in Pakistan Standard Time (Asia/Karachi, UTC+5) for today + offsetDays.
 */
function getPakistanDateString(offsetDays = 0) {
  const pktNow = new Date(Date.now() + 5 * 60 * 60 * 1000 + offsetDays * 86400000);
  return pktNow.toISOString().slice(0, 10);
}

async function seedShowtimes(externalPool = pool, { refresh = false } = {}) {
  const client = await externalPool.connect();
  try {
    await client.query('BEGIN');

    if (refresh) {
      const bookingsCheck = await client.query("SELECT to_regclass('public.bookings') AS tbl");
      if (bookingsCheck.rows[0]?.tbl) {
        await client.query(`
          DELETE FROM showtimes s
          WHERE s.start_time > NOW()
            AND NOT EXISTS (SELECT 1 FROM bookings b WHERE b.showtime_id = s.id)
        `);
      } else {
        await client.query('DELETE FROM showtimes WHERE start_time > NOW()');
      }
    }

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
      const cinemaRes = await client.query(
        `INSERT INTO cinemas (name, city, address, is_active)
         VALUES ($1, $2, $3, TRUE)
         ON CONFLICT (LOWER(name), LOWER(city)) DO UPDATE SET
           address = EXCLUDED.address,
           is_active = TRUE,
           updated_at = NOW()
         RETURNING id, name, city`,
        [c.name, c.city, c.address]
      );
      const cinemaId = cinemaRes.rows[0].id;

      for (let hIdx = 0; hIdx < c.halls.length; hIdx += 1) {
        const h = c.halls[hIdx];
        const hallRes = await client.query(
          `INSERT INTO cinema_halls (cinema_id, name, total_rows, total_cols, hall_type, is_active)
           VALUES ($1, $2, $3, $4, $5, TRUE)
           ON CONFLICT (cinema_id, LOWER(name)) DO UPDATE SET
             total_rows = EXCLUDED.total_rows,
             total_cols = EXCLUDED.total_cols,
             hall_type = EXCLUDED.hall_type,
             is_active = TRUE,
             updated_at = NOW()
           RETURNING id, cinema_id, name, hall_type`,
          [cinemaId, h.name, h.totalRows, h.totalCols, h.hallType]
        );
        seededHalls.push({
          ...hallRes.rows[0],
          basePrice: h.basePrice,
          cinemaIdx,
          hallIdxInCinema: hIdx,
          totalHallsInCinema: c.halls.length,
        });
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
          const ticketPrice = Math.max(800, hall.basePrice + slot.priceOffset);

          const insertRes = await client.query(
            `INSERT INTO showtimes (movie_id, hall_id, start_time, end_time, base_price, is_active)
             SELECT $1, $2, $3::timestamptz, $4::timestamptz, $5, TRUE
             WHERE NOT EXISTS (
               SELECT 1
               FROM showtimes s
               WHERE s.hall_id = $2
                 AND s.is_active = TRUE
                 AND tstzrange(s.start_time, s.end_time, '[)') && tstzrange($3::timestamptz, $4::timestamptz, '[)')
             )
             RETURNING id`,
            [movie.id, hall.id, startDate.toISOString(), endDate.toISOString(), ticketPrice]
          );
          if (insertRes.rowCount > 0) {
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
  const refresh = process.argv.includes('--refresh');
  seedShowtimes(pool, { refresh })
    .then(() => pool.end())
    .catch((err) => {
      console.error('Showtime seed failed:', err.message);
      process.exit(1);
    });
}

module.exports = { seedShowtimes, CINEMAS, getPakistanDateString };
