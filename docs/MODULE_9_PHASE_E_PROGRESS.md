# Module 9 Phase E — Final testing and optimization

**Module 9 complete and user-approved.**

## Module 9 implementation

1. Migration 011 added optional cinema coordinates and public contact information, plus a facilities list. Public endpoints return active venues, support city and name filtering, and expose cinema details. Admin endpoints validate paired coordinates, public phone numbers and facilities, retain multipart image uploads, and distinguish omitted fields from explicit clears. Phase A records the approved development backup and migration.
2. Nearby Cinemas offers a searchable catalog, keyboard-accessible city filtering, optional browser location and straight-line distance ranking. The dedicated page uses existing artwork, shows public details and facilities, and loads a Leaflet map when coordinates are available. Google Maps directions use venue coordinates or the full address.
3. The existing admin Add and Edit dialogs support public location details, an interactive marker and optional current location in the unsaved draft. Facilities include preserved custom values.
4. Cinema pages list distinct now-showing movies with active future screenings. The existing booking picker opens with the venue locked and the first available Pakistan calendar date selected. The regular movie-page picker still allows venue selection. A browser-local cinema ID powers the preferred heart and popup badge without affecting distance order.

## Performance verification

| Production JavaScript | Before Phase E | After Phase E |
| --- | ---: | ---: |
| Initial entry | 533.21 kB, 140.74 kB gzip | 383.41 kB, 104.24 kB gzip |
| Leaflet map | 155.12 kB, 45.56 kB gzip | 155.12 kB, 45.56 kB gzip |
| 3D auditorium | 883.36 kB, 239.40 kB gzip | 883.36 kB, 239.40 kB gzip |

The initial entry is about 28% smaller before compression and 26% smaller with gzip. The seven admin screens now load on demand inside the existing administrator guard. The production browser trace showed no admin, map or auditorium chunks on the home page or when opening Nearby Cinemas. A mapped cinema loaded the map JavaScript once. The unmapped cinema loaded neither the map nor tiles. The auditorium remains a separate dynamic import. Vite's default limit still flags that chunk. The Rollup module breakdown showed that Three.js dominates it, followed by React Reconciler and React Three Fiber. Splitting the same code into smaller files would still leave it required for opening 3D, so the chunk and warning limit were retained.

The popup makes one catalog request on first open for a mounted navbar. Its search, city filter and location refresh reuse that catalog. A dedicated cinema visit makes one details request and one movie list request. A new navbar after navigation can refresh the active catalog. The popup now calculates Haversine distances and ranks venues when the catalog or position changes. Typing, changing the city or toggling a preference no longer recalculates distances or re-sorts the list.

## Verification and data protection

- `node --test backend/tests/cinemaLocation.test.js` passed 5/5 against loopback `cineview_test`. It covered legacy defaults, metadata constraints, multipart upload and partial updates, explicit clears, authorization, public filtering and preservation of a live reservation during location updates.
- The Nearby Cinemas Chromium suite passed with controlled tiles and with `--live-tiles` using normal OpenStreetMap tile delivery. Coverage included browser location grant and failure cases, distance ranking, search and city filtering, guest and signed-in details access, direct entry and refresh, Leaflet pin/pan/zoom/attribution, missing data, tile failure, mobile layout and the destinations on both Google Maps link variants. The live pass loaded and displayed real tiles using test venue coordinates.
- `frontend/tests/admin-cinema-location.browser.test.js` passed. All seven deferred admin routes opened for a signed-in administrator. It checked guest redirect and customer rejection, map click and marker drag, permission handling, manual coordinates, image upload, metadata clearing and custom facilities, and the saved location on the public page and popup.
- `frontend/tests/cinema-booking.browser.test.js` passed. It checked cinema listing and showtime scope, Pakistan date selection, preference replacement/removal/refresh and stale cleanup, guest login with the original showtime intact, and a 2D hold carried into 3D. The cinema-scoped and standard movie-page flows both completed simulated checkout and displayed distinct QR tickets.
- `frontend/tests/auditorium.browser.test.js --chair-interactions` passed in Chromium Headless Shell with software WebGL after the full Chromium run timed out. It covered selection and deselection in both directions, a competing seat claim rejected with 409, reservation expiry, seat pricing, direct chair interaction with mouse and emulated touch, and checkout with the original seats and prices.
- The public location request originates only from the explicit Nearby action. The browser test checked that geolocation and filtering made no additional CineView API requests, cinema requests contained no location query or body, both storage areas stayed empty during discovery, and directions omitted the origin. Source review confirmed that public coordinates live in popup state and are cleared on close. The preferred key stores only a venue ID. The admin picker only submits its reviewed draft through the existing admin save flow.
- The production build passed. Automated database writes used isolated fixtures in `cineview_test`. A read-only cleanup check found zero remaining Phase E booking, admin or auditorium fixture accounts and venues. No seed or migration was run in Phase E and the development database was untouched.

## Changed files and Git status

- Phase E source changes are `frontend/src/routes/AppRoutes.jsx` and `frontend/src/components/NearbyCinemas.jsx`. Verification changes are in `frontend/tests/nearby-cinemas.browser.test.js`, `frontend/tests/admin-cinema-location.browser.test.js` and `frontend/tests/cinema-booking.browser.test.js`.
- Cumulative database and backend changes are migration `011_cinema_location_details.sql`, cinema and showtime routing and validation, the admin cinema and movie/showtime services, and `backend/tests/cinemaLocation.test.js`.
- Cumulative frontend changes cover the navbar and Nearby popup, cinema and movie details, movie cards, showtime booking and Pakistan date handling, preferred cinema storage, cinema API access, Leaflet and its styles, and the existing admin cinema editor. `frontend/package.json` and its lockfile include the approved Leaflet dependencies.
- Phase A–E progress notes and the approved Phase B–D screenshots are part of the cumulative work. `CineView.code-workspace` was already untracked and is outside the Module 9 deliverables. Reviewed changed files for credential patterns, backups, dependency installs and generated output. No matching secrets, backups or unnecessary generated files were found in the pending Module 9 changes. Production output stays ignored.
- Phase E verification passed Git whitespace checks. For the approved release, `main` fast-forwarded to the remote README-only commit `6f22f5a` before creating the Module 9 commit. The local workspace file is excluded from the release.

## Limitations

OpenStreetMap delivery succeeded in one environment and still depends on network access and the provider. The missing-map or tile-error state preserves directions. Both Google Maps destinations were verified in the browser, and the external Google Maps routing interface was outside the test. Browser permission outcomes and touch layout used controlled Chromium tests. Payment was simulated. Comprehensive suite runs and physical-device GPU measurements were outside this targeted phase.
