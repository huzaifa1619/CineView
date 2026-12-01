'use strict';
const express = require('express');
const reservationController = require('../controllers/reservationController');

const router = express.Router();

router.post('/',                              reservationController.createReservation);
router.get('/:id',                            reservationController.getReservation);
router.patch('/:id/seats/add',               reservationController.addSeats);
router.delete('/:id/seats/:seatId',          reservationController.removeSeat);
router.delete('/:id',                         reservationController.cancelReservation);

module.exports = router;
