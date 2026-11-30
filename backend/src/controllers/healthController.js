const db = require('../config/db');

async function getHealth(req, res) {
  try {
    const connected = await db.checkConnection();
    if (!connected) {
      return res.status(503).json({
        success: false,
        status: 'degraded',
        database: 'disconnected',
        timestamp: new Date().toISOString(),
      });
    }

    return res.status(200).json({
      success: true,
      status: 'ok',
      database: 'connected',
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return res.status(503).json({
      success: false,
      status: 'error',
      database: 'disconnected',
      message: 'Database health check failed.',
      timestamp: new Date().toISOString(),
    });
  }
}

module.exports = {
  getHealth,
};
