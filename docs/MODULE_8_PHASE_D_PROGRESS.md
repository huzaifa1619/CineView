# Module 8 Phase D progress

**Module 8 — Phase D: User-approved.**

## Starting point

Reviewed the Phase A–C handoffs and the existing seat map, reservation service, 3D preview, chair renderer and checkout. Phase C's camera controls, geometry and screenshots are the baseline. The booking page owns availability, the five-minute hold and the checkout route. Phase D will pass that same state and its actions through to 3D.

## Verification

The production build passed. The lazy 3D chunk is 883.07 kB minified and 239.27 kB gzip. All 77 guarded backend tests and eight camera/layout tests passed. Four essential production Chromium workflows passed on local `cineview_test`.

- 2D and 3D selection and deselection agree. Mixed Standard/VIP prices add to the displayed PKR total and the original expiry persists.
- The six-seat limit holds. A second account's competing claim caused a server HTTP 409, and the 3D panel refreshed to the held status.
- Checkout used the same reservation. The simulated payment yielded a confirmed booking and QR ticket with the same seat IDs and prices.
- An isolated 3D-selected hold expired inside the open preview, released the seat and disabled checkout.

## Implemented

- The booking page supplies both interfaces with the same seat records, five-second availability refresh, existing hold, mutation handlers and checkout route. In-flight polling cannot overwrite a newer mutation result. Checkout verifies the live hold ID, expiry and selected seat IDs before navigation.
- Overview hover and tap use the existing camera and chair coordinates. One ray tests the seat and back volumes against the nearest chair. A movement threshold and pointer tracking distinguish chair taps from orbit drags and pinch gestures.
- The upholstery stays intact. A single instanced batch of rear chair accents shows current availability and hover state, with crimson for the current hold. The seat picker and panel show the same live status in text.
- The booking panel displays the previewed seat, real category and PKR price, select/deselect, selected IDs and total, the existing countdown, and checkout. On mobile the selected-seat list and timer are collapsible.
- This phase uses the existing reservation, checkout, payment and ticket endpoints. No schema change or dependency was introduced.

## Deferred

- Full customer, administrator and trailer browser regressions.
- The expanded Phase C camera, artwork and WebGL-fallback browser pass. The first expanded run stopped during the software-rendered camera reset check. Its replay remains available under `--camera-regression`.
- Direct pointer hover, chair hit targets, orbit drag suppression, touch and the mobile summary need further browser validation. The first projected hover did not resolve to the expected chair in Chromium. The essential run exercises booking through the searchable seat picker.
- The six formal Phase D screenshots, physical-device review and broader performance profiling. The runner can capture the six views with `--phase-d-screenshots`.

Implementation files are `SeatSelectionPage.jsx`, `AuditoriumPreview.jsx`, `AuditoriumScene.jsx`, `SeatPreviewPicker.jsx`, and the new `ChairInteraction.jsx`, `AuditoriumBookingPanel.jsx` and `seatAvailability.js`. Run the essential flow with `node frontend/tests/auditorium.browser.test.js` after the production build. The booking scenario is in `frontend/tests/auditoriumBooking.scenario.js`.

Phase E verified direct chair picking, touch interaction and checkout in Chromium. The user subsequently approved Phase D as part of Module 8. Follow the [Phase E handoff](MODULE_8_PHASE_E_PROGRESS.md) for remaining verification.
