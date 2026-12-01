process.env.NODE_ENV = 'test';

const { test, before, after, describe } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const { pool } = require('../src/config/db');
const app = require('../src/app');

let server;
let serverAddress;
let userACookie = '';
let userBCookie = '';
let userAId = null;
let userBId = null;
let testShowtimeId = null;
let testSeatIds = [];
let comingSoonMovieId = null;

function request(method, path, { body = null, cookie = '' } = {}) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const headers = {
      Origin: 'http://localhost:5173',
      'X-Requested-With': 'XMLHttpRequest',
    };
    if (payload) {
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = Buffer.byteLength(payload);
    }
    if (cookie) {
      headers['Cookie'] = cookie;
    }

    const req = http.request(
      {
        hostname: '127.0.0.1',
        port: serverAddress.port,
        path,
        method,
        headers,
      },
      (res) => {
        let data = '';
        res.on('data', (c) => { data += c; });
        res.on('end', () => {
          let parsed = null;
          try { parsed = JSON.parse(data); } catch {}
          const setCookie = res.headers['set-cookie'];
          resolve({ status: res.statusCode, body: parsed, setCookie });
        });
      }
    );
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function registerAndLogin(email, fullName) {
  await pool.query('DELETE FROM users WHERE email = $1', [email]);
  const res = await request('POST', '/api/auth/register', {
    body: {
      fullName,
      email,
      password: 'Password123!',
      confirmPassword: 'Password123!',
    },
  });
  assert.equal(res.status, 201, `Failed to register ${email}: ${JSON.stringify(res.body)}`);
  const cookieHeader = (res.setCookie || []).map((c) => c.split(';')[0]).join('; ');
  return { cookie: cookieHeader, userId: res.body.user.id };
}

before(async () => {
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  serverAddress = server.address();

  const uA = await registerAndLogin('seat_test_a@example.com', 'Seat Tester A');
  userACookie = uA.cookie;
  userAId = uA.userId;

  const uB = await registerAndLogin('seat_test_b@example.com', 'Seat Tester B');
  userBCookie = uB.cookie;
  userBId = uB.userId;

  // Pick a future active showtime for a now_showing movie
  const stRes = await pool.query(`
    SELECT s.id, s.hall_id
    FROM showtimes s
    JOIN movies m ON m.id = s.movie_id
    WHERE s.is_active = TRUE
      AND s.start_time > NOW()
      AND m.status = 'now_showing'
    ORDER BY s.id ASC
    LIMIT 1
  `);
  assert.ok(stRes.rows.length > 0, 'Expected at least 1 active future showtime in cineview_test');
  testShowtimeId = stRes.rows[0].id;
  const hallId = stRes.rows[0].hall_id;

  // Clear any leftover reservations on this showtime
  await pool.query('DELETE FROM seat_reservations WHERE showtime_id = $1', [testShowtimeId]);

  const seatsRes = await pool.query(
    `SELECT id FROM hall_seats WHERE hall_id = $1 AND is_active = TRUE ORDER BY id ASC LIMIT 8`,
    [hallId]
  );
  assert.ok(seatsRes.rows.length >= 7, 'Expected at least 7 seats in test hall');
  testSeatIds = seatsRes.rows.map((r) => r.id);

  const csRes = await pool.query(`SELECT id FROM movies WHERE status = 'coming_soon' LIMIT 1`);
  comingSoonMovieId = csRes.rows[0]?.id || null;
});

after(async () => {
  if (testShowtimeId) {
    await pool.query('DELETE FROM seat_reservations WHERE showtime_id = $1', [testShowtimeId]);
  }
  await pool.query("DELETE FROM users WHERE email IN ('seat_test_a@example.com', 'seat_test_b@example.com')");
  if (server) {
    await new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  }
  await pool.end();
});

