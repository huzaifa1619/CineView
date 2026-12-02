/**
 * CineView Module 4 — Browser Integration Test Suite (11 Checks)
 * Verifies Module 3 pricing loophole fix, seat map rendering, seat selection/deselection,
 * Booking Summary updates, Continue button state, 5-min server countdown,
 * page refresh persistence, Checkout page, mobile responsiveness, and zero console errors.
 */

import puppeteer from 'puppeteer';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const BASE = 'http://localhost:5173';
const SCREENSHOTS_DIR = path.resolve(__dirname, '../../docs/screenshots');
fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });

function sleep(ms) {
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

    // Sign up a fresh user first
    const testEmail = `browser_m4_${Date.now()}@example.com`;
    await page.goto(`${BASE}/signup`, { waitUntil: 'networkidle0', timeout: 20000 });
    await page.type('input[type="text"]', 'Module4 Tester');
    await page.type('input[type="email"]', testEmail);
    const pws = await page.$$('input[type="password"]');
    await pws[0].type('TestPass123!');
    await pws[1].type('TestPass123!');
    const createBtn = await page.evaluateHandle(() =>
      [...document.querySelectorAll('button')].find((e) => e.textContent.includes('Create Account'))
    );
    await createBtn.asElement().click();
    await sleep(1400);

    // M4-01: Navigate to a movie details page and verify showtime cards have NO PKR prices
    await page.goto(BASE, { waitUntil: 'networkidle0' });
    await sleep(400);
    const bookTicketsBtn = await page.evaluateHandle(() =>
      [...document.querySelectorAll('button')].find((e) => e.textContent.includes('Book Tickets'))
    );
    await bookTicketsBtn.asElement().click();
    await sleep(900);

    let showtimeBtn = await page.$('button[data-showtime-id]');
    if (!showtimeBtn) {
      const dateBtns = await page.$$('button[data-date]');
      if (dateBtns.length > 1) {
        await dateBtns[1].click();
        await sleep(600);
        showtimeBtn = await page.$('button[data-showtime-id]');
      }
    }
    if (showtimeBtn) {
      await showtimeBtn.click();
      await sleep(300);
    }
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '08_updated_showtimes_m4.png'), fullPage: false });

    const showtimeNoPrice = await page.evaluate(() => {
      const cards = [...document.querySelectorAll('button[data-showtime-id]')];
      if (cards.length === 0) return false;
      const hasAnyPkr = cards.some((c) => c.textContent.includes('PKR'));
      return !hasAnyPkr;
    });
    results.push({
      test: 'M4-01 Showtime cards do not display PKR ticket prices before seat selection',
      pass: showtimeNoPrice,
    });

    // Click Continue to Seats
    const continueBtn = await page.evaluateHandle(() =>
      [...document.querySelectorAll('button')].find((e) => e.textContent.includes('Continue to Seats'))
    );
    await continueBtn.asElement().click();
    await sleep(1200);

    const bookingUrl = page.url();

    // M4-02: Seat selection page loads with DB-driven seat map & legend
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '01_seat_selection_m4.png'), fullPage: true });
    const layoutCheck = await page.evaluate(() => {
      const txt = document.body.textContent || '';
      const seatBtns = document.querySelectorAll('button[aria-label^="Seat "]');
      return {
        seatCount: seatBtns.length,
        hasLegend: txt.includes('Standard') && txt.includes('Premium') && txt.includes('VIP'),
        hasScreen: txt.includes('SCREEN'),
        hasSummary: txt.includes('Booking Summary'),
      };
    });
    results.push({
      test: 'M4-02 Seat selection page loads with DB seat map, legend, and summary',
      pass:
        bookingUrl.includes('/booking?showtimeId=') &&
        layoutCheck.seatCount > 0 &&
        layoutCheck.hasLegend &&
        layoutCheck.hasScreen &&
        layoutCheck.hasSummary,
      detail: layoutCheck,
    });

    // M4-06 (part 1): Continue to Payment is disabled when 0 seats are selected
    const initiallyDisabled = await page.evaluate(() => {
      const btn = [...document.querySelectorAll('button')].find((b) =>
        b.textContent.includes('Continue to Payment')
      );
      return btn ? btn.disabled : false;
    });

    // M4-03: Clicking available seats selects them (across categories) and creates server reservation
    const standardSeats = await page.$$('button[aria-label*="Standard available"]');
    const premiumSeats = await page.$$('button[aria-label*="Premium available"]');
    const vipSeats = await page.$$('button[aria-label*="VIP available"]');
    if (standardSeats.length > 0 && vipSeats.length > 0) {
      await standardSeats[0].evaluate((el) => el.scrollIntoView({ block: 'center' }));
      await sleep(150);
      await standardSeats[0].click();
      await sleep(800);
      await vipSeats[0].evaluate((el) => el.scrollIntoView({ block: 'center' }));
      await sleep(150);
      await vipSeats[0].click();
      await sleep(800);
      if (premiumSeats.length > 0) {
        await premiumSeats[0].evaluate((el) => el.scrollIntoView({ block: 'center' }));
        await sleep(100);
        await premiumSeats[0].hover();
        await sleep(250);
      }
    } else {
      const availableSeats = await page.$$('button[aria-label$=" available"]');
      if (availableSeats.length >= 2) {
        await availableSeats[0].evaluate((el) => el.scrollIntoView({ block: 'center' }));
        await availableSeats[0].click();
        await sleep(800);
        await availableSeats[1].evaluate((el) => el.scrollIntoView({ block: 'center' }));
        await availableSeats[1].click();
        await sleep(800);
      }
    }
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '02_seats_selected_m4.png'), fullPage: false });
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '03_seat_legend_m4.png'), fullPage: true });

    const twoSelectedCheck = await page.evaluate(() => {
      const txt = document.body.textContent || '';
      const mineSeats = document.querySelectorAll('button[aria-label$=" mine"]');
      return {
        mineCount: mineSeats.length,
        summaryHasTwo: txt.includes('Selected Seats (2)'),
        hasPkrTotal: /PKR\s+[\d,]+/.test(txt),
      };
    });
    results.push({
      test: 'M4-03 Clicking available seats selects them and locks them on the server',
      pass: twoSelectedCheck.mineCount === 2,
      detail: twoSelectedCheck,
    });

    // M4-04: Clicking a selected seat deselects it
    const firstMine = await page.$('button[aria-label$=" mine"]');
    if (firstMine) {
      await firstMine.click();
      await sleep(700);
    }
    const afterDeselectCount = await page.evaluate(
      () => document.querySelectorAll('button[aria-label$=" mine"]').length
    );
    results.push({
      test: 'M4-04 Clicking a selected seat deselects it and updates reservation',
      pass: afterDeselectCount === 1,
      detail: { afterDeselectCount },
    });

    // Select another seat back so we have 2 selected for summary/checkout tests
    const availAgain = await page.$$('button[aria-label$=" available"]');
    if (availAgain.length > 0) {
      await availAgain[0].click();
      await sleep(700);
    }
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '04_booking_summary_m4.png'), fullPage: false });

    // M4-05: Booking summary updates with selected seats & PKR total
    const summaryOk = await page.evaluate(() => {
      const txt = document.body.textContent || '';
      return txt.includes('Selected Seats (2)') && /PKR\s+[\d,]+/.test(txt);
    });
    results.push({
      test: 'M4-05 Booking Summary updates with selected seats and PKR total',
      pass: summaryOk,
    });

    // M4-06 (part 2): Continue to Payment is enabled after seat selection
    const nowEnabled = await page.evaluate(() => {
      const btn = [...document.querySelectorAll('button')].find((b) =>
        b.textContent.includes('Continue to Payment')
      );
      return btn ? !btn.disabled : false;
    });
    results.push({
      test: 'M4-06 Continue to Payment is disabled at 0 seats and enabled after selection',
      pass: initiallyDisabled && nowEnabled,
      detail: { initiallyDisabled, nowEnabled },
    });

    // M4-07: Reservation countdown appears and counts down
    const t1 = await page.evaluate(() => {
      const m = (document.body.textContent || '').match(/Seat Hold Expires In\s*(\d{2}:\d{2})/);
      return m ? m[1] : null;
    });
    await sleep(1500);
    const t2 = await page.evaluate(() => {
      const m = (document.body.textContent || '').match(/Seat Hold Expires In\s*(\d{2}:\d{2})/);
      return m ? m[1] : null;
    });
    results.push({
      test: 'M4-07 Server-driven 5-minute countdown appears and ticks down',
      pass: Boolean(t1 && t2 && t1 !== t2),
      detail: { t1, t2 },
    });

    // M4-08: Page refresh preserves active reservation
    await page.reload({ waitUntil: 'networkidle0' });
    await sleep(900);
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '06_refreshed_seat_selection_m4.png'), fullPage: false });
    const persistedAfterRefresh = await page.evaluate(() => {
      const mineCount = document.querySelectorAll('button[aria-label$=" mine"]').length;
      const txt = document.body.textContent || '';
      return mineCount === 2 && txt.includes('Seat Hold Expires In');
    });
    results.push({
      test: 'M4-08 Page refresh preserves active seat reservation and timer',
      pass: persistedAfterRefresh,
    });

    // M4-09: Continue to Payment navigates to /checkout?reservationId=... with authoritative summary
    const payBtn = await page.evaluateHandle(() =>
      [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Continue to Payment'))
    );
    await payBtn.asElement().click();
    await sleep(1000);
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '05_checkout_m4.png'), fullPage: false });
    const checkoutOk = await page.evaluate(() => {
      const txt = document.body.textContent || '';
      return (
        txt.includes('Checkout & Payment') &&
        txt.includes('Choose Payment Method') &&
        txt.includes('Pay Now') &&
        /PKR\s+[\d,]+/.test(txt)
      );
    });
    results.push({
      test: 'M4-09 Checkout page displays authoritative reservation summary',
      pass: page.url().includes('/checkout?reservationId=') && checkoutOk,
    });

    // M4-10: Mobile 375px responsiveness on Seat Selection
    await page.setViewport({ width: 375, height: 812 });
    await page.goto(bookingUrl, { waitUntil: 'networkidle0' });
    await sleep(900);
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '07_mobile_seat_selection_m4.png'), fullPage: true });
    const noOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    );
    results.push({
      test: 'M4-10 Mobile 375px seat selection layout has no horizontal page overflow',
      pass: noOverflow,
    });

    // Clear selection so we don't leave test seats locked in DB
    const clearBtn = await page.evaluateHandle(() =>
      [...document.querySelectorAll('button')].find((b) => b.textContent.includes('Clear Selection'))
    );
    if (clearBtn && clearBtn.asElement()) {
      await clearBtn.asElement().click();
      await sleep(600);
    }

    // M4-11: Zero console or page errors
    results.push({
      test: 'M4-11 No unexpected browser console or page errors',
      pass: consoleErrors.length === 0 && pageErrors.length === 0,
      detail: [...consoleErrors, ...pageErrors],
    });
  } finally {
    await browser.close();
  }

  console.log('\n=== CineView Module 4 — Browser Integration Test Results ===\n');
  let passed = 0;
  let failed = 0;
  for (const r of results) {
    console.log(`${r.pass ? 'PASS' : 'FAIL'} - ${r.test}`);
    if (!r.pass && r.detail) console.log('  Detail:', r.detail);
    if (r.pass) passed += 1;
    else failed += 1;
  }
  console.log(`\nModule 4 Browser Total: ${passed} passed, ${failed} failed`);

  if (failed > 0) process.exit(1);
}

runTests().catch((err) => {
  console.error('Module 4 browser test error:', err.message);
  process.exit(1);
});
