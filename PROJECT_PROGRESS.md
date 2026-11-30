# Project Progress — CineView

## Current Status: Module 1 Complete & Approved

**Last Updated:** 2026-12-01

---

## Completed Modules

### Module 1 — Project Foundation and Authentication

**Environment:**
- Node.js 22.23.5, npm 11.2.0, Git 2.52, PostgreSQL 19.0
- Databases: `cineview` and `cineview_test` with `cineview_app` user
- Local `.env` and `.env.test` configured; never committed

**Backend:**
- Express + helmet + CORS + cookie-parser configured
- Full auth flow: register, login, logout, /me
- Validation, bcrypt hashing, JWT cookie auth
- CSRF protection, login rate limiting
- Role-based middleware (user / admin)
- Versioned migrations with `schema_migrations` table
- Admin creation CLI script
- `/api/health` endpoint

**Frontend:**
- Vite + React 18 + Tailwind CSS 4
- `/api` proxy configured in Vite for development
- `AuthContext` with session persistence on refresh
- `useAuth` hook
- `ProtectedRoute` component with redirect preservation
- `getSafeRedirectPath` open-redirect prevention
- `BrandLogo`, `Navbar`, `InputField` reusable components
- `HomePage` — cinematic hero with Book Now button
- `LoginPage` — matches reference screenshot design
- `SignupPage` — matches reference screenshot design
- `BookingDemoPage` — Module 1 protected route demonstration
- `start.bat` — single-command Windows startup

---

## Known Limitations

- JWT tokens cannot be revoked before expiry (1-day expiry mitigates this); revocation list planned in Module 6.
- Forgot Password functionality is out of scope until separately approved.

---

## Upcoming: Module 2

- Full cinematic homepage with movie catalogue
- Movie data model and API endpoints
- Movie browse, search, and filter UI
