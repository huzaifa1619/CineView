# VIVA Notes — CineView Modules 1–7

## What This Module Does

Module 1 sets up the complete project foundation and implements a secure authentication system (register, login, logout, session persistence) backed by PostgreSQL.

---

## Key Concepts to Explain

### 1. JWT + HttpOnly Cookies (not localStorage)
**Why?** `localStorage` is accessible by any JavaScript on the page (XSS risk). An `HttpOnly` cookie cannot be read by JavaScript — only the browser sends it automatically with every request.

**How it works:**
1. User logs in → server verifies credentials → signs a JWT with `jwt.sign(payload, secret)` → sets it as an HttpOnly cookie.
2. On every subsequent request, the browser sends the cookie automatically.
3. Backend middleware reads the cookie, verifies the JWT, and attaches `req.user`.

### 2. bcrypt Password Hashing
- Passwords are never stored in plaintext.
- `bcrypt.hash(password, 12)` runs 2^12 = 4096 hashing rounds making brute-force impractical.
- CineView explicitly rejects passwords > 72 UTF-8 bytes because bcrypt silently truncates longer inputs.

### 3. Parameterized SQL Queries
All database queries use parameters (`$1`, `$2`) instead of string concatenation. This prevents SQL injection:
```js
// SAFE — parameterized
db.query('SELECT * FROM users WHERE email = $1', [email]);

// UNSAFE — never do this
db.query(`SELECT * FROM users WHERE email = '${email}'`);
```

### 4. CSRF Protection
Our API uses two layers:
- **Origin header validation** — rejects requests from unexpected origins.
- **Custom `X-Requested-With: XMLHttpRequest` header** — browsers cannot add this header in cross-origin form submissions, so its presence confirms the request came from our React frontend.

### 5. Protected Routes and Redirect Preservation
When a guest clicks "Book Now":
1. `ProtectedRoute` checks `AuthContext` → no user → redirects to `/login?redirect=%2Fbooking`.
2. The login form reads the `redirect` param.
3. After successful login, `navigate(redirectTo, { replace: true })` returns the user to `/booking`.
4. External URLs are rejected by `getSafeRedirectPath()` to prevent open-redirect attacks.

### 6. Role-Based Access Control
Two roles: `user` and `admin`. The public registration endpoint hard-codes `role = 'user'` — the client cannot override this. Admin accounts are created only via the `createAdmin.js` CLI script.

---

## API Endpoints — Module 1

| Method | Path | Auth | Description |
|--------|------|------|-------------|
| GET | `/api/health` | None | Database health check |
| POST | `/api/auth/register` | None | Create user account |
| POST | `/api/auth/login` | None | Login (rate limited) |
| POST | `/api/auth/logout` | None | Clear auth cookie |
| GET | `/api/auth/me` | Required | Get current user |
| GET | `/api/admin/verify` | Admin only | RBAC demo |

---

## Database Schema — `users` Table

```sql
CREATE TABLE users (
  id            SERIAL PRIMARY KEY,
  full_name     VARCHAR(120) NOT NULL,
  email         VARCHAR(255) NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role          VARCHAR(20)  NOT NULL DEFAULT 'user'
                             CHECK (role IN ('user', 'admin')),
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX idx_users_email_lower ON users (LOWER(email));
```

---

## Likely Viva Questions

**Q: Why not store JWT in localStorage?**
A: LocalStorage is vulnerable to XSS attacks. Any injected script can read it. HttpOnly cookies cannot be accessed by JavaScript at all.

**Q: What happens if the JWT secret leaks?**
A: All tokens signed with that secret become forgeable. The secret must be rotated, invalidating all existing sessions.

**Q: How do you prevent duplicate email registrations?**
A: `CREATE UNIQUE INDEX ON users (LOWER(email))` — the database enforces uniqueness case-insensitively at the index level, preventing race conditions.

**Q: What is CSRF and how do you mitigate it?**
A: Cross-Site Request Forgery tricks a victim's browser into making authenticated requests to our API. We mitigate it by validating the `Origin` header and requiring `X-Requested-With: XMLHttpRequest` on all state-changing requests — a header that cross-origin form submissions cannot include.

**Q: Why bcrypt and not SHA-256?**
A: SHA-256 is fast — an attacker can compute billions of hashes per second. bcrypt is intentionally slow (configurable work factor) and includes a salt, making brute-force and rainbow-table attacks impractical.

