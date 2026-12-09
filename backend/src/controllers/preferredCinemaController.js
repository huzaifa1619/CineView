const { createHmac } = require('node:crypto');
const db = require('../config/db');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');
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
    } else if (req.method === 'PUT') {
      const cinemaId = requirePositiveInteger(req.body?.cinemaId, 'Cinema ID');
      ({ rows: [row] } = await db.query(
        `WITH active_cinema AS (
           SELECT id FROM cinemas WHERE id = $2 AND is_active FOR SHARE
         )
         UPDATE users u SET preferred_cinema_id = c.id FROM active_cinema c
         WHERE u.id = $1 AND u.is_active
         RETURNING u.preferred_cinema_id AS cinema_id`, [accountId, cinemaId]
      ));
      if (!row) throw new ApiError(404, 'Active cinema not found.');
    } else if (req.method === 'DELETE') {
      ({ rows: [row] } = await db.query(
        `UPDATE users SET preferred_cinema_id = NULL WHERE id = $1 AND is_active
         RETURNING preferred_cinema_id AS cinema_id`, [accountId]
      ));
    }

    if (!row) throw new ApiError(401, 'Authentication required.');
    return res.set('Cache-Control', 'no-store').json({ success: true, accountId, cinemaId: row.cinema_id, sessionBinding });
  } catch (error) {
    return next(error);
  }
}

module.exports = preferredCinema;
