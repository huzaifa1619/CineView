/**
 * CineView Module 1 — Browser Regression Test Suite (11 Checks)
 * Verifies auth pages, guest booking redirect, signup, login, refresh persistence,
 * logout, external redirect rejection, mobile layout, and zero console errors.
 */

import puppeteer from 'puppeteer';
import { BASE, testEmail as fixtureEmail } from './browserEnv.js';


async function sleep(ms) {
  return new Promise((r) => setTimeout(r, ms));
}

async function logoutViaDropdown(page) {
  const profileBtn = await page.evaluateHandle(() =>
    [...document.querySelectorAll('button')].find((e) => e.getAttribute('aria-haspopup') === 'menu')
  );
  if (profileBtn.asElement()) {
    await profileBtn.asElement().click();
    await sleep(200);
    const logoutBtn = await page.evaluateHandle(() =>
      [...document.querySelectorAll('button[role="menuitem"]')].find((e) => e.textContent.includes('Sign Out'))
    );
    if (logoutBtn.asElement()) {
      await logoutBtn.asElement().click();
      await sleep(700);
    }
  }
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

    // 1. Homepage loads without auth
    await page.goto(BASE, { waitUntil: 'networkidle0', timeout: 15000 });
    const homeTitle = await page.title();
    const hasBookBtn = await page.evaluate(() =>
      [...document.querySelectorAll('button')].some((e) => e.textContent.includes('Book'))
    );
    results.push({ test: 'M1-01 Homepage loads without auth', pass: homeTitle.includes('CineView') && hasBookBtn });

    // 2. Login page renders email & password fields
    await page.goto(`${BASE}/login`, { waitUntil: 'networkidle0' });
    await page.waitForSelector('form input[type="email"]', { visible: true });
    const hasEmail = await page.$('input[type="email"]').then((el) => !!el);
    const hasPw = await page.$('input[type="password"]').then((el) => !!el);
    results.push({ test: 'M1-02 Login page renders email & password fields', pass: hasEmail && hasPw });

    // 3. Signup page renders all fields
    await page.goto(`${BASE}/signup`, { waitUntil: 'networkidle0' });
    await page.waitForSelector('form input[type="text"]', { visible: true });
    const pwFields = await page.$$('input[type="password"]');
    results.push({ test: 'M1-03 Signup page renders all fields', pass: pwFields.length === 2 });

    // 4. Guest accessing /booking redirects to /login?redirect=%2Fbooking
    await page.goto(`${BASE}/booking`, { waitUntil: 'networkidle0' });
    await sleep(400);
    results.push({
      test: 'M1-04 Guest booking redirects to /login?redirect=...',
      pass: page.url().includes('/login?redirect=%2Fbooking'),
    });

    // 5. Signup redirects to intended /booking destination
    const testEmail = fixtureEmail(`browser_m1_${Date.now()}`);
    await page.goto(`${BASE}/signup?redirect=%2Fbooking`, { waitUntil: 'networkidle0' });
    await page.waitForSelector('form input[type="text"]', { visible: true });
    await page.type('input[type="text"]', 'Module1 Tester');
    await page.type('input[type="email"]', testEmail);
    const signupPws = await page.$$('input[type="password"]');
    await signupPws[0].type('TestPass123!');
    await signupPws[1].type('TestPass123!');
    const createBtn = await page.evaluateHandle(() =>
      [...document.querySelectorAll('button')].find((e) => e.textContent.includes('Create Account'))
    );
    await createBtn.asElement().click();
    await sleep(1500);
    results.push({ test: 'M1-05 Signup redirects to /booking', pass: page.url().includes('/booking') });

    // 6. Browser refresh preserves authentication
    await page.goto(BASE, { waitUntil: 'networkidle0' });
    await page.reload({ waitUntil: 'networkidle0' });
    await sleep(400);
    const hasUser = await page.evaluate(() => document.body.textContent.includes('Module1 Tester'));
    results.push({ test: 'M1-06 Browser refresh preserves authentication', pass: hasUser });

    // 7. Logout clears session and restores guest navbar
    await logoutViaDropdown(page);
    const isGuest = await page.evaluate(() =>
      [...document.querySelectorAll('a')].some((e) => e.textContent.trim() === 'Sign Up')
    );
    results.push({ test: 'M1-07 Logout clears session and restores guest navbar', pass: isGuest });

    // 8. Login restores intended destination /booking
    await page.goto(`${BASE}/login?redirect=%2Fbooking`, { waitUntil: 'networkidle0' });
    await page.waitForSelector('form input[type="email"]', { visible: true });
    await page.type('input[type="email"]', testEmail);
    await page.type('input[type="password"]', 'TestPass123!');
    const loginBtn = await page.evaluateHandle(() =>
      [...document.querySelectorAll('button')].find((e) => e.textContent.trim() === 'Login')
    );
    await loginBtn.asElement().click();
    await sleep(1500);
    const onBooking = await page.evaluate(
      () =>
        document.body.textContent.includes('Select Seats') ||
        document.body.textContent.includes('Showtime Unavailable')
    );
    results.push({ test: 'M1-08 Login restores intended destination /booking', pass: page.url().includes('/booking') && onBooking });

    // 9. External redirect rejected (stays on localhost)
    await page.goto(BASE, { waitUntil: 'networkidle0' });
    await logoutViaDropdown(page);
    await page.goto(`${BASE}/login?redirect=https://evil.example.com`, { waitUntil: 'networkidle0' });
    await page.waitForSelector('form input[type="email"]', { visible: true });
    await page.type('input[type="email"]', testEmail);
    await page.type('input[type="password"]', 'TestPass123!');
    const loginBtn2 = await page.evaluateHandle(() =>
      [...document.querySelectorAll('button')].find((e) => e.textContent.trim() === 'Login')
    );
    await loginBtn2.asElement().click();
    await sleep(1200);
    results.push({ test: 'M1-09 External redirect rejected (stays on localhost)', pass: page.url().startsWith(BASE) });

    // 10. Mobile 375px layout has no horizontal overflow
    await page.setViewport({ width: 375, height: 812 });
    await page.goto(BASE, { waitUntil: 'networkidle0' });
    const noOverflow = await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth);
    results.push({ test: 'M1-10 Mobile 375px layout has no horizontal overflow', pass: noOverflow });

    // 11. No unexpected console or page errors
    results.push({
      test: 'M1-11 No unexpected browser console or page errors',
      pass: consoleErrors.length === 0 && pageErrors.length === 0,
      detail: [...consoleErrors, ...pageErrors],
    });
  } finally {
    await browser.close();
  }

  console.log('\n=== CineView Module 1 — Browser Regression Results ===\n');
  let passed = 0;
  let failed = 0;
  for (const r of results) {
    console.log(`${r.pass ? 'PASS' : 'FAIL'} - ${r.test}`);
    if (!r.pass && r.detail) console.log('  Detail:', r.detail);
    if (r.pass) passed++;
    else failed++;
  }
  console.log(`\nModule 1 Browser Total: ${passed} passed, ${failed} failed`);
  if (failed > 0) process.exit(1);
}

runTests().catch((err) => {
  console.error('Module 1 browser test error:', err.message);
  process.exit(1);
});
