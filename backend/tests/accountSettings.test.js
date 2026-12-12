process.env.NODE_ENV = 'test';

const { before, beforeEach, after, test } = require('node:test');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const { tmpdir } = require('node:os');
const path = require('node:path');
const jwt = require('jsonwebtoken');
const bcrypt = require('bcrypt');
const sharp = require('sharp');
const request = require('supertest');

const temporary = fs.mkdtempSync(path.join(tmpdir(), 'cineview-accounts-test-'));
process.env.CINEVIEW_UPLOADS_DIR = path.join(temporary, 'uploads');
process.env.CINEVIEW_AVATAR_DIR = path.join(temporary, 'avatars');

const { pool, withTransaction } = require('../src/config/db');
const env = require('../src/config/env');
const app = require('../src/app');
const { loginLimiter } = require('../src/middleware/rateLimiter');
const { createBookingVenue } = require('./helpers/bookingVenue');
const { getHallLayout } = require('../src/services/adminCinemaService');
const { createReservation } = require('../src/services/reservationService');
const { simulatePayment } = require('../src/services/paymentService');
const { cancelBooking } = require('../src/services/bookingCancellationService');
const { getAdminReports } = require('../src/services/adminReportService');
const { getAdminBookingDetail } = require('../src/services/adminBookingService');
const { getTicketByReference, verifyTicketByToken } = require('../src/services/ticketService');
const { setTestMailTransport } = require('../src/services/accountMailer');
const { eligibility } = require('../src/services/customerAccountService');

const client = request(app);
const accountPath = '/api/account';
const csrf = (call) => call.set('X-Requested-With', 'XMLHttpRequest');
const cookiePair = (response) => response.headers['set-cookie'][0].split(';')[0];
let deliveries;
let rejectMail = false;

before(async () => {
  const { rows: [target] } = await pool.query('SELECT current_database() AS name, host(inet_server_addr()) AS host');
  assert.equal(target.name, 'cineview_test');
  assert.ok(['127.0.0.1', '::1'].includes(target.host));
  deliveries = [];
  setTestMailTransport(async (message) => {
    if (rejectMail) throw new Error('Simulated delivery failure');
    deliveries.push(message);
  });
});

beforeEach(() => {
  for (const address of ['127.0.0.1', '::ffff:127.0.0.1', '::1']) loginLimiter.resetKey(address);
});

after(async () => {
  await pool.end();
  fs.rmSync(temporary, { force: true, recursive: true });
});

async function createAccount(t, role = 'user') {
  const email = randomUUID() + '@example.test';
  const password = 'Account-' + randomUUID();
  const { rows: [user] } = await pool.query('INSERT INTO users (full_name,email,password_hash,role) VALUES ($1,$2,$3,$4) RETURNING id',
    ['Review Customer', email, await bcrypt.hash(password, 4), role]);
  if (t) t.after(() => removeAccount(user.id));
  return { ...user, email, password, role };
}

async function removeAccount(id) {
  await pool.query('DELETE FROM payments WHERE user_id=$1', [id]);
  await pool.query('DELETE FROM bookings WHERE user_id=$1', [id]);
  await pool.query('DELETE FROM users WHERE id=$1', [id]);
}

function loginResponse(email, password) {
  return csrf(client.post('/api/auth/login')).send({ email, password });
}

async function login(user) {
  const response = await loginResponse(user.email, user.password).expect(200);
  assert.deepEqual(Object.keys(response.body.user).sort(), ['avatarUrl', 'createdAt', 'email', 'fullName', 'id', 'isActive', 'role']);
  const cookie = cookiePair(response);
  const sessionId = jwt.decode(cookie.slice(cookie.indexOf('=') + 1)).jti;
  const get = (endpoint = '') => client.get(accountPath + endpoint).set('Cookie', cookie);
  const settings = (await get().expect(200)).body;
  assert.deepEqual(settings.user, response.body.user);
  const use = (method, endpoint = '') => csrf(client[method](accountPath + endpoint)).set('Cookie', cookie)
    .set('X-Account-Session', settings.binding);
  return { cookie, sessionId, settings, get, use };
}

