import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import puppeteer from 'puppeteer';
import { createServer, preview } from 'vite';
import { adaptHallGrid } from '../src/components/auditorium/hallData.js';
import { buildAuditoriumLayout } from '../src/components/auditorium/auditoriumLayout.js';
import { formatPkr } from '../src/utils/formatters.js';
import { runAuditoriumBookingChecks } from './auditoriumBooking.scenario.js';

const frontendRoot = fileURLToPath(new URL('..', import.meta.url));
const screenshots = fileURLToPath(new URL('../../docs/screenshots/', import.meta.url));
const capture = process.argv.includes('--phase-d-screenshots');
const cameraRegression = process.argv.includes('--camera-regression');
const origin = 'http://localhost:5201';
const productionOrigin = 'http://localhost:5202';
process.env.NODE_ENV = 'test';
process.env.DB_NAME = 'cineview_test';
process.env.CLIENT_URL = origin;
process.env.PUBLIC_APP_URL = cameraRegression ? productionOrigin : origin;
if (cameraRegression) process.env.PORT = String(new URL(productionOrigin).port);
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'cineview-auditorium-'));
process.env.CINEVIEW_UPLOADS_DIR = path.join(temporary, 'uploads');
const requireBackend = createRequire(new URL('../../backend/package.json', import.meta.url));
const { pool } = requireBackend('./src/config/db');
const { createCinema, createHall, getHallLayout, updateHallLayout } = requireBackend('./src/services/adminCinemaService');
const { createAdminShowtime } = requireBackend('./src/services/adminShowtimeService');
const { registerUser } = requireBackend('./src/services/authService');
const credentials = { email: `auditorium-${randomUUID()}@example.com`, password: `View-${randomUUID()}!` };
const alternateCredentials = { email: `auditorium-${randomUUID()}@example.com`, password: `View-${randomUUID()}!` };
const dialog = 'dialog[open]';
const visualization = `${dialog} [data-seat-count]`;
const search = `${dialog} input[aria-label="Search seat identifier"]`;
const previewSeat = `${dialog} [data-preview-seat]`;
const canvas = `${visualization} canvas`;
let browser, dev, production, backend, cinema, user, competitorUser, desktop;
const errors = [];

async function settleFrame(page) {
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(resolve)))));
}

async function clickText(page, selector, label) {
  const element = await page.waitForFunction((selector, label) => [...document.querySelectorAll(selector)]
    .find((button) => !button.disabled && button.textContent.trim() === label), {}, selector, label);
  try {
    await element.asElement().click();
  } finally {
    await element.dispose();
  }
}

async function signIn(page, site, login = credentials) {
  await page.goto(`${site}/login`, { waitUntil: 'networkidle2' });
  const status = await page.evaluate(async (credentials) => (await fetch('/api/auth/login', {
    method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
    body: JSON.stringify(credentials),
  })).status, login);
  assert.equal(status, 200);
}

async function booking(page, site, screening) {
  await page.goto(`${site}/booking?showtimeId=${screening.id}`, { waitUntil: 'networkidle2' });
  await page.waitForSelector('button[aria-label^="Seat "]');
}

async function openPreview(page) {
  await clickText(page, 'button', 'View in 3D');
  await page.waitForSelector(dialog);
}

async function assertViewport(page) {
  const bounds = await page.$eval(`${visualization} canvas`, (node) => {
    const { x, y, width, height } = node.getBoundingClientRect();
    return [x, y, width - innerWidth, height - innerHeight];
  });
  assert.deepEqual(bounds, [0, 0, 0, 0]);
}

async function waitView(page, mode) {
  await page.waitForSelector(`${visualization}[data-preview-mode="${mode}"][data-camera-transition="false"] canvas`);
}

async function chooseSeat(page, label, keyboard = false) {
  await clickText(page, `${dialog} button`, 'Preview a seat');
  await page.type(search, label);
  if (keyboard) {
    await page.keyboard.press('ArrowDown');
    assert.equal(await page.evaluate(() => document.activeElement?.dataset.previewSeat), label);
    await page.keyboard.press('Enter');
  } else {
    await page.click(`${previewSeat}[data-preview-seat="${label}"]`);
  }
  await page.waitForFunction((label) => document.querySelector('dialog[open]')?.innerText.includes(`Seat ${label} preview`), {}, label);
  await waitView(page, 'seat');
}

