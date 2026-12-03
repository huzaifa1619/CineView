process.env.NODE_ENV = 'test';

const { before, after, test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const bcrypt = require('bcrypt');
const request = require('supertest');
const app = require('../src/app');
const { pool } = require('../src/config/db');
const venues = require('../src/services/adminCinemaService');
const schedule = require('../src/services/adminShowtimeService');
const { createAdminMovie } = require('../src/services/adminMovieService');
const { createReservation } = require('../src/services/reservationService');
const { simulatePayment } = require('../src/services/paymentService');
const { cancellationWindow } = require('../src/services/bookingCancellationService');

const userIds = [];
let cinema, movie, hall;
const csrf = (req) => req.set('X-Requested-With', 'XMLHttpRequest');

before(async () => {
  const { rows: [db] } = await pool.query('SELECT current_database() AS name, host(inet_server_addr()) AS host');
  assert.equal(db.name, 'cineview_test');
  assert.ok(['127.0.0.1', '::1'].includes(db.host));
});

after(async () => {
  try {
    if (userIds.length) {
      await pool.query('DELETE FROM payments WHERE user_id = ANY($1::int[])', [userIds]);
      await pool.query('DELETE FROM bookings WHERE user_id = ANY($1::int[])', [userIds]);
    }
    if (cinema) await pool.query('DELETE FROM cinemas WHERE id = $1', [cinema.id]);
    if (movie) await pool.query('DELETE FROM movies WHERE id = $1', [movie.id]);
    if (userIds.length) await pool.query('DELETE FROM users WHERE id = ANY($1::int[])', [userIds]);
  } finally { await pool.end(); }
});

async function account(role) {
  const email = `test-cancellation-${randomUUID()}@example.com`;
  const password = randomUUID();
  const { rows: [row] } = await pool.query(
    "INSERT INTO users (full_name,email,password_hash,role) VALUES ('Cancellation fixture',$1,$2,$3) RETURNING id",
    [email, await bcrypt.hash(password, 4), role]
  );
  userIds.push(row.id);
  const agent = request.agent(app);
  assert.equal((await csrf(agent.post('/api/auth/login')).send({ email, password })).status, 200);
  return { id: row.id, agent };
}

async function purchase(user, screening, seats) {
  const hold = await createReservation(user.id, screening.id, seats);
  const payment = await simulatePayment({
    userId: user.id, reservationId: hold.reservationId, paymentMethod: 'jazzcash', idempotencyKey: randomUUID(),
    paymentDetails: { mobileNumber: '03000000001', verificationCode: '123456' },
  });
  assert.equal(payment.success, true);
  return payment.booking;
}

test('Database cancellation cutoff includes the exact two-hour boundary', async () => {
  const { rows: [rule] } = await pool.query(
    `SELECT ${cancellationWindow('$1::timestamptz', '$2::timestamptz')} AS at_boundary,
            ${cancellationWindow('$1::timestamptz', "($2::timestamptz + INTERVAL '1 microsecond')")} AS after_boundary`,
    ['2026-12-03T18:00:00+05:00', '2026-12-03T16:00:00+05:00']);
  assert.deepEqual(rule, { at_boundary: true, after_boundary: false });
});

test('Owner cancellation releases seats, preserves snapshots and records one period-aware refund', async () => {
  const owner = await account('user');
  const other = await account('user');
  const admin = await account('admin');
  const suffix = randomUUID().slice(0, 8);
  movie = await createAdminMovie({
    title: `Cancellation film ${suffix}`, description: 'An isolated film for cancellation verification.',
    durationMinutes: 90, releaseDate: '2026-12-02',
    posterPath: '/images/movies/dune-part-two-poster.jpg', backdropPath: '/images/movies/dune-part-two-backdrop.jpg',
  });
  cinema = await venues.createCinema({ name: `Cancellation venue ${suffix}`, city: 'Islamabad', address: 'Fixture address' });
  hall = await venues.createHall({ cinemaId: cinema.id, name: 'Cancellation Hall', totalRows: 4, totalCols: 4 });
  const layout = await venues.getHallLayout(hall.id);
  const seats = layout.seats.slice(0, 2).map(({ id }) => id);
  const createScreening = (hours) => schedule.createAdminShowtime({
    movieId: movie.id, hallId: hall.id, screeningFormat: '2D', basePrice: 1000,
    startTime: new Date(Date.now() + hours * 3600000).toISOString(),
  });
  const screening = await createScreening(5);
  const booking = await purchase(owner, screening, seats);
  const endpoint = `/api/bookings/${booking.bookingReference}`;
  const cancel = (agent) => csrf(agent.post(`${endpoint}/cancel`));
  assert.equal((await cancel(request(app))).status, 401);
  assert.equal((await cancel(other.agent)).status, 403);
  assert.equal((await cancel(admin.agent)).status, 403);
  assert.equal((await owner.agent.get(endpoint)).body.booking.cancellation.canCancel, true);
  const digital = await owner.agent.get(`${endpoint}/ticket`);
  assert.equal(digital.status, 200);
  const verification = `/api/tickets/verify/${digital.body.ticket.ticketToken}`;
  const originalPdf = await owner.agent.get(`${endpoint}/ticket/pdf`);
  assert.equal(originalPdf.status, 200);
  assert.equal((await request(app).get(verification)).body.verification.status, 'valid');

  const [{ today, yesterday }] = (await pool.query(`SELECT
    (NOW() AT TIME ZONE 'Asia/Karachi')::date::text AS today,
    ((NOW() AT TIME ZONE 'Asia/Karachi')::date - 1)::text AS yesterday`)).rows;
  await pool.query("UPDATE payments SET created_at = ($2::date + TIME '12:00') AT TIME ZONE 'Asia/Karachi' WHERE booking_id=$1",
    [booking.id, yesterday]);
  const { rows: [{ day: screeningDay }] } = await pool.query(
    "SELECT (start_time AT TIME ZONE 'Asia/Karachi')::date::text AS day FROM showtimes WHERE id=$1", [screening.id]);
  const report = (day) => admin.agent.get('/api/admin/reports').query({ startDate: day, endDate: day, movieId: movie.id });
  assert.equal((await report(screeningDay)).body.kpis.bookedSeats, 2);
  const before = (await admin.agent.get('/api/admin/dashboard')).body;
  const concurrent = await Promise.all([cancel(owner.agent), cancel(owner.agent)]);
  assert.deepEqual(concurrent.map((response) => response.status).sort(), [200, 409]);
  const receipt = concurrent.find((response) => response.status === 200).body.cancellation;
  assert.equal(receipt.refundAmount, booking.totalAmount);
  assert.ok(receipt.cancelledAt);
  const detail = (await owner.agent.get(endpoint)).body.booking;
  assert.equal(detail.status, 'cancelled');
  assert.deepEqual(detail.seats, booking.seats);
  assert.equal(detail.payment.transactionRef, booking.payment.transactionRef);
  assert.equal((await owner.agent.get('/api/bookings')).body.bookings[0].status, 'cancelled');
  assert.equal((await owner.agent.get(`${endpoint}/ticket`)).status, 400);
  assert.equal((await owner.agent.get(`${endpoint}/ticket/pdf`)).status, 400);
  const publicResult = (await request(app).get(verification)).body.verification;
  assert.equal(publicResult.status, 'cancelled');
  assert.match(publicResult.message, /no longer valid/);
  assert.equal(publicResult.refundAmount, undefined);
  assert.equal(publicResult.customerName, undefined);

  const paymentDay = await report(yesterday);
  const refundDay = await report(today);
  for (const result of [paymentDay, refundDay]) assert.equal(result.status, 200);
  assert.deepEqual(
    [paymentDay.body.kpis.grossPayments, paymentDay.body.kpis.simulatedRefunds, paymentDay.body.kpis.totalRevenue],
    [booking.totalAmount, 0, booking.totalAmount]
  );
  assert.deepEqual(
    [refundDay.body.kpis.grossPayments, refundDay.body.kpis.simulatedRefunds, refundDay.body.kpis.totalRevenue],
    [0, booking.totalAmount, -booking.totalAmount]
  );
  assert.deepEqual([refundDay.body.trend[0].revenue, refundDay.body.topMovies[0].revenue],
    [-booking.totalAmount, -booking.totalAmount]);
  assert.equal((await report(screeningDay)).body.kpis.bookedSeats, 0);
  assert.equal(refundDay.body.statusDistribution.cancelled, 1);
  const bookingStats = await admin.agent.get('/api/admin/bookings').query({ movieId: movie.id });
  assert.equal(bookingStats.body.stats.simulated_revenue, 0);
  assert.equal(bookingStats.body.stats.cancelled_count, 1);
  const adminDetail = (await admin.agent.get(`/api/admin/bookings/${booking.bookingReference}`)).body.booking;
  assert.equal(adminDetail.refundAmount, booking.totalAmount);
  assert.equal(adminDetail.seats.length, 2);
  const userHistory = (await admin.agent.get(`/api/admin/users/${owner.id}`)).body.bookings;
  assert.equal(userHistory[0].bookingStatus, 'cancelled');
  assert.equal(userHistory[0].refundAmount, booking.totalAmount);
  const after = (await admin.agent.get('/api/admin/dashboard')).body;
  assert.equal(after.kpis.totalRevenue, before.kpis.totalRevenue - booking.totalAmount);
  const csv = await admin.agent.get('/api/admin/reports/export').query({ startDate: today, endDate: today, movieId: movie.id });
  assert.equal(csv.status, 200);
  assert.match(csv.text, /Gross payments.*Simulated refunds/);
  assert.equal(Number(csv.text.split('\r\n')[1].split(',')[4]), -booking.totalAmount);

  const availability = (await other.agent.get(`/api/showtimes/${screening.id}/seats`)).body;
  assert.equal(availability.seats.find((seat) => seat.id === seats[0]).status, 'available');
  const replacement = await purchase(other, screening, seats);
  assert.deepEqual(replacement.seats.map((seat) => seat.seatId), seats);
  assert.equal((await request(app).get(verification)).body.verification.status, 'cancelled');

  const late = await purchase(owner, await createScreening(1), [seats[0]]);
  const lateEndpoint = `/api/bookings/${late.bookingReference}`;
  const lateResult = await csrf(owner.agent.post(`${lateEndpoint}/cancel`));
  assert.equal(lateResult.status, 409);
  assert.match(lateResult.body.message, /two hours/);
  await pool.query("UPDATE showtimes SET start_time=NOW()-INTERVAL '4 hours', end_time=NOW()-INTERVAL '2 hours' WHERE id=$1",
    [late.showtime.id]);
  const completed = await csrf(owner.agent.post(`${lateEndpoint}/cancel`));
  assert.equal(completed.status, 409);
  assert.match(completed.body.message, /already ended/);
});