test('Malformed credential requests do not expose the request body in errors or logs', async (t) => {
  const secret = 'Parser-test-' + randomUUID();
  const log = t.mock.method(console, 'error', () => {});
  const originalMode = env.NODE_ENV;
  try {
    env.NODE_ENV = 'development';
    const response = await csrf(client.put(accountPath + '/password')).type('json')
      .send(`{"currentPassword":"${secret}",}`).expect(400);
    assert.deepEqual(response.body, { success: false, message: 'An unexpected server error occurred.' });
    assert.equal(log.mock.callCount(), 1);
    assert.deepEqual(log.mock.calls[0].arguments[1], { type: 'entity.parse.failed', statusCode: 400 });
  } finally {
    env.NODE_ENV = originalMode;
  }
});

test('Settings authorize only the current account and reject expired and pre-migration tokens', async (t) => {
  const account = await createAccount(t);
  const other = await createAccount(t);
  const admin = await createAccount(t, 'admin');
  await client.get(accountPath).expect(401);
  const adminSession = await login(admin);
  assert.equal(adminSession.settings.user.role, 'admin');
  await adminSession.get('/deletion-eligibility').expect(403);
  await adminSession.use('delete').send({ currentPassword: admin.password, confirmation: 'DELETE ACCOUNT' }).expect(403);
  const session = await login(account);
  const otherSession = await login(other);
  assert.equal(session.settings.user.id, account.id);
  assert.ok(!Object.hasOwn(session.settings.user, 'password_hash'));
  await csrf(client.patch(accountPath + '/profile')).set('Cookie', session.cookie)
    .set('X-Account-Session', otherSession.settings.binding).send({ fullName: 'Wrong account' }).expect(409);
  await client.patch(accountPath + '/profile').set('Cookie', session.cookie)
    .set('X-Account-Session', session.settings.binding).send({ fullName: 'CSRF attempt' }).expect(403);
  const older = jwt.sign({ sub: account.id, role: 'user' }, env.JWT_SECRET, { expiresIn: '1h' });
  const expired = jwt.sign({ sub: account.id, role: 'user' }, env.JWT_SECRET, { jwtid: session.sessionId, expiresIn: -1 });
  for (const token of [older, expired]) await client.get(accountPath).set('Cookie', env.COOKIE_NAME + '=' + token).expect(401);
  await pool.query("UPDATE auth_sessions SET expires_at = NOW() - INTERVAL '1 second' WHERE id=$1", [session.sessionId]);
  await session.get().expect(401);
});

test('Administrators can edit their profile and avatar, change credentials and revoke sessions without losing their role', async (t) => {
  const admin = await createAccount(t, 'admin');
  const customer = await login(await createAccount(t));
  const first = await login(admin);
  const second = await login(admin);
  const newPassword = 'Updated-' + randomUUID();
  await first.use('patch', '/profile').send({ fullName: 'Review Administrator', role: 'user' }).expect(400);
  const name = await first.use('patch', '/profile').send({ fullName: 'Review Administrator' }).expect(200);
  assert.equal(name.body.user.role, 'admin');
  assert.equal(name.body.user.fullName, 'Review Administrator');
  const photo = await sharp({ create: { width: 60, height: 60, channels: 3, background: '#963044' } }).png().toBuffer();
  const upload = await first.use('post', '/avatar').attach('avatar', photo, 'review.png').expect(200);
  await client.get(upload.body.user.avatarUrl).set('Cookie', first.cookie).expect(200);
  await client.get(upload.body.user.avatarUrl).set('Cookie', customer.cookie).expect(404);
  assert.equal((await first.use('delete', '/avatar').expect(200)).body.user.avatarUrl, null);
  const email = destination();
  await sendCode(first, admin, email).expect(200);
  await verifyCode(first, lastCode(email)).expect(200);
  await first.get().expect(401);
  await second.get().expect(401);
  const changed = await login({ ...admin, email });
  await changed.use('put', '/password').send({ currentPassword: admin.password, newPassword, confirmPassword: newPassword }).expect(200);
  await changed.get().expect(401);
  const latest = await login({ ...admin, email, password: newPassword });
  await client.get('/api/admin/verify').set('Cookie', latest.cookie).expect(200);
  await latest.use('post', '/sessions/revoke').send({ currentPassword: newPassword }).expect(200);
  await latest.get().expect(401);
  const saved = await pool.query('SELECT role, is_active, deleted_at FROM users WHERE id=$1', [admin.id]);
  assert.deepEqual(saved.rows, [{ role: 'admin', is_active: true, deleted_at: null }]);
});

