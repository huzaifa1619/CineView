import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';
import puppeteer from 'puppeteer';

const origin = 'http://localhost:5213';
const root = fileURLToPath(new URL('..', import.meta.url));
const capture = process.argv.includes('--screenshots');
process.env.NODE_ENV = 'test';
process.env.DB_NAME = 'cineview_test';
process.env.CLIENT_URL = origin;
const backendRequire = createRequire(new URL('../../backend/package.json', import.meta.url));
const { pool } = backendRequire('./src/config/db');
const { hash } = backendRequire('bcrypt');
const { createCinema, createHall, getHallLayout } = backendRequire('./src/services/adminCinemaService');
const { createAdminShowtime } = backendRequire('./src/services/adminShowtimeService');
const { createReservation } = backendRequire('./src/services/reservationService');
const { simulatePayment } = backendRequire('./src/services/paymentService');
const fixture = randomUUID().slice(0, 8);
const password = `Test-${randomUUID()}!`;
const userIds = [];
let cinema, backend, frontend, browser;

async function account(name, role) {
  const email = `dashboard-${fixture}-${userIds.length}@example.test`;
  const { rows: [user] } = await pool.query(
    'INSERT INTO users (full_name,email,password_hash,role) VALUES ($1,$2,$3,$4) RETURNING id',
    [name, email, await hash(password, 4), role],
  );
  userIds.push(user.id);
  return { ...user, email };
}

function get(page, url) {
  return page.evaluate(async (path) => {
    const response = await fetch(path);
    return [response.status, await response.json()];
  }, url);
}

async function logIn(page, user) {
  await page.waitForSelector('input[type="email"]');
  await page.type('input[type="email"]', user.email);
  await page.type('input[type="password"]', password);
  await page.click('button[type="submit"]');
}

async function heading(page, label) {
  await page.waitForFunction((text) => document.querySelector('h1')?.textContent.includes(text), {}, label);
}

async function photo(page, name, fullPage = false) {
  if (!capture) return;
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ fullPage, path: fileURLToPath(new URL(`../../docs/screenshots/module-10-phase-a-${name}.png`, import.meta.url)) });
}

