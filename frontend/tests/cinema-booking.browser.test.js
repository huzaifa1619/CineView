import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';
import puppeteer from 'puppeteer';

const origin = 'http://localhost:5212';
const root = fileURLToPath(new URL('..', import.meta.url));
const capture = process.argv.includes('--screenshots');
process.env.NODE_ENV = 'test';
process.env.DB_NAME = 'cineview_test';
process.env.CLIENT_URL = origin;
process.env.PUBLIC_APP_URL = origin;
const requireBackend = createRequire(new URL('../../backend/package.json', import.meta.url));
const { pool } = requireBackend('./src/config/db');
const { createCinema, createHall } = requireBackend('./src/services/adminCinemaService');
const { createAdminShowtime } = requireBackend('./src/services/adminShowtimeService');
const { registerUser } = requireBackend('./src/services/authService');
const uid = randomUUID().slice(0, 8);
const cinemaIds = [];
const credentials = { email: `cinema-booking-${uid}@example.test`, password: `Test-${randomUUID()}!` };
const tile = '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><path fill="#e8e4dc" d="M0 0h256v256H0z"/><path fill="#bed5b2" d="M130 40h95v70h-95z"/><path stroke="#faf9f6" stroke-width="8" d="M0 55h256M0 183h256M45 0v256M125 0v256M230 0v256"/><path stroke="#efd489" stroke-width="11" d="M0 224l256-85"/></svg>';
let user, backend, frontend, browser;

async function clickText(page, selector, label) {
  const item = await page.waitForFunction((css, text) => [...document.querySelectorAll(css)]
    .find((node) => !node.disabled && node.textContent.trim() === text), {}, selector, label);
  try { await item.asElement().click(); } finally { await item.dispose(); }
}

const ticket = (page, token) => page.waitForSelector(`[data-testid="${token}"]`);
const prefKey = 'cineview.preferredCinemaId';

async function payAndCheckTicket(page) {
  await clickText(page, 'button', 'Test Payment Credentials');
  await clickText(page, 'button', 'Use Successful Test Payment');
  await page.click('button[type="submit"]');
  const confirmation = await ticket(page, 'booking-reference');
  const reference = await confirmation.evaluate((node) => node.textContent.trim());
  await page.click('a[href^="/tickets/"]');
  const digital = await ticket(page, 'ticket-booking-reference');
  assert.equal(await digital.evaluate((node) => node.textContent.trim()), reference);
  await ticket(page, 'ticket-qr-image');
  return reference;
}

async function photo(page, name) {
  if (capture) {
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    await page.screenshot({
      path: fileURLToPath(new URL(`../../docs/screenshots/module-9-phase-d-${name}.png`, import.meta.url)),
      fullPage: name === 'preferred-cinema-movies',
    });
  }
}

