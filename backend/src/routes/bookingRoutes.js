'use strict';
const express = require('express');
const paymentController = require('../controllers/paymentController');

const router = express.Router();

router.get('/:bookingReference', paymentController.getBookingByReference);

module.exports = router;
