# Module 10 Phase B — Cinema operations redesign

**Implemented and user-approved, including the final refinements.**

## Implementation

- Movies has four catalogue statistics, artwork thumbnails, release and featured badges, direct filters, pagination, and compact view and archive actions. Dedicated forms keep all metadata and multipart artwork fields, including the existing optional title logo. The live desktop and mobile hero previews still support dragging and resetting the backdrop frame.
- Cinemas has real venue statistics and a searchable table with image, address, public phone, facilities, hall and seat counts, and status. Dedicated forms retain the Leaflet marker, coordinate fields, explicit geolocation, location clearing and custom facility values.
- Halls & Seats has cinema and hall selectors, a dedicated Add Hall page, editable hall details, a category and availability editor, grid dimensions, aisles, capacity, and the existing hall pricing controls. Seat-level changes use the existing IDs. Structural rebuilds still use the existing protected-layout checks. Hall details and seat layouts save independently.
- Showtimes has direct filters, a Pakistan-date strip and an optional day schedule. Dedicated forms retain current hall formats and show the computed runtime, start and end times, status, and read-only seat category prices. New screenings inherit hall prices. Same-hall edits keep saved prices. The defaults remain Standard PKR 1,000, Premium PKR 1,500 and VIP PKR 2,000.
- Dashboard edit links and quick actions open the new routes. Admin form navigation, browser Back, reload and logout guard unsaved drafts. A failed save leaves the draft in place. Compact confirmation and read-only detail dialogs remain available.

## Routes and reusable components

All new routes are lazy and inside the existing administrator guard.

| Operation | Routes |
| --- | --- |
| Movies | `/admin/movies/new`, `/admin/movies/:id/edit` |
| Cinemas | `/admin/cinemas/new`, `/admin/cinemas/:id/edit` |
| Halls and seating | `/admin/cinemas/halls`, `/admin/cinemas/halls/new` |
| Showtimes | `/admin/showtimes/new`, `/admin/showtimes/:id/edit` |

`AdminEditor`, `AdminEditPanel` and `AdminOperationHeading` share page structure, breadcrumbs, and section headings. The draft guard uses React Router’s browser navigation blocker and a native unload warning. `AdminImageField` provides the shared drop zone. Operations use the Phase A tables, badges, actions and statistic cards. The existing `/admin/movies`, `/admin/cinemas` and `/admin/showtimes` routes remain in service, with redirects for the former dashboard query links.

## Changed files

- New frontend files `frontend/src/components/admin/AdminEditor.jsx` and `frontend/src/pages/admin/{AdminMovieEditorPage,AdminCinemaEditorPage,AdminHallsPage,AdminShowtimeEditorPage}.jsx`.
- Updated frontend files `frontend/src/pages/admin/{AdminMoviesPage,AdminCinemasPage,AdminShowtimesPage,AdminDashboardPage}.jsx`, `frontend/src/components/admin/{AdminLayout,AdminUi,AdminWorkspace}.jsx`, `frontend/src/styles/admin.css`, `frontend/src/services/adminService.js`, `frontend/src/routes/AppRoutes.jsx`, and `frontend/src/main.jsx`.
- Backend files `backend/src/controllers/adminController.js`, `backend/src/routes/adminRoutes.js`, and `backend/src/services/{adminMovieService,adminShowtimeService}.js`. The additions are an admin featured filter/count and a protected read endpoint for loading a showtime by ID. Existing write protections and pricing calculations remain in use.
- Browser checks in `frontend/tests/{admin-operations,admin-dashboard,admin-cinema-location}.browser.test.js` plus the screenshots below.

## Verification

