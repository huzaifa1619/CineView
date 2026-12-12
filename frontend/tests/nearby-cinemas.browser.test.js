import assert from 'node:assert/strict';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';
import { preview } from 'vite';
import { cinemaDistanceKm } from '../src/utils/cinemaDistance.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const screenshotDir = fileURLToPath(new URL('../../docs/screenshots/', import.meta.url));
const mockCinemas = [
  { id: 1, name: 'Atlas Cinema', city: 'Demo City', address: '1 Example Road', latitude: 0, longitude: 0.1, imagePath: '/missing-cinema.png', facilities: ['Lift', 'Accessible seating'], phoneNumber: '+92 51 555 0100' },
  { id: 2, name: 'Harbor Cinema', city: 'Harbor City', address: '2 Example Road', latitude: 0, longitude: 0.02, imagePath: null, facilities: [], phoneNumber: null },
  { id: 3, name: 'Metro Cinema', city: 'Demo City', address: '3 Example Road', latitude: null, longitude: null, imagePath: null, facilities: [], phoneNumber: null },
];
const mockMovies = [
  ['Dune: Part Two', 'dune-part-two', 'Science Fiction'],
  ['Deadpool & Wolverine', 'deadpool-and-wolverine', 'Action'],
  ['Inside Out 2', 'inside-out-2', 'Animation'],
].map(([title, slug, genre], index) => ({
  id: index + 1,
  title,
  status: 'now_showing',
  description: 'Explore the current CineView programme and find your next screening.',
  durationMinutes: 120,
  releaseDate: '2024-06-01',
  ageRating: 'PG-13',
  genres: [{ id: index + 1, name: genre }],
  posterPath: `/images/movies/${slug}-poster.jpg`,
  backdropPath: `/images/movies/${slug}-backdrop.jpg`,
}));
const trigger = 'button[aria-label="Find Nearby Cinemas"]';
const panel = '[role="dialog"][aria-hidden="false"]';
const search = `${panel} input`;
const city = `${panel} button[aria-label^="Choose city manually"]`;
const capture = process.argv.includes('--screenshots');
const liveTiles = process.argv.includes('--live-tiles');
const tile = '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"><path fill="#e8e4dc" d="M0 0H256V256H0z"/><path fill="#c7dcb9" d="M148 23h78v85h-78z"/><path stroke="#faf9f6" stroke-width="9" fill="none" d="M0 38h256M0 187h256M57 0v256M134 0v256M236 0v256M0 125h256"/><path stroke="#f5d988" stroke-width="13" d="M0 231l256-83"/></svg>';
assert.equal(cinemaDistanceKm({ latitude: 0, longitude: 0 }, mockCinemas[2]), null);
assert.ok(Math.abs(cinemaDistanceKm({ latitude: 0, longitude: 0 }, mockCinemas[1]) - 2.224) < 0.001);

