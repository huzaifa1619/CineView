import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';
import puppeteer from 'puppeteer';

const origin = 'http://localhost:5214';
const root = fileURLToPath(new URL('..', import.meta.url));
const capture = process.argv.includes('--screenshots');
const captureRefinements = process.argv.includes('--refinement-screenshots');
const capturePositioning = process.argv.includes('--positioning-screenshots');
const refinementPhotos = ['bulk-seat-selection', 'admin-toasts', 'portrait-posters'];
const positioningPhotos = ['toolbar-seat-selection', 'title-logo-controls', 'title-logo-homepage'];
const uploads = mkdtempSync(join(tmpdir(), 'cineview-phase-b-'));
process.env.NODE_ENV = 'test';
process.env.DB_NAME = 'cineview_test';
process.env.CLIENT_URL = origin;
process.env.CINEVIEW_UPLOADS_DIR = uploads;
const requireBackend = createRequire(new URL('../../backend/package.json', import.meta.url));
const { pool } = requireBackend('./src/config/db');
const { hash } = requireBackend('bcrypt');
const { createCinema } = requireBackend('./src/services/adminCinemaService');
const { createReservation, cancelReservation } = requireBackend('./src/services/reservationService');
const { simulatePayment } = requireBackend('./src/services/paymentService');
const userIds = [];
const tag = randomUUID().slice(0, 8);
const password = 'Fixture-' + randomUUID() + '!';
const originalTitle = 'Operations Test ' + tag;
let cinema, movieId, backend, frontend, browser;
const csrf = { 'X-Requested-With': 'XMLHttpRequest', 'Content-Type': 'application/json' };

async function account(role) {
  const email = 'operations-' + role + '-' + tag + '@example.test';
  const { rows: [user] } = await pool.query('INSERT INTO users (full_name,email,password_hash,role) VALUES ($1,$2,$3,$4) RETURNING id',
    [role === 'admin' ? 'Amina Khan' : 'Operations Customer', email, await hash(password, 4), role]);
  userIds.push(user.id);
  return { ...user, email, password };
}

function api(page, path, init) {
  return page.evaluate(async (path, init) => {
    const response = await fetch(path, init);
    return { status: response.status, data: await response.json() };
  }, path, init);
}

function contains(page, selector, label) {
  return page.waitForFunction((selector, label) => [...document.querySelectorAll(selector)].some((node) => node.textContent.includes(label)), {}, selector, label);
}

async function clickText(page, selector, text) {
  const handle = await page.waitForFunction((selector, text) => [...document.querySelectorAll(selector)]
    .find((node) => node.textContent.trim() === text && !node.disabled), {}, selector, text);
  try { await handle.asElement().click(); } finally { await handle.dispose(); }
}

async function input(page, selector, value) {
  await page.$eval(selector, (node, value) => {
    const descriptor = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(node), 'value');
    descriptor.set.call(node, value);
    node.dispatchEvent(new Event('input', { bubbles: true }));
    node.dispatchEvent(new Event('change', { bubbles: true }));
  }, value);
}
async function choose(page, label, value) {
  const select = await page.waitForFunction((label, value) => [...document.querySelectorAll('select')].find((node) =>
    node.closest('label')?.firstElementChild?.textContent === label && [...node.options].some((option) => option.value === value)), {}, label, String(value));
  try { assert.deepEqual(await select.asElement().select(String(value)), [String(value)]); } finally { await select.dispose(); }
}

async function photo(page, name, fullPage = true) {
  if (!capture && !(captureRefinements && refinementPhotos.includes(name)) && !(capturePositioning && positioningPhotos.includes(name))) return;
  await page.evaluate(async () => {
    await document.fonts.ready;
    window.scrollTo(0, 0);
  });
  await page.screenshot({ fullPage, path: fileURLToPath(new URL('../../docs/screenshots/module-10-phase-b-' + name + '.png', import.meta.url)) });
}
async function result(page, route, method, label) {
  const pending = page.waitForResponse((response) => new URL(response.url()).pathname === route && response.request().method() === method);
  await clickText(page, 'main button', label);
  const response = await pending;
  return { status: response.status(), data: await response.json() };
}

async function writeLogo(page, name, width, height) {
  const png = await page.evaluate((width, height) => {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    context.fillStyle = '#f8d8e3';
    context.font = 'bold 78px sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillText('CINEVIEW', width / 2, height / 2);
    return canvas.toDataURL().split(',')[1];
  }, width, height);
  const path = join(uploads, name + '.png');
  writeFileSync(path, Buffer.from(png, 'base64'));
  return path;
}

