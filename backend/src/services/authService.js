const db = require('../config/db');
const ApiError = require('../utils/ApiError');
const { hashPassword, verifyPassword } = require('../utils/password');

function toSafeUser(row) {
  return {
    id: row.id,
    fullName: row.full_name,
    email: row.email,
    role: row.role,
    isActive: row.is_active !== false,
    createdAt: row.created_at,
  };
}

async function registerUser({ fullName, email, password }) {
  const existing = await db.query(
    'SELECT id FROM users WHERE LOWER(email) = LOWER($1) LIMIT 1',
    [email]
  );

  if (existing.rows.length > 0) {
    throw new ApiError(409, 'An account with this email already exists.');
  }

  const passwordHash = await hashPassword(password);

  // Public registration always assigns 'user' role regardless of any client payload
  const result = await db.query(
    `INSERT INTO users (full_name, email, password_hash, role)
     VALUES ($1, $2, $3, 'user')
     RETURNING id, full_name, email, role, is_active, created_at`,
    [fullName, email, passwordHash]
  );

  return toSafeUser(result.rows[0]);
}

async function authenticateUser({ email, password }) {
  const result = await db.query(
    `SELECT id, full_name, email, password_hash, role, is_active, created_at
     FROM users
     WHERE LOWER(email) = LOWER($1)
     LIMIT 1`,
    [email]
  );

  const user = result.rows[0];
  if (!user) {
    throw new ApiError(401, 'Invalid email or password.');
  }

  const passwordMatches = await verifyPassword(password, user.password_hash);
  if (!passwordMatches) {
    throw new ApiError(401, 'Invalid email or password.');
  }

  if (user.is_active === false) {
    throw new ApiError(403, 'Your account has been deactivated. Please contact support.');
  }

  return toSafeUser(user);
}

async function getUserById(id) {
  const result = await db.query(
    `SELECT id, full_name, email, role, is_active, created_at
     FROM users
     WHERE id = $1
     LIMIT 1`,
    [id]
  );

  const user = result.rows[0];
  if (!user || user.is_active === false) {
    return null;
  }

  return toSafeUser(user);
}

module.exports = {
  registerUser,
  authenticateUser,
  getUserById,
};
