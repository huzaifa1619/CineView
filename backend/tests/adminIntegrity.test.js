process.env.NODE_ENV = 'test';

const { before, after, describe, test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { crc32, deflateSync, inflateSync } = require('node:zlib');
const bcrypt = require('bcrypt');
const request = require('supertest');
const testUploads = fs.mkdtempSync(path.join(os.tmpdir(), 'cineview-admin-tests-'));
process.env.CINEVIEW_UPLOADS_DIR = testUploads;
const { pool } = require('../src/config/db');
const cinemas = require('../src/services/adminCinemaService');
const showtimes = require('../src/services/adminShowtimeService');
const users = require('../src/services/adminUserService');
const { getAdminReports, buildReportsCsv } = require('../src/services/adminReportService');
const { generateAdminReportPdf } = require('../src/services/adminReportPdf');
const tickets = require('../src/services/ticketService');
const screeningFormats = require('../../shared/screeningFormats.json');
const reservations = require('../src/services/reservationService');
const { getCheckoutSummaryByShowtime, simulatePayment } = require('../src/services/paymentService');
const { seedShowtimes, CINEMAS, getPakistanDateString } = require('../src/scripts/seedShowtimes');
const { resolvePosterPath } = require('../src/utils/localArtwork');
const app = require('../src/app');

before(async () => {
  const { rows: [db] } = await pool.query('SELECT current_database() AS name, host(inet_server_addr()) AS host');
  assert.equal(db.name, 'cineview_test');
  assert.ok(['127.0.0.1', '::1'].includes(db.host), 'Use the local test database');
});
after(async () => {
  await pool.end();
  for (const folder of ['movies', 'cinemas']) {
    const directory = path.join(testUploads, folder);
    for (const name of fs.readdirSync(directory)) fs.unlinkSync(path.join(directory, name));
    fs.rmdirSync(directory);
  }
  fs.rmdirSync(testUploads);
});

async function createAccount(t, role = 'user', name = `Phase B ${randomUUID()}`) {
  const email = `${randomUUID()}@example.com`;
  const password = randomUUID();
  const hash = await bcrypt.hash(password, 4);
  const { rows: [user] } = await pool.query(
    'INSERT INTO users (full_name, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id',
    [name, email, hash, role]
  );
  if (t) t.after(() => pool.query('DELETE FROM users WHERE id = $1', [user.id]));
  return { ...user, email, password };
}

const csrf = (req) => req.set('X-Requested-With', 'XMLHttpRequest');

async function signIn(user) {
  const agent = request.agent(app);
  const response = await csrf(agent.post('/api/auth/login')).send({ email: user.email, password: user.password });
  assert.equal(response.status, 200);
  return agent;
}

async function fixture(t) {
  const name = `Phase B ${randomUUID()}`;
  const user = await createAccount(null, 'user', name);
  let movie, cinema;
  t.after(async () => {
    await pool.query('DELETE FROM payments WHERE user_id = $1', [user.id]);
    await pool.query('DELETE FROM bookings WHERE user_id = $1', [user.id]);
    if (cinema) await pool.query('DELETE FROM cinemas WHERE id = $1', [cinema.id]);
    if (movie) await pool.query('DELETE FROM movies WHERE id = $1', [movie.id]);
    await pool.query('DELETE FROM users WHERE id = $1', [user.id]);
  });
  ({ rows: [movie] } = await pool.query(
    "INSERT INTO movies (title, slug, description, duration_minutes, release_date, age_rating, poster_path, backdrop_path) VALUES ($1,$2,'An isolated fixture movie',90,CURRENT_DATE,'PG','/poster.jpg','/backdrop.jpg') RETURNING id",
    [name, randomUUID()]
  ));
  cinema = await cinemas.createCinema({ name, city: 'Islamabad', address: 'Test venue' });
  const hall = await cinemas.createHall({ cinemaId: cinema.id, name, totalRows: 4, totalCols: 4, supportedFormats: ['2D', '3D'] });
  const layout = await cinemas.getHallLayout(hall.id);
  const start = Date.now() + 86400000;
  const schedule = (minutes = 0) => ({
    movieId: movie.id, hallId: hall.id, startTime: new Date(start + minutes * 60000).toISOString(),
    screeningFormat: '3D', basePrice: 1000,
  });
  return { user, cinema, hall, layout, schedule };
}

const conflict = (error) => error.statusCode === 409;

test('Layout rebuild accepts explicit aisles, including an empty selection', async (t) => {
  const { hall } = await fixture(t);
  const rebuild = (aisleCols) => cinemas.updateHallLayout(hall.id, { regenerateGrid: true, totalRows: 5, totalCols: 6, aisleCols });
  const noAisles = await rebuild([]);
  assert.equal(noAisles.seats.length, 30);
  assert.equal(noAisles.seats.filter((seat) => seat.isAisle).length, 0);
  assert.equal((await rebuild([1])).seats.filter((seat) => seat.isAisle).length, 5);
  await assert.rejects(rebuild([6]), { statusCode: 400 });
  assert.equal((await cinemas.getHallLayout(hall.id)).seats.filter((seat) => seat.isAisle).length, 5);
});
const checkout = (user, hold, approved = true) => simulatePayment({
  userId: user.id, reservationId: hold.reservationId, paymentMethod: 'jazzcash', idempotencyKey: randomUUID(),
  paymentDetails: { mobileNumber: approved ? '03000000001' : '03000000002', verificationCode: '123456' },
});

function pdfText(pdf) {
  const contents = [];
  for (const [, stream] of pdf.toString('latin1').matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) {
    let decoded;
    try { decoded = inflateSync(Buffer.from(stream, 'latin1')).toString('latin1'); }
    catch { continue; }
    for (const [, words] of decoded.matchAll(/\[([^\]]+)\]\s*TJ/g)) {
      contents.push([...words.matchAll(/<([\da-f]+)>/gi)].map(([, hex]) => Buffer.from(hex, 'hex').toString('latin1')).join(''));
    }
  }
  return contents;
}