---

## Module 2 — Cinematic Homepage & Movie Catalogue

### Key Concepts
- **Many-to-Many Relationship (`movies` ↔ `genres` via `movie_genres`):** A movie can belong to multiple genres, and a genre can contain many movies. Using a junction table (`movie_genres`) with a composite primary key `(movie_id, genre_id)` avoids data duplication.
- **SQL Aggregation (`JSON_AGG`):** `movieService.js` aggregates each movie's genres into a JSON array inside a single parameterized PostgreSQL query (`COALESCE(JSON_AGG(...) FILTER (WHERE g.id IS NOT NULL), '[]'::json)`), avoiding N+1 queries.
- **Idempotent Seeding (`ON CONFLICT`):** `seedMovies.js` uses `INSERT ... ON CONFLICT (LOWER(slug)) DO UPDATE`, so running it multiple times updates existing seed records without creating duplicates.
- **Route Ordering in Express:** `GET /api/movies/featured` is registered before `GET /api/movies/:id` so Express does not treat `"featured"` as a numeric `:id`.

### Module 2 API Endpoints
| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/movies` | None | List/search/filter movies (`q`, `genre`, `status`, `limit`, `offset`) |
| `GET` | `/api/movies/featured` | None | Featured movies ordered by `featured_order` |
| `GET` | `/api/movies/:id` | None | Single movie details with genres (`400` invalid ID, `404` not found) |
| `GET` | `/api/genres` | None | Active genres ordered alphabetically |

---

## Module 3 — Movie Details & Showtimes

### New Tables & Relationships
- **`cinemas` (1) → `cinema_halls` (N):** Each cinema has multiple halls (`total_rows`, `total_cols`, `hall_type`) ready for Module 4 seat maps and Module 9–10 3D layouts.
- **`movies` (1) → `showtimes` (N) ← `cinema_halls` (1):** A showtime links one movie to one hall at a specific `TIMESTAMPTZ` window (`start_time` to `end_time`) with a positive `base_price` in PKR.

### Key Concepts
1. **Database-Level Overlap Prevention (`btree_gist`):**
   - `excl_showtimes_no_hall_overlap` uses `EXCLUDE USING gist (hall_id WITH =, tstzrange(start_time, end_time, '[)') WITH &&) WHERE (is_active = TRUE)`.
   - Even if two requests try to schedule overlapping showtimes in the same hall at the exact same millisecond, PostgreSQL rejects the conflicting transaction with error code `23P01`.
2. **Pakistan Local Time (`Asia/Karachi`):**
   - Showtime `start_time` and `end_time` are stored in UTC-aware `TIMESTAMPTZ` columns.
   - Date filtering converts to Pakistan Standard Time (`(s.start_time AT TIME ZONE 'Asia/Karachi')::date = $3::date`) and enforces `s.start_time > NOW()` so expired showtimes never appear.
3. **Dependent React State Resets (`ShowtimeBookingPanel.jsx`):**
   - Changing **Location** clears `cinemas`, `selectedCinemaId`, `showtimes`, and `selectedShowtimeId`, then loads cinemas for the new city.
   - Changing **Cinema** or **Date** clears `selectedShowtimeId` and fetches fresh showtimes from `/api/showtimes`.
4. **Server-Side Price & Availability Integrity:**
   - The frontend only passes `?showtimeId=<id>` to `/booking`. `BookingDemoPage` calls `GET /api/showtimes/:id` to retrieve the authoritative movie, cinema, hall, time, and PKR price from PostgreSQL—never trusting prices from URL query parameters.
5. **Authentication Flow:**
   - Guests can browse `/movies/:id` and select locations, cinemas, dates, and showtimes freely.
   - Clicking `Continue to Seats` while logged out redirects to `/login?redirect=%2Fbooking%3FshowtimeId%3D...`, and restores the exact showtime booking flow after login or signup.

### Module 3 API Endpoints
| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/locations` | None | Distinct active cinema cities (`Islamabad`, `Rawalpindi`) |
| `GET` | `/api/cinemas?city=...` | None | Active cinemas filtered by city |
| `GET` | `/api/showtimes?movieId=&cinemaId=&date=` | None | Active future showtimes for movie, cinema, and PKT date |
| `GET` | `/api/showtimes/:id` | None | Authoritative showtime details & PKR price (`400`/`404`/`410`) |