const cameraPose = (page) => page.$eval(canvas, (node) => ({
  anchor: node.dataset.cameraAnchor.split(',').map(Number),
  fov: Number(node.dataset.cameraFov),
  angles: node.dataset.seatedAngles?.split(',').map(Number),
}));

async function mouseLook(page, dx, dy) {
  const x = dx > 0 ? 440 : 980;
  const y = 500;
  const before = await cameraPose(page);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + dx, y + dy, { steps: 5 });
  await page.mouse.up();
  await page.waitForFunction((selector, before, dx, dy) => {
    const [yaw, pitch] = document.querySelector(selector).dataset.seatedAngles.split(',').map(Number);
    const targetYaw = before[0] - dx * 0.0075;
    const targetPitch = Math.min(Math.PI * 0.35, Math.max(-Math.PI * 0.29, before[1] - dy * 0.0075));
    return Math.abs(Math.sin((yaw - targetYaw) / 2)) < 0.002 && Math.abs(pitch - targetPitch) < 0.003;
  }, {}, canvas, before.angles, dx, dy);
}

async function resetLook(page, expected) {
  await clickText(page, `${dialog} button`, 'Reset view');
  await page.waitForFunction((selector, angles) =>
    document.querySelector(selector).dataset.seatedAngles === angles.join(','), {}, canvas, expected.angles);
  assert.deepEqual(await cameraPose(page), expected);
}

async function viewLayout(page, screening, description) {
  const payload = await page.evaluate(async (id) => {
    const response = await fetch(`/api/showtimes/${id}/seats`);
    if (!response.ok) throw new Error(`Seat map API responded with ${response.status}`);
    return response.json();
  }, screening.id);
  const expected = description.seats.filter((seat) => seat.isActive && !seat.isAisle);
  assert.equal(payload.hallId, description.hall.id);
  assert.deepEqual(payload.seats.map(({ id }) => id), expected.map(({ id }) => id));
  assert.deepEqual(payload.layout.aisles, description.seats.filter((seat) => seat.isAisle).map(({ gridRow, gridCol }) => ({ gridRow, gridCol })));
  const layout = buildAuditoriumLayout(adaptHallGrid(description.hall, payload.seats, payload.layout));
  await page.waitForSelector(`${visualization} canvas`);
  await clickText(page, `${dialog} button`, 'Preview a seat');
  assert.equal(await page.$eval(visualization, (node) => Number(node.dataset.seatCount)), expected.length);
  assert.deepEqual(await page.$$eval(previewSeat, (nodes) => nodes.map((node) => node.dataset.previewSeat)),
    expected.map(({ rowLabel, seatNumber }) => `${rowLabel}${seatNumber}`));
  await page.keyboard.press('Escape');
  await page.waitForSelector(search, { hidden: true });
  assert.ok((await page.$eval(dialog, (node) => node.innerText)).includes(`${description.hall.cinemaName} · ${description.hall.name}`));
  await assertViewport(page);
  return layout;
}

async function photo(page, name) {
  if (!capture) return;
  await settleFrame(page);
  await page.screenshot({ captureBeyondViewport: false, path: path.join(screenshots, `module-8-phase-d-${name}.png`) });
}

async function frameHash(page) {
  await settleFrame(page);
  const bytes = Buffer.from(await page.screenshot({ captureBeyondViewport: false }));
  const { data, width, height } = PNG.sync.read(bytes);
  const hash = createHash('sha256');
  const samples = new Set();
  // The viewport belongs to the canvas. Omit the rows occupied by the floating controls.
  for (let y = Math.ceil(height * 0.15); y < height * 0.84; y++) {
    const row = data.subarray(y * width * 4, (y + 1) * width * 4);
    hash.update(row);
    for (let pixel = 0; pixel < row.length; pixel += 4 * 43) samples.add(row.readUInt32BE(pixel));
  }
  assert.ok(samples.size > 12, `Expected shaded WebGL geometry, found ${samples.size} sampled colors`);
  return hash.digest('hex');
}

