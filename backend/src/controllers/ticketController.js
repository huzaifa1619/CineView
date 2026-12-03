'use strict';
const ticketService = require('../services/ticketService');

async function getMyBookings(req, res, next) {
  try {
    const data = await ticketService.listUserBookings(req.user.id);
    return res.json({ success: true, ...data });
  } catch (err) {
    return next(err);
  }
}

async function getDigitalTicket(req, res, next) {
  try {
    const { bookingReference } = req.params;
    const isAdmin = req.user.role === 'admin';
    const ticket = await ticketService.getTicketByReference(bookingReference, req.user.id, { isAdmin });
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ success: true, ticket });
  } catch (err) {
    return next(err);
  }
}

async function downloadTicketPdf(req, res, next) {
  try {
    const { bookingReference } = req.params;
    const normalizedRef = String(bookingReference || '').trim().toUpperCase();
    const isAdmin = req.user.role === 'admin';
    const pdfBuffer = await ticketService.generateTicketPdfBuffer(normalizedRef, req.user.id, { isAdmin });
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="CineView-${normalizedRef}.pdf"`);
    res.setHeader('Content-Length', pdfBuffer.length);
    return res.send(pdfBuffer);
  } catch (err) {
    return next(err);
  }
}

async function verifyTicket(req, res, next) {
  try {
    const { token } = req.params;
    const verification = await ticketService.verifyTicketByToken(token);
    res.setHeader('Cache-Control', 'no-store');
    return res.json({ success: true, verification });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getMyBookings,
  getDigitalTicket,
  downloadTicketPdf,
  verifyTicket,
};