test('Six hall formats preserve pricing, booked format snapshots, and customer and report output', async (t) => {
  const { user, cinema, hall, layout, schedule } = await fixture(t);
  const plainHall = await cinemas.createHall({ cinemaId: cinema.id, name: 'Plain hall', hallType: 'IMAX', totalRows: 4, totalCols: 4 });
  assert.deepEqual(plainHall.supportedFormats, ['2D']);
  await pool.query("UPDATE cinema_halls SET supported_formats=ARRAY['IMAX','2D'] WHERE id=$1", [plainHall.id]);
  const legacyStart = schedule().startTime;
  const { rows: [legacy] } = await pool.query(
    "INSERT INTO showtimes (movie_id,hall_id,start_time,end_time,base_price,screening_format) VALUES ($1,$2,$3,$3::timestamptz + interval '90 minutes',1000,'IMAX') RETURNING id",
    [schedule().movieId, plainHall.id, legacyStart]
  );
  await assert.rejects(cinemas.updateHall(plainHall.id, { supportedFormats: ['2D'] }), { statusCode: 409 });
  assert.equal((await showtimes.updateAdminShowtime(legacy.id, { basePrice: 1000 })).screeningFormat, 'IMAX');
  await assert.rejects(showtimes.createAdminShowtime({ ...schedule(120), hallId: plainHall.id, screeningFormat: 'IMAX' }), { statusCode: 400 });
  await showtimes.cancelAdminShowtime(legacy.id);
  await cinemas.updateHall(plainHall.id, { supportedFormats: ['2D'] });
  assert.equal((await pool.query('SELECT screening_format FROM showtimes WHERE id=$1', [legacy.id])).rows[0].screening_format, 'IMAX');
  await assert.rejects(cinemas.updateHall(hall.id, { supportedFormats: [] }), { statusCode: 400 });
  await assert.rejects(cinemas.updateHall(hall.id, { supportedFormats: ['VIP'] }), { statusCode: 400 });
  await assert.rejects(showtimes.createAdminShowtime({ ...schedule(), hallId: plainHall.id, screeningFormat: 'IMAX 3D' }), { statusCode: 400 });
  await cinemas.updateHall(hall.id, { supportedFormats: screeningFormats });
  const seat = layout.seats.find((entry) => entry.isActive && !entry.isAisle);
  for (const [index, format] of screeningFormats.entries()) {
    const slot = schedule(index * 120);
    const screening = await showtimes.createAdminShowtime({ ...slot, screeningFormat: format.toLowerCase() });
    assert.equal(screening.screeningFormat, format);
    await assert.rejects(showtimes.createAdminShowtime({ ...slot, screeningFormat: '2D' }), { statusCode: 409 });
    await assert.rejects(cinemas.updateHall(hall.id, { supportedFormats: screeningFormats.filter((choice) => choice !== format) }),
      { statusCode: 409 });
    const hold = await reservations.createReservation(user.id, screening.id, [seat.id]);
    const active = await getCheckoutSummaryByShowtime(screening.id, user.id);
    assert.equal(active.showtime.screeningFormat, format);
    assert.equal(active.totalAmount, 1000);
    const { booking } = await checkout(user, hold);
    const previous = await reservations.getReservation(hold.reservationId, user.id);
    assert.equal(previous.bookingReference, booking.bookingReference);
    assert.equal((await checkout(user, hold)).booking.bookingReference, booking.bookingReference);
    assert.equal(booking.showtime.screeningFormat, format);
    const ticket = await tickets.getTicketByReference(booking.bookingReference, user.id);
    assert.equal(ticket.showtime.screeningFormat, format);
    const token = new URL(ticket.verificationUrl).pathname.split('/').at(-1);
    assert.equal((await tickets.verifyTicketByToken(token)).screeningFormat, format);
    await assert.rejects(showtimes.updateAdminShowtime(screening.id, { screeningFormat: '2D' }), { statusCode: 409 });
    if (format === '4DX 3D') {
      assert.ok(pdfText(await tickets.generateTicketPdfBuffer(booking.bookingReference, user.id)).includes(format));
      // The historical snapshot must not depend on a later correction to the live schedule.
      await pool.query('UPDATE showtimes SET screening_format=$2 WHERE id=$1', [screening.id, '2D']);
      assert.equal((await tickets.getTicketByReference(booking.bookingReference, user.id)).showtime.screeningFormat, format);
    }
  }
  const report = await getAdminReports({ cinemaId: cinema.id }, { includePdfDetails: true });
  assert.deepEqual(report.screeningFormats, [...screeningFormats].sort().map((format) => ({ format, count: 1 })));
  const csv = buildReportsCsv(report);
  const reportText = pdfText(await generateAdminReportPdf(report, 'Test Administrator'));
  for (const format of screeningFormats) {
    assert.ok(csv.includes('Screening Format,' + format + ','));
    assert.ok(reportText.includes(format));
  }
});

