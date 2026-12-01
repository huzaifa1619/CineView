'use strict';
/**
 * seedSeats.js — Seeds seat_categories, hall_seats and showtime_seat_prices.
 * Idempotent: safe to run multiple times.
 */
const path = require('path');
require('dotenv').config({ path: path.resolve(__dirname, '../../../.env') });

const db = require('../config/db');

const CATEGORIES = [
  { name: 'Standard', slug: 'standard', color_hex: '#6B7280', display_order: 1 },
  { name: 'Premium',  slug: 'premium',  color_hex: '#D97706', display_order: 2 },
  { name: 'VIP',      slug: 'vip',      color_hex: '#7C3AED', display_order: 3 },
];

const BASE_PRICES = { standard: 1000, premium: 1500, vip: 2000 };
const AISLE_AFTER_COL = 7; // seats 1-7 | aisle | 8-N

function rowIndexToLabel(idx) {
  return String.fromCharCode(65 + idx); // 0=A, 1=B …
}

function categoryForRow(rowIdx, totalRows) {
  const pct = rowIdx / totalRows;
  if (pct < 0.4)  return 'standard';
  if (pct < 0.7)  return 'premium';
  return 'vip';
}

async function run() {
  const isTest = process.env.NODE_ENV === 'test';
  console.log(`[seedSeats] target DB: ${isTest ? 'cineview_test' : 'cineview'}`);

  // 1. Upsert seat categories
  const catIds = {};
  for (const cat of CATEGORIES) {
    const res = await db.query(
      `INSERT INTO seat_categories (name, slug, color_hex, display_order)
         VALUES ($1, $2, $3, $4)
         ON CONFLICT (slug) DO UPDATE
           SET color_hex = EXCLUDED.color_hex,
               display_order = EXCLUDED.display_order
         RETURNING id`,
      [cat.name, cat.slug, cat.color_hex, cat.display_order]
    );
    catIds[cat.slug] = res.rows[0].id;
  }
  console.log('[seedSeats] seat_categories upserted:', catIds);

  // 2. For each active hall, generate hall_seats
  const hallsRes = await db.query(
    `SELECT id, name, total_rows, total_cols FROM cinema_halls WHERE is_active = TRUE ORDER BY id`
  );
  const halls = hallsRes.rows;
  console.log(`[seedSeats] seeding ${halls.length} halls`);

  let totalSeatsInserted = 0;
  for (const hall of halls) {
    const rows = Math.min(hall.total_rows, 26); // max 26 rows (A-Z)
    const cols = hall.total_cols;

    const values = [];
    const params = [];
    let p = 1;

    for (let r = 0; r < rows; r++) {
      const rowLabel = rowIndexToLabel(r);
      const catSlug  = categoryForRow(r, rows);
      const catId    = catIds[catSlug];

      for (let c = 1; c <= cols; c++) {
        const isAisle = (c === AISLE_AFTER_COL + 1); // col 8 is the aisle gap marker — skip
        // We place seats 1..AISLE_AFTER_COL then AISLE_AFTER_COL+1..cols
        // grid_col mirrors seat_number
        values.push(`($${p},$${p+1},$${p+2},$${p+3},$${p+4},$${p+5},$${p+6})`);
        params.push(hall.id, catId, rowLabel, c, r + 1, c, false);
        p += 7;
        totalSeatsInserted++;
      }
    }

    if (values.length === 0) continue;

    await db.query(
      `INSERT INTO hall_seats
         (hall_id, category_id, row_label, seat_number, grid_row, grid_col, is_aisle)
       VALUES ${values.join(',')}
       ON CONFLICT (hall_id, row_label, seat_number) DO NOTHING`,
      params
    );
  }
  console.log(`[seedSeats] hall_seats inserted (or already existed): up to ${totalSeatsInserted}`);

  // 3. Seed showtime_seat_prices for every future active showtime
  const showtimesRes = await db.query(
    `SELECT s.id, ch.id AS hall_id
       FROM showtimes s
       JOIN cinema_halls ch ON ch.id = s.hall_id
       WHERE s.is_active = TRUE AND s.start_time > NOW()
       ORDER BY s.id`
  );
  const showtimes = showtimesRes.rows;
  console.log(`[seedSeats] seeding prices for ${showtimes.length} showtimes`);

  for (const st of showtimes) {
    for (const [slug, price] of Object.entries(BASE_PRICES)) {
      const catId = catIds[slug];
      await db.query(
        `INSERT INTO showtime_seat_prices (showtime_id, category_id, price)
           VALUES ($1, $2, $3)
           ON CONFLICT (showtime_id, category_id) DO UPDATE SET price = EXCLUDED.price`,
        [st.id, catId, price]
      );
    }
  }
  console.log('[seedSeats] showtime_seat_prices done');

  await db.pool.end();
  console.log('[seedSeats] complete ✓');
}

run().catch((err) => {
  console.error('[seedSeats] ERROR:', err.message);
  process.exit(1);
});
