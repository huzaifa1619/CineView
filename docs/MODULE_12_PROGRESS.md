# Module 12 — Screening Formats, Back Navigation and State Preservation

Recovery checkpoint `1720baec5654eb485dcc3f3f7f7464ee98167a8a`. Module 12 is complete and user-approved, including migration 016 on local development. The migration is recorded on the local `cineview_test` and `cineview` databases.

## Screening formats

- The shared list contains 2D, 3D, IMAX 2D, IMAX 3D, 4DX 2D and 4DX 3D. New halls start at 2D regardless of hall type. Administrators enable other formats explicitly. The showtime editor offers the selected hall's configured choices.
- Existing hall capability arrays and showtime labels remain unchanged. A legacy capability can stay on its original hall, or be removed when no active screening still uses it. An existing showtime can retain its legacy label on the same hall. New schedules require one of the six supported formats. Premium hall designations do not imply screening capabilities.
- Hall edits and showtime scheduling continue to use the screening write lock. Hall edits cannot remove a format used by an active screening that has yet to end. The turnaround buffer and protection for booked screenings and active reservations apply to every format.
- Customers see database-derived labels on showtime cards, cinema-specific listings, seat selection, checkout, booking confirmation, booking history and details, digital tickets and public QR verification. PDF tickets and reports read the booked format. CSV and analytics reports count confirmed bookings by format for the filtered booking-creation dates in Pakistan time.
- The auditorium is independent of the screening format. Existing seat prices, hall pricing and booking totals are used for all formats.

## Back navigation and restoration

- Nested pages use a shared Back link with a route-specific fallback. Links carry an internal return location and history index. An adjacent entry uses browser history and retains Forward navigation. A missing or invalid source uses a safe application route. Sign-in preserves the selected showtime and originating route.
- Home and catalogue search, genre and release status filters use URL parameters. Catalogue paging uses the existing API's limit and offset. Movie pages keep the chosen city, venue, Pakistan date and showtime in the URL and revalidate them against fresh results. The selected showtime supplies its current format.
- Nearby Cinemas retains the text and city filters in the tab. Browser coordinates stay only in transient memory. My Bookings preserves its active view through its URL. Public page scroll offsets can survive refresh and Back or Forward. Private offsets stay in memory and clear on account changes.
- Seat selection accepts only an unexpired, matching hold from the seat API. Back navigation reuses its reservation ID, original expiry and authoritative prices. Explicit release and server expiration follow the existing rules. Checkout drops payment inputs on route exit. Account changes clear checkout attempt keys, and those keys contain no payment or authentication credentials. Revisiting a paid reservation's checkout opens the existing confirmation.

## Migration 016

[`016_booking_screening_formats.sql`](../database/migrations/016_booking_screening_formats.sql) adds the non-null `bookings.screening_format` snapshot. The migration copies the exact existing format under the scheduling write lock. An insert trigger captures it for new bookings. It changes no cinema, hall, showtime, price, reservation, payment or seat data.

On `cineview_test`, fingerprints for all existing rows verified preservation of 12 halls, 707 showtimes, six bookings, six payments, six reservations and 13 booking seats. All six new snapshots matched their original showtimes. Migrations 001–015 were already recorded.

The new booking and reporting queries require migration 016. Before applying it on another approved local development instance, verify `current_database()`, `host(inet_server_addr())`, `inet_server_port()` and `current_setting('server_version')`. Create a complete custom-format backup outside Git with matching PostgreSQL tools. Validate it with `pg_restore --list` and a full decode, then apply the migration transactionally and check the ledger, booking snapshots and trigger. Migration 016 is already applied on this instance.

### Local development migration on 12 December 2026

