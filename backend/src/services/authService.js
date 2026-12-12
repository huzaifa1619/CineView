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
    avatarUrl: row.avatar_key ? '/api/account/avatar/' + row.avatar_key : null,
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
  let result;
  try { result = await db.query(
    `INSERT INTO users (full_name, email, password_hash, role)
     VALUES ($1, $2, $3, 'user')
     RETURNING id, full_name, email, role, is_active, created_at`,
    [fullName, email, passwordHash]
  ); } catch (error) {
    if (error.code === '23505') throw new ApiError(409, 'An account with this email already exists.');
    throw error;
  }

  return toSafeUser(result.rows[0]);
}

async function authenticateUser({ email, password }) {
  const result = await db.query(
    `SELECT id, full_name, email, password_hash, role, is_active, created_at, avatar_key
     FROM users
     WHERE LOWER(email) = LOWER($1) AND deleted_at IS NULL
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

  return { user: toSafeUser(user), passwordHash: user.password_hash };
}

async function getUserById(id, sessionId) {
  const result = await db.query(
    `SELECT u.id, u.full_name, u.email, u.role, u.is_active, u.created_at, u.avatar_key
     FROM users u JOIN auth_sessions s ON s.user_id = u.id
     WHERE u.id = $1 AND u.deleted_at IS NULL AND s.id = $2 AND s.expires_at > clock_timestamp()
     LIMIT 1`,
    [id, sessionId]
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
  toSafeUser,
};
