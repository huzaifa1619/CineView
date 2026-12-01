'use strict';
const express = require('express');
const paymentController = require('../controllers/paymentController');

const router = express.Router();

router.post('/simulate', paymentController.simulatePayment);

module.exports = router;