test('Profile changes validate Unicode names and reject attempts to assign immutable fields', async (t) => {
  const account = await createAccount(t);
  const { use, get } = await login(account);
  for (const fullName of ['', '1', 'A'.repeat(121), 'Ali\nKhan', 'Ali\u202e']) {
    await use('patch', '/profile').send({ fullName }).expect(400);
  }
  for (const key of ['email', 'id', 'role', 'isActive', 'createdAt', 'avatarUrl']) {
    await use('patch', '/profile').send({ fullName: 'Valid Name', [key]: 'untrusted' }).expect(400);
  }
  const { body } = await use('patch', '/profile').send({ fullName: '  علی   Cavé  ' }).expect(200);
  assert.equal(body.user.fullName, 'علی Cavé');
  assert.equal((await get().expect(200)).body.user.fullName, 'علی Cavé');
});

test('Avatar validates file contents and crop, normalizes to private 512px WebP, replaces and removes safely', async (t) => {
  const account = await createAccount(t);
  const own = await login(account);
  const other = await login(await createAccount(t));
  const photo = await sharp({ create: { width: 620, height: 320, channels: 3, background: '#963044' } }).png()
    .withMetadata({ exif: { IFD0: { Artist: 'Private upload metadata' } } }).toBuffer();
  const upload = (image, filename = 'image.png') => own.use('post', '/avatar').attach('avatar', image, filename);
  await upload(Buffer.from('<svg/>'), 'disguised.png').expect(400);
  await upload(Buffer.from('MZ'), 'program.png').expect(400);
  await upload(photo.subarray(0, 23)).expect(400);
  await upload(Buffer.alloc(5 * 1024 * 1024 + 1)).expect(413);
  const tooWide = await sharp({ create: { width: 5001, height: 10, channels: 3, background: '#963044' } }).png().toBuffer();
  await upload(tooWide).expect(400);
  await own.use('post', '/avatar').field('zoom', '5').attach('avatar', photo, 'image.png').expect(400);
  const first = (await own.use('post', '/avatar').field('x', '0.1').field('y', '0.7').field('zoom', '1.25')
    .attach('avatar', photo, { filename: 'image.dat', contentType: 'application/octet-stream' }).expect(200)).body.user.avatarUrl;
  const display = await client.get(first).set('Cookie', own.cookie).expect(200);
  assert.equal(display.headers['cache-control'], 'private, no-store');
  const metadata = await sharp(display.body).metadata();
  assert.deepEqual([metadata.format, metadata.width, metadata.height, metadata.exif], ['webp', 512, 512, undefined]);
  await client.get(first).expect(401);
  await client.get(first).set('Cookie', other.cookie).expect(404);
  await own.get('/avatar/%2E%2E%2Fpasswords.webp').expect(404);
  const storage = process.env.CINEVIEW_AVATAR_DIR;
  fs.renameSync(storage, storage + '-saved');
  fs.writeFileSync(storage, 'simulated inaccessible directory');
  try {
    await upload(photo).expect(503);
    assert.equal((await own.get().expect(200)).body.user.avatarUrl, first);
  } finally {
    fs.unlinkSync(storage);
    fs.renameSync(storage + '-saved', storage);
  }
  const second = (await upload(photo).expect(200)).body.user.avatarUrl;
  assert.notEqual(first, second);
  await client.get(first).set('Cookie', own.cookie).expect(404);
  assert.equal(fs.existsSync(path.join(storage, first.split('/').at(-1))), false);
  await own.use('delete', '/avatar').expect(200);
  assert.equal((await own.get().expect(200)).body.user.avatarUrl, null);
  assert.equal(fs.readdirSync(storage).length, 0);
});

