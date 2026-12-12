const env = require('./config/env');
const db = require('./config/db');
const app = require('./app');
const { reconcileAvatars } = require('./services/accountAvatarService');

async function startServer() {
  try {
    await db.checkConnection();
    console.log(`Connected to PostgreSQL database "${env.DB_NAME}" at ${env.DB_HOST}:${env.DB_PORT}`);

    app.listen(env.PORT, () => {
      console.log(`CineView backend listening on http://localhost:${env.PORT} (${env.NODE_ENV})`);
    });
    const cleanup = () => Promise.all([
      reconcileAvatars(),
      db.query('DELETE FROM auth_sessions WHERE expires_at <= clock_timestamp()'),
      db.query("DELETE FROM account_email_changes WHERE expires_at < clock_timestamp() - INTERVAL '30 minutes'"),
    ]).catch(() => console.error('Account storage cleanup will be retried.'));
    void cleanup();
    setInterval(cleanup, 60 * 60 * 1000).unref();
  } catch (err) {
    console.error('Failed to start CineView backend:', err.message);
    console.error('Verify PostgreSQL is running and backend/.env is configured properly.');
    process.exit(1);
  }
}

startServer();