test('Concurrent scheduling enforces a 20-minute turnaround and ignores overrides', async (t) => {
  const { schedule } = await fixture(t);
  const results = await Promise.allSettled([
    showtimes.createAdminShowtime(schedule()),
    showtimes.createAdminShowtime({ ...schedule(100), turnaroundMinutes: 0 }),
  ]);
  assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
  assert.equal(results.find((result) => result.status === 'rejected').reason.statusCode, 409);
  const { value } = results.find((result) => result.status === 'fulfilled');
  assert.ok(value.id);
  assert.equal(value.screeningFormat, '3D');
  assert.equal((await showtimes.updateAdminShowtime(value.id, { basePrice: 1100 })).id, value.id);
});

test('Showtime search and chronological sorting preserve stored category prices', async (t) => {
  const { cinema, schedule } = await fixture(t);
  const early = await showtimes.createAdminShowtime(schedule());
  const late = await showtimes.createAdminShowtime({ ...schedule(120), basePrice: 1250 });
  const filter = { q: cinema.name, cinemaId: cinema.id, sort: 'earliest', limit: 1 };
  const first = await showtimes.listAdminShowtimes(filter);
  const second = await showtimes.listAdminShowtimes({ ...filter, page: 2 });
  assert.equal(first.total, 2);
  assert.equal(first.showtimes[0].id, early.id);
  assert.equal(second.showtimes[0].id, late.id);
  assert.equal(second.showtimes[0].categoryPrices.find((price) => price.slug === 'standard').price, 1250);
  assert.equal((await showtimes.listAdminShowtimes({ q: 'unmatched-' + randomUUID() })).total, 0);
});

test('User list and CSV use the same requested sort', async (t) => {
  const prefix = `Sort ${randomUUID()}`;
  const zulu = await createAccount(t, 'user', `${prefix} Zulu`);
  const alpha = await createAccount(t, 'user', `${prefix} Alpha`);
  const filters = { q: prefix, sort: 'name' };
  assert.deepEqual((await users.listAdminUsers(filters)).users.map((user) => user.id), [alpha.id, zulu.id]);
  const csv = (await users.exportUsersCsv(filters)).split('\r\n');
  assert.match(csv[1], /Alpha/);
  assert.match(csv[2], /Zulu/);
  assert.equal((await users.getAdminUserDetail(alpha.id)).user.totalBookings, 0);
});

test('Showtime edits protect active holds and cancellation releases them atomically', async (t) => {
  const { user, schedule, layout } = await fixture(t);
  const screening = await showtimes.createAdminShowtime(schedule());
  const hold = await reservations.createReservation(user.id, screening.id, [layout.seats[0].id]);
  await assert.rejects(showtimes.updateAdminShowtime(screening.id, schedule(120)), conflict);
  await showtimes.cancelAdminShowtime(screening.id);
  const { rows: [state] } = await pool.query(
    'SELECT s.is_active, r.status, (SELECT COUNT(*)::int FROM reservation_seats WHERE reservation_id = r.id) AS seats ' +
    'FROM showtimes s JOIN seat_reservations r ON r.showtime_id = s.id WHERE r.id = $1', [hold.reservationId]
  );
  assert.deepEqual(state, { is_active: false, status: 'cancelled', seats: 0 });
  await assert.rejects(getCheckoutSummaryByShowtime(screening.id, user.id), { statusCode: 410 });
  await assert.rejects(checkout(user, hold), { statusCode: 410 });
});