async function checkLogo(page, heading, title, logo) {
  if (!logo) {
    await page.waitForFunction((heading, title) => document.querySelector(heading)?.textContent.trim() === title &&
      !document.querySelector(heading + ' img'), {}, heading, title);
    return;
  }
  await page.waitForFunction((selector, title, logo) => {
    const image = document.querySelector(selector + ' img');
    return image?.naturalWidth > 0 && image.alt === title && image.getAttribute('src') === logo;
  }, {}, heading, title, logo);
  const dimensions = await page.$eval(heading + ' img', (image) => {
    const { width, height } = image.getBoundingClientRect();
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 1;
    const drawing = canvas.getContext('2d');
    drawing.drawImage(image, 0, 0, 1, 1, 0, 0, 1, 1);
    return { scale: (width / height) / (image.naturalWidth / image.naturalHeight), alpha: drawing.getImageData(0, 0, 1, 1).data[3] };
  });
  assert.ok(Math.abs(dimensions.scale - 1) < 0.03, JSON.stringify(dimensions));
  assert.equal(dimensions.alpha, 0);
}

const logoFields = ['titleLogoScale', 'titleLogoPositionX', 'titleLogoPositionY'];
const logoControls = '[aria-label="Title logo positioning"] input[type="range"]';
const logoValues = (page) => page.$$eval(logoControls, (sliders) => sliders.map((slider) => Number(slider.value)));
const backdropControls = '[aria-label="Backdrop positioning"] input[type="range"]';
const homeHeading = '[aria-label="Featured Movies Carousel"] h1';
const desktopPreviewHeading = '[aria-label="Desktop hero preview"] h4';
const logoSettings = (movie) => logoFields.map((field) => movie[field]);

async function setLogoValues(page, values) {
  for (const [index, value] of values.entries()) {
    await input(page, `[aria-label="Title logo positioning"] label:nth-child(${index + 1}) input`, String(value));
  }
  assert.deepEqual(await logoValues(page), values);
}

async function logoGeometry(page, heading) {
  await page.waitForFunction((heading) => document.querySelector(heading + ' [data-title-logo-artwork]')?.getBoundingClientRect().width > 1, {}, heading);
  return page.$eval(heading, (element) => {
    const stage = element.querySelector('[data-title-logo-stage]').getBoundingClientRect();
    const artwork = element.querySelector('[data-title-logo-artwork]').getBoundingClientRect();
    const image = element.querySelector('img').getBoundingClientRect();
    const next = element.nextElementSibling?.getBoundingClientRect();
    return {
      width: artwork.width / stage.width,
      height: artwork.height / stage.height,
      x: (artwork.left - stage.left) / (stage.width - artwork.width),
      y: (artwork.top - stage.top) / (stage.height - artwork.height),
      trimmed: artwork.width < image.width * 0.9 && artwork.height < image.height * 0.9,
      fits: artwork.left >= stage.left - 1 && artwork.right <= stage.right + 1 &&
        artwork.top >= stage.top - 1 && artwork.bottom <= stage.bottom + 1 && (!next || stage.bottom <= next.top + 1),
    };
  });
}

function checkPlacement(geometry, [, x, y]) {
  assert.ok(geometry.fits && geometry.trimmed, JSON.stringify(geometry));
  assert.ok(Math.abs(geometry.x - x / 100) < 0.025, JSON.stringify(geometry));
  assert.ok(Math.abs(geometry.y - y / 100) < 0.025, JSON.stringify(geometry));
}

async function checkPublicLogo(page, title, logo, settings, previewGeometry) {
  await page.goto(origin + '/movies/' + movieId);
  const detail = await api(page, '/api/movies/' + movieId);
  assert.equal(detail.data.movie.titleLogoPath, logo);
  if (settings) assert.deepEqual(logoSettings(detail.data.movie), settings);
  const featured = await api(page, '/api/movies/featured');
  const featuredMovie = featured.data.movies.find(({ id }) => id === movieId);
  assert.equal(featuredMovie?.titleLogoPath, logo);
  if (settings) assert.deepEqual(logoSettings(featuredMovie), settings);
  await checkLogo(page, 'main h1', title, logo);
  if (logo && settings) checkPlacement(await logoGeometry(page, 'main h1'), settings);
  await page.goto(origin + '/');
  const selected = featured.data.movies.findIndex(({ id }) => id === movieId);
  if (featured.data.movies.length > 1) {
    const slide = `[aria-label="Show slide ${selected + 1}: ${title}"]`;
    await page.locator(slide).click();
  }
  await checkLogo(page, homeHeading, title, logo);
  if (logo && settings) {
    const geometry = await logoGeometry(page, homeHeading);
    checkPlacement(geometry, settings);
    if (previewGeometry) {
      for (const dimension of ['width', 'height']) {
        assert.ok(Math.abs(geometry[dimension] - previewGeometry[dimension]) < 0.015, `Preview mismatch for ${dimension}`);
      }
    }
  }
}

