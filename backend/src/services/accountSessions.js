const { randomUUID, createHmac } = require('node:crypto');
const db = require('../config/db');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const { signAuthToken, verifyAuthToken } = require('../utils/jwt');

async function issueSession(user, expectedPasswordHash) {
  const id = randomUUID();
  const token = signAuthToken(user, id);
  const { exp } = verifyAuthToken(token);
  const { rowCount } = await db.query(
    "WITH account AS (SELECT id FROM users WHERE id = $2 AND is_active AND deleted_at IS NULL AND email = $4 AND ($5::text IS NULL OR password_hash = $5) FOR UPDATE) " +
    "INSERT INTO auth_sessions (id, user_id, expires_at) SELECT $1, id, to_timestamp($3) FROM account",
    [id, user.id, exp, user.email, expectedPasswordHash ?? null]
  );
  if (!rowCount) throw new ApiError(401, 'Your account credentials changed. Please log in again.');
  return token;
}

function binding(sessionId) {
  return createHmac('sha256', env.JWT_SECRET).update('account-settings:' + sessionId).digest('hex');
}

async function requireActiveAccount(client, userId, sessionId, { lock = false } = {}) {
  const { rows: [account] } = await client.query(
    'SELECT id, full_name, email, password_hash, role, is_active, created_at, avatar_key FROM users ' +
    'WHERE id = $1 AND is_active AND deleted_at IS NULL' + (lock ? ' FOR UPDATE' : ''),
    [userId]
  );
  if (!account) throw new ApiError(401, 'Your account session is no longer active.');
  if (sessionId) {
    const { rowCount } = await client.query(
      'SELECT id FROM auth_sessions WHERE id = $1 AND user_id = $2 AND expires_at > clock_timestamp()' +
      (lock ? ' FOR KEY SHARE' : ''), [sessionId, userId]
    );
    if (!rowCount) throw new ApiError(401, 'Session expired or invalid. Please log in again.');
  }
  return account;
}

async function revokeAll(client, userId) {
  await client.query('DELETE FROM auth_sessions WHERE user_id = $1', [userId]);
}

module.exports = { issueSession, requireActiveAccount, revokeAll, binding };
