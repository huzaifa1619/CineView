process.env.NODE_ENV = 'test';

const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { pool } = require('../src/config/db');
const { seedMovies } = require('../src/scripts/seedMovies');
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
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  serverAddress = server.address();
});

after(async () => {
  await new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  await pool.end();
});

describe('Module 2 — Public Movie & Genre APIs', () => {
  test('seedMovies is idempotent (re-running creates no duplicate movies)', async () => {
    const beforeCount = await pool.query('SELECT COUNT(*)::int AS c FROM movies');
    await seedMovies(pool);
    const afterCount = await pool.query('SELECT COUNT(*)::int AS c FROM movies');
    assert.equal(beforeCount.rows[0].c, afterCount.rows[0].c);
    assert.ok(afterCount.rows[0].c >= 12);
  });

  test('GET /api/movies returns seeded movies without authentication', async () => {
    const res = await requestJson('/api/movies');
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(Array.isArray(res.body.movies));
    assert.ok(res.body.total >= 12);
  });

  test('GET /api/movies/featured returns 4 featured movies in display order', async () => {
    const res = await requestJson('/api/movies/featured');
    assert.equal(res.status, 200);
    assert.equal(res.body.movies.length, 4);
    const orders = res.body.movies.map((m) => m.featuredOrder);
    assert.deepEqual(orders, [1, 2, 3, 4]);
  });

  test('GET /api/movies?q=dune filters by title', async () => {
    const res = await requestJson('/api/movies?q=dune');
    assert.equal(res.status, 200);
    assert.ok(res.body.movies.length >= 1);
    assert.ok(res.body.movies.every((m) => m.title.toLowerCase().includes('dune')));
  });

  test('GET /api/movies?genre=sci-fi filters by genre slug', async () => {
    const res = await requestJson('/api/movies?genre=sci-fi');
    assert.equal(res.status, 200);
    assert.ok(res.body.movies.length >= 1);
    assert.ok(res.body.movies.every((m) => m.genres.some((g) => g.slug === 'sci-fi')));
  });

  test('GET /api/movies?status=coming_soon returns only coming_soon movies', async () => {
    const res = await requestJson('/api/movies?status=coming_soon');
    assert.equal(res.status, 200);
    assert.ok(res.body.movies.length >= 4);
    assert.ok(res.body.movies.every((m) => m.status === 'coming_soon'));
  });

  test('GET /api/movies?status=invalid returns 400 validation error', async () => {
    const res = await requestJson('/api/movies?status=invalid');
    assert.equal(res.status, 400);
  });

  test('GET /api/movies/:id returns movie details with genres', async () => {
    const listRes = await requestJson('/api/movies?limit=1');
    const id = listRes.body.movies[0].id;
    const res = await requestJson(`/api/movies/${id}`);
    assert.equal(res.status, 200);
    assert.equal(res.body.movie.id, id);
    assert.ok(Array.isArray(res.body.movie.genres));
  });

  test('GET /api/movies/abc returns 400 for invalid ID', async () => {
    const res = await requestJson('/api/movies/abc');
    assert.equal(res.status, 400);
  });

  test('GET /api/movies/999999 returns 404 for unknown ID', async () => {
    const res = await requestJson('/api/movies/999999');
    assert.equal(res.status, 404);
  });

  test('GET /api/genres returns active genres', async () => {
    const res = await requestJson('/api/genres');
    assert.equal(res.status, 200);
    assert.ok(Array.isArray(res.body.genres));
    assert.ok(res.body.genres.length >= 6);
  });
});
