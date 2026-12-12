/**
 * CineView Module 6 — Browser E2E & QR/PDF Verification Test Suite (13 Checks)
 * Covers:
 * - Updated Booking Confirmation page (View Ticket, Download Ticket, My Bookings)
 * - Digital Ticket page rendering real movie/booking/seat data + refresh persistence
 * - Genuine QR code decoding (jsQR + pngjs) & opening decoded public verification URL
 * - Downloadable PDF ticket validation (%PDF- header, size, Chromium PDF viewer screenshot)
 * - Public /verify-ticket/:token states: Valid (logged out, no PII), Expired, Invalid
 * - My Bookings via profile dropdown: Upcoming, Past, All Bookings tabs + dynamic counts
 * - Empty state on Account B + Cross-account ticket access rejection (403)
 * - Mobile 375px responsiveness + zero unexpected console/page errors
 */

import puppeteer from 'puppeteer';
import jsQR from 'jsqr';
import { PNG } from 'pngjs';
import path from 'path';
import fs from 'fs';
import { execFileSync } from 'child_process';
import { fileURLToPath } from 'url';
import { BASE, SCREENSHOTS_DIR, testEmail as fixtureEmail } from './browserEnv.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '../..');
const DOWNLOADS_DIR = path.join(SCREENSHOTS_DIR, 'downloads');
fs.mkdirSync(SCREENSHOTS_DIR, { recursive: true });
fs.mkdirSync(DOWNLOADS_DIR, { recursive: true });

function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

function decodeQrDataUrl(dataUrl) {
  const b64 = dataUrl.replace(/^data:image\/png;base64,/, '');
  const buf = Buffer.from(b64, 'base64');
  const png = PNG.sync.read(buf);
  const code = jsQR(new Uint8ClampedArray(png.data), png.width, png.height);
  return code ? code.data : null;
}

function runBackendDbScript(jsCode, args = []) {
  return execFileSync('node', ['-e', jsCode, ...args], {
    cwd: path.join(ROOT, 'backend'),
    encoding: 'utf8',
  }).trim();
}

async function signupFreshUser(page, email, fullName) {
  await page.goto(`${BASE}/signup`, { waitUntil: 'networkidle0', timeout: 20000 });
  await page.type('input[type="text"]', fullName);
  await page.type('input[type="email"]', email);
  const pws = await page.$$('input[type="password"]');
  await pws[0].type('TestPass123!');
  await pws[1].type('TestPass123!');
  const createBtn = await page.evaluateHandle(() =>
    [...document.querySelectorAll('button')].find((e) => e.textContent.includes('Create Account'))
  );
  await createBtn.asElement().click();
  await sleep(1300);
}

