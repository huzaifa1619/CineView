const DATE_REGEX = /^\d{4}-\d{2}-\d{2}$/;

function validatePositiveId(rawId) {
  const id = Number(rawId);
  if (!Number.isInteger(id) || id <= 0) {
    return { isValid: false, id: null };
  }
  return { isValid: true, id };
}

function isValidCalendarDate(dateStr) {
  if (!DATE_REGEX.test(dateStr)) return false;
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

function validateCinemaQuery(query) {
  const errors = {};
  const rawCity = query?.city ?? query?.location ?? '';
  const city = typeof rawCity === 'string' ? rawCity.trim().slice(0, 80) : '';

  if (rawCity !== undefined && typeof rawCity !== 'string') {
    errors.city = 'City filter must be a valid string.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    filters: { city },
  };
}

function validateShowtimeQuery(query) {
  const errors = {};

  const movieCheck = validatePositiveId(query?.movieId);
  if (!movieCheck.isValid) {
    errors.movieId = 'A valid positive movieId is required.';
  }

  const cinemaCheck = validatePositiveId(query?.cinemaId);
  if (!cinemaCheck.isValid) {
    errors.cinemaId = 'A valid positive cinemaId is required.';
  }

  const date = typeof query?.date === 'string' ? query.date.trim() : '';
  if (!isValidCalendarDate(date)) {
    errors.date = 'A valid date in YYYY-MM-DD format is required.';
  }

  return {
    isValid: Object.keys(errors).length === 0,
    errors,
    filters: {
      movieId: movieCheck.id,
      cinemaId: cinemaCheck.id,
      date,
    },
  };
}

module.exports = {
  validatePositiveId,
  isValidCalendarDate,
  validateCinemaQuery,
  validateShowtimeQuery,
};