test('Generation preserves administrator-created and cancelled screenings', async (t) => {
  const { cinema, hall, schedule } = await fixture(t);
  const date = getPakistanDateString(2);
  const screening = await showtimes.createAdminShowtime({ ...schedule(), startTime: `${date}T14:30:00+05:00` });
  const cancelled = await showtimes.createAdminShowtime({ ...schedule(), startTime: `${date}T18:00:00+05:00` });
  await showtimes.cancelAdminShowtime(cancelled.id);
  const client = await pool.connect();
  CINEMAS.push({ ...cinema, halls: [{ name: hall.name, totalRows: 4, totalCols: 4, hallType: 'Standard' }] });
  try {
    await client.query('BEGIN');
    const externalPool = { connect: async () => ({
      query: (sql, params) => ['BEGIN', 'COMMIT', 'ROLLBACK'].includes(sql) ? undefined : client.query(sql, params),
      release() {},
    }) };
    await seedShowtimes(externalPool, { refresh: true });
    const { rows } = await client.query(
      'SELECT id, is_active FROM showtimes WHERE hall_id = $1 AND start_time IN ($2, $3) ORDER BY id',
      [hall.id, screening.startTime, cancelled.startTime]
    );
    assert.deepEqual(rows, [{ id: screening.id, is_active: true }, { id: cancelled.id, is_active: false }]);
  } finally {
    CINEMAS.pop();
    await client.query('ROLLBACK');
    client.release();
  }
});

test('Cancellation and payment cannot both win, and checkout rechecks venue availability', async (t) => {
  const { user, cinema, schedule, layout } = await fixture(t);
  const screening = await showtimes.createAdminShowtime(schedule());
  const hold = await reservations.createReservation(user.id, screening.id, [layout.seats[0].id]);
  const race = await Promise.allSettled([showtimes.cancelAdminShowtime(screening.id), checkout(user, hold)]);
  assert.equal(race.filter((result) => result.status === 'fulfilled').length, 1);
  assert.equal(race[1].status === 'fulfilled' ? race[0].reason.statusCode : race[1].reason.statusCode,
    race[1].status === 'fulfilled' ? 409 : 410);

  const other = await showtimes.createAdminShowtime(schedule(120));
  const otherHold = await reservations.createReservation(user.id, other.id, [layout.seats[0].id]);
  await pool.query('UPDATE cinemas SET is_active = FALSE WHERE id = $1', [cinema.id]);
  await assert.rejects(checkout(user, otherHold), { statusCode: 400 });
});

test('Concurrent seat changes and holds cannot both succeed, and held prices become booking snapshots', async (t) => {
  const { user, cinema, hall, schedule, layout } = await fixture(t);
  await pool.query(
    `UPDATE hall_category_prices SET price = 1800, updated_at =
      (SELECT applied_at FROM schema_migrations WHERE filename = '008_module7_admin_extensions.sql') WHERE hall_id = $1`,
    [hall.id]
  );
  const effective = await cinemas.getHallLayout(hall.id);
  assert.deepEqual(effective.categoryPrices.map(({ price }) => price), [1000, 1500, 2000]);
  const screening = await showtimes.createAdminShowtime(schedule());
  const seat = layout.seats[0];
  const results = await Promise.allSettled([
    reservations.createReservation(user.id, screening.id, [seat.id]),
    cinemas.updateHallLayout(hall.id, { seats: [{ id: seat.id, isActive: false }] }),
  ]);
  assert.equal(results.filter((result) => result.status === 'fulfilled').length, 1);
  let hold = results[0].value;
  if (!hold) {
    await cinemas.updateHallLayout(hall.id, { seats: [{ id: seat.id, isActive: true }] });
    hold = await reservations.createReservation(user.id, screening.id, [seat.id]);
  }
  await assert.rejects(cinemas.updateHallLayout(hall.id, { regenerateGrid: true }), conflict);
  await assert.rejects(cinemas.deleteOrDeactivateCinema(cinema.id), conflict);
  await cinemas.updateHallLayout(hall.id, { categoryPrices: [{ categoryId: seat.categoryId, price: 3000 }] });
  assert.equal((await cinemas.getHallLayout(hall.id)).categoryPrices.find((category) => category.categoryId === seat.categoryId).price, 3000);
  const paid = await checkout(user, hold);
  assert.equal(paid.booking.totalAmount, hold.totalAmount);
  assert.equal(paid.booking.showtime.screeningFormat, '3D');
  assert.equal(paid.booking.seats[0].price, hold.totalAmount);
  await assert.rejects(showtimes.cancelAdminShowtime(screening.id), conflict);
  await assert.rejects(cinemas.updateHallLayout(hall.id, { regenerateGrid: true }), conflict);
  await assert.rejects(cinemas.updateHall(hall.id, { name: 'Renamed' }), conflict);
  await assert.rejects(cinemas.updateCinema(cinema.id, { isActive: false }), conflict);
});

test('Admin APIs and user export reject guests and customers', async (t) => {
  const customer = await signIn(await createAccount(t));
  assert.equal((await request(app).get('/api/admin/users/export')).status, 401);
  assert.equal((await customer.get('/api/admin/users/export')).status, 403);
  assert.equal((await customer.get('/api/admin/dashboard')).status, 403);
});

