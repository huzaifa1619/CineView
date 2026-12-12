const { createHmac } = require('node:crypto');
const db = require('../config/db');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const { requireActiveAccount } = require('../services/accountSessions');
const { requirePositiveInteger } = require('../utils/adminInput');

async function preferredCinema(req, res, next) {
  try {
    const accountId = req.user.id;
    const sessionBinding = createHmac('sha256', env.JWT_SECRET)
      .update('preferred-cinema:').update(req.cookies[env.COOKIE_NAME]).digest('hex');
    const expectedSession = req.get('X-Preference-Session');
    const reading = req.method === 'GET' || req.method === 'HEAD';
    if (!reading && expectedSession && expectedSession !== sessionBinding) {
      throw new ApiError(409, 'Your session changed. Reload before updating your preferred cinema.');
    }

    let row;
    if (reading) {
      ({ rows: [row] } = await db.query(
        `SELECT c.id AS cinema_id FROM users u
         LEFT JOIN cinemas c ON c.id = u.preferred_cinema_id AND c.is_active
         WHERE u.id = $1 AND u.is_active`, [accountId]
      ));
    } else if (req.method === 'PUT' || req.method === 'DELETE') {
      const cinemaId = req.method === 'PUT' ? requirePositiveInteger(req.body?.cinemaId, 'Cinema ID') : null;
      row = await db.withTransaction(async (client) => {
        if (cinemaId !== null) {
          const cinema = await client.query('SELECT id FROM cinemas WHERE id = $1 AND is_active FOR SHARE', [cinemaId]);
          if (!cinema.rowCount) throw new ApiError(404, 'Active cinema not found.');
        }
        await requireActiveAccount(client, accountId, req.sessionId, { lock: true });
        const { rows: [current] } = await client.query(
          'UPDATE users SET preferred_cinema_id = $2 WHERE id = $1 RETURNING preferred_cinema_id AS cinema_id',
          [accountId, cinemaId]
        );
        return current;
      });
    }

    if (!row) throw new ApiError(401, 'Authentication required.');
    return res.set('Cache-Control', 'no-store').json({ success: true, accountId, cinemaId: row.cinema_id, sessionBinding });
  } catch (error) {
    return next(error);
  }
}

module.exports = preferredCinema;
