const { randomUUID } = require('node:crypto');
const db = require('../config/db');
const ApiError = require('../utils/ApiError');
const { verifyPassword, hashPassword, exceedsBcryptByteLimit } = require('../utils/password');
const { toSafeUser } = require('./authService');
const { requireActiveAccount, revokeAll } = require('./accountSessions');
const { withScreeningTransaction } = require('./screeningIntegrity');

async function withAccount(identity, operation, transaction = db.withTransaction) {
  return transaction(async (client) => {
    const user = await requireActiveAccount(client, identity.id, identity.sessionId, { lock: true });
    return operation(client, user);
  });
}

function allowFields(body, fields) {
  if (!body || typeof body !== 'object' || Array.isArray(body) || Object.keys(body).some((key) => !fields.includes(key))) {
    throw new ApiError(400, 'This request contains unsupported account fields.');
  }
}

async function checkPassword(user, password) {
  if (typeof password !== 'string' || !password || exceedsBcryptByteLimit(password) ||
      !await verifyPassword(password, user.password_hash)) {
    throw new ApiError(403, 'The current password is incorrect.');
  }
}

async function updateName(identity, body) {
  allowFields(body, ['fullName']);
  const name = typeof body.fullName === 'string' ? body.fullName.normalize('NFC').trim().replace(/\p{Zs}+/gu, ' ') : '';
  if ([...name].length < 2 || [...name].length > 120 || !/\p{L}/u.test(name) ||
      /[\p{Cc}\p{Cs}\p{Zl}\p{Zp}\u202a-\u202e\u2066-\u2069]/u.test(name)) {
    throw new ApiError(400, 'Enter a valid full name between 2 and 120 characters.');
  }
  return withAccount(identity, async (client) => {
    const { rows: [row] } = await client.query(
      'UPDATE users SET full_name = $2, updated_at = NOW() WHERE id = $1 RETURNING *', [identity.id, name]
    );
    return toSafeUser(row);
  });
}

async function changePassword(identity, body) {
  allowFields(body, ['currentPassword', 'newPassword', 'confirmPassword']);
  const { currentPassword, newPassword, confirmPassword } = body;
  if (typeof newPassword !== 'string' || [...newPassword].length < 8 || exceedsBcryptByteLimit(newPassword)) {
    throw new ApiError(400, 'Use at least 8 characters and no more than 72 UTF-8 bytes.');
  }
  if (newPassword !== confirmPassword) throw new ApiError(400, 'The new passwords do not match.');
  return withAccount(identity, async (client, user) => {
    await checkPassword(user, currentPassword);
    if (currentPassword === newPassword) throw new ApiError(400, 'Choose a password different from the current one.');
    const hash = await hashPassword(newPassword);
    await client.query('UPDATE users SET password_hash = $2, updated_at = NOW() WHERE id = $1', [user.id, hash]);
    await revokeAll(client, user.id);
  });
}

async function logoutAll(identity, body) {
  allowFields(body, ['currentPassword']);
  return withAccount(identity, async (client, user) => {
    await checkPassword(user, body.currentPassword);
    await revokeAll(client, user.id);
  });
}

async function eligibility(conn, id) {
  const { rows } = await conn.query(
    "SELECT b.booking_reference AS reference, b.booking_status AS status, s.start_time AS \"startTime\", s.end_time AS \"endTime\", " +
    "m.title AS \"movieTitle\", m.poster_path AS \"posterPath\", b.cinema_name AS \"cinemaName\", h.name AS \"hallName\" " +
    "FROM bookings b LEFT JOIN showtimes s ON s.id = b.showtime_id LEFT JOIN movies m ON m.id = s.movie_id " +
    "LEFT JOIN cinema_halls h ON h.id = s.hall_id WHERE b.user_id = $1 AND b.booking_status = 'confirmed' " +
    'AND (s.end_time IS NULL OR s.end_time > clock_timestamp()) ORDER BY s.start_time NULLS FIRST, b.id',
    [id]
  );
  const { rows: [pending] } = await conn.query(
    "SELECT EXISTS (SELECT 1 FROM payments WHERE user_id = $1 AND payment_status NOT IN ('failed', 'succeeded')) " +
    "OR EXISTS (SELECT 1 FROM bookings WHERE user_id = $1 AND (booking_status NOT IN ('confirmed', 'cancelled') " +
    'OR (cancelled_at IS NOT NULL AND refund_amount IS NULL))) AS unresolved', [id]
  );
  return { eligible: !rows.length && !pending.unresolved, bookings: rows, pendingTransactions: pending.unresolved };
}

function requireDeletionRole(user) {
  if (user.role !== 'user') throw new ApiError(403, 'Only customer accounts can be deleted through My Account.');
}

function checkDeletion(identity) {
  return withAccount(identity, (client, user) => {
    requireDeletionRole(user);
    return eligibility(client, identity.id);
  });
}

async function deleteAccount(identity, body) {
  allowFields(body, ['currentPassword', 'confirmation']);
  if (body.confirmation !== 'DELETE ACCOUNT') throw new ApiError(400, 'Type DELETE ACCOUNT exactly to confirm.');
  return withAccount(identity, async (client, user) => {
    requireDeletionRole(user);
    await checkPassword(user, body.currentPassword);
    const result = await eligibility(client, user.id);
    if (!result.eligible) throw new ApiError(409, 'Your account cannot be deleted yet.', result);
    await client.query(
      "DELETE FROM reservation_seats rs USING seat_reservations r WHERE rs.reservation_id = r.id AND r.user_id = $1 AND r.status = 'active'",
      [user.id]
    );
    await client.query(
      "UPDATE seat_reservations SET status = 'cancelled', updated_at = NOW() WHERE user_id = $1 AND status = 'active'",
      [user.id]
    );
    await client.query(
      "UPDATE payments SET idempotency_key = 'deleted-' || gen_random_uuid()::text WHERE user_id = $1", [user.id]
    );
    await revokeAll(client, user.id);
    const email = 'deleted-' + randomUUID().replaceAll('-', '') + '@accounts.invalid';
    await client.query(
      "UPDATE users SET full_name = 'Deleted Customer', email = $2, password_hash = '', is_active = FALSE, " +
      'avatar_key = NULL, preferred_cinema_id = NULL, deleted_at = NOW(), updated_at = NOW() WHERE id = $1',
      [user.id, email]
    );
    return user.avatar_key;
  }, withScreeningTransaction);
}

module.exports = { withAccount, allowFields, checkPassword, updateName, changePassword, logoutAll, eligibility, checkDeletion, deleteAccount };
