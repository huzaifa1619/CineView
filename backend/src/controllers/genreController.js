const movieService = require('../services/movieService');

async function getGenres(req, res, next) {
  try {
    const genres = await movieService.listGenres();
    return res.status(200).json({
      success: true,
      genres,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getGenres,
};
