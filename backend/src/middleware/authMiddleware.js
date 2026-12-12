const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const { verifyAuthToken } = require('../utils/jwt');
const authService = require('../services/authService');

async function requireAuth(req, res, next) {
  res.set('Cache-Control', 'no-store');
  try {
    const token = req.cookies?.[env.COOKIE_NAME];
    if (!token) {
      throw new ApiError(401, 'Authentication required.');
    }

    let payload;
    try {
      payload = verifyAuthToken(token);
    } catch (err) {
      throw new ApiError(401, 'Session expired or invalid. Please log in again.');
    }

    if (typeof payload.jti !== 'string' || !/^[0-9a-f-]{36}$/.test(payload.jti)) {
      throw new ApiError(401, 'Session expired or invalid. Please log in again.');
    }
    const user = await authService.getUserById(payload.sub, payload.jti);
    if (!user) {
      throw new ApiError(401, 'Authentication required.');
    }

    req.user = user;
    req.sessionId = payload.jti;
    return next();
  } catch (err) {
    return next(err);
  }
}

module.exports = requireAuth;
