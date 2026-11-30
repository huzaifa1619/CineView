# Project Progress — CineView

## Current Status: Module 2 Complete (Pending Approval)

**Last Updated:** 2026-12-01

---

## Completed Modules

### Module 1 — Project Foundation and Authentication
- Node.js 22, Express.js, PostgreSQL 19 (`cineview` & `cineview_test`), React 18 + Vite 6 + Tailwind CSS 4.
- JWT + `HttpOnly` `SameSite=Lax` cookie auth, `bcrypt` hashing (with 72-byte limit), CSRF protection, login rate limiting, RBAC, and safe redirect handling.
- Login, Signup, and Protected Booking Demo pages.

### Module 2 — Cinematic Homepage & Movie Catalogue
- **Database:** Added `002_create_movies_and_genres.sql` (`movies`, `genres`, `movie_genres`) and idempotent seed script `backend/src/scripts/seedMovies.js` (8 genres, 14 movies including 4 featured).
- **Backend APIs:** Added public endpoints `GET /api/movies`, `GET /api/movies/featured`, `GET /api/movies/:id`, and `GET /api/genres` with parameterized SQL queries, search (`q`), `genre`, and `status` filtering, and input validation.
- **Frontend:**
  - `Navbar` with `Home` and `Movies` links, inline search bar, guest `Login`/`Sign Up`, and authenticated user profile dropdown + `Logout`.
  - `HeroCarousel` with 7-second auto-advance, pause on hover/focus, prev/next controls, indicators, `Book Tickets`, and `Watch Trailer`.
  - `Now Showing` and `Coming Soon` sections with distinct card treatments, authentic local posters/backdrops, 2-line wrapping titles, and `fallback-poster.svg`.
  - `Find Movies` glassmorphism filter panel (title search, genre pills, availability filter, `Clear filters`), plus dedicated `/movies` catalogue page.
  - `TrailerModal` with YouTube embed + graceful unavailable-trailer state.
  - `BookingDemoPage` preserves and displays selected `?movieId=` after authentication.

---

## Known Limitations

- Stateless JWT tokens cannot be revoked before expiry (1-day expiry mitigates this); revocation list planned in Module 6.
- Trailer playback relies on YouTube embeds for `now_showing` movies (offline environments show the external link or unavailable fallback).
- Movie catalogue uses demonstration data; showtimes, seats, and payments will be implemented in Modules 3–5.

---

## Upcoming: Module 3

- Movie Details page and Showtimes schedule (`cinemas`, `cinema_halls`, `showtimes`).