- Verified `cineview` at `127.0.0.1:5432`. The server, `psql`, `pg_dump` and `pg_restore` reported PostgreSQL 19.0.
- Created `%LOCALAPPDATA%/CineView/Backups/cineview-before-016-2026-12-12T12-43-19-467Z.dump` (104,026 bytes, SHA-256 `c30e1989e1ebf77ed97e5d29e1629928f5fe0f3d205d60021f70124cbd8e0ad4`). The archive catalog contained all 19 table data entries. Full `pg_restore` decode to the null device passed. No restore was run. The pre-migration fingerprint manifest and post-migration verification are alongside the archive outside Git.
- Applied `016_booking_screening_formats.sql` under the existing scheduling and booking lock. The ledger has 16 entries, with 016 recorded at 17:44:43 PKT. The first transaction rolled back when its verification compared timestamp text in two time zones. The retry compared the same time zone and committed successfully. PostgreSQL retained the skipped ledger sequence ID, so migration 016 has ID 17.
- All 15 bookings have non-null snapshots matching their linked showtimes, comprising nine `2D`, four `Dolby Atmos` and two `IMAX` bookings. Verified `VARCHAR(50) NOT NULL` and the enabled `bookings_snapshot_screening_format` `BEFORE INSERT` row trigger.
- All 2,794 pre-existing rows across 19 tables matched their original counts and SHA-256 fingerprints. Comparisons excluded only the new snapshot column and migration ledger entry. All 238 existing constraints, 65 indexes, the venue snapshot trigger and all 15 non-ledger sequences matched. No development showtimes were seeded and no unrelated records were changed.
- Restarted the backend and frontend. Direct and proxied health reported PostgreSQL connected. Development Chromium verification covered the homepage, real screening format badge, guest booking redirect with the same showtime ID, browser Back restoration, and guest redirection from the admin dashboard. Read-only development checks verified existing ticket QR format, guest access restrictions, report format totals against SQL, and CSV and PDF generation in memory.
- Authenticated customer booking and administrator export downloads passed the Module 12 and Admin Business browser rechecks on `cineview_test`. Development sign-ins and a live checkout were left for manual review to keep those checks free of development writes. The local site is available at `http://localhost:5173`.

| Table | Before | After | Table | Before | After |
| --- | ---: | ---: | --- | ---: | ---: |
| `account_email_changes` | 0 | 0 | `auth_sessions` | 1 | 1 |
| `booking_seats` | 17 | 17 | `bookings` | 15 | 15 |
| `cinema_halls` | 11 | 11 | `cinemas` | 5 | 5 |
| `genres` | 8 | 8 | `hall_category_prices` | 33 | 33 |
| `hall_seats` | 1,146 | 1,146 | `movie_genres` | 34 | 34 |
| `movies` | 16 | 16 | `payments` | 19 | 19 |
| `reservation_seats` | 0 | 0 | `schema_migrations` | 15 | 16 |
| `seat_categories` | 3 | 3 | `seat_reservations` | 34 | 34 |
| `showtime_seat_prices` | 1,074 | 1,074 | `showtimes` | 358 | 358 |
| `users` | 5 | 5 | | | |

## Changed files

- Shared format catalogue and validation in `shared/screeningFormats.json` and `backend/src/utils/screeningFormats.js`.
- Database migration 016 and backend services `adminBookingService`, `adminCinemaService`, `adminReportService`, `adminShowtimeService`, `movieService`, `paymentService`, `reservationService`, `showtimeService` and `ticketService`. `seedShowtimes.js` uses declared hall capabilities when invoked.
- Frontend components `CustomerBackLink`, `ScreeningFormatBadge`, `CinemaNowShowing`, `MovieCard`, `Navbar`, `NearbyCinemas`, `ProtectedRoute`, `ScrollToTop`, `ShowtimeBookingPanel` and `account/CinemaPreferences`. `main.jsx` gives direct document visits distinct history keys. `AuthContext` and the `customerNavigation` and `checkoutAttempt` utilities handle account changes and navigation.
- Customer pages `AccountPage`, `BookingConfirmationPage`, `CheckoutPage`, `CinemaDetailsPage`, `DigitalTicketPage`, `HomePage`, `LoginPage`, `MovieDetailsPage`, `MoviesPage`, `MyBookingsPage`, `SeatSelectionPage`, `SignupPage` and `VerifyTicketPage`. Admin pages `AdminHallsPage`, `AdminReportsPage`, `AdminShowtimeEditorPage` and `AdminShowtimesPage`. Frontend API clients `movieService`, `paymentService`, `seatService` and `showtimeService`.
- `backend/tests/adminIntegrity.test.js` and `accountSettings.test.js`. New `frontend/tests/module12.browser.test.js` and updated `admin-business`, `admin-operations`, `admin-phase-d`, `cinema-booking` and `nearby-cinemas` browser tests.

