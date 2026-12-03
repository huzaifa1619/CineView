# Project Plan — CineView

## Technology Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18, Vite 6, Tailwind CSS 4 |
| Backend | Node.js 22, Express.js 4 |
| Database | PostgreSQL 19 |
| DB Client | pg (node-postgres) |
| Auth | JWT + HttpOnly SameSite=Lax cookies |
| Passwords | bcrypt (rounds 12 dev / 10 test) |
| Icons | Lucide React |
| Browser 3D | Three.js 0.175.0, React Three Fiber 8.18.0, WebGL 2 |

## Module Roadmap

| # | Module | Status |
|---|--------|--------|
| 1 | Project Foundation and Authentication | ✅ Complete |
| 2 | Cinematic Homepage and Movie Catalogue | ✅ Complete |
| 3 | Movie Details and Showtimes | ✅ Complete |
| 4 | Interactive Seat Selection & Reservation System | ✅ Complete |
| 5 | Ticket Booking and Simulated Payment | ✅ Complete |
| 6 | User Dashboard and Digital Tickets | ✅ Complete |
| 7 | Administrator portal, analytics and customer ticket cancellation | ✅ Complete and user-approved |
| 8 | Interactive 3D auditorium | Functionally complete and user-approved. Comprehensive final regression, physical-device performance testing, and GPU profiling pending |
| Later | System-wide integration and release testing | Pending |

Module 7 delivers protected admin routes and a customer-site profile entry, the dashboard, catalogue and artwork management, cinema and seat layouts, showtime scheduling, booking and ticket review, account controls, and reporting with CSV exports.

Module 8 is built around the view from a seat. Phase A generates the hall and camera anchors from the stored seating grid. Phase B adds modeled seating, materials, interiors, screen artwork, lighting, and full-viewport presentation. Phase C covers customer seat POV and camera transitions. Phase D integrates POV with the booking workflow. Phase E covers performance, responsiveness, and final regression and documentation. Free roam and character movement are outside the module scope.

## Color Design System

| Token | Value |
|-------|-------|
| `--cv-bg-primary` | `#080808` |
| `--cv-bg-secondary` | `#121212` |
| `--cv-accent` | `#E50914` |
| `--cv-accent-hover` | `#FF2632` |
| `--cv-text-primary` | `#FFFFFF` |
| `--cv-text-secondary` | `#A3A3A3` |

## Database Architecture (Full Planned Schema)

### Module 1 — Implemented
- `users` — authentication and roles
- `schema_migrations` — migration tracking

### Planned (Modules 2–8)
- `movies`, `genres`, `movie_genres`
- `cinemas`, `cinema_halls`
- `hall_seats`, `seat_categories`, `seat_reservations`, and reservation items
- `showtimes`
- `bookings`, `booking_seats`
- `payments`
- `hall_category_prices` and `showtime_seat_prices`

## Security Decisions

- Passwords hashed with bcrypt, work factor 12 in production.
- Passwords > 72 UTF-8 bytes rejected (bcrypt truncation prevented).
- JWT stored in HttpOnly, SameSite=Lax cookies — not accessible to JS.
- CSRF protection via Origin validation + `X-Requested-With` header.
- Login rate-limited to 10 attempts per 15 minutes per IP.
- Public registration always assigns `user` role; admin creation is a separate secured CLI script.
- Parameterized queries used throughout — no raw string interpolation.
- `.env` files excluded from Git via `.gitignore`.

## Architecture Decisions

- Vite proxy (`/api` → `http://localhost:5000`) used in development to simplify same-origin cookie auth.
- `AuthContext` and `useAuth` hook provide global authentication state.
- `getSafeRedirectPath()` validates all redirect targets to prevent open-redirect attacks.
- `ProtectedRoute` component wraps any route requiring authentication.
- JWT limitation: tokens cannot be individually revoked before expiry. Logout clears the client cookie only. Mitigation: short 1-day expiry. Protected requests check whether the account is still active on the server.
