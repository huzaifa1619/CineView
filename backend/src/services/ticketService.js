'use strict';
const fs = require('fs');
const path = require('path');
const QRCode = require('qrcode');
const PDFDocument = require('pdfkit');
const db = require('../config/db');
const env = require('../config/env');
const ApiError = require('../utils/ApiError');

const PUBLIC_IMAGES_DIR = path.resolve(__dirname, '../../../frontend/public');

function deriveScreeningFormat(hallType) {
  if (!hallType) return '2D';
  if (hallType.toLowerCase() === 'standard') return '2D';
  return hallType;
}

function formatDatePkt(iso) {
  return new Date(iso).toLocaleDateString('en-PK', {
    weekday: 'short',
    year: 'numeric',
    month: 'short',
    day: 'numeric',
    timeZone: 'Asia/Karachi',
  });
}

function formatTimePkt(iso) {
  return new Date(iso).toLocaleTimeString('en-PK', {
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
    timeZone: 'Asia/Karachi',
  });
}

function resolvePosterPath(posterPath) {
  if (!posterPath || typeof posterPath !== 'string') return null;
  const rel = posterPath.replace(/^\/+/, '');
  const full = path.resolve(PUBLIC_IMAGES_DIR, rel);
  if (!full.startsWith(PUBLIC_IMAGES_DIR)) return null;
  return fs.existsSync(full) ? full : null;
}

/**
 * Lists all bookings for the authenticated user, classified into upcoming and past
 * using showtime start_time + movie duration_minutes.
 */
async function listUserBookings(userId) {
  const res = await db.query(
    `SELECT b.id, b.booking_reference, b.total_amount, b.booking_status, b.created_at, b.confirmed_at,
            s.id AS showtime_id, s.start_time,
            (s.start_time + (m.duration_minutes * INTERVAL '1 minute')) AS screening_end_time,
            ch.name AS hall_name, ch.hall_type,
            c.name  AS cinema_name, c.city AS cinema_city,
            m.id    AS movie_id, m.title AS movie_title,
            m.poster_path AS movie_poster_path,
            m.duration_minutes AS movie_duration_minutes,
            m.age_rating AS movie_age_rating,
            COALESCE(
              (SELECT JSON_AGG(g.name ORDER BY g.name)
                 FROM movie_genres mg
                 JOIN genres g ON g.id = mg.genre_id
                WHERE mg.movie_id = m.id),
              '[]'::json
            ) AS movie_genres,
            COALESCE(
              (SELECT JSON_AGG(
                 JSON_BUILD_OBJECT(
                   'id', bs.id,
                   'seatId', bs.seat_id,
                   'rowLabel', bs.row_label,
                   'seatNumber', bs.seat_number,
                   'categoryName', bs.seat_category_name,
                   'price', bs.seat_price
                 ) ORDER BY bs.row_label ASC, bs.seat_number ASC
               )
               FROM booking_seats bs
              WHERE bs.booking_id = b.id),
              '[]'::json
            ) AS seats
       FROM bookings b
       JOIN showtimes s      ON s.id  = b.showtime_id
       JOIN cinema_halls ch  ON ch.id = s.hall_id
       JOIN cinemas c        ON c.id  = ch.cinema_id
       JOIN movies m         ON m.id  = s.movie_id
      WHERE b.user_id = $1
      ORDER BY s.start_time DESC, b.id DESC`,
    [userId]
  );

  const now = Date.now();
  const mapped = res.rows.map((row) => {
    const endMs = new Date(row.screening_end_time).getTime();
    const isPast = endMs <= now;
    const seats = (Array.isArray(row.seats) ? row.seats : []).map((s) => ({
      ...s,
      price: Number(s.price),
    }));
    const categories = [...new Set(seats.map((s) => s.categoryName))];

    return {
      id: row.id,
      bookingReference: row.booking_reference,
      status: row.booking_status,
      isPast,
      timingStatus: isPast ? 'past' : 'upcoming',
      totalAmount: Number(row.total_amount),
      confirmedAt: row.confirmed_at,
      movie: {
        id: row.movie_id,
        title: row.movie_title,
        posterPath: row.movie_poster_path,
        durationMinutes: row.movie_duration_minutes,
        ageRating: row.movie_age_rating,
        genres: Array.isArray(row.movie_genres) ? row.movie_genres : [],
      },
      showtime: {
        id: row.showtime_id,
        startTime: row.start_time,
        screeningEndTime: row.screening_end_time,
        cinemaName: row.cinema_name,
        cinemaCity: row.cinema_city,
        hallName: row.hall_name,
        hallType: row.hall_type,
        screeningFormat: deriveScreeningFormat(row.hall_type),
      },
      seats,
      categories,
    };
  });

  const upcomingCount = mapped.filter((b) => !b.isPast && b.status === 'confirmed').length;
  const pastCount = mapped.filter((b) => b.isPast).length;

  return {
    counts: {
      upcoming: upcomingCount,
      past: pastCount,
      all: mapped.length,
    },
    bookings: mapped,
  };
}

