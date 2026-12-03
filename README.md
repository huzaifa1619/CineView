# CineView

**Cinematic Movie Ticket Booking Platform** for a university semester project.

Customers browse movies and cinemas, reserve seats, complete simulated checkout, and access digital tickets, PDFs, and public QR verification. Administrators manage the movie catalogue, cinemas, halls and seat layouts, schedule screenings, review bookings and users, and export analytics.

Modules 1–7 are complete. Module 7 and its refinements received user approval on 2026-12-03. Module 8 is functionally complete, and the user approved all five phases after manual testing on 2026-12-03. Comprehensive final regression testing, physical-device performance testing, and GPU profiling remain pending.

Customers can cancel their entire booking from My Bookings or Booking Details when the screening is at least two hours away. This records a full simulated refund, releases the seats, and makes the ticket and its QR code invalid for admission. Cancellation times and reporting periods use Pakistan time.

---

## Prerequisites

| Tool | Minimum Version |
|------|----------------|
| Node.js | 22.x LTS |
| npm | 10+ |
| PostgreSQL | 17+ |
| Git | 2.x |

---

## Installation

```bash
# 1. Clone the repository
git clone https://github.com/huzaifa1619/CineView.git
cd CineView

# 2. Install backend dependencies
npm --prefix backend install

# 3. Install frontend dependencies
npm --prefix frontend install
```

---

## Database Setup

```sql
-- Connect to PostgreSQL as postgres superuser, then:
CREATE USER cineview_app WITH PASSWORD 'your_secure_password';
CREATE DATABASE cineview OWNER cineview_app;
CREATE DATABASE cineview_test OWNER cineview_app;
```

Configure both environment files below before running migrations. The migration runner applies pending files in order and records them in `schema_migrations`. Migration 008 adds the administrator data fields and hall pricing.
```bash
npm --prefix backend run migrate
NODE_ENV=test node backend/src/scripts/migrate.js
# PowerShell equivalent: $env:NODE_ENV = "test"; node backend/src/scripts/migrate.js; Remove-Item Env:NODE_ENV
```

---

## Environment Configuration

```bash
# Copy the example files
cp backend/.env.example backend/.env
cp backend/.env.example backend/.env.test
```

Edit `backend/.env`:
```env
PORT=5000
NODE_ENV=development
CLIENT_URL=http://localhost:5173
PUBLIC_APP_URL=http://localhost:5173
DB_HOST=127.0.0.1
DB_PORT=5432
DB_NAME=cineview
DB_USER=cineview_app
DB_PASSWORD=your_secure_password
JWT_SECRET=at_least_32_random_characters
JWT_EXPIRES_IN=1d
BCRYPT_ROUNDS=12
```

Edit `backend/.env.test` — same but `DB_NAME=cineview_test`, `NODE_ENV=test`.

---

## Starting the Application

**Windows (one command):**
```
start.bat
```

**Manual:**
```bash
# Terminal 1 — Backend
npm --prefix backend run dev

# Terminal 2 — Frontend
npm --prefix frontend run dev
```

| URL | Description |
|-----|-------------|
| http://localhost:5173 | Frontend |
| http://localhost:5000/api/health | Backend health check |
| http://localhost:5000/api/auth/me | Current user (requires auth cookie) |

---

## Admin Account

```bash
npm --prefix backend run create-admin
```

Run this on a trusted machine with the backend configured for the intended database. Enter a unique administrator email and a strong password at the masked prompt. Public registration always creates a customer account.

Sign in on the same website as a customer would. The default administrator destination is `/admin/dashboard`. The profile menu on the customer website includes **Admin Panel** for administrators. Use **View Customer Website** in the admin panel to return within the same session.

---

## Running Tests

Migration 010 adds cancellation and refund fields, an occupied-seat uniqueness index, and a view for payment and refund events. Apply pending migrations before using this build. Use the local `cineview_test` database for regression and rebooking tests.

```bash
# Backend automated tests (uses cineview_test DB, no development data touched)
npm --prefix backend test

npm --prefix frontend run build

# Customer browser suites for Modules 1 through 6
node frontend/tests/run-browser-e2e.js

# Admin workflows and responsive regression
node frontend/tests/admin-phase-d.browser.test.js

# Auditorium math and real Chromium WebGL verification
node --test frontend/tests/auditorium.test.js
node frontend/tests/auditorium.browser.test.js
```

To review the cancellation flow manually, book a screening at least two hours away and open **My Bookings**. Save its ticket or PDF and keep the public QR URL before choosing **Cancel Booking**. Confirm the refund, refresh the QR page, and check **Admin Panel → Bookings** for the historical seats, original payment and refund. Another test account can then reserve the released seats. In the admin toolbar, make selections under **Filters** and choose **Apply Filters** to update results.

The browser runners verify a local `cineview_test` connection, start their own API and built frontend previews on ports 5197 and 5199, and clean up their fixtures and temporary files. With a newly created test database, run the backend seed commands against `.env.test` by setting `NODE_ENV=test` first, including the showtime and seat seeds. Puppeteer uses its installed Chrome by default. Set `PUPPETEER_EXECUTABLE_PATH` to use another compatible Chromium executable. Add `--refinement-screenshots` to the admin runner to capture the cancellation and filter evidence.

Add `--phase-e-screenshots` to the admin runner to save the seven Phase E captures in `docs/screenshots/`. The existing `--screenshots` option captures the Phase D set.

