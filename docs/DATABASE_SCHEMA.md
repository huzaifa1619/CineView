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