/**
 * Fetches owner-only digital ticket details including QR verification URL & DataURL.
 */
async function getTicketByReference(bookingReference, userId) {
  const normalizedRef = String(bookingReference || '').trim().toUpperCase();
  if (!/^CV-[A-Z0-9]{4,12}$/.test(normalizedRef)) {
    throw new ApiError(400, 'Invalid booking reference format.');
  }

  const res = await db.query(
    `SELECT b.id, b.booking_reference, b.user_id, b.total_amount, b.booking_status,
            b.ticket_token, b.confirmed_at,
            u.full_name AS customer_name,
            s.id AS showtime_id, s.start_time,
            (s.start_time + (m.duration_minutes * INTERVAL '1 minute')) AS screening_end_time,
            ch.name AS hall_name, ch.hall_type,
            c.name  AS cinema_name, c.city AS cinema_city,
            m.id    AS movie_id, m.title AS movie_title,
            m.poster_path AS movie_poster_path,
            m.duration_minutes AS movie_duration_minutes,
            m.age_rating AS movie_age_rating,
            COALESCE(
              (SELECT JSON_AGG(g.name ORDER BY g.name)
                 FROM movie_genres mg
                 JOIN genres g ON g.id = mg.genre_id
                WHERE mg.movie_id = m.id),
              '[]'::json
            ) AS movie_genres
       FROM bookings b
       JOIN users u          ON u.id  = b.user_id
       JOIN showtimes s      ON s.id  = b.showtime_id
       JOIN cinema_halls ch  ON ch.id = s.hall_id
       JOIN cinemas c        ON c.id  = ch.cinema_id
       JOIN movies m         ON m.id  = s.movie_id
      WHERE UPPER(b.booking_reference) = $1
      LIMIT 1`,
    [normalizedRef]
  );

  if (res.rows.length === 0) {
    throw new ApiError(404, 'Ticket not found.');
  }

  const row = res.rows[0];
  if (row.user_id !== userId) {
    throw new ApiError(403, 'Access denied.');
  }
  if (row.booking_status !== 'confirmed') {
    throw new ApiError(400, 'Tickets are only available for confirmed bookings.');
  }

  const seatsRes = await db.query(
    `SELECT id, seat_id, row_label, seat_number, seat_category_name, seat_price
       FROM booking_seats
      WHERE booking_id = $1
      ORDER BY row_label ASC, seat_number ASC`,
    [row.id]
  );

  const seats = seatsRes.rows.map((s) => ({
    id: s.id,
    seatId: s.seat_id,
    rowLabel: s.row_label,
    seatNumber: s.seat_number,
    categoryName: s.seat_category_name,
    price: Number(s.seat_price),
  }));

  const verificationUrl = `${env.PUBLIC_APP_URL}/verify-ticket/${row.ticket_token}`;
  const qrDataUrl = await QRCode.toDataURL(verificationUrl, {
    width: 300,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: { dark: '#000000', light: '#FFFFFF' },
  });

  const isPast = new Date(row.screening_end_time).getTime() <= Date.now();

  return {
    bookingReference: row.booking_reference,
    ticketToken: row.ticket_token,
    verificationUrl,
    qrDataUrl,
    status: row.booking_status,
    isPast,
    customerName: row.customer_name,
    totalAmount: Number(row.total_amount),
    confirmedAt: row.confirmed_at,
    movie: {
      id: row.movie_id,
      title: row.movie_title,
      posterPath: row.movie_poster_path,
      durationMinutes: row.movie_duration_minutes,
      ageRating: row.movie_age_rating,
      genres: Array.isArray(row.movie_genres) ? row.movie_genres : [],
    },
    showtime: {
      id: row.showtime_id,
      startTime: row.start_time,
      screeningEndTime: row.screening_end_time,
      cinemaName: row.cinema_name,
      cinemaCity: row.cinema_city,
      hallName: row.hall_name,
      hallType: row.hall_type,
      screeningFormat: deriveScreeningFormat(row.hall_type),
    },
    seats,
    categories: [...new Set(seats.map((s) => s.categoryName))],
  };
}

