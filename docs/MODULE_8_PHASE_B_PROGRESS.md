# Module 8 Phase B progress

**Module 8 — Phase B: User-approved.**

## Starting point

- Phase A is user-approved and remains in the uncommitted worktree over Module 7 checkpoint `660417f82635ceca6847d1b135f8c8ea333b5c5d`. Its tests, scene contracts, and seven captures are preserved.
- Inspected the Phase A handoff, layout and anchor math, scene, WebGL wrapper, booking integration, showtime API, and browser runner. Phase B will leave booking mutations and storage alone.
- The chosen assets are original procedural geometry and locally generated textures, plus the movie backdrop CineView already exposes. No new third-party assets or dependencies are planned. Three.js remains MIT-licensed.
- Prior 3D build baseline is 854 kB minified and 229 kB gzip.

## Completed since the interruption

- Connected the procedural chair batches, architecture and screen to the existing preview. The full-viewport native dialog uses floating venue, seat and category controls. Overview orbit and zoom stay in place, and seat POV and chair inspection are available in development mode.
- Wired the existing showtime movie backdrop into a curved 2.35:1 screen. The image is contained at its original ratio. Missing or unreadable art leaves a neutral screen.
- Added instanced contact shadows, corrected intermediate stair placement for discontinuous aisles, and adjusted ceiling clearance for wide, shallow halls.
- Verified six layout tests, 77 backend tests, 68 customer Chromium checks, 17 administrator Chromium workflows and two mocked trailer workflows. The production build passed. Modules 1–5 passed under Chromium Headless Shell. Module 6 stopped during the shell run and passed all 14 ticket and account checks when rerun in full Chromium.
- The first Chromium run timed out looking for the reset button after zoom. The full Chromium rerun captured each verified frame once and passed all four WebGL workflow groups. Inspected the captured composition, seat styles, seat labels, screen sightlines and mobile layout.

## Rendering and files

| File | Responsibility |
| --- | --- |
| `frontend/src/components/auditorium/AuditoriumPreview.jsx` | Full-viewport modal, focus restoration and WebGL fallback |
| `AuditoriumScene.jsx`, `AuditoriumCamera.jsx`, `auditoriumLayout.js` | Floating controls, on-demand scene, physical seat anchors and framing |
| `chairDesign.js`, `CinemaChairs.jsx` | Category-selective geometry, instanced upholstery, seat-label atlas and contact shadows |
| `SceneParts.jsx`, `sceneTextures.js`, `CinemaScreen.jsx` | Dynamic architecture and stair treads, locally generated material textures, curved screen and art fallback |
| `backend/src/services/showtimeService.js` | Adds the existing `movie.backdropPath` to a showtime response |
| `frontend/tests/auditorium.test.js`, `frontend/tests/auditorium.browser.test.js` | Chair clearance, screen sizing and sightline assertions, three live Chromium hall configurations and captures |

Textures and geometry are original CineView source. Three.js and React Three Fiber are MIT-licensed. The movie image comes from the showtime’s existing same-origin backdrop. The verification captures use the existing Dune: Part Two promotional artwork in `frontend/public/images/movies/dune-part-two-backdrop.jpg`. The source asset’s reuse license was not established in this phase.

The seat parts, stair treads and LED fixtures use instanced geometry. A small contact shadow texture supplies floor depth, and the scene uses a fixed light rig without shadow maps or post-processing. The scene caps device pixel ratio at 1.5 and renders on demand. The room is a grid-based approximation. Screen art is static and limited to same-origin images.

## Browser evidence

| Capture | Screenshot |
| --- | --- |
| Full-viewport Grand Hall, 120 seats | [Overview](screenshots/module-8-phase-b-01-overview.png) |
| Standard cloth chair | [Standard](screenshots/module-8-phase-b-02-standard-chair.png) |
| Burgundy leather chair | [Premium](screenshots/module-8-phase-b-03-premium-chair.png) |
| Deep-purple leather chair with stowed footrest | [VIP](screenshots/module-8-phase-b-04-vip-chair.png) |
| Front row A7 | [Front POV](screenshots/module-8-phase-b-05-front-pov.png) |
| Middle row E7 | [Middle POV](screenshots/module-8-phase-b-06-middle-pov.png) |
| Rear row J7 | [Rear POV](screenshots/module-8-phase-b-07-rear-pov.png) |
| Side seat E14 | [Side POV](screenshots/module-8-phase-b-08-side-pov.png) |
| Studio Hall, 39 seats and an inactive gap | [Second configuration](screenshots/module-8-phase-b-09-studio-overview.png) |
| Production Studio Hall at 412 × 850 | [Mobile overview](screenshots/module-8-phase-b-10-mobile.png) |

The browser exercised 120 active chairs in Grand Hall, 39 in Studio Hall and 63 in Gallery Hall. It checked the seat IDs, labels and counts, aisle coordinates, inactive gap, distinct view frames, reset, artwork and unreadable-art fallback, reservation expiry and WebGL fallback. The built mobile preview deferred the 3D request until opened. The run produced no unexpected console or page errors.

At 1460 × 1000 in Chromium with SwiftShader, opening to the first verified screenshot took 5,695 ms. The four seat changes took 1,039, 1,108, 1,367 and 1,212 ms through the captured frame. These timings include browser automation, frame settling, PNG capture, and verification. The stationary scene issued zero WebGL draws during a 450 ms sample. Hardware GPU and physical mobile timing were outside this run.

| Lazy 3D bundle | Minified | Gzip |
| --- | ---: | ---: |
| Phase A | 854.28 kB | 229.19 kB |
| Phase B | 867.34 kB | 234.02 kB |
| Increase | 13.06 kB | 4.83 kB |

The increased chunk contains the new material and geometry builders. Vite still warns about its size. The app requests it only when a supported browser opens the preview.

## Manual review

1. Sign in and open a future screening with seats available.
2. On **Select Your Seats**, select a seat and open **View in 3D**. Drag or zoom the overview, then select **Reset view**.
3. In the development app, use **Developer seat POV** to compare a front, middle, rear and side seat. Select **Inspect chair** for a close-up.
4. Close the preview and confirm the original 2D selection and countdown remain visible. Repeat in a narrow viewport to check the floating controls.

## Next step

The user approved Phase B after manual review. Follow the [Phase C progress log](MODULE_8_PHASE_C_PROGRESS.md) for interactive seat previews and the requested visual refinements.
