const ApiError = require('../utils/ApiError');
const movieService = require('../services/movieService');
const { validateMovieListQuery, validateMovieId } = require('../validators/movieValidator');

async function getMovies(req, res, next) {
  try {
    const { isValid, errors, filters } = validateMovieListQuery(req.query);
    if (!isValid) {
      throw new ApiError(400, 'Invalid movie query parameters.', errors);
    }

    const data = await movieService.listMovies(filters);
    return res.status(200).json({
      success: true,
      total: data.total,
      movies: data.movies,
    });
  } catch (err) {
    return next(err);
  }
}

async function getFeaturedMovies(req, res, next) {
  try {
    const movies = await movieService.listFeaturedMovies();
    return res.status(200).json({
      success: true,
      movies,
    });
  } catch (err) {
    return next(err);
  }
}

async function getMovieById(req, res, next) {
  try {
    const { isValid, id } = validateMovieId(req.params.id);
    if (!isValid) {
      throw new ApiError(400, 'Invalid movie ID.');
    }

    const movie = await movieService.getMovieById(id);
    return res.status(200).json({
      success: true,
      movie,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getMovies,
  getFeaturedMovies,
  getMovieById,
};
