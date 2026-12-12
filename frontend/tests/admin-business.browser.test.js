import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';
import { preview } from 'vite';

const origin = 'http://localhost:5217';
const root = fileURLToPath(new URL('..', import.meta.url));
const capture = process.argv.includes('--artifacts');
const pdfReviewDir = process.env.CINEVIEW_PDF_REVIEW_DIR;
process.env.NODE_ENV = 'test';
process.env.DB_NAME = 'cineview_test';
process.env.CLIENT_URL = origin;
const backendRequire = createRequire(new URL('../../backend/package.json', import.meta.url));
const { pool } = backendRequire('./src/config/db');
const { hash } = backendRequire('bcrypt');
const { createCinema, updateCinema, createHall, getHallLayout } = backendRequire('./src/services/adminCinemaService');
const { createAdminShowtime } = backendRequire('./src/services/adminShowtimeService');
const { createReservation } = backendRequire('./src/services/reservationService');
const { simulatePayment } = backendRequire('./src/services/paymentService');
const { cancelBooking } = backendRequire('./src/services/bookingCancellationService');
const businessTag = randomUUID().slice(0, 8);
const password = 'Test-' + randomUUID();
const users = [];
const temporary = await mkdtemp(join(tmpdir(), 'cineview-phase-c-'));
let cinema, backend, frontend, browser;
let reviewMovie;
let stage = 'setup and authorization';
const reviewVenues = [];

const dateFormatter = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit' });
const date = (days) => dateFormatter.format(new Date(Date.now() + days * 86400000));
const pkr = (value) => 'PKR ' + Number(value).toLocaleString('en-PK');
const ref = (booking) => booking.bookingReference;

async function account(fullName, role) {
  const email = `phase-c-${businessTag}-${users.length}@example.test`;
  const { rows: [user] } = await pool.query('INSERT INTO users (full_name,email,password_hash,role) VALUES ($1,$2,$3,$4) RETURNING id',
    [fullName, email, await hash(password, 4), role]);
  users.push(user.id);
  return { ...user, email, fullName };
}

function api(page, url, options) {
  return page.evaluate(async (url, options) => {
    const response = await fetch(url, options);
    return { status: response.status, data: await response.json().catch(() => null) };
  }, url, options);
}

function text(page, selector, value) {
  return page.waitForFunction((selector, value) => [...document.querySelectorAll(selector)]
    .some((element) => element.textContent.includes(value)), {}, selector, value);
}

async function clickText(page, selector, value) {
  const handle = await page.waitForFunction((selector, value) => [...document.querySelectorAll(selector)]
    .find((element) => element.textContent.trim() === value && !element.disabled), {}, selector, value);
  try { await handle.asElement().click(); } finally { await handle.dispose(); }
}

async function choose(page, label, value) {
  const select = await page.waitForFunction((label) => [...document.querySelectorAll('label')].find((element) =>
    element.firstElementChild?.textContent === label)?.querySelector('select'), {}, label);
  try { assert.deepEqual(await select.asElement().select(String(value)), [String(value)]); } finally { await select.dispose(); }
}

async function photo(page, label) {
  if (!capture) return;
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.querySelectorAll('table img')].map((image) => {
      image.loading = 'eager';
      return image.decode().catch(() => {});
    }));
    window.scrollTo(0, 0);
  });
  await page.screenshot({ fullPage: true, path: fileURLToPath(new URL(`../../docs/screenshots/module-10-phase-c-${label}.png`, import.meta.url)) });
}

