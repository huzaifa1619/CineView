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
let testShowtimeId = null;
let pastShowtimeId = null;
let testSeatA1 = null;
let testSeatA2 = null;
let pastSeatId = null;

function request(method, path, { body = null, cookie = '', rawBuffer = false } = {}) {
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
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          const buf = Buffer.concat(chunks);
          if (rawBuffer) {
            return resolve({ status: res.statusCode, headers: res.headers, buffer: buf });
          }
          let parsed = null;
          try { parsed = JSON.parse(buf.toString('utf8')); } catch {}
          return resolve({
            status: res.statusCode,
            headers: res.headers,
            body: parsed,
            setCookie: res.headers['set-cookie'],
          });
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
  assert.equal(res.status, 201);
  return {
    cookie: (res.setCookie || []).map((c) => c.split(';')[0]).join('; '),
    userId: res.body.user.id,
  };
}

async function cleanup() {
  for (const stId of [testShowtimeId, pastShowtimeId].filter(Boolean)) {
    await pool.query(
      `DELETE FROM payments WHERE reservation_id IN (SELECT id FROM seat_reservations WHERE showtime_id = $1)`,
      [stId]
    );
    await pool.query('DELETE FROM bookings WHERE showtime_id = $1', [stId]);
    await pool.query('DELETE FROM seat_reservations WHERE showtime_id = $1', [stId]);
  }
  if (pastShowtimeId) {
    await pool.query('DELETE FROM showtimes WHERE id = $1', [pastShowtimeId]);
  }
}

before(async () => {
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  serverAddress = server.address();

  const uA = await registerAndLogin('ticket_test_a@example.com', 'Ticket Tester A');
  userACookie = uA.cookie;
  userAId = uA.userId;

  const uB = await registerAndLogin('ticket_test_b@example.com', 'Ticket Tester B');
  userBCookie = uB.cookie;

  const stRes = await pool.query(`
    SELECT s.id, s.hall_id, s.movie_id
    FROM showtimes s
    JOIN movies m ON m.id = s.movie_id
    WHERE s.is_active = TRUE AND s.start_time > NOW() AND m.status = 'now_showing'
    ORDER BY s.id ASC
    LIMIT 1
  `);
  assert.ok(stRes.rows.length > 0);
  testShowtimeId = stRes.rows[0].id;
  const hallId = stRes.rows[0].hall_id;
  const movieId = stRes.rows[0].movie_id;

  // Create a controlled past showtime (30 days ago) on the same hall
  const pastIns = await pool.query(
    `INSERT INTO showtimes (movie_id, hall_id, start_time, end_time, base_price, is_active)
     VALUES ($1, $2, NOW() - INTERVAL '30 days', NOW() - INTERVAL '30 days' + INTERVAL '3 hours', 1000, TRUE)
     RETURNING id`,
    [movieId, hallId]
  );
  pastShowtimeId = pastIns.rows[0].id;

  const seatsRes = await pool.query(
    `SELECT id FROM hall_seats WHERE hall_id = $1 AND is_active = TRUE ORDER BY id ASC LIMIT 3`,
    [hallId]
  );
  testSeatA1 = seatsRes.rows[0].id;
  testSeatA2 = seatsRes.rows[1].id;
  pastSeatId = seatsRes.rows[2].id;
});

after(async () => {
  await cleanup();
  await pool.query("DELETE FROM users WHERE email IN ('ticket_test_a@example.com', 'ticket_test_b@example.com')");
  if (server) {
    await new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  }
  await pool.end();
});

