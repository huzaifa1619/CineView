# CineView — Database Schema

## Module 1 Implemented Schema

### `users`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `SERIAL` | `PRIMARY KEY` | Auto-incrementing user ID |
| `full_name` | `VARCHAR(120)` | `NOT NULL` | User display name |
| `email` | `VARCHAR(255)` | `NOT NULL` | Stored normalized (lowercase) |
| `password_hash` | `VARCHAR(255)` | `NOT NULL` | `bcrypt` hash (work factor 12) |
| `role` | `VARCHAR(20)` | `NOT NULL DEFAULT 'user' CHECK (role IN ('user', 'admin'))` | RBAC role |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Account creation timestamp |
| `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Last update timestamp |

Indexes:
- `idx_users_email_lower` (`UNIQUE` on `LOWER(email)`)
- `idx_users_role` (on `role`)

### `schema_migrations`
Tracks applied SQL migration filenames (`filename VARCHAR(255) UNIQUE`, `applied_at TIMESTAMPTZ`).

---

## Module 2 Implemented Schema

### `genres`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `SERIAL` | `PRIMARY KEY` | Genre ID |
| `name` | `VARCHAR(60)` | `NOT NULL` | Display name (unique case-insensitively) |
| `slug` | `VARCHAR(80)` | `NOT NULL` | URL-safe slug (unique case-insensitively) |
| `created_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Creation timestamp |

### `movies`
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `SERIAL` | `PRIMARY KEY` | Movie ID |
| `title` | `VARCHAR(200)` | `NOT NULL` | Movie title |
| `slug` | `VARCHAR(220)` | `NOT NULL` | Unique slug (`idx_movies_slug_lower`) |
| `description` | `TEXT` | `NOT NULL` | Synopsis |
| `duration_minutes` | `INTEGER` | `NOT NULL CHECK (> 0)` | Runtime in minutes |
| `release_date` | `DATE` | `NOT NULL` | Release date |
| `age_rating` | `VARCHAR(20)` | `NOT NULL` | e.g., `PG`, `PG-13`, `R` |
| `poster_path` | `VARCHAR(500)` | `NOT NULL` | Local poster asset path |
| `backdrop_path` | `VARCHAR(500)` | `NOT NULL` | Local backdrop asset path |
| `trailer_url` | `VARCHAR(500)` | `NULL` | Optional embed URL |
| `status` | `VARCHAR(20)` | `NOT NULL DEFAULT 'now_showing'` | `now_showing`, `coming_soon`, `inactive` |
| `is_featured` | `BOOLEAN` | `NOT NULL DEFAULT FALSE` | Hero carousel flag |
| `featured_order` | `INTEGER` | `CHECK (> 0)` | Display order in carousel |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Audit timestamps |

### `movie_genres`
Composite `PRIMARY KEY (movie_id, genre_id)` with `ON DELETE CASCADE` foreign keys to `movies(id)` and `genres(id)`.

---

## Module 3 Implemented Schema

### `movies` Extensions (`003_extend_movies_metadata.sql`)
- `director VARCHAR(200) NOT NULL DEFAULT 'TBA'`
- `cast_members TEXT NOT NULL DEFAULT 'TBA'`
- `language VARCHAR(60) NOT NULL DEFAULT 'English'`

### `cinemas` (`004_create_cinemas_halls_showtimes.sql`)
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `SERIAL` | `PRIMARY KEY` | Cinema ID |
| `name` | `VARCHAR(150)` | `NOT NULL` | Cinema name |
| `city` | `VARCHAR(80)` | `NOT NULL` | Location city (`Islamabad`, `Rawalpindi`) |
| `address` | `VARCHAR(255)` | `NOT NULL` | Street address |
| `is_active` | `BOOLEAN` | `NOT NULL DEFAULT TRUE` | Soft-enable flag |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Audit timestamps |

Indexes: `idx_cinemas_name_city_lower` (unique on `(LOWER(name), LOWER(city))`), `idx_cinemas_city_active`.

### `cinema_halls` (`004_create_cinemas_halls_showtimes.sql`)
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `SERIAL` | `PRIMARY KEY` | Hall ID |
| `cinema_id` | `INTEGER` | `NOT NULL REFERENCES cinemas(id) ON DELETE CASCADE` | Parent cinema |
| `name` | `VARCHAR(100)` | `NOT NULL` | Hall name (unique per cinema) |
| `total_rows` | `INTEGER` | `NOT NULL CHECK (1..50)` | Seat grid rows (for Modules 4 & 9–10) |
| `total_cols` | `INTEGER` | `NOT NULL CHECK (1..50)` | Seat grid columns (for Modules 4 & 9–10) |
| `hall_type` | `VARCHAR(40)` | `NOT NULL DEFAULT 'Standard'` | `Standard`, `IMAX`, `Dolby Atmos`, `VIP` |
| `is_active` | `BOOLEAN` | `NOT NULL DEFAULT TRUE` | Soft-enable flag |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Audit timestamps |

