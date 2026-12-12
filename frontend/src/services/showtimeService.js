import { apiRequest } from './api';

export async function fetchLocations({ signal } = {}) {
  return apiRequest('/locations', { method: 'GET', signal });
}

export async function fetchCinemas(city, { signal } = {}) {
  const params = new URLSearchParams();
  if (city) params.set('city', city);
  const qs = params.toString();
  return apiRequest(`/cinemas${qs ? `?${qs}` : ''}`, { method: 'GET', signal });
}

export async function fetchCinemaById(id, { signal } = {}) {
  return apiRequest(`/cinemas/${encodeURIComponent(id)}`, { method: 'GET', signal });
}

export async function fetchCinemaMovies(id, { signal } = {}) {
  return apiRequest(`/cinemas/${encodeURIComponent(id)}/movies`, { signal });
}

export async function fetchShowtimes({ movieId, cinemaId, date }, { signal } = {}) {
  const params = new URLSearchParams({
    movieId: String(movieId),
    cinemaId: String(cinemaId),
    date: String(date),
  });
  return apiRequest(`/showtimes?${params.toString()}`, { method: 'GET', signal });
}

export async function fetchShowtimeById(id) {
  return apiRequest(`/showtimes/${encodeURIComponent(id)}`, { method: 'GET' });
}
