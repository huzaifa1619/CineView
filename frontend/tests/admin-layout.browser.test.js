import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PNG } from 'pngjs';
import puppeteer from 'puppeteer';
import { preview } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url));
const screenshots = process.argv.includes('--screenshots');
const auditDir = process.env.CINEVIEW_ADMIN_AUDIT_DIR;
const sizes = [[1280, 720], [1366, 768], [1440, 900], [1920, 1080]];
const tableCounts = { movies: 1, cinemas: 1, showtimes: 1, dashboard: 1, bookings: 1, users: 1, reports: 3 };
const admin = { id: 1, fullName: 'Amina Khan', role: 'admin' };
const customer = { id: 2, fullName: 'Muhammad Abdullah Siddiqui', email: 'muhammad.abdullah.siddiqui.customer@example.test', role: 'user' };
const description = 'After decades of silence, an unlikely group of explorers must follow a fading signal across an uncharted desert before rival factions close the only safe passage. As supplies dwindle, they discover that the maps they have trusted for years conceal a second route through the mountain. Every decision carries consequences for the families they left behind.';
const genres = [{ id: 1, name: 'Adventure', slug: 'adventure' }, { id: 2, name: 'Science Fiction', slug: 'science-fiction' }];
const movies = [
  ['Dune: Part Two — The Complete Desert Chronicles', 'dune-part-two', 'now_showing', true],
  ['Deadpool & Wolverine', 'deadpool-and-wolverine', 'now_showing', true],
  ['Avengers: Doomsday — The Final Battle for the Multiverse', 'avengers-doomsday', 'coming_soon', false],
  ['Oppenheimer', 'oppenheimer', 'inactive', false],
  ['A Quiet Place: Day One', 'a-quiet-place-day-one', 'now_showing', false],
].map(([title, image, status, isFeatured], index) => ({
  id: index + 1, title, description, status, isFeatured, durationMinutes: 166, genres,
  releaseDate: '2026-12-13',
  posterPath: index === 3 ? null : index === 4 ? '/images/movies/missing-poster-fixture.jpg' : '/images/movies/' + image + '-poster.jpg',
  backdropPath: index < 2 ? '/images/movies/' + image + '-backdrop.jpg' : null,
}));
const facilities = ['Comfortable Seating', 'Food & Beverages', 'Digital Projection', 'Surround Sound', 'Air Conditioning', 'Wheelchair Accessibility', 'Accessible Seating', 'Parking', 'Lift', 'Restrooms', '3D Screenings'];
const cinemas = [
  ['CineView Centaurus Grand Multiplex and Auditorium', 'Islamabad', 'Level 4, North Atrium, Jinnah Avenue, F-8 Markaz, Islamabad Capital Territory, Pakistan'],
  ['CineView Bahria Town Premiere Cinema', 'Rawalpindi', 'Ground Floor, Civic Centre, Phase IV, Bahria Town, Rawalpindi, Pakistan'],
  ['CineView Saddar Grand', 'Rawalpindi', 'Mall Road, Saddar, Rawalpindi'],
].map(([name, city, address], index) => ({
  id: index + 1, name, city, address, isActive: index !== 2, totalSeats: 118, hallCount: 2,
  imagePath: index === 0 ? '/layout-fixture-cinema.jpg' : null,
  phoneNumber: index === 0 ? '+92 (51) 111 123 456' : null, facilities: index === 2 ? [] : facilities,
}));
const halls = cinemas.map(({ id }) => ({ id, cinemaId: id, name: 'Hall 1 (Dolby Atmos Grand Auditorium)', supportedFormats: ['2D', 'IMAX', 'Dolby Atmos'],
  totalRows: 8, totalCols: 12, hallType: 'Standard', isActive: true }));