### `showtimes` (`004_create_cinemas_halls_showtimes.sql`)
| Column | Type | Constraints | Notes |
| :--- | :--- | :--- | :--- |
| `id` | `SERIAL` | `PRIMARY KEY` | Showtime ID |
| `movie_id` | `INTEGER` | `NOT NULL REFERENCES movies(id) ON DELETE CASCADE` | Scheduled movie |
| `hall_id` | `INTEGER` | `NOT NULL REFERENCES cinema_halls(id) ON DELETE CASCADE` | Assigned hall |
| `start_time` | `TIMESTAMPTZ` | `NOT NULL` | Timezone-aware start |
| `end_time` | `TIMESTAMPTZ` | `NOT NULL CHECK (end_time > start_time)` | Timezone-aware end |
| `base_price` | `NUMERIC(10,2)` | `NOT NULL CHECK (base_price > 0)` | Ticket price in PKR |
| `is_active` | `BOOLEAN` | `NOT NULL DEFAULT TRUE` | Active flag |
| `created_at` / `updated_at` | `TIMESTAMPTZ` | `NOT NULL DEFAULT NOW()` | Audit timestamps |

Overlap Prevention: `excl_showtimes_no_hall_overlap` (`EXCLUDE USING gist (hall_id WITH =, tstzrange(start_time, end_time, '[)') WITH &&) WHERE (is_active = TRUE)`) prevents overlapping active showtimes in the same hall, including concurrent inserts.

---

## Planned Schema (Modules 3–8)

- **`movies`**: `id`, `title`, `slug` (UNIQUE), `description`, `duration_minutes`, `release_date`, `rating`, `language`, `poster_url`, `backdrop_url`, `trailer_url`, `is_active`, `created_at`, `updated_at`
- **`genres`**: `id`, `name` (UNIQUE), `slug` (UNIQUE)
- **`movie_genres`**: `movie_id` (FK → `movies.id`), `genre_id` (FK → `genres.id`), composite `PRIMARY KEY (movie_id, genre_id)`
- **`cinemas`**: `id`, `name`, `city`, `address`, `created_at`
- **`cinema_halls`**: `id`, `cinema_id` (FK → `cinemas.id`), `name`, `total_rows`, `total_cols`, `hall_type`
- **`seats`**: `id`, `hall_id` (FK → `cinema_halls.id`), `row_label`, `seat_number`, `seat_type` (`standard`, `vip`, `recliner`), `price_multiplier` (`NUMERIC(5,2)`), `position_x` (`NUMERIC(8,3)`), `position_y` (`NUMERIC(8,3)`), `position_z` (`NUMERIC(8,3)`) — 3D coordinates for Modules 9–10
- **`showtimes`**: `id`, `movie_id` (FK → `movies.id`), `hall_id` (FK → `cinema_halls.id`), `start_time` (`TIMESTAMPTZ`), `base_price` (`NUMERIC(10,2)`), `status`
- **`bookings`**: `id`, `booking_reference` (UNIQUE), `user_id` (FK → `users.id`), `showtime_id` (FK → `showtimes.id`), `total_amount` (`NUMERIC(10,2)`), `status` (`pending`, `confirmed`, `cancelled`), `created_at`, `updated_at`
- **`booking_seats`**: `id`, `booking_id` (FK → `bookings.id`), `showtime_id` (FK → `showtimes.id`), `seat_id` (FK → `seats.id`), `price` (`NUMERIC(10,2)`), `is_active` (`BOOLEAN DEFAULT TRUE`) — partial unique index on `(showtime_id, seat_id) WHERE is_active = TRUE` prevents double-booking while preserving cancelled booking history
- **`payments`**: `id`, `booking_id` (FK → `bookings.id`), `amount` (`NUMERIC(10,2)`), `currency`, `payment_method`, `transaction_ref` (UNIQUE), `status` (`pending`, `succeeded`, `failed`, `refunded`), `paid_at`

---

## Module 4 Tables (Migration `005_create_seat_selection.sql`)

- **`seat_categories`**: `id`, `name`, `slug` (UNIQUE), `color_hex`, `display_order`, `created_at`
- **`hall_seats`**: `id`, `hall_id` (FK → `cinema_halls.id`), `category_id` (FK → `seat_categories.id`), `row_label`, `seat_number`, `grid_row`, `grid_col`, `is_aisle`, `is_active`, `created_at`, `UNIQUE (hall_id, row_label, seat_number)`
- **`showtime_seat_prices`**: `id`, `showtime_id` (FK → `showtimes.id`), `category_id` (FK → `seat_categories.id`), `price` (`NUMERIC(10,2)`), `UNIQUE (showtime_id, category_id)`
- **`seat_reservations`**: `id`, `user_id` (FK → `users.id`), `showtime_id` (FK → `showtimes.id`), `status` (`active`, `expired`, `cancelled`, `confirmed`), `expires_at` (`TIMESTAMPTZ`), `created_at`, `updated_at`
- **`reservation_seats`**: `id`, `reservation_id` (FK → `seat_reservations.id`), `seat_id` (FK → `hall_seats.id`), `showtime_id` (FK → `showtimes.id`), `price_paid` (`NUMERIC(10,2)`), `created_at`, `UNIQUE (showtime_id, seat_id)`