const server = await preview({ root, logLevel: 'silent', preview: { host: '127.0.0.1', port: 5207, strictPort: true } });
const origin = 'http://127.0.0.1:5207';
let browser;
try {
  browser = await puppeteer.launch({ headless: process.env.CINEVIEW_HEADLESS_SHELL === '1' ? 'shell' : true, args: ['--no-sandbox'] });

  async function setup({ role = null, geo = 'granted', failFirst = false, mapped = true, failTiles = false, viewport = { width: 1440, height: 900 } } = {}) {
    const page = await browser.newPage();
    page.setDefaultTimeout(8000);
    await page.setViewport(viewport);
    let lists = 0;
    let details = 0;
    const apiRequests = [];
    const errors = [];
    const tiles = [];
    const assets = [];
    page.on('pageerror', (error) => errors.push(error.message));
    await page.evaluateOnNewDocument((mode) => {
      window.locationRequests = 0;
      Object.defineProperty(navigator, 'geolocation', { value: {
        getCurrentPosition(success, failure) {
          window.locationRequests++;
          setTimeout(() => {
            if (mode === 'denied') failure({ code: 1 });
            else if (mode === 'unavailable') failure({ code: 2 });
            else if (mode === 'timeout') failure({ code: 3 });
            else success({ coords: { latitude: 0, longitude: 0, accuracy: mode === 'inaccurate' ? 7500 : 20 } });
          }, 20);
        },
      } });
    }, geo);
    await page.setRequestInterception(true);
    page.on('request', async (request) => {
      const url = new URL(request.url());
      if (url.origin === origin && url.pathname.startsWith('/assets/')) assets.push(url.pathname);
      if (url.origin === 'https://tile.openstreetmap.org') {
        tiles.push(url.pathname);
        if (liveTiles && !failTiles) return request.continue();
        return request.respond(failTiles ? { status: 503 } : { status: 200, contentType: 'image/svg+xml', body: tile });
      }
      if (url.origin !== origin || !url.pathname.startsWith('/api/')) return request.continue();
      apiRequests.push({ path: url.pathname, query: url.search, body: request.postData() });
      let payload = { success: true, movies: url.searchParams.get('status') === 'coming_soon' ? [] : mockMovies, genres: [], total: mockMovies.length };
      let code = 200;
      if (url.pathname === '/api/auth/me') payload = { success: true, user: role && { id: 123, fullName: 'Popup Reviewer', email: 'reviewer@example.test', role } };
      if (url.pathname === '/api/cinemas') {
        lists++;
        await new Promise((resolve) => setTimeout(resolve, 250));
        code = failFirst && lists === 1 ? 503 : 200;
        const cinemas = mapped ? mockCinemas : mockCinemas.map((entry) => ({ ...entry, latitude: null, longitude: null }));
        payload = code === 200 ? { success: true, cinemas } : { success: false };
      }
      if (/^\/api\/cinemas\/[^/]+\/movies$/.test(url.pathname)) payload = { success: true, movies: [] };
      if (/^\/api\/cinemas\/[^/]+$/.test(url.pathname)) {
        details++;
        const id = url.pathname.split('/').pop();
        const cinema = mockCinemas.find((entry) => String(entry.id) === id);
        await new Promise((resolve) => setTimeout(resolve, 150));
        code = cinema ? 200 : id === '500' ? 503 : /^\d+$/.test(id) ? 404 : 400;
        payload = cinema ? { success: true, cinema } : { success: false };
      }
      return request.respond({ status: code, contentType: 'application/json', body: JSON.stringify(payload) });
    });
    await page.goto(origin, { waitUntil: 'networkidle0' });
    return { page, counts: () => [lists, details], apiRequests, errors, tiles, assets };
  }

  const textIn = (page, selector, value) => page.waitForFunction(
    (css, expected) => document.querySelector(css)?.innerText.includes(expected), {}, selector, value);
  async function button(page, label) {
    const handle = await page.waitForFunction((selector, value) =>
      [...document.querySelectorAll(selector + ' button')].find((node) => node.textContent.trim() === value), {}, panel, label);
    await handle.asElement().click();
    await handle.dispose();
  }
  const names = (page) => page.$$eval(`${panel} article h3`, (entries) => entries.map(({ textContent }) => textContent));
  async function changeGuestPreference(page, id) {
    await page.evaluate((id) => {
      const key = 'cineview.preferredCinemaId';
      const newValue = id === null ? null : String(id);
      if (newValue === null) localStorage.removeItem(key);
      else localStorage.setItem(key, newValue);
      window.dispatchEvent(new StorageEvent('storage', { key, newValue, storageArea: localStorage }));
    }, id);
  }
  const badgeOwner = (page, badge) => page.$$eval(`${panel} article`, (cards, value) => cards
    .filter((card) => [...card.querySelectorAll('span')].some((span) => span.textContent === value))
    .map((card) => card.querySelector('h3').textContent), badge);
  async function save(page, filename) {
    if (capture) await page.screenshot({ path: path.join(screenshotDir, filename) });
  }
  async function selectCity(page, value) {
    await page.click(city);
    await page.click(`${panel} [role="option"][id="${await page.$$eval(`${panel} [role="option"]`, (nodes, label) =>
      nodes.find((node) => node.textContent.trim() === label).id, value)}"]`);
  }

  const guest = await setup();
  const { page } = guest;
  assert.deepEqual(guest.counts(), [0, 0]);
  const deferredAsset = /\/assets\/(CinemaMap|AuditoriumScene|Admin\w+)-/;
  assert.deepEqual(guest.assets.filter((path) => deferredAsset.test(path)), []);
  assert.ok(await page.$('a[href="/login"]'));
  await textIn(page, 'main', 'Dune: Part Two');
  await page.focus(trigger);
  await page.keyboard.press('Enter');
  await textIn(page, panel, 'Loading cinemas');
  await page.waitForSelector(`${panel} article`);
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Search cinema or city');
  assert.equal(await page.evaluate(() => window.locationRequests), 0);
  assert.deepEqual(await names(page), ['Atlas Cinema', 'Harbor Cinema', 'Metro Cinema']);
  await changeGuestPreference(page, 3);
  assert.deepEqual(await names(page), ['Metro Cinema', 'Atlas Cinema', 'Harbor Cinema']);
  assert.deepEqual(await badgeOwner(page, 'Preferred'), ['Metro Cinema']);
  assert.deepEqual(await badgeOwner(page, 'Nearest'), []);
  const requestCountBeforeLocation = guest.apiRequests.length;
  await button(page, 'Use current location');
  await textIn(page, panel, 'straight-line estimates');
  assert.deepEqual(await names(page), ['Metro Cinema', 'Harbor Cinema', 'Atlas Cinema']);
  assert.deepEqual(await badgeOwner(page, 'Nearest'), ['Harbor Cinema']);
  const [preferredBorder, , regularBorder] = await page.$$eval(`${panel} article`, (cards) => cards.map((card) => getComputedStyle(card).borderTopColor));
  assert.notEqual(preferredBorder, regularBorder);
  await changeGuestPreference(page, 1);
  assert.deepEqual(await names(page), ['Atlas Cinema', 'Harbor Cinema', 'Metro Cinema']);
  assert.deepEqual(await badgeOwner(page, 'Preferred'), ['Atlas Cinema']);
  await changeGuestPreference(page, null);
  assert.deepEqual(await names(page), ['Harbor Cinema', 'Atlas Cinema', 'Metro Cinema']);
  assert.match(await page.$eval(`${panel} article`, (card) => card.innerText), /Nearest[\s\S]*2\.2 km/);
  await page.waitForFunction((selector) => !document.querySelector(selector + ' article img'), {}, panel);
  await save(page, 'module-9-phase-b-nearby-desktop.png');
  await changeGuestPreference(page, 2);
  assert.deepEqual(await badgeOwner(page, 'Preferred'), ['Harbor Cinema']);
  assert.deepEqual(await badgeOwner(page, 'Nearest'), ['Harbor Cinema']);
  await changeGuestPreference(page, 3);
  await page.type(search, 'harbor city');
  assert.deepEqual(await names(page), ['Harbor Cinema']);
  assert.deepEqual(await badgeOwner(page, 'Preferred'), []);
  await changeGuestPreference(page, 2);
  await page.$eval(search, (node) => node.select());
  await page.keyboard.press('Backspace');
  await page.focus(city);
  await page.keyboard.press('ArrowDown');
  await page.waitForSelector(`${panel} [role="listbox"]`);
  await page.keyboard.press('Escape');
  assert.ok(await page.$(panel));
  assert.equal(await page.$eval(city, (node) => document.activeElement === node), true);
  await page.keyboard.press('Enter');
  await page.keyboard.press('Home');
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  assert.equal(await page.$eval(city, (node) => node.getAttribute('aria-label')), 'Choose city manually: Demo City');
  assert.deepEqual(await page.$eval(`${panel} [aria-label="Cinema results"]`, (node) => {
    const style = getComputedStyle(node);
    return [style.scrollbarWidth, style.scrollbarColor];
  }), ['thin', 'rgb(113, 55, 68) rgb(27, 21, 26)']);
  assert.deepEqual(await names(page), ['Atlas Cinema', 'Metro Cinema']);
  assert.deepEqual(await badgeOwner(page, 'Nearest'), ['Atlas Cinema']);
  assert.deepEqual(await badgeOwner(page, 'Preferred'), []);
  await changeGuestPreference(page, null);
  await page.type(search, 'Metro');
  assert.deepEqual(await names(page), ['Metro Cinema']);
  assert.doesNotMatch(await page.$eval(`${panel} article`, (node) => node.innerText), /Nearest| km/);
  await page.type(search, 'xyz');
  await textIn(page, panel, 'No cinemas match');
  await page.$eval(search, (node) => node.select());
  await page.keyboard.press('Backspace');
  assert.deepEqual(guest.tiles, []);
  assert.deepEqual(guest.counts(), [1, 0]);
  assert.equal(guest.apiRequests.length, requestCountBeforeLocation);
  assert.deepEqual(guest.assets.filter((path) => deferredAsset.test(path)), []);
  assert.deepEqual(await page.evaluate(() => ({
    persistent: Object.keys(localStorage),
    session: Object.fromEntries(Object.entries(sessionStorage).map(([key, value]) => [key, JSON.parse(value)])),
  })), { persistent: [], session: { 'cv:nearby-filters': { query: '', city: 'Demo City' } } });
  await page.click(`${panel} a[href="/cinemas/1"]`);
  await textIn(page, 'main', 'Loading cinema details');
  await textIn(page, 'main', 'Lift');
  assert.equal(new URL(page.url()).pathname, '/cinemas/1');
  assert.equal(await page.$eval('a[href^="tel:"]', (node) => node.getAttribute('href')), 'tel:+92515550100');
  const map = '.cv-cinema-map';
  await page.waitForSelector(`${map} .leaflet-tile-loaded`, { timeout: 16000 });
  assert.equal(guest.assets.filter((path) => /\/CinemaMap-.*\.js$/.test(path)).length, 1);
  assert.equal(guest.apiRequests.filter(({ path }) => path === '/api/cinemas/1/movies').length, 1);
  await page.waitForSelector(`${map} .cv-cinema-map-pin[title="Atlas Cinema"]`);
  assert.match(await page.$eval(`${map} .leaflet-control-attribution`, (node) => node.textContent), /OpenStreetMap/);
  const directions = () => page.$eval('a[href^="https://www.google.com/maps/dir/"]', (node) => [node.href, node.target]);
  const [mappedUrl, target] = await directions();
  assert.equal(target, '_blank');
  const params = new URL(mappedUrl).searchParams;
  assert.equal(params.get('destination'), '0,0.1');
  assert.equal(params.has('origin'), false);
  await save(page, 'module-9-phase-c-map-desktop.png');
  const getZoom = () => Math.max(...guest.tiles.map((tilePath) => Number(tilePath.split('/')[1])));
  assert.equal(getZoom(), 15);
  const box = await (await page.$(map)).boundingBox();
  const marker = () => page.$eval(`${map} .cv-cinema-map-pin`, (node) => Math.round(node.getBoundingClientRect().left));
  const centered = await marker();
  await page.mouse.move(box.x + box.width / 2, box.y + 55);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 80, box.y + 75, { steps: 5 });
  try {
    await page.waitForFunction((selector, initial) =>
      Math.abs(document.querySelector(selector).getBoundingClientRect().left - initial) > 25,
    {}, `${map} .cv-cinema-map-pin`, centered);
  } finally {
    await page.mouse.up();
  }
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.wheel({ deltaY: -100 });
  assert.equal(getZoom(), 15);
  await page.click(`${map} .leaflet-control-zoom-in`);
  await page.waitForSelector(`${map} img[src^="https://tile.openstreetmap.org/16/"]`);
  await page.waitForSelector(`${map}.leaflet-zoom-anim`, { hidden: true });
  await page.reload({ waitUntil: 'networkidle0' });
  await page.waitForSelector(`${map} .cv-cinema-map-pin`);
  await page.click('nav[aria-label="Breadcrumb"] a');
  await page.waitForFunction(() => location.pathname === '/');
  await page.click(trigger);
  await page.waitForSelector(`${panel} article`);
  await page.keyboard.press('Escape');
  await page.waitForSelector(panel, { hidden: true });
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-label')), 'Find Nearby Cinemas');
  await page.click(trigger);
  await textIn(page, panel, 'Use your location or choose a city');
  assert.deepEqual(guest.counts(), [2, 2]);
  assert.ok(guest.apiRequests.filter(({ path }) => path.startsWith('/api/cinemas')).every(({ query, body }) => !query && !body));
  await page.click('a[aria-label="CineView home"]');
  await page.waitForSelector(panel, { hidden: true });
  await page.type('input[aria-label="Search movies"]', 'Dune');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() => location.pathname === '/movies' && new URLSearchParams(location.search).get('q') === 'Dune');
  assert.deepEqual(guest.errors, []);
  await page.close();
  console.log('PASS guest popup navigation, refresh, cinema metadata, Leaflet marker/zoom/pan/attribution, scroll-wheel protection, coordinate directions, and existing movie search.');

  for (const [role, geo, expected] of [
    ['user', 'denied', 'Location permission denied'], ['admin', 'inaccurate', 'too imprecise'],
    [null, 'unavailable', 'Location is unavailable'], [null, 'timeout', 'Location timed out'],
  ]) {
    const state = await setup({ role, geo, failFirst: geo === 'denied' });
    const tab = state.page;
    if (role) await tab.waitForSelector('a[href="/my-bookings"]');
    await tab.click(trigger);
    if (geo === 'denied') {
      await textIn(tab, panel, 'Cinemas could not be loaded');
      await button(tab, 'Try again');
    }
    await tab.waitForSelector(`${panel} article`);
    await button(tab, 'Use current location');
    await textIn(tab, panel, expected);
    assert.deepEqual(await names(tab), ['Atlas Cinema', 'Harbor Cinema', 'Metro Cinema']);
    await selectCity(tab, 'Harbor City');
    assert.deepEqual(await names(tab), ['Harbor Cinema']);
    if (geo === 'denied') await save(tab, 'module-9-phase-b-manual-city-desktop.png');
    if (role === 'admin') {
      await tab.click('button[aria-label^="Account menu"]');
      await tab.waitForSelector('a[href="/admin/dashboard"]');
      await tab.waitForSelector(panel, { hidden: true });
    }
    if (role === 'user') {
      await tab.click('nav a[href="/my-bookings"]');
      await tab.waitForFunction(() => location.pathname === '/my-bookings');
    }
    assert.deepEqual(state.errors, []);
    await tab.close();
  }
  const unmapped = await setup({ mapped: false });
  await unmapped.page.click(trigger);
  await unmapped.page.waitForSelector(`${panel} article`);
  await button(unmapped.page, 'Use current location');
  await textIn(unmapped.page, panel, 'don’t have map coordinates yet');
  assert.doesNotMatch(await unmapped.page.$eval(`${panel} [aria-label="Cinema results"]`, (node) => node.innerText), /Nearest|\d\s*km/);
  await unmapped.page.close();
  const detail = await setup({ role: 'user', failTiles: true });
  await detail.page.goto(`${origin}/cinemas/3`, { waitUntil: 'networkidle0' });
  await textIn(detail.page, 'main', 'Map location unavailable');
  await textIn(detail.page, 'main', 'Public phone number unavailable');
  await textIn(detail.page, 'main', 'Facility information unavailable');
  assert.equal(await detail.page.$(map), null);
  assert.deepEqual(detail.tiles, []);
  assert.equal(detail.assets.some((path) => deferredAsset.test(path)), false);
  const addressHref = await detail.page.$eval('a[href^="https://www.google.com/maps/dir/"]', (node) => node.href);
  assert.equal(new URL(addressHref).searchParams.get('destination'), '3 Example Road, Demo City');
  await save(detail.page, 'module-9-phase-c-without-coordinates-desktop.png');
  for (const [id, expected] of [['invalid', 'Cinema not found'], [999, 'Cinema not found'], [500, 'Could not load cinema details'], [1, 'Map tiles are unavailable']]) {
    await detail.page.goto(`${origin}/cinemas/${id}`, { waitUntil: 'networkidle0' });
    await textIn(detail.page, 'main', expected);
  }
  assert.deepEqual(detail.errors, []);
  await detail.page.close();
  const mobile = await setup({ role: 'user', viewport: { width: 375, height: 720, isMobile: true, hasTouch: true } });
  await mobile.page.click(trigger);
  await mobile.page.waitForSelector(`${panel} article`);
  const popupBounds = await mobile.page.$eval(panel, (node) => {
    const { left, right, bottom } = node.getBoundingClientRect();
    return { left, right, bottom, width: innerWidth, height: innerHeight };
  });
  assert.ok(popupBounds.left >= 0 && popupBounds.right <= popupBounds.width &&
    popupBounds.bottom <= popupBounds.height, JSON.stringify(popupBounds));
  await mobile.page.click('button[aria-label="Toggle navigation menu"]');
  await mobile.page.waitForSelector(panel, { hidden: true });
  assert.equal(await mobile.page.$eval('button[aria-label="Toggle navigation menu"]', (node) => node.getAttribute('aria-expanded')), 'true');
  await mobile.page.goto(`${origin}/cinemas/3`, { waitUntil: 'networkidle0' });
  await textIn(mobile.page, 'main', 'Map location unavailable');
  assert.equal(await mobile.page.evaluate(() => document.documentElement.scrollWidth), 375);
  console.log('PASS custom city selection by mouse and keyboard, slim dark scrollbar, unmapped cinema messaging, location fallbacks, API retry, and 375 px layout.');
} finally {
  if (browser) await browser.close();
  await new Promise((resolve) => server.httpServer.close(resolve));
}
