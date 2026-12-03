import { apiRequest } from './api.js';

export async function fetchMyBookings() {
  return apiRequest('/bookings', { method: 'GET' });
}

export async function fetchDigitalTicket(bookingReference) {
  return apiRequest(`/bookings/${encodeURIComponent(bookingReference)}/ticket`, {
    method: 'GET',
  });
}

export async function cancelCustomerBooking(bookingReference) {
  return apiRequest(`/bookings/${encodeURIComponent(bookingReference)}/cancel`, { method: 'POST' });
}

export async function downloadTicketPdf(bookingReference) {
  const ref = String(bookingReference || '').trim().toUpperCase();
  const res = await fetch(`/api/bookings/${encodeURIComponent(ref)}/ticket/pdf`, {
    method: 'GET',
    credentials: 'include',
  });
  if (!res.ok) {
    let msg = 'Unable to download PDF ticket.';
    try {
      const data = await res.json();
      if (data?.message) msg = data.message;
    } catch {}
    throw new Error(msg);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `CineView-${ref}.pdf`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export async function verifyTicketToken(token) {
  return apiRequest(`/tickets/verify/${encodeURIComponent(token)}`, {
    method: 'GET',
  });
}
