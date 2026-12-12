const jwt = require('jsonwebtoken');
const env = require('../config/env');

function signAuthToken(user, sessionId) {
  return jwt.sign(
    {
      sub: user.id,
      role: user.role,
    },
    env.JWT_SECRET,
    {
      expiresIn: env.JWT_EXPIRES_IN,
      jwtid: sessionId,
      algorithm: 'HS256',
    }
  );
}

function verifyAuthToken(token) {
  return jwt.verify(token, env.JWT_SECRET, { algorithms: ['HS256'] });
}

function getCookieOptions() {
  const isProd = env.NODE_ENV === 'production';
  return {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    path: '/',
    maxAge: 24 * 60 * 60 * 1000, // 1 day in ms
  };
}

module.exports = {
  signAuthToken,
  verifyAuthToken,
  getCookieOptions,
};
