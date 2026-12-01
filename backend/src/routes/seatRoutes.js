'use strict';
const express = require('express');
const requireAuth = require('../middleware/authMiddleware');
const seatController = require('../controllers/seatController');

const router = express.Router({ mergeParams: true });

// GET /api/showtimes/:id/seats — public (auth optional for 'mine' status)
router.get('/:id/seats', requireAuth, seatController.getHallSeats);

module.exports = router;