/**
 * Public read-only QR ticket verification.
 * Never exposes customer names, emails, user IDs, or payment details.
 */
async function verifyTicketByToken(token) {
  const cleanToken = String(token || '').trim();
  if (!/^[a-f0-9]{32,64}$/i.test(cleanToken)) {
    throw new ApiError(400, 'Malformed ticket verification token.');
  }

  const res = await db.query(
    `SELECT b.id, b.booking_reference, b.booking_status,
            s.start_time,
            (s.start_time + (m.duration_minutes * INTERVAL '1 minute')) AS screening_end_time,
            s.is_active AS showtime_active,
            ch.name AS hall_name, ch.hall_type,
            c.name  AS cinema_name,
            m.title AS movie_title
       FROM bookings b
       JOIN showtimes s      ON s.id  = b.showtime_id
       JOIN cinema_halls ch  ON ch.id = s.hall_id
       JOIN cinemas c        ON c.id  = ch.cinema_id
       JOIN movies m         ON m.id  = s.movie_id
      WHERE b.ticket_token = $1
      LIMIT 1`,
    [cleanToken.toLowerCase()]
  );

  if (res.rows.length === 0) {
    throw new ApiError(404, 'Ticket not found or invalid verification token.');
  }

  const row = res.rows[0];
  const seatsRes = await db.query(
    `SELECT row_label, seat_number, seat_category_name
       FROM booking_seats
      WHERE booking_id = $1
      ORDER BY row_label ASC, seat_number ASC`,
    [row.id]
  );

  const isExpired = new Date(row.screening_end_time).getTime() <= Date.now();
  let verificationStatus = 'valid';
  let statusMessage = 'This ticket is valid for admission.';

  if (row.booking_status !== 'confirmed' || !row.showtime_active) {
    verificationStatus = 'unavailable';
    statusMessage = 'This booking is no longer valid.';
  } else if (isExpired) {
    verificationStatus = 'expired';
    statusMessage = 'This screening has already ended.';
  }

  return {
    status: verificationStatus,
    message: statusMessage,
    bookingReference: row.booking_reference,
    movieTitle: row.movie_title,
    cinemaName: row.cinema_name,
    hallName: row.hall_name,
    hallType: row.hall_type,
    screeningFormat: deriveScreeningFormat(row.hall_type),
    startTime: row.start_time,
    screeningEndTime: row.screening_end_time,
    seats: seatsRes.rows.map((s) => ({
      rowLabel: s.row_label,
      seatNumber: s.seat_number,
      categoryName: s.seat_category_name,
    })),
  };
}

/**
 * Generates a landscape cinema pass PDF matching the approved reference design.
 */
