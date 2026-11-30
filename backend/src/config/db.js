const { Pool } = require('pg');
const env = require('./env');

const pool = new Pool({
  host: env.DB_HOST,
  port: env.DB_PORT,
  database: env.DB_NAME,
  user: env.DB_USER,
  password: env.DB_PASSWORD,
  max: 10,
  idleTimeoutMillis: 30000,
  connectionTimeoutMillis: 5000,
});

pool.on('error', (err) => {
  console.error('Unexpected PostgreSQL pool error:', err.message);
});

/**
 * Execute a parameterized SQL query against the connection pool.
 * @param {string} text - Parameterized SQL statement ($1, $2, ...)
 * @param {Array} params - Query parameter values
 */
async function query(text, params = []) {
  return pool.query(text, params);
}

/**
 * Verify database connectivity.
 */
async function checkConnection() {
  const result = await pool.query('SELECT 1 AS ok');
  return result.rows[0]?.ok === 1;
}

module.exports = {
  pool,
  query,
  checkConnection,
};
