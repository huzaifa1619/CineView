const ApiError = require('../utils/ApiError');
const showtimeService = require('../services/showtimeService');
const movieService = require('../services/movieService');
const { validateCinemaQuery } = require('../validators/showtimeValidator');
const { requirePositiveInteger } = require('../utils/adminInput');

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

async function getCinema(req, res, next) {
  try {
    const id = requirePositiveInteger(req.params.id, 'Cinema ID');
    const cinema = await showtimeService.getCinemaById(id);
    return res.status(200).json({ success: true, cinema });
  } catch (err) {
    return next(err);
  }
}

async function getCinemaMovies(req, res, next) {
  try {
    const id = requirePositiveInteger(req.params.id, 'Cinema ID');
    await showtimeService.getCinemaById(id);
    const movies = await movieService.listMoviesAtCinema(id);
    return res.status(200).json({ success: true, movies });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getLocations,
  getCinemas,
  getCinema,
  getCinemaMovies,
};
