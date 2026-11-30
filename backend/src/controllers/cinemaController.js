const ApiError = require('../utils/ApiError');
const showtimeService = require('../services/showtimeService');
const { validateCinemaQuery } = require('../validators/showtimeValidator');

async function getLocations(req, res, next) {
  try {
    const locations = await showtimeService.listLocations();
    return res.status(200).json({
      success: true,
      locations,
    });
  } catch (err) {
    return next(err);
  }
}

async function getCinemas(req, res, next) {
  try {
    const { isValid, errors, filters } = validateCinemaQuery(req.query);
    if (!isValid) {
      throw new ApiError(400, 'Invalid cinema query parameters.', errors);
    }

    const cinemas = await showtimeService.listCinemas(filters);
    return res.status(200).json({
      success: true,
      cinemas,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getLocations,
  getCinemas,
};
