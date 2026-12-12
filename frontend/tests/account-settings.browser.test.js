import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';
import puppeteer from 'puppeteer';
import { preview } from 'vite';

const port = 5224;
const origin = 'http://localhost:' + port;
const root = fileURLToPath(new URL('..', import.meta.url));
const capture = process.argv.includes('--artifacts');
const refinementArtifacts = process.argv.includes('--refinement-artifacts');
const capsuleArtifacts = process.argv.includes('--capsule-artifacts');
const temp = await mkdtemp(join(tmpdir(), 'cineview-accounts-browser-'));
process.env.NODE_ENV = 'test';
process.env.DB_NAME = 'cineview_test';
process.env.CLIENT_URL = origin;
process.env.CINEVIEW_UPLOADS_DIR = join(temp, 'uploads');
process.env.CINEVIEW_AVATAR_DIR = join(temp, 'avatars');
const backendRequire = createRequire(new URL('../../backend/package.json', import.meta.url));
const { pool } = backendRequire('./src/config/db');
const { hash } = backendRequire('bcrypt');
const { setTestMailTransport } = backendRequire('./src/services/accountMailer');
const { createBookingVenue } = backendRequire('./tests/helpers/bookingVenue');
const { getHallLayout } = backendRequire('./src/services/adminCinemaService');
const { createReservation } = backendRequire('./src/services/reservationService');
const { simulatePayment } = backendRequire('./src/services/paymentService');
const accounts = [];
const deliveries = [];
let venue, backend, frontend, browser;
let targetVerified = false;
const tag = randomUUID().slice(0, 8);

async function createAccount(fullName, alias, daysAgo = 0, role = 'user') {
  const email = alias + '+cineview-' + tag + '@example.test';
  const password = 'Review-' + randomUUID();
  const { rows: [user] } = await pool.query(
    "INSERT INTO users (full_name,email,password_hash,created_at,role) VALUES ($1,$2,$3,NOW()-$4::integer*INTERVAL '1 day',$5) RETURNING id",
    [fullName, email, await hash(password, 4), daysAgo, role]);
  accounts.push(user.id);
  return { ...user, email, password, role };
}

function hasText(page, selector, value) {
  return page.waitForFunction((selector, value) => [...document.querySelectorAll(selector)]
    .some((node) => node.textContent.includes(value)), {}, selector, value);
}

async function clickText(page, selector, value) {
  const handle = await page.waitForFunction((selector, value) => [...document.querySelectorAll(selector)]
    .find((node) => node.textContent.trim() === value && !node.disabled && node.getClientRects().length), {}, selector, value);
  try {
    await handle.evaluate((button) => Promise.allSettled((button.closest('dialog')?.getAnimations() ?? [])
      .map((animation) => animation.finished)));
    await handle.asElement().click();
  } finally { await handle.dispose(); }
}

async function fill(page, selector, value) {
  await page.waitForSelector(selector, { visible: true });
  await page.focus(selector);
  await page.$eval(selector, (element) => element.select());
  await page.keyboard.type(value);
}

async function assertEmptyPasswords(page, scope, expectedNames, email) {
  const form = await page.waitForSelector(`${scope} form:has(input[autocomplete=current-password])`);
  const result = await form.evaluate((element, email) => ({
    usernameMatches: [...element.querySelectorAll('input[autocomplete=username]')].some((input) => input.value === email),
    fields: [...element.querySelectorAll('input[autocomplete$="-password"]')].map((input) => ({
      name: input.name, autocomplete: input.autocomplete, masked: input.type === 'password', empty: input.value === '',
    })),
  }), email);
  await form.dispose();
  assert.deepEqual(result, {
    usernameMatches: true,
    fields: expectedNames.map((name) => ({ name, autocomplete: name === 'currentPassword' ? 'current-password' : 'new-password', masked: true, empty: true })),
  });
}

function fillPasswordWithoutEvents(page, selector, fixturePassword) {
  // Some password managers update the input without dispatching a React change event.
  return page.$eval(selector, (input, value) => { input.value = value; }, fixturePassword);
}

async function goto(page, pathname) {
  await page.goto(origin + pathname, { waitUntil: 'domcontentloaded' });
}

async function signIn(page, account) {
  await goto(page, account.role === 'admin' ? '/login?redirect=%2F' : '/login');
  await fill(page, 'input[name="email"]', account.email);
  await fill(page, 'input[name="password"]', account.password);
  await clickText(page, 'button[type=submit]', 'Login');
  await page.waitForSelector('button[aria-label^="Account menu"]');
}