- The production build passed and emitted separate management, editor and hall chunks. Vite still warns about the existing lazy 3D auditorium chunk. Git whitespace checks passed.
- The targeted backend run passed 22 tests on `cineview_test`, including overlap and turnaround, cancellation and seat protection, artwork validation, cinema history and venue snapshots.
- The admin dashboard and cinema-location Chromium suites exercised the protected shell, existing customer homepage, dedicated dashboard links, map marker drag, geolocation, multipart upload and saved facilities.
- The operations Chromium walkthrough passed. It exercised editor refresh and draft blocking, artwork uploads and backdrop drag/reset, hall creation and edits, aisle and inactive-seat changes, stable seat IDs, scheduled changes in Pakistan time, conflict messages with the draft retained, protected archive behavior, and the original cinema address on a historical booking. The customer 3D auditorium showed the repainted seat in its saved Premium category and booked state.
- The cinema booking browser suite passed for original and cinema-scoped checkout, holds carried into 3D, digital QR tickets, and guest and account preference isolation after the shared router change. All automated fixture writes were confined to `cineview_test`.

## Desktop screenshots

The captures use isolated fixtures and existing catalogue artwork. Cinema map tiles in the browser fixtures are controlled.

| Management | Add | Edit |
| --- | --- | --- |
| [Movies](screenshots/module-10-phase-b-movies.png) | [Add Movie](screenshots/module-10-phase-b-add-movie.png) | [Edit Movie](screenshots/module-10-phase-b-edit-movie.png) |
| [Cinemas](screenshots/module-10-phase-b-cinemas.png) | [Add Cinema](screenshots/module-10-phase-b-add-cinema.png) | [Edit Cinema](screenshots/module-10-phase-b-edit-cinema.png) |
| [Hall and seat workspace](screenshots/module-10-phase-b-halls.png) | [Add Hall](screenshots/module-10-phase-b-add-hall.png) | Hall details appear in the workspace |
| [Showtimes](screenshots/module-10-phase-b-showtimes.png) | [Add Showtime](screenshots/module-10-phase-b-add-showtime.png) | [Edit Showtime](screenshots/module-10-phase-b-edit-showtime.png) |

## Limitations and Git status

Wide seat layouts and operations tables scroll within their panels on smaller screens. The admin uses the browser’s native confirmation for refresh and tab close. Live map delivery depends on the tile service, and 3D verification uses Chromium software rendering. The targeted suites replace this phase’s modal-era checks for the redesigned forms. The full regression suite and physical-device testing remain outside this phase.

Phase B was implemented over checkpoint `1fffc7bd597e33cadf3cda6ebf6f0133be6f35df`. Migration 014 was added during the later title logo refinement documented below.

## Layout follow-up

Automatic table sizing let the movie description and other long cell content determine column widths. Search inputs also had a minimum width that could exceed the width assigned to their flex wrapper, and wide select options influenced filter sizing. The operations table wrapper relied on a utility for its border color and had no explicit focus style of its own.

The admin tables now use defined column widths, one-line movie descriptions, wrapped or clamped names and addresses, consistent thumbnail frames, and compact labeled actions. The charcoal table border has a separate crimson keyboard focus ring. On small screens, the table region contains horizontal scrolling, including visually hidden facility labels. Filters wrap with consistent control heights. Showtimes uses two aligned filter rows when a single row cannot fit.

`frontend/tests/admin-layout.browser.test.js` serves the production build and supplies mocked API responses with long titles, descriptions, cinema names and addresses. It covers the Movies, Cinemas, Showtimes, Dashboard, Bookings, Users and Reports tables, including the Showtimes cinema filter and mobile keyboard scrolling. Run it from the repository root with `node frontend/tests/admin-layout.browser.test.js` after the production build. Add `--screenshots` to refresh the captures. The browser fixtures do not connect to PostgreSQL.

- Chromium passed at 1280 × 720, 1366 × 768, 1440 × 900 and 1920 × 1080 at 100% zoom. The additional 390 × 844 check passed for table-local keyboard scrolling and visible focus. The production build and Git whitespace checks passed. The existing 3D chunk-size warning remains.
- Updated desktop screenshots were captured at 1280 × 720 and 100% zoom. [Movies](screenshots/module-10-phase-b-layout-movies.png) · [Cinemas](screenshots/module-10-phase-b-layout-cinemas.png) · [Showtimes](screenshots/module-10-phase-b-layout-showtimes.png)

