# Project Progress — CineView

## Current Status: Module 4 Complete (Approved)

**Last Updated:** 2026-12-01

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
  - 5-second availability polling + visibility-change refresh, page-refresh persistence, 3-step booking progress indicator, and clearly labeled `3D Seat View (Coming Soon)` placeholder.

---

## Known Limitations

- Stateless JWT tokens cannot be revoked before expiry (1-day expiry mitigates this); revocation list planned in Module 6.
- Payment processing and e-ticket generation are deferred to Module 5 (`/checkout` displays the authoritative reservation summary with a Module 5 payment placeholder button).
- Cinema schedules and movie listings are demonstration data; Admin CRUD management is planned for Module 7.

---

## Upcoming: Module 5

- Ticket Booking Confirmation & Simulated Payment Processing (`/checkout` payment flow, `bookings`, `booking_seats`, `payments`).