test('Password changes verify the current password, bcrypt limits and confirmation, then revoke all sessions', async (t) => {
  const user = await createAccount(t);
  const [first, second] = await Promise.all([login(user), login(user)]);
  const newPassword = 'New-password-' + randomUUID();
  const valid = { currentPassword: user.password, newPassword, confirmPassword: newPassword };
  await first.use('put', '/password').send({ ...valid, currentPassword: 'incorrect' }).expect(403);
  await first.use('put', '/password').send({ ...valid, confirmPassword: 'mismatch' }).expect(400);
  await first.use('put', '/password').send({ ...valid, newPassword: '🔒'.repeat(19), confirmPassword: '🔒'.repeat(19) }).expect(400);
  await first.use('put', '/password').send({ ...valid, newPassword: user.password, confirmPassword: user.password }).expect(400);
  const changed = await first.use('put', '/password').send(valid).expect(200);
  assert.deepEqual(changed.body, { success: true });
  await first.get().expect(401);
  await second.get().expect(401);
  const { rows: [row] } = await pool.query('SELECT password_hash FROM users WHERE id=$1', [user.id]);
  assert.notEqual(row.password_hash, newPassword);
  assert.ok(await bcrypt.compare(newPassword, row.password_hash));
  await loginResponse(user.email, user.password).expect(401);
  const updated = await login({ ...user, password: newPassword });
  await updated.use('post', '/sessions/revoke').send({ currentPassword: 'mistake' }).expect(403);
  const another = await login({ ...user, password: newPassword });
  await updated.use('post', '/sessions/revoke').send({ currentPassword: newPassword }).expect(200);
  await another.get().expect(401);
});

test('Ordinary logout revokes only its session and administrative reactivation cannot revive tokens', async (t) => {
  const user = await createAccount(t);
  const admin = await login(await createAccount(t, 'admin'));
  const first = await login(user);
  const second = await login(user);
  await csrf(client.post('/api/auth/logout')).set('Cookie', first.cookie).expect(200);
  await first.get().expect(401);
  await second.get().expect(200);
  const status = (isActive) => csrf(client.patch('/api/admin/users/' + user.id + '/status'))
    .set('Cookie', admin.cookie).send({ isActive }).expect(200);
  await status(false);
  await second.get().expect(401);
  await status(true);
  await second.get().expect(401);
  await login(user);
});

function destination() {
  return randomUUID() + '@example.test';
}

function lastCode(to) {
  const message = deliveries.findLast((item) => item.to === to);
  return message.text.match(/\b\d{6}\b/)[0];
}

const emailPath = '/email-change';
function sendCode(session, user, email) {
  return session.use('post', emailPath).send({ email, currentPassword: user.password });
}

function verifyCode(session, code) {
  return session.use('post', emailPath + '/verify').send({ code });
}

