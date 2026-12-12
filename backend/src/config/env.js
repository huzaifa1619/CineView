const path = require('path');
const dotenv = require('dotenv');

// Load .env.test when NODE_ENV === 'test', otherwise load .env
const envFile = process.env.NODE_ENV === 'test' ? '.env.test' : '.env';
dotenv.config({ path: path.resolve(__dirname, '../../', envFile) });

const REQUIRED_VARS = ['DB_HOST', 'DB_PORT', 'DB_NAME', 'DB_USER', 'DB_PASSWORD', 'JWT_SECRET'];

const missing = REQUIRED_VARS.filter((key) => !process.env[key]);
if (missing.length > 0) {
  throw new Error(
    `Missing required environment variables (${envFile}): ${missing.join(', ')}. ` +
      'Copy backend/.env.example to backend/.env and fill in valid values.'
  );
}

const env = {
  PORT: Number(process.env.PORT) || 5000,
  NODE_ENV: process.env.NODE_ENV || 'development',
  CLIENT_URL: (process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/+$/, ''),
  PUBLIC_APP_URL: (process.env.PUBLIC_APP_URL || process.env.CLIENT_URL || 'http://localhost:5173').replace(/\/+$/, ''),
  TRUST_PROXY: (process.env.TRUST_PROXY || '').split(',').map((entry) => entry.trim()).filter(Boolean),
  DB_HOST: process.env.DB_HOST,
  DB_PORT: Number(process.env.DB_PORT) || 5432,
  DB_NAME: process.env.DB_NAME,
  DB_USER: process.env.DB_USER,
  DB_PASSWORD: process.env.DB_PASSWORD,
  JWT_SECRET: process.env.JWT_SECRET,
  JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || '1d',
  BCRYPT_ROUNDS: Number(process.env.BCRYPT_ROUNDS) || 12,
  COOKIE_NAME: 'cineview_token',
};

if (env.NODE_ENV === 'production') {
  for (const name of ['CLIENT_URL', 'PUBLIC_APP_URL']) {
    const url = URL.parse(env[name]);
    if (!url || url.protocol !== 'https:' || url.origin !== env[name]) {
      throw new Error(`${name} must be an HTTPS origin in production.`);
    }
  }
  if (Buffer.byteLength(env.JWT_SECRET, 'utf8') < 32 || env.JWT_SECRET === 'replace_with_a_long_random_secret_key') {
    throw new Error('Configure a private JWT_SECRET of at least 32 bytes in production.');
  }
}

module.exports = env;
