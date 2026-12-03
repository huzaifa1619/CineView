# Test Report — CineView (Modules 1–7)

## Module 7 acceptance — 2026-12-03

The user approved Module 7 and its refinements after manual testing. Module 8 remains pending.

| Release check | Result |
| --- | --- |
| Backend regression on `cineview_test` | 77 passed, 0 failed, 0 skipped |
| Customer Chromium regression | 68 passed, 0 failed |
| Administrator Chromium regression | 17 workflow groups passed, 0 failed |
| Dedicated trailer Chromium regression | 2 mocked workflow groups passed |
| Frontend production build | Passed |
| Git staged diff and object integrity | Passed |

The trailer regression checks loading, restricted and invalid URL fallbacks, retry, and dismissal. The approved screenshots preserve earlier live YouTube playback and the owner-restricted fallback. The release regression used the mocked player for repeatability.

### Ticket cancellation and admin filter refinement

Migration 010 is applied to `cineview_test` and `cineview`. Before applying it to development, a PostgreSQL backup was restored to a separate instance and compared against all 17 source tables. Verification after migration confirmed the cancellation and refund fields, partial occupied-seat index, and payment and refund event view. The existing records and uploaded artwork matched their pre-migration fingerprints.

The full backend run passed **77 tests** with zero failures or skips. The cancellation regression checked the inclusive two-hour cutoff to microsecond precision, late and completed bookings, guest and cross-account access, concurrent cancellation, refund amount, preservation of seat and payment snapshots, seat availability and rebooking, invalid digital ticket and PDF requests, public QR cancellation, admin history and occupancy, and dashboard, report and CSV amounts when the charge and refund fall on different Pakistan calendar dates.

The production frontend build and `git diff --check` passed. All **68 customer Chromium checks** across Modules 1–6 and **17 administrator Chromium workflow groups** passed. Both runners removed their temporary fixtures. Browser runs use the real test API and temporary accounts and screenings. The homepage and movie-details modal checks use an isolated YouTube player fixture because the Chromium test environment experienced connection resets from YouTube. Those checks cover CineView's modal controls.

The administrator run verified cancellation from My Bookings, the confirmation option in Booking Details, public QR invalidation, and the updated admin booking dialog. It also verified staged filters, applied counts, search, sort, dependent halls, pagination, filtered exports, empty results, and desktop, tablet and mobile layouts. The `--refinement-screenshots` option produced 12 Chromium captures named `refinement-*.png` in `docs/screenshots/`.

## Module 7 Phase E regression before subsequent refinements

The application was exercised locally using PostgreSQL, Express, the Vite production preview, and Chromium. Before any mutation suite, the active PostgreSQL connection was checked for `cineview_test` on loopback. The browser runners start their own local API and preview servers and isolate uploads, downloads and generated test artifacts. They remove their fixtures on completion.

- Backend suite: **70 passed, 0 failed, 0 skipped**. Phase E added assertions to the existing report and ticket tests. The single-hall fixture checks both the hall and overall occupancy against the database-derived rate. Public ticket verification and seat payloads have explicit checks on the permitted fields.
- Migration 008 was present on both databases. Its columns, hall category pricing table and three indexes were present. The unique booking seat constraint and the active showtime overlap exclusion constraint were present.
- Production frontend build: **passed**.

| Browser scope | Passed | Failed | Skipped |
| --- | ---: | ---: | ---: |
| Module 1, authentication | 11 | 0 | 0 |
| Module 2, homepage and catalogue | 9 | 0 | 0 |
| Module 3, movie details and showtimes | 10 | 0 | 0 |
| Module 4, seats and reservations | 11 | 0 | 0 |
| Module 5, checkout and simulated payment | 13 | 0 | 0 |
| Module 6, bookings, PDF and QR | 14 | 0 | 0 |
| **Modules 1–6 total** | **68** | **0** | **0** |
| Module 7, Phase C replay | 11 groups | 0 | 0 |
| Module 7, Phase D workflow replay | 8 groups | 0 | 0 |
| Module 7, Phase E refinements | 5 groups | 0 | 0 |
| **Module 7 total** | **24 groups** | **0** | **0** |

