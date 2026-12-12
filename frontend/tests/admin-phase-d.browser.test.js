import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';
import { preview } from 'vite';

const root = fileURLToPath(new URL('../..', import.meta.url));
const requireBackend = createRequire(new URL('../../backend/package.json', import.meta.url));
const port = Number(process.env.CINEVIEW_BROWSER_PORT || 5199);
const origin = `http://localhost:${port}`;
process.env.NODE_ENV = 'test';
process.env.CLIENT_URL = origin;
process.env.PUBLIC_APP_URL = origin;
const { pool } = requireBackend('./src/config/db');
const screenshotDir = path.join(root, 'docs', 'screenshots');
const capture = process.argv.includes('--screenshots');
const capturePhaseE = process.argv.includes('--phase-e-screenshots');
const captureBackdrop = process.argv.includes('--backdrop-screenshots');
const captureRefinement = process.argv.includes('--refinement-screenshots');
const pkt = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi', year: 'numeric', month: '2-digit', day: '2-digit' });
const day = (offset) => pkt.format(new Date(Date.now() + offset * 86400000));
const id = randomUUID().slice(0, 8);
const fixtures = { users: [], cinemas: [], movies: [] };
const pause = (duration) => new Promise((resolve) => setTimeout(resolve, duration));
let browser, frontend, backend, temporary, stage;
const pageErrors = [];
const consoleErrors = [];

function passed(name) { console.log(`PASS ${name}`); }

async function newPage(width = 1600, height = 1050) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  page.setDefaultTimeout(9000);
  await page.setViewport({ width, height });
  page.on('pageerror', (error) => pageErrors.push(error.name));
  page.on('console', (entry) => {
    if (entry.type() !== 'error') return;
    const expectedHttp = /^Failed to load resource: the server responded with a status of (400|401|403|409)\b/;
    if (!expectedHttp.test(entry.text())) {
      consoleErrors.push(entry.text().replace(/\/verify-ticket\/[A-Za-z0-9_-]+/g, '/verify-ticket/[redacted]'));
    }
  });
  const cdp = await page.createCDPSession();
  await cdp.send('Page.setDownloadBehavior', { behavior: 'allow', downloadPath: temporary });
  return page;
}

async function open(page, route) { await page.goto(origin + route, { waitUntil: 'domcontentloaded' }); }
const see = (page, value) => page.waitForFunction((text) => document.body.innerText.includes(text), {}, value);
const route = (page, value) => page.waitForFunction((url) => location.pathname + location.search === url, {}, value);
const toolbar = 'section[aria-label="Filter toolbar"]';

async function openFilters(page) {
  await page.locator(`${toolbar} button[aria-expanded=false]`).click();
  await page.waitForSelector(`${toolbar} button[aria-expanded=true]`);
}

async function toolbarAction(page, label) {
  const selector = `${toolbar} button[type=button]`;
  const action = await page.waitForFunction((selector, label) =>
    [...document.querySelectorAll(selector)].find((item) => item.textContent.trim() === label), {}, selector, label);
  await action.asElement().focus();
  assert.ok(await action.evaluate((element) => document.activeElement === element));
  await page.keyboard.press('Enter');
}

async function applyFilters(page) {
  await toolbarAction(page, 'Apply Filters');
  await page.waitForSelector(`${toolbar} button[aria-expanded=false]`);
}

async function refinementPhoto(page, name, section) {
  if (!captureRefinement) return;
  await page.evaluate(async () => {
    await document.fonts.ready;
    await new Promise((resolve) => setTimeout(resolve, 240));
  });
  const filename = path.join(screenshotDir, `refinement-${name}.png`);
  if (section) await (await page.$(section)).screenshot({ path: filename });
  else await page.screenshot({ path: filename, fullPage: false });
}

async function button(page, text, scope = 'body') {
  const handle = await page.waitForFunction((name, rootSelector) =>
    [...document.querySelectorAll(`${rootSelector} :is(button, a.admin-button)`)].find((element) =>
      !element.disabled && element.getClientRects().length && element.textContent.trim() === name), {}, text, scope)
    .catch((error) => { throw new Error(`Could not find "${text}" in ${scope}`, { cause: error }); });
  await handle.asElement().focus();
  assert.ok(await handle.evaluate((element) => element === document.activeElement), `Could not focus ${text}`);
  await page.keyboard.press('Enter');
}

async function byLabel(page, label, tag, scope = 'body') {
  const handle = await page.waitForFunction((label, tag, scope) =>
    [...document.querySelectorAll(`${scope} label`)].find((item) => item.firstElementChild?.textContent.trim() === label || item.textContent.trim().startsWith(label))?.querySelector(tag), {}, label, tag, scope);
  return handle.asElement();
}

async function select(page, label, value, scope) {
  const field = await byLabel(page, label, 'select', scope);
  const target = String(value);
  try {
    await page.waitForFunction((element, option) => [...element.options].some(({ value }) => value === option), {}, field, target);
    await field.select(target);
  } finally {
    await field.dispose();
  }
}

async function fillElement(element, value) {
  await element.evaluate((input, next) => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(input, next);
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  }, String(value));
}

async function fill(page, label, value, scope) { await fillElement(await byLabel(page, label, 'input', scope), value); }
async function search(page, value) { await fillElement(await page.waitForSelector('input[aria-label=Search]'), value); }

async function rowAction(page, name, label) {
  const selector = `main tbody :is(button, a)[aria-label=${JSON.stringify(label)}]`;
  await page.waitForFunction((text, selector) =>
    [...document.querySelectorAll(selector)].some((item) => item.closest('tr').innerText.includes(text)), {}, name, selector);
  await page.locator(selector).click();
}

async function respond(page, method, pathname, action, status = 200, parameters = {}) {
  const pending = page.waitForResponse((response) => {
    const url = new URL(response.url());
    return response.request().method() === method && url.pathname === pathname && Object.entries(parameters).every(([key, value]) => url.searchParams.get(key) === value);
  });
  pending.catch(() => {});
  await action();
  const response = await pending;
  assert.equal(response.status(), status);
  return response;
}

