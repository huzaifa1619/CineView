# CineView final pre-deployment audit

12 December 2026. Recovery checkpoint `b66237d5f139924318fd92c0892adede275073b5`. The local audit is complete and user-approved. Automated database writes were isolated to the loopback `cineview_test` database. The audit opened development PostgreSQL in a read-only transaction.

## Security findings and fixes

| Area | Finding and disposition |
| --- | --- |
| Dependencies | Updated bcrypt from 5.1.1 to 6.0.0 to remove the vulnerable `node-pre-gyp` and `tar` installation chain. Updated React Router DOM from 6.30.6 to 7.18.7 for Router advisories covering path matching, redirects and SSR hydration. CineView is a browser-only SPA. [bcrypt release](https://github.com/kelektiv/node.bcrypt.js/releases/tag/v6.0.0) · [Router redirect advisory](https://github.com/advisories/GHSA-wrjc-x8rr-h8h6) · [Router matching advisory](https://github.com/advisories/GHSA-x8j4-g9rr-8j87) |
| Auth and abuse | Added a signup limit of 15 requests per IP per 15 minutes. Kept the login limit of 10 and QR limit of 60 in the same window. Cap email length before validating it. Added an explicit trusted-proxy allowlist so a verified ingress can supply the client IP. The default trusts only the direct connection. [Express proxy configuration](https://expressjs.com/en/guide/behind-proxies/) |
| Session and private data | Auth and authenticated API responses now use `Cache-Control: no-store`. Production rejects invalid HTTPS origins and example or undersized JWT signing secrets. Kept signed, expiring cookies with server-side session checks, session revocation and database-derived roles. Unexpected production diagnostics exclude request bodies, SQL error details and raw exception messages. Generic 404 responses omit request URLs. |
| CSRF and navigation | Production uses the configured HTTPS client origin for mutation requests. Local development origins remain for local runs. Mutation requests still require the custom CSRF header. Customer auth redirects reject control characters, backslashes and ambiguous normalized paths while accepting internal booking targets. |
| SQL, XSS and uploads | Reviewed dynamic query builders for parameterized user values and fixed sort or predicate choices. Application UI renders catalogue and account text through React, and CSV export guards spreadsheet formulas. Artwork upload is admin-only with MIME, extension, size and image-content checks. Avatar upload decodes and re-encodes private images with pixel limits. PDF image resolution confines files to the intended directory. |
| Booking, payments and accounts | Existing owner scopes, active-session checks on booking writes, locks, uniqueness constraints and price snapshots remain. Refunds and availability derive from stored records. The payment flow is a simulation with allowlisted demo inputs. Account deletion revokes access and anonymizes the customer row while preserving financial history. Administrator self-deletion remains prohibited. |
| Ticket verification | Private ticket and booking endpoints require ownership. Public verification uses a high-entropy token, limits requests, omits customer identity and recognizes expired or cancelled tickets. Treat verification URLs as bearer links in hosting logs. |
| Credentials | Scanned tracked text and configuration against local secret values and common credential formats with redacted output. Also scanned 50,082 added lines from local Git refs and historical paths, and 71 built HTML, JS and CSS assets for local secrets. All scans returned zero findings. Historical screenshot pixels, provider-side records and host logs are outside this scan. |

The limiter store is process-local. Keep one serving instance at launch and verify ingress behavior. Before adding replicas, coordinate shared throttling and storage. Public registration still reports a duplicate address according to the existing UX. Distributed abuse testing and independent penetration testing remain pending. Local production-configuration checks passed for HTTPS validation, cookie attributes, trust boundaries, CSRF origin handling, diagnostic redaction and redirect normalization.

### npm audit

Registry checks covered both lockfiles and both the full and `--omit=dev` trees after the upgrades. The final result was zero advisories at every severity in each package.

| Package | Before, full | After, full | After, production |
| --- | --- | --- | --- |
| Backend | 5 affected packages, including 1 critical, 2 high and 2 moderate | 0 | 0 |
| Frontend | 2 affected packages, including 1 high and 1 moderate | 0 | 0 |

## Performance and code quality

Cold Chromium runs used production assets, a controlled API response and an empty browser cache. Sizes are sums of JavaScript responses, with gzip computed at the same settings for both builds. They exclude CSS and images. These measurements describe transfer size and request counts, not network latency or Core Web Vitals.

| Route or chunk | Before raw / gzip | After raw / gzip | JS requests before → after |
| --- | ---: | ---: | ---: |
| Homepage | 449.51 / 126.94 kB | 327.20 / 103.98 kB | 1 → 1 |
| Movies | 449.51 / 126.94 kB | 331.84 / 105.97 kB | 1 → 2 |
| Login | 449.51 / 126.94 kB | 334.79 / 107.82 kB | 1 → 7 |
| Auditorium, on demand | 883.36 / 239.40 kB | 883.47 / 239.45 kB | Deferred in both builds |
| Leaflet, on demand | 155.12 / 45.56 kB | 155.12 / 45.56 kB | Deferred in both builds |

Lazy customer routes reduce cold homepage JavaScript by about 27% raw and 18% gzip. Deep links request their own chunks. The route-level loading state uses the existing palette. React Router's transition scheduling initially dropped characters from URL-controlled search fields. The application retains synchronous router updates and both search pages passed a rapid-typing browser check. The admin, account, Leaflet and WebGL boundaries remain lazy.

Homepage API requests remained at five, covering authentication, genres, featured titles and the two distinct catalogue groups. Catalogue remained at three and login at one. Checkout and seat requests still use server-authoritative inventory. The existing seat polling cadence and server locks were preserved. The audit found no measured case that justified a new cross-route cache or a reservation protocol change.

Rollup attribution before minification shows roughly 1.99 MB of Three.js rendered module code in the auditorium chunk, then 95.7 kB of the reconciler, 65.0 kB of CineView code and 63.6 kB of React Three Fiber. The minified scene still produces the original size warning. The renderer and scene are requested together on first 3D entry, so splitting their files alone would add requests without demonstrated transfer savings. The scene keeps demand rendering, a capped pixel ratio, instance-based chair work and the same rendering quality. Pointer, timer, media query, WebGL context and object/texture cleanup paths were reviewed. SwiftShader recorded zero draws during a 450 ms stationary Seat POV sample. Physical GPU memory and thermal behavior remain to be measured.

Offscreen poster images use lazy loading and the hero's visible artwork loads eagerly. The bundled 585.73 kB cinema background remains an opportunity for a future visual-quality comparison. No approved artwork was recompressed in this audit. Removed the unused booking placeholder page and unused local root-package dependencies from the two application manifests and lockfiles.

## Database integrity and query review

- Read-only development check on `cineview` at loopback PostgreSQL 19.0 verified all 16 ledger entries and 29 validated foreign keys. Counts were 358 showtimes, 16 bookings, 20 payments, 36 reservations, 1,074 showtime seat prices, 33 hall-category prices and five users. The snapshot, seat/showtime relationship, succeeded-payment reconciliation and duplicate occupied-seat checks found zero violations.
- A local read-only sample of the upcoming-showtime query used `idx_showtimes_movie_start` and ran in 0.518 ms. A ticket lookup ran in 0.094 ms, using a sequential scan for the small bookings table even though a unique token index exists. Existing indexes support user and booking lookups, active holds, timestamps and showtime overlap checks. These figures describe the local data set. Production-size search, reports and lock contention need staging benchmarks.
- Reviewed migrations 001–016, including the `btree_gist` extension and overlap exclusion, reservation and payment constraints, user/session relationships, original venue snapshot and booking-format snapshot. Checked exact ledger filenames, `btree_gist`, both enabled booking snapshot triggers and the stored format values on development. PostgreSQL can plan differently after larger data loads. Keep statistics current and use `EXPLAIN (ANALYZE, BUFFERS)` on representative read queries before adding indexes.

| Migration series | Release data covered |
| --- | --- |
| 001–003 | Users, movie catalogue, genres and catalogue metadata |
| 004–007 | Cinemas, halls, scheduling, seats, holds, bookings, simulated payments and QR tokens |
| 008–010 | Admin fields, artwork framing, cancellations and refunds |
| 011–014 | Cinema location fields, venue snapshots, preferred cinemas and title-logo positioning |
| 015–016 | Account settings and sessions, and booking screening-format snapshots |

## Regression and responsive review

| Suite | Result and coverage |
| --- | --- |
| Backend `npm --prefix backend test` | 102 passed across 13 suites. Covered signup and login, account deletion and anonymization, CSRF, authorization, location and preferences, artwork, all formats, booking constraints, hold concurrency and expiry, simulated payments, cancellation/refunds and report/ticket output. Added checks for registration throttling, overlong email inputs and no-store auth responses. |
| Customer Modules 1–6 | 68 Chromium checks passed across the existing combined run and Module 1 recheck. Covered login, registration, catalogue and image loading, trailers, live showtime selection, seats, countdown, payment decline and success, booking history, ticket PDF downloads, and public QR status. |
| Account, cinema discovery, cinema booking and trailers | All four browser suites passed. Verified account and administrator settings, password masking/autofill behavior, test email delivery, session revocation, avatars, Floating Capsules, preferred-cinema isolation, Leaflet fixture tiles, cinema-scoped showtimes and checkout. YouTube success/unavailable behavior used a controlled player. |
| Admin Layout, Dashboard, Cinema Location, Operations, Business and Phase D | All six passed. Covered the seven admin sections and dedicated editors, roles, protected writes, navigation, artwork and facilities, bulk seats, venue snapshots, screening conflicts, historical refunds and real PDF/CSV browser downloads from test data. |
| Module 12 browser | Passed hall format controls, scoped badges, guest login returns, deep links, search and pagination, Back and Forward, scroll restoration, reservation expiry and owner isolation, duplicate-payment handling and QR format labels. |
| Auditorium | Eight layout/camera unit checks and the full browser camera regression passed. Covered direct hover/click and touch hit testing, drag suppression, mobile Seat POV, lazy loading, WebGL fallback, seat/pricing continuity, competing holds, checkout and QR tickets. |
| Production build and Git | Vite 6.4.6 production build passed with the expected deferred auditorium size warning. Git whitespace passed for the diff and new report. |

Desktop checks used 1280×720, 1366×768, 1440×900 and 1920×1080. Mobile checks used 360×800 and 390×844, with the existing 375 px customer and tablet checks also run. The automated cases exercised route-specific loading, empty and error states, keyboard focus, table-local scrolling, image fallbacks and unexpected page errors. A separate controlled visual review examined 16 desktop admin screens and five mobile captures. A mobile pass at both sizes verified no page overflow on all seven admin sections and nine workspaces or detail routes. Public and protected customer screens were exercised by the booking, ticket, account and discovery suites. A formal accessibility conformance review is still pending.

The first run reproduced lost search keystrokes during the Router upgrade. The synchronous router setting fixed this in both catalogue entry points. Lazy route rendering also exposed browser tests that clicked before the new page was ready. Their selectors now wait for the destination content, and the affected checks passed on the production build. Automated mail, map tiles and trailer checks use controlled delivery, so live provider checks remain on the staging checklist.

## Deployment requirements

### Recommended architecture

Use one HTTPS origin. A reverse proxy serves `frontend/dist`, routes `/api/` and `/uploads/` to the Node backend, and serves `index.html` for client-side routes such as `/movies/…`, `/admin/reports`, `/account/security` and `/verify-ticket/…`. Keep API and upload 404s in their own routes. Cache fingerprinted static assets and revalidate `index.html`. Preserve the backend no-store headers. Terminate TLS at the edge, forward only trusted client metadata, and keep the backend port off the public network. Check cold direct links and refreshes on the actual host.

Build from the repository root using `npm ci --prefix frontend` and `npm run build:frontend` with production `NODE_ENV`. Install runtime dependencies with `npm ci --prefix backend --omit=dev` and run `npm --prefix backend start`. Use the tested Node 22 line and keep `shared/` and `frontend/public/` on the runtime filesystem. Backend PDF generation uses the packaged source poster paths. Prefer a single Node instance on persistent storage with PostgreSQL in the same region. An initial sizing estimate is 1 vCPU and 1 GB RAM for Node, excluding PostgreSQL. Benchmark simultaneous bcrypt work, uploads and PDF exports before choosing final capacity. The user's browser renders Three.js.

| Settings | Production requirement |
| --- | --- |
| `NODE_ENV`, `PORT`, `CLIENT_URL`, `PUBLIC_APP_URL` | Set `NODE_ENV=production` and the hosting-assigned port. Set both URLs to the canonical HTTPS origin. API QR links use `PUBLIC_APP_URL` and must be resolvable from a separate device. |
| `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `PGSSLMODE` | Use a dedicated runtime PostgreSQL role, private connectivity or TLS with `verify-full`, and a DNS hostname covered by the certificate. Install a trusted CA if needed. Budget ten pooled connections per Node process plus operational capacity. Provision migration authorization separately. [node-postgres TLS](https://node-postgres.com/features/ssl) |
| `JWT_SECRET`, `JWT_EXPIRES_IN`, `BCRYPT_ROUNDS`, `TRUST_PROXY` | Use a private, randomly generated signing secret with at least 32 bytes. Plan rotation and reauthentication. The expiry defaults to `1d`, cookies last one day and bcrypt defaults to cost 12. Configure `TRUST_PROXY` with only the actual ingress addresses or subnets. A same-host proxy can use `loopback` with the backend firewalled. [Express trusted proxies](https://expressjs.com/en/guide/behind-proxies/) |
| `CINEVIEW_UPLOADS_DIR`, `CINEVIEW_AVATAR_DIR` | Mount persistent writable paths with separate access. Publish only `/uploads`. Keep avatar storage outside that public path, including after symlink resolution. Back up both directories with the database and verify stored paths after restoration. |
| `SMTP_HOST`, `SMTP_PORT`, `SMTP_SECURE`, `SMTP_FROM`, `SMTP_USER`, `SMTP_PASSWORD` | Use `smtp.gmail.com` with port 465 and implicit TLS or port 587 with STARTTLS. Use a dedicated Google account with 2-Step Verification and an app password where permitted. Store credentials server-side. Verify outbound SMTP, actual inbox delivery, resend timing and reporting through the approved provider before launch. [Google app passwords](https://support.google.com/accounts/answer/185833) |
| `VITE_CINEMA_TILE_URL`, `VITE_CINEMA_TILE_ATTRIBUTION` | Optional public build settings. Preserve provider attribution, cache behavior and referer policy. Avoid prefetch and confirm usage terms under expected traffic. Store no secrets in `VITE_` values. [OpenStreetMap tile policy](https://operations.osmfoundation.org/policies/tiles/) |

At the web boundary, apply HTTPS redirects and HSTS, preserve exact-origin CORS and `Secure`, `HttpOnly`, `SameSite=Lax` cookies, and configure a frontend CSP against actual assets. Test the required YouTube domains and configured map origin before enforcing it. Send the origin to those providers and avoid logging verification tokens, `/api/auth` bodies or simulated payment inputs. Confirm policy headers on the served HTML as well as API endpoints.

### PostgreSQL and restoration

Choose a managed PostgreSQL version compatible with the approved data, ideally the tested PostgreSQL 19 for a dump sourced from 19. Confirm `btree_gist`, the migration role's extension permission, TLS and connection limits. For a new host, restore only an approved data set or apply 001–016 on a clean schema with `npm run migrate` in a single migration job. Verify the target name, host, version and ledger. Preserve venue and format snapshots when moving existing bookings. Production seeding and migration are separate approvals.

Take encrypted, access-controlled PostgreSQL custom-format dumps with matching client tools and separately capture both persistent file stores. Maintain off-host copies and restore access for the authorized operator. Inspect the archive catalog and decode it fully. Rehearse restoring to a disposable compatible PostgreSQL instance before cutover, then reconcile row counts, ownership and foreign keys, artwork, avatars, booking totals and QR links. Provision database roles separately where the host requires it. Prefer managed recovery plus off-host logical dumps for durable service. This audit rechecked the Module 12 backup hash, all 19 table data entries and full decode. A hosted restoration drill remains pending. [PostgreSQL backup and restore](https://www.postgresql.org/docs/current/app-pgdump.html)

### Free-tier suitability

Free hosting is suitable as a limited demonstration with test users and demo payments. Render's free web tier has cold starts, ephemeral writable storage and blocked standard SMTP ports. Its free database expires. Railway's Free, Trial and Hobby tiers also block outbound SMTP, so Gmail SMTP cannot run there as configured. Neon offers a free PostgreSQL tier and `btree_gist`, but its free tier is a database option and supplies neither this Node application's persistent local files nor its SMTP connectivity. A persistent Node host with verified SMTP egress and a durable PostgreSQL plan is the recommended architecture for the complete application. Confirm limits and connection compatibility before choosing a plan. [Render free tier](https://render.com/docs/free) · [Railway SMTP limits](https://docs.railway.com/networking/outbound-networking) · [Neon plans](https://neon.com/docs/introduction/plans) · [Neon btree_gist](https://neon.com/docs/extensions/btree_gist)

## Remaining limitations and manual checklist

- On physical Android and iOS devices comparable to 360×800 and 390×844, test catalogue search, Back and refresh, permissions, avatar cropping and verification. Check legend, footer, touch targets, keyboard resizing and toast stacking. Repeat keyboard focus and announcements with desktop screen readers.
- On integrated and mobile GPUs, compare auditorium cold open, touch selection, rotation, resize, 2D fallback, repeated open/close and clean up after leaving. Record GPU memory, frame times, thermal behavior and battery impact. Preserve both chair hit testing and the search alternative.
- Complete an isolated booking from a cinema and from a movie, let a second reservation expire, decline and retry a simulated payment, then scan the issued QR with a separate camera. Cancel an eligible booking and verify the QR, refund view and audit trail.
- In host staging, check the real YouTube player and map tiles, SMTP delivery, HTTPS/cookies through the actual proxy, SPA and QR deep links, restart persistence, backup restoration and simultaneous checkout, upload and report traffic. Benchmark server RSS, p95 requests, SQL throughput and GPU use before changing resource limits.
- Use approved artwork and public cinema data. Review media usage rights and third-party privacy notices before broad public availability. Actual payment processing remains outside CineView's simulated flow.

## Changed files and Git status

- Backend manifests and lockfile. Server configuration and example environment, `app.js`, auth route, auth/CSRF/error/rate-limit middleware, input validator and auth tests.
- Frontend manifests and lockfile. `App.jsx`, `AppRoutes.jsx`, `main.jsx`, the safe redirect utility and removal of `BookingDemoPage.jsx`. Browser regression adjustments in `module1.browser.test.js`, `browser.test.js`, `account-settings.browser.test.js` and `admin-phase-d.browser.test.js`.
- This audit report. Before publishing the approved changes, local `main` and the fetched `origin/main` matched the recovery checkpoint. The pre-existing `CineView.code-workspace` is outside the publication scope. Deployment remains pending separate approval.