const seatCategory = { id: 1, slug: 'standard', name: 'Standard', colorHex: '#8d8790' };
const hallLayout = {
  hall: halls[0], hasProtectedSeats: false, categories: [seatCategory], categoryPrices: [{ categoryId: 1, name: 'Standard', price: 1000 }],
  seats: Array.from({ length: 96 }, (_, index) => ({ id: index + 1, rowLabel: 'ABCDEFGH'[Math.floor(index / 12)],
    seatNumber: index % 12 + 1, colorHex: seatCategory.colorHex, categoryName: seatCategory.name, categoryId: 1, isActive: true, isAisle: false })),
};
const showtimes = movies.map((movie, index) => {
  const cinema = cinemas[index % cinemas.length];
  return {
    id: movie.id, cinemaId: cinema.id, cinemaName: cinema.name, cinemaCity: cinema.city, hallName: halls[cinema.id - 1].name,
    movieTitle: movie.title, posterPath: movie.posterPath, durationMinutes: movie.durationMinutes,
    startTime: '2026-12-13T17:15:00Z', endTime: index === 0 ? '2026-12-13T20:01:00Z' : '2026-12-13T18:40:00Z',
    screeningFormat: index === 0 ? 'Dolby Atmos' : index === 1 ? 'IMAX' : '2D', basePrice: 1000, categoryPrices: [],
    computedStatus: ['scheduled', 'completed', 'cancelled', 'scheduled', 'running'][index],
    bookedSeats: 12, totalSeats: 118, occupancyRate: 10.2,
  };
});
const bookings = showtimes.slice(0, 3).map((screening, index) => ({
  ...screening, bookingReference: 'CV-20261213-00' + (index + 1), seats: ['A11', 'A12', 'A13'],
  customerName: customer.fullName, customerEmail: customer.email, totalAmount: 4500, ageRating: 'PG-13',
  showtimeStart: screening.startTime, createdAt: screening.startTime, bookingStatus: index === 1 ? 'cancelled' : 'confirmed', paymentStatus: 'succeeded',
}));
const editors = [
  ['movies/new', '/admin/movies', 'Add Movie', '#movie-title'],
  ['movies/1/edit', '/admin/movies', 'Edit Movie', '#movie-title'],
  ['cinemas/new', '/admin/cinemas', 'Add Cinema', '#cinema-name'],
  ['cinemas/1/edit', '/admin/cinemas', 'Edit Cinema', '#cinema-name'],
  ['cinemas/halls/new', '/admin/cinemas/halls', 'Add Hall', 'main form input'],
  ['showtimes/new', '/admin/showtimes', 'Add Showtime', 'main form select'],
  ['showtimes/1/edit', '/admin/showtimes', 'Edit Showtime', 'main form select'],
  ['bookings/' + bookings[0].bookingReference, '/admin/bookings', 'Booking details', 'main a[href^="/tickets/"]'],
];
const stats = { total_cinemas: 3, total_movies: 5, now_showing: 3, coming_soon: 1, featured_count: 2, inactive_count: 1 };
const periodTotals = {
  confirmedBookings: 2, registeredCustomers: 1, activeCustomers: 1, activeMovies: 4, nowShowingMovies: 3, comingSoonMovies: 1,
  totalCinemas: 3, activeCinemas: 2, activeHalls: 6, totalHalls: 6, totalRevenue: 9000, grossPayments: 13500,
  simulatedRefunds: 4500, totalSeats: 354, occupiedSeats: 9, availableSeats: 345,
  occupancyRate: 2.5, avgOccupancy: 2.5, bookedSeats: 9, activeBookingUsers: 1,
};
const distribution = { confirmed: 2, cancelled: 1, failedPayments: 0 };
const report = {
  kpis: periodTotals, trend: [], range: { startDate: '2026-12-07', endDate: '2026-12-13' }, statusDistribution: distribution,
  topMovies: [{ ...movies[0], bookings: 2, revenue: 9000, occupancy: 10.2 }],
  topCinemas: [{ ...cinemas[0], totalBookings: 2, revenue: 9000, avgOccupancy: 10.2 }],
  hallOccupancy: [{ ...showtimes[0], occupancy: 10.2 }],
};