async function settings(page, section = '') {
  await goto(page, '/account' + (section ? '/' + section : ''));
  await page.waitForSelector('.account-panel-heading');
}

async function picture(page, name, clip) {
  const enabled = name.startsWith('capsule-') ? capsuleArtifacts : name.startsWith('refinement-') ? refinementArtifacts : capture;
  if (!enabled) return;
  await page.evaluate(async () => {
    await document.fonts.ready;
    await Promise.all([...document.images].map((element) => element.decode().catch(() => {})));
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    const overlays = document.querySelectorAll('dialog[open], [role="menu"], .capsule-toast');
    await Promise.allSettled([...overlays].flatMap((overlay) => overlay.getAnimations().map((animation) => animation.finished)));
    window.scrollTo(0, 0);
  });
  const dialog = Boolean(await page.$('dialog[open]'));
  await page.screenshot({ path: fileURLToPath(new URL('../../docs/screenshots/module-11-' + name + '.png', import.meta.url)),
    ...(clip ? { clip } : { fullPage: !dialog && !name.startsWith('capsule-') }) });
}

async function capsuleStyle(page, tone) {
  return page.$eval(`.capsule-toast[data-tone=${tone}]`, (element) => {
    const style = getComputedStyle(element);
    return [style.backgroundColor, style.borderRadius, style.fontSize, style.fontWeight,
      style.borderInlineStartWidth, style.borderInlineEndWidth, style.borderColor,
      getComputedStyle(element.querySelector('.capsule-toast-icon')).backgroundColor];
  });
}

function avatarLoaded(page) {
  return page.waitForFunction(() => {
    const nodes = [...document.querySelectorAll('[data-account-avatar] img')];
    return nodes.length >= 1 && nodes.every((image) => image.complete && image.naturalWidth === 512);
  });
}

async function noOverflow(page, width, height, mobile = false) {
  await page.setViewport({ width, height, deviceScaleFactor: 1, isMobile: mobile, hasTouch: mobile });
  await settings(page);
  assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true, width + 'px overflow');
  assert.equal(await page.evaluate(() => {
    const sidebar = document.querySelector('.account-sidebar').getBoundingClientRect();
    const panel = document.querySelector('.account-panel').getBoundingClientRect();
    return innerWidth < 768 ? panel.top >= sidebar.bottom : panel.left >= sidebar.right;
  }), true, width + 'px column alignment');
}