The first customer run found that a Module 6 assertion expected the previous scrolled mobile backdrop. The updated check verifies the glass logo matches the adjacent control pill while the fixed header remains transparent. The Module 6 PDF verification uses the suite's temporary download folder and preserves the documentation sample.

Initial admin replays exposed stale row targets during filter changes, a browser-specific alignment keyword, and screenshot scrolling before the CSV action. The runner now waits for the filtered data, checks rendered card geometry, and captures the reports screenshot after checking the download.

The Phase C replay used the original browser harness with the navigation expectation updated for all seven sections and screenshot capture disabled. It exercised Dashboard, Movies, Cinemas, Halls and Seating workflows against real application data. The persistent administrator runner covers the Phase D workflow groups and Phase E role entry, sticky logo, modal, email, report and responsive checks.

The admin runner checked all seven sections at 390, 820 and 1600 px and found no unexpected console errors or uncaught page errors. The user dialog and showtime form were exercised on mobile. Screenshot inspection used the isolated browser fixtures. Deployment and other browsers were outside this local regression.

Read-only fingerprints checked 12 application tables on `cineview` before and after testing. Migration 008 and both integrity constraints remained intact. The backend movie tests re-upsert the seeded catalogue in `cineview_test`. The authentication suite now removes its registration and role-test accounts using their exact addresses. The two accounts left by earlier Phase E runs were removed by verified test-fixture ID in `cineview_test`.

The summaries below retain the earlier Modules 1–6 evidence. Their detailed lists reflect the original runs.

## Summary

| Category | Executed | Passed | Failed | Unexecuted |
| :--- | :---: | :---: | :---: | :---: |
| Backend Automated Tests (`npm --prefix backend test`) | 57 | 57 | 0 | 0 |
| Module 1 Browser Regression (`module1.browser.test.js`) | 11 | 11 | 0 | 0 |
| Module 2 Browser Regression (`browser.test.js`) | 9 | 9 | 0 | 0 |
| Module 3 Browser Integration (`module3.browser.test.js`) | 10 | 10 | 0 | 0 |
| Module 4 Browser Integration (`module4.browser.test.js`) | 11 | 11 | 0 | 0 |
| Module 5 Browser & Cross-Account E2E (`module5.browser.test.js`) | 13 | 13 | 0 | 0 |
| Module 6 Browser E2E & QR/PDF (`module6.browser.test.js`) | 14 | 14 | 0 | 0 |
| Frontend Production Build (`npm --prefix frontend run build`) | 1 | 1 | 0 | 0 |

---

## Backend Automated Tests (`cineview_test`) — 57/57 Passed

- **Module 1 Regression (21/21 Passed):** Health check, registration, bcrypt hash, duplicate/invalid/short/mismatched/>72-byte password rejections, role escalation prevention, login, generic 401s, `/api/auth/me`, logout cookie clearing, RBAC 401/403, CSRF (`X-Requested-With` & invalid `Origin` 403), and login rate limiting (429).
- **Module 2 Movie & Genre APIs (11/11 Passed):** Idempotent `seedMovies`, `GET /api/movies`, `GET /api/movies/featured`, title search, genre filter, status filter, invalid status `400`, `GET /api/movies/:id`, invalid/unknown movie IDs (`400`/`404`), and `GET /api/genres`.
- **Module 3 Movie Details & Showtimes APIs (11/11 Passed):**
  1. `seedShowtimes` is idempotent and creates no showtimes for Coming Soon movies
  2. `GET /api/movies/:id` includes `director`, `cast`, and `language`
  3. `GET /api/movies/:id` rejects invalid (`400`) and nonexistent (`404`) IDs
  4. `GET /api/locations` returns `Islamabad` and `Rawalpindi`
  5. `GET /api/cinemas` filters by city case-insensitively
  6. `GET /api/showtimes` returns valid future showtimes for movie, cinema, and date
  7. `GET /api/showtimes` rejects invalid `movieId`, `cinemaId`, and malformed dates (`400`)
  8. `GET /api/showtimes` returns `comingSoon: true` and empty list for Coming Soon movies
  9. `GET /api/showtimes` excludes expired (`410` on detail) and inactive (`404` on detail) showtimes
  10. `GET /api/showtimes/:id` returns authoritative server-side PKR ticket price and rejects invalid/unknown IDs
  11. PostgreSQL `excl_showtimes_no_hall_overlap` constraint rejects overlapping showtimes in the same hall (`23P01`)
