const { requirePositiveInteger } = require('../utils/adminInput');
const { discardUploads } = require('../middleware/uploadMiddleware');
const adminDashboardService = require('../services/adminDashboardService');
const adminMovieService = require('../services/adminMovieService');
const adminCinemaService = require('../services/adminCinemaService');
const adminShowtimeService = require('../services/adminShowtimeService');
const adminBookingService = require('../services/adminBookingService');
const adminUserService = require('../services/adminUserService');
const adminReportService = require('../services/adminReportService');

async function getDashboard(req, res, next) {
  try {
    const data = await adminDashboardService.getDashboardData({ range: req.query.range });
    return res.status(200).json({ success: true, ...data });
  } catch (err) {
    return next(err);
  }
}

async function listGenres(req, res, next) {
  try {
    const genres = await adminMovieService.listAllGenres();
    return res.status(200).json({ success: true, genres });
  } catch (err) {
    return next(err);
  }
}

async function listMovies(req, res, next) {
  try {
    const data = await adminMovieService.listAdminMovies(req.query);
    return res.status(200).json({ success: true, ...data });
  } catch (err) {
    return next(err);
  }
}

async function getMovie(req, res, next) {
  try {
    const movie = await adminMovieService.getAdminMovieById(requirePositiveInteger(req.params.id, 'ID'));
    return res.status(200).json({ success: true, movie });
  } catch (err) {
    return next(err);
  }
}

async function createMovie(req, res, next) {
  try {
    const movie = await adminMovieService.createAdminMovie(req.body, req.files);
    return res.status(201).json({ success: true, message: 'Movie created successfully.', movie });
  } catch (err) {
    await discardUploads(req);
    return next(err);
  }
}

async function updateMovie(req, res, next) {
  try {
    const movie = await adminMovieService.updateAdminMovie(requirePositiveInteger(req.params.id, 'ID'), req.body, req.files);
    return res.status(200).json({ success: true, message: 'Movie updated successfully.', movie });
  } catch (err) {
    await discardUploads(req);
    return next(err);
  }
}

async function deleteMovie(req, res, next) {
  try {
    const result = await adminMovieService.deleteOrArchiveAdminMovie(requirePositiveInteger(req.params.id, 'ID'));
    return res.status(200).json({ success: true, ...result });
  } catch (err) {
    return next(err);
  }
}

async function listCinemas(req, res, next) {
  try {
    const data = await adminCinemaService.getCinemasOverview(req.query);
    return res.status(200).json({ success: true, ...data });
  } catch (err) {
    return next(err);
  }
}

async function createCinema(req, res, next) {
  try {
    const cinema = await adminCinemaService.createCinema(req.body, req.file);
    return res.status(201).json({ success: true, message: 'Cinema created successfully.', cinema });
  } catch (err) {
    await discardUploads(req);
    return next(err);
  }
}

async function updateCinema(req, res, next) {
  try {
    const cinema = await adminCinemaService.updateCinema(requirePositiveInteger(req.params.id, 'ID'), req.body, req.file);
    return res.status(200).json({ success: true, message: 'Cinema updated successfully.', cinema });
  } catch (err) {
    await discardUploads(req);
    return next(err);
  }
}

async function deleteCinema(req, res, next) {
  try {
    const result = await adminCinemaService.deleteOrDeactivateCinema(requirePositiveInteger(req.params.id, 'ID'));
    return res.status(200).json({ success: true, ...result });
  } catch (err) {
    return next(err);
  }
}

async function listHalls(req, res, next) {
  try {
    const halls = await adminCinemaService.listAdminHalls(req.query);
    return res.status(200).json({ success: true, halls });
  } catch (err) {
    return next(err);
  }
}

async function createHall(req, res, next) {
  try {
    const hall = await adminCinemaService.createHall(req.body);
    return res.status(201).json({ success: true, message: 'Hall created successfully.', hall });
  } catch (err) {
    return next(err);
  }
}

async function updateHall(req, res, next) {
  try {
    const hall = await adminCinemaService.updateHall(requirePositiveInteger(req.params.id, 'ID'), req.body);
    return res.status(200).json({ success: true, message: 'Hall updated successfully.', hall });
  } catch (err) {
    return next(err);
  }
}

async function deleteHall(req, res, next) {
  try {
    const result = await adminCinemaService.deleteOrDeactivateHall(requirePositiveInteger(req.params.id, 'ID'));
    return res.status(200).json({ success: true, ...result });
  } catch (err) {
    return next(err);
  }
}

async function getHallLayout(req, res, next) {
  try {
    const layout = await adminCinemaService.getHallLayout(requirePositiveInteger(req.params.id, 'ID'));
    return res.status(200).json({ success: true, ...layout });
  } catch (err) {
    return next(err);
  }
}

