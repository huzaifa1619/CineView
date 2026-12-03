# Project Progress — CineView

## Module 8 — Functionally Complete and User-Approved

**Last updated** 2026-12-03

---

## Completed Modules

### Module 1 — Project Foundation and Authentication
- Node.js 22, Express.js, PostgreSQL 19 (`cineview` & `cineview_test`), React 18 + Vite 6 + Tailwind CSS 4.
- JWT + `HttpOnly` `SameSite=Lax` cookie auth, `bcrypt` hashing (with 72-byte limit), CSRF protection, login rate limiting, RBAC, and safe redirect handling.
- Login, Signup, and Protected Booking Demo pages.

### Module 2 — Cinematic Homepage & Movie Catalogue
- **Database:** Added `002_create_movies_and_genres.sql` (`movies`, `genres`, `movie_genres`) and idempotent seed script `backend/src/scripts/seedMovies.js` (8 genres, 14 movies including 4 featured).
- **Backend APIs:** Public endpoints `GET /api/movies`, `GET /api/movies/featured`, `GET /api/movies/:id`, and `GET /api/genres` with parameterized SQL queries, search (`q`), `genre`, and `status` filtering, and input validation.
- **Frontend:** `Navbar`, `HeroCarousel`, `Now Showing`, `Coming Soon`, `FindMoviesPanel`, `/movies` catalogue page, and `TrailerModal`.

### Module 3 — Movie Details & Showtimes
- **Database:**
  - `003_extend_movies_metadata.sql`: Extended `movies` with `director`, `cast_members`, and `language`.
  - `004_create_cinemas_halls_showtimes.sql`: Created `cinemas`, `cinema_halls`, and `showtimes` with `btree_gist` exclusion constraint (`excl_showtimes_no_hall_overlap`) preventing overlapping active showtimes in the same hall.
  - Added idempotent `backend/src/scripts/seedShowtimes.js` (5 cinemas across Islamabad & Rawalpindi, 11 halls, 7-day schedules for `now_showing` movies only, with `--refresh` flag that preserves bookings and users).
- **Backend APIs:**
  - `GET /api/locations` — active cinema cities (`Islamabad`, `Rawalpindi`).
  - `GET /api/cinemas?city=...` — active cinemas filtered by city.
  - `GET /api/showtimes?movieId=...&cinemaId=...&date=YYYY-MM-DD` — future active showtimes in `Asia/Karachi` time, excluding expired/inactive/coming-soon entries.
  - `GET /api/showtimes/:id` — server-side authoritative showtime, movie, cinema, hall, and PKR ticket price (`400`/`404`/`410` validation).
- **Frontend:**
  - `MovieDetailsPage` (`/movies/:id`) with breadcrumb, cinematic backdrop, poster, metadata (`Director`, `Cast`, `Language`, `Release Date`, `Age Rating`), genres, `TrailerModal`, and Coming Soon booking restriction.
  - `ShowtimeBookingPanel` with 4-step flow (Location -> Cinema -> 7-day PKT Date -> Showtime) and dependent selection resets.

### Module 4 — Interactive Seat Selection & Reservation System
- **Module 3 Pricing Loophole Fixed:** Removed PKR ticket prices from showtime cards and pre-seat selection summaries in `ShowtimeBookingPanel.jsx`. Ticket prices now depend on the chosen seat category.
- **Database:**
  - `005_create_seat_selection.sql`: Added `seat_categories`, `hall_seats`, `showtime_seat_prices`, `seat_reservations` (5-minute `expires_at` server TTL), and `reservation_seats` with `UNIQUE (showtime_id, seat_id)` to prevent double-booking at the database level.
  - Added idempotent `backend/src/scripts/seedSeats.js` seeding 3 categories (`Standard` PKR 1,000, `Premium` PKR 1,500, `VIP` PKR 2,000), `1,062` seats across 11 halls, and category pricing for all 308 showtimes.
- **Backend APIs:**
  - `GET /api/showtimes/:id/seats` — DB-driven seat layout, category prices, and live availability (`available`, `booked`, `locked`, `mine`) + active reservation metadata.
  - `POST /api/reservations` — Atomic transaction with PostgreSQL `SELECT ... FOR UPDATE` row-level locking, 5-minute server-side expiry, max 6 seats limit, and server-computed prices.
  - `GET /api/reservations/:id` — Authoritative reservation summary (owner-only `403`).
  - `PATCH /api/reservations/:id/seats/add` and `DELETE /api/reservations/:id/seats/:seatId` — Add/remove seats within active hold (auto-cancels if 0 seats remain).
  - `DELETE /api/reservations/:id` — Cancel hold and release seats immediately.
