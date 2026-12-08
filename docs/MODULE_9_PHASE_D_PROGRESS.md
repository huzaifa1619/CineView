# Module 9 Phase D — Cinema-specific movies and booking

**Implemented. Awaiting manual approval.**

The cinema page now shows the existing movie cards below the venue information and map. `GET /api/cinemas/:id/movies` returns one card per now-showing movie with a future, active screening in an active hall at that cinema. It sorts by first screening and returns its Pakistan calendar date. Invalid cinema IDs return 400, and missing or inactive cinemas return 404. The section handles loading, retryable errors and empty schedules.

Booking from a card opens the existing movie details showtime picker with the cinema selected and locked. It opens on the first available screening date in Asia/Karachi. If that date is outside the default week, the existing seven-day strip starts on that date. The guest login redirect retains the exact selected showtime and continues through the existing booking flow.

The heart sets, replaces or removes the preferred cinema. It stores only the cinema ID in `localStorage`. Nearby Cinemas shows a Preferred badge and keeps distance order. A successful refresh of the full active cinema list or a 404 from the preferred venue’s page clears a stale ID. Browser geolocation stays in memory.

## Phase D files

- Backend routing and query in `backend/src/routes/cinemaRoutes.js`, `backend/src/controllers/cinemaController.js` and `backend/src/services/movieService.js`.
- Cinema page, cards and booking handoff in `frontend/src/pages/CinemaDetailsPage.jsx`, `frontend/src/components/CinemaNowShowing.jsx`, `frontend/src/components/MovieCard.jsx`, `frontend/src/pages/MovieDetailsPage.jsx`, `frontend/src/components/ShowtimeBookingPanel.jsx`, `frontend/src/services/showtimeService.js` and `frontend/src/utils/formatters.js`.
- Preferred cinema in `frontend/src/hooks/usePreferredCinema.js`, `frontend/src/pages/CinemaDetailsPage.jsx` and `frontend/src/components/NearbyCinemas.jsx`.
- Verification in `frontend/tests/cinema-booking.browser.test.js`, this report and the three screenshots below.

Phase D requires no dependencies or migrations. The test wrote fixtures only to local `cineview_test` and removed its temporary account, cinemas, halls, showtimes and booking records during cleanup.

## Verification

- Desktop Chromium used the production bundle and a real local API. It verified film deduplication, exclusion of past and inactive screenings and alternate-venue showtimes, invalid and inactive cinema responses, the Pakistan date across UTC midnight beyond the first week, and cinema preselection. A controlled 503 verified the loading, error and retry states before the real API returned an empty result. Preferred cinema persistence, replacement, removal, inactive-ID cleanup and distance ordering passed.
- The browser followed a guest booking through login, a seat reservation in 2D, the retained selection in the 3D auditorium, checkout with the built-in simulated payment, and the digital ticket with QR code. Map tiles and browser location were controlled fixtures.
- `npm.cmd --prefix frontend run build` passed. Vite reported a chunk-size warning for the main and auditorium bundles. `git diff --check` passed.
- To rerun, build the frontend and run `node frontend/tests/cinema-booking.browser.test.js`. The test checks the database name and loopback connection before creating fixtures. Pass `--screenshots` to update the desktop captures.

## Desktop screenshots

- [Preferred cinema and movie listing](screenshots/module-9-phase-d-preferred-cinema-movies.png)
- [Preferred badge in Nearby Cinemas](screenshots/module-9-phase-d-nearby-preferred.png)
- [Cinema-scoped showtime picker](screenshots/module-9-phase-d-cinema-showtimes.png)

## Limitations and Git status

Preferences are browser-local. A venue that becomes inactive or is deleted while the popup is already open may remain visible in that session until the catalog reloads or the venue returns a 404. Broad regression, real payment and physical-device testing were outside these targeted checks.

Phase D and the earlier Module 9 changes remain in the working tree over `1da315afb927ebf47b000526c3fe58eff6ed5f48`. Local `main` is one commit behind its existing `origin/main` tracking ref (`6f22f5a`, a README change). The pre-existing `CineView.code-workspace` file was left in place. No commits, pushes or development database writes were made as part of Phase D.
