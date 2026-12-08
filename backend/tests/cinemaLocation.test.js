process.env.NODE_ENV = 'test';
process.env.DB_NAME = 'cineview_test';

const { before, after, test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const bcrypt = require('bcrypt');
const request = require('supertest');
const testUploads = fs.mkdtempSync(path.join(os.tmpdir(), 'cineview-location-test-'));
process.env.CINEVIEW_UPLOADS_DIR = testUploads;

const { pool } = require('../src/config/db');
const app = require('../src/app');
const cinemas = require('../src/services/adminCinemaService');
const screenings = require('../src/services/adminShowtimeService');
const reservations = require('../src/services/reservationService');

const csrf = (req) => req.set('X-Requested-With', 'XMLHttpRequest');
const tag = randomUUID();
const venue = { name: `Cinema ${tag}`, city: `City ${tag}`, address: '123 Test Avenue' };
const optional = ({ latitude, longitude, phoneNumber, facilities }) => ({ latitude, longitude, phoneNumber, facilities });
const empty = { latitude: null, longitude: null, phoneNumber: null, facilities: [] };
const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAAC0lEQVR4nGNgAAIAAAUAAXpeqz8AAAAASUVORK5CYII=', 'base64');
const ids = [];
const users = [];
let admin, customer, movieId;

async function account(role) {
  const email = `${randomUUID()}@example.com`;
  const password = randomUUID();
  const { rows: [user] } = await pool.query(
    'INSERT INTO users (full_name, email, password_hash, role) VALUES ($1, $2, $3, $4) RETURNING id',
    ['Location API Test', email, await bcrypt.hash(password, 4), role]
  );
  users.push(user.id);
  const agent = request.agent(app);
  await csrf(agent.post('/api/auth/login')).send({ email, password }).expect(200);
  return { agent, id: user.id };
}

before(async () => {
  const { rows: [target] } = await pool.query('SELECT current_database() AS name, host(inet_server_addr()) AS host');
  assert.equal(target.name, 'cineview_test');
  assert.ok(['127.0.0.1', '::1'].includes(target.host));
  admin = (await account('admin')).agent;
  customer = await account('user');
});

after(async () => {
  try {
    if (users.length) await pool.query('DELETE FROM users WHERE id = ANY($1::int[])', [users]);
    if (ids.length) await pool.query('DELETE FROM cinemas WHERE id = ANY($1::int[])', [ids]);
    if (movieId) await pool.query('DELETE FROM movies WHERE id = $1', [movieId]);
  } finally {
    await pool.end();
    for (const folder of ['movies', 'cinemas']) {
      const directory = path.join(testUploads, folder);
      for (const filename of fs.readdirSync(directory)) fs.unlinkSync(path.join(directory, filename));
      fs.rmdirSync(directory);
    }
    fs.rmdirSync(testUploads);
  }
});

function create(body) {
  return csrf(admin.post('/api/admin/cinemas')).send(body);
}

test('legacy-style insert defaults to missing coordinates, phone and an empty facilities list', async () => {
  const { rows: [legacy] } = await pool.query(
    `INSERT INTO cinemas (name, city, address, image_path) VALUES ($1, $2, $3, '/existing.jpg') RETURNING id`,
    [`Legacy ${tag}`, venue.city, venue.address]
  );
  ids.push(legacy.id);
  const { body: { cinema } } = await request(app).get(`/api/cinemas/${legacy.id}`).expect(200);
  assert.deepEqual(optional(cinema), empty);
  assert.equal(cinema.imagePath, '/existing.jpg');
  for (const [lat, lng] of [[91, 0], [0, -181], [0, null], [null, 1], ['NaN', 0]]) {
    await assert.rejects(pool.query('UPDATE cinemas SET latitude = $1, longitude = $2 WHERE id = $3', [lat, lng, legacy.id]),
      { code: '23514' });
  }
});

test('multipart creation, public filters, partial edits and explicit clears share the existing image', async () => {
  const response = await csrf(admin.post('/api/admin/cinemas')).field(venue)
    .field('latitude', '-90').field('longitude', '180')
    .field('phoneNumber', '+92 (51) 555-0100').field('facilities', '["  Lift ", "Parking", "Lift"]')
    .attach('image', png, 'cinema.png');
  if (response.body.cinema) ids.push(response.body.cinema.id);
  assert.equal(response.status, 201, JSON.stringify(response.body));
  const created = response.body.cinema;
  assert.deepEqual(optional(created), {
    latitude: -90, longitude: 180, phoneNumber: '+92 (51) 555-0100', facilities: ['Lift', 'Parking'],
  });
  assert.match(created.imagePath, /^\/uploads\/cinemas\//);
  await request(app).get(created.imagePath).expect(200);

  const { body: { cinemas: listed } } = await request(app).get('/api/cinemas')
    .query({ city: venue.city.toUpperCase(), q: `CINEMA ${tag.slice(0, 8)}` }).expect(200);
  assert.deepEqual(listed.map(({ id }) => id), [created.id]);
  const details = await customer.agent.get(`/api/cinemas/${created.id}`).expect(200);
  assert.deepEqual(details.body.cinema, listed[0]);
  assert.deepEqual(Object.keys(details.body.cinema).sort(),
    ['id', 'name', 'city', 'address', 'imagePath', 'latitude', 'longitude', 'phoneNumber', 'facilities'].sort());
  await request(app).get('/api/cinemas').query({ location: venue.city, search: 'Legacy' }).expect(200)
    .expect(({ body }) => assert.ok(body.cinemas.length && body.cinemas.every((row) => row.city === venue.city)));
  await request(app).get('/api/cinemas').query({ q: '%' }).expect(200)
    .expect(({ body }) => assert.deepEqual(body.cinemas, []));

  const edit = (body) => csrf(admin.put(`/api/admin/cinemas/${created.id}`)).send(body);
  const { body: { cinema: updated } } = await edit({ latitude: 0 }).expect(200);
  assert.deepEqual(optional(updated), { ...optional(created), latitude: 0 });
  assert.equal(updated.imagePath, created.imagePath);
  await edit({ longitude: null }).expect(400);
  await csrf(admin.put(`/api/admin/cinemas/${created.id}`)).field('facilities', ['Lift', 'Ramp']).expect(200)
    .expect(({ body }) => assert.deepEqual(body.cinema.facilities, ['Lift', 'Ramp']));
  const { body: { cinemas: adminRows } } = await admin.get('/api/admin/cinemas').query({ q: venue.name }).expect(200);
  assert.deepEqual(adminRows[0].facilities, ['Lift', 'Ramp']);
  assert.equal(adminRows[0].phoneNumber, created.phoneNumber);
  const clear = await csrf(admin.put(`/api/admin/cinemas/${created.id}`))
    .field('latitude', '').field('longitude', '').field('phoneNumber', '').field('facilities', '').expect(200);
  assert.deepEqual(optional(clear.body.cinema), empty);
  assert.equal(clear.body.cinema.imagePath, created.imagePath);

  await edit({ isActive: false }).expect(200);
  await request(app).get(`/api/cinemas/${created.id}`).expect(404);
  await request(app).get('/api/cinemas').query({ q: venue.name }).expect(200)
    .expect(({ body }) => assert.deepEqual(body.cinemas, []));
});

test('invalid public inputs and malformed admin metadata are rejected', async () => {
  for (const id of ['0', 'invalid', '1e2', '2147483648']) await request(app).get(`/api/cinemas/${id}`).expect(400);
  await request(app).get('/api/cinemas/2147483647').expect(404);
  await request(app).get('/api/cinemas?q=a&q=b').expect(400);
  await request(app).get('/api/cinemas?city=a&city=b').expect(400);
  for (const [i, fields] of [
    { latitude: true, longitude: 0 }, { latitude: 91, longitude: 0 }, { latitude: 1, longitude: -181 },
    { latitude: '0x10', longitude: 0 }, { latitude: 0 }, { phoneNumber: '555-CINEMA' },
    { facilities: '{}' }, { facilities: ['Ramp', null] },
  ].entries()) {
    await create({ ...venue, name: `Invalid ${i} ${tag}`, ...fields }).expect(400);
  }
  const directory = path.join(testUploads, 'cinemas');
  const before = fs.readdirSync(directory).sort();
  await csrf(admin.post('/api/admin/cinemas')).field(venue).field('latitude', '0')
    .attach('image', png, 'cinema.png').expect(400);
  assert.deepEqual(fs.readdirSync(directory).sort(), before);
});

test('admin cinema integrations require an authenticated administrator', async () => {
  for (const [agent, expected] of [[request(app), 401], [customer.agent, 403]]) {
    await agent.get('/api/admin/cinemas').expect(expected);
    await csrf(agent.post('/api/admin/cinemas')).send(venue).expect(expected);
    await csrf(agent.put('/api/admin/cinemas/1')).send({ phoneNumber: null }).expect(expected);
  }
});

test('metadata edits preserve a live hold and working cinema, showtime and seat endpoints', async () => {
  const cinema = await cinemas.createCinema({ ...venue, name: `Screening ${tag}` });
  ids.push(cinema.id);
  const hall = await cinemas.createHall({ cinemaId: cinema.id, name: 'Location test hall', totalRows: 4, totalCols: 4 });
  const { rows: [movie] } = await pool.query(
    `INSERT INTO movies (title, slug, description, duration_minutes, release_date, age_rating, poster_path, backdrop_path)
     VALUES ($1, $2, 'Location test fixture', 90, CURRENT_DATE, 'PG', '/poster.jpg', '/backdrop.jpg') RETURNING id`,
    [`Location Test ${tag}`, tag]
  );
  movieId = movie.id;
  const startTime = new Date(Date.now() + 86400000).toISOString();
  const showtime = await screenings.createAdminShowtime({ movieId, hallId: hall.id, startTime, screeningFormat: '2D', basePrice: 1000 });
  const before = await customer.agent.get(`/api/showtimes/${showtime.id}/seats`).expect(200);
  const hold = await reservations.createReservation(customer.id, showtime.id, [before.body.seats[0].id]);
  await csrf(admin.put(`/api/admin/cinemas/${cinema.id}`)).send({ latitude: 0, longitude: 0 }).expect(200);
  await csrf(admin.put(`/api/admin/cinemas/${cinema.id}`)).send({ isActive: false }).expect(409);
  await request(app).get(`/api/showtimes/${showtime.id}`).expect(200)
    .expect(({ body }) => assert.equal(body.showtime.cinema.id, cinema.id));
  const date = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(new Date(startTime));
  await request(app).get('/api/showtimes').query({ movieId, cinemaId: cinema.id, date }).expect(200)
    .expect(({ body }) => assert.ok(body.showtimes.some(({ id }) => id === showtime.id)));
  await request(app).get('/api/locations').expect(200).expect(({ body }) => assert.ok(body.locations.includes(cinema.city)));
  await customer.agent.get(`/api/showtimes/${showtime.id}/seats`).expect(200)
    .expect(({ body }) => {
      assert.equal(body.activeReservation.id, hold.reservationId);
      assert.equal(body.activeReservation.expiresAt, new Date(hold.expiresAt).toISOString());
      assert.deepEqual(body.activeReservation.seatIds, [before.body.seats[0].id]);
    });
});