try {
  const { rows: [target] } = await pool.query('SELECT current_database() AS name, host(inet_server_addr()) AS host');
  assert.equal(target.name, 'cineview_test');
  assert.ok(['127.0.0.1', '::1'].includes(target.host));
  const admin = await account('Amina Khan', 'admin');
  const customers = [];
  for (let i = 1; i <= 4; i++) customers.push(await account(`Dashboard Customer ${i}`, 'user'));
  const { rows: [movie] } = await pool.query("SELECT id FROM movies WHERE status = 'now_showing' ORDER BY is_featured DESC, featured_order NULLS LAST, id LIMIT 1");
  assert.ok(movie);
  cinema = await createCinema({ name: 'Dashboard Test Cinema', city: `Fixture City ${fixture}`, address: 'Test venue' });
  const hall = await createHall({ cinemaId: cinema.id, name: 'Screen 1', totalRows: 5, totalCols: 6 });
  const { seats } = await getHallLayout(hall.id);
  const bookableSeats = seats.filter((seat) => seat.isActive && !seat.isAisle);
  const screening = await createAdminShowtime({ movieId: movie.id, hallId: hall.id, screeningFormat: '2D',
    startTime: new Date(Date.now() + 4 * 86400000).toISOString(), basePrice: 1000 });
  for (const [index, customer] of customers.entries()) {
    const hold = await createReservation(customer.id, screening.id, bookableSeats.slice(index * 2, index * 2 + 2).map(({ id }) => id));
    const payment = await simulatePayment({ userId: customer.id, reservationId: hold.reservationId,
      paymentMethod: 'jazzcash', idempotencyKey: randomUUID(),
      paymentDetails: { mobileNumber: '03000000001', verificationCode: '123456' } });
    assert.equal(payment.success, true);
    await pool.query("UPDATE bookings SET created_at = NOW() - $2::int * INTERVAL '1 day' WHERE booking_reference=$1",
      [payment.booking.bookingReference, [0, 1, 3, 5][index]]);
  }

  backend = await new Promise((resolve) => {
    const listener = backendRequire('./src/app').listen(0, '127.0.0.1', () => resolve(listener));
  });
  const proxy = `http://127.0.0.1:${backend.address().port}`;
  frontend = await preview({ root, logLevel: 'silent', preview: { host: 'localhost', port: 5213, strictPort: true,
    proxy: { '/api': proxy, '/uploads': proxy } } });
  browser = await puppeteer.launch({ headless: process.env.CINEVIEW_HEADLESS_SHELL === '1' ? 'shell' : true, args: ['--no-sandbox'] });
  const customerContext = await browser.createBrowserContext();
  const customer = await customerContext.newPage();
  const publicAssets = [];
  customer.on('request', (request) => publicAssets.push(request.url()));
  await customer.goto(origin + '/admin/dashboard', { waitUntil: 'networkidle0' });
  assert.equal(new URL(customer.url()).searchParams.get('redirect'), '/admin/dashboard');
  assert.equal((await get(customer, '/api/admin/dashboard'))[0], 401);
  await logIn(customer, customers[0]);
  await customer.waitForFunction(() => location.pathname === '/');
  await customer.waitForSelector('input[aria-label="Search movies"]');
  await customer.goto(origin + '/admin/movies', { waitUntil: 'networkidle0' });
  assert.equal(new URL(customer.url()).pathname, '/');
  assert.equal((await get(customer, '/api/admin/dashboard'))[0], 403);
  assert.deepEqual(publicAssets.filter((url) => /\/assets\/Admin\w+-/.test(url)), []);
  assert.equal(await customer.$('.admin-shell'), null);
  await customerContext.close();

  const page = await browser.newPage();
  await page.setViewport({ width: 1600, height: 1000 });
  const errors = [];
  const adminAssets = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('request', (request) => adminAssets.push(request.url()));
  await page.goto(origin + '/login?redirect=%2Fadmin%2Fdashboard');
  await logIn(page, admin);
  await heading(page, 'Welcome back, Amina');
  const nav = 'nav[aria-label="Admin navigation"]';
  assert.equal(await page.$$eval(`${nav} a`, (links) => links.length), 7);
  assert.ok(adminAssets.some((url) => /\/assets\/AdminDashboardPage-/.test(url)));
  assert.equal(adminAssets.some((url) => /\/assets\/AdminMoviesPage-/.test(url)), false);
  const [status, data] = await get(page, '/api/admin/dashboard?range=7d');
  assert.equal(status, 200);
  for (const [label, key] of Object.entries({ 'Confirmed Bookings': 'confirmedBookings', 'Registered Customers': 'registeredCustomers',
    'Active Movies': 'activeMovies', 'Total Cinemas': 'totalCinemas' })) {
    await page.waitForFunction((label, value) => [...document.querySelectorAll('[aria-label="Dashboard statistics"] p')]
      .some((item) => item.textContent === label && item.nextElementSibling?.textContent === value), {}, label, data.kpis[key].toLocaleString('en-PK'));
  }
  assert.equal(data.trend.length, 7);
  const { rows: [total] } = await pool.query(`SELECT COUNT(*)::int AS count FROM bookings
    WHERE booking_status='confirmed' AND created_at >= (((NOW() AT TIME ZONE 'Asia/Karachi')::date - 6)::timestamp AT TIME ZONE 'Asia/Karachi')`);
  assert.equal(data.kpis.confirmedBookings, total.count);
  assert.equal(data.trend.reduce((sum, day) => sum + day.bookings, 0), total.count);
  const chart = '[aria-label^="bookings trend"]';
  await page.waitForSelector(chart);
  assert.equal(await page.$$eval(`${chart} svg circle`, (points) => points.length), data.trend.length);
  assert.ok(await page.$eval(chart, (element, label) => [...element.querySelectorAll('svg text')]
    .some((text) => text.textContent === label), data.trend[0].label));
  await page.focus(chart);
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction((label, count) => {
    const status = document.querySelector('[aria-label^="bookings trend"] [role="status"]');
    return status?.textContent.includes(label) && status.textContent.includes(count);
  }, {}, data.trend[0].label, `${data.trend[0].bookings} bookings`);
  await page.keyboard.press('Tab');

  const [featuredStatus, featured] = await get(page, '/api/movies/featured');
  assert.equal(featuredStatus, 200);
  assert.ok(featured.movies.length);
  const banner = '[aria-label="Featured movies"]';
  await page.waitForFunction((selector, movie) => document.querySelector(selector + ' h2')?.textContent === movie.title &&
    document.querySelector(selector + ' img')?.getAttribute('src') === (movie.backdropPath || movie.posterPath),
  {}, banner, featured.movies[0]);
  if (featured.movies.length > 1) {
    await page.click(`${banner} button[aria-label="Show ${featured.movies[1].title}"]`);
    assert.equal(await page.$eval(`${banner} h2`, (item) => item.textContent), featured.movies[1].title);
    await page.click(`${banner} button[aria-label="Show ${featured.movies[0].title}"]`);
  }
  const recent = '[aria-label="Recent bookings table"]';
  const booking = data.recentBookings.find((row) => row.cinemaName === cinema.name);
  assert.ok(booking);
  await page.waitForSelector(`${recent} a[href$="${booking.bookingReference}"]`);
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth === innerWidth));
  await photo(page, 'dashboard');
  const profile = 'button[aria-label="Administrator account"]';
  await page.click(profile);
  assert.ok(await page.$('.admin-profile-menu a[href="/"]'));
  await photo(page, 'profile');
  await page.keyboard.press('Escape');
  assert.equal(await page.$eval(profile, (button) => button.getAttribute('aria-expanded')), 'false');

  await page.select('[aria-label="Dashboard date range"]', '30d');
  await page.waitForFunction(() => document.querySelectorAll('[aria-label^="bookings trend"] svg circle').length === 30);
  await page.click(`${recent} a[href$="${booking.bookingReference}"]`);
  await heading(page, 'Booking details');
  await page.waitForSelector('main a[href="/admin/bookings"]');

  const visit = async (slug, title) => {
    const href = `/admin/${slug}`;
    await page.locator(`${nav} a[href="${href}"]`).click();
    await heading(page, title);
    await page.waitForSelector(`${nav} a[href="${href}"][aria-current="page"]`);
  };
  async function quick(path, label) {
    await visit('dashboard', 'Welcome back, Amina');
    await page.locator(`main a[href="${path}"]`).click();
    await heading(page, label);
    assert.equal(new URL(page.url()).pathname, path);
    await page.waitForSelector('main form');
  }
  await quick('/admin/movies/new', 'Add Movie');
  await quick('/admin/cinemas/new', 'Add Cinema');
  await quick('/admin/showtimes/new', 'Add Showtime');
  await quick(`/admin/movies/${featured.movies[0].id}/edit`, 'Edit Movie');
  await visit('dashboard', 'Welcome back, Amina');
  await page.locator('main a[href="/admin/users"]').click();
  await heading(page, 'Users');
  for (const [slug, title] of Object.entries({ movies: 'Movies', cinemas: 'Cinemas', showtimes: 'Showtimes',
    bookings: 'Bookings', users: 'Users', reports: 'Reports & Analytics' })) await visit(slug, title);
  await page.click('.admin-website-link a');
  await page.waitForSelector('input[aria-label="Search movies"]');
  assert.equal(await page.$('.admin-shell'), null);
  await page.goto(origin + '/admin/dashboard', { waitUntil: 'networkidle0' });
  await page.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await page.waitForSelector('button[aria-label="Open admin menu"]');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth === innerWidth));
  await page.click('button[aria-label="Open admin menu"]');
  await page.waitForSelector('#admin-sidebar[aria-modal="true"]');
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.activeElement.getAttribute('aria-label') === 'Open admin menu');
  await page.click(profile);
  await page.click('.admin-profile-menu button');
  await page.waitForFunction(() => location.pathname === '/login');
  assert.equal((await get(page, '/api/admin/dashboard'))[0], 401);
  assert.deepEqual(errors, []);
  console.log('PASS real dashboard KPIs and date-labeled chart, artwork, booking details, quick actions, seven routes, active states, profile/logout, mobile layout, authorization, customer homepage and lazy loading.');
} finally {
  if (browser) await browser.close();
  if (frontend) await new Promise((resolve) => frontend.httpServer.close(resolve));
  if (backend) { backend.closeAllConnections(); await new Promise((resolve) => backend.close(resolve)); }
  try {
    if (userIds.length) {
      await pool.query('DELETE FROM payments WHERE user_id=ANY($1::int[])', [userIds]);
      await pool.query('DELETE FROM bookings WHERE user_id=ANY($1::int[])', [userIds]);
      await pool.query('DELETE FROM users WHERE id=ANY($1::int[])', [userIds]);
    }
    if (cinema) await pool.query('DELETE FROM cinemas WHERE id=$1', [cinema.id]);
  } finally { await pool.end(); }
}
