# Module 10 Phase A — Admin design foundation and dashboard

**Implemented and user-approved.**

The seven existing admin routes inherit a charcoal and crimson shell with the original CineView logo, grouped navigation and a redesigned account dropdown. The desktop header retains View Customer Website, and the account menu offers it at every width. The mobile sidebar retains Escape and focus restoration.

The dashboard leads with the administrator’s name, four primary statistics, existing featured movie artwork, booking activity, recent confirmed bookings and quick actions. Date ranges and chart points use the existing dashboard API and Pakistan business dates. Percentage trends appear only when the API provides a supported comparison. Revenue, refunds, occupancy, active halls and holds, booking status, cinema and movie breakdowns, and upcoming screenings remain available below the main overview.

Manage Movie opens that movie’s existing editor. Add Movie, Add Cinema and Add Showtime open the existing dialogs, and Manage Users opens the existing directory. Recent booking references open their exact records through the existing Bookings view.

## Changed files and reusable foundation

- `frontend/src/components/admin/AdminLayout.jsx` and `frontend/src/styles/admin.css` establish shared layout, spacing, color, surface, focus and motion rules.
- `frontend/src/components/admin/AdminUi.jsx`, `frontend/src/components/admin/AdminWorkspace.jsx` and `frontend/src/components/admin/AdminCharts.jsx` provide admin-only buttons and form actions, section headings, statistics, loading, empty and error states, dialog and confirmation styles, chart labels and input styles. Existing shared tables, filters, badges and pagination remain the starting point for the next phase.
- `frontend/src/pages/admin/AdminDashboardPage.jsx` uses those components with existing data. `frontend/src/pages/admin/AdminMoviesPage.jsx`, `frontend/src/pages/admin/AdminCinemasPage.jsx` and `frontend/src/services/adminService.js` support links into existing dialogs.
- Browser verification is in `frontend/tests/admin-dashboard.browser.test.js` and `frontend/tests/admin-cinema-location.browser.test.js`.

## Verification

- The production build passed. Admin routes still produce separate lazy chunks, including the 12.14 kB dashboard chunk. The existing 883.36 kB auditorium chunk still triggers Vite’s size warning.
- The targeted Chromium dashboard test passed on the production build against local `cineview_test`. It verified KPI values against the API and booking totals against PostgreSQL, Pakistan-date chart points and range changes, featured artwork and movie selection, recent booking details, quick actions, all seven links and active states, profile and logout, and a 390 px viewport without page-wide horizontal overflow.
- Guests and customers were denied admin data and redirected by the existing route guard. The customer homepage and search loaded with no admin shell or admin page chunks. Temporary bookings, accounts and venue records were scoped to the test and cleaned up.
- The existing cinema location browser suite passed with the inherited shell, including multipart artwork, coordinate and facility edits, dialog focus and the customer cinema view. Git whitespace checks passed.

## Desktop screenshots

- [Admin dashboard](screenshots/module-10-phase-a-dashboard.png)
- [Administrator profile menu](screenshots/module-10-phase-a-profile.png)

Both captures use isolated test bookings and existing catalogue artwork. Featured cards depend on the catalogue’s configured featured movies. The recent bookings table scrolls within its panel at narrow widths. The existing management pages and customer interface received no redesign. Dedicated management forms remain part of Phase B.

Phase A was implemented over checkpoint `1fffc7bd597e33cadf3cda6ebf6f0133be6f35df` without a migration or development database writes.
