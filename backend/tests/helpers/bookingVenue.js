const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { pool } = require('../../src/config/db');
const { createCinema, createHall } = require('../../src/services/adminCinemaService');
const { createAdminShowtime } = require('../../src/services/adminShowtimeService');

async function createBookingVenue() {
  const { rows: [target] } = await pool.query('SELECT current_database() AS name, host(inet_server_addr()) AS host');
  assert.equal(target.name, 'cineview_test');
  assert.ok(['127.0.0.1', '::1'].includes(target.host));

  let cinema, movie;
  async function remove() {
    if (cinema) await pool.query('DELETE FROM cinemas WHERE id = $1', [cinema.id]);
    if (movie) await pool.query('DELETE FROM movies WHERE id = $1', [movie.id]);
  }

  const tag = randomUUID();
  try {
    ({ rows: [movie] } = await pool.query(
      `INSERT INTO movies (title, slug, description, duration_minutes, release_date, age_rating, poster_path, backdrop_path)
       VALUES ('Booking Regression Screening', $1, 'Isolated booking fixture', 120, CURRENT_DATE, 'PG',
               '/images/movies/dune-part-two-poster.jpg', '/images/movies/dune-part-two-backdrop.jpg')
       RETURNING id`, ['booking-regression-' + tag]
    ));
    cinema = await createCinema({ name: 'Booking Regression ' + tag, city: 'Islamabad', address: 'Isolated test venue' });
    const hall = await createHall({ cinemaId: cinema.id, name: 'Test Hall', totalRows: 8, totalCols: 8 });
    const showtime = await createAdminShowtime({
      movieId: movie.id, hallId: hall.id, screeningFormat: '2D', basePrice: 1000,
      startTime: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString(),
    });
    return { movieId: movie.id, hallId: hall.id, showtimeId: showtime.id, remove };
  } catch (error) {
    await remove();
    throw error;
  }
}

module.exports = { createBookingVenue };
