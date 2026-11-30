const bcrypt = require('bcrypt');
const env = require('../config/env');

// bcrypt silently truncates passwords longer than 72 UTF-8 bytes;
// we reject them explicitly so users never get a false sense of security.
const MAX_BCRYPT_BYTES = 72;

function exceedsBcryptByteLimit(password) {
  return Buffer.byteLength(password, 'utf8') > MAX_BCRYPT_BYTES;
}

async function hashPassword(password) {
  return bcrypt.hash(password, env.BCRYPT_ROUNDS);
}

async function verifyPassword(password, hash) {
  return bcrypt.compare(password, hash);
}

module.exports = {
  MAX_BCRYPT_BYTES,
  exceedsBcryptByteLimit,
  hashPassword,
  verifyPassword,
};
