# Module 9 Phase E — Final testing and optimization

**Module 9 complete and user-approved.**

## Module 9 implementation

1. Migration 011 added optional cinema coordinates and public contact information, plus a facilities list. Public endpoints return active venues, support city and name filtering, and expose cinema details. Admin endpoints validate paired coordinates, public phone numbers and facilities, retain multipart image uploads, and distinguish omitted fields from explicit clears. Phase A records the approved development backup and migration.
2. Nearby Cinemas offers a searchable catalog, keyboard-accessible city filtering, optional browser location and straight-line distance ranking. The dedicated page uses existing artwork, shows public details and facilities, and loads a Leaflet map when coordinates are available. Google Maps directions use venue coordinates or the full address.
3. The existing admin Add and Edit dialogs support public location details, an interactive marker and optional current location in the unsaved draft. Facilities include preserved custom values.
4. Cinema pages list distinct now-showing movies with active future screenings. The existing booking picker opens with the venue locked and the first available Pakistan calendar date selected. The regular movie-page picker still allows venue selection. The preferred heart and popup badge use the guest or account preference described below.

## Performance verification

| Production JavaScript | Before Phase E | After Phase E |
| --- | ---: | ---: |
| Initial entry | 533.21 kB, 140.74 kB gzip | 383.41 kB, 104.24 kB gzip |
| Leaflet map | 155.12 kB, 45.56 kB gzip | 155.12 kB, 45.56 kB gzip |
| 3D auditorium | 883.36 kB, 239.40 kB gzip | 883.36 kB, 239.40 kB gzip |

The initial entry is about 28% smaller before compression and 26% smaller with gzip. The seven admin screens now load on demand inside the existing administrator guard. The production browser trace showed no admin, map or auditorium chunks on the home page or when opening Nearby Cinemas. A mapped cinema loaded the map JavaScript once. The unmapped cinema loaded neither the map nor tiles. The auditorium remains a separate dynamic import. Vite's default limit still flags that chunk. The Rollup module breakdown showed that Three.js dominates it, followed by React Reconciler and React Three Fiber. Splitting the same code into smaller files would still leave it required for opening 3D, so the chunk and warning limit were retained.

The popup makes one catalog request on first open for a mounted navbar. Its search, city filter and location refresh reuse that catalog. A dedicated cinema visit makes one details request and one movie list request. A new navbar after navigation can refresh the active catalog. The popup calculates Haversine distances and ranks venues when the catalog or position changes. Search, city and preference updates reuse that base ranking.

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

## Approved follow-up — Migration 012 on development, 9 December 2026

- Cinema identity edits now protect confirmed bookings and unexpired active reservations through each screening's stored end time. Completed screenings and cancelled bookings no longer block identity edits. Metadata and artwork remain editable. Migration `012_booking_venue_snapshots.sql` backfills the cinema name, city and address on bookings and adds an insert trigger for new bookings. Booking history and tickets use the saved values. The targeted `cineview_test` suites passed 24 tests. A separate migration check verified the backfill on a pre-existing booking.
- Confirmed development target `cineview` on `127.0.0.1:5432`, running PostgreSQL 19.0. With matching PostgreSQL 19.0 tools, exported the same database snapshot for a fresh backup and pre-migration fingerprints. Validated the archive catalog and decoded the entire archive with `pg_restore` before applying 012. A database restore was outside this readability check.
- Backup: `%LOCALAPPDATA%/CineView/Backups/cineview-before-012-2026-12-08T23-13-14-423Z.dump` (94,250 bytes). SHA-256: `7b9982ec7b458ef8c174313ed8948deceb3ea2f8103487115ac7dea2c2254f0e`.
- Reconfirmed the target, applied only 012 and verified the migration ledger, the three non-null snapshot columns and the enabled insert trigger. Compared all 13 snapshots with the venue values captured before migration. Original record counts and row fingerprints matched for 13 bookings, 15 booking seats, 17 payments, 31 reservations, 0 reservation seats, 356 showtimes, 5 cinemas, 11 halls, 1,146 hall seats, 15 movies and 4 users.
- Verified the saved venue name, city and address on 10 historical confirmed tickets and their booking details. All 13 QR tokens returned the saved cinema name. All 10 historical ticket QR images decoded to the correct verification link, and the public HTTP endpoint returned the original cinema and expired status.
- A read-only eligibility check found that CineView Centaurus had 8 past confirmed bookings, 1 cancelled booking, and zero current or future confirmed bookings or active holds that would block a rename. Its stored information stayed intact. No records were deleted, no seed scripts were run, and no changes were committed or pushed.

## Approved follow-up — Migration 013 on development, 10 December 2026

- `013_account_preferred_cinema.sql` gives each account an optional preferred cinema. The cinema foreign key clears the preference if the referenced cinema is deleted. The authenticated API serves each account's own preference, while guest and legacy browser preferences remain guest-only.
- Confirmed development target `cineview` on `127.0.0.1:5432`, running PostgreSQL 19.0. Created a custom archive using matching PostgreSQL tools and the same database snapshot as the pre-migration fingerprints. Verified its catalog and decoded the full archive with `pg_restore` before applying 013. This verified archive readability without a database restore.
- Backup file `%LOCALAPPDATA%/CineView/Backups/cineview-before-013-2026-12-09T22-15-23-547Z.dump` (95,835 bytes). SHA-256 `73deb7ca93f6e380fe116a4ca96f9259c9f05b705f1b8a6a740cda49236972f6`.
- Reconfirmed the target and applied only 013. The migration ledger, nullable column, validated `ON DELETE SET NULL` foreign key and index were verified. All 4 existing accounts had a null preference. The pre- and post-migration fingerprints matched for all original record fields, including 13 bookings and their venue snapshots, 15 booking seats, 17 payments, 31 reservations, 357 showtimes, 5 cinemas, 11 halls, 1,146 hall seats, 15 movies, 8 genres and 31 movie-genre links. The reservation-seat table remained empty.
- Read-only development HTTP checks verified that all 4 authenticated accounts returned their own empty preference, unauthenticated requests were rejected, and a previous account's session binding could not authorize a write. A rolled-back `cineview_test` transaction verified successful retrieval, set, replacement and removal for two accounts. The previous browser run also passed guest separation, account switching, stale-response handling and both booking flows.
- No development preference was saved. No seed scripts ran, no records were deleted, and the deployment created no commit.

## Nearby Cinemas preference ordering

The popup promotes the preferred cinema when it matches the active search and city filters. Its card retains the Preferred badge and gains a subtle crimson border. The remaining cards keep distance order when distances are available and alphabetical order otherwise. The Nearest badge marks the closest cinema among the current results, independently of preference. The popup reorders as soon as the preference state changes without recalculating distances.

The production build and targeted Chromium suites passed. Checks covered live guest reordering, signed-in promotion, both badges on the same cinema, a farther preference, an unmapped preference, search and city filters, account isolation, and both booking paths. Booking fixtures ran on `cineview_test`. The existing Vite warning for the lazy auditorium chunk remains.
