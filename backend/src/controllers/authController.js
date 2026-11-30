const env = require('../config/env');
const ApiError = require('../utils/ApiError');
const { signAuthToken, getCookieOptions } = require('../utils/jwt');
const { validateRegisterInput, validateLoginInput } = require('../validators/authValidator');
const authService = require('../services/authService');

async function register(req, res, next) {
  try {
    const { isValid, errors, data } = validateRegisterInput(req.body);
    if (!isValid) {
      throw new ApiError(400, 'Validation failed.', errors);
    }

    const user = await authService.registerUser(data);
    const token = signAuthToken(user);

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

    const user = await authService.authenticateUser(data);
    const token = signAuthToken(user);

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

function logout(req, res) {
  const { maxAge, ...clearOptions } = getCookieOptions();
  res.clearCookie(env.COOKIE_NAME, clearOptions);

  return res.status(200).json({
    success: true,
    message: 'Logged out successfully.',
  });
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
};
