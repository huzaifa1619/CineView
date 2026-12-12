import assert from 'node:assert/strict';
import { PerspectiveCamera, Vector3 } from 'three';
import { OVERVIEW_FOV, overviewCamera } from '../src/components/auditorium/auditoriumLayout.js';

const dialog = 'dialog[open]';
const panel = `${dialog} [aria-label="Auditorium booking"]`;
const buttons = `${dialog} button`;
const countSelector = `${panel} [data-selected-count]`;
const currentSeat = `${panel} [data-current-preview]`;

function projectChair(layout, chair, { width, height }) {
  const camera = new PerspectiveCamera(OVERVIEW_FOV, width / height, 0.045, 100);
  const pose = overviewCamera(layout.room, width / height);
  camera.position.set(...pose.position);
  camera.lookAt(...pose.target);
  camera.updateMatrixWorld();
  const [x, y, z] = chair.position;
  const point = new Vector3(x, y + 0.91, z + 0.29).project(camera);
  return { x: Math.round(width * (point.x + 1) / 2), y: Math.round(height * (1 - point.y) / 2) };
}

async function holdState(page, screening) {
  return page.evaluate(async (id) => {
    const response = await fetch(`/api/showtimes/${id}/seats`);
    if (!response.ok) throw new Error(`Seat API returned ${response.status}`);
    const data = await response.json();
    return { reservation: data.activeReservation, held: data.seats.filter((seat) => seat.status === 'mine').map(({ id, price }) => ({ id, price })) };
  }, screening.id);
}

