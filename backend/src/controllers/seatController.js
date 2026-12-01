'use strict';
const seatService = require('../services/seatService');

async function getHallSeats(req, res, next) {
  try {
    const showtimeId = parseInt(req.params.id, 10);
    if (!showtimeId || showtimeId <= 0)
      return res.status(400).json({ success: false, message: 'Invalid showtime ID.' });

    const userId = req.user?.id ?? null;
    const data = await seatService.getHallSeatsWithAvailability(showtimeId, userId);
    return res.json({ success: true, ...data });
  } catch (err) {
    return next(err);
  }
}

module.exports = { getHallSeats };
