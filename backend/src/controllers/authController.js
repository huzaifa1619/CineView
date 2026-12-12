const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const { verifyAuthToken, getCookieOptions } = require('../utils/jwt');
const db = require('../config/db');
const { issueSession } = require('../services/accountSessions');
const { validateRegisterInput, validateLoginInput } = require('../validators/authValidator');
const authService = require('../services/authService');

async function register(req, res, next) {
  try {
    const { isValid, errors, data } = validateRegisterInput(req.body);
    if (!isValid) {
      throw new ApiError(400, 'Validation failed.', errors);
    }

    const user = await authService.registerUser(data);
    const token = await issueSession(user);

    res.cookie(env.COOKIE_NAME, token, getCookieOptions());
    return res.status(201).json({
      success: true,
      message: 'Account created successfully.',
      user,
    });
  } catch (err) {
    return next(err);
  }
}

async function login(req, res, next) {
  try {
    const { isValid, errors, data } = validateLoginInput(req.body);
    if (!isValid) {
      throw new ApiError(400, 'Validation failed.', errors);
    }

    const { user, passwordHash } = await authService.authenticateUser(data);
    const token = await issueSession(user, passwordHash);

    res.cookie(env.COOKIE_NAME, token, getCookieOptions());
    return res.status(200).json({
      success: true,
      message: 'Logged in successfully.',
      user,
    });
  } catch (err) {
    return next(err);
  }
}

function clearSessionCookie(res) {
  const { maxAge, ...clearOptions } = getCookieOptions();
  res.clearCookie(env.COOKIE_NAME, clearOptions);
}

async function logout(req, res, next) {
  let payload;
  try { payload = verifyAuthToken(req.cookies?.[env.COOKIE_NAME]); } catch { /* Already signed out or expired. */ }
  try {
    if (/^[0-9a-f-]{36}$/.test(payload?.jti ?? '')) {
      await db.query('DELETE FROM auth_sessions WHERE id = $1 AND user_id = $2', [payload.jti, payload.sub]);
    }
    clearSessionCookie(res);
    return res.status(200).json({ success: true, message: 'Logged out successfully.' });
  } catch (error) {
    return next(error);
  }
}

function getCurrentUser(req, res) {
  return res.status(200).json({
    success: true,
    user: req.user,
  });
}

module.exports = {
  register,
  login,
  logout,
  getCurrentUser,
  clearSessionCookie,
};