async function generateTicketPdfBuffer(bookingReference, userId) {
  const ticket = await getTicketByReference(bookingReference, userId);

  const qrBuffer = await QRCode.toBuffer(ticket.verificationUrl, {
    width: 240,
    margin: 2,
    errorCorrectionLevel: 'M',
    color: { dark: '#000000', light: '#FFFFFF' },
  });

  const posterFile = resolvePosterPath(ticket.movie.posterPath);

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: [720, 320],
      margin: 0,
      info: {
        Title: `CineView Ticket - ${ticket.bookingReference}`,
        Author: 'CineView',
      },
    });

    const chunks = [];
    doc.on('data', (c) => chunks.push(c));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const W = 720;
    const H = 320;
    const STUB_X = 530;

    // Outer dark background
    doc.rect(0, 0, W, H).fill('#0A0A0D');

    // Subtle crimson accent glow band on top
    doc.rect(0, 0, W, 6).fill('#E50914');

    // Right stub background tint
    doc.rect(STUB_X, 6, W - STUB_X, H - 12).fill('#14080B');

    // Outer rounded border
    doc.roundedRect(8, 8, W - 16, H - 16, 12).lineWidth(1.5).stroke('#991B1B');

    // Perforated vertical divider
    doc
      .save()
      .moveTo(STUB_X, 22)
      .lineTo(STUB_X, H - 22)
      .dash(5, { space: 4 })
      .lineWidth(1.2)
      .stroke('#7F1D1D')
      .restore();

    // Ticket notches at top/bottom of perforation & side edges
    doc.circle(STUB_X, 8, 9).fill('#0A0A0D');
    doc.circle(STUB_X, H - 8, 9).fill('#0A0A0D');
    doc.circle(8, H / 2, 8).fill('#0A0A0D');
    doc.circle(W - 8, H / 2, 8).fill('#0A0A0D');

    // Left: Movie Poster (x: 26..158, y: 26..226)
    const posterX = 26;
    const posterY = 28;
    const posterW = 132;
    const posterH = 196;

    doc.roundedRect(posterX - 1, posterY - 1, posterW + 2, posterH + 2, 8).fill('#1F1215');
    if (posterFile) {
      doc.save();
      doc.roundedRect(posterX, posterY, posterW, posterH, 7).clip();
      doc.image(posterFile, posterX, posterY, { width: posterW, height: posterH });
      doc.restore();
    } else {
      doc.roundedRect(posterX, posterY, posterW, posterH, 7).fill('#2A0D12');
      doc
        .fillColor('#FCA5A5')
        .font('Helvetica-Bold')
        .fontSize(11)
        .text('CINEVIEW', posterX, posterY + 86, { width: posterW, align: 'center' });
    }

    // Center Content Area (x: 178..512)
    const CX = 178;
    const CW = 334;

    // CineView film-reel vector logo + CINEMA TICKET header
    const logoCx = CX + 9;
    const logoCy = 35;
    doc.circle(logoCx, logoCy, 8.5).lineWidth(1.5).stroke('#E50914');
    doc.circle(logoCx, logoCy, 3.8).fill('#E50914');
    doc.circle(logoCx, logoCy, 1.5).fill('#0A0A0D');
    for (const deg of [0, 60, 120, 180, 240, 300]) {
      const rad = (deg * Math.PI) / 180;
      doc
        .moveTo(logoCx + 3.8 * Math.cos(rad), logoCy + 3.8 * Math.sin(rad))
        .lineTo(logoCx + 8.2 * Math.cos(rad), logoCy + 8.2 * Math.sin(rad))
        .lineWidth(1.2)
        .stroke('#E50914');
    }
    doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(14).text('Cine', CX + 22, 28, { continued: true });
    doc.fillColor('#E50914').text('View');
    doc
      .fillColor('#A3A3A3')
      .font('Helvetica')
      .fontSize(8.5)
      .text('CINEMA TICKET', CX, 31, { width: CW, align: 'right', characterSpacing: 1.5 });

    doc.moveTo(CX, 50).lineTo(CX + CW, 50).lineWidth(0.7).stroke('#26262A');

    // Movie Title + Genres
    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(17)
      .text(ticket.movie.title, CX, 58, { width: CW, height: 40, ellipsis: true });

    const genreText = ticket.movie.genres.length > 0 ? ticket.movie.genres.join('  •  ') : 'Feature Film';
    doc.fillColor('#D4D4D8').font('Helvetica').fontSize(9).text(genreText, CX, 96, { width: CW });

    // Cinema / Date / Time row
    const hallLabel =
      ticket.showtime.hallType &&
      !ticket.showtime.hallName.toLowerCase().includes(ticket.showtime.hallType.toLowerCase())
        ? `${ticket.showtime.hallName} (${ticket.showtime.hallType})`
        : ticket.showtime.hallName;

    doc.fillColor('#A3A3A3').font('Helvetica').fontSize(8).text('CINEMA & HALL', CX, 120);
    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .text(`${ticket.showtime.cinemaName}`, CX, 131, { width: 145, ellipsis: true });
    doc
      .fillColor('#D4D4D8')
      .font('Helvetica')
      .fontSize(8.5)
      .text(hallLabel, CX, 143, { width: 145, ellipsis: true });

    doc.fillColor('#A3A3A3').font('Helvetica').fontSize(8).text('DATE', CX + 154, 120);
    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .text(formatDatePkt(ticket.showtime.startTime), CX + 154, 132, { width: 98 });

    doc.fillColor('#A3A3A3').font('Helvetica').fontSize(8).text('TIME', CX + 258, 120);
    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .text(formatTimePkt(ticket.showtime.startTime), CX + 258, 132, { width: 76 });

    // Seats / Category / Format row
    const seatListText = ticket.seats.map((s) => `${s.rowLabel}${s.seatNumber}`).join(', ');
    const catListText = ticket.categories.join(', ');

    doc.fillColor('#A3A3A3').font('Helvetica').fontSize(8).text('SEATS', CX, 168);
    doc
      .fillColor('#FCA5A5')
      .font('Helvetica-Bold')
      .fontSize(10.5)
      .text(seatListText, CX, 179, { width: 145, ellipsis: true });

    doc.fillColor('#A3A3A3').font('Helvetica').fontSize(8).text('CATEGORY', CX + 154, 168);
    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .text(catListText, CX + 154, 180, { width: 98, ellipsis: true });

    doc.fillColor('#A3A3A3').font('Helvetica').fontSize(8).text('FORMAT', CX + 258, 168);
    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(9.5)
      .text(ticket.showtime.screeningFormat, CX + 258, 180, { width: 76 });

    // Customer Name & Total Paid row
    doc.moveTo(CX, 206).lineTo(CX + CW, 206).lineWidth(0.7).stroke('#26262A');

    doc.fillColor('#A3A3A3').font('Helvetica').fontSize(8).text('CUSTOMER NAME', CX, 215);
    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(10)
      .text(ticket.customerName, CX, 226, { width: 180, ellipsis: true });

    doc.fillColor('#A3A3A3').font('Helvetica').fontSize(8).text('TOTAL AMOUNT PAID', CX + 195, 215);
    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(11)
      .text(`PKR ${Number(ticket.totalAmount).toLocaleString()}`, CX + 195, 226, { width: 139 });

    // Bottom Thank You footer
    doc
      .fillColor('#A3A3A3')
      .font('Helvetica')
      .fontSize(8.5)
      .text('Thank you for booking with CineView.', 26, 276, {
        width: STUB_X - 44,
        align: 'center',
        characterSpacing: 0.8,
      });

    // Right Stub (x: 545..704)
    const RX = STUB_X + 18;
    const RW = W - RX - 20;

    // Status pill
    doc.roundedRect(RX + 14, 28, RW - 28, 22, 11).fill('#052E16').lineWidth(1).stroke('#22C55E');
    doc
      .fillColor('#86EFAC')
      .font('Helvetica-Bold')
      .fontSize(9)
      .text(ticket.isPast ? 'SCREENING ENDED' : 'CONFIRMED', RX + 14, 34, {
        width: RW - 28,
        align: 'center',
      });

    // White QR container for high contrast & quiet zone
    const qrBoxSize = 136;
    const qrX = RX + (RW - qrBoxSize) / 2;
    const qrY = 66;
    doc.roundedRect(qrX, qrY, qrBoxSize, qrBoxSize, 8).fill('#FFFFFF');
    doc.image(qrBuffer, qrX + 8, qrY + 8, { width: qrBoxSize - 16, height: qrBoxSize - 16 });

    // Booking Reference pill
    doc
      .fillColor('#A3A3A3')
      .font('Helvetica')
      .fontSize(8)
      .text('Booking Reference', RX, 216, { width: RW, align: 'center' });

    doc.roundedRect(RX + 8, 232, RW - 16, 28, 6).fill('#B91C1C');
    doc
      .fillColor('#FFFFFF')
      .font('Helvetica-Bold')
      .fontSize(11.5)
      .text(ticket.bookingReference, RX + 8, 240, {
        width: RW - 16,
        align: 'center',
        characterSpacing: 0.8,
      });

    doc.end();
  });
}

module.exports = {
  listUserBookings,
  getTicketByReference,
  verifyTicketByToken,
  generateTicketPdfBuffer,
};