---

## Module 4 — Interactive Seat Selection & Reservation System

### Key Concepts
1. **Database-Driven Seat Layout (`hall_seats` & `seat_categories`):**
   - Seats are never hardcoded in React. Each hall's layout (`row_label`, `seat_number`, `grid_row`, `grid_col`, `category_id`) is stored in PostgreSQL and served dynamically by `GET /api/showtimes/:id/seats`.
2. **Double-Booking Prevention (Row-Level Locking + Unique Constraint):**
   - `reservationService.js` wraps seat reservation in a PostgreSQL transaction (`BEGIN` ... `COMMIT`) using `SELECT ... FROM hall_seats WHERE ... FOR UPDATE` to serialize concurrent attempts on the same seats.
   - `reservation_seats` also enforces `UNIQUE (showtime_id, seat_id)` at the database level so two active reservations can never hold the same seat for the same showtime.
3. **5-Minute Server-Side Hold (`expires_at TIMESTAMPTZ`):**
   - Expiry is computed and stored on the server (`NOW() + 5 minutes`), never trusted from the client. Stale holds are expired automatically via `WITH expired AS (...) DELETE FROM reservation_seats ...`, releasing seats for other users.
4. **Authoritative Pricing:**
   - Showtime cards no longer display ticket prices before seat selection. Prices come strictly from `showtime_seat_prices` (`Standard` PKR 1,000, `Premium` PKR 1,500, `VIP` PKR 2,000) and are computed server-side at lock time into `reservation_seats.price_paid`.
5. **Live Availability Polling:**
   - `SeatSelectionPage` polls `GET /api/showtimes/:id/seats` every 5 seconds and refreshes on tab `visibilitychange`.

### Module 4 API Endpoints
| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/showtimes/:id/seats` | Required | Hall seat layout, category prices, and live availability |
| `POST` | `/api/reservations` | Required | Create 5-min seat hold (max 6 seats, `409` on conflict) |
| `GET` | `/api/reservations/:id` | Required | Authoritative reservation summary (`403` if not owner) |
| `PATCH` | `/api/reservations/:id/seats/add` | Required | Add seats to an active hold (max 6 total) |
| `DELETE` | `/api/reservations/:id/seats/:seatId` | Required | Remove a seat (cancels hold if 0 remain) |
| `DELETE` | `/api/reservations/:id` | Required | Cancel reservation and release all held seats |

---

## Module 5 — Checkout, Simulated Payment & Booking Confirmation

### Key Concepts
1. **Shared Server-Driven Timer:**
   - Checkout reuses the exact `expires_at` timestamp from `seat_reservations` created in Module 4. Navigating to checkout, refreshing, changing payment methods, or failing payment never resets the timer. The backend enforces `expires_at > NOW()` inside the payment transaction and rejects expired holds with `410 Gone`.
2. **Idempotency & Duplicate Prevention:**
   - Every checkout attempt sends an `idempotencyKey`. `payments` enforces `UNIQUE (user_id, idempotency_key)`, `bookings` enforces `UNIQUE (reservation_id)`, and `payments` has a partial unique index `WHERE payment_status = 'succeeded'` on `reservation_id`. Double-clicks, refreshes, or concurrent requests return the single confirmed booking without creating duplicates.
3. **Zero Trust Pricing & Credential Hygiene:**
   - The backend ignores any client-submitted `amount`/`totalAmount`, recalculating totals from `showtime_seat_prices` / `reservation_seats` inside the transaction. Card numbers, CVVs, mobile numbers, and verification codes are validated in memory and never stored in PostgreSQL.
4. **Permanent Seat Locking (`booking_seats`):**
   - Confirmed seats are written to `booking_seats` (`UNIQUE (showtime_id, seat_id)`) and temporary `reservation_seats` rows are cleared. `seatService.js` joins `booking_seats` so confirmed seats remain permanently `booked` even after the original 5-minute reservation window passes.

### Module 5 API Endpoints
| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/checkout/:showtimeId` | Required | Active reservation checkout summary for showtime (`410` if expired/missing) |
| `POST` | `/api/payments/simulate` | Required | Idempotent deterministic simulated payment (`201` created / `200` idempotent / `402` declined / `410` expired) |
| `GET` | `/api/bookings/:bookingReference` | Required | Owner-only confirmed booking details (`400`/`403`/`404`) |

