# Module 10 — Phase C Business Management & PDF Reports

Phase C and the PDF design refinement are user-approved. The approved admin shell, customer routes and migrations 011–014 remain in place.

## Implementation

- **Users** uses the shared management cards, initial-based avatars, compact status controls, quick filters and the existing advanced filters. The user details dialog still shows registration information and booking history. The existing authorization, activation and self-deactivation protections apply.
- **Bookings** distinguishes confirmed bookings, cancellations and temporary seat holds. The list preserves separate payment and booking statuses, portrait posters, cinema and hall information, PKT timestamps, search, sorting and pagination. The dedicated details route shows the saved venue snapshot, seat-price snapshots, simulated payments, refunds and existing ticket actions. Old query-string detail links redirect to the dedicated route. Returning through the page’s Back to bookings link restores the search, filters and page.
- **Reports & Analytics** shows gross payments, refunds, net simulated revenue, confirmed bookings, tickets sold, occupancy, booking status, payment attempt status and the existing cinema, movie and hall rankings. Tickets sold count the seats on currently confirmed bookings by booking date. Occupancy counts seats by screening date. Gross revenue and refunds retain the existing payment and cancellation date rules in Pakistan time.
- **Exports** use the same filtered database snapshot logic as the dashboard. The existing CSV keeps its original columns and summary rows and adds the new metrics and breakdowns. The A4 PDF uses PDFKit with the CineView reel, a white page, vector charts, repeating table headings, page numbers and a confidential footer. Both exports use date-based filenames and admin-only routes. They contain aggregate statistics and the PDF includes the requesting administrator’s name.

## Changes

| Area | Files or endpoints |
| --- | --- |
| Admin business UI | `frontend/src/pages/admin/AdminUsersPage.jsx`, `AdminBookingsPage.jsx`, `AdminBookingDetailsPage.jsx`, `AdminReportsPage.jsx` |
| Shared admin UI | `frontend/src/components/admin/AdminCharts.jsx`, `AdminFilterToolbar.jsx`, `AdminWorkspace.jsx`, `frontend/src/styles/admin.css` |
| Routing and report client | `frontend/src/routes/AppRoutes.jsx`, `frontend/src/services/adminService.js`, `shared/reportFormatting.mjs` |
| Report service and HTTP | `backend/src/services/adminReportService.js`, `adminReportPdf.js`, `backend/src/controllers/adminController.js`, `backend/src/routes/adminRoutes.js` |
| Verification | `backend/tests/adminIntegrity.test.js`, `backend/tests/adminReportPdf.test.js`, `frontend/tests/admin-business.browser.test.js`, `admin-dashboard.browser.test.js`, `admin-phase-d.browser.test.js` |
| New route | `/admin/bookings/:reference` |
| Report APIs | `GET /api/admin/reports`, `GET /api/admin/reports/export` for CSV, and `GET /api/admin/reports/export/pdf` for PDF |

Report filters are `startDate`, `endDate`, `cinemaId` and `movieId`. All three report endpoints use the same defaults, validation and Pakistan-time calculations.

## Verification

| Check | Result |
| --- | --- |
| Backend and PDF regressions | Six tests passed. Coverage included administrator and ticket authorization, concurrent account deactivation protection, filtered report totals and exports, invalid inputs, empty reports and pagination. |
| Business screens in Chromium | Passed account filters and deactivate/reactivate, protected account actions, booking detail navigation and back/refresh behavior, historical venue and seat-price snapshots, payment and refund amounts, and PKT date, cinema and movie filters. |
| Exports in Chromium | Verified real CSV and PDF downloads and their filenames, matching filtered totals, success toasts, guest and customer rejection, and the error toast through a simulated HTTP 503. |
| PDF rendering and print layout | Visually reviewed all eight rendered A4 pages across the downloaded sample (two), empty report (two) and long report (four). Verified repeated table headings, whole rows, page numbers and confidential footers. |
| Sample reconciliation | PKR 13,500 gross payments less PKR 2,500 in simulated refunds yielded PKR 11,000 net revenue. The result included five confirmed bookings, 11 tickets and 8.7% occupancy across three screenings. |
| Shared layout and dashboard | Chromium checks passed at 1280×720, 1366×768, 1440×900 and 1920×1080 at 100% zoom, with a 390×844 mobile spot check. The existing dashboard regression passed for navigation, profile/logout, authorization and lazy loading, and customer homepage access. |
| Production and Git | Vite production build passed. Git whitespace checks passed. |

Automated database writes were isolated to `cineview_test`. The comprehensive regression suites were outside this run.

## Review artifacts

The screenshots and the server-generated sample use isolated test fixtures.

| Desktop screen | Screenshot |
| --- | --- |
| Users | [Users management](screenshots/module-10-phase-c-users.png) |
| Bookings | [Bookings management](screenshots/module-10-phase-c-bookings.png) |
| Booking detail | [Booking detail](screenshots/module-10-phase-c-booking-detail.png) |
| Reports | [Reports & Analytics](screenshots/module-10-phase-c-reports.png) |

[Download the generated sample PDF](CineView-sample-analytics-report.pdf)

## PDF design refinement

- The A4 report now uses the original CineView reel, two-tone headings, crimson vector icons, tinted summary cards, a shaded booking trend, signed revenue bars, and donut charts with totals, counts and percentages. Occupancy tables use tiered badges, and performance rows show local portrait posters.
- The PDF alone queries the screening-format mix and the five most recent bookings using the same filtered database snapshot. Screening format counts use confirmed bookings by booking creation date in Pakistan time. Recent rows use the saved cinema name and omit customer identities, contact details, payment identifiers and QR tokens. The dashboard and CSV keep their existing datasets and calculations.
- Five targeted tests and the real Chromium export workflow passed. Every page of the populated, empty and 43-cinema database samples was rendered and reviewed, along with seven pages from renderer fixtures. Review covered repeated table headings, portrait and fallback images, long names, signed values and legends. The populated sample reconciled to PKR 13,500 gross, PKR 2,500 refunded, and PKR 11,000 net. Its format chart showed two 2D, two 3D and one IMAX booking.
- The populated sample runs to three pages so the hall ranking stays together. The empty sample uses two pages. The 43-cinema sample uses five pages. Setting `CINEVIEW_PDF_REVIEW_DIR` to an existing local output directory when running `frontend/tests/admin-business.browser.test.js` regenerates the samples against `cineview_test`. Missing or unreadable artwork, remote artwork, and PDFKit-unsupported formats such as WebP use the same local fallback.

## Known limitations

- Historical utilization uses current sellable hall capacity, consistent with the existing reports. Rankings retain the service’s existing six-movie and eight-hall limits. The cinema table can continue across as many pages as required.
- The PDF summarizes long chart ranges in consecutive groups of days. CSV retains daily data. PDF typography uses built-in Helvetica and is limited to its supported character set.
- Report comparisons require a nonzero prior-period baseline. Empty periods still export. Vite retains the existing size warning for the lazy 3D auditorium chunk.

Phase C required no schema changes or development database writes.