async function download(page, format, reportRange) {
  const suffix = format === 'pdf' ? '/pdf' : '';
  await page.waitForSelector('.admin-report-export summary[aria-disabled="false"]');
  await page.click('.admin-report-export summary');
  await page.waitForSelector('.admin-report-export[open]', { timeout: 5000 });
  const [response] = await Promise.all([
    page.waitForResponse((response) => new URL(response.url()).pathname === '/api/admin/reports/export' + suffix),
    clickText(page, '.admin-report-export[open] button', 'Export as ' + format.toUpperCase()),
  ]);
  assert.equal(response.status(), 200);
  const filename = `cineview-report-${reportRange.startDate}_to_${reportRange.endDate}.${format}`;
  assert.equal(response.headers()['content-disposition'], `attachment; filename="${filename}"`);
  await text(page, '.capsule-toast', 'Report ' + format.toUpperCase() + ' downloaded');
  const deadline = Date.now() + 10000;
  while (Date.now() < deadline) {
    try { return await readFile(join(temporary, filename)); }
    catch (error) {
      if (error.code !== 'ENOENT') throw error;
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
  }
  throw new Error(`Browser did not save ${filename}`);
}

async function savePdfReviewCases(page, from, to) {
  const { rows: [movie] } = await pool.query(
    `INSERT INTO movies (title, slug, description, duration_minutes, release_date, age_rating, poster_path, backdrop_path)
     VALUES ('CineView Pagination Review', $1, 'PDF verification fixture', 90, $2, 'PG', '/images/movies/missing-review-poster.jpg', '/images/movies/missing-review-backdrop.jpg')
     RETURNING id`, ['pdf-review-' + businessTag, from]
  );
  reviewMovie = movie.id;
  const query = new URLSearchParams({ startDate: from, endDate: to, movieId: movie.id });
  const saveCase = async (name) => {
    const response = await page.evaluate(async (url) => {
      const result = await fetch(url);
      return { status: result.status, bytes: Array.from(new Uint8Array(await result.arrayBuffer())) };
    }, '/api/admin/reports/export/pdf?' + query);
    assert.equal(response.status, 200);
    const bytes = Buffer.from(response.bytes);
    assert.match(bytes.subarray(0, 8).toString(), /^%PDF-/);
    await writeFile(join(pdfReviewDir, name + '.pdf'), bytes);
    return [...bytes.toString('latin1').matchAll(/\/Type \/Page\b/g)].length;
  };
  assert.equal(await saveCase('empty'), 2);

  const { rows: venues } = await pool.query(
    `INSERT INTO cinemas (name, city, address)
     SELECT 'Review Cinema ' || n || ' at the Historic Exhibition and Performance Centre', 'Review District', 'Isolated PDF test venue'
       FROM generate_series(1, 43) AS n
     RETURNING id`
  );
  reviewVenues.push(...venues.map(({ id }) => id));
  const { rows: halls } = await pool.query(
    `INSERT INTO cinema_halls (cinema_id, name, total_rows, total_cols)
     SELECT id, 'Auditorium 1', 1, 4 FROM unnest($1::int[]) AS id RETURNING id`, [reviewVenues]
  );
  const hallIds = halls.map(({ id }) => id);
  await pool.query(
    `INSERT INTO hall_seats (hall_id, category_id, row_label, seat_number, grid_row, grid_col)
     SELECT h.id, sc.id, 'A', seat, 1, seat
       FROM unnest($1::int[]) h(id) CROSS JOIN generate_series(1, 4) AS seat
       CROSS JOIN seat_categories sc WHERE sc.slug = 'standard'`, [hallIds]
  );
  await pool.query(
    `INSERT INTO showtimes (movie_id, hall_id, start_time, end_time, base_price, screening_format)
     SELECT $1, id, ($3::date + TIME '18:00') AT TIME ZONE 'Asia/Karachi',
            ($3::date + TIME '19:30') AT TIME ZONE 'Asia/Karachi', 1000, '2D'
       FROM unnest($2::int[]) AS id`, [movie.id, hallIds, from]
  );
  const { status, data } = await api(page, '/api/admin/reports?' + query);
  assert.equal(status, 200);
  assert.equal(data.kpis.showtimes, 43);
  assert.equal(data.topCinemas.length, 43);
  assert.ok(await saveCase('large') >= 4);
}

try {
  const { rows: [target] } = await pool.query('SELECT current_database() AS name, host(inet_server_addr()) AS host');
  assert.equal(target.name, 'cineview_test');
  assert.ok(['127.0.0.1', '::1'].includes(target.host));
  const admin = await account('Amina Khan', 'admin');
  const customerNames = ['Farah Siddiqui', 'Zain Mahmood', 'Sana Qureshi', 'Areeba Khan', 'Hassan Ali', 'Fatima Malik'];
  const customers = [];
  for (const name of customerNames) customers.push(await account(name, 'user'));
  const { rows: films } = await pool.query("SELECT id FROM movies WHERE status='now_showing' ORDER BY id LIMIT 3");
  assert.equal(films.length, 3);
  const originalAddress = 'Screening level, Main Boulevard, Lahore';
  cinema = await createCinema({ name: 'CineView Business Test Cinema', city: 'Lahore ' + businessTag, address: originalAddress });
  const formats = ['2D', '3D', 'IMAX 3D'];
  const hall = await createHall({ cinemaId: cinema.id, name: 'Premiere Auditorium', totalRows: 6, totalCols: 8, supportedFormats: formats });
  const { seats } = await getHallLayout(hall.id);
  const active = seats.filter((seat) => seat.isActive && !seat.isAisle);
  const screenings = [];
  for (const [index, movie] of films.entries()) {
    screenings.push(await createAdminShowtime({ movieId: movie.id, hallId: hall.id, screeningFormat: formats[index],
      startTime: new Date(Date.now() + (index + 2) * 86400000).toISOString(), basePrice: 1000 }));
  }
  const created = [];
  const seatsPerBooking = [1, 3, 2, 4, 1, 2];
  const recordedDays = [6, 4, 3, 1, 0, 2];
  for (const [index, customer] of customers.entries()) {
    const screening = screenings[index % screenings.length];
    const selected = active.slice(index * 4, index * 4 + seatsPerBooking[index]).map(({ id }) => id);
    const hold = await createReservation(customer.id, screening.id, selected);
    const payment = await simulatePayment({ userId: customer.id, reservationId: hold.reservationId,
      paymentMethod: 'jazzcash', idempotencyKey: randomUUID(),
      paymentDetails: { mobileNumber: '03000000001', verificationCode: '123456' } });
    assert.equal(payment.success, true);
    created.push(payment.booking);
    await pool.query("UPDATE bookings SET created_at = NOW() - $2::int * INTERVAL '1 day' WHERE booking_reference=$1",
      [ref(payment.booking), recordedDays[index]]);
    await pool.query("UPDATE payments SET created_at = NOW() - $2::int * INTERVAL '1 day' WHERE user_id=$1",
      [customer.id, recordedDays[index]]);
  }
  const cancelled = created.at(-1);
  const refund = await cancelBooking(ref(cancelled), customers.at(-1).id);
  assert.equal(refund.cancellation.refundAmount, cancelled.totalAmount);
  for (const [index, screening] of screenings.entries()) {
    await pool.query("UPDATE showtimes SET start_time=NOW()-($2::int * interval '1 day'), end_time=NOW()-($2::int * interval '1 day')+interval '3 hours' WHERE id=$1",
      [screening.id, index + 1]);
  }
  await updateCinema(cinema.id, { address: 'Updated address for the cinema record' });

  backend = await new Promise((resolve) => {
    const listener = backendRequire('./src/app').listen(0, '127.0.0.1', () => resolve(listener));
  });
  const proxy = `http://127.0.0.1:${backend.address().port}`;
  frontend = await preview({ root, logLevel: 'silent', preview: { host: 'localhost', port: 5217, strictPort: true,
    proxy: { '/api': proxy, '/uploads': proxy } } });
  browser = await puppeteer.launch({ headless: process.env.CINEVIEW_HEADLESS_SHELL === '1' ? 'shell' : true, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setRequestInterception(true);
  page.on('request', (request) => {
    const url = request.url();
    return url.startsWith(origin + '/') || url.startsWith('blob:') ? request.continue() : request.abort();
  });
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  const client = await page.createCDPSession();
  await client.send('Browser.setDownloadBehavior', { behavior: 'allow', downloadPath: temporary });
  const visit = (pathname) => page.goto(origin + pathname, { waitUntil: 'domcontentloaded' });
  await visit('/admin/reports');
  await page.waitForSelector('input[type="email"]');
  assert.equal((await api(page, '/api/admin/reports/export/pdf')).status, 401);
  const csrf = { 'X-Requested-With': 'XMLHttpRequest', 'Content-Type': 'application/json' };
  const login = (user) => api(page, '/api/auth/login', { method: 'POST', headers: csrf, body: JSON.stringify({ email: user.email, password }) });
  assert.equal((await login(customers[0])).status, 200);
  assert.equal((await api(page, '/api/admin/reports/export/pdf')).status, 403);
  assert.equal((await api(page, '/api/admin/reports/export')).status, 403);
  assert.equal((await login(admin)).status, 200);

  stage = 'user activation and deactivation';
  await visit('/admin/users');
  await page.waitForSelector('main table');
  await photo(page, 'users');
  await page.type('input[type="search"]', customers[0].email);
  await text(page, 'tbody', customers[0].fullName);
  await page.locator(`[aria-label="View ${customers[0].fullName}"]`).click();
  await text(page, 'dialog[open]', 'Recent booking history');
  await page.keyboard.press('Escape');
  await clickText(page, '[aria-label="Quick account filters"] button', 'Active');
  await page.locator(`[aria-label="Deactivate ${customers[0].fullName}"]`).click();
  await clickText(page, 'dialog[open] button', 'Confirm');
  await text(page, '.capsule-toast', 'Account deactivated');
  await clickText(page, '[aria-label="Quick account filters"] button', 'Inactive');
  await page.locator(`[aria-label="Activate ${customers[0].fullName}"]`).click();
  await clickText(page, 'dialog[open] button', 'Confirm');
  await text(page, '.capsule-toast', 'Account activated');
  assert.equal((await api(page, '/api/admin/users/' + admin.id + '/status',
    { method: 'PATCH', headers: csrf, body: '{"isActive":false}' })).status, 400);

  stage = 'booking snapshots';
  await visit('/admin/bookings');
  await page.waitForSelector('main table');
  await page.type('input[type="search"]', 'phase-c-' + businessTag);
  await text(page, 'tbody', ref(created[0]));
  await page.waitForFunction((count) => document.querySelectorAll('tbody tr').length === count, {}, created.length);
  await photo(page, 'bookings');
  await page.focus('input[type="search"]');
  await page.keyboard.down('Control');
  await page.keyboard.press('a');
  await page.keyboard.up('Control');
  await page.type('input[type="search"]', ref(created[0]));
  await page.waitForFunction((reference) => document.querySelectorAll('tbody tr').length === 1 &&
    document.querySelector('tbody')?.textContent.includes(reference), {}, ref(created[0]));
  await page.locator(`[aria-label="View booking ${ref(created[0])}"]`).click();
  await text(page, 'main', originalAddress);
  await page.reload();
  await text(page, 'main', originalAddress);
  assert.match(page.url(), /\/admin\/bookings\/CV-/);
  await page.waitForSelector('a[href^="/tickets/"]');
  await photo(page, 'booking-detail');
  await clickText(page, 'main a', 'Back to bookings');
  await page.waitForFunction((reference) => document.querySelector('main input[type="search"]')?.value === reference, {}, ref(created[0]));
  await page.locator(`[aria-label="View booking ${ref(created[0])}"]`).click();
  await page.locator('nav[aria-label="Breadcrumb"] a[href="/admin/bookings"]').click();
  await page.waitForFunction((reference) => document.querySelector('main input[type="search"]')?.value === reference, {}, ref(created[0]));
  await visit('/admin/bookings?booking=' + ref(cancelled));
  await text(page, 'main', 'Simulated refund');
  assert.equal(await page.$('main a[href^="/tickets/"]'), null);

  stage = 'report filters';
  await visit('/admin/reports');
  await text(page, 'main h2', 'Net revenue trend');
  await choose(page, 'Cinema', cinema.id);
  const sevenDays = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === '/api/admin/reports' && url.searchParams.get('startDate') === date(-6);
  });
  await choose(page, 'Date range (PKT)', '7');
  assert.equal((await (await sevenDays).json()).trend.length, 7);
  const movieFilter = page.waitForResponse((response) => new URL(response.url()).searchParams.get('movieId') === String(films[0].id));
  await choose(page, 'Movie', films[0].id);
  assert.deepEqual((await (await movieFilter).json()).topMovies.map(({ id }) => id), [films[0].id]);
  await choose(page, 'Movie', '');
  const query = new URLSearchParams({ cinemaId: cinema.id, startDate: date(-6), endDate: date(0) });
  const { status, data: report } = await api(page, '/api/admin/reports?' + query);
  assert.equal(status, 200);
  const gross = created.reduce((sum, booking) => sum + booking.totalAmount, 0);
  assert.equal(report.kpis.grossPayments, gross);
  assert.equal(report.kpis.simulatedRefunds, cancelled.totalAmount);
  assert.equal(report.kpis.totalRevenue, gross - cancelled.totalAmount);
  assert.equal(report.kpis.totalBookings, created.length - 1);
  assert.equal(report.kpis.ticketsSold, seatsPerBooking.slice(0, -1).reduce((sum, count) => sum + count, 0));
  assert.equal(report.kpis.showtimes, 3);
  assert.equal(report.statusDistribution.cancelled, 1);
  assert.equal(report.paymentDistribution.succeeded, created.length);
  assert.equal(report.trend.reduce((sum, item) => sum + item.revenue, 0), report.kpis.totalRevenue);
  assert.equal(report.trend.find((point) => point.date === date(0)).simulatedRefunds, cancelled.totalAmount);
  await text(page, '.admin-report-totals', pkr(gross));
  await clickText(page, '.admin-business-quick-filters button', 'Tickets');
  await page.focus('[aria-label^="tickets trend"]');
  await page.keyboard.press('ArrowRight');
  await page.waitForSelector('[aria-label^="tickets trend"] [role="status"]');
  await clickText(page, '.admin-business-quick-filters button', 'Revenue');
  await photo(page, 'reports');

  stage = 'CSV download';
  const csv = (await download(page, 'csv', report.range)).toString('utf8');
  const summary = csv.split('\r\n')[1].split(',');
  for (const [column, key] of [[3, 'totalBookings'], [4, 'totalRevenue'], [5, 'avgOccupancy'], [10, 'grossPayments'], [11, 'simulatedRefunds'], [12, 'ticketsSold'], [13, 'showtimes']]) {
    assert.equal(Number(summary[column]), report.kpis[key]);
  }
  assert.equal(csv.includes(customers[0].email), false);
  stage = 'PDF download';
  const pdf = await download(page, 'pdf', report.range);
  assert.match(pdf.subarray(0, 8).toString(), /^%PDF-/);
  if (capture || pdfReviewDir) {
    await writeFile(fileURLToPath(new URL('../../docs/CineView-sample-analytics-report.pdf', import.meta.url)), pdf);
    console.log('Sample report expected figures ' + JSON.stringify(report.kpis));
  }
  if (pdfReviewDir) await savePdfReviewCases(page, date(-6), date(0));
  stage = 'failed export and capsule retry';
  await page.waitForSelector('.admin-report-export summary[aria-disabled="false"]');
  await page.evaluate(() => {
    const originalFetch = window.fetch;
    window.fetch = (input, options) => {
      if (!String(input).startsWith('/api/admin/reports/export/pdf?')) return originalFetch(input, options);
      window.fetch = originalFetch;
      return Promise.resolve(new Response(JSON.stringify({ message: 'Report export temporarily unavailable.' }), {
        status: 503,
        headers: { 'Content-Type': 'application/json' },
      }));
    };
  });
  await page.focus('.admin-report-export summary');
  await page.keyboard.press('Enter');
  await page.waitForSelector('.admin-report-export[open]');
  await page.keyboard.press('Tab');
  assert.equal(await page.evaluate(() => document.activeElement.textContent.trim()), 'Export as PDF');
  await page.keyboard.press('Enter');
  await text(page, '.capsule-toast [role="alert"]', 'Report export temporarily unavailable.');
  const retriedExport = page.waitForResponse((response) => new URL(response.url()).pathname === '/api/admin/reports/export/pdf');
  await clickText(page, '.capsule-toast[data-tone=error] button', 'Retry');
  assert.equal((await retriedExport).status(), 200);
  await text(page, '.capsule-toast[data-tone=success]', 'Report PDF downloaded');
  assert.deepEqual(errors, []);
  console.log('PASS business pages, account activation and protection, booking snapshots, PKT report data, and filtered CSV/PDF browser downloads');
} catch (failure) {
  console.error(`Admin business regression failed at ${stage}.`);
  throw failure;
} finally {
  await browser?.close();
  if (frontend) await new Promise((resolve) => frontend.httpServer.close(resolve));
  if (backend) { backend.closeAllConnections(); await new Promise((resolve) => backend.close(resolve)); }
  try {
    if (users.length) {
      await pool.query('DELETE FROM payments WHERE user_id=ANY($1::int[])', [users]);
      await pool.query('DELETE FROM bookings WHERE user_id=ANY($1::int[])', [users]);
      await pool.query('DELETE FROM users WHERE id=ANY($1::int[])', [users]);
    }
    if (cinema) await pool.query('DELETE FROM cinemas WHERE id=$1', [cinema.id]);
    if (reviewVenues.length) await pool.query('DELETE FROM cinemas WHERE id=ANY($1::int[])', [reviewVenues]);
    if (reviewMovie) await pool.query('DELETE FROM movies WHERE id=$1', [reviewMovie]);
  } finally {
    await pool.end();
    await rm(temporary, { recursive: true, force: true });
  }
}
