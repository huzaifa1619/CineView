const { pool } = require('../config/db');
const ApiError = require('../utils/ApiError');

const TURNAROUND_MINUTES = 20;
const DEFAULT_CATEGORY_PRICES = Object.freeze({ standard: 1000, premium: 1500, vip: 2000 });
// Migration 008 wrote its starting prices and ledger entry in the same transaction.
// An administrator save changes updated_at, even when it keeps the same numeric price.
const CONFIGURED_HALL_PRICE = `NOT EXISTS (
  SELECT 1 FROM schema_migrations sm
  WHERE sm.filename = '008_module7_admin_extensions.sql' AND sm.applied_at = hcp.updated_at
)`;

// Take this transaction-scoped lock before row locks on screenings, holds, or seat layouts.
// Every participating write uses the same lock order, including rolling showtime generation.
async function lockScreeningWrites(client) {
  await client.query('SELECT pg_advisory_xact_lock(724913, 7)');
}

async function withScreeningTransaction(operation) {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await lockScreeningWrites(client);
    const result = await operation(client);
    await client.query('COMMIT');
    return result;
  } catch (err) {
    await client.query('ROLLBACK');
    if (err.code === '23P01') throw new ApiError(409, 'Schedule conflict in this hall.');
    throw err;
  } finally {
    client.release();
  }
}

async function requireBookableScreening(client, showtimeId) {
  const { rows: [showtime] } = await client.query(
    `SELECT s.hall_id, s.start_time, s.is_active AND h.is_active AND c.is_active AS available,
            m.status AS movie_status
       FROM showtimes s JOIN cinema_halls h ON h.id = s.hall_id
       JOIN cinemas c ON c.id = h.cinema_id JOIN movies m ON m.id = s.movie_id
      WHERE s.id = $1`,
    [showtimeId]
  );
  if (!showtime) throw new ApiError(404, 'Showtime not found.');
  if (!showtime.available) throw new ApiError(400, 'Showtime is unavailable.');
  if (showtime.movie_status !== 'now_showing') {
    throw new ApiError(400, 'Seat selection is only available for now-showing movies.');
  }
  if (new Date(showtime.start_time) <= new Date()) {
    throw new ApiError(410, 'This showtime has already started.');
  }
  return showtime;
}

async function getHallCategoryPrices(client, hallId) {
  const { rows } = await client.query(
    `SELECT sc.id, sc.slug, sc.name, hcp.price FROM seat_categories sc
      LEFT JOIN hall_category_prices hcp ON hcp.category_id = sc.id AND hcp.hall_id = $1 AND ${CONFIGURED_HALL_PRICE}
      ORDER BY sc.display_order`,
    [hallId]
  );
  return rows.map((row) => ({ ...row, price: Number(row.price ?? DEFAULT_CATEGORY_PRICES[row.slug] ?? DEFAULT_CATEGORY_PRICES.standard) }));
}

async function saveShowtimePrices(client, showtimeId, hallId, basePrice, { replace = true } = {}) {
  const rows = await getHallCategoryPrices(client, hallId);
  const standard = rows.find((row) => row.slug === 'standard');
  const standardPrice = standard?.price ?? DEFAULT_CATEGORY_PRICES.standard;
  const adjustment = basePrice == null ? 0 : Number(basePrice) - standardPrice;
  const conflictAction = replace ? 'DO UPDATE SET price = EXCLUDED.price' : 'DO NOTHING';
  for (const category of rows) {
    const price = Math.round((category.price + adjustment) * 100) / 100;
    if (price < 0.01 || price > 99999999.99) throw new ApiError(400, 'The base price must keep all seat category prices in range.');
    await client.query(
      `INSERT INTO showtime_seat_prices (showtime_id, category_id, price) VALUES ($1, $2, $3)
       ON CONFLICT (showtime_id, category_id) ${conflictAction}`,
      [showtimeId, category.id, price]
    );
  }
}

module.exports = {
  TURNAROUND_MINUTES, DEFAULT_CATEGORY_PRICES, CONFIGURED_HALL_PRICE, lockScreeningWrites,
  withScreeningTransaction, requireBookableScreening, getHallCategoryPrices, saveShowtimePrices,
};
