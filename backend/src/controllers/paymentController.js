'use strict';
const paymentService = require('../services/paymentService');
const bookingCancellationService = require('../services/bookingCancellationService');

async function getCheckoutSummary(req, res, next) {
  try {
    const showtimeId = parseInt(req.params.showtimeId, 10);
    if (!showtimeId || showtimeId <= 0) {
      return res.status(400).json({ success: false, message: 'Invalid showtime ID.' });
    }
    const reservation = await paymentService.getCheckoutSummaryByShowtime(showtimeId, req.user.id);
    return res.json({ success: true, reservation });
  } catch (err) {
    return next(err);
  }
}

async function simulatePayment(req, res, next) {
  try {
    const { reservationId, paymentMethod, idempotencyKey, paymentDetails } = req.body || {};
    const result = await paymentService.simulatePayment({
      userId: req.user.id,
      sessionId: req.sessionId,
      reservationId: parseInt(reservationId, 10),
      paymentMethod,
      idempotencyKey,
      paymentDetails,
    });

    if (!result.success) {
      return res.status(result.statusCode || 402).json({
        success: false,
        message: result.message,
        failureReason: result.failureReason,
        transactionRef: result.transactionRef,
        expiresAt: result.expiresAt,
      });
    }

    return res.status(result.idempotent ? 200 : 201).json({
      success: true,
      idempotent: Boolean(result.idempotent),
      booking: result.booking,
    });
  } catch (err) {
    return next(err);
  }
}

async function cancelBooking(req, res, next) {
  try {
    const cancellation = await bookingCancellationService.cancelBooking(req.params.bookingReference, req.user.id, req.sessionId);
    return res.json({ success: true, ...cancellation });
  } catch (err) {
    return next(err);
  }
}

async function getBookingByReference(req, res, next) {
  try {
    const { bookingReference } = req.params;
    const booking = await paymentService.getBookingByReference(bookingReference, req.user.id);
    return res.json({ success: true, booking });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getCheckoutSummary,
  simulatePayment,
  getBookingByReference,
  cancelBooking,
};