try {
  const { rows: [target] } = await pool.query('SELECT current_database() AS name, host(inet_server_addr()) AS host');
  assert.equal(target.name, 'cineview_test');
  assert.ok(['127.0.0.1', '::1'].includes(target.host));
  targetVerified = true;
  setTestMailTransport(async (message) => deliveries.push(message));
  const profile = await createAccount('Ali Rahman', 'ali', 565);
  const other = await createAccount('Noor Ahmed', 'noor');
  const booked = await createAccount('Sara Qureshi', 'sara', 241);
  const admin = await createAccount('Amina Review', 'amina', 380, 'admin');
  venue = await createBookingVenue();
  await pool.query("UPDATE movies SET title = 'Signals Beyond the Horizon' WHERE id=$1", [venue.movieId]);
  await pool.query("UPDATE cinemas SET name = 'CineView Review Cinema' WHERE id=(SELECT cinema_id FROM cinema_halls WHERE id=$1)", [venue.hallId]);
  const { seats } = await getHallLayout(venue.hallId);
  const hold = await createReservation(booked.id, venue.showtimeId, [seats.find((seat) => seat.isActive && !seat.isAisle).id]);
  await simulatePayment({ userId: booked.id, reservationId: hold.reservationId, paymentMethod: 'jazzcash',
    idempotencyKey: randomUUID(), paymentDetails: { mobileNumber: '03000000001', verificationCode: '123456' } });
  const { rows: [cinema] } = await pool.query('SELECT c.id, c.name FROM cinemas c JOIN cinema_halls h ON h.cinema_id=c.id WHERE h.id=$1', [venue.hallId]);

  backend = await new Promise((resolve, reject) => {
    const listener = backendRequire('./src/app').listen(0, '127.0.0.1', () => resolve(listener));
    listener.once('error', reject);
  });
  const targetUrl = 'http://127.0.0.1:' + backend.address().port;
  frontend = await preview({ root, logLevel: 'silent', preview: { host: 'localhost', port, strictPort: true,
    proxy: { '/api': targetUrl, '/uploads': targetUrl } } });
  browser = await puppeteer.launch({ headless: process.env.CINEVIEW_HEADLESS_SHELL === '1' ? 'shell' : true, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    const { url } = message.location();
    const expectedGuest = url === origin + '/api/auth/me' && message.text().includes('401');
    const expectedRetry = url === origin + '/api/account' && message.text().includes('503');
    const expectedRefinementFailures = (url === origin + '/api/auth/login' && /401|503/.test(message.text())) ||
      (url === origin + '/api/account/password' && message.text().includes('503')) ||
      (url === origin + '/api/account' && message.text().includes('403'));
    const expectedAvatarFallback = url.startsWith(origin + '/api/account/avatar/') && message.text().includes('404');
    if (message.type() === 'error' && !expectedGuest && !expectedRetry && !expectedAvatarFallback && !expectedRefinementFailures) errors.push([url, message.text()]);
  });
  let failAccountLoad = false;
  let failAvatarLoad = false;
  let failLogin = false;
  let failPasswordChange = false;
  const longLoginError = 'The verification service is temporarily unavailable. Try again shortly. Reference ' + 'A'.repeat(145);
  await page.setRequestInterception(true);
  page.on('request', (request) => {
    if (failAccountLoad && request.method() === 'GET' && request.url() === origin + '/api/account') {
      failAccountLoad = false;
      return request.respond({ status: 503, contentType: 'application/json', body: '{"message":"Account settings are temporarily unavailable."}' });
    }
    if (failAvatarLoad && request.url().startsWith(origin + '/api/account/avatar/')) return request.respond({ status: 404 });
    if (failLogin && request.url() === origin + '/api/auth/login') {
      failLogin = false;
      return request.respond({ status: 503, contentType: 'application/json', body: JSON.stringify({ message: longLoginError }) });
    }
    if (failPasswordChange && request.url() === origin + '/api/account/password') {
      failPasswordChange = false;
      return request.respond({ status: 503, contentType: 'application/json', body: '{}' });
    }
    if (new URL(request.url()).hostname === 'tile.openstreetmap.org') {
      return request.respond({ contentType: 'image/svg+xml', body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"/>' });
    }
    if (request.url().startsWith(origin + '/') || /^(blob:|data:)/.test(request.url())) return request.continue();
    return request.abort();
  });

  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });
  await goto(page, '/account/security');
  await page.waitForSelector('input[type=email]');
  assert.equal(new URL(page.url()).searchParams.get('redirect'), '/account/security');
  await goto(page, '/login');
  await fill(page, 'input[name="email"]', profile.email);
  await fill(page, 'input[name="password"]', 'incorrect-password');
  await clickText(page, 'button[type=submit]', 'Login');
  await hasText(page, '.capsule-toast [role=alert]', 'Sign-in failed');
  await clickText(page, 'button[type=submit]', 'Login');
  await hasText(page, '.capsule-toast [role=alert]', 'Sign-in failed');
  assert.equal(await page.$$('.capsule-toast[data-tone=error]').then((items) => items.length), 1);
  await page.click('.capsule-toast [aria-label="Dismiss notification"]');
  await page.waitForSelector('.capsule-toast', { hidden: true });

  failLogin = true;
  await clickText(page, 'button[type=submit]', 'Login');
  await hasText(page, '.capsule-toast [role=alert]', longLoginError);
  assert.deepEqual(await capsuleStyle(page, 'error'),
    ['rgb(32, 32, 36)', '9999px', '14px', '500', '1px', '1px', 'rgb(63, 63, 70)', 'rgb(225, 29, 72)']);
  assert.ok(await page.$eval('.capsule-toast-message', (message) =>
    message.scrollWidth <= message.clientWidth && message.clientHeight > Number.parseFloat(getComputedStyle(message).lineHeight) * 2));
  await page.setViewport({ width: 360, height: 800, deviceScaleFactor: 1 });
  assert.ok(await page.$eval('.capsule-toast-message', (message) =>
    message.scrollWidth <= message.clientWidth && message.closest('.capsule-toast').getBoundingClientRect().width < innerWidth));
  await page.click('.capsule-toast [aria-label="Dismiss notification"]');
  await page.waitForSelector('.capsule-toast', { hidden: true });
  await page.setViewport({ width: 1440, height: 900, deviceScaleFactor: 1 });

  await signIn(page, profile);
  await hasText(page, '.capsule-toast[data-tone=success]', 'Signed in.');
  const success = '.capsule-toast[data-tone=success]';
  assert.equal((await capsuleStyle(page, 'success')).at(-1), 'rgb(34, 197, 94)');
  await page.hover(success);
  await delay(4200);
  await page.waitForSelector(success, { visible: true });
  await page.focus(`${success} button`);
  await page.mouse.move(5, 150);
  await delay(4200);
  await page.waitForSelector(success, { visible: true });
  await page.keyboard.press('Tab');
  await page.waitForSelector(success, { hidden: true, timeout: 5500 });
  failAccountLoad = true;
  await goto(page, '/account');
  await hasText(page, '.account-error', 'Account settings are temporarily unavailable.');
  await clickText(page, '.account-panel button', 'Try again');
  await page.waitForSelector('.account-personal-grid');
  await goto(page, '/');
  await page.waitForSelector('button[aria-label^="Account menu"]');
  await page.click('button[aria-label^="Account menu"]');
  assert.deepEqual(await page.$$eval('[role=menuitem]', (items) => items.map((item) => item.textContent.trim())),
    ['My Account', 'My Bookings', 'Preferred Cinema', 'Sign Out']);
  await page.keyboard.press('ArrowDown');
  assert.equal(await page.evaluate(() => document.activeElement.textContent.trim()), 'My Bookings');
  await page.keyboard.press('Escape');
  assert.equal(await page.evaluate(() => document.activeElement.getAttribute('aria-haspopup')), 'menu');
  await page.click('button[aria-label^="Account menu"]');
  await clickText(page, '[role=menuitem]', 'My Account');
  await page.waitForSelector('.account-personal-grid');
  assert.equal(await page.$eval('.account-form-footer button[type=submit]', (element) => element.disabled), true);
  await fill(page, 'input[autocomplete=name]', 'Ali Unsaved');
  await clickText(page, '.account-nav a', 'Security');
  await hasText(page, 'dialog[open] h2', 'Discard unsaved changes?');
  await clickText(page, 'dialog[open] button', 'Stay here');
  await page.click('button[aria-label^="Account menu"]');
  await clickText(page, '[role=menuitem]', 'Sign Out');
  await hasText(page, 'dialog[open] h2', 'Discard unsaved changes?');
  await clickText(page, 'dialog[open] button', 'Stay here');
  await clickText(page, '.account-form-footer button', 'Cancel');
  assert.equal(await page.$eval('input[autocomplete=name]', (element) => element.value), 'Ali Rahman');

  await fill(page, 'input[autocomplete=name]', 'Ali Rahman Khan');
  await clickText(page, '.account-form-footer button', 'Save changes');
  await hasText(page, '.capsule-toast', 'Your name has been updated.');
  await picture(page, 'capsule-customer');
  const savedName = await page.$eval('input[autocomplete=name]', (element) => element.value);
  assert.equal(savedName, 'Ali Rahman Khan');
  await page.waitForSelector('button[aria-label="Account menu for Ali Rahman Khan"]');
  await hasText(page, '.account-summary h2', 'Ali Rahman Khan');
  const artwork = fileURLToPath(new URL('../public/images/movies/dune-part-two-poster.jpg', import.meta.url));
  await (await page.$('input[type=file]')).uploadFile(artwork);
  await page.waitForFunction(() => document.querySelector('.account-crop-mask img')?.naturalWidth > 0);
  const crop = await page.$('.account-crop-mask');
  const bounds = await crop.boundingBox();
  await page.focus('dialog .account-range input');
  await page.keyboard.press('ArrowRight');
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2 + 30, { steps: 5 });
  await page.mouse.up();
  await picture(page, '04-crop');
  await clickText(page, 'dialog[open] button', 'Save Photo');
  await avatarLoaded(page);
  await picture(page, '01-personal-information');
  await picture(page, '02-navbar-avatar', { x: 0, y: 0, width: 1440, height: 115 });
  await page.click('button[aria-label^="Account menu"]');
  await picture(page, '03-navbar-dropdown');
  await clickText(page, '[role=menuitem]', 'My Bookings');
  await page.waitForFunction(() => location.pathname === '/my-bookings');
  await hasText(page, 'main h1', 'My Bookings');
  await page.click('button[aria-label^="Account menu"]');
  await clickText(page, '[role=menuitem]', 'Preferred Cinema');
  await hasText(page, '.account-panel-heading h2', 'Cinema Preferences');
  await page.goBack();
  await page.waitForFunction(() => location.pathname === '/my-bookings');
  await page.goForward();
  await hasText(page, '.account-panel-heading h2', 'Cinema Preferences');
  await clickText(page, '.account-panel button', 'Choose Preferred Cinema');
  await page.waitForFunction(() => document.querySelector('dialog[open] select')?.options.length > 1);
  await page.select('dialog[open] select', String(cinema.id));
  await clickText(page, 'dialog[open] button', 'Save Preference');
  await hasText(page, '.account-preferred-title', cinema.name);
  await picture(page, '08-cinema-preferences');
  await clickText(page, '.account-panel button', 'Browse Nearby Cinemas');
  await hasText(page, '[role=dialog]', 'Preferred');
  await page.keyboard.press('Escape');
  await settings(page, 'cinema-preferences');
  await hasText(page, '.account-preferred-title', cinema.name);
  await page.click('button[aria-label^="Account menu"]');
  assert.equal(await page.$eval('[role=menuitem][aria-current=page]', (item) => item.textContent.trim()), 'Preferred Cinema');
  await page.keyboard.press('Escape');
  assert.equal(await page.$('[role=menu]'), null);

  await settings(page, 'security');
  await assertEmptyPasswords(page, '.account-panel', ['currentPassword', 'newPassword', 'confirmPassword'], profile.email);
  await picture(page, '05-security');
  await clickText(page, '.account-panel button', 'Change Email');
  await hasText(page, 'dialog[open] h2', 'Change Email Address');
  await assertEmptyPasswords(page, 'dialog[open]', ['currentPassword'], profile.email);
  await fill(page, 'dialog input[autocomplete=current-password]', 'Unsaved dialog draft');
  await page.click('dialog button[aria-label="Show current password"]');
  await page.waitForSelector('dialog input[autocomplete=current-password][type=text]');
  await page.click('dialog button[aria-label="Close"]');
  await page.waitForSelector('dialog[open]', { hidden: true });
  await clickText(page, '.account-panel button', 'Change Email');
  await assertEmptyPasswords(page, 'dialog[open]', ['currentPassword'], profile.email);
  await picture(page, '06-change-email');
  const changedEmail = 'ali.verified+cineview-' + tag + '@example.test';
  await fill(page, 'dialog input[autocomplete=email]', changedEmail);
  await fillPasswordWithoutEvents(page, 'dialog input[autocomplete=current-password]', profile.password);
  await clickText(page, 'dialog[open] button', 'Send Verification Code');
  await hasText(page, 'dialog[open] .capsule-toast[data-tone=info]', 'Verification code sent.');
  assert.equal((await capsuleStyle(page, 'info')).at(-1), 'rgb(37, 99, 235)');
  await picture(page, 'refinement-verification-toast');
  await hasText(page, 'dialog[open] h3', 'Verify your new email');
  assert.equal(await page.$('dialog input[autocomplete=current-password]'), null);
  await picture(page, '07-email-verification');
  const pin = deliveries.findLast((mail) => mail.to === changedEmail).text.match(/\b\d{6}\b/)[0];
  await fill(page, 'dialog input[autocomplete=one-time-code]', pin);
  await clickText(page, 'dialog[open] button', 'Verify Email');
  await hasText(page, '[role=status]', 'Email verified.');
  await signIn(page, { ...profile, email: changedEmail });
  await settings(page);
  await avatarLoaded(page);
  const oldAvatar = await page.$eval('.account-photo img', (image) => image.src);
  await clickText(page, '.account-photo button', 'Crop');
  await page.waitForFunction(() => document.querySelector('.account-crop-mask img')?.naturalWidth > 0);
  await clickText(page, 'dialog[open] button', 'Save Photo');
  await page.waitForFunction((oldAvatar) => document.querySelector('.account-photo img')?.src !== oldAvatar, {}, oldAvatar);
  await avatarLoaded(page);
  failAvatarLoad = true;
  await settings(page);
  await page.waitForFunction(() => [...document.querySelectorAll('[data-account-avatar]')]
    .every((avatar) => !avatar.querySelector('img') && avatar.textContent.trim() === 'AK'));
  failAvatarLoad = false;
  await settings(page);
  await avatarLoaded(page);
  await clickText(page, '.account-photo button', 'Remove');
  await hasText(page, '.capsule-toast', 'Profile picture removed.');
  assert.equal(await page.$('[data-account-avatar] img'), null);
  await settings(page, 'cinema-preferences');
  await hasText(page, '.account-preferred-title', cinema.name);
  await clickText(page, '.account-panel button', 'Remove Preference');
  await hasText(page, '.account-panel', 'You haven’t selected a preferred cinema yet.');

  await settings(page, 'security');
  const newPassword = 'Updated-' + randomUUID();
  await assertEmptyPasswords(page, '.account-panel', ['currentPassword', 'newPassword', 'confirmPassword'], changedEmail);
  await fillPasswordWithoutEvents(page, '.account-panel input[name=currentPassword]', profile.password);
  await fillPasswordWithoutEvents(page, '.account-panel input[name=newPassword]', newPassword);
  await fillPasswordWithoutEvents(page, '.account-panel input[name=confirmPassword]', 'Does not match');
  await clickText(page, '.account-panel button', 'Update Password');
  await hasText(page, '.account-panel [role=alert]', 'The new passwords do not match.');
  await fillPasswordWithoutEvents(page, '.account-panel input[name=confirmPassword]', newPassword);
  failPasswordChange = true;
  await clickText(page, '.account-panel button', 'Update Password');
  await hasText(page, '.capsule-toast [role=alert]', 'Password could not be updated. Please try again.');
  await clickText(page, '.account-panel button', 'Update Password');
  await hasText(page, '[role=status]', 'Password updated.');
  await signIn(page, { ...profile, email: changedEmail, password: newPassword });
  await settings(page, 'security');
  await clickText(page, '.account-panel button', 'Sign Out of All Sessions');
  await assertEmptyPasswords(page, 'dialog[open]', ['currentPassword'], changedEmail);
  await fill(page, 'dialog input[autocomplete=current-password]', 'Unsaved dialog draft');
  await page.click('dialog button[aria-label="Show current password"]');
  await page.keyboard.press('Escape');
  await page.waitForSelector('dialog[open]', { hidden: true });
  await clickText(page, '.account-panel button', 'Sign Out of All Sessions');
  await assertEmptyPasswords(page, 'dialog[open]', ['currentPassword'], changedEmail);
  await fillPasswordWithoutEvents(page, 'dialog input[autocomplete=current-password]', newPassword);
  await clickText(page, 'dialog[open] button', 'Sign Out of All Sessions');
  await hasText(page, '[role=status]', 'Signed out of all sessions.');

  await signIn(page, booked);
  await settings(page, 'management');
  await picture(page, '09-account-management');
  await clickText(page, '.account-panel button', 'Delete Account');
  await hasText(page, 'dialog[open] h2', 'You can’t delete your account yet');
  await hasText(page, '.account-blocked-bookings', 'Signals Beyond the Horizon');
  await picture(page, '10-deletion-blocked');
  await clickText(page, 'dialog[open] a', 'Manage My Bookings');
  await page.waitForFunction(() => location.pathname === '/my-bookings');
  await hasText(page, 'main h1', 'My Bookings');
  await page.click('button[aria-label^="Account menu"]');
  await clickText(page, '[role=menuitem]', 'Sign Out');
  await page.waitForFunction(() => location.pathname === '/' && !document.querySelector('button[aria-label^="Account menu"]'));

  await signIn(page, other);
  assert.equal(await page.$('[data-account-avatar] img'), null);
  for (const [width, height] of [[1280, 720], [1366, 768], [1440, 900], [1920, 1080]]) await noOverflow(page, width, height);
  for (const [width, height] of [[390, 844], [360, 800]]) await noOverflow(page, width, height, true);
  await noOverflow(page, 390, 844, true);
  await picture(page, '12-mobile');
  await noOverflow(page, 1440, 900);
  await settings(page, 'management');
  await clickText(page, '.account-panel button', 'Delete Account');
  await hasText(page, 'dialog[open] h2', 'Delete Your Account');
  await assertEmptyPasswords(page, 'dialog[open]', ['currentPassword'], other.email);
  await fill(page, 'dialog input[autocomplete=current-password]', 'Unsaved dialog draft');
  await page.click('dialog button[aria-label="Show current password"]');
  await clickText(page, 'dialog[open] button', 'Cancel');
  await page.waitForSelector('dialog[open]', { hidden: true });
  await clickText(page, '.account-panel button', 'Delete Account');
  await assertEmptyPasswords(page, 'dialog[open]', ['currentPassword'], other.email);
  const permanent = () => page.$eval('dialog[open] button[type=submit]', (button) => button.disabled);
  assert.equal(await permanent(), true);
  await picture(page, '11-delete-confirmation');
  await fillPasswordWithoutEvents(page, 'dialog input[autocomplete=current-password]', other.password);
  await fill(page, 'dialog input[autocomplete=off]', 'DELETE ACCOUNT');
  await clickText(page, 'dialog[open] button', 'Delete Account Permanently');
  await hasText(page, '.capsule-toast [role=status]', 'Your account was deleted.');
  await signIn(page, admin);
  await page.click('button[aria-label^="Account menu"]');
  assert.deepEqual(await page.$$eval('[role=menuitem]', (items) => items.map((item) => item.textContent.trim())),
    ['Admin Panel', 'My Account', 'My Bookings', 'Preferred Cinema', 'Sign Out']);
  await clickText(page, '[role=menuitem]', 'My Account');
  await hasText(page, '.account-role', 'Administrator');
  await fill(page, 'input[autocomplete=name]', 'Amina Review Khan');
  await clickText(page, '.account-form-footer button', 'Save changes');
  await hasText(page, '.capsule-toast', 'Your name has been updated.');
  await (await page.$('input[type=file]')).uploadFile(artwork);
  await page.waitForFunction(() => document.querySelector('.account-crop-mask img')?.naturalWidth > 0);
  await clickText(page, 'dialog[open] button', 'Save Photo');
  await avatarLoaded(page);
  await hasText(page, '.capsule-toast', 'Profile picture saved.');
  await hasText(page, '.account-summary h2', 'Amina Review Khan');
  const avatarUrl = await page.$eval('.account-summary [data-account-avatar] img', (image) => image.getAttribute('src'));
  await picture(page, 'refinement-administrator-account');

  await fill(page, 'input[autocomplete=name]', 'Amina Review');
  await clickText(page, '.account-form-footer button', 'Save changes');
  await hasText(page, '.account-summary h2', 'Amina Review');
  await page.waitForFunction(() => document.querySelectorAll('.capsule-toast').length >= 2);
  const customerStyle = await capsuleStyle(page, 'success');
  const stack = await page.$$eval('.capsule-toast', (toasts) => toasts.map((toast) => {
    const { top, bottom } = toast.getBoundingClientRect();
    return { top, bottom };
  }));
  assert.ok(stack.every((box, index) => index === 0 || box.top >= stack[index - 1].bottom));
  await page.click('button[aria-label^="Account menu"]');
  await clickText(page, '[role=menuitem]', 'Admin Panel');
  await page.waitForSelector('.admin-profile [data-account-avatar] img');
  await hasText(page, '.admin-profile', 'Amina Review');
  assert.equal(await page.$eval('.admin-profile img', (image) => image.getAttribute('src')), avatarUrl);
  assert.deepEqual(await capsuleStyle(page, 'success'), customerStyle);
  assert.ok(await page.$eval('.capsule-toast', (toast) => {
    const box = toast.getBoundingClientRect();
    return box.top > document.querySelector('.admin-header').getBoundingClientRect().bottom && innerWidth - box.right < 32;
  }));
  await picture(page, 'capsule-admin');
  await picture(page, 'refinement-admin-portal-toasts');
  await page.waitForSelector('.capsule-toast', { hidden: true, timeout: 5500 });
  await picture(page, 'refinement-admin-portal-profile', { x: 0, y: 0, width: 1440, height: 195 });
  await page.click('button[aria-label="Administrator account"]');
  await clickText(page, '.admin-profile-menu a', 'My Account');
  await hasText(page, '.account-role', 'Administrator');

  await page.click('button[aria-label^="Account menu"]');
  await picture(page, 'refinement-administrator-dropdown');
  await clickText(page, '[role=menuitem]', 'My Bookings');
  await page.waitForFunction(() => location.pathname === '/my-bookings');
  await hasText(page, 'main h1', 'My Bookings');
  await page.click('button[aria-label^="Account menu"]');
  await clickText(page, '[role=menuitem]', 'Preferred Cinema');
  await hasText(page, '.account-panel-heading h2', 'Cinema Preferences');
  await clickText(page, '.account-panel button', 'Choose Preferred Cinema');
  await page.waitForFunction(() => document.querySelector('dialog[open] select')?.options.length > 1);
  await page.select('dialog[open] select', String(cinema.id));
  await clickText(page, 'dialog[open] button', 'Save Preference');
  await hasText(page, '.account-preferred-title', cinema.name);
  await settings(page, 'management');
  assert.doesNotMatch(await page.$eval('.account-panel', (element) => element.textContent), /Delete Account/);
  const deleteStatus = await page.evaluate(async (password) => {
    const { binding } = await (await fetch('/api/account')).json();
    return (await fetch('/api/account', {
      method: 'DELETE',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest', 'X-Account-Session': binding },
      body: JSON.stringify({ currentPassword: password, confirmation: 'DELETE ACCOUNT' }),
    })).status;
  }, admin.password);
  assert.equal(deleteStatus, 403);

  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await goto(page, `/admin/cinemas/${cinema.id}/edit`);
  await page.evaluate(() => {
    navigator.geolocation.getCurrentPosition = (_success, failure) => failure({ code: 1 });
  });
  await clickText(page, 'button', 'Use My Current Location');
  await hasText(page, '.capsule-toast[data-tone=warning]', 'Location permission was denied. Use the map or enter coordinates.');
  assert.equal((await capsuleStyle(page, 'warning')).at(-1), 'rgb(217, 119, 6)');
  await page.waitForFunction(() => {
    const toast = document.querySelector('.capsule-toast[data-tone=warning]');
    if (!toast) return false;
    const box = toast.getBoundingClientRect();
    return box.left >= 0 && box.right <= innerWidth && Math.abs((box.left + box.right) / 2 - innerWidth / 2) < 2 &&
      innerHeight - box.bottom > 0 && innerHeight - box.bottom < 40;
  });

  await noOverflow(page, 390, 844, true);
  await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
  await clickText(page, '.account-photo button', 'Remove');
  await hasText(page, '.capsule-toast', 'Profile picture removed.');
  assert.equal(await page.$('[data-account-avatar] img'), null);
  const fits = await page.$eval('.capsule-toast', (element) => {
    const { left, right, bottom } = element.getBoundingClientRect();
    return left >= 0 && right <= innerWidth && Math.abs((left + right) / 2 - innerWidth / 2) < 2 &&
      innerHeight - bottom < 40 && getComputedStyle(element).animationName === 'none';
  });
  assert.equal(fits, true);
  await picture(page, 'capsule-mobile');
  await picture(page, 'refinement-mobile-toast');
  await settings(page, 'security');
  await clickText(page, '.account-panel button', 'Sign Out of All Sessions');
  await assertEmptyPasswords(page, 'dialog[open]', ['currentPassword'], admin.email);
  await fill(page, 'dialog input[autocomplete=current-password]', admin.password);
  await clickText(page, 'dialog[open] button', 'Sign Out of All Sessions');
  await hasText(page, '.capsule-toast', 'Signed out of all sessions.');
  assert.equal(new URL(page.url()).pathname, '/login');

  assert.deepEqual(errors, []);
  console.log('PASS - Administrator dropdown, own settings, cross-interface avatar, protected deletion, shared toast stack, dismissal and mobile layout');
  console.log('PASS - Account settings, navbar, crop, verified email, preferences, password, session revocation and deletion');
  console.log('PASS - Empty and masked password fields, close and reopen reset, and autofill-style submits without change events');
  console.log('PASS - Four desktop and two mobile layouts and no browser errors');
} finally {
  await browser?.close();
  if (frontend) await new Promise((resolve) => frontend.httpServer.close(resolve));
  if (backend) { backend.closeAllConnections(); await new Promise((resolve) => backend.close(resolve)); }
  if (targetVerified) {
    await pool.query('DELETE FROM payments WHERE user_id=ANY($1::int[])', [accounts]);
    await pool.query('DELETE FROM bookings WHERE user_id=ANY($1::int[])', [accounts]);
    await pool.query('DELETE FROM users WHERE id=ANY($1::int[])', [accounts]);
    await venue?.remove();
  }
  await pool.end();
  await rm(temp, { recursive: true, force: true });
}
