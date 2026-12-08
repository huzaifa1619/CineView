# Module 9 Phase C.1 — Admin cinema location management

**Implemented. Awaiting manual review.**

The existing Add Cinema and Edit Cinema dialogs now include an optional public phone number, a Leaflet location picker, editable coordinates, and facilities checkboxes. New venues and venues without coordinates show a regional map without a pin. Saved points open at their stored location. A map click, marker drag, or manual entry updates the draft. **Use My Current Location** requests browser permission when pressed and updates only the draft. **Clear Location** clears both axes. The admin must choose **Save** to make any change persistent.

The two-column form stacks at smaller widths and keeps the original native dialog, cinema fields, image upload, status, discard prompt and save/cancel actions. The picker uses the same Leaflet tiles, attribution, marker CSS and facility icons as the public page. Existing custom facilities are shown and kept unless unchecked.

## Files

- `frontend/src/pages/admin/AdminCinemasPage.jsx` and `frontend/src/styles/admin.css`
- `frontend/src/components/admin/CinemaLocationFields.jsx` and `frontend/src/components/CinemaMap.jsx`
- `frontend/src/utils/cinemaFacilities.js` and `frontend/src/pages/CinemaDetailsPage.jsx`
- `frontend/tests/admin-cinema-location.browser.test.js`

The existing Phase A endpoints receive multipart changes. Blank phone or coordinate values explicitly clear saved values, omitted values are preserved on edits, and facilities are serialized as a JSON array. Existing backend phone validation, authorization and booking integrity protections remain in use. There is no additional migration or dependency.

## Verification

- The production build and Git whitespace check passed. Vite reported its chunk-size warning for the main and auditorium bundles.
- Targeted Chromium coverage passed against local `cineview_test`. It verified Add and Edit, map click and marker dragging, coordinate entry and range validation, geolocation grant and denial, a tile outage, Escape and focus restoration, optional-field clearing, checkbox persistence, custom facility preservation, and multipart artwork upload. The saved venue appeared on the public cinema page and produced a distance in Nearby Cinemas. Guest and customer admin requests were rejected with 401 and 403. Fixture accounts, venue and uploads were removed during cleanup.
- The desktop captures use a temporary fixture venue and mocked tiles. Live tile availability, real browser permission prompts, and physical-device touch gestures remain for manual review.

[Add Cinema](screenshots/module-9-phase-c1-add-cinema.png) · [Edit Cinema](screenshots/module-9-phase-c1-edit-cinema.png)

The Phase A–C changes and this work remain uncommitted over `1da315afb927ebf47b000526c3fe58eff6ed5f48`. Testing made no writes to the development database.
