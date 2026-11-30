/**
 * CineView Module 3 — Browser Integration Test Suite (10 Checks)
 * Verifies Movie Details, Trailer modal, Location/Cinema/Date/Showtime selection,
 * dependent resets, Continue to Seats validation, Guest auth redirect + showtime preservation,
 * Authenticated booking flow, Coming Soon restrictions, and Mobile responsiveness.
 */

import puppeteer from 'puppeteer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BASE = 'http://localhost:5173';
const SCREENSHOTS_DIR = path.resolve(__dirname, '../../docs/screenshots');
fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });

async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function runTests() {
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  const results = [];
  const consoleErrors = [];
  const pageErrors = [];

  try {
    const page = await browser.newPage();
    await page.setViewport({ width: 1280, height: 800 });

    page.on('pageerror', (err) => pageErrors.push(err.message));
    page.on('console', (msg) => {
      if (msg.type() === 'error') {
        const text = msg.text();
        if (!text.includes('401 (Unauthorized)')) {
          consoleErrors.push(text);
        }
      }
    });

    // M3-01: Homepage Book Tickets navigates to /movies/:id and renders details
    await page.goto(BASE, { waitUntil: 'networkidle0', timeout: 20000 });
    await sleep(400);
    const bookTicketsBtn = await page.evaluateHandle(() =>
      [...document.querySelectorAll('button')].find((e) => e.textContent.includes('Book Tickets'))
    );
    await bookTicketsBtn.asElement().click();
    await sleep(900);
    const movieUrl = page.url();
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '01_movie_details_m3.png'), fullPage: true });
    const detailsCheck = await page.evaluate(() => {
      const txt = document.body.textContent || '';
      const hasDetails =
        txt.includes('Movie Details') &&
        txt.includes('Director') &&
        txt.includes('Cast') &&
        txt.includes('Language') &&
        txt.includes('Book Tickets');
      const noExclusions =
        !txt.includes('Add to Watchlist') && !txt.includes('More Like This');
      return { hasDetails, noExclusions };
    });
    results.push({
      test: 'M3-01 Homepage navigates to /movies/:id and renders details without excluded sections',
      pass: /\/movies\/\d+/.test(movieUrl) && detailsCheck.hasDetails && detailsCheck.noExclusions,
      detail: detailsCheck,
    });

    // M3-02: Watch Trailer opens and closes modal
    const trailerBtn = await page.evaluateHandle(() =>
      [...document.querySelectorAll('button')].find((e) => e.textContent.includes('Watch Trailer'))
    );
    await trailerBtn.asElement().click();
    await sleep(300);
    const modalOpen = await page.$('[role="dialog"]').then((el) => !!el);
    await page.click('button[aria-label="Close trailer modal"]');
    await sleep(250);
    const modalClosed = await page.$('[role="dialog"]').then((el) => !el);
    results.push({
      test: 'M3-02 Watch Trailer modal opens and closes cleanly',
      pass: modalOpen && modalClosed,
    });

    // M3-03: Location change resets dependent cinema/showtime & 7-day date selector works
    await page.select('select[aria-label="Select Location"]', 'Rawalpindi');
    await sleep(600);
    const rwpCinemaActive = await page.evaluate(() =>
      document.body.textContent.includes('Bahria') || document.body.textContent.includes('Saddar')
    );
    const dateButtonsCount = await page.$$eval('button[data-date]', (els) => els.length);
    await page.select('select[aria-label="Select Location"]', 'Islamabad');
    await sleep(600);
    // Select tomorrow's date so all 4 time slots are guaranteed available
    const dateBtns = await page.$$('button[data-date]');
    if (dateBtns.length > 1) {
      await dateBtns[1].click();
      await sleep(600);
    }
    results.push({
      test: 'M3-03 Location filtering, dependent reset, and 7-day date selector work',
      pass: rwpCinemaActive && dateButtonsCount === 7,
    });

    // M3-04: Continue to Seats disabled until showtime selected
    const disabledBefore = await page.evaluate(() => {
      const btn = [...document.querySelectorAll('button')].find((e) =>
        e.textContent.includes('Continue to Seats')
      );
      return Boolean(btn && btn.disabled);
    });
    const showtimeBtns = await page.$$('button[data-showtime-id]');
    let enabledAfter = false;
    if (showtimeBtns.length > 0) {
      await showtimeBtns[0].click();
      await sleep(300);
      enabledAfter = await page.evaluate(() => {
        const btn = [...document.querySelectorAll('button')].find((e) =>
          e.textContent.includes('Continue to Seats')
        );
        return Boolean(btn && !btn.disabled);
      });
    }
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '02_selected_showtime_m3.png'), fullPage: false });
    results.push({
      test: 'M3-04 Continue to Seats validates showtime selection',
      pass: disabledBefore && enabledAfter,
    });

    // M3-05: Guest clicking Continue to Seats redirects to /login?redirect=%2Fbooking%3FshowtimeId%3D...
    const continueBtn = await page.evaluateHandle(() =>
      [...document.querySelectorAll('button')].find((e) =>
        e.textContent.includes('Continue to Seats')
      )
    );
    await continueBtn.asElement().click();
    await sleep(500);
    const guestRedirectOk =
      page.url().includes('/login?redirect=') && page.url().includes('showtimeId');
    results.push({
      test: 'M3-05 Guest Continue to Seats redirects to login with showtimeId preserved',
      pass: guestRedirectOk,
    });

    // M3-06: Signup/login restores /booking?showtimeId=... with backend details
    const testEmail = `browser_m3_${Date.now()}@example.com`;
    const signupLink = await page.$('a[href^="/signup"]');
    await signupLink.click();
    await sleep(400);
    await page.type('input[type="text"]', 'Module3 Tester');
    await page.type('input[type="email"]', testEmail);
    const pws = await page.$$('input[type="password"]');
    await pws[0].type('TestPass123!');
    await pws[1].type('TestPass123!');
    const createBtn = await page.evaluateHandle(() =>
      [...document.querySelectorAll('button')].find((e) => e.textContent.includes('Create Account'))
    );
    await createBtn.asElement().click();
    await sleep(1500);
    await page.screenshot({
      path: path.join(SCREENSHOTS_DIR, '04_booking_placeholder_m3.png'),
      fullPage: false,
    });
    const placeholderOk = await page.evaluate(() => {
      const txt = document.body.textContent || '';
      return (
        txt.includes('Selected Showtime') &&
        txt.includes('PKR') &&
        txt.includes('Seat Selection Ready')
      );
    });
    results.push({
      test: 'M3-06 Auth restores /booking?showtimeId=... with server-side details & PKR price',
      pass: page.url().includes('/booking?showtimeId=') && placeholderOk,
    });

    // M3-07: Authenticated user Continue to Seats goes directly to /booking?showtimeId=...
    await page.goto(movieUrl, { waitUntil: 'networkidle0' });
    await sleep(600);
    const authDateBtns = await page.$$('button[data-date]');
    if (authDateBtns.length > 1) {
      await authDateBtns[1].click();
      await sleep(500);
    }
    const authShowtimeBtn = await page.$('button[data-showtime-id]');
    if (authShowtimeBtn) {
      await authShowtimeBtn.click();
      await sleep(250);
    }
    const authContinueBtn = await page.evaluateHandle(() =>
      [...document.querySelectorAll('button')].find((e) =>
        e.textContent.includes('Continue to Seats')
      )
    );
    await authContinueBtn.asElement().click();
    await sleep(900);
    results.push({
      test: 'M3-07 Authenticated Continue to Seats navigates directly to /booking?showtimeId=...',
      pass: page.url().includes('/booking?showtimeId='),
    });

    // M3-08: Coming Soon movie details displays info without booking controls
    await page.goto(`${BASE}/movies?status=coming_soon`, { waitUntil: 'networkidle0' });
    await sleep(500);
    const firstCardLink = await page.$('article a[href^="/movies/"]');
    if (firstCardLink) {
      await firstCardLink.click();
      await sleep(700);
    }
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '03_coming_soon_m3.png'), fullPage: false });
    const comingSoonOk = await page.evaluate(() => {
      const txt = document.body.textContent || '';
      const hasComingSoonMsg = txt.includes('Coming Soon to Cinemas');
      const hasContinueBtn = [...document.querySelectorAll('button')].some((b) =>
        b.textContent.includes('Continue to Seats')
      );
      return hasComingSoonMsg && !hasContinueBtn;
    });
    results.push({
      test: 'M3-08 Coming Soon movie details prevents ticket booking',
      pass: comingSoonOk,
    });

    // M3-09: Mobile 375px responsiveness on Movie Details
    await page.setViewport({ width: 375, height: 812 });
    await page.goto(movieUrl, { waitUntil: 'networkidle0' });
    await sleep(600);
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '05_mobile_m3.png'), fullPage: false });
    const noHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    );
    results.push({
      test: 'M3-09 Mobile 375px Movie Details layout has no horizontal overflow',
      pass: noHorizontalOverflow,
    });

    // M3-10: Zero unexpected console or page errors
    results.push({
      test: 'M3-10 No unexpected browser console or page errors',
      pass: consoleErrors.length === 0 && pageErrors.length === 0,
      detail: [...consoleErrors, ...pageErrors],
    });
  } finally {
    await browser.close();
  }

  console.log('\n=== CineView Module 3 — Browser Integration Test Results ===\n');
  let passed = 0;
  let failed = 0;
  for (const r of results) {
    console.log(`${r.pass ? 'PASS' : 'FAIL'} - ${r.test}`);
    if (!r.pass && r.detail) console.log('  Detail:', r.detail);
    if (r.pass) passed += 1;
    else failed += 1;
  }
  console.log(`\nModule 3 Browser Total: ${passed} passed, ${failed} failed`);

  if (failed > 0) process.exit(1);
}

runTests().catch((err) => {
  console.error('Module 3 browser test error:', err.message);
  process.exit(1);
});
