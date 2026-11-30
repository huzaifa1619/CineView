# Test Report — CineView (Modules 1, 2 & 3)

## Summary

| Category | Executed | Passed | Failed | Unexecuted |
| :--- | :---: | :---: | :---: | :---: |
| Backend Automated Tests (`npm --prefix backend test`) | 43 | 43 | 0 | 0 |
| Module 1 Browser Regression (`module1.browser.test.js`) | 11 | 11 | 0 | 0 |
| Module 2 Browser Regression (`browser.test.js`) | 9 | 9 | 0 | 0 |
| Module 3 Browser Integration (`module3.browser.test.js`) | 10 | 10 | 0 | 0 |
| Frontend Production Build (`npm --prefix frontend run build`) | 1 | 1 | 0 | 0 |

---

## Backend Automated Tests (`cineview_test`) — 43/43 Passed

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

---

## Browser Integration & Regression Tests (Puppeteer / Chromium) — 30/30 Passed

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
