import { apiRequest } from './api';

function toQuery(params = {}) {
  const qs = new URLSearchParams();
  Object.entries(params).forEach(([k, v]) => {
    if (v !== undefined && v !== null && v !== '') {
      qs.set(k, String(v));
    }
  });
  const str = qs.toString();
  return str ? `?${str}` : '';
}

// Dashboard
export function fetchAdminDashboard(params = {}) {
  return apiRequest(`/admin/dashboard${toQuery(params)}`);
}

// Movies
export function fetchAdminGenres() {
  return apiRequest('/admin/genres');
}

export function fetchAdminMovies(params = {}) {
  return apiRequest(`/admin/movies${toQuery(params)}`);
}

export function fetchAdminMovie(id, signal) {
  return apiRequest(`/admin/movies/${encodeURIComponent(id)}`, { signal });
}

export async function fetchAdminMovieOptions() {
  const limit = 100;
  const first = await fetchAdminMovies({ limit, sort: 'title' });
  const pages = Math.ceil(first.total / limit);
  const rest = await Promise.all(Array.from({ length: Math.max(0, pages - 1) }, (_, index) =>
    fetchAdminMovies({ limit, sort: 'title', page: index + 2 })));
  return first.movies.concat(rest.flatMap((page) => page.movies));
}

export function createAdminMovie(formData) {
  return apiRequest('/admin/movies', {
    method: 'POST',
    body: formData,
  });
}

export function updateAdminMovie(id, formData) {
  return apiRequest(`/admin/movies/${id}`, {
    method: 'PUT',
    body: formData,
  });
}

export function deleteAdminMovie(id) {
  return apiRequest(`/admin/movies/${id}`, {
    method: 'DELETE',
  });
}

// Cinemas, Halls & Seating Layouts
export function fetchAdminCinemas(params = {}) {
  return apiRequest(`/admin/cinemas${toQuery(params)}`);
}

export function createAdminCinema(formData) {
  return apiRequest('/admin/cinemas', {
    method: 'POST',
    body: formData,
  });
}

export function updateAdminCinema(id, formData) {
  return apiRequest(`/admin/cinemas/${id}`, {
    method: 'PUT',
    body: formData,
  });
}

export function deleteAdminCinema(id) {
  return apiRequest(`/admin/cinemas/${id}`, {
    method: 'DELETE',
  });
}

export function fetchAdminHalls(params = {}) {
  return apiRequest(`/admin/halls${toQuery(params)}`);
}

export function createAdminHall(payload) {
  return apiRequest('/admin/halls', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateAdminHall(id, payload) {
  return apiRequest(`/admin/halls/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function deleteAdminHall(id) {
  return apiRequest(`/admin/halls/${id}`, {
    method: 'DELETE',
  });
}

export function fetchHallLayout(hallId) {
  return apiRequest(`/admin/halls/${hallId}/layout`);
}

export function updateHallLayout(hallId, payload) {
  return apiRequest(`/admin/halls/${hallId}/layout`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

// Showtimes
export function fetchAdminShowtimes(params = {}) {
  return apiRequest(`/admin/showtimes${toQuery(params)}`);
}

export function fetchAdminShowtime(id) {
  return apiRequest(`/admin/showtimes/${encodeURIComponent(id)}`);
}

export async function fetchAdminSchedulingOptions() {
  const [movies, { cinemas }, { halls }] = await Promise.all([fetchAdminMovieOptions(), fetchAdminCinemas(), fetchAdminHalls()]);
  return { movies, cinemas, halls };
}

export function createAdminShowtime(payload) {
  return apiRequest('/admin/showtimes', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function updateAdminShowtime(id, payload) {
  return apiRequest(`/admin/showtimes/${id}`, {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function cancelAdminShowtime(id) {
  return apiRequest(`/admin/showtimes/${id}`, {
    method: 'DELETE',
  });
}

// Bookings
export function fetchAdminBookings(params = {}) {
  return apiRequest(`/admin/bookings${toQuery(params)}`);
}

export function fetchAdminBookingDetail(idOrRef) {
  return apiRequest(`/admin/bookings/${encodeURIComponent(idOrRef)}`);
}

// Users
export function fetchAdminUsers(params = {}) {
  return apiRequest(`/admin/users${toQuery(params)}`);
}

export function fetchAdminUserDetail(id) {
  return apiRequest(`/admin/users/${id}`);
}

export function updateAdminUserStatus(id, isActive) {
  return apiRequest(`/admin/users/${id}/status`, {
    method: 'PATCH',
    body: JSON.stringify({ isActive }),
  });
}

export async function downloadAdminUsersCsv(params = {}) {
  const res = await fetch(`/api/admin/users/export${toQuery(params)}`, {
    credentials: 'include',
  });
  if (!res.ok) throw new Error('Failed to export users CSV.');
  const blob = await res.blob();
  triggerBlobDownload(blob, 'cineview-users.csv');
}

// Reports
export function fetchAdminReports(params = {}) {
  return apiRequest(`/admin/reports${toQuery(params)}`);
}

export async function downloadAdminReport(format, params = {}) {
  const path = format === 'pdf' ? '/api/admin/reports/export/pdf' : '/api/admin/reports/export';
  const res = await fetch(`${path}${toQuery(params)}`, {
    credentials: 'include',
  });
  if (!res.ok) {
    const error = await res.json().catch(() => null);
    throw new Error(error?.message || `Failed to export the report as ${format.toUpperCase()}.`);
  }
  const blob = await res.blob();
  const period = [params.startDate, params.endDate].filter((part) => /^\d{4}-\d{2}-\d{2}$/.test(part || '')).join('_to_');
  const filename = res.headers.get('content-disposition')?.match(/filename="(cineview-report-[\d_-]+_to_[\d_-]+\.(?:csv|pdf))"/)?.[1];
  triggerBlobDownload(blob, filename || `cineview-report${period ? `-${period}` : ''}.${format}`);
}

function triggerBlobDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