## Verification

- Backend suite (`npm.cmd test` in `backend`) passed 100 tests across 13 suites. The new screening integration test covered all six formats, default hall capability, unsupported formats, legacy screenings, hall capability protection, scheduling conflicts, pricing, booking snapshots, repeated checkout, ticket PDFs, analytics PDFs and CSV format counts. The suite also covered account security, email through the test transport, authorization, cancellation and refunds.
- The new Module 12 Chromium suite passed at 1280×720, 1366×768, 1440×900, 1920×1080, 360×800 and 390×844. It verified hall and showtime choices, searchable and paginated browsing, restored scroll, browser Back and Forward, refresh and direct links, cinema scoping, guest sign-in, original hold deadlines, account switching, expired and foreign reservation rejection, checkout revisits, and ticket and QR format labels.
- Customer Modules 1–6 browser runner passed 68 checks. Account Settings, Nearby Cinemas, cinema-based and original booking, and the mocked trailer suite also passed. The Nearby Cinemas privacy test verifies that the stored filter payload contains only search text and city and that geolocation sends no API requests.
- Admin Layout, Dashboard, Cinema Location, Operations, Business and Phase D browser suites all passed. Coverage included authorization, artwork and title logos, maps, bulk seats, admin protection of reserved and booked seats, scheduling conflicts, account activation, historical venue snapshots, charging and cancelling bookings, QR verification, refunds and CSV/PDF downloads.
- Direct-entry scroll, the module-specific browser suite and the affected admin navigation and operations suites passed rechecks against the final build. The backend and auditorium implementations were unchanged by that browser history correction.
- Auditorium tests passed all eight unit checks and the full Chromium camera and booking suite. It covered mobile touch and WebGL fallback, lazy production loading, 2D/3D synchronization, the six-seat limit, competing reservations, countdown expiry, checkout and QR tickets. Software rendering recorded zero draws while stationary over a 450 ms sample.
- Frontend production build (`npm.cmd run build` in `frontend`) passed. The main JS was 449.51 kB (126.94 kB gzip). The auditorium scene remained a separate lazily loaded chunk of 883.36 kB (239.40 kB gzip). Vite still emits its size warning for the auditorium chunk.

## Screenshots

1. [Administrator hall format controls](screenshots/module-12-01-hall-formats.png)
2. [Administrator showtime format selection](screenshots/module-12-02-showtime-formats.png)
3. [Customer showtime format badges](screenshots/module-12-03-customer-format-badges.png)
4. [Back navigation from checkout](screenshots/module-12-04-checkout-back.png)
5. [Restored catalogue search, filters and page](screenshots/module-12-05-restored-catalogue.png)
6. [Mobile seat selection and Back navigation](screenshots/module-12-06-mobile-back.png)

## Known limitations

- Historical labels are reproduced exactly as recorded. Generic legacy labels such as IMAX are not retrospectively classified as 2D or 3D.
- Existing records are snapshotted from their linked showtimes at migration time. The migration cannot reconstruct format labels changed before 016.
- Browser verification used Chromium and emulated mobile viewports. Nearby map tile delivery, YouTube playback and email transport were controlled by fixtures. Live third-party delivery, physical devices and GPU performance were outside this verification.

## Git status

Before publication, `main` and the fetched `origin/main` matched the Module 11 recovery checkpoint with zero commits ahead or behind. The approved Module 12 changes include implementation, migration 016, tests, this report and six screenshots. The pre-existing local `CineView.code-workspace` and private backup artifacts are excluded.

## Manual review checklist

1. Configure a spare test hall with standard and premium formats. Select a different hall in the showtime editor and verify the choices. Try to remove a format with an active screening.
2. Search and filter the catalogue, open a result, and return with both Back controls. Confirm the search, filters, page number and scroll. Repeat from a cinema listing with a scoped date and selected showtime.
3. Hold seats for a premium-format screening and return from checkout. Confirm the countdown kept its original deadline and both 2D and 3D show the same hold. Revisit checkout after paying, and verify the existing booking and PDF ticket.
4. Verify QR and booking labels, change accounts in the same tab and check for stale seats or checkout state. Review mobile placement and administrator CSV/PDF format counts.
