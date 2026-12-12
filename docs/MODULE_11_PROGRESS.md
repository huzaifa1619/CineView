# Module 11 — User Account & Settings

Module 11 and its refinements are complete and user-approved. Recovery checkpoint `1f309743e5c4c000634dd60df6dd4bc4bb10a254`. Migration 015 is applied and verified on both local `cineview_test` and the approved local development `cineview`.

## Implementation

- Customer settings at `/account` include Personal Information, Security, Cinema Preferences and Account Management. Each section has its own URL. The customer navbar displays the live profile name and picture, an initials fallback, an accessible menu and the existing My Bookings destination.
- The profile editor normalizes Unicode names, protects unsaved changes and supports drag, zoom, replacement, re-cropping and removal of avatars. The private avatar appears in the settings summary and navbar immediately.
- Security settings support password changes, verified email changes and global sign-out. The email dialog displays delivery failures, expiration, resend cooldown and verification errors.
- Cinema Preferences reuses Module 9's API and preference state. Updates are reflected in Nearby Cinemas without writing location data.
- Account Management checks whether deletion is available, lists the confirmed bookings that block deletion in Pakistan time and links to My Bookings. Permanent deletion requires the current password and the exact phrase `DELETE ACCOUNT`.
- Users Management distinguishes Deleted from Inactive. Deleted accounts are excluded from registered, active and new-account totals and cannot be reactivated. Bookings Management shows Deleted Customer and omits the deleted email. Historical bookings remain in financial and operational reports.

## API

Account routes require an authenticated customer or administrator. Account deletion and its eligibility check require the customer role. Mutations use the existing CSRF controls and the `X-Account-Session` binding returned by the account endpoint. The backend derives identity from the session. Responses contain `success`, the relevant payload or an actionable error.

| Method and route | Input or result |
| --- | --- |
| `GET /api/account` | Safe `user` and opaque mutation binding |
| `PATCH /api/account/profile` | Takes `fullName` and returns the updated user |
| `POST /api/account/avatar` | Multipart `avatar`, optional `x` and `y` from 0–1 and `zoom` from 1–3 |
| `GET /api/account/avatar/:key` | Owner-only WebP with private, no-store caching |
| `DELETE /api/account/avatar` | Removes the picture and returns updated user |
| `PUT /api/account/password` | Takes `currentPassword`, `newPassword`, `confirmPassword` and revokes all sessions |
| `POST /api/account/sessions/revoke` | Takes `currentPassword` and revokes all sessions |
| `POST /api/account/email-change` | Takes `email` and `currentPassword` and returns destination, expiry and resend time |
| `POST /api/account/email-change/resend` | Supersedes the session's code and returns a new expiry and resend time |
| `POST /api/account/email-change/verify` | Takes six-digit `code`, changes verified email and revokes sessions |
| `DELETE /api/account/email-change` | Cancels the current session's verification challenge |
| `GET /api/account/deletion-eligibility` | `eligible`, blocking `bookings` and `pendingTransactions` |
| `DELETE /api/account` | Takes `currentPassword` and `confirmation`, anonymizes the account and revokes sessions |
| `GET/PUT/DELETE /api/auth/me/preferred-cinema` | Existing Module 9 API. PUT takes `cinemaId`. |

Expected failures use 400 for invalid fields, 401/403 for unauthenticated or unauthorized requests, 404 for unavailable resources, 409 for conflicts or a changed session, 410 for an expired challenge, 413 for oversized uploads, 429 for throttling and 503 for delivery or storage outages.

## Migration and deployment

[Migration 015](../database/migrations/015_customer_account_settings.sql) adds nullable avatar and deletion fields, avatar-key and tombstone constraints, an expiring `auth_sessions` table and an `account_email_changes` table. Existing accounts start with no uploaded avatar or deletion date. Pre-015 cookies require a fresh sign-in, including administrator cookies. Existing records and relationships are preserved.

### Local development deployment on 12 December 2026

