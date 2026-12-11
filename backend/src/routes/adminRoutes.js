const express = require('express');
const requireAuth = require('../middleware/authMiddleware');
const requireRole = require('../middleware/roleMiddleware');
const { createImageUploader } = require('../middleware/uploadMiddleware');
const adminController = require('../controllers/adminController');

const router = express.Router();
const movieUpload = createImageUploader('movies');
const cinemaUpload = createImageUploader('cinemas');

const movieArtworkFields = movieUpload.fields([
  { name: 'poster', maxCount: 1 },
  { name: 'backdrop', maxCount: 1 },
  { name: 'titleLogo', maxCount: 1 },
]);

// Enforce authentication and admin role on every route in this router
router.use(requireAuth, requireRole('admin'));

// Protected admin verification endpoint (Module 1 RBAC)
router.get('/verify', (req, res) => {
  return res.status(200).json({
    success: true,
    message: 'Admin access verified.',
    user: req.user,
  });
});

// 1. Dashboard
router.get('/dashboard', adminController.getDashboard);

// 2. Movies & Artwork
router.get('/genres', adminController.listGenres);
router.get('/movies', adminController.listMovies);
router.get('/movies/:id', adminController.getMovie);
router.post('/movies', movieArtworkFields, adminController.createMovie);
router.put('/movies/:id', movieArtworkFields, adminController.updateMovie);
router.delete('/movies/:id', adminController.deleteMovie);

// 3. Cinemas, Halls & Seating Layouts
router.get('/cinemas', adminController.listCinemas);
router.post('/cinemas', cinemaUpload.single('image'), adminController.createCinema);
router.put('/cinemas/:id', cinemaUpload.single('image'), adminController.updateCinema);
router.delete('/cinemas/:id', adminController.deleteCinema);

router.get('/halls', adminController.listHalls);
router.post('/halls', adminController.createHall);
router.put('/halls/:id', adminController.updateHall);
router.delete('/halls/:id', adminController.deleteHall);
router.get('/halls/:id/layout', adminController.getHallLayout);
router.put('/halls/:id/layout', adminController.updateHallLayout);

// 4. Showtimes
router.get('/showtimes', adminController.listShowtimes);
router.get('/showtimes/:id', adminController.getShowtime);
router.post('/showtimes', adminController.createShowtime);
router.put('/showtimes/:id', adminController.updateShowtime);
router.delete('/showtimes/:id', adminController.cancelShowtime);

// 5. Bookings
router.get('/bookings', adminController.listBookings);
router.get('/bookings/:id', adminController.getBookingDetail);

// 6. Users
router.get('/users', adminController.listUsers);
router.get('/users/export', adminController.exportUsersCsv);
router.get('/users/:id', adminController.getUserDetail);
router.patch('/users/:id/status', adminController.updateUserStatus);

// 7. Reports & Analytics
router.get('/reports', adminController.getReports);
router.get('/reports/export', adminController.exportReportsCsv);
router.get('/reports/export/pdf', adminController.exportReportsPdf);

module.exports = router;