export async function runAuditoriumBookingChecks({ page, mobile, competitor, screening, layout, origin, booking, openPreview,
  clickText, waitView, chooseSeat, photo, frameHash, checkInteractions, expiryScreening, shortenHold }) {
  const chair = (label) => [...layout.seatsById.values()].find((seat) => `${seat.rowLabel}${seat.seatNumber}` === label);
  const count = (value) => page.waitForSelector(`${countSelector}[data-selected-count="${value}"]`);
  const close = () => page.click(`${dialog} button[aria-label="Close preview"]`);
  const overview = async (tab) => {
    await tab.click(`${dialog} button[aria-label="Auditorium overview"]`);
    await waitView(tab, 'overview');
  };
  console.log('Checking 2D hold handoff and 3D deselection.');
  await page.bringToFront();
  await booking(page, origin, screening);
  await page.click('button[aria-label^="Seat A1 "]');
  await page.waitForSelector('button[aria-label="Remove seat A1"]');
  await openPreview(page);
  await page.waitForSelector(`${currentSeat}[data-current-preview="A1"]`);
  await count(1);
  await clickText(page, buttons, 'Deselect Seat');
  await count(0);
  const firstCanvas = await page.$('dialog canvas');
  await close();
  assert.equal(await firstCanvas.evaluate((canvas) => canvas.isConnected), false);
  await firstCanvas.dispose();
  await page.waitForSelector('button[aria-label^="Seat A1 "][aria-label$="available"]');
  assert.equal((await holdState(page, screening)).reservation, null);

  await openPreview(page);
  await waitView(page, 'overview');
  if (checkInteractions) {
    const target = projectChair(layout, chair('A7'), page.viewport());
    await page.waitForSelector(`${dialog} [data-screen-artwork="true"]`);
    await page.mouse.move(target.x, target.y);
    await page.waitForSelector(`${panel} [data-hovered-seat="A7"]`);
    await page.mouse.down();
    await page.mouse.move(target.x + 44, target.y + 15, { steps: 4 });
    await page.mouse.up();
    await waitView(page, 'overview');
    await clickText(page, buttons, 'Reset view');
    await page.mouse.move(target.x + 2, target.y);
    await page.mouse.move(target.x, target.y);
    await page.waitForSelector(`${panel} [data-hovered-seat="A7"]`);
    await page.waitForSelector(`${panel} [data-seat-availability="available"]`);
    await photo(page, '01-interactive-chair');
    await page.mouse.click(target.x, target.y);
    await page.waitForSelector(`${currentSeat}[data-current-preview="A7"]`);
    await waitView(page, 'seat');
  } else {
    await chooseSeat(page, 'A7');
  }
  assert.equal((await holdState(page, screening)).reservation, null);
  await clickText(page, buttons, 'Select Seat');
  await count(1);
  const first = (await holdState(page, screening)).reservation;
  assert.deepEqual(first.seatIds, [chair('A7').id]);
  await photo(page, '02-selected-seat-pov');

  await chooseSeat(page, 'J7');
  await clickText(page, buttons, 'Select Seat');
  await count(2);
  const multi = await holdState(page, screening);
  assert.deepEqual(multi.reservation.seatIds, [chair('A7').id, chair('J7').id]);
  assert.equal(multi.reservation.expiresAt, first.expiresAt);
  assert.notEqual(multi.held[0].price, multi.held[1].price);
  assert.equal(await page.$eval(`${panel} [data-booking-total]`, (node) => Number(node.dataset.bookingTotal)),
    multi.held.reduce((sum, seat) => sum + seat.price, 0));
  await photo(page, '03-multiple-seats');
  await close();
  await page.waitForSelector('button[aria-label="Remove seat A7"]');
  await page.waitForSelector('button[aria-label="Remove seat J7"]');
  await page.click('button[aria-label="Remove seat J7"]');
  await page.waitForSelector('button[aria-label^="Seat J7 "][aria-label$="available"]');
  await openPreview(page);
  await page.waitForSelector(`${currentSeat}[data-current-preview="A7"]`);
  await count(1);
  assert.equal((await holdState(page, screening)).reservation.expiresAt, first.expiresAt);
  console.log('PASS explicit 3D selection and deselection synchronize both ways with 2D. The original expiry and Standard/VIP pricing match.');

  for (const [index, label] of ['A1', 'A2', 'A3', 'A5', 'A6'].entries()) {
    await chooseSeat(page, label);
    await clickText(page, buttons, 'Select Seat');
    await count(index + 2);
  }
  await chooseSeat(page, 'A8');
  await clickText(page, buttons, 'Select Seat');
  await page.waitForFunction(() => document.querySelector('dialog .capsule-toast')?.textContent.includes('maximum of 6 seats'));
  assert.equal((await holdState(page, screening)).held.length, 6);
  await page.click(`${panel} button[aria-label="Release seat A1"]`);
  await count(5);

  await chooseSeat(page, 'A8');
  await page.waitForSelector(`${panel} [data-seat-availability="available"]`);
  await page.setRequestInterception(true);
  const concurrentClaim = async (request) => {
    if (request.method() !== 'PATCH' || !request.url().endsWith('/seats/add')) return request.continue();
    try {
      const status = await competitor.evaluate(async ({ showtimeId, seatId }) => (await fetch('/api/reservations', {
        method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify({ showtimeId, seatIds: [seatId] }),
      })).status, { showtimeId: screening.id, seatId: chair('A8').id });
      assert.equal(status, 201);
      await request.continue();
    } catch (error) {
      await request.abort();
      return error;
    }
  };
  let claimError;
  const listener = async (request) => {
    const error = await concurrentClaim(request);
    if (error) claimError = error;
  };
  page.on('request', listener);
  const conflict = page.waitForResponse((response) => response.url().endsWith('/seats/add') && response.status() === 409);
  try {
    await clickText(page, buttons, 'Select Seat');
    await conflict;
  } finally {
    page.off('request', listener);
    await page.setRequestInterception(false);
  }
  if (claimError) throw claimError;
  await page.waitForSelector(`${panel} [data-seat-availability="locked"]`);
  assert.equal(await page.$$eval(`${panel} button`, (nodes) => nodes.some((button) => button.textContent.trim() === 'Select Seat')), false);
  assert.match(await page.$eval('dialog .capsule-toast[data-tone="warning"]', (node) => node.textContent), /already reserved/i);
  assert.equal((await holdState(page, screening)).reservation.expiresAt, first.expiresAt);
  await photo(page, '04-unavailable-seat');
  console.log('PASS the six-seat limit and a real 409 from a competing seat claim. The locked seat still opens in POV.');

  if (checkInteractions) {
    await mobile.bringToFront();
    await mobile.setViewport({ width: 412, height: 850, isMobile: true, hasTouch: true });
    await mobile.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
    await booking(mobile, origin, screening);
    await openPreview(mobile);
    await mobile.waitForSelector(`${currentSeat}[data-current-preview="A7"]`);
    await overview(mobile);
    const mobileSeat = projectChair(layout, chair('E7'), mobile.viewport());
    await mobile.touchscreen.tap(mobileSeat.x, mobileSeat.y);
    await mobile.waitForSelector(`${currentSeat}[data-current-preview="E7"]`);
    await waitView(mobile, 'seat');
    const select = await mobile.waitForFunction((selector) => [...document.querySelectorAll(selector)]
      .find((button) => !button.disabled && button.textContent.trim() === 'Select Seat'), {}, buttons);
    const rect = await select.asElement().boundingBox();
    await mobile.touchscreen.tap(rect.x + rect.width / 2, rect.y + rect.height / 2);
    await select.dispose();
    await mobile.waitForSelector(`${countSelector}[data-selected-count="6"]`);
    const facingScreen = await frameHash(mobile);
    const drag = await mobile.touchscreen.touchStart(160, 360);
    await drag.move(232, 392);
    await drag.end();
    assert.notEqual(await frameHash(mobile), facingScreen);
    assert.equal(await mobile.evaluate(() => scrollY), 0);
    await clickText(mobile, buttons, 'Reset view');
    assert.equal(await frameHash(mobile), facingScreen);
    await clickText(mobile, buttons, 'Booking summary');
    await mobile.waitForSelector(`${panel} [aria-label="Seats in your hold"]`, { visible: true });
    console.log('PASS direct chair hover and click, orbit drag suppression, mobile tap, seated touch look and reset.');
    await photo(mobile, '05-mobile-booking');
  } else {
    await chooseSeat(page, 'E7');
    await clickText(page, buttons, 'Select Seat');
  }
  await count(6);
  assert.equal((await holdState(page, screening)).reservation.expiresAt, first.expiresAt);
  await mobile.close();
  await page.bringToFront();
  const current = await holdState(page, screening);
  const updated = page.waitForNavigation();
  await clickText(page, buttons, 'Continue to Checkout');
  // The router navigates client-side, and the existing payment form loads the verified hold.
  await updated;
  assert.equal(new URL(page.url()).searchParams.get('reservationId'), String(first.id));
  await page.waitForSelector('button[type="submit"]');
  await photo(page, '06-checkout-from-3d');
  await clickText(page, 'button', 'Test Payment Credentials');
  await clickText(page, 'button', 'Use Successful Test Payment');
  await page.click('button[type="submit"]');
  await page.waitForSelector('[data-testid="booking-reference"]');
  assert.match(new URL(page.url()).pathname, /booking-confirmation\/CV-/);
  assert.equal(current.held.length, 6);
  assert.ok((await page.$eval('main', (node) => node.innerText)).includes('Booking Confirmed!'));
  const reference = await page.$eval('[data-testid="booking-reference"]', (node) => node.textContent.trim());
  await page.click('a[href^="/tickets/"]');
  await page.waitForSelector('[data-testid="ticket-booking-reference"]');
  assert.equal(await page.$eval('[data-testid="ticket-booking-reference"]', (node) => node.textContent.trim()), reference);
  assert.ok(await page.$('[data-testid="ticket-qr-image"]'));
  const ticket = await page.evaluate(async (ref) => (await (await fetch(`/api/bookings/${ref}/ticket`)).json()).ticket, reference);
  assert.deepEqual(ticket.seats.map(({ seatId, price }) => ({ id: seatId, price })), current.held);
  assert.equal(ticket.totalAmount, current.held.reduce((sum, seat) => sum + seat.price, 0));
  await booking(page, origin, screening);
  await openPreview(page);
  await chooseSeat(page, 'A7');
  await page.waitForSelector(`${panel} [data-seat-availability="booked"]`);
  assert.equal(await page.$$eval(`${panel} button`, (nodes) => nodes.some((button) => button.textContent.trim() === 'Select Seat')), false);
  console.log('PASS the same hold checks out and generates a paid booking and QR ticket with the original seat IDs and prices. Booked chairs remain previewable.');

  await booking(page, origin, expiryScreening);
  await openPreview(page);
  await chooseSeat(page, 'A1');
  await clickText(page, buttons, 'Select Seat');
  await count(1);
  const short = (await holdState(page, expiryScreening)).reservation;
  await shortenHold(short.id);
  const shortened = (await holdState(page, expiryScreening)).reservation;
  await booking(page, origin, expiryScreening);
  await openPreview(page);
  await waitView(page, 'seat');
  await page.waitForFunction((selector) => /seat hold has expired/i.test(document.querySelector(selector)?.textContent ?? ''),
    { timeout: 32000 }, `${panel} [role="status"]`);
  assert.ok(await page.evaluate((deadline) => Date.now() >= Date.parse(deadline), shortened.expiresAt));
  await count(0);
  assert.equal(await page.$$eval(`${panel} button`, (nodes) => nodes.find((button) =>
    button.textContent.trim() === 'Continue to Checkout').disabled), true);
  await page.waitForFunction(async (id) => !(await (await fetch(`/api/showtimes/${id}/seats`)).json()).activeReservation,
    { polling: 300 }, expiryScreening.id);
  assert.deepEqual(await holdState(page, expiryScreening), { reservation: null, held: [] });
  console.log('PASS server hold expiry releases the 3D-selected seat and disables checkout while the auditorium remains open.');
}
