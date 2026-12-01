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
let testShowtimeId = null;
let standardSeatId = null;
let premiumSeatId = null;
let vipSeatId = null;
let extraSeatIds = [];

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
  assert.equal(res.status, 201);
  return (res.setCookie || []).map((c) => c.split(';')[0]).join('; ');
}

async function cleanupShowtimeTestRecords() {
  if (!testShowtimeId) return;
  await pool.query(
    `DELETE FROM payments WHERE reservation_id IN (SELECT id FROM seat_reservations WHERE showtime_id = $1)`,
    [testShowtimeId]
  );
  await pool.query('DELETE FROM bookings WHERE showtime_id = $1', [testShowtimeId]);
  await pool.query('DELETE FROM seat_reservations WHERE showtime_id = $1', [testShowtimeId]);
}

before(async () => {
  server = http.createServer(app);
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  serverAddress = server.address();

  userACookie = await registerAndLogin('pay_test_a@example.com', 'Payment Tester A');
  userBCookie = await registerAndLogin('pay_test_b@example.com', 'Payment Tester B');

  const stRes = await pool.query(`
    SELECT s.id, s.hall_id
    FROM showtimes s
    JOIN movies m ON m.id = s.movie_id
    WHERE s.is_active = TRUE AND s.start_time > NOW() AND m.status = 'now_showing'
    ORDER BY s.id ASC
    LIMIT 1
  `);
  assert.ok(stRes.rows.length > 0);
  testShowtimeId = stRes.rows[0].id;
  const hallId = stRes.rows[0].hall_id;

  await cleanupShowtimeTestRecords();

  const std = await pool.query(
    `SELECT hs.id FROM hall_seats hs JOIN seat_categories sc ON sc.id = hs.category_id
      WHERE hs.hall_id = $1 AND sc.slug = 'standard' AND hs.is_active = TRUE ORDER BY hs.id ASC LIMIT 3`,
    [hallId]
  );
  const prem = await pool.query(
    `SELECT hs.id FROM hall_seats hs JOIN seat_categories sc ON sc.id = hs.category_id
      WHERE hs.hall_id = $1 AND sc.slug = 'premium' AND hs.is_active = TRUE ORDER BY hs.id ASC LIMIT 2`,
    [hallId]
  );
  const vip = await pool.query(
    `SELECT hs.id FROM hall_seats hs JOIN seat_categories sc ON sc.id = hs.category_id
      WHERE hs.hall_id = $1 AND sc.slug = 'vip' AND hs.is_active = TRUE ORDER BY hs.id ASC LIMIT 2`,
    [hallId]
  );

  standardSeatId = std.rows[0].id;
  premiumSeatId = prem.rows[0].id;
  vipSeatId = vip.rows[0].id;
  extraSeatIds = [std.rows[1].id, std.rows[2].id, prem.rows[1].id, vip.rows[1].id];
});