test('Verified email change enforces ownership, cooldown, attempt limits, expiry and replay prevention', async (t) => {
  const user = await createAccount(t);
  const other = await createAccount(t);
  const first = await login(user);
  const second = await login(user);
  const email = destination();
  await sendCode(first, user, other.email).expect(409);
  await sendCode(first, { password: 'wrong' }, email).expect(403);
  const challenge = await sendCode(first, user, email).expect(200);
  assert.deepEqual(Object.keys(challenge.body).sort(), ['destination', 'expiresAt', 'resendAt', 'success']);
  const code = lastCode(email);
  const { rows: [pending] } = await pool.query('SELECT code_digest FROM account_email_changes WHERE user_id=$1', [user.id]);
  assert.equal(pending.code_digest.length, 32);
  assert.notEqual(pending.code_digest.toString(), code);
  await first.use('post', emailPath + '/resend').expect(429);
  await verifyCode(second, code).expect(410);
  assert.equal((await first.get()).body.user.email, user.email);
  const wrong = code === '000000' ? '000001' : '000000';
  for (let i = 0; i < 5; i++) await verifyCode(first, wrong).expect(400);
  await verifyCode(first, code).expect(429);
  await pool.query("UPDATE account_email_changes SET expires_at=NOW()-INTERVAL '1 second', resend_after=NOW()-INTERVAL '1 minute' WHERE user_id=$1", [user.id]);
  await verifyCode(first, code).expect(410);
  await first.use('post', emailPath + '/resend').expect(200);
  const replacement = lastCode(email);
  assert.notEqual(replacement, code);
  await verifyCode(first, code).expect(400);
  const results = await Promise.all([verifyCode(first, replacement), verifyCode(first, replacement)]);
  assert.deepEqual(results.map((response) => response.status).sort(), [200, 401]);
  await first.get().expect(401);
  await second.get().expect(401);
  assert.ok(deliveries.some((item) => item.to === user.email && /address changed/.test(item.subject)));
  await loginResponse(user.email, user.password).expect(401);
  await login({ ...user, email });
});

test('A delivery failure preserves the old address and cancelling verification discards the code', async (t) => {
  const user = await createAccount(t);
  const session = await login(user);
  const email = destination();
  rejectMail = true;
  try { await sendCode(session, user, email).expect(503); } finally { rejectMail = false; }
  assert.equal((await session.get().expect(200)).body.user.email, user.email);
  assert.equal((await pool.query('SELECT 1 FROM account_email_changes WHERE user_id=$1', [user.id])).rowCount, 0);
  await sendCode(session, user, email).expect(200);
  const code = lastCode(email);
  await session.use('delete', emailPath).expect(200);
  await verifyCode(session, code).expect(410);
});

test('Competing verification requests from two accounts can never assign the same email', async (t) => {
  const first = await createAccount(t);
  const second = await createAccount(t);
  const email = destination();
  const a = await login(first);
  const b = await login(second);
  await sendCode(a, first, email).expect(200);
  const codeA = lastCode(email);
  await sendCode(b, second, email).expect(200);
  const codeB = lastCode(email);
  const results = await Promise.all([verifyCode(a, codeA), verifyCode(b, codeB)]);
  assert.deepEqual(results.map(({ status }) => status).sort(), [200, 409]);
  assert.equal((await pool.query('SELECT id FROM users WHERE email=$1', [email])).rowCount, 1);
});

async function bookingFixture(t) {
  const venue = await createBookingVenue();
  const user = await createAccount(null);
  const layout = await getHallLayout(venue.hallId);
  const seats = layout.seats.filter((seat) => !seat.isAisle && seat.isActive);
  t.after(async () => { await removeAccount(user.id); await venue.remove(); });
  const hold = (index) => createReservation(user.id, venue.showtimeId, [seats[index].id]);
  return { venue, user, seats, hold };
}

function pay(user, reservation, sessionId) {
  return simulatePayment({
    userId: user.id, reservationId: reservation.reservationId, sessionId,
    paymentMethod: 'jazzcash', idempotencyKey: randomUUID(),
    paymentDetails: { mobileNumber: '03000000001', verificationCode: '123456' },
  });
}

function deleteRequest(session, user, confirmation = 'DELETE ACCOUNT') {
  return session.use('delete').send({ currentPassword: user.password, confirmation });
}