---

## Module 6 — Digital Tickets, QR Verification & Booking History

### Key Concepts
1. **Cryptographic Ticket Tokens (`ticket_token`):**
   - Each confirmed booking receives a 48-character hex token (`crypto.randomBytes(24).toString('hex')`) stored in `bookings.ticket_token` with a `UNIQUE` index. It contains zero personal data or auth secrets, persists across refreshes and PDF downloads, and prevents guessing ticket URLs by booking reference.
2. **Configurable QR Verification URL (`PUBLIC_APP_URL`):**
   - QR codes encode `${PUBLIC_APP_URL}/verify-ticket/${ticketToken}` (configured in `backend/.env` for `http://localhost:5173` in local dev, `http://<LAN-IP>:5173` on LAN, or the production domain on deployment).
3. **Read-Only Public Verification & Privacy:**
   - `GET /api/tickets/verify/:token` is rate-limited (`verifyTicketLimiter`) and read-only. It returns `valid`, `expired` (when `start_time + duration_minutes <= NOW()`), `unavailable`, or `400`/`404` invalid, and never exposes customer names, emails, or payment amounts.
4. **Booking History Classification:**
   - `GET /api/bookings` computes screening end time (`s.start_time + m.duration_minutes * INTERVAL '1 minute'`) to classify bookings into `Upcoming` (nearest first) and `Past` (most recent first).
5. **Server-Generated PDF Cinema Pass (`pdfkit` + `qrcode`):**
   - `GET /api/bookings/:bookingReference/ticket/pdf` streams a landscape `[720, 320]` PDF (`CineView-CV-XXXXXX.pdf`) with the local movie poster, perforated QR stub, and the exact same verification QR code as the web ticket.

