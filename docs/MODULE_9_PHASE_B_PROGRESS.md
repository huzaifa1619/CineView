# Module 9 Phase B — Navbar and nearby cinemas

**Implemented and user-approved.** Phase C replaced the temporary inline cinema preview with the dedicated cinema route.

The customer navbar has an icon-only **Find Nearby Cinemas** button beside movie search. It opens a dark glass popup with a scrollable list, local cinema-name and city search, a manual city selector, and location controls. The trigger is available to guests, customers, and administrators on customer-facing pages. Escape and the close button restore trigger focus. Outside clicks dismiss the popup. Keyboard focus moves to the search input when the popup opens. The original navbar, homepage, account menu, and booking routes remain in place.

The popup loads the active catalogue from `GET /api/cinemas` on first open, reuses it within the mounted navbar, and retries failed requests on demand. Filters run locally. `View Cinema` uses `GET /api/cinemas/:id` and opens a compact inline preview with the existing address, public contact and facilities when supplied. There is no dedicated cinema route in this phase. Phase C can replace the inline action when its route is available.

The visual refinement uses a dark city listbox with keyboard selection and Escape focus restoration, a thin crimson-on-charcoal scrollbar, and tighter card spacing. When location succeeds and the catalogue has no mapped venues, the popup explains the missing map coordinates and points back to search and city filtering. Targeted Chromium checks covered these states and the desktop captures were refreshed.

Geolocation runs only after **Use current location** or **Refresh location** is selected. It handles denial, unavailable location, timeout and accuracy worse than 5 km. Haversine sorts mapped results by straight-line kilometers, marks the closest visible result and leaves unmapped venues without distance labels. Coordinates stay in component state, clear when the popup closes, and are never posted, logged or stored. Development cinema coordinates remain null, so the live catalogue can be searched or filtered by city while distances are unavailable. Browser geolocation also requires a supported secure context such as HTTPS or localhost.

## Files

- `frontend/src/components/Navbar.jsx` and new `frontend/src/components/NearbyCinemas.jsx`
- `frontend/src/services/showtimeService.js` and new `frontend/src/utils/cinemaDistance.js`
- `frontend/tests/nearby-cinemas.browser.test.js`, two desktop captures, and this handoff

## Verification

- `npm.cmd --prefix frontend run build` passed with Vite's chunk-size warning. The main and lazy auditorium bundles are above the 500 kB warning threshold.
- Headless Chromium served the production build with mocked APIs and geolocation. It exercised guest, customer and administrator navbar variants, movie search, bookings navigation and a 375 px viewport. Other checks covered opening, keyboard focus and Escape, outside-click dismissal, distance math and ordering, all four location fallback messages, manual filters, missing images and coordinate fields, loading, error and retry, empty results, inline detail and request reuse.
- The browser tests used controlled fixtures and made no development database writes. Actual browser permission dialogs and physical-device location accuracy remain for manual review.

Desktop browser captures use synthetic cinemas and distances.

- [Location granted and sorted results](screenshots/module-9-phase-b-nearby-desktop.png)
- [Permission denied with manual city filtering](screenshots/module-9-phase-b-manual-city-desktop.png)

Reproduce with `npm.cmd --prefix frontend run build`, then `node frontend/tests/nearby-cinemas.browser.test.js --screenshots` using the installed Chromium or setting `PUPPETEER_EXECUTABLE_PATH`. For manual review, open the customer homepage, try both location and manual city selection, then open a cinema and return to the list.

The working tree contains the existing uncommitted Phase A changes and the Phase B files above. The pre-existing untracked `CineView.code-workspace` was left alone. HEAD remains at `1da315afb927ebf47b000526c3fe58eff6ed5f48`.
