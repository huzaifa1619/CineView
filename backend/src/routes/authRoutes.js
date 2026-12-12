const express = require('express');
const authController = require('../controllers/authController');
const requireAuth = require('../middleware/authMiddleware');
const preferredCinema = require('../controllers/preferredCinemaController');
const { loginLimiter, registrationLimiter } = require('../middleware/rateLimiter');

const router = express.Router();

router.use((req, res, next) => {
  res.set('Cache-Control', 'no-store');
  next();
});

router.post('/register', registrationLimiter, authController.register);
router.post('/login', loginLimiter, authController.login);
router.post('/logout', authController.logout);
router.get('/me', requireAuth, authController.getCurrentUser);
router.route('/me/preferred-cinema').all(requireAuth)
  .get(preferredCinema).put(preferredCinema).delete(preferredCinema);

module.exports = router;
