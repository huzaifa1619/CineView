'use strict';
const express = require('express');
const paymentController = require('../controllers/paymentController');

const router = express.Router();

router.get('/:showtimeId', paymentController.getCheckoutSummary);

module.exports = router;