try {
  const { rows: [target] } = await pool.query('SELECT current_database() AS name, host(inet_server_addr()) AS host');
  assert.equal(target.name, 'cineview_test');
  assert.ok(['127.0.0.1', '::1'].includes(target.host));
  const admin = await account('admin');
  const customer = await account('user');
  cinema = await createCinema({ name: 'Operations Test Cinema', city: 'Test City ' + tag, address: 'Original fixture address',
    facilities: ['Parking', 'Restrooms'], phoneNumber: '051 555 0100' });
  const date = new Date(Date.now() + 4 * 86400000).toLocaleDateString('en-CA', { timeZone: 'Asia/Karachi' });
  backend = await new Promise((resolve) => {
    const server = requireBackend('./src/app').listen(0, '127.0.0.1', () => resolve(server));
  });
  const proxy = 'http://127.0.0.1:' + backend.address().port;
  frontend = await preview({ root, logLevel: 'silent', preview: { host: 'localhost', port: 5214, strictPort: true, proxy: { '/api': proxy, '/uploads': proxy } } });
  browser = await puppeteer.launch({ headless: process.env.CINEVIEW_HEADLESS_SHELL === '1' ? 'shell' : true,
    args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-watchdog'] });
  const page = await browser.newPage();
  await page.setViewport({ width: 1600, height: 1000 });
  page.setDefaultTimeout(15000);
  const assets = [], errors = [];
  await page.setRequestInterception(true);
  page.on('request', (request) => {
    const url = request.url();
    assets.push(url);
    return url.startsWith(origin + '/') || url.startsWith('blob:') || url.startsWith('data:')
      ? request.continue() : request.abort();
  });
  page.on('pageerror', (error) => errors.push(error.message));
  const go = (path) => page.goto(origin + path, { waitUntil: 'networkidle0' });
  await go('/admin/movies/new');
  assert.equal(new URL(page.url()).searchParams.get('redirect'), '/admin/movies/new');
  assert.equal((await api(page, '/api/admin/showtimes/1')).status, 401);
  assert.ok(!assets.some((url) => /\/assets\/Admin\w+-/.test(url)));
  assert.equal((await api(page, '/api/auth/login', { method: 'POST', headers: csrf, body: JSON.stringify(admin) })).status, 200);

  await go('/admin/movies');
  await page.waitForSelector('tbody tr');
  await photo(page, 'movies', false);
  await page.locator('main a[href="/admin/movies/new"]').click();
  await page.waitForSelector('#movie-title');
  assert.ok(assets.some((url) => /\/assets\/AdminMovieEditorPage-/.test(url)));
  await page.type('#movie-title', originalTitle);
  await page.locator('nav[aria-label="Admin navigation"] a[href="/admin/cinemas"]').click();
  await page.waitForSelector('dialog[open][aria-label="Discard unsaved changes?"]');
  await clickText(page, 'dialog[open] button', 'Cancel');
  assert.equal(await page.$eval('#movie-title', (node) => node.value), originalTitle);
  await page.goBack({ waitUntil: 'domcontentloaded', timeout: 1500 }).catch(() => {});
  await page.waitForSelector('dialog[open][aria-label="Discard unsaved changes?"]');
  await clickText(page, 'dialog[open] button', 'Cancel');
  assert.equal(new URL(page.url()).pathname, '/admin/movies/new');
  await page.click('button[aria-label="Administrator account"]');
  await clickText(page, '.admin-profile-menu button', 'Logout');
  await page.waitForSelector('dialog[open][aria-label="Discard edits and log out?"]');
  await clickText(page, 'dialog[open] button', 'Cancel');

  await page.type('#movie-description', 'A fixture film for verifying operational administration.');
  await input(page, '#movie-release', date);
  await input(page, '#movie-duration', '90');
  await page.click('#movie-featured-cb');
  await input(page, '#movie-featured-order', '1');
  await page.$eval('main fieldset legend', (node) => node.parentElement.querySelector('button').click());
  for (const [selector, suffix] of [['#movie-poster', 'poster'], ['#movie-backdrop', 'backdrop']]) {
    await (await page.waitForSelector(selector)).uploadFile(join(root, 'public/images/movies/dune-part-two-' + suffix + '.jpg'));
  }
  const logoA = await writeLogo(page, 'logo-original', 680, 245);
  const logoB = await writeLogo(page, 'logo-replacement', 720, 280);
  await clickText(page, 'summary', 'Title logo (optional)');
  await (await page.waitForSelector('#movie-titleLogo')).uploadFile(logoA);
  await clickText(page, 'summary', 'Live hero preview');
  await page.waitForFunction(() => document.querySelector('[aria-label="Desktop hero preview"] h4 img')?.naturalWidth === 680);
  const drag = await page.waitForSelector('[data-testid="hero-preview-drag"]');
  await drag.evaluate((node) => node.scrollIntoView({ block: 'center' }));
  await page.waitForFunction(() => {
    const img = document.querySelector('[data-testid="hero-preview-drag"] img');
    return img?.naturalWidth > 0;
  });
  const box = await drag.boundingBox();
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.45);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.45 + 25, { steps: 6 });
  await page.mouse.up();
  const crop = () => page.$$eval(backdropControls, (nodes) => nodes.map((node) => Number(node.value)));
  assert.notDeepEqual(await crop(), [50, 50]);
  await clickText(page, 'main button', 'Reset to Center');
  assert.deepEqual(await crop(), [50, 50]);
  await input(page, backdropControls + '[aria-valuetext="50%"]', '35');
  const defaults = [100, 0, 50];
  const customized = [132, 72, 20];
  const baseline = await logoGeometry(page, desktopPreviewHeading);
  checkPlacement(baseline, defaults);
  await setLogoValues(page, [40, 25, 70]);
  const smaller = await logoGeometry(page, desktopPreviewHeading);
  checkPlacement(smaller, [40, 25, 70]);
  assert.ok(smaller.width < baseline.width * 0.5);
  await clickText(page, '[aria-label="Title logo positioning"] button', 'Reset to Default');
  assert.deepEqual(await logoValues(page), defaults);
  assert.deepEqual(await crop(), [35, 50]);
  await setLogoValues(page, customized);
  const desktopGeometry = await logoGeometry(page, desktopPreviewHeading);
  checkPlacement(desktopGeometry, customized);
  assert.ok(desktopGeometry.width > baseline.width * 1.25);
  await photo(page, 'title-logo-controls');
  await clickText(page, 'summary', 'Live hero preview');
  await photo(page, 'add-movie');
  const created = await result(page, '/api/admin/movies', 'POST', 'Save Movie');
  movieId = created.data.movie?.id;
  assert.equal(created.status, 201, JSON.stringify(created.data));
  assert.ok(created.data.movie.posterPath.startsWith('/uploads/movies/'));
  assert.ok(created.data.movie.backdropPath.startsWith('/uploads/movies/'));
  assert.equal(created.data.movie.backdropPositionX, 35);
  assert.deepEqual(logoSettings(created.data.movie), customized);
  assert.ok(created.data.movie.titleLogoPath.startsWith('/uploads/movies/'));
  const logoClient = await browser.newPage();
  await logoClient.setViewport({ width: 1440, height: 900 });
  await checkPublicLogo(logoClient, originalTitle, created.data.movie.titleLogoPath, customized, desktopGeometry);
  await photo(logoClient, 'title-logo-homepage', false);
  const { rows: [storedLogo] } = await pool.query(`SELECT title_logo_path AS path, title_logo_scale AS "titleLogoScale",
    title_logo_position_x AS "titleLogoPositionX", title_logo_position_y AS "titleLogoPositionY" FROM movies WHERE id = $1`, [movieId]);
  assert.equal(storedLogo.path, created.data.movie.titleLogoPath);
  assert.deepEqual(logoSettings(storedLogo), customized);
  const movieEndpoint = '/api/admin/movies/' + movieId;
  for (const invalid of [{ titleLogoScale: 151 }, { titleLogoScale: 24 }, { titleLogoPositionX: 101 }, { titleLogoPositionY: '12.5' }]) {
    const rejected = await api(page, movieEndpoint, { method: 'PUT', headers: csrf, body: JSON.stringify(invalid) });
    assert.equal(rejected.status, 400, JSON.stringify(rejected.data));
  }
  const revised = [132, 72, 34];
  const partial = await api(page, movieEndpoint, { method: 'PUT', headers: csrf, body: JSON.stringify({ titleLogoPositionY: revised[2] }) });
  assert.equal(partial.status, 200, JSON.stringify(partial.data));
  assert.deepEqual(logoSettings(partial.data.movie), revised);
  const movieEditPath = '/admin/movies/' + movieId + '/edit';
  await go(movieEditPath);
  await page.waitForSelector('#movie-title');
  assert.equal(await page.$eval('#movie-title', (node) => node.value), originalTitle);
  await page.reload({ waitUntil: 'networkidle0' });
  await page.waitForSelector(logoControls);
  assert.deepEqual(await logoValues(page), revised);
  await input(page, '#movie-title', originalTitle + ' Edited');
  await clickText(page, 'summary', 'Title logo (optional)');
  await (await page.waitForSelector('#movie-titleLogo')).uploadFile(logoB);
  await clickText(page, 'summary', 'Live hero preview');
  await clickText(page, '[aria-label="Hero preview viewport"] button', 'Mobile');
  await page.waitForFunction(() => document.querySelector('[aria-label="Mobile hero preview"] h4 img')?.naturalWidth === 720);
  const mobileGeometry = await logoGeometry(page, '[aria-label="Mobile hero preview"] h4');
  checkPlacement(mobileGeometry, revised);
  await photo(page, 'edit-movie');
  const edited = await result(page, '/api/admin/movies/' + movieId, 'PUT', 'Save Changes');
  assert.equal(edited.status, 200);
  assert.equal(edited.data.movie.title, originalTitle + ' Edited');
  assert.equal(edited.data.movie.backdropPositionX, 35);
  assert.equal(edited.data.movie.backdropPath, created.data.movie.backdropPath);
  assert.deepEqual(logoSettings(edited.data.movie), revised);
  const replacement = edited.data.movie.titleLogoPath;
  assert.notEqual(replacement, storedLogo.path);
  await logoClient.setViewport({ width: 390, height: 844 });
  await checkPublicLogo(logoClient, edited.data.movie.title, replacement, revised, mobileGeometry);
  await go(movieEditPath);
  await clickText(page, '[aria-label="Title logo positioning"] button', 'Reset to Default');
  assert.deepEqual(await logoValues(page), defaults);
  assert.deepEqual(await crop(), [35, 50]);
  const reset = await result(page, movieEndpoint, 'PUT', 'Save Changes');
  assert.equal(reset.status, 200);
  assert.deepEqual(logoSettings(reset.data.movie), defaults);
  assert.equal(reset.data.movie.titleLogoPath, replacement);
  await go(movieEditPath);
  await page.reload({ waitUntil: 'networkidle0' });
  await page.waitForSelector(logoControls);
  assert.deepEqual(await logoValues(page), defaults);
  await checkPublicLogo(logoClient, edited.data.movie.title, replacement, defaults);
  await logoClient.setCacheEnabled(false);
  await logoClient.setRequestInterception(true);
  logoClient.on('request', (request) => new URL(request.url()).pathname === replacement
    ? request.respond({ status: 404 }) : request.continue());
  await logoClient.reload();
  const replacementSlide = await logoClient.waitForFunction((title) => [...document.querySelectorAll('[aria-label^="Show slide"]')]
    .find((button) => button.getAttribute('aria-label').endsWith(': ' + title)), {}, edited.data.movie.title);
  await replacementSlide.asElement().click();
  await replacementSlide.dispose();
  await checkLogo(logoClient, '[aria-label="Featured Movies Carousel"] h1', edited.data.movie.title, null);
  await logoClient.goto(origin + '/movies/' + movieId);
  await checkLogo(logoClient, 'main h1', edited.data.movie.title, null);
  await logoClient.close();
  await clickText(page, 'summary', 'Title logo (optional)');
  await clickText(page, 'main button', 'Remove saved title logo');
  await clickText(page, 'summary', 'Live hero preview');
  await checkLogo(page, '[aria-label="Desktop hero preview"] h4', edited.data.movie.title, null);
  const removedLogo = await result(page, '/api/admin/movies/' + movieId, 'PUT', 'Save Changes');
  assert.equal(removedLogo.status, 200);
  assert.equal(removedLogo.data.movie.titleLogoPath, null);
  await contains(page, '.capsule-toast [role="status"]', 'Movie updated.');
  assert.equal((await pool.query('SELECT title_logo_path FROM movies WHERE id = $1', [movieId])).rows[0].title_logo_path, null);
  const noLogoClient = await browser.newPage();
  await checkPublicLogo(noLogoClient, edited.data.movie.title, null);
  await noLogoClient.close();
  await page.waitForFunction((title) => [...document.querySelectorAll('tbody tr')].some((row) => row.textContent.includes(title)), {}, edited.data.movie.title);
  assert.ok(await page.evaluate((title, poster) => [...document.querySelectorAll('tbody tr')]
    .find((row) => row.textContent.includes(title)).querySelector('img').getAttribute('src') === poster, edited.data.movie.title, created.data.movie.posterPath));
  await photo(page, 'portrait-posters', false);
  console.log('PASS logo resizing, positioning, alpha trimming, preview parity, persisted reset, partial updates, validation, replacement, fallback and removal');

  await go('/admin/cinemas');
  await page.type('input[aria-label="Search cinemas"]', cinema.name);
  await contains(page, 'tbody', cinema.name);
  await photo(page, 'cinemas', false);
  await go('/admin/cinemas/halls/new?cinema=' + cinema.id);
  await page.waitForSelector('#hall-name');
  await page.type('#hall-name', 'Operations Screening Hall');
  await photo(page, 'add-hall', false);
  const hallResult = await result(page, '/api/admin/halls', 'POST', 'Save Hall');
  assert.equal(hallResult.status, 201, JSON.stringify(hallResult.data));
  const hall = hallResult.data.hall;
  const layoutEndpoint = '/api/admin/halls/' + hall.id + '/layout';
  const before = (await api(page, layoutEndpoint)).data;
  const initialSeats = before.seats.map(({ id }) => id);
  const useSeatTool = (label) => clickText(page, '[aria-label="Seat tools"] button', label);
  await page.waitForSelector('[aria-label="Seating grid"] button');
  await page.type('#hall-name', ' A');
  assert.equal((await result(page, '/api/admin/halls/' + hall.id, 'PUT', 'Save Hall Details')).status, 200);
  await useSeatTool('Premium');
  await page.click('button[aria-label^="A1,"]');
  await useSeatTool('Disable / Enable Seat');
  await page.click('button[aria-label^="A2,"]');
  await useSeatTool('Toggle Aisle');
  await page.click('button[aria-label^="A3,"]');
  await useSeatTool('Select');
  const counter = '.admin-seat-selection-count';
  const selectedCount = (count) => page.waitForFunction((selector, count) =>
    document.querySelector(selector)?.textContent === count + ' selected', {}, counter, count);
  await clickText(page, '[aria-label="Seat selection"] button', 'Select All');
  await selectedCount(initialSeats.length);
  await clickText(page, '[aria-label="Seat selection"] button', 'Clear Selection');
  await selectedCount(0);
  await page.click('button[aria-label="Select row D"]');
  await selectedCount(before.hall.totalCols);
  await page.click('button[aria-label="Select row D"]');
  await selectedCount(0);
  await page.click('button[aria-label="Select column 7"]');
  await selectedCount(before.hall.totalRows);
  await useSeatTool('Toggle Aisle');
  await page.waitForSelector('button[aria-label="D7, Standard available"][aria-pressed="true"]');
  await page.waitForFunction(() => [...document.querySelectorAll('label')].find((label) =>
    label.firstElementChild?.textContent === 'Aisle columns')?.querySelector('input')?.value === '');
  await page.click('button[aria-label="Select column 7"]');
  await selectedCount(0);
  await useSeatTool('Toggle Aisle');
  await page.click('button[aria-label^="A7,"]');
  await page.click('button[aria-label="Select column 7"]');
  await useSeatTool('Toggle Aisle');
  assert.equal(await page.$$eval('button[aria-label$="7, Aisle"][aria-pressed="true"]', (buttons) => buttons.length), before.hall.totalRows);
  await useSeatTool('Toggle Aisle');
  await selectedCount(before.hall.totalRows);
  await page.waitForSelector('button[aria-label="D7, Standard available"][aria-pressed="true"]');
  await clickText(page, '[aria-label="Seat selection"] button', 'Clear Selection');
  await useSeatTool('Disable / Enable Seat');
  await page.click('button[aria-label^="D1,"]');
  await page.click('button[aria-label="Select row D"]');
  await useSeatTool('Disable / Enable Seat');
  await page.waitForSelector('button[aria-label="D2, Standard unavailable"][aria-pressed="true"]');
  await useSeatTool('Disable / Enable Seat');
  await page.waitForSelector('button[aria-label="D1, Standard available"][aria-pressed="true"]');
  await useSeatTool('Disable / Enable Seat');
  await selectedCount(before.hall.totalCols);
  await clickText(page, '[aria-label="Seat selection"] button', 'Clear Selection');
  await useSeatTool('Select');
  const startSeat = await page.waitForSelector('button[aria-label^="B4,"]');
  await startSeat.evaluate((seat) => seat.scrollIntoView({ block: 'center' }));
  const startPoint = await startSeat.clickablePoint();
  const endPoint = await (await page.waitForSelector('button[aria-label^="C6,"]')).clickablePoint();
  await page.mouse.move(startPoint.x, startPoint.y);
  await page.mouse.down();
  await page.mouse.move(endPoint.x, endPoint.y, { steps: 10 });
  await page.mouse.up();
  await selectedCount(6);
  await page.keyboard.down('Control');
  await page.click('button[aria-label^="B4,"]');
  await selectedCount(5);
  await page.click('button[aria-label^="B4,"]');
  await page.keyboard.up('Control');
  await selectedCount(6);
  for (const slug of ['premium', 'standard', 'vip']) {
    const category = before.categories.find((entry) => entry.slug === slug);
    await useSeatTool(category.name);
    await page.waitForSelector(`button[aria-label="B4, ${category.name} available"][aria-pressed="true"]`);
    await selectedCount(6);
  }
  assert.equal(await page.$('main [aria-label="Bulk seat action"]'), null);
  assert.deepEqual((await api(page, layoutEndpoint)).data.seats, before.seats, 'Toolbar edits must remain local until Save Changes');
  await photo(page, 'bulk-seat-selection');
  await photo(page, 'toolbar-seat-selection');
  const changed = await result(page, layoutEndpoint, 'PUT', 'Save Changes');
  assert.equal(changed.status, 200, JSON.stringify(changed.data));
  assert.deepEqual(changed.data.seats.map(({ id }) => id), initialSeats);
  assert.equal(changed.data.seats.find(({ rowLabel, seatNumber }) => rowLabel === 'A' && seatNumber === 1).categorySlug, 'premium');
  assert.equal(changed.data.seats.find(({ rowLabel, seatNumber }) => rowLabel === 'A' && seatNumber === 2).isActive, false);
  assert.equal(changed.data.seats.find(({ rowLabel, seatNumber }) => rowLabel === 'A' && seatNumber === 3).isAisle, true);
  for (const seat of changed.data.seats.filter(({ rowLabel, seatNumber }) => ['B', 'C'].includes(rowLabel) && seatNumber >= 4 && seatNumber <= 6)) {
    assert.equal(seat.categorySlug, 'vip');
  }
  assert.ok(changed.data.seats.filter(({ rowLabel }) => rowLabel === 'D').every(({ isActive }) => !isActive));
  assert.deepEqual(changed.data.categoryPrices.map(({ price }) => Number(price)), [1000, 1500, 2000]);
  await page.reload({ waitUntil: 'networkidle0' });
  await page.waitForSelector('button[aria-label="A1, Premium available"]');
  await photo(page, 'halls');
  console.log('PASS individual and bulk seat editing, drag and modifier selection, row and column selection, seat IDs and pricing');

  await go('/admin/showtimes/new');
  await page.waitForSelector('main form select');
  async function screeningDetails(time) {
    await choose(page, 'Movie', movieId);
    await choose(page, 'Cinema', cinema.id);
    await choose(page, 'Hall', hall.id);
    await input(page, 'main input[type="date"]', date);
    await input(page, 'main input[type="time"]', time);
    await contains(page, 'main output', '90 minutes');
    assert.equal(await page.$('main input[type="number"]'), null);
  }
  await screeningDetails('18:30');
  await photo(page, 'add-showtime', false);
  const showtime = await result(page, '/api/admin/showtimes', 'POST', 'Save Showtime');
  assert.equal(showtime.status, 201, JSON.stringify(showtime.data));
  const showtimeId = showtime.data.showtime.id;
  assert.equal(showtime.data.showtime.startTime, new Date(date + 'T18:30:00+05:00').toISOString());
  assert.equal(Date.parse(showtime.data.showtime.endTime) - Date.parse(showtime.data.showtime.startTime), 90 * 60000);
  assert.deepEqual(showtime.data.showtime.categoryPrices.map(({price}) => Number(price)), [1000, 1500, 2000]);
  await go('/admin/showtimes/new');
  await page.waitForSelector('main form select');
  await screeningDetails('18:45');
  const conflict = await result(page, '/api/admin/showtimes', 'POST', 'Save Showtime');
  assert.equal(conflict.status, 409);
  await contains(page, '[role="alert"]', 'Schedule conflict');
  assert.equal(await page.$eval('main input[type="time"]', (node) => node.value), '18:45');

  // Discard the conflicting draft by navigating through the same in-app navigation as an administrator.
  await page.locator('nav[aria-label="Admin navigation"] a[href="/admin/showtimes"]').click();
  await clickText(page, 'dialog[open] button', 'Confirm');
  await page.waitForFunction(() => location.pathname === '/admin/showtimes');
  await page.waitForSelector('.admin-showtime-list', { visible: true });
  const cinemaRows = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return url.pathname === '/api/admin/showtimes' && url.searchParams.get('cinemaId') === String(cinema.id);
  });
  await choose(page, 'Cinema', cinema.id);
  const scoped = await cinemaRows;
  assert.equal(scoped.status(), 200);
  assert.ok((await scoped.json()).showtimes.some(({ id }) => id === showtimeId), 'Scheduled screening should be returned for its cinema');
  await contains(page, 'tbody', originalTitle + ' Edited');
  await photo(page, 'showtimes', false);
  const editPath = '/admin/showtimes/' + showtimeId + '/edit';
  await page.locator('a[href="' + editPath + '"]').click();
  await page.waitForSelector('main form input[type="time"]');
  assert.equal(await page.$eval('main input[type="time"]', (node) => node.value), '18:30');
  await input(page, 'main input[type="time"]', '20:00');
  await photo(page, 'edit-showtime', false);
  const updated = await result(page, '/api/admin/showtimes/' + showtimeId, 'PUT', 'Save Changes');
  assert.equal(updated.status, 200, JSON.stringify(updated.data));
  assert.equal(updated.data.showtime.startTime, new Date(date + 'T20:00:00+05:00').toISOString());
  await contains(page, '.capsule-toast [role="status"]', 'Showtime updated.');
  await contains(page, '.capsule-toast [role="alert"]', 'Schedule conflict');
  const stack = await page.$$eval('.capsule-toast', (toasts) => toasts.map((toast) => {
    const { top, bottom } = toast.getBoundingClientRect();
    return { top, bottom, tone: toast.dataset.tone };
  }));
  assert.deepEqual(stack.map(({ tone }) => tone), ['error', 'success']);
  assert.ok(stack[1].top >= stack[0].bottom);
  await photo(page, 'admin-toasts', false);
  await page.waitForSelector('.capsule-toast[data-tone="success"]', { hidden: true, timeout: 5500 });
  await contains(page, '.capsule-toast [role="alert"]', 'Schedule conflict');
  await page.click('.capsule-toast[data-tone="error"] [aria-label="Dismiss notification"]');
  await page.waitForSelector('.capsule-toast', { hidden: true });

  const selectedSeat = changed.data.seats.find(({ rowLabel, seatNumber }) => rowLabel === 'A' && seatNumber === 1);
  const hold = await createReservation(customer.id, showtimeId, [selectedSeat.id]);
  const paid = await simulatePayment({ userId: customer.id, reservationId: hold.reservationId, paymentMethod: 'jazzcash',
    idempotencyKey: randomUUID(), paymentDetails: { mobileNumber: '03000000001', verificationCode: '123456' } });
  assert.equal(paid.success, true);
  const vipSeat = changed.data.seats.find(({ rowLabel, seatNumber }) => rowLabel === 'B' && seatNumber === 4);
  const freeSeat = changed.data.seats.find(({ rowLabel, seatNumber }) => rowLabel === 'A' && seatNumber === 5);
  const pendingHold = await createReservation(customer.id, showtimeId, [vipSeat.id]);
  try {
    for (const blockedSeat of [selectedSeat, vipSeat]) {
      const blocked = await api(page, layoutEndpoint, { method: 'PUT', headers: csrf,
        body: JSON.stringify({ seats: [{ id: freeSeat.id, isActive: false }, { id: blockedSeat.id, isActive: false }] }) });
      assert.equal(blocked.status, 409, JSON.stringify(blocked.data));
      assert.match(blocked.data.message, /reserved or upcoming booked seat/);
    }
  } finally {
    await cancelReservation(pendingHold.reservationId, customer.id);
  }
  assert.deepEqual((await api(page, layoutEndpoint)).data.seats, changed.data.seats, 'Protected edits must roll back the entire batch');
  const removal = await api(page, '/api/admin/movies/' + movieId, { method: 'DELETE', headers: csrf });
  assert.equal(removal.status, 409);
  await go(editPath);
  await page.waitForSelector('main input[type="time"]');
  await input(page, 'main input[type="time"]', '21:00');
  assert.equal((await result(page, '/api/admin/showtimes/' + showtimeId, 'PUT', 'Save Changes')).status, 409);

  const customerContext = await browser.createBrowserContext();
  const booking = await customerContext.newPage();
  await booking.setViewport({ width: 1080, height: 780 });
  await booking.goto(origin);
  assert.equal((await api(booking, '/api/auth/login', { method: 'POST', headers: csrf, body: JSON.stringify(customer) })).status, 200);
  assert.equal((await api(booking, '/api/admin/showtimes/' + showtimeId)).status, 403);
  await booking.goto(origin + '/booking?showtimeId=' + showtimeId, { waitUntil: 'networkidle0' });
  const seatResponse = (await api(booking, '/api/showtimes/' + showtimeId + '/seats')).data;
  const selectable = seatResponse.seats.find(({ id }) => id === selectedSeat.id);
  assert.equal(selectable.id, selectedSeat.id);
  await clickText(booking, 'button', 'View in 3D');
  await booking.waitForSelector('dialog canvas');
  await clickText(booking, 'dialog button', 'Preview a seat');
  await booking.type('dialog input[aria-label="Search seat identifier"]', 'A1');
  await booking.locator('dialog [data-preview-seat="A1"]').click();
  await contains(booking, 'dialog [data-seat-details]', 'Premium');
  await booking.waitForSelector('dialog [data-seat-availability="booked"]');
  await clickText(booking, 'dialog button', 'Preview a seat');
  await booking.type('dialog input[aria-label="Search seat identifier"]', 'B4');
  await booking.locator('dialog [data-preview-seat="B4"]').click();
  await contains(booking, 'dialog [data-seat-details]', 'VIP');
  await customerContext.close();

  await pool.query("UPDATE showtimes SET start_time=NOW()-interval '3 hours', end_time=NOW()-interval '1 hour' WHERE id=$1", [showtimeId]);
  await page.locator('nav[aria-label="Admin navigation"] a[href="/admin/cinemas"]').click();
  await clickText(page, 'dialog[open] button', 'Confirm');
  await page.waitForFunction(() => location.pathname === '/admin/cinemas');
  await page.waitForSelector('input[aria-label="Search cinemas"]');
  await page.type('input[aria-label="Search cinemas"]', cinema.name);
  await page.locator(`a[href="/admin/cinemas/${cinema.id}/edit"]`).click();
  await page.waitForSelector('#cinema-address');
  await input(page, '#cinema-address', 'Updated fixture address');
  assert.equal((await result(page, '/api/admin/cinemas/' + cinema.id, 'PUT', 'Save Changes')).status, 200);
  const historical = (await api(page, '/api/admin/bookings/' + paid.booking.bookingReference)).data.booking;
  assert.equal(historical.cinemaAddress, 'Original fixture address');
  assert.equal(historical.cinemaName, cinema.name);
  await page.locator('nav[aria-label="Admin navigation"] a[href="/admin/movies"]').click();
  await page.locator(`[aria-label="Archive or delete ${originalTitle} Edited"]`).click();
  await clickText(page, 'dialog[open] button', 'Confirm');
  await contains(page, '.capsule-toast[data-tone="warning"]', 'safely archived');
  assert.equal((await api(page, '/api/admin/movies/' + movieId)).data.movie.status, 'inactive');
  assert.equal((await api(page, '/api/admin/bookings/' + paid.booking.bookingReference)).status, 200);
  assert.deepEqual(errors, []);
  console.log('PASS dedicated routes, protected edits, title logo upload/replacement/removal and fallback, portrait posters, bulk and individual seating, transaction rollback, 3D compatibility, toast stacking and dismissal, and historical venue snapshots.');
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
    if (movieId) await pool.query('DELETE FROM movies WHERE id=$1', [movieId]);
  } finally {
    await pool.end();
    rmSync(uploads, { recursive: true, force: true });
  }
}
