'use strict';
const reservationService = require('../services/reservationService');

async function createReservation(req, res, next) {
  try {
    const userId = req.user.id;
    const { showtimeId, seatIds } = req.body;

    if (!showtimeId || !Array.isArray(seatIds) || seatIds.length === 0)
      return res.status(400).json({ success: false, message: 'showtimeId and seatIds are required.' });

    const intSeatIds = seatIds.map((id) => parseInt(id, 10));
    const data = await reservationService.createReservation(userId, parseInt(showtimeId, 10), intSeatIds, req.sessionId);
    return res.status(201).json({ success: true, ...data });
  } catch (err) {
    return next(err);
  }
}

async function getReservation(req, res, next) {
  try {
    const reservationId = parseInt(req.params.id, 10);
    if (!reservationId || reservationId <= 0)
      return res.status(400).json({ success: false, message: 'Invalid reservation ID.' });

    const data = await reservationService.getReservation(reservationId, req.user.id);
    return res.json({ success: true, reservation: data });
  } catch (err) {
    return next(err);
  }
}

async function addSeats(req, res, next) {
  try {
    const reservationId = parseInt(req.params.id, 10);
    const { seatIds } = req.body;

    if (!Array.isArray(seatIds) || seatIds.length === 0)
      return res.status(400).json({ success: false, message: 'seatIds is required.' });

    const intSeatIds = seatIds.map((id) => parseInt(id, 10));
    const data = await reservationService.addSeatsToReservation(reservationId, req.user.id, intSeatIds, req.sessionId);
    return res.json({ success: true, reservation: data });
  } catch (err) {
    return next(err);
  }
}

async function removeSeat(req, res, next) {
  try {
    const reservationId = parseInt(req.params.id, 10);
    const seatId = parseInt(req.params.seatId, 10);

    if (!reservationId || !seatId)
      return res.status(400).json({ success: false, message: 'Invalid IDs.' });

    const data = await reservationService.removeSeatFromReservation(reservationId, req.user.id, seatId, req.sessionId);
    return res.json({ success: true, ...data });
  } catch (err) {
    return next(err);
  }
}

async function cancelReservation(req, res, next) {
  try {
    const reservationId = parseInt(req.params.id, 10);
    if (!reservationId || reservationId <= 0)
      return res.status(400).json({ success: false, message: 'Invalid reservation ID.' });

    const data = await reservationService.cancelReservation(reservationId, req.user.id, req.sessionId);
    return res.json({ success: true, ...data });
  } catch (err) {
    return next(err);
  }
}

module.exports = { createReservation, getReservation, addSeats, removeSeat, cancelReservation };
