# CineView

**Cinematic Movie Ticket Booking Platform** — University Semester Project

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

Then run migrations:
```bash
npm --prefix backend run migrate
NODE_ENV=test node backend/src/scripts/migrate.js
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

Follow the interactive prompts. Admin role cannot be assigned through the public registration API.

---

## Running Tests

```bash
# Backend automated tests (uses cineview_test DB, no development data touched)
npm --prefix backend test

# Browser E2E regression & integration tests (Modules 1, 2, 3 & 4)
node frontend/tests/run-browser-e2e.js
```

---

## Demonstration Seed Data

```bash
# Seed genres and movies (idempotent)
npm --prefix backend run seed

# Seed cinemas, halls, and 7-day showtimes (idempotent)
npm --prefix backend run seed:showtimes

# Seed seat categories, hall seats, and showtime category prices (idempotent)
npm --prefix backend run seed:seats

# Refresh future demonstration showtimes without deleting users or existing bookings
node backend/src/scripts/seedShowtimes.js --refresh
```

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
