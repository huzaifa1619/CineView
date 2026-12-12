import { apiRequest } from './api.js';

export async function fetchHallSeats(showtimeId) {
  return apiRequest(`/showtimes/${showtimeId}/seats`);
}

export async function createReservation(showtimeId, seatIds) {
  return apiRequest('/reservations', {
    method: 'POST',
    body: JSON.stringify({ showtimeId, seatIds }),
  });
}

export async function getReservation(reservationId, { signal } = {}) {
  return apiRequest(`/reservations/${encodeURIComponent(reservationId)}`, { signal });
}

export async function addSeatsToReservation(reservationId, seatIds) {
  return apiRequest(`/reservations/${reservationId}/seats/add`, {
    method: 'PATCH',
    body: JSON.stringify({ seatIds }),
  });
}

export async function removeSeatFromReservation(reservationId, seatId) {
  return apiRequest(`/reservations/${reservationId}/seats/${seatId}`, {
    method: 'DELETE',
  });
}

export async function cancelReservation(reservationId) {
  return apiRequest(`/reservations/${reservationId}`, {
    method: 'DELETE',
  });
}