- **Frontend:**
  - `SeatSelectionPage` (`/booking?showtimeId=...`), `SeatMap` (semi-3D cushioned SVG cinema chairs with armrests, curved silver-white illuminated `SCREEN`, centered symmetrical aisles with floor markers, and hover category/price pill), `SeatLegend` (horizontal legend below the auditorium), `BookingSummaryPanel` (sticky on desktop with single countdown), `ReservationCountdown`, and `CheckoutPage` (`/checkout?reservationId=...`).
  - 5-second availability polling, visibility-change refresh, page-refresh persistence, and a three-step booking progress indicator. Module 8 Phase A activates the existing 3D entry point.

### Module 5 — Checkout, Simulated Payment & Booking Confirmation System (Complete — Approved)
- **Database:**
  - `006_create_bookings_and_payments.sql`: Created `bookings` (`booking_reference` `CV-XXXXXX`, `UNIQUE (reservation_id)`), `booking_seats` (`UNIQUE (showtime_id, seat_id)`), and `payments` (`UNIQUE (user_id, idempotency_key)`, partial unique index on `reservation_id` where `payment_status = 'succeeded'`). Sensitive card/wallet credentials are never persisted.
- **Backend APIs:**
  - `GET /api/checkout/:showtimeId` — retrieves authenticated user's active reservation summary for a showtime with server-calculated mixed-category totals (no convenience fees).
  - `POST /api/payments/simulate` — deterministic simulated gateway (`card`, `jazzcash`, `easypaisa`) with idempotency key protection, `SELECT ... FOR UPDATE` reservation & seat locking, `410` expiry rejection, `402` declined-payment handling (preserves active reservation), and atomic booking confirmation.
  - `GET /api/bookings/:bookingReference` — owner-only (`403`) confirmed booking retrieval for refresh-persistent confirmation pages.
- **Frontend:**
  - `CheckoutPage.jsx` (`/checkout` and `/checkout/:showtimeId`) with continuous server-driven `ReservationCountdown` (never resets across navigation, method switching, refresh, or failed payments), expandable `Test Payment Credentials` helper, real-time validation, and `1.2s` processing feedback.
  - `BookingConfirmationPage.jsx` (`/booking-confirmation/:bookingReference`) with dynamic poster/genres/showtime/seat breakdown, copyable `CV-XXXXXX` booking reference, payment status/method/transaction reference, and `Book Another Movie` / `Back to Home` navigation.

### Module 6 — Digital Tickets, QR Verification & Booking History (Complete — Approved)
- **Database:**
  - `007_add_ticket_tokens.sql`: Added `ticket_token VARCHAR(64) NOT NULL` with unique index `idx_bookings_ticket_token` to `bookings`, securely backfilling any existing confirmed bookings.
- **Backend APIs:**
  - `GET /api/bookings` — authenticated user's booking history classified into `Upcoming`, `Past`, and `All Bookings` using `showtimes.start_time + movies.duration_minutes`, with dynamic counts and nearest/most-recent sorting.
  - `GET /api/bookings/:bookingReference/ticket` — owner-only (`403`) digital ticket payload with `qrcode`-generated DataURL encoding `${PUBLIC_APP_URL}/verify-ticket/${ticketToken}`.
  - `GET /api/bookings/:bookingReference/ticket/pdf` — owner-only (`403`) genuine landscape PDF pass (`CineView-CV-XXXXXX.pdf`) generated via `pdfkit` with embedded movie poster, perforated stub, and identical verification QR code.
  - `GET /api/tickets/verify/:token` — public, read-only, rate-limited (`verifyTicketLimiter`) verification returning `valid`, `expired`, `unavailable`, or `400`/`404` invalid without exposing customer PII or payment details.