function apiResponse({ pathname, searchParams }) {
  switch (pathname) {
    case '/api/auth/me': return { user: admin };
    case '/api/auth/me/preferred-cinema': return { accountId: admin.id, cinemaId: null };
    case '/api/admin/genres': return { genres };
    case '/api/admin/movies': return { movies, total: movies.length, stats };
    case '/api/admin/movies/1': return { movie: movies[0] };
    case '/api/movies/featured': return { movies: movies.filter(({ isFeatured }) => isFeatured) };
    case '/api/admin/cinemas': return { cinemas, summary: { totalLocations: 3, activeLocations: 2, totalHalls: 6, totalSeats: 354 } };
    case '/api/admin/halls': return { halls };
    case '/api/admin/halls/1/layout': return hallLayout;
    case '/api/admin/showtimes': {
      const cinemaId = searchParams.get('cinemaId');
      const filtered = showtimes.filter((row) => !cinemaId || String(row.cinemaId) === cinemaId);
      return { showtimes: filtered, total: filtered.length, stats: { totalShowtimes: 4, activeToday: 1, upcoming: 2, cancelled: 1 } };
    }
    case '/api/admin/showtimes/1': return { showtime: { ...showtimes[0], movieId: 1, hallId: 1 } };
    case '/api/admin/users': return {
      users: [admin, customer].map((user) => ({ ...user, isActive: true, totalBookings: 2, createdAt: bookings[0].createdAt })),
      total: 2, stats: { total_accounts: 2, active_accounts: 2, total_customers: 1 },
    };
    case '/api/admin/bookings': return {
      bookings, total: bookings.length, stats: { total_bookings: 3, completed_count: 2, active_reservations: 1, cancelled_count: 1, simulated_revenue: 9000 },
    };
    case '/api/admin/bookings/' + bookings[0].bookingReference: return { booking: {
      ...bookings[0], cinemaAddress: cinemas[0].address, showtimeEnd: showtimes[0].endTime,
      screeningFormat: showtimes[0].screeningFormat, payments: [],
      seats: bookings[0].seats.map((label) => ({ label, categoryName: 'Standard', seatPrice: 1000 })),
    } };
    case '/api/admin/reports': return report;
    case '/api/admin/dashboard': return {
      kpis: periodTotals, trend: [], recentBookings: bookings, upcomingShowtimes: [], bookingsByCinema: [], topMovies: [],
      bookingStatusDistribution: distribution, activeReservations: 1,
    };
    default: return null;
  }
}

async function checkLayout(page, name, width) {
  const result = await page.evaluate(() => {
    const issues = [];
    const { clientWidth, scrollWidth } = document.documentElement;
    if (scrollWidth > clientWidth + 1) issues.push(`page scroll width ${scrollWidth} > ${clientWidth}`);
    for (const region of document.querySelectorAll('.admin-table-region')) {
      const table = region.querySelector('table');
      const rect = region.getBoundingClientRect();
      const right = rect.right - 1;
      if (region.scrollWidth > region.clientWidth + 1) issues.push(`table ${table.rows[0].innerText}: ${region.scrollWidth} > ${region.clientWidth}`);
      if (right > clientWidth || rect.left < 0) issues.push('table outside viewport');
      if (getComputedStyle(region).borderTopColor !== 'rgb(51, 44, 49)') issues.push('unexpected table border');
      for (const cell of table.querySelectorAll('th, td')) {
        if (cell.scrollWidth > cell.clientWidth + 2) issues.push(`overflowing cell: ${cell.innerText}`);
        for (const action of cell.querySelectorAll('button, a')) {
          const bounds = action.getBoundingClientRect();
          if (bounds.right > Math.min(right, cell.getBoundingClientRect().right) + 1 || bounds.left < rect.left) {
            issues.push(`clipped action: ${action.getAttribute('aria-label') || action.textContent}`);
          }
        }
      }
    }
    for (const group of document.querySelectorAll('.admin-operations-filters, .admin-showtime-calendar, .admin-report-filters, [aria-label="Filter toolbar"] > div:first-child, .admin-filter-grid')) {
      if (group.closest('[aria-hidden="true"]')) continue;
      const box = group.getBoundingClientRect();
      const controls = [...group.querySelectorAll('input, select, button, a')].map((el) => [el, el.getBoundingClientRect()]);
      for (const [i, [el, bounds]] of controls.entries()) {
        const label = el.getAttribute('aria-label') || el.labels?.[0]?.querySelector('span')?.textContent || el.textContent;
        if (bounds.width < 1 || bounds.left < box.left - 1 || bounds.right > Math.min(clientWidth, box.right + 1)) issues.push(`clipped filter: ${label}`);
        if (group.matches('.admin-operations-filters') && Math.abs(bounds.height - 40) > 1) issues.push(`inconsistent filter height: ${label}`);
        for (const [, other] of controls.slice(i + 1)) {
          if (bounds.left < other.right - 1 && bounds.right > other.left + 1 && bounds.top < other.bottom - 1 && bounds.bottom > other.top + 1) issues.push(`overlapping filter: ${label}`);
        }
      }
    }
    return { issues, width: innerWidth, scale: visualViewport.scale, pixelRatio: devicePixelRatio };
  });
  assert.equal(result.width, width);
  assert.equal(result.scale, 1);
  assert.equal(result.pixelRatio, 1);
  assert.deepEqual(result.issues, [], `${name} at ${width}px: ${result.issues.join('; ')}`);
}