### Module 6 API Endpoints
| Method | Path | Auth | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/bookings` | Required | Authenticated user's booking history + `upcoming`/`past`/`all` counts |
| `GET` | `/api/bookings/:bookingReference/ticket` | Required | Owner-only digital ticket + QR DataURL (`403`/`404`) |
| `GET` | `/api/bookings/:bookingReference/ticket/pdf` | Required | Owner-only downloadable landscape PDF ticket (`CineView-CV-XXXXXX.pdf`) |
| `GET` | `/api/tickets/verify/:token` | Public (Rate-Limited) | Read-only QR verification (`valid`, `expired`, `unavailable`, `400`/`404`) |

## Module 7 viva questions

| Question | Answer |
| --- | --- |
| How does administrator access work? | Public signup assigns the customer role. A trusted operator creates the first administrator with the CLI. React protects admin routes for navigation, and Express checks the authenticated active account and role on each admin API request. |
| What can administrators change? | They manage movies and artwork, cinemas, halls and seating, showtimes, and account activity. Booking and report views read existing records. References from bookings and screenings restrict destructive changes. |
| Why do booking and scheduling writes use transactions? | A transaction commits the related changes as a unit. The shared PostgreSQL advisory lock serializes related writers, row locks protect checkout, and database constraints reject an overlapping active showtime or a second booking for the same seat and screening. |
| How does the turnaround rule work? | The scheduling service calculates the end time using the movie duration and checks for a 20-minute gap in the hall. The database independently rejects overlapping active screening intervals. |
| What happens after a reservation expires? | The server rejects checkout for that hold and makes the seats available again. The countdown shows the stored expiry time, so refreshing cannot extend a hold. |
| Why do old tickets keep their prices? | A hold captures each seat's price. Successful checkout copies that price and the booking total into snapshots used for booking and ticket details. |
| How are artwork uploads handled? | The upload pipeline validates the supported type, size and image contents. The server generates storage paths and confines file reads to intended artwork locations. |
| How do reports calculate totals? | Successful simulated payments count as revenue on their payment date. Bookings count by creation date. Occupancy is booked seats divided by cumulative screening capacity for the screening dates. Reports use Pakistan calendar dates and current sellable hall capacity. |
| How is CSV export protected? | Administrator authorization controls access. CSV cells are escaped and formula-like text receives a safe prefix for spreadsheet readers. |
| What does the QR code reveal? | It links to a public verification endpoint using an opaque ticket token. The endpoint returns validity and screening and seat details. Customer and payment data stay in protected views. |
| How do changes reach the customer website? | Public and admin APIs read the same underlying records. Movie updates appear in the catalogue and featured carousel. Screening and seat availability changes appear in the booking flow as customers request those views. |

## Booking cancellation and filter toolbar

| Question | Answer |
| --- | --- |
| Who can cancel a booking? | The owner can cancel a confirmed booking up to and including exactly two hours before the screening. The database checks the cutoff after the transaction acquires its lock. |
| How is a second refund prevented? | The cancellation and refund are written together. A concurrent request sees the cancelled state after the first transaction commits and receives a conflict response. |
| How are seats released while keeping a receipt? | The booking seat rows keep their labels and prices. Setting the release timestamp removes those rows from the partial unique index so the next customer can book those seats. The original payment and booking remain in history. |
| Why can a revenue report show a negative value? | The payment counts on the successful charge date and its refund counts on the cancellation date. A period can contain the refund for a booking paid in a previous period. |
| How does an old PDF become invalid? | Its QR token still identifies the booking. Public verification reads the current cancelled status. It omits private customer and refund details. |
| What is a draft filter? | The advanced panel keeps changes in the panel until Apply Filters is selected. Search and sort act independently, and the list and exports use applied values. |

## Module 8 Phase A auditorium

| Question | Answer |
| --- | --- |
| Where does the 3D auditorium get its layout? | The showtime API provides the hall’s configured grid dimensions. The seat API provides the real chairs, their grid positions and categories, and layout metadata for the coordinate origins and aisle positions. Empty cells remain empty. |
| How does Phase A handle old and new halls? | The adapter removes the API-reported coordinate origin. Old seeded seats use one-based grids and newly generated administrator seats use zero-based grids. Both map into the same world-coordinate system. |
| How does a seat get a POV? | Its world position includes a row elevation. The current eye anchor sits 1.27 m above the platform. Its normalized initial view vector points to the screen center. Position, yaw, original labels, and camera vectors are keyed by the database seat ID. |
| How does the 3D preview coexist with seat booking? | It shows a layout snapshot and makes no booking requests. The original page continues to poll and preserves its existing reservation and countdown. The preview requires WebGL 2. |
| Why are geometry and camera math separate? | The pure layout can be tested without WebGL. Phase B changes meshes and materials independently of the seat IDs, grid coordinates and category assignments. |
| Are the models venue measurements? | The geometry uses procedural pitches, elevations and screen sizing inferred from the grid. |

## Module 8 Phase B auditorium

| Question | Answer |
| --- | --- |
| Why does a rear seat see a smaller screen? | Every POV looks from its seated eye position toward the same 2.35:1 screen. Angular size and viewing angle follow the seat’s distance and offset. |
| Where does the screen image come from? | The showtime returns its movie’s backdrop URL. The scene uses same-origin artwork, contains the original aspect ratio and uses a neutral fallback if the image is unavailable. |
| What keeps rendering affordable? | Chairs, contact shadows and stair fittings are drawn in instanced batches. Materials use small generated textures. The lazily loaded WebGL scene caps pixel density and redraws on demand. |

## Module 8 Phase C seat previews

| Question | Answer |
| --- | --- |
| How does seated look work? | Mouse or touch drags change yaw and pitch at a fixed eye position. Yaw wraps fully, pitch is bounded, and roll stays zero. Time-based easing stops invalidating the scene when the camera settles. |
| How does the camera switch seats? | A short fade hides the change of anchor. Reduced motion applies the new view directly. Reset rotates to the original screen direction at the same seat. |
| Is previewing a seat the same as holding it? | The seat selector changes the view locally. The 2D booking page remains responsible for holds and checkout. The preview reads the existing hold and displays its countdown. |

## Module 8 Phase E finalization

| Question | Answer |
| --- | --- |
| How does chair picking work? | The overview sends a ray from the pointer to cached seat and back volumes. The nearest intersection gives the seat ID. An orbit drag or multitouch cancels the press. |
| How does 3D checkout preserve booking integrity? | Both views share the seat page's reservation and refresh logic. Checkout rechecks the hold ID, expiry and seat IDs before navigation. |
| What changed for performance? | Hover is limited to one test per frame. Static scene elements are reused during live booking updates. The lazy scene renders on demand with a lower pixel-density cap for coarse pointers. |
