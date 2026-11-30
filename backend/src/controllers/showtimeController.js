const ApiError = require('../utils/ApiError');
const showtimeService = require('../services/showtimeService');
const {
  validatePositiveId,
  validateShowtimeQuery,
} = require('../validators/showtimeValidator');

async function getShowtimes(req, res, next) {
  try {
    const { isValid, errors, filters } = validateShowtimeQuery(req.query);
    if (!isValid) {
      throw new ApiError(400, 'Invalid showtime query parameters.', errors);
    }

    const data = await showtimeService.listShowtimes(filters);
    return res.status(200).json({
      success: true,
      comingSoon: data.comingSoon,
      showtimes: data.showtimes,
    });
  } catch (err) {
    return next(err);
  }
}

async function getShowtimeById(req, res, next) {
  try {
    const { isValid, id } = validatePositiveId(req.params.id);
    if (!isValid) {
      throw new ApiError(400, 'Invalid showtime ID.');
    }

    const showtime = await showtimeService.getShowtimeById(id);
    return res.status(200).json({
      success: true,
      showtime,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getShowtimes,
  getShowtimeById,
};
