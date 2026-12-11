const assert = require('node:assert/strict');
const { writeFileSync } = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { generateAdminReportPdf } = require('../src/services/adminReportPdf');

const empty = {
  range: { startDate: '2026-12-04', endDate: '2026-12-10' },
  filters: { cinema: 'All cinemas', movie: 'All movies' },
  kpis: {
    grossPayments: 0, simulatedRefunds: 0, totalRevenue: 0, totalBookings: 0, ticketsSold: 0,
    activeBookingUsers: 0, avgOccupancy: 0, totalSeats: 0, bookedSeats: 0, showtimes: 0,
    averageBookingValue: null,
  },
  trend: Array.from({ length: 7 }, (_, i) => ({ date: '2026-12-' + String(4 + i).padStart(2, '0'), revenue: 0, bookings: 0 })),
  statusDistribution: { confirmed: 0, cancelled: 0 },
  paymentDistribution: { succeeded: 0, failed: 0 },
  topMovies: [], topCinemas: [], hallOccupancy: [],
};

function pageCount(pdf) {
  assert.match(pdf.subarray(0, 8).toString(), /^%PDF-/);
  return [...pdf.toString('latin1').matchAll(/\/Type \/Page\b/g)].length;
}

function saveInspectionCopy(name, pdf) {
  if (process.env.CINEVIEW_PDF_INSPECTION_DIR) {
    writeFileSync(path.join(process.env.CINEVIEW_PDF_INSPECTION_DIR, name), pdf);
  }
}

test('renders empty data on two printable pages', async () => {
  const pdf = await generateAdminReportPdf(empty, 'Test Administrator', new Date('2026-12-10T20:30:00Z'));
  assert.equal(pageCount(pdf), 2);
  saveInspectionCopy('empty.pdf', pdf);
});

test('paginates long reports with signed revenue and multi-line venue names', async () => {
  const large = {
    ...empty,
    filters: {
      cinema: 'Very Long Cinema Name at the Exhibition and Cultural Centre in the Metropolitan District of Rawalpindi',
      movie: 'A Long Movie Title with Several Parts in the Extended Edition and a Final Chapter About the Premiere at the Historic Cultural and Exhibition Centre',
    },
    kpis: { ...empty.kpis, grossPayments: 1000, simulatedRefunds: 3500, totalRevenue: -2500, totalBookings: 7, showtimes: 48, totalSeats: 720 },
    trend: empty.trend.map((entry, index) => ({ ...entry, revenue: index === 1 ? -3500 : index === 4 ? 1000 : 0 })),
    screeningFormats: ['2D', '3D', 'IMAX', 'Dolby Atmos', 'VIP', '4DX', '2D subtitled'].map((format) => ({ format, count: 1 })),
    topMovies: [
      { title: 'Local portrait artwork', posterPath: '/images/movies/dune-part-two-poster.jpg', bookings: 0, tickets: 0, revenue: 0, occupancy: 76 },
      { title: 'Missing artwork fallback', posterPath: '/images/movies/missing-review-poster.jpg', bookings: 0, tickets: 0, revenue: 0, occupancy: 52 },
      { title: 'Remote artwork fallback', posterPath: 'https://example.invalid/test.jpg', bookings: 0, tickets: 0, revenue: 0, occupancy: 0 },
    ],
    topCinemas: Array.from({ length: 43 }, (_, index) => ({
      name: `Verification Cinema ${index + 1} at the exceptionally long Old Market Exhibition and Performance Centre`,
      city: 'Rawalpindi', totalBookings: index, revenue: index * 2000 - 2500, avgOccupancy: 42,
    })),
  };
  const pdf = await generateAdminReportPdf(large, 'Test Administrator', new Date('2026-12-10T20:30:00Z'));
  assert.ok(pageCount(pdf) >= 4);
  assert.equal([...pdf.toString('latin1').matchAll(/\/Subtype \/Image\b/g)].length, 1);
  saveInspectionCopy('paginated.pdf', pdf);
});
