# Test Report — CineView Module 1

## Summary

| Category | Executed | Passed | Failed | Unexecuted |
| :--- | :---: | :---: | :---: | :---: |
| Backend Automated Tests (`npm --prefix backend test`) | 21 | 21 | 0 | 0 |
| Browser Integration Tests (`node frontend/tests/run-browser-e2e.js`) | 11 | 11 | 0 | 0 |
| Frontend Production Build (`npm --prefix frontend run build`) | 1 | 1 | 0 | 0 |

---

## Backend Automated Tests (`cineview_test`) — 21/21 Passed

1. `GET /api/health` returns `200` with `database: connected`
2. `POST /api/auth/register` — valid registration creates user and sets `HttpOnly` cookie
3. `POST /api/auth/register` — password is `bcrypt`-hashed in PostgreSQL (`$2b$`)
4. `POST /api/auth/register` — duplicate email rejected (`409`)
5. `POST /api/auth/register` — invalid email rejected (`400`)
6. `POST /api/auth/register` — short password rejected (`400`)
7. `POST /api/auth/register` — mismatched confirm password rejected (`400`)
8. `POST /api/auth/register` — oversized password (`>72` bytes) rejected (`400`)
9. `POST /api/auth/register` — client cannot self-assign `admin` role
10. `POST /api/auth/login` — valid credentials return `200` and set cookie
11. `POST /api/auth/login` — wrong password returns `401` (generic message)
12. `POST /api/auth/login` — unknown email returns `401` (generic message)
13. `GET /api/auth/me` — valid cookie returns user without `password_hash`
14. `GET /api/auth/me` — without cookie returns `401`
15. `GET /api/auth/me` — invalid JWT returns `401`
16. `POST /api/auth/logout` — clears `cineview_token` cookie
17. `GET /api/admin/verify` — `user` role rejected (`403`)
18. `GET /api/admin/verify` — unauthenticated request rejected (`401`)
19. `POST /api/auth/login` — missing `X-Requested-With` header rejected (`403`)
20. `POST /api/auth/login` — invalid `Origin` header rejected (`403`)
21. `POST /api/auth/login` — exceeding 10 login requests triggers `429 Too Many Requests`

---

## Browser Integration Tests (Puppeteer / Chromium) — 11/11 Passed

1. Homepage loads without authentication (`01_homepage.png`)
2. Login page renders email & password fields (`02_login.png`)
3. Signup page renders all fields (`03_signup.png`)
4. Guest clicking **Book Now** redirects to `/login?redirect=%2Fbooking`
5. Valid registration succeeds and redirects to `/booking` (`05_after_signup.png`)
6. Browser refresh preserves authentication (`HttpOnly` cookie session)
7. Logout clears session and restores guest navbar
8. Login restores intended destination `/booking` (`07_booking_demo.png`)
9. External redirect (`https://evil.example.com`) rejected (stays on `localhost`)
10. Mobile `375px` layout has no horizontal overflow (`10_mobile.png`)
11. No unexpected browser console or page errors

---

## Bugs Discovered & Fixed

1. **Missing Favicon (`404` Console Error):** `frontend/index.html` lacked a `<link rel="icon">`, causing a `404` resource error in Chromium. Fixed by adding an inline SVG CineView favicon.
2. **Unfinished Navbar Links:** `/movies` and `/theaters` links in `Navbar`, `HomePage`, `LoginPage`, and `SignupPage` led to 404. Hidden for Module 1 and replaced with working `Home` and `Book Now` links, plus added `Logout` to `HomePage` navbar.
3. **Vite IPv6 Bind in E2E Runner:** `run-browser-e2e.js` polled `127.0.0.1:5173` while Vite bound to `localhost` (`::1`). Fixed by polling `http://localhost:5173`.

---

## Known Limitations

- Stateless JWT tokens cannot be revoked server-side before their 1-day expiry; logout clears the client `HttpOnly` cookie.
- Forgot Password flow is out of scope for Module 1.
