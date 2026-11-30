# Project Progress — CineView

## Current Status: Module 3 Complete (Approved)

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
  - `BookingDemoPage` (`/booking?showtimeId=...`) fetching and displaying authoritative showtime details and PKR price from the backend after authentication.

---

## Known Limitations

- Stateless JWT tokens cannot be revoked before expiry (1-day expiry mitigates this); revocation list planned in Module 6.
- Interactive seat map, seat locking, and simulated payments are deferred to Modules 4 and 5 (`/booking` currently displays the protected seat-selection placeholder).
- Cinema schedules and movie listings are demonstration data; Admin CRUD management is planned for Module 7.

---

## Upcoming: Module 4

- Interactive Seat Selection (`seats` table with 3D coordinates, seat grid UI, and server-side seat availability checks).
