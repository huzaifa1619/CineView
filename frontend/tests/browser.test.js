/**
 * CineView Module 1 — Browser Integration Test Script
 * Uses Puppeteer (bundled Chromium) to test auth flows, redirects, session persistence,
 * mobile layout, and capture screenshots in docs/screenshots/.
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
        // Browser logs a resource error when /api/auth/me returns 401 for unauthenticated guests
        if (!text.includes('401 (Unauthorized)')) {
          consoleErrors.push(text);
        }
      }
    });

    // 1. Homepage loads without authentication
    await page.goto(BASE, { waitUntil: 'networkidle0', timeout: 15000 });
    await sleep(400);
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '01_homepage.png'), fullPage: false });
    const homeTitle = await page.title();
    const hasBookNow = await page.evaluate(() =>
      [...document.querySelectorAll('button, a')].some((e) => e.textContent.includes('Book Now'))
    );
    results.push({ test: 'Homepage loads without auth', pass: homeTitle.includes('CineView') && hasBookNow });

    // 2. Login page renders
    await page.goto(`${BASE}/login`, { waitUntil: 'networkidle0' });
    await sleep(400);
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '02_login.png'), fullPage: false });
    const hasEmailInput = await page.$('input[type="email"]').then((el) => !!el);
    const hasPasswordInput = await page.$('input[type="password"]').then((el) => !!el);
    results.push({ test: 'Login page renders email & password fields', pass: hasEmailInput && hasPasswordInput });

    // 3. Signup page renders
    await page.goto(`${BASE}/signup`, { waitUntil: 'networkidle0' });
    await sleep(400);
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '03_signup.png'), fullPage: false });
    const pwFields = await page.$$('input[type="password"]');
    results.push({ test: 'Signup page renders all fields', pass: pwFields.length === 2 });

    // 4. Guest clicking Book Now redirects to /login?redirect=%2Fbooking
    await page.goto(BASE, { waitUntil: 'networkidle0' });
    const bookNowBtn = await page.evaluateHandle(() =>
      [...document.querySelectorAll('button')].find((e) => e.textContent.includes('Book Now'))
    );
    await bookNowBtn.asElement().click();
    await sleep(600);
    results.push({
      test: 'Book Now redirects guest to /login?redirect=%2Fbooking',
      pass: page.url().includes('/login?redirect=%2Fbooking'),
    });

    // 5. Registration succeeds and redirects to /booking
    const testEmail = `browser_test_${Date.now()}@example.com`;
    await page.goto(`${BASE}/signup?redirect=%2Fbooking`, { waitUntil: 'networkidle0' });
    await page.type('input[type="text"]', 'Browser Tester');
    await page.type('input[type="email"]', testEmail);
    const signupPws = await page.$$('input[type="password"]');
    await signupPws[0].type('TestPass123!');
    await signupPws[1].type('TestPass123!');
    const createBtn = await page.evaluateHandle(() =>
      [...document.querySelectorAll('button')].find((e) => e.textContent.includes('Create Account'))
    );
    await createBtn.asElement().click();
    await sleep(1500);
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '05_after_signup.png'), fullPage: false });
    results.push({ test: 'Signup redirects to /booking', pass: page.url().includes('/booking') });

    // 6. Browser refresh preserves authentication
    await page.goto(BASE, { waitUntil: 'networkidle0' });
    await page.reload({ waitUntil: 'networkidle0' });
    await sleep(400);
    const hasUserAfterRefresh = await page.evaluate(() => document.body.textContent.includes('Browser Tester'));
    results.push({ test: 'Browser refresh preserves authentication', pass: hasUserAfterRefresh });

    // 7. Logout clears session and shows guest navbar
    const logoutBtn = await page.evaluateHandle(() =>
      [...document.querySelectorAll('button')].find((e) => e.textContent.includes('Logout'))
    );
    await logoutBtn.asElement().click();
    await sleep(800);
    const isGuestNavbar = await page.evaluate(() =>
      [...document.querySelectorAll('a')].some((e) => e.textContent.trim() === 'Sign Up')
    );
    results.push({ test: 'Logout clears session and restores guest navbar', pass: isGuestNavbar });

    // 8. Login restores intended destination /booking
    await page.goto(`${BASE}/login?redirect=%2Fbooking`, { waitUntil: 'networkidle0' });
    await page.type('input[type="email"]', testEmail);
    await page.type('input[type="password"]', 'TestPass123!');
    const loginBtn = await page.evaluateHandle(() =>
      [...document.querySelectorAll('button')].find((e) => e.textContent.trim() === 'Login')
    );
    await loginBtn.asElement().click();
    await sleep(1500);
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '07_booking_demo.png'), fullPage: false });
    const bookingText = await page.evaluate(() => document.body.textContent.includes('Protected Route Demo'));
    results.push({ test: 'Login restores intended destination /booking', pass: page.url().includes('/booking') && bookingText });

    // 9. External redirect rejected (stays on localhost)
    const logoutBtn2 = await page.evaluateHandle(() =>
      [...document.querySelectorAll('button')].find((e) => e.textContent.includes('Logout'))
    );
    await logoutBtn2.asElement().click();
    await sleep(800);
    await page.goto(`${BASE}/login?redirect=https://evil.example.com`, { waitUntil: 'networkidle0' });
    await page.type('input[type="email"]', testEmail);
    await page.type('input[type="password"]', 'TestPass123!');
    const loginBtn2 = await page.evaluateHandle(() =>
      [...document.querySelectorAll('button')].find((e) => e.textContent.trim() === 'Login')
    );
    await loginBtn2.asElement().click();
    await sleep(1200);
    results.push({ test: 'External redirect rejected (stays on localhost)', pass: page.url().startsWith(BASE) });

    // 10. Mobile 375px layout check
    await page.setViewport({ width: 375, height: 812 });
    await page.goto(BASE, { waitUntil: 'networkidle0' });
    await sleep(400);
    await page.screenshot({ path: path.join(SCREENSHOTS_DIR, '10_mobile.png'), fullPage: false });
    const noHorizontalOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth <= window.innerWidth
    );
    results.push({ test: 'Mobile 375px layout has no horizontal overflow', pass: noHorizontalOverflow });

    // 11. No unexpected console/page errors
    results.push({
      test: 'No unexpected browser console or page errors',
      pass: consoleErrors.length === 0 && pageErrors.length === 0,
      detail: [...consoleErrors, ...pageErrors],
    });
  } finally {
    await browser.close();
  }

  console.log('\n=== CineView Module 1 — Browser Test Results ===\n');
  let passed = 0;
  let failed = 0;
  for (const r of results) {
    console.log(`${r.pass ? 'PASS' : 'FAIL'} - ${r.test}`);
    if (!r.pass && r.detail) console.log('  Detail:', r.detail);
    if (r.pass) passed++;
    else failed++;
  }
  console.log(`\nTotal: ${passed} passed, ${failed} failed`);
  console.log(`Screenshots: ${SCREENSHOTS_DIR}`);

  if (failed > 0) process.exit(1);
}

runTests().catch((err) => {
  console.error('Browser test script error:', err.message);
  process.exit(1);
});