describe('Module 6 — Digital Tickets, QR Verification, PDF & Booking History APIs', () => {
  test('Booking history returns only the authenticated user bookings with upcoming/past counts', async () => {
    // 1. Create upcoming booking for User A
    const resCreate = await request('POST', '/api/reservations', {
      cookie: userACookie,
      body: { showtimeId: testShowtimeId, seatIds: [testSeatA1, testSeatA2] },
    });
    assert.equal(resCreate.status, 201);

    const payRes = await request('POST', '/api/payments/simulate', {
      cookie: userACookie,
      body: {
        reservationId: resCreate.body.reservationId,
        paymentMethod: 'card',
        idempotencyKey: 'm6-upcoming-1',
        paymentDetails: {
          cardholderName: 'Ticket Tester A',
          cardNumber: '4242424242424242',
          expiry: '12/28',
          cvv: '123',
        },
      },
    });
    assert.equal(payRes.status, 201);
    const upcomingRef = payRes.body.booking.bookingReference;

    // 2. Insert a controlled past booking for User A
    const pastResRow = await pool.query(
      `INSERT INTO seat_reservations (user_id, showtime_id, status, expires_at)
       VALUES ($1, $2, 'confirmed', NOW() - INTERVAL '5 hours') RETURNING id`,
      [userAId, pastShowtimeId]
    );
    const pastBookingRow = await pool.query(
      `INSERT INTO bookings (booking_reference, user_id, showtime_id, reservation_id, total_amount, booking_status, ticket_token)
       VALUES ('CV-PAST01', $1, $2, $3, 1000, 'confirmed', 'abcdef0123456789abcdef0123456789abcdef0123456789')
       RETURNING id`,
      [userAId, pastShowtimeId, pastResRow.rows[0].id]
    );
    await pool.query(
      `INSERT INTO booking_seats (booking_id, seat_id, showtime_id, row_label, seat_number, seat_category_name, seat_price)
       VALUES ($1, $2, $3, 'A', 3, 'Standard', 1000)`,
      [pastBookingRow.rows[0].id, pastSeatId, pastShowtimeId]
    );

    // User A sees 1 upcoming, 1 past, 2 all
    const histA = await request('GET', '/api/bookings', { cookie: userACookie });
    assert.equal(histA.status, 200);
    assert.equal(histA.body.counts.upcoming, 1);
    assert.equal(histA.body.counts.past, 1);
    assert.equal(histA.body.counts.all, 2);

    // User B sees 0 bookings
    const histB = await request('GET', '/api/bookings', { cookie: userBCookie });
    assert.equal(histB.status, 200);
    assert.equal(histB.body.counts.all, 0);

    // Ticket retrieval: User A 200 with persistent cryptographic token & QR DataURL
    const tA1 = await request('GET', `/api/bookings/${upcomingRef}/ticket`, { cookie: userACookie });
    assert.equal(tA1.status, 200);
    assert.ok(tA1.body.ticket.ticketToken.length >= 32);
    assert.ok(tA1.body.ticket.qrDataUrl.startsWith('data:image/png;base64,'));
    assert.ok(tA1.body.ticket.verificationUrl.includes(`/verify-ticket/${tA1.body.ticket.ticketToken}`));

    // Repeated retrieval preserves exact same token & does not duplicate bookings
    const tA2 = await request('GET', `/api/bookings/${upcomingRef}/ticket`, { cookie: userACookie });
    assert.equal(tA2.body.ticket.ticketToken, tA1.body.ticket.ticketToken);

    // Unauthorized User B -> 403
    const tB = await request('GET', `/api/bookings/${upcomingRef}/ticket`, { cookie: userBCookie });
    assert.equal(tB.status, 403);

    // Invalid reference -> 400, missing -> 404
    const tBad = await request('GET', '/api/bookings/BAD/ticket', { cookie: userACookie });
    assert.equal(tBad.status, 400);
    const tMissing = await request('GET', '/api/bookings/CV-ZZZZZZ/ticket', { cookie: userACookie });
    assert.equal(tMissing.status, 404);

    // Public QR verification: valid ticket, no PII exposed
    const vValid = await request('GET', `/api/tickets/verify/${tA1.body.ticket.ticketToken}`);
    assert.equal(vValid.status, 200);
    assert.equal(vValid.body.verification.status, 'valid');
    assert.equal(vValid.body.verification.bookingReference, upcomingRef);
    assert.deepEqual(Object.keys(vValid.body.verification).sort(), [
      'bookingReference', 'cinemaName', 'hallName', 'hallType', 'message',
      'movieTitle', 'screeningEndTime', 'screeningFormat', 'seats', 'startTime', 'status',
    ]);
    for (const seat of vValid.body.verification.seats) {
      assert.deepEqual(Object.keys(seat).sort(), ['categoryName', 'rowLabel', 'seatNumber']);
    }

    // Public QR verification: expired screening returns status 'expired'
    const vExp = await request('GET', '/api/tickets/verify/abcdef0123456789abcdef0123456789abcdef0123456789');
    assert.equal(vExp.status, 200);
    assert.equal(vExp.body.verification.status, 'expired');

    // Public QR verification: malformed token -> 400, nonexistent token -> 404
    const vBad = await request('GET', '/api/tickets/verify/not-a-token');
    assert.equal(vBad.status, 400);
    const vUnknown = await request('GET', '/api/tickets/verify/000000000000000000000000000000000000000000000000');
    assert.equal(vUnknown.status, 404);

    // PDF download: valid %PDF- binary for owner, 403 for User B
    const pdfA = await request('GET', `/api/bookings/${upcomingRef}/ticket/pdf`, {
      cookie: userACookie,
      rawBuffer: true,
    });
    assert.equal(pdfA.status, 200);
    assert.equal(pdfA.headers['content-type'], 'application/pdf');
    assert.ok(pdfA.headers['content-disposition'].includes(`CineView-${upcomingRef}.pdf`));
    assert.equal(pdfA.buffer.subarray(0, 5).toString('utf8'), '%PDF-');

    const pdfB = await request('GET', `/api/bookings/${upcomingRef}/ticket/pdf`, {
      cookie: userBCookie,
      rawBuffer: true,
    });
    assert.equal(pdfB.status, 403);
  });

  test('Failed payment cannot produce a booking or ticket', async () => {
    const histBefore = await request('GET', '/api/bookings', { cookie: userBCookie });
    const countBefore = histBefore.body.counts.all;

    // Pick a free seat from the hall
    const hallRes = await pool.query('SELECT hall_id FROM showtimes WHERE id = $1', [testShowtimeId]);
    const freeSeatRes = await pool.query(
      `SELECT id FROM hall_seats WHERE hall_id = $1 AND id NOT IN ($2, $3) LIMIT 1`,
      [hallRes.rows[0].hall_id, testSeatA1, testSeatA2]
    );
    const freeSeatId = freeSeatRes.rows[0].id;

    const rFree = await request('POST', '/api/reservations', {
      cookie: userBCookie,
      body: { showtimeId: testShowtimeId, seatIds: [freeSeatId] },
    });
    assert.equal(rFree.status, 201);

    const declined = await request('POST', '/api/payments/simulate', {
      cookie: userBCookie,
      body: {
        reservationId: rFree.body.reservationId,
        paymentMethod: 'card',
        idempotencyKey: 'm6-fail-no-ticket',
        paymentDetails: {
          cardholderName: 'Ticket Tester B',
          cardNumber: '4000000000000002',
          expiry: '12/28',
          cvv: '123',
        },
      },
    });
    assert.equal(declined.status, 402);

    const histAfter = await request('GET', '/api/bookings', { cookie: userBCookie });
    assert.equal(histAfter.body.counts.all, countBefore);

    await request('DELETE', `/api/reservations/${rFree.body.reservationId}`, { cookie: userBCookie });
  });

  test('PDF ticket handles mixed seat categories and multiple seats cleanly', async () => {
    const hallRes = await pool.query('SELECT hall_id FROM showtimes WHERE id = $1', [testShowtimeId]);
    const hallId = hallRes.rows[0].hall_id;
    const mixedSeats = await pool.query(
      `SELECT hs.id
         FROM hall_seats hs
         JOIN seat_categories sc ON sc.id = hs.category_id
        WHERE hs.hall_id = $1
          AND hs.id NOT IN ($2, $3, $4)
          AND sc.slug IN ('standard', 'premium', 'vip')
        ORDER BY sc.display_order ASC, hs.id ASC
        LIMIT 4`,
      [hallId, testSeatA1, testSeatA2, pastSeatId]
    );
    assert.ok(mixedSeats.rows.length >= 2);
    const seatIds = mixedSeats.rows.map((r) => r.id);

    const resCreate = await request('POST', '/api/reservations', {
      cookie: userBCookie,
      body: { showtimeId: testShowtimeId, seatIds },
    });
    assert.equal(resCreate.status, 201);

    const payRes = await request('POST', '/api/payments/simulate', {
      cookie: userBCookie,
      body: {
        reservationId: resCreate.body.reservationId,
        paymentMethod: 'card',
        idempotencyKey: 'm6-mixed-pdf-1',
        paymentDetails: {
          cardholderName: 'Mixed Category Customer',
          cardNumber: '4242424242424242',
          expiry: '12/28',
          cvv: '123',
        },
      },
    });
    assert.equal(payRes.status, 201);

    const pdfMixed = await request(
      'GET',
      `/api/bookings/${payRes.body.booking.bookingReference}/ticket/pdf`,
      { cookie: userBCookie, rawBuffer: true }
    );
    assert.equal(pdfMixed.status, 200);
    assert.equal(pdfMixed.buffer.subarray(0, 5).toString('utf8'), '%PDF-');
    assert.ok(pdfMixed.buffer.length > 3000);
  });
});
