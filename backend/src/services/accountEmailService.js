const { createHmac, randomInt, randomUUID, timingSafeEqual } = require('node:crypto');
const db = require('../config/db');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const { normalizeEmail } = require('../validators/authValidator');
const { withAccount, allowFields, checkPassword } = require('./customerAccountService');
const { revokeAll } = require('./accountSessions');
const { sendVerification, notifyOriginalEmail } = require('./accountMailer');

function digest(id, destination, requestId, pin) {
  return createHmac('sha256', env.JWT_SECRET).update(JSON.stringify(['cineview-email-change', id, destination, requestId, pin])).digest();
}

async function pendingChange(client, identity) {
  const { rows: [pending] } = await client.query(
    'SELECT *, expires_at <= clock_timestamp() AS expired, resend_after > clock_timestamp() AS cooling ' +
    'FROM account_email_changes WHERE user_id = $1', [identity.id]
  );
  return pending;
}

async function requestChange(identity, body, resend = false) {
  if (!resend) allowFields(body, ['email', 'currentPassword']);
  const change = await withAccount(identity, async (client, user) => {
    const pending = await pendingChange(client, identity);
    if (resend && pending?.session_id !== identity.sessionId) throw new ApiError(404, 'Start a new email change request.');
    const destination = resend ? pending.destination : normalizeEmail(body.email);
    if (!resend) await checkPassword(user, body.currentPassword);
    // Restrict SMTP destinations to plain email addresses, without display syntax or recipient separators.
    if (destination.length > 255 || !/^[a-z0-9.!#$%&'*+/=?^_{}|~-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(destination) ||
        destination.endsWith('@accounts.invalid')) throw new ApiError(400, 'Enter a valid new email address.');
    if (destination === user.email.toLowerCase()) throw new ApiError(400, 'Enter an email address different from your current address.');
    if (pending?.cooling) throw new ApiError(429, 'Wait before requesting another verification code.', { resendAt: pending.resend_after });
    const exists = await client.query('SELECT id FROM users WHERE LOWER(email) = $1', [destination]);
    if (exists.rowCount) throw new ApiError(409, 'This email address is already in use.');
    let pin;
    do {
      pin = String(randomInt(1000000)).padStart(6, '0');
    } while (pending && timingSafeEqual(
      digest(user.id, pending.destination, pending.request_id, pin), pending.code_digest
    ));
    const requestId = randomUUID();
    const { rows: [times] } = await client.query(
      "INSERT INTO account_email_changes (user_id, session_id, request_id, destination, code_digest, expires_at, resend_after) " +
      "VALUES ($1, $2, $3, $4, $5, clock_timestamp() + INTERVAL '10 minutes', clock_timestamp() + INTERVAL '60 seconds') " +
      'ON CONFLICT (user_id) DO UPDATE SET session_id = EXCLUDED.session_id, request_id = EXCLUDED.request_id, ' +
      'destination = EXCLUDED.destination, code_digest = EXCLUDED.code_digest, expires_at = EXCLUDED.expires_at, ' +
      'resend_after = EXCLUDED.resend_after, attempts = 0 RETURNING expires_at AS "expiresAt", resend_after AS "resendAt"',
      [user.id, identity.sessionId, requestId, destination, digest(user.id, destination, requestId, pin)]
    );
    return { ...times, destination, requestId, pin };
  });
  try {
    await sendVerification(change.destination, change.pin);
  } catch {
    await db.query('DELETE FROM account_email_changes WHERE user_id = $1 AND request_id = $2', [identity.id, change.requestId]);
    throw new ApiError(503, 'Verification email could not be delivered. Your current email is unchanged.');
  }
  return { destination: change.destination, expiresAt: change.expiresAt, resendAt: change.resendAt };
}

async function confirmChange(identity, body) {
  allowFields(body, ['code']);
  if (typeof body.code !== 'string' || !/^\d{6}$/.test(body.code)) throw new ApiError(400, 'Enter the six-digit verification code.');
  let result;
  try {
    result = await withAccount(identity, async (client, user) => {
      const pending = await pendingChange(client, identity);
      if (!pending || pending.session_id !== identity.sessionId || pending.expired) {
        throw new ApiError(410, 'This code has expired. Request a new verification code.');
      }
      if (pending.attempts >= 5) throw new ApiError(429, 'Too many attempts. Request a new verification code.');
      const expected = digest(user.id, pending.destination, pending.request_id, body.code);
      if (!timingSafeEqual(expected, pending.code_digest)) {
        await client.query('UPDATE account_email_changes SET attempts = attempts + 1 WHERE user_id = $1', [user.id]);
        return { error: new ApiError(400, 'The verification code is incorrect.') };
      }
      await client.query('UPDATE users SET email = $2, updated_at = NOW() WHERE id = $1', [user.id, pending.destination]);
      await revokeAll(client, user.id);
      return { previousEmail: user.email };
    });
  } catch (error) {
    if (error.code === '23505') throw new ApiError(409, 'This email address is already in use.');
    throw error;
  }
  if (result.error) throw result.error;
  // SMTP notification failure cannot roll back a verified change.
  try { await notifyOriginalEmail(result.previousEmail); } catch { /* The address was already changed successfully. */ }
}

function cancelChange(identity) {
  return withAccount(identity, (client) => client.query(
    'DELETE FROM account_email_changes WHERE user_id = $1 AND session_id = $2', [identity.id, identity.sessionId]
  ));
}

module.exports = { requestChange, confirmChange, cancelChange };
