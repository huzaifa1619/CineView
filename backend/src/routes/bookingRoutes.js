'use strict';
const express = require('express');
const paymentController = require('../controllers/paymentController');
const ticketController = require('../controllers/ticketController');

const router = express.Router();

router.get('/', ticketController.getMyBookings);
router.get('/:bookingReference', paymentController.getBookingByReference);
router.post('/:bookingReference/cancel', paymentController.cancelBooking);
router.get('/:bookingReference/ticket', ticketController.getDigitalTicket);
router.get('/:bookingReference/ticket/pdf', ticketController.downloadTicketPdf);

module.exports = router;