test('Upcoming and ongoing screenings block deletion; completed bookings and reports remain intact after anonymization', async (t) => {
  const { user, venue, hold } = await bookingFixture(t);
  const session = await login(user);
  const second = await login(user);
  const admin = await login(await createAccount(t, 'admin'));
  const { booking } = await pay(user, await hold(0));
  const referee = booking.bookingReference;
  const original = await getTicketByReference(referee, user.id);
  const reportFilter = { movieId: venue.movieId };
  const reportBefore = await getAdminReports(reportFilter);
  const practical = () => session.get('/deletion-eligibility').expect(200);

  await deleteRequest(session, user, 'delete account').expect(400);
  let result = await practical();
  assert.equal(result.body.eligible, false);
  assert.equal(result.body.bookings[0].reference, referee);
  await deleteRequest(session, user).expect(409);
  await pool.query("UPDATE showtimes SET start_time=NOW()-INTERVAL '1 minute', end_time=NOW()+INTERVAL '119 minutes' WHERE id=$1", [venue.showtimeId]);
  result = await practical();
  assert.equal(result.body.eligible, false);
  assert.equal(Date.parse(result.body.bookings[0].endTime) > Date.now(), true);
  await pool.query("UPDATE showtimes SET start_time=NOW()-INTERVAL '121 minutes', end_time=NOW()-INTERVAL '1 minute' WHERE id=$1", [venue.showtimeId]);
  assert.equal((await practical()).body.eligible, true);

  const image = await sharp({ create: { width: 50, height: 50, channels: 3, background: '#820d30' } }).png().toBuffer();
  const avatar = (await session.use('post', '/avatar').attach('avatar', image, 'review.png').expect(200)).body.user.avatarUrl;
  await sendCode(session, user, destination()).expect(200);
  await deleteRequest(session, { password: 'incorrect' }).expect(403);
  await deleteRequest(session, user).expect(200);
  await session.get().expect(401);
  await second.get().expect(401);
  await loginResponse(user.email, user.password).expect(401);
  assert.equal(fs.existsSync(path.join(process.env.CINEVIEW_AVATAR_DIR, avatar.split('/').at(-1))), false);

  const { rows: [removed] } = await pool.query('SELECT * FROM users WHERE id=$1', [user.id]);
  assert.equal(removed.full_name, 'Deleted Customer');
  assert.match(removed.email, /^deleted-[a-f\d]{32}@accounts\.invalid$/);
  assert.equal(removed.password_hash, '');
  assert.equal(removed.preferred_cinema_id, null);
  assert.ok(removed.deleted_at);
  assert.equal((await pool.query('SELECT 1 FROM account_email_changes WHERE user_id=$1', [user.id])).rowCount, 0);
  await csrf(client.patch('/api/admin/users/' + user.id + '/status')).set('Cookie', admin.cookie).send({ isActive: true }).expect(409);
  const detail = await getAdminBookingDetail(referee);
  assert.equal(detail.customerName, 'Deleted Customer');
  assert.equal(detail.customerEmail, null);
  assert.equal(detail.payments[0].paymentStatus, 'succeeded');
  const historical = await getTicketByReference(referee, 0, { isAdmin: true });
  assert.equal(historical.customerName, 'Deleted Customer');
  assert.equal(historical.ticketToken, original.ticketToken);
  assert.deepEqual(historical.seats, original.seats);
  assert.equal(historical.showtime.cinemaAddress, original.showtime.cinemaAddress);
  const verification = await verifyTicketByToken(original.ticketToken);
  assert.ok(!JSON.stringify(verification).includes('Deleted Customer'));
  assert.ok(!JSON.stringify(verification).includes(user.email));
  const reportAfter = await getAdminReports(reportFilter);
  for (const field of ['totalBookings', 'grossPayments', 'simulatedRefunds', 'totalRevenue', 'ticketsSold']) {
    assert.equal(reportAfter.kpis[field], reportBefore.kpis[field], field);
  }
  const { body: registered } = await csrf(client.post('/api/auth/register')).send({
    fullName: 'Independent Customer', email: user.email, password: user.password, confirmPassword: user.password,
  }).expect(201);
  assert.notEqual(registered.user.id, user.id);
  t.after(() => removeAccount(registered.user.id));
  const fresh = await login(user);
  await client.get('/api/bookings/' + referee).set('Cookie', fresh.cookie).expect(403);
  const { rows: [snapshot] } = await pool.query(
    'SELECT (SELECT COUNT(*) FROM bookings WHERE user_id=$1)::int AS count, preferred_cinema_id FROM users WHERE id=$1',
    [registered.user.id]
  );
  assert.deepEqual(snapshot, { count: 0, preferred_cinema_id: null });
});