let server;
let browser;
try {
  server = await preview({ root, logLevel: 'silent', preview: { host: '127.0.0.1', port: 0, proxy: {} } });
  const origin = 'http://127.0.0.1:' + server.httpServer.address().port;
  const cinemaImage = await readFile(new URL('../src/assets/cinema-bg.jpg', import.meta.url));
  browser = await puppeteer.launch({ headless: process.env.CINEVIEW_HEADLESS_SHELL === '1' ? 'shell' : true, args: ['--no-sandbox'] });
  const page = await browser.newPage();
  const failures = [];
  const apiRequests = [];
  const tile = new PNG({ width: 256, height: 256 });
  for (let y = 0; y < tile.height; y += 1) {
    for (let x = 0; x < tile.width; x += 1) {
      const street = (x + 2 * y) % 53 < 4 || (x - y + 256) % 73 < 4;
      tile.data.writeUInt32BE(street ? 0xd6c8baff : 0xf1ece3ff, (y * tile.width + x) * 4);
    }
  }
  const tileBody = PNG.sync.write(tile);
  let usersState;
  let releaseUsers;
  let requestedUsers;
  page.on('pageerror', (error) => failures.push(error.message));
  page.on('console', (entry) => {
    if (entry.type() !== 'error') return;
    if (/\/images\/movies\/missing-poster-fixture\.jpg$/.test(entry.location().url)) return;
    if (usersState === 'error' && /\/api\/admin\/users\?/.test(entry.location().url)) return;
    failures.push(entry.text());
  });
  await page.setRequestInterception(true);
  page.on('request', async (request) => {
    const url = new URL(request.url());
    if (url.hostname === 'tile.openstreetmap.org') return request.respond({ contentType: 'image/png', body: tileBody });
    if (url.origin !== origin) return request.abort();
    if (url.pathname === '/layout-fixture-cinema.jpg') return request.respond({ contentType: 'image/jpeg', body: cinemaImage });
    if (url.pathname === '/images/movies/missing-poster-fixture.jpg') return request.respond({ status: 404 });
    if (!url.pathname.startsWith('/api/')) return request.continue();
    apiRequests.push(url.pathname + url.search);
    if (url.pathname === '/api/admin/users' && usersState) {
      if (usersState === 'error') {
        requestedUsers(request);
        return;
      }
      return request.respond({ status: 200, contentType: 'application/json', body: JSON.stringify({ users: [], total: 0, stats: {} }) });
    }
    const data = request.method() === 'GET' && apiResponse(url);
    if (!data) failures.push(`Unexpected request: ${request.method()} ${url.pathname}`);
    return request.respond({ status: data ? 200 : 404, contentType: 'application/json', body: JSON.stringify(data || {}) });
  });
  async function capture(name) {
    if (!auditDir) return;
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all([...document.querySelectorAll('main img')].map((img) => {
        img.loading = 'eager';
        return img.decode().catch(() => {});
      }));
    });
    await page.screenshot({ fullPage: true, path: join(auditDir, name.replace(/\//g, '-') + '.png') });
  }
  function assertNoRepeat(name) {
    assert.equal(new Set(apiRequests).size, apiRequests.length, name + ': ' + apiRequests.join(', '));
  }
  for (const [width, height] of sizes) {
    await page.setViewport({ width, height, deviceScaleFactor: 1 });
    for (const [name, expected] of Object.entries(tableCounts)) {
      apiRequests.length = 0;
      await page.goto(origin + '/admin/' + name, { waitUntil: 'networkidle0' });
      await page.waitForFunction((count) => document.querySelectorAll('.admin-data-table tbody tr').length >= count &&
        document.querySelectorAll('.admin-data-table').length === count, {}, expected);
      await checkLayout(page, name, width);
      assertNoRepeat(name);
      if (width === 1440) await capture(name);
      if (name === 'reports' && width === 1440) {
        const stable = await page.evaluate(() => new Promise((resolve) => {
          let changes = 0;
          const observer = new MutationObserver((records) => { changes += records.length; });
          observer.observe(document.querySelector('main'), { childList: true, subtree: true, attributes: true, characterData: true });
          setTimeout(() => { observer.disconnect(); resolve(changes); }, 300);
        }));
        assert.equal(stable, 0, 'Idle report should not rewrite its content');
        const requestsBefore = apiRequests.length;
        await page.locator('.admin-business-quick-filters button:nth-child(2)').click();
        await page.waitForFunction(() => [...document.querySelectorAll('main h2')].some((heading) => heading.textContent === 'Booking activity'));
        assert.equal(apiRequests.length, requestsBefore, 'Changing series should reuse loaded report data');
      }
      if (screenshots && width === 1280 && ['movies', 'cinemas', 'showtimes'].includes(name)) {
        await page.evaluate(async () => {
          await document.fonts.ready;
          await Promise.all([...document.querySelectorAll('table img')].map((img) => {
            img.loading = 'eager';
            return img.decode().catch(() => {});
          }));
        });
        await page.screenshot({ fullPage: true, path: fileURLToPath(new URL(`../../docs/screenshots/module-10-phase-b-layout-${name}.png`, import.meta.url)) });
      }
      if (name === 'movies') {
        assert.ok(await page.$eval('.admin-table-description', (item) => getComputedStyle(item).textOverflow === 'ellipsis' &&
          getComputedStyle(item).whiteSpace === 'nowrap' && item.scrollWidth > item.clientWidth && item.title === item.textContent));
        await page.waitForFunction(() => document.querySelectorAll('tbody .admin-table-thumbnail--poster svg').length === 2);
        assert.ok(await page.$$eval('tbody .admin-table-thumbnail--poster', (posters) => posters.every((poster) => {
          const { width, height } = poster.getBoundingClientRect();
          const img = poster.querySelector('img');
          return Math.abs(width / height - 2 / 3) < 0.001 && (!img || getComputedStyle(img).objectFit === 'cover');
        })));
        if (width === 1280) {
          await page.click('tbody [title="Preview details"]');
          assert.equal(await page.$eval('dialog[open] h3', (item) => item.textContent), movies[0].title);
          await page.keyboard.press('Escape');
        }
      }
      if (name === 'showtimes') {
        const selector = '.admin-operations-filters label:first-of-type select';
        const updated = page.waitForResponse((response) => new URL(response.url()).searchParams.get('cinemaId') === '2');
        await page.click(selector);
        await page.keyboard.press('Home');
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('ArrowDown');
        await page.keyboard.press('Enter');
        await updated;
        await page.waitForFunction((name) => document.querySelector('tbody')?.textContent.includes(name) &&
          document.querySelectorAll('tbody tr').length === 2, {}, cinemas[1].name);
        assert.equal(await page.$eval(selector, (select) => select.title), cinemas[1].name);
        await checkLayout(page, name + ' after cinema selection', width);
        if (width === 1280) {
          await page.click('tbody [title="View showtime"]');
          await page.waitForSelector('dialog[open][aria-label="Showtime details"]');
          await page.keyboard.press('Escape');
        }
      }
      if (['bookings', 'users'].includes(name)) {
        await page.click('[aria-controls][aria-expanded="false"] .lucide-sliders-horizontal');
        await page.waitForSelector('.admin-filter-grid select', { visible: true });
        await checkLayout(page, name + ' with filters open', width);
      }
    }
    await page.goto(origin + '/admin/cinemas/halls', { waitUntil: 'networkidle0' });
    await page.waitForSelector('[data-hall-seat="1"]');
    await page.click('[aria-label="Select row A"]');
    await page.waitForFunction(() => document.querySelector('.admin-seat-selection-count')?.textContent === '12 selected');
    assert.ok(await page.evaluate(() => {
      const seat = document.querySelector('[data-hall-seat="1"]');
      const selection = document.querySelector('.admin-seat-grid-scroll');
      return document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1 &&
        selection.scrollWidth <= selection.clientWidth + 1 &&
        getComputedStyle(seat).backgroundColor === getComputedStyle(document.querySelector('[data-hall-seat="13"]')).backgroundColor &&
        getComputedStyle(seat).boxShadow !== getComputedStyle(document.querySelector('[data-hall-seat="13"]')).boxShadow;
    }), `Hall workspace at ${width}px`);
    if (width === 1440) await capture('halls');
    for (const [route, parent, title, ready] of editors) {
      apiRequests.length = 0;
      await page.goto(origin + '/admin/' + route, { waitUntil: 'networkidle0' });
      await page.waitForSelector(ready);
      await checkLayout(page, route, width);
      assert.equal(await page.$eval('[aria-label="Breadcrumb"] [aria-current="page"]', (crumb) => crumb.textContent), title);
      assert.equal(await page.$eval('[aria-label="Breadcrumb"] a:last-of-type', (link) => link.getAttribute('href')), parent);
      const back = await page.$$eval('main a', (links) => links.find((link) => /^Back(?: to bookings)?$/.test(link.textContent.trim()))?.getAttribute('href'));
      assert.equal(back, parent);
      assertNoRepeat(route);
      if (width === 1440) await capture(route);
    }
    console.log(`PASS ${width} × ${height}: nine tables, hall workspace and eight dedicated pages, breadcrumbs, Back links and single initial API requests`);
  }

  await page.setViewport({ width: 390, height: 844, deviceScaleFactor: 1 });
  for (const name of ['movies', 'cinemas', 'showtimes']) {
    await page.goto(origin + '/admin/' + name, { waitUntil: 'networkidle0' });
    const region = '.admin-table-region';
    await page.waitForSelector(region);
    await page.keyboard.press('Tab');
    await page.focus(region);
    const initial = await page.$eval(region, (element) => ({
      tableScrolls: element.scrollWidth > element.clientWidth,
      pageOverflows: document.documentElement.scrollWidth > document.documentElement.clientWidth,
      focus: element.matches(':focus-visible') && getComputedStyle(element).outlineColor === 'rgb(255, 120, 135)',
    }));
    const outside = initial.pageOverflows ? await page.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      scrollX,
      elements: [...document.querySelectorAll('.admin-shell *')]
        .filter((element) => !element.closest('.admin-table-region, .admin-showtime-days, .sr-only') && element.getBoundingClientRect().right + scrollX > innerWidth + 1)
        .slice(0, 8).map((element) => [element.tagName, element.getAttribute('class'), element.getBoundingClientRect().right + scrollX]),
    })) : null;
    assert.deepEqual(initial, { tableScrolls: true, pageOverflows: false, focus: true }, name + ' ' + JSON.stringify(outside));
    await page.keyboard.press('ArrowRight');
    await page.waitForFunction((selector) => document.querySelector(selector).scrollLeft > 0, {}, region);
  }
  usersState = 'error';
  const delayed = new Promise((resolve) => { requestedUsers = resolve; });
  await page.goto(origin + '/admin/users', { waitUntil: 'domcontentloaded' });
  releaseUsers = await delayed;
  await page.waitForFunction(() => document.querySelector('main [role="status"]')?.textContent.includes('Loading'));
  await releaseUsers.respond({ status: 503, contentType: 'application/json', body: '{"message":"Users temporarily unavailable."}' });
  await page.waitForFunction(() => document.querySelector('main [role="alert"]')?.textContent.includes('Users temporarily unavailable.'));
  usersState = 'empty';
  await page.locator('main [role="alert"] button').click();
  await page.waitForFunction(() => /no .*match/i.test(document.querySelector('main')?.textContent));
  assert.deepEqual(failures, []);
  console.log('PASS 390 × 844: keyboard table scrolling and visible focus. Loading, error, retry and empty states verified.');
  console.log('PASS reports remain stable when idle and chart switches reuse the loaded report.');
} finally {
  await browser?.close();
  if (server) await new Promise((resolve) => server.httpServer.close(resolve));
}