test('Two administrators cannot concurrently deactivate each other and deactivated sessions lose access', async (t) => {
  const first = await createAccount(t, 'admin');
  const second = await createAccount(t, 'admin');
  const a = await signIn(first);
  const b = await signIn(second);
  assert.equal((await csrf(a.patch(`/api/admin/users/${first.id}/status`)).send({ isActive: false })).status, 400);
  const results = await Promise.all([
    csrf(a.patch(`/api/admin/users/${second.id}/status`)).send({ isActive: false }),
    csrf(b.patch(`/api/admin/users/${first.id}/status`)).send({ isActive: false }),
  ]);
  assert.equal(results.filter((response) => response.status === 200).length, 1);
  assert.ok(results.some((response) => [401, 403].includes(response.status)));
  const [blockedAccount, blockedSession] = results[0].status === 200 ? [second, b] : [first, a];
  assert.equal((await blockedSession.get('/api/auth/me')).status, 401);
  assert.equal((await blockedSession.get('/api/admin/dashboard')).status, 401);
  assert.equal((await csrf(request(app).post('/api/auth/login')).send({
    email: blockedAccount.email, password: blockedAccount.password,
  })).status, 403);
});

test('Ticket and PDF authorize the owner and administrators only', async (t) => {
  const { user, schedule, layout } = await fixture(t);
  const screening = await showtimes.createAdminShowtime(schedule());
  const hold = await reservations.createReservation(user.id, screening.id, [layout.seats[0].id]);
  const { booking } = await checkout(user, hold);
  const owner = await signIn(user);
  const admin = await signIn(await createAccount(t, 'admin'));
  const other = await signIn(await createAccount(t));
  for (const suffix of ['', '/pdf']) {
    const url = `/api/bookings/${booking.bookingReference}/ticket${suffix}`;
    assert.equal((await request(app).get(url)).status, 401);
    assert.equal((await other.get(url)).status, 403);
    assert.equal((await owner.get(url)).status, 200);
    const response = await admin.get(url);
    assert.equal(response.status, 200);
    if (!suffix) assert.equal(response.body.ticket.showtime.screeningFormat, '3D');
  }
});

function pngFixture() {
  function chunk(type, data) {
    const bytes = Buffer.concat([Buffer.from(type), data]);
    const size = Buffer.alloc(4);
    const checksum = Buffer.alloc(4);
    size.writeUInt32BE(data.length);
    checksum.writeUInt32BE(crc32(bytes));
    return Buffer.concat([size, bytes, checksum]);
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(1);
  header.writeUInt32BE(1, 4);
  header[8] = 8;
  header[9] = 6;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', header),
    chunk('IDAT', deflateSync(Buffer.alloc(5))), chunk('IEND', Buffer.alloc(0)),
  ]);
}

test('Artwork validates file content, cleans failed writes and preserves replaced assets', async (t) => {
  const admin = await signIn(await createAccount(t, 'admin'));
  const title = `Artwork ${randomUUID()}`;
  const movie = { title, description: 'An isolated artwork test.', durationMinutes: 90 };
  const folder = path.join(testUploads, 'movies');
  const empty = () => assert.equal(fs.readdirSync(folder).length, 0);
  assert.equal((await csrf(admin.post('/api/admin/movies')).send(movie)).status, 400);
  assert.equal((await csrf(admin.post('/api/admin/movies')).send({ ...movie, releaseDate: '2026-02-30' })).status, 400);
  assert.equal((await csrf(admin.post('/api/admin/movies')).attach('poster', Buffer.from('text'), 'art.png')).status, 400);
  empty();

  const png = pngFixture();
  const valid = () => csrf(admin.post('/api/admin/movies'))
    .field('title', title).field('description', movie.description).field('durationMinutes', '90')
    .field('releaseDate', '2026-12-02').attach('poster', png, 'poster.png').attach('backdrop', png, 'backdrop.png');
  assert.equal((await valid().field('genreIds', '[2147483647]')).status, 400);
  empty();
  const created = await valid().attach('titleLogo', png, 'title.png');
  assert.equal(created.status, 201);
  const saved = created.body.movie;
  t.after(() => pool.query('DELETE FROM movies WHERE id = $1', [saved.id]));
  assert.equal((await request(app).get(saved.posterPath)).status, 200);
  assert.ok(resolvePosterPath(saved.posterPath));
  const sibling = path.join(testUploads, 'movies-sibling.png');
  fs.writeFileSync(sibling, png);
  t.after(() => fs.unlinkSync(sibling));
  assert.equal(resolvePosterPath('/uploads/../' + path.basename(testUploads) + '-sibling/file.png'), null);
  assert.equal(resolvePosterPath('/uploads/../' + path.basename(testUploads) + '/movies-sibling.png'), null);
  assert.equal(resolvePosterPath('/images/../../backend/package.json'), null);
  const updated = await csrf(admin.put(`/api/admin/movies/${saved.id}`)).field('clearTitleLogo', 'true');
  assert.equal(updated.status, 200);
  assert.equal(updated.body.movie.titleLogoPath, null);
  assert.equal((await request(app).get(saved.titleLogoPath)).status, 200);
});