describe('Module 4 — Seat Selection & Reservation APIs', () => {
  test('Unauthenticated requests to seat and reservation endpoints return 401', async () => {
    const seatsRes = await request('GET', `/api/showtimes/${testShowtimeId}/seats`);
    assert.equal(seatsRes.status, 401);

    const createRes = await request('POST', '/api/reservations', {
      body: { showtimeId: testShowtimeId, seatIds: [testSeatIds[0]] },
    });
    assert.equal(createRes.status, 401);
  });

  test('GET /api/showtimes/:id/seats returns DB-driven seat layout and category prices', async () => {
    const res = await request('GET', `/api/showtimes/${testShowtimeId}/seats`, {
      cookie: userACookie,
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.ok(Array.isArray(res.body.seats) && res.body.seats.length > 0);
    assert.ok(Array.isArray(res.body.categories) && res.body.categories.length === 3);
    const names = res.body.categories.map((c) => c.name);
    assert.ok(names.includes('Standard') && names.includes('Premium') && names.includes('VIP'));
  });

  test('POST /api/reservations creates 5-min hold with server-computed price (ignores client price)', async () => {
    const res = await request('POST', '/api/reservations', {
      cookie: userACookie,
      body: {
        showtimeId: testShowtimeId,
        seatIds: [testSeatIds[0], testSeatIds[1]],
        pricePaid: 1, // attempt price manipulation
        totalAmount: 2,
      },
    });
    assert.equal(res.status, 201);
    assert.equal(res.body.success, true);
    assert.ok(res.body.reservationId > 0);
    assert.ok(res.body.totalAmount >= 2000, 'Server must use DB seat category price, not client price');

    const expiresMs = new Date(res.body.expiresAt).getTime() - Date.now();
    assert.ok(expiresMs > 4 * 60 * 1000 && expiresMs <= 5 * 60 * 1000 + 5000);

    // Second user cannot reserve the same seat -> 409 Conflict
    const conflictRes = await request('POST', '/api/reservations', {
      cookie: userBCookie,
      body: { showtimeId: testShowtimeId, seatIds: [testSeatIds[0]] },
    });
    assert.equal(conflictRes.status, 409);

    // Second user cannot read or cancel User A's reservation -> 403
    const forbiddenGet = await request('GET', `/api/reservations/${res.body.reservationId}`, {
      cookie: userBCookie,
    });
    assert.equal(forbiddenGet.status, 403);

    const forbiddenDel = await request('DELETE', `/api/reservations/${res.body.reservationId}`, {
      cookie: userBCookie,
    });
    assert.equal(forbiddenDel.status, 403);

    // User A cancels reservation -> seats released
    const delRes = await request('DELETE', `/api/reservations/${res.body.reservationId}`, {
      cookie: userACookie,
    });
    assert.equal(delRes.status, 200);
    assert.equal(delRes.body.success, true);
  });

  test('Expired reservation automatically releases seats for other users', async () => {
    const res = await request('POST', '/api/reservations', {
      cookie: userACookie,
      body: { showtimeId: testShowtimeId, seatIds: [testSeatIds[2]] },
    });
    assert.equal(res.status, 201);

    // Manually backdate expires_at in DB
    await pool.query(
      `UPDATE seat_reservations SET expires_at = NOW() - INTERVAL '1 minute' WHERE id = $1`,
      [res.body.reservationId]
    );

    // User B can now reserve the same seat
    const resB = await request('POST', '/api/reservations', {
      cookie: userBCookie,
      body: { showtimeId: testShowtimeId, seatIds: [testSeatIds[2]] },
    });
    assert.equal(resB.status, 201);

    // Cleanup
    await request('DELETE', `/api/reservations/${resB.body.reservationId}`, {
      cookie: userBCookie,
    });
  });

  test('Max 6 seats limit is enforced on create and add', async () => {
    // Creating with 7 seats fails with 400
    const overRes = await request('POST', '/api/reservations', {
      cookie: userACookie,
      body: { showtimeId: testShowtimeId, seatIds: testSeatIds.slice(0, 7) },
    });
    assert.equal(overRes.status, 400);

    // Create with 5 seats, add 1 (ok -> 6), add 1 more (fails -> 400)
    const createRes = await request('POST', '/api/reservations', {
      cookie: userACookie,
      body: { showtimeId: testShowtimeId, seatIds: testSeatIds.slice(0, 5) },
    });
    assert.equal(createRes.status, 201);

    const addOk = await request('PATCH', `/api/reservations/${createRes.body.reservationId}/seats/add`, {
      cookie: userACookie,
      body: { seatIds: [testSeatIds[5]] },
    });
    assert.equal(addOk.status, 200);
    assert.equal(addOk.body.reservation.seats.length, 6);

    const addFail = await request('PATCH', `/api/reservations/${createRes.body.reservationId}/seats/add`, {
      cookie: userACookie,
      body: { seatIds: [testSeatIds[6]] },
    });
    assert.equal(addFail.status, 400);

    // Remove one seat
    const removeOne = await request(
      'DELETE',
      `/api/reservations/${createRes.body.reservationId}/seats/${testSeatIds[5]}`,
      { cookie: userACookie }
    );
    assert.equal(removeOne.status, 200);
    assert.equal(removeOne.body.seatsRemaining, 5);

    // Cleanup
    await request('DELETE', `/api/reservations/${createRes.body.reservationId}`, {
      cookie: userACookie,
    });
  });

  test('Nonexistent showtime returns 404', async () => {
    const res = await request('GET', '/api/showtimes/999999/seats', { cookie: userACookie });
    assert.equal(res.status, 404);
  });
});
