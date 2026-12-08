# Module 9 Phase C — Cinema details and map

**Implemented. Awaiting manual review.**

The public `/cinemas/:id` route loads cinema metadata from `GET /api/cinemas/:id`. Nearby Cinemas now links directly to that route. On desktop the page places the existing cinema image, venue details, and map and directions in three columns. The sections stack on small screens. Home and the previous page provide return paths. Phone and facilities are displayed only when supplied, with clear empty states. The Now Showing section belongs to Phase D.

## Files and dependencies

- New `frontend/src/pages/CinemaDetailsPage.jsx`, `frontend/src/components/CinemaMap.jsx`, and `frontend/src/components/CinemaMap.css`.
- Updated `frontend/src/routes/AppRoutes.jsx`, `frontend/src/components/NearbyCinemas.jsx`, `frontend/src/services/showtimeService.js`, `frontend/src/utils/cinemaDistance.js`, and the targeted `frontend/tests/nearby-cinemas.browser.test.js`.
- The frontend manifest and lockfile pin Leaflet **1.9.4** and React Leaflet **4.2.1**. Its transitive core is **2.1.0**, and the existing React and React DOM are **18.3.1**.

## Map behavior

The page lazy-loads Leaflet only for a valid coordinate pair. The built map chunk is 154.41 kB minified and 45.30 kB gzip. The map uses a crimson marker, zoom controls and desktop drag. Mouse-wheel zoom is disabled. Coarse-pointer devices can scroll the page with one finger, with zoom controls and Leaflet's two-finger gestures available.

The browser requests only visible-area tiles from the standard HTTPS endpoint. It uses normal HTTP caching, an origin referrer and visible attribution. The tile source can be adjusted at build time with `VITE_CINEMA_TILE_URL` and the matching `VITE_CINEMA_TILE_ATTRIBUTION`. [OpenStreetMap tile usage policy](https://operations.osmfoundation.org/policies/tiles/)

Google Maps opens in a new tab with the cinema's stored coordinate pair or complete address as its destination. The link leaves the origin unspecified, and the cinema page does not request browser location. [Google Maps URL documentation](https://developers.google.com/maps/documentation/urls/get-started)

## Verification and review

- The production build passed with Vite's chunk-size warning for the main and auditorium bundles. Leaflet and its stylesheet are separate chunks.
- Chromium passed guest and customer access, nearby-popup navigation, refresh and direct links, contact and facilities, marker rendering, drag pan, zoom, attribution, and directions with either a coordinate pair or a complete address. It also checked missing metadata, unavailable tiles, loading, invalid IDs, service errors, movie search, My Bookings navigation and a 375 px layout. Desktop drag was verified after isolating it from the preceding zoom animation.
- A read-only API check confirmed that the listing and all five active details agree on local development and all five coordinate pairs remain null. Browser map evidence used controlled cinema records and synthetic tiles. Live tile delivery, opening Google Maps externally and physical-device gestures remain for manual review.

Run `npm.cmd --prefix frontend run build` and `node frontend/tests/nearby-cinemas.browser.test.js --screenshots` using a supported Chromium binary.

- [Desktop with interactive map](screenshots/module-9-phase-c-map-desktop.png)
- [Desktop without coordinates](screenshots/module-9-phase-c-without-coordinates-desktop.png)

Working-tree changes remain uncommitted over `1da315afb927ebf47b000526c3fe58eff6ed5f48` alongside the Phase A and B changes. The pre-existing workspace file was left alone.