describe('Administrator movie updates', () => {
  let account, admin;
  before(async () => {
    account = await createAccount(null, 'admin');
    admin = await signIn(account);
  });
  after(async () => {
    if (account) await pool.query('DELETE FROM users WHERE id = $1', [account.id]);
  });

  test('Admin multipart movie edit retains both artwork paths when no replacements are uploaded', async (t) => {
    const artwork = {
      posterPath: '/images/movies/dune-part-two-poster.jpg',
      backdropPath: '/images/movies/dune-part-two-backdrop.jpg',
    };
    const created = await csrf(admin.post('/api/admin/movies')).send({
      title: `Movie edit fixture ${randomUUID()}`,
      description: 'Original movie edit fixture synopsis.',
      durationMinutes: 90,
      releaseDate: '2026-12-02',
      status: 'now_showing',
      ...artwork,
    });
    assert.equal(created.status, 201);
    const { id } = created.body.movie;
    t.after(() => pool.query('DELETE FROM movies WHERE id = $1', [id]));

    const description = 'Updated synopsis with both existing artworks retained.';
    const updated = await csrf(admin.put(`/api/admin/movies/${id}`))
      .field('description', description)
      .field('durationMinutes', '102')
      .field('status', 'coming_soon')
      .field('isFeatured', 'true')
      .field('featuredOrder', '2')
      .field('posterPath', artwork.posterPath)
      .field('backdropPath', artwork.backdropPath);
    assert.equal(updated.status, 200);

    const publicDetail = await request(app).get(`/api/movies/${id}`);
    assert.equal(publicDetail.status, 200);
    for (const [field, value] of Object.entries({
      description, durationMinutes: 102, status: 'coming_soon', isFeatured: true, featuredOrder: 2, ...artwork,
    })) {
      assert.equal(updated.body.movie[field], value, field);
      assert.equal(publicDetail.body.movie[field], value, field);
    }
  });

  test('Backdrop positions default to center, validate both axes and persist per movie', async (t) => {
    const movie = {
      description: 'Independent backdrop positioning test fixture.',
      durationMinutes: 90,
      releaseDate: '2026-12-02',
      posterPath: '/images/movies/dune-part-two-poster.jpg',
      backdropPath: '/images/movies/dune-part-two-backdrop.jpg',
    };
    const create = (fields) => csrf(admin.post('/api/admin/movies')).send({
      ...movie, title: `Backdrop position ${randomUUID()}`, ...fields,
    });
    assert.equal((await create({ backdropPositionY: 101 })).status, 400);
    const centered = await create({});
    assert.equal(centered.status, 201);
    const first = centered.body.movie;
    t.after(() => pool.query('DELETE FROM movies WHERE id = $1', [first.id]));
    const customized = await create({ backdropPositionX: 75, backdropPositionY: 15, isFeatured: true, featuredOrder: 1 });
    assert.equal(customized.status, 201);
    const second = customized.body.movie;
    t.after(() => pool.query('DELETE FROM movies WHERE id = $1', [second.id]));
    const position = (entry) => [entry.backdropPositionX, entry.backdropPositionY];
    assert.deepEqual(position(first), [50, 50]);
    assert.deepEqual(position(second), [75, 15]);

    const update = () => csrf(admin.put(`/api/admin/movies/${second.id}`));
    for (const fields of [
      { backdropPositionX: -1 }, { backdropPositionY: 101 }, { backdropPositionX: 15.5 },
      { backdropPositionY: null }, { backdropPositionX: true }, { backdropPositionY: '' },
    ]) {
      assert.equal((await update().send(fields)).status, 400);
    }
    const changed = await update().field('backdropPositionY', '0');
    assert.equal(changed.status, 200);
    assert.deepEqual(position(changed.body.movie), [75, 0]);
    const metadata = await update().send({ description: 'New synopsis with the position preserved.' });
    assert.equal(metadata.status, 200);
    assert.deepEqual(position(metadata.body.movie), [75, 0]);

    const publicApi = request(app);
    assert.deepEqual(position((await publicApi.get(`/api/movies/${first.id}`)).body.movie), [50, 50]);
    assert.deepEqual(position((await publicApi.get(`/api/movies/${second.id}`)).body.movie), [75, 0]);
    const featured = (await publicApi.get('/api/movies/featured')).body.movies.find((entry) => entry.id === second.id);
    assert.deepEqual(position(featured), [75, 0]);
  });

  test('Admin movie API rejects invalid trailer URLs and preserves a valid share URL', async (t) => {
    const fields = {
      title: `Trailer validation ${randomUUID()}`,
      description: 'An isolated movie for validation of YouTube trailer URLs.',
      durationMinutes: 120,
      releaseDate: '2026-12-02',
      posterPath: '/images/movies/dune-part-two-poster.jpg',
      backdropPath: '/images/movies/dune-part-two-backdrop.jpg',
    };
    const create = (trailerUrl) => csrf(admin.post('/api/admin/movies')).send({ ...fields, trailerUrl });
    assert.equal((await create('https://example.com/watch?v=Wb8Tq_HD4E8')).status, 400);
    const validUrl = 'https://youtu.be/Wb8Tq_HD4E8?si=example&t=12s';
    const created = await create(validUrl);
    assert.equal(created.status, 201);
    const { id } = created.body.movie;
    t.after(() => pool.query('DELETE FROM movies WHERE id = $1', [id]));
    const update = () => csrf(admin.put(`/api/admin/movies/${id}`));
    assert.equal((await update().field('trailerUrl', 'https://www.youtube.com/watch?v=bad')).status, 400);
    assert.equal((await request(app).get(`/api/movies/${id}`)).body.movie.trailerUrl, validUrl);
    assert.equal((await update().field('trailerUrl', '')).body.movie.trailerUrl, null);
  });
});

