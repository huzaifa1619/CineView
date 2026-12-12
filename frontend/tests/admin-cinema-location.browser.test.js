import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { mkdtempSync, readdirSync, rmdirSync, unlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';
import { preview } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const shots = fileURLToPath(new URL('../../docs/screenshots/', import.meta.url));
const origin = 'http://localhost:5211';
const uploads = mkdtempSync(path.join(tmpdir(), 'cineview-location-browser-'));
process.env.NODE_ENV = 'test';
process.env.DB_NAME = 'cineview_test';
process.env.CLIENT_URL = origin;
process.env.CINEVIEW_UPLOADS_DIR = uploads;
const requireBackend = createRequire(new URL('../../backend/package.json', import.meta.url));
const { pool } = requireBackend('./src/config/db');
const bcrypt = requireBackend('bcrypt');
const uid = randomUUID().slice(0, 8);
const venueName = `Location Review ${uid}`;
const cityName = `Test City ${uid}`;
const password = randomUUID();
const users = [];
let venueId, backend, frontend, browser;
const dialog = 'form.admin-cinema-form';
const marker = `${dialog} .cv-cinema-map-pin`;
const tile = '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><path fill="#e8e4dc" d="M0 0h256v256H0z"/><path fill="#c7dcb9" d="M150 23h76v87h-76z"/><path stroke="#fff" stroke-width="9" d="M0 52h256M47 0v256M130 0v256M225 0v256M0 183h256"/><path stroke="#f5d988" stroke-width="12" d="M0 231l256-83"/></svg>';
const capture = process.argv.includes('--screenshots');

async function clickText(page, selector, label) {
  const handle = await page.waitForFunction((css, text) =>
    [...document.querySelectorAll(css)].find((node) => node.textContent.trim() === text), {}, selector, label);
  try { await handle.asElement().click(); } finally { await handle.dispose(); }
}

const values = (page) => page.$$eval(`${dialog} input[inputmode="decimal"]`, (nodes) => nodes.map((node) => node.value));
async function setInput(page, selector, value) {
  await page.$eval(selector, (node) => { node.focus(); node.select(); });
  await page.keyboard.press('Backspace');
  if (value) await page.type(selector, value);
}
async function api(page, url, options) {
  return page.evaluate(async (route, init) => {
    const response = await fetch(route, init);
    return { status: response.status, body: await response.json() };
  }, url, options);
}
const waitText = (page, selector, text) => page.waitForFunction((css, value) =>
  document.querySelector(css)?.textContent.includes(value), {}, selector, text);

async function account(role) {
  const email = `cinema-editor-${role}-${uid}@example.test`;
  const { rows: [user] } = await pool.query(
    'INSERT INTO users (full_name,email,password_hash,role) VALUES ($1,$2,$3,$4) RETURNING id',
    ['Location Reviewer', email, await bcrypt.hash(password, 4), role]
  );
  users.push(user.id);
  return email;
}
const csrf = { 'X-Requested-With': 'XMLHttpRequest', 'Content-Type': 'application/json' };
async function login(page, email) {
  assert.equal((await api(page, '/api/auth/login', { method: 'POST', headers: csrf, body: JSON.stringify({ email, password }) })).status, 200);
}
async function screenshot(page, name) {
  if (capture) await page.screenshot({ fullPage: true, path: path.join(shots, `module-10-phase-b-${name}.png`) });
}

try {
  const { rows: [db] } = await pool.query('SELECT current_database() AS name, host(inet_server_addr()) AS host');
  assert.equal(db.name, 'cineview_test');
  assert.ok(['127.0.0.1', '::1'].includes(db.host));
  const admin = await account('admin');
  const customer = await account('user');
  const app = requireBackend('./src/app');
  backend = await new Promise((resolve) => {
    const listening = app.listen(0, '127.0.0.1', () => resolve(listening));
  });
  const proxy = `http://127.0.0.1:${backend.address().port}`;
  frontend = await preview({ root, logLevel: 'silent', preview: { host: 'localhost', port: 5211, strictPort: true, proxy: { '/api': proxy, '/uploads': proxy } } });
  browser = await puppeteer.launch({ headless: process.env.CINEVIEW_HEADLESS_SHELL === '1' ? 'shell' : true, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  await page.setViewport({ width: 1440, height: 1050 });
  await page.setRequestInterception(true);
  let failTiles = false;
  page.on('request', (request) => new URL(request.url()).hostname === 'tile.openstreetmap.org'
    ? request.respond(failTiles ? { status: 503 } : { status: 200, contentType: 'image/svg+xml', body: tile }) : request.continue());
  await page.evaluateOnNewDocument(() => {
    window.locationMode = 'denied';
    window.locationCalls = 0;
    Object.defineProperty(navigator, 'geolocation', { value: {
      getCurrentPosition(success, failure) {
        window.locationCalls++;
        if (window.locationMode === 'denied') failure({ code: 1 });
        else success({ coords: { latitude: 32.1, longitude: 72.25, accuracy: 20 } });
      },
    } });
  });
  await page.goto(origin, { waitUntil: 'networkidle0' });
  assert.equal((await api(page, '/api/admin/cinemas')).status, 401);
  await page.goto(`${origin}/admin/cinemas`, { waitUntil: 'networkidle0' });
  assert.equal(new URL(page.url()).searchParams.get('redirect'), '/admin/cinemas');
  const guestContext = await browser.createBrowserContext();
  const userPage = await guestContext.newPage();
  await userPage.goto(origin);
  await login(userPage, customer);
  assert.equal((await api(userPage, '/api/admin/cinemas', { method: 'POST', headers: csrf, body: '{}' })).status, 403);
  await userPage.goto(`${origin}/admin/cinemas`, { waitUntil: 'networkidle0' });
  assert.equal(new URL(userPage.url()).pathname, '/');
  await guestContext.close();
  await login(page, admin);
  for (const [slug, heading] of Object.entries({ dashboard: 'Welcome back', movies: 'Movies', showtimes: 'Showtimes',
    bookings: 'Bookings', users: 'Users', reports: 'Reports & Analytics' })) {
    await page.goto(`${origin}/admin/${slug}`, { waitUntil: 'networkidle0' });
    await waitText(page, 'h1', heading);
  }
  await page.goto(`${origin}/admin/cinemas`, { waitUntil: 'networkidle0' });
  await clickText(page, 'a', 'Add Cinema');
  await page.waitForSelector(`${dialog} .leaflet-tile-loaded`);
  assert.deepEqual(await values(page), ['', '']);
  assert.equal(await page.$(marker), null);
  assert.equal(await page.evaluate(() => window.locationCalls), 0);
  assert.equal(await page.$$eval(`${dialog} fieldset fieldset input:checked`, (nodes) => nodes.length), 0);
  await clickText(page, 'main a', 'Back');
  await page.waitForSelector(dialog, { hidden: true });
  await clickText(page, 'a', 'Add Cinema');
  await page.waitForSelector(`${dialog} .leaflet-tile-loaded`);
  await screenshot(page, 'add-cinema');

  await page.type('#cinema-name', venueName);
  await page.type('#cinema-city', cityName);
  await page.type('#cinema-address', '10 Fixture Market');
  await page.type('#cinema-phone', '051 555 0100');
  const map = await page.$(`${dialog} .cv-cinema-map`);
  await map.evaluate((node) => node.scrollIntoView({ block: 'center' }));
  const point = await map.boundingBox();
  await page.mouse.click(point.x + point.width / 2, point.y + point.height / 2);
  await page.waitForSelector(marker);
  const clicked = await values(page);
  assert.ok(clicked.every(Boolean));
  const pinNode = await page.waitForSelector(`${marker}.leaflet-marker-draggable`);
  await pinNode.evaluate((node) => node.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' }));
  const pin = await pinNode.boundingBox();
  const x = pin.x + pin.width / 2;
  const y = pin.y + 10;
  await page.waitForFunction((px, py) => document.elementFromPoint(px, py)?.matches('.cv-cinema-map-pin.leaflet-marker-draggable'), {}, x, y);
  await page.mouse.move(x, y);
  await page.mouse.down();
  await page.mouse.move(x + 55, y + 20, { steps: 5 });
  await page.mouse.up();
  await page.waitForFunction((selector, initial) => [...document.querySelectorAll(`${selector} input[inputmode="decimal"]`)]
    .some((input, index) => input.value !== initial[index]), {}, dialog, clicked);
  await clickText(page, `${dialog} button`, 'Use My Current Location');
  await waitText(page, '.capsule-toast[data-tone="warning"] [role="status"]', 'permission was denied');
  await page.evaluate(() => { window.locationMode = 'granted'; });
  await clickText(page, `${dialog} button`, 'Use My Current Location');
  await waitText(page, '.capsule-toast[data-tone="success"] [role="status"]', 'added to this draft');
  assert.deepEqual(await values(page), ['32.1', '72.25']);
  await setInput(page, `${dialog} input[inputmode="decimal"]:first-of-type`, '91');
  await clickText(page, `${dialog} button`, 'Save Cinema');
  await waitText(page, `${dialog} [role="alert"]`, 'Latitude must be between');
  await setInput(page, `${dialog} label:has(input[inputmode="decimal"]):first-child input`, '33.15');
  await setInput(page, `${dialog} label:has(input[inputmode="decimal"]):last-child input`, '73.25');
  assert.deepEqual(await values(page), ['33.15', '73.25']);
  await page.waitForSelector(marker);
  await clickText(page, `${dialog} label`, 'Parking');
  const file = await page.$('#cinema-image');
  await file.uploadFile(path.join(root, 'public/images/movies/dune-part-two-poster.jpg'));
  const createdResponse = page.waitForResponse((response) => response.url().endsWith('/api/admin/cinemas') && response.request().method() === 'POST');
  await clickText(page, `${dialog} button`, 'Save Cinema');
  const created = await createdResponse;
  const { cinema } = await created.json();
  if (cinema) venueId = cinema.id;
  assert.equal(created.status(), 201);
  assert.deepEqual([cinema.latitude, cinema.longitude, cinema.phoneNumber, cinema.facilities], [33.15, 73.25, '051 555 0100', ['Parking']]);
  assert.match(cinema.imagePath, /^\/uploads\/cinemas\//);
  await page.waitForSelector(dialog, { hidden: true });
  assert.equal((await api(page, `/api/admin/cinemas/${venueId}`, {
    method: 'PUT', headers: csrf, body: JSON.stringify({ facilities: ['Parking', 'Quiet foyer'] }),
  })).status, 200);

  await page.goto(`${origin}/admin/cinemas`, { waitUntil: 'networkidle0' });
  await page.type('input[placeholder*="Search"]', venueName);
  await waitText(page, 'main', venueName);
  await page.click('a[title="Edit Cinema"]');
  await page.waitForSelector(marker);
  assert.deepEqual(await values(page), ['33.15', '73.25']);
  assert.ok(await page.$$eval(`${dialog} label`, (nodes) =>
    nodes.some((node) => node.textContent.includes('Quiet foyer') && node.querySelector('input')?.checked)));
  await screenshot(page, 'edit-cinema');
  await clickText(page, `${dialog} label`, 'Restrooms');
  await clickText(page, `${dialog} button`, 'Save Changes');
  await page.waitForSelector(dialog, { hidden: true });
  await page.goto(`${origin}/cinemas/${venueId}`, { waitUntil: 'networkidle0' });
  await waitText(page, 'main', 'Quiet foyer');
  await waitText(page, 'main', 'Restrooms');
  assert.equal(await page.$eval('main a[href^="tel:"]', (node) => node.getAttribute('href')), 'tel:0515550100');
  await page.click('button[aria-label="Find Nearby Cinemas"]');
  await page.type('input[aria-label="Search cinema or city"]', venueName);
  await page.evaluate(() => {
    navigator.geolocation.getCurrentPosition = (success) => success({ coords: { latitude: 33.15, longitude: 73.25, accuracy: 20 } });
  });
  await clickText(page, '[role="dialog"] button', 'Use current location');
  await waitText(page, '[aria-label="Cinema results"]', '0 km');
  console.log('PASS map click and drag, geolocation grant/denial, manual coordinate validation, multipart image, creation, custom facilities and customer map/distance integration.');

  failTiles = true;
  await page.setCacheEnabled(false);
  await page.goto(`${origin}/admin/cinemas`, { waitUntil: 'networkidle0' });
  await page.type('input[placeholder*="Search"]', venueName);
  await waitText(page, 'main', venueName);
  await page.click('a[title="Edit Cinema"]');
  await page.waitForSelector(marker);
  await waitText(page, `${dialog} [role="status"]`, 'Map tiles are unavailable');
  await clickText(page, `${dialog} button`, 'Clear Location');
  await page.waitForSelector(marker, { hidden: true });
  await setInput(page, '#cinema-phone', '');
  await clickText(page, `${dialog} button`, 'Save Changes');
  await page.waitForSelector(dialog, { hidden: true });
  const updated = (await api(page, `/api/cinemas/${venueId}`)).body.cinema;
  assert.deepEqual([updated.latitude, updated.longitude, updated.phoneNumber], [null, null, null]);
  assert.deepEqual(updated.facilities, ['Parking', 'Quiet foyer', 'Restrooms']);
  assert.equal(updated.imagePath, cinema.imagePath);
  assert.deepEqual(errors, []);
  console.log('PASS guest/customer authorization, clearing saved metadata, and preserving existing facilities and image.');
} finally {
  if (browser) await browser.close();
  if (frontend) await new Promise((resolve) => frontend.httpServer.close(resolve));
  if (backend) { backend.closeAllConnections(); await new Promise((resolve) => backend.close(resolve)); }
  try {
    if (venueId) await pool.query('DELETE FROM cinemas WHERE id=$1', [venueId]);
    if (users.length) await pool.query('DELETE FROM users WHERE id=ANY($1::int[])', [users]);
  } finally {
    await pool.end();
    for (const name of readdirSync(uploads)) {
      const folder = path.join(uploads, name);
      for (const file of readdirSync(folder)) unlinkSync(path.join(folder, file));
      rmdirSync(folder);
    }
    rmdirSync(uploads);
  }
}