- Migration 015 committed at 05:01:42 PKT on `cineview` at `127.0.0.1:5432`. The server, `pg_dump`, `pg_restore` and `psql` were PostgreSQL 19.0.
- A complete custom-format backup and its verification records were saved outside the repository. The archive passed the listing and full decode checks.
- All 2,777 existing data rows across 16 tables matched their original counts and SHA-256 fingerprints. The migration retained the 218 existing constraints and the existing trigger. The migration ledger advanced from 14 to 15 entries.
- Verified the new `users.avatar_key` and `users.deleted_at` columns with null defaults, the avatar uniqueness and deletion checks, both new tables and their foreign keys, the attempt limit, and the session indexes. Both new tables were empty and all existing users had null avatar and deletion fields.
- Restarted the local frontend and backend. The login page and proxied database health responded at `http://localhost:5173`. Chromium verified the homepage and guest sign-in redirects for `/account` and `/admin/dashboard`. Real customer and administrator login, session cookies, role authorization, logout and revoked-cookie rejection passed through the application handlers using two temporary PostgreSQL identities that were rolled back.

| Existing table | Rows before and after | Existing table | Rows before and after |
| --- | ---: | --- | ---: |
| booking_seats | 17 | bookings | 15 |
| cinema_halls | 11 | cinemas | 5 |
| genres | 8 | hall_category_prices | 33 |
| hall_seats | 1,146 | movie_genres | 34 |
| movies | 16 | payments | 19 |
| reservation_seats | 0 | seat_categories | 3 |
| seat_reservations | 34 | showtime_seat_prices | 1,074 |
| showtimes | 358 | users | 4 |

### Procedure for a local instance awaiting approval

After explicit development approval, stop the development app for the schema and backend update. Use PostgreSQL tools matching the server major version. Set the PostgreSQL client connection to the same local host, port and user as `backend/.env`, using a password prompt or protected password file. Run the following in PowerShell from the repository root.

```powershell
psql --dbname=cineview -X -v ON_ERROR_STOP=1 -c "SELECT current_database(), inet_server_addr(), current_setting('server_version');"
pg_dump --version
# Proceed after confirming the local development database and the client version.
$backup = Join-Path $env:TEMP ("cineview-before-015-" + (Get-Date -Format 'yyyyMMdd-HHmmss') + ".dump")
pg_dump --format=custom --dbname=cineview --file=$backup
if ($LASTEXITCODE -ne 0) { throw "Development backup failed" }
pg_restore --list $backup
if ($LASTEXITCODE -ne 0) { throw "Development backup directory is unreadable" }
$restoreProbe = Join-Path $env:TEMP ("cineview-015-read-" + [guid]::NewGuid().ToString() + ".sql")
pg_restore --file=$restoreProbe $backup
if ($LASTEXITCODE -ne 0) { throw "Development backup cannot be decoded" }
Remove-Item -LiteralPath $restoreProbe

$env:NODE_ENV = 'development'
$env:DB_NAME = 'cineview'
$instanceGuard = @'
const { pool } = require("./backend/src/config/db");
pool.query("SELECT current_database() AS db, host(inet_server_addr()) AS host")
  .then(({ rows: [target] }) => {
    if (target.db !== "cineview" || !["127.0.0.1", "::1"].includes(target.host)) {
      throw new Error("Expected the local development cineview database.");
    }
    console.log(target.db, target.host);
  })
  .catch(() => { process.exitCode = 1; })
  .finally(() => pool.end());
'@
$instanceGuard | node
if ($LASTEXITCODE -ne 0) { throw "Development database guard failed" }
npm.cmd --prefix backend run migrate
if ($LASTEXITCODE -ne 0) { throw "Migration failed" }
psql --dbname=cineview -X -v ON_ERROR_STOP=1 -c "SELECT filename FROM schema_migrations WHERE filename = '015_customer_account_settings.sql';"
psql --dbname=cineview -X -v ON_ERROR_STOP=1 -c '\d users' -c '\d auth_sessions' -c '\d account_email_changes'
```