For deployment, serve `frontend/dist` with SPA fallback and route `/api` and `/uploads` to Express. Configure `CLIENT_URL` and `PUBLIC_APP_URL` for the HTTPS site so session cookies and ticket verification links resolve correctly.

## 3D auditorium preview

Sign in and choose a future screening. On **Select Your Seats**, open **View in 3D**. An existing hold opens on its first seat. From the overview, click or tap a chair to preview it, or use **Preview a seat** to search. Drag the seated view with a mouse or touch, use **Reset view** to face the screen, and choose **Overview** to see the hall. Use **Select Seat** or **Deselect Seat** to edit the same hold as the 2D map. **Continue to Checkout** uses that hold and its original expiry. A browser without WebGL 2 can continue booking on the 2D map.

The preview combines the showtime’s hall dimensions in rows and columns with the seat API’s real IDs, labels, categories, grid coordinates, and aisle metadata. It normalizes one-based seeded and zero-based administrator grids without filling gaps. At opening it captures the current geometry for inspection. The booking page continues polling independently.

`hallData.js` adapts the API records. `auditoriumLayout.js` computes positions and eye anchors independently of rendering. The coordinate system uses **X** across the hall, **Y** up, and **+Z** toward the rear. The model uses a 0.86 m column pitch, 1.24 m row pitch, 0.29 m rise per row, and 1.27 m seated eye height. The front clearance starts at 4.65 m and scales with a wider screen. These dimensions are procedural estimates.

Three.js and React Three Fiber load when the preview opens. The scene uses instanced chairs, generated material textures, dynamic aisle lighting and a curved 2.35:1 screen. The screen uses the movie’s same-origin backdrop when available and a neutral gradient otherwise.

The Chromium auditorium runner uses `cineview_test` and runs targeted booking checks against the production preview on port 5201. Use `--chair-interactions` to include mouse and touch picking and seated camera checks. See the [Phase E handoff](docs/MODULE_8_PHASE_E_PROGRESS.md) for verification and deferred tests.

---

## Demonstration Seed Data

```bash
# Seed genres and movies (idempotent)
npm --prefix backend run seed

# Seed cinemas, halls, and 7-day showtimes (idempotent)
npm --prefix backend run seed:showtimes

# Seed seat categories, hall seats, and showtime category prices (idempotent)
npm --prefix backend run seed:seats

```

Showtime generation fills open slots in the next seven Pakistan calendar days. It preserves every existing screening because historical rows have no reliable generator/admin marker. A cancelled screening still occupies its original slot for the generator. Active screenings retain a 20-minute gap, and disabled cinemas and halls are skipped. The old `--refresh` invocation now performs the same append-only operation. The seat seed initializes empty layouts and fills missing prices without overwriting existing showtime prices.

### Admin data and artwork

- Screening, venue, layout, reservation, and payment writers take the same PostgreSQL transaction lock before their checks and writes. The database constraint still rejects overlapping active screenings. Use the application or its seed scripts for schedule changes so the 20-minute gap is enforced.
- Hall price defaults are Standard PKR 1,000, Premium PKR 1,500, and VIP PKR 2,000. Untouched hall prices backfilled by migration 008 are identified by their matching migration transaction timestamp. Admin saves take precedence. New showtimes snapshot the hall rates, adjusted by any explicit difference between the showtime base price and the hall's Standard rate. Hall price changes apply to future showtimes. Editing the base price or hall reprices an eligible existing screening. Holds store a seat price, checkout charges that price, and confirmed bookings keep their seat and total snapshots.
- Booking lists contain persisted bookings. Active holds have a separate count scoped by customer/movie search, creation date, cinema, and movie. Booking and payment status filters apply to persisted bookings. Reports use booking dates for confirmations, payment dates for successful charges and failed attempts, cancellation dates for refunds, and screening dates for occupancy. All reporting dates use Pakistan time. Historical occupancy uses current hall capacity because the schema stores booked seats but has no per-screening capacity snapshot. Report JSON and CSV use the same filters and ranking calculations.
- In production, set `CINEVIEW_UPLOADS_DIR` to an absolute, persistent directory writable by the backend. Serve `/uploads` from this backend or route it there through the public reverse proxy. Mount the same volume for all backend instances that serve artwork or generate PDFs. Back up the upload volume together with PostgreSQL and restore both together. Confirmed database paths can reference older artwork, so replacement and removal leave earlier files in storage. Failed requests discard their new uploads. PNG and JPEG posters embed in PDFs. WebP renders on the site and uses the fallback artwork in PDFs.
- Module 7 uses migrations 008–010. Use Node.js 22 for the built-in PNG integrity checks. Payments and refunds are simulated. Staff admission marking and the interactive 3D auditorium are outside Module 7.

---

## Project Structure

```
CineView/
├── frontend/          # React + Vite + Tailwind CSS
│   └── src/
│       ├── assets/    # Local cinema background image
│       ├── components/
│       ├── context/
│       ├── hooks/
│       ├── pages/
│       ├── routes/
│       ├── services/
│       ├── styles/
│       └── utils/
├── backend/           # Express.js + pg
│   └── src/
│       ├── config/
│       ├── controllers/
│       ├── middleware/
│       ├── routes/
│       ├── scripts/
│       ├── services/
│       ├── utils/
│       └── validators/
├── database/
│   └── migrations/
├── docs/
├── start.bat
└── README.md
```

---

## Development Deadline

| Milestone | Date |
|-----------|------|
| Final Submission | 10 December 2026 |
| Viva | 15 December 2026 |
