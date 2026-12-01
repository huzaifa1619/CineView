'use strict';
const express = require('express');
const ticketController = require('../controllers/ticketController');
const { verifyTicketLimiter } = require('../middleware/rateLimiter');

const router = express.Router();

// Public read-only QR ticket verification endpoint (rate-limited)
router.get('/verify/:token', verifyTicketLimiter, ticketController.verifyTicket);

module.exports = router;
