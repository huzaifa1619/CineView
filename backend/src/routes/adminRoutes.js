const express = require('express');
const requireAuth = require('../middleware/authMiddleware');
const requireRole = require('../middleware/roleMiddleware');

const router = express.Router();

// Protected admin verification endpoint (Module 1 RBAC demonstration)
router.get('/verify', requireAuth, requireRole('admin'), (req, res) => {
  return res.status(200).json({
    success: true,
    message: 'Admin access verified.',
    user: req.user,
  });
});

module.exports = router;
