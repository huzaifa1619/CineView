process.env.NODE_ENV = 'test';

const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { pool } = require('../src/config/db');
const { seedMovies } = require('../src/scripts/seedMovies');
const { seedShowtimes, getPakistanDateString } = require('../src/scripts/seedShowtimes');
const app = require('../src/app');

let server;
let serverAddress;

function requestJson(path) {
  return new Promise((resolve, reject) => {
    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: serverAddress.port,
        path,
        method: 'GET',
      },
      (res) => {
        let data = '';
        res.on('data', (c) => {
          data += c;
        });
        res.on('end', () => {
          let body = null;
          try {
            body = JSON.parse(data);
          } catch {}
          resolve({ status: res.statusCode, body });
        });
      }
    );
    req.on('error', reject);
    req.end();
  });
}

before(async () => {
  await seedMovies(pool);
  await seedShowtimes(pool);
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  serverAddress = server.address();
});

after(async () => {
  if (server) {
    await new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  }
  await pool.end();
});

describe('Module 3 — Movie Details, Locations, Cinemas & Showtimes APIs', () => {
  test('seedShowtimes is idempotent and schedules no Coming Soon movies', async () => {
    const beforeCount = await pool.query('SELECT COUNT(*)::int AS c FROM showtimes');
    await seedShowtimes(pool);
    const afterCount = await pool.query('SELECT COUNT(*)::int AS c FROM showtimes');
    assert.equal(beforeCount.rows[0].c, afterCount.rows[0].c);

    const comingSoonShowtimes = await pool.query(`
      SELECT COUNT(*)::int AS c
      FROM showtimes s
      JOIN movies m ON m.id = s.movie_id
      WHERE m.status <> 'now_showing'
    `);
    assert.equal(comingSoonShowtimes.rows[0].c, 0);
  });

  test('GET /api/movies/:id includes director, cast, and language', async () => {
    const movieRow = await pool.query("SELECT id FROM movies WHERE slug = 'dune-part-two' LIMIT 1");
    const res = await requestJson(`/api/movies/${movieRow.rows[0].id}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.movie.director, 'Denis Villeneuve');
    assert.ok(res.body.movie.cast.includes('Timothée Chalamet'));
    assert.equal(res.body.movie.language, 'English');
  });

  test('GET /api/movies/:id rejects invalid and nonexistent IDs', async () => {
    const badRes = await requestJson('/api/movies/not-a-number');
    assert.equal(badRes.status, 400);
    const missingRes = await requestJson('/api/movies/999999');
    assert.equal(missingRes.status, 404);
  });

  test('GET /api/locations returns Islamabad and Rawalpindi', async () => {
    const res = await requestJson('/api/locations');
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(res.body.locations.includes('Islamabad'));
    assert.ok(res.body.locations.includes('Rawalpindi'));
  });

  test('GET /api/cinemas filters by city (case-insensitive)', async () => {
    const isbRes = await requestJson('/api/cinemas?city=islamabad');
    assert.equal(isbRes.status, 200);
    assert.ok(isbRes.body.cinemas.length >= 2);
    assert.ok(isbRes.body.cinemas.every((c) => c.city === 'Islamabad'));

    const rwpRes = await requestJson('/api/cinemas?city=Rawalpindi');
    assert.equal(rwpRes.status, 200);
    assert.ok(rwpRes.body.cinemas.length >= 2);
    assert.ok(rwpRes.body.cinemas.every((c) => c.city === 'Rawalpindi'));
  });

  test('GET /api/showtimes returns valid future showtimes for movie, cinema, and date', async () => {
    const tomorrow = getPakistanDateString(1);
    const sample = await pool.query(
      `
        SELECT s.movie_id, ch.cinema_id
        FROM showtimes s
        JOIN cinema_halls ch ON ch.id = s.hall_id
        WHERE (s.start_time AT TIME ZONE 'Asia/Karachi')::date = $1::date
          AND s.is_active = TRUE
        LIMIT 1
      `,
      [tomorrow]
    );
    assert.ok(sample.rows.length === 1);
    const { movie_id, cinema_id } = sample.rows[0];

    const res = await requestJson(
      `/api/showtimes?movieId=${movie_id}&cinemaId=${cinema_id}&date=${tomorrow}`
    );
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.comingSoon, false);
    assert.ok(res.body.showtimes.length >= 1);
    const first = res.body.showtimes[0];
    assert.ok(first.hallName);
    assert.ok(typeof first.basePrice === 'number' && first.basePrice > 0);
  });

  test('GET /api/showtimes rejects invalid movieId, cinemaId, and malformed dates', async () => {
    const res1 = await requestJson('/api/showtimes?movieId=abc&cinemaId=1&date=2026-12-01');
    assert.equal(res1.status, 400);
    const res2 = await requestJson('/api/showtimes?movieId=1&cinemaId=-5&date=2026-12-01');
    assert.equal(res2.status, 400);
    const res3 = await requestJson('/api/showtimes?movieId=1&cinemaId=1&date=2026-99-99');
    assert.equal(res3.status, 400);
  });

  test('GET /api/showtimes returns comingSoon:true and empty list for Coming Soon movies', async () => {
    const csMovie = await pool.query("SELECT id FROM movies WHERE status = 'coming_soon' LIMIT 1");
    const cinema = await pool.query('SELECT id FROM cinemas LIMIT 1');
    const tomorrow = getPakistanDateString(1);

    const res = await requestJson(
      `/api/showtimes?movieId=${csMovie.rows[0].id}&cinemaId=${cinema.rows[0].id}&date=${tomorrow}`
    );
    assert.equal(res.status, 200);
    assert.equal(res.body.comingSoon, true);
    assert.deepEqual(res.body.showtimes, []);
  });

  test('GET /api/showtimes excludes expired and inactive showtimes', async (t) => {
    const movie = await pool.query("SELECT id FROM movies WHERE status = 'now_showing' LIMIT 1");
    const hall = await pool.query(
      `INSERT INTO cinema_halls (cinema_id, name, total_rows, total_cols, hall_type)
       SELECT id, $1, 2, 4, 'Standard' FROM cinemas WHERE is_active = TRUE LIMIT 1
       RETURNING id, cinema_id`,
      [`Showtime regression ${require('node:crypto').randomUUID()}`]
    );
    t.after(() => pool.query('DELETE FROM cinema_halls WHERE id = $1', [hall.rows[0].id]));
    const todayPkt = getPakistanDateString(0);

    // Insert an expired showtime (2 hours ago) and an inactive future showtime (15 days out)
    const expiredRes = await pool.query(
      `INSERT INTO showtimes (movie_id, hall_id, start_time, end_time, base_price, is_active)
       VALUES ($1, $2, NOW() - INTERVAL '2 hours', NOW() - INTERVAL '1 hour', 1100, TRUE)
       RETURNING id`,
      [movie.rows[0].id, hall.rows[0].id]
    );
    const inactiveDate = getPakistanDateString(20);
    const inactiveRes = await pool.query(
      `INSERT INTO showtimes (movie_id, hall_id, start_time, end_time, base_price, is_active)
       VALUES ($1, $2, $3::timestamptz, $4::timestamptz, 1300, FALSE)
       RETURNING id`,
      [
        movie.rows[0].id,
        hall.rows[0].id,
        `${inactiveDate}T18:00:00+05:00`,
        `${inactiveDate}T20:00:00+05:00`,
      ]
    );

    try {
      const todayList = await requestJson(
        `/api/showtimes?movieId=${movie.rows[0].id}&cinemaId=${hall.rows[0].cinema_id}&date=${todayPkt}`
      );
      assert.equal(todayList.status, 200);
      assert.ok(!todayList.body.showtimes.some((s) => s.id === expiredRes.rows[0].id));

      const inactiveList = await requestJson(
        `/api/showtimes?movieId=${movie.rows[0].id}&cinemaId=${hall.rows[0].cinema_id}&date=${inactiveDate}`
      );
      assert.equal(inactiveList.status, 200);
      assert.ok(!inactiveList.body.showtimes.some((s) => s.id === inactiveRes.rows[0].id));

      const expiredDetail = await requestJson(`/api/showtimes/${expiredRes.rows[0].id}`);
      assert.equal(expiredDetail.status, 410);

      const inactiveDetail = await requestJson(`/api/showtimes/${inactiveRes.rows[0].id}`);
      assert.equal(inactiveDetail.status, 404);
    } finally {
      await pool.query('DELETE FROM showtimes WHERE id = ANY($1::int[])', [
        [expiredRes.rows[0].id, inactiveRes.rows[0].id],
      ]);
    }
  });

  test('GET /api/showtimes/:id returns server-side ticket price and rejects invalid/unknown IDs', async () => {
    const valid = await pool.query(
      'SELECT id, base_price FROM showtimes WHERE is_active = TRUE AND start_time > NOW() LIMIT 1'
    );
    const res = await requestJson(`/api/showtimes/${valid.rows[0].id}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.showtime.basePrice, Number(valid.rows[0].base_price));
    assert.ok(res.body.showtime.movie?.title);
    assert.ok(res.body.showtime.cinema?.name);
    assert.ok(res.body.showtime.hall?.name);

    const badRes = await requestJson('/api/showtimes/xyz');
    assert.equal(badRes.status, 400);
    const missingRes = await requestJson('/api/showtimes/999999');
    assert.equal(missingRes.status, 404);
  });

  test('PostgreSQL exclusion constraint prevents overlapping showtimes in the same hall', async () => {
    const movie = await pool.query("SELECT id FROM movies WHERE status = 'now_showing' LIMIT 1");
    const hall = await pool.query('SELECT id FROM cinema_halls LIMIT 1');
    const farDate = getPakistanDateString(30);

    const first = await pool.query(
      `INSERT INTO showtimes (movie_id, hall_id, start_time, end_time, base_price, is_active)
       VALUES ($1, $2, $3::timestamptz, $4::timestamptz, 1400, TRUE)
       RETURNING id`,
      [movie.rows[0].id, hall.rows[0].id, `${farDate}T15:00:00+05:00`, `${farDate}T17:30:00+05:00`]
    );

    try {
      await assert.rejects(
        pool.query(
          `INSERT INTO showtimes (movie_id, hall_id, start_time, end_time, base_price, is_active)
           VALUES ($1, $2, $3::timestamptz, $4::timestamptz, 1400, TRUE)`,
          [movie.rows[0].id, hall.rows[0].id, `${farDate}T16:30:00+05:00`, `${farDate}T19:00:00+05:00`]
        ),
        (err) => err.code === '23P01'
      );
    } finally {
      await pool.query('DELETE FROM showtimes WHERE id = $1', [first.rows[0].id]);
    }
  });
});