- **Frontend:**
  - Three-part floating glass navbar (`Navbar.jsx`) with independent CineView logo, center navigation pill (`Home`, `Movies`, `My Bookings`), right search + initials profile pill, .
  - Contained rounded homepage hero banner (`HeroCarousel.jsx`, `20px` radius, `3.5%` horizontal margins aligned with `Now Showing` and `Coming Soon`, localized text gradients, and styled plain-text movie titles).
  - `MyBookingsPage.jsx` (`/my-bookings`), `DigitalTicketPage.jsx` (`/tickets/:bookingReference`, with `Download Ticket (PDF)`, `Share Ticket`, and `My Bookings`), `VerifyTicketPage.jsx` (`/verify-ticket/:token`, public), and `BookingConfirmationPage.jsx` integration (`View Ticket`, `Download Ticket`, `My Bookings`).

---

### Module 7 — Administrator portal and analytics

| Phase | Implementation |
| --- | --- |
| A | Protected routes, login redirects, shared admin layout and customer-site return |
| B | Scheduling, booking and reservation integrity, historical pricing, artwork safeguards and activation rules |
| C | Dashboard, movie management, cinema and hall management, seat editor and shared design |
| D | Showtimes, bookings and tickets, users, reports and CSV exports |
| E | Role-aware profile entry, sticky navbar logo, dialog and mobile refinements, occupancy formatting and regression coverage |

The final refinement adds customer cancellation with full simulated refunds, immediate ticket invalidation, and released seats that another customer can book. Admin cash reporting separates payment dates from refund dates. Movies, Showtimes, Bookings, and Users now share a compact toolbar with draft advanced filters and an explicit Apply Filters action.

The admin portal exposes all seven sections. Customer catalogue, seat availability and schedules use the same database records as admin tools. Migrations 008–010 are applied to `cineview` and `cineview_test`. The development backup was validated by restoring it to a separate PostgreSQL instance before migration 010. The user approved Module 7 and all subsequent refinements after manual testing on 2026-12-03. See the [Test Report](TEST_REPORT.md).

## Known Limitations

- Stateless JWT tokens expire after one day. Inactive accounts are rejected on protected requests.
- Staff check-in and admission marking remain deferred. Historical occupancy uses current hall capacity.
- Cinema schedules and movie listings are demonstration data.

---

## Module 8 — Phase A: User-approved

- **View in 3D** opens the showtime’s procedural auditorium with a limited orbit and zoom overview. Development mode also exposes a fixed POV for each real seat.
- The existing 2D seat map retains selection, availability polling, reservation expiry, and checkout. The preview needs WebGL 2 and can be closed if unavailable. No migration was required.
- A read-only check validated all 11 development hall configurations, with 1,040 exact chair IDs and camera anchors and 20 explicit aisle cells. Screenshots and regression details are in the [Test Report](TEST_REPORT.md). Implementation and handoff details are in the [Phase A progress log](docs/MODULE_8_PHASE_A_PROGRESS.md).

## Module 8 — Phase B: User-approved

- The full-viewport preview renders category-specific auditorium seating, acoustic panels, stepped aisles, lighting, and the current movie’s backdrop on a curved screen.
- Seat identifiers and seated camera anchors still come from the configured hall. The preview preserves the 2D booking and hold flow.
- Verification and screenshot links are in the [Phase B progress log](docs/MODULE_8_PHASE_B_PROGRESS.md) and [Test Report](TEST_REPORT.md).

## Module 8 — Phase C: User-approved

- Customers can preview any active seat, look around the auditorium with mouse or touch, and reset their gaze to the screen. The seat picker shows real labels, categories, prices, and which seats are already held.
- Previewing preserves the 2D reservation and displays its countdown and expiry. The transitions respect reduced-motion settings.
- Verification and screenshots are in the [Phase C progress log](docs/MODULE_8_PHASE_C_PROGRESS.md) and [Test Report](TEST_REPORT.md).

## Module 8 — Phase D: User-approved

- The auditorium can preview, select and release seats using the existing live seat map and the same reservation and expiry.
- The booking panel shows current availability, prices, the hold and checkout. See the [Phase D progress log](docs/MODULE_8_PHASE_D_PROGRESS.md).

## Module 8 — Phase E: User-approved

- Refined direct chair picking, drag suppression and touch handling. The seat picker and the shared booking flow remain available.
- The preview reuses static scene elements during hover and caps mobile render density. See the [Phase E handoff](docs/MODULE_8_PHASE_E_PROGRESS.md) for verification and remaining review.
- The user approved all five phases after manual testing on 2026-12-03. Comprehensive final regression testing, physical-device performance testing, and GPU profiling remain pending.
