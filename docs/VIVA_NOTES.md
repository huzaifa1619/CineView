# VIVA Notes — CineView Module 1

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
