/**
 * CineView Module 2 — Browser Integration Test Script
 * Tests Homepage, Carousel, Now Showing, Coming Soon, Find Movies, /movies catalogue,
 * Trailer Modal, Auth + movieId booking preservation, and Mobile responsiveness.
 */

import puppeteer from 'puppeteer';
import path from 'path';
import fs from 'fs';
import { BASE, SCREENSHOTS_DIR, testEmail as fixtureEmail, prepareTrailerModalTest } from './browserEnv.js';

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
    await prepareTrailerModalTest(page);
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

    // 1. Homepage loads with Featured Carousel, Now Showing, Coming Soon, Find Movies
    await page.goto(BASE, { waitUntil: 'networkidle0', timeout: 20000 });
    await sleep(500);
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '01_homepage_m2.png'), fullPage: true });
    const homeChecks = await page.evaluate(() => {
      const text = document.body.textContent || '';
      const imgs = [...document.querySelectorAll('img')];
      const allLoaded = imgs.length > 0 && imgs.every((i) => i.complete && i.naturalWidth > 0);
      return {
        hasNowShowing: text.includes('Now Showing'),
        hasComingSoon: text.includes('Coming Soon'),
        hasFindMovies: text.includes('Find Movies'),
        allLoaded,
      };
    });
    results.push({
      test: 'Homepage renders sections and all local images load',
      pass: homeChecks.hasNowShowing && homeChecks.hasComingSoon && homeChecks.hasFindMovies && homeChecks.allLoaded,
      detail: homeChecks,
    });

    // 2. Carousel next button advances featured movie
    const firstHeroTitle = await page.$eval('section[aria-label="Featured Movies Carousel"] h1', (el) => el.textContent);
    await page.click('button[aria-label="Next featured movie"]');
    await sleep(400);
    const secondHeroTitle = await page.$eval('section[aria-label="Featured Movies Carousel"] h1', (el) => el.textContent);
    results.push({
      test: 'Featured carousel next control switches movie',
      pass: Boolean(firstHeroTitle && secondHeroTitle && firstHeroTitle !== secondHeroTitle),
    });

    // 3. Watch Trailer opens modal and Escape/Close dismisses it
    const trailerBtn = await page.evaluateHandle(() =>
      [...document.querySelectorAll('button')].find((e) => e.textContent.includes('Watch Trailer'))
    );
    await trailerBtn.asElement().click();
    const trailerDialog = '[role="dialog"][aria-label$=" trailer"]';
    await page.waitForSelector(trailerDialog, { visible: true });
    await page.click('button[aria-label="Close trailer modal"]');
    await page.waitForSelector(trailerDialog, { hidden: true });
    results.push({ test: 'Watch Trailer opens and closes modal', pass: true });

    // 4. Find Movies search & genre filter + Clear filters
    await page.type('input[aria-label="Search movies by title"]', 'Dune');
    const typedSearch = await page.$eval('input[aria-label="Search movies by title"]', (input) => input.value);
    await sleep(600);
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '02_search_filter_m2.png'), fullPage: false });
    const searchMatch = await page.evaluate(() =>
      document.body.textContent.includes('Matching Movies (1)')
    );
    const clearBtn = await page.evaluateHandle(() =>
      [...document.querySelectorAll('button')].find((e) => e.textContent.includes('Clear filters'))
    );
    await clearBtn.asElement().click();
    await page.waitForFunction(() => !new URLSearchParams(location.search).has('q') &&
      document.querySelector('input[aria-label="Search movies by title"]')?.value === '');
    results.push({ test: 'Find Movies search and clear filters work', pass: typedSearch === 'Dune' && searchMatch });

    // 5. /movies catalogue page + empty state
    await page.goto(`${BASE}/movies`, { waitUntil: 'networkidle0' });
    await sleep(400);
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '03_catalogue_m2.png'), fullPage: false });
    await page.type('input[aria-label="Search movies by title"]', 'zzzznonexistent999');
    await sleep(600);
    const emptyStateOk = await page.evaluate(() =>
      document.body.textContent.includes('No movies match your filters')
    );
    results.push({ test: '/movies catalogue and empty-result state work', pass: emptyStateOk });

    // 6. Book Tickets navigates to /movies/:id and preserves booking flow through signup
    await page.goto(BASE, { waitUntil: 'networkidle0' });
    await sleep(400);
    const bookTicketsBtn = await page.evaluateHandle(() =>
      [...document.querySelectorAll('button')].find((e) => e.textContent.includes('Book Tickets'))
    );
    await bookTicketsBtn.asElement().click();
    await sleep(700);
    const onMovieDetails = /\/movies\/\d+/.test(page.url());
    const firstShowtimeBtn = await page.$('button[data-showtime-id]');
    if (!firstShowtimeBtn) {
      const dateBtns = await page.$$('button[data-date]');
      if (dateBtns.length > 1) {
        await dateBtns[1].click();
        await sleep(600);
      }
    }
    const showtimeBtn = await page.$('button[data-showtime-id]');
    if (showtimeBtn) {
      await showtimeBtn.click();
      await sleep(200);
    }
    const continueBtn = await page.evaluateHandle(() =>
      [...document.querySelectorAll('button')].find((e) => e.textContent.includes('Continue to Seats'))
    );
    if (continueBtn.asElement()) {
      await continueBtn.asElement().click();
      await sleep(500);
    }
    const redirectedWithShowtime = page.url().includes('/login?redirect=') && page.url().includes('showtimeId');

    const testEmail = fixtureEmail(`browser_m2_${Date.now()}`);
    const signupLink = await page.$('a[href^="/signup"]');
    await signupLink.click();
    await sleep(400);
    await page.type('input[type="text"]', 'Module2 Tester');
    await page.type('input[type="email"]', testEmail);
    const signupPws = await page.$$('input[type="password"]');
    await signupPws[0].type('TestPass123!');
    await signupPws[1].type('TestPass123!');
    const createBtn = await page.evaluateHandle(() =>
      [...document.querySelectorAll('button')].find((e) => e.textContent.includes('Create Account'))
    );
    await createBtn.asElement().click();
    await sleep(1500);
    const bookingHasSelectedMovie = await page.evaluate(
      () => document.body.textContent.includes('Booking Summary') && document.body.textContent.includes('Standard')
    );
    results.push({
      test: 'Book Tickets preserves showtime through auth redirect',
      pass: onMovieDetails && redirectedWithShowtime && page.url().includes('/booking?showtimeId=') && bookingHasSelectedMovie,
    });

    // 7. User profile dropdown & Logout
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    await sleep(600);
    const profileBtn = await page.evaluateHandle(() =>
      [...document.querySelectorAll('button')].find((e) => e.textContent.includes('Module2 Tester'))
    );
    await profileBtn.asElement().click();
    await sleep(200);
    const logoutBtn = await page.evaluateHandle(() =>
      [...document.querySelectorAll('button[role="menuitem"]')].find((e) => e.textContent.includes('Sign Out'))
    );
    await logoutBtn.asElement().click();
    await sleep(700);
    const isGuestAgain = await page.evaluate(() =>
      [...document.querySelectorAll('a')].some((e) => e.textContent.trim() === 'Sign Up')
    );
    results.push({ test: 'Profile dropdown and Logout work', pass: isGuestAgain });

    // 8. Mobile 375px layout check
    await page.setViewport({ width: 375, height: 812 });
    await page.goto(BASE, { waitUntil: 'domcontentloaded' });
    await sleep(600);
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '04_mobile_m2.png'), fullPage: false });
    const noHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    );
    results.push({ test: 'Mobile 375px layout has no horizontal overflow', pass: noHorizontalOverflow });

    // 9. No unexpected console/page errors
    results.push({
      test: 'No unexpected browser console or page errors',
      pass: consoleErrors.length === 0 && pageErrors.length === 0,
      detail: [...consoleErrors, ...pageErrors],
    });
  } finally {
    await browser.close();
  }

  console.log('\n=== CineView Module 2 — Browser Test Results ===\n');
  let passed = 0;
  let failed = 0;
  for (const r of results) {
    console.log(`${r.pass ? 'PASS' : 'FAIL'} - ${r.test}`);
    if (!r.pass && r.detail) console.log('  Detail:', r.detail);
    if (r.pass) passed++;
    else failed++;
  }
  console.log(`\nTotal: ${passed} passed, ${failed} failed`);

  if (failed > 0) process.exit(1);
}

runTests().catch((err) => {
  console.error('Browser test script error:', err.message);
  process.exit(1);
});
