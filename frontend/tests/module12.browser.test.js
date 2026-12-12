import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';
import { preview } from 'vite';

const origin = 'http://localhost:5226';
const tag = randomUUID().slice(0, 8);
const capture = process.argv.includes('--screenshots');
process.env.NODE_ENV = 'test';
process.env.DB_NAME = 'cineview_test';
process.env.CLIENT_URL = origin;
process.env.PUBLIC_APP_URL = origin;
const backendRequire = createRequire(new URL('../../backend/package.json', import.meta.url));
const { pool } = backendRequire('./src/config/db');
const { hash } = backendRequire('bcrypt');
const { createCinema, createHall } = backendRequire('./src/services/adminCinemaService');
const { createAdminShowtime } = backendRequire('./src/services/adminShowtimeService');
const userIds = [];
const movieIds = [];
let cinema, frontend, backend, browser;

async function createUser(role) {
  const email = `${role}-${randomUUID()}@example.test`;
  const password = 'Fixture-' + randomUUID();
  const { rows: [user] } = await pool.query(
    'INSERT INTO users (full_name,email,password_hash,role) VALUES ($1,$2,$3,$4) RETURNING id',
    ['Module 12 Reviewer', email, await hash(password, 4), role]
  );
  userIds.push(user.id);
  return { ...user, email, password };
}

const open = (page, pathname) => page.goto(origin + pathname, { waitUntil: 'domcontentloaded' });
const waitPath = (page, path) => page.waitForFunction((expected) => location.pathname === expected, {}, path);
const ready = (page, selector) => page.waitForSelector(selector, { visible: true });
const named = (page, selector, label) => page.waitForFunction((css, text) => [...document.querySelectorAll(css)]
  .find((node) => node.getClientRects().length && !node.disabled && node.textContent.trim() === text), {}, selector, label);

async function click(page, selector, label) {
  const target = await named(page, selector, label);
  try { await target.asElement().click(); } finally { await target.dispose(); }
}

async function login(page, user, target = '/') {
  if (!new URL(page.url()).pathname.endsWith('/login')) await open(page, '/login?redirect=' + encodeURIComponent(target));
  await ready(page, 'input[name=email]');
  await page.type('input[name=email]', user.email);
  await page.type('input[name=password]', user.password);
  await page.click('button[type=submit]');
  await page.waitForFunction(() => location.pathname !== '/login');
}

async function screenshot(page, file) {
  if (!capture) return;
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
  });
  await page.screenshot({ path: fileURLToPath(new URL(`../../docs/screenshots/module-12-${file}.png`, import.meta.url)) });
}

async function api(page, url) {
  return page.evaluate(async (url) => {
    const response = await fetch(url);
    return { status: response.status, body: await response.json() };
  }, url);
}

const holdFor = async (page, id) => (await api(page, `/api/showtimes/${id}/seats`)).body.activeReservation;
const badge = (page, format) => ready(page, `[data-screening-format="${format}"]`);
const dateOf = (date) => new Date(date).toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });

try {
  const { rows: [db] } = await pool.query('SELECT current_database() AS name,host(inet_server_addr()) AS host');
  assert.equal(db.name, 'cineview_test');
  assert.ok(['127.0.0.1', '::1'].includes(db.host));
  const term = `Review ${tag}`;
  const { rows: movies } = await pool.query(
    `INSERT INTO movies(title,slug,description,duration_minutes,release_date,age_rating,poster_path,backdrop_path,status)
     SELECT $1 || ' Film ' || n, $2 || '-' || n, 'Isolated Module 12 review fixture', 95, current_date, 'PG',
       '/images/movies/dune-part-two-poster.jpg', '/images/movies/dune-part-two-backdrop.jpg', 'now_showing'
     FROM generate_series(1,50) AS n RETURNING id,title`, [term, 'module12-' + tag]
  );
  movieIds.push(...movies.map(({ id }) => id));
  await pool.query("INSERT INTO movie_genres (movie_id,genre_id) SELECT id,(SELECT id FROM genres WHERE slug='action') FROM movies WHERE id=ANY($1)", [movieIds]);
  const movie = movies.at(-1);
  const moviePath = `/movies/${movie.id}`;
  const customer = await createUser('user');
  const other = await createUser('user');
  const admin = await createUser('admin');
  cinema = await createCinema({ name: 'CineView Format Review', city: 'Format Review City ' + tag, address: 'Isolated test venue' });
  const hall = await createHall({ cinemaId: cinema.id, name: 'Format Review Hall', totalRows: 4, totalCols: 8,
    supportedFormats: ['2D', 'IMAX 3D', '4DX 2D'] });
  const onlyStandard = await createHall({ cinemaId: cinema.id, name: 'Standard Review Hall', totalRows: 4, totalCols: 8 });
  const start = new Date(Date.now() + 2 * 86400000);
  start.setUTCHours(10, 0, 0, 0);
  const first = await createAdminShowtime({ movieId: movie.id, hallId: hall.id, startTime: start.toISOString(), screeningFormat: 'IMAX 3D', basePrice: 1000 });
  const second = await createAdminShowtime({ movieId: movie.id, hallId: hall.id, startTime: new Date(+start + 180 * 60000).toISOString(), screeningFormat: '4DX 2D', basePrice: 1000 });
  const date = dateOf(first.startTime);

  backend = await new Promise((resolve) => {
    const server = backendRequire('./src/app').listen(0, '127.0.0.1', () => resolve(server));
  });
  const proxy = 'http://127.0.0.1:' + backend.address().port;
  frontend = await preview({ root: fileURLToPath(new URL('..', import.meta.url)), logLevel: 'silent',
    preview: { host: 'localhost', port: 5226, strictPort: true, proxy: { '/api': proxy, '/uploads': proxy } } });
  browser = await puppeteer.launch({ headless: process.env.CINEVIEW_HEADLESS_SHELL === '1' ? 'shell' : true, args: ['--no-sandbox'] });
  const ops = await (await browser.createBrowserContext()).newPage();
  const page = await browser.newPage();
  const errors = [];
  for (const tab of [ops, page]) {
    tab.setDefaultTimeout(15000);
    await tab.setViewport({ width: 1440, height: 900 });
    tab.on('pageerror', (error) => errors.push(error.message));
  }

  await login(ops, admin, `/admin/cinemas/halls?cinema=${cinema.id}&hall=${hall.id}`);
  const hallFormats = await ops.waitForFunction(() => [...document.querySelectorAll('fieldset')]
    .find((fieldset) => fieldset.querySelector('legend')?.textContent === 'Supported Screening Formats'));
  assert.deepEqual(await hallFormats.evaluate((field) => [...field.querySelectorAll('button')].map((button) => button.textContent)),
    ['2D', '3D', 'IMAX 2D', 'IMAX 3D', '4DX 2D', '4DX 3D']);
  await screenshot(ops, '01-hall-formats');
  await open(ops, `/admin/showtimes/${first.id}/edit`);
  const radio = '[role=radiogroup][aria-label="Screening format"]';
  await ready(ops, radio);
  assert.deepEqual(await ops.$$eval(radio + ' input', (nodes) => nodes.map(({ value }) => value)), ['2D', 'IMAX 3D', '4DX 2D']);
  await screenshot(ops, '02-showtime-formats');
  await ops.waitForFunction((id) => [...document.querySelectorAll('select')].some((field) => field.previousElementSibling?.textContent === 'Hall' &&
    [...field.options].some((option) => option.value === id)), {}, String(onlyStandard.id));
  const hallSelect = await ops.waitForFunction(() => [...document.querySelectorAll('select')]
    .find((field) => field.previousElementSibling?.textContent === 'Hall'));
  await hallSelect.asElement().select(String(onlyStandard.id));
  await ops.waitForFunction((group) => document.querySelectorAll(group + ' input').length === 1, {}, radio);
  assert.equal(await ops.$eval(radio + ' input', (input) => input.value), '2D');
  console.log('PASS hall controls and hall-specific showtime format choices');

  const catalogue = '/movies?' + new URLSearchParams({ q: term, genre: 'action', status: 'now_showing' });
  await open(page, catalogue);
  const firstCard = `article a[href="/movies/${movies[31].id}"]`;
  const card = await ready(page, firstCard);
  const scroll = await card.evaluate((node) => {
    node.scrollIntoView({ block: 'center' });
    return scrollY;
  });
  assert.ok(scroll > 300);
  await card.click();
  await ready(page, 'main a:has(svg)[href^="/movies?"]');
  await click(page, 'main a', 'Back');
  await waitPath(page, '/movies');
  await page.waitForFunction((y) => Math.abs(scrollY - y) < 24, {}, scroll);
  await page.goForward();
  await waitPath(page, '/movies/' + movies[31].id);
  await page.goBack();
  await waitPath(page, '/movies');
  await page.waitForFunction((y) => Math.abs(scrollY - y) < 24, {}, scroll);
  await page.reload();
  await ready(page, firstCard);
  await page.waitForFunction((y) => Math.abs(scrollY - y) < 24, {}, scroll);
  await open(page, `/movies/${movies[31].id}`);
  await open(page, catalogue);
  await ready(page, firstCard);
  assert.equal(await page.evaluate(() => scrollY), 0);
  await ready(page, 'button[aria-label="Next page"]:enabled');
  await page.click('button[aria-label="Next page"]');
  await ready(page, `article a[href="${moviePath}"]`);
  assert.equal(new URL(page.url()).searchParams.get('page'), '2');
  await page.click(`article a[href="${moviePath}"]`);
  await waitPath(page, moviePath);
  await page.reload();
  await click(page, 'main a', 'Back');
  await ready(page, `article a[href="${moviePath}"]`);
  assert.deepEqual(Object.fromEntries(new URL(page.url()).searchParams), { q: term, genre: 'action', status: 'now_showing', page: '2' });
  await page.evaluate(() => window.scrollTo(0, 0));
  await screenshot(page, '05-restored-catalogue');
  console.log('PASS catalogue query, filter, pagination, refresh, native history, and async scroll restoration');

  await page.click('button[aria-label="Find Nearby Cinemas"]');
  await page.type('input[aria-label="Search cinema or city"]', cinema.name);
  await ready(page, '[aria-label="Cinema results"] article');
  await page.click('button[aria-label^="Choose city manually:"]');
  await click(page, '[role=option]', cinema.city);
  await click(page, '[aria-label="Cinema results"] a', 'View Cinema');
  await waitPath(page, `/cinemas/${cinema.id}`);
  await badge(page, 'IMAX 3D');
  await click(page, 'main a', 'Back');
  await ready(page, 'button[aria-label="Find Nearby Cinemas"]');
  await page.click('button[aria-label="Find Nearby Cinemas"]');
  assert.equal(await page.$eval('input[aria-label="Search cinema or city"]', (input) => input.value), cinema.name);
  await ready(page, `button[aria-label="Choose city manually: ${cinema.city}"]`);
  await click(page, '[aria-label="Cinema results"] a', 'View Cinema');
  await click(page, 'main article button', 'Book Now');
  await badge(page, 'IMAX 3D');
  const firstButton = `button[data-showtime-id="${first.id}"]`;
  await ready(page, firstButton);
  await page.click(firstButton);
  await ready(page, firstButton + '[aria-pressed=true]');
  await screenshot(page, '03-customer-format-badges');
  await click(page, 'button', 'Continue to Seats');
  await waitPath(page, '/login');
  assert.equal(new URL(page.url()).searchParams.get('redirect'), `/booking?showtimeId=${first.id}`);
  await login(page, customer);
  const seat = 'button[aria-label^="Seat A1 "]';
  const remove = 'button[aria-label="Remove seat A1"]';
  await badge(page, 'IMAX 3D');
  await ready(page, seat);
  await page.click(seat);
  await ready(page, remove);
  const savedHold = await holdFor(page, first.id);
  await click(page, 'button', 'Continue to Payment');
  await waitPath(page, '/checkout');
  await badge(page, 'IMAX 3D');
  const checkoutPath = new URL(page.url()).pathname + new URL(page.url()).search;
  await click(page, 'main a', 'Back to Seat Selection');
  await ready(page, remove);
  assert.deepEqual(await holdFor(page, first.id), savedHold);
  await click(page, 'main a', 'Back to Showtimes');
  await ready(page, firstButton + '[aria-pressed=true]');
  const restored = new URL(page.url()).searchParams;
  assert.equal(restored.get('cinemaId'), String(cinema.id));
  assert.equal(restored.get('date'), date);
  assert.equal(restored.get('showtime'), String(first.id));
  await page.goForward();
  await ready(page, remove);
  assert.deepEqual(await holdFor(page, first.id), savedHold);
  await click(page, 'button', 'Continue to Payment');
  await click(page, 'button', 'Test Payment Credentials');
  await click(page, 'button', 'Use Successful Test Payment');
  await page.click('button[type=submit]');
  await ready(page, '[data-testid=booking-reference]');
  await badge(page, 'IMAX 3D');
  const reference = await page.$eval('[data-testid=booking-reference]', (element) => element.textContent.trim());
  await open(page, checkoutPath);
  await waitPath(page, `/booking-confirmation/${reference}`);
  assert.equal((await pool.query('SELECT COUNT(*)::int AS count FROM bookings WHERE reservation_id=$1', [savedHold.id])).rows[0].count, 1);
  await page.click('a[href^="/tickets/"]');
  await waitPath(page, `/tickets/${reference}`);
  await badge(page, 'IMAX 3D');
  await click(page, 'main a', 'Back');
  await waitPath(page, `/booking-confirmation/${reference}`);
  const { body: { ticket } } = await api(page, `/api/bookings/${reference}/ticket`);
  const scan = await browser.newPage();
  await open(scan, new URL(ticket.verificationUrl).pathname);
  await badge(scan, 'IMAX 3D');
  await scan.close();
  await open(page, '/my-bookings?view=all');
  await badge(page, 'IMAX 3D');
  await click(page, 'main a', 'Booking Details');
  await badge(page, 'IMAX 3D');
  await click(page, 'main a', 'Back to My Bookings');
  await waitPath(page, '/my-bookings');
  assert.equal(new URL(page.url()).searchParams.get('view'), 'all');
  console.log('PASS scoped format badges, guest sign-in return, server hold restoration, duplicate checkout protection, history, digital ticket and QR');

  const direct = await browser.newPage();
  await open(direct, moviePath);
  await click(direct, 'main a', 'Back');
  await waitPath(direct, '/movies');
  await direct.close();

  await open(page, `/booking?showtimeId=${second.id}`);
  await badge(page, '4DX 2D');
  await ready(page, seat);
  await page.click(seat);
  await ready(page, remove);
  const expiring = await holdFor(page, second.id);
  await click(page, 'button', 'Continue to Payment');
  await waitPath(page, '/checkout');
  await badge(page, '4DX 2D');
  await screenshot(page, '04-checkout-back');
  await pool.query("UPDATE seat_reservations SET expires_at=now()-interval '1 second' WHERE id=$1 AND user_id=$2", [expiring.id, customer.id]);
  await click(page, 'main a', 'Back to Seat Selection');
  await ready(page, seat);
  assert.equal(await holdFor(page, second.id), null);
  assert.equal(await page.$(remove), null);
  await page.click(seat);
  await ready(page, remove);
  await click(page, 'button', 'Continue to Payment');
  await waitPath(page, '/checkout');
  await badge(page, '4DX 2D');
  const privateCheckout = new URL(page.url());
  await page.click('button[aria-label^="Account menu"]');
  await click(page, '[role=menuitem]', 'Sign Out');
  await waitPath(page, '/');
  assert.equal(await page.evaluate(() => Object.keys(sessionStorage).some((key) => key.startsWith('cv_idem_'))), false);
  await open(page, privateCheckout.pathname + privateCheckout.search);
  await waitPath(page, '/login');
  assert.equal(new URL(page.url()).searchParams.get('redirect'), privateCheckout.pathname + privateCheckout.search);
  await login(page, other);
  await named(page, 'h1', 'Checkout Unavailable');
  await open(page, `/booking?showtimeId=${second.id}`);
  await ready(page, seat);
  assert.equal(await holdFor(page, second.id), null);
  console.log('PASS expired and foreign reservations are never restored, and logout clears private checkout state');

  for (const [width, height] of [[1280, 720], [1366, 768], [1440, 900], [1920, 1080], [360, 800], [390, 844]]) {
    await page.setViewport({ width, height, isMobile: width < 500, hasTouch: width < 500 });
    await open(page, `/booking?showtimeId=${second.id}`);
    await badge(page, '4DX 2D');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
    const link = await named(page, 'main a', 'Back to Showtimes');
    assert.ok((await link.evaluate((node) => node.getBoundingClientRect().width)) > 0);
    if (width === 390) await screenshot(page, '06-mobile-back');
  }
  assert.deepEqual(errors, []);
  console.log('PASS all four desktop and two mobile viewports with no page errors');
} finally {
  await browser?.close();
  if (frontend) await new Promise((resolve) => frontend.httpServer.close(resolve));
  if (backend) { backend.closeAllConnections(); await new Promise((resolve) => backend.close(resolve)); }
  if (userIds.length) {
    await pool.query('DELETE FROM payments WHERE user_id=ANY($1::int[])', [userIds]);
    await pool.query('DELETE FROM bookings WHERE user_id=ANY($1::int[])', [userIds]);
    await pool.query('DELETE FROM users WHERE id=ANY($1::int[])', [userIds]);
  }
  if (cinema) await pool.query('DELETE FROM cinemas WHERE id=$1', [cinema.id]);
  if (movieIds.length) await pool.query('DELETE FROM movies WHERE id=ANY($1::int[])', [movieIds]);
  await pool.end();
}