async function updateHallLayout(req, res, next) {
  try {
    const layout = await adminCinemaService.updateHallLayout(requirePositiveInteger(req.params.id, 'ID'), req.body);
    return res.status(200).json({ success: true, message: 'Seating layout updated.', ...layout });
  } catch (err) {
    return next(err);
  }
}

async function listShowtimes(req, res, next) {
  try {
    const data = await adminShowtimeService.listAdminShowtimes(req.query);
    return res.status(200).json({ success: true, ...data });
  } catch (err) {
    return next(err);
  }
}

async function getShowtime(req, res, next) {
  try {
    const showtime = await adminShowtimeService.getAdminShowtime(requirePositiveInteger(req.params.id, 'ID'));
    return res.json({ success: true, showtime });
  } catch (err) {
    return next(err);
  }
}

async function createShowtime(req, res, next) {
  try {
    const showtime = await adminShowtimeService.createAdminShowtime(req.body);
    return res.status(201).json({ success: true, message: 'Showtime scheduled successfully.', showtime });
  } catch (err) {
    return next(err);
  }
}

async function updateShowtime(req, res, next) {
  try {
    const showtime = await adminShowtimeService.updateAdminShowtime(requirePositiveInteger(req.params.id, 'ID'), req.body);
    return res.status(200).json({ success: true, message: 'Showtime updated successfully.', showtime });
  } catch (err) {
    return next(err);
  }
}

async function cancelShowtime(req, res, next) {
  try {
    const result = await adminShowtimeService.cancelAdminShowtime(requirePositiveInteger(req.params.id, 'ID'));
    return res.status(200).json({ success: true, ...result });
  } catch (err) {
    return next(err);
  }
}

async function listBookings(req, res, next) {
  try {
    const data = await adminBookingService.listAdminBookings(req.query);
    return res.status(200).json({ success: true, ...data });
  } catch (err) {
    return next(err);
  }
}

async function getBookingDetail(req, res, next) {
  try {
    const booking = await adminBookingService.getAdminBookingDetail(req.params.id);
    return res.status(200).json({ success: true, booking });
  } catch (err) {
    return next(err);
  }
}

async function listUsers(req, res, next) {
  try {
    const data = await adminUserService.listAdminUsers(req.query);
    return res.status(200).json({ success: true, ...data });
  } catch (err) {
    return next(err);
  }
}

async function getUserDetail(req, res, next) {
  try {
    const data = await adminUserService.getAdminUserDetail(requirePositiveInteger(req.params.id, 'ID'));
    return res.status(200).json({ success: true, ...data });
  } catch (err) {
    return next(err);
  }
}

async function updateUserStatus(req, res, next) {
  try {
    const user = await adminUserService.updateUserStatus(
      requirePositiveInteger(req.params.id, 'ID'),
      req.body,
      req.user.id,
      req.sessionId
    );
    return res.status(200).json({
      success: true,
      message: `Account ${user.isActive ? 'activated' : 'deactivated'} successfully.`,
      user,
    });
  } catch (err) {
    return next(err);
  }
}

async function exportUsersCsv(req, res, next) {
  try {
    const csv = await adminUserService.exportUsersCsv(req.query);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', 'attachment; filename="cineview-users.csv"');
    return res.status(200).send(csv);
  } catch (err) {
    return next(err);
  }
}

async function getReports(req, res, next) {
  try {
    const data = await adminReportService.getAdminReports(req.query);
    return res.status(200).json({ success: true, ...data });
  } catch (err) {
    return next(err);
  }
}

async function exportReportsCsv(req, res, next) {
  try {
    const report = await adminReportService.getAdminReports(req.query);
    const csv = adminReportService.buildReportsCsv(report);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${reportFilename(report.range, 'csv')}"`);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).send(csv);
  } catch (err) {
    return next(err);
  }
}

function reportFilename({ startDate, endDate }, extension) {
  return `cineview-report-${startDate}_to_${endDate}.${extension}`;
}

async function exportReportsPdf(req, res, next) {
  try {
    const { generateAdminReportPdf } = require('../services/adminReportPdf');
    const report = await adminReportService.getAdminReports(req.query, { includePdfDetails: true });
    const pdf = await generateAdminReportPdf(report, req.user.fullName);
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${reportFilename(report.range, 'pdf')}"`);
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).send(pdf);
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getDashboard,
  listGenres,
  listMovies,
  getMovie,
  createMovie,
  updateMovie,
  deleteMovie,
  listCinemas,
  createCinema,
  updateCinema,
  deleteCinema,
  listHalls,
  createHall,
  updateHall,
  deleteHall,
  getHallLayout,
  updateHallLayout,
  listShowtimes,
  getShowtime,
  createShowtime,
  updateShowtime,
  cancelShowtime,
  listBookings,
  getBookingDetail,
  listUsers,
  getUserDetail,
  updateUserStatus,
  exportUsersCsv,
  getReports,
  exportReportsCsv,
  exportReportsPdf,
};