---

## Module 5 Tables (Migration `006_create_bookings_and_payments.sql`)

- **`bookings`**: `id`, `booking_reference` (`VARCHAR(16)`, UNIQUE), `user_id` (FK → `users.id`), `showtime_id` (FK → `showtimes.id`), `reservation_id` (FK → `seat_reservations.id`, UNIQUE), `total_amount` (`NUMERIC(10,2)`), `booking_status` (`confirmed`, `cancelled`), `ticket_token` (`VARCHAR(64)`, NOT NULL, UNIQUE via `idx_bookings_ticket_token` — added in Migration `007_add_ticket_tokens.sql`), `created_at`, `confirmed_at`
- **`booking_seats`**: `id`, `booking_id` (FK → `bookings.id`), `seat_id` (FK → `hall_seats.id`), `showtime_id` (FK → `showtimes.id`), `row_label`, `seat_number`, `seat_category_name`, `seat_price` (`NUMERIC(10,2)`), `created_at`, `UNIQUE (showtime_id, seat_id)`
- **`payments`**: `id`, `booking_id` (FK → `bookings.id`, nullable for failed attempts), `user_id` (FK → `users.id`), `reservation_id` (FK → `seat_reservations.id`), `transaction_ref` (`VARCHAR(32)`, UNIQUE), `payment_method` (`card`, `jazzcash`, `easypaisa`), `amount` (`NUMERIC(10,2)`), `payment_status` (`succeeded`, `failed`), `failure_reason`, `idempotency_key` (`UNIQUE (user_id, idempotency_key)`), `created_at` + partial unique index `idx_payments_one_success_per_reservation` (`WHERE payment_status = 'succeeded'`). No card numbers, CVVs, or verification codes are stored.

## Module 7 administrator extensions

Migration `008_module7_admin_extensions.sql` adds `users.is_active` (defaults to true), optional `movies.title_logo_path` and `cinemas.image_path`, `cinema_halls.supported_formats`, and `showtimes.screening_format`. It adds `hall_category_prices` keyed by hall and seat category and backfills defaults. Indexes cover account activity, booking creation, and payment creation and status. The optional title-logo field remains for existing records. The homepage renders styled movie titles.

Schedule, venue, layout, reservation, payment and cancellation writers acquire the shared transaction-scoped PostgreSQL advisory lock before validating and writing. The exclusion constraint `excl_showtimes_no_hall_overlap` protects active screenings at the database level. The scheduling service also checks a 20-minute turnaround using the stored screening end time. The partial unique index introduced by migration 010 prevents double-booking of occupied seats. Reservation and seat row locks, expiry checks and the unique reservation/payment constraints protect checkout and retries.

Hall category prices are defaults for newly scheduled screenings. Showtime prices are copied into holds and then into confirmed booking seat prices and totals. Changes to a layout or defaults preserve those historical amounts. Layout edits protect seats with confirmed bookings or active holds.

Reports group charges by payment date, refunds by cancellation date, confirmed bookings by booking creation date, and occupancy by screening date in Asia/Karachi. A physical seat can contribute to screening capacity once per applicable screening. Historical occupancy uses the hall's current sellable capacity because the schema has no capacity snapshot per screening. The user detail endpoint returns up to 25 recent persisted bookings.

## Migration 010 — Customer booking cancellation

- `bookings.cancelled_at` and `bookings.refund_amount` are recorded together on a cancelled booking. The database constrains the refund to the original booking total. Original payment rows and ticket tokens are retained.
- `booking_seats.released_at` allows the seat and its historical price to remain attached to the cancelled booking. A partial unique index on `(showtime_id, seat_id)` covers rows where `released_at IS NULL`. It replaces the original unconditional seat uniqueness constraint.
- Cancellation locks the booking under the shared screening transaction lock, checks ownership and the inclusive two-hour cutoff using the database clock, and commits the booking status, refund and seat releases together. Temporary reservation allocations are removed while the booking snapshots remain available.
- `simulated_revenue_events` includes succeeded charges dated by payment time and refunds dated by cancellation time. Dashboard and Reports use Pakistan calendar dates so a charge and its refund can appear in different periods. Net revenue can be negative in a period with refunds exceeding payments. The Bookings list uses the booking creation date to select records and shows gross, refund and net values for that selection.
- Migration 010 leaves legacy rows intact. A pre-existing cancelled record without refund metadata does not imply a simulated refund.
