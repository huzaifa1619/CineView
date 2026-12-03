# Module 8 Phase A progress

## Checkpoint

- Started on a clean `main` at `660417f82635ceca6847d1b135f8c8ea333b5c5d`. Work remains uncommitted.
- Inspected the booking page, seat availability service, schema migration 005, admin hall creation and layout editing, showtime details, and project documentation. A read-only PostgreSQL census found 11 development halls, 60–140 active chairs per hall, and 20 explicit aisle cells in one hall. No duplicate grid cells were found.
- The seed code stores one-based coordinates. The admin layout generator stores zero-based coordinates and marks aisles inactive. The layout metadata needs to include these aisles and examine all records to determine the coordinate origin. Preserve the existing `seats` array contract.
- Confirmed React Three Fiber 8.18.0 accepts React 18 using `npm view`. Installing Three.js 0.175.0 and Fiber 8.18.0. Three.js already supplies the limited orbit control, so Drei is unnecessary.
- No migrations or development writes are required. The existing 2D booking page keeps ownership of availability, reservations, and checkout.

## Foundation implemented

- `backend/src/services/seatService.js` adds grid origins and explicit aisles alongside the original active seat list. `SeatSelectionPage.jsx` adds a read-only preview trigger. The dialog holds its own layout snapshot while the 2D booking page continues polling normally.
- `frontend/src/components/auditorium/` separates the input adapter, layout and camera math, scene parts, controller, and dialog. The preview uses WebGL 2, five instanced chair meshes, on-demand drawing, and a development-only POV selector. The aperture for the overview comes from interior-facing shell geometry.
- Installed the pinned dependencies and updated the frontend lockfile. `node --test frontend/tests/auditorium.test.js` passed four layout and camera tests. `npm.cmd run build` passed and emitted a separate 3D chunk. Vite reports its size above the default warning threshold.
- The full backend suite was started after verifying the loopback `cineview_test` connection. No development data has been written.

Files in the foundation include `backend/src/services/seatService.js`, `frontend/src/pages/SeatSelectionPage.jsx`, the frontend package manifest and lockfile, `frontend/src/components/auditorium/{hallData.js,auditoriumLayout.js,SceneParts.jsx,AuditoriumCamera.jsx,AuditoriumScene.jsx,AuditoriumPreview.jsx}`, and `frontend/tests/{auditorium.test.js,auditorium.browser.test.js}`. Documentation changes are in `PROJECT_PLAN.md`, `PROJECT_PROGRESS.md`, `README.md`, `TEST_REPORT.md`, and `docs/VIVA_NOTES.md`.

## Verification milestone

- `node frontend/tests/auditorium.browser.test.js --screenshots` passed in real Chromium with SwiftShader. Two test halls created through the admin service rendered 120 and 39 chairs with exact IDs, explicit aisles, and an inactive seating gap. The test compared actual rendered frames for four POVs, preserved the hold ID and expiry, checked the unsupported WebGL path, and verified the production chunk loads only on demand and hides the developer selector. Seven screenshots are in `docs/screenshots/` with the `module-8-phase-a-` prefix. Isolated database fixtures were removed.
- A separate read-only development census compared the seat API to the admin hall records for each of the 11 halls. All 1,040 IDs and directional anchors matched, with 20 explicit aisle cells. No development records or artwork were changed.
- Full backend regression passed 77/77. Customer, administrator and mocked trailer Chromium regressions were started serially against `cineview_test`. The production build passed with the 3D code in a lazy chunk.
- Screenshot review found the front-row view was cropped more than intended for the test screen. Adjusted the procedural front clearance and added browser assertions for orbit, zoom, and reset. Rebuild and recapture after the serial browser regressions finish.
- Existing customer, administrator and trailer regression runs exited successfully. Results were 68, 17, and 2 checks or groups respectively. The final four pure layout tests and the production rebuild passed. Vite warns about the 854 kB minified lazy 3D chunk (229 kB gzip).
- Headless shell stalled during the updated screenshot capture. The full Chromium rerun passed all four Phase A workflow groups and refreshed all seven screenshots, including the adjusted front-row frame. The overview orbit, zoom, and reset passed. The narrow production viewport rendered without developer controls or unexpected console errors.
- Final working-tree review is limited to Phase A source, tests, documentation, and screenshots. No commit, push, migration, or development write was performed. Remaining limitations are the procedural dimensions and materials, the dependence on WebGL 2 for 3D, and the fixed development-only seat viewpoints.

## Next step

The user manually reviewed and approved Phase A. The [Phase B progress log](MODULE_8_PHASE_B_PROGRESS.md) records the graphics and interface work built on this foundation. The seven Phase A screenshots remain available as historical evidence.
