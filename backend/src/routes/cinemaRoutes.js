const express = require('express');
const cinemaController = require('../controllers/cinemaController');

const router = express.Router();

router.get('/', cinemaController.getCinemas);
router.get('/:id/movies', cinemaController.getCinemaMovies);
router.get('/:id', cinemaController.getCinema);

module.exports = router;