try {
  const { rows: [target] } = await pool.query('SELECT current_database() AS name, host(inet_server_addr()) AS host');
  assert.equal(target.name, 'cineview_test');
  assert.ok(['127.0.0.1', '::1'].includes(target.host));
  const { rows: movies } = await pool.query(`
    SELECT id, title FROM movies WHERE slug = ANY($1) AND status = 'now_showing' ORDER BY slug
  `, [['dune-part-two', 'deadpool-and-wolverine', 'inside-out-2', 'joker-folie-a-deux']]);
  assert.equal(movies.length, 4);
  const city = `Discovery Test ${uid}`;
  async function venue(name, location = {}) {
    const result = await createCinema({ name, address: 'Test venue address', city, ...location });
    cinemaIds.push(result.id);
    return result;
  }
  const selected = await venue('Discovery Cinema', { latitude: 33.1, longitude: 73.1, facilities: ['Parking'] });
  const alternate = await venue('Alternate Cinema', { latitude: 33.2, longitude: 73.1 });
  const empty = await venue('Cinema Without Screenings');
  const inactive = await venue('Inactive Cinema', { isActive: false });
  const auditorium = await createHall({ cinemaId: selected.id, name: 'Discovery Hall', totalRows: 4, totalCols: 6 });
  const otherHall = await createHall({ cinemaId: alternate.id, name: 'Alternate Hall', totalRows: 4, totalCols: 6 });
  const disabledHall = await createHall({ cinemaId: selected.id, name: 'Inactive Hall', totalRows: 4, totalCols: 6 });
  const start = new Date(Date.now() + 8 * 86400000);
  start.setUTCHours(20, 30, 0, 0); // 01:30 on the following Pakistan calendar date.
  const schedule = (movie, hall, offset = 0) => createAdminShowtime({
    movieId: movie.id, hallId: hall.id, startTime: new Date(start.getTime() + offset * 60000).toISOString(),
    screeningFormat: '2D', basePrice: 1000,
  });
  const first = await schedule(movies[0], auditorium);
  const duplicate = await schedule(movies[0], auditorium, 240);
  await schedule(movies[1], auditorium, 480);
  await schedule(movies[2], auditorium, 720);
  await schedule(movies[0], otherHall);
  const originalStart = new Date(Date.now() + 2 * 86400000);
  const original = await createAdminShowtime({ movieId: movies[0].id, hallId: otherHall.id,
    startTime: originalStart.toISOString(), screeningFormat: '2D', basePrice: 1000 });
  await schedule(movies[3], otherHall, 240);
  const disabled = await schedule(movies[3], auditorium, 960);
  const past = await schedule(movies[3], auditorium, 1200);
  await schedule(movies[3], disabledHall);
  await pool.query('UPDATE showtimes SET is_active = FALSE WHERE id = $1', [disabled.id]);
  await pool.query("UPDATE showtimes SET start_time=NOW()-interval '2 days', end_time=NOW()-interval '2 days' + interval '3 hours' WHERE id=$1", [past.id]);
  await pool.query('UPDATE cinema_halls SET is_active=FALSE WHERE id=$1', [disabledHall.id]);
  user = await registerUser({ ...credentials, fullName: 'Cinema Booking Reviewer' });

  const app = requireBackend('./src/app');
  backend = await new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => resolve(server));
  });
  const proxy = `http://127.0.0.1:${backend.address().port}`;
  frontend = await preview({ root, logLevel: 'silent', preview: { host: 'localhost', port: 5212, strictPort: true, proxy: { '/api': proxy, '/uploads': proxy } } });
  browser = await puppeteer.launch({ headless: process.env.CINEVIEW_HEADLESS_SHELL === '1' ? 'shell' : true,
    args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
  const page = await browser.newPage();
  const errors = [];
  const sceneRequests = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('request', (request) => { if (/\/assets\/AuditoriumScene-.*\.js$/.test(request.url())) sceneRequests.push(request.url()); });
  await page.setViewport({ width: 1440, height: 1050 });
  await page.setRequestInterception(true);
  let captureEmptyRequest;
  const pendingEmptyRequest = new Promise((resolve) => { captureEmptyRequest = resolve; });
  let interceptEmptyRequest = true;
  page.on('request', (request) => {
    const url = new URL(request.url());
    if (url.hostname === 'tile.openstreetmap.org') return request.respond({ status: 200, contentType: 'image/svg+xml', body: tile });
    if (interceptEmptyRequest && url.pathname === `/api/cinemas/${empty.id}/movies`) {
      interceptEmptyRequest = false;
      captureEmptyRequest(request);
      return;
    }
    return request.continue();
  });
  await page.evaluateOnNewDocument(() => {
    Object.defineProperty(navigator, 'geolocation', { value: {
      getCurrentPosition: (success) => success({ coords: { latitude: 33.1, longitude: 73.1, accuracy: 20 } }),
    } });
  });
  const cinemaPath = (id) => `/cinemas/${id}`;
  const movieSection = 'section[aria-labelledby]:has(h2):has(article)';
  const enabled = 'button[aria-label="Set as preferred cinema"]';
  const preferred = 'button[aria-label="Remove preferred cinema"]';
  const goCinema = (id) => page.goto(origin + cinemaPath(id), { waitUntil: 'networkidle0' });
  await page.goto(origin + cinemaPath(empty.id), { waitUntil: 'domcontentloaded' });
  try {
    await page.waitForFunction(() => document.body.innerText.includes('Loading movies at this cinema'), { timeout: 10000 });
  } catch (error) {
    throw new Error(`Movie loading state missing. Page: ${await page.$eval('body', (body) => body.innerText)}. Browser errors: ${errors.join(', ')}`, { cause: error });
  }
  await (await pendingEmptyRequest).respond({ status: 503, contentType: 'application/json', body: '{"success":false}' });
  await page.waitForFunction(() => document.body.innerText.includes('movies could not be loaded'));
  await clickText(page, 'section button', 'Try again');
  await page.waitForFunction(() => document.body.innerText.includes('No upcoming screenings at this cinema.'));
  await goCinema(selected.id);
  const result = await page.evaluate(async (id) => (await (await fetch(`/api/cinemas/${id}/movies`)).json()).movies, selected.id);
  assert.deepEqual(result.map(({ id }) => id), movies.slice(0, 3).map(({ id }) => id));
  const date = start.toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
  assert.notEqual(date, start.toISOString().slice(0, 10));
  assert.equal(result[0].firstShowtimeDate, date);
  assert.equal(await page.evaluate(async () => (await fetch('/api/cinemas/invalid/movies')).status), 400);
  assert.equal(await page.evaluate(async (id) => (await fetch(`/api/cinemas/${id}/movies`)).status, inactive.id), 404);
  await page.waitForSelector(`${movieSection} article`);
  assert.deepEqual(await page.$$eval(`${movieSection} article h3`, (items) => items.map((item) => item.textContent.trim())),
    movies.slice(0, 3).map(({ title }) => title));
  await page.click(enabled);
  assert.equal(await page.evaluate((key) => localStorage.getItem(key), prefKey), String(selected.id));
  await page.reload({ waitUntil: 'networkidle0' });
  await page.waitForSelector(preferred);
  await photo(page, 'preferred-cinema-movies');
  await goCinema(alternate.id);
  await page.click(enabled);
  assert.equal(await page.evaluate((key) => localStorage.getItem(key), prefKey), String(alternate.id));
  await page.click('button[aria-label="Find Nearby Cinemas"]');
  await page.type('input[aria-label="Search cinema or city"]', city);
  await clickText(page, '[role="dialog"] button', 'Use current location');
  await page.waitForFunction(() => document.querySelector('[aria-label="Cinema results"] article')?.innerText.includes('Nearest'));
  const ranked = await page.$$eval('[aria-label="Cinema results"] article', (items) => items.slice(0, 2).map((item) => item.innerText));
  assert.match(ranked[0], /Discovery Cinema[\s\S]*Nearest/);
  assert.match(ranked[1], /Alternate Cinema[\s\S]*Preferred/);
  await page.keyboard.press('Escape');
  await page.click(preferred);
  assert.equal(await page.evaluate((key) => localStorage.getItem(key), prefKey), null);
  await page.evaluate((key, id) => localStorage.setItem(key, String(id)), prefKey, inactive.id);
  await page.reload({ waitUntil: 'networkidle0' });
  await page.click('button[aria-label="Find Nearby Cinemas"]');
  await page.waitForFunction((key) => localStorage.getItem(key) === null, {}, prefKey);
  await page.keyboard.press('Escape');
  await goCinema(selected.id);
  await page.click(enabled);
  await page.click('button[aria-label="Find Nearby Cinemas"]');
  await page.type('input[aria-label="Search cinema or city"]', city);
  await clickText(page, '[role="dialog"] button', 'Use current location');
  await page.waitForFunction(() => document.querySelector('[aria-label="Cinema results"] article')?.innerText.includes('Nearest'));
  const nearest = await page.$eval('[aria-label="Cinema results"] article', (node) => node.innerText);
  assert.match(nearest, /Discovery Cinema[\s\S]*Nearest[\s\S]*Preferred/);
  await photo(page, 'nearby-preferred');
  await page.keyboard.press('Escape');
  await clickText(page, `${movieSection} article:first-child button`, 'Book Now');
  await page.waitForFunction((id) => location.pathname === `/movies/${id}`, {}, movies[0].id);
  const params = new URL(page.url()).searchParams;
  assert.equal(params.get('cinemaId'), String(selected.id));
  assert.equal(params.get('date'), date);
  await page.waitForSelector(`button[data-showtime-id="${first.id}"]`);
  assert.deepEqual(await page.$$eval('button[data-showtime-id]', (buttons) => buttons.map((button) => Number(button.dataset.showtimeId))), [first.id, duplicate.id]);
  assert.deepEqual(await page.$$eval('#book-tickets button[disabled][aria-pressed="true"]', (buttons) => buttons.map((button) => button.textContent.trim())),
    ['Discovery CinemaTest venue address']);
  await photo(page, 'cinema-showtimes');
  await page.click(`button[data-showtime-id="${first.id}"]`);
  await clickText(page, 'button', 'Continue to Seats');
  await page.waitForSelector('input[type="email"]');
  assert.equal(new URL(page.url()).searchParams.get('redirect'), `/booking?showtimeId=${first.id}`);
  await page.type('input[type="email"]', credentials.email);
  await page.type('input[type="password"]', credentials.password);
  await page.click('button[type="submit"]');
  await page.waitForSelector('button[aria-label^="Seat A1 "]');
  assert.equal(new URL(page.url()).searchParams.get('showtimeId'), String(first.id));
  await page.click('button[aria-label^="Seat A1 "]');
  await page.waitForSelector('button[aria-label="Remove seat A1"]');
  assert.equal(sceneRequests.length, 0);
  await clickText(page, 'button', 'View in 3D');
  await page.waitForSelector('dialog canvas');
  await page.waitForSelector('dialog [data-seat-availability="mine"]');
  assert.equal(sceneRequests.length, 1);
  await clickText(page, 'dialog button', 'Continue to Checkout');
  const scopedTicket = await payAndCheckTicket(page);

  await page.goto(`${origin}/movies/${movies[0].id}`, { waitUntil: 'networkidle0' });
  await page.waitForSelector(`select[aria-label="Select Location"] option[value="${city}"]`);
  await page.select('select[aria-label="Select Location"]', city);
  await clickText(page, '#book-tickets button', 'Alternate CinemaTest venue address');
  const originalDate = originalStart.toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
  await page.click(`button[data-date="${originalDate}"]`);
  await page.waitForSelector(`button[data-showtime-id="${original.id}"]`);
  await page.click(`button[data-showtime-id="${original.id}"]`);
  await clickText(page, 'button', 'Continue to Seats');
  await page.waitForSelector('button[aria-label^="Seat A1 "]');
  await page.click('button[aria-label^="Seat A1 "]');
  await page.waitForSelector('button[aria-label="Remove seat A1"]');
  await clickText(page, 'button', 'Continue to Payment');
  assert.notEqual(await payAndCheckTicket(page), scopedTicket);
  assert.deepEqual(errors, []);
  console.log('PASS cinema availability filters, deduplication, loading/error/retry/empty states, Pakistan date beyond the first week, preference replace/remove/refresh/inactive cleanup, distance ordering, scoped showtimes, guest login, lazy 3D and retained hold, original and cinema-based checkout and QR tickets.');
} finally {
  if (browser) await browser.close();
  if (frontend) await new Promise((resolve) => frontend.httpServer.close(resolve));
  if (backend) { backend.closeAllConnections(); await new Promise((resolve) => backend.close(resolve)); }
  try {
    if (user) {
      await pool.query('DELETE FROM payments WHERE user_id=$1', [user.id]);
      await pool.query('DELETE FROM bookings WHERE user_id=$1', [user.id]);
      await pool.query('DELETE FROM users WHERE id=$1', [user.id]);
    }
    if (cinemaIds.length) await pool.query('DELETE FROM cinemas WHERE id=ANY($1::int[])', [cinemaIds]);
  } finally {
    await pool.end();
  }
}