test('Cancelled screenings, paid refunds and temporary seat holds allow deletion with holds released', async (t) => {
  const { user, venue, seats, hold } = await bookingFixture(t);
  const session = await login(user);
  const { booking } = await pay(user, await hold(0));
  await cancelBooking(booking.bookingReference, user.id, session.sessionId);
  const reserved = await hold(1);
  assert.equal((await session.get('/deletion-eligibility').expect(200)).body.eligible, true);
  await deleteRequest(session, user).expect(200);
  const { rows: [refund] } = await pool.query('SELECT booking_status, refund_amount FROM bookings WHERE booking_reference=$1', [booking.bookingReference]);
  assert.equal(refund.booking_status, 'cancelled');
  assert.ok(Number(refund.refund_amount) > 0);
  const { rows: [reservation] } = await pool.query('SELECT status FROM seat_reservations WHERE id=$1', [reserved.reservationId]);
  assert.equal(reservation.status, 'cancelled');
  const next = await createAccount(t);
  await createReservation(next.id, venue.showtimeId, [seats[1].id]);
});

test('Concurrent final checkout and deletion cannot both succeed', async (t) => {
  const { user, hold } = await bookingFixture(t);
  const session = await login(user);
  const reservation = await hold(0);
  const [checkout, deletion] = await Promise.allSettled([pay(user, reservation, session.sessionId), deleteRequest(session, user)]);
  assert.equal(deletion.status, 'fulfilled');
  if (checkout.status === 'fulfilled') {
    assert.ok(checkout.value.booking);
    assert.equal(deletion.value.status, 409);
  } else {
    assert.equal(checkout.reason.statusCode, 401);
    assert.equal(deletion.value.status, 200);
  }
});

test('Eligibility conservatively blocks unresolved payments and incomplete refunds', async (t) => {
  const user = await createAccount(t);
  await withTransaction(async (conn) => {
    // The current schema resolves refunds atomically and only accepts terminal payment states.
    // Shadow tables model future unresolved states without weakening any application constraint.
    await conn.query('CREATE TEMP TABLE payments (LIKE public.payments INCLUDING DEFAULTS) ON COMMIT DROP');
    await conn.query('CREATE TEMP TABLE bookings (LIKE public.bookings INCLUDING DEFAULTS) ON COMMIT DROP');
    assert.equal((await eligibility(conn, user.id)).eligible, true);
    await conn.query(
      "INSERT INTO payments (id,user_id,reservation_id,transaction_ref,payment_method,amount,payment_status,idempotency_key) VALUES (1,$1,1,'sample','jazzcash',1000,'pending','test')",
      [user.id]
    );
    assert.equal((await eligibility(conn, user.id)).pendingTransactions, true);
    await conn.query('DELETE FROM payments');
    await conn.query(
      "INSERT INTO bookings (id,booking_reference,user_id,showtime_id,reservation_id,total_amount,booking_status,ticket_token,cinema_name,cinema_city,cinema_address,screening_format,cancelled_at) VALUES (1,'TEST',$1,1,1,1000,'cancelled','placeholder','Fixture','City','Address','2D',NOW())",
      [user.id]
    );
    assert.equal((await eligibility(conn, user.id)).pendingTransactions, true);
  });
});
