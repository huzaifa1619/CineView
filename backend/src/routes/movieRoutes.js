const express = require('express');
const movieController = require('../controllers/movieController');

const router = express.Router();

router.get('/', movieController.getMovies);
router.get('/featured', movieController.getFeaturedMovies);
router.get('/:id', movieController.getMovieById);

module.exports = router;