## Final refinements

- The hall editor supports rectangular drag selection, Ctrl or Command toggles, row and column selection, Select All and Clear Selection. The selected-seat outline keeps category colors visible. Individual tools still edit one seat at a time. Bulk category changes preserve inactive seats, and aisle actions are explicit. Changes stay in the draft until Save Changes sends the existing seat IDs through the protected hall layout endpoint.
- The admin route keeps a shared stack of top-right toasts across admin navigation. Success messages dismiss after four seconds. Errors and warnings stay visible until dismissed or cleared by the operation. Form validation, failed page loads and confirmation-dialog errors remain visible in context. Customer notification code is outside this change.
- Admin movie tables use portrait posters in 2:3 frames and show a film icon when a poster is missing or fails to load. Featured banners and artwork previews still use backdrops.
- Movie creation and editing already stored `title_logo_path`, and public movie responses already exposed `titleLogoPath`. The homepage and details hero rendered text only. The movie editor live preview also omitted the pending logo file. Both public heroes now share a title-logo renderer with responsive dimensions and plain-title fallback. The editor uses the same renderer for saved and pending logos.

The refinements add `AdminToasts.jsx`, `HallSeatGrid.jsx`, `HeroMovieTitle.jsx` and `useObjectUrl.js`. They update the admin route, shared admin layout components and styles, the operations pages, the two customer hero renderers, and the browser regression suites. The existing movie and hall APIs and schema cover these changes.

The database-backed browser suite checks the target is `cineview_test` before creating fixtures and uses a temporary uploads directory. Run `node frontend/tests/admin-operations.browser.test.js --refinement-screenshots` after building to capture the refinement screenshots. The layout suite uses mocked API responses.

- The database-backed Chromium run passed individual and bulk editing, unchanged seat IDs and category pricing, rejected writes for held and booked seats, and rollback of the whole batch. The customer 3D view showed the booked Premium seat and a bulk-edited VIP seat.
- The same run passed transparent logo upload, replacement, removal, and failed-image fallback. Checks covered PostgreSQL persistence, the featured and movie-details APIs, both public heroes at desktop and mobile widths, and the live admin preview. Chromium verified the artwork's aspect ratio and transparency.
- Toast checks passed for success timing, stacked success and error messages, manual dismissal, and the archive warning. The mocked layout run passed for the hall workspace and all nine admin tables at 1280 × 720, 1366 × 768, 1440 × 900 and 1920 × 1080, with an additional mobile scrolling check.
- Three targeted backend tests passed for concurrent seat edits and holds, showtime protection, and artwork validation. The production build and Git whitespace checks passed. Vite continues to warn about the existing lazy 3D auditorium chunk.

The 3D check used Chromium software rendering.

[Bulk selection](screenshots/module-10-phase-b-bulk-seat-selection.png) · [Admin toasts](screenshots/module-10-phase-b-admin-toasts.png) · [Movies table](screenshots/module-10-phase-b-portrait-posters.png)

## Final UI refinements

- The seat toolbar edits the active selection immediately in the draft. Consecutive actions retain the selection until it is cleared or the layout is saved or reset. When no seats are selected, choosing a tool lets the administrator edit one seat at a time as before.
- Category changes across a selection preserve aisle and availability flags. Toggle Aisle makes a mixed selection entirely aisle, and restores an all-aisle selection as active seats. Disable / Enable disables a mixed group of non-aisle seats and enables it when all are disabled. It leaves aisle cells alone. Save Changes still sends the existing IDs to the protected hall endpoint.
- The Add and Edit Movie pages have a separate Title Logo Positioning section with size, horizontal and vertical sliders. Reset to Default restores 100% size, left alignment and vertical centering. The homepage hero, movie-details hero and live preview use a bounded logo area and fit the visible artwork. Transparent margins are measured from a small canvas sample. The renderer displays the original file at its aspect ratio. The stored artwork and backdrop positioning remain independent.
- Migration `014_movie_title_logo_position.sql` adds three checked `SMALLINT` columns to `movies`. Size accepts 25–150%. Both position axes accept 0–100%. The admin API validates percentages and preserves omitted values. Public movie responses return the saved settings.