async function api(page, pathname, method = 'GET', body) {
  return page.evaluate(async ({ pathname, method, body }) => {
    const response = await fetch(pathname, { method, credentials: 'include', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' }, body: body && JSON.stringify(body) });
    return { status: response.status, data: await response.json().catch(() => null) };
  }, { pathname, method, body });
}

async function signIn(page, user, destination, loginPath = '/login') {
  await open(page, loginPath);
  await page.type('input[name=email]', user.email);
  await page.type('input[name=password]', user.password);
  await respond(page, 'POST', '/api/auth/login', () => page.click('button[type=submit]'));
  await route(page, destination);
}

async function photo(page, number, name) {
  if (!capture) return;
  await page.evaluate(async () => { await document.fonts.ready; });
  await page.screenshot({ path: path.join(screenshotDir, `phase-d-${number}-${name}.png`), fullPage: true });
}

async function phaseEPhoto(page, number, name) {
  if (!capturePhaseE) return;
  await page.evaluate(async () => { await document.fonts.ready; });
  await page.screenshot({ path: path.join(screenshotDir, `phase-e-${number}-${name}.png`), fullPage: false });
}

async function verifyPortal(adminPage, customerPage) {
  const menu = 'button[aria-label^="Account menu for"]';
  const entry = '[role=menuitem][href="/admin/dashboard"]';
  const guest = await newPage();
  await open(guest, '/');
  await guest.waitForSelector('header a[href="/login"]');
  assert.equal(await guest.$(menu), null);
  assert.equal(await guest.$(entry), null);
  assert.equal((await api(guest, '/api/admin/dashboard')).status, 401);
  await guest.browserContext().close();
  await adminPage.click(menu);
  await adminPage.waitForSelector(entry, { visible: true });
  await phaseEPhoto(adminPage, '01', 'administrator-profile-menu');
  await adminPage.click(entry);
  await route(adminPage, '/admin/dashboard');
  await adminPage.locator('.admin-header a[href="/"]').click();
  await route(adminPage, '/');
  await adminPage.locator(`header:not(.admin-header) ${menu}`).click();
  await adminPage.click(entry);
  await route(adminPage, '/admin/dashboard');
  await customerPage.click(menu);
  await customerPage.waitForSelector('[role=menu]', { visible: true });
  assert.equal(await customerPage.$(entry), null);
  await phaseEPhoto(customerPage, '02', 'customer-profile-menu');
  await customerPage.keyboard.press('Escape');
  await customerPage.waitForSelector('[role=menu]', { hidden: true });
  passed('Phase E admin-only profile entry and session-preserving switch; customer and guest exclusion');
}

async function verifyFloatingNavbar(page) {
  const logo = 'header a[aria-label="CineView home"]';
  const carousel = 'section[aria-label="Featured Movies Carousel"]';
  const checkLogo = () => page.$eval(logo, (item) => {
    const rect = item.getBoundingClientRect();
    const style = getComputedStyle(item);
    const controls = getComputedStyle(item.parentElement.lastElementChild);
    return { x: rect.x, y: rect.y, width: rect.width, height: rect.height, glass: style.backgroundColor,
      blur: style.backdropFilter, controls: controls.backgroundColor, controlBlur: controls.backdropFilter,
      header: getComputedStyle(item.closest('header')).backgroundColor };
  });
  for (const [width, height] of [[1600, 900], [820, 900], [390, 844]]) {
    await page.setViewport({ width, height });
    await open(page, '/');
    await page.waitForSelector(carousel);
    await page.waitForSelector(`${logo}[data-scrolled=false]`);
    const before = await checkLogo();
    assert.equal(before.glass, 'rgba(0, 0, 0, 0)');
    if (width === 1600) await phaseEPhoto(page, '03', 'homepage-navbar-top');
    await page.evaluate(() => window.scrollTo({ top: 130, behavior: 'instant' }));
    await page.waitForSelector(`${logo}[data-scrolled=true]`);
    await page.waitForFunction((selector) => {
      const item = document.querySelector(selector);
      return getComputedStyle(item).backgroundColor === getComputedStyle(item.parentElement.lastElementChild).backgroundColor;
    }, {}, logo);
    const after = await checkLogo();
    assert.deepEqual([after.x, after.y, after.width, after.height], [before.x, before.y, before.width, before.height]);
    assert.equal(after.glass, after.controls);
    assert.equal(after.blur, after.controlBlur);
    assert.equal(after.header, 'rgba(0, 0, 0, 0)');
    assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    assert.ok(await page.$eval(carousel, (item) => item.getBoundingClientRect().bottom > 160));
    if (width === 1600) await phaseEPhoto(page, '04', 'homepage-navbar-scrolled');
    if (width < 768) {
      await page.click('button[aria-label="Toggle navigation menu"]');
      const search = await page.waitForSelector('header div.rounded-2xl input[type=search]', { visible: true });
      await search.type('CineView');
      await search.press('Enter');
    } else {
      await page.type('input[aria-label="Search movies"]', 'CineView');
      await page.keyboard.press('Enter');
    }
    await route(page, '/movies?q=CineView');
  }
  await page.setViewport({ width: 1600, height: 1050 });
  passed('Phase E sticky glass logo, unchanged geometry, independent navbar and search at three widths');
}

async function openMovieEditor(page, movie) {
  await open(page, '/admin/movies');
  const input = await page.waitForSelector('input[aria-label="Search movies"]');
  await respond(page, 'GET', '/api/admin/movies', () => fillElement(input, movie.title), 200, { q: movie.title });
  const edit = await page.waitForFunction((title) => [...document.querySelectorAll('main tbody tr')]
    .find((row) => row.innerText.includes(title))?.querySelector('a[title="Edit movie"]'), {}, movie.title);
  await edit.asElement().click();
  await route(page, `/admin/movies/${movie.id}/edit`);
  await page.waitForSelector('#movie-title');
}

async function saveMovieEditor(page, id, label = 'Save Changes', status = 200) {
  const endpoint = id ? `/api/admin/movies/${id}` : '/api/admin/movies';
  const response = await respond(page, id ? 'PUT' : 'POST', endpoint, () => button(page, label, 'main form'), status);
  await route(page, '/admin/movies');
  return (await response.json()).movie;
}

async function verifyMovieEditing(adminPage, customerPage, movie) {
  const editor = 'main form';
  const carousel = 'section[aria-label="Featured Movies Carousel"]';
  const detailsPath = `/movies/${movie.id}`;
  const synopsis = 'Updated in the administrator portal with the original artwork retained.';
  const releaseDate = day(24);
  const catalogue = (status) => `/movies?${new URLSearchParams({ q: movie.title, status })}`;
  await adminPage.setCacheEnabled(false);

  await openMovieEditor(adminPage, movie);
  const trailerInput = await adminPage.waitForSelector('#movie-trailer');
  await fillElement(trailerInput, 'https://example.com/trailer');
  await button(adminPage, 'Save Changes', editor);
  await adminPage.waitForFunction(() => document.activeElement.id === 'movie-trailer' &&
    document.activeElement.getAttribute('aria-invalid') === 'true');
  const validTrailer = 'https://youtu.be/Wb8Tq_HD4E8?si=example&t=12s';
  await fillElement(trailerInput, validTrailer);
  await adminPage.$eval('#movie-description', (input, text) => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(input, text);
    input.dispatchEvent(new Event('input', { bubbles: true }));
  }, synopsis);
  await fillElement(await adminPage.$('#movie-release'), releaseDate);
  await adminPage.select('#movie-status', 'now_showing');
  await adminPage.click('#movie-featured-cb');
  await fillElement(await adminPage.$('#movie-featured-order'), 2);
  const retained = await saveMovieEditor(adminPage, movie.id);
  assert.equal(retained.description, synopsis);
  assert.equal(retained.releaseDate, releaseDate);
  assert.equal(retained.status, 'now_showing');
  assert.equal(retained.isFeatured, false);
  assert.equal(retained.featuredOrder, 2);
  assert.equal(retained.trailerUrl, validTrailer);
  assert.equal(retained.posterPath, movie.posterPath);
  assert.equal(retained.backdropPath, movie.backdropPath);

  await open(customerPage, catalogue('now_showing'));
  await customerPage.waitForSelector(`main a[href="${detailsPath}"]`);
  await open(customerPage, '/');
  await customerPage.waitForSelector(carousel);
  assert.equal(await customerPage.$eval(carousel, (section, title) =>
    [...section.querySelectorAll('button[aria-label]')].some((item) => item.ariaLabel.endsWith(`: ${title}`)), movie.title), false);

  await openMovieEditor(adminPage, movie);
  await adminPage.select('#movie-status', 'coming_soon');
  await adminPage.click('#movie-featured-cb');
  await fillElement(await adminPage.$('#movie-featured-order'), 1);
  const art = path.join(root, 'frontend', 'public', 'images', 'movies');
  await (await adminPage.$('#movie-poster')).uploadFile(path.join(art, 'inside-out-2-poster.jpg'));
  await (await adminPage.$('#movie-backdrop')).uploadFile(path.join(art, 'inside-out-2-backdrop.jpg'));
  const replaced = await saveMovieEditor(adminPage, movie.id);
  assert.equal(replaced.isFeatured, true);
  assert.equal(replaced.featuredOrder, 1);
  assert.equal(replaced.status, 'coming_soon');
  for (const field of ['posterPath', 'backdropPath']) {
    assert.match(replaced[field], /^\/uploads\/movies\//);
    assert.notEqual(replaced[field], retained[field]);
  }

  await open(customerPage, catalogue('now_showing'));
  await see(customerPage, 'No movies match your filters');
  await open(customerPage, catalogue('coming_soon'));
  const poster = await customerPage.waitForSelector(`main a[href="${detailsPath}"] img`);
  assert.equal(await poster.evaluate((img) => new URL(img.src).pathname), replaced.posterPath);
  await open(customerPage, detailsPath);
  await see(customerPage, synopsis);
  await see(customerPage, 'Coming Soon');
  await customerPage.waitForFunction((poster, backdrop) => [poster, backdrop].every((expected) =>
    [...document.images].some((img) => new URL(img.src).pathname === expected && img.naturalWidth > 0)),
  {}, replaced.posterPath, replaced.backdropPath);

  await open(customerPage, '/');
  const featured = (await api(customerPage, '/api/movies/featured')).data.movies;
  const index = featured.findIndex((item) => item.id === movie.id);
  assert.ok(index >= 0);
  assert.equal(featured[index].featuredOrder, 1);
  const slide = JSON.stringify(`Show slide ${index + 1}: ${movie.title}`);
  const slideButton = await customerPage.waitForSelector(`${carousel} button[aria-label=${slide}]`);
  await slideButton.click();
  await customerPage.waitForFunction((selector, title, backdrop) => {
    const section = document.querySelector(selector);
    const img = section?.querySelector('img');
    return section?.querySelector('h1')?.textContent.trim() === title &&
      img?.naturalWidth > 0 && new URL(img.src).pathname === backdrop;
  }, {}, carousel, movie.title, replaced.backdropPath);
  await adminPage.setCacheEnabled(true);
  passed('movie edits with retained or replaced artwork, featured settings, release status, and customer catalogue, details and hero');
}

async function verifyBackdropPositioning(adminPage, customerPage) {
  const section = 'section[aria-label="Backdrop positioning"]';
  const customerHero = 'section[aria-label="Featured Movies Carousel"]';
  const controls = () => adminPage.$$eval(`${section} input[type="range"]`, (inputs) => inputs.map((input) => input.valueAsNumber));
  const setPosition = async (x, y) => {
    const [horizontal, vertical] = await adminPage.$$(`${section} input[type="range"]`);
    await fillElement(horizontal, x);
    await fillElement(vertical, y);
  };
  const position = (page, selector) => page.$eval(`${selector} img`, (img) => getComputedStyle(img).objectPosition);
  const preview = (label) => `section[aria-label="${label} hero preview"]`;
  const dimensions = (page, selector) => page.$eval(selector, (element) => {
    const title = element.querySelector('h1, h4');
    return [element.offsetWidth, element.offsetHeight, getComputedStyle(title).fontSize];
  });
  const imageReady = (page, selector) => page.waitForFunction((selector) => {
    const image = document.querySelector(`${selector} img`);
    return image?.naturalWidth > 0 && image.getBoundingClientRect().width > 1;
  }, {}, selector);
  const captureImage = async (page, filename, selector) => {
    if (!captureBackdrop) return;
    await page.evaluate(async () => {
      await document.fonts.ready;
      const image = document.querySelector('section[aria-label="Featured Movies Carousel"] img, details[open] [data-testid="hero-preview-drag"] img');
      await image?.decode();
      await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    });
    const output = path.join(screenshotDir, `backdrop-${filename}.png`);
    if (selector) await (await page.$(selector)).screenshot({ path: output });
    else await page.screenshot({ path: output, fullPage: false });
  };
  async function selectSlide(id) {
    const list = (await api(customerPage, '/api/movies/featured')).data.movies;
    const index = list.findIndex((entry) => entry.id === id);
    assert.ok(index >= 0);
    const slide = list[index];
    await customerPage.waitForSelector(customerHero);
    await customerPage.hover(customerHero);
    await customerPage.click(`${customerHero} button[aria-label=${JSON.stringify(`Show slide ${index + 1}: ${slide.title}`)}]`);
    await customerPage.waitForFunction((selector, title, path) => {
      const hero = document.querySelector(selector);
      const image = hero?.querySelector('img');
      return hero?.querySelector('h1')?.textContent.trim() === title &&
        image?.naturalWidth > 0 && new URL(image.src).pathname === path;
    }, {}, customerHero, slide.title, slide.backdropPath);
    return list;
  }

  await adminPage.setCacheEnabled(false);
  await open(adminPage, '/admin/movies/new');
  await adminPage.waitForSelector(`${section} input[type="range"]`);
  assert.deepEqual(await controls(), [50, 50]);
  const title = process.env.CINEVIEW_BACKDROP_SCREENSHOT_ARTWORK ? 'Avengers: Doomsday - Crop Review' : `Backdrop Crop Review ${id}`;
  await fillElement(await adminPage.$('#movie-title'), title);
  await adminPage.type('#movie-description', 'A live hero preview showing how a wide backdrop crops on each screen.');
  await fillElement(await adminPage.$('#movie-release'), day(24));
  await adminPage.select('#movie-status', 'coming_soon');
  await adminPage.click('#movie-featured-cb');
  await fillElement(await adminPage.$('#movie-featured-order'), 1);
  await adminPage.$eval('main fieldset legend', (legend) => legend.parentElement.querySelector('button').click());
  const artwork = path.join(root, 'frontend', 'public', 'images', 'movies');
  await (await adminPage.$('#movie-poster')).uploadFile(path.join(artwork, 'dune-part-two-poster.jpg'));
  await (await adminPage.$('#movie-backdrop')).uploadFile(
    process.env.CINEVIEW_BACKDROP_SCREENSHOT_ARTWORK || path.join(artwork, 'inside-out-2-backdrop.jpg')
  );
  await (await adminPage.waitForFunction(() => [...document.querySelectorAll('main summary')].find((el) => el.textContent === 'Live hero preview'))).asElement().click();
  await imageReady(adminPage, preview('Desktop'));
  assert.ok(await adminPage.$eval(`${preview('Desktop')} img`, (img) => img.src.startsWith('blob:')));
  const created = await saveMovieEditor(adminPage, null, 'Save Movie', 201);
  fixtures.movies.push(created.id);
  assert.equal(created.backdropPositionX, 50);
  assert.equal(created.backdropPositionY, 50);

  await customerPage.setViewport({ width: 1440, height: 900 });
  await open(customerPage, '/');
  await selectSlide(created.id);
  assert.equal(await position(customerPage, customerHero), '50% 50%');
  const desktopSize = await dimensions(customerPage, customerHero);
  await captureImage(customerPage, '03-homepage-before');

  await openMovieEditor(adminPage, created);
  assert.deepEqual(await controls(), [50, 50]);
  await captureImage(adminPage, '01-positioning-controls', section);
  await (await adminPage.waitForFunction(() => [...document.querySelectorAll('main summary')].find((el) => el.textContent === 'Live hero preview'))).asElement().click();
  await imageReady(adminPage, preview('Desktop'));
  assert.deepEqual(await dimensions(adminPage, preview('Desktop')), desktopSize);
  assert.equal(await adminPage.$eval(`${preview('Desktop')} img`, (img) => new URL(img.src).pathname), created.backdropPath);
  await setPosition(74, 16);
  assert.equal(await position(adminPage, preview('Desktop')), '74% 16%');
  await button(adminPage, 'Reset to Center', section);
  assert.deepEqual(await controls(), [50, 50]);

  const drag = async (dx, dy) => {
    const frame = await adminPage.$('[data-testid="hero-preview-drag"]');
    await frame.evaluate((element) => element.scrollIntoView({ block: 'center' }));
    const { x, y, width, height } = await frame.boundingBox();
    await adminPage.mouse.move(x + width / 2, y + height / 2);
    await adminPage.mouse.down();
    await adminPage.mouse.move(x + width / 2 + dx, y + height / 2 + dy, { steps: 4 });
    await adminPage.mouse.up();
    await adminPage.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  };
  await drag(0, 22);
  const [desktopX, desktopY] = await controls();
  assert.equal(desktopX, 50);
  assert.ok(desktopY < 50);

  await customerPage.setViewport({ width: 390, height: 844 });
  await open(customerPage, '/');
  await selectSlide(created.id);
  await button(adminPage, 'Mobile', '[aria-label="Hero preview viewport"]');
  await imageReady(adminPage, preview('Mobile'));
  const mobilePreviewSize = await dimensions(adminPage, preview('Mobile'));
  const mobileHomepageSize = await dimensions(customerPage, customerHero);
  assert.deepEqual(mobilePreviewSize, mobileHomepageSize,
    `Mobile hero preview ${mobilePreviewSize.join(', ')} vs. homepage ${mobileHomepageSize.join(', ')}`);
  await drag(25, 0);
  const [mobileX, mobileY] = await controls();
  assert.ok(mobileX < 50);
  assert.equal(mobileY, desktopY);
  await setPosition(70, 0);
  assert.equal(await position(adminPage, preview('Mobile')), '70% 0%');
  await captureImage(adminPage, '05-mobile-hero-preview', section);
  await button(adminPage, 'Desktop', '[aria-label="Hero preview viewport"]');
  await imageReady(adminPage, preview('Desktop'));
  assert.equal(await position(adminPage, preview('Desktop')), '70% 0%');
  await captureImage(adminPage, '02-live-hero-preview', section);
  const saved = await saveMovieEditor(adminPage, created.id);
  assert.equal(saved.backdropPath, created.backdropPath);
  assert.deepEqual([saved.backdropPositionX, saved.backdropPositionY], [70, 0]);

  await openMovieEditor(adminPage, created);
  assert.deepEqual(await controls(), [70, 0]);
  await button(adminPage, 'Cancel', 'main form');
  await route(adminPage, '/admin/movies');
  await customerPage.setViewport({ width: 1440, height: 900 });
  await open(customerPage, '/');
  const featured = await selectSlide(created.id);
  assert.equal(await position(customerPage, customerHero), '70% 0%');
  await captureImage(customerPage, '04-homepage-after');
  const other = featured.find((entry) => entry.id !== created.id);
  await selectSlide(other.id);
  assert.equal(await position(customerPage, customerHero), `${other.backdropPositionX}% ${other.backdropPositionY}%`);
  assert.notEqual(await position(customerPage, customerHero), '70% 0%');

  await openMovieEditor(adminPage, created);
  await (await adminPage.waitForFunction(() => [...document.querySelectorAll('main summary')].find((el) => el.textContent === 'Live hero preview'))).asElement().click();
  await adminPage.select('#movie-status', 'inactive');
  await adminPage.waitForFunction((selector) => document.querySelector(selector)?.textContent.includes('Archived'), {}, preview('Desktop'));
  await adminPage.select('#movie-status', 'coming_soon');
  await (await adminPage.$('#movie-backdrop')).uploadFile(path.join(artwork, 'dune-part-two-backdrop.jpg'));
  await adminPage.waitForFunction((selector) => {
    const image = document.querySelector(`${selector} img`);
    return image?.src.startsWith('blob:') && image.naturalWidth > 0;
  }, {}, preview('Desktop'));
  assert.equal(await position(adminPage, preview('Desktop')), '70% 0%');
  const replaced = await saveMovieEditor(adminPage, created.id);
  assert.notEqual(replaced.backdropPath, created.backdropPath);
  assert.deepEqual([replaced.backdropPositionX, replaced.backdropPositionY], [70, 0]);
  await open(customerPage, '/');
  await selectSlide(created.id);
  assert.equal(await position(customerPage, customerHero), '70% 0%');
  await customerPage.setViewport({ width: 1600, height: 1050 });
  await adminPage.setCacheEnabled(true);
  passed('backdrop sliders, drag on both axes, reset, live previews matching customer hero dimensions, and independent crop after refresh and replacement');
}

async function verifyDialog(page, customer, mobile = false) {
  const selector = 'dialog[open]';
  const history = '[role=region][aria-label="Recent booking history"]';
  await page.waitForSelector(`${selector} ${history}`);
  await see(page, 'Up to 25 recent persisted bookings.');
  assert.ok(await page.$eval(selector, (dialog, email) => dialog.textContent.includes(email), customer.email));
  const layout = await page.evaluate((selector, history) => {
    const dialog = document.querySelector(selector);
    const list = dialog.querySelector(history);
    const backdrop = getComputedStyle(dialog, '::backdrop');
    const rect = dialog.getBoundingClientRect();
    return { locked: document.documentElement.style.overflow, position: backdrop.position, bottom: backdrop.bottom,
      top: backdrop.top, left: backdrop.left, right: backdrop.right, color: backdrop.backgroundColor,
      listScroll: list.scrollHeight > list.clientHeight, fits: rect.left >= 0 && rect.right <= innerWidth && rect.bottom <= innerHeight };
  }, selector, history);
  assert.equal(layout.locked, 'hidden');
  assert.equal(layout.position, 'fixed');
  assert.deepEqual([layout.top, layout.right, layout.bottom, layout.left], Array(4).fill('0px'));
  assert.notEqual(layout.color, 'rgba(0, 0, 0, 0)');
  assert.ok(layout.listScroll && layout.fits);
  if (!mobile) await phaseEPhoto(page, '05', 'user-details-scrollable-history');
  await page.focus(`${selector} ${history}`);
  await page.keyboard.press('End');
  await page.waitForFunction((selector) => document.querySelector(selector).scrollTop > 0, {}, history);
  await page.keyboard.press('Tab');
  assert.ok(await page.$eval(selector, (dialog) => dialog.contains(document.activeElement)));
  await page.keyboard.press('Escape');
  await page.waitForSelector(selector, { hidden: true });
  const closed = await page.evaluate(() => [document.documentElement.style.overflow, document.activeElement.getAttribute('aria-label')]);
  assert.notEqual(closed[0], 'hidden');
  assert.equal(closed[1], `View ${customer.name}`);
}

async function verifyResponsiveAdmin(page, paths, customer) {
  for (const [width, height] of [[1600, 900], [820, 900], [390, 844]]) {
    await page.setViewport({ width, height });
    for (const section of paths) {
      await open(page, `/admin/${section}`);
      await page.waitForSelector('.admin-shell header h1', { visible: true });
      await page.waitForFunction(() => !document.querySelector('main [role=status]'));
      assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${section} leaked horizontal scroll at ${width}`);
    }
  }
  await open(page, '/admin/users');
  await respond(page, 'GET', '/api/admin/users', () => search(page, customer.email), 200, { q: customer.email });
  await page.waitForFunction(() => {
    const table = document.querySelector('[aria-label="Results table"]');
    return table && table.scrollWidth > table.clientWidth;
  });
  await rowAction(page, customer.name, `View ${customer.name}`);
  await verifyDialog(page, customer, true);
  await page.click('button[aria-label="Open admin menu"]');
  await page.waitForFunction(() => document.documentElement.style.overflow === 'hidden' && document.querySelector('main').closest('[inert]'));
  await page.keyboard.press('Escape');
  await page.waitForFunction(() => document.documentElement.style.overflow !== 'hidden' && document.activeElement.getAttribute('aria-label') === 'Open admin menu');
  await open(page, '/admin/showtimes');
  await see(page, 'Add Showtime');
  await page.waitForSelector('main tbody tr');
  await phaseEPhoto(page, '07', 'mobile-admin-showtimes');
  await button(page, 'Add Showtime');
  await route(page, '/admin/showtimes/new');
  await page.waitForSelector('main form select');
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await button(page, 'Back', 'main');
  await route(page, '/admin/showtimes');
  await page.setViewport({ width: 1600, height: 1050 });
  passed('Phase E all seven admin pages at desktop, tablet and mobile widths; mobile table, dialog and sidebar');
}

async function download(filename) {
  const location = path.join(temporary, filename);
  for (let count = 0; count < 45; count++) {
    if (fs.existsSync(location) && fs.statSync(location).size > 0) return fs.readFileSync(location);
    await pause(100);
  }
  throw new Error(`Download did not complete (${path.extname(filename)}).`);
}

async function account(role, name, email = `${randomUUID()}@example.com`) {
  const password = randomUUID();
  const passwordHash = await requireBackend('bcrypt').hash(password, 4);
  const { rows: [user] } = await pool.query('INSERT INTO users (full_name,email,password_hash,role) VALUES ($1,$2,$3,$4) RETURNING id', [name, email, passwordHash, role]);
  fixtures.users.push(user.id);
  return { ...user, email, password, name };
}

async function cleanup() {
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query('DELETE FROM payments WHERE user_id = ANY($1::int[])', [fixtures.users]);
    await client.query('DELETE FROM bookings WHERE user_id = ANY($1::int[])', [fixtures.users]);
    await client.query('DELETE FROM cinemas WHERE id = ANY($1::int[])', [fixtures.cinemas]);
    await client.query('DELETE FROM movies WHERE id = ANY($1::int[])', [fixtures.movies]);
    await client.query('DELETE FROM users WHERE id = ANY($1::int[])', [fixtures.users]);
    await client.query('COMMIT');
    console.log('Removed Phase D test database fixtures.');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function run() {
  stage = 'isolated database preflight';
  const { rows: [database] } = await pool.query('SELECT current_database() AS name, host(inet_server_addr()) AS host');
  assert.equal(database.name, 'cineview_test');
  assert.ok(['127.0.0.1', '::1'].includes(database.host));
  console.log('Verified local cineview_test before creating fixtures.');
  temporary = fs.mkdtempSync(path.join(fs.realpathSync(os.tmpdir()), 'cineview-phase-d-'));
  process.env.CINEVIEW_UPLOADS_DIR = path.join(temporary, 'uploads');
  if (capture || capturePhaseE || captureBackdrop || captureRefinement) fs.mkdirSync(screenshotDir, { recursive: true });
  const app = requireBackend('./src/app');
  const venues = requireBackend('./src/services/adminCinemaService');
  const schedule = requireBackend('./src/services/adminShowtimeService');
  const { createAdminMovie } = requireBackend('./src/services/adminMovieService');
  const { createReservation } = requireBackend('./src/services/reservationService');
  const { simulatePayment } = requireBackend('./src/services/paymentService');
  const admin = await account('admin', 'Admin Reviewer');
  const secondAdmin = await account('admin', 'Admin Reviewer Two');
  const customer = await account('user', `Review Customer ${id}`, `review-${id}-long-booking-notifications@customers.example.com`);
  for (let index = 1; index <= 6; index++) await account('user', `Pagination Customer ${id} ${index}`);
  const city = `Review District ${id}`;
  const cinema = await venues.createCinema({ name: `CineView Preview ${id}`, city, address: 'Cinema test district' });
  fixtures.cinemas.push(cinema.id);
  const otherCinema = await venues.createCinema({ name: `CineView Annex ${id}`, city, address: 'Annex test district' });
  fixtures.cinemas.push(otherCinema.id);
  const hall = await venues.createHall({ cinemaId: cinema.id, name: 'Premiere Hall', hallType: 'Standard', supportedFormats: ['2D', '3D'], totalRows: 4, totalCols: 4 });
  const otherHall = await venues.createHall({ cinemaId: otherCinema.id, name: 'Annex Hall', hallType: 'VIP', supportedFormats: ['4DX 3D'], totalRows: 4, totalCols: 4 });
  const movieName = `CineView Feature ${id}`;
  const movieData = { description: 'A CineView workflow fixture for screening and ticket verification.', durationMinutes: 90, releaseDate: day(0), posterPath: '/images/movies/dune-part-two-poster.jpg', backdropPath: '/images/movies/dune-part-two-backdrop.jpg', ageRating: 'PG-13' };
  const movie = await createAdminMovie({ ...movieData, title: movieName });
  fixtures.movies.push(movie.id);
  const upcoming = await createAdminMovie({ ...movieData, title: `CineView Preview Feature ${id}`, status: 'coming_soon', isFeatured: true, featuredOrder: 1, releaseDate: day(21) });
  fixtures.movies.push(upcoming.id);

  stage = 'local servers and Chromium';
  backend = await new Promise((resolve, reject) => {
    const server = app.listen(0, '127.0.0.1', () => resolve(server));
    server.on('error', reject);
  });
  const target = `http://127.0.0.1:${backend.address().port}`;
  frontend = await preview({ root: path.join(root, 'frontend'), logLevel: 'silent', preview: { host: 'localhost', port, strictPort: true, proxy: { '/api': target, '/uploads': target } } });
  browser = await puppeteer.launch({ headless: process.env.CINEVIEW_HEADLESS_SHELL === '1' ? 'shell' : true, timeout: 30000, args: ['--no-sandbox', '--disable-gpu'] });
  const adminPage = await newPage();
  const customerPage = await newPage();
  await open(adminPage, '/admin/reports');
  await route(adminPage, '/login?redirect=%2Fadmin%2Freports');
  await signIn(adminPage, admin, '/admin/dashboard');
  const redirectPage = await newPage();
  await signIn(redirectPage, admin, '/admin/reports', '/login?redirect=%2Fadmin%2Freports');
  await redirectPage.browserContext().close();
  await signIn(customerPage, customer, '/');
  await open(customerPage, '/admin/users');
  await route(customerPage, '/');
  assert.equal((await api(customerPage, '/api/admin/users')).status, 403);
  const paths = ['dashboard', 'movies', 'cinemas', 'showtimes', 'bookings', 'users', 'reports'];
  for (const section of paths) {
    await open(adminPage, `/admin/${section}`);
    await adminPage.waitForSelector(`nav[aria-label="Admin navigation"] a[href="/admin/${section}"][aria-current=page]`);
    assert.equal((await adminPage.$$('nav[aria-label="Admin navigation"] a')).length, 7);
  }
  await adminPage.reload({ waitUntil: 'domcontentloaded' });
  await route(adminPage, '/admin/reports');
  await see(adminPage, 'Reports & Analytics');
  await adminPage.click('header a[href="/"]'); await route(adminPage, '/');
  await adminPage.waitForSelector('nav[aria-label="Primary navigation"]');
  passed('all seven admin routes, guards, default and explicit admin redirects, refresh and customer site return');

  stage = 'Phase E portal entry and floating navbar';
  await verifyPortal(adminPage, customerPage);
  await verifyFloatingNavbar(customerPage);

  stage = 'Admin movie editing and customer-site synchronization';
  await verifyMovieEditing(adminPage, customerPage, upcoming);
  stage = 'Backdrop positioning and live hero previews';
  await verifyBackdropPositioning(adminPage, customerPage);

  stage = 'Showtime creation, editing, conflicts and calendar';
  await open(adminPage, '/admin/dashboard');
  await adminPage.locator('a[href="/admin/showtimes/new"]').click();
  await route(adminPage, '/admin/showtimes/new');
  const dialog = 'dialog[open]';
  const editor = 'main form';
  const date = day(1);
  async function completeShowtime(time) {
    await select(adminPage, 'Movie', movie.id, editor);
    await select(adminPage, 'Cinema', otherCinema.id, editor);
    await select(adminPage, 'Hall', otherHall.id, editor);
    assert.equal(await adminPage.$eval('input[name="screeningFormat"]:checked', (input) => input.value), '4DX 3D');
    await select(adminPage, 'Cinema', cinema.id, editor);
    const hallOptions = await (await byLabel(adminPage, 'Hall', 'select', editor)).evaluate((element) => [...element.options].map((option) => option.value));
    assert.deepEqual(hallOptions, ['', String(hall.id)]);
    await select(adminPage, 'Hall', hall.id, editor);
    await adminPage.click('input[name="screeningFormat"][value="3D"]');
    await fill(adminPage, 'Screening date (PKT)', date, editor);
    await fill(adminPage, 'Start time (PKT)', time, editor);
    await see(adminPage, 'Seat Category Pricing');
  }
  async function discardShowtime() {
    await button(adminPage, 'Cancel', editor);
    await button(adminPage, 'Confirm', 'dialog[open][aria-label="Discard unsaved changes?"]');
    await route(adminPage, '/admin/showtimes');
  }
  await completeShowtime('10:00');
  await photo(adminPage, '03', 'create-showtime');
  const { showtime } = await (await respond(adminPage, 'POST', '/api/admin/showtimes', () => button(adminPage, 'Save Showtime', editor), 201)).json();
  assert.equal(showtime.screeningFormat, '3D');
  await route(adminPage, '/admin/showtimes');
  await search(adminPage, movieName);
  await rowAction(adminPage, movieName, `Edit showtime for ${movieName}`);
  await fill(adminPage, 'Start time (PKT)', '11:00', editor);
  await photo(adminPage, '04', 'edit-showtime');
  const { showtime: edited } = await (await respond(adminPage, 'PUT', `/api/admin/showtimes/${showtime.id}`, () => button(adminPage, 'Save Changes', editor))).json();
  assert.equal(new Date(edited.startTime).toISOString(), new Date(`${date}T11:00:00+05:00`).toISOString());
  await route(adminPage, '/admin/showtimes');
  await button(adminPage, 'Add Showtime');
  await completeShowtime('12:35');
  await respond(adminPage, 'POST', '/api/admin/showtimes', () => button(adminPage, 'Save Showtime', editor), 409);
  await see(adminPage, '20-minute turnaround buffer');
  await discardShowtime();

  await select(adminPage, 'Cinema', otherCinema.id);
  const hallFilter = await byLabel(adminPage, 'Hall', 'select');
  await adminPage.waitForFunction((field, expected) => field.options.length === 2 && field.options[0].value === '' &&
    field.options[1].value === expected, {}, hallFilter, String(otherHall.id));
  await hallFilter.dispose();
  await select(adminPage, 'Cinema', cinema.id);
  await select(adminPage, 'Hall', hall.id);
  await select(adminPage, 'Movie', movie.id);
  await select(adminPage, 'Format', '3D');
  await select(adminPage, 'Status', 'scheduled');
  await respond(adminPage, 'GET', '/api/admin/showtimes', () => fill(adminPage, 'Date (PKT)', date), 200, {
    cinemaId: String(cinema.id), hallId: String(hall.id), movieId: String(movie.id), format: '3D', status: 'scheduled', date,
  });
  await rowAction(adminPage, movieName, `View showtime for ${movieName}`);
  await see(adminPage, 'Showtime details');
  await adminPage.click('dialog[open] button[aria-label="Close dialog"]');
  await button(adminPage, 'Reset', 'main');
  await fill(adminPage, 'Date (PKT)', date);
  await adminPage.waitForSelector('main tbody tr button[aria-label^="View showtime"]');
  await photo(adminPage, '01', 'showtimes-table');
  await search(adminPage, movieName);
  await button(adminPage, 'Day schedule');
  await see(adminPage, 'Schedule for');
  await fill(adminPage, 'Date (PKT)', day(2));
  await see(adminPage, 'No screenings on this date');
  await fill(adminPage, 'Date (PKT)', date);
  await see(adminPage, movieName);
  await adminPage.waitForSelector('main article'); await photo(adminPage, '02', 'showtimes-schedule');
  passed('showtime create, edit, preview, dependent options, search, filters, day navigation and turnaround conflict');

  stage = 'customer schedule synchronization and showtime protections';
  await open(customerPage, `/movies/${movie.id}`);
  await customerPage.waitForFunction((city) => [...document.querySelector('select[aria-label="Select Location"]')?.options || []].some((option) => option.value === city), {}, city);
  await customerPage.select('select[aria-label="Select Location"]', city);
  const cinemaChoice = await customerPage.waitForFunction((name) => [...document.querySelectorAll('button')].find((button) => button.innerText.includes(name)), {}, cinema.name);
  await cinemaChoice.asElement().click();
  await customerPage.waitForSelector(`button[data-date="${date}"]`);
  await customerPage.click(`button[data-date="${date}"]`);
  await customerPage.waitForSelector(`[data-showtime-id="${showtime.id}"]`);
  assert.match(await customerPage.$eval(`[data-showtime-id="${showtime.id}"]`, (node) => node.innerText), /3D/);
  await customerPage.click(`[data-showtime-id="${showtime.id}"]`);
  const continueButton = await customerPage.waitForFunction(() => [...document.querySelectorAll('button')].find((button) => !button.disabled && /continue/i.test(button.innerText)));
  await continueButton.asElement().click();
  await customerPage.waitForSelector('button[aria-label$=" available"]');
  const grid = await venues.getHallLayout(hall.id);
  const seat = grid.seats.find((item) => item.isActive && !item.isAisle);
  const hold = await createReservation(customer.id, showtime.id, [seat.id]);
  await rowActionOrSchedule(adminPage, `Edit showtime for ${movieName}`);
  await fill(adminPage, 'Start time (PKT)', '11:10', editor);
  await respond(adminPage, 'PUT', `/api/admin/showtimes/${showtime.id}`, () => button(adminPage, 'Save Changes', editor), 409);
  await see(adminPage, 'active reservations');
  await discardShowtime();
  await search(adminPage, movieName);
  const { booking } = await simulatePayment({ userId: customer.id, reservationId: hold.reservationId, paymentMethod: 'jazzcash', idempotencyKey: randomUUID(), paymentDetails: { mobileNumber: '03000000001', verificationCode: '123456' } });
  await rowAction(adminPage, movieName, `Cancel showtime for ${movieName}`);
  await respond(adminPage, 'DELETE', `/api/admin/showtimes/${showtime.id}`, () => button(adminPage, 'Confirm', dialog), 409);
  await see(adminPage, 'Cannot cancel a showtime with confirmed bookings'); await button(adminPage, 'Cancel', dialog);
  const second = await schedule.createAdminShowtime({ movieId: movie.id, hallId: hall.id, screeningFormat: '2D', startTime: `${date}T17:00:00+05:00`, basePrice: 1000 });
  const temporaryHold = await createReservation(customer.id, second.id, [seat.id]);
  await open(adminPage, '/admin/showtimes');
  await search(adminPage, movieName);
  await fill(adminPage, 'Date (PKT)', date);
  const secondAction = await adminPage.waitForFunction((title, era) => [...document.querySelectorAll('tbody tr')].find((row) => row.innerText.includes(title) && /5:00/.test(row.innerText))?.querySelector(`button[aria-label=${JSON.stringify(era)}]`), {}, movieName, `Cancel showtime for ${movieName}`);
  await secondAction.asElement().click();
  await respond(adminPage, 'DELETE', `/api/admin/showtimes/${second.id}`, () => button(adminPage, 'Confirm', dialog));
  assert.equal((await pool.query('SELECT status FROM seat_reservations WHERE id = $1', [temporaryHold.reservationId])).rows[0].status, 'cancelled');
  passed('customer movie details and seat map, held-showtime edit guard, booked-showtime cancel guard, cancellation releases holds');

  stage = 'Bookings and ticket actions';
  const latestScreening = await schedule.createAdminShowtime({ movieId: movie.id, hallId: hall.id, screeningFormat: '2D', startTime: `${date}T20:00:00+05:00`, basePrice: 1000 });
  const cancellationHold = await createReservation(customer.id, latestScreening.id, [seat.id]);
  // These persisted cancelled fixtures exercise pagination and the non-ticket state.
  const cancelledRefs = Array.from({ length: 8 }, () => `CV-${randomUUID().slice(0, 10).replaceAll('-', '').toUpperCase()}`);
  for (const reference of cancelledRefs) await pool.query(
    "INSERT INTO bookings (booking_reference,user_id,showtime_id,total_amount,booking_status,ticket_token) VALUES ($1,$2,$3,$4,'cancelled',$5)", [reference, customer.id, second.id, hold.totalAmount, randomUUID()]
  );
  await open(adminPage, '/admin/bookings');
  await adminPage.waitForSelector(`${toolbar} button[aria-expanded=false]`);
  await refinementPhoto(adminPage, '08-bookings-collapsed');
  await respond(adminPage, 'GET', '/api/admin/bookings', () => search(adminPage, customer.email), 200, { q: customer.email });
  await see(adminPage, 'Active seat holds');
  await adminPage.waitForSelector('button[aria-label="Next page"]:enabled');
  await adminPage.click('button[aria-label="Next page"]'); await adminPage.waitForFunction(() => document.querySelector('button[aria-current=page]')?.textContent === '2');
  await openFilters(adminPage);
  await select(adminPage, 'Booking status', 'confirmed'); await select(adminPage, 'Payment status', 'succeeded');
  await select(adminPage, 'Cinema', cinema.id); await select(adminPage, 'Movie', movie.id);
  await fill(adminPage, 'Booked from (PKT)', day(0));
  await refinementPhoto(adminPage, '09-bookings-expanded');
  await applyFilters(adminPage);
  await adminPage.waitForFunction((reference) => document.querySelector('main tbody')?.innerText.includes(reference), {}, booking.bookingReference);
  assert.ok(await adminPage.$eval(`main tbody [title="${customer.email}"]`, (item) => item.scrollWidth > item.clientWidth));
  await photo(adminPage, '05', 'bookings-management');
  await rowAction(adminPage, booking.bookingReference, `View booking ${booking.bookingReference}`);
  await see(adminPage, 'Seats and booking prices');
  const details = (await api(adminPage, `/api/admin/bookings/${booking.bookingReference}`)).data.booking;
  assert.equal(details.seats[0].seatPrice, hold.totalAmount);
  await photo(adminPage, '06', 'booking-details');
  await button(adminPage, 'Download ticket PDF');
  assert.match((await download(`CineView-${booking.bookingReference}.pdf`)).subarray(0, 8).toString(), /^%PDF-/);
  await adminPage.click('main a[href^="/tickets/"]');
  await adminPage.waitForSelector('[data-testid=ticket-qr-image]');
  await open(adminPage, `/admin/bookings?booking=${booking.bookingReference}`);
  await button(adminPage, 'Verify ticket');
  await adminPage.waitForFunction(() => location.pathname.startsWith('/verify-ticket/'));
  await open(adminPage, `/admin/bookings?booking=${cancelledRefs[0]}`);
  await see(adminPage, 'Tickets are available for confirmed bookings.');
  assert.equal(await adminPage.$('main a[href^="/tickets/"]'), null);
  passed('booking totals, separate holds, filters, pagination, seat snapshots, details, digital ticket, QR and actual PDF download');

  stage = 'Users, account switching and CSV';
  await open(adminPage, '/admin/users');
  await adminPage.waitForSelector('main tbody tr'); await photo(adminPage, '07', 'users-management');
  await refinementPhoto(adminPage, '10b-users-toolbar');
  await adminPage.waitForSelector('button[aria-label="Next page"]:enabled');
  await adminPage.click('button[aria-label="Next page"]'); await adminPage.waitForFunction(() => document.querySelector('button[aria-current=page]')?.textContent === '2');
  await openFilters(adminPage);
  await select(adminPage, 'Role', 'user'); await select(adminPage, 'Status', 'active');
  await applyFilters(adminPage);
  await select(adminPage, 'Sort', 'name', toolbar);
  await respond(adminPage, 'GET', '/api/admin/users', () => search(adminPage, customer.email), 200, { q: customer.email });
  await rowAction(adminPage, customer.name, `View ${customer.name}`);
  await see(adminPage, 'Recent booking history'); await photo(adminPage, '08', 'user-details');
  stage = 'Phase E long emails and native dialog';
  assert.ok(await adminPage.$eval(`main tbody [title="${customer.email}"]`, (item) => item.scrollWidth > item.clientWidth));
  await verifyDialog(adminPage, customer);
  await rowAction(adminPage, customer.name, `View ${customer.name}`);
  passed('Phase E long booking and user emails, accessible full detail, native backdrop, inner scroll and focus restoration');
  const history = await adminPage.waitForSelector(`dialog[open] a[href="/admin/bookings?booking=${booking.bookingReference}"]`);
  await history.click(); await see(adminPage, 'Seats and booking prices');
  await open(adminPage, '/admin/users'); await search(adminPage, customer.email);
  await rowAction(adminPage, customer.name, `Deactivate ${customer.name}`);
  await respond(adminPage, 'PATCH', `/api/admin/users/${customer.id}/status`, () => button(adminPage, 'Confirm', dialog));
  assert.equal((await api(customerPage, '/api/auth/me')).status, 401);
  assert.equal((await api(customerPage, '/api/auth/login', 'POST', { email: customer.email, password: customer.password })).status, 403);
  await openFilters(adminPage); await select(adminPage, 'Status', 'inactive'); await applyFilters(adminPage);
  await rowAction(adminPage, customer.name, `Activate ${customer.name}`);
  await respond(adminPage, 'PATCH', `/api/admin/users/${customer.id}/status`, () => button(adminPage, 'Confirm', dialog));
  await openFilters(adminPage); await select(adminPage, 'Status', 'active'); await applyFilters(adminPage);
  await button(adminPage, 'Export users CSV');
  assert.match((await download('cineview-users.csv')).toString(), new RegExp(customer.email.replace('.', '\\.')));
  assert.equal((await api(adminPage, `/api/admin/users/${admin.id}/status`, 'PATCH', { isActive: false })).status, 400);
  passed('users pagination, filters, details and cross-link, deactivation, login/session rejection, activation, CSV and self-protection');

  stage = 'Reports, comparison, empty periods and CSV';
  await open(adminPage, '/admin/reports'); await see(adminPage, 'Net revenue trend');
  await photo(adminPage, '09', 'reports-analytics');
  const seven = await (await respond(adminPage, 'GET', '/api/admin/reports', () => select(adminPage, 'Date range (PKT)', '7'), 200, { endDate: day(0) })).json();
  assert.equal(seven.trend.length, 7);
  const year = await (await respond(adminPage, 'GET', '/api/admin/reports', () => select(adminPage, 'Date range (PKT)', '365'))).json();
  assert.equal(year.trend.length, 365);
  await select(adminPage, 'Date range (PKT)', 'custom');
  await fill(adminPage, 'Start date', date); await fill(adminPage, 'End date', day(0));
  await button(adminPage, 'Apply dates'); await see(adminPage, 'Choose a start date on or before the end date.');
  assert.equal((await api(adminPage, '/api/admin/reports?startDate=2026-02-30')).status, 400);
  await fill(adminPage, 'Start date', day(0)); await fill(adminPage, 'End date', date); await button(adminPage, 'Apply dates');
  await select(adminPage, 'Cinema', otherCinema.id); await select(adminPage, 'Movie', movie.id);
  await see(adminPage, 'No movie performance data matches this report.');
  const report = await (await respond(adminPage, 'GET', '/api/admin/reports', () => select(adminPage, 'Cinema', cinema.id), 200, { movieId: String(movie.id), cinemaId: String(cinema.id) })).json();
  assert.equal(report.kpis.totalRevenue, hold.totalAmount);
  assert.equal(report.kpis.totalBookings, 1);
  assert.equal(report.kpis.averageBookingValue, hold.totalAmount);
  assert.equal(report.kpis.bookedSeats, 1);
  await button(adminPage, 'Bookings'); await see(adminPage, 'Booking activity');
  await adminPage.focus('[aria-label^="bookings trend"]'); await adminPage.keyboard.press('ArrowRight');
  await adminPage.waitForSelector('[aria-label^="bookings trend"] [role=status]');
  await button(adminPage, 'Revenue'); await see(adminPage, cinema.name);
  await photo(adminPage, '10', 'reports-active-filters');
  stage = 'Phase E reports layout and occupancy precision';
  assert.equal(report.kpis.avgOccupancy, 3.1);
  assert.equal(report.hallOccupancy[0].occupancy, report.kpis.avgOccupancy);
  const reportLayout = await adminPage.evaluate(() => {
    const cards = [...document.querySelectorAll('main h2')];
    const comparison = cards.find((heading) => heading.textContent === 'Hall occupancy').parentElement;
    const ranking = cards.find((heading) => heading.textContent === 'Hall occupancy ranking').parentElement;
    return {
      topDifference: Math.abs(comparison.getBoundingClientRect().top - ranking.getBoundingClientRect().top),
      occupancy: ranking.querySelector('tbody tr td:last-child')?.textContent,
    };
  });
  assert.ok(reportLayout.topDifference < 1, `Report grid card top difference: ${reportLayout.topDifference}px`);
  assert.equal(reportLayout.occupancy, '3.1%');
  passed('Phase E reports comparison alignment and matching database-calculated 3.1% occupancy');
  stage = 'Reports CSV download';
  await adminPage.click('.admin-report-export summary');
  await respond(adminPage, 'GET', '/api/admin/reports/export', () => button(adminPage, 'Export as CSV'));
  const reportFile = await download(`cineview-report-${day(0)}_to_${date}.csv`);
  const summary = reportFile.toString().split('\r\n')[1].split(',');
  assert.equal(Number(summary[3]), report.kpis.totalBookings);
  assert.equal(Number(summary[4]), report.kpis.totalRevenue);
  assert.equal(Number(summary[5]), report.kpis.avgOccupancy);
  assert.equal(Number(summary[7]), report.kpis.averageBookingValue);
  passed('reports presets, custom dates, cinema/movie scopes, empty and invalid ranges, charts, rankings and filtered CSV totals');
  if (capturePhaseE) {
    await adminPage.setViewport({ width: 1600, height: 1250 });
    await adminPage.evaluate(() => window.scrollTo({ top: 0, behavior: 'instant' }));
    await phaseEPhoto(adminPage, '06', 'reports-and-analytics-layout');
    await adminPage.setViewport({ width: 1600, height: 1050 });
  }

  stage = 'Phase C follow-ups and mobile navigation';
  // Read the restored catalogue response even when it matches the initial page.
  await adminPage.setCacheEnabled(false);
  await open(adminPage, '/admin/movies');
  await adminPage.waitForSelector('main tbody tr');
  await refinementPhoto(adminPage, '10a-movies-toolbar');
  const movieSearch = await adminPage.waitForSelector('input[aria-label="Search movies"]');
  await fillElement(movieSearch, `no matching movie ${id}`);
  await see(adminPage, 'No movies match your filters');
  await select(adminPage, 'Movie status', 'inactive');
  const restoredMovies = await respond(adminPage, 'GET', '/api/admin/movies',
    () => button(adminPage, 'Reset', 'main'), 200, { limit: '7', q: null });
  assert.equal(await (await byLabel(adminPage, 'Movie status', 'select')).evaluate((item) => item.value), 'all');
  const { total: movieCount } = await restoredMovies.json();
  assert.ok(movieCount > 10, 'Movie pagination requires more than ten seeded movies');
  await adminPage.waitForFunction(() => document.querySelectorAll('main tbody tr').length === 7);
  for (const size of [10, 20]) {
    await respond(adminPage, 'GET', '/api/admin/movies',
      () => select(adminPage, 'Rows per page', size), 200, { limit: String(size) });
    await adminPage.waitForFunction((expected) => document.querySelectorAll('main tbody tr').length === expected, {}, Math.min(size, movieCount));
  }
  await adminPage.setCacheEnabled(true);
  await open(customerPage, '/');
  const carousel = 'section[aria-label="Featured Movies Carousel"]';
  await customerPage.waitForSelector(carousel); await customerPage.hover(carousel);
  const featured = await customerPage.waitForFunction((selector, title) => [...document.querySelectorAll(`${selector} button[aria-label]`)].find((item) => item.getAttribute('aria-label')?.endsWith(`: ${title}`)), {}, carousel, upcoming.title);
  await featured.asElement().click();
  await customerPage.waitForFunction((selector, title) => document.querySelector(`${selector} h1`)?.innerText.trim() === title, {}, carousel, upcoming.title);
  assert.equal(await customerPage.$eval(carousel, (part) => [...part.querySelectorAll('button')].some((item) => item.textContent.includes('Book Tickets'))), false);
  await button(customerPage, 'View Details', carousel); await route(customerPage, `/movies/${upcoming.id}`);
  await adminPage.setViewport({ width: 390, height: 844 });
  await open(adminPage, '/admin/dashboard'); await see(adminPage, 'Based on screening dates');
  assert.ok(await adminPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
  await adminPage.click('button[aria-label="Open admin menu"]');
  await adminPage.waitForFunction(() => [...document.querySelectorAll('nav[aria-label="Admin navigation"] a')].length === 7 && document.querySelector('nav[aria-label="Admin navigation"]')?.getBoundingClientRect().left >= 0);
  await photo(adminPage, '11', 'mobile-admin-navigation');
  await adminPage.click('nav[aria-label="Admin navigation"] a[href="/admin/showtimes"]'); await route(adminPage, '/admin/showtimes');
  for (const [screen, heading] of [['showtimes', 'Showtimes Management'], ['bookings', 'Bookings'], ['users', 'Users'], ['reports', 'Reports & Analytics']]) {
    await open(adminPage, `/admin/${screen}`);
    await adminPage.waitForFunction((heading) => document.querySelector('.admin-shell header h1')?.textContent === heading, {}, heading);
    await adminPage.waitForFunction(() => !document.querySelector('main [role=status]'));
    assert.ok(await adminPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${screen} should keep scrolling inside the table`);
  }
  passed('Movies page size, Coming Soon hero details, Dashboard occupancy labels and seven-entry mobile navigation');

  stage = 'Phase E responsive admin';
  await verifyResponsiveAdmin(adminPage, paths, customer);

  stage = 'Customer cancellation and updated admin records';
  assert.equal((await api(customerPage, '/api/auth/me')).status, 401);
  await signIn(customerPage, customer, '/');
  const { booking: cancellationBooking } = await simulatePayment({
    userId: customer.id, reservationId: cancellationHold.reservationId, paymentMethod: 'jazzcash', idempotencyKey: randomUUID(),
    paymentDetails: { mobileNumber: '03000000001', verificationCode: '123456' },
  });
  const reference = cancellationBooking.bookingReference;
  const card = `article:has(a[href="/booking-confirmation/${reference}"])`;
  const beforeCancel = await api(customerPage, `/api/bookings/${reference}/ticket`);
  assert.equal(beforeCancel.status, 200);
  await open(customerPage, `/booking-confirmation/${reference}`);
  await button(customerPage, 'Cancel Booking');
  await customerPage.waitForSelector(dialog);
  await button(customerPage, 'Keep Booking', dialog);
  await customerPage.waitForSelector(dialog, { hidden: true });

  await open(customerPage, '/my-bookings');
  await customerPage.waitForSelector(`${card} button`);
  await refinementPhoto(customerPage, '01-eligible-booking');
  await button(customerPage, 'Cancel Booking', card);
  await see(customerPage, 'Simulated refund');
  await refinementPhoto(customerPage, '02-confirm-cancellation');
  const response = await respond(customerPage, 'POST', `/api/bookings/${reference}/cancel`, () => button(customerPage, 'Confirm Cancellation', dialog));
  assert.equal((await response.json()).cancellation.refundAmount, cancellationHold.totalAmount);
  await see(customerPage, 'Your full simulated refund has been recorded.');
  await customerPage.waitForFunction((selector) => document.querySelector(selector)?.innerText.includes('Simulated refund'), {}, card);
  await refinementPhoto(customerPage, '03-cancelled-booking');
  const qrPath = new URL(beforeCancel.data.ticket.verificationUrl).pathname;
  const guestPage = await newPage();
  await open(guestPage, qrPath);
  await see(guestPage, 'Cancelled Ticket');
  await see(guestPage, 'Previously booked seats');
  await refinementPhoto(guestPage, '04-cancelled-qr');
  await guestPage.close();
  await open(adminPage, `/admin/bookings?booking=${reference}`);
  await see(adminPage, 'All seats were released');
  assert.equal(await adminPage.$('main a[href^="/tickets/"]'), null);
  await refinementPhoto(adminPage, '05-admin-refund-details');
  passed('customer cancellation from booking history, details entry, refund, public QR invalidation, and admin refund details');

  stage = 'Refined mobile and tablet filter layout';
  for (const width of [820, 390]) {
    await adminPage.setViewport({ width, height: 844 });
    await open(adminPage, '/admin/showtimes');
    await adminPage.waitForSelector('.admin-showtime-filters select');
    assert.ok(await adminPage.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1));
    if (width === 390) await refinementPhoto(adminPage, '11-mobile-filter-layout', '.admin-showtime-filters');
  }
  await adminPage.setViewport({ width: 1600, height: 1050 });
  passed('filter draft, apply, clear, counts, search, sorting, dependent halls, empty results and responsive panels');

  stage = 'concurrent administrator invariant';
  const otherPage = await newPage(); await signIn(otherPage, secondAdmin, '/admin/dashboard');
  const race = await Promise.all([
    api(adminPage, `/api/admin/users/${secondAdmin.id}/status`, 'PATCH', { isActive: false }),
    api(otherPage, `/api/admin/users/${admin.id}/status`, 'PATCH', { isActive: false }),
  ]);
  assert.equal(race.filter((result) => result.status === 200).length, 1);
  assert.ok(race.some((result) => [401, 403].includes(result.status)));
  assert.deepEqual(pageErrors, []);
  assert.deepEqual(consoleErrors, []);
  passed('concurrent administrator deactivation preserves an active administrator; no unexpected console or page errors');
}

async function rowActionOrSchedule(page, label) {
  const selector = `main article :is(a, button)[aria-label=${JSON.stringify(label)}]`;
  await page.waitForSelector(selector);
  await page.click(selector);
}

try {
  await run();
} catch (error) {
  console.error(`FAIL ${stage}: ${error.name} ${error.code || ''}`);
  console.error(error.message.split('\n').slice(0, 4).join('\n').replace(/\/verify-ticket\/[A-Za-z0-9_-]+/g, '/verify-ticket/[redacted]'));
  const site = error.stack?.split('\n').find((line) => line.includes('admin-phase-d.browser.test.js:'));
  if (site) console.error(site.trim());
  process.exitCode = 1;
} finally {
  try {
    if (browser) await browser.close();
    if (frontend) await new Promise((resolve) => frontend.httpServer.close(resolve));
    if (backend) { backend.closeAllConnections(); await new Promise((resolve) => backend.close(resolve)); }
    if (fixtures.users.length || fixtures.cinemas.length || fixtures.movies.length) await cleanup();
  } finally {
    await pool.end();
    if (temporary && path.dirname(temporary) === fs.realpathSync(os.tmpdir())) fs.rmSync(temporary, { recursive: true, force: true });
  }
}
