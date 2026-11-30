const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const { verifyAuthToken } = require('../utils/jwt');
const authService = require('../services/authService');

async function requireAuth(req, res, next) {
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

    const user = await authService.getUserById(payload.sub);
    if (!user) {
      throw new ApiError(401, 'Authentication required.');
    }

    req.user = user;
    return next();
  } catch (err) {
    return next(err);
  }
}

module.exports = requireAuth;