test('Booking counts, report metrics and CSV exports use the same filters in Pakistan time', async (t) => {
  const target = await fixture(t);
  const unrelated = await fixture(t);
  const admin = await signIn(await createAccount(t, 'admin'));
  const formula = await createAccount(t, 'user', '  =1+1');

  let total, reference;
  for (const venue of [target, unrelated]) {
    const screening = await showtimes.createAdminShowtime(venue.schedule());
    const hold = await reservations.createReservation(venue.user.id, screening.id, [venue.layout.seats[0].id]);
    assert.equal((await checkout(venue.user, hold, false)).success, false);
    const paid = await checkout(venue.user, hold);
    if (venue === target) {
      total = paid.booking.totalAmount;
      reference = paid.booking.bookingReference;
      await reservations.createReservation(venue.user.id, screening.id, [venue.layout.seats[1].id]);
      const next = (await pool.query("SELECT ((NOW() AT TIME ZONE 'Asia/Karachi')::date + 1)::text AS date")).rows[0].date;
      // 19:30 UTC falls on the next reporting day in Pakistan.
      await pool.query('UPDATE payments SET created_at = ($2::date - 1)::timestamp AT TIME ZONE \'UTC\' + INTERVAL \'19 hours 30 minutes\' WHERE user_id = $1', [venue.user.id, next]);
      await pool.query('UPDATE bookings SET created_at = ($2::date - 1)::timestamp AT TIME ZONE \'UTC\' + INTERVAL \'19 hours 30 minutes\' WHERE user_id = $1', [venue.user.id, next]);
    }
  }

  const { rows: [{ date }] } = await pool.query("SELECT ((NOW() AT TIME ZONE 'Asia/Karachi')::date + 1)::text AS date");
  const query = { startDate: date, endDate: date, cinemaId: target.cinema.id, movieId: target.schedule().movieId };
  const reports = await admin.get('/api/admin/reports').query(query);
  assert.equal(reports.status, 200);
  assert.equal(reports.body.kpis.totalRevenue, total);
  assert.equal(reports.body.kpis.averageBookingValue, total);
  assert.equal(reports.body.kpis.totalBookings, 1);
  assert.equal(reports.body.kpis.ticketsSold, 1);
  assert.equal(reports.body.kpis.showtimes, 1);
  assert.equal(reports.body.kpis.bookedSeats, 1);
  const hallReport = reports.body.hallOccupancy[0];
  assert.equal(hallReport.bookedSeats, 1);
  const expectedOccupancy = Math.round(1000 / hallReport.totalSeats) / 10;
  assert.equal(hallReport.occupancy, expectedOccupancy);
  assert.equal(reports.body.kpis.avgOccupancy, expectedOccupancy);
  assert.equal(reports.body.statusDistribution.failedPayments, 1);
  assert.deepEqual(reports.body.paymentDistribution, { succeeded: 1, failed: 1 });
  assert.equal(reports.body.trend[0].revenue, total);
  assert.equal(reports.body.trend[0].tickets, 1);
  assert.equal(reports.body.topMovies[0].revenue, total);
  assert.equal(reports.body.topCinemas[0].revenue, total);
  assert.equal(reports.body.recentBookings, undefined);
  const pdfData = await getAdminReports(query, { includePdfDetails: true });
  assert.deepEqual(pdfData.screeningFormats, [{ format: '3D', count: 1 }]);
  assert.deepEqual(pdfData.recentBookings, [{
    reference,
    movie: pdfData.topMovies[0].title,
    cinema: target.cinema.name,
    seats: [target.layout.seats[0].rowLabel + target.layout.seats[0].seatNumber],
    amount: total.toFixed(2),
    status: 'confirmed',
  }]);
  const emptyData = await getAdminReports({ ...query, cinemaId: unrelated.cinema.id }, { includePdfDetails: true });
  assert.deepEqual(emptyData.screeningFormats, []);
  assert.deepEqual(emptyData.recentBookings, []);
  const mismatched = await admin.get('/api/admin/reports').query({ ...query, cinemaId: unrelated.cinema.id });
  assert.equal(mismatched.status, 200);
  assert.equal(mismatched.body.kpis.totalBookings, 0);
  assert.equal(mismatched.body.statusDistribution.failedPayments, 0);
  assert.equal(mismatched.body.kpis.avgOccupancy, 0);
  assert.equal(mismatched.body.kpis.averageBookingValue, null);
  assert.equal(mismatched.body.kpis.revenueGrowth, null);
  const csv = await admin.get('/api/admin/reports/export').query(query);
  assert.equal(csv.status, 200);
  assert.match(csv.text.split('\r\n')[1], new RegExp(',1,' + total + ','));
  assert.match(csv.text.split('\r\n')[2], new RegExp(',1,' + total + ','));
  assert.match(csv.text.split('\r\n')[3], new RegExp(',1,' + total + ','));
  assert.match(csv.headers['content-disposition'], new RegExp(`cineview-report-${date}_to_${date}\\.csv`));
  assert.ok(csv.text.includes('Payment Status,Failed,'));

  const pdfRoute = '/api/admin/reports/export/pdf';
  const customer = request.agent(app);
  const registration = await csrf(customer.post('/api/auth/register')).send({
    fullName: 'Report Export Customer',
    email: `${randomUUID()}@example.com`,
    password: 'Report-Test-123!',
    confirmPassword: 'Report-Test-123!',
  });
  assert.equal(registration.status, 201);
  t.after(() => pool.query('DELETE FROM users WHERE id = $1', [registration.body.user.id]));
  assert.equal((await request(app).get(pdfRoute)).status, 401);
  assert.equal((await customer.get(pdfRoute)).status, 403);
  const pdfBytes = (response, callback) => {
    const chunks = [];
    response.on('data', (chunk) => chunks.push(chunk));
    response.on('end', () => callback(null, Buffer.concat(chunks)));
    response.on('error', callback);
  };
  const pdf = await admin.get(pdfRoute).query(query).buffer(true).parse(pdfBytes);
  assert.equal(pdf.status, 200);
  assert.match(pdf.headers['content-type'], /^application\/pdf/);
  assert.match(pdf.headers['content-disposition'], new RegExp(`cineview-report-${date}_to_${date}\\.pdf`));
  assert.equal(pdf.headers['cache-control'], 'no-store');
  assert.match(pdf.body.subarray(0, 8).toString(), /^%PDF-/);
  const emptyPdf = await admin.get(pdfRoute).query({ ...query, cinemaId: unrelated.cinema.id }).buffer(true).parse(pdfBytes);
  assert.equal(emptyPdf.status, 200);
  assert.match(emptyPdf.body.subarray(0, 8).toString(), /^%PDF-/);

  const market = { cinemaId: target.cinema.id, movieId: target.schedule().movieId };
  const bookings = await admin.get('/api/admin/bookings').query({ ...market, bookingStatus: 'confirmed' });
  assert.equal(bookings.status, 200);
  assert.equal(bookings.body.bookings.length, 1);
  assert.equal(bookings.body.total, 1);
  assert.equal(bookings.body.stats.total_bookings, 1);
  assert.equal(bookings.body.stats.simulated_revenue, total);
  assert.equal(bookings.body.stats.active_reservations, 1);
  const cancelled = await admin.get('/api/admin/bookings').query({ ...market, bookingStatus: 'cancelled' });
  assert.equal(cancelled.status, 200);
  assert.equal(cancelled.body.total, 0);
  assert.equal(cancelled.body.stats.completed_count, 0);
  const userCsv = await admin.get('/api/admin/users/export').query({ q: formula.email });
  assert.equal(userCsv.status, 200);
  assert.ok(userCsv.text.includes("'  =1+1"));

  for (const [endpoint, filters] of [
    ['/api/admin/reports', { endDate: '2026-02-30' }],
    ['/api/admin/reports/export', { startDate: '2026-03-01', endDate: '2026-02-01' }],
    ['/api/admin/reports/export/pdf', { movieId: 'invalid' }],
    ['/api/admin/reports', { movieId: 'wrong' }],
    ['/api/admin/bookings', { endDate: 'tomorrow' }],
    ['/api/admin/showtimes', { date: 'bad-date' }],
  ]) assert.equal((await admin.get(endpoint).query(filters)).status, 400);
  const dashboard = await admin.get('/api/admin/dashboard').query({ range: '365d' });
  assert.equal(dashboard.status, 200);
  assert.equal(dashboard.body.range, '365d');
  assert.equal(dashboard.body.trend.length, 365);
});