Initial verification applied migration 014 to the local `cineview_test` target. All 14 existing movie records and artwork paths matched before and after. All 14 rows received the defaults and PostgreSQL validated all three checks. The approved development deployment is recorded below.

Changed files for this pass include the migration, `shared/titleLogoSettings.mjs`, the admin and public movie services, `AdminHallsPage.jsx`, `AdminMovieEditorPage.jsx`, `AdminBackdropPreview.jsx`, both customer hero call sites, `HeroMovieTitle.jsx` and the operations browser suite.

- Chromium against `cineview_test` passed mixed and consecutive toolbar actions, individual editing, the selection counter, and draft-only edits before Save Changes. It verified stable seat IDs and prices, rollback for booked or held seats, and the saved Premium and VIP categories in the customer 3D view.
- The same run passed transparent-padding handling, resize and positioning on desktop and mobile, matching preview and homepage geometry, movie-details placement, reload persistence, the saved reset, invalid input rejection, partial updates, and logo replacement, removal and fallback.
- The mocked Chromium layout run passed at 1280 × 720, 1366 × 768, 1440 × 900 and 1920 × 1080, plus mobile keyboard scrolling. Three targeted backend tests, the production build and Git whitespace checks passed. The existing 3D chunk-size warning remains.

Screenshots generated with isolated fixtures. [Seat toolbar](screenshots/module-10-phase-b-toolbar-seat-selection.png) · [Logo controls and live preview](screenshots/module-10-phase-b-title-logo-controls.png) · [Customer homepage hero](screenshots/module-10-phase-b-title-logo-homepage.png)

## Approved development migration 014 · 11 December 2026

- Confirmed the target was the local development database `cineview` on PostgreSQL 19.0 and that 014 was the sole pending migration. Used matching PostgreSQL 19.0 tools and the same PostgreSQL snapshot for the custom-format backup and pre-migration fingerprints.
- Backup file `%LOCALAPPDATA%/CineView/Backups/cineview-before-014-2026-12-10T23-24-50-408Z.dump` (97,219 bytes). SHA-256 `309a9f52226eb883700446df4ac331d6e51b7c8d94fbb6268ee49475759a28c4`. Verified the archive catalog contained the expected table data and decoded the entire archive with `pg_restore`.
- Applied only `014_movie_title_logo_position.sql` and confirmed one committed migration ledger entry from a new connection. Record fingerprints matched across all 13 checked tables. This included 15 movies, 15 bookings, 17 booking seats, 19 payments, 358 showtimes, 34 reservations, 1,074 showtime seat prices, 31 movie-genre links, 5 cinemas, 11 halls, 1,146 hall seats and 4 users. The reservation-seat table remained empty. All 15 poster paths, 15 backdrop paths and the existing title-logo path matched the backup snapshot.
- All 15 movies retained the new defaults of 100% size, 0% horizontal position and 50% vertical position after reopening the database connection. Verified all three columns are non-null `SMALLINT` with validated checks. Size accepts 25–150%, and both axes accept 0–100%. Read-only development checks verified all 15 admin movie reads, 8 public catalogue entries and detail responses, and 6 featured entries against the stored values.
- The existing isolated Chromium regression verified a customized logo save and reload. A fresh rolled-back `cineview_test` check read back custom values and exercised both invalid boundaries for all three constraints. Development data changes were limited to the migration.