- **Module 4 Seat Selection & Reservation APIs (6/6 Passed):**
  1. Unauthenticated requests to `/api/showtimes/:id/seats` and `/api/reservations` return `401`
  2. `GET /api/showtimes/:id/seats` returns DB-driven seat layout and category prices (`Standard`, `Premium`, `VIP`)
  3. `POST /api/reservations` creates 5-minute server-side hold with server-computed prices (ignores client price manipulation), prevents double-booking (`409`), enforces owner-only access (`403`), and releases seats on `DELETE`
  4. Expired reservations automatically release seats for other users
  5. Max 6 seats limit enforced on reservation creation and seat addition (`400`)
  6. Nonexistent showtime returns `404`
- **Module 5 Checkout, Simulated Payment & Booking Confirmation APIs (5/5 Passed):**
  1. Unauthenticated requests to `/api/checkout/:showtimeId`, `/api/payments/simulate`, and `/api/bookings/:ref` return `401`
  2. Card validation rejects unsupported/invalid cards (`400`); declined card (`4000000000000002`) returns `402`, logs failed payment without sensitive fields, and preserves active reservation
  3. Successful card (`4242424242424242`) creates 1 confirmed booking (`CV-XXXXXX`), ignores tampered client totals, enforces idempotency on retries (`200`), keeps seats permanently `booked` after reservation expiry (`409` on conflict), and enforces owner-only booking retrieval (`403`)
  4. JazzCash (`03000000002` decline -> `03000000001` retry success) and Easypaisa (`03000000001` success) work deterministically with `123456` verification code
  5. Expired reservation rejects payment (`410`) and releases seats; concurrent `Promise.all` payment submissions create exactly 1 booking
- **Module 6 Digital Tickets, QR Verification, PDF & Booking History APIs (2 suites, covering all checks):**
  1. Booking history returns only the authenticated user's bookings with accurate `upcoming`/`past`/`all` counts; digital ticket retrieval returns persistent cryptographic `ticket_token`, QR DataURL, and rejects unauthorized (`403`), invalid (`400`), or missing (`404`) references; public QR verification returns `valid`/`expired` without PII and rejects malformed/unknown tokens; PDF download returns valid `%PDF-` binary for owner and `403` for non-owners
  2. Failed payment attempts cannot produce bookings or tickets

---

## Browser Integration & Regression Tests (Puppeteer / Chromium) — 68/68 Passed

- **Module 1 Browser Regression (11/11 Passed):** Homepage load, Login/Signup form fields, guest `/booking` redirect to `/login?redirect=%2Fbooking`, signup redirect, refresh persistence, logout, login redirect restoration, external redirect rejection, mobile `375px` overflow check, and zero console/page errors.
- **Module 2 Browser Regression (9/9 Passed):** Homepage sections & local image loading, carousel controls, trailer modal, Find Movies search & clear filters, `/movies` catalogue & empty state, `Book Tickets` flow through auth redirect, profile dropdown & logout, mobile `375px` layout, and zero console/page errors.
- **Module 3 Browser Integration (10/10 Passed):**
  1. Homepage `Book Tickets` navigates to `/movies/:id` and renders details without excluded sections (`01_movie_details_m3.png`)
  2. `Watch Trailer` opens trailer modal and close button dismisses it
  3. Location selection (`Islamabad` / `Rawalpindi`), dependent resets, and 7-day date selector work
  4. `Continue to Seats` stays disabled until a showtime is selected (`02_selected_showtime_m3.png`)
  5. Guest clicking `Continue to Seats` redirects to `/login?redirect=%2Fbooking%3FshowtimeId%3D...`
  6. Auth restores `/booking?showtimeId=...` with server-side movie, cinema, hall, date, time, and PKR price (`04_booking_placeholder_m3.png`)
  7. Authenticated user clicking `Continue to Seats` navigates directly to `/booking?showtimeId=...`
  8. Coming Soon movie details renders info and prevents ticket booking (`03_coming_soon_m3.png`)
  9. Mobile `375px` Movie Details layout has no horizontal overflow (`05_mobile_m3.png`)
  10. Zero unexpected browser console or page errors
