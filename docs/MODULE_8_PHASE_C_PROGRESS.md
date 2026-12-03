# Module 8 Phase C progress

**Module 8 — Phase C: User-approved.**

## Starting point

- Reviewed the approved Phase A and B handoffs and source. The approved room, screen and chair models are the render foundation.
- Read-only verification on local development `cineview` found that CineView Centaurus Hall 2 (Dolby Atmos) has an 8 × 12 grid containing 96 stored cells. A6 (ID 146) and A7 (ID 147) are inactive chairs. Showtime 859's seat service and the scene layout produce exactly the same 94 active IDs as the database, with zero aisle cells. This explains the current count. No historical audit entry was inspected that could date the two deactivations.

## Design and next step

- Implemented pointer-captured mouse and touch drag with continuous yaw, bounded pitch, zero roll, and no translation. The camera uses elapsed-time damping and runs on demand. It uses the same seated field of view at every anchor. Seat and overview changes use a short blackout. Reduced motion skips the blackout and damping.
- The preview starts from the existing hold when present. The customer seat picker uses real hall labels, groups by row, searches, and supports keyboard navigation. The seat panel shows the existing category and showtime price. The 2D page continues to manage the hold and its expiry, and the dialog shows its countdown and end state.
- Moved the warm wall fill farther from the panels and lowered its intensity. Replaced exposed tier volumes with stepped carpet surfaces and inward-facing risers. Rear acoustic panels use the existing wall design.
- Eight camera and layout tests, 77 backend tests, and the production build passed. The first Chromium pass verified desktop rotation in five directions, touch drag and reset on a mobile viewport, seat changes, reduced motion, expiry inside the dialog, and WebGL and artwork fallbacks.
- Added ordered seat IDs to the existing private active-hold response. The order now survives a reload and uses the original reservation-seat insertion order. The final Chromium run verified the persisted order and captured the selector and floating controls from production.
- A follow-up Chromium run exposed an Escape focus issue. Escape could close the full preview if focus had moved from the search input to the picker button. The preview now handles Escape throughout the dialog while the picker is open. The browser test explicitly moves focus to the button and verifies that only the picker closes.
- The existing browser regressions passed across all six customer modules (68 checks), 17 administrator workflows and two mocked trailer workflows.
- The final auditorium rerun passed all five real Chromium workflow groups and refreshed all eight captures. It covered three configurations, fixed seat anchors, transitions, reduced motion, temporary hold expiry, artwork and WebGL fallbacks, and touch drag and reset in the built app. One earlier run stalled when returning to overview. The final run completed that path with event diagnostics and no unexpected browser errors.

## Implementation files

| File | Phase C change |
| --- | --- |
| `frontend/src/components/auditorium/seatedLook.js` | Yaw wrapping, pitch limits, screen angles and elapsed-time interpolation |
| `AuditoriumCamera.jsx` | Pointer input, orbit-mode handling, frame invalidation and reset |
| `AuditoriumScene.jsx` | Mode transitions, motion preference and floating controls |
| `SeatPreviewPicker.jsx` | Search, row grouping, current and held seats, keyboard and touch interaction |
| `AuditoriumPreview.jsx`, `frontend/src/pages/SeatSelectionPage.jsx` | Read-only hold handoff, countdown, expiry feedback and first-held-seat view |
| `auditoriumLayout.js`, `hallData.js`, `SceneParts.jsx` | Eye clearance, real showtime price, wall wash, rear acoustics and platform cutaway |
| `backend/src/services/seatService.js` | Ordered IDs for the signed-in user's existing active hold |
| `frontend/tests/auditorium.test.js`, `frontend/tests/auditorium.browser.test.js` | Camera math, five directions, touch, safe transitions, live expiry and real screenshots |
| `README.md`, `PROJECT_PLAN.md`, `PROJECT_PROGRESS.md`, `TEST_REPORT.md`, `docs/VIVA_NOTES.md` | Verification history and review instructions |

## Production size

| Lazy scene | Minified | Gzip |
| --- | ---: | ---: |
| Phase B | 867.34 kB | 234.02 kB |
| Phase C | 875.56 kB | 237.03 kB |
| Increase | 8.22 kB | 3.01 kB |

The new chunk includes the selector and camera controls. Vite reports its existing chunk-size warning. The production test verifies that the preview requests this code on opening. Chromium with SwiftShader recorded zero draw calls over a stationary 450 ms sample. A physical mobile device and hardware GPU were outside the automation run.

## Chromium screenshots

| View | Capture |
| --- | --- |
| Seat E7 facing the screen | [Default seated view](screenshots/module-8-phase-c-01-seat-facing-screen.png) |
| Seat E7 looking left | [Left](screenshots/module-8-phase-c-02-look-left.png) |
| Seat E7 looking right | [Right](screenshots/module-8-phase-c-03-look-right.png) |
| Seat E7 looking toward the rear | [Behind](screenshots/module-8-phase-c-04-look-behind.png) |
| Searchable row groups and current seat | [Seat selector](screenshots/module-8-phase-c-05-seat-selector.png) |
| Seat J7 with price, overview and reset | [Floating controls](screenshots/module-8-phase-c-06-floating-controls.png) |
| Softer wall lighting and stepped floor | [Overview](screenshots/module-8-phase-c-07-overview.png) |
| Studio Hall seat D4 at 412 × 850 | [Mobile POV](screenshots/module-8-phase-c-08-mobile-seat-pov.png) |

## Manual review

1. Sign in and open the seat map for a future screening. With no hold, choose **View in 3D** and open **Preview a seat**. Search for a real label or choose a seat by row.
2. Drag horizontally and vertically with a mouse or finger. **Reset view** returns your gaze to the screen and **Overview** returns to the hall. In the seat picker, use the arrow keys and Enter to choose a result and Escape to dismiss the picker.
3. Back on the 2D map, select two seats in reverse row order. Reopen the 3D preview to check that it starts at the first held seat. Switch views, verify the hold countdown keeps running, and close to confirm both seats are still in the hold.

## Next step

The user approved Phase C as part of Module 8 after manual testing. All Phase C fixture writes used local `cineview_test`. The development seat count was read-only.