try {
  const { rows: [database] } = await pool.query('SELECT current_database() AS name, host(inet_server_addr()) AS host');
  assert.equal(database.name, 'cineview_test');
  assert.ok(['127.0.0.1', '::1'].includes(database.host));
  console.log('Verified local cineview_test before creating auditorium fixtures.');
  const { rows: [movie] } = await pool.query("SELECT id, backdrop_path FROM movies WHERE slug = 'dune-part-two' AND status = 'now_showing'");
  assert.equal(movie.backdrop_path, '/images/movies/dune-part-two-backdrop.jpg');
  user = await registerUser({ fullName: 'Auditorium Reviewer', ...credentials });
  cinema = await createCinema({ name: 'CineView Auditorium Lab', city: randomUUID(), address: 'Test venue' });
  const flags = { cinemaId: cinema.id, supportedFormats: ['2D'] };
  const wide = await createHall({ ...flags, name: 'Grand Hall', totalRows: 10, totalCols: 14, aisleCols: [3, 10] });
  const compact = await createHall({ ...flags, name: 'Studio Hall', totalRows: 5, totalCols: 9, aisleCols: [4] });
  const gallery = await createHall({ ...flags, name: 'Gallery Hall', totalRows: 7, totalCols: 11, aisleCols: [2, 7] });
  const original = await getHallLayout(compact.id);
  const gap = original.seats.find((seat) => seat.gridRow === 1 && seat.gridCol === 2);
  const compactLayout = await updateHallLayout(compact.id, { seats: [{ id: gap.id, isActive: false }] });
  const wideLayout = await getHallLayout(wide.id);
  const galleryLayout = await getHallLayout(gallery.id);
  const startTime = new Date(Date.now() + 24 * 3600 * 1000).toISOString();
  const fixtures = { movieId: movie.id, startTime, screeningFormat: '2D', basePrice: 1000 };
  const wideScreening = await createAdminShowtime({ ...fixtures, hallId: wide.id });
  const compactScreening = await createAdminShowtime({ ...fixtures, hallId: compact.id });
  const galleryScreening = await createAdminShowtime({ ...fixtures, hallId: gallery.id });
  const app = requireBackend('./src/app');
  backend = await new Promise((resolve, reject) => {
    const server = app.listen(0, '127.0.0.1', () => resolve(server));
    server.once('error', reject);
  });
  const target = `http://127.0.0.1:${backend.address().port}`;
  const proxy = { '/api': target, '/uploads': target };
  if (cameraRegression) {
    dev = await createServer({
      root: frontendRoot,
      logLevel: 'silent',
      cacheDir: path.join(temporary, 'vite-cache'),
      optimizeDeps: {
        // Avoid a dependency-discovery reload when the test opens its first lazy scene.
        noDiscovery: true,
        include: [
          'react', 'react/jsx-runtime', 'react/jsx-dev-runtime', 'react-dom', 'react-dom/client', 'react-router-dom', 'lucide-react',
          '@react-three/fiber', 'three', 'three/addons/controls/OrbitControls.js', 'three/addons/geometries/RoundedBoxGeometry.js',
          'leaflet', 'react-leaflet',
        ],
      },
      server: { host: 'localhost', port: 5201, strictPort: true, proxy, hmr: false },
    });
    await dev.listen();
  }
  production = await preview({ root: frontendRoot, logLevel: 'silent', preview: {
    host: 'localhost', port: cameraRegression ? 5202 : 5201, strictPort: true, proxy,
  } });
  browser = await puppeteer.launch({ headless: process.env.CINEVIEW_HEADLESS_SHELL === '1' ? 'shell' : true, protocolTimeout: 35000,
    args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-watchdog'] });
  const page = desktop = await browser.newPage();
  await page.evaluateOnNewDocument(() => {
    window.auditoriumDraws = 0;
    window.previewEvents = [];
    for (const type of ['click', 'cancel', 'close', 'webglcontextlost']) {
      document.addEventListener(type, (event) => {
        const button = event.target.closest?.('dialog button');
        if (type === 'click' && !button) return;
        window.previewEvents.push([type, button?.getAttribute('aria-label') ?? button?.textContent.trim()]);
      }, true);
    }
    for (const method of ['drawElements', 'drawElementsInstanced', 'drawArrays', 'drawArraysInstanced']) {
      const draw = WebGL2RenderingContext.prototype[method];
      WebGL2RenderingContext.prototype[method] = function (...args) {
        window.auditoriumDraws++;
        return draw.apply(this, args);
      };
    }
  });
  page.setDefaultTimeout(20000);
  await page.setViewport({ width: 1460, height: 1000, deviceScaleFactor: 1 });
  await signIn(page, origin);
  let wideRoom;
  if (cameraRegression) {
  page.on('console', (entry) => { if (entry.type() === 'error') errors.push(entry.text()); });
  page.on('pageerror', (error) => errors.push(error.message));
  await booking(page, origin, wideScreening);
  const summary = 'button[aria-label="Remove seat A1"]';
  await page.click('button[aria-label^="Seat A2 "]');
  await page.waitForSelector('button[aria-label="Remove seat A2"]');
  await page.click('button[aria-label^="Seat A1 "]');
  await page.waitForSelector(summary);
  const holdState = () => page.evaluate(async (id) => {
    const { activeReservation, seats } = await (await fetch(`/api/showtimes/${id}/seats`)).json();
    return { reservation: activeReservation, held: seats.filter((seat) => seat.status === 'mine').map(({ id }) => id) };
  }, wideScreening.id);
  const hold = await holdState();
  assert.ok(hold.reservation.id && hold.reservation.expiresAt);
  assert.equal(hold.held.length, 2);
  assert.deepEqual(hold.reservation.seatIds, [...hold.held].reverse());
  await openPreview(page);
  await waitView(page, 'seat');
  assert.match(await page.$eval(dialog, (node) => node.innerText), /Seat A2 preview/);
  wideRoom = await viewLayout(page, wideScreening, wideLayout);
  assert.equal(wideRoom.seatsById.size, 120);
  await chooseSeat(page, 'A1', true);
  assert.match(await page.$eval(`${dialog} [data-seat-availability]`, (node) => node.innerText), /In your hold/);
  await page.evaluate((selector) => {
    window.transitionSamples = [];
    const view = document.querySelector(selector);
    const observer = new MutationObserver(() => window.transitionSamples.push(view.dataset.cameraTransition));
    observer.observe(view, { attributes: true, attributeFilter: ['data-camera-transition'] });
  }, visualization);
  await chooseSeat(page, 'E7');
  assert.deepEqual(await page.evaluate(() => window.transitionSamples), ['true', 'false']);
  const centered = [...wideRoom.seatsById.values()].find((seat) => seat.rowLabel === 'E' && seat.seatNumber === 7);
  assert.ok((await page.$eval(`${dialog} [data-seat-details]`, (node) => node.innerText)).includes(formatPkr(centered.price)));
  await page.waitForSelector(`${visualization}[data-screen-artwork="true"]`);
  const forward = await frameHash(page);
  const home = await cameraPose(page);
  assert.deepEqual(home.anchor, centered.camera.position);
  assert.equal(home.fov, 62);
  assert.equal(home.angles[2], 0);
  assert.ok(await page.evaluate(() => window.auditoriumDraws > 0));
  const idleDraws = await page.evaluate(async () => {
    const initial = window.auditoriumDraws;
    await new Promise((resolve) => setTimeout(resolve, 450));
    return window.auditoriumDraws - initial;
  });
  assert.equal(idleDraws, 0);
  const frames = [forward];
  for (const [dx, dy] of [[-170, 0], [170, 0], [415, 0], [0, -90], [0, 90]]) {
    await mouseLook(page, dx, dy);
    const changed = await cameraPose(page);
    assert.deepEqual(changed.anchor, home.anchor);
    assert.equal(changed.fov, home.fov);
    assert.equal(changed.angles[2], 0);
    frames.push(await frameHash(page));
    await resetLook(page, home);
  }
  assert.equal(new Set(frames).size, frames.length);
  await clickText(page, `${dialog} button`, 'Preview a seat');
  assert.equal(await page.$eval(`${previewSeat}[aria-current="true"]`, (node) => node.dataset.previewSeat), 'E7');
  await page.type(search, 'ZZ');
  assert.match(await page.$eval(`${dialog} section [role="status"]`, (node) => node.innerText), /No seats match/);
  await page.keyboard.press('Backspace');
  await page.keyboard.press('Backspace');
  await frameHash(page);
  await page.$eval(`${dialog} button[aria-expanded="true"]`, (node) => node.focus());
  await page.keyboard.press('Escape');
  await page.waitForSelector(search, { hidden: true });
  await waitView(page, 'seat');
  await clickText(page, `${dialog} button`, 'Inspect chair');
  await waitView(page, 'chair');
  assert.equal((await cameraPose(page)).angles, undefined);
  await clickText(page, `${dialog} button`, 'Seat POV');
  await waitView(page, 'seat');
  await chooseSeat(page, 'J7');
  assert.equal((await cameraPose(page)).fov, home.fov);
  await frameHash(page);
  await page.click(`${dialog} button[aria-label="Auditorium overview"]`);
  await waitView(page, 'overview');
  const overview = await frameHash(page);
  await chooseSeat(page, 'E7');
  assert.deepEqual(await cameraPose(page), home);
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await settleFrame(page);
  const animationCount = await page.evaluate(() => window.transitionSamples.length);
  await chooseSeat(page, 'E8');
  assert.equal(await page.evaluate(() => window.transitionSamples.length), animationCount);
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'no-preference' }]);
  await page.keyboard.press('Escape');
  await page.waitForSelector(dialog, { hidden: true });
  await page.waitForSelector(summary);
  assert.deepEqual(await holdState(), hold);
  await page.waitForFunction(() => document.activeElement?.textContent.trim() === 'View in 3D');
  console.log('PASS desktop anchored look in five directions, screen reset, seat transitions, reduced motion, selector and development chair inspection. Two seats and the original expiry were preserved.');
  console.log(`PERF SwiftShader: ${idleDraws} draws during 450 ms stationary in Seat POV.`);

  // Shorten only this isolated fixture hold to exercise the real expiry path while the dialog is open.
  const { rowCount } = await pool.query(
    "UPDATE seat_reservations SET expires_at = NOW() + INTERVAL '14 seconds' WHERE id = $1 AND user_id = $2 AND showtime_id = $3",
    [hold.reservation.id, user.id, wideScreening.id]);
  assert.equal(rowCount, 1);
  await booking(page, origin, wideScreening);
  await openPreview(page);
  await waitView(page, 'seat');
  assert.match(await page.$eval(dialog, (node) => node.innerText), /Seat A2 preview/);
  await page.waitForFunction(() => [...document.querySelectorAll('dialog[open] [role="status"]')]
    .some((node) => /seat hold has expired/i.test(node.textContent)), { timeout: 22000 });
  assert.equal(await page.$$eval(`${dialog} button`, (nodes) => nodes.find((button) =>
    button.textContent.trim() === 'Continue to Checkout').disabled), true);
  await page.waitForFunction(async (id) => !(await (await fetch(`/api/showtimes/${id}/seats`)).json()).activeReservation,
    { polling: 350 }, wideScreening.id);
  assert.deepEqual(await holdState(), { reservation: null, held: [] });
  await page.click(`${dialog} button[aria-label="Close preview"]`);
  await page.waitForSelector(summary, { hidden: true });
  console.log('PASS the authoritative hold expires during the preview and the seat map releases both seats.');

  await booking(page, origin, compactScreening);
  await openPreview(page);
  const compactRoom = await viewLayout(page, compactScreening, compactLayout);
  await waitView(page, 'overview');
  assert.equal(compactRoom.seatsById.size, 39);
  assert.equal(compactRoom.seatsById.has(gap.id), false);
  assert.equal(compactRoom.aisles.length, 5);
  assert.ok(compactRoom.room.width < wideRoom.room.width);
  assert.notEqual(await frameHash(page), overview);
  await chooseSeat(page, 'D4');
  const compactHome = await cameraPose(page);
  await mouseLook(page, 140, 55);
  assert.deepEqual((await cameraPose(page)).anchor, compactHome.anchor);
  await resetLook(page, compactHome);

  await page.setCacheEnabled(false);
  await page.setRequestInterception(true);
  let invalidArtworkLoaded = false;
  page.on('request', (request) => {
    if (new URL(request.url()).pathname !== movie.backdrop_path) return request.continue();
    invalidArtworkLoaded = true;
    return request.respond({ status: 200, contentType: 'image/jpeg', body: 'Unreadable artwork' });
  });
  await booking(page, origin, galleryScreening);
  await openPreview(page);
  const galleryRoom = await viewLayout(page, galleryScreening, galleryLayout);
  assert.equal(galleryRoom.seatsById.size, 63);
  assert.equal(galleryRoom.aisles.length, 14);
  assert.notEqual(await frameHash(page), overview);
  assert.equal(invalidArtworkLoaded, true);
  assert.equal(await page.$eval(visualization, (node) => node.dataset.screenArtwork), 'false');
  assert.deepEqual(errors, []);
  console.log('PASS three live hall configurations render exact chair IDs and labels, categories, aisles and the inactive gap. The live screen renders movie artwork and a neutral fallback when decoding fails.');

  const guestGraphics = await browser.newPage();
  await guestGraphics.evaluateOnNewDocument(() => {
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (kind, ...options) {
      return kind.startsWith('webgl') ? null : getContext.call(this, kind, ...options);
    };
  });
  await signIn(guestGraphics, origin);
  await booking(guestGraphics, origin, compactScreening);
  await guestGraphics.click('button[aria-label^="Seat A1 "]');
  await guestGraphics.waitForSelector(summary);
  await openPreview(guestGraphics);
  assert.match(await guestGraphics.$eval(`${dialog} [role="status"]`, (node) => node.innerText), /WebGL 2 is unavailable/);
  await guestGraphics.click(`${dialog} button[aria-label="Close preview"]`);
  await guestGraphics.waitForSelector(summary);
  await guestGraphics.click(summary);
  await guestGraphics.waitForSelector(summary, { hidden: true });
  console.log('PASS unsupported WebGL falls back to the working 2D reservation controls.');

  const builtPage = await browser.newPage();
  await builtPage.setViewport({ width: 412, height: 850, isMobile: true, hasTouch: true });
  const sceneRequests = [];
  const productionErrors = [];
  builtPage.on('console', (entry) => { if (entry.type() === 'error') productionErrors.push(entry.text()); });
  builtPage.on('pageerror', (error) => productionErrors.push(error.message));
  builtPage.on('request', (request) => { if (request.url().includes('/assets/AuditoriumScene-')) sceneRequests.push(request.url()); });
  // Both local previews use the same hostname and browser session cookie.
  await booking(builtPage, productionOrigin, compactScreening);
  assert.equal(sceneRequests.length, 0);
  await openPreview(builtPage);
  await builtPage.waitForSelector(`${visualization}[data-screen-artwork="true"] canvas`);
  await assertViewport(builtPage);
  await chooseSeat(builtPage, 'D4');
  const mobileHome = await frameHash(builtPage);
  const gesture = await builtPage.touchscreen.touchStart(145, 380);
  await gesture.move(205, 400);
  await gesture.move(300, 425);
  await gesture.end();
  assert.equal(await builtPage.evaluate(() => scrollY), 0);
  assert.notEqual(await frameHash(builtPage), mobileHome);
  await clickText(builtPage, `${dialog} button`, 'Reset view');
  await builtPage.waitForFunction(() => ![...document.querySelectorAll('dialog button')].some((button) => button.textContent.trim() === 'Inspect chair'));
  await new Promise((resolve) => setTimeout(resolve, 650));
  assert.equal(await frameHash(builtPage), mobileHome);
  assert.equal(sceneRequests.length, 1);
  assert.deepEqual(productionErrors, []);
  console.log('PASS the production mobile viewport renders Seat POV, touch drag moves the view without scrolling, and reset restores it. The lazy chunk loads on demand and chair inspection is absent.');

  await builtPage.close();
  await guestGraphics.close();
  } else {
    await booking(page, origin, wideScreening);
    const data = await page.evaluate(async (id) => (await (await fetch(`/api/showtimes/${id}/seats`)).json()), wideScreening.id);
    wideRoom = buildAuditoriumLayout(adaptHallGrid(wideLayout.hall, data.seats, data.layout));
  }
  await page.close();
  const bookingOrigin = cameraRegression ? productionOrigin : origin;
  competitorUser = await registerUser({ fullName: 'Second Auditorium Reviewer', ...alternateCredentials });
  const isolated = await browser.createBrowserContext();
  const competitor = await isolated.newPage();
  await signIn(competitor, bookingOrigin, alternateCredentials);
  const bookingPage = desktop = await browser.newPage();
  await bookingPage.setViewport(capture ? { width: 1460, height: 1000 } : { width: 1080, height: 800 });
  await bookingPage.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  const bookingErrors = [];
  bookingPage.on('console', (entry) => { if (entry.type() === 'error' && !entry.text().includes('409 (Conflict)')) bookingErrors.push(entry.text()); });
  bookingPage.on('pageerror', (error) => bookingErrors.push(error.message));
  await runAuditoriumBookingChecks({ page: bookingPage, mobile: await browser.newPage(), competitor, screening: wideScreening,
    layout: wideRoom, origin: bookingOrigin, booking, openPreview, clickText, waitView, chooseSeat, photo, frameHash,
    checkInteractions: capture || cameraRegression || process.argv.includes('--chair-interactions'),
    expiryScreening: compactScreening, shortenHold: async (id) => {
      const { rowCount } = await pool.query(
        "UPDATE seat_reservations SET expires_at = NOW() + INTERVAL '22 seconds' WHERE id = $1 AND user_id = $2 AND showtime_id = $3",
        [id, user.id, compactScreening.id]);
      assert.equal(rowCount, 1);
    } });
  assert.deepEqual(bookingErrors, []);
} catch (error) {
  if (desktop) {
    const diagnostic = await desktop.evaluate((selector) => ({
      path: location.pathname,
      status: [...document.querySelectorAll('main :is(h1, [role="alert"], [role="status"])')].map((element) => element.textContent),
      dialogOpen: Boolean(document.querySelector('dialog[open]')),
      view: document.querySelector(selector)?.dataset.previewMode,
      transitioning: document.querySelector(selector)?.dataset.cameraTransition,
      recentEvents: window.previewEvents?.slice(-14),
    }), visualization).catch(() => null);
    console.error('Desktop preview state:', diagnostic, errors);
  }
  throw error;
} finally {
  try {
    if (browser) await browser.close();
    if (dev) await dev.close();
    if (production) await new Promise((resolve) => production.httpServer.close(resolve));
    if (backend) { backend.closeAllConnections(); await new Promise((resolve) => backend.close(resolve)); }
  } finally {
    try {
      const ids = [user, competitorUser].filter(Boolean).map((account) => account.id);
      if (ids.length) {
        await pool.query('DELETE FROM payments WHERE user_id = ANY($1::int[])', [ids]);
        await pool.query('DELETE FROM bookings WHERE user_id = ANY($1::int[])', [ids]);
        await pool.query('DELETE FROM users WHERE id = ANY($1::int[])', [ids]);
      }
      if (cinema) await pool.query('DELETE FROM cinemas WHERE id = $1', [cinema.id]);
    } finally {
      await pool.end();
      fs.rmSync(temporary, { recursive: true, force: true });
    }
  }
}