- **Module 4 Browser Integration (11/11 Passed):**
  1. Showtime cards do not display PKR prices before seat selection (`08_updated_showtimes_m4.png`)
  2. Seat selection page loads with DB seat map, category legend, and Booking Summary (`01_seat_selection_m4.png`)
  3. Clicking available seats selects them and locks them on the server (`02_seats_selected_m4.png`, `03_seat_legend_m4.png`)
  4. Clicking a selected seat deselects it and updates the reservation
  5. Booking Summary updates with selected seats and PKR total (`04_booking_summary_m4.png`)
  6. `Continue to Payment` stays disabled at 0 seats and enables after selection
  7. Server-driven 5-minute countdown appears and ticks down
  8. Page refresh preserves active seat reservation and timer (`06_refreshed_seat_selection_m4.png`)
  9. Checkout page displays authoritative reservation summary (`05_checkout_m4.png`)
  10. Mobile `375px` seat selection layout has no horizontal overflow (`07_mobile_seat_selection_m4.png`)
  11. Zero unexpected browser console or page errors
- **Module 5 Browser & Cross-Account E2E (`module5.browser.test.js`) (12/12 Passed):**
  1. Timer continues seamlessly from Seat Selection to Checkout without resetting (`M5-01`)
  2. Checkout renders Card, JazzCash, and Easypaisa tabs with zero convenience fees (`01_checkout_card_m5.png`)
  3. Switching payment methods preserves the countdown (`02_checkout_jazzcash_m5.png`, `03_checkout_easypaisa_m5.png`)
  4. Declined payment shows error banner, preserves reservation, and continues countdown (`04_payment_failed_m5.png`)
  5. Successful payment redirects to `/booking-confirmation/CV-XXXXXX` without QR/Calendar placeholders (`05_booking_confirmation_m5.png`)
  6. Copy booking reference button displays `"Booking reference copied!"`
  7. Refreshing Booking Confirmation preserves booking reference from backend
  8. Unauthorized user (Account B) cannot access Account A's booking confirmation
  9. Cross-account synchronization: Account B saw seats `locked` before payment and `booked` after Account A's payment (`06_cross_account_booked_sync_m5.png`)
  10. Expired/unavailable checkout renders clean error & recovery state (`07_checkout_expired_m5.png`)
  11. Mobile `375px` Booking Confirmation layout has no horizontal overflow (`08_mobile_checkout_m5.png`)
  12. Zero unexpected browser console or page errors
- **Module 6 Browser E2E & QR/PDF Verification (`module6.browser.test.js`) (12/12 Passed):**
  1. Booking Confirmation integrates `View Ticket`, `Download Ticket`, and `My Bookings` (`09_updated_booking_confirmation_m6.png`)
  2. Digital Ticket renders dynamic details and decodable QR verification URL (`04_digital_ticket_m6.png`)
  3. Refreshing Digital Ticket preserves ticket without errors
  4. Download Ticket generates valid `%PDF-` file (`CineView-CV-XXXXXX.pdf`) (`05_downloadable_pdf_ticket_m6.png`)
  5. Public QR verification shows `Valid Ticket` without customer PII (`06_ticket_verification_valid_m6.png`)
  6. Nonexistent QR token renders `Invalid Ticket` (`07_ticket_verification_invalid_m6.png`)
  7. Past screening QR token renders `Expired Ticket` (`08_ticket_verification_expired_m6.png`)
  8. `My Bookings` accessible via profile dropdown with accurate `Upcoming`/`Past`/`All Bookings` counts (`01_my_bookings_upcoming_m6.png`, `02_my_bookings_past_m6.png`)
  9. Empty state renders cleanly with `Browse Movies` CTA (`03_my_bookings_empty_m6.png`)
  10. Cross-account access to another user's ticket is rejected (`403`)
  11. Mobile `375px` Digital Ticket layout has no horizontal overflow (`10_mobile_ticket_m6.png`)
  12. Zero unexpected browser console or page errors
