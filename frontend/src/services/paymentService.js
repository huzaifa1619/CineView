import { apiRequest } from './api.js';

export async function fetchCheckoutByShowtime(showtimeId, { signal } = {}) {
  return apiRequest(`/checkout/${encodeURIComponent(showtimeId)}`, { method: 'GET', signal });
}

export async function simulatePayment({ reservationId, paymentMethod, idempotencyKey, paymentDetails }) {
  return apiRequest('/payments/simulate', {
    method: 'POST',
    body: JSON.stringify({
      reservationId,
      paymentMethod,
      idempotencyKey,
      paymentDetails,
    }),
  });
}

export async function fetchBookingByReference(bookingReference) {
  return apiRequest(`/bookings/${encodeURIComponent(bookingReference)}`, { method: 'GET' });
}