after(async () => {
  await cleanupShowtimeTestRecords();
  await pool.query("DELETE FROM users WHERE email IN ('pay_test_a@example.com', 'pay_test_b@example.com')");
  if (server) {
    await new Promise((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  }
  await pool.end();
});

describe('Module 5 — Checkout, Simulated Payment & Booking Confirmation APIs', () => {
  test('Unauthenticated access to checkout, payment, and booking endpoints returns 401', async () => {
    const cRes = await request('GET', `/api/checkout/${testShowtimeId}`);
    assert.equal(cRes.status, 401);

    const pRes = await request('POST', '/api/payments/simulate', {
      body: { reservationId: 1, paymentMethod: 'card', idempotencyKey: 'k1', paymentDetails: {} },
    });
    assert.equal(pRes.status, 401);

    const bRes = await request('GET', '/api/bookings/CV-7F3K9D');
    assert.equal(bRes.status, 401);
  });

  test('Card validation rejects invalid/unsupported cards, and declined card preserves reservation', async () => {
    const resCreate = await request('POST', '/api/reservations', {
      cookie: userACookie,
      body: { showtimeId: testShowtimeId, seatIds: [standardSeatId, premiumSeatId] },
    });
    assert.equal(resCreate.status, 201);
    const reservationId = resCreate.body.reservationId;

    // Checkout summary returns mixed-category total (1000 + 1500 = 2500)
    const chk = await request('GET', `/api/checkout/${testShowtimeId}`, { cookie: userACookie });
    assert.equal(chk.status, 200);
    assert.equal(chk.body.reservation.totalAmount, 2500);

    // Unsupported card number -> 400
    const badCard = await request('POST', '/api/payments/simulate', {
      cookie: userACookie,
      body: {
        reservationId,
        paymentMethod: 'card',
        idempotencyKey: 'bad-card-1',
        paymentDetails: {
          cardholderName: 'Test User',
          cardNumber: '4111111111111111',
          expiry: '12/28',
          cvv: '123',
        },
      },
    });
    assert.equal(badCard.status, 400);

    // Declined card -> 402, preserves reservation, logs failed payment without sensitive fields
    const declined = await request('POST', '/api/payments/simulate', {
      cookie: userACookie,
      body: {
        reservationId,
        paymentMethod: 'card',
        idempotencyKey: 'declined-card-1',
        paymentDetails: {
          cardholderName: 'Test User',
          cardNumber: '4000000000000002',
          expiry: '12/28',
          cvv: '123',
        },
      },
    });
    assert.equal(declined.status, 402);
    assert.ok(declined.body.message.includes('still reserved'));

    // Reservation must still be active
    const chkAfter = await request('GET', `/api/checkout/${testShowtimeId}`, { cookie: userACookie });
    assert.equal(chkAfter.status, 200);
    assert.equal(chkAfter.body.reservation.status, 'active');

    // No bookings created
    const bCount = await pool.query(`SELECT COUNT(*)::int AS c FROM bookings WHERE reservation_id = $1`, [reservationId]);
    assert.equal(bCount.rows[0].c, 0);

    // Cleanup
    await request('DELETE', `/api/reservations/${reservationId}`, { cookie: userACookie });
  });

  test('Successful card payment confirms booking, ignores tampered price, prevents duplicates & persists after expiry', async () => {
    const resCreate = await request('POST', '/api/reservations', {
      cookie: userACookie,
      body: { showtimeId: testShowtimeId, seatIds: [standardSeatId, premiumSeatId, vipSeatId] },
    });
    assert.equal(resCreate.status, 201);
    const reservationId = resCreate.body.reservationId;

    // Attempt tampered totalAmount = 1 alongside valid test card
    const payRes = await request('POST', '/api/payments/simulate', {
      cookie: userACookie,
      body: {
        reservationId,
        paymentMethod: 'card',
        idempotencyKey: 'success-card-1',
        amount: 1,
        totalAmount: 1,
        paymentDetails: {
          cardholderName: 'Test User',
          cardNumber: '4242424242424242',
          expiry: '12/28',
          cvv: '123',
        },
      },
    });
    assert.equal(payRes.status, 201);
    assert.equal(payRes.body.success, true);
    const booking = payRes.body.booking;
    assert.match(booking.bookingReference, /^CV-[A-Z0-9]{6}$/);
    // Standard (1000) + Premium (1500) + VIP (2000) = 4500
    assert.equal(booking.totalAmount, 4500);
    assert.equal(booking.seats.length, 3);
    assert.equal(booking.payment.status, 'succeeded');
    assert.equal(booking.payment.method, 'card');

    // Idempotent retry with same key returns 200 and same bookingReference
    const retryRes = await request('POST', '/api/payments/simulate', {
      cookie: userACookie,
      body: {
        reservationId,
        paymentMethod: 'card',
        idempotencyKey: 'success-card-1',
        paymentDetails: {
          cardholderName: 'Test User',
          cardNumber: '4242424242424242',
          expiry: '12/28',
          cvv: '123',
        },
      },
    });
    assert.equal(retryRes.status, 200);
    assert.equal(retryRes.body.idempotent, true);
    assert.equal(retryRes.body.booking.bookingReference, booking.bookingReference);

    // Different idempotencyKey for already-confirmed reservation also does not create duplicate
    const secondKeyRes = await request('POST', '/api/payments/simulate', {
      cookie: userACookie,
      body: {
        reservationId,
        paymentMethod: 'card',
        idempotencyKey: 'success-card-2',
        paymentDetails: {
          cardholderName: 'Test User',
          cardNumber: '4242424242424242',
          expiry: '12/28',
          cvv: '123',
        },
      },
    });
    assert.equal(secondKeyRes.status, 200);
    assert.equal(secondKeyRes.body.booking.bookingReference, booking.bookingReference);

    const bCount = await pool.query(`SELECT COUNT(*)::int AS c FROM bookings WHERE reservation_id = $1`, [reservationId]);
    assert.equal(bCount.rows[0].c, 1);

    // Even after backdating reservation expires_at, confirmed seats remain permanently booked!
    await pool.query(
      `UPDATE seat_reservations SET expires_at = NOW() - INTERVAL '10 minutes' WHERE id = $1`,
      [reservationId]
    );

    const seatsRes = await request('GET', `/api/showtimes/${testShowtimeId}/seats`, { cookie: userBCookie });
    assert.equal(seatsRes.status, 200);
    const bookedStd = seatsRes.body.seats.find((s) => s.id === standardSeatId);
    assert.equal(bookedStd.status, 'booked');

    // User B cannot reserve confirmed seat -> 409
    const resB = await request('POST', '/api/reservations', {
      cookie: userBCookie,
      body: { showtimeId: testShowtimeId, seatIds: [standardSeatId] },
    });
    assert.equal(resB.status, 409);

    // Booking retrieval: owner 200, other user 403, invalid 400, missing 404
    const getOwn = await request('GET', `/api/bookings/${booking.bookingReference}`, { cookie: userACookie });
    assert.equal(getOwn.status, 200);
    assert.equal(getOwn.body.booking.bookingReference, booking.bookingReference);

    const getOther = await request('GET', `/api/bookings/${booking.bookingReference}`, { cookie: userBCookie });
    assert.equal(getOther.status, 403);

    const getBad = await request('GET', '/api/bookings/INVALID', { cookie: userACookie });
    assert.equal(getBad.status, 400);

    const getMissing = await request('GET', '/api/bookings/CV-ZZZZZZ', { cookie: userACookie });
    assert.equal(getMissing.status, 404);
  });

  test('JazzCash decline -> retry success, and Easypaisa success', async () => {
    // JazzCash flow
    const res1 = await request('POST', '/api/reservations', {
      cookie: userACookie,
      body: { showtimeId: testShowtimeId, seatIds: [extraSeatIds[0]] },
    });
    assert.equal(res1.status, 201);

    // Invalid verification code -> 400
    const badCode = await request('POST', '/api/payments/simulate', {
      cookie: userACookie,
      body: {
        reservationId: res1.body.reservationId,
        paymentMethod: 'jazzcash',
        idempotencyKey: 'jc-bad-code',
        paymentDetails: { mobileNumber: '03000000001', verificationCode: '999999' },
      },
    });
    assert.equal(badCode.status, 400);

    // Declined wallet -> 402
    const jcDecline = await request('POST', '/api/payments/simulate', {
      cookie: userACookie,
      body: {
        reservationId: res1.body.reservationId,
        paymentMethod: 'jazzcash',
        idempotencyKey: 'jc-fail-1',
        paymentDetails: { mobileNumber: '03000000002', verificationCode: '123456' },
      },
    });
    assert.equal(jcDecline.status, 402);

    // Retry with success mobile -> 201
    const jcOk = await request('POST', '/api/payments/simulate', {
      cookie: userACookie,
      body: {
        reservationId: res1.body.reservationId,
        paymentMethod: 'jazzcash',
        idempotencyKey: 'jc-ok-1',
        paymentDetails: { mobileNumber: '03000000001', verificationCode: '123456' },
      },
    });
    assert.equal(jcOk.status, 201);
    assert.equal(jcOk.body.booking.payment.method, 'jazzcash');

    // Easypaisa flow
    const res2 = await request('POST', '/api/reservations', {
      cookie: userBCookie,
      body: { showtimeId: testShowtimeId, seatIds: [extraSeatIds[1]] },
    });
    assert.equal(res2.status, 201);

    const epOk = await request('POST', '/api/payments/simulate', {
      cookie: userBCookie,
      body: {
        reservationId: res2.body.reservationId,
        paymentMethod: 'easypaisa',
        idempotencyKey: 'ep-ok-1',
        paymentDetails: { mobileNumber: '03000000001', verificationCode: '123456' },
      },
    });
    assert.equal(epOk.status, 201);
    assert.equal(epOk.body.booking.payment.method, 'easypaisa');
  });

  test('Expired reservation rejects payment with 410 and concurrent payment creates only one booking', async () => {
    // 1. Expired reservation -> 410
    const resExp = await request('POST', '/api/reservations', {
      cookie: userACookie,
      body: { showtimeId: testShowtimeId, seatIds: [extraSeatIds[2]] },
    });
    assert.equal(resExp.status, 201);

    await pool.query(
      `UPDATE seat_reservations SET expires_at = NOW() - INTERVAL '5 seconds' WHERE id = $1`,
      [resExp.body.reservationId]
    );

    const expPay = await request('POST', '/api/payments/simulate', {
      cookie: userACookie,
      body: {
        reservationId: resExp.body.reservationId,
        paymentMethod: 'card',
        idempotencyKey: 'exp-pay-1',
        paymentDetails: {
          cardholderName: 'Test User',
          cardNumber: '4242424242424242',
          expiry: '12/28',
          cvv: '123',
        },
      },
    });
    assert.equal(expPay.status, 410);

    // Seat is now released and available for User B
    const resB = await request('POST', '/api/reservations', {
      cookie: userBCookie,
      body: { showtimeId: testShowtimeId, seatIds: [extraSeatIds[2]] },
    });
    assert.equal(resB.status, 201);

    // 2. Concurrent payment submissions on resB -> only 1 booking created
    const [r1, r2] = await Promise.all([
      request('POST', '/api/payments/simulate', {
        cookie: userBCookie,
        body: {
          reservationId: resB.body.reservationId,
          paymentMethod: 'card',
          idempotencyKey: 'conc-key-1',
          paymentDetails: {
            cardholderName: 'Test User',
            cardNumber: '4242424242424242',
            expiry: '12/28',
            cvv: '123',
          },
        },
      }),
      request('POST', '/api/payments/simulate', {
        cookie: userBCookie,
        body: {
          reservationId: resB.body.reservationId,
          paymentMethod: 'card',
          idempotencyKey: 'conc-key-2',
          paymentDetails: {
            cardholderName: 'Test User',
            cardNumber: '4242424242424242',
            expiry: '12/28',
            cvv: '123',
          },
        },
      }),
    ]);

    assert.ok(r1.status === 200 || r1.status === 201);
    assert.ok(r2.status === 200 || r2.status === 201);
    assert.equal(r1.body.booking.bookingReference, r2.body.booking.bookingReference);

    const bCount = await pool.query(
      `SELECT COUNT(*)::int AS c FROM bookings WHERE reservation_id = $1`,
      [resB.body.reservationId]
    );
    assert.equal(bCount.rows[0].c, 1);
  });
});
