const env = require('./config/env');
const db = require('./config/db');
const app = require('./app');

async function startServer() {
  try {
    await db.checkConnection();
    console.log(`Connected to PostgreSQL database "${env.DB_NAME}" at ${env.DB_HOST}:${env.DB_PORT}`);

    app.listen(env.PORT, () => {
      console.log(`CineView backend listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
    });
  } catch (err) {
    console.error('Failed to start CineView backend:', err.message);
    console.error('Verify PostgreSQL is running and backend/.env is configured properly.');
    process.exit(1);
  }
}

startServer();