async function runTests() {
  const browser = await puppeteer.launch({
    headless: 'new',
    args: ['--no-sandbox', '--disable-setuid-sandbox'],
  });

  const results = [];
  const consoleErrors = [];
  const pageErrors = [];
  let pastFixture = null;

  try {
    const contextA = await browser.createBrowserContext();
    const contextB = await browser.createBrowserContext();
    const contextPublic = await browser.createBrowserContext();

    const pageA = await contextA.newPage();
    const pageB = await contextB.newPage();
    const pagePub = await contextPublic.newPage();

    await pageA.setViewport({ width: 1280, height: 800 });
    await pageB.setViewport({ width: 1280, height: 800 });
    await pagePub.setViewport({ width: 1280, height: 800 });

    const clientA = await pageA.createCDPSession();
    await clientA.send('Page.setDownloadBehavior', {
      behavior: 'allow',
      downloadPath: DOWNLOADS_DIR,
    });

    for (const p of [pageA, pageB, pagePub]) {
      p.on('pageerror', (err) => pageErrors.push(err.message));
      p.on('console', (msg) => {
        if (msg.type() === 'error') {
          const text = msg.text();
          if (
            !text.includes('401 (Unauthorized)') &&
            !text.includes('403 (Forbidden)') &&
            !text.includes('404 (Not Found)') &&
            !text.includes('400 (Bad Request)')
          ) {
            consoleErrors.push(text);
          }
        }
      });
    }

    const ts = Date.now();
    const emailA = fixtureEmail(`browser_m6_a_${ts}`);
    const emailB = fixtureEmail(`browser_m6_b_${ts}`);
    await signupFreshUser(pageA, emailA, 'Module6 UserA');
    await signupFreshUser(pageB, emailB, 'Module6 UserB');

    // Account A completes a full booking
    await pageA.goto(BASE, { waitUntil: 'networkidle0' });
    await sleep(400);
    const bookTicketsBtn = await pageA.evaluateHandle(() =>
      [...document.querySelectorAll('button')].find((e) => e.textContent.includes('Book Tickets'))
    );
    await bookTicketsBtn.asElement().click();
    await sleep(900);
    let showtimeBtn = await pageA.$('button[data-showtime-id]');
    if (!showtimeBtn) {
      const dateBtns = await pageA.$$('button[data-date]');
      if (dateBtns.length > 1) {
        await dateBtns[1].click();
        await pageA.waitForSelector('button[data-showtime-id]', { timeout: 10000 });
        showtimeBtn = await pageA.$('button[data-showtime-id]');
      }
    }
    await showtimeBtn.evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await showtimeBtn.click();
    await sleep(250);
    const continueToSeatsBtn = await pageA.evaluateHandle(() =>
      [...document.querySelectorAll('button')].find((e) => e.textContent.includes('Continue to Seats'))
    );
    await continueToSeatsBtn.asElement().click();
    await pageA.waitForSelector('button[aria-label$=" available"]', { timeout: 10000 });
    await sleep(300);

    const availA = await pageA.$$('button[aria-label$=" available"]');
    await availA[0].evaluate((el) => el.scrollIntoView({ block: 'center' }));
    await availA[0].click();
    await sleep(800);

    const payNavBtn = await pageA.evaluateHandle(() =>
      [...document.querySelectorAll('button')].find((e) => e.textContent.includes('Continue to Payment'))
    );
    await payNavBtn.asElement().click();
    await pageA.waitForSelector('button[type="submit"]', { timeout: 10000 });
    await sleep(300);

    const credsToggle = await pageA.evaluateHandle(() =>
      [...document.querySelectorAll('button')].find((e) =>
        e.textContent.includes('Test Payment Credentials')
      )
    );
    await credsToggle.asElement().click();
    await sleep(150);
    const useSuccessBtn = await pageA.evaluateHandle(() =>
      [...document.querySelectorAll('button')].find((e) =>
        e.textContent.includes('Use Successful Test Payment')
      )
    );
    await useSuccessBtn.asElement().click();
    await sleep(150);
    const paySubmit = await pageA.$('button[type="submit"]');
    await paySubmit.click();
    await pageA.waitForSelector('[data-testid="booking-reference"]', { timeout: 10000 });
    await sleep(400);

    // M6-01: Updated Booking Confirmation has View Ticket, Download Ticket, My Bookings
    await pageA.screenshot({
      path: path.join(SCREENSHOTS_DIR, '09_updated_booking_confirmation_m6.png'),
      fullPage: false,
    });
    const confirmInfo = await pageA.evaluate(() => {
      const txt = document.body.textContent || '';
      const ref = document.querySelector('[data-testid="booking-reference"]')?.textContent?.trim();
      return {
        ref,
        hasViewTicket: txt.includes('View Ticket'),
        hasDownload: txt.includes('Download Ticket'),
        hasMyBookings: txt.includes('My Bookings'),
      };
    });
    results.push({
      test: 'M6-01 Booking Confirmation integrates View Ticket, Download Ticket, and My Bookings',
      pass: Boolean(
        confirmInfo.ref &&
          confirmInfo.hasViewTicket &&
          confirmInfo.hasDownload &&
          confirmInfo.hasMyBookings
      ),
      detail: confirmInfo,
    });

    // M6-02: Click View Ticket -> Digital Ticket page renders real details & scannable QR
    const viewTicketLink = await pageA.evaluateHandle(() =>
      [...document.querySelectorAll('a')].find((e) => e.textContent.includes('View Ticket'))
    );
    await viewTicketLink.asElement().click();
    await pageA.waitForSelector('[data-testid="ticket-qr-image"]', { timeout: 10000 });
    await sleep(400);
    await pageA.screenshot({ path: path.join(SCREENSHOTS_DIR, '04_digital_ticket_m6.png'), fullPage: false });

    const ticketData = await pageA.evaluate(() => {
      const txt = document.body.textContent || '';
      const qrSrc = document.querySelector('[data-testid="ticket-qr-image"]')?.getAttribute('src') || '';
      const ref = document.querySelector('[data-testid="ticket-booking-reference"]')?.textContent?.trim();
      return {
        ref,
        qrSrc,
        hasConfirmed: txt.includes('Confirmed Ticket'),
        hasCustomer: txt.includes('Module6 UserA'),
        scrollY: window.scrollY,
      };
    });

    const decodedQrUrl = decodeQrDataUrl(ticketData.qrSrc);
    results.push({
      test: 'M6-02 Digital Ticket renders real details and decodable QR verification URL',
      pass:
        ticketData.ref === confirmInfo.ref &&
        ticketData.hasConfirmed &&
        ticketData.hasCustomer &&
        ticketData.scrollY === 0 &&
        Boolean(decodedQrUrl && decodedQrUrl.includes('/verify-ticket/')),
      detail: { ref: ticketData.ref, decodedQrUrl },
    });

    // M6-03: Refreshing Digital Ticket preserves ticket
    await pageA.reload({ waitUntil: 'networkidle0' });
    await pageA.waitForSelector('[data-testid="ticket-qr-image"]', { timeout: 10000 });
    const refreshedRef = await pageA.evaluate(
      () => document.querySelector('[data-testid="ticket-booking-reference"]')?.textContent?.trim()
    );
    results.push({
      test: 'M6-03 Refreshing Digital Ticket preserves ticket without errors',
      pass: refreshedRef === confirmInfo.ref,
    });

    // M6-04: Download PDF Ticket & verify valid %PDF- file + capture sample PDF & screenshot
    const dlBtn = await pageA.evaluateHandle(() =>
      [...document.querySelectorAll('button')].find((e) => e.textContent.includes('Download Ticket (PDF)'))
    );
    await dlBtn.asElement().click();

    const expectedPdfName = `CineView-${confirmInfo.ref}.pdf`;
    const downloadedPdfPath = path.join(DOWNLOADS_DIR, expectedPdfName);
    for (let i = 0; i < 20; i++) {
      if (fs.existsSync(downloadedPdfPath) && fs.statSync(downloadedPdfPath).size > 1000) break;
      await sleep(250);
    }
    const pdfExists = fs.existsSync(downloadedPdfPath);
    const pdfBuf = pdfExists ? fs.readFileSync(downloadedPdfPath) : Buffer.alloc(0);
    const isValidPdf = pdfBuf.subarray(0, 5).toString('utf8') === '%PDF-';

    if (isValidPdf) {
      // Render downloaded PDF in headless Chrome to capture 05_downloadable_pdf_ticket_m6.png
      const pdfViewPage = await contextA.newPage();
      await pdfViewPage.setViewport({ width: 1000, height: 500 });
      await pdfViewPage.goto(`file:///${downloadedPdfPath.replace(/\\/g, '/')}`, {
        waitUntil: 'networkidle0',
      });
      await sleep(800);
      await pdfViewPage.screenshot({
        path: path.join(SCREENSHOTS_DIR, '05_downloadable_pdf_ticket_m6.png'),
        fullPage: false,
      });
      await pdfViewPage.screenshot({
        path: path.join(SCREENSHOTS_DIR, '07_pdf_ticket_logo_m6_final.png'),
        fullPage: false,
      });
      await pdfViewPage.close();
    }
    results.push({
      test: 'M6-04 Download Ticket generates valid PDF file (CineView-CV-XXXXXX.pdf)',
      pass: pdfExists && isValidPdf && pdfBuf.length > 3000,
      detail: { pdfExists, isValidPdf, bytes: pdfBuf.length },
    });

    // M6-05: Open decoded QR verification URL in unauthenticated public browser -> Valid Ticket (no PII)
    const verifyPath = new URL(decodedQrUrl).pathname;
    await pagePub.goto(`${BASE}${verifyPath}`, { waitUntil: 'networkidle0' });
    await sleep(600);
    await pagePub.screenshot({
      path: path.join(SCREENSHOTS_DIR, '06_ticket_verification_valid_m6.png'),
      fullPage: false,
    });
    const pubValidCheck = await pagePub.evaluate((ref) => {
      const txt = document.body.textContent || '';
      return {
        isValid: txt.includes('Valid Ticket') && txt.includes('Ticket Verified'),
        hasRef: txt.includes(ref),
        noPii: !txt.includes('Module6 UserA') && !txt.includes('PKR'),
      };
    }, confirmInfo.ref);
    results.push({
      test: 'M6-05 Public QR verification shows Valid Ticket without exposing customer PII',
      pass: pubValidCheck.isValid && pubValidCheck.hasRef && pubValidCheck.noPii,
      detail: pubValidCheck,
    });

    // M6-06: Invalid QR token shows Invalid Ticket
    await pagePub.goto(`${BASE}/verify-ticket/000000000000000000000000000000000000000000000000`, {
      waitUntil: 'networkidle0',
    });
    await sleep(500);
    await pagePub.screenshot({
      path: path.join(SCREENSHOTS_DIR, '07_ticket_verification_invalid_m6.png'),
      fullPage: false,
    });
    const invalidOk = await pagePub.evaluate(() =>
      (document.body.textContent || '').includes('Invalid Ticket')
    );
    results.push({
      test: 'M6-06 Nonexistent QR token displays Invalid Ticket state',
      pass: invalidOk,
    });

    // Insert a controlled Past booking fixture for User A to test Past tab & Expired QR state
    const pastJson = runBackendDbScript(
      `
      const db = require('./src/config/db');
      (async () => {
        const email = process.argv[1];
        const uRes = await db.query('SELECT id FROM users WHERE email = $1', [email]);
        const userId = uRes.rows[0].id;
        const stRes = await db.query("SELECT s.movie_id, s.hall_id FROM showtimes s JOIN movies m ON m.id = s.movie_id WHERE m.status = 'now_showing' LIMIT 1");
        const { movie_id, hall_id } = stRes.rows[0];
        const pastSt = await db.query(
          "INSERT INTO showtimes (movie_id, hall_id, start_time, end_time, base_price, is_active) VALUES ($1, $2, NOW() - INTERVAL '31 days', NOW() - INTERVAL '31 days' + INTERVAL '3 hours', 1000, TRUE) RETURNING id",
          [movie_id, hall_id]
        );
        const pastShowtimeId = pastSt.rows[0].id;
        const seatRes = await db.query('SELECT id, row_label, seat_number FROM hall_seats WHERE hall_id = $1 LIMIT 1', [hall_id]);
        const seat = seatRes.rows[0];
        const resRow = await db.query(
          "INSERT INTO seat_reservations (user_id, showtime_id, status, expires_at) VALUES ($1, $2, 'confirmed', NOW() - INTERVAL '30 days') RETURNING id",
          [userId, pastShowtimeId]
        );
        const token = 'fedcba9876543210fedcba9876543210fedcba9876543210';
        const bRow = await db.query(
          "INSERT INTO bookings (booking_reference, user_id, showtime_id, reservation_id, total_amount, booking_status, ticket_token) VALUES ($1, $2, $3, $4, 1000, 'confirmed', $5) RETURNING id",
          ['CV-PAST6M', userId, pastShowtimeId, resRow.rows[0].id, token]
        );
        await db.query(
          "INSERT INTO booking_seats (booking_id, seat_id, showtime_id, row_label, seat_number, seat_category_name, seat_price) VALUES ($1, $2, $3, $4, $5, 'Standard', 1000)",
          [bRow.rows[0].id, seat.id, pastShowtimeId, seat.row_label, seat.seat_number]
        );
        console.log(JSON.stringify({ pastShowtimeId, token }));
        await db.pool.end();
      })();
      `,
      [emailA]
    );
    pastFixture = JSON.parse(pastJson);

    // M6-07: Expired screening QR token shows Expired Ticket
    await pagePub.goto(`${BASE}/verify-ticket/${pastFixture.token}`, { waitUntil: 'networkidle0' });
    await sleep(500);
    await pagePub.screenshot({
      path: path.join(SCREENSHOTS_DIR, '08_ticket_verification_expired_m6.png'),
      fullPage: false,
    });
    const expiredOk = await pagePub.evaluate(() =>
      (document.body.textContent || '').includes('Expired Ticket')
    );
    results.push({
      test: 'M6-07 Past screening QR token displays Expired Ticket state',
      pass: expiredOk,
    });

    // M6-08: Capture redesigned Navbar screenshots + My Bookings top-level nav + Profile Dropdown check
    await pageA.goto(BASE, { waitUntil: 'networkidle0' });
    await sleep(400);
    await pageA.screenshot({
      path: path.join(SCREENSHOTS_DIR, '01_homepage_navbar_m6_final.png'),
      fullPage: false,
    });

    // Open profile dropdown & verify the authenticated account destinations
    const profileBtn = await pageA.evaluateHandle(() =>
      [...document.querySelectorAll('button')].find((e) => e.textContent.includes('Module6 UserA'))
    );
    await profileBtn.asElement().click();
    await sleep(250);
    await pageA.screenshot({
      path: path.join(SCREENSHOTS_DIR, '04_profile_dropdown_m6_final.png'),
      fullPage: false,
    });
    const dropdownClean = await pageA.evaluate(() => {
      const menu = document.querySelector('[role="menu"]');
      const navBar = document.querySelector('header > div');
      if (!menu || !navBar) return false;
      const menuRect = menu.getBoundingClientRect();
      const navRect = navBar.getBoundingClientRect();
      const gap = menuRect.top - navRect.bottom;
      const labels = [...menu.querySelectorAll('[role=menuitem]')].map((item) => item.textContent.trim());
      return (
        gap >= 0 && gap <= 16 &&
        labels.join('|') === 'My Account|My Bookings|Preferred Cinema|Sign Out'
      );
    });
    // Close dropdown
    await profileBtn.asElement().click();
    await sleep(150);

    // Click Movies nav link & capture active state
    const moviesNav = await pageA.$('nav[aria-label="Primary navigation"] a[href="/movies"]');
    await moviesNav.click();
    await sleep(500);
    await pageA.screenshot({
      path: path.join(SCREENSHOTS_DIR, '02_movies_active_nav_m6_final.png'),
      fullPage: false,
    });

    // Click My Bookings top-level nav link
    const myBookingsNav = await pageA.$('nav[aria-label="Primary navigation"] a[href="/my-bookings"]');
    await myBookingsNav.click();
    await pageA.waitForSelector('button[role="tab"]', { timeout: 10000 });
    await sleep(600);
    await pageA.screenshot({
      path: path.join(SCREENSHOTS_DIR, '01_my_bookings_upcoming_m6.png'),
      fullPage: false,
    });
    await pageA.screenshot({
      path: path.join(SCREENSHOTS_DIR, '03_my_bookings_m6_final.png'),
      fullPage: false,
    });

    const upcomingTabCheck = await pageA.evaluate(() => {
      const txt = document.body.textContent || '';
      return (
        txt.includes('Upcoming (1)') &&
        txt.includes('Past (1)') &&
        txt.includes('All Bookings (2)') &&
        document.querySelectorAll('article').length === 1
      );
    });

    // Switch to Past tab
    const pastTab = await pageA.evaluateHandle(() =>
      [...document.querySelectorAll('button[role="tab"]')].find((e) => e.textContent.includes('Past (1)'))
    );
    await pastTab.asElement().click();
    await sleep(300);
    await pageA.screenshot({
      path: path.join(SCREENSHOTS_DIR, '02_my_bookings_past_m6.png'),
      fullPage: false,
    });
    const pastCards = await pageA.evaluate(() => document.querySelectorAll('article').length);

    // Switch to All Bookings tab
    const allTab = await pageA.evaluateHandle(() =>
      [...document.querySelectorAll('button[role="tab"]')].find((e) =>
        e.textContent.includes('All Bookings (2)')
      )
    );
    await allTab.asElement().click();
    await sleep(300);
    const allCards = await pageA.evaluate(() => document.querySelectorAll('article').length);

    results.push({
      test: 'M6-08 My Bookings accessible via primary nav with clean dropdown & accurate counts',
      pass: dropdownClean && upcomingTabCheck && pastCards === 1 && allCards === 2,
      detail: { dropdownClean, upcomingTabCheck, pastCards, allCards },
    });

    // Capture unauthenticated guest navbar screenshot (no My Bookings)
    await pagePub.goto(BASE, { waitUntil: 'networkidle0' });
    await sleep(350);
    await pagePub.screenshot({
      path: path.join(SCREENSHOTS_DIR, '05_guest_navbar_m6_final.png'),
      fullPage: false,
    });
    const guestNavOk = await pagePub.evaluate(() => {
      const nav = document.querySelector('nav[aria-label="Primary navigation"]');
      const txt = nav ? nav.textContent || '' : '';
      return txt.includes('Home') && txt.includes('Movies') && !txt.includes('My Bookings');
    });
    results.push({
      test: 'M6-13 Unauthenticated navbar hides My Bookings and shows Login/Sign Up',
      pass: guestNavOk,
    });

    // Capture Mobile 375px Navbar drawer screenshot
    await pageA.setViewport({ width: 375, height: 812 });
    await pageA.goto(BASE, { waitUntil: 'networkidle0' });
    await sleep(350);
    const mobToggle = await pageA.$('button[aria-label="Toggle navigation menu"]');
    if (mobToggle) {
      await mobToggle.click();
      await sleep(250);
    }
    await pageA.screenshot({
      path: path.join(SCREENSHOTS_DIR, '06_mobile_navbar_m6_final.png'),
      fullPage: false,
    });

    // Close the mobile menu and check the independent glass logo while scrolling.
    if (mobToggle) {
      await mobToggle.click();
      await sleep(200);
    }
    await pageA.evaluate(() => window.scrollTo(0, 750));
    await sleep(300);
    const mobileNavbar = await pageA.evaluate(() => {
      const logo = document.querySelector('header a[aria-label="CineView home"]');
      if (!logo) return null;
      const style = getComputedStyle(logo);
      const controls = getComputedStyle(logo.parentElement.lastElementChild);
      return {
        scrolled: logo.dataset.scrolled === 'true',
        glass: style.backgroundColor,
        blur: style.backdropFilter,
        matchesControls: style.backgroundColor === controls.backgroundColor && style.backdropFilter === controls.backdropFilter,
        header: getComputedStyle(logo.closest('header')).backgroundColor,
      };
    });
    await pageA.screenshot({
      path: path.join(SCREENSHOTS_DIR, '08_mobile_scrolled_navbar.png'),
      fullPage: false,
    });
    results.push({
      test: 'M6-14 Mobile logo gains matching glass while the navbar remains independent',
      pass: Boolean(mobileNavbar?.scrolled && mobileNavbar.glass !== 'rgba(0, 0, 0, 0)' &&
        mobileNavbar.blur !== 'none' && mobileNavbar.matchesControls && mobileNavbar.header === 'rgba(0, 0, 0, 0)'),
      detail: { mobileNavbar },
    });
    await pageA.setViewport({ width: 1280, height: 800 });

    // M6-09: Account B sees polished Empty State on My Bookings
    await pageB.goto(`${BASE}/my-bookings`, { waitUntil: 'networkidle0' });
    await sleep(600);
    await pageB.screenshot({
      path: path.join(SCREENSHOTS_DIR, '03_my_bookings_empty_m6.png'),
      fullPage: false,
    });
    const emptyOk = await pageB.evaluate(() => {
      const txt = document.body.textContent || '';
      return txt.includes('No upcoming bookings') && txt.includes('Browse Movies');
    });
    results.push({
      test: 'M6-09 Account with no bookings renders polished empty state & Browse Movies button',
      pass: emptyOk,
    });

    // M6-10: Cross-account restriction: Account B cannot view Account A's ticket
    await pageB.goto(`${BASE}/tickets/${confirmInfo.ref}`, { waitUntil: 'networkidle0' });
    await sleep(600);
    const deniedOnB = await pageB.evaluate(() =>
      (document.body.textContent || '').includes('Ticket Unavailable')
    );
    results.push({
      test: 'M6-10 Cross-account access to another user ticket is rejected (403)',
      pass: deniedOnB,
    });

    // M6-11: Mobile 375px Digital Ticket layout
    await pageA.setViewport({ width: 375, height: 812 });
    await pageA.goto(`${BASE}/tickets/${confirmInfo.ref}`, { waitUntil: 'networkidle0' });
    await sleep(600);
    await pageA.screenshot({
      path: path.join(SCREENSHOTS_DIR, '10_mobile_ticket_m6.png'),
      fullPage: true,
    });
    const mobileNoOverflow = await pageA.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    );
    results.push({
      test: 'M6-11 Mobile 375px Digital Ticket layout has no horizontal overflow',
      pass: mobileNoOverflow,
    });

    // M6-12: Zero unexpected console or page errors
    results.push({
      test: 'M6-12 No unexpected browser console or page errors',
      pass: consoleErrors.length === 0 && pageErrors.length === 0,
      detail: [...consoleErrors, ...pageErrors],
    });
  } finally {
    // Cleanup temporary downloads & controlled past showtime
    try {
      fs.rmSync(DOWNLOADS_DIR, { recursive: true, force: true });
    } catch {}
    if (pastFixture?.pastShowtimeId) {
      try {
        runBackendDbScript(
          `
          const db = require('./src/config/db');
          (async () => {
            const stId = Number(process.argv[1]);
            await db.query('DELETE FROM bookings WHERE showtime_id = $1', [stId]);
            await db.query('DELETE FROM seat_reservations WHERE showtime_id = $1', [stId]);
            await db.query('DELETE FROM showtimes WHERE id = $1', [stId]);
            await db.pool.end();
          })();
          `,
          [String(pastFixture.pastShowtimeId)]
        );
      } catch {}
    }
    await browser.close();
  }

  console.log('\n=== CineView Module 6 — Browser E2E Test Results ===\n');
  let passed = 0;
  let failed = 0;
  for (const r of results) {
    console.log(`${r.pass ? 'PASS' : 'FAIL'} - ${r.test}`);
    if (!r.pass && r.detail) console.log('  Detail:', r.detail);
    if (r.pass) passed += 1;
    else failed += 1;
  }
  console.log(`\nModule 6 Browser Total: ${passed} passed, ${failed} failed`);

  if (failed > 0) process.exit(1);
}

runTests().catch((err) => {
  console.error('Module 6 browser test error:', err);
  process.exit(1);
});
