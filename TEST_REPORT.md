# Test Report — CineView (Modules 1 & 2)

## Summary

| Category | Executed | Passed | Failed | Unexecuted |
| :--- | :---: | :---: | :---: | :---: |
| Backend Automated Tests (`npm --prefix backend test`) | 32 | 32 | 0 | 0 |
| Module 1 Browser Regression (`module1.browser.test.js`) | 11 | 11 | 0 | 0 |
| Module 2 Browser Integration (`browser.test.js`) | 9 | 9 | 0 | 0 |
| Frontend Production Build (`npm --prefix frontend run build`) | 1 | 1 | 0 | 0 |

---

## Backend Automated Tests (`cineview_test`) — 32/32 Passed

- **Module 1 Regression (21/21 Passed):** Health check, registration, bcrypt hash, duplicate/invalid/short/mismatched/>72-byte password rejections, role escalation prevention, login, generic 401s, `/api/auth/me`, logout cookie clearing, RBAC 401/403, CSRF (`X-Requested-With` & invalid `Origin` 403), and login rate limiting (429).
- **Module 2 Movie & Genre APIs (11/11 Passed):**
  1. `seedMovies` is idempotent (re-running creates no duplicate rows)
  2. `GET /api/movies` returns seeded movies without authentication
  3. `GET /api/movies/featured` returns 4 featured movies in `featured_order`
  4. `GET /api/movies?q=dune` filters by title
  5. `GET /api/movies?genre=sci-fi` filters by genre slug
  6. `GET /api/movies?status=coming_soon` returns only upcoming movies
  7. `GET /api/movies?status=invalid` returns `400`
  8. `GET /api/movies/:id` returns movie details with genres
  9. `GET /api/movies/abc` returns `400` for invalid ID
  10. `GET /api/movies/999999` returns `404` for unknown ID
  11. `GET /api/genres` returns active genres

---

## Browser Integration & Regression Tests (Puppeteer / Chromium) — 20/20 Passed

### Module 1 Browser Regression (11/11 Passed)
1. Homepage loads without auth
2. Login page renders email & password fields
3. Signup page renders all fields
4. Guest booking redirects to `/login?redirect=%2Fbooking...`
5. Signup redirects to `/booking`
6. Browser refresh preserves authentication
7. Logout clears session and restores guest navbar
8. Login restores intended destination `/booking`
9. External redirect rejected (stays on `localhost`)
10. Mobile `375px` layout has no horizontal overflow
11. Zero unexpected browser console or page errors

### Module 2 Browser Integration (9/9 Passed)
1. Homepage renders Featured Carousel, Now Showing, Coming Soon, and Find Movies with all authentic local images loaded (`01_homepage_m2.png`)
2. Featured carousel next control switches active movie
3. `Watch Trailer` opens trailer modal and close button dismisses it
4. `Find Movies` search (`Dune`) and `Clear filters` work (`02_search_filter_m2.png`)
5. `/movies` catalogue page and empty-result state work (`03_catalogue_m2.png`)
6. Guest clicking `Book Tickets` preserves `?movieId=` through signup redirect to `/booking?movieId=...`
7. User profile dropdown and `Logout` work
8. Mobile `375px` layout has no horizontal overflow (`04_mobile_m2.png`)
9. Zero unexpected browser console or page errors