Keep the backup outside Git and restrict access because it contains personal data. Compare counts for users, bookings, payments, reservations and showtimes before and after. Restart with the updated backend and verify both customer and administrator sign-in.

## Avatars, SMTP and sessions

- Sharp validates JPEG, PNG and WebP by content. Source limits are 5 MB, 5,000 pixels per side and 16 megapixels. EXIF orientation is applied before cropping. Output is a metadata-free 512×512 WebP. Random keys change on replacement. The old file is removed after the database commit. Reconciliation handles unreferenced files at least 24 hours old. [Sharp input options](https://sharp.pixelplumbing.com/api-constructor/)
- Configure `CINEVIEW_AVATAR_DIR` as a private persistent volume outside public uploads. Replicas using the same database should share this volume. Include both the database and avatar volume in coordinated backups.
- Configure `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_FROM`, and the provider's `SMTP_USER` and `SMTP_PASSWORD`. Use implicit TLS on 465 or STARTTLS on 587. Verify the sender with the mail provider. Live SMTP delivery is pending configuration and verification. Tests inject a test-only transport. [Nodemailer SMTP documentation](https://nodemailer.com/smtp)
- Email verification uses a cryptographically random six-digit code, a keyed digest scoped to the purpose, account, address and request, a ten-minute validity window, a one-minute resend cooldown and five failed attempts per code. Resend invalidates the earlier code. Confirmation checks uniqueness under the database index. Successful changes notify the original address where mail is available.
- JWTs still use HttpOnly, SameSite=Lax cookies and the production Secure flag. The signed session ID references an expiring PostgreSQL row for an active account. Password or verified email changes, deletion, global sign-out and admin deactivation revoke all session rows and cascade pending email verification. Ordinary sign-out revokes one row.

## Deletion and concurrency

Confirmed bookings block deletion through the recorded screening end. A missing end time blocks conservatively. Unresolved payments or refunds also block deletion. The current schema stores terminal payment outcomes and completes refunds atomically. The unresolved-state regression uses transaction-local fixtures.

Deletion takes the screening-write advisory lock, then the user row and current session, matching checkout, cancellation and reservation mutations. The final eligibility check and release of temporary seat holds occur within that transaction. Account identity changes and session issuance also use the user lock.

Historical payments, refunds, bookings, booked seat prices, ticket tokens and venue snapshots stay tied to the original, anonymized user ID. The original email can register an independent account under a new ID. The tombstone uses a random reserved-domain address, clears credential and preference data and replaces browser-sourced payment idempotency keys. The original record creation time remains available for administration, and the account is excluded from registered-account counts. Public QR output retains existing validity and privacy rules.

## Changed files

- Database and dependencies — migration 015, `backend/.env.example`, `.gitignore`, backend package manifest and lockfile.
- Account backend — `accountRoutes.js`, `accountSessions.js`, `customerAccountService.js`, `accountAvatarService.js`, `accountMailer.js`, `accountEmailService.js`, auth controller/service/middleware/JWT, transaction helper and server cleanup.
- Booking and admin integration — reservation, payment and cancellation paths, preferred-cinema endpoint, admin users and bookings presentation, dashboard statistics and redacted booking customer information.
- Frontend — `AccountPage.jsx`, `AccountAvatar.jsx`, account components and CSS, service wrapper, auth and preference contexts, app routing, navbar and Nearby Cinemas integration, login confirmations.
- Verification — dedicated backend and Chromium account suites, revised customer-menu and post-reactivation login expectations, and the auditorium test harness. The harness disables development hot reload, brings the active browser tab forward and gives Chromium 22 seconds to reopen a shortened test hold. Checkout and expiry still run through the application.

## Manual review checklist

- Sign in with a disposable customer account. Check all four navbar actions, keyboard dismissal, refresh and switching accounts.
- Change the name, discard a draft, upload a photo, reframe it and remove it. Confirm the navbar and profile card update.
- After configuring SMTP, verify delivery to the new address and the notice to the original address. Sign in with the new address.
- Use two browsers to confirm a password change or global sign-out invalidates the second browser's protected requests.
- Set, replace and remove a preferred cinema. Check the Nearby Cinemas badge and ordering.
- Use separate disposable accounts to check a blocking upcoming booking and permanent deletion. Inspect the redacted historical records in the admin portal.
- Review sizing and touch behavior on physical phones.

## Screenshots

The screenshots use disposable accounts on `cineview_test` and an existing project poster as the uploaded avatar fixture.

1. [Personal Information](screenshots/module-11-01-personal-information.png)
2. [Navbar with uploaded avatar](screenshots/module-11-02-navbar-avatar.png)
3. [Open profile dropdown](screenshots/module-11-03-navbar-dropdown.png)
4. [Profile picture crop](screenshots/module-11-04-crop.png)
5. [Security settings](screenshots/module-11-05-security.png)
6. [Change Email](screenshots/module-11-06-change-email.png)
7. [Email verification](screenshots/module-11-07-email-verification.png)
8. [Cinema Preferences](screenshots/module-11-08-cinema-preferences.png)
9. [Account Management](screenshots/module-11-09-account-management.png)
10. [Deletion blocked by a booking](screenshots/module-11-10-deletion-blocked.png)
11. [Permanent deletion confirmation](screenshots/module-11-11-delete-confirmation.png)
12. [Mobile account settings](screenshots/module-11-12-mobile.png)

## Verification

| Check | Result |
| --- | --- |
| Migration | 015 applied on verified local `cineview_test`, after 001–014. The migration record, nullable user fields, two account constraints and both new tables were verified. |
| Backend | 97 passed, including 12 new account, avatar, email, revocation, anonymization and booking-concurrency tests |
| Account browser | Passed in Chromium at 1280×720, 1366×768, 1440×900 and 1920×1080, plus 360×800 and 390×844 mobile emulation. Covered all menu destinations, focus and Escape, unsaved navigation and sign-out, retry, avatar crop/replacement/removal and fallback, account switching, email verification, password change, preferences and both deletion paths. |
| Customer modules 1–6 | 68 browser checks passed, including authentication, search, booking, payment, tickets, owner isolation and QR verification. |
| Admin browser | Layout, dashboard, operations, cinema location, business reports and Phase D passed. The reactivation check requires a fresh login before subsequent customer actions. |
| Cinema discovery and booking | Nearby Cinemas and cinema-based booking passed. The 375 px popup stays on screen with the customer name visible. Local mocked tiles verify the map's behavior and the tile failure state. |
| Trailers | Existing Chromium loading, restricted-video fallback, retry and malformed URL checks passed with a mocked player. |
| Auditorium unit tests | 8 passed |
| Auditorium browser | The combined camera and booking suite passed. Checks included rendering on demand, three hall layouts, missing artwork and WebGL fallbacks, direct pointer and touch interaction, 2D/3D synchronization, competing reservations, simulated checkout, QR tickets and server hold expiry. Earlier runs hit Chromium timing or page-reload failures. The final run completed after the test-harness changes above. |
| Production build | Passed. Account settings load via a separate 31.78 kB JS chunk, 9.31 kB gzip. Leaflet and the auditorium remain lazy-loaded. Vite continues to warn about the existing 883.36 kB auditorium chunk. |
| Git | Whitespace and object integrity checks passed. Local HEAD and the local `origin/main` tracking ref both point to the approved Module 10 checkpoint. The index is empty. |

Live SMTP and testing on physical mobile devices remain pending. The pre-existing local `CineView.code-workspace` is outside the module.

### Reproduce locally

```powershell
$env:NODE_ENV = 'test'
$env:DB_NAME = 'cineview_test'
npm.cmd run test:backend
npm.cmd run build:frontend
node frontend/tests/account-settings.browser.test.js --artifacts
node frontend/tests/run-browser-e2e.js
node --test frontend/tests/auditorium.test.js
node frontend/tests/auditorium.browser.test.js --camera-regression
git -c core.safecrlf=false diff --check
```

Set `PUPPETEER_EXECUTABLE_PATH` to the installed Chromium binary if Puppeteer cannot find it. Run browser suites that create public film or showtime fixtures sequentially so one suite's fixtures cannot affect another's catalogue assertions.

## Administrator access and shared notifications refinement

- Administrators on the customer site get Admin Panel, My Account, My Bookings, Preferred Cinema and Sign Out in the shared profile menu. My Bookings and Preferred Cinema already use the authenticated account's ownership and preference rules. This refinement uses those permissions as-is.
- Both roles use the same personal-information, private avatar, email, password and session endpoints. The account workspace identifies administrators, and the admin portal header uses the same current profile state and avatar as the customer navbar. Only customers can check deletion eligibility or delete their account. The backend enforces the customer role at the route and during the deletion transaction.
- The existing Module 10 toast markup, charcoal styling, icons, colors, positioning and animations now live in the application shell. Informational messages use a blue accent. Notifications survive route changes and move into the topmost registered dialog when needed. The stack deduplicates repeated notices. Success and informational messages dismiss automatically. Customer action errors and warnings use longer timers, and the admin retry and error notices retain manual dismissal.
- Migrated registration, sign-in and sign-out, seat selection, seat hold expiry, checkout, cancellation and refunds, ticket downloads, preferred cinemas and account operations. Inline field errors, reservation countdowns, blocking alerts and confirmation dialogs remain in place.
- A 3D regression exposed that the countdown rounded down and could fire up to a second early. The countdown now announces expiry once the recorded deadline is reached, and seat-map refreshes disregard holds that have already reached that deadline.
- Updated the account routes and services, shared notification component and stylesheet, auth and preference providers, both navigation headers, affected account and booking views, and the corresponding backend and Chromium regression tests. The refinement uses migration 015 as applied.

### Refinement screenshots

- [Administrator profile dropdown](screenshots/module-11-refinement-administrator-dropdown.png)
- [Administrator personal information](screenshots/module-11-refinement-administrator-account.png)
- [Synchronized admin portal profile](screenshots/module-11-refinement-admin-portal-profile.png)
- [Toast stack in the admin portal](screenshots/module-11-refinement-admin-portal-toasts.png)
- [Verification toast inside the email dialog](screenshots/module-11-refinement-verification-toast.png)
- [Mobile profile notification](screenshots/module-11-refinement-mobile-toast.png)

### Refinement verification

- All 98 backend tests passed on `cineview_test`. The new administrator regression exercises profile and avatar updates, foreign-account avatar rejection, email verification, password changes, global revocation, and retained admin access. Administrator deletion and eligibility requests return 403.
- Chromium verified both roles, the administrator's synchronized avatar and name, the menu order and destinations, and the hidden administrator deletion action. It also checked toast deduplication, stacking, dismissal, persistence during navigation, computed style parity, dialog rendering and mobile viewport bounds.
- All 68 customer browser checks passed against the final production build. They cover registration and sign-in, guest booking redirects, seat holds, declined and successful payments, checkout recovery, ticket PDFs, QR verification and cross-account protection.
- Admin operations, business reports, Phase D, cinema discovery and cinema-based booking suites passed. These cover the original admin screens and toast behavior, cancellation and refunds, public QR invalidation, preferred-cinema isolation, and 2D/3D cinema booking.
- The 3D chair-interaction regression passed after the countdown fix. It checks that the expiry notice appears at or after the saved deadline, checkout is disabled, and PostgreSQL releases the held seats. All eight auditorium unit checks also passed.
- The final production build and Git whitespace and integrity checks passed. Account settings remain lazy-loaded at 32.12 kB (9.46 kB gzip). Vite continues to warn about the existing 883.36 kB auditorium chunk. Browser email checks used the test transport, and mobile checks used Chromium emulation.
- Automated database writes used only `cineview_test`. The development application was available for manual review at [localhost:5173](http://localhost:5173).

## Floating Capsule notification redesign

`frontend/src/components/Toasts.jsx` and `frontend/src/styles/toasts.css` render notifications for the entire application. The capsule uses one message, four status icons, a close button and an optional Retry action. Desktop placement is below the header and mobile placement is centered above the safe-area inset. Success and information last four seconds by default. Warnings and errors can stay longer, and critical conflicts and Retry notices can remain open. Hover and keyboard focus pause the remaining time. The same notifications can move into native dialogs or between routes without restarting their timers. The capsule body lets clicks through to underlying controls, and the open report export menu stays above the stack.

### Notification audit

| Area reviewed | Capsule coverage |
| --- | --- |
| Registration and authentication | Sign-up and sign-in completion, unsuccessful submissions, logout, and sign-out confirmation failures. |
| Cinema discovery and preferences | Set, replace and remove preferred cinema for guests and authenticated accounts. Save failures use the same capsule. Discovery load errors, permission guidance, distance availability and map fallback stay with the affected controls. |
| Seat map, auditorium and checkout | Seat limits and availability, failed holds, release, expiry, declined payment, payment failure and success. Countdown, loading and recovery states stay visible where needed. |
| Bookings, downloads and public verification | Cancellation and simulated refund, cancellation failure, booking-reference copy, PDF download, sharing and clipboard failures. Ticket validity, booking status and refund amounts remain part of the ticket or booking record. |
| Customer and administrator account settings | Profile changes, picture upload and removal, email verification and resend, password changes, all-session sign-out and customer deletion. Transient save, security and deletion service failures use capsules. Input errors, current-password validation and deletion eligibility remain inline. |
| Admin cinema operations | Movie, cinema, hall, seat and showtime saves, archive or deactivate outcomes, schedule conflicts, showtime cancellation, temporary location lookup outcomes and unavailable action responses. Blocked destructive actions and validation still appear with their confirmation or form. |
| Admin business workflows | Account status updates, booking ticket/PDF actions, users CSV and analytics CSV/PDF export, and export Retry. Dashboards, listings and report load states retain local recovery controls. |

The audit covered routes, components, API clients, server controllers and the shared error handler. The app has one toast provider and no separate toast library or browser `alert`, `confirm` or `prompt` calls. Unsaved-change navigation protection still uses the browser's native unload confirmation. Validation, persistent errors, trailer and WebGL fallbacks, booking countdowns and confirmation dialogs retain their existing roles. Removed the old toast progress strip, side stripe, split message markup and the duplicate copy confirmation icon.

### Capsule verification and screenshots

- Chromium checked all four statuses, computed colors and capsule geometry, long-message wrapping, duplicate prevention, stacking, route persistence, manual and automatic dismissal, hover and keyboard-focus pause, native dialogs, and reduced motion. Controlled failures included a refused location request and unavailable sign-in and password-change responses.
- All 68 customer browser checks passed. Admin operations, cinema location and the Phase D suite passed, including cancellation, refunds and QR invalidation. The 3D chair-interaction suite passed, including 2D/3D synchronization, competing holds, mobile touch, checkout, QR tickets and expiry.
- The admin business suite verified back-to-back CSV and PDF downloads while a prior capsule was visible, and a successful Retry after a simulated PDF export failure.
- The production build and Git whitespace checks passed. Vite retains its existing auditorium bundle-size warning. Tests used `cineview_test` for writes and emulated mobile viewports. The development database and schema were untouched.
- [Customer website capsule](screenshots/module-11-capsule-customer.png), [admin portal capsule stack](screenshots/module-11-capsule-admin.png), and [mobile capsule](screenshots/module-11-capsule-mobile.png).

### Password autofill and credential handling

- Current and new password fields use standard autocomplete hints and start empty and masked. Closing a dialog discards its fields. Submission reads the form values so autofill can work independently of React change events.
- Account APIs expose safe profile data and PostgreSQL stores bcrypt hashes. Express parsing diagnostics omit request bodies that could contain credentials.
- All 14 backend account tests passed on `cineview_test`. Chromium verified masking, close and reopen behavior, and simulated autofill. Third-party password-manager extensions remain unverified.
