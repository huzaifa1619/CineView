const env = require('../config/env');
const ApiError = require('../utils/ApiError');

const STATE_CHANGING_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

function getAllowedOrigins() {
  if (env.NODE_ENV === 'production') return new Set([env.CLIENT_URL]);
  return new Set([
    env.CLIENT_URL,
    'http://localhost:5173',
    'http://127.0.0.1:5173',
    `http://localhost:${env.PORT}`,
    `http://127.0.0.1:${env.PORT}`,
  ]);
}

/**
 * Validates Origin/Referer and requires a custom X-Requested-With header
 * on state-changing requests to protect cookie-based auth against CSRF.
 */
function csrfProtection(req, res, next) {
  if (!STATE_CHANGING_METHODS.has(req.method)) {
    return next();
  }

  const allowedOrigins = getAllowedOrigins();
  const origin = req.get('origin');
  const referer = req.get('referer');

  if (origin && !allowedOrigins.has(origin)) {
    return next(new ApiError(403, 'Forbidden: invalid request origin.'));
  }

  if (!origin && referer) {
    try {
      const refererOrigin = new URL(referer).origin;
      if (!allowedOrigins.has(refererOrigin)) {
        return next(new ApiError(403, 'Forbidden: invalid request referer.'));
      }
    } catch {
      return next(new ApiError(403, 'Forbidden: malformed referer header.'));
    }
  }

  if (req.get('x-requested-with') !== 'XMLHttpRequest') {
    return next(new ApiError(403, 'Forbidden: missing CSRF protection header.'));
  }

  return next();
}

module.exports = csrfProtection;
